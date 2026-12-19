import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import express from 'express';
import {
  PRESET_DEFINITIONS,
  buildBlueStacksConfLines,
  type AppStatePayload,
  type BackupSnapshot,
  type BlueStacksInstance,
  type BoostActionResult,
  type BoostProfile,
  type GraphicsEngine,
  type GraphicsRenderer,
  type HealthCheckItem,
  type HostTelemetry,
  type PresetId,
  type ScriptId,
  type TweakSettings,
} from './shared/types.ts';
import { getGeneratedScript } from './server/scripts.ts';

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.PORT) || 3000;
const IS_WINDOWS = process.platform === 'win32';
const BLUESTACKS_CONF_PATH = 'C:\\ProgramData\\BlueStacks_nxt\\bluestacks.conf';
const BLUESTACKS_EXE_PATH = 'C:\\Program Files\\BlueStacks_nxt\\HD-Player.exe';
const HIGH_PERF_GUID = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';

// Confine all local state and backups strictly inside ./bs-boost-data (or Electron userData dir)
const DATA_DIR = path.resolve(process.env.BS_BOOST_DATA_DIR || path.join(process.cwd(), 'bs-boost-data'));
const STATE_FILE = path.resolve(DATA_DIR, 'state.json');

const ALLOWED_INSTANCES = new Set<BlueStacksInstance>([
  'Nougat32',
  'Nougat64',
  'Pie64',
  'Rvc64',
]);
const ALLOWED_FPS = new Set<number>([30, 60, 90, 120, 165, 240]);
const ALLOWED_DPI = new Set<number>([160, 240, 320]);
const ALLOWED_RENDERERS = new Set<GraphicsRenderer>(['gl', 'dx', 'vulkan']);
const ALLOWED_ENGINES = new Set<GraphicsEngine>(['aga', 'pga']);
const ALLOWED_ASTC = new Set<'disabled' | 'software' | 'hardware'>([
  'disabled',
  'software',
  'hardware',
]);
const ALLOWED_RESOLUTIONS = new Set<string>([
  '960x540',
  '1280x720',
  '1600x900',
  '1920x1080',
]);
const ALLOWED_SCRIPTS = new Set<ScriptId>([
  'watcher-ps1',
  'apply-ps1',
  'undo-bat',
  'start-local-bat',
  'bluestacks-conf',
  'pyinstaller-tray',
  'inno-setup',
  'electron-main',
]);
const SAFE_EXE_REGEX = /^[a-zA-Z0-9._-]{1,48}\.exe$/i;

interface PersistedStore {
  profile: BoostProfile;
  tweaks: TweakSettings;
  boostActive: boolean;
  watcherRunning: boolean;
  lastBoostAt: string | null;
  backups: BackupSnapshot[];
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function assertInsideDataDir(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Blocked unsafe file path outside data directory.');
  }
  return resolved;
}

function defaultStore(): PersistedStore {
  return {
    profile: {
      instanceName: 'Nougat32',
      ...PRESET_DEFINITIONS.potato.profile,
    },
    tweaks: {
      gameMode: true,
      highPerformancePower: true,
      forceDedicatedGpu: true,
      highCpuPriority: true,
      clearStandbyRam: true,
      autoWatchOnLaunch: true,
      appsToPause: ['chrome.exe', 'msedge.exe', 'OneDrive.exe', 'Discord.exe'],
    },
    boostActive: false,
    watcherRunning: true,
    lastBoostAt: null,
    backups: [],
  };
}

function loadStore(): PersistedStore {
  ensureDataDir();
  const safePath = assertInsideDataDir(STATE_FILE);
  if (!fs.existsSync(safePath)) {
    const initial = defaultStore();
    fs.writeFileSync(safePath, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(safePath, 'utf-8')) as Partial<PersistedStore>;
    const base = defaultStore();
    return {
      profile: sanitizeProfile(parsed.profile, base.profile),
      tweaks: sanitizeTweaks(parsed.tweaks, base.tweaks),
      boostActive: Boolean(parsed.boostActive),
      watcherRunning: parsed.watcherRunning ?? base.watcherRunning,
      lastBoostAt: typeof parsed.lastBoostAt === 'string' ? parsed.lastBoostAt : null,
      backups: Array.isArray(parsed.backups) ? parsed.backups.slice(0, 20) : [],
    };
  } catch {
    return defaultStore();
  }
}

