"""Voix d'Oryn : fabrique web/voix/<id>.bin (empreinte de la voix, extrait, annonces du Chrono).

Modèle : Supertonic 3 (Supertone, licence BigScience OpenRAIL-M, copie dans web/voix/LICENCE.txt), en version pleine.
Un fichier .bin = longueur de l'en-tête (4 octets) + en-tête JSON + données brutes (float32, puis MP3 mis bout à bout).

    pip install numpy onnxruntime soundfile          (dans un environnement à part)
    python design/marque/voix.py <dossier du modèle> [lea|hugo|marc] [--tout]

Le dossier contient onnx/*.onnx, onnx/tts.json, onnx/unicode_indexer.json et voice_styles/*.json du dépôt
https://huggingface.co/Supertone/supertonic-3 (révision 3cadd1ee6394adea1bd021217a0e650ede09a323).
Les textes sont écrits comme sayFr() les rend : le test `voix_du_chrono` vérifie que chaque annonce a son enregistrement.
"""
import io, json, pathlib, sys, unicodedata
import numpy as np, onnxruntime as ort, soundfile as sf

SORTIE = pathlib.Path(__file__).resolve().parents[2] / 'web' / 'voix'
VOIX = {'lea': ('F3', 'Léa'), 'hugo': ('M1', 'Hugo'), 'marc': ('M2', 'Marc')}
PASSES, VITESSE = 10, 1.05
allure = lambda t: .82 if len(t) < 24 else .92 if len(t) < 60 else VITESSE    # une annonce courte, en plein effort, se dit posément
U = 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize'.split()
D = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante']

def lettres(n):
    if n < 17: return U[n]
    if n < 20: return 'dix-' + U[n - 10]
    if n < 70:
        d, u = divmod(n, 10)
        return D[d] + ('' if not u else ' et un' if u == 1 else '-' + U[u])
    if n < 80: return 'soixante' + (' et onze' if n == 71 else '-' + lettres(n - 60))
    return 'quatre-vingts' if n == 80 else 'quatre-vingt-' + lettres(n - 80)

def textes(nom):
    t = {'extrait': f"Bonjour, je suis {nom}. Ton prochain rendez-vous est à quatorze heures trente, et il te reste deux tâches. Belle journée !"}
    fixes = ["Go !", "Stop, repos.", "Stop. Dernier repos.", "En garde.", "Prépare-toi.", "Mets les bandes et les gants.",
             "Sac fini. Retire les gants et remonte sur le tapis.", "Retour au calme. Pente à zéro, ralentis.", "Séance terminée. Bravo.", "Pense à boire un peu d'eau."]
    fixes += [f"Go ! Raounde {lettres(n)}." for n in range(1, 9)] + [f"Go ! Tour {lettres(n)}." for n in range(1, 31)]
    fixes += [f"Encore {lettres(n)} minutes." for n in range(5, 90, 5)] + [f"Pente à {lettres(n)} pour cent." for n in range(11)]
    fixes += [f"Tapis à {lettres(v // 10)}{' virgule cinq' if v % 10 else ''} kilomètres heure." for v in range(25, 60, 5)]
    # l'assistant (page Holo) : ce qu'il dit pendant qu'il travaille et ses réponses les plus courtes, dites sans calcul ; avec « Monsieur », et sans titre
    for m in (', Meussieu', ''):    # « Monsieur » écrit normalement devient souvent « monsieu-r » ; sayFr() écrit la même chose
        fixes += [f"Certainement{m}.", f"C'est fait{m}.", f"Voilà qui est réglé{m}.", f"Un instant{m}.", f"Je m'en occupe{m}.", f"Je regarde{m}.", f"Très bien{m}, je n'en fais rien.", f"Entendu{m}.",
                  f"À votre service{m}.", f"Je vous en prie{m}.", f"C'est un plaisir{m}.", f"C'est déjà fait{m}.", f"J'ai annulé la dernière action{m}."]
    return t | {x: x for x in [*fixes, "Rien n'a été modifié."]}

