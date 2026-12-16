# Pastel Launcher 1.0

A lightweight Minecraft Java Edition launcher combining Prism-style instance management with a Feather-inspired main interface.

**Pastel Launcher** is an independently developed Minecraft launcher focused on performance, customization, and ease of use.

---

## Features

- Clean pastel-themed user interface.
- Minecraft instance management.
- Support for Vanilla, Fabric, Forge, NeoForge, and Quilt.
- Mod installation and management.
- Modrinth integration with automatic dependency installation.
- Built-in FPS optimization mods.
- Custom panorama backgrounds.
- Microsoft account authentication support (requires an approved Application ID).
- Offline mode support.
- Automatic Minecraft, Java, and mod loader installation.

## Requirements

- Windows 10 / 11
- WebView2 Runtime
- Internet connection for initial installation and downloads.

Python 3.10+ is required for manual development execution.

## Installation

### Option 1: Installer (Recommended)

1. Download `PastelLauncher-Setup.exe`.
2. Run the installer.
3. Follow the installation instructions.
4. Launch Pastel Launcher from your desktop or Start Menu.

Python does not need to be installed when using the packaged installer.

### Option 2: Run from Source

Install dependencies:

```bash
pip install -r requirements.txt
```

Run the launcher:

```bash
python app.py
```

Alternatively, run `run.bat` on Windows.

## Building

To build the Windows executable:

```bat
build.bat
```

The executable will be generated at:

```text
dist/PastelLauncher.exe
```

To create a Windows installer:

```bat
make_installer.bat
```

The installer will be generated at:

```text
installer_output/PastelLauncher-Setup.exe
```

## Instance Management

Pastel Launcher supports multiple independent Minecraft instances.

Each instance can have its own:

- Minecraft version
- Mod loader and loader version
- Installed mods
- Memory allocation
- JVM arguments
- Game configuration

Supported mod loaders:

- Vanilla
- Fabric
- Forge
- NeoForge
- Quilt

Additional features:

- Create, edit, duplicate, and delete instances.
- Install JAR mods manually.
- Enable, disable, and remove mods.
- Search and install mods through Modrinth.
- Automatically install required mod dependencies.

## Performance Optimization

Pastel Launcher includes built-in performance optimizations.

Depending on the selected mod loader and Minecraft version, compatible optimization mods may include:

- Sodium
- Lithium
- FerriteCore
- EntityCulling
- ImmediatelyFast
- ModernFix
- Krypton
- Sodium Extra
- Embeddium

Additional optimizations:

- JVM garbage collector tuning.
- Automatic memory configuration.
- Game process priority optimization.
- Optional launcher minimization while Minecraft is running.
- Optional background rendering suspension.
- Experimental Vulkan renderer support through VulkanMod.

Some optimization features are version- and mod-loader-dependent.

## Microsoft Account Authentication

Microsoft account authentication is supported.

However, authentication requires:

1. A Microsoft Entra application registration.
2. A valid Application (Client) ID.
3. The appropriate Microsoft authentication configuration.
4. Minecraft API access approval where required.

Newly registered applications may require additional approval from Mojang/Microsoft before accessing Minecraft Services APIs.

Official application review:

https://aka.ms/mce-reviewappid

Microsoft authentication does not bypass Minecraft ownership verification. Users must own Minecraft Java Edition to access authenticated Minecraft services.

Offline mode is also available, but it does not provide authenticated multiplayer access.

## Storage Location

Pastel Launcher stores its data in:

```text
%APPDATA%\PastelLauncher\
```

Directory structure:

```text
PastelLauncher/
├── shared/
│   ├── libraries/
│   ├── assets/
│   └── java/
│
└── instances/
    └── InstanceName/
        └── minecraft/
            ├── mods/
            ├── saves/
            └── config/
```

Minecraft files and libraries are shared between instances to reduce duplicate downloads.

## Customization

Pastel Launcher supports interface customization.

| Component | File |
|---|---|
| Main logo | `ui/assets/logo.svg` |
| Main interface | `ui/app.js` |
| UI styling | `ui/style.css` |
| Panorama background | `ui/assets/panorama.jpg` |
| Panorama settings | `ui/pano.js` |

Panorama rotation speed, direction, and field of view can be adjusted through the `CFG` configuration in `ui/pano.js`.

## Development Preview

The development preview is available through:

```text
dev/preview_mock.js
```

This preview uses a mock backend and is intended for interface testing only.

## Important Notes

- Pastel Launcher is an independent community project.
- It is not affiliated with, endorsed by, or officially associated with Mojang Studios or Microsoft.
- Minecraft is a trademark of Mojang Studios.
- Minecraft game files are not included in the launcher distribution.
- Users are responsible for respecting the licenses of third-party mods and libraries.
- Mods such as Aurora are not bundled with the launcher unless their licenses explicitly permit redistribution.
- Microsoft authentication and Minecraft API access are subject to Microsoft's and Mojang's requirements.

## License

A license file should be added to this repository to define the terms under which the source code may be used, modified, and redistributed.

---

**Pastel Launcher 1.0**

An independent Minecraft Java Edition launcher project.