function saveStore(store: PersistedStore): void {
  ensureDataDir();
  const safePath = assertInsideDataDir(STATE_FILE);
  fs.writeFileSync(safePath, JSON.stringify(store, null, 2), 'utf-8');
}

function sanitizeProfile(input: unknown, fallback: BoostProfile): BoostProfile {
  if (!input || typeof input !== 'object') return fallback;
  const obj = input as Record<string, unknown>;
  const presetCandidate = obj.presetId;
  const presetId: PresetId =
    presetCandidate === 'potato' ||
    presetCandidate === 'balanced' ||
    presetCandidate === 'competitive' ||
    presetCandidate === 'custom'
      ? presetCandidate
      : fallback.presetId;

  const instanceName = ALLOWED_INSTANCES.has(obj.instanceName as BlueStacksInstance)
    ? (obj.instanceName as BlueStacksInstance)
    : fallback.instanceName;

  const rawCpus = Number(obj.cpus);
  const cpus = Number.isFinite(rawCpus)
    ? Math.max(1, Math.min(16, Math.round(rawCpus)))
    : fallback.cpus;

  const rawRam = Number(obj.ramMb);
  const ramMb = Number.isFinite(rawRam)
    ? Math.max(1024, Math.min(16384, Math.round(rawRam / 512) * 512))
    : fallback.ramMb;

  const rawFps = Number(obj.maxFps);
  const maxFps = ALLOWED_FPS.has(rawFps)
    ? (rawFps as BoostProfile['maxFps'])
    : fallback.maxFps;

  const rawW = Number(obj.fbWidth);
  const rawH = Number(obj.fbHeight);
  const resKey = `${rawW}x${rawH}`;
  const fbWidth = ALLOWED_RESOLUTIONS.has(resKey) ? rawW : fallback.fbWidth;
  const fbHeight = ALLOWED_RESOLUTIONS.has(resKey) ? rawH : fallback.fbHeight;

  const rawDpi = Number(obj.dpi);
  const dpi = ALLOWED_DPI.has(rawDpi) ? (rawDpi as BoostProfile['dpi']) : fallback.dpi;

  const graphicsRenderer = ALLOWED_RENDERERS.has(obj.graphicsRenderer as GraphicsRenderer)
    ? (obj.graphicsRenderer as GraphicsRenderer)
    : fallback.graphicsRenderer;

  const graphicsEngine = ALLOWED_ENGINES.has(obj.graphicsEngine as GraphicsEngine)
    ? (obj.graphicsEngine as GraphicsEngine)
    : fallback.graphicsEngine;

  const astcTexture = ALLOWED_ASTC.has(obj.astcTexture as BoostProfile['astcTexture'])
    ? (obj.astcTexture as BoostProfile['astcTexture'])
    : fallback.astcTexture;

  return {
    presetId,
    instanceName,
    cpus,
    ramMb,
    maxFps,
    fbWidth,
    fbHeight,
    dpi,
    graphicsRenderer,
    graphicsEngine,
    enableHighFps: typeof obj.enableHighFps === 'boolean' ? obj.enableHighFps : fallback.enableHighFps,
    astcTexture,
  };
}

function sanitizeTweaks(input: unknown, fallback: TweakSettings): TweakSettings {
  if (!input || typeof input !== 'object') return fallback;
  const obj = input as Record<string, unknown>;
  let apps = fallback.appsToPause;
  if (Array.isArray(obj.appsToPause)) {
    const seen = new Set<string>();
    const cleaned: string[] = [];
    for (const item of obj.appsToPause) {
      if (typeof item === 'string') {
        const trimmed = item.trim();
        const lower = trimmed.toLowerCase();
        if (SAFE_EXE_REGEX.test(trimmed) && !seen.has(lower)) {
          seen.add(lower);
          cleaned.push(trimmed);
        }
      }
      if (cleaned.length >= 30) break;
    }
    apps = cleaned;
  }

  return {
    gameMode: typeof obj.gameMode === 'boolean' ? obj.gameMode : fallback.gameMode,
    highPerformancePower:
      typeof obj.highPerformancePower === 'boolean'
        ? obj.highPerformancePower
        : fallback.highPerformancePower,
    forceDedicatedGpu:
      typeof obj.forceDedicatedGpu === 'boolean'
        ? obj.forceDedicatedGpu
        : fallback.forceDedicatedGpu,
    highCpuPriority:
      typeof obj.highCpuPriority === 'boolean'
        ? obj.highCpuPriority
        : fallback.highCpuPriority,
    clearStandbyRam:
      typeof obj.clearStandbyRam === 'boolean' ? obj.clearStandbyRam : fallback.clearStandbyRam,
    autoWatchOnLaunch:
      typeof obj.autoWatchOnLaunch === 'boolean'
        ? obj.autoWatchOnLaunch
        : fallback.autoWatchOnLaunch,
    appsToPause: apps,
  };
}