def main(modele, choix):
    m = pathlib.Path(modele); o = ort.SessionOptions(); o.intra_op_num_threads = 4
    S = {k: ort.InferenceSession(str(m / 'onnx' / f'{k}.onnx'), o, providers=['CPUExecutionProvider']) for k in ('duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder')}
    idx = json.loads((m / 'onnx/unicode_indexer.json').read_text('utf-8')); c = json.loads((m / 'onnx/tts.json').read_text('utf-8'))
    sr, hop, dim = c['ae']['sample_rate'], c['ae']['base_chunk_size'] * c['ttl']['chunk_compress_factor'], c['ttl']['latent_dim'] * c['ttl']['chunk_compress_factor']
    # caractères utiles au français (latin, accents décomposés, ponctuation) : l'app n'a pas besoin des autres
    utiles = {i: idx[i] for i in [*range(0x20, 0x250), *range(0x300, 0x370), *range(0x2010, 0x2040)] if i < len(idx) and idx[i] >= 0}

    def parle(t, ttl, dp, graine):
        x = '<fr>' + unicodedata.normalize('NFKD', t) + '</fr>'
        ids = np.array([[idx[ord(ch)] for ch in x]], np.int64); masque = np.ones((1, 1, ids.shape[1]), np.float32)
        d = float(S['duration_predictor'].run(None, dict(text_ids=ids, style_dp=dp, text_mask=masque))[0][0]) / allure(t)
        e = S['text_encoder'].run(None, dict(text_ids=ids, style_ttl=ttl, text_mask=masque))[0]
        n = int(np.ceil(d * sr / hop)); z = np.random.default_rng(graine).normal(0, 1, (1, dim, n)).astype(np.float32); lm = np.ones((1, 1, n), np.float32)
        for i in range(PASSES):
            z = S['vector_estimator'].run(None, dict(noisy_latent=z, text_emb=e, style_ttl=ttl, latent_mask=lm, text_mask=masque, current_step=np.array([i], np.float32), total_step=np.array([PASSES], np.float32)))[0]
        w = S['vocoder'].run(None, dict(latent=z))[0].reshape(-1)[:int(d * sr)]
        fort = np.flatnonzero(abs(w) > abs(w).max() * .012); w = w[max(0, fort[0] - int(sr * .03)):fort[-1] + int(sr * .16)]
        actif = w[abs(w) > .01]; w = w * min(.95 / abs(w).max(), .13 / np.sqrt((actif ** 2).mean())); f = int(sr * .01)
        w[:f] *= np.linspace(0, 1, f); w[-f:] *= np.linspace(1, 0, f)
        b = io.BytesIO(); sf.write(b, w, sr, format='MP3', subtype='MPEG_LAYER_III', bitrate_mode='VARIABLE', compression_level=.55)
        return b.getvalue()

    SORTIE.mkdir(exist_ok=True)
    tout = '--tout' in choix    # sinon, ce qui est déjà enregistré est gardé tel quel
    for k in [c for c in choix if c in VOIX] or list(VOIX):
        style, nom = VOIX[k]; j = json.loads((m / 'voice_styles' / f'{style}.json').read_text('utf-8'))
        T = lambda x: np.array(x['data'], np.float32).reshape(x['dims'])
        ttl, dp = T(j['style_ttl']), T(j['style_dp']); data = bytearray(ttl.tobytes()); h = dict(v=1, sr=sr, hop=hop, dim=dim, vit=VITESSE, idx=utiles, dt=list(ttl.shape), dd=list(dp.shape), ttl=[0, len(data)])
        h['dp'] = [len(data), dp.nbytes]; data += dp.tobytes(); h['clips'] = {}; f = SORTIE / f'{k}.bin'; deja = {}
        if f.exists() and not tout:
            b = f.read_bytes(); n = int.from_bytes(b[:4], 'little'); deja = {c: b[4 + n + o:4 + n + o + l] for c, (o, l) in json.loads(b[4:4 + n])['clips'].items() if c != 'extrait'}
        for i, (cle, t) in enumerate(textes(nom).items()):
            mp3 = deja.get(cle) or parle(t, ttl, dp, 100 + i); h['clips'][cle] = [len(data), len(mp3)]; data += mp3
        e = json.dumps(h, ensure_ascii=False, separators=(',', ':')).encode(); (SORTIE / f'{k}.bin').write_bytes(len(e).to_bytes(4, 'little') + e + data)
        print(k, len(h['clips']), 'enregistrements', round((len(e) + len(data)) / 1e6, 2), 'Mo', flush=True)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:] or list(VOIX))
