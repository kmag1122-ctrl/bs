export type PresetId = 'potato' | 'balanced' | 'competitive' | 'custom';
export type BlueStacksInstance = 'Nougat32' | 'Nougat64' | 'Pie64' | 'Rvc64';
export type GraphicsRenderer = 'gl' | 'dx' | 'vulkan';
export type GraphicsEngine = 'aga' | 'pga';
export type SimulatedTier = 'auto' | 'low' | 'mid' | 'high';
export type HealthStatus = 'ready' | 'warning' | 'missing' | 'preview';

export interface BoostProfile {
  presetId: PresetId;
  instanceName: BlueStacksInstance;
  cpus: number;
  ramMb: number;
  maxFps: 30 | 60 | 90 | 120 | 165 | 240;
  fbWidth: number;
  fbHeight: number;
  dpi: 160 | 240 | 320;
  graphicsRenderer: GraphicsRenderer;
  graphicsEngine: GraphicsEngine;
  enableHighFps: boolean;
  astcTexture: 'disabled' | 'software' | 'hardware';
}

export interface TweakSettings {
  gameMode: boolean;
  highPerformancePower: boolean;
  forceDedicatedGpu: boolean;
  highCpuPriority: boolean;
  clearStandbyRam: boolean;
  autoWatchOnLaunch: boolean;
  appsToPause: string[];
}

export interface HealthCheckItem {
  id: 'virtualization' | 'dedicatedGpu' | 'powerPlan';
  title: string;
  status: HealthStatus;
  valueLabel: string;
  detail: string;
  actionHint: string;
}

export interface HostTelemetry {
  platform: string;
  isWindows: boolean;
  isPreviewMode: boolean;
  cpuModel: string;
  cpuCores: number;
  cpuUsagePercent: number;
  ramTotalGb: number;
  ramUsedGb: number;
  ramFreeGb: number;
  ramUsagePercent: number;
  gpuName: string;
  blueStacksRunning: boolean;
  blueStacksConfFound: boolean;
  blueStacksConfPath: string;
  recommendedPreset: Exclude<PresetId, 'custom'>;
  timestamp: string;
}

export interface BackupSnapshot {
  id: string;
  createdAt: string;
  triggerLabel: string;
  mode: 'windows-live' | 'preview-snapshot';
  presetId: PresetId;
  instanceName: BlueStacksInstance;
  summary: string;
  confSnippet: string;
  profile: BoostProfile;
  tweaks: TweakSettings;
  previousPowerPlanGuid?: string;
}

export interface BoostActionResult {
  ok: boolean;
  mode: 'windows-live' | 'preview-dry-run';
  boostActive: boolean;
  message: string;
  steps: { label: string; status: 'done' | 'preview' | 'skipped'; detail: string }[];
  snapshot: BackupSnapshot;
  updatedState: AppStatePayload;
}

export interface AppStatePayload {
  telemetry: HostTelemetry;
  healthChecks: HealthCheckItem[];
  profile: BoostProfile;
  tweaks: TweakSettings;
  boostActive: boolean;
  watcherRunning: boolean;
  backups: BackupSnapshot[];
  lastBoostAt: string | null;
}

export type ScriptId =
  | 'watcher-ps1'
  | 'apply-ps1'
  | 'undo-bat'
  | 'start-local-bat'
  | 'bluestacks-conf'
  | 'pyinstaller-tray'
  | 'inno-setup'
  | 'electron-main';

export interface PresetDefinition {
  id: Exclude<PresetId, 'custom'>;
  name: string;
  tagline: string;
  recommendedFor: string;
  profile: Omit<BoostProfile, 'instanceName'>;
}

export const PRESET_DEFINITIONS: Record<Exclude<PresetId, 'custom'>, PresetDefinition> = {
  potato: {
    id: 'potato',
    name: 'Potato PC (Max Stability)',
    tagline: 'Lowest memory footprint, steady frame pacing, zero crashes',
    recommendedFor: '2–4 CPU cores · 4–8 GB RAM · Integrated graphics',
    profile: {
      presetId: 'potato',
      cpus: 2,
      ramMb: 2048,
      maxFps: 60,
      fbWidth: 1280,
      fbHeight: 720,
      dpi: 160,
      graphicsRenderer: 'gl',
      graphicsEngine: 'aga',
      enableHighFps: false,
      astcTexture: 'disabled',
    },
  },
  balanced: {
    id: 'balanced',
    name: 'Balanced',
    tagline: 'Crisp 720p–900p clarity with responsive 90 FPS gameplay',
    recommendedFor: '4–6 CPU cores · 8–12 GB RAM · Entry dedicated GPU',
    profile: {
      presetId: 'balanced',
      cpus: 4,
      ramMb: 4096,
      maxFps: 90,
      fbWidth: 1600,
      fbHeight: 900,
      dpi: 240,
      graphicsRenderer: 'gl',
      graphicsEngine: 'aga',
      enableHighFps: true,
      astcTexture: 'software',
    },
  },
  competitive: {
    id: 'competitive',
    name: 'Competitive (120–240 FPS)',
    tagline: 'Minimum input latency with high refresh rate unlocked',
    recommendedFor: '6+ CPU cores · 16+ GB RAM · Dedicated gaming GPU',
    profile: {
      presetId: 'competitive',
      cpus: 4,
      ramMb: 6144,
      maxFps: 240,
      fbWidth: 1920,
      fbHeight: 1080,
      dpi: 320,
      graphicsRenderer: 'vulkan',
      graphicsEngine: 'aga',
      enableHighFps: true,
      astcTexture: 'hardware',
    },
  },
};

export const RESOLUTION_OPTIONS: { label: string; width: number; height: number }[] = [
  { label: '960 × 540 (qHD Potato)', width: 960, height: 540 },
  { label: '1280 × 720 (HD Stable)', width: 1280, height: 720 },
  { label: '1600 × 900 (HD+ Balanced)', width: 1600, height: 900 },
  { label: '1920 × 1080 (FHD Sharp)', width: 1920, height: 1080 },
];

export function buildBlueStacksConfLines(profile: BoostProfile): string[] {
  const prefix = `bst.instance.${profile.instanceName}`;
  return [
    `${prefix}.cpus="${profile.cpus}"`,
    `${prefix}.ram="${profile.ramMb}"`,
    `${prefix}.max_fps="${profile.maxFps}"`,
    `${prefix}.fb_width="${profile.fbWidth}"`,
    `${prefix}.fb_height="${profile.fbHeight}"`,
    `${prefix}.dpi="${profile.dpi}"`,
    `${prefix}.graphics_renderer="${profile.graphicsRenderer}"`,
    `${prefix}.graphics_engine="${profile.graphicsEngine}"`,
    `${prefix}.enable_high_fps="${profile.enableHighFps ? '1' : '0'}"`,
    `${prefix}.astc_decoding_mode="${profile.astcTexture}"`,
  ];
}
