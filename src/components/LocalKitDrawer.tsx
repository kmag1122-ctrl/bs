import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2, Package, Terminal, X } from 'lucide-react';
import type { ScriptId } from '../../shared/types.ts';

interface LocalKitDrawerProps {
  open: boolean;
  onClose: () => void;
}

type DrawerTab = 'scripts' | 'electron' | 'pyinstaller' | 'inno';

interface ScriptMeta {
  id: ScriptId;
  label: string;
  filename: string;
  description: string;
}

const SCRIPT_LIST: ScriptMeta[] = [
  {
    id: 'apply-ps1',
    label: '1-Click Apply & Backup',
    filename: 'bs-boost-apply.ps1',
    description: 'Backs up bluestacks.conf, applies your active preset, sets power plan & GPU preference, and launches HD-Player.exe.',
  },
  {
    id: 'watcher-ps1',
    label: 'Auto-Revert Watcher',
    filename: 'bs-boost-watcher.ps1',
    description: 'Watches for HD-Player.exe in the background, activates boost on launch, and reverts power plan on exit.',
  },
  {
    id: 'undo-bat',
    label: 'Undo All & Restore',
    filename: 'bs-boost-undo.bat',
    description: 'Restores the latest backed-up bluestacks.conf and original Windows power plan GUID.',
  },
  {
    id: 'start-local-bat',
    label: 'Local PC Launcher',
    filename: 'start-local.bat',
    description: 'Runs this full BS-Boost Node.js companion dashboard locally on your Windows PC.',
  },
  {
    id: 'bluestacks-conf',
    label: 'BlueStacks 5 Config Snippet',
    filename: 'bluestacks.conf',
    description: 'Exact key/value lines generated from your current preset and instance.',
  },
];

const PACKAGER_TABS: { id: DrawerTab; label: string; scriptId?: ScriptId }[] = [
  { id: 'scripts', label: 'Scripts' },
  { id: 'electron', label: 'Electron .exe', scriptId: 'electron-main' },
  { id: 'pyinstaller', label: 'PyInstaller', scriptId: 'pyinstaller-tray' },
  { id: 'inno', label: 'Inno Setup', scriptId: 'inno-setup' },
];

