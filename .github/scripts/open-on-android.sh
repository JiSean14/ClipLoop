#!/usr/bin/env bash
# Installs a test app on a virtual phone, opens it, and fails if it closes or shows an error.
# Usage: open-on-android.sh app.apk com.example.app "Words on its first screen"
set -uo pipefail
apk=$1 id=$2 words=$3
image='system-images;android-34;google_apis;x86_64' # This one also runs apps made for ARM phones.
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
echo "$ANDROID_HOME/platform-tools" >>"$GITHUB_PATH" # For the steps after this one.
# Without this one tool saves the phone where the other does not look.
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"

# The phone's storage needs more room than the machine has free.
sudo rm -rf /usr/share/dotnet /usr/share/swift /opt/ghc /usr/local/.ghcup /opt/hostedtoolcache "$ANDROID_HOME/ndk"

echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm.rules
sudo udevadm control --reload-rules && sudo udevadm trigger --name-match=kvm

yes 2>/dev/null | sdkmanager --install emulator "$image" >/dev/null
df -h /
echo no | avdmanager create avd --force -n phone -k "$image" -d pixel_6
df -h / && emulator -list-avds
emulator -avd phone -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 4096 >emulator.log 2>&1 &
timeout 300 adb wait-for-device shell 'until [ "$(getprop sys.boot_completed)" = 1 ]; do sleep 2; done' ||
  { echo 'The virtual phone did not start'; tail -40 emulator.log; exit 1; }
adb shell getprop ro.product.cpu.abilist
# A machine this small can be too slow for the phone's own parts, which then ask to be closed.
adb shell settings put global hide_error_dialogs 1
for _ in $(seq 1 30); do
  load=$(adb shell cut -d. -f1 /proc/loadavg | tr -d '\r')
  [ "${load:-9}" -lt 3 ] && break
  sleep 10
done
echo "The phone settled at load $load"

# Offline it cannot replace its screens with ones that were published before.
if [ -n "${OFFLINE:-}" ]; then
  # Turning off only Wi-Fi and data did not last: a phone that found its SIM card later went online again.
  adb shell cmd connectivity airplane-mode enable
  for _ in $(seq 1 20); do
    adb shell dumpsys connectivity | grep -q 'Active default network: none' && offline=yes && break
    sleep 2
  done
  [ "${offline:-}" = yes ] || { echo 'The virtual phone stayed online'; exit 1; }
fi
adb install -g "$apk" || exit 1
# React Native looks inside the APK for the parts of the phone's own chip, and these apps have only the ARM ones.
# Unpacked, it finds them. On an ARM phone this is not needed.
adb root && sleep 3 && adb wait-for-device
unpacked=$(mktemp -d)
unzip -qj "$apk" 'lib/arm64-v8a/*' -d "$unpacked"
libs="$(dirname "$(adb shell pm path "$id" | head -1 | cut -d: -f2 | tr -d '\r')")/lib/arm64"
adb shell mkdir -p "$libs"
adb push "$unpacked/." "$libs/" | tail -1
adb shell "chmod -R 755 '$libs' && restorecon -R '$libs'"
adb logcat -c
adb shell monkey -p "$id" -c android.intent.category.LAUNCHER 1 >/dev/null
for _ in $(seq 1 24); do
  sleep 5
  adb shell uiautomator dump /sdcard/screen.xml >/dev/null 2>&1
  screen=$(adb shell cat /sdcard/screen.xml 2>/dev/null)
  grep -q "$words" <<<"$screen" && break
done
echo "On the screen: $(grep -oE '(text|content-desc)="[^"]+"' <<<"$screen" | tr '\n' ' ')"
adb shell pidof "$id" >/dev/null && alive=yes || alive=no
if [ $alive = yes ] && grep -q "$words" <<<"$screen"; then
  if [ -n "${OFFLINE:-}" ] && ! adb shell dumpsys connectivity | grep -q 'Active default network: none'; then
    echo 'The virtual phone went online again'
    exit 1
  fi
  echo 'The app opened.'
  exit 0
fi
echo "The app did not open. Still running: $alive"
adb logcat -d -b crash | tail -80
adb logcat -d '*:E' | tail -80
exit 1
