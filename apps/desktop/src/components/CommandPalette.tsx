import { useEffect, useMemo, useState } from 'react';
import {
  Blocks,
  Code2,
  FolderOpen,
  Home,
  Maximize2,
  Palette,
  Save,
  Search,
  Settings,
  Terminal,
  Users,
} from 'lucide-react';
import { INITIAL_MISSIONS, useZynkStore } from '../core/store';

interface PaletteAction {
  id: string;
  label: string;
  hint?: string;
  icon: typeof Search;
  run: () => void;
}

export function CommandPalette() {
  const {
    commandPaletteOpen,
    workspaceRoot,
    themes,
    setCommandPaletteOpen,
    openMission,
    openLocalFolder,
    saveCurrentWorkspaceFile,
    setView,
    toggleConsole,
    toggleZenMode,
    setThemeById,
    setSettingsOpen,
  } = useZynkStore();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const actions: PaletteAction[] = useMemo(() => {
    const missionItems: PaletteAction[] = INITIAL_MISSIONS.map((m) => ({
      id: `mission-${m.id}`,
      label: `Misión: ${m.title}`,
      hint: m.type === 'bug_hunt' ? 'Bug Hunt' : m.type === 'audit_ai' ? 'Audita IA' : 'Reto',
      icon: Code2,
      run: () => openMission(m.id),
    }));

    const themeItems: PaletteAction[] = themes.map((t) => ({
      id: `theme-${t.id}`,
      label: `Tema: ${t.name}`,
      hint: t.isDark ? 'Oscuro' : 'Claro',
      icon: Palette,
      run: () => setThemeById(t.id),
    }));

    return [
      {
        id: 'open-folder',
        label: 'Abrir carpeta local en el Editor...',
        hint: 'Ctrl+O',
        icon: FolderOpen,
        run: () => void openLocalFolder(),
      },
      ...(workspaceRoot
        ? [
            {
              id: 'save-file',
              label: 'Guardar archivo actual',
              hint: 'Ctrl+S',
              icon: Save,
              run: () => void saveCurrentWorkspaceFile(),
            },
          ]
        : []),
      ...missionItems,
      ...themeItems,
      { id: 'nav-home', label: 'Ir a Inicio', icon: Home, run: () => setView('home') },
      { id: 'nav-ext', label: 'Ir a Temas & Skills', icon: Blocks, run: () => setView('extensions') },
      { id: 'nav-social', label: 'Ir a Amigos y Logros', icon: Users, run: () => setView('social') },
      { id: 'open-settings', label: 'Abrir Ajustes (VPS y Motor IA)', hint: 'Ctrl+,', icon: Settings, run: () => setSettingsOpen(true) },
      { id: 'toggle-console', label: 'Mostrar / ocultar consola', hint: 'Ctrl+J', icon: Terminal, run: toggleConsole },
      { id: 'toggle-zen', label: 'Alternar Modo Zen', hint: 'Ctrl+\\', icon: Maximize2, run: toggleZenMode },
    ];
  }, [
    workspaceRoot,
    themes,
    openMission,
    openLocalFolder,
    saveCurrentWorkspaceFile,
    setView,
    setSettingsOpen,
    toggleConsole,
    toggleZenMode,
    setThemeById,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.hint?.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, commandPaletteOpen]);

  if (!commandPaletteOpen) return null;

  const execute = (action: PaletteAction | undefined) => {
    if (!action) return;
    action.run();
    setCommandPaletteOpen(false);
    setQuery('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 pt-20 backdrop-blur-[2px]"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-lg border"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-2.5 border-b px-3.5 py-2.5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(i + 1, filtered.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                execute(filtered[selectedIndex]);
              } else if (e.key === 'Escape') {
                setCommandPaletteOpen(false);
              }
            }}
            placeholder="Buscar misión, tema o comando..."
            className="w-full bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
          />
          <kbd className="font-mono text-[10px] text-[var(--text-muted)]">ESC</kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
              Sin coincidencias
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => execute(item)}
                  className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition ${
                    active
                      ? 'bg-indigo-500/15 text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.6} />
                    {item.label}
                  </span>
                  {item.hint && (
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {item.hint}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
