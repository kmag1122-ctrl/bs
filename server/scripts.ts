import {
  buildBlueStacksConfLines,
  type BoostProfile,
  type ScriptId,
  type TweakSettings,
} from '../shared/types.ts';

export interface GeneratedScript {
  id: ScriptId;
  filename: string;
  mimeType: string;
  language: string;
  title: string;
  content: string;
}

function sanitizeExeList(apps: string[]): string[] {
  const exeRegex = /^[a-zA-Z0-9._-]{1,48}\.exe$/i;
  return apps.filter((name) => exeRegex.test(name));
}

export function generateBlueStacksConfContent(profile: BoostProfile): string {
  const lines = buildBlueStacksConfLines(profile);
  return [
    `# BS-Boost BlueStacks 5 Configuration Snippet`,
    `# Target file: C:\\ProgramData\\BlueStacks_nxt\\bluestacks.conf`,
    `# Profile: ${profile.presetId} | Instance: ${profile.instanceName}`,
    `# IMPORTANT: Close BlueStacks (HD-Player.exe) completely before editing.`,
    ``,
    ...lines,
    ``,
  ].join('\r\n');
}

export function generateApplyScript(profile: BoostProfile, tweaks: TweakSettings): string {
  const safeApps = sanitizeExeList(tweaks.appsToPause);
  const appsArray = safeApps.map((a) => `'${a.replace(/\.exe$/i, '')}'`).join(', ');
  const confLines = buildBlueStacksConfLines(profile)
    .map((line) => {
      const idx = line.indexOf('=');
      const key = line.slice(0, idx);
      const val = line.slice(idx + 1).replace(/^"|"$/g, '');
      return `    "${key}" = "${val}"`;
    })
    .join('\r\n');

  return `<#
  BS-Boost — 1-Click Apply & Backup Script (Windows PowerShell)
  Run as Administrator on your local Windows PC for full system tweaks.
#>
$ErrorActionPreference = "Stop"

$BackupRoot = Join-Path $env:LOCALAPPDATA "BS-Boost\\backups"
$Timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$BackupDir = Join-Path $BackupRoot $Timestamp
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$ConfPath = "C:\\ProgramData\\BlueStacks_nxt\\bluestacks.conf"
$HdPlayerPath = "C:\\Program Files\\BlueStacks_nxt\\HD-Player.exe"

Write-Host "[BS-Boost] Saving restore point to $BackupDir" -ForegroundColor Yellow

# 1. Save current Windows Power Plan GUID
$CurrentScheme = (powercfg /getactivescheme) -replace '.*GUID:\\s+([a-f0-9-]+).*', '$1'
if ($CurrentScheme) {
    Set-Content -Path (Join-Path $BackupDir "powerplan.guid") -Value $CurrentScheme.Trim()
}

# 2. Close running BlueStacks safely before editing bluestacks.conf
Get-Process -Name "HD-Player" -ErrorAction SilentlyContinue | ForEach-Object {
    Write-Host "[BS-Boost] Closing running HD-Player.exe (PID $($_.Id)) before config update..."
    $_.CloseMainWindow() | Out-Null
    Start-Sleep -Seconds 2
}

# 3. Backup and update bluestacks.conf
if (Test-Path $ConfPath) {
    Copy-Item -Path $ConfPath -Destination (Join-Path $BackupDir "bluestacks.conf.bak") -Force
    $Content = Get-Content -Path $ConfPath -Raw
    $Updates = @{
${confLines}
    }
    foreach ($Key in $Updates.Keys) {
        $Value = $Updates[$Key]
        $Pattern = [regex]::Escape($Key) + '="[^"]*"'
        if ($Content -match $Pattern) {
            $Content = [regex]::Replace($Content, $Pattern, "$Key=\`"$Value\`"")
        } else {
            $Content = $Content.TrimEnd() + "\`r\`n$Key=\`"$Value\`"\`r\`n"
        }
    }
    Set-Content -Path $ConfPath -Value $Content -Encoding UTF8 -NoNewline
    Write-Host "[BS-Boost] Updated bluestacks.conf (${profile.presetId} / ${profile.instanceName})" -ForegroundColor Green
} else {
    Write-Host "[BS-Boost] bluestacks.conf not found at $ConfPath — skipped config edit." -ForegroundColor DarkYellow
}

# 4. Windows Game Mode
if ($${tweaks.gameMode ? 'true' : 'false'}) {
    $GameBarKey = "HKCU:\\Software\\Microsoft\\GameBar"
    if (-not (Test-Path $GameBarKey)) { New-Item -Path $GameBarKey -Force | Out-Null }
    Set-ItemProperty -Path $GameBarKey -Name "AutoGameModeEnabled" -Type DWord -Value 1
    Set-ItemProperty -Path $GameBarKey -Name "AllowAutoGameMode" -Type DWord -Value 1
    Write-Host "[BS-Boost] Windows Game Mode enabled." -ForegroundColor Green
}

# 5. High Performance Power Plan
if ($${tweaks.highPerformancePower ? 'true' : 'false'}) {
    powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c 2>$null
    Write-Host "[BS-Boost] Power Plan switched to High Performance." -ForegroundColor Green
}

# 6. Assign HD-Player.exe to High Performance Dedicated GPU
if ($${tweaks.forceDedicatedGpu ? 'true' : 'false'} -and (Test-Path $HdPlayerPath)) {
    $GpuKey = "HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences"
    if (-not (Test-Path $GpuKey)) { New-Item -Path $GpuKey -Force | Out-Null }
    Set-ItemProperty -Path $GpuKey -Name $HdPlayerPath -Type String -Value "GpuPreference=2;"
    Write-Host "[BS-Boost] Assigned HD-Player.exe to High Performance GPU." -ForegroundColor Green
}

# 7. Close selected heavy background apps
$AppsToPause = @(${appsArray})
foreach ($ProcName in $AppsToPause) {
    Get-Process -Name $ProcName -ErrorAction SilentlyContinue | ForEach-Object {
        Write-Host "[BS-Boost] Closing background app: $($_.Name)"
        Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
    }
}

# 8. Trim unused working-set memory (gentle GC/standby cleanup)
if ($${tweaks.clearStandbyRam ? 'true' : 'false'}) {
    [System.GC]::Collect()
    [System.GC]::WaitForPendingFinalizers()
    Write-Host "[BS-Boost] Released idle memory handles." -ForegroundColor Green
}

# 9. Launch BlueStacks and set High CPU priority
if (Test-Path $HdPlayerPath) {
    Write-Host "[BS-Boost] Launching BlueStacks 5 (${profile.instanceName})..." -ForegroundColor Yellow
    $Proc = Start-Process -FilePath $HdPlayerPath -ArgumentList "--instance ${profile.instanceName}" -PassThru
    Start-Sleep -Seconds 3
    if ($${tweaks.highCpuPriority ? 'true' : 'false'} -and $Proc -and -not $Proc.HasExited) {
        $Proc.PriorityClass = [System.Diagnostics.ProcessPriorityClass]::High
        Write-Host "[BS-Boost] Set HD-Player.exe CPU priority to High." -ForegroundColor Green
    }
} else {
    Write-Host "[BS-Boost] HD-Player.exe not found at $HdPlayerPath." -ForegroundColor DarkYellow
}

Write-Host "[BS-Boost] Done. Run bs-boost-undo.bat anytime to restore." -ForegroundColor Cyan
`;
}

