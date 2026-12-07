import { useEffect, useState, type MouseEvent } from 'react';
import { X } from 'lucide-react';
import { isTauriEnvironment } from './core/bridge';
import { useZynkStore } from './core/store';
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
    appendConsoleLog,
  } = useZynkStore();

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  useEffect(() => {
    void initRuntime();
  }, [initRuntime]);

  useEffect(() => {
    if (!isTauriEnvironment()) return;
    let unlisten: (() => void) | undefined;

    (async () => {
      const { listen } = await import('@tauri-apps/api/event');
      unlisten = await listen<{ level: string; line: string }>('process-log', (event) => {
        appendConsoleLog(
          event.payload.level === 'stderr' ? 'stderr' : 'stdout',
          event.payload.line
        );
      });
    })();

    return () => {
      if (unlisten) unlisten();
    };
  }, [appendConsoleLog]);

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
      className="flex h-screen w-screen flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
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
      <SettingsModal />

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
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                {extensionOutputModal.title}
              </span>
              <button
                onClick={() => setExtensionOutputModal(null)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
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
