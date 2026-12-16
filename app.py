"""Pastel Launcher - pywebview 앱 진입점. UI는 ui/ 폴더의 HTML/CSS/JS."""
import functools
import json
import os
import sys
import threading
import time
import traceback
import webbrowser
from pathlib import Path

import webview

import core

ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).parent))
UI = ROOT / "ui"


def safe(fn):
    """JS로 {ok:bool, error:str, data:any} 형태로 돌려준다."""
    @functools.wraps(fn)
    def wrapper(*a, **k):
        try:
            return {"ok": True, "data": fn(*a, **k)}
        except Exception as e:
            traceback.print_exc()
            return {"ok": False, "error": str(e)}
    return wrapper


class Api:
    """JS에서 window.pywebview.api.<메서드>()로 호출. 밑줄로 시작하는 속성은 JS에 노출되지 않는다."""

    def __init__(self):
        self._window = None
        self._cfg = core.load_config()
        self._auth = None
        self._ms = None
        self._busy = False
        self._maxed = False
        self._full = False

    # ---- 내부 ----
    def _js(self, fn, *args):
        if self._window:
            self._window.evaluate_js(f"{fn}({','.join(json.dumps(a) for a in args)})")

    def _public_auth(self):
        a = self._auth
        return {"username": a["username"], "offline": a["token"] == "0"} if a else None

    def _set_auth(self, a):
        self._auth = a
        self._js("setAccount", self._public_auth())

    def _settings(self):
        c = self._cfg
        return {"ram_gb": c.get("ram_gb") or core.auto_ram_gb(), "client_id": c.get("client_id", ""), "client_id_bundled": bool(core.bundled_client_id()),
                "offline_name": c.get("offline_name", "Player"),
                "minimize_on_launch": c.get("minimize_on_launch", True),
                "total_ram": round(core.total_ram_gb())}

    # ---- 상태/설정 ----
    def get_state(self):
        threading.Thread(target=self._try_refresh, daemon=True).start()
        return {"account": self._public_auth(), "settings": self._settings()}

    def save_settings(self, s):
        self._cfg.update({k: s[k] for k in ("ram_gb", "client_id", "offline_name", "minimize_on_launch") if k in s})
        core.save_config(self._cfg)
        return True

    # ---- 인스턴스 ----
    @safe
    def list_instances(self): return core.list_instances()

    @safe
    def create_instance(self, data): return core.create_instance(data)

    @safe
    def update_instance(self, iid, patch): return core.update_instance(iid, patch)

    @safe
    def delete_instance(self, iid): return core.delete_instance(iid)

    @safe
    def duplicate_instance(self, iid): return core.duplicate_instance(iid)

    @safe
    def open_instance_dir(self, iid): return core.open_dir(iid)

    # ---- 버전/로더 ----
    @safe
    def mc_versions(self): return core.mc_versions()

    @safe
    def loader_support(self, mc): return core.loader_support(mc)

    @safe
    def loader_versions(self, loader, mc): return core.loader_versions(loader, mc)

    # ---- 모드 ----
    @safe
    def list_mods(self, iid): return core.list_mods(iid)

    @safe
    def add_mods(self, iid, paths): return core.add_mods(iid, paths)

    @safe
    def toggle_mod(self, iid, fname): return core.toggle_mod(iid, fname)

    @safe
    def remove_mod(self, iid, fname): return core.remove_mod(iid, fname)

    @safe
    def modrinth_search(self, q, mc, loader): return core.modrinth_search(q, mc, loader)

    @safe
    def modrinth_install(self, iid, pid): return core.modrinth_install(iid, pid)

    def pick_jars(self):
        dt = webview.FileDialog.OPEN if hasattr(webview, "FileDialog") else webview.OPEN_DIALOG
        r = self._window.create_file_dialog(dt, allow_multiple=True, file_types=("Jar files (*.jar)",))
        return list(r) if r else []

    # ---- 로그인 ----
    def offline_login(self, name):
        name = (name or "").strip()
        if not (3 <= len(name) <= 16):
            return {"ok": False, "error": "이름은 3~16자여야 합니다."}
        self._cfg["offline_name"] = name
        core.save_config(self._cfg)
        self._set_auth({"username": name, "uuid": core.offline_uuid(name), "token": "0"})
        return {"ok": True}

    def ms_login(self):
        """로그인 창을 띄우고, 로그인 후 이동하는 주소에서 코드를 자동으로 받아 처리합니다 (URL 붙여넣기 불필요)."""
        cid = core.bundled_client_id() or (self._cfg.get("client_id") or "").strip()
        if not cid:
            return {"ok": False, "error": "Azure 앱 ID가 없습니다. 설정(톱니바퀴)에 입력하세요. 만드는 법은 설정 창에 있습니다."}
        try:
            url, state, verifier = core.ms_begin(cid)
        except Exception as e:
            return {"ok": False, "error": str(e)}
        threading.Thread(target=self._ms_window, args=(cid, url, state, verifier), daemon=True).start()
        return {"ok": True}

    def _ms_window(self, cid, url, state, verifier):
        closed = threading.Event()
        try:
            win = webview.create_window("Microsoft 로그인", url, width=520, height=700, background_color="#ffffff")
            win.events.closed += lambda: closed.set()
        except Exception as e:
            self._js("onLoginResult", False, f"로그인 창을 열 수 없습니다: {e}")
            return
        end = time.time() + 600
        while time.time() < end and not closed.is_set():
            time.sleep(0.4)
            try:
                cur = win.get_current_url() or ""
            except Exception:
                break
            if cur.startswith(core.REDIRECT_URI):
                try:
                    d = core.ms_finish(cid, cur, state, verifier)
                    self._cfg["refresh_token"] = d["refresh_token"]
                    self._cfg["client_id"] = cid
                    core.save_config(self._cfg)
                    self._set_auth({"username": d["name"], "uuid": d["id"], "token": d["access_token"]})
                    self._js("onLoginResult", True, "")
                except Exception as e:
                    self._js("onLoginResult", False, str(e))
                finally:
                    try: win.destroy()
                    except Exception: pass
                return
        if not closed.is_set():
            try: win.destroy()
            except Exception: pass

    def ms_begin(self, client_id):
        client_id = (client_id or "").strip()
        if not client_id:
            return {"ok": False, "error": "설정에서 Azure 앱 ID를 먼저 입력하세요. (README 참고)"}
        self._cfg["client_id"] = client_id
        core.save_config(self._cfg)
        try:
            url, state, verifier = core.ms_begin(client_id)
        except Exception as e:
            return {"ok": False, "error": str(e)}
        self._ms = (client_id, state, verifier)
        webbrowser.open(url)
        return {"ok": True}

    def ms_finish(self, pasted_url):
        if not self._ms:
            return {"ok": False, "error": "먼저 로그인을 시작하세요."}
        cid, state, verifier = self._ms
        try:
            d = core.ms_finish(cid, pasted_url.strip(), state, verifier)
        except Exception as e:
            return {"ok": False, "error": str(e)}
        self._cfg["refresh_token"] = d["refresh_token"]
        core.save_config(self._cfg)
        self._set_auth({"username": d["name"], "uuid": d["id"], "token": d["access_token"]})
        return {"ok": True}

    def logout(self):
        self._auth = None
        self._cfg.pop("refresh_token", None)
        core.save_config(self._cfg)
        self._js("setAccount", None)

    # ---- 실행 ----
    def launch(self, iid):
        if not self._auth:
            return {"ok": False, "error": "먼저 로그인하세요."}
        if self._busy:
            return {"ok": False, "error": "이미 실행 중입니다."}
        self._busy = True
        threading.Thread(target=self._launch_thread, args=(iid,), daemon=True).start()
        return {"ok": True}

    def minimize(self):
        self._window.minimize()

    def toggle_maximize(self):
        """최대화 <-> 원래 크기 (전체화면 중이면 먼저 전체화면을 끔)."""
        if self._full:
            self.toggle_fullscreen()
            return
        if self._maxed:
            self._window.restore()
        else:
            self._window.maximize()
        self._maxed = not self._maxed
        self._js("onWindowState", self._maxed or self._full)

    def begin_resize(self, edge):
        """가장자리/모서리 드래그 크기 조절 (Windows). edge: l r t b tl tr bl br"""
        if os.name != "nt" or self._maxed or self._full or edge not in ("l", "r", "t", "b", "tl", "tr", "bl", "br"):
            return
        threading.Thread(target=self._resize_loop, args=(edge,), daemon=True).start()

    def _resize_loop(self, edge):
        import ctypes
        from ctypes import wintypes
        u = ctypes.windll.user32
        hwnd = u.FindWindowW(None, "Pastel Launcher")
        if not hwnd:
            return
        try:
            scale = (u.GetDpiForWindow(hwnd) or 96) / 96.0
        except Exception:
            scale = 1.0
        minw, minh = int(960 * scale), int(540 * scale)
        rc, pt = wintypes.RECT(), wintypes.POINT()
        u.GetWindowRect(hwnd, ctypes.byref(rc))
        u.GetCursorPos(ctypes.byref(pt))
        x0, y0, x1, y1, px, py = rc.left, rc.top, rc.right, rc.bottom, pt.x, pt.y
        while u.GetAsyncKeyState(0x01) & 0x8000:        # 왼쪽 마우스 버튼을 누르고 있는 동안
            u.GetCursorPos(ctypes.byref(pt))
            dx, dy = pt.x - px, pt.y - py
            l, t, r, b = x0, y0, x1, y1
            if "l" in edge: l = min(x0 + dx, x1 - minw)
            if "r" in edge: r = max(x1 + dx, x0 + minw)
            if "t" in edge: t = min(y0 + dy, y1 - minh)
            if "b" in edge: b = max(y1 + dy, y0 + minh)
            u.SetWindowPos(hwnd, 0, l, t, r - l, b - t, 0x0014)   # NOZORDER | NOACTIVATE
            time.sleep(0.008)

    def toggle_fullscreen(self):
        """F11: 전체화면 켜기/끄기."""
        self._window.toggle_fullscreen()
        self._full = not self._full
        self._js("onWindowState", self._maxed or self._full)

    def quit(self):
        self._window.destroy()

    # ---- 스레드 ----
    def _try_refresh(self):
        rt, cid = self._cfg.get("refresh_token"), (core.bundled_client_id() or self._cfg.get("client_id"))
        if not (rt and cid) or self._auth:
            return
        try:
            d = core.ms_refresh(cid, rt)
            self._cfg["refresh_token"] = d["refresh_token"]
            core.save_config(self._cfg)
            self._set_auth({"username": d["name"], "uuid": d["id"], "token": d["access_token"]})
        except Exception:
            pass

    def _launch_thread(self, iid):
        mx = {"v": 1}
        def status(t): self._js("onProgress", t, None)
        def prog(v): self._js("onProgress", None, v * 100 / max(mx["v"], 1))
        def setmax(m): mx["v"] = m
        try:
            vid, java = core.ensure_installed(iid, status, prog, setmax)
            cmd = core.build_command(iid, vid, java, self._auth, self._cfg.get("ram_gb") or None)
            self._js("onProgress", "게임 실행 중", 100)
            self._js("onGameStarted")
            if self._cfg.get("minimize_on_launch", True):
                try: self._window.minimize()
                except Exception: pass
            code = core.run_game(iid, cmd)
            try: self._window.restore()
            except Exception: pass
            self._js("onGameExit", code)
        except Exception as e:
            traceback.print_exc()
            self._js("onError", str(e))
        finally:
            self._busy = False


def main():
    api = Api()
    w = webview.create_window(
        "Pastel Launcher", str(UI / "index.html"), js_api=api,
        width=1280, height=720, min_size=(960, 540), frameless=True, easy_drag=False, resizable=True,
        background_color="#0b0d14",
    )
    api._window = w
    webview.start()


if __name__ == "__main__":
    main()
