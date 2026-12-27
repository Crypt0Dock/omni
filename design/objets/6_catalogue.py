"""6. Le catalogue choisi à l'œil.   python -I -X utf8 6_catalogue.py [<travail>]
   Sans <travail> : repart de choix.txt et de cat.json, assez pour appliquer retouches.txt ou un nom corrigé (un objet nouveau, lui, demande <travail>).
   Lit <travail>/choix/{etoile,plus,encore,reste}.txt, écrits en regardant les planches : « catégorie: numéros, du plus beau au moins beau ».
   « a>b: 3 » : le numéro 3 de la ligne a est en fait un b ; « a>b = noms | anglais: 3 » donne en plus son nom à b, qui n'existait pas.
   Écrit choix.txt (les décisions, par identifiant : c'est lui qui est gardé dans le dépôt) puis web/objets/cat.json (format : l'en-tête de web/holo/objets-cat.js)."""
import sys; sys.path[:0] = [__import__('os').path.dirname(__import__('os').path.abspath(__file__))]
from commun import *
T = sys.argv[1] if len(sys.argv) > 1 else ''; DEF, ORDRE, PRIS, AILL = {}, [], {}, {}
def connus(): # les objets du catalogue tel qu'il est
    import base64; J = json.load(open(os.path.join(ICI, '..', '..', 'web', 'objets', 'cat.json'), encoding='utf8')); R = {}
    for c in J['c']:
        for x in c[3]: u = base64.urlsafe_b64decode(x[0] + '==').hex(); R[u] = dict(dos='000-%03d' % x[1], lic=LICS[x[2]], ko=x[3], tri=x[4], aut=J['a'][x[5]])
    return R
B = base(T) if T else connus()
def defini(k, fr, en):
    if k not in DEF: ORDRE.append(k)
    if fr != ['=']: DEF[k] = (fr, en)
for f in ('lvis-fr.txt', 'plus-fr.txt', 'encore-fr.txt'):
    for k, et, fr, en in lit(f):
        if fr != ['-']: defini(k, fr, en or [re.sub(r'_', ' ', re.sub(r'_?\(.*?\)', '', k))])
for lot in ('etoile', 'plus', 'encore', 'reste'):
    f = os.path.join(T, 'choix', lot + '.txt')
    if not os.path.exists(f): continue
    J = json.load(open(f[:-3] + 'json'))
    for l in open(f, encoding='utf8'):
        l = l.strip()
        if not l: continue
        q, _, n = l.rpartition(':'); q, _, d = q.partition(' = '); a, _, b = q.strip().partition('>')
        if d: x = d.split(' | '); defini(b, [y.strip() for y in x[0].split(';')], [y.strip() for y in x[1].split(';')])
        U = [J[a][int(i) - 1] for i in n.split()]
        if b and b not in DEF: sys.exit('inconnue : ' + l)
        (AILL if b else PRIS).setdefault(b or a, []).extend(U)
if not T:
    for l in open(os.path.join(ICI, 'choix.txt'), encoding='utf8'):
        if l[0] == '#': continue
        q, _, U = l.strip().rpartition(' : '); k, _, d = q.partition(' = '); fr, _, en = d.partition(' | '); defini(k, fr.split('; '), en.split('; ')); PRIS[k] = U.split()
# les retouches faites après avoir ouvert les fichiers : « u » à écarter, « catégorie: u … » mis en tête, et la pose des modèles couchés ou retournés
NON, TETE, POSE, FUS, FAUX, TROP = set(), {}, {}, {}, [], set()
f = os.path.join(ICI, 'retouches.txt')
if os.path.exists(f):
    for l in open(f, encoding='utf8'):
        l = l.split('#')[0].strip()
        if not l: continue
        if l[0] == '-': NON.add(l[1:].strip())
        elif l[0] == '+': # une catégorie de plus
            q, _, n = l[1:].rpartition(':'); k, _, d = q.partition(' = '); x = d.split(' | '); defini(k.strip(), [y.strip() for y in x[0].split(';')], [y.strip() for y in x[1].split(';')]); PRIS.setdefault(k.strip(), []).extend(n.split())
        elif l[0] == '=': a, b = l[1:].split(); FUS[a] = b
        elif l[0] == '!': TROP |= {m.strip() for m in l[1:].split(';')} # un nom français plus large que l'objet
        elif l[0] == '~': x, _, b = l[1:].partition(' > '); FAUX.extend((m.strip(), b.strip()) for m in x.split(';')) # un mot anglais de recherche, pas un nom
        elif l[0] == '@': u, *p = l[1:].split(); POSE[u] = [float(x) for x in p]
        else: k, _, v = l.partition(':'); TETE[k.strip()] = v.split()
for a, b in FUS.items() if T else (): # le plus beau de chacune, tour à tour
    x, y = PRIS.pop(a, []) + AILL.pop(a, []), PRIS.get(b, []); PRIS[b] = [u for i in range(max(len(x), len(y))) for u in (y[i:i + 1] + x[i:i + 1])]
    DEF[b] = (list(dict.fromkeys(DEF[b][0] + DEF[a][0])), list(dict.fromkeys(DEF[b][1] + DEF[a][1])))
S = open(os.path.join(ICI, 'choix.txt'), 'w', encoding='utf8', newline='\n'); S.write('# Écrit par 6_catalogue.py : catégorie = noms français | noms anglais : objets choisis à l\'œil, le plus beau en tête\n')
A, C, vus, sens = {}, [], set(), {}
for k in ORDRE:
    U = [u for u in dict.fromkeys(TETE.get(k, []) + PRIS.get(k, []) + AILL.get(k, [])) if u in B and u not in NON][:8]
    if not U: continue
    fr, en = DEF[k]; n = k.replace('_', ' ') # le mot anglais seul (« guitar »), en plus des recherches
    if not re.search(r'[(\d]|generic|animal|toy', n) and n not in en: en = en + [n]
    en = [e for e in en if not any(e == m and k != b for m, b in FAUX)]
    fr = [x for i, x in enumerate(fr) if not i or x not in TROP] # jamais le premier : c'est celui de la catégorie
    S.write('%s = %s | %s : %s\n' % (k, '; '.join(fr), '; '.join(en), ' '.join(U))); L = []
    for u in U:
        o = B[u]; x = [court(u), int(o['dos'][-3:]), LICS.index(o['lic']), o['ko'], o['tri'], A.setdefault(o['aut'].strip()[:60], len(A))]
        if u in POSE: x.append(POSE[u])
        L.append(x); vus.add(u)
    C.append([';'.join(fr), ';'.join(en), 95, L])
    for m in fr: sens.setdefault(cle(re.sub(r' \(.*\)$', '', m)), []).append((k, m))
S.close(); os.makedirs(os.path.join(ICI, '..', '..', 'web', 'objets'), exist_ok=True); f = os.path.join(ICI, '..', '..', 'web', 'objets', 'cat.json')
json.dump({'a': list(A), 'c': C}, open(f, 'w', encoding='utf8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
print(len(C), 'catégories,', sum(len(c[0].split(';')) for c in C), 'noms français,', len(vus), 'objets,', len(A), 'auteurs,', os.path.getsize(f) // 1024, 'Ko')
print('un mot, plusieurs catégories :', {m: v for m, v in sens.items() if len({k for k, _ in v}) > 1})
