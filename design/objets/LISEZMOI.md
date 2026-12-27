# Le catalogue d'objets en 3D

Du nom français d'un objet à un vrai modèle, ou à rien. Modèles : Objaverse 1.0 (Allen AI, sur Hugging Face), licences CC BY, CC BY-SA et CC0 seulement. L'app n'en contient aucun : elle télécharge celui qu'on demande.

| Fichier | Ce que c'est |
| --- | --- |
| `web/objets/cat.json` | les objets choisis à l'œil (`sur` 0,95) |
| `web/objets/i/0.json` … `f.json` | l'index étendu : un nom → un petit fichier |
| `lvis-fr.txt`, `plus-fr.txt`, `encore-fr.txt` | les catégories : noms français, recherches anglaises, mots interdits |
| `choix.txt` | les objets gardés, le plus beau en tête (écrit par `6_catalogue.py`, relisible) |
| `retouches.txt` | ce qu'on corrige à la main : mettre en tête, écarter, redresser, ajouter |
| `index-vus.txt` | l'index étendu : nom, mot anglais, autres noms, objets gardés |
| `demandes.txt` | les demandes d'essai |

**Ajouter ou corriger un objet** : écrire dans `retouches.txt` (les sortes de lignes sont expliquées en tête ; « ~ » et « ! » retirent un mot anglais ou français trop large, comme « F-22 » pour un avion de chasse quelconque), puis
`python -I -X utf8 6_catalogue.py <travail>` puis `7_index.py <travail>`. Toujours ouvrir le modèle avant : une vignette peut mentir.

**Tout refaire** (dossier `<travail>` hors du dépôt, environ 5 Go) : `1_meta.py` et `2_poids.py` (métadonnées et vrais poids), `3_tri.py` (licences, contenus choquants, vraies personnes),
`4_planches.py` (planches à regarder), `5_termes.py` (noms français tirés des fichiers publics de Wikipédia), `6_catalogue.py`, `7_index.py`.

Règles : un faux est pire qu'un rien ; un mot à deux sens les donne tous les deux (« mot (sens) ») ; « (≈) » veut dire « proche, et on le dit » ; les noms et descriptions d'Objaverse sont écrits par des inconnus, jamais insérés comme HTML.
