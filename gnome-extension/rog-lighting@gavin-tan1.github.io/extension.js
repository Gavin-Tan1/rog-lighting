import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {QuickMenuToggle, SystemIndicator} from 'resource:///org/gnome/shell/ui/quickSettings.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const CLI = GLib.build_filenamev([GLib.get_user_data_dir(), 'rog-lighting', 'rog-lighting']);
const SETTINGS_PATH = GLib.build_filenamev([GLib.get_user_config_dir(), 'rog-lighting', 'settings.json']);
const APP_ID = 'io.github.Gavin_Tan1.RogLighting.desktop';
const ICON = 'keyboard-brightness-symbolic';
const KBD_LEVELS = ['Off', 'Low', 'Medium', 'High'];

function readSettings() {
    try {
        const [, bytes] = GLib.file_get_contents(SETTINGS_PATH);
        return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
        return {};
    }
}

function spawn(argv, onDone) {
    try {
        const proc = Gio.Subprocess.new(argv,
            Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE);
        proc.wait_async(null, (p, res) => {
            try {
                p.wait_finish(res);
            } catch {}
            onDone?.();
        });
    } catch (e) {
        console.error(`rog-lighting: ${e.message}`);
        onDone?.();
    }
}

const RogToggle = GObject.registerClass(
class RogToggle extends QuickMenuToggle {
    _init() {
        super._init({title: 'ROG Lighting', iconName: ICON, toggleMode: false});
        this.menu.setHeader(ICON, 'ROG Lighting', 'Keyboard and Slash lighting');

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem('Keyboard backlight'));
        this._kbdItems = KBD_LEVELS.map((label, level) => {
            const item = new PopupMenu.PopupMenuItem(label);
            item.connect('activate', () => this._setKeyboard(level));
            this.menu.addMenuItem(item);
            return item;
        });

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._slashItem = new PopupMenu.PopupSwitchMenuItem('Slash lighting', false);
        this._slashItem.connect('toggled', (_item, state) => this._setSlash(state));
        this.menu.addMenuItem(this._slashItem);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this.menu.addAction('Fix screen brightness',
            () => spawn(['pkill', '-KILL', '-x', 'gsd-power']));
        this.menu.addAction('Open ROG Lighting',
            () => Gio.DesktopAppInfo.new(APP_ID)?.launch([], null));

        this.connect('clicked', () => this._setSlash(!this.checked));
        this.menu.connect('open-state-changed', (_menu, open) => {
            if (open)
                this._sync();
        });

        this._upower = null;
        Gio.DBusProxy.new_for_bus(Gio.BusType.SYSTEM, Gio.DBusProxyFlags.NONE, null,
            'org.freedesktop.UPower', '/org/freedesktop/UPower/KbdBacklight',
            'org.freedesktop.UPower.KbdBacklight', null, (_src, res) => {
                try {
                    this._upower = Gio.DBusProxy.new_for_bus_finish(res);
                } catch {}
                this._sync();
            });

        this._sync();
    }

    _sync() {
        const settings = readSettings();
        const slash = Boolean(settings.slash?.enabled);
        this.checked = slash;
        this.subtitle = slash ? 'Slash on' : 'Slash off';
        this._slashItem.setToggleState(slash);

        if (!this._upower) {
            this._markKeyboard(settings.keyboard?.brightness ?? -1);
            return;
        }
        this._upower.call('GetBrightness', null, Gio.DBusCallFlags.NONE, -1, null, (p, res) => {
            try {
                const [level] = p.call_finish(res).deepUnpack();
                this._markKeyboard(level);
            } catch {
                this._markKeyboard(settings.keyboard?.brightness ?? -1);
            }
        });
    }

    _markKeyboard(level) {
        this._kbdItems.forEach((item, i) =>
            item.setOrnament(i === level ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NO_DOT));
    }

    _setKeyboard(level) {
        this._markKeyboard(level);
        if (this._upower) {
            this._upower.call('SetBrightness', new GLib.Variant('(i)', [level]),
                Gio.DBusCallFlags.NONE, -1, null, (p, res) => {
                    try {
                        p.call_finish(res);
                    } catch {
                        spawn([CLI, 'kbd', String(level)]);
                    }
                });
        } else {
            spawn([CLI, 'kbd', String(level)]);
        }
    }

    _setSlash(on) {
        this.checked = on;
        this.subtitle = on ? 'Slash on' : 'Slash off';
        spawn([CLI, 'slash', on ? 'on' : 'off'], () => this._sync());
    }
});

const RogIndicator = GObject.registerClass(
class RogIndicator extends SystemIndicator {
    _init() {
        super._init();
        this.quickSettingsItems.push(new RogToggle());
    }

    destroy() {
        this.quickSettingsItems.forEach(item => item.destroy());
        super.destroy();
    }
});

export default class RogLightingExtension extends Extension {
    enable() {
        this._indicator = new RogIndicator();
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
    }

    disable() {
        this._indicator.destroy();
        this._indicator = null;
    }
}
