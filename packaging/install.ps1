# Pastel Launcher - no-Python-needed installer (runs in Windows PowerShell)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$src    = Split-Path -Parent $PSScriptRoot
$dest   = Join-Path $env:LOCALAPPDATA "Programs\PastelLauncher"
$pyDir  = Join-Path $dest "python"
$pyVer  = "3.12.10"
$pyExe  = Join-Path $pyDir "python.exe"
$pywExe = Join-Path $pyDir "pythonw.exe"

try {
    Write-Host ""
    Write-Host "=== Pastel Launcher setup ===" -ForegroundColor Magenta
    Write-Host "Install folder: $dest"
    New-Item -ItemType Directory -Force -Path $dest | Out-Null

    Write-Host "[1/4] Copying program files..."
    foreach ($f in "app.py", "core.py", "requirements-run.txt", "client_id.txt") {
        Copy-Item (Join-Path $src $f) $dest -Force
    }
    if (Test-Path (Join-Path $dest "ui")) { Remove-Item (Join-Path $dest "ui") -Recurse -Force }
    Copy-Item (Join-Path $src "ui") $dest -Recurse -Force
    Copy-Item (Join-Path $src "packaging\pastel.ico") $dest -Force

    if (-not (Test-Path $pyExe)) {
        Write-Host "[2/4] Downloading a private copy of Python $pyVer (about 11 MB)..."
        $zip = Join-Path $env:TEMP "pastel-python-embed.zip"
        Invoke-WebRequest "https://www.python.org/ftp/python/$pyVer/python-$pyVer-embed-amd64.zip" -OutFile $zip
        Expand-Archive $zip -DestinationPath $pyDir -Force
        Remove-Item $zip -Force

        $pth = Get-ChildItem $pyDir -Filter "python*._pth" | Select-Object -First 1
        $lines = @(Get-Content $pth.FullName)
        $lines = $lines | ForEach-Object { $_ -replace '^#\s*import site', 'import site' }
        $lines += ".."
        Set-Content $pth.FullName $lines -Encoding ASCII

        Write-Host "      Installing pip..."
        $gp = Join-Path $env:TEMP "get-pip.py"
        Invoke-WebRequest "https://bootstrap.pypa.io/get-pip.py" -OutFile $gp
        & $pyExe $gp --no-warn-script-location
        if ($LASTEXITCODE -ne 0) { throw "pip setup failed" }
        Remove-Item $gp -Force
    } else {
        Write-Host "[2/4] Python already present - skipping download."
    }

    Write-Host "[3/4] Installing packages (this takes a minute)..."
    & $pyExe -m pip install --no-warn-script-location setuptools wheel
    if ($LASTEXITCODE -ne 0) { throw "build tools install failed" }
    & $pyExe -m pip install --no-warn-script-location --no-build-isolation --upgrade -r (Join-Path $dest "requirements-run.txt")
    if ($LASTEXITCODE -ne 0) { throw "package install failed" }

    Write-Host "[4/4] Creating shortcuts..."
    $ws = New-Object -ComObject WScript.Shell
    $targets = @(
        [Environment]::GetFolderPath("Desktop"),
        (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs")
    )
    foreach ($dir in $targets) {
        $lnk = $ws.CreateShortcut((Join-Path $dir "Pastel Launcher.lnk"))
        $lnk.TargetPath = $pywExe
        $lnk.Arguments = "app.py"
        $lnk.WorkingDirectory = $dest
        $lnk.IconLocation = (Join-Path $dest "pastel.ico")
        $lnk.Description = "Pastel Launcher"
        $lnk.Save()
    }
    Copy-Item (Join-Path $src "packaging\uninstall.ps1") $dest -Force

    Write-Host ""
    Write-Host "DONE! Double-click 'Pastel Launcher' on your desktop." -ForegroundColor Green
    Start-Process $pywExe -ArgumentList "app.py" -WorkingDirectory $dest
}
catch {
    Write-Host ""
    Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Check your internet connection and run this again."
    exit 1
}
