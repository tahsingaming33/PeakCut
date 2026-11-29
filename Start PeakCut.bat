@echo off
rem Double-click to start PeakCut and open it in your browser. Close this window (or press Ctrl+C) to stop it.
cd /d "%~dp0"
title PeakCut

if not exist ".venv\Scripts\python.exe" (
  echo.
  echo   PeakCut is not installed in this folder yet. See WINDOWS-SETUP.md.
  echo.
  pause
  exit /b 1
)

powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if %errorlevel%==0 (
  echo.
  echo   PeakCut is already running. Opening it...
  echo.
  start "" "http://127.0.0.1:8765"
  exit /b 0
)

start "" /min powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 5; Start-Process 'http://127.0.0.1:8765'"
".venv\Scripts\python.exe" -W ignore::DeprecationWarning -m studio.server
pause
