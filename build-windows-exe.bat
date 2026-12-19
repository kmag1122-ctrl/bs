@echo off
title BS-Boost - 1-Click Windows .exe Installer Builder
cd /d "%~dp0"

echo.
echo ==========================================================
echo   BS-Boost Windows Installer Builder (BS-Boost-Setup.exe)
echo ==========================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js 20+ is required. Download from https://nodejs.org
    pause
    exit /b 1
)

echo [1/4] Installing project dependencies...
call npm install
if errorlevel 1 goto :fail

echo [2/4] Installing Electron packager...
call npm install -D electron electron-builder
if errorlevel 1 goto :fail

echo [3/4] Building web UI and companion server bundle...
call npm run build
if errorlevel 1 goto :fail
call npx esbuild server.ts --bundle --platform=node --format=cjs --external:vite --outfile=dist-server.cjs
if errorlevel 1 goto :fail

echo [4/4] Packaging BS-Boost-Setup.exe installer...
call npx electron-builder --win nsis --config electron-builder.json --publish never
if errorlevel 1 goto :fail

echo.
echo [SUCCESS] Your installer is ready inside the "release" folder!
explorer "%~dp0release"
pause
exit /b 0

:fail
echo.
echo [ERROR] Build failed. Check the messages above and try again.
pause
exit /b 1
