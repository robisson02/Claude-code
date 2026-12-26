#!/usr/bin/env bash
# Lance les essais qui tiennent sur un ordinateur (JVM, sans téléphone), moins ceux que nomme tests/exclus.init.gradle.kts.
#
#   trousseau/tester.sh                           tous
#   trousseau/tester.sh --tests '*CoffreTest'     quelques-uns (tout ce qui suit est donné à Gradle)
#
# Prend trousseau/build/heliboard tel qu'il est, changements en cours compris, et le prépare s'il n'existe pas encore.
# Prérequis : Linux x86_64, ANDROID_HOME, JDK 21, clang++ ou g++, make.
# Résultats détaillés : trousseau/build/heliboard/app/build/reports/tests/testRunTestsUnitTest/index.html
set -euo pipefail
# shellcheck source=trousseau/commun.sh
. "$(dirname "$0")/commun.sh"
[ -e "$TRAVAIL/.git" ] || "$ICI/preparer.sh"

NATIF=$ICI/build/libjni_latinime.so
JNI=$TRAVAIL/app/src/main/jni
if [ ! -f "$NATIF" ] || [ -n "$(find "$JNI" -newer "$NATIF" -print -quit)" ]; then
  echo "→ Bibliothèque native de HeliBoard, pour cet ordinateur"
  "$ICI/tests/natif-hote.sh" "$JNI" "$NATIF"
fi

echo "→ Essais"
cd "$TRAVAIL"
CLAVIER_NATIF=$NATIF RENDU_JNI=$NATIF ./gradlew --init-script "$ICI/tests/exclus.init.gradle.kts" \
  -Pandroid.onlyEnableUnitTestForTheTestedBuildType=false :app:testRunTestsUnitTest "$@"
