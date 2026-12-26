#!/usr/bin/env bash
# Télécharge l'APK publié en ce moment, s'il y en a un.
#
#   GH_TOKEN=… GITHUB_REPOSITORY=… ancienne.sh <fichier.apk à écrire>
set -euo pipefail
# shellcheck source=trousseau/commun.sh
. "$(dirname "$0")/../commun.sh"
if publiee; then
  NOMS=$(gh api "repos/$GITHUB_REPOSITORY/releases/tags/trousseau" --jq '.assets[].name')
  for nom in Trousseau.apk Trousseau-precedent.apk; do # le second reste seul après une publication coupée, que publier.sh réparera
    if grep -qx "$nom" <<< "$NOMS"; then
      curl -fsSL --retry 4 -o "$1" "https://github.com/$GITHUB_REPOSITORY/releases/download/trousseau/$nom"
      echo "✔ Version publiée dans $1"
      exit 0
    fi
  done
fi
echo "Aucune version publiée pour l'instant."
