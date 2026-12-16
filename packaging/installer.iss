; Pastel Launcher - Inno Setup 스크립트 (make_installer.bat 이 호출합니다)
#define AppName "Pastel Launcher"
#define AppVer "1.0"

[Setup]
AppId={{B7A3C9E2-5D41-4F0B-9E8A-0A57E1000001}
AppName={#AppName}
AppVersion={#AppVer}
AppPublisher=Pastel
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
SetupIconFile=pastel.ico
UninstallDisplayIcon={app}\PastelLauncher.exe
OutputDir=..\installer_output
OutputBaseFilename=PastelLauncher-Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
DisableProgramGroupPage=yes
CloseApplications=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "바탕화면에 바로가기 만들기 (Create a desktop shortcut)"; GroupDescription: "추가 작업:"; Flags: checkedonce

[Files]
Source: "..\dist\PastelLauncher\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\PastelLauncher.exe"; IconFilename: "{app}\PastelLauncher.exe"; Tasks: desktopicon
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\PastelLauncher.exe"

[Run]
Filename: "{app}\PastelLauncher.exe"; Description: "Pastel Launcher 실행"; Flags: nowait postinstall skipifsilent
