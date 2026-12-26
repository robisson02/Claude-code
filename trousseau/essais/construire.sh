#!/usr/bin/env bash
# Construit une petite appli Java des essais avec les seuls outils du SDK Android : ni Gradle, ni dépendance, quelques
# secondes.
#
#   construire.sh cible Cible.apk      l'appli cible, aux champs à remplir
#   construire.sh faux Faux.apk        le faux Trousseau, pour vérifier le pilote lui-même
#
# Prérequis : ANDROID_HOME et un JDK 17 ou plus récent.
set -euo pipefail
SOURCES=$(cd "$(dirname "$0")/$1" && pwd)
SORTIE=$(realpath -m "$2")
SDK=${ANDROID_HOME:?"ANDROID_HOME n'est pas défini"}

# Les outils et la plateforme les plus récents parmi les versions finales installées (pas de bêta).
OUTILS=$(find "$SDK/build-tools" -mindepth 1 -maxdepth 1 -type d | grep -E '/[0-9.]+$' | sort -V | tail -1)
PLATEFORME=$(find "$SDK/platforms" -mindepth 2 -maxdepth 2 -name android.jar | grep -E '/android-[0-9.]+/' | sort -V | tail -1)
[ -x "$OUTILS/aapt2" ] && [ -f "$PLATEFORME" ] || { echo "Outils ou plateforme introuvables dans $SDK" >&2; exit 1; }
echo "→ $(basename "$OUTILS"), $(basename "$(dirname "$PLATEFORME")")"

T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/gen" "$T/classes" "$T/dex"
FICHIERS=(); [ -d "$SOURCES/assets" ] && FICHIERS=(-A "$SOURCES/assets")
"$OUTILS/aapt2" compile --dir "$SOURCES/res" -o "$T/res.zip"
"$OUTILS/aapt2" link -I "$PLATEFORME" --manifest "$SOURCES/AndroidManifest.xml" ${FICHIERS[@]+"${FICHIERS[@]}"} \
  --java "$T/gen" -o "$T/base.apk" "$T/res.zip"
find "$SOURCES/src" "$T/gen" -name '*.java' > "$T/sources"
javac -nowarn -Xlint:-options --release 17 -encoding UTF-8 -cp "$PLATEFORME" -d "$T/classes" @"$T/sources"
find "$T/classes" -name '*.class' > "$T/liste"
"$OUTILS/d8" --release --min-api 30 --lib "$PLATEFORME" --output "$T/dex" @"$T/liste"
(cd "$T/dex" && python3 -c "import sys, zipfile; zipfile.ZipFile(sys.argv[1], 'a').write('classes.dex')" "$T/base.apk")
"$OUTILS/zipalign" -f 4 "$T/base.apk" "$T/aligne.apk"
# Une clé jetable suffit : ces applis ne sortent jamais du téléphone simulé.
CLE=${CLE_ESSAIS:-${TMPDIR:-/tmp}/cle-essais-jetable.jks}
[ -f "$CLE" ] || keytool -genkeypair -keystore "$CLE" -storetype PKCS12 -storepass jetable -alias essais \
  -keyalg RSA -keysize 2048 -validity 3650 -dname CN=Essais 2>/dev/null
"$OUTILS/apksigner" sign --ks "$CLE" --ks-pass pass:jetable --out "$SORTIE" "$T/aligne.apk"
"$OUTILS/apksigner" verify "$SORTIE"
echo "✔ $SORTIE ($(stat -c %s "$SORTIE") octets)"
