import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  History,
  Info,
  Power,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  PRESET_DEFINITIONS,
  type AppStatePayload,
  type BoostActionResult,
  type HealthStatus,
  type PresetId,
  type SimulatedTier,
} from '../../shared/types.ts';
import { RadialGauge } from './RadialGauge.tsx';

interface BoostViewProps {
  state: AppStatePayload;
  boostLoading: boolean;
  lastBoostSteps: BoostActionResult['steps'] | null;
  simulatedTier: SimulatedTier;
  onChangeSimulatedTier: (tier: SimulatedTier) => void;
  onBoostLaunch: () => void;
  onRevertBoost: () => void;
  onToggleWatcher: (enabled: boolean) => void;
  onUndoAll: () => void;
  onApplyRecommendedPreset: (presetId: Exclude<PresetId, 'custom'>) => void;
  onOpenLocalKit: () => void;
}

const HERO_BACKDROP = '/src/assets/images/carbon_amber_backdrop_1797672711478.jpg';

const SIMULATED_SPECS: Record<
  Exclude<SimulatedTier, 'auto'>,
  { label: string; cores: number; ramGb: number; gpu: string; recommended: Exclude<PresetId, 'custom'> }
> = {
  low: {
    label: 'Low-End PC',
    cores: 2,
    ramGb: 4,
    gpu: 'Intel HD Graphics 620',
    recommended: 'potato',
  },
  mid: {
    label: 'Mid-Range PC',
    cores: 4,
    ramGb: 12,
    gpu: 'NVIDIA GTX 1650 (Laptop)',
    recommended: 'balanced',
  },
  high: {
    label: 'High-End PC',
    cores: 8,
    ramGb: 16,
    gpu: 'NVIDIA RTX 4060',
    recommended: 'competitive',
  },
};

function renderHealthIcon(status: HealthStatus) {
  switch (status) {
    case 'ready':
      return <CheckCircle2 className="h-4 w-4 text-[#22C55E] shrink-0" aria-hidden="true" />;
    case 'missing':
      return <AlertTriangle className="h-4 w-4 text-[#EF4444] shrink-0" aria-hidden="true" />;
    case 'preview':
      return <Info className="h-4 w-4 text-[#F59E0B] shrink-0" aria-hidden="true" />;
    default:
      return <AlertTriangle className="h-4 w-4 text-[#F59E0B] shrink-0" aria-hidden="true" />;
  }
}

