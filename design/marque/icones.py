"""Refait web/icons/ depuis icone.html (rendu 1024 px réduit) : WebP pour le manifeste et les notifications (dix fois plus légers), PNG pour l'iPhone (180) et l'onglet (64).
À lancer depuis la racine du dépôt, puis augmenter « ?v= » dans web/manifest.webmanifest et web/index.html."""
import base64, pathlib, sys
R = pathlib.Path(__file__).resolve().parents[2]; sys.path.insert(0, str(R / 'tests')); import banc
from playwright.sync_api import sync_playwright
REDUIT = """async([s,n,t])=>{let i=new Image();i.src='data:image/png;base64,'+s;await i.decode();let w=1024;while(w>n){w=Math.max(n,Math.round(w/1.6));const c=document.createElement('canvas');c.width=c.height=w;const x=c.getContext('2d',{alpha:false});x.imageSmoothingQuality='high';x.drawImage(i,0,0,w,w);i=c}return i.toDataURL('image/'+t,.92).split(',')[1]}"""
with sync_playwright() as pw:
    b = banc.navigateur(pw); p = b.new_page(viewport=dict(width=1024, height=1024)); p.goto((R / 'design/marque/icone.html').as_uri() + '?n=1024&s=40')
    p.wait_for_function("document.title!='Icône Oryn'", timeout=110000); assert p.title() == 'FINI', p.title()
    g = base64.b64encode(p.screenshot(type='png')).decode()
    for n, t in ((512, 'webp'), (192, 'webp'), (180, 'png'), (64, 'png')): (R / f'web/icons/icon-{n}.{t}').write_bytes(base64.b64decode(p.evaluate(REDUIT, [g, n, t])))
    b.close()
