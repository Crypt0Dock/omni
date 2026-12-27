# La machine de l'assistant

Une petite VM Linux qui reste allumée et répond aux questions avec **Gemini, par le compte Google de la personne**.
Pas de clé API, pas de facture à l'usage : c'est l'outil officiel de Google (`agy`, Antigravity CLI) qui tourne, connecté une fois.

```
iPhone ─► API Oryn (Cloudflare Worker) ─► Pont (Durable Object) ◄══ connexion sortante ══ VM ─► agy ─► Gemini
```

La VM appelle le serveur, jamais l'inverse : aucun port n'est ouvert pour cela. Si elle est éteinte, Cloudflare répond à sa place et l'app le dit.

## Ce qu'il y a ici

| Fichier | Rôle |
|---|---|
| `azure.sh` | crée la VM chez Azure (réseau, pare-feu). Aucun budget d'alerte n'est créé : regarder de temps en temps Azure › Cost Management |
| `cloud-init.yaml` | prépare la VM au premier démarrage ; marche aussi chez un autre hébergeur (Ubuntu 24.04) |
| `installer.sh` | installe ou met à jour le programme sur la VM ; relançable |
| `fichiers/pont.py` | le programme : reçoit une question, la donne à `agy`, renvoie la réponse au fil de l'eau |
| `fichiers/voix.py` | sa voix : le même modèle libre que dans l'app (Supertonic 3), calculé ici, une à deux secondes par phrase |
| `fichiers/agent.md` | la consigne donnée à Gemini : ton, format, une seule recherche web |
| `fichiers/settings.json` | le verrou : ni commande, ni lecture, ni écriture de fichier ; crédits payants coupés |
| `fichiers/atelier.md`, `projet.md` | les consignes de l'IA pour modifier l'app, et pour répondre aux questions sur son code |
| `fichiers/objet.md` | la consigne de l'agent « objet » : décrire un objet en pièces, une ligne JSON par pièce, sans aucun outil. Le même texte est dans `worker/src/objet.js` pour le relais Cloudflare : changer l'un, c'est changer l'autre (`tests/serveur.mjs` les compare) |
| `fichiers/mcp.py` | les seuls outils de cette IA : chercher, lire, remplacer, vérifier, proposer, renoncer |
| `fichiers/depot.py` | **le gardien** : seul à détenir la clé GitHub, il refuse ce qui n'est pas permis et ne publie que ce que GitHub a testé |
| `fichiers/*.service` | les services qui démarrent avec la VM |

## De A à Z

Toutes les commandes `ssh` de cette page utilisent la clé créée par `azure.sh` : ajouter `-i ~/.ssh/virgile_vm`.

```bash
az login                                   # 1. se connecter à Azure (dans le navigateur)
bash vm/azure.sh                           # 2. créer la machine ; affiche son adresse ${IP}
bash vm/installer.sh ${IP}                 # 3. installer ; la dernière ligne est l'empreinte du mot de passe de la VM
ssh -t virgile@${IP} '~/.local/bin/agy login --no-browser'   # 4. relier le compte Google : ouvrir le lien, coller le code dans ce terminal
gh secret set PONT_EMPREINTE               # 5. coller l'empreinte, puis relancer le workflow « API »
ssh virgile@${IP} 'systemctl --user restart pont'            # 6. démarrer
```

Le code de l'étape 4 se colle dans le terminal, nulle part ailleurs. L'empreinte n'est pas un secret en soi : elle ne permet pas de retrouver le mot de passe, qui reste sur la VM.

## L'atelier : modifier l'app depuis l'app

```
« Modifie l'app : … » ─► accord ─► agy (compte virgile) ─► mcp.py ─► depot.py (compte depot, clé GitHub) ─► branche virgile/<id> ─► tests GitHub ─► accord ─► main
```

- Deux comptes séparés : l'IA tourne sous `virgile` et ne peut pas lire la clé, qui appartient à `depot`.
- La clé (« deploy key ») est créée sur la VM par `installer.sh`, n'en sort jamais et n'ouvre que ce dépôt. La retirer : GitHub › Settings › Deploy keys › « Virgile (sa machine) ».
- Pousser sur GitHub suffit à déployer : l'atelier n'a pas besoin d'un accès à Cloudflare.
- Le dépôt est public : le gardien refuse un secret, une adresse e-mail, un numéro de téléphone français ou une préférence de la personne recopiée mot pour mot, dans le code comme dans la description.
- L'IA ne décide pas seule : dès qu'elle touche aux tests, la mise en ligne directe est coupée et la personne est prévenue.
- « Revenir en arrière » remet du code déjà testé, donc sans attendre de nouveaux tests.
- Voir ce qui a été changé : `git log --author=Virgile`. Revenir en arrière : « reviens à la version d'avant » dans l'app, ou `git revert <commit>` puis `git push`.
- Essai complet, sans quota ni réseau, sous Linux : `python3 tests/atelier.py`.

