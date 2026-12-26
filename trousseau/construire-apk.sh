#!/usr/bin/env bash
# Construit l'APK de Trousseau tel qu'il est publié (variante « nouserlib »), signé et vérifié.
#
#   SIGNATURE_DOSSIER=<dossier> [VERSION=12] trousseau/construire-apk.sh
#
# SIGNATURE_DOSSIER contient signature.jks et mot-de-passe. Le téléphone n'accepte une mise à jour que signée par la même clé que la
# version installée : la vraie clé n'existe que chez GitHub (voir README.md). Pour essayer chez soi, une clé quelconque suffit :
#   trousseau/publication/cle.sh creer <dossier>
# VERSION est le versionCode, qui doit grandir à chaque publication (1 par défaut).
#
# Prérequis : ANDROID_HOME et un JDK 21. Gradle télécharge lui-même la plateforme et le NDK demandés par HeliBoard si leurs licences
# sont acceptées. Résultat : trousseau/build/Trousseau.apk, et mapping.txt pour lire un rapport de plantage.
set -euo pipefail
# shellcheck source=trousseau/commun.sh
. "$(dirname "$0")/commun.sh"
VERSION=${VERSION:-1}

# La clé d'abord : inutile de compiler dix minutes pour découvrir qu'elle manque.
CLE=${SIGNATURE_DOSSIER:-}
[ -n "$CLE" ] || echec "Pas de clé de signature : SIGNATURE_DOSSIER doit désigner le dossier qui la contient (voir le début de construire-apk.sh)."
if [ ! -s "$CLE/signature.jks" ] || [ ! -s "$CLE/mot-de-passe" ]; then echec "Clé de signature absente : il faut signature.jks et mot-de-passe dans $CLE."; fi
keytool -list -keystore "$CLE/signature.jks" -storepass:file "$CLE/mot-de-passe" > /dev/null || echec "La clé de $CLE ne s'ouvre pas avec son mot de passe."
OUTILS=$(outils_du_sdk)

"$ICI/preparer.sh"

echo "→ Compilation"
APP=$TRAVAIL/app/build/outputs
rm -rf "$APP/apk/nouserlib" "$ICI/build/Trousseau.apk"
(cd "$TRAVAIL" && ./gradlew :app:assembleNouserlib -Ptrousseau.versionCode="$VERSION")

# Gradle ne reçoit ni la clé ni son mot de passe : il garde sur le disque les options qu'on lui donne.
echo "→ Signature"
"$OUTILS/apksigner" sign --ks "$CLE/signature.jks" --ks-pass "file:$CLE/mot-de-passe" --v4-signing-enabled false \
  --out "$ICI/build/a-verifier.apk" "$APP"/apk/nouserlib/*.apk

echo "→ Vérification"
APK=$ICI/build/a-verifier.apk
"$OUTILS/apksigner" verify --print-certs "$APK" | grep 'SHA-256' || echec "La signature de l'APK n'est pas valable."
"$OUTILS/zipalign" -c -P 16 4 "$APK" || echec "L'APK n'est pas aligné : Android refuserait de l'installer."
FICHE=$("$OUTILS/aapt2" dump badging "$APK")
grep -q "^package: name='fr.trousseau.clavier' versionCode='$VERSION' " <<< "$FICHE" || echec "Nom ou version inattendus : $(head -1 <<< "$FICHE")"
if grep -q "android.permission.INTERNET'" <<< "$FICHE"; then echec "L'APK demande l'accès à Internet : Trousseau n'y a jamais droit."; fi
if grep -q '^application-debuggable' <<< "$FICHE"; then echec "L'APK est débogable : le coffre serait lisible depuis un ordinateur."; fi
cp "$APP/mapping/nouserlib/mapping.txt" "$ICI/build/mapping.txt"
mv "$APK" "$ICI/build/Trousseau.apk"
echo "✔ $ICI/build/Trousseau.apk, version $VERSION, $(($(stat -c %s "$ICI/build/Trousseau.apk") / 1024)) Ko"
