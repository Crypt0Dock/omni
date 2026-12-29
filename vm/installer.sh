#!/usr/bin/env bash
# Installe ou met à jour l'assistant sur la machine. Relançable sans risque.
#   bash vm/installer.sh <adresse de la VM> [adresse de l'API]
# Dernière ligne affichée : l'empreinte du mot de passe de la machine (pas un secret), à ranger dans le secret GitHub PONT_EMPREINTE.
set -euo pipefail
cd "$(dirname "$0")"
IP=${1:?adresse de la VM} CLE=${CLE:-$HOME/.ssh/virgile_vm}
API=${2:-$(curl -fsS https://crypt0dock.github.io/omni/config.js | sed -nE "s/.*OMNI_API *= *['\"](https:[^'\"]+)['\"].*/\1/p")}
[ -n "$API" ] || { echo "Adresse de l'API introuvable" >&2; exit 1; }
v() { ssh -i "$CLE" -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 "virgile@$IP" "$@"; }
c() { ssh -i "$CLE" -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 "capitaine@$IP" "$@"; }

# 1. Le gardien du dépôt : un compte à part, sans mot de passe ni terminal, qui seul détient la clé GitHub (créée ici, elle n'en sort jamais)
DEPOT=${DEPOT:-$(git remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')}
tar -C fichiers -cf - depot.py mcp.py depot.service | c 'rm -rf ~/oryn && mkdir ~/oryn && tar -C ~/oryn -xf -'
c "sudo DEPOT='$DEPOT' bash -s" <<'C'
set -euo pipefail
dpkg -s python3-websockets nodejs git >/dev/null 2>&1 || { apt-get update -qq; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends python3-websockets nodejs git >/dev/null 2>&1; }
id depot >/dev/null 2>&1 || useradd --system --home-dir /srv/depot --create-home --shell /usr/sbin/nologin depot
install -d -o depot -g depot -m 700 /srv/depot /srv/depot/.ssh; install -d -m 755 /opt/oryn
[ -s /srv/depot/.ssh/cle ] || sudo -u depot ssh-keygen -q -t ed25519 -N '' -C virgile -f /srv/depot/.ssh/cle
# les empreintes de GitHub, lues chez lui en https : la connexion ssh ne fait confiance qu'à elles
curl -fsS https://api.github.com/meta | python3 -c 'import json,sys; print("\n".join("github.com "+k for k in json.load(sys.stdin)["ssh_keys"]))' > /srv/depot/.ssh/known_hosts; chown depot: /srv/depot/.ssh/known_hosts
install -m 755 ~capitaine/oryn/depot.py ~capitaine/oryn/mcp.py /opt/oryn/; install -m 644 ~capitaine/oryn/depot.service /etc/systemd/system/; rm -rf ~capitaine/oryn
echo "DEPOT=$DEPOT" > /etc/oryn-depot.env
C
# la clé n'ouvre que ce dépôt. Elle se retire d'un geste : GitHub › Settings › Deploy keys
PUB=$(c 'sudo cat /srv/depot/.ssh/cle.pub')
gh api "repos/$DEPOT/keys" --jq '.[].key' | grep -qF "$(cut -d' ' -f2 <<<"$PUB")" || printf %s "$PUB" | gh repo deploy-key add - -R "$DEPOT" -w -t "Virgile (sa machine)" >/dev/null
c 'sudo systemctl daemon-reload && sudo systemctl enable -q depot && sudo systemctl restart depot'
# 1 Go de mémoire : ce qui dort est compressé en mémoire (zram) avant d'aller sur le disque, cent fois plus lent ; et les services sans objet ici sont arrêtés.
# Retour en arrière : sudo systemctl disable --now oryn-zram ; sudo systemctl unmask <service>
tar -C fichiers -cf - oryn-zram.service | c 'rm -rf ~/oryn && mkdir ~/oryn && tar -C ~/oryn -xf -'
c 'sudo bash -s' <<'C'
set -euo pipefail
install -m 644 ~capitaine/oryn/oryn-zram.service /etc/systemd/system/; rm -rf ~capitaine/oryn; echo 'vm.swappiness=120' > /etc/sysctl.d/60-virgile.conf; sysctl -q -p /etc/sysctl.d/60-virgile.conf
systemctl daemon-reload; systemctl enable -q --now oryn-zram || echo "zram indisponible : la machine s'en passera" >&2
for s in multipathd.socket multipathd fwupd-refresh.timer fwupd ModemManager udisks2; do systemctl mask -q --now $s 2>/dev/null || true; done
# la voix a le droit de rester en mémoire vive (voix.py, mlockall). La limite ne se prend qu'au démarrage de la session de services du compte
l='virgile - memlock 2097152'; f=/etc/security/limits.d/oryn.conf; [ "$(cat $f 2>/dev/null)" = "$l" ] || { echo "$l" > $f; systemctl restart user@$(id -u virgile); }
C

# 2. La voix : les mêmes fichiers que dans l'app, pris chez leurs éditeurs et vérifiés un par un. Sans elle, l'app calcule la voix elle-même, plus lentement
tar -C fichiers -cf - voix.py -C ../../web/voix lea.bin hugo.bin marc.bin | v 'umask 077; mkdir -p ~/pont ~/voix && tar -C ~/voix -xf - && mv ~/voix/voix.py ~/pont/'
v 'umask 077; python3 -I ~/pont/voix.py installe' || echo "La voix n'a pas pu être installée : l'app s'en passera" >&2

# 3. L'assistant
tar -C fichiers -cf - pont.py agent.md atelier.md projet.md objet.md mentor.md settings.json trousseau.service pont.service | v 'umask 077; mkdir -p ~/pont && tar -C ~/pont -xf -'
printf 'PONT_URL=%s/api/pont\nDEPOT=%s\n' "$(printf %s "$API" | sed -E 's#^http#ws#; s#/+$##')" "$DEPOT" | v 'umask 077; mkdir -p ~/.config/virgile; cat > ~/.config/virgile/pont.env'
v 'bash -s' <<'V'
set -euo pipefail; umask 077
C=~/.config/virgile; mkdir -p ~/vide ~/.config/systemd/user ~/.local/share/keyrings ~/.gemini/antigravity-cli ~/.gemini/config/agents
[ -s $C/trousseau ] || head -c 32 /dev/urandom | base64 | tr -d '\n' > $C/trousseau
[ -s $C/jeton ] || printf 'v.%s' "$(head -c 48 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=\n')" > $C/jeton
for a in atelier projet objet mentor; do cp ~/pont/$a.md ~/.gemini/config/agents/$a.md; done; cp ~/pont/agent.md ~/.gemini/config/agents/virgile.md; cp ~/pont/settings.json ~/.gemini/antigravity-cli/settings.json
cp ~/pont/trousseau.service ~/pont/pont.service ~/.config/systemd/user/
# le programme d'installation de Google est comparé à celui qui a été relu (25/12/2026). S'il a changé : le relire, puis mettre la nouvelle empreinte ici
if [ ! -x ~/.local/bin/agy ]; then
  curl -fsSL https://antigravity.google/cli/install.sh -o ~/pont/agy.sh
  echo "588bcc376fb7c3ba60f3720bccb3c431644e1e19aebffb32db2be857dcbd15d5  $HOME/pont/agy.sh" | sha256sum -c --quiet || { echo "L'installateur de Google a changé depuis sa relecture : ~/pont/agy.sh est à relire avant de continuer" >&2; exit 1; }
  bash ~/pont/agy.sh >/dev/null
fi
echo "agy $(~/.local/bin/agy --version 2>/dev/null | head -1)" >&2
systemctl --user mask -q gnome-keyring-daemon.socket gnome-keyring-daemon.service 2>/dev/null || true
systemctl --user daemon-reload; systemctl --user enable -q --now trousseau.service; systemctl --user enable -q pont.service; systemctl --user restart pont.service
~/.local/bin/agy login --status >/dev/null 2>&1 || echo "Compte Google à relier : agy login --no-browser" >&2
printf %s "$(cat $C/jeton)" | sha256sum | cut -c1-64
V
