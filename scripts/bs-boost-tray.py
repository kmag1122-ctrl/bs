"""
BS-Boost Tray Watcher (Standalone Lightweight Windows Executable)
Compile with:
  pip install pystray pillow psutil pyinstaller
  pyinstaller --onefile --noconsole --name BS-Boost-Watcher scripts/bs-boost-tray.py
"""
import subprocess
import threading
import time
import psutil
from PIL import Image, ImageDraw
import pystray

POLL_SECONDS = 3
HIGH_PERF_GUID = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"
BALANCED_GUID = "381b4222-f694-41f0-9685-ff5bb260df2e"
state = {"boosted": False, "running": True, "auto": True, "saved_guid": BALANCED_GUID}


def create_icon(active: bool) -> Image.Image:
    img = Image.new("RGBA", (64, 64), (11, 12, 14, 255))
    draw = ImageDraw.Draw(img)
    ring = (34, 197, 94, 255) if active else (245, 158, 11, 255)
    draw.ellipse((8, 8, 56, 56), outline=ring, width=6)
    draw.ellipse((24, 24, 40, 40), fill=ring)
    return img


def get_active_power_guid() -> str:
    try:
        out = subprocess.check_output(
            ["powercfg", "/getactivescheme"],
            text=True,
            creationflags=0x08000000,
        )
        for token in out.split():
            if token.count("-") == 4 and len(token) >= 36:
                return token.strip()
    except Exception:
        pass
    return BALANCED_GUID


def set_power_plan(guid: str):
    subprocess.run(
        ["powercfg", "/setactive", guid],
        creationflags=0x08000000,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def find_bluestacks():
    for proc in psutil.process_iter(["name", "pid"]):
        try:
            name = proc.info.get("name") or ""
            if name.lower() == "hd-player.exe":
                return proc
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    return None


def watcher_loop(icon: pystray.Icon):
    while state["running"]:
        if state["auto"]:
            proc = find_bluestacks()
            if proc and not state["boosted"]:
                state["saved_guid"] = get_active_power_guid()
                try:
                    proc.nice(psutil.HIGH_PRIORITY_CLASS)
                except psutil.Error:
                    pass
                set_power_plan(HIGH_PERF_GUID)
                state["boosted"] = True
                icon.icon = create_icon(True)
                icon.title = "BS-Boost: Game Mode Active"
            elif not proc and state["boosted"]:
                set_power_plan(state["saved_guid"])
                state["boosted"] = False
                icon.icon = create_icon(False)
                icon.title = "BS-Boost: Watching for BlueStacks"
        time.sleep(POLL_SECONDS)


def toggle_auto(icon, item):
    state["auto"] = not state["auto"]


def quit_app(icon, item):
    state["running"] = False
    if state["boosted"]:
        set_power_plan(state["saved_guid"])
    icon.stop()


def main():
    menu = pystray.Menu(
        pystray.MenuItem("Auto-Boost Watcher", toggle_auto, checked=lambda _: state["auto"]),
        pystray.MenuItem("Quit & Revert Power Plan", quit_app),
    )
    icon = pystray.Icon("BS-Boost", create_icon(False), "BS-Boost: Watching", menu)
    threading.Thread(target=watcher_loop, args=(icon,), daemon=True).start()
    icon.run()


if __name__ == "__main__":
    main()