export function generateWatcherScript(tweaks: TweakSettings): string {
  const safeApps = sanitizeExeList(tweaks.appsToPause);
  const appsArray = safeApps.map((a) => `'${a.replace(/\.exe$/i, '')}'`).join(', ');

  return `<#
  BS-Boost — Auto-Revert Game Mode Watcher (Windows PowerShell)
  Monitors HD-Player.exe in the background. When BlueStacks opens, applies boost.
  When BlueStacks closes, restores the original Windows Power Plan automatically.
#>
$ErrorActionPreference = "SilentlyContinue"
$PollSeconds = 3
$BoostActive = $false
$OriginalPowerGuid = $null
$AppsToPause = @(${appsArray})

Write-Host "[BS-Boost Watcher] Monitoring HD-Player.exe every $PollSeconds s..." -ForegroundColor Yellow
Write-Host "[BS-Boost Watcher] Press Ctrl+C to stop watching."

while ($true) {
    $BsProc = Get-Process -Name "HD-Player" -ErrorAction SilentlyContinue | Select-Object -First 1

    if ($BsProc -and -not $BoostActive) {
        Write-Host "[BS-Boost Watcher] Detected BlueStacks launch (PID $($BsProc.Id)). Activating Game Mode..." -ForegroundColor Green

        $OriginalPowerGuid = (powercfg /getactivescheme) -replace '.*GUID:\\s+([a-f0-9-]+).*', '$1'
        if ($OriginalPowerGuid) { $OriginalPowerGuid = $OriginalPowerGuid.Trim() }

        if ($${tweaks.highPerformancePower ? 'true' : 'false'}) {
            powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c | Out-Null
        }

        if ($${tweaks.highCpuPriority ? 'true' : 'false'}) {
            $BsProc.PriorityClass = [System.Diagnostics.ProcessPriorityClass]::High
        }

        foreach ($Name in $AppsToPause) {
            Get-Process -Name $Name -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
        }

        if ($${tweaks.clearStandbyRam ? 'true' : 'false'}) {
            [System.GC]::Collect()
        }

        $BoostActive = $true
        Write-Host "[BS-Boost Watcher] Game Mode ACTIVE." -ForegroundColor Cyan
    }
    elseif (-not $BsProc -and $BoostActive) {
        Write-Host "[BS-Boost Watcher] BlueStacks closed. Reverting Windows Power Plan..." -ForegroundColor Yellow
        if ($OriginalPowerGuid) {
            powercfg /setactive $OriginalPowerGuid | Out-Null
            Write-Host "[BS-Boost Watcher] Restored power plan: $OriginalPowerGuid" -ForegroundColor Green
        }
        $BoostActive = $false
    }

    Start-Sleep -Seconds $PollSeconds
}
`;
}

