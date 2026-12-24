"""Aperçu d'une proposition : les pages concernées, sur iPhone, avec des données fictives. Lancé par jarvis-verifie.yml.

La description de la proposition peut contenir « Pages : agenda, corps ». Sinon : l'accueil, Holo et Explorer.
    python tests/apercu.py apercu.jpg
"""
import base64, os, re, sys
import banc
from playwright.sync_api import sync_playwright

def pages(texte):
    m = re.search(r'^\W*Pages?\W*:\W*([a-z0-9, ]{2,80})\W*$', texte or '', re.I | re.M)
    connues = set(re.findall(r'id="v-([a-z]+)"', (banc.RACINE / 'web/index.html').read_text(encoding='utf-8')))
    L = [x.strip().lower() for x in m[1].split(',')] if m else []
    return ([x for x in dict.fromkeys(L) if x in connues] or ['aujourdhui', 'holo', 'explorer'])[:3]

def main(sortie):
    L = pages(os.environ.get('TEXTE')); banc.SANS_GL = True      # sans carte graphique, une image 3D prend des secondes : l'aperçu montre l'app sans ses scènes, et le dit
    with banc.serveur(banc.RACINE / 'web') as U, sync_playwright() as pw:
        b = banc.navigateur(pw); I = []
        for r in L:
            ctx, p = banc.ouvrir(b, U, taille='ip', demo=True, hash_='#' + r, attente=3500)
            I.append(base64.b64encode(p.screenshot(type='jpeg', quality=80, timeout=60000)).decode()); ctx.close()
        p = b.new_page(viewport=dict(width=24 + 306 * len(I), height=716))
        p.set_content('<body style="margin:0;background:#0b0b10;display:flex;flex-wrap:wrap;gap:12px 16px;padding:16px 20px;font:13px sans-serif;color:#a9a9b8">' + ''.join(f'<img src="data:image/jpeg;base64,{x}" style="width:290px;height:auto;border-radius:26px">' for x in I) + '<div style="width:100%;text-align:center">Données fictives, sans les scènes 3D</div>')
        p.wait_for_function('[...document.images].every(i=>i.complete)'); p.screenshot(path=sortie, type='jpeg', quality=82); b.close()
    print('Aperçu :', ', '.join(L))

if __name__ == '__main__': main(sys.argv[1])
