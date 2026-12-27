"""5. Les noms de l'index étendu : ce que disent les noms des objets, mis en face de Wikipédia, qui donne le nom français. Tout se fait ici, à partir de trois fichiers publics.
   À poser dans <travail>/wiki (https://dumps.wikimedia.org/frwiki/latest/) : frwiki-latest-{langlinks,page,redirect,page_props}.sql.gz
   python -I -X utf8 5_termes.py <travail>   Écrit <travail>/termes.json { terme anglais: [titre anglais, titre français, élément Wikidata, langues, [autres noms français]] }, puis demande à Wikidata, cinquante par
   cinquante, ce qu'est chaque chose (« ville », « film », « acteur ») : <travail>/quoi.json. Reprise possible."""
import sys; sys.path[:0] = [__import__('os').path.dirname(__import__('os').path.abspath(__file__))]
from commun import *
import collections, time, urllib.parse, urllib.request
T = sys.argv[1]; F, Q = os.path.join(T, 'termes.json'), os.path.join(T, 'quoi.json')
def termes(B, seuil=5):
    """un terme : le nom entier de l'objet, ou le bout d'un nom que ses mentions répètent. { terme: [(note, objet, force)] }"""
    R = {}
    for u, o in B.items():
        q = beau(o)
        if q < seuil: continue
        w = propre(o['nom']).split(); tg = {' '.join(mots(t)) for t in o['tags']}; S = {}
        if 1 <= len(w) <= 5: S[' '.join(w)] = 2
        for n in (1, 2, 3, 4):
            for i in range(len(w) - n + 1):
                g = ' '.join(w[i:i + n])
                if g in tg: S[g] = max(S.get(g, 0), 1 if i + n == len(w) else 0)
        for g, s in S.items():
            if len(g) > 2 and re.search('[a-z]{2}', g): R.setdefault(g, []).append((round(q + 2 * s, 2), u, s))
    return R
CH = rb"'((?:[^'\\]|\\.)*)'"; clair = lambda b: re.sub(r'\\(.)', r'\1', b.decode('utf8', 'replace')).replace('_', ' ')
def lignes(nom, motif):
    R = re.compile(motif)
    for l in gzip.open(os.path.join(T, 'wiki', 'frwiki-latest-%s.sql.gz' % nom), 'rb'):
        if l.startswith(b'INSERT') or l[:1] == b'(': yield from R.finditer(l)
def sansP(t): return re.sub(r' \(.*\)$', '', t)
def noms(C):
    veut = set(C); veut |= {re.sub(r'\bs$', '', t) for t in C}; A, n, d = {}, collections.Counter(), time.time()
    for m in lignes('langlinks', rb"\((\d+),'([a-z\-]+)'," + CH + rb'\)'):
        i = int(m[1]); n[i] += 1
        if m[2] == b'en':
            t = clair(m[3])
            if ':' in t[:12] or '#' in t: continue
            k = ' '.join(mots(sansP(t).replace("'s", 's').replace('’s', 's')))
            if k in veut: A[i] = (k, t)
    n = {i: n[i] for i in A}; print(len(A), 'articles reconnus', round(time.time() - d), 's', flush=True)
    vers = collections.defaultdict(list)
    for m in lignes('redirect', rb"\((\d+),0," + CH + rb",(?:NULL|'[^']*'),(?:NULL|" + CH + rb')\)'):
        if not m[3]: vers[clair(m[2])].append(int(m[1]))
    print(len(vers), 'renvois', round(time.time() - d), 's', flush=True); titre, ren = {}, {}
    for m in lignes('page', rb'\((\d+),0,' + CH + rb',([01]),'):
        i = int(m[1])
        if i in A: titre[i] = clair(m[2])
        elif m[3] == b'1': ren[i] = m[2]
    print(len(titre), 'titres', round(time.time() - d), 's', flush=True); hom, qid = set(), {}
    for m in lignes('page_props', rb"\((\d+),'(disambiguation|wikibase_item)'," + CH):
        i = int(m[1])
        if i in A: hom.add(i) if m[2] == b'disambiguation' else qid.__setitem__(i, m[3].decode())
    R = {}
    for i, (k, t) in sorted(A.items(), key=lambda x: -n[x[0]]): # le plus connu d'abord ; un nom entre parenthèses passe après
        if i in hom or i not in titre: continue
        x = [t, titre[i], qid.get(i, ''), n[i], [clair(ren[j]) for j in vers.get(titre[i], []) if j in ren][:40]]; R.setdefault(k, []).append(x)
    json.dump(R, open(F, 'w', encoding='utf8'), ensure_ascii=False); print(len(R), 'noms,', sum(len(v) for v in R.values()), 'articles', round(time.time() - d), 's')
def quoi():
    R = json.load(open(F, encoding='utf8')); D = json.load(open(Q, encoding='utf8')) if os.path.exists(Q) else {}
    L = [q for q in dict.fromkeys(x[2] for v in R.values() for x in v[:3] if x[2]) if q not in D]; print(len(L), 'à demander', flush=True)
    for i in range(0, len(L), 50):
        d = urllib.parse.urlencode(dict(action='wbgetentities', format='json', ids='|'.join(L[i:i + 50]), props='descriptions', languages='en', maxlag=5)).encode()
        for k in range(8):
            try:
                r = json.load(urllib.request.urlopen(urllib.request.Request('https://www.wikidata.org/w/api.php', d, headers={'User-Agent': 'index-objets-3d/1.0 (hors ligne, une demande a la fois)'}), timeout=60))
                if 'error' in r: raise OSError(r['error'].get('code'))
                for q, e in r.get('entities', {}).items(): D[q] = e.get('descriptions', {}).get('en', {}).get('value', '')
                break
            except Exception as e: print(e, flush=True); time.sleep(int(getattr(e, 'headers', {}).get('Retry-After') or 0) or 10 * (k + 1))
        if i % 1000 == 0: json.dump(D, open(Q, 'w', encoding='utf8'), ensure_ascii=False); print(i, flush=True)
        time.sleep(.6)
    json.dump(D, open(Q, 'w', encoding='utf8'), ensure_ascii=False); print(len(D), 'descriptions')
if __name__ == '__main__':
    if '-quoi' not in sys.argv: noms(termes(base(T)))
    quoi()
