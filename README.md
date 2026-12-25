# Oryn

*Your life, in orbit.* (Nom technique du dépôt, de l'adresse et de l'API : `omni`.)

Tableau de bord personnel : la journée en 3D, agenda iCloud, mails, sport et cours depuis Notion, notes, tâches, coffre de documents, et un assistant vocal qui agit dans l'app. Interface « Liquid Glass » (ambiances Chrome, Nuit, Rouge), installable sur l'écran d'accueil de l'iPhone, avec un widget Scriptable.

## Architecture

```
iPhone / navigateur
   │  https://crypt0dock.github.io/omni/        ← site statique (GitHub Pages, public, sans aucun secret)
   ▼
Cloudflare Worker  https://omni-api.TON-SOUS-DOMAINE.workers.dev   ← API privée (gratuite)
   │  vérifie la clé OMNI_KEY à chaque requête, garde tous les secrets
   ├── Notion API      (sport, cours)
   ├── iCloud CalDAV   (agenda) et Gmail (mails, par OAuth)
   ├── Workers AI      (écoute et réponses de l'assistant, quand la machine est absente)
   ├── Durable Objects (notes, tâches et réglages ; liaisons avec la machine de l'assistant et la maison)
   └── Workers KV      (fichiers du coffre, sessions, caches)
        ▲
        ║ connexion sortante, aucun port ouvert
   Machine de l'assistant (vm/, facultative) : Gemini par le compte de la personne, voix, modification de l'app
```

Pourquoi un Worker ? Le site GitHub Pages est public et ne peut pas garder de secret. Le navigateur ne peut pas non plus appeler Notion ou iCloud directement (CORS). Le Worker sert d'intermédiaire : c'est lui qui détient les jetons, jamais le site.

| Élément | Où | Public ? |
|---|---|---|
| Code du site et du Worker | GitHub | Oui (aucun secret dedans) |
| Jetons Notion / iCloud, clé Omni | Secrets GitHub → secrets du Worker | Non |
| Notes, tâches, réglages | Durable Object `Listes` (Cloudflare) | Non, accessibles seulement avec la clé |
| Documents du coffre | Workers KV (Cloudflare) | Non, accessibles seulement avec la clé |
| Clé Omni sur ton iPhone | Stockage local du navigateur, ou rien du tout avec Face ID | Non |
| Code du widget (`w.…`) | Trousseau de l'iPhone | Non ; il ne lit que le widget et se retire à tout moment |

Coût : 0 €. Limites gratuites de Cloudflare : 100 000 requêtes Worker par jour, KV 100 000 lectures et 1 000 écritures par jour, 1 Go de stockage, ce qui est largement suffisant pour un usage personnel.

```
.
├── web/                 site (GitHub Pages)
├── worker/              API (Cloudflare Worker) + wrangler.toml
├── widget/              script Scriptable pour le widget iPhone
├── vm/                  machine de l'assistant : Gemini, voix, atelier (guide : vm/LISEZMOI.md)
├── tests/               recette dans un vrai navigateur, serveur, service worker, atelier
└── .github/workflows/   déploiements automatiques (Pages + Worker), tests de chaque proposition
```

Détails, règles et pièges connus : [`CLAUDE.md`](CLAUDE.md).

---

## Déploiement pas à pas (faisable depuis un iPhone, environ 15 min)

> Tout ce qui peut être automatique l'est : le workflow retrouve ton compte Cloudflare, crée le stockage KV `OMNI`,
> le sous-domaine `workers.dev`, et renseigne l'adresse de l'API dans le site. Il ne te reste que 2 secrets à saisir.
> Ne colle **jamais** un jeton dans un fichier du dépôt ou dans une conversation.

### 1. Jeton Cloudflare
dash.cloudflare.com → icône profil → **Profile** → **API Tokens** → **Create Token** → ligne « Edit Cloudflare Workers » → **Use template**
→ *Account Resources* : Include + ton compte ; *Zone Resources* : Include + All zones → **Continue to summary** → **Create Token** → **Copy**.
Range-le dans l'app Mots de passe.

### 2. Dépôt GitHub + code
1. github.com (Safari : menu de la page → *Demander le site pour ordinateur*) → **+** → **New repository** → nom `omni`, **Public**, coche *Add a README* → **Create repository**.
2. **Add file → Upload files** → choisis `omni.zip` → **Commit changes**.
3. **Code → Codespaces → Create codespace on main**, puis dans le **Terminal** :
   ```bash
   unzip -q omni.zip && cp -r omni/. . && rm -rf omni omni.zip   # décompresse à la racine
   openssl rand -hex 32                                          # ta clé Omni : copie-la dans Mots de passe
   git add -A && git commit -m "Omni : version initiale" && git push
   ```
   Si `git push` refuse les fichiers `.github/workflows` (« without `workflow` scope ») : `unset GITHUB_TOKEN && gh auth login -w -s workflow`, puis relance `git push`.
