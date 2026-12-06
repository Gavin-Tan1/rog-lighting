#!/usr/bin/env bash
set -uo pipefail

APP_ID=io.github.Gavin_Tan1.RogLighting

EXT_UUID=rog-lighting@gavin-tan1.github.io

pkill -u "$(id -u)" -f "rog-lighting\"? daemon" 2>/dev/null
gnome-extensions disable "$EXT_UUID" 2>/dev/null
cd "$HOME"
rm -rf "$HOME/.local/share/gnome-shell/extensions/$EXT_UUID"
rm -rf "$HOME/.local/share/rog-lighting" "$HOME/.config/rog-lighting"
rm -f "$HOME/.local/share/applications/$APP_ID.desktop" \
      "$HOME/.local/share/icons/hicolor/scalable/apps/$APP_ID.svg" \
      "$HOME/.config/autostart/rog-lighting-daemon.desktop"

if [ -f /etc/udev/rules.d/70-rog-lighting.rules ]; then
  echo "Removing udev rule (needs sudo)"
  sudo rm -f /etc/udev/rules.d/70-rog-lighting.rules
  sudo udevadm control --reload-rules
  sudo udevadm trigger --subsystem-match=hidraw --action=change
fi
if getent group rog-lighting >/dev/null; then
  echo "Removing the rog-lighting group (needs sudo)"
  sudo groupdel rog-lighting
fi
echo "Uninstalled."
