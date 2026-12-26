#!/usr/bin/env bash
# Compile la bibliothèque native de HeliBoard (dictionnaires, suggestions) pour cet ordinateur (Linux x86_64) au lieu d'Android :
# les essais JVM du clavier et du correcteur français passent ainsi par les vrais dictionnaires.
#
#   natif-hote.sh <dossier app/src/main/jni> <bibliothèque .so à produire>
#
# Aucune source n'est modifiée : hors débogage, ce code ne dépend pas d'Android. Mêmes options que ndk-build en version finale.
set -euo pipefail
JNI=$(cd "$1" && pwd)
SORTIE=$2
JAVA_HOME=${JAVA_HOME:-$(dirname "$(dirname "$(readlink -f "$(command -v javac)")")")}
CXX=${CXX:-$(command -v clang++ || command -v g++)}
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT

# La liste des fichiers est celle de HeliBoard (NativeFileList.mk), développée par make lui-même.
cat > "$T/liste.mk" <<'MK'
include $(JNI)/NativeFileList.mk
$(info $(LATIN_IME_JNI_SRC_FILES) $(addprefix src/, $(LATIN_IME_CORE_SRC_FILES)))
all: ;
MK
OPTIONS=(-std=c++17 -O2 -DNDEBUG -fPIC -fno-exceptions -fno-rtti -fdata-sections -ffunction-sections -funwind-tables -w
  -I"$JNI/src" -I"$JNI" -I"$JAVA_HOME/include" -I"$JAVA_HOME/include/linux")

# shellcheck disable=SC2016 # les $ sont pour le petit script de chaque compilation
make -s -f "$T/liste.mk" JNI="$JNI" | tr ' ' '\n' | grep . | xargs -P "$(nproc)" -I{} sh -c '
  fichier=$1; t=$2; jni=$3; cxx=$4; shift 4
  "$cxx" "$@" -c "$jni/$fichier" -o "$t/$(echo "$fichier" | tr / _).o"' _ {} "$T" "$JNI" "$CXX" "${OPTIONS[@]}"
"$CXX" -shared -o "$SORTIE" "$T"/*.o -Wl,--gc-sections -Wl,--no-undefined -ldl -lm