export function LocalKitDrawer({ open, onClose }: LocalKitDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('scripts');
  const [selectedScript, setSelectedScript] = useState<ScriptId>('apply-ps1');
  const [scriptContent, setScriptContent] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const tabConfig = PACKAGER_TABS.find((t) => t.id === activeTab);
    const idToLoad = tabConfig?.scriptId ?? selectedScript;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/scripts/${idToLoad}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) {
          setScriptContent(typeof data.content === 'string' ? data.content : '');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setScriptContent('# Unable to load generated script.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeTab, selectedScript]);

  if (!open) return null;

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const downloadId =
    PACKAGER_TABS.find((t) => t.id === activeTab)?.scriptId ?? selectedScript;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Local PC Kit and .exe Packaging"
    >
      <aside
        className="flex h-full w-full max-w-2xl flex-col border-l border-[#252930] bg-[#0B0C0E]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#252930] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Package className="h-5 w-5 text-[#F59E0B]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-2xl font-bold leading-none text-[#F1F3F5]">
                Local PC Kit & .exe Packaging
              </h2>
              <p className="mt-1 text-xs text-[#9197A3]">
                Download real Windows scripts or package BS-Boost into a single .exe installer.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#252930] text-[#9197A3] transition-colors hover:border-[#323842] hover:text-[#F1F3F5]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-[#252930] bg-[#141619] px-6 py-2 overflow-x-auto">
          {PACKAGER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-[#F59E0B] text-[#0B0C0E]'
                  : 'text-[#9197A3] hover:text-[#F1F3F5]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'scripts' && (
            <>
              <div className="divide-y divide-[#252930] rounded-xl border border-[#252930] bg-[#141619]">
                {SCRIPT_LIST.map((item) => {
                  const isActive = selectedScript === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                        isActive ? 'bg-[#191610]' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedScript(item.id)}
                        className="cursor-pointer text-left flex-1 min-w-0"
                      >
                        <div className="flex items-center gap-2 text-sm font-medium text-[#F1F3F5]">
                          <FileCode2
                            className={`h-4 w-4 shrink-0 ${
                              isActive ? 'text-[#F59E0B]' : 'text-[#666D7A]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                          <span className="font-mono-tabular text-[11px] text-[#666D7A]">
                            {item.filename}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#9197A3]">{item.description}</p>
                      </button>
                      <a
                        href={`/api/scripts/${item.id}?download=1`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#323842] bg-[#0B0C0E] px-3 text-xs font-medium text-[#F1F3F5] hover:border-[#F59E0B]/60 hover:text-[#FBBF24] whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download
                      </a>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2 text-xs text-[#9197A3]">
                <div className="flex items-center gap-2 text-sm font-medium text-[#F1F3F5]">
                  <Terminal className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                  How to run on your local Windows PC
                </div>
                <ol className="list-decimal space-y-1 pl-5 leading-relaxed">
                  <li>Download the project folder locally and install Node.js 20+.</li>
                  <li>Double-click <span className="font-mono-tabular text-[#F1F3F5]">start-local.bat</span> to open BS-Boost directly against your Windows hardware.</li>
                  <li>Or run <span className="font-mono-tabular text-[#F1F3F5]">bs-boost-apply.ps1</span> right-clicked as Administrator for standalone 1-click tuning.</li>
                </ol>
              </div>
            </>
          )}

          {activeTab === 'electron' && (
            <div className="space-y-4 text-sm text-[#9197A3]">
              <h3 className="font-display text-xl font-semibold text-[#F1F3F5]">
                Build BS-Boost-Setup.exe (Electron Windows Installer)
              </h3>
              <p className="text-xs leading-relaxed">
                Everything is already pre-configured (<span className="font-mono-tabular text-[#F1F3F5]">electron/main.cjs</span>, <span className="font-mono-tabular text-[#F1F3F5]">electron-builder.json</span>, <span className="font-mono-tabular text-[#F1F3F5]">build-windows-exe.bat</span>, and a Windows GitHub Actions workflow).
              </p>
              <div className="space-y-3 rounded-lg border border-[#252930] bg-[#141619] p-4 text-xs leading-relaxed">
                <div className="font-medium text-[#FBBF24]">Option A — Build in the cloud (no local tools needed)</div>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>Sync or push this app to GitHub.</li>
                  <li>Open the repository’s <strong className="text-[#F1F3F5]">Actions</strong> tab → <strong className="text-[#F1F3F5]">Build Windows .exe Installer</strong>.</li>
                  <li>Click <strong className="text-[#F1F3F5]">Run workflow</strong> and download <span className="font-mono-tabular text-[#F1F3F5]">BS-Boost-Setup-Windows</span> (<span className="font-mono-tabular text-[#F1F3F5]">.exe</span>) from Artifacts.</li>
                </ol>
              </div>
              <div className="space-y-3 rounded-lg border border-[#252930] bg-[#141619] p-4 text-xs leading-relaxed">
                <div className="font-medium text-[#FBBF24]">Option B — 1-click local Windows build</div>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>Install <strong className="text-[#F1F3F5]">Node.js 20+</strong> on your Windows PC.</li>
                  <li>Double-click <span className="font-mono-tabular text-[#F1F3F5]">build-windows-exe.bat</span> in the exported project folder.</li>
                  <li>When finished, the <span className="font-mono-tabular text-[#F1F3F5]">release\</span> folder opens with <span className="font-mono-tabular text-[#F1F3F5]">BS-Boost-Setup.exe</span>.</li>
                </ol>
              </div>
            </div>
          )}

          {activeTab === 'pyinstaller' && (
            <div className="space-y-4 text-sm text-[#9197A3]">
              <h3 className="font-display text-xl font-semibold text-[#F1F3F5]">
                Lightweight System Tray Watcher .exe (PyInstaller)
              </h3>
              <p className="text-xs leading-relaxed">
                Ideal for Potato PCs — uses under 20 MB RAM in the Windows system tray to detect <span className="font-mono-tabular text-[#F1F3F5]">HD-Player.exe</span>, boost CPU priority & power plan, and revert on exit.
              </p>
              <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed">
                <li>
                  Install Python 3.11+ dependencies:
                  <pre className="mt-1.5 overflow-x-auto rounded-lg border border-[#252930] bg-[#141619] p-3 font-mono-tabular text-[11px] text-[#FBBF24]">
                    pip install pystray pillow psutil pyinstaller
                  </pre>
                </li>
                <li>Download <span className="font-mono-tabular text-[#F1F3F5]">bs-boost-tray.py</span> below.</li>
                <li>
                  Compile into a single background executable with no console window:
                  <pre className="mt-1.5 overflow-x-auto rounded-lg border border-[#252930] bg-[#141619] p-3 font-mono-tabular text-[11px] text-[#FBBF24]">
                    pyinstaller --onefile --noconsole --name BS-Boost-Watcher bs-boost-tray.py
                  </pre>
                </li>
                <li>Find your ready-to-run binary in <span className="font-mono-tabular text-[#F1F3F5]">dist\BS-Boost-Watcher.exe</span>.</li>
              </ol>
            </div>
          )}

          {activeTab === 'inno' && (
            <div className="space-y-4 text-sm text-[#9197A3]">
              <h3 className="font-display text-xl font-semibold text-[#F1F3F5]">
                Single Installer Setup Wizard (Inno Setup)
              </h3>
              <p className="text-xs leading-relaxed">
                Bundles your compiled <span className="font-mono-tabular text-[#F1F3F5]">BS-Boost.exe</span> together with the PowerShell watcher, apply script, and Undo All shortcut into <span className="font-mono-tabular text-[#F1F3F5]">BS-Boost-Setup.exe</span>.
              </p>
              <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed">
                <li>Install free Inno Setup 6 on Windows.</li>
                <li>Download <span className="font-mono-tabular text-[#F1F3F5]">bs-boost-setup.iss</span> below into your project root.</li>
                <li>Place your built executable in <span className="font-mono-tabular text-[#F1F3F5]">dist\BS-Boost.exe</span> and downloaded scripts inside <span className="font-mono-tabular text-[#F1F3F5]">scripts\</span>.</li>
                <li>Open <span className="font-mono-tabular text-[#F1F3F5]">bs-boost-setup.iss</span> in Inno Setup Compiler and press <strong className="text-[#F1F3F5]">Build → Compile</strong>.</li>
              </ol>
            </div>
          )}

          {/* Code Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#9197A3]">
                Generated source preview
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(scriptContent, downloadId)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#323842] bg-[#141619] px-2.5 text-xs text-[#F1F3F5] hover:border-[#F59E0B]/60 whitespace-nowrap"
                >
                  {copiedKey === downloadId ? (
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
                <a
                  href={`/api/scripts/${downloadId}?download=1`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#F59E0B] px-3 text-xs font-semibold text-[#0B0C0E] hover:bg-[#FBBF24] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download File
                </a>
              </div>
            </div>

            <pre className="max-h-72 overflow-auto rounded-lg border border-[#252930] bg-[#141619] p-4 font-mono-tabular text-[11px] leading-relaxed text-[#E2E6EC]">
              {loading ? 'Generating file...' : scriptContent}
            </pre>
          </div>
        </div>
      </aside>
    </div>
  );
}
