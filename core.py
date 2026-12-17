"""설치/인스턴스/모드/인증/실행 로직 (UI와 무관).

폴더 구조 (Prism과 비슷):
  %APPDATA%/PastelLauncher/
    shared/                 마인크래프트 버전, 라이브러리, 에셋, Java (모든 인스턴스가 공유)
    instances/<id>/
        instance.json
        minecraft/          이 인스턴스의 mods, saves, config ...
        latest.log
"""
import hashlib
import json
import os
import re
import shlex
import shutil
import subprocess
import time
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

import minecraft_launcher_lib as mll

BASE = Path(os.environ.get("APPDATA") or Path.home() / ".local" / "share")
APP_DIR = BASE / "PastelLauncher"
SHARED = APP_DIR / "shared"
MOD_CACHE = APP_DIR / "modcache"          # 내장 모드 파일 캐시 (인스턴스끼리 공유, 오프라인 복구용)
INSTANCES = APP_DIR / "instances"
CONFIG_FILE = APP_DIR / "config.json"
REDIRECT_URI = "https://login.live.com/oauth20_desktop.srf"
LOADERS = ["fabric", "forge", "neoforge", "quilt"]
UA = "PastelLauncher/1.0 (personal use)"

# ---------- FPS 최적화 ----------
# 각 항목은 "대체 후보" 튜플: 앞에서부터 해당 버전/로더용 파일이 있는 첫 번째 모드만 설치합니다.
PERF_MODS = {
    "fabric": [("sodium",), ("lithium",), ("ferrite-core",), ("entityculling",), ("immediatelyfast",),
               ("modernfix",), ("krypton",), ("sodium-extra",)],
    "forge": [("embeddium",), ("ferrite-core",), ("modernfix",), ("immediatelyfast",),
              ("entityculling",)],
    "neoforge": [("sodium", "embeddium"), ("ferrite-core",), ("modernfix",), ("immediatelyfast",),
                 ("entityculling",)],
}
PERF_MODS["quilt"] = PERF_MODS["fabric"]
# Vulkan 렌더러 모드(VulkanMod): Sodium/ImmediatelyFast/Iris 와 같이 쓸 수 없는 대체 렌더러
PERF_VULKAN = [("vulkanmod",), ("lithium",), ("ferrite-core",), ("modernfix",), ("krypton",)]
GL_ONLY = ("sodium", "immediatelyfast", "iris", "embeddium", "optifine")

# G1GC 튜닝 (널리 쓰이는 Aikar 플래그 기반) + 큰 메서드도 JIT 컴파일 (모드가 많을 때 효과)
OPT_JVM = [
    "-XX:+UseG1GC", "-XX:+ParallelRefProcEnabled", "-XX:MaxGCPauseMillis=50",
    "-XX:+UnlockExperimentalVMOptions", "-XX:+DisableExplicitGC", "-XX:-DontCompileHugeMethods",
    "-XX:G1NewSizePercent=30", "-XX:G1MaxNewSizePercent=40", "-XX:G1HeapRegionSize=8M",
    "-XX:G1ReservePercent=20", "-XX:G1HeapWastePercent=5", "-XX:G1MixedGCCountTarget=4",
    "-XX:InitiatingHeapOccupancyPercent=15", "-XX:G1MixedGCLiveThresholdPercent=90",
    "-XX:G1RSetUpdatingPauseTimePercent=5", "-XX:SurvivorRatio=32", "-XX:MaxTenuringThreshold=1",
    "-XX:+PerfDisableSharedMem", "-Dfile.encoding=UTF-8",
]

# 새 인스턴스에 options.txt 가 없을 때만 한 번 써 줍니다 (버전에 관계없이 안전한 항목만).
# 화질/렌더거리는 건드리지 않고 FPS 제한(최대 FPS 260 = 무제한)과 VSync 만 풉니다.
FAST_OPTIONS = {"maxFps": "260", "enableVsync": "false"}


