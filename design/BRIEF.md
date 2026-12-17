# BRIEF — Nouveau design de l'accueil : « Cockpit » (bureau) + « Route » (iPhone)

Validé par le propriétaire le 17/12. À implémenter dans `web/index.html`, vue **Aujourd'hui** (`#v-aujourdhui`).

## Références (dans ce dossier)
- `captures/d1-cockpit.png` : bureau, 1440×960. **Cible visuelle à reproduire.**
- `captures/m5-route.png` : iPhone, 390×844. **Cible visuelle à reproduire.**
- `maquettes/d1-cockpit.html` et `maquettes/m5-route.html` : maquettes HTML statiques, données en dur. S'ouvrent avec `cd design/maquettes && python -m http.server 8799`.
  Elles s'appuient sur `base.css` (verre, typographie, liseré irisé), `mob.css`, `bg.js` (décor + icônes) et `mparts.js` (barre d'état iPhone factice, à **ne pas** reprendre).
  Reprendre le CSS et la géométrie, **pas** les données en dur.

## Règles
- Ne rien changer à l'API, au Worker, à l'authentification, au stockage ni aux clés localStorage (`omni.*`).
- Garder les 4 ambiances. Le design est pensé pour `chrome` (défaut), mais `nuit`, `rouge` et `givre` doivent rester lisibles. Passer par les variables CSS existantes (`--ink`, `--dim`, `--faint`, `--line`, `--iri`, `--glow`, `--mc1..4`…) et éviter les couleurs en dur hors du bloc chrome.
- Garder les autres vues (Agenda, Corps, Études, Notes, Coffre, Réglages) telles quelles.
- Pièges connus (voir CLAUDE.md) : pas de fond sur `body` ; dans le SVG, mettre les `var()` dans `style=` ; respecter `prefers-reduced-motion`.
- Deuxième fuseau : utiliser **`z2()`** (fuseau choisi dans Réglages, Bangkok par défaut) et **`zp()`** pour l'heure et le décalage. **Ne jamais coder « +6 » en dur** : l'écart Paris–Bangkok vaut 6 h en hiver mais 5 h en été (heure d'été en France).
- Mode `?demo` : il doit afficher exactement les captures (données d'exemple existantes dans `demo()`).
- États vides : sans événement, sans Notion ou sans iCloud, afficher un texte sobre (« Rien de prévu », « Notion non connecté »…), jamais de case cassée.

## Bureau (≥ 761 px) — « Cockpit »
1. **Rail de navigation vertical** à gauche (64 px, verre `.g.q`) à la place du dock du bas. Mêmes liens que le dock actuel. L'élément actif est une lentille avec une petite barre irisée. Le dock actuel reste utilisé sur mobile.
2. **Barre du haut** : logo OMNI ; pastilles météo Paris et 2ᵉ ville ; sélecteur d'ambiance (`#lookBtn` existant) ; recherche (`#openPal`, avec indication ⌘K).
3. **Héros** (grille `1fr 430px`) :
   - à gauche, posés sur le fond sans carte :
     - la date et la salutation (logique existante `#greet` / `#dateLong`) ;
     - **l'heure de Paris en très grand** : Michroma, ~148 px, dégradé `.chr`, secondes en exposant ;
     - en dessous, Paris (météo, coucher du soleil) | la 2ᵉ ville (heure `.chr`, météo) | la pastille d'appel (`#callHint`, logique existante) ;
   - à droite, la **carte « En cours »** (liseré irisé) :
     - l'événement en cours : titre, lieu, barre de progression irisée avec curseur, « 2:49 restantes », pourcentage ;
     - des puces d'action : Notes, Fiche, Lieu (n'afficher que celles qui ont une donnée) ;
     - en pied, « Ensuite · HH:MM · titre · dans X h YY ».
     - S'il n'y a pas d'événement en cours, afficher le prochain avec un compte à rebours.
4. **Règle du jour** (pleine largeur, ~150 px de haut) :
   - échelle de 06 à 24 (heure de Paris), heures de Paris en haut et heures de la 2ᵉ ville en bas, calculées avec le décalage réel ;
   - graduations à l'heure et à la demi-heure ; zones de nuit hachurées ;
   - événements du jour en capsules de verre, la capsule en cours en irisé ;
   - un créneau de moins de 1 h 30 s'affiche en icône seule ;
   - **aiguille « maintenant »** irisée et lumineuse, avec l'heure au-dessus, mise à jour par `tick()` ;
   - cliquer sur une capsule ouvre `eventView`.
5. **4 modules** (`1.15fr 1fr 1.2fr .95fr`) :
   - **Corps** : 3 anneaux (pas en irisé, tapis en blanc, semaine en gris), valeurs, séance du soir et bouton « Fait ». Réutiliser `sportStats()` et `rSportHome()` (logique Notion existante).
   - **Études** : grand chiffre maîtrisés / total ; barre de 8 segments (Maîtrisé blanc, Relu irisé, Lu gris, À lire vide) ; légende ; 2 cours avec étiquette ; « À réviser » (`cStats()`, `nextCours()`).
   - **Focus** : les tâches (`rTasks()`) et le champ d'ajout.
   - **Coffre** : 4 tuiles (carte d'identité, carte Vitale, passeport, permis) qui ouvrent le document ou l'envoi (`rWallet()`).

## iPhone (≤ 760 px) — « Route »
Haut de l'écran : date + « Paris », heure de Paris ~62 px `.chr` à gauche ; 2ᵉ ville (heure, météo) alignée à droite.

**La route en perspective** (SVG ~390×440) représente la journée : le présent est en bas, l'avenir vers l'horizon.
- Projection reprise de la maquette :
  - `yAt(t) = HZ + (YB - HZ) / (1 + t * 0.3)` où `t` = heures à venir ; `half(y) = WB/2 * (y - HZ) / (YB - HZ)` ;
  - valeurs : `HZ = 36`, `YB = 430`, `WB = 300`.
- Dessin :
  - sol quadrillé ; chaussée légèrement éclairée ;
  - bords lumineux en dégradé irisé (trait net + trait flou) ;
  - ligne centrale en pointillés qui s'affinent vers l'horizon ;
  - deux bornes horaires au maximum sur le bord droit.
- Événements à venir dans les ~14 h :
  - chacun est un trapèze translucide en travers de la voie, avec un trait blanc lumineux à son début ;
  - une étiquette alterne gauche/droite : heure (Michroma), titre, « dans X h YY ».
- Chevron lumineux = « toi », juste au-dessus de la carte « En cours ».
- Carte « En cours » : point vert pulsé, titre, lieu, « 2:49 restantes ». Si rien n'est en cours, afficher le prochain événement.
- **3 compteurs façon affichage tête haute**, avec des coins en équerre : Pas, Cours (maîtrisés / total), Focus (tâches restantes), chacun avec une jauge fine.
- Dock en bas (existant).
- Faire défiler vers le bas montre le reste de l'accueil empilé : Corps, Études, Focus, Coffre, sous forme de modules du bureau compacts.
- Accessibilité :
  - la route est décorative (`aria-hidden="true"`) ;
  - ajouter une liste des événements visible pour les lecteurs d'écran (`.sr-only`).

## Fichiers à toucher
- `web/index.html` : HTML de `#v-aujourdhui`, CSS dans un **nouveau bloc commenté** `/* ACCUEIL « COCKPIT » + « ROUTE » */` à la fin du `<style>`, JS de rendu de l'accueil.
- `web/sw.js` : passer le cache à **`omni-v3`** (la coquille change).
- `CLAUDE.md` § 4 : noter que Cockpit (bureau) et Route (iPhone) sont validés. Garder les maquettes dans `design/`.

## Méthode (petites étapes réversibles)
1. Créer une branche : `git switch -c design/cockpit-route`.
2. Implémenter le bureau, faire une capture et la comparer à `captures/d1-cockpit.png`, puis committer.
3. Implémenter l'iPhone, faire une capture et la comparer à `captures/m5-route.png`, puis committer.
4. Vérifications :
   - `python -m http.server 8787` dans `web/`, puis `http://localhost:8787/?demo` ;
   - Playwright :
     - bureau 1440×960 et iPhone 390×844 @2x ;
     - ambiances chrome, nuit et rouge (`localStorage.setItem('omni.look','"rouge"')`) ;
     - **aucune erreur `pageerror`** ;
   - enregistrer les captures dans `design/rendu/`.
5. Montrer les captures au propriétaire et **attendre son OK** avant de fusionner sur `main` (`git switch main && git merge --no-ff design/cockpit-route && git push`). Vérifier ensuite que le workflow Pages passe au vert (`gh run watch`).
6. Rollback si besoin après la mise en ligne : `git revert -m 1 <commit de merge>` puis `git push`.
