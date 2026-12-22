"""Aperçus des trois accueils (web/accueil/<id>.webp), pris dans l'app avec la journée fictive.
À relancer quand une scène change :  python design/marque/apercus.py"""
import base64, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tests'))
from banc import *
VUES = {'monolithes': 2.3, 'mercure': 0, 'calibre': 0}
with serveur(RACINE / 'web') as base, sync_playwright() as pw:
    b = navigateur(pw)
    for nom, v in VUES.items():
        ctx, p = ouvrir(b, base, None, 'ip', 'chrome', '#aujourdhui', attente=300, fixed=True, demo=True)
        p.evaluate('t=>OrynTest.accueil(t)', nom)
        p.wait_for_function("t=>OrynTest.AC.etat().cur===t&&document.querySelector('#roScene.pret')", arg=nom, timeout=20000)
        p.add_style_tag(content='.ro-hd,.ro-mode,.ro-ret,.toast,.gyro,#toast{opacity:0!important}')
        p.wait_for_timeout(2500)
        if v: p.evaluate("v=>{const e=document.getElementById('roVoy');e.value=v*4;e.dispatchEvent(new Event('input'))}", v); p.wait_for_timeout(2500)
        im = p.screenshot(type='png', clip={'x': 12, 'y': 112, 'width': 366, 'height': 488})
        w = p.evaluate("""async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=document.createElement('canvas');c.width=360;c.height=480;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(i,0,0,360,480);return c.toDataURL('image/webp',.82).split(',')[1]}""", base64.b64encode(im).decode())
        (RACINE / 'web' / 'accueil' / f'{nom}.webp').write_bytes(base64.b64decode(w)); print(nom, len(w) * 3 // 4); ctx.close()
    b.close()
