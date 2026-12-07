import { useEffect, useState, type MouseEvent } from 'react';
import {
  ArrowDownCircle,
  BookOpen,
  Code2,
  Copy,
  EyeOff,
  FlaskConical,
  GitFork,
  Minus,
  Play,
  Save,
  Search,
  Settings,
  Sparkles,
  Square,
  Users,
  X,
} from 'lucide-react';
import { isTauriEnvironment } from '../core/bridge';
import { useZynkStore } from '../core/store';

export function TitleBar() {
  const {
    view,
    learnSubView,
    isRunning,
    pureCodeMode,
    editorRightOpen,
    workspaceRoot,
    workspaceActiveFile,
    workspaceFileContents,
    workspaceSavedContents,
    updateAvailable,
    updateDownloading,
    setView,
    setCommandPaletteOpen,
    setSettingsOpen,
    setGitCloneOpen,
    toggleEditorRightPanel,
    installAppUpdate,
    runCurrentMissionCode,
    runCurrentMissionTests,
    runCurrentWorkspaceFile,
    saveCurrentWorkspaceFile,
    getActiveMission,
  } = useZynkStore();

  const [maximized, setMaximized] = useState(false);
  const windowHandleRef = useState<{
    win: Awaited<ReturnType<typeof import('@tauri-apps/api/window')['getCurrentWindow']>> | null;
  }>(() => ({ win: null }))[0];

  useEffect(() => {
    if (!isTauriEnvironment()) return;
    let unlisten: (() => void) | undefined;

    (async () => {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const win = getCurrentWindow();
      windowHandleRef.win = win;
      setMaximized(await win.isMaximized());
      unlisten = await win.onResized(async () => {
        setMaximized(await win.isMaximized());
      });
    })();

    return () => {
      if (unlisten) unlisten();
    };
  }, [windowHandleRef]);

  const handleMinimize = async () => {
    if (!isTauriEnvironment()) return;
    const win = windowHandleRef.win ?? (await import('@tauri-apps/api/window')).getCurrentWindow();
    await win.minimize();
  };

  const handleToggleMaximize = async () => {
    if (!isTauriEnvironment()) return;
    const win = windowHandleRef.win ?? (await import('@tauri-apps/api/window')).getCurrentWindow();
    await win.toggleMaximize();
    setMaximized(await win.isMaximized());
  };

  const handleClose = async () => {
    if (!isTauriEnvironment()) return;
    const win = windowHandleRef.win ?? (await import('@tauri-apps/api/window')).getCurrentWindow();
    await win.close();
  };

  const handleDragMouseDown = (e: MouseEvent<HTMLElement>) => {
    if (!isTauriEnvironment() || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select, a, [data-no-drag="true"]')) {
      return;
    }
    const win = windowHandleRef.win;
    if (!win) return;
    if (e.detail === 2) {
      void handleToggleMaximize();
      return;
    }
    void win.startDragging();
  };

  const mission = getActiveMission();
  const folderName = workspaceRoot ? workspaceRoot.split(/[/\\]/).pop() : null;
  const activeFileName = workspaceActiveFile
    ? workspaceActiveFile.split(/[/\\]/).pop()
    : null;
  const isWorkspaceDirty = Boolean(
    workspaceActiveFile &&
      workspaceFileContents[workspaceActiveFile] !== workspaceSavedContents[workspaceActiveFile]
  );

  return (
    <header
      data-tauri-drag-region
      onMouseDown={handleDragMouseDown}
      className="flex h-9 shrink-0 select-none items-center justify-between border-b pl-3 pr-0"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Left: Brand Mark (opens Landing) + Mode Switcher + Breadcrumb */}
      <div data-tauri-drag-region className="flex min-w-0 items-center gap-2.5">
        <button
          onClick={() => setView('landing')}
          className="flex items-center gap-2 rounded px-1 py-0.5 transition hover:bg-white/[0.06]"
          title="Ver Landing Open Source de ZynkIDE"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            className="shrink-0 text-indigo-400"
          >
            <rect
              x="2.5"
              y="2.5"
              width="19"
              height="19"
              rx="4"
              stroke="currentColor"
              strokeWidth="1.75"
              opacity="0.45"
            />
            <path
              d="M7.5 8H16.5L8 16H16.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="text-xs font-semibold tracking-tight text-[var(--text-primary)]">
            ZynkIDE
          </span>
        </button>

        <div
          className="ml-1 hidden items-center gap-0.5 rounded-md border p-0.5 text-[11px] sm:flex"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <button
            onClick={() => setView('editor')}
            className={`flex items-center gap-1 rounded px-2 py-0.5 transition ${
              view === 'editor' || view === 'extensions'
                ? 'bg-white/[0.08] font-medium text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            <Code2 className="h-3 w-3 text-indigo-400" />
            IDE
          </button>
          <button
            onClick={() => setView('learn')}
            className={`flex items-center gap-1 rounded px-2 py-0.5 transition ${
              view === 'learn'
                ? 'bg-white/[0.08] font-medium text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            <BookOpen className="h-3 w-3 text-emerald-400" />
            Aprender
          </button>
          <button
            onClick={() => setView('social')}
            className={`flex items-center gap-1 rounded px-2 py-0.5 transition ${
              view === 'social'
                ? 'bg-white/[0.08] font-medium text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            <Users className="h-3 w-3 text-sky-400" />
            Social
          </button>
        </div>

        <span className="pointer-events-none truncate text-[11px] text-[var(--text-muted)]">
          {view === 'landing' && 'Open Source Showcase'}
          {view === 'extensions' && 'Extensiones & Marketplace'}
          {view === 'social' && 'Comunidad Dev'}
          {view === 'learn' &&
            (learnSubView === 'studio' ? `Aprender / ${mission.title}` : 'Rutas interactivas')}
          {view === 'editor' &&
            (folderName
              ? `${folderName}${activeFileName ? ` / ${activeFileName}` : ''}`
              : 'Sin proyecto')}
        </span>
      </div>

      {/* Drag Spacer */}
      <div data-tauri-drag-region className="h-full min-w-[24px] flex-1" />

      {/* Center: Command Search Trigger */}
      <button
        onClick={() => setCommandPaletteOpen(true)}
        className="hidden h-6 w-64 shrink-0 items-center justify-between rounded-md border px-2.5 text-[11px] text-[var(--text-muted)] transition hover:border-indigo-500/40 hover:text-[var(--text-secondary)] lg:flex"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <span className="flex items-center gap-1.5">
          <Search className="h-3 w-3" />
          Archivo, comando o misión...
        </span>
        <kbd className="font-mono text-[10px] opacity-75">Ctrl+K</kbd>
      </button>

      {/* Drag Spacer */}
      <div data-tauri-drag-region className="h-full min-w-[24px] flex-1" />

      {/* Right: Contextual Actions + Settings + Updater Badge + Window Controls */}
      <div data-tauri-drag-region className="flex h-full items-center">
        {updateAvailable && (
          <button
            onClick={() => void installAppUpdate()}
            disabled={updateDownloading}
            className="mr-2 flex h-6 items-center gap-1 rounded bg-emerald-600/90 px-2 text-[10.5px] font-medium text-white hover:bg-emerald-500 disabled:opacity-60"
            title={`Actualizar a v${updateAvailable.version} y reiniciar`}
          >
            <ArrowDownCircle className="h-3 w-3" />
            {updateDownloading ? 'Instalando...' : `v${updateAvailable.version}`}
          </button>
        )}

        {view === 'editor' && (
          <div className="mr-2 flex items-center gap-1">
            <button
              onClick={() => setGitCloneOpen(true)}
              className="flex h-6 items-center gap-1 rounded px-2 text-[11px] text-[var(--text-muted)] transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
              title="Clonar repositorio de GitHub"
            >
              <GitFork className="h-3 w-3" />
              <span className="hidden md:inline">Clonar</span>
            </button>

            <button
              onClick={toggleEditorRightPanel}
              className={`flex h-6 items-center gap-1 rounded px-2 text-[11px] transition hover:bg-white/[0.06] ${
                pureCodeMode
                  ? 'text-[var(--text-muted)]'
                  : editorRightOpen
                    ? 'bg-indigo-500/15 text-indigo-300'
                    : 'text-[var(--text-secondary)]'
              }`}
              title="Mostrar / ocultar Agente IA (Ctrl+I)"
            >
              {pureCodeMode ? (
                <>
                  <EyeOff className="h-3 w-3" />
                  <span className="hidden sm:inline">Sin IA</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3 w-3" />
                  <span className="hidden sm:inline">{editorRightOpen ? 'IA' : 'Mostrar IA'}</span>
                </>
              )}
            </button>
          </div>
        )}

        {view === 'learn' && learnSubView === 'studio' && (
          <div className="mr-2 flex items-center gap-1">
            <button
              onClick={() => void runCurrentMissionCode()}
              disabled={isRunning}
              className="flex h-6 items-center gap-1.5 rounded px-2 text-[11px] text-[var(--text-secondary)] transition hover:bg-white/[0.06] hover:text-[var(--text-primary)] disabled:opacity-40"
              title="Ejecutar (Ctrl+Enter)"
            >
              <Play className="h-3 w-3 text-emerald-400" />
              Run
            </button>
            <button
              onClick={() => void runCurrentMissionTests()}
              disabled={isRunning}
              className="flex h-6 items-center gap-1.5 rounded bg-indigo-600/90 px-2.5 text-[11px] font-medium text-white transition hover:bg-indigo-500 disabled:opacity-40"
            >
              <FlaskConical className="h-3 w-3" />
              Test
            </button>
          </div>
        )}

        {view === 'editor' && workspaceActiveFile && (
          <div className="mr-2 flex items-center gap-1">
            <button
              onClick={() => void saveCurrentWorkspaceFile()}
              className={`flex h-6 items-center gap-1 rounded px-2 text-[11px] transition hover:bg-white/[0.06] ${
                isWorkspaceDirty ? 'text-amber-400' : 'text-[var(--text-muted)]'
              }`}
              title="Guardar (Ctrl+S)"
            >
              <Save className="h-3 w-3" />
              {isWorkspaceDirty ? 'Guardar' : 'Guardado'}
            </button>
            <button
              onClick={() => void runCurrentWorkspaceFile()}
              disabled={isRunning}
              className="flex h-6 items-center gap-1.5 rounded bg-indigo-600/90 px-2.5 text-[11px] font-medium text-white transition hover:bg-indigo-500 disabled:opacity-40"
              title="Ejecutar archivo (Ctrl+Enter)"
            >
              <Play className="h-3 w-3" />
              Run
            </button>
          </div>
        )}

        <button
          onClick={() => setSettingsOpen(true)}
          className="mr-1.5 flex h-6 items-center gap-1 rounded px-2 text-[11px] text-[var(--text-muted)] transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
          title="Ajustes del IDE (Ctrl+,)"
        >
          <Settings className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Ajustes</span>
        </button>

        {/* Custom Window Controls (shown on Desktop or compact) */}
        {isTauriEnvironment() && (
          <div className="flex h-full items-center border-l" style={{ borderColor: 'var(--border-hairline)' }}>
            <button
              onClick={() => void handleMinimize()}
              className="flex h-full w-10 items-center justify-center text-[var(--text-muted)] transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
              aria-label="Minimizar"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => void handleToggleMaximize()}
              className="flex h-full w-10 items-center justify-center text-[var(--text-muted)] transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
              aria-label="Maximizar"
            >
              {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
            </button>
            <button
              onClick={() => void handleClose()}
              className="flex h-full w-10 items-center justify-center text-[var(--text-muted)] transition hover:bg-red-500/80 hover:text-white"
              aria-label="Cerrar"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
