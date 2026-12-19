import { useEffect, useState } from 'react';
import { Copy, Check, Download, Save, SlidersHorizontal } from 'lucide-react';
import {
  PRESET_DEFINITIONS,
  RESOLUTION_OPTIONS,
  buildBlueStacksConfLines,
  type BlueStacksInstance,
  type BoostProfile,
  type GraphicsRenderer,
  type PresetId,
} from '../../shared/types.ts';

interface ProfilesViewProps {
  profile: BoostProfile;
  isWindows: boolean;
  onSaveProfile: (profile: BoostProfile, applyToFile: boolean) => Promise<void>;
}

const FPS_STEPS: BoostProfile['maxFps'][] = [60, 90, 120, 240];
const INSTANCES: BlueStacksInstance[] = ['Nougat32', 'Pie64', 'Nougat64', 'Rvc64'];
const RENDERERS: { id: GraphicsRenderer; label: string; note: string }[] = [
  { id: 'gl', label: 'OpenGL', note: 'Best low-end stability' },
  { id: 'dx', label: 'DirectX', note: 'Legacy Windows GPUs' },
  { id: 'vulkan', label: 'Vulkan', note: 'Modern 120–240 FPS' },
];

export function ProfilesView({ profile, isWindows, onSaveProfile }: ProfilesViewProps) {
  const [draft, setDraft] = useState<BoostProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const confLines = buildBlueStacksConfLines(draft);
  const confText = confLines.join('\n');

  const selectPreset = (presetId: Exclude<PresetId, 'custom'>) => {
    const def = PRESET_DEFINITIONS[presetId];
    setDraft({
      ...def.profile,
      instanceName: draft.instanceName,
    });
  };

  const updateField = <K extends keyof BoostProfile>(key: K, value: BoostProfile[K]) => {
    setDraft((prev) => ({
      ...prev,
      [key]: value,
      presetId: key === 'instanceName' ? prev.presetId : 'custom',
    }));
  };

  const handleSave = async (applyToFile: boolean) => {
    setSaving(true);
    try {
      await onSaveProfile(draft, applyToFile);
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(confText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDownloadConf = () => {
    const blob = new Blob(
      [
        `# BS-Boost BlueStacks 5 Preset (${draft.presetId} · ${draft.instanceName})\r\n`,
        `# Target: C:\\ProgramData\\BlueStacks_nxt\\bluestacks.conf\r\n\r\n`,
        confLines.join('\r\n'),
        '\r\n',
      ],
      { type: 'text/plain;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bluestacks-${draft.presetId}-${draft.instanceName}.conf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const fpsIndex = Math.max(0, FPS_STEPS.indexOf(draft.maxFps));

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[0.01em] text-[#F1F3F5]">
            BlueStacks 5 Profiles
          </h1>
          <p className="mt-1 text-sm text-[#9197A3]">
            Tune CPU, RAM, FPS cap, resolution, and renderer before generating a safe bluestacks.conf update.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadConf}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#323842] bg-[#141619] px-4 text-xs font-medium text-[#F1F3F5] transition-colors hover:border-[#F59E0B]/50 hover:bg-[#1B1E23] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download .conf
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(isWindows)}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#F59E0B] px-4 text-xs font-semibold text-[#0B0C0E] transition-colors hover:bg-[#FBBF24] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving
              ? 'Saving...'
              : isWindows
                ? 'Backup & Apply'
                : 'Save Preset'}
          </button>
        </div>
      </div>

      {/* Preset Selector Row */}
      <section className="grid gap-4 md:grid-cols-3">
        {(['potato', 'balanced', 'competitive'] as const).map((presetKey) => {
          const def = PRESET_DEFINITIONS[presetKey];
          const isSelected = draft.presetId === presetKey;
          return (
            <button
              key={presetKey}
              type="button"
              onClick={() => selectPreset(presetKey)}
              className={`cursor-pointer rounded-xl border p-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                isSelected
                  ? 'border-[#F59E0B] bg-[#191610]'
                  : 'border-[#252930] bg-[#141619] hover:border-[#323842] hover:bg-[#1B1E23]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xl font-semibold text-[#F1F3F5]">
                  {def.name}
                </span>
                {isSelected && (
                  <span className="text-xs font-medium text-[#FBBF24] whitespace-nowrap">
                    Selected
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9197A3]">{def.tagline}</p>
              <div className="mt-4 pt-3 border-t border-[#252930] font-mono-tabular text-xs text-[#F1F3F5]">
                {def.profile.cpus} cores · {def.profile.ramMb} MB · {def.profile.maxFps} FPS ·{' '}
                {def.profile.fbWidth}×{def.profile.fbHeight}
              </div>
              <div className="mt-1 text-[11px] text-[#666D7A]">{def.recommendedFor}</div>
            </button>
          );
        })}
      </section>

      {/* Main Editor + Live Config Diff */}
      <section className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-6 rounded-xl border border-[#252930] bg-[#141619] p-6 lg:col-span-7">
          <div className="flex items-center gap-2 border-b border-[#252930] pb-4">
            <SlidersHorizontal className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
            <h2 className="font-display text-xl font-semibold text-[#F1F3F5]">
              Instance Parameters
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            {/* Preset dropdown */}
            <label className="block space-y-2">
              <span className="text-xs font-medium text-[#9197A3]">Preset</span>
              <select
                value={draft.presetId}
                onChange={(e) => {
                  const val = e.target.value as PresetId;
                  if (val !== 'custom') selectPreset(val);
                }}
                className="h-10 w-full rounded-lg border border-[#323842] bg-[#0B0C0E] px-3 text-sm text-[#F1F3F5] focus:border-[#F59E0B] focus:outline-none"
              >
                <option value="potato">Potato PC (Max Stability)</option>
                <option value="balanced">Balanced</option>
                <option value="competitive">Competitive (120–240 FPS)</option>
                <option value="custom">Custom Manual Tuning</option>
              </select>
            </label>

            {/* Instance selector */}
            <label className="block space-y-2">
              <span className="text-xs font-medium text-[#9197A3]">BlueStacks 5 Instance</span>
              <select
                value={draft.instanceName}
                onChange={(e) =>
                  updateField('instanceName', e.target.value as BlueStacksInstance)
                }
                className="h-10 w-full rounded-lg border border-[#323842] bg-[#0B0C0E] px-3 font-mono-tabular text-sm text-[#F1F3F5] focus:border-[#F59E0B] focus:outline-none"
              >
                {INSTANCES.map((inst) => (
                  <option key={inst} value={inst}>
                    {inst}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* FPS Cap Slider */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#9197A3]">FPS cap</span>
              <span className="font-mono-tabular text-sm font-semibold text-[#FBBF24]">
                {draft.maxFps} FPS
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={FPS_STEPS.length - 1}
              step={1}
              value={fpsIndex}
              onChange={(e) => {
                const nextFps = FPS_STEPS[Number(e.target.value)] ?? 60;
                updateField('maxFps', nextFps);
                setDraft((prev) => ({
                  ...prev,
                  maxFps: nextFps,
                  enableHighFps: nextFps > 60,
                  presetId: 'custom',
                }));
              }}
              className="bs-slider"
            />
            <div className="flex justify-between font-mono-tabular text-[11px] text-[#666D7A]">
              {FPS_STEPS.map((fps) => (
                <button
                  key={fps}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      maxFps: fps,
                      enableHighFps: fps > 60,
                      presetId: 'custom',
                    }))
                  }
                  className={`cursor-pointer transition-colors ${
                    draft.maxFps === fps ? 'text-[#FBBF24] font-semibold' : 'hover:text-[#F1F3F5]'
                  }`}
                >
                  {fps} FPS
                </button>
              ))}
            </div>
          </div>

          {/* CPU & RAM Sliders */}
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9197A3]">CPU allocation</span>
                <span className="font-mono-tabular text-sm text-[#F1F3F5]">
                  {draft.cpus} cores
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={1}
                value={draft.cpus}
                onChange={(e) => updateField('cpus', Number(e.target.value))}
                className="bs-slider"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9197A3]">RAM allocation</span>
                <span className="font-mono-tabular text-sm text-[#F1F3F5]">
                  {draft.ramMb} MB
                </span>
              </div>
              <input
                type="range"
                min={1024}
                max={8192}
                step={512}
                value={draft.ramMb}
                onChange={(e) => updateField('ramMb', Number(e.target.value))}
                className="bs-slider"
              />
            </div>
          </div>

          {/* Resolution & DPI */}
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-xs font-medium text-[#9197A3]">Resolution</span>
              <select
                value={`${draft.fbWidth}x${draft.fbHeight}`}
                onChange={(e) => {
                  const [w, h] = e.target.value.split('x').map(Number);
                  setDraft((prev) => ({
                    ...prev,
                    fbWidth: w,
                    fbHeight: h,
                    presetId: 'custom',
                  }));
                }}
                className="h-10 w-full rounded-lg border border-[#323842] bg-[#0B0C0E] px-3 text-sm text-[#F1F3F5] focus:border-[#F59E0B] focus:outline-none"
              >
                {RESOLUTION_OPTIONS.map((res) => (
                  <option key={res.label} value={`${res.width}x${res.height}`}>
                    {res.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-2">
              <span className="text-xs font-medium text-[#9197A3]">Pixel density (DPI)</span>
              <select
                value={draft.dpi}
                onChange={(e) =>
                  updateField('dpi', Number(e.target.value) as BoostProfile['dpi'])
                }
                className="h-10 w-full rounded-lg border border-[#323842] bg-[#0B0C0E] px-3 font-mono-tabular text-sm text-[#F1F3F5] focus:border-[#F59E0B] focus:outline-none"
              >
                <option value={160}>160 DPI (Low / Stable)</option>
                <option value={240}>240 DPI (Standard)</option>
                <option value={320}>320 DPI (Sharp)</option>
              </select>
            </label>
          </div>

          {/* Graphics Renderer Segmented Buttons */}
          <div className="space-y-2.5">
            <span className="text-xs font-medium text-[#9197A3]">Graphics renderer</span>
            <div className="grid gap-2 sm:grid-cols-3">
              {RENDERERS.map((r) => {
                const active = draft.graphicsRenderer === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => updateField('graphicsRenderer', r.id)}
                    className={`cursor-pointer rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#F59E0B] bg-[#191610] text-[#F1F3F5]'
                        : 'border-[#252930] bg-[#0B0C0E] text-[#9197A3] hover:border-[#323842] hover:text-[#F1F3F5]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-[#F1F3F5]">{r.label}</div>
                    <div className="mt-0.5 text-[11px] text-[#666D7A]">{r.note}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ASTC & High FPS row */}
          <div className="grid gap-5 sm:grid-cols-2 pt-1 border-t border-[#252930]">
            <label className="block space-y-2 pt-2">
              <span className="text-xs font-medium text-[#9197A3]">ASTC texture decoding</span>
              <select
                value={draft.astcTexture}
                onChange={(e) =>
                  updateField('astcTexture', e.target.value as BoostProfile['astcTexture'])
                }
                className="h-10 w-full rounded-lg border border-[#323842] bg-[#0B0C0E] px-3 text-sm text-[#F1F3F5] focus:border-[#F59E0B] focus:outline-none"
              >
                <option value="disabled">Disabled (Lowest RAM / Potato PC)</option>
                <option value="software">Software Decoding</option>
                <option value="hardware">Hardware Decoding</option>
              </select>
            </label>

            <label className="flex items-center justify-between gap-4 pt-6 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-[#F1F3F5]">Unlock High Frame Rate</div>
                <div className="text-[11px] text-[#666D7A]">Required for 90–240 FPS</div>
              </div>
              <input
                type="checkbox"
                checked={draft.enableHighFps}
                onChange={(e) => updateField('enableHighFps', e.target.checked)}
                className="h-4 w-4 accent-[#F59E0B] cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Live bluestacks.conf Output */}
        <div className="flex flex-col rounded-xl border border-[#252930] bg-[#141619] p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-3 border-b border-[#252930] pb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F1F3F5]">
                bluestacks.conf Preview
              </h2>
              <p className="mt-0.5 font-mono-tabular text-[11px] text-[#666D7A]">
                C:\ProgramData\BlueStacks_nxt\bluestacks.conf
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#323842] bg-[#0B0C0E] px-2.5 text-xs text-[#F1F3F5] transition-colors hover:border-[#F59E0B]/50 whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>

          <pre className="mt-4 flex-1 overflow-x-auto rounded-lg border border-[#252930] bg-[#0B0C0E] p-4 font-mono-tabular text-xs leading-6 text-[#E2E6EC]">
            {confLines.map((line) => (
              <div key={line} className="whitespace-pre">
                <span className="text-[#9197A3]">{line.split('=')[0]}</span>
                <span className="text-[#666D7A]">=</span>
                <span className="text-[#FBBF24]">{line.split('=')[1]}</span>
              </div>
            ))}
          </pre>

          <p className="mt-4 text-xs leading-relaxed text-[#9197A3]">
            Close <span className="font-mono-tabular text-[#F1F3F5]">HD-Player.exe</span> completely
            before applying changes so BlueStacks does not overwrite these keys on exit.
          </p>
        </div>
      </section>
    </div>
  );
}
