import {
  Blocks,
  BookOpen,
  FolderCode,
  GitBranch,
  Palette,
  Search,
  Settings,
  Terminal,
  Users,
} from 'lucide-react';
import { useZynkStore, type IdeSidebarTab } from '../core/store';

export function ActivityRail() {
  const {
    view,
    ideSidebarTab,
    gitSummary,
    appInfo,
    consoleOpen,
    currentUser,
    setView,
    setIdeSidebarTab,
    cycleTheme,
    toggleConsole,
    setSettingsOpen,
  } = useZynkStore();

  const ideTools: { id: IdeSidebarTab; label: string; icon: typeof FolderCode; badge?: number }[] = [
    { id: 'explorer', label: 'IDE · Explorador', icon: FolderCode },
    { id: 'search', label: 'Buscar en el proyecto', icon: Search },
    {
      id: 'git',
      label: 'Control Git',
      icon: GitBranch,
      badge: gitSummary?.isRepo && gitSummary.changedFiles > 0 ? gitSummary.changedFiles : undefined,
    },
  ];

  const renderRailBtn = (opts: {
    key: string;
    active: boolean;
    label: string;
    icon: typeof FolderCode;
    badge?: number;
    onClick: () => void;
  }) => {
    const Icon = opts.icon;
    return (
      <button
        key={opts.key}
        onClick={opts.onClick}
        title={opts.label}
        className={`relative flex h-8 w-8 items-center justify-center rounded-md transition ${
          opts.active
            ? 'bg-white/[0.08] text-[var(--text-primary)]'
            : 'text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-secondary)]'
        }`}
      >
        {opts.active && (
          <span className="absolute -left-[6px] h-4 w-[2px] rounded-full bg-indigo-500" />
        )}
        <Icon className="h-4 w-4" strokeWidth={1.6} />
        {opts.badge && opts.badge > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-indigo-600 px-1 font-mono text-[8.5px] font-bold text-white">
            {opts.badge > 9 ? '9+' : opts.badge}
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <aside
      className="flex w-11 shrink-0 flex-col items-center justify-between border-r py-2.5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex flex-col items-center gap-1.5">
        {ideTools.map((tool) =>
          renderRailBtn({
            key: `ide-${tool.id}`,
            active: view === 'editor' && ideSidebarTab === tool.id,
            label: tool.label,
            icon: tool.icon,
            badge: tool.badge,
            onClick: () => setIdeSidebarTab(tool.id),
          })
        )}

        {renderRailBtn({
          key: 'extensions',
          active: view === 'extensions',
          label: 'Temas, Skills & MCP',
          icon: Blocks,
          onClick: () => setView('extensions'),
        })}

        <div className="my-1.5 w-5 border-t" style={{ borderColor: 'var(--border-hairline)' }} />

        {renderRailBtn({
          key: 'learn',
          active: view === 'learn',
          label: 'Apartado Aprender (Academia)',
          icon: BookOpen,
          onClick: () => setView('learn'),
        })}

        {renderRailBtn({
          key: 'social',
          active: view === 'social',
          label: 'Amigos, Logros & Collab',
          icon: Users,
          onClick: () => setView('social'),
        })}
      </div>

      <div className="flex flex-col items-center gap-1.5">
        {(view === 'editor' || view === 'learn') && (
          <button
            onClick={toggleConsole}
            title="Terminal & Consola (Ctrl+J)"
            className={`flex h-8 w-8 items-center justify-center rounded-md transition ${
              consoleOpen
                ? 'bg-white/[0.07] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-secondary)]'
            }`}
          >
            <Terminal className="h-4 w-4" strokeWidth={1.6} />
          </button>
        )}

        <button
          onClick={cycleTheme}
          title="Rotar tema"
          className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-white/[0.04] hover:text-[var(--text-secondary)]"
        >
          <Palette className="h-4 w-4" strokeWidth={1.6} />
        </button>

        <button
          onClick={() => setSettingsOpen(true)}
          title="Ajustes (Ctrl+,)"
          className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-white/[0.04] hover:text-[var(--text-secondary)]"
        >
          <Settings className="h-4 w-4" strokeWidth={1.6} />
        </button>

        <div
          title={`Runtime: ${appInfo?.runtime ?? 'local'} · Cloud: ${currentUser ? 'conectado' : 'offline'}`}
          className="mt-1 flex h-5 items-center justify-center"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              currentUser
                ? 'bg-indigo-400'
                : appInfo?.runtime && appInfo.runtime !== 'web-preview'
                  ? 'bg-emerald-500'
                  : 'bg-amber-400'
            }`}
          />
        </div>
      </div>
    </aside>
  );
}
