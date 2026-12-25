"""La page à montrer, en un seul fichier : index.html à la racine du dépôt (web/decouvrir/ + scènes, polices et images incorporées).
Refait aussi l'image de partage. À relancer quand la page change :  python design/marque/presentation.py
Le fichier s'ouvre d'un double-clic, sans serveur ni connexion ; seul le bouton « Essayer » va sur le site."""
import base64, re, sys
from pathlib import Path
R = Path(__file__).resolve().parents[2]; W = R / 'web'; D = W / 'decouvrir'; sys.path.insert(0, str(R / 'tests'))
from banc import *
TY = {'.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2'}
data = lambda p: f'data:{TY[p.suffix]};base64,' + base64.b64encode(p.read_bytes()).decode()
if '--sans-image' not in sys.argv:
    with serveur(W) as base, sync_playwright() as pw:
        b = navigateur(pw); p = b.new_page(viewport=dict(width=1200, height=630)); p.goto(base.rstrip('/') + '/decouvrir/'); p.wait_for_selector('html.prete3d', state='attached', timeout=20000); p.wait_for_timeout(3000)
        p.add_style_tag(content='.r,nav .b{visibility:hidden}'); p.screenshot(path=str(D / 'partage.jpg'), type='jpeg', quality=86); b.close()
t = (D / 'index.html').read_text(encoding='utf-8')
css = re.sub(r'url\(\.\./fonts/([^)]+)\)', lambda m: f"url({data(W / 'fonts' / m[1])})", (D / 'style.css').read_text(encoding='utf-8'))
t = t.replace('<link rel="stylesheet" href="style.css">', f'<style>{css}</style>')
t = re.sub(r'<link rel="icon"[^>]*>', lambda m: f'<link rel="icon" href="{data(W / "icons/icon-192.png")}">', t); t = re.sub(r'<link rel="apple-touch-icon"[^>]*>', '', t)
t = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>', """<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">""", t)
vig = {f'{l}/{f.stem}': data(f) for l in ('chrome', 'nuit', 'rouge') for f in sorted((W / 'vignettes' / l).glob('*.webp'))}
t = re.sub(r'src="\.\./vignettes/chrome/([\w-]+)\.webp"', lambda m: f'src="{vig["chrome/" + m[1]]}"', t)
noms = re.search(r'fromEntries\((\[[^\]]*\])', t)[1]
t = re.sub(r'window\.ECRANS=[^<]*</script>', lambda m: 'window.ORYN_DEMO="https://crypt0dock.github.io/omni/?demo";window.VIGNETTES=' + json.dumps(vig) + ';window.ECRANS={' + ','.join(f'"{n}":"{data(D / "ecrans" / (n + ".webp"))}"' for n in re.findall(r'"([\w-]+)"', noms)) + '}</script>', t)
t = re.sub(r'<script src="([^"]+)"></script>', lambda m: '<script>' + (D / m[1]).resolve().read_text(encoding='utf-8').replace('</script', '<\\/script') + '</script>', t)
t = t.replace('href="../confidentialite/"', 'href="https://crypt0dock.github.io/omni/confidentialite/"')
reste = [x for x in re.findall(r'(?:src|href)="([^"#][^"]*)"', t) if not x.startswith(('data:', 'https://crypt0dock', '${'))]; assert not reste, reste
(R / 'index.html').write_text(t, encoding='utf-8', newline='\n'); print('index.html', len(t) // 1024, 'Ko')