// Live CPU usage calculation using os.cpus() delta
let lastCpuTotals: { idle: number; total: number } | null = null;
function sampleCpuUsage(): number {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq;
  }
  if (!lastCpuTotals) {
    lastCpuTotals = { idle, total };
    // Initial instant estimate from average non-idle ratio
    const ratio = total > 0 ? ((total - idle) / total) * 100 : 12;
    return Math.round(Math.max(1, Math.min(99, ratio)));
  }
  const idleDelta = idle - lastCpuTotals.idle;
  const totalDelta = total - lastCpuTotals.total;
  lastCpuTotals = { idle, total };
  if (totalDelta <= 0) return 8;
  return Math.round(Math.max(1, Math.min(99, ((totalDelta - idleDelta) / totalDelta) * 100)));
}

function recommendPresetForSpecs(cpuCores: number, ramTotalGb: number): Exclude<PresetId, 'custom'> {
  if (ramTotalGb <= 8.5 || cpuCores <= 4) return 'potato';
  if (ramTotalGb <= 15.5 || cpuCores <= 6) return 'balanced';
  return 'competitive';
}

async function detectWindowsGpu(): Promise<string> {
  if (!IS_WINDOWS) return 'Host GPU check runs on Windows';
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        '(Get-CimInstance Win32_VideoController | Select-Object -First 1 -ExpandProperty Name)',
      ],
      { timeout: 4000 }
    );
    return stdout.trim() || 'Standard Display Adapter';
  } catch {
    return 'Standard Display Adapter';
  }
}

async function checkWindowsBlueStacksRunning(): Promise<boolean> {
  if (!IS_WINDOWS) return false;
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-Command', '[bool](Get-Process -Name "HD-Player" -ErrorAction SilentlyContinue)'],
      { timeout: 3000 }
    );
    return stdout.trim().toLowerCase() === 'true';
  } catch {
    return false;
  }
}

async function getCurrentPowerPlanGuid(): Promise<string | undefined> {
  if (!IS_WINDOWS) return undefined;
  try {
    const { stdout } = await execFileAsync('powercfg.exe', ['/getactivescheme'], {
      timeout: 3000,
    });
    const match = stdout.match(/GUID:\s*([a-f0-9-]+)/i);
    return match ? match[1].toLowerCase() : undefined;
  } catch {
    return undefined;
  }
}

let cachedGpuName: string | null = null;
async function getHostTelemetry(): Promise<HostTelemetry> {
  const cpus = os.cpus();
  const cpuCores = Math.max(1, cpus.length);
  const cpuModel = cpus[0]?.model?.trim() || 'Generic Processor';
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const ramTotalGb = Number((totalBytes / 1024 ** 3).toFixed(1));
  const ramUsedGb = Number((usedBytes / 1024 ** 3).toFixed(1));
  const ramFreeGb = Number((freeBytes / 1024 ** 3).toFixed(1));
  const ramUsagePercent = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 100) : 0;

  if (!cachedGpuName) {
    cachedGpuName = await detectWindowsGpu();
  }

  const blueStacksRunning = await checkWindowsBlueStacksRunning();
  const blueStacksConfFound = IS_WINDOWS ? fs.existsSync(BLUESTACKS_CONF_PATH) : false;

  return {
    platform: process.platform,
    isWindows: IS_WINDOWS,
    isPreviewMode: !IS_WINDOWS,
    cpuModel,
    cpuCores,
    cpuUsagePercent: sampleCpuUsage(),
    ramTotalGb,
    ramUsedGb,
    ramFreeGb,
    ramUsagePercent,
    gpuName: cachedGpuName,
    blueStacksRunning,
    blueStacksConfFound,
    blueStacksConfPath: BLUESTACKS_CONF_PATH,
    recommendedPreset: recommendPresetForSpecs(cpuCores, ramTotalGb),
    timestamp: new Date().toISOString(),
  };
}

