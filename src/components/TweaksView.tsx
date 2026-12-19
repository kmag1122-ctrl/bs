import { useEffect, useState } from 'react';
import { History, Plus, RotateCcw, Save, Shield, Trash2 } from 'lucide-react';
import type { BackupSnapshot, TweakSettings } from '../../shared/types.ts';

interface TweaksViewProps {
  tweaks: TweakSettings;
  backups: BackupSnapshot[];
  onSaveTweaks: (next: TweakSettings) => Promise<void>;
  onCreateBackup: (label: string) => Promise<void>;
  onRestoreBackup: (id?: string) => Promise<void>;
}

const EXE_REGEX = /^[a-zA-Z0-9._-]{1,48}\.exe$/i;

const QUICK_SUGGESTIONS = ['chrome.exe', 'msedge.exe', 'Discord.exe', 'OneDrive.exe', 'Steam.exe', 'Spotify.exe'];

export function TweaksView({
  tweaks,
  backups,
  onSaveTweaks,
  onCreateBackup,
  onRestoreBackup,
}: TweaksViewProps) {
  const [draft, setDraft] = useState<TweakSettings>(tweaks);
  const [newExe, setNewExe] = useState('');
  const [exeError, setExeError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(tweaks);
  }, [tweaks]);

  const toggleFlag = async (key: Exclude<keyof TweakSettings, 'appsToPause'>) => {
    const next: TweakSettings = { ...draft, [key]: !draft[key] };
    setDraft(next);
    setSaving(true);
    try {
      await onSaveTweaks(next);
    } finally {
      setSaving(false);
    }
  };

  const addExe = async (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    const normalized = trimmed.toLowerCase().endsWith('.exe') ? trimmed : `${trimmed}.exe`;
    if (!EXE_REGEX.test(normalized)) {
      setExeError('Use a valid Windows executable name like browser.exe');
      return;
    }
    if (draft.appsToPause.some((item) => item.toLowerCase() === normalized.toLowerCase())) {
      setExeError(`${normalized} is already in your pause list.`);
      return;
    }
    setExeError(null);
    const next: TweakSettings = {
      ...draft,
      appsToPause: [...draft.appsToPause, normalized],
    };
    setDraft(next);
    setNewExe('');
    await onSaveTweaks(next);
  };

  const removeExe = async (target: string) => {
    const next: TweakSettings = {
      ...draft,
      appsToPause: draft.appsToPause.filter((item) => item !== target),
    };
    setDraft(next);
    await onSaveTweaks(next);
  };

  const tweakItems: {
    key: Exclude<keyof TweakSettings, 'appsToPause'>;
    title: string;
    description: string;
    scope: string;
  }[] = [
    {
      key: 'gameMode',
      title: 'Windows Game Mode',
      description: 'Enables AutoGameModeEnabled so Windows prioritizes foreground frames.',
      scope: 'HKCU\\Software\\Microsoft\\GameBar',
    },
    {
      key: 'highPerformancePower',
      title: 'High Performance Power Plan',
      description: 'Prevents CPU down-clocking while BlueStacks is active and reverts on exit.',
      scope: 'powercfg /setactive',
    },
    {
      key: 'forceDedicatedGpu',
      title: 'Dedicated GPU Forcing (HD-Player.exe)',
      description: 'Sets GpuPreference=2 so Windows Graphics Settings picks your discrete GPU.',
      scope: 'DirectX UserGpuPreferences',
    },
    {
      key: 'highCpuPriority',
      title: 'High CPU Priority on Launch',
      description: 'Raises HD-Player.exe scheduling priority automatically when detected.',
      scope: 'ProcessPriorityClass.High',
    },
    {
      key: 'clearStandbyRam',
      title: 'Standby RAM Cleanup',
      description: 'Releases idle memory handles before launching BlueStacks on low-RAM PCs.',
      scope: 'Memory trim routine',
    },
    {
      key: 'autoWatchOnLaunch',
      title: 'Game Mode Watcher (Auto-Revert)',
      description: 'Monitors HD-Player.exe silently and restores normal Windows settings on close.',
      scope: 'bs-boost-watcher.ps1',
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[0.01em] text-[#F1F3F5]">
            System Tweaks
          </h1>
          <p className="mt-1 text-sm text-[#9197A3]">
            Select Windows optimizations and background apps to pause whenever BlueStacks 5 launches.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onCreateBackup('Manual Restore Point')}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#323842] bg-[#141619] px-4 text-xs font-medium text-[#F1F3F5] transition-colors hover:border-[#F59E0B]/50 hover:bg-[#1B1E23] whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save Snapshot
          </button>
          <button
            type="button"
            disabled={backups.length === 0}
            onClick={() => onRestoreBackup(backups[0]?.id)}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#F59E0B] px-4 text-xs font-semibold text-[#0B0C0E] transition-colors hover:bg-[#FBBF24] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Undo All
          </button>
        </div>
      </div>

      <section className="grid gap-8 lg:grid-cols-12">
        {/* Checkboxes for Windows Tweaks */}
        <div className="rounded-xl border border-[#252930] bg-[#141619] p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#252930] pb-4">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-[#F1F3F5]">
                Windows Optimization Checks
              </h2>
            </div>
            {saving && <span className="text-xs text-[#9197A3]">Saving...</span>}
          </div>

          <div className="divide-y divide-[#252930]">
            {tweakItems.map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-start justify-between gap-4 py-4 first:pt-4 last:pb-1"
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={draft[item.key]}
                    onChange={() => toggleFlag(item.key)}
                    className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[#F59E0B]"
                  />
                  <div>
                    <div className="text-sm font-medium text-[#F1F3F5]">{item.title}</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#9197A3]">
                      {item.description}
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline font-mono-tabular text-[11px] text-[#666D7A] whitespace-nowrap shrink-0">
                  {item.scope}
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Background Apps to Close */}
        <div className="flex flex-col rounded-xl border border-[#252930] bg-[#141619] p-6 lg:col-span-5">
          <div className="border-b border-[#252930] pb-4">
            <h2 className="font-display text-xl font-semibold text-[#F1F3F5]">
              Background Apps to Pause
            </h2>
            <p className="mt-0.5 text-xs text-[#9197A3]">
              Processes closed automatically when BlueStacks launches via watcher or apply script.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void addExe(newExe);
            }}
            className="mt-4 flex gap-2"
          >
            <input
              type="text"
              value={newExe}
              onChange={(e) => {
                setNewExe(e.target.value);
                if (exeError) setExeError(null);
              }}
              placeholder="e.g. chrome.exe"
              aria-label="Executable name to pause"
              className="h-10 flex-1 rounded-lg border border-[#323842] bg-[#0B0C0E] px-3 font-mono-tabular text-xs text-[#F1F3F5] placeholder:text-[#666D7A] focus:border-[#F59E0B] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#323842] bg-[#1B1E23] px-3 text-xs font-medium text-[#F1F3F5] transition-colors hover:border-[#F59E0B]/60 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add
            </button>
          </form>

          {exeError && <p className="mt-2 text-xs text-[#EF4444]">{exeError}</p>}

          <div className="mt-4 divide-y divide-[#252930]">
            {draft.appsToPause.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#666D7A]">
                No background apps listed yet. Add an executable above.
              </p>
            ) : (
              draft.appsToPause.map((proc) => (
                <div
                  key={proc}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <span className="font-mono-tabular text-[#F1F3F5]">{proc}</span>
                  <button
                    type="button"
                    onClick={() => removeExe(proc)}
                    aria-label={`Remove ${proc}`}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#9197A3] transition-colors hover:bg-[#1B1E23] hover:text-[#EF4444]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="mt-auto pt-4 border-t border-[#252930]">
            <div className="text-[11px] text-[#666D7A] mb-2">Quick add</div>
            <div className="flex flex-wrap gap-2">
              {QUICK_SUGGESTIONS.filter(
                (s) => !draft.appsToPause.some((a) => a.toLowerCase() === s.toLowerCase())
              ).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => void addExe(name)}
                  className="cursor-pointer text-xs text-[#9197A3] underline decoration-[#323842] underline-offset-4 transition-colors hover:text-[#FBBF24] hover:decoration-[#F59E0B]"
                >
                  + {name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Safe Backup & Restore History */}
      <section className="rounded-xl border border-[#252930] bg-[#141619] p-6">
        <div className="flex items-center justify-between gap-4 border-b border-[#252930] pb-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
            <h2 className="font-display text-xl font-semibold text-[#F1F3F5]">
              Safe Backup & Restore History
            </h2>
          </div>
          <span className="font-mono-tabular text-xs text-[#9197A3]">
            {backups.length} snapshot{backups.length === 1 ? '' : 's'}
          </span>
        </div>

        {backups.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-[#9197A3]">
              No restore snapshots recorded yet.
            </p>
            <p className="mt-1 text-xs text-[#666D7A]">
              BS-Boost automatically saves a backup before running Boost & Launch or updating profiles.
            </p>
            <button
              type="button"
              onClick={() => onCreateBackup('Initial Baseline Snapshot')}
              className="mt-4 h-9 cursor-pointer rounded-lg border border-[#323842] bg-[#1B1E23] px-4 text-xs font-medium text-[#F1F3F5] hover:border-[#F59E0B]/50"
            >
              Create Baseline Snapshot
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#252930] text-[#666D7A]">
                  <th className="py-3 pr-4 font-medium">Snapshot</th>
                  <th className="py-3 pr-4 font-medium">Instance</th>
                  <th className="py-3 pr-4 font-medium">Profile Summary</th>
                  <th className="py-3 pr-4 font-medium">Saved</th>
                  <th className="py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252930]">
                {backups.map((snap) => (
                  <tr key={snap.id} className="hover:bg-[#1B1E23]/60">
                    <td className="py-3 pr-4 font-medium text-[#F1F3F5] whitespace-nowrap">
                      {snap.triggerLabel}
                    </td>
                    <td className="py-3 pr-4 font-mono-tabular text-[#9197A3] whitespace-nowrap">
                      {snap.instanceName}
                    </td>
                    <td className="py-3 pr-4 font-mono-tabular text-[#9197A3] whitespace-nowrap">
                      {snap.summary}
                    </td>
                    <td className="py-3 pr-4 font-mono-tabular text-[#666D7A] whitespace-nowrap">
                      {new Date(snap.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onRestoreBackup(snap.id)}
                        className="cursor-pointer font-medium text-[#FBBF24] hover:text-[#FDE68A]"
                      >
                        Restore
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
