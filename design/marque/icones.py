"""Refait web/icons/icon-{512,192,180}.png depuis icone.html (rendu 1024 px réduit). À lancer depuis la racine du dépôt."""
import base64, pathlib, sys
R = pathlib.Path(__file__).resolve().parents[2]; sys.path.insert(0, str(R / 'tests')); import banc
from playwright.sync_api import sync_playwright
REDUIT = """async([s,n])=>{let i=new Image();i.src='data:image/png;base64,'+s;await i.decode();let w=1024;while(w>n){w=Math.max(n,Math.round(w/1.6));const c=document.createElement('canvas');c.width=c.height=w;const x=c.getContext('2d',{alpha:false});x.imageSmoothingQuality='high';x.drawImage(i,0,0,w,w);i=c}return i.toDataURL('image/png').split(',')[1]}"""
with sync_playwright() as pw:
    b = banc.navigateur(pw); p = b.new_page(viewport=dict(width=1024, height=1024)); p.goto((R / 'design/marque/icone.html').as_uri() + '?n=1024&s=40')
    p.wait_for_function("document.title!='Icône Oryn'", timeout=110000); assert p.title() == 'FINI', p.title()
    g = base64.b64encode(p.screenshot(type='png')).decode()
    for n in (512, 192, 180): (R / f'web/icons/icon-{n}.png').write_bytes(base64.b64decode(p.evaluate(REDUIT, [g, n])))
    b.close()
