/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Package } from 'lucide-react';
import {
  PRESET_DEFINITIONS,
  type AppStatePayload,
  type BoostActionResult,
  type BoostProfile,
  type PresetId,
  type SimulatedTier,
  type TweakSettings,
} from '../shared/types.ts';
import { BoostView } from './components/BoostView.tsx';
import { ProfilesView } from './components/ProfilesView.tsx';
import { TweaksView } from './components/TweaksView.tsx';
import { LocalKitDrawer } from './components/LocalKitDrawer.tsx';

type TabId = 'boost' | 'profiles' | 'tweaks';

interface ToastMessage {
  id: number;
  tone: 'success' | 'error';
  text: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('boost');
  const [state, setState] = useState<AppStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [boostLoading, setBoostLoading] = useState(false);
  const [lastBoostSteps, setLastBoostSteps] = useState<BoostActionResult['steps'] | null>(null);
  const [simulatedTier, setSimulatedTier] = useState<SimulatedTier>('auto');
  const [kitOpen, setKitOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToast({ id, tone, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error('Unable to reach BS-Boost companion server.');
      const data = (await res.json()) as AppStatePayload;
      setState(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load companion state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchState();
  }, [fetchState]);

  // Poll live CPU & RAM metrics every 2 seconds while Boost tab is visible
  useEffect(() => {
    if (activeTab !== 'boost') return;
    const interval = window.setInterval(async () => {
      if (document.hidden) return;
      try {
        const res = await fetch('/api/telemetry');
        if (!res.ok) return;
        const telemetry = await res.json();
        setState((prev) => (prev ? { ...prev, telemetry } : prev));
      } catch {
        // Ignore transient polling errors
      }
    }, 2000);
    return () => window.clearInterval(interval);
  }, [activeTab]);

  const handleBoostLaunch = async () => {
    setBoostLoading(true);
    try {
      const res = await fetch('/api/boost', { method: 'POST' });
      const data = (await res.json()) as BoostActionResult;
      if (!res.ok) throw new Error('Boost sequence failed.');
      setState(data.updatedState);
      setLastBoostSteps(data.steps);
      showToast(data.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Boost failed.', 'error');
    } finally {
      setBoostLoading(false);
    }
  };

  const handleRevertBoost = async () => {
    try {
      const res = await fetch('/api/boost/revert', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to revert boost.');
      setState(data.state);
      showToast(data.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Revert failed.', 'error');
    }
  };

  const handleToggleWatcher = async (enabled: boolean) => {
    try {
      const res = await fetch('/api/watcher', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update watcher.');
      setState(data.state);
      showToast(data.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Watcher update failed.', 'error');
    }
  };

  const handleSaveProfile = async (profile: BoostProfile, applyToFile: boolean) => {
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...profile, applyToFile }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save profile.');
      setState(data.state);
      showToast(data.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Profile save failed.', 'error');
    }
  };

  const handleApplyRecommendedPreset = async (presetId: Exclude<PresetId, 'custom'>) => {
    if (!state) return;
    const def = PRESET_DEFINITIONS[presetId];
    await handleSaveProfile(
      { ...def.profile, instanceName: state.profile.instanceName },
      state.telemetry.isWindows
    );
  };

  const handleSaveTweaks = async (tweaks: TweakSettings) => {
    try {
      const res = await fetch('/api/tweaks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tweaks),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save tweaks.');
      setState(data.state);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed saving tweaks.', 'error');
    }
  };

  const handleCreateBackup = async (label: string) => {
    try {
      const res = await fetch('/api/backups/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create backup.');
      setState(data.state);
      showToast(`Saved backup snapshot "${label}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup failed.', 'error');
    }
  };

  const handleRestoreBackup = async (id?: string) => {
    try {
      const res = await fetch('/api/backups/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Restore failed.');
      setState(data.state);
      setLastBoostSteps(null);
      showToast(data.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-[#F1F3F5]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#252930] bg-[#0B0C0E]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('boost')}
            className="cursor-pointer font-display text-2xl font-bold tracking-[0.04em] text-[#F1F3F5] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] rounded"
          >
            BS-Boost
          </button>

          {/* Zone 2: 3 concise single-line tabs */}
          <nav className="flex items-center gap-6 sm:gap-8" aria-label="Primary navigation">
            {(
              [
                { id: 'boost', label: 'Boost' },
                { id: 'profiles', label: 'Profiles' },
                { id: 'tweaks', label: 'Tweaks' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative cursor-pointer py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:text-[#FBBF24] ${
                    active ? 'text-[#F1F3F5]' : 'text-[#9197A3] hover:text-[#F1F3F5]'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span
                      className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#F59E0B]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setKitOpen(true)}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-[#F59E0B] px-4 text-xs font-semibold text-[#0B0C0E] transition-colors hover:bg-[#FBBF24] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0C0E]"
            >
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              Local Kit
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {loading ? (
          <div className="space-y-6">
            <div className="h-80 animate-pulse rounded-xl border border-[#252930] bg-[#141619]" />
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="h-64 animate-pulse rounded-xl border border-[#252930] bg-[#141619] lg:col-span-5" />
              <div className="h-64 animate-pulse rounded-xl border border-[#252930] bg-[#141619] lg:col-span-7" />
            </div>
          </div>
        ) : loadError || !state ? (
          <div className="rounded-xl border border-[#252930] bg-[#141619] p-10 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-[#F59E0B]" aria-hidden="true" />
            <h1 className="mt-3 font-display text-2xl font-bold text-[#F1F3F5]">
              Companion Server Unavailable
            </h1>
            <p className="mt-1 text-sm text-[#9197A3]">
              {loadError || 'Start the local companion backend to load hardware telemetry.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void fetchState();
              }}
              className="mt-5 h-10 cursor-pointer rounded-lg bg-[#F59E0B] px-5 text-xs font-semibold text-[#0B0C0E] hover:bg-[#FBBF24]"
            >
              Retry Connection
            </button>
          </div>
        ) : activeTab === 'boost' ? (
          <BoostView
            state={state}
            boostLoading={boostLoading}
            lastBoostSteps={lastBoostSteps}
            simulatedTier={simulatedTier}
            onChangeSimulatedTier={setSimulatedTier}
            onBoostLaunch={handleBoostLaunch}
            onRevertBoost={handleRevertBoost}
            onToggleWatcher={handleToggleWatcher}
            onUndoAll={() => handleRestoreBackup(state.backups[0]?.id)}
            onApplyRecommendedPreset={handleApplyRecommendedPreset}
            onOpenLocalKit={() => setKitOpen(true)}
          />
        ) : activeTab === 'profiles' ? (
          <ProfilesView
            profile={state.profile}
            isWindows={state.telemetry.isWindows}
            onSaveProfile={handleSaveProfile}
          />
        ) : (
          <TweaksView
            tweaks={state.tweaks}
            backups={state.backups}
            onSaveTweaks={handleSaveTweaks}
            onCreateBackup={handleCreateBackup}
            onRestoreBackup={handleRestoreBackup}
          />
        )}
      </main>

      {/* Local PC Kit & .exe Packager Drawer */}
      <LocalKitDrawer open={kitOpen} onClose={() => setKitOpen(false)} />

      {/* Transient Notification Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-2.5 rounded-lg border px-4 py-3 text-xs leading-relaxed shadow-lg ${
            toast.tone === 'error'
              ? 'border-[#EF4444]/50 bg-[#1B1212] text-[#FCA5A5]'
              : 'border-[#323842] bg-[#141619] text-[#F1F3F5]'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#22C55E]" aria-hidden="true" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
