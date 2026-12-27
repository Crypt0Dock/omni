"""1. Les métadonnées d'Objaverse (160 fichiers, 0,6 Go), rangées dans <travail>/meta. Quatre à la fois, reprise possible.
   python -I 1_meta.py <travail>"""
import concurrent.futures as F, gzip, os, sys, time, urllib.request
D = os.path.join(sys.argv[1], 'meta'); os.makedirs(D, exist_ok=True)
U = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/metadata/000-%03d.json.gz'
def un(i):
    f = os.path.join(D, '%03d.json.gz' % i)
    if os.path.exists(f): return 0
    for k in range(6):
        try:
            r = urllib.request.Request(U % i, headers={'User-Agent': 'python-urllib'})
            b = urllib.request.urlopen(r, timeout=90).read(); gzip.decompress(b)
            open(f + '.tmp', 'wb').write(b); os.replace(f + '.tmp', f); return len(b)
        except Exception as e: print(i, e, flush=True); time.sleep(3 * (k + 1))
    return -1
with F.ThreadPoolExecutor(4) as P:
    for i, n in enumerate(P.map(un, range(160))): print(i, n, flush=True)
