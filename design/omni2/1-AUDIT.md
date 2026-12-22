# OMNI 2 · Étape A · Audit et direction

Base auditée : `main` au commit `53eaefc` (étiquette locale `v1-avant-omni2`). Branche de travail : `omni-v2`.
Marquage : **[O]** observé dans le code ou sur capture · **[H]** hypothèse à vérifier avec des personnes · **[M]** mesuré (méthode dans `3-MESURES.md`).

## Ce qu'est réellement OMNI

Site statique installable (un fichier `web/index.html` de 5 536 lignes, sans compilation), moteurs graphiques maison (canvas 2D, un shader WebGL pour le trou noir), et une API Cloudflare Worker. Pas de framework, pas de bibliothèque 3D, pas de tests automatisés avant ce chantier. Conséquence : la refonte se fait dans cette pile, sans dépendance nouvelle.

## Les cinq changements qui ont le plus d'effet

1. **Une barre basse de quatre accès nommés** (Aujourd'hui, Agenda, Mails, Explorer) à la place de sept icônes muettes, d'un menu de cartes et d'onglets qui disent la même chose. **[O]** v1 : 7 icônes sans texte, 4 menus transitoires, 1 rangée d'onglets, 4 commandes en haut.
2. **Une route qui sert de chronologie** : chaque événement garde son heure, s'ouvre au toucher, et la route raccourcit quand il n'y a rien. **[O]** v1 : étiquettes non cliquables, événements masqués quand la place manque, événements simultanés dessinés l'un sur l'autre, agenda en panne affiché « Rien de prévu, profite de ta journée ».
3. **Un trou noir lisible** : favoris nommés, autres modules en balises, sélection reliée à son aperçu, bouton « Ouvrir » fixe. **[O]** v1 : 19 étiquettes concurrentes, un toucher ouvre immédiatement, l'aperçu n'a donc jamais le temps de servir sur téléphone.
4. **L'information avant la scène 3D** dans chaque module. **[O]** v1 : 12 modules sur 19 commencent par 250 à 500 px de 3D avant la première donnée utile.
5. **Un produit que quelqu'un d'autre peut ouvrir** : registre unique de modules, bibliothèque, profil neuf vide, usage sans connexion. **[O]** v1 : prénom, villes, formation, programme sportif et compte GitHub écrits dans le code ; sans clé d'accès, aucune page n'est utilisable.

## Tableau par écran

| Écran | Rôle · action centrale | Dépend de | Ce qui gêne | À préserver | Décision |
| --- | --- | --- | --- | --- | --- |
| Aujourd'hui | Savoir ce qui attend · ouvrir le prochain rendez-vous | iCloud, tâches, météo | [O] route pleine hauteur même vide ; 3 compteurs même à zéro ; panne d'agenda = journée « libre » ; étiquettes non cliquables | Route, grande heure, 2ᵉ ville, carte « En cours » | Route = chronologie ; horizon court si vide ; vue liste équivalente ; compteurs seulement s'ils ont quelque chose à dire |
| Holo | Synthèse interactive · choisir un module | toutes les sources | [O] résumé sous la barre ; nœud « Monde » ouvre les Réglages, « Focus » ouvre l'accueil ; zéros ambigus | Noyau, grille, faisceaux, voix | Information utile au centre, synthèse au-dessus de la barre, états explicites, toucher = sélection puis action |
| Trou noir / roue | Naviguer par plaisir · ouvrir un module | WebGL | [O] 19 étiquettes concurrentes ; paramètres techniques visibles ; aucun lien entre sélection et aperçu | Rayons courbés, rotation libre, élan, zoom, étoiles, roue classique | Mêmes image et geste ; nouvelle couche d'étiquettes ; liste ; mode expert |
| Agenda | Voir et créer · créer | iCloud | [O] relief 3D + bande semaine + mois avant la journée ; premier événement hors écran sur iPhone | Grille, alarmes, personnalisation | Prochain rendez-vous et temps libre d'abord ; relief = 4ᵉ vue ; mois repliable |
| Mails | Traiter · ouvrir une conversation | Gmail | [O] filtres sur 2 lignes ; premier mail sous la moitié de l'écran ; brouillon perdu à la fermeture | Sélection multiple, tout lire, suggestions | Dossiers et filtres séparés, premier mail remonté, brouillon conservé sur l'appareil |
| Corps | Suivre l'activité · noter ou démarrer | Notion, Santé | [O] jours « L M M J V S D » dans la 3D ; jour sans mesure = barre à zéro | Journal, tendances, anneaux | Pas, objectif, séance d'abord ; « non mesuré » ≠ 0 ; relief dépliable |
| Chrono | Mener une séance · démarrer / pause | horloge locale | [O] temps hors de l'orbite ; séance perdue si l'app est fermée ; « Étape suivante » sans protection | Sons, voix, orbite, enregistrement Notion | Temps au centre, reprise après fermeture, arrêt confirmé |
| Énergie | Estimer la forme · saisir la nuit | Santé ou saisie | [O] score affiché deux fois ; « tu peux pousser » déduit d'un score isolé | Batterie 3D, 14 nuits | Un score, sa période, sa source, son sens ; plus de prescription d'effort |
| Études | Reprendre un cours | Notion | [O] formation écrite en dur ; constellation avant le prochain cours | Statuts, focus, liens Notion | Prochain cours et révision d'abord ; nom de formation configurable |
| Notes | Retrouver, écrire | stockage Omni | [O] scène 3D avant la recherche | Étiquettes, épingles | Écrire et chercher d'abord ; orbite dépliable |
| Coffre | Retrouver un papier | stockage Omni | [O] dossier « Voyage · Thaïlande » et « Études · ENI » pour tous | Dossiers, expirations | Dossiers d'abord, libellés neutres, carrousel dépliable |
| Cerveau | Relier les sujets | notes, cours, mails, agenda | [O] long mode d'emploi ; termes parasites | Neurones, recherche | Exclure sources et mots ; expliquer chaque lien |
| Météo | Température et suite | Open-Meteo | [O] 500 px de scène avant les prévisions ; pas de phrase utile | Anneau 24 h, cabine | Phrase « prochaine évolution » ; scène compacte, plein écran au toucher |
| Globe | Se coordonner entre villes | heure système | [O] créneaux calculés à partir de la minute courante : d'où « 08:13 » ; « Marseille ↔ Bangkok » en dur ; voyage vide visible | Globe jour/nuit | Lieux, horaires et jours configurables ; créneaux à la demi-heure avec date |
| Maison | Entretenir | stockage Omni | [O] noms de pièces superposés (anticollision désactivée par un commentaire mal placé, ligne 4015) ; pièces et tâches préremplies | Plan, urgences | Anticollision réparée ; liste si aucun plan ; rien de prérempli |
| Finances | Suivre son argent | stockage Omni | [O] exemple de saisie illisible ; montants visibles dans les menus | CSV, budget, abonnements | Saisie d'abord ; montants masquables partout |
| Objectifs | Avancer | stockage Omni, Notion | [O] objectif « Titre ENI » automatique pour tous | Sommets | Objectif auto seulement si un cursus est configuré |
| Labo | Surveiller ses déploiements | GitHub public | [O] compte du propriétaire par défaut | Baies, latence | Expérimental ; aucun compte par défaut |
| Ambiance | Son de fond | Web Audio | RAS | Tout | Expérimental ; commandes avant la scène |
| Réglages | Régler | — | [O] 8 cartes à la suite, 3 fonctions distinctes mélangées (accueil, navigateur, thème) | Tout | « Ma journée », « Navigation », « Apparence » distincts |

## Situations du cahier des charges reproduites

- **Globe défilé : l'en-tête chevauche les onglets.** Confirmé [O] : le bandeau est collant avec un fond dégradé vers transparent ; le titre et les onglets passent dessous et restent lisibles à travers le logo.
- **Maison et Études : le menu recouvre la visualisation.** Confirmé [O] : c'est bien un menu transitoire, ouvert au toucher du groupe. Il reprend exactement les onglets déjà visibles en haut.
- **Holo : le résumé commence sous la navigation.** Confirmé [O] : la scène mesure `100dvh − 176 px` et le résumé est ancré à 12 px du bas, donc derrière la barre.
- **« 08:13 »** : décalage involontaire [O]. `callWindows()` découpe 48 tranches à partir de `Date.now()`.

## Deux compositions de l'accueil

Mêmes contenus, même palette, même moteur ; les deux sont réellement implémentées et permutables (bouton Route / Liste). Captures : `rendu/compo-A-route.jpg`, `rendu/compo-B-action.jpg`.

| Sans défiler, iPhone 390 × 844 | A · Route d'abord | B · Prochaine action d'abord | v1 |
| --- | --- | --- | --- |
| Heure et date | oui | oui (réduite) | oui |
| En cours et temps restant | oui | oui | oui |
| Événements à venir lisibles | jusqu'à 4 groupes, placés dans le temps | tous ceux du jour, en liste | 1 à 3, certains masqués |
| Distance dans le temps perçue | oui (perspective) | non, il faut lire | oui |
| Prochaine tâche | oui, une | oui, trois | non (sous la barre) |
| Gestes : ouvrir le prochain rendez-vous | 1 | 1 | 1 (l'en-cours seulement) |
| Gestes : ouvrir le suivant | 1 | 1 | 3 (Agenda, défiler, toucher) |
| Gestes : cocher une tâche | 1 | 1 | défilement + 1 |
| Signature OMNI | forte | faible | forte |

**Choix : A par défaut, B comme vue équivalente.** La route donne en un regard ce qu'une liste ne donne pas : combien de temps il reste avant la suite. Une fois ses étiquettes cliquables et la prochaine tâche remontée, elle ne coûte plus aucun geste. B reste à un toucher, et devient le bon choix avec un lecteur d'écran, un texte très agrandi ou une journée très dense.
