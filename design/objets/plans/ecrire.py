"""Reconstruit les plans écrits ici et les range dans web/holo/plans.json. Les autres plans du fichier ne bougent pas.   python design/objets/plans/ecrire.py [clé…]"""
import json, pathlib, sys
ICI = pathlib.Path(__file__).resolve().parent; sys.path.insert(0, str(ICI)); F = ICI.parents[2] / 'web/holo/plans.json'
J = json.loads(F.read_text(encoding='utf-8')); L = J['plans']
for f in sorted(ICI.glob('*.py')):
    if f.stem in ('outils', 'ecrire'): continue
    for g in __import__(f.stem).PLANS:
        p = g()
        if len(sys.argv) > 1 and p['cles'][0] not in sys.argv[1:]: continue
        k = next((i for i, x in enumerate(L) if x['cles'][0] == p['cles'][0]), None)
        if k is None: L.append(p)
        else: L[k] = p
        print(p['cles'][0], len(p['lignes']) - 1, 'lignes,', sum(1 for l in p['lignes'] if l.get('dedans')), 'dedans')
net = json.dumps(J, ensure_ascii=False, separators=(',', ':')).replace('{"cles"', '\n{"cles"').replace(',{"f"', ',\n{"f"').replace(',{"titre"', ',\n{"titre"')
F.write_bytes((net + '\n').encode('utf-8'))
