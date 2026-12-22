"""Refait web/icons/icon-{512,192,180}.png depuis icone.html. À lancer depuis la racine du dépôt."""
import pathlib, sys
R = pathlib.Path(__file__).resolve().parents[2]; sys.path.insert(0, str(R / 'tests')); import banc
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = banc.navigateur(pw)
    for n in (512, 192, 180):
        p = b.new_page(viewport=dict(width=n, height=n)); p.goto((R / 'design/marque/icone.html').as_uri()); p.screenshot(path=str(R / f'web/icons/icon-{n}.png')); p.close()
    b.close()
