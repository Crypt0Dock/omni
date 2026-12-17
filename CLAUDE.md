# CLAUDE.md — mémoire du projet Omni

Ce fichier est lu automatiquement par Claude Code. Il résume tout le contexte du projet pour reprendre le travail sans rien perdre.

## 1. Le projet en une phrase
**Omni** est le tableau de bord personnel de son propriétaire (pseudo GitHub `Crypt0Dock`) : heure Paris / Bangkok, agenda iCloud, sport et cours depuis Notion, notes, tâches, coffre de documents (carte d'identité, carte Vitale…). Interface « Liquid Glass » futuriste façon iPhone × Tesla. Installé comme app sur l'iPhone + widget Scriptable.

- Site : https://crypt0dock.github.io/omni/ (GitHub Pages, dépôt public `Crypt0Dock/omni`)
- API : `https://omni-api.<sous-domaine>.workers.dev` (Cloudflare Worker, gratuit)

## 2. Comment travailler avec le propriétaire (important)
- **Répondre en français.** Il est étudiant / junior DevOps (formation ENI « Administrateur Système DevOps ») : rôle de **mentor DevOps senior**. Expliquer ce qui se passe, la cause, la solution la plus sûre, les commandes pas à pas (et ce que fait chacune), comment vérifier, comment revenir en arrière.
- Pour un dépannage, format : Diagnostic / Commandes / Résultat attendu / Vérification / Rollback / Explication. Rester concis.
- **Il ne veut rien faire à la main** : quand il demande une modification (design ou autre), la faire de bout en bout : modifier, tester, commiter, pousser sur `main`, vérifier que les workflows GitHub Actions passent au vert, puis lui montrer le résultat (capture).
- **Sécurité** : ne jamais demander, afficher ni écrire de secret (jetons, mots de passe, clé). Utiliser des espaces réservés `${TOKEN}`, `${PASSWORD}`… Prévenir explicitement avant toute commande destructive (`rm -rf`, `git reset --hard`, `git push --force`, suppression de ressources). Ne jamais supposer un accès production.
- Principes : petites modifications réversibles, idempotence, IaC, moindre privilège, reproductibilité.
- Il valide le design sur captures : en produire (desktop 1440×960 et iPhone 390×844 @2x) avant de dire « c'est fait ».

## 3. Architecture
```
web/        site statique (un seul index.html ~1500 lignes : HTML + CSS + JS, sans build)
  config.js         window.OMNI_API (généré au déploiement par le workflow Pages ; vide en local)
  sw.js             service worker (cache "omni-vN" : INCRÉMENTER N quand la coquille ou les polices changent)
  manifest.webmanifest, icons/, fonts/ (woff2 auto-hébergés, OFL)
worker/     API Cloudflare Worker (src/index.js) + wrangler.toml (IaC)
widget/     omni-widget.js : script Scriptable (iOS), clé stockée dans le Trousseau
.github/workflows/
  worker.yml  déploie l'API : retrouve le compte via le jeton, trouve/crée le KV "OMNI", trouve/crée
              le sous-domaine workers.dev, `wrangler deploy`, puis `wrangler secret bulk` (secrets non vides seulement)
  pages.yml   publie web/ ; écrit config.js avec l'URL de l'API ; se relance après worker.yml
```
- Le site est public et **ne contient aucun secret**. Tous les secrets sont dans GitHub → poussés dans le Worker.
- Secrets GitHub : `CLOUDFLARE_API_TOKEN`, `OMNI_KEY` (≥ 20 caractères), `NOTION_TOKEN`, `ICLOUD_USER`, `ICLOUD_APP_PASSWORD`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` (OAuth Google « Application Web », redirection `<API>/api/gmail/callback`).
- Variables (wrangler.toml, non secrètes) : `ALLOWED_ORIGIN=https://crypt0dock.github.io`, `NOTION_SPORT_DB`, `NOTION_COURS_DB`. L'`id` du KV reste le texte `COLLE_ICI_L_ID_DU_NAMESPACE_KV` dans le dépôt : il est remplacé au déploiement, **ne pas le committer en dur**.

### API (worker/src/index.js)
Auth : `Authorization: Bearer <OMNI_KEY>`, comparaison en temps constant (SHA-256 + timingSafeEqual). CORS limité à `ALLOWED_ORIGIN`.
- `GET /api/health` → `{ok, notion, icloud, storage}`
- `GET /api/store`, `PUT|DELETE /api/store/:list/:id` (listes : notes, tasks, docs, prefs ; KV `list:<nom>` ; 200 Ko max/élément)
- `POST /api/files` (jpeg/png/webp/gif/pdf, 20 Mo max, KV `file:<uuid>`), `GET|DELETE /api/files/:uuid`
- `GET /api/notion/sport`, `GET /api/notion/cours`, `GET /api/notion/search?q=`, `PATCH /api/notion/pages/:id` (liste blanche : `Fait`, `Pas du jour`, `Tapis (min)`, `Ressenti`, `Révision`)
- `GET /api/calendar/calendars`, `GET /api/calendar/events?start&end` (≤ 62 jours), `POST /api/calendar/events`, `DELETE /api/calendar/events?href=` (CalDAV iCloud, découverte PROPFIND, REPORT avec expand, parsing ICS + TZID)
- `GET /api/widget` → prochains événements, séance du jour, tâches
- **Face ID (passkeys WebAuthn)** : `POST /api/passkey/register/options` + `POST /api/passkey/register` (authentifiés), `POST /api/passkey/login/options` + `POST /api/passkey/login` (**publics**, liste `PUBLIC_ROUTES`), `GET /api/passkey`, `DELETE /api/passkey/:id`, `DELETE /api/session`. Défis sans état (HMAC dérivé d'OMNI_KEY, 5 min), rpId = hôte de l'origine autorisée, signature ES256/RS256 vérifiée, rejeu bloqué (`used:<défi>`). Session `s.…` dans KV `sess:<sha256>` (12 h) ; supprimer une passkey invalide ses sessions. KV `passkeys`.
- **Notifications (Web Push)** : `GET /api/push/key` (clé VAPID générée au 1er appel, KV `push:vapid` : aucun secret à saisir), `POST|DELETE /api/push/subscribe` (KV `push:subs`), `POST /api/push/test`. Chiffrement RFC 8291 (aes128gcm) + JWT VAPID. **Cron `*/5 * * * *`** (wrangler.toml `[triggers]`) → `runNotifications` : événements (X min avant), séance du jour non faite (heure réglable), documents qui expirent (9 h, J-60/30/7/1/0), révision du soir. Réglages lus dans `prefs.notif` ; anti-doublon KV `sent:<clé>` (écrit seulement quand on envoie).
- **Gmail (OAuth 2.0, portée `gmail.modify` : lire, envoyer, lu/non lu, archiver, corbeille ; jamais de suppression définitive)** : `GET /api/gmail/status`, `POST /api/gmail/auth` (URL Google + état signé HMAC 15 min, retour limité à `ALLOWED_ORIGIN`), `GET /api/gmail/callback` (**public**, échange le code, jeton de rafraîchissement dans KV `gmail:auth`, jeton d'accès en cache `gmail:at`, redirige vers `#reglages?gmail=ok`), `GET /api/gmail/messages?q&n`, `GET /api/gmail/messages/:id` (texte brut, HTML converti), `POST /api/gmail/messages/:id/(read|unread|archive|inbox|trash|untrash)`, `POST /api/gmail/batch {ids, action}` (lu/non lu/archiver/réception : un `batchModify` ≤ 500 ids ; corbeille/restaurer : un appel par mail, ≤ 40 par requête à cause de la limite de 50 sous-requêtes du plan gratuit, le navigateur découpe), `POST /api/gmail/send {to, cc, subject, text, reply?}` (MIME construit côté Worker, en-têtes reconstruits → pas d'injection ; `reply` = id du mail : fil, In-Reply-To/References, « Re: »), liste paginée `?page=<next>`, `DELETE /api/gmail` (révoque chez Google). Cron : alerte pour `prefs.notif.mailFrom` (adresse/domaine/nom), anti-doublon `sent:mail:<id>`.
- **Santé (app « Health Auto Export », ou raccourci iOS)** : l'ingest accepte le JSON de Health Auto Export (REST API, version 2 `{data:{metrics:[{name,units,data:[{date,qty}]}]}}` ou v1 sans `data` ; `haeParse` : step_count, walking_running_distance, active_energy, apple_exercise_time, resting_heart_rate (prioritaire) / heart_rate `Min`, body_mass, sleep_analysis résumé (`totalSleep`, rangé au jour de `sleepEnd`) ou en segments ; unités mi/kJ/lb converties ; plusieurs jours par envoi ; lot vide = 200). Réglages conseillés dans l'app : JSON, Health Metrics, Version 2, Date Range Today, Summarize Data, Time Grouping Day, Sync 1 h, en-tête `Authorization: Bearer h.…`. Format raccourci : `POST /api/sante/token` (jeton `h.…` affiché une fois, seul son SHA-256 en KV `sante:tok`), `DELETE /api/sante/token`, `POST /api/sante/ingest` (**public**, `Authorization: Bearer h.…`, ne sert qu'à ça) : clés `steps distance energy exercise sleep weight hr`, valeurs nombre/texte/liste/lignes (somme pour pas/distance/énergie/exercice/sommeil, min pour FC, dernière pour poids ; virgules, unités, m→km, min/s/`h:mm:ss`→h). KV `sante:days` (120 jours). Recopie les pas dans « Pas du jour » (ligne Notion du jour). `GET /api/sante` → `{days, hasToken}`.
- Lignes Notion : `edited` = `last_edited_time` (sert à l'historique des tendances).

### Accès, Réglages, Chrono (web/index.html)
- **Écran d'accès** (`#gate`) : sans clé, l'app entière est masquée (`html.locked`) ; la clé se saisit là (champ compatible Trousseau iCloud). L'URL de l'API vient de `config.js` (prioritaire sur `localStorage omni.api`). Une 401 efface la clé et rouvre l'écran.
- **Code de verrouillage** optionnel, local à l'appareil (`omni.pin` = SHA-256 + sel, `omni.lockAfter` en min) : protège un iPhone déverrouillé, ce n'est pas la barrière de sécurité (c'est la clé, vérifiée par le Worker).
- **Réglages** : Toi (synchronisé ; défauts prénom « Simon » + ville Marseille, posés une seule fois via `prefs.seeded`, modifiables ensuite) · Affichage (`omni.dev` : secondes, fond animé → classe `calm`, page d'ouverture) · Objectifs (`prefs.stepGoal`, `prefs.tapGoal`) · Agenda (`prefs.defCal`, `prefs.defDur`) · Confidentialité · Synchronisation (resynchro, export JSON).
- **Face ID** : réglage Confidentialité ; une fois activé, `omni.auth='passkey'`, la clé est **retirée** du localStorage, seule une session 12 h (`omni.sess`) est gardée ; écran `#gate` en mode `face` (Face ID lancé automatiquement, repli « Utiliser ma clé d'accès »).
- **Notifications** : carte Réglages ; abonnement Push depuis l'app installée sur l'écran d'accueil (iOS 16.4+) ; `sw.js` gère `push` et `notificationclick`.
- **Saisie naturelle** (palette ⌘K / Rechercher, gratuite, sans IA) : `parseQuick` → événement iCloud (« dentiste mardi 16h », « demain 14h30 réunion pendant 2h », « … @ lieu »), « tâche : … », « note : … ».
- **Ambiance automatique** (`omni.dev.autoLook`, `dayLook`, `nightLook`) selon le lever/coucher du soleil (Open-Meteo) ; un choix manuel la désactive.
- **Mode voyage** (`omni.dev.travel`) : si le fuseau de l'appareil ≠ Paris, `Z1()` = heure locale, `Z2()` = Paris.
- **Focus révision** (Études, module `FC`) : minuteur 15/25/45/60 min + pause 5 min, temps loggé dans `prefs` id `study`, bouton « Passer à … » (statut Notion).
- **Tendances** (Corps) : série/record ≥ objectif, moyenne de pas hebdo, séances, poids ; historique `prefs` id `hist` (une ligne n'est prise que si `edited` ≥ son jour).
- **Mails** (`#mails`, 3ᵉ entrée du dock avec pastille de non-lus `#mailBadge`) : filtres Réception / Non lus / Importants / Envoyés, lecture dans une feuille (marque lu) avec Répondre / Archiver / Non lu / Corbeille / lien Gmail, « Charger plus » (pagination). **Sélection multiple** : bouton Sélectionner, toucher l'avatar, ou appui long sur iPhone (`S.mailSel`) → barre flottante `#mlBar` (Tout, Lu, Non lu, Archiver, Supprimer = corbeille avec confirmation) ; actions optimistes annulées si erreur (`mailBatch`). **Écrire** (`mailCompose`) : À / Cc / Objet / message, suggestions d'adresses connues, brouillon gardé en mémoire tant que l'app est ouverte. Tuile Mails sur l'accueil iPhone, module Mails + module Santé dans le Cockpit (grille 3 × 2). Réglages › Connexions : Gmail (guide / connecter / déconnecter), expéditeurs importants, App Santé (guide du raccourci + création/révocation du jeton). Ligne GMAIL dans le HUD Holo. Actualisation toutes les 5 min et au retour dans l'app.
- **Santé** (Corps › carte « Santé · iPhone », `rSante`) : 7 mesures + barres 7 jours ; `sportStats().pas` = max(Notion, Santé du jour).
- **Chrono** (`#chrono`, module `CH`) : repris de l'artefact « Coach tapis & sac » ; réglages en `localStorage omni.chrono` ; plan du jour déduit de `PLAN` ; mode focus `html.chrun` ; en fin de séance complète, bouton « Enregistrer dans Notion » (`Fait` + `Tapis (min)`). Couleurs de phase : `--chWork/--chRest/--chWalk` par ambiance.

### Notion
- Journal des séances (sport) : **semaine type réutilisable sans date, vidée chaque lundi** (donc pas d'historique dans Notion : Omni le garde dans `prefs` id `hist`). Propriétés vérifiées le 17/12/2026 : Jour (titre « 4 · Jeudi »), Fait, Séance (Tapis + sac / Tapis / Repos / marche libre), Pas du jour, Tapis (min), Vitesse (km/h), Pente (%), Sac, Mode sac, Rounds, Ressenti (Facile/Correct/Dur/Trop dur), Poids (kg), Notes, formules 10 000 pas et Distance (km).
- Cours & fiches de révision : Cours (titre), Révision (📥 À lire / 📖 Lu / 🗂️ Fiche relue / ✅ Maîtrisé), Code ENI, Pages, Module, Compétences, Fichier source.
- La connexion interne Notion « Omni » a accès aux pages « ENI · Administrateur Système DevOps » et « Sport · Tapis & sac de frappe ».

## 4. Design system (validé par le propriétaire — ne pas changer de direction sans le lui demander)
- **Direction** : Liquid Glass (iOS 26) × Tesla, futuriste, haute qualité, **épuré**. Verre transparent avec liseré lumineux, peu de flou, fond sombre animé.
- **Ambiances** (`<html data-look="…">`, choix stocké en localStorage `omni.look`) :
  - `chrome` — **par défaut** : noir graphite, peinture multichrome (turquoise #2fe3cf → violet #8b5cff → magenta #ff5fd2 → or #ffc65a), liseré irisé conique (`@property --ang`), chiffres « chromés » ; l'irisé seulement en accent, le reste blanc/gris.
  - `nuit` — bleu glacé (rubans bleu/violet/rouge, sol en grille).
  - `rouge` — noir + rouge (#ff3b3b / #e82127) façon Tesla, fumée rouge (dérive lente), rouge utilisé avec parcimonie ; fond **assombri le 17/12** (moins de rouge dans le fond et les rubans, accent inchangé).
  - **Fond animé dans toutes les ambiances** : sol quadrillé qui défile (`.space .floor`, teinte `--floor` par ambiance) + dérive douce des rubans (`.flow`) ; coupé par `prefers-reduced-motion` et par Réglages › Fond animé (classe `calm`).
  - `givre` — clair (accessible seulement via Réglages).
  Sélecteur à pastilles dans la barre du haut (#lookBtn / #lookMenu) : Chrome, Nuit, Rouge.
- **CSS** : variables dans `:root`, puis un bloc par ambiance ajouté **à la fin** du `<style>` (couche « LIQUID GLASS », puis ROUGE, CHROME, typographie « cockpit »). Surfaces : `.tile`, `.pill`, `.dock`, `.sheet`, `.btn`, `.chip` (verre + `::before` pour le liseré).
- **Typographie** : chiffres en **Michroma** (`--num`), titres en **Inter Tight** (`--disp`), textes en **Inter** (`--body`). Polices auto-hébergées dans `web/fonts/` (pas de Google Fonts : vie privée + hors ligne).
- **Pièges connus** :
  - Ne **jamais** mettre de fond sur `body` : le décor `.space` (z-index −2) serait masqué. Le fond est sur `html`, `body` est transparent.
  - Dans le SVG, `var()` ne marche pas dans les attributs de présentation (`stop-color="var(--x)"`) : utiliser `style="stop-color:var(--x)"`.
  - Les couleurs d'événements viennent des calendriers iCloud ; en Chrome/Rouge, l'agenda est volontairement monochrome (classe `.ev` sur les arcs du cadran).
- **Accueil « Route » (iPhone ≤ 760 px)** — validé (brief `design/BRIEF.md`, cible `design/captures/m5-route.png`, rendus `design/rendu/`) : grande heure, 2ᵉ ville à droite, route en perspective SVG (`rRoute()`, projection `yAt`/`half` de la maquette) avec événements des 14 h à venir, étiquettes sans chevauchement, carte « En cours » (ou prochain), 3 compteurs tête haute ; le reste de l'accueil s'empile dessous. CSS dans le bloc `ACCUEIL « COCKPIT » + « ROUTE »` (préfixe `.ro-`). **« Cockpit » (bureau ≥ 761 px)** : rail de navigation vertical (le `#dock` restylé), grande heure + villes, carte « En cours » (`rCkNow`), règle du jour 06–24 avec heures de la 2ᵉ ville et nuits d'après le soleil (`rCkRuler`), 4 modules Corps/Études/Focus/Coffre (`rCkMods`) ; 2 colonnes de modules sous 1180 px. Classes `.ck-`.
- **Couche 3D** (classe `html.fx3d`, réglage Affichage › Effets 3D, `omni.dev.fx3d`) : parallaxe du décor suivant la souris (`--px/--py`), cartes qui s'inclinent (`--tx/--ty`), horloge en relief avec reflet (`-webkit-box-reflect`), règle inclinée qui se redresse au survol, entrée des modules depuis la profondeur, cartes du coffre holographiques. Seulement CSS + un `pointermove` en rAF ; coupée par `prefers-reduced-motion`, sans souris et par `calm`.
- **Mode « Holo »** (vue `#holo`, 2ᵉ entrée du dock, module JS `HO`, CSS préfixe `.ho-`) : centre de commande 3D interconnecté. Moteur maison en canvas 2D (projection perspective, aucune bibliothèque) : réacteur central gyroscopique, anneau du jour (24 h) avec les événements, 6 modules en orbite (Agenda, Corps, Études, Focus, Coffre, Monde) reliés au réacteur et entre eux par des faisceaux ; un faisceau s'allume quand les données sont liées (séance du jour ↔ agenda, cours ↔ fiche, tâches ↔ agenda…). Étiquettes = vrais boutons HTML ; clic → la caméra pivote et un panneau holographique s'ouvre (actions `data-act` existantes). Glisser = tourner (inertie), molette/pincement = zoom, Échap ferme. HUD : état Notion/iCloud/Coffre, heure + 2ᵉ ville, briefing tapé + lu à voix haute (`speechSynthesis`, fr-FR). Couleurs `--h1..4` par ambiance. Boucle rAF seulement sur la vue Holo et page visible ; `prefers-reduced-motion`/`calm` → pas d'auto-rotation ni de démarrage animé. Rendus : `design/rendu/*-holo-*.png`.
- **Scènes 3D par catégorie** (module `S3`, CSS `.s3`, conteneurs `#s3Agenda/#s3Corps/#s3Etudes/#s3Coffre/#s3Notes` en haut de chaque vue) : moteur commun (projection perspective, prismes, anneaux, sol, info-bulles, inertie, pincement) + une scène par vue — Agenda « semaine en relief » (jour × heure, événements en prismes, clic = jour/événement), Corps « tours de pas » (plan d'objectif, anneaux pas/tapis/séances, clic sur aujourd'hui = valider la séance), Études « constellation » (sphère, bandes par statut, liens par module, clic = passer au statut suivant), Coffre « carrousel » (clic = ouvrir le dossier ; masqué dans un dossier), Notes « orbite ». Les clics passent par les `data-act` existants (fonction `fire`). Boucle rAF seulement si la vue est affichée **et** la scène visible (IntersectionObserver) ; sous `calm`/mouvement réduit, dessin seulement quand ça bouge. `S3.sync(route)` est appelé par `render()` et en tête de `rAgenda/rSport/rCours/rNotes/rVault`. Rendus : `design/rendu/*-s3-*.png`.
- **Chrono 3D** (scène S3 `chrono`, `#s3Chrono`) : « orbite de séance » — chaque phase est un segment en relief (frappes hautes, repos bas, tapis moyen ; couleurs `--chWork/--chRest/--chWalk`), échelle compressée (durée^0,6) pour que les rounds restent lisibles, graduations toutes les 5 min dans les longues phases, orbe qui avance en direct (scène `live` lisant `CH.view()`), cœur qui bat au rythme de la phase ; toucher le cœur = Démarrer/Pause (`#chGo`). Reste visible en mode focus (`html.chrun`, hauteur réduite).
- **Holo cliquable** : dans la 3D, modules (→ panneau), arcs d'événements de l'anneau du jour (→ fiche événement), cœur (→ briefing vocal), faisceaux actifs (→ info-bulle « pourquoi ce lien », clic = module) ; info-bulle `#hoTip` au survol ; lignes d'état du HUD = liens (Notion → Études, iCloud → Agenda, Coffre, Synchro → Réglages).
- **Holo en accueil** (`html.hhome`, réglage Affichage › « Accueil holographique », `omni.dev.holoHome`, **désactivé par défaut** depuis le 17/12 à la demande du propriétaire : il préfère le Cockpit / la Route ; la vue Holo reste dans le dock) : l'élément `#ho` est déplacé dans `#hoHome` en haut d'Aujourd'hui (et remis dans `#v-holo` sur la vue Holo) ; remplace l'en-tête Cockpit (bureau) et la Route (iPhone), la règle du jour et les modules restent dessous. Sur l'accueil : molette = défilement (zoom avec Ctrl), `touch-action:pan-y` sur iPhone.
- **Mouvement sur téléphone** (écrans sans survol, `hover:none`) : la couche 3D n'exige plus de souris. `--px/--py` viennent du **gyroscope** (`deviceorientation`, position de repos qui suit lentement la main) si autorisé, sinon d'une **dérive douce** automatique ; parallaxe du décor, route de l'accueil qui pivote légèrement, en-tête/HUD/carte « En cours » qui glissent, tuiles qui s'inclinent un peu. La **route défile vers toi** (lignes au sol + pointillés peints dans le canvas `#roFx` par `roPaint(RO_PH)` à chaque image, période 2,4 s ; les événements restent dans le SVG à leur heure). **Fluidité (mesurée le 17/12)** : ne jamais animer une variable CSS posée sur un parent à chaque image (recalcul de style de toute la page : 17 i/s → 38 i/s une fois corrigé). Sur téléphone, le moteur pose directement `translate`/`transform` sur quelques calques (blobs, rubans, sol, `.ro-hd`, `.ro-hud`, `.ro-3d`) ; au bureau, `--px/--py` vont sur `.space` et `.ck-clock` seulement. Sol : la grille défile en `transform` (`.floor::before`), pas en `background-position`. Liserés tournants (`@property --ang`) coupés sous `hover:none`. Mesure : `Emulation.setCPUThrottlingRate` 4 + métriques CDP `RecalcStyleDuration`. Gyroscope : position de repos recalée lentement (~25 s), état en direct dans Réglages (`#pGyroSt`), activation sur `click` (geste exigé par iOS). iOS exige une autorisation déclenchée par un toucher : pastille unique « 3D qui suit ton téléphone ? » (`omni.dev.gyro` = on/off) + réglage Affichage › « 3D au mouvement du téléphone » (`#pGyro`, mobile seulement, classe `.hide-d`). Boucle à chaque image (60/120 Hz) ; coupée par mouvement réduit, `calm` et Effets 3D désactivés. Si rien ne bouge sur l'iPhone : vérifier Réglages iOS › Accessibilité › Mouvement › Réduire les animations.
- **Idées rejetées** (ne pas reproposer) : version « classique » claire d'origine, grande horloge étirée façon écran verrouillé iOS, polices ultra-fines seules, noms Atlas/Prism.

## 5. Tester avant de pousser
```bash
node --check worker/src/index.js                      # syntaxe de l'API
cd web && python -m http.server 8787                  # puis http://localhost:8787/?demo  (données d'exemple)
cd worker && npm ci && npx wrangler deploy --dry-run  # valide wrangler.toml (remplacer temporairement l'id KV)
```
- Mode démo : `?demo` charge des données d'exemple signalées par un badge.
- Captures : Playwright (`chromium.launch()`), ambiance forcée via `localStorage.setItem('omni.look','"chrome"')`. Vérifier : aucune erreur JS (`pageerror`), desktop + iPhone.
- Tests locaux du Worker : `worker/.dev.vars` (ignoré par git) avec `OMNI_KEY=...`, puis `npx wrangler dev`.

## 6. Déployer / vérifier
- Un push sur `main` suffit : `worker/**` → workflow API ; tout push → workflow Pages.
- Suivre avec `gh run list` / `gh run watch` (si la CLI GitHub est installée) ou l'onglet Actions.
- Santé : `curl -s -o /dev/null -w "%{http_code}" <API>/api/health` → `401` sans clé.
- Rollback site : `git revert <commit>` + push. Rollback API : `npx wrangler rollback` (dans `worker/`) ou tableau de bord Cloudflare → Deployments.

## 7. État d'avancement
- ✅ Site en ligne, API déployée, clé Omni saisie, stockage OK, Notion branché (secret `NOTION_TOKEN` ajouté).
- ⏳ À faire avec lui :
  0. **Gmail** : projet Google Cloud + Gmail API + consentement « Externe » publié + ID client Web → secrets `GMAIL_CLIENT_ID`/`GMAIL_CLIENT_SECRET` → Réglages › Connexions › Connecter. **Santé** : Réglages › Connexions › App Santé › Créer mon jeton → raccourci « Omni Santé » + automatisations.
  1. **iCloud** : mot de passe d'app sur appleid.apple.com (« Omni ») → secrets `ICLOUD_USER` + `ICLOUD_APP_PASSWORD` → relancer le workflow API → vérifier l'agenda (création + suppression d'un événement test).
  2. **Widget** : app Scriptable → script « Omni » = `widget/omni-widget.js` → lancer une fois (URL API + clé → Trousseau) → ajouter le widget.
  3. Vérifier les vraies données Notion dans Corps / Études et ajuster si les noms de propriétés diffèrent.
- Tests sans Node : l'API se teste dans Chromium (Playwright) en important `worker/src/index.js` comme module avec un KV simulé et un authentificateur WebAuthn virtuel (CDP `WebAuthn.addVirtualAuthenticator`).
- Les appels réels Notion / iCloud n'ont jamais été testés hors production : en cas d'erreur, lire `/api/health` et les logs Cloudflare (`npx wrangler tail`).