## Sa voix

`pont.py` charge `voix.py` dès le départ et le garde prêt : un mot dit dans le vide toutes les trois minutes (environ 330 Mo, verrouillés en mémoire vive par `mlockall` : `grep VmLck /proc/$(pgrep -f voix.py)/status` ne doit pas dire 0 ; le recharger après une nuit prenait plus de 20 s). Préparer Gemini pour la question suivante attend une seconde sans calcul de voix, pour ne pas retarder la première phrase ; lire le quota et faire le ménage en attendent trois. `oryn-zram.service` compresse en mémoire ce qui dort, au lieu de l'écrire sur le disque. Le texte arrive par la même connexion, le MP3 repart, rien n'est écrit sur le disque.

- Installée par `installer.sh` dans `~/voix` (260 Mo, une seule fois, fichiers à version figée et empreintes vérifiées).
- Une nouvelle réponse annule ce qui restait à dire de la précédente.
- Si la machine se tait, l'app calcule la voix sur l'appareil si elle y est installée ; sinon il répond par écrit.
- S'en passer : Réglages › Assistant › « Voix calculée par ta machine ».

## Vérifier

```bash
ssh virgile@${IP} 'systemctl --user is-active trousseau pont'      # active, active
ssh virgile@${IP} 'journalctl --user -u pont -n 20 -o cat'         # « branchée », puis des durées ; jamais le contenu
ssh virgile@${IP} '~/.local/bin/agy login --status'                # le compte relié
ssh virgile@${IP} '~/.local/bin/agy usage'                         # ce qui reste du quota de la semaine
ssh capitaine@${IP} 'systemctl is-active depot; sudo journalctl -u depot -n 20 -o cat'   # le gardien du dépôt
```

Dans l'app : page de l'assistant › ⋯ › Mise en service › « Gemini, avec ton compte » › Essayer.

## Quand ça ne va pas

| Ce qu'on voit | Cause | Remède |
|---|---|---|
| `débranchée : InvalidStatusCode 401` | l'empreinte du serveur n'est pas celle de cette VM | refaire l'étape 5 |
| `débranchée : InvalidStatusCode 404` | `PONT_EMPREINTE` absent du serveur | étape 5, puis relancer le workflow « API » |
| `question : …, connexion` | Google demande de se reconnecter | étape 4 |
| `question : …, quota` | quota de la semaine épuisé | attendre la date affichée dans l'app ; Cloudflare répond en attendant |
| « Votre machine ne répond pas » pour l'atelier seulement | le gardien est arrêté | `ssh capitaine@${IP} 'sudo systemctl restart depot'` |
| il répond par écrit seulement | la voix n'est pas installée ou ne démarre pas | `ssh … 'ls ~/voix/pret'`, puis relancer `bash vm/installer.sh ${IP}` |
| l'atelier ne peut plus pousser | la clé a été retirée de GitHub | relancer `bash vm/installer.sh ${IP}` : il la remet |
| SSH refusé | l'adresse Internet du PC a changé | `bash vm/azure.sh acces` |

## Revenir en arrière

- Ne plus s'en servir : Réglages › Assistant › « Répondre avec ton compte Gemini ». Rien d'autre ne change.
- Couper la VM du serveur : `gh secret delete PONT_EMPREINTE`, puis relancer le workflow « API », qui le retire du serveur.
- Changer son mot de passe : effacer `~/.config/virgile/jeton` sur la VM, puis étapes 3 et 5.
- Tout supprimer chez Azure (**définitif**) : `az group delete -n virgile-rg`. Penser aussi à retirer l'accès sur la page de sécurité du compte Google.

## Limites connues

- Une question à la fois : une nouvelle remplace la précédente.
- Le quota est celui de l'abonnement, à la semaine. Mesuré le 24/12 sur peu d'essais : environ 0,1 % par question simple, 0,2 à 0,4 % avec recherche web, environ 4 % par modification de l'app. Mesuré le 26/12 : 1,1 à 1,5 % par objet construit en 3D (« low »), environ 3 % s'il est refait plus soigneusement (« medium »).
- Usage strictement personnel : c'est le compte d'une personne, il ne doit servir qu'à elle. À revoir avant toute version à plusieurs.
- L'outil de Google range sa connexion à deux endroits possibles selon qu'il se croit à distance ou non ; `pont.service` s'en occupe (voir son commentaire).
