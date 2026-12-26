#!/usr/bin/env bash
# Démarre un téléphone Android simulé sur une machine GitHub (Linux x86_64) et rend la main quand il est utilisable.
#
#   telephone.sh [api] [variante]     34, 35, 36 ou 37.0 ; default (Android pur, droits root) ou google_apis (avec Chrome)
#
# Prérequis : ANDROID_HOME. Laisse tourner l'émulateur en arrière-plan (port 5554) ; son journal est dans
# $SORTIE/emulateur.log. Sort en erreur, avec la fin du journal, si le téléphone ne démarre pas après deux essais.
set -euo pipefail

API=${1:-34}
VARIANTE=${2:-default}
SORTIE=${SORTIE:-resultats}
SDK=${ANDROID_HOME:?"ANDROID_HOME n'est pas défini"}
IMAGE="system-images;android-$API;$VARIANTE;x86_64"
NOM="essai-$API"
SERIE=emulator-5554
# Sans cela, avdmanager et l'émulateur ne cherchent pas toujours au même endroit (il dépend de XDG_CONFIG_HOME).
export ANDROID_AVD_HOME=${ANDROID_AVD_HOME:-$HOME/.android/avd}
export PATH="$SDK/platform-tools:$SDK/emulator:$SDK/cmdline-tools/latest/bin:$PATH"
if [ -n "${GITHUB_PATH:-}" ]; then echo "$SDK/platform-tools" >> "$GITHUB_PATH"; fi # adb, pour les étapes suivantes
mkdir -p "$SORTIE" "$ANDROID_AVD_HOME"

dire() { echo "$(date +%T) $*"; }
panne() { echo "::error::$*"; exit 3; }

# ─── 1. Accélération matérielle. Sans elle, le démarrage prend 5 à 15 minutes au lieu d'une. ───
if [ -e /dev/kvm ] && [ ! -w /dev/kvm ] && sudo -n true 2>/dev/null; then
  # Une règle udev, et non un simple chmod : celui-ci est défait dès qu'udev se relance.
  echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' |
    sudo tee /etc/udev/rules.d/99-kvm4all.rules > /dev/null
  sudo udevadm control --reload-rules
  sudo udevadm trigger --name-match=kvm
  for _ in 1 2 3 4 5 6 7 8 9 10; do [ -w /dev/kvm ] && break; sleep 1; done
fi
if [ ! -w /dev/kvm ] && [ "${ANDROID_I_WANT_MY_TCG:-}" != yes ]; then
  ls -l /dev/kvm 2>&1 || true
  panne "/dev/kvm n'est pas utilisable : cette machine ne peut pas accélérer l'émulateur"
fi

# ─── 2. Émulateur et image du système. sdkmanager échoue parfois en pleine décompression : on recommence. ───
installer() {
  (yes 2>/dev/null || true) | sdkmanager --licenses > /dev/null 2>&1 || true
  local journal="$SORTIE/sdkmanager.log"
  for essai in 1 2 3 4; do
    if (yes 2>/dev/null || true) | sdkmanager --install platform-tools emulator "$IMAGE" > "$journal" 2>&1 \
       && [ -x "$SDK/emulator/emulator" ] && [ -f "$SDK/system-images/android-$API/$VARIANTE/x86_64/system.img" ]; then
      return 0
    fi
    dire "sdkmanager, essai $essai raté :"
    tr '\r' '\n' < "$journal" | grep -vE '^\s*$|%' | tail -5 || true
    rm -rf "$SDK/.temp" "$SDK/system-images/android-$API/$VARIANTE"
    sleep $((essai * 5))
  done
  panne "impossible d'installer $IMAGE"
}
dire "Installation de l'émulateur et de $IMAGE"
installer
dire "Émulateur $(emulator -version 2>/dev/null | grep -oE 'version [0-9.]+' | head -1)"

# ─── 3. Le téléphone : même largeur et même hauteur que le Galaxy S24 en unités Android (360 × 780), moins de pixels. ───
(echo no || true) | avdmanager create avd --force --name "$NOM" --package "$IMAGE" --device pixel_5 > /dev/null
INI="$ANDROID_AVD_HOME/$NOM.avd/config.ini"
FICHE="$ANDROID_AVD_HOME/$NOM.ini"
regle() { sed -i "/^$1 *=/d" "$INI"; echo "$1=$2" >> "$INI"; }
# L'avdmanager 12.0 des machines GitHub ne comprend pas les versions à deux nombres (37.0) : il écrit « target=android-0 »
# sans se plaindre (github.com/actions/runner-images/issues/14484). L'émulateur se croit alors sur un Android antique et
# coupe la mémoire graphique partagée ; Android 17 redémarre tout seul à la première vignette d'appli. On corrige.
sed -i "s/^target=.*/target=android-$API/" "$FICHE"; regle target "android-$API"
grep -qx "target=android-$API" "$FICHE" || panne "fiche du téléphone inattendue : $(tr '\n' ' ' < "$FICHE")"
regle hw.lcd.width 720; regle hw.lcd.height 1560; regle hw.lcd.density 320
regle hw.cpu.ncore "${COEURS:-4}"; regle hw.ramSize "${MEMOIRE:-4096M}"; regle disk.dataPartition.size 6G
regle hw.keyboard no; regle hw.audioInput no; regle hw.audioOutput no; regle hw.gpu.enabled yes
regle hw.camera.back none; regle hw.camera.front none; regle showDeviceFrame no

# ─── 4. Démarrage, avec un second essai sur un téléphone remis à neuf. ───
demarrer() {
  nohup emulator -avd "$NOM" -port 5554 -no-window -gpu swiftshader_indirect -no-snapshot -no-audio -no-boot-anim \
    -camera-back none -camera-front none -no-metrics -timezone Europe/Paris "$@" > "$SORTIE/emulateur.log" 2>&1 &
  local pid=$! debut=$SECONDS
  while [ $((SECONDS - debut)) -lt "${DELAI_DEMARRAGE:-300}" ]; do
    sleep 3
    kill -0 $pid 2>/dev/null || { dire "l'émulateur s'est arrêté tout seul"; return 1; }
    if [ "$(timeout 10 adb -s $SERIE shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; then
      dire "Téléphone simulé démarré en $((SECONDS - debut)) s"
      return 0
    fi
  done
  dire "toujours pas démarré après $((SECONDS - debut)) s"
  timeout 20 adb -s $SERIE logcat -d -t 2000 > "$SORTIE/demarrage-rate.log" 2>&1 || true
  timeout 20 adb -s $SERIE emu kill > /dev/null 2>&1 || true
  sleep 5
  kill -9 $pid 2>/dev/null || true
  return 1
}
adb start-server > /dev/null 2>&1
if ! demarrer; then
  tail -20 "$SORTIE/emulateur.log"
  dire "Second essai, téléphone remis à neuf"
  rm -f "$ANDROID_AVD_HOME/$NOM.avd/"*.lock
  demarrer -wipe-data || { tail -40 "$SORTIE/emulateur.log"; panne "le téléphone simulé ne démarre pas"; }
fi
# shellcheck disable=SC2016 # c'est le téléphone qui développe ces $(…)
dire "$(adb -s $SERIE shell 'echo "Android $(getprop ro.build.version.release), API $(getprop ro.build.version.sdk), $(getprop ro.build.flavor), $(getprop ro.product.cpu.abilist)"' | tr -d '\r')"