def total_ram_gb():
    try:
        if os.name == "nt":
            import ctypes

            class MS(ctypes.Structure):
                _fields_ = [("l", ctypes.c_ulong), ("m", ctypes.c_ulong)] + [(n, ctypes.c_ulonglong) for n in
                            ("tp", "ap", "tpf", "apf", "tv", "av", "ae")]
            m = MS(); m.l = ctypes.sizeof(MS)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
            return m.tp / 2**30
        return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 2**30
    except Exception:
        return 8.0


def auto_ram_gb():
    """전체 램에 맞춘 추천 메모리. 너무 크게 주면 오히려 GC 멈춤이 길어져 FPS가 흔들립니다."""
    t = total_ram_gb()
    return 2 if t < 6 else 3 if t < 8 else 4 if t < 16 else 6


# ---------- 전역 설정 ----------
def load_config():
    try:
        return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_config(cfg):
    APP_DIR.mkdir(parents=True, exist_ok=True)
    CONFIG_FILE.write_text(json.dumps(cfg, indent=2), encoding="utf-8")


# ---------- 네트워크 ----------
def _get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def _download(url, dest, sha512=None):
    dest = Path(dest)
    tmp = dest.with_name(dest.name + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    h = hashlib.sha512()
    with urllib.request.urlopen(req, timeout=60) as r, open(tmp, "wb") as out:
        while chunk := r.read(1 << 16):
            h.update(chunk)
            out.write(chunk)
    if sha512 and h.hexdigest() != sha512:
        tmp.unlink(missing_ok=True)
        raise RuntimeError(f"{dest.name}: 해시 불일치. 다시 시도하세요.")
    tmp.replace(dest)


# ---------- 인스턴스 ----------
def _idir(iid):
    iid = Path(iid).name  # 경로 이탈 방지
    return INSTANCES / iid


def _gdir(iid):
    return _idir(iid) / "minecraft"


def _mods_dir(iid):
    d = _gdir(iid) / "mods"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _read(iid):
    return json.loads((_idir(iid) / "instance.json").read_text(encoding="utf-8"))


def _write(inst):
    d = _idir(inst["id"])
    d.mkdir(parents=True, exist_ok=True)
    (d / "instance.json").write_text(json.dumps(inst, indent=2, ensure_ascii=False), encoding="utf-8")


def list_instances():
    out = []
    for f in INSTANCES.glob("*/instance.json"):
        try:
            out.append(json.loads(f.read_text(encoding="utf-8")))
        except Exception:
            continue
    out.sort(key=lambda i: i.get("last_played") or i.get("created", 0), reverse=True)
    return out


def create_instance(data):
    name = (data.get("name") or "").strip() or "New Instance"
    mc = (data.get("mc") or "").strip()
    loader = data.get("loader", "vanilla")
    if not mc:
        raise RuntimeError("마인크래프트 버전을 선택하세요.")
    if loader != "vanilla" and loader not in LOADERS:
        raise RuntimeError("알 수 없는 로더입니다.")
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:24] or "instance"
    iid = f"{slug}-{uuid.uuid4().hex[:6]}"
    inst = {
        "id": iid, "name": name, "mc": mc, "loader": loader,
        "loader_version": data.get("loader_version") or None,
        "fabric_api": loader == "fabric",
        "icon": int(data.get("icon", 0)), "ram_gb": None, "jvm_args": "",
        "renderer": "vulkan" if (loader == "fabric" and data.get("renderer") == "vulkan") else "opengl",
        "opt_jvm": True, "builtin": {}, "options_done": False,
        "created": time.time(), "last_played": None, "ready": False,
    }
    mods = _mods_dir(iid)
    for p in data.get("jars", []):
        src = Path(p)
        if src.suffix.lower() == ".jar" and src.is_file():
            shutil.copy2(src, mods / src.name)
    _write(inst)
    return inst


