# Oryn (ex-OMNI 2) · Mesures avant / après

**Simulation sur PC, pas un iPhone.** Portable Windows 11, Intel Core Ultra 5 225U, écran simulé 390 × 844 @2x à 60 Hz, Chromium avec carte graphique, processeur ralenti 4 fois (sauf trou noir). API simulée, mêmes données fictives, ambiance Chrome. Médiane [min–max].

v1 et v2 sont mesurées **en alternance** : quand le PC est occupé, les deux le subissent. Seul l'écart entre les colonnes compte. Démarrage : 5 répétitions ; le reste : 3. Série refaite après le voyage dans la journée, la nouvelle synchronisation et l'allègement de la 3D.

| Mesure | v1 | v2 | Lecture |
| --- | --- | --- | --- |
| Travail du processeur au repos, Agenda | 79,7 % [74,1–80,2] | 1,4 % [1,3–1,8] | La 3D ne tourne plus quand on ne la regarde pas |
| … Corps | 64,6 % [63,3–66,3] | 1,4 % [1,3–1,6] | idem |
| … Réglages | 33,9 % [33,2–34,1] | 2,9 % [2,2–3,1] | idem |
| … Aujourd'hui | 47,7 % [34,7–50,8] | 39,2 % [35,4–40,5] | **Pas de gain à annoncer** : les plages se recouvrent. La route reste animée |
| Boucles d'animation par seconde après fermeture du trou noir | 61 [59–61] | 0 [0–0] | Le moteur s'arrête vraiment |
| Image gardée en mémoire après fermeture | 398112 px [398112–398112] | 1 px [1–1] | Libérée |
| Trou noir pendant 30 s, temps d'image p95 | 17,5 ms [17,4–17,5] | 17,2 ms [17,1–17,2] | Équivalent, 60 images/s |
| … images de plus de 25 ms | 0,1 % [0–0,2] | 0,5 % [0–1] | Équivalent |
| … résolution interne | 60 % [60–60] | 60 % [60–60] | Même qualité |
| Mails, défilement p95 | 18,8 ms [18,1–30,6] | 18,6 ms [18,5–18,7] | Équivalent sur PC au repos |
| Agenda → Holo | 145,9 ms [129,2–983,6] | 103,4 ms [102,7–108] | v2 plus rapide |
| Holo → Aujourd'hui | 97,2 ms [96,5–335,1] | 63,1 ms [62,2–68,4] | v2 plus rapide |
| Aujourd'hui → Agenda | 62,7 ms [56,1–132,1] | 41 ms [39,3–51] | v2 plus rapide |
| Changement d'ambiance | 85 ms [72,4–108,8] | 83,1 ms [69,1–107,6] | Équivalent |
| Démarrage à froid, première action utile | 1035,5 ms [890,7–2249,5] | 855,2 ms [790,9–1575,2] | **Équivalent** : les plages se recouvrent |
| Démarrage à chaud | 599,6 ms [496,3–1170,4] | 490,2 ms [460,8–1027,2] | **Équivalent** |
| Page principale compressée | 193 Ko | **234 Ko** | **Plus lourde de 21 %**, plus 12 Ko à la première ouverture du trou noir |
| Mémoire après 10 ouvertures/fermetures | 134,8 Ko [133,9–136,8] | 160,2 Ko [160,2–163,6] | Légèrement plus haut, aucun écouteur oublié |

## Allègement de la 3D (même méthode, 2 à 3 répétitions, avant et après ce lot)

| Situation | Avant | Après | Cause corrigée |
| --- | --- | --- | --- |
| Globe, à l'ouverture sur téléphone | 99,1 % | **1,8 %** | La scène tournait alors que 16 px dépassaient, cachés par la barre |
| Globe, bien visible | 99,2 % | **51,6 %** | 5 400 points de terre recalculés à chaque image |
| Trou noir ouvert par-dessus le Globe | 99,0 % | **52,1 %** | La scène du dessous continuait à tourner |
| Holo | 61,6 % | 56,4 % | Sol tracé par lots |
| Cerveau, Météo | 43 % | 43 à 46 % | Pas de gain |

Compromis : une scène reprend à l'image suivante quand elle redevient visible ; aucun changement d'aspect (captures comparées).

## Ce que j'en conclus

- **Gain réel** : l'app ne travaille presque plus quand rien ne bouge, sauf sur l'accueil. Effet attendu sur la batterie, **non mesuré**.
- **Pas de gain à annoncer** sur le démarrage ni sur le trou noir, qui était déjà fluide.
- **Un recul assumé** : le poids de la page.

Le voyage dans la journée avait d'abord alourdi l'accueil (84 % en v1, 89 % en v2). Cause : la page était mesurée à chaque image. Corrigé, et remesuré dans le tableau.

Une première v2 démarrait plus lentement que la v1 (1 067 ms contre 792 ms à froid). Cause : un rendu complet à chaque source qui répondait. Les rendus sont maintenant regroupés.

## Non mesuré : ton iPhone

1. Brancher l'iPhone à un Mac ; sur l'iPhone, Réglages › Apps › Safari › Avancé › Inspecteur web.
2. Ouvrir Oryn avec `?demo` dans Safari, puis sur le Mac : Safari › Développement › ton iPhone › Chronologies.
3. Enregistrer 30 s de rotation du trou noir, puis 30 s sur l'accueil sans toucher. Relever les images par seconde et l'utilisation du processeur.
4. Faire trois passages en v1 et trois en v2, même niveau de batterie, mode économie d'énergie coupé. Noter le modèle et la version d'iOS.

Sans Mac : tourner le trou noir 30 s et noter les saccades visibles, puis comparer la batterie après 20 minutes sur l'accueil, v1 puis v2.

Données brutes : `mesures/alternance-2.json` (ce tableau), `mesures/alternance.json` et `mesures/serie-calme.json` (séries précédentes). Outil : `python tests/perf.py web sortie.json 3`.

## L'anneau (22/12, soir)

Accueil avec la route puis avec l'anneau, en alternance, 4 passages chacun, processeur bridé 4 fois. Médiane [min–max].

| Mesure | Route | Anneau |
| --- | --- | --- |
| Processeur au repos | 41,9 % [39,5–47,9] | **24,3 %** [23,6–26,2] |
| Temps d'image au 95ᵉ centile pendant un geste | 20,5 ms [20,2–26,1] | 19,6 ms [19,0–20,8] : équivalent |

Limite : ces chiffres comptent le processeur, pas la carte graphique, qui fait l'essentiel du travail de l'anneau. L'échauffement et la batterie sont à vérifier sur l'iPhone. Si une image tarde pendant un geste, la toile baisse d'elle-même en finesse.
