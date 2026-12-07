import { useEffect, useState, type MouseEvent } from 'react';
import type { LspSymbolInfo, WorkspaceTreeEntry } from '@zynkide/shared';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  Columns2,
  EyeOff,
  FilePlus,
  FileSearch,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GitCommitHorizontal,
  GitFork,
  Globe,
  ListTree,
  Minus,
  PanelLeft,
  PanelRight,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { isTauriEnvironment, lspDocumentSymbols } from '../../core/bridge';
import { createYjsCollabSession, type YjsCollabSession } from '../../core/apiClient';
import { languageFromFilename } from '../../core/monacoSetup';
import { useZynkStore } from '../../core/store';
import { CONTEXT_ICONS, type ContextMenuItem } from '../../components/ContextMenu';
import { FileIcon } from '../../components/FileIcon';
import { ZynkDiffViewer, ZynkMonacoEditor } from '../../components/ZynkMonacoEditor';
import { NewProjectModal } from '../../components/NewProjectModal';
import { TerminalDrawer } from '../runner/TerminalDrawer';
import { AiAgentPanel } from '../agent/AiAgentPanel';
import { HttpClientBanner } from './HttpClientBanner';
import { LivePreviewPane } from './LivePreviewPane';
import { TimeMachineModal } from './TimeMachineModal';

function relPathFromAbs(rootPath: string, targetPath: string): string {
  if (rootPath.startsWith('virtual://')) {
    return targetPath.replace(/^\/+/, '');
  }
  const normRoot = rootPath.replace(/\\/g, '/').replace(/\/+$/, '');
  const normTarget = targetPath.replace(/\\/g, '/');
  if (normTarget.startsWith(`${normRoot}/`)) {
    return normTarget.slice(normRoot.length + 1);
  }
  return normTarget.replace(/^\/+/, '');
}

interface TreeRowCallbacks {
  workspaceRoot: string;
  createTarget: { dirPath: string; relPrefix: string; mode: 'file' | 'dir' } | null;
  newItemName: string;
  setNewItemName: (v: string) => void;
  onStartCreate: (dirPath: string, relPrefix: string, mode: 'file' | 'dir') => void;
  onConfirmCreate: () => void;
  onCancelCreate: () => void;
  renamingPath: string | null;
  renameDraft: string;
  setRenameDraft: (v: string) => void;
  onConfirmRename: () => void;
  onCancelRename: () => void;
  onOpenMenu: (x: number, y: number, items: ContextMenuItem[]) => void;
  onStartRename: (path: string, currentName: string) => void;
}

