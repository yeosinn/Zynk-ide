import { Component, useEffect, useState, type ErrorInfo, type MouseEvent, type ReactNode } from 'react';
import { Copy, CornerDownLeft, X } from 'lucide-react';
import { isTauriEnvironment } from './core/bridge';
import { useT } from './core/i18n';
import { useZynkStore } from './core/store';
import { insertAtActiveMonacoCursor } from './components/ZynkMonacoEditor';

class SafeBoundary extends Component<
  { children: ReactNode; label?: string },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode; label?: string }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || String(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[SafeBoundary:${this.props.label ?? 'ui'}]`, error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-red-300">
          <div className="font-semibold">Error en {this.props.label ?? 'interfaz'}</div>
          <div className="max-w-md font-mono text-[11px] opacity-80">{this.state.message}</div>
          <button
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="rounded border border-white/15 bg-white/5 px-3 py-1 text-[11px] text-white hover:bg-white/10"
          >
            Reintentar
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
import { TitleBar } from './components/TitleBar';
import { ActivityRail } from './components/ActivityRail';
import { StatusBar } from './components/StatusBar';
import { EditorView } from './features/workspace/EditorView';
import { ExtensionsView } from './features/extensions/ExtensionsView';
import { LearnView } from './features/learn/LearnView';
import { SocialView } from './features/social/SocialView';
import { LandingView } from './features/landing/LandingView';
import { CommandPalette } from './components/CommandPalette';
import { QuickFileOpenModal } from './components/QuickFileOpenModal';
import { GitCloneModal } from './components/GitCloneModal';
import { SettingsModal } from './components/SettingsModal';
import { ToastStack } from './components/ToastStack';
import {
  CONTEXT_ICONS,
  ContextMenu,
  type ContextMenuItem,
  type ContextMenuState,
} from './components/ContextMenu';

export function App() {
  const {
    view,
    runtimeBooted,
    learnSubView,
    workspaceRoot,
    workspaceActiveFile,
    workspaceSplitFile,
    workspaceFileContents,
    ideSettings,
    extensionOutputModal,
    initRuntime,
    setCommandPaletteOpen,
    setQuickOpenOpen,
    setSettingsOpen,
    setExtensionOutputModal,
    toggleConsole,
    toggleZenMode,
    toggleEditorRightPanel,
    runCurrentMissionCode,
    runCurrentWorkspaceFile,
    saveCurrentWorkspaceFile,
    saveAllDirtyFiles,
    openLocalFolder,
    handleLaunchTarget,
    appendConsoleLog,
    pushToast,
  } = useZynkStore();
  const t = useT();

  const startResize = (
    dir: 'East' | 'North' | 'NorthWest' | 'South' | 'SouthEast' | 'SouthWest' | 'West'
  ) => (e: MouseEvent) => {
    if (!isTauriEnvironment() || e.button !== 0) return;
    e.preventDefault();
    void import('@tauri-apps/api/window').then(({ getCurrentWindow }) =>
      getCurrentWindow().startResizeDragging(dir)
    );
  };

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  useEffect(() => {
    void initRuntime();
  }, [initRuntime]);

  useEffect(() => {
    if (!isTauriEnvironment()) return;
    let unlisten: (() => void) | undefined;
    let unlistenTarget: (() => void) | undefined;

    (async () => {
      const { listen } = await import('@tauri-apps/api/event');
      unlisten = await listen<{ level: string; line: string }>('process-log', (event) => {
        appendConsoleLog(
          event.payload.level === 'stderr' ? 'stderr' : 'stdout',
          event.payload.line
        );
      });
      unlistenTarget = await listen<{ workspaceRoot: string; filePath?: string | null }>(
        'zynk-open-target',
        (event) => {
          void handleLaunchTarget(event.payload);
        }
      );
    })();

    return () => {
      if (unlisten) unlisten();
      if (unlistenTarget) unlistenTarget();
    };
  }, [appendConsoleLog, handleLaunchTarget]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(true);
      } else if (key === 'p') {
        e.preventDefault();
        setQuickOpenOpen(true);
      } else if (key === 'i') {
        e.preventDefault();
        toggleEditorRightPanel();
      } else if (e.key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
      } else if (key === 'j') {
        e.preventDefault();
        toggleConsole();
      } else if (e.key === '\\') {
        e.preventDefault();
        toggleZenMode();
      } else if (key === 'o') {
        e.preventDefault();
        void openLocalFolder();
      } else if (key === 's' && view === 'editor') {
        e.preventDefault();
        void saveCurrentWorkspaceFile();
      } else if (e.key === 'Enter') {
        if (view === 'learn' && learnSubView === 'studio') {
          e.preventDefault();
          void runCurrentMissionCode();
        } else if (view === 'editor') {
          e.preventDefault();
          void runCurrentWorkspaceFile();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    view,
    learnSubView,
    setCommandPaletteOpen,
    setQuickOpenOpen,
    setSettingsOpen,
    toggleConsole,
    toggleZenMode,
    toggleEditorRightPanel,
    runCurrentMissionCode,
    runCurrentWorkspaceFile,
    saveCurrentWorkspaceFile,
    openLocalFolder,
  ]);

  // VS Code-style Auto-Save modes (afterDelay, onFocusChange, onWindowChange)
  useEffect(() => {
    const mode = ideSettings.autoSave;
    if (mode === 'off') return;

    if (mode === 'afterDelay') {
      const delay = Math.max(250, ideSettings.autoSaveDelayMs || 800);
      const timer = window.setTimeout(() => {
        void saveAllDirtyFiles(true);
      }, delay);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [workspaceFileContents, ideSettings.autoSave, ideSettings.autoSaveDelayMs, saveAllDirtyFiles]);

  useEffect(() => {
    const mode = ideSettings.autoSave;
    if (mode === 'off') return;
    const flush = () => {
      void saveAllDirtyFiles(true);
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    if (mode === 'onWindowChange' || mode === 'afterDelay') {
      window.addEventListener('blur', flush);
      document.addEventListener('visibilitychange', onVis);
      return () => {
        window.removeEventListener('blur', flush);
        document.removeEventListener('visibilitychange', onVis);
      };
    }
    return undefined;
  }, [ideSettings.autoSave, saveAllDirtyFiles]);

  useEffect(() => {
    if (ideSettings.autoSave === 'onFocusChange') {
      void saveAllDirtyFiles(true);
    }
  }, [workspaceActiveFile, workspaceSplitFile, ideSettings.autoSave, saveAllDirtyFiles]);

  const handleGlobalContextMenu = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    // Allow Monaco's built-in context menu and standard text field selection menus
    if (target?.closest('.monaco-editor, input, textarea, [contenteditable="true"], .xterm')) {
      return;
    }
    e.preventDefault();

    const items: ContextMenuItem[] = [
      ...(workspaceRoot
        ? [
            {
              id: 'ctx-quick-open',
              label: 'Ir al archivo...',
              hint: 'Ctrl+P',
              icon: CONTEXT_ICONS.FileSearch,
              onClick: () => setQuickOpenOpen(true),
            },
          ]
        : []),
      {
        id: 'ctx-palette',
        label: 'Paleta de comandos',
        hint: 'Ctrl+K',
        icon: CONTEXT_ICONS.Terminal,
        onClick: () => setCommandPaletteOpen(true),
      },
      {
        id: 'ctx-toggle-term',
        label: 'Mostrar / ocultar Terminal',
        hint: 'Ctrl+J',
        icon: CONTEXT_ICONS.Terminal,
        onClick: toggleConsole,
      },
    ];
    setContextMenu({ x: e.clientX, y: e.clientY, items });
  };

  return (
    <div
      onContextMenu={handleGlobalContextMenu}
      className="relative flex h-screen w-screen flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      {/* Frameless Desktop Window Perimeter Resize Handles */}
      {isTauriEnvironment() && (
        <>
          <div onMouseDown={startResize('North')} className="fixed left-3 right-12 top-0 z-[80] h-[3px] cursor-ns-resize" />
          <div onMouseDown={startResize('South')} className="fixed bottom-0 left-3 right-3 z-[80] h-[4px] cursor-ns-resize" />
          <div onMouseDown={startResize('West')} className="fixed bottom-3 left-0 top-9 z-[80] w-[4px] cursor-ew-resize" />
          <div onMouseDown={startResize('East')} className="fixed bottom-3 right-0 top-9 z-[80] w-[4px] cursor-ew-resize" />
          <div onMouseDown={startResize('NorthWest')} className="fixed left-0 top-0 z-[81] h-2 w-2 cursor-nwse-resize" />
          <div onMouseDown={startResize('SouthWest')} className="fixed bottom-0 left-0 z-[81] h-2.5 w-2.5 cursor-nesw-resize" />
          <div onMouseDown={startResize('SouthEast')} className="fixed bottom-0 right-0 z-[81] h-2.5 w-2.5 cursor-nwse-resize" />
        </>
      )}

      {/* Boot Splash Screen while desktop/web runtime hydrates */}
      {!runtimeBooted && (
        <div
          className="fixed inset-0 z-[95] flex flex-col items-center justify-center overflow-hidden px-6 select-none"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            backgroundImage:
              'radial-gradient(ellipse 65% 50% at 50% 35%, rgba(99, 102, 241, 0.22), rgba(16, 185, 129, 0.05) 48%, transparent 78%)',
          }}
        >
          {/* Ambient radial dot backdrop */}
          <div
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                'radial-gradient(rgba(148, 163, 184, 0.24) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
              maskImage: 'radial-gradient(ellipse at center, black 25%, transparent 72%)',
              WebkitMaskImage: 'radial-gradient(ellipse at center, black 25%, transparent 72%)',
            }}
          />

          <div className="relative flex flex-col items-center gap-6">
            <div className="animate-zynk-float relative flex h-16 w-16 items-center justify-center rounded-2xl border border-indigo-400/35 bg-gradient-to-br from-indigo-500/20 via-indigo-500/10 to-emerald-500/10 shadow-[0_0_55px_rgba(99,102,241,0.28)] backdrop-blur-md">
              <div className="pointer-events-none absolute -inset-1 rounded-2xl border border-indigo-400/20 blur-[2px]" />
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" className="relative text-indigo-300">
                <rect x="2.5" y="2.5" width="19" height="19" rx="4.5" stroke="currentColor" strokeWidth="1.6" opacity="0.45" />
                <path d="M7.5 8H16.5L8 16H16.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>

            <div className="space-y-1 text-center">
              <div className="flex items-center justify-center gap-2">
                <h1 className="bg-gradient-to-r from-[var(--text-primary)] via-[var(--text-primary)] to-indigo-400 bg-clip-text text-2xl font-bold tracking-tight text-transparent">
                  ZynkIDE
                </h1>
                <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-indigo-200">
                  v0.8.1
                </span>
              </div>
              <p className="text-[11.5px] text-[var(--text-muted)]">
                Native Rust · Monaco IntelliSense · AI Agent
              </p>
            </div>

            <div className="flex w-64 flex-col items-center gap-2.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full border border-white/[0.06] bg-white/[0.04] p-[1px]">
                <div className="animate-zynk-shimmer h-full w-2/5 rounded-full bg-gradient-to-r from-indigo-500 via-sky-400 to-emerald-400 shadow-[0_0_12px_rgba(99,102,241,0.65)]" />
              </div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">{t.loadingBoot}</p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
              {['Rust Core', 'Monaco LSP', 'SSH Multiplexed', 'Groq & Local IA'].map((pill) => (
                <span
                  key={pill}
                  className="rounded-full border px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'rgba(255, 255, 255, 0.025)',
                  }}
                >
                  {pill}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      <TitleBar />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {view !== 'landing' && <ActivityRail />}

        <main className="min-w-0 flex-1 overflow-hidden">
          {view === 'landing' && <LandingView />}
          {view === 'editor' && (
            <EditorView
              onOpenContextMenu={(x, y, items) => setContextMenu({ x, y, items })}
            />
          )}
          {view === 'extensions' && <ExtensionsView />}
          {view === 'learn' && <LearnView />}
          {view === 'social' && <SocialView />}
        </main>
      </div>

      {view !== 'landing' && <StatusBar />}
      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />
      <CommandPalette />
      <QuickFileOpenModal />
      <GitCloneModal />
      <SafeBoundary label="Ajustes">
        <SettingsModal />
      </SafeBoundary>

      {/* Extension Output Viewer Modal */}
      {extensionOutputModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-[2px]"
          onClick={() => setExtensionOutputModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-lg border p-4"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {extensionOutputModal.title}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    void navigator.clipboard.writeText(extensionOutputModal.content);
                    pushToast('success', 'Salida copiada al portapapeles');
                  }}
                  className="flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-1 text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Copy className="h-3 w-3" />
                  Copiar
                </button>
                {view === 'editor' && workspaceActiveFile && (
                  <button
                    onClick={() => {
                      insertAtActiveMonacoCursor(extensionOutputModal.content);
                      setExtensionOutputModal(null);
                      pushToast('success', 'Insertado en el archivo activo');
                    }}
                    className="flex items-center gap-1 rounded bg-indigo-600 px-2 py-1 text-[10.5px] font-medium text-white hover:bg-indigo-500"
                  >
                    <CornerDownLeft className="h-3 w-3" />
                    Insertar
                  </button>
                )}
                <button
                  onClick={() => setExtensionOutputModal(null)}
                  className="ml-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <pre
              className="selectable-text max-h-72 overflow-auto rounded border p-3 font-mono text-xs text-[var(--text-primary)]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {extensionOutputModal.content}
            </pre>
          </div>
        </div>
      )}

      <ToastStack />
    </div>
  );
}

export default App;
