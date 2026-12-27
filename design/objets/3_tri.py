"""3. Ce qu'on garde d'Objaverse : licence libre, pas restreint par l'âge, pas choquant. Une ligne par objet dans <travail>/base.jsonl.gz
   (u, nom, mentions, catégories, description abrégée, licence, auteur, triangles, vues, j'aime, vignette, animations).   python -I 3_tri.py <travail>"""
import gzip, glob, json, os, re, sys, unicodedata
T = sys.argv[1]; P = json.load(gzip.open(os.path.join(T, 'paths.json.gz')))
def vignette(m):
    L = sorted((x for x in (m.get('thumbnails') or {}).get('images', []) if x.get('width')), key=lambda x: x['width'])
    for x in L:
        if x['width'] >= 200: return x['url']
    return L[-1]['url'] if L else ''
n = k = 0
with gzip.open(os.path.join(T, 'base.jsonl.gz'), 'wt', encoding='utf8', compresslevel=4) as F:
    for f in sorted(glob.glob(os.path.join(T, 'meta', '*.json.gz'))):
        for u, m in json.load(gzip.open(f)).items():
            n += 1
            if m.get('license') not in ('by', 'by-sa', 'cc0') or m.get('isAgeRestricted') or u not in P: continue
            g = (m.get('archives') or {}).get('glb') or {}
            k += 1; F.write(json.dumps([u, re.sub(r'\s+', ' ', m.get('name') or '').strip(), [t['name'] for t in m.get('tags') or []], [c['name'] for c in m.get('categories') or []],
                re.sub(r'<[^>]+>|\s+', ' ', m.get('description') or '')[:400].strip(), m['license'], (m.get('user') or {}).get('displayName') or (m.get('user') or {}).get('username') or '',
                m.get('faceCount') or 0, m.get('viewCount') or 0, m.get('likeCount') or 0, vignette(m), m.get('animationCount') or 0, 1 if m.get('staffpickedAt') else 0, g.get('textureCount') or 0, m.get('viewerUrl') or '', P[u].split('/')[1]], ensure_ascii=False) + '\n')
print(n, 'objets lus,', k, 'gardés')
