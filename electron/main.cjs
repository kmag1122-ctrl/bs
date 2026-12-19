/**
 * BS-Boost Electron Desktop Wrapper (Windows Installer Runtime)
 * Starts the bundled Express companion server and loads the dashboard in a native window
 * with a system tray icon.
 */
const { app, BrowserWindow, Tray, Menu, nativeImage, dialog } = require('electron');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const PORT = 3000;
const APP_URL = `http://127.0.0.1:${PORT}`;
let mainWindow = null;
let tray = null;
let serverProc = null;
let isQuitting = false;

function waitForServer(timeoutMs = 15000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(`${APP_URL}/api/telemetry`, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error('Companion server did not respond in time.'));
        } else {
          setTimeout(check, 250);
        }
      });
    };
    check();
  });
}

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
      PORT: String(PORT),
      BS_BOOST_DIST_DIR: distDir,
      BS_BOOST_DATA_DIR: dataDir,
    },
    windowsHide: true,
    stdio: 'ignore',
  });

  serverProc.on('error', (err) => {
    if (!isQuitting) {
      dialog.showErrorBox('BS-Boost Error', `Could not start companion backend:\n${err.message}`);
    }
  });
}

function stopCompanionServer() {
  if (serverProc && !serverProc.killed) {
    serverProc.kill();
    serverProc = null;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0B0C0E',
    title: 'BS-Boost',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.loadURL(APP_URL);

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function createTray() {
  // Minimal 16x16 amber tactical ring SVG icon rendered cleanly via nativeImage
  const svgIcon =
    '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">' +
    '<rect width="32" height="32" rx="6" fill="#0B0C0E"/>' +
    '<circle cx="16" cy="16" r="10" fill="none" stroke="#F59E0B" stroke-width="3"/>' +
    '<circle cx="16" cy="16" r="4" fill="#F59E0B"/></svg>';
  const icon = nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svgIcon).toString('base64')}`
  );

  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon);
  tray.setToolTip('BS-Boost — BlueStacks 5 Auto-Optimizer');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: 'Open BS-Boost',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      { type: 'separator' },
      {
        label: 'Quit BS-Boost',
        click: () => {
          isQuitting = true;
          stopCompanionServer();
          app.quit();
        },
      },
    ])
  );

  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    startCompanionServer();
    try {
      await waitForServer();
    } catch {
      // Proceed to load window so user sees status even if delayed
    }
    createWindow();
    createTray();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    stopCompanionServer();
  });
}
