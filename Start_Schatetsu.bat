@echo off
setlocal
cd /d "%~dp0"
title Schatetsu — Polyglot Mecha Arena

if exist "%~dp0schatetsu.exe" (
  start "" "%~dp0schatetsu.exe" -root "%~dp0" -addr :3001
  goto :eof
)

where pythonw >nul 2>&1
if %errorlevel%==0 (
  start "" pythonw "%~dp0schatetsu.py"
  goto :eof
)

where python >nul 2>&1
if %errorlevel%==0 (
  python "%~dp0schatetsu.py"
  goto :eof
)

echo [ERROR] schatetsu.exe dan Python tidak ditemukan.
pause
