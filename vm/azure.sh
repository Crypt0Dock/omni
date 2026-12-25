#!/usr/bin/env bash
# Crée (ou remet d'aplomb) la VM de l'assistant chez Azure. Relançable sans risque.
#   bash vm/azure.sh            crée tout
#   bash vm/azure.sh acces      remet l'accès SSH sur l'adresse Internet actuelle de ce PC
# Tout effacer (la VM et son disque, définitif) : az group delete -n virgile-rg
set -euo pipefail
cd "$(dirname "$0")"
REGION=${REGION:-denmarkeast} TAILLE=${TAILLE:-Standard_B2ats_v2} G=virgile-rg CLE=${CLE:-$HOME/.ssh/virgile_vm}
command -v az >/dev/null || az() { "$LOCALAPPDATA/azure-cli/python.exe" -IBm azure.cli "$@"; }
a() { az "$@" --only-show-errors -o none; }
ici=$(curl -4 -fsS https://www.cloudflare.com/cdn-cgi/trace | sed -n 's/^ip=//p'); [ -n "$ici" ]
regle() { a network nsg rule create -g $G --nsg-name virgile-nsg -n ssh-maison --priority 100 --access Allow --direction Inbound --protocol Tcp --destination-port-ranges 22 --source-address-prefixes "$ici"; }
[ "${1:-}" = acces ] && { regle; echo "Accès SSH remis sur ce PC."; exit; }
[ -f "$CLE" ] || ssh-keygen -q -t ed25519 -N '' -C virgile-vm -f "$CLE"
a group create -n $G -l "$REGION" --tags projet=oryn
a network nsg create -g $G -n virgile-nsg                       # tout ce qui vient d'Internet est refusé…
regle                                                          # …sauf SSH, depuis ce PC seulement
a network vnet create -g $G -n virgile-vnet --address-prefixes 10.20.0.0/24 --subnet-name s --subnet-prefixes 10.20.0.0/27 --network-security-group virgile-nsg
a network public-ip create -g $G -n virgile-ip --sku Standard --allocation-method Static --version IPv4
a vm create -g $G -n virgile --image Ubuntu2404 --size "$TAILLE" --admin-username capitaine --ssh-key-values "$CLE.pub" \
  --custom-data cloud-init.yaml --storage-sku StandardSSD_LRS --os-disk-size-gb 32 --vnet-name virgile-vnet --subnet s --nsg '' --public-ip-address virgile-ip
echo "VM prête. Adresse : $(az network public-ip show -g $G -n virgile-ip --query ipAddress -o tsv --only-show-errors)"
