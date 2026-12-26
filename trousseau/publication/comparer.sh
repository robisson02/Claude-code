#!/usr/bin/env bash
# Android accepterait-il d'installer le second APK par-dessus le premier ? Il faut la même application, la même clé de signature et
# un numéro de version qui ne recule pas. Sort en erreur, avec l'explication, sinon.
#
#   comparer.sh <publié.apk> <nouveau.apk>
set -euo pipefail
# shellcheck source=trousseau/commun.sh
. "$(dirname "$0")/../commun.sh"
OUTILS=$(outils_du_sdk)

fiche() { "$OUTILS/aapt2" dump badging "$1" | sed -nE "s/^package: name='([^']*)' versionCode='([0-9]*)'.*/\1 \2/p"; }
cle() { "$OUTILS/apksigner" verify --print-certs "$1" | sed -nE 's/^.*certificate SHA-256 digest: //p' | sort -u; }

read -r nom_publie version_publiee <<< "$(fiche "$1")"
read -r nom version <<< "$(fiche "$2")"
CLE_PUBLIEE=$(cle "$1")
CLE=$(cle "$2")
if [ -z "$CLE_PUBLIEE" ] || [ -z "$CLE" ]; then echec "Impossible de lire la signature de l'un des deux APK."; fi
[ "$nom" = "$nom_publie" ] || echec "Ce n'est pas la même application : $nom au lieu de $nom_publie."
[ "$CLE" = "$CLE_PUBLIEE" ] ||
  echec "La version publiée est signée par une autre clé : le téléphone refuserait la mise à jour. Voir « Si la clé est perdue » dans trousseau/README.md."
[ "$version" -ge "$version_publiee" ] ||
  echec "La version publiée porte le numéro $version_publiee, celle-ci $version : le téléphone refuserait la mise à jour. Voir « Le numéro de version » dans trousseau/README.md."
echo "✔ La version $version s'installe par-dessus la version publiée ($version_publiee) : même clé."
