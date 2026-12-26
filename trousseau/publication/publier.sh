#!/usr/bin/env bash
# Publie l'APK : c'est le fichier Trousseau.apk de la version « trousseau » des Releases, toujours à la même adresse,
# https://github.com/<propriétaire>/<dépôt>/releases/download/trousseau/Trousseau.apk
#
#   GH_TOKEN=… GITHUB_REPOSITORY=… GITHUB_SHA=… BRANCHE_PRINCIPALE=… VERSION=… publier.sh <Trousseau.apk>
#
# La version publiée n'est jamais sans fichier. La toute première est préparée en brouillon et ne devient visible que complète.
# Ensuite, le nouveau fichier arrive sous un autre nom et on le relit ; GitHub ne sachant pas remplacer un fichier d'un seul geste, on
# échange alors les deux noms (environ une seconde, pendant laquelle une annulation est ignorée), et l'ancien n'est effacé qu'après.
# Si la machine s'éteint pile entre les deux noms, la publication suivante commence par remettre l'ancien.
set -euo pipefail
# shellcheck source=trousseau/commun.sh
. "$(dirname "$0")/../commun.sh"
APK=$1
DEPOT=repos/$GITHUB_REPOSITORY
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT

avertir() {
  echo "⚠ $1" >&2
  if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::warning::$1" >&2; fi
}

# Un appel à GitHub, recommencé après une panne passagère, pas après un refus. La dernière erreur reste dans $T/erreur.
api() {
  local essai
  for essai in 1 2 3 4; do
    if gh api "$@" > "$T/reponse" 2> "$T/erreur"; then
      cat "$T/reponse"
      return 0
    fi
    if grep -q 'HTTP 4' "$T/erreur"; then return 1; fi
    sleep "$essai"
  done
  return 1
}
raison() { tr '\n' ' ' < "$T/erreur"; }

# Les fichiers de la version $ID : le numéro de celui qui porte le nom $1, son contenu, son nom, sa fin.
fichier() { api "$DEPOT/releases/$ID/assets?per_page=100" --jq ".[] | select(.name == \"$1\") | .id" || echec "Impossible de lire la liste des fichiers publiés : $(raison)"; }
relire() { api "$DEPOT/releases/assets/$1" -H "Accept: application/octet-stream"; }
renommer() { api -X PATCH "$DEPOT/releases/assets/$1" -f name="$2" > /dev/null; }
effacer() { api -X DELETE "$DEPOT/releases/assets/$1" > /dev/null; }

# Envoie l'APK sous le nom $1, le relit pour vérifier qu'il est arrivé entier, et rend son numéro.
envoyer() {
  local reste numero
  for reste in $(fichier "$1"); do effacer "$reste" || echec "Impossible d'effacer un reste de publication : $(raison)"; done
  numero=$(gh api -X POST "https://uploads.github.com/$DEPOT/releases/$ID/assets?name=$1" \
    -H "Content-Type: application/vnd.android.package-archive" --input "$APK" --jq .id 2> "$T/erreur") || return 1
  relire "$numero" | cmp -s - "$APK" || return 1
  echo "$numero"
}
envoyer_trois_fois() { envoyer "$1" || { sleep 5; envoyer "$1"; } || { sleep 20; envoyer "$1"; } || echec "L'envoi de l'APK a échoué : $(raison)"; }

# Une publication coupée entre les deux noms : l'ancien fichier reprend le sien.
remettre_ancien() {
  local precedent
  if [ -z "$(fichier Trousseau.apk)" ]; then
    precedent=$(fichier Trousseau-precedent.apk)
    if [ -n "$precedent" ]; then renommer "$precedent" Trousseau.apk && echo "→ L'ancien fichier a repris sa place"; fi
  fi
}

sed -e "s|@VERSION@|$VERSION|; s|@DEPOT@|$GITHUB_REPOSITORY|; s|@COMMIT@|$GITHUB_SHA|; s|@HELIBOARD@|$HELIBOARD_VERSION|" \
  "$ICI/publication/notes.md" > "$T/notes.md"

