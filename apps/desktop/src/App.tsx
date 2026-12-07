import { useEffect } from 'react';
import { isTauriEnvironment } from './core/bridge';
import { useZynkStore } from './core/store';
import { TitleBar } from './components/TitleBar';
import { ActivityRail } from './components/ActivityRail';
import { StatusBar } from './components/StatusBar';
import { EditorView } from './features/workspace/EditorView';
import { ExtensionsView } from './features/extensions/ExtensionsView';
import { LearnView } from './features/learn/LearnView';
import { SocialView } from './features/social/SocialView';
import { CommandPalette } from './components/CommandPalette';
import { QuickFileOpenModal } from './components/QuickFileOpenModal';
import { GitCloneModal } from './components/GitCloneModal';
import { SettingsModal } from './components/SettingsModal';
import { ToastStack } from './components/ToastStack';

export function App() {
  const {
    view,
    learnSubView,
    initRuntime,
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
    appendConsoleLog,
  } = useZynkStore();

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

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <TitleBar />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <ActivityRail />

        <main className="min-w-0 flex-1 overflow-hidden">
          {view === 'editor' && <EditorView />}
          {view === 'extensions' && <ExtensionsView />}
          {view === 'learn' && <LearnView />}
          {view === 'social' && <SocialView />}
        </main>
      </div>

      <StatusBar />
      <CommandPalette />
      <QuickFileOpenModal />
      <GitCloneModal />
      <SettingsModal />
      <ToastStack />
    </div>
  );
}

export default App;
