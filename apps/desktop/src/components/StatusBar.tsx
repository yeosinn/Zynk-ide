import {
  AlertCircle,
  AlertTriangle,
  Cloud,
  Cpu,
  EyeOff,
  GitBranch,
  Palette,
  Save,
  Server,
  Shapes,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { languageFromFilename } from '../core/monacoSetup';
import { useZynkStore } from '../core/store';

export function StatusBar() {
  const {
    view,
    learnSubView,
    iconStyle,
    pureCodeMode,
    lspServers,
    gitSummary,
    diagnostics,
    cursorPosition,
    workspaceActiveFile,
    activeTab,
    loadedSnippetsCount,
    appInfo,
    currentUser,
    aiConfig,
    ideSettings,
    sshConnected,
    sshCurrentFolder,
    extensionCommands,
    extensionStatusBadges,
    getActiveTheme,
    cycleTheme,
    setIconStyle,
    setPureCodeMode,
    setIdeSidebarTab,
    setSettingsOpen,
    setView,
  } = useZynkStore();

  const theme = getActiveTheme();
  const inLearnStudio = view === 'learn' && learnSubView === 'studio';
  const activeFilename =
    view === 'editor' ? workspaceActiveFile : inLearnStudio ? activeTab : null;
  const lang = activeFilename ? languageFromFilename(activeFilename) : null;

  return (
    <footer
      className="flex h-6 shrink-0 items-center justify-between border-t px-3 font-mono text-[10.5px]"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
        color: 'var(--text-muted)',
      }}
    >
      <div className="flex items-center gap-3.5">
        {view === 'editor' && gitSummary?.isRepo && (
          <button
            onClick={() => setIdeSidebarTab('git')}
            className="flex items-center gap-1 text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            title="Ver cambios Git"
          >
            <GitBranch className="h-3 w-3 text-indigo-400" />
            {gitSummary.branch}
            {gitSummary.changedFiles > 0 && ` (${gitSummary.changedFiles})`}
          </button>
        )}

        {(inLearnStudio || view === 'editor') && (
          <span className="flex items-center gap-2">
            <span className="flex items-center gap-1">
              <AlertCircle className={`h-3 w-3 ${diagnostics.errors > 0 ? 'text-red-400' : ''}`} />
              {diagnostics.errors}
            </span>
            <span className="flex items-center gap-1">
              <AlertTriangle className={`h-3 w-3 ${diagnostics.warnings > 0 ? 'text-amber-400' : ''}`} />
              {diagnostics.warnings}
            </span>
          </span>
        )}

        <button
          onClick={() => setPureCodeMode(!pureCodeMode)}
          className={`flex items-center gap-1 transition hover:text-[var(--text-primary)] ${
            pureCodeMode ? 'text-amber-400' : ''
          }`}
          title="Alternar Modo Puro Código (sin IA)"
        >
          {pureCodeMode ? (
            <>
              <EyeOff className="h-3 w-3" />
              Puro Código
            </>
          ) : (
            <>
              <Sparkles className="h-3 w-3 text-indigo-400" />
              IA: {aiConfig.provider === 'none' ? 'Sin configurar' : aiConfig.provider}
            </>
          )}
        </button>

        <button
          onClick={() => setIconStyle(iconStyle === 'colored' ? 'mono' : 'colored')}
          className="hidden items-center gap-1 transition hover:text-[var(--text-primary)] sm:flex"
          title="Cambiar estilo de iconos de archivo"
        >
          <Shapes className="h-3 w-3" />
          Iconos: {iconStyle === 'colored' ? 'Color' : 'Mono'}
        </button>

        {lspServers.some((l) => l.available) && (
          <span className="hidden items-center gap-1 md:flex" title="Servidores LSP disponibles en sistema">
            <Cpu className="h-3 w-3 text-emerald-400" />
            LSP ({lspServers.filter((l) => l.available).length})
          </span>
        )}

        {loadedSnippetsCount > 0 && view === 'editor' && (
          <span className="hidden lg:inline">{loadedSnippetsCount} snippets</span>
        )}

        {extensionStatusBadges.map((badge) => (
          <button
            key={badge.extId}
            onClick={() => {
              const cmd = extensionCommands.find((c) => c.id === badge.commandId);
              if (cmd) void cmd.run();
            }}
            className="flex items-center gap-1 rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-300 hover:bg-indigo-500/25"
            title={badge.tooltip ?? badge.label}
          >
            {badge.label}
          </button>
        ))}

        {sshConnected && (
          <button
            onClick={() => setIdeSidebarTab('explorer')}
            className="flex items-center gap-1 text-emerald-400 hover:underline"
            title={`SSH activo en ${sshCurrentFolder}`}
          >
            <Server className="h-3 w-3" />
            SSH
          </button>
        )}
      </div>

      <div className="flex items-center gap-4">
        <button
          onClick={() => setSettingsOpen(true)}
          className="hidden items-center gap-1 transition hover:text-[var(--text-primary)] md:flex"
          title="Modo de Auto-Guardado (clic para configurar)"
        >
          <Save className={`h-3 w-3 ${ideSettings.autoSave !== 'off' ? 'text-emerald-400' : ''}`} />
          {ideSettings.autoSave === 'off'
            ? 'Guardado manual'
            : ideSettings.autoSave === 'afterDelay'
              ? 'AutoSave'
              : ideSettings.autoSave === 'onWindowChange'
                ? 'Auto (Ventana)'
                : 'Auto (Foco)'}
        </button>
        {activeFilename && (
          <>
            <span>
              Ln {cursorPosition.line}, Col {cursorPosition.column}
            </span>
            <span className="uppercase">{lang}</span>
            <span>UTF-8</span>
          </>
        )}

        <button
          onClick={cycleTheme}
          className="flex items-center gap-1 transition hover:text-[var(--text-primary)]"
          title="Cambiar tema rápido"
        >
          <Palette className="h-3 w-3" />
          {theme.name}
        </button>

        <span className="flex items-center gap-1">
          <Terminal className="h-3 w-3" />
          {appInfo?.runtime ?? 'local'}
        </span>

        <button
          onClick={() => setView('social')}
          className="flex items-center gap-1 transition hover:text-[var(--text-primary)]"
        >
          <Cloud className={`h-3 w-3 ${currentUser ? 'text-emerald-400' : ''}`} />
          {currentUser ? `@${currentUser.username}` : 'Offline'}
        </button>
      </div>
    </footer>
  );
}