def update_instance(iid, patch):
    inst = _read(iid)
    allowed = {"name", "mc", "loader", "loader_version", "ram_gb", "jvm_args", "icon", "fabric_api", "opt_jvm", "renderer"}
    changed_game = False
    for k, v in patch.items():
        if k not in allowed:
            continue
        if k in ("mc", "loader", "loader_version") and inst.get(k) != v:
            changed_game = True
        if k == "renderer":
            v = "vulkan" if (v == "vulkan" and (patch.get("loader") or inst["loader"]) == "fabric") else "opengl"
            if inst.get("renderer", "opengl") != v:
                inst["builtin_checked"] = 0      # 렌더러가 바뀌면 다음 실행 때 그쪽 모드 세트로 교체
        inst[k] = v
    if inst["loader"] not in LOADERS + ["vanilla"]:
        raise RuntimeError("알 수 없는 로더입니다.")
    if changed_game:
        inst["ready"] = False
    _write(inst)
    return inst


def delete_instance(iid):
    d = _idir(iid)
    if d.parent != INSTANCES or not d.exists():
        raise RuntimeError("인스턴스를 찾을 수 없습니다.")
    shutil.rmtree(d)


def duplicate_instance(iid):
    src = _read(iid)
    new_id = f"{src['id'].rsplit('-', 1)[0]}-{uuid.uuid4().hex[:6]}"
    shutil.copytree(_idir(iid), _idir(new_id), ignore=shutil.ignore_patterns("latest.log"))
    inst = _read(new_id)
    inst.update(id=new_id, name=f"{src['name']} (복사본)", created=time.time(), last_played=None)
    _write(inst)
    return inst


# ---------- 모드 ----------
def list_mods(iid):
    res = []
    bi = _builtin_files(iid)
    for f in sorted(_mods_dir(iid).iterdir(), key=lambda p: p.name.lower()):
        n = f.name
        if n.endswith(".jar") or n.endswith(".jar.disabled"):
            res.append({"file": n, "enabled": n.endswith(".jar"), "size": f.stat().st_size,
                        "builtin": n.removesuffix(".disabled") in bi})
    return res


def _builtin_files(iid):
    return {fn for fs in (_read(iid).get("builtin") or {}).values() for fn in fs}


def _guard_builtin(iid, fname):
    if Path(fname).name.removesuffix(".disabled") in _builtin_files(iid):
        raise RuntimeError("Pastel에 내장된 최적화 모드라 끄거나 지울 수 없습니다.")


def add_mods(iid, paths):
    mods = _mods_dir(iid)
    n = 0
    for p in paths:
        src = Path(p)
        if src.suffix.lower() == ".jar" and src.is_file():
            shutil.copy2(src, mods / src.name)
            n += 1
    return n


def toggle_mod(iid, fname):
    _guard_builtin(iid, fname)
    mods = _mods_dir(iid)
    f = mods / Path(fname).name
    if not f.exists():
        raise RuntimeError("파일이 없습니다.")
    f.rename(f.with_name(f.name[:-9] if f.name.endswith(".disabled") else f.name + ".disabled"))


def remove_mod(iid, fname):
    _guard_builtin(iid, fname)
    f = _mods_dir(iid) / Path(fname).name
    f.unlink(missing_ok=True)


# ---------- Modrinth ----------
def modrinth_search(query, mc, loader):
    facets = [["project_type:mod"]]
    if mc:
        facets.append([f"versions:{mc}"])
    if loader == "quilt":
        facets.append(["categories:quilt", "categories:fabric"])
    elif loader in LOADERS:
        facets.append([f"categories:{loader}"])
    q = urllib.parse.urlencode({"query": query or "", "facets": json.dumps(facets), "limit": 20})
    d = _get_json(f"https://api.modrinth.com/v2/search?{q}")
    return [{
        "id": h["project_id"], "title": h["title"], "desc": h.get("description", ""),
        "icon": h.get("icon_url"), "downloads": h.get("downloads", 0), "author": h.get("author", ""),
    } for h in d.get("hits", [])]


