@echo off
REM ============================================================
REM  OVERSEER (Tauri app) - double-click launcher
REM  First run compiles the Rust backend (~3 min, one time).
REM  Later runs open in seconds.
REM ============================================================
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
    echo.
    echo   Node.js / npm not found on PATH.
    echo   Install Node 18+ from https://nodejs.org then run this again.
    echo.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo   First-time setup: installing dependencies...
    call npm install
)

echo   Launching OVERSEER  (first build takes a few minutes)...
call npm run tauri dev
endlocal
