"""Écrans de la page de présentation (web/decouvrir/ecrans/<nom>[-nuit|-rouge].webp) : vraies captures de l'app, journée fictive.
À relancer quand l'interface change :  python design/marque/ecrans.py [nom …]"""
import base64, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tests'))
from banc import *
# nom : (page, accueil, heure). L'heure des accueils est celle de la page de présentation : on entre dans l'écran sans saut.
# La présentation montre encore Horizon et Orbite, que l'app ne propose plus : leurs captures dans ecrans/ sont les dernières, elles ne se refont pas.
VUES = {'maree': ('aujourdhui', 'maree', '16:28'),
        'focus': ('focus', '', '14:52'), 'agenda': ('agenda', '', '14:52'), 'meteo': ('meteo', '', '14:52'), 'corps': ('corps', '', '14:52'), 'finances': ('finances', '', '14:52')}
STYLE = ':root{--sat:42px!important;--sab:14px!important}.demo,.gyro,#toast,.toast{display:none!important}'
WEBP = "async s=>{const i=new Image();i.src='data:image/png;base64,'+s;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;c.getContext('2d').drawImage(i,0,0);return c.toDataURL('image/webp',.84).split(',')[1]}"
def prend(noms):
    with serveur(RACINE / 'web') as base, sync_playwright() as pw:
        b = navigateur(pw)
        for n, look in noms:
            r, acc, h = VUES[n]; ctx, p = ouvrir(b, base, None, 'ip', look, '#' + r, attente=300, now=f'2026-12-22T{h}:00+01:00', demo=f'?demo&look={look}&accueil={acc or "revolution"}'); p.add_style_tag(content=STYLE)
            if acc: p.wait_for_function("t=>OrynTest.AC.etat().cur===t&&document.querySelector('#roScene.pret')", arg=acc, timeout=25000); p.wait_for_timeout(3600)
            else: p.wait_for_timeout(3200)
            w = p.evaluate(WEBP, base64.b64encode(p.screenshot(type='png')).decode()); f = RACINE / 'web/decouvrir/ecrans' / (n + ('' if look == 'chrome' else '-' + look) + '.webp'); f.write_bytes(base64.b64decode(w)); print(f.name, len(w) * 3 // 4096, 'Ko', p.errs[:2]); ctx.close()
        b.close()
N = [(n, l) for n in (sys.argv[1:] or VUES) for l in ('chrome', 'nuit', 'rouge')]
with ThreadPoolExecutor(3) as x: list(x.map(prend, [N[i::3] for i in range(3) if N[i::3]]))
