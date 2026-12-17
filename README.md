<div align="center">

# Pastel Launcher

**A lightweight Minecraft Java Edition launcher with Prism-style instance management and a Feather-inspired main menu.**

Windows 10 / 11 &nbsp;·&nbsp; Vanilla · Fabric · Forge · NeoForge · Quilt &nbsp;·&nbsp; Built-in FPS optimizations

</div>

---

## Features

- **Pastel interface** with a slowly rotating 360° Minecraft panorama background
- **Instances**: create, edit, duplicate and delete independent game setups, each with its own Minecraft version, loader, mods, memory and JVM arguments
- **Mod loaders**: Vanilla, Fabric, Forge, NeoForge and Quilt
- **Mods**: add `.jar` files, enable / disable / remove them, or search and install from [Modrinth](https://modrinth.com) (required dependencies are installed automatically)
- **Built-in FPS optimizations** that are always applied (see [Performance](#performance))
- **Microsoft sign-in** and offline mode
- **Automatic setup** of Minecraft, Java and the mod loader
- Custom window controls, resizable window, and **F11** fullscreen

## Installation

| Option | Best for | Steps |
|---|---|---|
| **Installer** (recommended) | Everyone | Download `PastelLauncher-Setup.exe`, run it, then start **Pastel Launcher** from the desktop or Start menu. No Python needed. |
| **Script install** | No installer available | Run `Install_Pastel_Launcher.bat`. It downloads a private copy of Python, installs the dependencies and creates the shortcuts. Remove it with `Uninstall_Pastel_Launcher.bat`. |
| **From source** | Development | `pip install -r requirements.txt`, then `python app.py` (or double-click `run.bat`). Python 3.10+ is required. |

**Requirements:** Windows 10 / 11, the WebView2 Runtime (included with current Windows), and an internet connection for downloads.

## Building

```bat
build.bat            :: program folder  ->  dist\PastelLauncher\PastelLauncher.exe
make_installer.bat   :: installer       ->  installer_output\PastelLauncher-Setup.exe
```

`make_installer.bat` needs Python and uses [Inno Setup](https://jrsoftware.org/isinfo.php) (installed through `winget` if missing).
Without a local Python, the **Build Windows installer** GitHub Actions workflow in `.github/workflows` builds the installer on a Windows runner.

## Microsoft sign-in

The launcher signs in with the standard Microsoft → Xbox → Minecraft services flow and verifies that the account owns Minecraft: Java Edition.

- A sign-in window opens and closes automatically; nothing has to be copied or pasted.
- The Application (Client) ID is read from `client_id.txt`, with a built-in default in `core.py`, so users do not enter one.
- **Minecraft API approval is required.** A newly registered Azure app must be approved by Mojang/Microsoft first: <https://aka.ms/mce-reviewappid>. Until then, sign-in ends with an *Invalid app registration* message.
- Setting up your own app, step by step: [`MS_LOGIN_GUIDE.md`](MS_LOGIN_GUIDE.md).

**Offline mode** is also available. It does not provide authenticated multiplayer.

## Performance

Optimization mods are installed per instance and kept up to date automatically (checked at most once a day, verified with SHA-512, cached in `modcache` so they can be restored offline).
They cannot be disabled or removed from the mod list. Mods without a build for the chosen Minecraft version are skipped.

| Loader | Built-in mods |
|---|---|
| Fabric | Fabric API, Sodium, Lithium, FerriteCore, EntityCulling, ImmediatelyFast, ModernFix, Krypton, Sodium Extra |
| Quilt | Sodium, Lithium, FerriteCore, EntityCulling, ImmediatelyFast, ModernFix, Krypton, Sodium Extra |
| NeoForge | Sodium (or Embeddium), FerriteCore, EntityCulling, ImmediatelyFast, ModernFix |
| Forge | Embeddium, FerriteCore, EntityCulling, ImmediatelyFast, ModernFix |
| Vanilla | No mods (JVM and process optimizations only) |

**Renderer (Fabric):** choose *OpenGL* (default, Sodium family) or the *experimental Vulkan* renderer (VulkanMod, with Lithium, FerriteCore, ModernFix and Krypton). They cannot be combined, so switching replaces the mod set on the next launch.

**Also included**

- G1GC tuned JVM flags and automatic memory sizing for the PC's RAM
- Higher game process priority on Windows
- New instances start with VSync off and an uncapped frame rate
- Optional launcher minimization while the game runs; background rendering is paused automatically

The launcher never throttles the frame rate or lowers the render distance on its own.

## Data location

Everything is stored in `%APPDATA%\PastelLauncher`. Game files and libraries are shared between instances to avoid duplicate downloads.

```text
PastelLauncher/
├── shared/                  Minecraft versions, libraries, assets, Java runtimes
│   ├── versions/
│   ├── libraries/
│   ├── assets/
│   └── runtime/
├── modcache/                cached built-in optimization mods
└── instances/
    └── <name>-<id>/
        ├── instance.json
        └── minecraft/
            ├── mods/
            ├── saves/
            └── config/
```

## Customization

| What | File |
|---|---|
| Logo | `ui/assets/logo.png` |
| Interface logic and menu | `ui/app.js` |
| Styling | `ui/style.css` |
| Panorama image | `ui/assets/panorama.jpg` |
| Panorama speed, direction, field of view | `CFG` in `ui/pano.js` |

To change the panorama, run `dev/panogen/make_panorama_js.py` with a seamless 360° cylindrical image. It updates both `ui/assets/panorama.jpg` and `ui/panorama.js` (the file the launcher actually loads).

## Development

`dev/preview_mock.js` is a mock backend for testing the interface in a normal browser. It is for UI work only and is not part of the app.

## Notes

- Pastel Launcher is an independent community project. It is not affiliated with, endorsed by, or officially associated with Mojang Studios or Microsoft. Minecraft is a trademark of Mojang Studios.
- Minecraft game files are not included. They are downloaded from Mojang's servers.
- Optimization mods are downloaded from Modrinth when needed, not bundled. Respect the licenses of third-party mods and libraries; mods such as Aurora are not bundled unless their license allows redistribution.
- Online servers may restrict client-side mods. Follow each server's rules.

## License

No license has been added yet, so all rights are reserved by the author.
