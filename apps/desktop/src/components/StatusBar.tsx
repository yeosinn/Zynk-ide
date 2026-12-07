import { AlertCircle, AlertTriangle, Cloud, GitBranch, Palette, Terminal } from 'lucide-react';
import { languageFromFilename } from '../core/monacoSetup';
import { useZynkStore } from '../core/store';

export function StatusBar() {
  const {
    view,
    gitSummary,
    diagnostics,
    cursorPosition,
    workspaceActiveFile,
    activeTab,
    appInfo,
    currentUser,
    aiConfig,
    getActiveTheme,
    cycleTheme,
    setSettingsOpen,
    setView,
  } = useZynkStore();

  const theme = getActiveTheme();
  const activeFilename =
    view === 'editor' ? workspaceActiveFile : view === 'studio' ? activeTab : null;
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
          <span className="flex items-center gap-1 text-[var(--text-secondary)]">
            <GitBranch className="h-3 w-3 text-indigo-400" />
            {gitSummary.branch}
            {gitSummary.changedFiles > 0 && ` (${gitSummary.changedFiles})`}
          </span>
        )}

        {(view === 'studio' || view === 'editor') && (
          <span className="flex items-center gap-2">
            <span className="flex items-center gap-1">
              <AlertCircle
                className={`h-3 w-3 ${diagnostics.errors > 0 ? 'text-red-400' : ''}`}
              />
              {diagnostics.errors}
            </span>
            <span className="flex items-center gap-1">
              <AlertTriangle
                className={`h-3 w-3 ${diagnostics.warnings > 0 ? 'text-amber-400' : ''}`}
              />
              {diagnostics.warnings}
            </span>
          </span>
        )}

        <button
          onClick={() => setSettingsOpen(true)}
          className="flex items-center gap-1 transition hover:text-[var(--text-primary)]"
          title="Configurar IA"
        >
          IA: {aiConfig.provider === 'none' ? 'Sin configurar' : aiConfig.provider}
        </button>
      </div>

      <div className="flex items-center gap-4">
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