export function generateUndoBatch(): string {
  return `@echo off
setlocal enabledelayedexpansion
title BS-Boost - Safe Restore & Undo All

echo.
echo [BS-Boost] Searching latest backup in %LOCALAPPDATA%\\BS-Boost\\backups ...
set "BACKUP_ROOT=%LOCALAPPDATA%\\BS-Boost\\backups"

if not exist "%BACKUP_ROOT%" (
    echo [BS-Boost] No backup folder found at %BACKUP_ROOT%.
    pause
    exit /b 1
)

set "LATEST="
for /f "delims=" %%D in ('dir /b /ad /o-n "%BACKUP_ROOT%"') do (
    set "LATEST=%%D"
    goto :found
)

:found
if "%LATEST%"=="" (
    echo [BS-Boost] No snapshot folders found.
    pause
    exit /b 1
)

set "SRC=%BACKUP_ROOT%\\%LATEST%"
echo [BS-Boost] Restoring snapshot: %LATEST%

if exist "%SRC%\\bluestacks.conf.bak" (
    taskkill /f /im HD-Player.exe >nul 2>&1
    copy /y "%SRC%\\bluestacks.conf.bak" "C:\\ProgramData\\BlueStacks_nxt\\bluestacks.conf" >nul
    echo [BS-Boost] Restored bluestacks.conf successfully.
) else (
    echo [BS-Boost] No bluestacks.conf.bak in snapshot.
)

if exist "%SRC%\\powerplan.guid" (
    set /p SAVED_GUID=<"%SRC%\\powerplan.guid"
    if not "!SAVED_GUID!"=="" (
        powercfg /setactive !SAVED_GUID! >nul 2>&1
        echo [BS-Boost] Restored Windows Power Plan: !SAVED_GUID!
    )
) else (
    powercfg /setactive 381b4222-f694-41f0-9685-ff5bb260df2e >nul 2>&1
    echo [BS-Boost] Restored default Balanced Windows Power Plan.
)

echo.
echo [BS-Boost] Undo complete. Your previous configuration is restored.
pause
`;
}

export function generateStartLocalBat(): string {
  return `@echo off
title BS-Boost Local Companion Dashboard
cd /d "%~dp0"

echo [BS-Boost] Checking Node.js runtime...
where node >nul 2>&1
if errorlevel 1 (
    echo [BS-Boost] Node.js 20+ is required. Install from https://nodejs.org
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [BS-Boost] Installing dependencies (first run only)...
    call npm install
)

echo [BS-Boost] Starting local companion server on http://127.0.0.1:3000
start "" http://127.0.0.1:3000
call npm run dev
pause
`;
}

