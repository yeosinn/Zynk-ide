import { Blocks, BookOpen, FolderCode, Home, Palette, Settings, Terminal, Users } from 'lucide-react';
import { useZynkStore, type ActiveView } from '../core/store';

export function ActivityRail() {
  const {
    view,
    appInfo,
    consoleOpen,
    currentUser,
    setView,
    cycleTheme,
    toggleConsole,
    setSettingsOpen,
  } = useZynkStore();

  const navItems: { id: ActiveView; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Inicio', icon: Home },
    { id: 'studio', label: 'Academia', icon: BookOpen },
    { id: 'editor', label: 'Editor Local', icon: FolderCode },
    { id: 'extensions', label: 'Temas & Skills', icon: Blocks },
    { id: 'social', label: 'Amigos & Logros', icon: Users },
  ];

  return (
    <aside
      className="flex w-11 shrink-0 flex-col items-center justify-between border-r py-2.5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex flex-col items-center gap-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setView(item.id)}
              title={item.label}
              className={`relative flex h-8 w-8 items-center justify-center rounded-md transition ${
                active
                  ? 'bg-white/[0.08] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-secondary)]'
              }`}
            >
              {active && (
                <span className="absolute -left-[6px] h-4 w-[2px] rounded-full bg-indigo-500" />
              )}
              <Icon className="h-4 w-4" strokeWidth={1.6} />
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-1.5">
        {(view === 'studio' || view === 'editor') && (
          <button
            onClick={toggleConsole}
            title="Consola (Ctrl+J)"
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
