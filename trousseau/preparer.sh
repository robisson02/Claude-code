#!/usr/bin/env bash
# Reconstitue le code complet de Trousseau : HeliBoard (version figée), puis heliboard.patch, puis les fichiers de ajouts/.
#
#   trousseau/preparer.sh [dossier]        par défaut trousseau/build/heliboard
#
# Le dossier obtenu est un dépôt git de travail. Pour changer Trousseau, on modifie le code là, puis on lance regenerer.sh.
# Des changements qui ne sont pas encore rangés ne sont jamais écrasés.
set -euo pipefail
# shellcheck source=trousseau/commun.sh
. "$(dirname "$0")/commun.sh"
ARBRE=${1:-$TRAVAIL}
SOURCES=${SOURCES:-$ICI} # regenerer.sh vérifie son résultat avant de le mettre en place

RANGE=$ARBRE/.git/trousseau-range # l'état du code connu de trousseau/, ou « en cours » pendant une préparation
if [ -e "$ARBRE/.git" ]; then
  [ -f "$RANGE" ] || echec "$ARBRE n'a pas été préparé par ce script : rien n'y est touché."
  if [ "$(cat "$RANGE")" != "en cours" ] && [ "$(cat "$RANGE")" != "$(arbre_de "$ARBRE")" ]; then
    echec "$ARBRE contient des changements qui ne sont pas dans trousseau/ : lancez regenerer.sh, ou supprimez ce dossier."
  fi
elif [ -n "$(ls -A "$ARBRE" 2>/dev/null)" ]; then
  echec "$ARBRE existe et n'est pas vide."
else
  mkdir -p "$ARBRE"
  git -C "$ARBRE" init -q
fi
ARBRE=$(cd "$ARBRE" && pwd)
RANGE=$ARBRE/.git/trousseau-range
echo "en cours" > "$RANGE"

echo "→ HeliBoard $HELIBOARD_VERSION"
g() { git -C "$ARBRE" "$@"; }
g cat-file -e "$HELIBOARD_VERSION^{commit}" 2>/dev/null || g fetch -q --depth 1 "$HELIBOARD_DEPOT" "$HELIBOARD_VERSION"
g checkout -q -f --detach "$HELIBOARD_VERSION"
g clean -q -fd # les dossiers de compilation, que .gitignore écarte, restent

echo "→ Changements de Trousseau"
g apply --index --whitespace=nowarn "$SOURCES/heliboard.patch"
cp -a "$SOURCES/ajouts/." "$ARBRE/"
(cd "$SOURCES/ajouts" && find . ! -type d -print0) | g --literal-pathspecs add -f --pathspec-from-file=- --pathspec-file-nul
g -c user.name=trousseau -c user.email=trousseau@localhost commit -q --no-verify --no-gpg-sign -m "Trousseau, tel que dans le dossier trousseau/"
g rev-parse 'HEAD^{tree}' > "$RANGE"
echo "✔ Code complet dans $ARBRE"
