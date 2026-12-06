#!/usr/bin/env bash
set -euo pipefail

APP_ID=io.github.Gavin_Tan1.RogLighting
SRC="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/.local/share/rog-lighting"
APPS="$HOME/.local/share/applications"
ICONS="$HOME/.local/share/icons/hicolor/scalable/apps"
RULE=/etc/udev/rules.d/70-rog-lighting.rules
GROUP=rog-lighting

echo "Copying app to $DEST"
mkdir -p "$DEST/rog_lighting" "$APPS" "$ICONS"
install -m 755 "$SRC/rog-lighting" "$SRC/uninstall.sh" "$DEST/"
install -m 644 "$SRC"/rog_lighting/*.py "$DEST/rog_lighting/"
install -m 644 "$SRC/rog-lighting.svg" "$ICONS/$APP_ID.svg"

cat > "$APPS/$APP_ID.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=ROG Lighting
Comment=Keyboard backlight and Slash lighting
Exec=/usr/bin/python3 "$DEST/rog-lighting"
Icon=$APP_ID
Categories=Settings;HardwareSettings;
Keywords=keyboard;backlight;rgb;aura;slash;asus;rog;
StartupNotify=true
DESKTOP

EXT_UUID=rog-lighting@gavin-tan1.github.io
EXT_DEST="$HOME/.local/share/gnome-shell/extensions/$EXT_UUID"
if command -v gnome-shell >/dev/null; then
  echo "Installing Quick Settings extension to $EXT_DEST"
  mkdir -p "$EXT_DEST"
  install -m 644 "$SRC/gnome-extension/$EXT_UUID/"* "$EXT_DEST/"
  if ! gnome-extensions enable "$EXT_UUID" 2>/dev/null; then
    python3 - "$EXT_UUID" <<'PY'
import ast, subprocess, sys
uuid = sys.argv[1]
cur = subprocess.check_output(["gsettings", "get", "org.gnome.shell", "enabled-extensions"], text=True).strip()
enabled = [] if cur.startswith("@as") else ast.literal_eval(cur)
if uuid not in enabled:
    enabled.append(uuid)
    subprocess.check_call(["gsettings", "set", "org.gnome.shell", "enabled-extensions", str(enabled)])
PY
    NEEDS_RELOGIN=1
  fi
fi

AUTOSTART="$HOME/.config/autostart/rog-lighting-daemon.desktop"
if [ -f "$AUTOSTART" ]; then
  sed -i "s|^Exec=.*|Exec=/usr/bin/python3 \"$DEST/rog-lighting\" daemon|" "$AUTOSTART"
fi

in_group() {
  id -nG "$@" | tr ' ' '\n' | grep -x "$GROUP" >/dev/null
}

if ! getent group "$GROUP" >/dev/null || ! in_group "$USER" || ! cmp -s "$SRC/70-rog-lighting.rules" "$RULE" 2>/dev/null; then
  echo "Setting up write-only access to the lighting devices (needs sudo)"
  getent group "$GROUP" >/dev/null || sudo groupadd --system "$GROUP"
  in_group "$USER" || sudo usermod -aG "$GROUP" "$USER"
  sudo install -m 644 "$SRC/70-rog-lighting.rules" "$RULE"
  sudo udevadm control --reload-rules
  sudo udevadm trigger --subsystem-match=hidraw --action=change
  sudo udevadm settle
  sleep 1
fi
in_group || NEEDS_RELOGIN=1

for node in /sys/class/hidraw/hidraw*; do
  if grep -qiE 'HID_ID=0003:00000B05:0000(19B6|193B)' "$node/device/uevent" &&
     udevadm info -q property "/dev/$(basename "$node")" | grep -E '^TAGS=.*:uaccess:' >/dev/null; then
    NEEDS_REBOOT=1
  fi
done

echo
/usr/bin/python3 "$DEST/rog-lighting" status
echo
echo "Done. Open \"ROG Lighting\" from your app menu."
if [ "${NEEDS_REBOOT:-0}" = 1 ]; then
  echo "Reboot once to finish: the lighting devices still carry read access from an older version until then."
elif [ "${NEEDS_RELOGIN:-0}" = 1 ]; then
  echo "Log out and back in to finish: that applies the $GROUP group and loads the Quick Settings tile."
fi