async function getHealthChecks(tweaks: TweakSettings): Promise<HealthCheckItem[]> {
  if (!IS_WINDOWS) {
    return [
      {
        id: 'virtualization',
        title: 'Hardware Virtualization (VT-x / AMD-V)',
        status: 'preview',
        valueLabel: 'Requires Windows PC',
        detail: 'Checks CPU virtualization firmware status via Windows WMI / CIM.',
        actionHint: 'Run BS-Boost locally on Windows to inspect BIOS VT-x / AMD-V status.',
      },
      {
        id: 'dedicatedGpu',
        title: 'HD-Player.exe Dedicated GPU',
        status: tweaks.forceDedicatedGpu ? 'preview' : 'warning',
        valueLabel: tweaks.forceDedicatedGpu ? 'Queued in Local Script' : 'Disabled in Tweaks',
        detail: 'Assigns HD-Player.exe to High Performance GPU in Windows Graphics Settings.',
        actionHint: 'Enable in Tweaks and run bs-boost-apply.ps1 locally on Windows.',
      },
      {
        id: 'powerPlan',
        title: 'Windows Power Plan',
        status: tweaks.highPerformancePower ? 'preview' : 'warning',
        valueLabel: tweaks.highPerformancePower ? 'High Perf Queued' : 'Unchanged',
        detail: 'Switches power scheme to High Performance while BlueStacks is running.',
        actionHint: 'Use the auto-revert watcher script to restore Balanced on exit.',
      },
    ];
  }

  let virtEnabled: boolean | null = null;
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        '(Get-CimInstance Win32_Processor | Select-Object -First 1 -ExpandProperty VirtualizationFirmwareEnabled)',
      ],
      { timeout: 4000 }
    );
    const val = stdout.trim().toLowerCase();
    if (val === 'true') virtEnabled = true;
    if (val === 'false') virtEnabled = false;
  } catch {
    virtEnabled = null;
  }

  let gpuPrefHigh = false;
  try {
    const { stdout } = await execFileAsync(
      'reg.exe',
      ['query', 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences', '/v', BLUESTACKS_EXE_PATH],
      { timeout: 3000 }
    );
    gpuPrefHigh = stdout.includes('GpuPreference=2;');
  } catch {
    gpuPrefHigh = false;
  }

  const powerGuid = await getCurrentPowerPlanGuid();
  const isHighPerf = powerGuid === HIGH_PERF_GUID;

  return [
    {
      id: 'virtualization',
      title: 'Hardware Virtualization (VT-x / AMD-V)',
      status: virtEnabled === true ? 'ready' : virtEnabled === false ? 'missing' : 'warning',
      valueLabel:
        virtEnabled === true ? 'Enabled' : virtEnabled === false ? 'Disabled in BIOS' : 'Unknown',
      detail: 'Crucial for preventing stutter and low FPS in BlueStacks 5.',
      actionHint:
        virtEnabled === false
          ? 'Restart into BIOS/UEFI and enable Intel VT-x or AMD SVM.'
          : 'No action needed.',
    },
    {
      id: 'dedicatedGpu',
      title: 'HD-Player.exe Dedicated GPU',
      status: gpuPrefHigh ? 'ready' : 'warning',
      valueLabel: gpuPrefHigh ? 'High Performance' : 'System Default',
      detail: 'Ensures BlueStacks renders on your discrete GPU instead of power-saving iGPU.',
      actionHint: gpuPrefHigh
        ? 'Assigned in Windows Graphics Settings.'
        : 'Click Boost & Launch with Dedicated GPU forcing enabled.',
    },
    {
      id: 'powerPlan',
      title: 'Windows Power Plan',
      status: isHighPerf ? 'ready' : 'warning',
      valueLabel: isHighPerf ? 'High Performance' : 'Balanced / Other',
      detail: 'Prevents CPU frequency throttling during heavy gaming frames.',
      actionHint: isHighPerf
        ? 'Active power scheme is High Performance.'
        : 'Toggle High Performance Power Plan in Tweaks.',
    },
  ];
}

