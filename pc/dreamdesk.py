#!/usr/bin/env python3
"""
Dream Desk - la app del PC.

Abre una ventana donde compartes tu pantalla y ves el código de emparejamiento
para tus lentes. Los clics y teclas que haces en VR llegan aquí y se aplican
en tu PC (sólo se aceptan desde esta misma máquina: el servidor escucha en
127.0.0.1, nadie de tu red puede usarlo).

    python dreamdesk.py              abre la app
    python dreamdesk.py --no-window  sólo el servidor (abre tú http://127.0.0.1:8765)
"""
import argparse
import asyncio
import json
import logging
import os
import secrets
import shutil
import subprocess
import sys
import webbrowser
from pathlib import Path

from aiohttp import web, WSMsgType

FROZEN = getattr(sys, "frozen", False)
BASE = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
HOST_DIR = BASE / "host"
if sys.platform == "win32":
    DATA = Path(os.environ.get("APPDATA", Path.home())) / "DreamDesk"
elif sys.platform == "darwin":
    DATA = Path.home() / "Library" / "Application Support" / "DreamDesk"
else:
    DATA = Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config")) / "dreamdesk"
DATA.mkdir(parents=True, exist_ok=True)
CONFIG = DATA / "config.json"
ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s %(message)s",
    handlers=[logging.FileHandler(DATA / "dreamdesk.log", encoding="utf-8")] + ([] if FROZEN else [logging.StreamHandler()]),
)
log = logging.getLogger("dreamdesk")


def load_config():
    try:
        c = json.loads(CONFIG.read_text(encoding="utf-8"))
    except Exception:
        c = {}
    if not c.get("code"):
        c["code"] = new_code()
        save_config(c)
    return c


def save_config(c):
    CONFIG.write_text(json.dumps(c, indent=2), encoding="utf-8")


def new_code():
    return "".join(secrets.choice(ALPHABET) for _ in range(8))


# ---------------------------------------------------------------- input ---

class Input:
    """Envuelve pyautogui (y SendInput en Windows para texto unicode)."""

    def __init__(self):
        self.ok = False
        self.err = None
        try:
            import pyautogui  # noqa
            pyautogui.FAILSAFE = False
            pyautogui.PAUSE = 0
            self.pg = pyautogui
            self.ok = True
        except Exception as e:  # sin pantalla, sin permisos, etc.
            self.err = str(e)
        self.win_unicode = None
        if sys.platform == "win32":
            try:
                self.win_unicode = _make_win_unicode_writer()
            except Exception:
                self.win_unicode = None

    def size(self):
        if not self.ok:
            return (1920, 1080)
        s = self.pg.size()
        return (s[0], s[1])

    def handle(self, m):
        if not self.ok:
            return
        pg = self.pg
        t = m.get("type")
        w, h = self.size()
        if t in ("move", "down", "up"):
            x = min(max(float(m.get("x", 0)), 0.0), 1.0)
            y = min(max(float(m.get("y", 0)), 0.0), 1.0)
            px, py = int(x * (w - 1)), int(y * (h - 1))
            pg.moveTo(px, py)
            btn = m.get("button", "left")
            if btn not in ("left", "right", "middle"):
                btn = "left"
            if t == "down":
                pg.mouseDown(button=btn)
            elif t == "up":
                pg.mouseUp(button=btn)
        elif t == "scroll":
            dy = int(m.get("dy", 0))
            dx = int(m.get("dx", 0))
            if sys.platform == "win32":  # en Windows pyautogui usa unidades crudas (120 = 1 muesca)
                dy, dx = dy * 120, dx * 120
            if dy:
                pg.scroll(dy)
            if dx:
                try:
                    pg.hscroll(dx)
                except Exception:
                    pass
        elif t == "text":
            txt = str(m.get("text", ""))[:200]
            if not txt:
                return
            if self.win_unicode:
                self.win_unicode(txt)
            else:
                pg.write(txt)
        elif t == "key":
            key = str(m.get("key", "")).lower()
            mods = [str(k).lower() for k in m.get("mods", [])]
            mods = [k for k in mods if k in ("ctrl", "alt", "shift", "win", "command", "option")]
            if sys.platform == "darwin":
                mods = ["command" if k == "win" else k for k in mods]
            if key not in pg.KEYBOARD_KEYS:
                return
            if mods:
                pg.hotkey(*mods, key)
            else:
                pg.press(key)


def _make_win_unicode_writer():
    """Escribe cualquier carácter (ñ, á, emojis) con SendInput KEYEVENTF_UNICODE."""
    import ctypes
    from ctypes import wintypes

    INPUT_KEYBOARD = 1
    KEYEVENTF_UNICODE = 0x0004
    KEYEVENTF_KEYUP = 0x0002
    ULONG_PTR = ctypes.c_size_t

    class KEYBDINPUT(ctypes.Structure):
        _fields_ = [("wVk", wintypes.WORD), ("wScan", wintypes.WORD),
                    ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD),
                    ("dwExtraInfo", ULONG_PTR)]

    class MOUSEINPUT(ctypes.Structure):
        _fields_ = [("dx", wintypes.LONG), ("dy", wintypes.LONG),
                    ("mouseData", wintypes.DWORD), ("dwFlags", wintypes.DWORD),
                    ("time", wintypes.DWORD), ("dwExtraInfo", ULONG_PTR)]

    class _U(ctypes.Union):
        _fields_ = [("ki", KEYBDINPUT), ("mi", MOUSEINPUT)]

    class INPUT(ctypes.Structure):
        _fields_ = [("type", wintypes.DWORD), ("u", _U)]

    send = ctypes.windll.user32.SendInput

    def write(text):
        data = text.encode("utf-16-le")
        units = [int.from_bytes(data[i:i + 2], "little") for i in range(0, len(data), 2)]
        arr = (INPUT * (len(units) * 2))()
        for i, u in enumerate(units):
            for j, flags in enumerate((KEYEVENTF_UNICODE, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP)):
                inp = arr[i * 2 + j]
                inp.type = INPUT_KEYBOARD
                inp.u.ki = KEYBDINPUT(0, u, flags, 0, 0)
        send(len(arr), arr, ctypes.sizeof(INPUT))

    return write