4. Supprime le Codespace (**Code → Codespaces → ••• → Delete**).

### 3. Pages et secrets
1. **Settings → Pages → Source : GitHub Actions**.
2. **Settings → Secrets and variables → Actions → New repository secret** :
   | Nom | Valeur | Quand |
   |---|---|---|
   | `CLOUDFLARE_API_TOKEN` | jeton de l'étape 1 | maintenant |
   | `OMNI_KEY` | clé générée à l'étape 2.3 | maintenant |
   | `NOTION_TOKEN` | jeton d'intégration Notion | plus tard |
   | `ICLOUD_USER` | e-mail de ton identifiant Apple | plus tard |
   | `ICLOUD_APP_PASSWORD` | mot de passe d'app Apple | plus tard |

### 4. Déployer
**Actions → Déployer l'API (Cloudflare Worker) → Run workflow**. Coche verte ≈ 1 min ; le site se republie ensuite tout seul.
Le résumé du workflow affiche l'adresse de l'API. Vérification :

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://omni-api.${SOUS_DOMAINE}.workers.dev/api/health   # 401 attendu
```

### 5. iPhone
- Safari → `https://crypt0dock.github.io/omni/` → **Partager → Sur l'écran d'accueil**.
- Ouvre Omni → **Réglages** : l'adresse du serveur est déjà remplie → colle ta clé `OMNI_KEY` → *Tester*.

### 6. Plus tard : Notion, iCloud, widget
- **Notion** : notion.so/profile/integrations → nouvelle intégration interne « Omni » (lire + mettre à jour le contenu) → copie le jeton → secret `NOTION_TOKEN`.
  Puis partage tes deux bases avec elle : `•••` → *Connexions* → *Omni*. (Les ID des bases sont déjà dans `worker/wrangler.toml`.)
- **iCloud** : appleid.apple.com → *Mots de passe pour app* → « Omni » → secrets `ICLOUD_USER` et `ICLOUD_APP_PASSWORD`.
- Relance **Déployer l'API**.
- **Widget** : app Scriptable → nouveau script « Omni » → colle `widget/omni-widget.js` → lance-le une fois (adresse de l'API + code du widget, à créer dans Réglages › Connexions ; rangés dans le Trousseau)
  → écran d'accueil → appui long → **+** → Scriptable → *Modifier le widget* → Script : **Omni**.

---

## Vérification rapide

- [ ] `curl …/api/health` sans clé → `401` ; avec clé → `"ok":true`
- [ ] Le site affiche l'heure de Paris et de Bangkok, et le point d'état est allumé
- [ ] Agenda : tes calendriers iCloud apparaissent ; créer un événement test, le voir dans l'app Calendrier, puis le supprimer
- [ ] Corps : cocher « Fait » met à jour la ligne du jour dans Notion
- [ ] Coffre : ajouter une photo, la rouvrir, la supprimer
- [ ] Le widget affiche les prochains événements

## Retour arrière (rollback)

| Problème | Action |
|---|---|
| Le site est cassé après un push | `git revert <commit>` puis `git push` : Pages republie la version précédente |
| L'API est cassée | Cloudflare → *Workers & Pages → omni-api → Deployments* → **Rollback** sur la version précédente (ou `npx wrangler rollback` dans `worker/`). Refusé au-delà d'une migration de Durable Object : dans ce cas `git revert <commit>` en gardant les blocs `durable_objects` et `migrations` de `wrangler.toml` |
| Clé Omni exposée | Génère une nouvelle clé (`openssl rand -hex 32`), mets à jour le secret `OMNI_KEY`, relance « Déployer l'API », ressaisis-la sur tes appareils |
| Jeton Notion exposé | Régénère-le dans l'intégration Notion, mets à jour `NOTION_TOKEN`, relance le workflow |
| Mot de passe iCloud exposé | Révoque-le sur appleid.apple.com, crée-en un autre, mets à jour `ICLOUD_APP_PASSWORD` |

## Développement local

```bash
cd worker
npm ci                              # installe wrangler (versions figées par package-lock.json)
cp .dev.vars.example .dev.vars      # puis remplace les ${...} — ce fichier est ignoré par git
npx wrangler dev                    # API locale sur http://localhost:8787
```

Le site s'ouvre en mode démonstration, sans serveur ni compte, avec `web/index.html?demo` (données d'exemple clairement signalées).

## Licences

Polices Inter, Inter Tight et Michroma : SIL Open Font License 1.1 (voir `web/fonts/LICENSE.md`).