def modrinth_install(iid, project_id, _seen=None, _depth=0, _all=None):
    """프로젝트의 최신 호환 파일과 필수 의존성을 mods 폴더에 설치. 새로 받은 파일명 리스트 반환.
    _all 리스트를 넘기면 (이미 있던 파일 포함) 관련된 모든 파일명을 거기에 모읍니다."""
    inst = _read(iid)
    if inst["loader"] == "vanilla":
        raise RuntimeError("Vanilla 인스턴스에는 모드를 설치할 수 없습니다.")
    loaders = ["quilt", "fabric"] if inst["loader"] == "quilt" else [inst["loader"]]
    q = urllib.parse.urlencode({
        "game_versions": json.dumps([inst["mc"]]), "loaders": json.dumps(loaders)})
    versions = _get_json(f"https://api.modrinth.com/v2/project/{urllib.parse.quote(project_id)}/version?{q}")
    if not versions:
        raise RuntimeError(f"Minecraft {inst['mc']} / {inst['loader']} 용 파일이 없습니다.")
    v = next((x for x in versions if x.get("version_type") == "release"), versions[0])
    f = next((x for x in v["files"] if x.get("primary")), v["files"][0])
    seen = _seen if _seen is not None else {project_id}
    name = Path(f["filename"]).name
    dest = _mods_dir(iid) / name
    cached = MOD_CACHE / name
    done = []
    if _all is not None:
        _all.append(name)
    if not dest.exists() and not (dest.with_name(name + ".disabled")).exists():
        if cached.exists():
            shutil.copy2(cached, dest)
        else:
            _download(f["url"], dest, f.get("hashes", {}).get("sha512"))   # SHA-512 검증 포함
            MOD_CACHE.mkdir(parents=True, exist_ok=True)
            shutil.copy2(dest, cached)
        done.append(name)
    if _depth < 3:
        for dep in v.get("dependencies", []):
            pid = dep.get("project_id")
            if dep.get("dependency_type") == "required" and pid and pid not in seen:
                seen.add(pid)
                done += modrinth_install(iid, pid, seen, _depth + 1, _all)
    return done


# ---------- 버전 목록 ----------
_cache = {}


def mc_versions():
    if "v" not in _cache:
        _cache["v"] = [{"id": v["id"], "type": v.get("type", "release")} for v in mll.utils.get_version_list()]
    return _cache["v"]


def loader_support(mc):
    res = {}
    for l in LOADERS:
        try:
            res[l] = bool(mll.mod_loader.get_mod_loader(l).is_minecraft_version_supported(mc))
        except Exception:
            res[l] = False
    return res


def loader_versions(loader, mc):
    return list(mll.mod_loader.get_mod_loader(loader).get_loader_versions(mc, stable_only=False))


# ---------- 성능 모드 / 옵션 ----------
def apply_renderer(iid):
    """선택한 렌더러와 충돌하는 모드는 끄고(.disabled), 반대로 필요한 모드는 다시 켠다. 파일은 지우지 않습니다."""
    inst = _read(iid)
    vk = inst.get("renderer") == "vulkan"
    for f in _mods_dir(iid).glob("*.jar*"):
        n = f.name.lower()
        off = n.endswith(".disabled")
        base = n[:-9] if off else n
        gl_only = base.startswith(GL_ONLY)
        if vk and gl_only and not off:
            f.rename(f.with_name(f.name + ".disabled"))
        elif not vk and off and base.startswith(("sodium", "immediatelyfast")):
            f.rename(f.with_name(f.name[:-9]))
        elif not vk and base.startswith("vulkanmod") and not off:
            f.rename(f.with_name(f.name + ".disabled"))
        elif vk and off and base.startswith("vulkanmod"):
            f.rename(f.with_name(f.name[:-9]))


def _present(iid, fname):
    m = _mods_dir(iid)
    return (m / fname).exists() or (m / (fname + ".disabled")).exists()