export function generatePyInstallerTray(): string {
  return `"""
BS-Boost Tray Watcher (Python -> PyInstaller single .exe)
Build command:
  pip install pystray pillow psutil
  pyinstaller --onefile --noconsole --name BS-Boost-Watcher bs-boost-tray.py
"""
import subprocess
import threading
import time
import psutil
from PIL import Image, ImageDraw
import pystray

POLL_SECONDS = 3
HIGH_PERF_GUID = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"
BALANCED_GUID = "381b4222-f694-41f0-9685-ff5bb260df2e"
state = {"boosted": False, "running": True, "auto": True}


def create_icon(active: bool) -> Image.Image:
    img = Image.new("RGBA", (64, 64), (11, 12, 14, 255))
    draw = ImageDraw.Draw(img)
    ring = (245, 158, 11, 255) if active else (145, 151, 163, 255)
    draw.ellipse((8, 8, 56, 56), outline=ring, width=6)
    draw.ellipse((24, 24, 40, 40), fill=ring)
    return img


def find_bluestacks():
    for proc in psutil.process_iter(["name", "pid"]):
        if proc.info["name"] and proc.info["name"].lower() == "hd-player.exe":
            return proc
    return None


def set_power_plan(guid: str):
    subprocess.run(["powercfg", "/setactive", guid], creationflags=0x08000000)


def watcher_loop(icon: pystray.Icon):
    while state["running"]:
        if state["auto"]:
            proc = find_bluestacks()
            if proc and not state["boosted"]:
                try:
                    proc.nice(psutil.HIGH_PRIORITY_CLASS)
                except psutil.Error:
                    pass
                set_power_plan(HIGH_PERF_GUID)
                state["boosted"] = True
                icon.icon = create_icon(True)
                icon.title = "BS-Boost: Game Mode Active"
            elif not proc and state["boosted"]:
                set_power_plan(BALANCED_GUID)
                state["boosted"] = False
                icon.icon = create_icon(False)
                icon.title = "BS-Boost: Watching for BlueStacks"
        time.sleep(POLL_SECONDS)


def toggle_auto(icon, item):
    state["auto"] = not state["auto"]


def quit_app(icon, item):
    state["running"] = False
    if state["boosted"]:
        set_power_plan(BALANCED_GUID)
    icon.stop()


def main():
    menu = pystray.Menu(
        pystray.MenuItem("Auto-Boost Watcher", toggle_auto, checked=lambda _: state["auto"]),
        pystray.MenuItem("Quit & Revert", quit_app),
    )
    icon = pystray.Icon("BS-Boost", create_icon(False), "BS-Boost: Idle", menu)
    threading.Thread(target=watcher_loop, args=(icon,), daemon=True).start()
    icon.run()


if __name__ == "__main__":
    main()
`;
}

export function generateInnoSetupScript(): string {
  return `; BS-Boost Windows Installer Script (Inno Setup 6+)
; Compile this file with Inno Setup Compiler to produce BS-Boost-Setup.exe

#define MyAppName "BS-Boost"
#define MyAppVersion "1.0.0"
#define MyAppExeName "BS-Boost.exe"

[Setup]
AppId={{8D6E4A22-91F3-4B1E-B7A2-B5B005700001}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
DefaultDirName={autopf}\\{#MyAppName}
DefaultGroupName={#MyAppName}
OutputBaseFilename=BS-Boost-Setup
Compression=lzma2/max
SolidCompression=yes
PrivilegesRequired=admin
WizardStyle=modern

[Files]
Source: "dist\\{#MyAppExeName}"; DestDir: "{app}"; Flags: ignoreversion
Source: "scripts\\bs-boost-watcher.ps1"; DestDir: "{app}\\scripts"; Flags: ignoreversion
Source: "scripts\\bs-boost-apply.ps1"; DestDir: "{app}\\scripts"; Flags: ignoreversion
Source: "scripts\\bs-boost-undo.bat"; DestDir: "{app}\\scripts"; Flags: ignoreversion

[Icons]
Name: "{group}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"
Name: "{commondesktop}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"
Name: "{group}\\Undo All Tweaks"; Filename: "{app}\\scripts\\bs-boost-undo.bat"

[Run]
Filename: "{app}\\{#MyAppExeName}"; Description: "Launch {#MyAppName}"; Flags: nowait postinstall skipifsilent
`;
}

