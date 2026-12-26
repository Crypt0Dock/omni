"""Aperçus des trois accueils (web/accueil/<id>.webp), pris dans l'app avec la journée fictive.
À relancer quand une scène change :  python design/marque/apercus.py"""
import base64, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tests'))
from banc import *
# l'heure à laquelle chaque scène est la plus parlante : la nuit approche, le soleil est bas
VUES = {'revolution': ('14:52', 112), 'maree': ('16:28', 144), 'boreale': ('16:28', 144)}   # et le haut du cadre : les catégories entières, noms compris
with serveur(RACINE / 'web') as base, sync_playwright() as pw:
    b = navigateur(pw)
    for nom, (v, y) in VUES.items():
        ctx, p = ouvrir(b, base, None, 'ip', 'chrome', '#aujourdhui', attente=300, now=f'2026-12-22T{v}:00+01:00', demo=True)
        p.evaluate('t=>OrynTest.accueil(t)', nom)
        p.wait_for_function("t=>OrynTest.AC.etat().cur===t&&document.querySelector('#roScene.pret')", arg=nom, timeout=20000)
        p.add_style_tag(content='.ro-hd,.ro-car,.ro-all,.ro-mode,.ro-ret,.toast,.gyro,#toast{opacity:0!important}')
        p.wait_for_timeout(3000)
        im = p.screenshot(type='png', clip={'x': 0, 'y': y, 'width': 390, 'height': 520})
        w = p.evaluate("""async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=document.createElement('canvas');c.width=360;c.height=480;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(i,0,0,360,480);return c.toDataURL('image/webp',.82).split(',')[1]}""", base64.b64encode(im).decode())
        (RACINE / 'web' / 'accueil' / f'{nom}.webp').write_bytes(base64.b64decode(w)); print(nom, len(w) * 3 // 4); ctx.close()
    b.close()