# --------------------------------------------------------------- servidor ---

class App:
    def __init__(self, inp, config, session_key):
        self.inp = inp
        self.config = config
        self.key = session_key   # sólo la ventana que abrimos nosotros lo conoce
        self.clients = set()

    async def ws_handler(self, request):
        if request.remote not in ("127.0.0.1", "::1") or not secrets.compare_digest(request.query.get("k", ""), self.key):
            return web.Response(status=403)
        ws = web.WebSocketResponse(heartbeat=20, max_msg_size=1 << 20)
        await ws.prepare(request)
        self.clients.add(ws)
        w, h = self.inp.size()
        await ws.send_str(json.dumps({"type": "hello", "code": self.config["code"], "screen": [w, h],
                                      "input": self.inp.ok, "inputError": self.inp.err}))
        loop = asyncio.get_running_loop()
        try:
            async for msg in ws:
                if msg.type != WSMsgType.TEXT:
                    continue
                try:
                    m = json.loads(msg.data)
                except ValueError:
                    continue
                t = m.get("type")
                if t in ("move", "down", "up", "scroll", "key", "text"):
                    try:
                        await loop.run_in_executor(None, self.inp.handle, m)
                    except Exception as e:
                        log.warning("input error: %s", e)
                elif t == "new-code":
                    self.config["code"] = new_code()
                    save_config(self.config)
                    await ws.send_str(json.dumps({"type": "code", "code": self.config["code"]}))
                elif t == "quit":
                    log.info("Cerrando por petición de la ventana")
                    asyncio.get_running_loop().call_later(0.3, lambda: os._exit(0))
        finally:
            self.clients.discard(ws)
        return ws


@web.middleware
async def security_headers(request, handler):
    resp = await handler(request)
    resp.headers["Cache-Control"] = "no-store"
    resp.headers["X-Frame-Options"] = "DENY"
    return resp


def open_window(url):
    """Abre la página como una app (ventana propia, sin barra del navegador)."""
    candidates = []
    if sys.platform == "win32":
        pf = [os.environ.get("ProgramFiles(x86)", ""), os.environ.get("ProgramFiles", ""), os.environ.get("LOCALAPPDATA", "")]
        for base in pf:
            candidates += [Path(base) / "Microsoft/Edge/Application/msedge.exe", Path(base) / "Google/Chrome/Application/chrome.exe"]
    elif sys.platform == "darwin":
        candidates += [Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
                       Path("/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge")]
    else:
        for n in ("google-chrome", "chromium", "chromium-browser", "microsoft-edge"):
            p = shutil.which(n)
            if p:
                candidates.append(Path(p))
    profile = DATA / "ventana"
    for exe in candidates:
        if exe and exe.exists():
            try:
                subprocess.Popen([str(exe), f"--app={url}", f"--user-data-dir={profile}", "--window-size=560,820",
                                  "--no-first-run", "--no-default-browser-check"])
                return
            except Exception as e:
                log.warning("no se pudo abrir %s: %s", exe, e)
    webbrowser.open(url)


def main():
    ap = argparse.ArgumentParser(description="Dream Desk")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--no-window", action="store_true", help="no abrir la ventana")
    a = ap.parse_args()

    # ¿ya está abierta? entonces sólo mostramos su ventana
    import socket
    key_file = DATA / "session.key"
    with socket.socket() as s:
        s.settimeout(0.3)
        if s.connect_ex(("127.0.0.1", a.port)) == 0 and key_file.exists():
            open_window(f"http://127.0.0.1:{a.port}/?k={key_file.read_text().strip()}")
            return

    config = load_config()
    inp = Input()
    key = secrets.token_urlsafe(16)
    key_file.write_text(key)
    app_state = App(inp, config, key)

    app = web.Application(middlewares=[security_headers])
    app.router.add_get("/ws", app_state.ws_handler)
    app.router.add_get("/", lambda r: web.FileResponse(HOST_DIR / "index.html"))
    app.router.add_static("/", HOST_DIR)

    url = f"http://127.0.0.1:{a.port}/?k={key}"
    log.info("Dream Desk listo. Código de emparejamiento: %s", config["code"])
    log.info("Ventana: %s", url)
    if not inp.ok:
        log.warning("Control de ratón/teclado desactivado: %s", inp.err)
    if not a.no_window:
        import threading
        threading.Timer(0.8, open_window, args=(url,)).start()
    web.run_app(app, host="127.0.0.1", port=a.port, print=None)


if __name__ == "__main__":
    main()