function createSnapshot(
  store: PersistedStore,
  triggerLabel: string,
  previousPowerPlanGuid?: string,
  rawConfBackup?: string
): BackupSnapshot {
  const confSnippet = rawConfBackup ?? buildBlueStacksConfLines(store.profile).join('\n');
  const snapshot: BackupSnapshot = {
    id: crypto.randomUUID().slice(0, 8),
    createdAt: new Date().toISOString(),
    triggerLabel,
    mode: IS_WINDOWS ? 'windows-live' : 'preview-snapshot',
    presetId: store.profile.presetId,
    instanceName: store.profile.instanceName,
    summary: `${store.profile.cpus} Cores · ${store.profile.ramMb} MB · ${store.profile.fbWidth}×${store.profile.fbHeight} · ${store.profile.maxFps} FPS`,
    confSnippet,
    profile: { ...store.profile },
    tweaks: { ...store.tweaks, appsToPause: [...store.tweaks.appsToPause] },
    previousPowerPlanGuid,
  };
  store.backups = [snapshot, ...store.backups].slice(0, 15);
  return snapshot;
}

function applyBlueStacksConfChanges(profile: BoostProfile): { updated: boolean; rawBackup?: string } {
  if (!IS_WINDOWS || !fs.existsSync(BLUESTACKS_CONF_PATH)) {
    return { updated: false };
  }
  const rawBackup = fs.readFileSync(BLUESTACKS_CONF_PATH, 'utf-8');
  let nextContent = rawBackup;
  const lines = buildBlueStacksConfLines(profile);
  for (const line of lines) {
    const eqIndex = line.indexOf('=');
    const key = line.slice(0, eqIndex);
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`^${escapedKey}="[^"]*"`, 'm');
    if (regex.test(nextContent)) {
      nextContent = nextContent.replace(regex, line);
    } else {
      nextContent = `${nextContent.trimEnd()}\r\n${line}\r\n`;
    }
  }
  fs.writeFileSync(BLUESTACKS_CONF_PATH, nextContent, 'utf-8');
  return { updated: true, rawBackup };
}

async function buildAppState(store: PersistedStore): Promise<AppStatePayload> {
  const [telemetry, healthChecks] = await Promise.all([
    getHostTelemetry(),
    getHealthChecks(store.tweaks),
  ]);
  return {
    telemetry,
    healthChecks,
    profile: store.profile,
    tweaks: store.tweaks,
    boostActive: store.boostActive,
    watcherRunning: store.watcherRunning,
    backups: store.backups,
    lastBoostAt: store.lastBoostAt,
  };
}

let store = loadStore();

