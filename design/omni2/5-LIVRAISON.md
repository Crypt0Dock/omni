# Oryn (ex-OMNI 2) · Livraison

## Où c'est

En ligne : https://crypt0dock.github.io/omni/ (ajouter `?demo` pour une journée fictive, sans compte). En local :

```bash
cd web && python -m http.server 8787    # puis http://localhost:8787/?demo
```

## Comparatif visuel

Mêmes dimensions, même journée fictive, heure figée à 14:52. Ouvrir `rendu/index.html`.

| Fichier | Montre |
| --- | --- |
| `anneau.jpg` | **L'accueil actuel** : l'anneau, la perle tournée à 18:00, Focus, les quatre ambiances |
| `marque.jpg` | Nom et slogan sur l'écran d'accès, trou noir |
| `voyage.jpg` | La route, remplacée depuis par l'anneau |
| `avant-apres-accueil.jpg` | Accueil : journée chargée, vide, agenda en panne |
| `avant-apres-modules.jpg` | Holo, Agenda, Mails, Météo, Chrono, Corps |
| `avant-apres-themes.jpg` | Chrome, Nuit, Rouge |
| `avant-apres-trou-noir.jpg` | Trou noir à l'ouverture, puis avec un module choisi |
| `avant-apres-bureau.jpg` | Ordinateur 1440 × 960 |
| `compositions.jpg` | Les deux accueils comparés à l'étape A |

## Tests

`python tests/recette.py` : 56 tests dans un vrai navigateur, avec une API simulée ; aucune requête ne sort de la machine.

| Lot | Ce qui est vérifié |
| --- | --- |
| pilote (8) | Aujourd'hui → Agenda → rendez-vous → retour, trou noir vers le même Agenda, journée vide, panne, agenda périmé, météo dès la première ouverture, bureau |
| profil (8) | Migration v1 → v2 sans perte **et retour à la v1**, changement de compte, usage sans connexion, journée fictive isolée, module désactivé puis réactivé, barre, montants masqués, chaque réglage a un effet |
| donnees (6) | Export complet sans clé ni marqueur interne, rendez-vous jamais en double, mail jamais envoyé deux fois, brouillon, filtres et sélection, panne mail isolée, hors réseau puis retour |
| synchro (7) | Deux appareils qui modifient la même liste, suppressions, brouillons séparés, réponse coupée, note en cours retrouvée, données créées sans compte puis reliées, réglages indépendants |
| voyage (7) | Tourner la perle, un tour complet sans saut à minuit, clavier, créneau libre, météo à l'heure dite, sans WebGL, fichier de l'anneau absent |
| temps (4) | Focus sans sujet ou sur une tâche, Fuseaux, passage à l'heure d'été, chrono sans dérive et repris après rechargement |
| acces (10) | Barre effacée quand le clavier est ouvert, 320, 390 et 430 px, texte à 130 %, 1440 px, clavier, mouvement réduit, sans WebGL, couleurs des thèmes identiques à la v1, moteur immersif chargé à la demande |
| immersif (6) | Anneau et scènes 3D arrêtés quand on ne les voit pas puis reprises, tourner n'ouvre rien, retour au même endroit, zones sûres de l'iPhone, tout module accessible en liste |

Il n'y a ni typage, ni lint, ni compilation dans ce projet : rien à exécuter de ce côté.

**Défauts trouvés par ces tests et corrigés** : les listes de raccourcis et « Masquer les montants » n'enregistraient rien ; le focus clavier se perdait à chaque rafraîchissement ; le brouillon de mail n'apparaissait qu'après rechargement ; la v2 démarrait plus lentement que la v1.

**Trouvés ensuite par relecture du code et corrigés** : deux appareils pouvaient s'écraser ; une note ou un mail en cours se perdait ; un document du coffre pouvait disparaître de la liste en gardant son fichier ; se déconnecter laissait les notifications actives ; on revenait en haut de page après chaque verrouillage ; l'export oubliait la Santé.

## Serveur

Aucun accès sans authentification trouvé. Rien n'a été modifié côté serveur, sauf trois textes au nom Oryn.

Côté app, un point reste ouvert : si tu changes ta clé, Oryn croit à un autre compte et vide les copies locales (tes données restent sur le serveur). Il faut que le serveur fournisse un identifiant stable.

**Non testé** : iPhone réel, VoiceOver, vraies réponses de Gmail, iCloud et Notion, notifications reçues sur iPhone (y compris le silence), Face ID, test avec des personnes.

## Relief 3D et page de présentation (`omni-v37`)

- **Accueil** : l'anneau flotte au-dessus d'une planète éclairée à l'heure affichée, au téléphone comme au bureau. Tourner la perle fait lever et coucher le soleil.
- **Toutes les scènes** (14 pages, Holo et Météo) partagent un moteur de verre, `web/scene3d.js` : reflets, ombres, vraie profondeur. Sans WebGL 2, l'ancien dessin 2D prend le relais.
- **Page de présentation** : `web/decouvrir/`, sans traceur ni appel extérieur.
- **Coût mesuré sur PC** : au repos, l'accueil fait 21 images/s comme avant, et attend la carte graphique 3,5 ms par image contre 3 ms. Première scène 3D ouverte : une pause de préparation de 150 à 330 ms, une seule fois.

## Fichiers modifiés

| Fichier | Rôle |
| --- | --- |
| `web/index.html` | Interface, registre des modules, préférences |
| `web/anneau.js` | L'anneau de verre, avec sa version sans WebGL |
| `web/scene3d.js` | Moteur de verre commun aux scènes |
| `web/decouvrir/` | Page de présentation |
| `web/immersif.js` | Trou noir et roue, sortis de la page principale |
| `web/profil-v1.json` | Tes réglages v1, lus une seule fois à la migration |
| `web/sw.js` | Cache, notifications regroupées, silence |
| `tests/` | Recette, banc d'essai, mesures |
| `design/omni2/`, `CLAUDE.md` | Documents et mémoire du projet |

`worker/` et `widget/` : seuls des textes visibles ont changé (« Oryn »). Les workflows de déploiement n'ont pas changé.

**Le nom.** L'adresse du site, le dépôt, les secrets et les clés de stockage gardent « omni » : les renommer casserait l'app installée et tes données locales. Sur l'iPhone, l'icône garde l'ancien nom jusqu'à une réinstallation sur l'écran d'accueil.

## Risques restants

1. **Mesures faites sur PC.** La fluidité sur ton iPhone reste à confirmer (marche à suivre dans `3-MESURES.md`).
2. **Page plus lourde** : environ 21 % de plus une fois compressée. Le démarrage mesuré n'en souffre pas, mais un réseau lent le sentira.
3. **`profil-v1.json` contient des réglages personnels** (villes, formation, programme sportif, compte GitHub). Ils étaient déjà publics dans le code de la v1. À retirer avant toute version pour d'autres.
4. **Un seul fichier d'environ 6 000 lignes** : simple à servir, plus difficile à faire évoluer à plusieurs.

## Revenir en arrière

- La mise en ligne tient en un commit : `git revert <commit>` puis `git push`. Tes données restent lisibles par la v1 : ce retour est testé.

## Décision

- **Prêt pour toi** : oui, en ligne. À confirmer sur ton iPhone.
- **Prêt pour une bêta privée** : oui en mode local, sans compte, après retrait de `profil-v1.json` et vérification du nom. Non avec le serveur actuel.
- **Ce qui bloque une vente publique** : serveur prévu pour une seule personne, pas de suppression de compte, hébergement et météo sous conditions non commerciales, validation Google pour Gmail, cadre juridique, aucun test avec de vraies personnes.
