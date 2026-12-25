#!/usr/bin/env python3
"""La voix de l'assistant, calculée sur la machine : le même modèle et les mêmes trois voix que dans l'app, bien plus vite que sur un téléphone.

  voix.py installe    prend les fichiers chez leurs éditeurs, à une version figée, et vérifie chaque empreinte SHA-256 (relançable)
  voix.py             lancé par pont.py quand on ouvre la page de l'assistant, gardé chargé tant que la machine tourne (il occupe 300 Mo)

Entrée : une ligne JSON par phrase, déjà écrite en toutes lettres par l'app : t (texte), v (voix), d (débit), p (passes).
Sortie : quatre octets de longueur, puis le MP3 ; longueur nulle = échec. Le premier envoi, « PRET », annonce que le modèle est chargé.
Rien de ce qui est dit n'est écrit sur le disque ni dans le journal.
"""
import ctypes, hashlib, io, json, os, pathlib, struct, sys, unicodedata, urllib.request, zipfile

ICI = pathlib.Path(os.environ.get('VOIX_DOSSIER') or pathlib.Path.home() / 'voix')
SUP = 'https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/onnx/'
INT = 'https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/resolve/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4/'
PY = 'https://files.pythonhosted.org/packages/'
MODELE = {  # les mêmes fichiers que dans web/index.html (module PV) ; licence OpenRAIL-M, copie dans web/voix/LICENCE.txt
    'dur': (SUP + 'duration_predictor.onnx', 'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db'),
    'enc': (SUP + 'text_encoder.onnx', 'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff'),
    'vec': (INT + 'vector_estimator.int8.onnx', '20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd'),
    'voc': (SUP + 'vocoder.onnx', '085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba')}
ROUES = [  # Python 3.12, x86-64
    (PY + 'a3/81/55845186c20cba59f614991f4065dea148e48eeb9749893768c85ce64327/onnxruntime-1.32.0-cp312-cp312-manylinux_2_28_x86_64.whl', '99e1074c4b2197accd5073052a465361be17b89c093b8ffb6e6bd8f986c52df8'),
    (PY + '99/61/522b973ba38987b22a4a71beaed2ea6ac9fd4f687baaa2bc9a45100625e0/numpy-2.5.5-cp312-cp312-manylinux_2_27_x86_64.manylinux_2_28_x86_64.whl', '704d819265e5d1064d932968e9ee85fff2103ccc78c05b878c06943ba27b8507'),
    (PY + 'e9/97/9ed069751da09c6918bb61a94791b548a4aec004947156812535d7af8c5f/lameenc-1.9.0-cp312-cp312-manylinux2014_x86_64.manylinux_2_17_x86_64.manylinux_2_28_x86_64.whl', '57a4af2c2e8941de9a9a7cbf40200aeb952180558da3aace787e14a45230dffa')]
VOIX = ('lea', 'hugo', 'marc')


def prend(url, sha):
    with urllib.request.urlopen(url, timeout=60) as r:
        b = r.read()
    if hashlib.sha256(b).hexdigest() != sha:
        raise SystemExit('empreinte inattendue : ' + url.rsplit('/', 1)[-1])
    return b


def installe():
    (ICI / 'pret').unlink(missing_ok=True)
    (ICI / 'lib').mkdir(parents=True, exist_ok=True)
    for url, sha in ROUES:
        t = ICI / 'lib' / (sha[:16] + '.pris')
        if not t.exists():
            zipfile.ZipFile(io.BytesIO(prend(url, sha))).extractall(ICI / 'lib')
            t.touch()
    for k, (url, sha) in MODELE.items():
        f = ICI / (k + '.onnx')
        if not f.exists() or hashlib.sha256(f.read_bytes()).hexdigest() != sha:
            p = f.with_suffix('.part')
            p.write_bytes(prend(url, sha))
            p.replace(f)
    m = Moteur()
    assert all(len(m.dit('Bonjour, je suis prêt.', v)) > 4000 for v in VOIX)
    (ICI / 'pret').touch()


