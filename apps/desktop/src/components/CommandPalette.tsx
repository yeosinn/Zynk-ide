import { useEffect, useMemo, useState } from 'react';
import {
  Blocks,
  BookOpen,
  Code2,
  EyeOff,
  FileSearch,
  FolderCode,
  FolderOpen,
  GitBranch,
  GitFork,
  Globe,
  Maximize2,
  Palette,
  Save,
  Search,
  Server,
  Settings,
  Sparkles,
  Terminal,
  Users,
} from 'lucide-react';
import type { LanguageCode } from '@zynkide/shared';
import { LANGUAGE_LABELS, useT } from '../core/i18n';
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
    recentWorkspaces,
    themes,
    extensionCommands,
    pureCodeMode,
    setCommandPaletteOpen,
    openMission,
    openLocalFolder,
    openDemoWorkspace,
    saveCurrentWorkspaceFile,
    setView,
    setLanguage,
    setIdeSidebarTab,
    setQuickOpenOpen,
    setGitCloneOpen,
    openLivePreviewForFile,
    openSshTerminalPty,
    toggleEditorRightPanel,
    setPureCodeMode,
    toggleConsole,
    toggleZenMode,
    setThemeById,
    setSettingsOpen,
    triggerAiErrorRepair,
    pushToast,
  } = useZynkStore();
  const t = useT();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const actions: PaletteAction[] = useMemo(() => {
    const extItems: PaletteAction[] = extensionCommands.map((cmd) => ({
      id: `ext-${cmd.id}`,
      label: cmd.title,
      hint: cmd.shortcut ?? 'Ext',
      icon: Blocks,
      run: () => void cmd.run(),
    }));

    const recentItems: PaletteAction[] = recentWorkspaces.map((w) => ({
      id: `recent-${w.path}`,
      label: `Reciente: ${w.name}`,
      hint: w.path,
      icon: FolderCode,
      run: () => void openLocalFolder(w.path),
    }));

    const missionItems: PaletteAction[] = INITIAL_MISSIONS.map((m) => ({
      id: `mission-${m.id}`,
      label: `Aprender: ${m.title}`,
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
        id: 'clone-github',
        label: 'GitHub: Clonar repositorio...',
        hint: 'Git',
        icon: GitFork,
        run: () => setGitCloneOpen(true),
      },
      {
        id: 'open-folder',
        label: 'Abrir carpeta o proyecto en el IDE...',
        hint: 'Ctrl+O',
        icon: FolderOpen,
        run: () => void openLocalFolder(),
      },
      {
        id: 'open-demo',
        label: 'Abrir proyecto demo TypeScript interactivo',
        hint: 'IDE',
        icon: Sparkles,
        run: () => void openDemoWorkspace(),
      },
      ...(workspaceRoot
        ? [
            {
              id: 'quick-open',
              label: 'Ir al archivo rápido...',
              hint: 'Ctrl+P',
              icon: FileSearch,
              run: () => setQuickOpenOpen(true),
            },
            {
              id: 'save-file',
              label: 'Guardar archivo actual',
              hint: 'Ctrl+S',
              icon: Save,
              run: () => void saveCurrentWorkspaceFile(),
            },
            {
              id: 'toggle-ai',
              label: 'Mostrar / ocultar panel Agente IA',
              hint: 'Ctrl+I',
              icon: Sparkles,
              run: toggleEditorRightPanel,
            },
            {
              id: 'ide-search',
              label: 'Buscar texto en el proyecto',
              hint: 'Search',
              icon: Search,
              run: () => setIdeSidebarTab('search'),
            },
            {
              id: 'ide-git',
              label: 'Ver estado Git, ramas y Diffs',
              hint: 'Git',
              icon: GitBranch,
              run: () => setIdeSidebarTab('git'),
            },
          ]
        : []),
      {
        id: 'pure-code',
        label: pureCodeMode ? 'Reactivar IA en el IDE' : 'Activar Modo Puro Código (sin IA)',
        hint: 'Enfoque',
        icon: EyeOff,
        run: () => setPureCodeMode(!pureCodeMode),
      },
      ...extItems,
      ...recentItems,
      {
        id: 'ssh-pty',
        label: 'SSH Remoto: Abrir terminal en carpeta remota',
        hint: 'SSH',
        icon: Server,
        run: () => openSshTerminalPty(),
      },
      {
        id: 'live-html',
        label: 'HTML / Markdown: Abrir Live Browser Preview',
        hint: 'Preview',
        icon: Globe,
        run: () => void openLivePreviewForFile(),
      },
      { id: 'error-doctor', label: `${t.doctorTitle}: ${t.doctorFixAi}`, hint: 'Doctor', icon: Sparkles, run: () => triggerAiErrorRepair() },
      ...(Object.entries(LANGUAGE_LABELS) as [LanguageCode, string][]).map(([code, label]) => ({
        id: `lang-${code}`,
        label: `${t.languageLabel}: ${label}`,
        hint: code.toUpperCase(),
        icon: Globe,
        run: () => {
          setLanguage(code);
          pushToast('info', label);
        },
      })),
      { id: 'nav-ide', label: t.navIde, icon: FolderCode, run: () => setView('editor') },
      { id: 'nav-landing', label: 'Open Source showcase', icon: Sparkles, run: () => setView('landing') },
      { id: 'nav-ext', label: t.navExt, icon: Blocks, run: () => setView('extensions') },
      { id: 'nav-learn', label: t.navLearn, icon: BookOpen, run: () => setView('learn') },
      { id: 'nav-social', label: t.navSocial, icon: Users, run: () => setView('social') },
      { id: 'open-settings', label: t.settingsTitle, hint: 'Ctrl+,', icon: Settings, run: () => setSettingsOpen(true) },
      { id: 'toggle-console', label: `${t.tabTerminal} (Ctrl+J)`, hint: 'Ctrl+J', icon: Terminal, run: toggleConsole },
      { id: 'toggle-zen', label: 'Modo Zen', hint: 'Ctrl+\\', icon: Maximize2, run: toggleZenMode },
      ...themeItems,
      ...missionItems,
    ];
  }, [
    workspaceRoot,
    recentWorkspaces,
    themes,
    extensionCommands,
    pureCodeMode,
    t,
    openMission,
    openLocalFolder,
    openDemoWorkspace,
    saveCurrentWorkspaceFile,
    setView,
    setLanguage,
    setIdeSidebarTab,
    setQuickOpenOpen,
    setGitCloneOpen,
    openLivePreviewForFile,
    openSshTerminalPty,
    toggleEditorRightPanel,
    setPureCodeMode,
    setSettingsOpen,
    toggleConsole,
    toggleZenMode,
    setThemeById,
    triggerAiErrorRepair,
    pushToast,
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
            placeholder="Comando, extensión, tema o misión..."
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
