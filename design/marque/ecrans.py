"""Écrans de la page de présentation (web/decouvrir/ecrans/<nom>.jpg) : vraies captures de l'app, journée fictive.
À relancer quand l'interface change :  python design/marque/ecrans.py [nom …]"""
import base64, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tests'))
from banc import *
# nom : (page, ambiance, accueil, heures à avancer)
VUES = {'monolithes': ('aujourdhui', 'chrome', 'monolithes', 0), 'mercure': ('aujourdhui', 'chrome', 'mercure', 0), 'calibre': ('aujourdhui', 'chrome', 'calibre', 0),
        'focus': ('focus', 'chrome', '', 0), 'agenda': ('agenda', 'chrome', '', 0), 'meteo': ('meteo', 'chrome', '', 0), 'finances': ('finances', 'chrome', '', 0), 'globe': ('globe', 'chrome', '', 0),
        'corps': ('corps', 'chrome', '', 0), 'corps-nuit': ('corps', 'nuit', '', 0), 'corps-rouge': ('corps', 'rouge', '', 0), 'corps-givre': ('corps', 'givre', '', 0)}
STYLE = ':root{--sat:42px!important;--sab:14px!important}.demo,.gyro,#toast,.toast{display:none!important}'
def prend(noms):
    with serveur(RACINE / 'web') as base, sync_playwright() as pw:
        b = navigateur(pw)
        for n in noms:
            r, look, acc, av = VUES[n]; ctx, p = ouvrir(b, base, None, 'ip', look, '#corps' if acc else '#' + r, attente=300, fixed=True, demo=True); p.add_style_tag(content=STYLE)
            if acc:
                p.evaluate('t=>OrynTest.accueil(t)', acc); p.wait_for_function("t=>OrynTest.AC.etat().cur===t&&document.querySelector('#roScene.pret')", arg=acc, timeout=25000); p.wait_for_timeout(5200)
            else: p.wait_for_timeout(3600)
            p.screenshot(path=str(RACINE / 'web/decouvrir/ecrans' / f'{n}.jpg'), type='jpeg', quality=84); print(n, p.errs[:2]); ctx.close()
        b.close()
N = sys.argv[1:] or list(VUES)
with ThreadPoolExecutor(3) as x: list(x.map(prend, [N[i::3] for i in range(3) if N[i::3]]))
