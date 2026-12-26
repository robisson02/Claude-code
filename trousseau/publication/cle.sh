#!/usr/bin/env bash
# La clé de signature : signature.jks (PKCS12, RSA 4096) et son mot de passe au hasard, dans mot-de-passe.
#
#   cle.sh creer <dossier>       fabrique une clé quelconque, pour construire l'APK chez soi
#   cle.sh premiere <dossier>    fabrique LA clé, une seule fois : pour trousseau-apk.yml, quand le cache de GitHub n'en contient pas
#   cle.sh presente <dossier>    la clé relue dans le cache est-elle là ? pour trousseau-cle-entretien.yml
#
# Le téléphone refuse une mise à jour signée par une autre clé que la version installée. « premiere » refuse donc d'en fabriquer
# une nouvelle dès qu'une version « trousseau » est publiée, ou dès que GitHub ne répond pas clairement qu'il n'y en a pas.
set -euo pipefail
# shellcheck source=trousseau/commun.sh
. "$(dirname "$0")/../commun.sh"
DOSSIER=${2:-}

creer() {
  [ ! -e "$DOSSIER/signature.jks" ] || echec "$DOSSIER contient déjà une clé."
  umask 077
  mkdir -p "$DOSSIER"
  openssl rand -hex 32 > "$DOSSIER/mot-de-passe"
  # Valable 30 ans : Google en conseille 25 au moins.
  keytool -genkeypair -keystore "$DOSSIER/signature.jks" -storetype PKCS12 -storepass:file "$DOSSIER/mot-de-passe" \
    -alias trousseau -keyalg RSA -keysize 4096 -validity 10950 -dname "CN=Trousseau" 2> /dev/null
  [ -s "$DOSSIER/signature.jks" ] || echec "keytool n'a pas fabriqué la clé."
}

case ${1:-} in
  creer)
    creer
    echo "✔ Clé dans $DOSSIER"
    ;;
  premiere)
    [ "$GITHUB_REF" = "refs/heads/$BRANCHE_PRINCIPALE" ] ||
      echec "La clé de signature n'existe pas encore, et seule la branche $BRANCHE_PRINCIPALE peut la créer : une clé rangée depuis une autre branche y resterait invisible."
    if publiee; then
      echec "La clé de signature a disparu du cache de GitHub alors qu'une version de Trousseau est publiée. Une nouvelle clé donnerait une mise à jour que le téléphone refuse. Relancez d'abord ce travail ; si l'erreur revient, voir « Si la clé est perdue » dans trousseau/README.md."
    fi
    creer
    echo "✔ Première clé de Trousseau"
    ;;
  presente)
    if [ -s "$DOSSIER/signature.jks" ] && [ -s "$DOSSIER/mot-de-passe" ]; then
      keytool -list -keystore "$DOSSIER/signature.jks" -storepass:file "$DOSSIER/mot-de-passe" > /dev/null ||
        echec "La clé de signature est dans le cache mais ne s'ouvre pas."
      echo "✔ Clé de signature présente et lisible, gardée pour sept jours de plus."
    elif publiee; then
      echec "La clé de signature a disparu du cache de GitHub. Relancez d'abord ce travail ; si l'erreur revient, voir « Si la clé est perdue » dans trousseau/README.md."
    else
      echo "Pas encore de clé : elle sera créée à la première construction de Trousseau."
    fi
    ;;
  *) echec "Usage : cle.sh creer|premiere|presente <dossier>" ;;
esac
