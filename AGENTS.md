# Consignes pour les agents qui modifient Oryn

Lis `CLAUDE.md` à la racine avant toute modification : il fait autorité sur l'architecture, le design et les pièges connus. Le bloc « 3 bis » prime sur les paragraphes plus anciens.

## Règles
- Une demande = une modification aussi petite que possible. Ne refais rien qui n'a pas été demandé, ne change ni la stack ni la direction visuelle.
- Pas de build, pas de dépendance, pas de service tiers ajouté. `web/index.html` contient l'app ; l'assistant est dans `web/holo/`.
- Textes de l'interface en français, simples, sans tiret long. L'assistant vouvoie ; le reste de l'app tutoie.
- Rien de simulé : un bouton agit vraiment, « c'est fait » ne s'affiche qu'après la réponse du serveur.
- Tout ce qui supprime, envoie ou déplace demande un accord dans l'app.
- Aucun secret, aucune donnée personnelle, aucun traceur. Le dépôt est public.
- Pour changer d'écran : `vers('#x')` ; pour lire l'écran affiché : `adr()`. Jamais `location.hash` (l'iPhone redemanderait le micro).
- Ne touche pas à `.github/` ni à l'`id` du KV dans `worker/wrangler.toml` : la mise en ligne depuis l'app serait refusée.
- Si un fichier de `web/` pré-caché change (liste `SHELL` de `web/sw.js`), augmente le numéro `omni-vN`.
- Ajouter une capacité à l'assistant = une entrée `outil({...})` dans `web/holo/outils.js` ou `web/holo/atelier.js`.

## Vérifier
```bash
pip install playwright && python -m playwright install --with-deps chromium
for f in web/holo/*.js worker/src/*.js; do node --check "$f"; done
python tests/recette.py --ci --p 2     # API simulée, aucune requête ne sort
```
Ajoute un test dans `tests/recette.py` pour ce que tu changes.

## La proposition (pull request)
- Titre : ce qui change pour la personne, en français.
- Description : pourquoi, comment le vérifier sur téléphone, ce qui n'a pas été vérifié.
- Une ligne `Pages : agenda, holo` avec les pages concernées (trois au plus) : elles sont capturées et montrées dans l'app.