function TreeItem({
  entry,
  depth,
  cb,
}: {
  entry: WorkspaceTreeEntry;
  depth: number;
  cb: TreeRowCallbacks;
}) {
  const { workspaceActiveFile, openWorkspaceFile, openInSplit, deleteWorkspaceItem, pushToast } =
    useZynkStore();
  const [expanded, setExpanded] = useState(depth < 1);
  const relPath = relPathFromAbs(cb.workspaceRoot, entry.path);
  const isCreatingHere = entry.isDir && cb.createTarget?.dirPath === entry.path;
  const isRenaming = cb.renamingPath === entry.path;

  const handleContext = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (entry.isDir) {
      cb.onOpenMenu(e.clientX, e.clientY, [
        {
          id: 'new-file-here',
          label: 'Nuevo archivo aquí',
          icon: CONTEXT_ICONS.FilePlus,
          onClick: () => {
            setExpanded(true);
            cb.onStartCreate(entry.path, relPath, 'file');
          },
        },
        {
          id: 'new-dir-here',
          label: 'Nueva carpeta aquí',
          icon: CONTEXT_ICONS.FolderPlus,
          onClick: () => {
            setExpanded(true);
            cb.onStartCreate(entry.path, relPath, 'dir');
          },
        },
        {
          id: 'rename-dir',
          label: 'Renombrar',
          icon: CONTEXT_ICONS.Edit3,
          onClick: () => cb.onStartRename(entry.path, entry.name),
        },
        {
          id: 'copy-path',
          label: 'Copiar ruta relativa',
          icon: CONTEXT_ICONS.Copy,
          onClick: () => {
            navigator.clipboard?.writeText(relPath).catch(() => {});
            pushToast('info', `Ruta copiada: ${relPath}`);
          },
        },
        {
          id: 'del-dir',
          label: 'Eliminar carpeta',
          danger: true,
          icon: CONTEXT_ICONS.Trash2,
          onClick: () => void deleteWorkspaceItem(entry.path),
        },
      ]);
      return;
    }

    cb.onOpenMenu(e.clientX, e.clientY, [
      {
        id: 'open-file',
        label: 'Abrir archivo',
        icon: CONTEXT_ICONS.FilePlus,
        onClick: () => void openWorkspaceFile(entry.path),
      },
      {
        id: 'split-file',
        label: 'Abrir al lado (Split)',
        icon: CONTEXT_ICONS.Columns2,
        onClick: () => void openInSplit(entry.path),
      },
      {
        id: 'rename-file',
        label: 'Renombrar',
        icon: CONTEXT_ICONS.Edit3,
        onClick: () => cb.onStartRename(entry.path, entry.name),
      },
      {
        id: 'copy-path',
        label: 'Copiar ruta relativa',
        icon: CONTEXT_ICONS.Copy,
        onClick: () => {
          navigator.clipboard?.writeText(relPath).catch(() => {});
          pushToast('info', `Ruta copiada: ${relPath}`);
        },
      },
      {
        id: 'del-file',
        label: 'Eliminar archivo',
        danger: true,
        icon: CONTEXT_ICONS.Trash2,
        onClick: () => void deleteWorkspaceItem(entry.path),
      },
    ]);
  };

  if (isRenaming) {
    return (
      <div style={{ paddingLeft: `${12 + depth * 12}px` }} className="pr-2 py-0.5">
        <input
          autoFocus
          value={cb.renameDraft}
          onChange={(e) => cb.setRenameDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') cb.onConfirmRename();
            if (e.key === 'Escape') cb.onCancelRename();
          }}
          onBlur={cb.onCancelRename}
          className="w-full rounded border px-1.5 py-0.5 font-mono text-xs outline-none"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        />
      </div>
    );
  }

  if (entry.isDir) {
    return (
      <div>
        <div
          onContextMenu={handleContext}
          className="group flex items-center pr-1 hover:bg-white/[0.04]"
        >
          <button
            onClick={() => setExpanded((v) => !v)}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {expanded ? (
              <ChevronDown className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
            ) : (
              <ChevronRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
            )}
            <FileIcon name={entry.name} isDir expanded={expanded} />
            <span className="truncate">{entry.name}</span>
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(true);
              cb.onStartCreate(entry.path, relPath, 'file');
            }}
            className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-[var(--text-primary)] group-hover:opacity-100"
            title={`Nuevo archivo en ${entry.name}`}
          >
            <FilePlus className="h-3 w-3" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(true);
              cb.onStartCreate(entry.path, relPath, 'dir');
            }}
            className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-[var(--text-primary)] group-hover:opacity-100"
            title={`Nueva carpeta en ${entry.name}`}
          >
            <FolderPlus className="h-3 w-3" />
          </button>
          <button
            onClick={() => void deleteWorkspaceItem(entry.path)}
            className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-red-400 group-hover:opacity-100"
            title="Eliminar carpeta"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>

        {(expanded || isCreatingHere) && (
          <div>
            {isCreatingHere && cb.createTarget && (
              <div style={{ paddingLeft: `${22 + depth * 12}px` }} className="pr-2 py-1">
                <input
                  autoFocus
                  value={cb.newItemName}
                  onChange={(e) => cb.setNewItemName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') cb.onConfirmCreate();
                    if (e.key === 'Escape') cb.onCancelCreate();
                  }}
                  placeholder={cb.createTarget.mode === 'dir' ? 'nueva-carpeta...' : 'archivo.ts'}
                  className="w-full rounded border px-1.5 py-0.5 font-mono text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--accent)',
                  }}
                />
              </div>
            )}
            {entry.children.map((child) => (
              <TreeItem key={child.path} entry={child} depth={depth + 1} cb={cb} />
            ))}
          </div>
        )}
      </div>
    );
  }

  const active = workspaceActiveFile === entry.path;

  return (
    <div
      onContextMenu={handleContext}
      className={`group flex items-center pr-1 transition ${
        active ? 'bg-indigo-500/15' : 'hover:bg-white/[0.04]'
      }`}
    >
      <button
        onClick={() => void openWorkspaceFile(entry.path)}
        style={{ paddingLeft: `${20 + depth * 12}px` }}
        className={`flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-xs ${
          active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <FileIcon name={entry.name} />
        <span className="truncate">{entry.name}</span>
      </button>
      <button
        onClick={() => void openInSplit(entry.path)}
        className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-indigo-400 group-hover:opacity-100"
        title="Abrir al lado (Split)"
      >
        <Columns2 className="h-3 w-3" />
      </button>
      <button
        onClick={() => void deleteWorkspaceItem(entry.path)}
        className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-red-400 group-hover:opacity-100"
        title="Eliminar archivo"
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  );
}

export function EditorView({
  onOpenContextMenu,
}: {
  onOpenContextMenu?: (x: number, y: number, items: ContextMenuItem[]) => void;
}) {
  const {
    ideSidebarTab,
    leftPanelOpen,
    workspaceRoot,
    recentWorkspaces,
    workspaceTree,
    workspaceOpenFiles,
    workspaceActiveFile,
    workspaceSplitFile,
    workspaceFileContents,
    workspaceSavedContents,
    workspaceScripts,
    searchQuery,
    searchCaseSensitive,
    searchResults,
    gitSummary,
    gitBranches,
    gitDiffPreview,
    gitIdentity,
    githubUser,
    processRunning,
    editorRightOpen,
    pureCodeMode,
    livePreviewOpen,
    workspaceCollabRoomId,
    serverUrl,
    currentUser,
    lspServers,
    setIdeSidebarTab,
    toggleLeftPanel,
    setView,
    setQuickOpenOpen,
    setGitCloneOpen,
    setTimeMachineOpen,
    setLivePreviewOpen,
    setWorkspaceCollabRoomId,
    setSettingsOpen,
    openLocalFolder,
    openDemoWorkspace,
    closeWorkspace,
    removeRecentWorkspace,
    refreshWorkspaceTree,
    createWorkspaceItem,
    renameWorkspaceItem,
    setWorkspaceActiveFile,
    setWorkspaceSplitFile,
    closeWorkspaceTab,
    openInSplit,
    updateWorkspaceFileContent,
    runWorkspaceSearch,
    openSearchMatch,
    openGitDiff,
    closeGitDiff,
    pullWorkspaceGit,
    pushWorkspaceGit,
    checkoutGitBranch,
    stageWorkspaceFile,
    toggleLongRunningProcess,
    commitWorkspaceGit,
    toggleEditorRightPanel,
    toggleConsole,
    setConsoleTab,
    execTerminalCommand,
    pushToast,
  } = useZynkStore();

  const [createTarget, setCreateTarget] = useState<{
    dirPath: string;
    relPrefix: string;
    mode: 'file' | 'dir';
  } | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [commitMsg, setCommitMsg] = useState('chore: update from ZynkIDE');
  const [newBranchName, setNewBranchName] = useState('');
  const [branchCreatorOpen, setBranchCreatorOpen] = useState(false);
  const [collabSession, setCollabSession] = useState<YjsCollabSession | null>(null);
  const [joinRoomInput, setJoinRoomInput] = useState('');
  const [liveSharePopover, setLiveSharePopover] = useState(false);
  const [symbolsOpen, setSymbolsOpen] = useState(false);
  const [symbols, setSymbols] = useState<LspSymbolInfo[]>([]);

  const activeCode = workspaceActiveFile ? (workspaceFileContents[workspaceActiveFile] ?? '') : '';

  useEffect(() => {
    if (!workspaceCollabRoomId || !workspaceActiveFile) {
      setCollabSession(null);
      return;
    }
    const session = createYjsCollabSession(
      serverUrl,
      workspaceCollabRoomId,
      currentUser?.username ?? 'Invitado',
      activeCode
    );
    setCollabSession(session);
    return () => {
      session.destroy();
    };
  }, [workspaceCollabRoomId, workspaceActiveFile, serverUrl, currentUser?.username]);

  const handleConfirmCreate = async () => {
    if (!createTarget || !newItemName.trim()) {
      setCreateTarget(null);
      return;
    }
    const rawName = newItemName.trim().replace(/^[/\\]+/, '');
    const combinedRel = createTarget.relPrefix ? `${createTarget.relPrefix}/${rawName}` : rawName;
    await createWorkspaceItem(combinedRel, createTarget.mode === 'dir');
    setNewItemName('');
    setCreateTarget(null);
  };

  const handleConfirmRename = async () => {
    if (!renamingPath || !renameDraft.trim() || !workspaceRoot) {
      setRenamingPath(null);
      return;
    }
    const oldRel = relPathFromAbs(workspaceRoot, renamingPath);
    const parentRel = oldRel.includes('/') ? oldRel.slice(0, oldRel.lastIndexOf('/')) : '';
    const nextRel = parentRel ? `${parentRel}/${renameDraft.trim()}` : renameDraft.trim();
    setRenamingPath(null);
    if (nextRel !== oldRel) {
      await renameWorkspaceItem(renamingPath, nextRel);
    }
  };

  const handleLoadSymbols = async () => {
    if (!workspaceRoot || !workspaceActiveFile) return;
    if (symbolsOpen) {
      setSymbolsOpen(false);
      return;
    }
    const lang = languageFromFilename(workspaceActiveFile);
    const matchedLsp = lspServers.find((s) => s.available && s.id === lang);
    if (!matchedLsp) {
      const regex = /(?:export\s+)?(?:async\s+)?(?:function|class|interface|type|const)\s+([A-Za-z0-9_]+)/g;
      const lines = activeCode.split(/\r?\n/);
      const quick: LspSymbolInfo[] = [];
      lines.forEach((lineText, i) => {
        const m = regex.exec(lineText);
        if (m) quick.push({ name: m[1], kind: 12, line: i + 1 });
        regex.lastIndex = 0;
      });
      setSymbols(quick);
      setSymbolsOpen(true);
      return;
    }
    try {
      const list = await lspDocumentSymbols(
        matchedLsp.command,
        workspaceRoot,
        workspaceActiveFile,
        lang,
        activeCode
      );
      setSymbols(list);
      setSymbolsOpen(true);
    } catch (err) {
      pushToast('error', String(err));
    }
  };

  if (!workspaceRoot) {
    return (
      <>
        <div className="flex h-full overflow-y-auto px-8 py-12">
          <div className="mx-auto flex w-full max-w-2xl flex-col justify-center space-y-8">
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-indigo-400">
                <span>IDE Principal</span>
                <span>·</span>
                <span>{isTauriEnvironment() ? 'Desktop Nativo' : 'Web Preview'}</span>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                ZynkIDE
              </h1>
              <p className="max-w-lg text-xs leading-relaxed text-[var(--text-secondary)]">
                Editor minimalista Open Source con iconos inteligentes, `Ctrl+P`, Split View, terminal PTY en la carpeta exacta del proyecto, clonador GitHub, Time Machine y Agente IA multimodal.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {isTauriEnvironment() && (
                <button
                  onClick={() => void openLocalFolder()}
                  className="flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Abrir carpeta...</span>
                  <kbd className="ml-1 font-mono text-[10px] opacity-80">Ctrl+O</kbd>
                </button>
              )}

              <button
                onClick={() => setGitCloneOpen(true)}
                className="flex items-center gap-2 rounded-md border px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-indigo-500/40"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <GitFork className="h-3.5 w-3.5 text-indigo-400" />
                <span>Clonar repo GitHub...</span>
              </button>

              <button
                onClick={() => void openDemoWorkspace()}
                className={`flex items-center gap-2 rounded-md px-4 py-2 text-xs font-medium transition ${
                  isTauriEnvironment()
                    ? 'border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-indigo-500/40'
                    : 'bg-indigo-600 text-white hover:bg-indigo-500'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Proyecto demo TS</span>
              </button>

              <button
                onClick={() => setNewProjectOpen(true)}
                className="flex items-center gap-2 rounded-md border px-4 py-2 text-xs text-[var(--text-secondary)] transition hover:border-indigo-500/40 hover:text-[var(--text-primary)]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nueva plantilla...</span>
              </button>
            </div>

            {/* Recent Workspaces */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                <Clock className="h-3 w-3" />
                <span>Proyectos recientes</span>
              </div>
              {recentWorkspaces.length === 0 ? (
                <div
                  className="rounded-md border px-4 py-3 text-xs text-[var(--text-muted)]"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                >
                  Aún no has abierto proyectos recientes. Abre una carpeta, clona desde GitHub o prueba el proyecto demo.
                </div>
              ) : (
                <div
                  className="divide-y rounded-md border"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                >
                  {recentWorkspaces.map((item) => (
                    <div
                      key={item.path}
                      className="group flex items-center justify-between px-3 py-2 text-xs transition hover:bg-white/[0.03]"
                    >
                      <button
                        onClick={() => void openLocalFolder(item.path)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <FileIcon name={item.name} isDir />
                        <span className="font-medium text-[var(--text-primary)]">{item.name}</span>
                        <span className="truncate font-mono text-[10.5px] text-[var(--text-muted)]">
                          {item.path}
                        </span>
                      </button>
                      <button
                        onClick={() => void removeRecentWorkspace(item.path)}
                        className="rounded p-1 text-[var(--text-muted)] opacity-0 hover:text-red-400 group-hover:opacity-100"
                        title="Quitar de recientes"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <BookOpen className="h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <div className="font-medium text-[var(--text-primary)]">Apartado Aprender integrado</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Practica fundamentos, debugging y auditoría con tests automáticos en el mismo entorno.
                  </div>
                </div>
              </div>
              <button
                onClick={() => setView('learn')}
                className="rounded border border-[var(--border-hairline)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-emerald-500/40"
              >
                Abrir Aprender
              </button>
            </div>
          </div>
        </div>
        <NewProjectModal open={newProjectOpen} onClose={() => setNewProjectOpen(false)} />
      </>
    );
  }

  const folderName =
    workspaceRoot === 'virtual://zynk-starter'
      ? 'zynk-starter (demo)'
      : workspaceRoot.startsWith('virtual://')
        ? workspaceRoot.slice('virtual://'.length)
        : workspaceRoot.split(/[/\\]/).pop() ?? workspaceRoot;
  const isHttpFile = Boolean(workspaceActiveFile?.toLowerCase().endsWith('.http'));
  const splitCode = workspaceSplitFile ? (workspaceFileContents[workspaceSplitFile] ?? '') : '';

  // Keep Diff viewer live-synced with current workspace buffer
  const liveDiffModified = gitDiffPreview
    ? ((gitDiffPreview.targetAbsPath && workspaceFileContents[gitDiffPreview.targetAbsPath]) ??
        gitDiffPreview.current)
    : '';

  const treeCallbacks: TreeRowCallbacks = {
    workspaceRoot,
    createTarget,
    newItemName,
    setNewItemName,
    onStartCreate: (dirPath, relPrefix, mode) => {
      setNewItemName('');
      setCreateTarget({ dirPath, relPrefix, mode });
    },
    onConfirmCreate: () => void handleConfirmCreate(),
    onCancelCreate: () => {
      setCreateTarget(null);
      setNewItemName('');
    },
    renamingPath,
    renameDraft,
    setRenameDraft,
    onConfirmRename: () => void handleConfirmRename(),
    onCancelRename: () => setRenamingPath(null),
    onOpenMenu: (x, y, items) => onOpenContextMenu?.(x, y, items),
    onStartRename: (path, currentName) => {
      setRenamingPath(path);
      setRenameDraft(currentName);
    },
  };

  return (
    <>
      <div className="flex h-full min-h-0 flex-1 overflow-hidden">
        {/* Left IDE Sidebar: Explorer / Search / Git */}
        {leftPanelOpen && (
          <aside
            className="flex w-64 shrink-0 flex-col justify-between border-r"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex min-h-0 flex-1 flex-col">
              <div
                className="flex h-9 shrink-0 items-center justify-between border-b px-2 text-[11px]"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex items-center gap-1">
                  {(['explorer', 'search', 'git'] as const).map((tabKey) => {
                    const labels = { explorer: 'Archivos', search: 'Buscar', git: 'Git' };
                    const active = ideSidebarTab === tabKey;
                    return (
                      <button
                        key={tabKey}
                        onClick={() => setIdeSidebarTab(tabKey)}
                        className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                          active
                            ? 'bg-white/[0.08] text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                        }`}
                      >
                        {labels[tabKey]}
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={closeWorkspace}
                  className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  title="Cerrar proyecto"
                >
                  <ArrowLeft className="h-3 w-3" />
                </button>
              </div>

              {/* EXPLORER TAB */}
              {ideSidebarTab === 'explorer' && (
                <>
                  <div
                    className="flex h-8 shrink-0 items-center justify-between border-b px-3"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <span className="truncate text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      {folderName}
                    </span>
                    <div className="flex items-center gap-0.5 text-[var(--text-muted)]">
                      <button
                        onClick={() => {
                          setNewItemName('');
                          setCreateTarget({ dirPath: '', relPrefix: '', mode: 'file' });
                        }}
                        className="rounded p-1 hover:text-[var(--text-primary)]"
                        title="Nuevo archivo en la raíz"
                      >
                        <FilePlus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setNewItemName('');
                          setCreateTarget({ dirPath: '', relPrefix: '', mode: 'dir' });
                        }}
                        className="rounded p-1 hover:text-[var(--text-primary)]"
                        title="Nueva carpeta en la raíz"
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setQuickOpenOpen(true)}
                        className="rounded p-1 hover:text-[var(--text-primary)]"
                        title="Ir al archivo (Ctrl+P)"
                      >
                        <FileSearch className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => void refreshWorkspaceTree()}
                        className="rounded p-1 hover:text-[var(--text-primary)]"
                        title="Actualizar"
                      >
                        <RefreshCw className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {createTarget?.dirPath === '' && (
                    <div className="border-b p-2" style={{ borderColor: 'var(--border-hairline)' }}>
                      <input
                        autoFocus
                        value={newItemName}
                        onChange={(e) => setNewItemName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleConfirmCreate();
                          if (e.key === 'Escape') setCreateTarget(null);
                        }}
                        placeholder={createTarget.mode === 'dir' ? 'Nombre carpeta...' : 'archivo.ts'}
                        className="w-full rounded border px-2 py-1 font-mono text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--accent)',
                        }}
                      />
                    </div>
                  )}

                  <div
                    onContextMenu={(e) => {
                      if (e.target === e.currentTarget) {
                        e.preventDefault();
                        onOpenContextMenu?.(e.clientX, e.clientY, [
                          {
                            id: 'root-new-file',
                            label: 'Nuevo archivo en raíz',
                            icon: CONTEXT_ICONS.FilePlus,
                            onClick: () => {
                              setNewItemName('');
                              setCreateTarget({ dirPath: '', relPrefix: '', mode: 'file' });
                            },
                          },
                          {
                            id: 'root-new-dir',
                            label: 'Nueva carpeta en raíz',
                            icon: CONTEXT_ICONS.FolderPlus,
                            onClick: () => {
                              setNewItemName('');
                              setCreateTarget({ dirPath: '', relPrefix: '', mode: 'dir' });
                            },
                          },
                        ]);
                      }
                    }}
                    className="flex-1 overflow-y-auto py-1.5"
                  >
                    {workspaceTree.map((entry) => (
                      <TreeItem key={entry.path} entry={entry} depth={0} cb={treeCallbacks} />
                    ))}
                  </div>

                  {workspaceScripts.length > 0 && (
                    <div
                      className="border-t px-2.5 py-2"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Scripts detectados
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {workspaceScripts.slice(0, 6).map((sc) => (
                          <button
                            key={sc.command}
                            onClick={() => void execTerminalCommand(sc.command)}
                            className="flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--text-secondary)] hover:border-indigo-500/40 hover:text-[var(--text-primary)]"
                            title={sc.command}
                          >
                            <Play className="h-2.5 w-2.5 text-emerald-400" />
                            {sc.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* SEARCH TAB */}
              {ideSidebarTab === 'search' && (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="space-y-2 border-b p-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div
                      className="flex items-center gap-1.5 rounded border px-2 py-1"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    >
                      <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      <input
                        autoFocus
                        value={searchQuery}
                        onChange={(e) => void runWorkspaceSearch(e.target.value)}
                        placeholder="Buscar en el proyecto..."
                        className="w-full bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
                      />
                      <button
                        onClick={() => void runWorkspaceSearch(searchQuery, !searchCaseSensitive)}
                        className={`rounded px-1 font-mono text-[10px] ${
                          searchCaseSensitive
                            ? 'bg-indigo-600 text-white'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                        title="Coincidir mayúsculas"
                      >
                        Aa
                      </button>
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      {searchQuery.trim()
                        ? `${searchResults.length} coincidencias`
                        : 'Escribe para buscar en archivos de texto'}
                    </div>
                  </div>

                  <div className="flex-1 space-y-1 overflow-y-auto p-1.5">
                    {searchResults.map((hit, idx) => (
                      <button
                        key={`${hit.path}:${hit.line}:${idx}`}
                        onClick={() => void openSearchMatch(hit)}
                        className="flex w-full flex-col rounded px-2 py-1.5 text-left transition hover:bg-white/[0.05]"
                      >
                        <div className="flex w-full items-center justify-between gap-2 font-mono text-[10.5px]">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <FileIcon name={hit.path.split('/').pop() ?? hit.path} />
                            <span className="truncate text-indigo-400">{hit.path}</span>
                          </span>
                          <span className="shrink-0 text-[var(--text-muted)]">:{hit.line}</span>
                        </div>
                        <div className="truncate pl-5 font-mono text-[11px] text-[var(--text-secondary)]">
                          {hit.preview}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* GIT TAB */}
              {ideSidebarTab === 'git' && (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="space-y-2.5 border-b p-3 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="flex min-w-0 items-center gap-1.5 font-medium text-[var(--text-primary)]">
                        <GitBranch className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                        {gitBranches && gitBranches.branches.length > 0 ? (
                          <select
                            value={gitBranches.current}
                            onChange={(e) => void checkoutGitBranch(e.target.value, false)}
                            className="max-w-[105px] truncate bg-transparent font-mono text-[11px] outline-none"
                          >
                            {gitBranches.branches.map((b) => (
                              <option key={b} value={b} className="bg-[#0e1015] text-[#f3f4f6]">
                                {b}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="truncate">{gitSummary?.isRepo ? gitSummary.branch : 'Sin Git'}</span>
                        )}
                      </span>

                      <div className="flex items-center gap-0.5 text-[var(--text-muted)]">
                        <button
                          onClick={() => setBranchCreatorOpen((v) => !v)}
                          className="rounded p-1 hover:text-[var(--text-primary)]"
                          title="Nueva rama"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => void pullWorkspaceGit()}
                          className="rounded p-1 hover:text-[var(--text-primary)]"
                          title="Git Pull"
                        >
                          <ArrowDownToLine className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => void pushWorkspaceGit()}
                          className="rounded p-1 hover:text-[var(--text-primary)]"
                          title="Git Push"
                        >
                          <ArrowUpFromLine className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => setGitCloneOpen(true)}
                          className="rounded p-1 hover:text-[var(--text-primary)]"
                          title="Clonar repo GitHub"
                        >
                          <GitFork className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {(!gitIdentity.name || !githubUser) && (
                      <button
                        onClick={() => setSettingsOpen(true)}
                        className="flex w-full items-center justify-between rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[10.5px] text-indigo-300 hover:bg-indigo-500/15"
                      >
                        <span>
                          {githubUser
                            ? `GitHub: @${githubUser.login} (falta email Git)`
                            : 'Conectar GitHub / Identidad Git'}
                        </span>
                        <span>Configurar</span>
                      </button>
                    )}

                    {githubUser && gitIdentity.name && (
                      <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)]">
                        <span className="truncate">GitHub: @{githubUser.login}</span>
                        <span className="text-emerald-400">Listo</span>
                      </div>
                    )}

                    {branchCreatorOpen && (
                      <div className="flex gap-1">
                        <input
                          value={newBranchName}
                          onChange={(e) => setNewBranchName(e.target.value)}
                          placeholder="feat/nueva-rama"
                          className="min-w-0 flex-1 rounded border px-2 py-1 font-mono text-[11px] outline-none"
                          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                        />
                        <button
                          onClick={() => {
                            if (newBranchName.trim()) {
                              void checkoutGitBranch(newBranchName.trim(), true);
                              setNewBranchName('');
                              setBranchCreatorOpen(false);
                            }
                          }}
                          className="rounded bg-indigo-600 px-2 py-1 text-[10.5px] text-white"
                        >
                          Crear
                        </button>
                      </div>
                    )}

                    <div className="flex gap-1.5">
                      <input
                        value={commitMsg}
                        onChange={(e) => setCommitMsg(e.target.value)}
                        placeholder="Mensaje del commit..."
                        className="min-w-0 flex-1 rounded border px-2 py-1 text-[11px] outline-none"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                      />
                      <button
                        onClick={() => void commitWorkspaceGit(commitMsg || 'chore: commit from ZynkIDE')}
                        className="flex shrink-0 items-center gap-1 rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
                      >
                        <GitCommitHorizontal className="h-3 w-3" />
                        Commit
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-2 text-xs">
                    {!gitSummary?.summaryLines.length ? (
                      <div className="p-2 text-[11px] text-[var(--text-muted)]">
                        Sin cambios pendientes respecto al último commit.
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="px-1.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                          Cambios ({gitSummary.changedFiles}) · clic para Diff
                        </div>
                        {gitSummary.summaryLines.map((line) => {
                          const rawStatus = line.slice(0, 2);
                          const status = rawStatus.trim() || 'M';
                          const relPath = line.slice(3).trim();
                          const isStaged = rawStatus[0] !== ' ' && rawStatus[0] !== '?';
                          const activeDiff = gitDiffPreview?.filePath === relPath.replace(/\\/g, '/');
                          return (
                            <div
                              key={line}
                              className={`group flex items-center justify-between gap-1 rounded px-2 py-1 text-left font-mono text-[11px] transition ${
                                activeDiff ? 'bg-indigo-500/15' : 'hover:bg-white/[0.05]'
                              }`}
                            >
                              <button
                                onClick={() => void openGitDiff(relPath)}
                                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                              >
                                <FileIcon name={relPath.split('/').pop() ?? relPath} />
                                <span className="truncate text-[var(--text-secondary)]">{relPath}</span>
                              </button>
                              <button
                                onClick={() => void stageWorkspaceFile(relPath, !isStaged)}
                                className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-[var(--text-primary)] group-hover:opacity-100"
                                title={isStaged ? 'Unstage' : 'Stage'}
                              >
                                {isStaged ? <Minus className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                              </button>
                              <span className="shrink-0 text-amber-400">{status}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {workspaceActiveFile && (
              <div className="border-t p-2.5 text-[11px]" style={{ borderColor: 'var(--border-hairline)' }}>
                <button
                  onClick={() => void toggleLongRunningProcess()}
                  className={`flex w-full items-center justify-center gap-1.5 rounded border py-1 text-[11px] font-medium transition ${
                    processRunning
                      ? 'border-red-500/40 bg-red-500/10 text-red-400'
                      : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {processRunning ? (
                    <>
                      <Square className="h-3 w-3" />
                      Detener proceso
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3 text-emerald-400" />
                      Start en segundo plano
                    </>
                  )}
                </button>
              </div>
            )}
          </aside>
        )}

        {/* Main Monaco Area */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div
            className="relative flex h-9 shrink-0 items-center justify-between border-b px-2"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
              <button
                onClick={toggleLeftPanel}
                className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title="Mostrar / ocultar barra lateral"
              >
                <PanelLeft className="h-3.5 w-3.5" />
              </button>

              {workspaceOpenFiles.map((filePath) => {
                const name = filePath.split(/[/\\]/).pop() ?? filePath;
                const active = filePath === workspaceActiveFile && !gitDiffPreview;
                const dirty = workspaceFileContents[filePath] !== workspaceSavedContents[filePath];
                return (
                  <div
                    key={filePath}
                    onClick={() => setWorkspaceActiveFile(filePath)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onOpenContextMenu?.(e.clientX, e.clientY, [
                        {
                          id: 'tab-split',
                          label: 'Abrir al lado (Split)',
                          icon: CONTEXT_ICONS.Columns2,
                          onClick: () => void openInSplit(filePath),
                        },
                        {
                          id: 'tab-close',
                          label: 'Cerrar pestaña',
                          icon: CONTEXT_ICONS.Trash2,
                          onClick: () => closeWorkspaceTab(filePath),
                        },
                      ]);
                    }}
                    className={`group flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 font-mono text-[11.5px] transition ${
                      active
                        ? 'bg-white/[0.07] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                    }`}
                  >
                    <FileIcon name={name} />
                    <span>{name}</span>
                    {dirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        closeWorkspaceTab(filePath);
                      }}
                      className="rounded opacity-0 transition hover:bg-white/10 group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}

              {gitDiffPreview && (
                <div className="flex items-center gap-2 rounded bg-amber-500/15 px-2.5 py-1 font-mono text-[11px] text-amber-300">
                  <span>Diff: {gitDiffPreview.filePath}</span>
                  <button onClick={closeGitDiff} className="hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {workspaceActiveFile && (
                <>
                  <button
                    onClick={() => void handleLoadSymbols()}
                    className={`rounded p-1 transition hover:text-[var(--text-primary)] ${
                      symbolsOpen ? 'text-indigo-400' : 'text-[var(--text-muted)]'
                    }`}
                    title="Símbolos / Outline del archivo"
                  >
                    <ListTree className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() =>
                      setWorkspaceSplitFile(workspaceSplitFile ? null : workspaceActiveFile)
                    }
                    className={`rounded p-1 transition hover:text-[var(--text-primary)] ${
                      workspaceSplitFile ? 'text-indigo-400' : 'text-[var(--text-muted)]'
                    }`}
                    title="Dividir editor (Split View)"
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setTimeMachineOpen(true)}
                    className="rounded p-1 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                    title="Local Time Machine (Historial de versiones)"
                  >
                    <Clock className="h-3.5 w-3.5" />
                  </button>
                </>
              )}

              <button
                onClick={() => setLivePreviewOpen(!livePreviewOpen)}
                className={`rounded p-1 transition hover:text-[var(--text-primary)] ${
                  livePreviewOpen ? 'text-emerald-400' : 'text-[var(--text-muted)]'
                }`}
                title="Live Browser Preview (localhost / HTML)"
              >
                <Globe className="h-3.5 w-3.5" />
              </button>

              <button
                onClick={() => setLiveSharePopover((v) => !v)}
                className={`rounded p-1 transition hover:text-[var(--text-primary)] ${
                  workspaceCollabRoomId ? 'text-emerald-400' : 'text-[var(--text-muted)]'
                }`}
                title="Live Share (Yjs en tiempo real)"
              >
                <Users className="h-3.5 w-3.5" />
              </button>

              <button
                onClick={() => setConsoleTab('terminal')}
                className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title="Abrir Terminal PTY"
              >
                <Terminal className="h-3 w-3" />
                <span className="hidden lg:inline">Terminal</span>
              </button>

              <button
                onClick={toggleEditorRightPanel}
                className={`flex items-center gap-1 rounded px-1.5 py-1 text-[11px] transition hover:text-[var(--text-primary)] ${
                  !pureCodeMode && editorRightOpen ? 'text-indigo-400' : 'text-[var(--text-muted)]'
                }`}
                title="Mostrar / ocultar Agente IA (Ctrl+I)"
              >
                {pureCodeMode ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <PanelRight className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {/* Symbols Popover */}
            {symbolsOpen && (
              <div
                className="absolute right-24 top-10 z-30 max-h-60 w-60 overflow-y-auto rounded-md border p-1.5 shadow-xl"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="mb-1 flex items-center justify-between px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <span>Símbolos ({symbols.length})</span>
                  <button onClick={() => setSymbolsOpen(false)}>
                    <X className="h-3 w-3" />
                  </button>
                </div>
                {symbols.length === 0 ? (
                  <div className="px-2 py-2 text-[11px] text-[var(--text-muted)]">
                    No se detectaron símbolos.
                  </div>
                ) : (
                  symbols.map((sym, i) => (
                    <button
                      key={`${sym.name}-${sym.line}-${i}`}
                      onClick={() => {
                        if (workspaceActiveFile) {
                          void openSearchMatch({
                            path: workspaceActiveFile,
                            line: sym.line,
                            column: 1,
                            preview: sym.name,
                          });
                        }
                        setSymbolsOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded px-2 py-1 text-left font-mono text-[11px] text-[var(--text-secondary)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
                    >
                      <span className="truncate">{sym.name}</span>
                      <span className="text-[var(--text-muted)]">L{sym.line}</span>
                    </button>
                  ))
                )}
              </div>
            )}

            {/* Live Share Popover */}
            {liveSharePopover && (
              <div
                className="absolute right-12 top-10 z-30 w-64 space-y-2.5 rounded-md border p-3 text-xs shadow-xl"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex items-center justify-between font-medium text-[var(--text-primary)]">
                  <span>Live Share (Yjs IDE)</span>
                  <button onClick={() => setLiveSharePopover(false)}>
                    <X className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  </button>
                </div>
                {workspaceCollabRoomId ? (
                  <div className="space-y-2">
                    <div className="selectable-text rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 font-mono text-[11px] text-emerald-300">
                      Sala activa: {workspaceCollabRoomId}
                    </div>
                    <button
                      onClick={() => setWorkspaceCollabRoomId(null)}
                      className="w-full rounded border border-red-500/30 py-1 text-[11px] text-red-400"
                    >
                      Desconectar sala
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <button
                      onClick={() => {
                        const room = `ide-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
                        setWorkspaceCollabRoomId(room);
                        pushToast('success', `Sala Live Share creada: ${room}`);
                      }}
                      className="w-full rounded bg-indigo-600 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-500"
                    >
                      Crear sala para este archivo
                    </button>
                    <div className="flex gap-1">
                      <input
                        value={joinRoomInput}
                        onChange={(e) => setJoinRoomInput(e.target.value)}
                        placeholder="Código sala amigo..."
                        className="min-w-0 flex-1 rounded border px-2 py-1 font-mono text-[11px] outline-none"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                      />
                      <button
                        onClick={() => {
                          if (joinRoomInput.trim()) {
                            setWorkspaceCollabRoomId(joinRoomInput.trim());
                            setJoinRoomInput('');
                          }
                        }}
                        className="rounded border border-[var(--border-hairline)] px-2 text-[11px]"
                      >
                        Unirse
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {!gitDiffPreview && workspaceActiveFile && isHttpFile && <HttpClientBanner content={activeCode} />}

          <div className="flex min-h-0 flex-1 overflow-hidden">
            <div className="min-w-0 flex-1 overflow-hidden">
              {gitDiffPreview ? (
                <ZynkDiffViewer
                  filename={gitDiffPreview.filePath}
                  original={gitDiffPreview.original}
                  modified={liveDiffModified}
                />
              ) : workspaceActiveFile ? (
                <ZynkMonacoEditor
                  filename={workspaceActiveFile}
                  workspaceRoot={workspaceRoot}
                  value={activeCode}
                  yjsSession={collabSession}
                  onChange={(val) => updateWorkspaceFileContent(val)}
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                  <span>Selecciona un archivo del explorador o pulsa Ctrl+P.</span>
                  <button
                    onClick={toggleConsole}
                    className="text-[11px] text-indigo-400 hover:underline"
                  >
                    Abrir Terminal PTY (Ctrl+J)
                  </button>
                </div>
              )}
            </div>

            {workspaceSplitFile && (
              <div
                className="flex min-w-0 flex-1 flex-col border-l"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div
                  className="flex h-7 shrink-0 items-center justify-between border-b px-2.5 font-mono text-[11px]"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <span className="flex items-center gap-1.5 truncate text-[var(--text-secondary)]">
                    <FileIcon name={workspaceSplitFile.split(/[/\\]/).pop() ?? workspaceSplitFile} />
                    {workspaceSplitFile.split(/[/\\]/).pop()} (Split)
                  </span>
                  <button
                    onClick={() => setWorkspaceSplitFile(null)}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-hidden">
                  <ZynkMonacoEditor
                    filename={workspaceSplitFile}
                    workspaceRoot={workspaceRoot}
                    value={splitCode}
                    readOnly
                  />
                </div>
              </div>
            )}
          </div>

          <TerminalDrawer showTerminalInput />
        </section>

        <LivePreviewPane />
        <AiAgentPanel />
      </div>

      <TimeMachineModal />
      <NewProjectModal open={newProjectOpen} onClose={() => setNewProjectOpen(false)} />
    </>
  );
}