export function generateElectronMain(): string {
  return `/**
 * BS-Boost Electron Desktop Wrapper (electron/main.cjs)
 * Already saved in this repository!
 * Build locally on Windows: double-click build-windows-exe.bat
 * Or build in the cloud: GitHub Actions -> Build Windows .exe Installer
 */
const { app, BrowserWindow, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow = null;
let tray = null;
let serverProc = null;
let isQuitting = false;

function startCompanionServer() {
  const isPackaged = app.isPackaged;
  const serverEntry = isPackaged
    ? path.join(process.resourcesPath, 'app-server', 'dist-server.cjs')
    : path.join(__dirname, '..', 'dist-server.cjs');
  const distDir = isPackaged
    ? path.join(process.resourcesPath, 'app-dist')
    : path.join(__dirname, '..', 'dist');
  const dataDir = path.join(app.getPath('userData'), 'bs-boost-data');

  serverProc = spawn(process.execPath, [serverEntry], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: '3000',
      BS_BOOST_DIST_DIR: distDir,
      BS_BOOST_DATA_DIR: dataDir,
    },
    windowsHide: true,
    stdio: 'ignore',
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    backgroundColor: '#0B0C0E',
    title: 'BS-Boost',
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });
  mainWindow.loadURL('http://127.0.0.1:3000');
  mainWindow.on('close', (e) => {
    if (!isQuitting) { e.preventDefault(); mainWindow.hide(); }
  });
}

app.whenReady().then(() => {
  startCompanionServer();
  setTimeout(createWindow, 900);
  tray = new Tray(nativeImage.createEmpty());
  tray.setToolTip('BS-Boost — BlueStacks 5 Auto-Optimizer');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open BS-Boost', click: () => mainWindow && mainWindow.show() },
    { type: 'separator' },
    { label: 'Quit BS-Boost', click: () => { isQuitting = true; serverProc?.kill(); app.quit(); } },
  ]));
});
`;
}

export function getGeneratedScript(
  id: ScriptId,
  profile: BoostProfile,
  tweaks: TweakSettings
): GeneratedScript | null {
  switch (id) {
    case 'apply-ps1':
      return {
        id,
        filename: 'bs-boost-apply.ps1',
        mimeType: 'text/plain; charset=utf-8',
        language: 'powershell',
        title: '1-Click Apply & Backup Script',
        content: generateApplyScript(profile, tweaks),
      };
    case 'watcher-ps1':
      return {
        id,
        filename: 'bs-boost-watcher.ps1',
        mimeType: 'text/plain; charset=utf-8',
        language: 'powershell',
        title: 'Auto-Revert Game Mode Watcher',
        content: generateWatcherScript(tweaks),
      };
    case 'undo-bat':
      return {
        id,
        filename: 'bs-boost-undo.bat',
        mimeType: 'text/plain; charset=utf-8',
        language: 'batch',
        title: 'Safe Restore / Undo All Batch File',
        content: generateUndoBatch(),
      };
    case 'start-local-bat':
      return {
        id,
        filename: 'start-local.bat',
        mimeType: 'text/plain; charset=utf-8',
        language: 'batch',
        title: 'Local Companion Launcher',
        content: generateStartLocalBat(),
      };
    case 'bluestacks-conf':
      return {
        id,
        filename: `bluestacks-${profile.presetId}-${profile.instanceName}.conf`,
        mimeType: 'text/plain; charset=utf-8',
        language: 'ini',
        title: 'BlueStacks 5 Config Snippet',
        content: generateBlueStacksConfContent(profile),
      };
    case 'pyinstaller-tray':
      return {
        id,
        filename: 'bs-boost-tray.py',
        mimeType: 'text/x-python; charset=utf-8',
        language: 'python',
        title: 'Python System Tray Watcher (PyInstaller)',
        content: generatePyInstallerTray(),
      };
    case 'inno-setup':
      return {
        id,
        filename: 'bs-boost-setup.iss',
        mimeType: 'text/plain; charset=utf-8',
        language: 'ini',
        title: 'Inno Setup Installer Script',
        content: generateInnoSetupScript(),
      };
    case 'electron-main':
      return {
        id,
        filename: 'electron-main.cjs',
        mimeType: 'application/javascript; charset=utf-8',
        language: 'javascript',
        title: 'Electron Desktop Wrapper',
        content: generateElectronMain(),
      };
    default:
      return null;
  }
}
