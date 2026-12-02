$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$ServerDir = Join-Path $RootDir "server"
$EmbedDir = Join-Path $ServerDir "embedded_assets"
$ReleaseDir = Join-Path $RootDir "release"

Write-Host "[1/4] Building TypeScript bundle..." -ForegroundColor Cyan
Push-Location (Join-Path $RootDir "client-ts")
npm run build
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host "[2/4] Updating EXE icon & COFF resource..." -ForegroundColor Cyan
Push-Location $RootDir
python python\build_exe_icon.py
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

Write-Host "[3/4] Building standard GUI schatetsu.exe (no CMD console)..." -ForegroundColor Cyan
Set-Location $ServerDir
go build -ldflags="-H windowsgui -s -w" -o ..\schatetsu.exe .
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

Write-Host "[4/4] Building single-file portable GUI release\Schatetsu_Portable.exe..." -ForegroundColor Cyan
try {
    if (Test-Path $EmbedDir) { Remove-Item -Recurse -Force $EmbedDir }
    New-Item -ItemType Directory -Force (Join-Path $EmbedDir "web") | Out-Null
    New-Item -ItemType Directory -Force (Join-Path $EmbedDir "data") | Out-Null
    New-Item -ItemType Directory -Force $ReleaseDir | Out-Null

    Copy-Item -Recurse -Force (Join-Path $RootDir "web\*") (Join-Path $EmbedDir "web")
    Copy-Item -Recurse -Force (Join-Path $RootDir "data\*") (Join-Path $EmbedDir "data")

    go build -tags portable -ldflags="-H windowsgui -s -w" -o (Join-Path $ReleaseDir "Schatetsu_Portable.exe") .
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
finally {
    if (Test-Path $EmbedDir) { Remove-Item -Recurse -Force $EmbedDir }
    Pop-Location
}

$exeInfo = Get-Item (Join-Path $ReleaseDir "Schatetsu_Portable.exe")
Write-Host ("READY: " + $exeInfo.FullName + " (" + [math]::Round($exeInfo.Length / 1MB, 2) + " MB)") -ForegroundColor Green
