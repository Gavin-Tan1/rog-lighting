# rog-lighting

A small, local-only, Armoury Crate–style lighting panel for ASUS ROG laptops on Linux. It controls the **keyboard backlight** and the **Slash LED bar** on the back of the lid.

It was written for the ROG Zephyrus G14 (2024, GA403) on Ubuntu 24.04, where asusctl doesn't work out of the box.

> Unofficial project. Not affiliated with or endorsed by ASUS. "ROG", "Armoury Crate" and "Zephyrus" are trademarks of ASUSTeK Computer Inc.

## Features

- **Keyboard backlight:** brightness Off / Low / Medium / High, plus Static, Breathing, Color cycle and Rainbow effects with color and speed.
- **Slash lighting:** on/off, brightness, 15 animations, and the pause between loops.
- **Restore at login and after sleep:** an optional background helper re-applies your settings.
- **Quick Settings tile:** a ROG Lighting tile in GNOME's top-right menu, with keyboard brightness, a Slash switch and a screen-brightness fix.
- **Command line:** for scripts and key bindings.
- **No service, no root at runtime, no extra dependencies.**

## Supported hardware

| Model | Keyboard | Slash | Status |
| --- | --- | --- | --- |
| ROG Zephyrus G14 2024 (GA403UU) | ✅ `0b05:19b6` | ✅ `0b05:193b` | Developed on this model |

Many ROG laptops from 2020 onward use the same keyboard controller (`0b05:19b6`), so keyboard control will likely work on them too. The Slash bar only exists on 2024+ G14/G16 models, and 2025 models may use different packets. If you try another model, please open an issue with the results.

## Requirements

- Linux with GTK4 and libadwaita for Python. On Ubuntu 24.04 these are installed by default; otherwise install them:
  ```bash
  sudo apt install python3-gi gir1.2-gtk-4.0 gir1.2-adw-1
  ```
- sudo once, to create the `rog-lighting` group and install the udev rule.

## Install

```bash
git clone https://github.com/Gavin-Tan1/rog-lighting.git
cd rog-lighting
./install.sh
```

The installer:

- copies the app to `~/.local/share/rog-lighting`
- adds **ROG Lighting** to your app menu
- installs and enables the Quick Settings extension (GNOME 46). Log out and back in once to see it
- creates a `rog-lighting` group, adds you to it, and installs one udev rule (`/etc/udev/rules.d/70-rog-lighting.rules`) that gives that group **write-only** access to the two lighting devices. This is the only step that needs sudo

Log out and back in once so the group takes effect. Afterwards, `rog-lighting status` should show both devices as `ok`.

## Usage

Open **ROG Lighting** from your app menu. To have your lighting re-applied at login and after sleep, turn on **Restore lighting automatically** in the Background section.

```bash
~/.local/share/rog-lighting/rog-lighting status        # detected devices and permissions
~/.local/share/rog-lighting/rog-lighting kbd 0..3      # keyboard brightness
~/.local/share/rog-lighting/rog-lighting slash on|off  # Slash bar
~/.local/share/rog-lighting/rog-lighting apply         # re-send saved settings
```

### Quick Settings

Click the top-right corner of the screen to open GNOME's Quick Settings menu. The **ROG Lighting** tile turns the Slash bar on or off. Its arrow opens a menu with:

- **Keyboard backlight:** Off, Low, Medium or High. When the kernel provides a keyboard backlight, this goes through UPower, so it stays in sync with Fn+F2/F3.
- **Slash lighting:** an on/off switch.
- **Fix screen brightness:** restarts GNOME's power helper (`gsd-power`). If you log in with an external monitor plugged in, GNOME can latch onto the wrong brightness control on hybrid AMD/NVIDIA laptops, and the brightness keys stop working. This makes it pick again.
- **Open ROG Lighting:** opens the full window, for effects, colors and Slash animations.

## Uninstall

```bash
~/.local/share/rog-lighting/uninstall.sh
```

## How it works

The app sends HID feature reports straight to the lighting controllers through `/dev/hidraw*`:

| Device | USB ID | Report | Size |
| --- | --- | --- | --- |
| Keyboard (Aura) | `0b05:19b6` | `0x5a` brightness, `0x5d` effects | 17 bytes |
| Slash bar | `0b05:193b` | `0x5e` | 128 bytes |

Unlike tools that use libusb, it never detaches the keyboard driver, so your keyboard keeps working while lighting changes.

The app only ever writes to these devices. It never reads from the keyboard.

### Fn+F2 / Fn+F3

The brightness keys are handled by the kernel and GNOME, not by this app. The kernel's ASUS driver creates an `asus::kbd_backlight` device, and GNOME adjusts it through UPower when you press the keys.

On Ubuntu 24.04's stock 6.8 kernel, `asus-nb-wmi` fails to load (`error -17`, a conflict with `amd_pmf` over `platform_profile`), so that device is missing and the keys do nothing. Ubuntu's newer hardware-enablement kernel fixes it:

```bash
sudo apt install linux-generic-hwe-24.04
```

If you use the NVIDIA driver, also install its matching modules for that kernel (for example `linux-modules-nvidia-580-open-generic-hwe-24.04`), then reboot.

## Privacy

- **No network access, telemetry, analytics or logs.**
- **Files it writes:** settings go to `~/.config/rog-lighting/settings.json`. If you turn on automatic restore, it also adds an autostart entry at `~/.config/autostart/rog-lighting-daemon.desktop`.
- **Keystrokes:** never read. The app has no read access to the keyboard.

## Security note

The keyboard's raw HID device (`hidraw`) carries every key you type, so read access to it would let any program running as you capture keystrokes, including passwords typed into `sudo` or the lock screen. That's why the udev rule grants **write-only** access (`MODE="0620"`, group `rog-lighting`): members can send lighting commands but can't read anything back. Only accounts in the `rog-lighting` group get even that.

## Troubleshooting

- **"no permission" in `status`:** run `./install.sh` again, then log out and back in.
- **Upgrading from an older version (before write-only access):** the old rule may still be copied into your boot image (initramfs), which can give the lighting devices read access again. Rebuild it and reboot:
  ```bash
  sudo update-initramfs -u
  ```
  Afterwards, `ls -l /dev/hidraw*` should show `crw--w----` with group `rog-lighting` for the two ASUS devices.
- **Fn keys don't respond:** check that the kernel created the keyboard backlight with `ls /sys/class/leds | grep kbd_backlight`. If nothing is listed, your kernel is too old; see [Fn+F2 / Fn+F3](#fnf2--fnf3).
- **The keyboard looks wrong after an effect:** choose Static and a color in the app, or run `rog-lighting apply`.

## Contributing

This project is open source, and anyone can contribute tests, fixes, model support or improvements. See [CONTRIBUTING.md](CONTRIBUTING.md). Run the tests with:

```bash
python3 -m unittest discover -s tests -v
```

## Credits

The packet formats are based on reverse-engineering work by these projects:

- [rogauracore](https://github.com/wroberts/rogauracore) (MIT)
- [asusctl](https://gitlab.com/asus-linux/asusctl) (MPL-2.0)
- [G-Helper](https://github.com/seerge/g-helper) (GPL-3.0)

No code from these projects is included.

## License

[MIT](LICENSE). You're free to use, modify and share this project.
