# Pastel Launcher uninstaller (keeps your game data in %APPDATA%\PastelLauncher)
$dest = Join-Path $env:LOCALAPPDATA "Programs\PastelLauncher"
Get-Process pythonw -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$dest*" } | Stop-Process -Force
foreach ($dir in @([Environment]::GetFolderPath("Desktop"), (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"))) {
    Remove-Item (Join-Path $dir "Pastel Launcher.lnk") -Force -ErrorAction SilentlyContinue
}
Set-Location $env:TEMP
Remove-Item $dest -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "Pastel Launcher was removed. Game data in %APPDATA%\PastelLauncher was kept (delete it yourself if you want)."
