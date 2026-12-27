"""4. Les candidats de chaque catégorie, en planches de vignettes à regarder.   python -I 4_planches.py <travail> etoile|plus|reste|encore [n par catégorie]
   Écrit <travail>/choix/<lot>.json { catégorie: [u, …] } et <travail>/planches/<lot>-NN.jpg : une ligne par catégorie, les candidats de 1 à n, de gauche à droite."""
import concurrent.futures as F, io, json, gzip, os, re, sys, time, urllib.request, urllib.error
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.join(sys.argv[1], 'py')]
from commun import *; from PIL import Image, ImageDraw, ImageFont
T = sys.argv[1]
def vignette(o, L=0, H=0):
    """rangée en 280 × 210 ; un fichier vide veut dire « n'existe plus »"""
    f = os.path.join(T, 'vign', o['u'] + '.jpg'); os.makedirs(os.path.dirname(f), exist_ok=True)
    if not os.path.exists(f):
        for k in range(4):
            try:
                b = urllib.request.urlopen(urllib.request.Request(o['vig'], headers={'User-Agent': 'python-urllib'}), timeout=30).read()
                im = Image.open(io.BytesIO(b)).convert('RGB'); w, h = im.size; r = max(280 / w, 210 / h); im = im.resize((round(w * r), round(h * r)), Image.BICUBIC); w, h = im.size
                im.crop(((w - 280) // 2, (h - 210) // 2, (w + 280) // 2, (h + 210) // 2)).save(f, quality=88); break
            except urllib.error.HTTPError as e:
                if e.code in (403, 404, 410): open(f, 'wb').close(); break
                time.sleep(2 + 4 * k)
            except Exception: time.sleep(1 + 2 * k)
        else: return None
    if not os.path.getsize(f): return None
    return Image.open(f).resize((L, H), Image.BICUBIC) if L else True
NOMS = {}
def indexe(B):
    for u, o in B.items():
        w = propre(o['nom']).split(); W = ' '.join(mots(o['nom'])).split()
        for L in (w, W):
            for i in range(max(0, len(L) - 4), len(L)): NOMS.setdefault(' '.join(L[i:]), {})[u] = 1
            for n in range(1, 4): NOMS.setdefault(' '.join(L[:n]), {}).setdefault(u, 0)
def candidats(B, lvu, Q, n):
    """les objets rangés là à la main par Allen AI, et ceux dont le nom est la recherche, commence ou finit par elle"""
    R = {}; Q = [' '.join(mots(q)) for q in Q]
    for u in lvu:
        if u in B: R[u] = beau(B[u], Q[0]) + 1
    for i, q in enumerate(Q):
        for u, bout in NOMS.get(q, {}).items():
            o = B[u]; p = propre(o['nom']); s = beau(o, q) + (3 if p == q else 2 if bout else -3) + (1.5 if u in R else 0) - (.4 * i if len(Q) > 1 else 0) + (1 if any(' '.join(mots(t)) == q for t in o['tags']) else 0)
            R[u] = max(R.get(u, -99), s)
    S, par = [], {}
    for u in sorted(R, key=lambda u: -R[u]):
        a = B[u]['aut']; par[a] = par.get(a, 0) + 1
        if par[a] <= 2: S.append(u)
        if len(S) >= 2 * n + 4: break
    return S
MOTS = {}
def large(B, Q, non, n):
    """deuxième passe : la recherche peut être n'importe où dans le nom, ou être une mention ; jamais avec un mot interdit"""
    if not MOTS:
        for u, o in B.items():
            w = {x for x in mots(o['nom'])}
            for x in w | {x[:-1] for x in w if x[-1] == 's'}: MOTS.setdefault(x, set()).add(u)
            for t in o['tags']: MOTS.setdefault('#' + ' '.join(sorted(mots(t))), set()).add(u)
    R = {}; non = set(non)
    for i, q in enumerate(Q):
        q = mots(q); dans = set.intersection(*(MOTS.get(x, set()) for x in q)) if q else set()
        for u in dans | MOTS.get('#' + ' '.join(sorted(q)), set()):
            w = mots(B[u]['nom'])
            if non & set(w): continue
            R[u] = max(R.get(u, -99), beau(B[u]) + (max(0, 4 - .3 * (len(w) - len(q))) if u in dans else 0) - .4 * i)
    S, par = [], {}
    for u in sorted(R, key=lambda u: -R[u]):
        a = B[u]['aut']; par[a] = par.get(a, 0) + 1
        if par[a] <= 2: S.append(u)
        if len(S) >= 2 * n + 4: break
    return S
def planches(B, C, nom, N, L=124, H=93, PAR=16):
    with F.ThreadPoolExecutor(12) as P: ok = {u for u, v in P.map(lambda u: (u, vignette(B[u])), {u for c in C for u in c[2]}) if v}
    C = [(k, fr, [u for u in l if u in ok][:N]) for k, fr, l in C]
    os.makedirs(os.path.join(T, 'choix'), exist_ok=True); os.makedirs(os.path.join(T, 'planches'), exist_ok=True)
    json.dump({k: l for k, fr, l in C}, open(os.path.join(T, 'choix', nom + '.json'), 'w'))
    p1, p2 = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 14), ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 10); M = 112
    for s in range(0, len(C), PAR):
        im = Image.new('RGB', (M + L * N, H * min(PAR, len(C) - s)), (16, 16, 20)); d = ImageDraw.Draw(im)
        for j, (k, fr, l) in enumerate(C[s:s + PAR]):
            y = j * H; ll = ['']
            for w in re.split(r'[ -]', fr[0]):
                if len(ll[-1]) + len(w) > 12: ll.append(w)
                else: ll[-1] = (ll[-1] + ' ' + w).strip()
            for q, x in enumerate(ll[:4]): d.text((4, y + 5 + q * 16), x, font=p1, fill=(255, 255, 255))
            d.text((4, y + H - 15), k[:20], font=p2, fill=(150, 150, 160))
            for i, u in enumerate(l):
                x = M + i * L; im.paste(vignette(B[u], L - 1, H - 1), (x, y)); d.rectangle((x, y, x + 12, y + 14), fill=(0, 0, 0)); d.text((x + 2, y - 1), str((i + 1) % 10), font=p1, fill=(255, 220, 90))
                d.rectangle((x + L - 24, y + H - 13, x + L - 1, y + H - 1), fill=(0, 0, 0)); d.text((x + L - 22, y + H - 13), '%.1fM' % (B[u]['ko'] / 1024), font=p2, fill=(200, 200, 210))
            d.line((0, y + H - 1, im.width, y + H - 1), fill=(90, 90, 100))
        im.save(os.path.join(T, 'planches', '%s-%02d.jpg' % (nom, s // PAR)), quality=85)
    print(len(C), 'catégories,', sum(len(c[2]) for c in C), 'vignettes ; sans rien :', [c[0] for c in C if not c[2]])
if __name__ == '__main__':
    LOTN, N = sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 8
    B = base(T)
    if LOTN.startswith('='): # =etoile : les mêmes candidats, redessinés
        j = json.load(open(os.path.join(T, 'choix', LOTN[1:] + '.json'))); fr = {k: f for q in ('lvis-fr.txt', 'plus-fr.txt') for k, e, f, p in lit(q)}; planches(B, [(k, fr.get(k, [k]), l) for k, l in j.items()], LOTN[1:], N); sys.exit()
    if LOTN == 'encore':
        fr = {k: f for q in ('lvis-fr.txt', 'plus-fr.txt') for k, e, f, p in lit(q)}; C = []
        for l in open(os.path.join(ICI, 'encore-fr.txt'), encoding='utf8'):
            if l.strip() and l[0] != '#': k, v = l.strip().split(' = ', 1); a = [x.strip() for x in (v + ' ').split(' |')]; C.append((k, fr[k] if a[0] == '=' else [x.strip() for x in a[0].split(';')], large(B, [x.strip() for x in a[1].split(';')], (a[2] if len(a) > 2 else '').split(), N)))
        planches(B, C, 'encore', N); sys.exit()
    lv = json.load(gzip.open(os.path.join(T, 'lvis.json.gz'))); indexe(B); C = []
    for k, et, fr, plus in lit('plus-fr.txt' if LOTN == 'plus' else 'lvis-fr.txt'):
        if fr == ['-'] or LOTN != 'plus' and et != (LOTN == 'etoile'): continue
        C.append((k, fr, candidats(B, lv.get(k, []) if LOTN != 'plus' else [], plus or [re.sub(r'_', ' ', re.sub(r'_?\(.*?\)', '', k))], N)))
    planches(B, C, LOTN, N)
