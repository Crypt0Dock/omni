"""2. Le vrai poids de chaque GLB (celui des métadonnées est faux une fois sur deux) : l'API de liste de Hugging Face, 5 pages par dossier.
   500 demandes au plus par 5 minutes : on reste dessous. Reprise possible.   python -I 2_poids.py <travail>"""
import gzip, json, os, re, sys, time, urllib.request
D = os.path.join(sys.argv[1], 'poids'); os.makedirs(D, exist_ok=True)
A = 'https://huggingface.co/api/datasets/allenai/objaverse/tree/main/glbs/000-%03d?limit=1000'
for i in range(160):
    f = os.path.join(D, '%03d.json' % i)
    if os.path.exists(f): continue
    u, S = A % i, {}
    while u:
        for k in range(8):
            try:
                r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'python-urllib'}), timeout=60); L = json.load(r); break
            except Exception as e: print(i, e, flush=True); time.sleep(20 * (k + 1))
        for x in L: S[x['path'].split('/')[-1][:-4]] = x['size']
        m = re.search(r'<([^>]+)>; rel="next"', r.headers.get('Link') or ''); u = m and m[1]; time.sleep(.45)
    json.dump(S, open(f + '.tmp', 'w')); os.replace(f + '.tmp', f); print(i, len(S), flush=True)