if ID=$(api "$DEPOT/releases/tags/trousseau" --jq .id); then
  remettre_ancien || echec "Impossible de remettre l'ancien fichier : $(raison)"
  ACTUEL=$(fichier Trousseau.apk)
  if [ -n "$ACTUEL" ]; then # déjà vérifié à la construction, mais une autre version a pu être publiée depuis
    relire "$ACTUEL" > "$T/publie.apk" || echec "Impossible de relire la version publiée : $(raison)"
    "$ICI/publication/comparer.sh" "$T/publie.apk" "$APK"
    for reste in $(fichier Trousseau-precedent.apk); do effacer "$reste" || echec "Impossible d'effacer un reste de publication : $(raison)"; done
  fi

  echo "→ Envoi"
  NOUVEAU=$(envoyer_trois_fois Trousseau-nouveau.apk)
  echo "→ Échange"
  trap '' INT TERM HUP
  if { [ -z "$ACTUEL" ] || renommer "$ACTUEL" Trousseau-precedent.apk; } && renommer "$NOUVEAU" Trousseau.apk; then
    trap - INT TERM HUP
  else
    PANNE=$(raison)
    remettre_ancien || true
    echec "L'échange des fichiers a échoué, relancez cette publication : $PANNE"
  fi

  # Le reste n'est qu'habillage : le fichier est publié, une erreur ici ne doit pas faire croire le contraire. GitHub refuse à un
  # travail automatique de déplacer l'étiquette quand les fichiers de .github/workflows ont changé entre-temps sur la branche.
  if [ -n "$ACTUEL" ]; then effacer "$ACTUEL" || avertir "L'ancien fichier sera effacé à la prochaine publication : $(raison)"; fi
  api -X PATCH "$DEPOT/git/refs/tags/trousseau" -f sha="$GITHUB_SHA" -F force=true > /dev/null || avertir "L'étiquette « trousseau » n'a pas suivi : $(raison)"
  api -X PATCH "$DEPOT/releases/$ID" -f name=Trousseau -F body=@"$T/notes.md" > /dev/null || avertir "Le texte de la version n'a pas été mis à jour : $(raison)"
else
  grep -q 'HTTP 404' "$T/erreur" || echec "GitHub ne dit pas si une version de Trousseau existe déjà : $(raison)"
  echo "→ Première publication"
  for brouillon in $(api "$DEPOT/releases?per_page=100" --jq '.[] | select(.draft and .tag_name == "trousseau") | .id'); do
    api -X DELETE "$DEPOT/releases/$brouillon" > /dev/null || avertir "Un ancien brouillon n'a pas été effacé : $(raison)"
  done
  # L'étiquette vise la branche plutôt que ce commit : GitHub refuserait si un fichier de .github/workflows avait changé entre-temps.
  ID=$(api -X POST "$DEPOT/releases" -f tag_name=trousseau -f target_commitish="$BRANCHE_PRINCIPALE" -f name=Trousseau \
    -F body=@"$T/notes.md" -F draft=true --jq .id) || echec "Impossible de créer la version : $(raison)"
  envoyer_trois_fois Trousseau.apk > /dev/null
  api -X PATCH "$DEPOT/releases/$ID" -F draft=false -f make_latest=true > /dev/null || echec "Impossible de rendre la version visible : $(raison)"
fi

echo "→ Vérification, comme le téléphone"
ADRESSE=https://github.com/$GITHUB_REPOSITORY/releases/download/trousseau/Trousseau.apk
for attente in 0 5 10 20 40 60; do
  sleep "$attente"
  if curl -fsSL -o "$T/telecharge.apk" "$ADRESSE" && cmp -s "$T/telecharge.apk" "$APK"; then
    echo "✔ $ADRESSE"
    exit 0
  fi
done
echec "L'APK est publié, mais $ADRESSE ne le donne pas encore. Relancez cette publication dans quelques minutes."
