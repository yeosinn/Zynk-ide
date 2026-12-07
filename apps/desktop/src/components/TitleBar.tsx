import { useEffect, useState, type MouseEvent } from 'react';
import {
  ArrowDownCircle,
  Blocks,
  BookOpen,
  ChevronDown,
  Code2,
  Copy,
  ExternalLink,
  EyeOff,
  FlaskConical,
  FolderOpen,
  GitFork,
  LogOut,
  Minus,
  Palette,
  Play,
  Power,
  Save,
  Search,
  Sparkles,
  Square,
  Users,
  X,
} from 'lucide-react';
import { isTauriEnvironment } from '../core/bridge';
import { useT } from '../core/i18n';
import { useZynkStore } from '../core/store';

export function TitleBar() {
  const {
    view,
    learnSubView,
    isRunning,
    pureCodeMode,
    editorRightOpen,
    workspaceRoot,
    recentWorkspaces,
    workspaceActiveFile,
    workspaceFileContents,
    workspaceSavedContents,
    sshConnected,
    sshWorkspaceMode,
    sshCurrentFolder,
    updateAvailable,
    updateDownloading,
    installedExtensions,
    disabledExtensionIds,
    extensionCommands,
    themes,
    themeId,
    loadedSnippetsCount,
    setView,
    setCommandPaletteOpen,
    setGitCloneOpen,
    openLocalFolder,
    closeWorkspace,
    toggleEditorRightPanel,
    toggleExtensionEnabled,
    setThemeById,
    installAppUpdate,
    runCurrentMissionCode,
    runCurrentMissionTests,
    runCurrentWorkspaceFile,
    saveCurrentWorkspaceFile,
    getActiveMission,
  } = useZynkStore();
  const t = useT();

  const [maximized, setMaximized] = useState(false);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [extMenuOpen, setExtMenuOpen] = useState(false);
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

  useEffect(() => {
    if (!projectMenuOpen && !extMenuOpen) return;
    const onClose = () => {
      setProjectMenuOpen(false);
      setExtMenuOpen(false);
    };
    window.addEventListener('click', onClose);
    return () => window.removeEventListener('click', onClose);
  }, [projectMenuOpen, extMenuOpen]);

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
    if (target?.closest('button, input, select, textarea, a, [data-no-drag="true"]')) {
      return;
    }
    e.preventDefault();
    if (e.detail >= 2) {
      void handleToggleMaximize();
      return;
    }
    const win = windowHandleRef.win;
    if (win) {
      void win.startDragging();
      return;
    }
    void import('@tauri-apps/api/window').then(({ getCurrentWindow }) =>
      getCurrentWindow().startDragging()
    );
  };

  const mission = getActiveMission();
  const folderName = workspaceRoot
    ? workspaceRoot.split(/[/\\]/).pop()
    : sshConnected && sshWorkspaceMode
      ? `SSH:${sshCurrentFolder}`
      : null;
  const activeFileName = workspaceActiveFile
    ? workspaceActiveFile.split(/[/\\]/).pop()
    : null;
  const isWorkspaceDirty = Boolean(
    workspaceActiveFile &&
      workspaceFileContents[workspaceActiveFile] !== workspaceSavedContents[workspaceActiveFile]
  );

  return (
    <header
      onMouseDown={handleDragMouseDown}
      className="flex h-9 shrink-0 select-none items-center justify-between border-b pl-3 pr-0"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Left: Brand Mark (opens Landing) + Mode Switcher + Breadcrumb */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          onClick={() =>
            setView(isTauriEnvironment() ? 'editor' : view === 'landing' ? 'editor' : 'landing')
          }
          className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded px-1 py-0.5 transition hover:bg-white/[0.06]"
          title={isTauriEnvironment() ? 'ZynkIDE' : 'ZynkIDE / Showcase'}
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
          className="ml-1 hidden shrink-0 items-center gap-0.5 rounded-md border p-0.5 text-[11px] sm:flex"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <button
            onClick={() => setView('editor')}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 py-0.5 transition ${
              view === 'editor' || view === 'extensions'
                ? 'bg-white/[0.08] font-medium text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            <Code2 className="h-3 w-3 text-indigo-400" />
            {t.navIde}
          </button>
          <button
            onClick={() => setView('learn')}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 py-0.5 transition ${
              view === 'learn'
                ? 'bg-white/[0.08] font-medium text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            <BookOpen className="h-3 w-3 text-emerald-400" />
            {t.navLearn}
          </button>
          <button
            onClick={() => setView('social')}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 py-0.5 transition ${
              view === 'social'
                ? 'bg-white/[0.08] font-medium text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            <Users className="h-3 w-3 text-sky-400" />
            {t.navSocial}
          </button>
        </div>

        {view === 'editor' ? (
          <div className="relative" data-no-drag="true" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setProjectMenuOpen((v) => !v)}
              className="flex max-w-[260px] items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
              title={t.switchProject}
            >
              <span className="truncate">
                {folderName
                  ? `${folderName}${activeFileName ? ` / ${activeFileName}` : ''}`
                  : t.noProject}
              </span>
              <ChevronDown className="h-3 w-3 shrink-0 opacity-65" />
            </button>

            {projectMenuOpen && (
              <div
                className="fixed left-14 top-10 z-[95] w-72 rounded-xl border p-1.5 text-xs shadow-2xl"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {t.switchProject}
                </div>
                {isTauriEnvironment() && (
                  <button
                    onClick={() => {
                      setProjectMenuOpen(false);
                      void openLocalFolder();
                    }}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left transition hover:bg-white/[0.06]"
                  >
                    <span className="flex items-center gap-2">
                      <FolderOpen className="h-3.5 w-3.5 text-indigo-400" />
                      {t.openFolderAction}
                    </span>
                    <kbd className="font-mono text-[10px] text-[var(--text-muted)]">Ctrl+O</kbd>
                  </button>
                )}
                <button
                  onClick={() => {
                    setProjectMenuOpen(false);
                    setGitCloneOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left transition hover:bg-white/[0.06]"
                >
                  <GitFork className="h-3.5 w-3.5 text-sky-400" />
                  <span>{t.cloneBtn} GitHub...</span>
                </button>
                {(workspaceRoot || (sshConnected && sshWorkspaceMode)) && (
                  <button
                    onClick={() => {
                      setProjectMenuOpen(false);
                      closeWorkspace();
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-amber-300 transition hover:bg-white/[0.06]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{t.closeProjectAction}</span>
                  </button>
                )}

                {recentWorkspaces.length > 0 && (
                  <div className="mt-1.5 border-t pt-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {t.recentProjects}
                    </div>
                    <div className="max-h-48 space-y-0.5 overflow-y-auto">
                      {recentWorkspaces.slice(0, 7).map((item) => {
                        const isActive = item.path === workspaceRoot;
                        return (
                          <button
                            key={item.path}
                            onClick={() => {
                              setProjectMenuOpen(false);
                              if (!isActive) void openLocalFolder(item.path);
                            }}
                            className={`flex w-full flex-col rounded-md px-2.5 py-1.5 text-left transition ${
                              isActive
                                ? 'bg-indigo-500/15 text-indigo-300'
                                : 'hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="truncate font-medium">{item.name}</span>
                            <span className="truncate font-mono text-[9.5px] text-[var(--text-muted)]">
                              {item.path}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <span className="pointer-events-none truncate text-[11px] text-[var(--text-muted)]">
            {view === 'landing' && 'Open Source'}
            {view === 'extensions' && t.navExt}
            {view === 'social' && t.navSocial}
            {view === 'learn' &&
              (learnSubView === 'studio' ? `${t.navLearn} / ${mission.title}` : t.navLearn)}
          </span>
        )}
      </div>

      {/* Drag Spacer */}
      <div className="h-full min-w-[24px] flex-1" />

      {/* Center: Command Search Trigger */}
      <button
        onClick={() => setCommandPaletteOpen(true)}
        className="hidden h-6 w-64 shrink-0 items-center justify-between whitespace-nowrap rounded-md border px-2.5 text-[11px] text-[var(--text-muted)] transition hover:border-indigo-500/40 hover:text-[var(--text-secondary)] lg:flex"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <span className="flex items-center gap-1.5 truncate">
          <Search className="h-3 w-3 shrink-0" />
          <span className="truncate">{t.searchPlaceholder}</span>
        </span>
        <kbd className="font-mono text-[10px] opacity-75">Ctrl+K</kbd>
      </button>

      {/* Drag Spacer */}
      <div className="h-full min-w-[24px] flex-1" />

      {/* Right: Contextual Actions + Updater Badge + Window Controls */}
      <div className="flex h-full shrink-0 items-center">
        {updateAvailable && (
          <button
            onClick={() => void installAppUpdate()}
            disabled={updateDownloading}
            className="mr-2 flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded bg-emerald-600/90 px-2 text-[10.5px] font-medium text-white hover:bg-emerald-500 disabled:opacity-60"
            title={`v${updateAvailable.version}`}
          >
            <ArrowDownCircle className="h-3 w-3" />
            {updateDownloading ? '...' : `v${updateAvailable.version}`}
          </button>
        )}

        {view === 'editor' && (
          <div className="mr-2 flex shrink-0 items-center gap-1">
            {!workspaceRoot && !(sshConnected && sshWorkspaceMode) && (
              <button
                onClick={() => setGitCloneOpen(true)}
                className="flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 text-[11px] text-[var(--text-muted)] transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
                title="GitHub"
              >
                <GitFork className="h-3 w-3" />
                <span className="hidden md:inline">{t.cloneBtn}</span>
              </button>
            )}

            <div className="relative" onClick={(e) => e.stopPropagation()} data-no-drag="true">
              <button
                onClick={() => {
                  setProjectMenuOpen(false);
                  setExtMenuOpen((v) => !v);
                }}
                className={`flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 text-[11px] transition hover:bg-white/[0.06] ${
                  extMenuOpen
                    ? 'bg-indigo-500/20 text-indigo-200'
                    : 'text-[var(--text-secondary)]'
                }`}
                title="Ver y ejecutar extensiones instaladas"
              >
                <Blocks className="h-3 w-3 shrink-0 text-indigo-300" />
                <span className="hidden sm:inline">Ext</span>
                <span className="rounded bg-white/[0.08] px-1 font-mono text-[9.5px] text-[var(--text-muted)]">
                  {installedExtensions.filter((e) => !disabledExtensionIds.includes(e.manifest.id)).length}
                </span>
              </button>

              {extMenuOpen && (
                <div
                  className="absolute right-0 top-8 z-50 w-80 overflow-hidden rounded-lg border shadow-2xl"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div
                    className="flex items-center justify-between border-b px-3 py-2 text-[11px]"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <span className="font-semibold text-[var(--text-primary)]">
                      Extensiones ({installedExtensions.length})
                    </span>
                    <button
                      onClick={() => {
                        setExtMenuOpen(false);
                        setView('extensions');
                      }}
                      className="flex items-center gap-1 text-[10.5px] text-indigo-400 hover:underline"
                    >
                      Marketplace
                      <ExternalLink className="h-2.5 w-2.5" />
                    </button>
                  </div>

                  <div className="max-h-80 space-y-1.5 overflow-y-auto p-2 text-xs">
                    {installedExtensions.length === 0 ? (
                      <div className="space-y-2 p-3 text-center text-[11px] text-[var(--text-muted)]">
                        <p>No tienes extensiones instaladas todavía.</p>
                        <button
                          onClick={() => {
                            setExtMenuOpen(false);
                            setView('extensions');
                          }}
                          className="rounded bg-indigo-600 px-3 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
                        >
                          Explorar Marketplace
                        </button>
                      </div>
                    ) : (
                      installedExtensions.map((ext) => {
                        const enabled = !disabledExtensionIds.includes(ext.manifest.id);
                        const cmds = extensionCommands.filter(
                          (c) => c.extensionId === ext.manifest.id
                        );
                        const extThemes = themes.filter((th) =>
                          th.id.startsWith(`ext-${ext.manifest.id}-`)
                        );
                        const hasSnippets = (ext.manifest.contributes?.snippets?.length ?? 0) > 0;
                        const hasSkills = (ext.manifest.contributes?.skills?.length ?? 0) > 0;

                        return (
                          <div
                            key={ext.manifest.id}
                            className="space-y-1.5 rounded-md border p-2.5"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-hairline)',
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="truncate text-[11.5px] font-semibold text-[var(--text-primary)]">
                                  {ext.manifest.name}
                                </div>
                                <div className="truncate font-mono text-[9.5px] text-[var(--text-muted)]">
                                  v{ext.manifest.version} · {ext.manifest.category || 'commands'}
                                </div>
                              </div>
                              <button
                                onClick={() => void toggleExtensionEnabled(ext.manifest.id)}
                                className={`flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium ${
                                  enabled
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : 'border border-[var(--border-hairline)] text-[var(--text-muted)]'
                                }`}
                                title={enabled ? 'Pausar extensión' : 'Activar extensión'}
                              >
                                <Power className="h-2.5 w-2.5" />
                                {enabled ? 'Activa' : 'Pausada'}
                              </button>
                            </div>

                            {enabled && cmds.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {cmds.map((cmd) => (
                                  <button
                                    key={cmd.id}
                                    onClick={() => {
                                      setExtMenuOpen(false);
                                      void cmd.run();
                                    }}
                                    className="flex items-center gap-1 rounded border border-indigo-500/35 bg-indigo-500/10 px-2 py-0.5 text-[10.5px] text-indigo-200 transition hover:bg-indigo-500/25"
                                  >
                                    <Play className="h-2.5 w-2.5 shrink-0 text-indigo-400" />
                                    <span className="truncate max-w-[210px]">{cmd.title}</span>
                                  </button>
                                ))}
                              </div>
                            )}

                            {enabled && extThemes.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {extThemes.map((th) => (
                                  <button
                                    key={th.id}
                                    onClick={() => setThemeById(th.id)}
                                    className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] ${
                                      themeId === th.id
                                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                                        : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                    }`}
                                  >
                                    <Palette className="h-2.5 w-2.5" />
                                    {th.name}
                                  </button>
                                ))}
                              </div>
                            )}

                            {enabled && cmds.length === 0 && extThemes.length === 0 && (
                              <div className="text-[10px] text-[var(--text-muted)]">
                                {hasSnippets
                                  ? 'Snippets activos al escribir en el editor'
                                  : hasSkills
                                    ? 'Skill IA disponible en el panel derecho'
                                    : 'Activa en segundo plano'}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div
                    className="flex items-center justify-between border-t px-3 py-1.5 font-mono text-[10px] text-[var(--text-muted)]"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                  >
                    <span>
                      {extensionCommands.length} comandos · {loadedSnippetsCount} snippets
                    </span>
                    <button
                      onClick={() => {
                        setExtMenuOpen(false);
                        setView('extensions');
                      }}
                      className="text-indigo-400 hover:underline"
                    >
                      Instalar más
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={toggleEditorRightPanel}
              className={`flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 text-[11px] transition hover:bg-white/[0.06] ${
                pureCodeMode
                  ? 'text-[var(--text-muted)]'
                  : editorRightOpen
                    ? 'bg-indigo-500/15 text-indigo-300'
                    : 'text-[var(--text-secondary)]'
              }`}
              title="Ctrl+I"
            >
              {pureCodeMode ? (
                <>
                  <EyeOff className="h-3 w-3 shrink-0" />
                  <span className="hidden sm:inline">{t.noAi}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3 w-3 shrink-0" />
                  <span className="hidden sm:inline">{editorRightOpen ? t.aiActive : t.showAi}</span>
                </>
              )}
            </button>
          </div>
        )}

        {view === 'learn' && learnSubView === 'studio' && (
          <div className="mr-2 flex shrink-0 items-center gap-1">
            <button
              onClick={() => void runCurrentMissionCode()}
              disabled={isRunning}
              className="flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2 text-[11px] text-[var(--text-secondary)] transition hover:bg-white/[0.06] hover:text-[var(--text-primary)] disabled:opacity-40"
              title="Ctrl+Enter"
            >
              <Play className="h-3 w-3 text-emerald-400" />
              {t.run}
            </button>
            <button
              onClick={() => void runCurrentMissionTests()}
              disabled={isRunning}
              className="flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded bg-indigo-600/90 px-2.5 text-[11px] font-medium text-white transition hover:bg-indigo-500 disabled:opacity-40"
            >
              <FlaskConical className="h-3 w-3" />
              {t.test}
            </button>
          </div>
        )}

        {view === 'editor' && workspaceActiveFile && (
          <div className="mr-2 flex shrink-0 items-center gap-1">
            <button
              onClick={() => void saveCurrentWorkspaceFile()}
              className={`flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 text-[11px] transition hover:bg-white/[0.06] ${
                isWorkspaceDirty ? 'text-amber-400' : 'text-[var(--text-muted)]'
              }`}
              title="Ctrl+S"
            >
              <Save className="h-3 w-3 shrink-0" />
              {isWorkspaceDirty ? t.save : t.saved}
            </button>
            <button
              onClick={() => void runCurrentWorkspaceFile()}
              disabled={isRunning}
              className="flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded bg-indigo-600/90 px-2.5 text-[11px] font-medium text-white transition hover:bg-indigo-500 disabled:opacity-40"
              title="Ctrl+Enter"
            >
              <Play className="h-3 w-3 shrink-0" />
              {t.run}
            </button>
          </div>
        )}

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