async function main() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/state', async (_req, res) => {
    try {
      res.json(await buildAppState(store));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load state.' });
    }
  });

  app.get('/api/telemetry', async (_req, res) => {
    try {
      res.json(await getHostTelemetry());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to read metrics.' });
    }
  });

  app.post('/api/profile', async (req, res) => {
    const prevProfile = store.profile;
    const nextProfile = sanitizeProfile(req.body, store.profile);
    store.profile = nextProfile;
    createSnapshot(store, `Before Profile Update (${nextProfile.presetId})`);
    let message = 'Profile saved. Download the local script or .conf snippet to apply on Windows.';
    if (IS_WINDOWS && req.body?.applyToFile) {
      try {
        const result = applyBlueStacksConfChanges(nextProfile);
        message = result.updated
          ? `Backup saved and bluestacks.conf updated for ${nextProfile.instanceName}.`
          : `Backup saved. BlueStacks config not found at ${BLUESTACKS_CONF_PATH}.`;
      } catch (err) {
        store.profile = prevProfile;
        saveStore(store);
        return res
          .status(500)
          .json({ error: err instanceof Error ? err.message : 'Failed writing bluestacks.conf.' });
      }
    }
    saveStore(store);
    res.json({ ok: true, message, state: await buildAppState(store) });
  });

  app.post('/api/tweaks', async (req, res) => {
    const nextTweaks = sanitizeTweaks(req.body, store.tweaks);
    store.tweaks = nextTweaks;
    store.watcherRunning = nextTweaks.autoWatchOnLaunch;
    saveStore(store);
    res.json({
      ok: true,
      message: 'System tweaks and background app list saved.',
      state: await buildAppState(store),
    });
  });

  app.post('/api/watcher', async (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    store.tweaks.autoWatchOnLaunch = enabled;
    store.watcherRunning = enabled;
    saveStore(store);
    res.json({
      ok: true,
      message: enabled
        ? 'Auto-boost watcher enabled for HD-Player.exe launch.'
        : 'Auto-boost watcher paused.',
      state: await buildAppState(store),
    });
  });

  app.post('/api/backups/create', async (req, res) => {
    const rawLabel = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 60) : '';
    const label = rawLabel || 'Manual Backup Snapshot';
    const powerGuid = await getCurrentPowerPlanGuid();
    const rawConf =
      IS_WINDOWS && fs.existsSync(BLUESTACKS_CONF_PATH)
        ? fs.readFileSync(BLUESTACKS_CONF_PATH, 'utf-8')
        : undefined;
    const snapshot = createSnapshot(store, label, powerGuid, rawConf);
    saveStore(store);
    res.json({ ok: true, snapshot, state: await buildAppState(store) });
  });

  app.post('/api/backups/restore', async (req, res) => {
    const targetId = typeof req.body?.id === 'string' ? req.body.id : store.backups[0]?.id;
    const snapshot = store.backups.find((b) => b.id === targetId);
    if (!snapshot) {
      return res.status(404).json({ error: 'No backup snapshot available to restore.' });
    }
    store.profile = sanitizeProfile(snapshot.profile, store.profile);
    store.tweaks = sanitizeTweaks(snapshot.tweaks, store.tweaks);
    store.boostActive = false;

    let restoreNote = `Restored snapshot "${snapshot.triggerLabel}" from local store.`;
    if (IS_WINDOWS) {
      if (snapshot.previousPowerPlanGuid && /^[a-f0-9-]+$/i.test(snapshot.previousPowerPlanGuid)) {
        try {
          await execFileAsync('powercfg.exe', ['/setactive', snapshot.previousPowerPlanGuid], {
            timeout: 3000,
          });
        } catch {
          // Ignore non-fatal powercfg restore errors
        }
      }
      if (snapshot.confSnippet.includes('bst.') && fs.existsSync(BLUESTACKS_CONF_PATH)) {
        try {
          fs.writeFileSync(BLUESTACKS_CONF_PATH, snapshot.confSnippet, 'utf-8');
          restoreNote = 'Restored bluestacks.conf and previous Windows power plan.';
        } catch {
          restoreNote = 'Restored profile settings; run bs-boost-undo.bat as Administrator for protected files.';
        }
      }
    }

    saveStore(store);
    res.json({ ok: true, message: restoreNote, state: await buildAppState(store) });
  });

  app.post('/api/boost', async (_req, res) => {
    const prevGuid = await getCurrentPowerPlanGuid();
    const rawConf =
      IS_WINDOWS && fs.existsSync(BLUESTACKS_CONF_PATH)
        ? fs.readFileSync(BLUESTACKS_CONF_PATH, 'utf-8')
        : undefined;
    const snapshot = createSnapshot(
      store,
      `Before Boost (${store.profile.presetId})`,
      prevGuid,
      rawConf
    );

    const steps: BoostActionResult['steps'] = [
      {
        label: 'Backup snapshot saved',
        status: 'done',
        detail: `Snapshot ${snapshot.id} recorded before modifying settings.`,
      },
    ];

    if (IS_WINDOWS) {
      try {
        if (store.tweaks.highPerformancePower) {
          await execFileAsync('powercfg.exe', ['/setactive', HIGH_PERF_GUID], { timeout: 3000 });
          steps.push({
            label: 'High Performance Power Plan',
            status: 'done',
            detail: 'Switched Windows power scheme to High Performance.',
          });
        }
        if (store.tweaks.gameMode) {
          await execFileAsync(
            'reg.exe',
            [
              'add',
              'HKCU\\Software\\Microsoft\\GameBar',
              '/v',
              'AutoGameModeEnabled',
              '/t',
              'REG_DWORD',
              '/d',
              '1',
              '/f',
            ],
            { timeout: 3000 }
          );
          steps.push({
            label: 'Windows Game Mode',
            status: 'done',
            detail: 'Enabled AutoGameModeEnabled in HKCU.',
          });
        }
        if (store.tweaks.forceDedicatedGpu && fs.existsSync(BLUESTACKS_EXE_PATH)) {
          await execFileAsync(
            'reg.exe',
            [
              'add',
              'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences',
              '/v',
              BLUESTACKS_EXE_PATH,
              '/t',
              'REG_SZ',
              '/d',
              'GpuPreference=2;',
              '/f',
            ],
            { timeout: 3000 }
          );
          steps.push({
            label: 'Dedicated GPU assigned',
            status: 'done',
            detail: 'Configured HD-Player.exe for High Performance GPU.',
          });
        }
        const confRes = applyBlueStacksConfChanges(store.profile);
        steps.push({
          label: 'BlueStacks 5 configuration',
          status: confRes.updated ? 'done' : 'skipped',
          detail: confRes.updated
            ? `Updated ${store.profile.instanceName} keys in bluestacks.conf.`
            : 'bluestacks.conf not found at default path.',
        });
      } catch (err) {
        steps.push({
          label: 'Windows elevated action',
          status: 'skipped',
          detail: err instanceof Error ? err.message : 'Run as Administrator for full access.',
        });
      }
    } else {
      steps.push(
        {
          label: 'Apply bluestacks.conf preset',
          status: 'preview',
          detail: `${store.profile.cpus} Cores · ${store.profile.ramMb} MB · ${store.profile.maxFps} FPS queued for Windows.`,
        },
        {
          label: 'Power plan & Game Mode',
          status: store.tweaks.highPerformancePower || store.tweaks.gameMode ? 'preview' : 'skipped',
          detail: 'Run bs-boost-apply.ps1 on your local Windows PC to execute live.',
        },
        {
          label: 'Background app pause list',
          status: store.tweaks.appsToPause.length > 0 ? 'preview' : 'skipped',
          detail:
            store.tweaks.appsToPause.length > 0
              ? `${store.tweaks.appsToPause.length} process(es) included in watcher script.`
              : 'No background apps configured.',
        }
      );
    }

    store.boostActive = true;
    store.lastBoostAt = new Date().toISOString();
    saveStore(store);

    const payload: BoostActionResult = {
      ok: true,
      mode: IS_WINDOWS ? 'windows-live' : 'preview-dry-run',
      boostActive: true,
      message: IS_WINDOWS
        ? 'Boost applied with restore point saved.'
        : 'Preview boost sequence completed and snapshot saved. Open Local Kit to run scripts on Windows.',
      steps,
      snapshot,
      updatedState: await buildAppState(store),
    };
    res.json(payload);
  });

  app.post('/api/boost/revert', async (_req, res) => {
    store.boostActive = false;
    saveStore(store);
    res.json({
      ok: true,
      message: IS_WINDOWS
        ? 'Game Mode deactivated. Restore a snapshot anytime to revert config files.'
        : 'Preview boost reverted to standby.',
      state: await buildAppState(store),
    });
  });

  app.get('/api/scripts/:id', (req, res) => {
    const id = req.params.id as ScriptId;
    if (!ALLOWED_SCRIPTS.has(id)) {
      return res.status(400).json({ error: 'Unknown script identifier.' });
    }
    const generated = getGeneratedScript(id, store.profile, store.tweaks);
    if (!generated) {
      return res.status(404).json({ error: 'Script not found.' });
    }
    if (req.query.download === '1') {
      res.setHeader('Content-Type', generated.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${generated.filename}"`);
      return res.send(generated.content);
    }
    return res.json(generated);
  });

  // Mount Vite middleware in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.env.BS_BOOST_DIST_DIR || path.join(process.cwd(), 'dist'));
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BS-Boost companion server running at http://127.0.0.1:${PORT} (${process.platform})`);
  });
}

main().catch((err) => {
  console.error('Failed to start BS-Boost server:', err);
  process.exit(1);
});