class Moteur:
    def __init__(self):
        sys.path.insert(0, str(ICI / 'lib'))
        global np, lameenc
        import lameenc, numpy as np, onnxruntime as ort
        o = ort.SessionOptions()
        o.intra_op_num_threads = 1            # les deux processeurs de la machine partagent un cœur : un seul fil va plus vite (mesuré)
        o.enable_cpu_mem_arena = False
        self.s = {k: ort.InferenceSession(str(ICI / (k + '.onnx')), o, providers=['CPUExecutionProvider']) for k in MODELE}
        self.v = {k: self.empreinte(k) for k in VOIX}

    def empreinte(self, k):
        """web/voix/<k>.bin : la taille de l'en-tête, l'en-tête JSON, puis les données."""
        b = (ICI / (k + '.bin')).read_bytes()
        n = struct.unpack('<I', b[:4])[0]
        h = json.loads(b[4:4 + n])
        lit = lambda c, d: np.frombuffer(b[4 + n + h[c][0]:4 + n + h[c][0] + h[c][1]], np.float32).reshape(h[d])
        return {**{x: h[x] for x in ('sr', 'hop', 'dim', 'vit')}, 'idx': {int(a): i for a, i in (h['idx'].items() if isinstance(h['idx'], dict) else enumerate(h['idx'])) if i is not None and i >= 0}, 'ttl': lit('ttl', 'dt'), 'dp': lit('dp', 'dd')}

    def dit(self, t, voix='lea', debit=1.0, passes=5):
        v, s, f = self.v[voix], self.s, np.float32
        ids = np.array([[v['idx'][ord(c)] for c in '<fr>' + unicodedata.normalize('NFKD', t) + '</fr>' if ord(c) in v['idx']]], np.int64)
        m = np.ones((1, 1, ids.shape[1]), f)
        d = float(s['dur'].run(None, {'text_ids': ids, 'style_dp': v['dp'], 'text_mask': m})[0].ravel()[0]) / ((.84 if len(t) < 24 else v['vit']) * debit)
        e = s['enc'].run(None, {'text_ids': ids, 'style_ttl': v['ttl'], 'text_mask': m})[0]
        n = max(1, int(np.ceil(d * v['sr'] / v['hop'])))
        z, lm = np.random.randn(1, v['dim'], n).astype(f), np.ones((1, 1, n), f)
        for i in range(passes):
            z = s['vec'].run(None, {'noisy_latent': z, 'text_emb': e, 'style_ttl': v['ttl'], 'latent_mask': lm, 'text_mask': m, 'current_step': np.array([i], f), 'total_step': np.array([passes], f)})[0]
        return self.mp3(s['voc'].run(None, {'latent': z})[0].ravel()[:int(d * v['sr'])], v['sr'])

    @staticmethod
    def mp3(w, sr):
        """Silences des bords retirés, même force pour chaque phrase : comme wav() dans l'app."""
        a = np.abs(w)
        pic = float(a.max()) or 1.0
        q = np.flatnonzero(a >= pic * .012)
        w = w[max(0, q[0] - int(sr * .03)):q[-1] + int(sr * .16)]
        a = np.abs(w)
        fort = a[a > .01]
        w = w * min(.95 / pic, .13 / float(np.sqrt((fort ** 2).mean())) if len(fort) else 1)
        k = min(int(sr * .01), len(w) // 2)
        pente = np.linspace(0, 1, k, dtype=np.float32)
        w[:k] *= pente
        w[len(w) - k:] *= pente[::-1]
        e = lameenc.Encoder()
        e.set_bit_rate(96), e.set_in_sample_rate(sr), e.set_channels(1), e.set_quality(5), e.silence()
        return bytes(e.encode((np.clip(w, -1, 1) * 32767).astype('<i2').tobytes()) + e.flush())


def sert():
    sortie = os.fdopen(os.dup(1), 'wb')
    os.dup2(2, 1)                             # rien d'autre que des trames ne sort par là
    envoie = lambda b: (sortie.write(struct.pack('<I', len(b)) + b), sortie.flush())
    m = Moteur()
    m.dit('Un instant.')                      # le premier calcul est plus lent : autant qu'il soit fait
    ctypes.CDLL(None).mlockall(5)             # le modèle reste en mémoire vive (limite accordée par installer.sh) : sinon le système le range dès que l'outil de Google démarre, et chaque phrase attend qu'il revienne
    envoie(b'PRET')
    for l in sys.stdin:
        try:
            d = json.loads(l)
            envoie(m.dit(str(d['t'])[:400], d['v'] if d.get('v') in VOIX else 'lea', min(1.4, max(.8, float(d.get('d') or 1))), min(8, max(5, int(d.get('p') or 5)))))
        except Exception as e:
            print(type(e).__name__, file=sys.stderr)
            envoie(b'')


if __name__ == '__main__':
    installe() if sys.argv[1:] == ['installe'] else sert()
