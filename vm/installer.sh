#!/usr/bin/env bash
# Installe ou met à jour l'assistant sur la machine. Relançable sans risque.
#   bash vm/installer.sh <adresse de la VM> [adresse de l'API]
# Dernière ligne affichée : l'empreinte du mot de passe de la machine (pas un secret), à ranger dans le secret GitHub PONT_EMPREINTE.
set -euo pipefail
cd "$(dirname "$0")"
IP=${1:?adresse de la VM} CLE=${CLE:-$HOME/.ssh/virgile_vm}
API=${2:-$(curl -fsS https://crypt0dock.github.io/omni/config.js | sed -nE "s/.*OMNI_API *= *['\"](https:[^'\"]+)['\"].*/\1/p")}
[ -n "$API" ] || { echo "Adresse de l'API introuvable" >&2; exit 1; }
v() { ssh -i "$CLE" -o BatchMode=yes -o ConnectTimeout=15 "virgile@$IP" "$@"; }
ssh -i "$CLE" -o BatchMode=yes "capitaine@$IP" 'dpkg -s python3-websockets >/dev/null 2>&1 || sudo apt-get install -y -qq python3-websockets >/dev/null'
tar -C fichiers -cf - pont.py agent.md settings.json trousseau.service pont.service | v 'umask 077; mkdir -p ~/pont && tar -C ~/pont -xf -'
printf 'PONT_URL=%s/api/pont\n' "$(printf %s "$API" | sed -E 's#^http#ws#; s#/+$##')" | v 'umask 077; mkdir -p ~/.config/virgile; cat > ~/.config/virgile/pont.env'
v 'bash -s' <<'V'
set -euo pipefail; umask 077
C=~/.config/virgile; mkdir -p ~/vide ~/.config/systemd/user ~/.local/share/keyrings ~/.gemini/antigravity-cli ~/.gemini/config/agents
[ -s $C/trousseau ] || head -c 32 /dev/urandom | base64 | tr -d '\n' > $C/trousseau
[ -s $C/jeton ] || printf 'v.%s' "$(head -c 48 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=\n')" > $C/jeton
cp ~/pont/agent.md ~/.gemini/config/agents/virgile.md; cp ~/pont/settings.json ~/.gemini/antigravity-cli/settings.json
cp ~/pont/trousseau.service ~/pont/pont.service ~/.config/systemd/user/
[ -x ~/.local/bin/agy ] || { curl -fsSL https://antigravity.google/cli/install.sh -o ~/pont/agy.sh; bash ~/pont/agy.sh >/dev/null; }
systemctl --user mask -q gnome-keyring-daemon.socket gnome-keyring-daemon.service 2>/dev/null || true
systemctl --user daemon-reload; systemctl --user enable -q --now trousseau.service; systemctl --user enable -q pont.service; systemctl --user restart pont.service
~/.local/bin/agy login --status >/dev/null 2>&1 || echo "Compte Google à relier : agy login --no-browser" >&2
printf %s "$(cat $C/jeton)" | sha256sum | cut -c1-64
V
