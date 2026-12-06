import fcntl
import os
import sys

import gi

gi.require_version("GLib", "2.0")
from gi.repository import Gio, GLib

from . import config, devices

APPLY_DELAY_SECONDS = 2

LOCK_PATH = os.path.join(
    os.environ.get("XDG_RUNTIME_DIR") or os.path.expanduser("~/.cache"),
    f"rog-lighting-{os.getuid()}.lock",
)


def is_running():
    try:
        fd = os.open(LOCK_PATH, os.O_RDONLY | os.O_NOFOLLOW)
    except OSError:
        return False
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        fcntl.flock(fd, fcntl.LOCK_UN)
        return False
    except OSError:
        return True
    finally:
        os.close(fd)


def running_pid():
    if not is_running():
        return None
    try:
        with open(LOCK_PATH) as f:
            return int(f.read().strip())
    except (OSError, ValueError):
        return None


class Daemon:
    def __init__(self):
        self.loop = GLib.MainLoop()

    def apply_saved(self):
        devices.apply_settings(config.load())
        return False

    def on_sleep_signal(self, _conn, _sender, _path, _iface, _signal, params):
        (going_to_sleep,) = params.unpack()
        if not going_to_sleep:
            GLib.timeout_add_seconds(APPLY_DELAY_SECONDS, self.apply_saved)

    def run(self):
        os.makedirs(os.path.dirname(LOCK_PATH), exist_ok=True)
        self.lock_fd = os.open(LOCK_PATH, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        try:
            fcntl.flock(self.lock_fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            print("rog-lighting daemon is already running", file=sys.stderr)
            return 1
        os.ftruncate(self.lock_fd, 0)
        os.write(self.lock_fd, str(os.getpid()).encode())

        try:
            bus = Gio.bus_get_sync(Gio.BusType.SYSTEM, None)
            bus.signal_subscribe(
                "org.freedesktop.login1", "org.freedesktop.login1.Manager",
                "PrepareForSleep", "/org/freedesktop/login1", None,
                Gio.DBusSignalFlags.NONE, self.on_sleep_signal,
            )
        except GLib.Error:
            pass

        GLib.timeout_add_seconds(APPLY_DELAY_SECONDS, self.apply_saved)
        try:
            self.loop.run()
        except KeyboardInterrupt:
            pass
        return 0