def ensure_builtin(iid, status=lambda t: None, force=False):
    """런처에 내장된 FPS 모드 세트를 인스턴스에 맞춰 항상 유지합니다 (사용자가 끄는 옵션 없음).
    - MC 버전/로더/렌더러가 바뀌었거나 하루가 지나면 최신 호환 버전을 확인해 갱신
    - 파일이 지워졌으면 캐시에서 복구 (오프라인이어도 동작)
    - 갱신으로 바뀐 옛 파일은 지워 중복 로드를 막음"""
    inst = _read(iid)
    loader = inst["loader"]
    vk = inst.get("renderer") == "vulkan" and loader == "fabric"
    groups = list(PERF_VULKAN if vk else PERF_MODS.get(loader, []))
    if not groups:
        return []
    if loader == "fabric":
        groups.insert(0, ("fabric-api",))
    key = f"{inst['mc']}|{loader}|{'vk' if vk else 'gl'}"
    old = {k: list(v) for k, v in (inst.get("builtin") or {}).items()}
    mods = _mods_dir(iid)
    for fs in old.values():                         # 지워진 파일은 캐시에서 복구
        for fn in fs:
            if not _present(iid, fn) and (MOD_CACHE / fn).exists():
                shutil.copy2(MOD_CACHE / fn, mods / fn)
    complete = bool(old) and inst.get("builtin_key") == key and all(_present(iid, fn) for fs in old.values() for fn in fs)
    fresh = time.time() - inst.get("builtin_checked", 0) < 86400
    if complete and fresh and not force:
        apply_renderer(iid)
        return []
    apply_renderer(iid)
    new, installed = {}, []
    for alts in groups:
        for slug in alts:
            status(f"내장 최적화 모드 확인 중: {slug}")
            files = []
            try:
                installed += modrinth_install(iid, slug, _all=files)
                new[alts[0]] = files
                break
            except Exception:
                continue                            # 이 버전/로더용 파일이 없거나 네트워크 오류 -> 다음 후보
    if not new and old and inst.get("builtin_key") == key:
        new = old                                   # 네트워크가 안 될 때는 기존 세트를 그대로 유지
    keep = {fn for fs in new.values() for fn in fs}
    for fs in old.values():                         # 더 이상 세트에 없는 옛 파일 정리 (버전 갱신/렌더러 전환)
        for fn in fs:
            if fn not in keep:
                for suffix in ("", ".disabled"):
                    (mods / (fn + suffix)).unlink(missing_ok=True)
    inst = _read(iid)
    inst.update(builtin=new, builtin_key=key, builtin_checked=time.time())
    _write(inst)
    apply_renderer(iid)
    if vk and "vulkanmod" not in new:
        inst["builtin_checked"] = 0
        _write(inst)
        raise RuntimeError(f"Minecraft {inst['mc']} 용 VulkanMod 파일을 찾지 못했습니다. 렌더러를 OpenGL로 바꾸거나 다른 MC 버전을 고르세요.")
    return installed


def write_fast_options(iid):
    f = _gdir(iid) / "options.txt"
    if f.exists():
        return
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text("".join(f"{k}:{v}\n" for k, v in FAST_OPTIONS.items()), encoding="utf-8")


# ---------- 설치 ----------
def ensure_installed(iid, status, progress, set_max):
    inst = _read(iid)
    cb = {"setStatus": status, "setProgress": progress, "setMax": set_max}
    SHARED.mkdir(parents=True, exist_ok=True)
    mc, loader = inst["mc"], inst["loader"]

    status(f"Minecraft {mc} 확인 중")
    mll.install.install_minecraft_version(mc, str(SHARED), callback=cb)
    info = mll.runtime.get_version_runtime_information(mc, str(SHARED))
    component = (info or {}).get("name") or "java-runtime-delta"
    status("Java 런타임 확인 중")
    mll.runtime.install_jvm_runtime(component, str(SHARED), callback=cb)
    java = mll.runtime.get_executable_path(component, str(SHARED)) or "java"

    vid = mc
    if loader != "vanilla":
        ml = mll.mod_loader.get_mod_loader(loader)
        lv = inst.get("loader_version") or ml.get_latest_loader_version(mc)
        vid = ml.get_installed_version(mc, lv)
        if not (SHARED / "versions" / vid).exists():
            status(f"{ml.get_name()} {lv} 설치 중")
            vid = ml.install(mc, str(SHARED), loader_version=lv, callback=cb, java=java)
        inst["loader_version"] = lv
        _write(inst)

    if loader != "vanilla":
        try:
            ensure_builtin(iid, status)
        except Exception:
            if _read(iid).get("renderer") == "vulkan":
                raise             # Vulkan 을 골랐는데 못 쓰는 상태로 조용히 실행하면 안 됨
            # OpenGL 쪽 모드 일부 실패는 게임 실행을 막지 않음
    if not inst.get("options_done"):
        write_fast_options(iid)
        inst = _read(iid)
        inst["options_done"] = True
    else:
        inst = _read(iid)
    inst["ready"] = True
    _write(inst)
    return vid, java


