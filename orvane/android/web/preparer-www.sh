#!/usr/bin/env bash
# Prépare le jeu pour l'APK : construit dist/ (tout y est : code, polices, images, sons) et le copie dans
# app/src/main/assets/www. L'application n'a donc jamais besoin du réseau.
#
#   bash web/preparer-www.sh        (depuis orvane/android ; Gradle le lance avant chaque construction)
#
# ORVANE_DIST_PRET=1 : dist/ est déjà construit, ne pas le refaire.
set -euo pipefail

ICI=$(cd "$(dirname "$0")" && pwd)
ANDROID=$(cd "$ICI/.." && pwd)
JEU=$(cd "$ANDROID/.." && pwd)                       # le dossier orvane/
WWW="$ANDROID/app/src/main/assets/www"

cd "$JEU"
if [ "${ORVANE_DIST_PRET:-0}" != 1 ]; then
  [ -d node_modules ] || npm ci
  npm run build
fi
[ -s dist/index.html ] && [ -s dist/assets/orvane.js ] || { echo "dist/ est incomplet : lancer npm run build" >&2; exit 1; }
if grep -Eq '(src|href)="https?://' dist/index.html; then echo "Il reste une ressource en ligne dans la page" >&2; exit 1; fi

rm -rf "$WWW"
mkdir -p "$WWW"
cp -R dist/. "$WWW/"
echo "✔ Jeu prêt dans $WWW ($(find "$WWW" -type f | wc -l) fichiers, $(du -sh "$WWW" | cut -f1))"