export function BoostView({
  state,
  boostLoading,
  lastBoostSteps,
  simulatedTier,
  onChangeSimulatedTier,
  onBoostLaunch,
  onRevertBoost,
  onToggleWatcher,
  onUndoAll,
  onApplyRecommendedPreset,
  onOpenLocalKit,
}: BoostViewProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const { telemetry, healthChecks, profile, tweaks, boostActive, backups } = state;

  const isSimulated = simulatedTier !== 'auto';
  const simSpec = isSimulated ? SIMULATED_SPECS[simulatedTier] : null;
  const displayedCores = simSpec ? simSpec.cores : telemetry.cpuCores;
  const displayedRamGb = simSpec ? simSpec.ramGb : telemetry.ramTotalGb;
  const displayedGpu = simSpec ? simSpec.gpu : telemetry.gpuName;
  const recommendedPreset = simSpec ? simSpec.recommended : telemetry.recommendedPreset;
  const activePresetLabel =
    profile.presetId === 'custom'
      ? 'Custom Config'
      : PRESET_DEFINITIONS[profile.presetId].name;

  return (
    <div className="space-y-8">
      {/* Primary Hero Cockpit */}
      <section className="relative overflow-hidden rounded-xl border border-[#252930] bg-[#141619]">
        {!imgFailed && (
          <img
            src={HERO_BACKDROP}
            alt="Brushed charcoal aluminum hardware texture"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B0C0E]/92 via-[#0B0C0E]/80 to-[#0B0C0E]/92"
          aria-hidden="true"
        />

        <div className="relative grid items-center gap-8 p-6 sm:p-8 lg:grid-cols-[1fr_auto_1fr] lg:p-10">
          {/* Left: CPU Gauge & Profile summary */}
          <div className="flex flex-col items-center lg:items-start gap-6">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[0.01em] text-[#F1F3F5] [text-wrap:balance]">
                {boostActive ? 'Game Mode Active' : 'Ready to Optimize'}
              </h1>
              <p className="mt-2 max-w-[34ch] text-sm leading-relaxed text-[#9197A3]">
                {telemetry.isWindows
                  ? 'Live Windows companion active. Backups save automatically before every tweak.'
                  : 'Running in safe Linux preview mode. Live host CPU/RAM shown below; download Local Kit to execute on Windows.'}
              </p>
            </div>

            <div className="flex items-center gap-6">
              <RadialGauge
                label="CPU Load"
                valuePercent={telemetry.cpuUsagePercent}
                detail={`${telemetry.cpuCores} Logical Cores`}
                subDetail={telemetry.cpuModel}
                accent="amber"
              />
              <RadialGauge
                label="RAM Used"
                valuePercent={telemetry.ramUsagePercent}
                detail={`${telemetry.ramUsedGb} / ${telemetry.ramTotalGb} GB`}
                subDetail={`${telemetry.ramFreeGb} GB available`}
                accent="orange"
              />
            </div>
          </div>

          {/* Center: Dominant Circular BOOST & LAUNCH Control */}
          <div className="flex flex-col items-center justify-center py-2">
            <div className="relative flex items-center justify-center">
              {/* Outer subtle guide ring */}
              <svg
                width="244"
                height="244"
                viewBox="0 0 244 244"
                className={`pointer-events-none ${boostLoading ? 'animate-spin-slow' : ''}`}
                aria-hidden="true"
              >
                <circle
                  cx="122"
                  cy="122"
                  r="116"
                  fill="none"
                  stroke="#252930"
                  strokeWidth="2"
                />
                <circle
                  cx="122"
                  cy="122"
                  r="116"
                  fill="none"
                  stroke={boostActive ? '#22C55E' : '#F59E0B'}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={boostActive ? '728 0' : '165 563'}
                  className="transition-all duration-300"
                />
                <circle
                  cx="122"
                  cy="122"
                  r="102"
                  fill="none"
                  stroke={boostActive ? '#22C55E33' : '#EA580C33'}
                  strokeWidth="1"
                  strokeDasharray="6 6"
                />
              </svg>

              <button
                type="button"
                disabled={boostLoading}
                onClick={boostActive ? onRevertBoost : onBoostLaunch}
                className={`absolute flex h-[184px] w-[184px] cursor-pointer flex-col items-center justify-center rounded-full border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0C0E] ${
                  boostActive
                    ? 'border-[#22C55E]/60 bg-[#121D16] text-[#F1F3F5] hover:bg-[#16261C]'
                    : 'border-[#F59E0B]/70 bg-gradient-to-b from-[#1F1A12] to-[#14110C] text-[#F1F3F5] hover:scale-[1.03] hover:border-[#FBBF24]'
                } ${boostLoading ? 'opacity-80 cursor-wait' : ''}`}
              >
                <Power
                  className={`mb-2 h-8 w-8 transition-colors ${
                    boostActive ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-display text-2xl font-bold tracking-[0.04em] text-[#F1F3F5]">
                  {boostLoading
                    ? 'Applying...'
                    : boostActive
                      ? 'Revert Boost'
                      : 'Boost & Launch'}
                </span>
                <span className="mt-1 font-mono-tabular text-[11px] text-[#9197A3]">
                  {boostActive ? 'Click to stand down' : `${profile.maxFps} FPS · ${profile.fbWidth}×${profile.fbHeight}`}
                </span>
              </button>
            </div>
          </div>

          {/* Right: Watcher Toggle + Active Profile + Quick Local Action */}
          <div className="flex flex-col justify-between gap-6 lg:pl-6">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4 border-b border-[#252930] pb-4">
                <div>
                  <div className="text-sm font-medium text-[#F1F3F5]">
                    Auto-boost when BlueStacks opens
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#9197A3]">
                    Watches HD-Player.exe and auto-reverts Windows power plan on exit.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={tweaks.autoWatchOnLaunch}
                  onClick={() => onToggleWatcher(!tweaks.autoWatchOnLaunch)}
                  className={`relative mt-0.5 h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                    tweaks.autoWatchOnLaunch
                      ? 'border-[#F59E0B] bg-[#F59E0B]'
                      : 'border-[#323842] bg-[#0B0C0E]'
                  }`}
                >
                  <span
                    className={`block h-4 w-4 rounded-full bg-[#0B0C0E] transition-transform duration-150 ${
                      tweaks.autoWatchOnLaunch ? 'translate-x-5' : 'translate-x-1 bg-[#9197A3]'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#9197A3]">Active profile</span>
                  <span className="font-medium text-[#F1F3F5] truncate">{activePresetLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#9197A3]">Instance</span>
                  <span className="font-mono-tabular text-[#F1F3F5]">{profile.instanceName}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#9197A3]">Allocation</span>
                  <span className="font-mono-tabular text-[#F1F3F5]">
                    {profile.cpus} cores · {profile.ramMb} MB
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#9197A3]">Backup snapshots</span>
                  <span className="font-mono-tabular text-[#F1F3F5]">{backups.length} saved</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onUndoAll}
                disabled={backups.length === 0}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#323842] bg-[#1B1E23] px-4 text-xs font-medium text-[#F1F3F5] transition-colors hover:border-[#F59E0B]/50 hover:bg-[#20242B] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Undo All
              </button>
              {!telemetry.isWindows && (
                <button
                  type="button"
                  onClick={onOpenLocalKit}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 text-xs font-medium text-[#FBBF24] transition-colors hover:bg-[#F59E0B]/20 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Get Windows Scripts
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Last boost step summary strip */}
        {lastBoostSteps && lastBoostSteps.length > 0 && (
          <div className="relative border-t border-[#252930] bg-[#0B0C0E]/85 px-6 py-4 sm:px-8">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {lastBoostSteps.map((step) => (
                <div key={step.label} className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#F1F3F5]">
                    {step.status === 'done' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E] shrink-0" />
                    ) : step.status === 'preview' ? (
                      <Info className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-[#9197A3] shrink-0" />
                    )}
                    <span className="truncate">{step.label}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#9197A3]">{step.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Auto Hardware Profiler & Pre-Flight Health Check */}
      <section className="grid gap-8 lg:grid-cols-12">
        {/* Auto Hardware Profiler */}
        <div className="flex flex-col rounded-xl border border-[#252930] bg-[#141619] p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold tracking-[0.01em] text-[#F1F3F5]">
                Auto Hardware Profiler
              </h2>
            </div>
            <span className="text-xs text-[#9197A3]">
              {isSimulated ? 'Simulated' : 'Host scan'}
            </span>
          </div>

          <div className="mt-5 divide-y divide-[#252930] text-sm">
            <div className="flex items-center justify-between gap-4 py-3">
              <span className="text-[#9197A3]">Processor cores</span>
              <span className="font-mono-tabular font-medium text-[#F1F3F5]">
                {displayedCores} threads
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <span className="text-[#9197A3]">System memory</span>
              <span className="font-mono-tabular font-medium text-[#F1F3F5]">
                {displayedRamGb} GB RAM
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <span className="text-[#9197A3]">Graphics adapter</span>
              <span className="font-medium text-[#F1F3F5] truncate max-w-[200px]">
                {displayedGpu}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <span className="text-[#9197A3]">Recommended profile</span>
              <span className="font-medium text-[#FBBF24]">
                {PRESET_DEFINITIONS[recommendedPreset].name}
              </span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => onApplyRecommendedPreset(recommendedPreset)}
              className="h-10 cursor-pointer rounded-lg bg-[#F59E0B] px-4 text-xs font-semibold text-[#0B0C0E] transition-colors hover:bg-[#FBBF24] whitespace-nowrap shrink-0"
            >
              Use Recommended Profile
            </button>
          </div>

          {!telemetry.isWindows && (
            <div className="mt-6 border-t border-[#252930] pt-4">
              <div className="mb-2.5 text-xs text-[#9197A3]">
                Preview auto-selection for another PC tier
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0B0C0E] p-1">
                {(
                  [
                    { id: 'auto', label: 'Host' },
                    { id: 'low', label: 'Low-End' },
                    { id: 'mid', label: 'Mid' },
                    { id: 'high', label: 'High-End' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeSimulatedTier(item.id)}
                    className={`flex-1 cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      simulatedTier === item.id
                        ? 'bg-[#20242B] text-[#F1F3F5]'
                        : 'text-[#9197A3] hover:text-[#F1F3F5]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Pre-Flight Health Check */}
        <div className="flex flex-col rounded-xl border border-[#252930] bg-[#141619] p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold tracking-[0.01em] text-[#F1F3F5]">
                Pre-Flight Health Check
              </h2>
            </div>
            <span className="text-xs text-[#9197A3]">
              {telemetry.isWindows ? 'Live Windows checks' : 'Preview · Run locally on Windows'}
            </span>
          </div>

          <div className="mt-5 divide-y divide-[#252930]">
            {healthChecks.map((check) => (
              <div
                key={check.id}
                className="flex flex-col gap-2 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5">{renderHealthIcon(check.status)}</div>
                  <div>
                    <div className="text-sm font-medium text-[#F1F3F5]">{check.title}</div>
                    <p className="mt-1 text-xs leading-relaxed text-[#9197A3]">{check.detail}</p>
                    <p className="mt-1 text-xs text-[#666D7A]">{check.actionHint}</p>
                  </div>
                </div>
                <span
                  className={`shrink-0 text-xs font-medium sm:text-right whitespace-nowrap ${
                    check.status === 'ready'
                      ? 'text-[#22C55E]'
                      : check.status === 'missing'
                        ? 'text-[#EF4444]'
                        : 'text-[#FBBF24]'
                  }`}
                >
                  {check.valueLabel}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-auto pt-5 border-t border-[#252930] flex flex-wrap items-center justify-between gap-3 text-xs text-[#9197A3]">
            <div className="flex items-center gap-2">
              <History className="h-3.5 w-3.5 text-[#666D7A]" aria-hidden="true" />
              <span>
                {backups[0]
                  ? `Last backup: ${new Date(backups[0].createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })} · ${backups[0].triggerLabel}`
                  : 'No backups yet — saved automatically before every boost.'}
              </span>
            </div>
            <span className="font-mono-tabular text-[#666D7A]">bluestacks.conf safe mode</span>
          </div>
        </div>
      </section>
    </div>
  );
}
