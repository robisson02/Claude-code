#!/usr/bin/env bash
# Range dans ce dossier les changements faits dans un arbre de travail : heliboard.patch (les fichiers de HeliBoard modifiés ou
# supprimés) et ajouts/ (les fichiers nouveaux, aux mêmes chemins). À lancer avant chaque commit qui change l'application.
#
#   trousseau/regenerer.sh [arbre]        par défaut trousseau/build/heliboard, celui de preparer.sh
#
# Ce qui compte est ce qui se trouve sur le disque, enregistré dans git ou non. Rien n'est remplacé ici avant d'avoir vérifié que
# preparer.sh redonne exactement le même code : contenus, droits d'exécution, images et polices comprises.
set -euo pipefail
# shellcheck source=trousseau/commun.sh
. "$(dirname "$0")/commun.sh"
ARBRE=${1:-$TRAVAIL}
[ -e "$ARBRE/.git" ] || echec "$ARBRE n'est pas un arbre de travail : lancez d'abord preparer.sh."
ARBRE=$(cd "$ARBRE" && pwd)
git -C "$ARBRE" cat-file -e "$HELIBOARD_VERSION^{commit}" 2>/dev/null ||
  echec "$ARBRE ne contient pas la version $HELIBOARD_VERSION de HeliBoard."
[ -z "$(git -C "$ARBRE" ls-files -u)" ] || echec "$ARBRE est au milieu d'une fusion : réglez d'abord les conflits."

# Un fichier neuf que le .gitignore de HeliBoard écarte (*.sh, *.patch, build/…) manquerait ici sans que personne le voie.
OUBLIES=$(git -C "$ARBRE" ls-files --others --ignored --exclude-standard --directory |
  grep -vE '^(\.gradle|\.kotlin|build|app/build|app/release|app/\.cxx)/$|^\.idea/|^local\.properties$|\.iml$|\.DS_Store$' || true)
[ -z "$OUBLIES" ] || echec "Fichiers écartés par .gitignore, à ajouter avec « git add -f » ou à supprimer : ${OUBLIES//$'\n'/, }"

mkdir -p "$ICI/build"
NEUF=$(mktemp -d "$ICI/build/regeneration.XXXXXX")
trap 'rm -rf "$NEUF"' EXIT
ETAT=$(arbre_de "$ARBRE") || echec "Impossible de lire l'état de $ARBRE."
changements() { git -C "$ARBRE" diff-tree -r --no-renames "$@" "$HELIBOARD_VERSION" "$ETAT"; }
changements -p --binary --full-index --no-ext-diff --no-textconv --diff-filter=a > "$NEUF/heliboard.patch"
mkdir "$NEUF/ajouts"
export GIT_INDEX_FILE=$NEUF/index
git -C "$ARBRE" read-tree "$ETAT"
changements -z --name-only --diff-filter=A | git -C "$ARBRE" checkout-index -z --stdin --prefix="$NEUF/ajouts/"
unset GIT_INDEX_FILE

HELIBOARD_DEPOT=$ARBRE SOURCES=$NEUF "$ICI/preparer.sh" "$NEUF/verification" > /dev/null
[ "$(git -C "$NEUF/verification" rev-parse 'HEAD^{tree}')" = "$ETAT" ] ||
  echec "Le code reconstitué diffère de $ARBRE : rien n'a été changé dans trousseau/."

rm -rf "$ICI/ajouts"
mv "$NEUF/ajouts" "$NEUF/heliboard.patch" "$ICI/"
if [ -f "$ARBRE/.git/trousseau-range" ]; then echo "$ETAT" > "$ARBRE/.git/trousseau-range"; fi
echo "✔ heliboard.patch : $(changements --name-only --diff-filter=a | wc -l) fichiers de HeliBoard ; ajouts/ : $(changements --name-only --diff-filter=A | wc -l) fichiers"
echo "✔ preparer.sh redonne exactement le même code (arbre git $ETAT)"

# Ce dossier est public : un chemin de l'ordinateur du développeur n'a rien à y faire.
{ grep -HnE '^\+.*(/root/|/home/|/Users/)' "$ICI/heliboard.patch"; grep -rnIE '(^|[^A-Za-z0-9_.])/(root|home|Users)/' "$ICI/ajouts"; } |
  sed "s|^$ICI/|⚠ chemin personnel ? |" >&2 || true
