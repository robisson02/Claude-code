# shellcheck shell=bash disable=SC2034 # les variables servent aux scripts qui lisent ce fichier
# Ce que partagent les scripts de ce dossier. Ne se lance pas tout seul.

ICI=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# La version précise de HeliBoard que Trousseau modifie : heliboard.patch est écrit pour elle.
HELIBOARD_VERSION=$(cat "$ICI/heliboard-version")
HELIBOARD_DEPOT=${HELIBOARD_DEPOT:-https://github.com/HeliBorg/HeliBoard.git}
TRAVAIL=$ICI/build/heliboard

# Gradle, dans l'arbre de travail, avec le miroir de Maven Central (voir miroir.init.gradle.kts). Un dépôt de bibliothèques qui répond
# « trop de demandes » : il réessaie pendant huit minutes, au lieu de trois secondes.
gradle() (
  export GRADLE_OPTS="${GRADLE_OPTS:-} -Dorg.gradle.internal.repository.max.tentatives=10 -Dorg.gradle.internal.repository.initial.backoff=1000"
  cd "$TRAVAIL" && ./gradlew --init-script "$ICI/miroir.init.gradle.kts" "$@"
)

echec() {
  echo "✗ $1" >&2
  if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::error::$1" >&2; fi
  exit 1
}

# L'arbre git qui décrit les fichiers du dossier $1 tels qu'ils sont sur le disque (contenus et droits d'exécution), nouveaux
# compris, sauf ceux que .gitignore écarte et que personne n'a ajoutés de force. Travaille sur une copie de l'index.
arbre_de() (
  t=$(mktemp -d) && trap 'rm -rf "$t"' EXIT && git -C "$1" ls-files -s -z > "$t/liste" && export GIT_INDEX_FILE=$t/index &&
    git -C "$1" update-index -z --index-info < "$t/liste" && git -C "$1" add -A && git -C "$1" write-tree
)

# Les outils du SDK les plus récents parmi les versions finales installées (pas de bêta).
outils_du_sdk() {
  local d
  d=$(find "${ANDROID_HOME:?"ANDROID_HOME doit désigner le SDK Android"}/build-tools" -mindepth 1 -maxdepth 1 -type d |
    grep -E '/[0-9.]+$' | sort -V | tail -1)
  [ -x "$d/apksigner" ] || echec "Outils du SDK Android introuvables dans $ANDROID_HOME/build-tools"
  echo "$d"
}

# Une version de Trousseau est-elle publiée ? Seul un « 404 » net de GitHub vaut « non » : une panne ne doit pas passer pour une absence.
publiee() {
  local reponse
  if reponse=$(gh api "repos/$GITHUB_REPOSITORY/releases/tags/trousseau" --jq .html_url 2>&1); then return 0; fi
  [[ $reponse == *"HTTP 404"* ]] || echec "GitHub ne dit pas si une version de Trousseau est déjà publiée : relancez ce travail plus tard."
  return 1
}
