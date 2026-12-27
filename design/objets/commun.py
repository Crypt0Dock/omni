"""Ce que partagent les scripts : les dossiers, la lecture d'une seule traite, le tri de ce qui choque, la note de qualité."""
import gzip, json, math, os, pickle, re, sys, unicodedata
ICI = os.path.dirname(os.path.abspath(__file__))
def nz(s): return re.sub(r'\s+', ' ', ''.join(c for c in unicodedata.normalize('NFD', s.lower().replace('œ', 'oe').replace('æ', 'ae').replace('’', "'")) if unicodedata.category(c) != 'Mn')).strip()
def mots(s): return [w for w in re.split(r'[^a-z0-9]+', nz(re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', s))) if w]
BRUIT = re.compile(r'\b(?:low ?poly|lowpoly|high ?poly|free|download|3d|model|game ?ready|gameready|pbr|asset|props?|scan|scanned|photogrammetry|realistic|final|test|v?\d{1,2}|new|hd|4k|2k|textured|updated?|version|wip|remake|the|a|an|animated|rigged|highpoly|midpoly|obj|fbx|blender|maya)\b')
def propre(s): return re.sub(r'\s+', ' ', BRUIT.sub(' ', ' '.join(mots(s)))).strip() or ' '.join(mots(s))
# sexuel, haineux, cru, ou une vraie personne en petite tenue : dans le nom, une mention ou la description, l'objet n'existe pas pour nous
CRU = re.compile(r"\b(?:nud(?:e|es|ity|ist)|naked|topless|nsfw|sex|sexy|sexual\w*|porn\w*|hentai|ecchi|ahegao|erotic\w*|boobs?|busty|tits|breasts?|nipples?|penis\w*|dicks?|cock ?ring|phall\w*|dildos?|vibrator|vagina\w*|vulva\w*|clitor\w*|genital\w*|anus|butt ?plug|buttocks|bdsm|bondage|fetish\w*|lingerie|bikini|panties|thong|stripper|pole ?dancer|escort|hooker|whore|slut|milf|thicc|waifu|loli(?:con|ta)?|shota|futa\w*|succubus|playboy|condoms?|nazi\w*|hitler|himmler|swastika|hakenkreuz|third ?reich|waffen|gestapo|wehrmacht|\bss (?:officer|soldier|helmet)|kkk|ku ?klux|white ?power|isis flag|daesh|terroris\w*|racis\w*|holocaust|auschwitz|corpses?|cadavers?|dead ?bod\w*|autops\w*|gore|gory|decapitat\w*|behead\w*|severed|mutilat\w*|suicide|hanged|torture|wounds?|poop|turd|shit\w*|fuck\w*|piss|feces|excrement)\b")
# plusieurs objets, ou un décor : on veut une chose seule
LOT = re.compile(r"\b(?:packs?|sets?|collections?|bundles?|kits?|assets?|scenes?|dioramas?|environment|level|map|village|rooms?|bedroom|bathroom|kitchen|interior|office|apartment|landscape|terrain|props|various|assorted|modular|variations?|exhibition|gallery|store|shop|street|city|town|battle|vs|and|with|on)\b")
def base(T):
    """la base allégée : ≤ 6 Mo et ≤ 200 000 triangles, avec le vrai poids. Première lecture : deux minutes, puis gardée."""
    f = os.path.join(T, 'utile.pickle')
    if os.path.exists(f): return {u: o for u, o in pickle.load(open(f, 'rb')).items() if len(u) == 32}
    P = {}
    for i in range(160): P.update(json.load(open(os.path.join(T, 'poids', '%03d.json' % i))))
    B = {}
    for l in gzip.open(os.path.join(T, 'base.jsonl.gz'), 'rt', encoding='utf8'):
        u, nom, tags, cats, desc, lic, aut, tri, vues, aime, vig, anim, pick, tex, page, dos = json.loads(l); ko = P.get(u, 0) / 1024
        if len(u) != 32: continue # deux cents identifiants d'une autre forme
        if not 3 < ko <= 6144 or not 12 <= tri <= 200000 or not vig or not nom: continue
        if CRU.search(nz(nom.replace('_', ' ')) + ' | ' + nz(' | '.join(tags)).replace('_', ' ') + ' | ' + nz(desc)): continue
        B[u] = dict(u=u, nom=nom, tags=tags, cats=cats, desc=desc, lic=lic, aut=aut, tri=tri, vues=vues, aime=aime, vig=vig, anim=anim, pick=pick, tex=tex, dos=dos, ko=round(ko))
    pickle.dump(B, open(f, 'wb')); return B
def auteur(a): # un pseudonyme qui est une adresse de messagerie : on n'en garde que le nom
    return re.sub(r'^([^@\s]+)@[\w-]+(?:\.[\w-]+)+$', r'\1', str(a).strip())[:60]
def beau(o, q=''):
    """la beauté, d'après ceux qui l'ont vu : les « j'aime » d'abord, un peu les vues ; des textures ; ni trop lourd, ni une scène"""
    n = 1.5 * math.log2(1 + o['aime']) + .35 * math.log2(1 + o['vues']) + (3 if o['pick'] else 0) + (1.2 if o['tex'] else 0)
    n -= max(0, o['ko'] - 2500) / 1500; n -= 1.5 if o['tri'] < 300 else 0; t = nz(o['nom'].replace('_', ' ')); t = t.replace(q, ' ') if q else t
    if LOT.search(t): n -= 5
    if re.search(r'\blow ?-?poly\b|\blowpoly\b|\bvoxel|\bminecraft|\bstylized|\bcartoon|\bps1\b', t + ' ' + ' '.join(o['tags'])): n -= 2.5
    return n
# ---------- la clé d'un nom : la même qu'au début de web/holo/objets-cat.js (tests/recette.py le vérifie) ----------
PETIT = set('un une le la les l d de du des a au aux en et'.split()); PLUR = {'yeux': 'oeil', 'travaux': 'travail', 'vitraux': 'vitrail', 'aieux': 'aieul'}
def cle(s, petit=PETIT):
    L = [w for w in re.split(r'[^a-z0-9]+', nz(s)) if w]; g = [w for w in L if w not in petit]
    return ' '.join(PLUR.get(w) or (re.sub(r'[sx]$', '', w) if len(w) > 3 else w) for w in (g or L))
def cleEn(s): return 'en:' + ' '.join(sorted(cle(re.sub(r' \(.*\)$', '', s), {'a', 'an', 'the', 'of', 'and', 's'}).split(' ')))
def seau(k):
    h = 2166136261
    for c in k.encode('utf-16-le')[::2]: h = (h ^ c) * 16777619 & 0xffffffff
    return '%x' % (h % 16)
LICS = ['by', 'by-sa', 'cc0']
def court(u):
    import base64; return base64.urlsafe_b64encode(bytes.fromhex(u)).decode().rstrip('=')
def lit(f): # (catégorie, courante ?, noms français, recherches anglaises)
    for l in open(os.path.join(ICI, f), encoding='utf8'):
        l = l.strip()
        if not l or l[0] == '#': continue
        k, v = l.split(' = ', 1); et = k[0] == '*'; k = k.lstrip('*'); a = [x.strip() for x in (v + ' ').split(' |')]
        yield k, et, [x.strip() for x in a[0].split(';')], [x.strip() for x in a[1].split(';')] if len(a) > 1 and a[1] else []