def build_command(iid, vid, java, auth, default_ram):
    inst = _read(iid)
    ram = int(inst.get("ram_gb") or default_ram or auto_ram_gb())
    jvm = [f"-Xmx{ram}G", f"-Xms{min(ram, 4)}G"]
    if inst.get("opt_jvm", True):
        jvm += OPT_JVM
    jvm += shlex.split(inst.get("jvm_args") or "")
    opts = {
        "username": auth["username"], "uuid": auth["uuid"], "token": auth["token"],
        "executablePath": java, "jvmArguments": jvm,
        "gameDirectory": str(_gdir(iid)),
        "launcherName": "PastelLauncher", "launcherVersion": "1.0",
    }
    return mll.command.get_minecraft_command(vid, str(SHARED), opts)


def run_game(iid, cmd):
    inst = _read(iid)
    inst["last_played"] = time.time()
    _write(inst)
    # CREATE_NO_WINDOW | ABOVE_NORMAL_PRIORITY_CLASS (게임이 다른 프로그램보다 CPU를 우선 사용)
    flags = (0x08000000 | 0x00008000) if os.name == "nt" else 0
    with open(_idir(iid) / "latest.log", "w", encoding="utf-8") as log:
        proc = subprocess.Popen(cmd, cwd=_gdir(iid), stdout=log, stderr=subprocess.STDOUT, creationflags=flags)
        return proc.wait()


def open_dir(iid):
    d = _gdir(iid)
    d.mkdir(parents=True, exist_ok=True)
    if os.name == "nt":
        os.startfile(d)  # type: ignore[attr-defined]
    else:
        subprocess.Popen(["xdg-open", str(d)])


# ---------- 계정 ----------
def offline_uuid(name):
    return str(uuid.UUID(bytes=hashlib.md5(f"OfflinePlayer:{name}".encode()).digest(), version=3))


# 이 런처에 기본으로 내장된 Azure 앱(클라이언트) ID. 공개되어도 되는 식별자이며 비밀 값이 아닙니다.
DEFAULT_CLIENT_ID = "680f289f-4a0d-4102-9983-8fb9b634c6df"


def bundled_client_id():
    """프로그램 폴더의 client_id.txt (설치 프로그램에 함께 들어감)에 앱 ID를 적어 두면 사용자가 입력할 필요가 없습니다."""
    import sys
    for base in (Path(getattr(sys, "_MEIPASS", "")), Path(__file__).parent):
        f = base / "client_id.txt"
        if f.is_file():
            for line in f.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if line and not line.startswith("#"):
                    return line
    return DEFAULT_CLIENT_ID


def ms_begin(client_id):
    return mll.microsoft_account.get_secure_login_data(client_id, REDIRECT_URI)


def ms_finish(client_id, pasted_url, state, verifier):
    code = mll.microsoft_account.parse_auth_code_url(pasted_url, state)
    return mll.microsoft_account.complete_login(client_id, None, REDIRECT_URI, code, verifier)


def ms_refresh(client_id, refresh_token):
    return mll.microsoft_account.complete_refresh(client_id, None, REDIRECT_URI, refresh_token)
