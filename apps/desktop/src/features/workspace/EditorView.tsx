import { useEffect, useRef, useState, type DragEvent, type MouseEvent } from 'react';
import type { LspSymbolInfo, WorkspaceTreeEntry } from '@zynkide/shared';
import {
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Columns2,
  ExternalLink,
  EyeOff,
  FilePlus,
  FileSearch,
  FolderOpen,
  FolderPlus,
  GitFork,
  Globe,
  Lightbulb,
  ListTree,
  Loader2,
  PanelLeft,
  PanelRight,
  Play,
  Plus,
  RefreshCw,
  ReplaceAll,
  Search,
  Server,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { isTauriEnvironment, lspDocumentSymbols } from '../../core/bridge';
import { createYjsCollabSession, type YjsCollabSession } from '../../core/apiClient';
import { useT } from '../../core/i18n';
import { languageFromFilename } from '../../core/monacoSetup';
import { useZynkStore } from '../../core/store';
import { CONTEXT_ICONS, type ContextMenuItem } from '../../components/ContextMenu';
import { FileIcon } from '../../components/FileIcon';
import { ZynkDiffViewer, ZynkMonacoEditor } from '../../components/ZynkMonacoEditor';
import { NewProjectModal } from '../../components/NewProjectModal';
import { TerminalDrawer } from '../runner/TerminalDrawer';
import { AiAgentPanel } from '../agent/AiAgentPanel';
import { GitSourceControlPanel } from './GitSourceControlPanel';
import { HttpClientBanner } from './HttpClientBanner';
import { LivePreviewPane } from './LivePreviewPane';
import { SshExplorerSection } from './SshExplorerSection';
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
  const {
    workspaceActiveFile,
    openWorkspaceFile,
    openInSplit,
    moveWorkspaceItem,
    deleteWorkspaceItem,
    pushToast,
  } = useZynkStore();
  const [expanded, setExpanded] = useState(depth < 1);
  const [dropOver, setDropOver] = useState(false);
  const relPath = relPathFromAbs(cb.workspaceRoot, entry.path);
  const isCreatingHere = entry.isDir && cb.createTarget?.dirPath === entry.path;
  const isRenaming = cb.renamingPath === entry.path;

  const handleDragStart = (e: DragEvent<HTMLElement>) => {
    e.stopPropagation();
    e.dataTransfer.setData(
      'application/x-zynk-entry',
      JSON.stringify({ path: entry.path, name: entry.name, isDir: entry.isDir })
    );
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const handleFolderDrop = async (e: DragEvent<HTMLElement>) => {
    if (!entry.isDir) return;
    e.preventDefault();
    e.stopPropagation();
    setDropOver(false);
    const raw = e.dataTransfer.getData('application/x-zynk-entry');
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as { path: string };
      if (payload.path && payload.path !== entry.path && !payload.path.startsWith('ssh://')) {
        await moveWorkspaceItem(payload.path, entry.path);
        setExpanded(true);
      }
    } catch {
      // ignore invalid drag
    }
  };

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
          draggable
          onDragStart={handleDragStart}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('application/x-zynk-entry')) {
              e.preventDefault();
              e.stopPropagation();
              setDropOver(true);
            }
          }}
          onDragLeave={() => setDropOver(false)}
          onDrop={(e) => void handleFolderDrop(e)}
          onContextMenu={handleContext}
          className={`group flex items-center pr-1 transition ${
            dropOver ? 'bg-indigo-500/20 ring-1 ring-inset ring-indigo-400/70' : 'hover:bg-white/[0.04]'
          }`}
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
      draggable
      onDragStart={handleDragStart}
      onContextMenu={handleContext}
      className={`group flex items-center pr-1 transition ${
        active ? 'bg-indigo-500/15' : 'hover:bg-white/[0.04]'
      }`}
    >
      <button
        onClick={(e) => {
          if (e.ctrlKey || e.altKey) {
            void openInSplit(entry.path);
          } else {
            void openWorkspaceFile(entry.path);
          }
        }}
        onDoubleClick={() => void openWorkspaceFile(entry.path, { pin: true })}
        style={{ paddingLeft: `${20 + depth * 12}px` }}
        className={`flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-xs ${
          active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
        title="Clic para abrir · Doble clic fijar · Arrastra para mover o enviar a la IA"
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
    sidebarWidth,
    editorSplitPercent,
    ideSettings,
    workspaceRoot,
    workspaceLoading,
    workspaceLoadingLabel,
    recentWorkspaces,
    workspaceTree,
    workspaceOpenFiles,
    workspaceActiveFile,
    workspacePreviewFile,
    workspaceSplitFile,
    workspaceSplitOpenFiles,
    focusedEditorGroup,
    workspaceFileContents,
    workspaceSavedContents,
    workspaceScripts,
    detectedDevUrl,
    searchQuery,
    searchCaseSensitive,
    searchResults,
    gitDiffPreview,
    pendingAiPatches,
    activeAiPatchIdx,
    aiDiffOpenInEditor,
    aiDiffSideBySide,
    sshConnected,
    sshWorkspaceMode,
    sshCurrentFolder,
    processRunning,
    editorRightOpen,
    pureCodeMode,
    livePreviewOpen,
    workspaceCollabRoomId,
    serverUrl,
    currentUser,
    appInfo,
    lspServers,
    toolchains,
    setIdeSidebarTab,
    setSidebarWidth,
    setEditorSplitPercent,
    setFocusedEditorGroup,
    updateIdeSettings,
    toggleLeftPanel,
    setView,
    setQuickOpenOpen,
    setGitCloneOpen,
    setTimeMachineOpen,
    setLivePreviewOpen,
    openLivePreviewForFile,
    setWorkspaceCollabRoomId,
    openLocalFolder,
    openDemoWorkspace,
    closeWorkspace,
    removeRecentWorkspace,
    refreshWorkspaceTree,
    createWorkspaceItem,
    renameWorkspaceItem,
    moveWorkspaceItem,
    openWorkspaceFile,
    setWorkspaceActiveFile,
    setWorkspaceSplitFile,
    closeWorkspaceTab,
    closeTabsBulk,
    closeSplitTab,
    pinWorkspaceTab,
    reorderWorkspaceTab,
    moveTabToGroup,
    swapEditorGroups,
    openInSplit,
    updateWorkspaceFileContent,
    runWorkspaceSearch,
    replaceWorkspaceSearch,
    openSearchMatch,
    openDevPreview,
    closeGitDiff,
    setActiveAiPatchIdx,
    setAiDiffOpenInEditor,
    setAiDiffSideBySide,
    acceptPendingAiPatches,
    rejectPendingAiPatches,
    toggleLongRunningProcess,
    toggleEditorRightPanel,
    toggleConsole,
    setConsoleTab,
    execTerminalCommand,
    pushToast,
  } = useZynkStore();
  const t = useT();

  const sidebarRef = useRef<HTMLElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const [sidebarPxHeight, setSidebarPxHeight] = useState(560);
  const [sshViewBypass, setSshViewBypass] = useState(false);
  const [editorDropSide, setEditorDropSide] = useState<'left' | 'right' | null>(null);
  const [createTarget, setCreateTarget] = useState<{
    dirPath: string;
    relPrefix: string;
    mode: 'file' | 'dir';
  } | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [collabSession, setCollabSession] = useState<YjsCollabSession | null>(null);
  const [joinRoomInput, setJoinRoomInput] = useState('');
  const [liveSharePopover, setLiveSharePopover] = useState(false);
  const [symbolsOpen, setSymbolsOpen] = useState(false);
  const [symbols, setSymbols] = useState<LspSymbolInfo[]>([]);
  const [nodeTipDismissed, setNodeTipDismissed] = useState(false);
  const [toolchainTipDismissed, setToolchainTipDismissed] = useState(false);
  const [replaceQuery, setReplaceQuery] = useState('');
  const [searchUseRegex, setSearchUseRegex] = useState(false);

  useEffect(() => {
    const el = sidebarRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height;
      if (h && h > 100) setSidebarPxHeight(h);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [workspaceRoot, sshViewBypass, sshConnected, leftPanelOpen]);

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
    const rawLang = languageFromFilename(workspaceActiveFile);
    const lang = rawLang === 'c' ? 'cpp' : rawLang;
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

  if (!workspaceRoot && !workspaceLoading && !sshViewBypass && !sshConnected && workspaceOpenFiles.length === 0) {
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

              {isTauriEnvironment() && (
                <button
                  onClick={() => {
                    setSshViewBypass(true);
                    setIdeSidebarTab('explorer');
                  }}
                  className="flex items-center gap-2 rounded-md border px-4 py-2 text-xs text-emerald-300 transition hover:border-emerald-500/40"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <Server className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Conectar por SSH...</span>
                </button>
              )}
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
                  className="divide-y divide-white/[0.06] rounded-md border"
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

  const isSshPrimaryWorkspace = !workspaceRoot && (sshWorkspaceMode || sshConnected || sshViewBypass);
  const folderName = !workspaceRoot
    ? sshConnected
      ? `SSH:${sshCurrentFolder}`
      : 'SSH Remoto'
    : workspaceRoot === 'virtual://zynk-starter'
      ? 'zynk-starter (demo)'
      : workspaceRoot.startsWith('virtual://')
        ? workspaceRoot.slice('virtual://'.length)
        : workspaceRoot.split(/[/\\]/).pop() ?? workspaceRoot;
  const isHttpFile = Boolean(workspaceActiveFile?.toLowerCase().endsWith('.http'));
  const isPreviewableActive = Boolean(
    workspaceActiveFile && /\.(html|htm|svg|md)$/i.test(workspaceActiveFile)
  );
  const splitCode = workspaceSplitFile ? (workspaceFileContents[workspaceSplitFile] ?? '') : '';

  const buildTabMenu = (
    filePath: string,
    group: 'left' | 'right',
    tabs: string[],
    idx: number,
    isPreview: boolean
  ) => {
    const rel = workspaceRoot ? relPathFromAbs(workspaceRoot, filePath) : filePath;
    return [
      ...(group === 'left'
        ? [
            {
              id: 'tab-split',
              label: 'Abrir a la derecha (Split)',
              icon: CONTEXT_ICONS.Columns2,
              onClick: () => void openInSplit(filePath),
            },
            {
              id: 'tab-move-right',
              label: 'Mover a panel derecho',
              icon: CONTEXT_ICONS.Columns2,
              onClick: () => void moveTabToGroup(filePath, 'right'),
            },
          ]
        : [
            {
              id: 'tab-move-left',
              label: 'Mover a panel izquierdo',
              icon: CONTEXT_ICONS.Columns2,
              onClick: () => void moveTabToGroup(filePath, 'left'),
            },
          ]),
      ...(isPreview
        ? [
            {
              id: 'tab-pin',
              label: 'Fijar pestaña',
              icon: CONTEXT_ICONS.Copy,
              onClick: () => pinWorkspaceTab(filePath),
            },
          ]
        : []),
      {
        id: 'tab-copy-rel',
        label: 'Copiar ruta',
        icon: CONTEXT_ICONS.Copy,
        onClick: () => {
          void navigator.clipboard.writeText(rel);
          pushToast('info', `Copiado: ${rel}`);
        },
      },
      {
        id: 'tab-close',
        label: 'Cerrar',
        dividerBefore: true,
        icon: CONTEXT_ICONS.X,
        onClick: () => closeTabsBulk(filePath, 'single', group),
      },
      {
        id: 'tab-close-others',
        label: 'Cerrar otras',
        disabled: tabs.length <= 1,
        icon: CONTEXT_ICONS.X,
        onClick: () => closeTabsBulk(filePath, 'others', group),
      },
      {
        id: 'tab-close-right',
        label: 'Cerrar a la derecha',
        disabled: idx < 0 || idx >= tabs.length - 1,
        icon: CONTEXT_ICONS.X,
        onClick: () => closeTabsBulk(filePath, 'right', group),
      },
      {
        id: 'tab-close-left',
        label: 'Cerrar a la izquierda',
        disabled: idx <= 0,
        icon: CONTEXT_ICONS.X,
        onClick: () => closeTabsBulk(filePath, 'left', group),
      },
      {
        id: 'tab-close-all',
        label: 'Cerrar todas',
        danger: true,
        icon: CONTEXT_ICONS.Trash2,
        onClick: () => closeTabsBulk(filePath, 'all', group),
      },
    ];
  };

  // Keep Diff viewer live-synced with current workspace buffer
  const liveDiffModified = gitDiffPreview
    ? ((gitDiffPreview.targetAbsPath && workspaceFileContents[gitDiffPreview.targetAbsPath]) ??
        gitDiffPreview.current)
    : '';

  const treeCallbacks: TreeRowCallbacks = {
    workspaceRoot: workspaceRoot ?? '',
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

  const handleSidebarResize = (startEvt: MouseEvent) => {
    startEvt.preventDefault();
    const startX = startEvt.clientX;
    const initialW = sidebarWidth;
    const onMove = (moveEvt: globalThis.MouseEvent) => {
      setSidebarWidth(initialW + (moveEvt.clientX - startX));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleEditorSplitResize = (startEvt: MouseEvent, containerEl: HTMLElement | null) => {
    startEvt.preventDefault();
    const startX = startEvt.clientX;
    const initialPct = editorSplitPercent;
    const width = containerEl?.clientWidth || 900;
    const onMove = (moveEvt: globalThis.MouseEvent) => {
      const deltaPct = ((moveEvt.clientX - startX) / width) * 100;
      setEditorSplitPercent(initialPct + deltaPct);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <>
      <div className="flex h-full min-h-0 flex-1 overflow-hidden">
        {/* Left IDE Sidebar: Explorer + SSH / Search / Git */}
        {leftPanelOpen && (
          <aside
            ref={sidebarRef}
            className="relative flex shrink-0 flex-col justify-between border-r"
            style={{
              width: `${sidebarWidth}px`,
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            {/* Right Edge Draggable Splitter for Left Sidebar */}
            <div
              onMouseDown={handleSidebarResize}
              className="absolute -right-[2px] top-0 z-20 h-full w-1 cursor-col-resize bg-transparent transition hover:bg-indigo-500/60"
              title="Arrastrar para redimensionar barra lateral"
            />
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div
                className="flex h-9 shrink-0 items-center justify-between border-b px-2 text-[11px]"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex items-center gap-1">
                  {(['explorer', 'search', 'git'] as const).map((tabKey) => {
                    const labels = {
                      explorer: t.tabFiles,
                      search: t.tabSearch,
                      git: t.tabGit,
                    };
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
                  onClick={() => {
                    setSshViewBypass(false);
                    closeWorkspace();
                  }}
                  className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  title="Volver a pantalla de bienvenida"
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
                    <button
                      onClick={() => void openLocalFolder()}
                      className="flex min-w-0 items-center gap-1 truncate text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      title={t.switchProject}
                    >
                      <span className="truncate">{folderName}</span>
                    </button>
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
                    onDragOver={(e) => {
                      if (workspaceRoot && e.dataTransfer.types.includes('application/x-zynk-entry')) {
                        e.preventDefault();
                      }
                    }}
                    onDrop={(e) => {
                      if (!workspaceRoot) return;
                      const raw = e.dataTransfer.getData('application/x-zynk-entry');
                      if (!raw) return;
                      e.preventDefault();
                      try {
                        const p = JSON.parse(raw) as { path: string };
                        if (p.path && !p.path.startsWith('ssh://')) {
                          void moveWorkspaceItem(p.path, '');
                        }
                      } catch {
                        // ignore
                      }
                    }}
                    onContextMenu={(e) => {
                      if (workspaceRoot && e.target === e.currentTarget) {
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
                    className={
                      isSshPrimaryWorkspace && !workspaceLoading
                        ? 'hidden'
                        : 'min-h-0 flex-1 overflow-y-auto py-1.5'
                    }
                  >
                    {workspaceLoading ? (
                      <div className="flex items-center gap-2 p-3 text-xs text-[var(--text-secondary)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                        <span>{t.loadingProject}</span>
                      </div>
                    ) : !workspaceRoot ? (
                      <div className="space-y-2 p-3 text-[11px] text-[var(--text-muted)]">
                        <div>No hay carpeta local abierta.</div>
                        {isTauriEnvironment() && (
                          <button
                            onClick={() => void openLocalFolder()}
                            className="rounded border border-[var(--border-hairline)] px-2.5 py-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            Abrir carpeta local...
                          </button>
                        )}
                      </div>
                    ) : (
                      workspaceTree.map((entry) => (
                        <TreeItem key={entry.path} entry={entry} depth={0} cb={treeCallbacks} />
                      ))
                    )}
                  </div>

                  {workspaceScripts.length > 0 && !isSshPrimaryWorkspace && (
                    <div
                      className="shrink-0 border-t px-2.5 py-2"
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

                  {/* Remote SSH Explorer Section */}
                  <SshExplorerSection
                    containerHeightPx={sidebarPxHeight}
                    fullHeight={isSshPrimaryWorkspace}
                  />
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
                        onClick={() => setSearchUseRegex((v) => !v)}
                        className={`rounded px-1 font-mono text-[10px] ${
                          searchUseRegex
                            ? 'bg-indigo-600 text-white'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                        title="Expresión regular (Regex)"
                      >
                        .*
                      </button>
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
                    <div className="flex items-center gap-1.5">
                      <div
                        className="flex min-w-0 flex-1 items-center gap-1.5 rounded border px-2 py-1"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                      >
                        <ReplaceAll className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                        <input
                          value={replaceQuery}
                          onChange={(e) => setReplaceQuery(e.target.value)}
                          placeholder="Reemplazar por..."
                          className="w-full bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
                        />
                      </div>
                      <button
                        disabled={!searchQuery.trim() || searchResults.length === 0}
                        onClick={() =>
                          void replaceWorkspaceSearch({
                            query: searchQuery,
                            replacement: replaceQuery,
                            caseSensitive: searchCaseSensitive,
                            useRegex: searchUseRegex,
                          })
                        }
                        className="shrink-0 rounded bg-indigo-600/90 px-2 py-1 text-[10.5px] font-medium text-white transition hover:bg-indigo-500 disabled:opacity-40"
                        title="Reemplazar todas las coincidencias encontradas"
                      >
                        Reemplazar
                      </button>
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      {searchQuery.trim()
                        ? `${searchResults.length} coincidencias`
                        : 'Escribe para buscar y reemplazar en archivos'}
                    </div>
                  </div>

                  <div className="flex-1 space-y-1 overflow-y-auto p-1.5">
                    {searchResults.map((hit, idx) => (
                      <div
                        key={`${hit.path}:${hit.line}:${idx}`}
                        className="group flex items-center gap-1 rounded px-2 py-1.5 transition hover:bg-white/[0.05]"
                      >
                        <button
                          onClick={() => void openSearchMatch(hit)}
                          className="flex min-w-0 flex-1 flex-col text-left"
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
                        <button
                          onClick={() =>
                            void replaceWorkspaceSearch({
                              query: searchQuery,
                              replacement: replaceQuery,
                              caseSensitive: searchCaseSensitive,
                              useRegex: searchUseRegex,
                              relPath: hit.path,
                            })
                          }
                          className="shrink-0 rounded px-1.5 py-0.5 text-[9.5px] text-indigo-300 opacity-0 transition hover:bg-indigo-500/20 group-hover:opacity-100"
                          title={`Reemplazar en ${hit.path}`}
                        >
                          <ReplaceAll className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* GIT TAB */}
              {ideSidebarTab === 'git' && <GitSourceControlPanel />}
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

              {workspaceOpenFiles.map((filePath, idx) => {
                const name = filePath.split(/[/\\]/).pop() ?? filePath;
                const active = filePath === workspaceActiveFile && !gitDiffPreview;
                const dirty = workspaceFileContents[filePath] !== workspaceSavedContents[filePath];
                const isPreview = workspacePreviewFile === filePath && !dirty;
                const isSsh = filePath.startsWith('ssh://');
                return (
                  <div
                    key={filePath}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/x-zynk-tab',
                        JSON.stringify({ index: idx, filePath, fromGroup: 'left' })
                      );
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes('application/x-zynk-tab')) {
                        e.preventDefault();
                      }
                    }}
                    onDrop={(e) => {
                      const raw = e.dataTransfer.getData('application/x-zynk-tab');
                      if (!raw) return;
                      e.preventDefault();
                      try {
                        const data = JSON.parse(raw) as {
                          index: number;
                          filePath: string;
                          fromGroup: 'left' | 'right';
                        };
                        if (data.fromGroup === 'left') {
                          reorderWorkspaceTab(data.index, idx);
                        } else {
                          void moveTabToGroup(data.filePath, 'left');
                        }
                      } catch {
                        // ignore
                      }
                    }}
                    onClick={() => {
                      setWorkspaceActiveFile(filePath);
                      setFocusedEditorGroup('left');
                    }}
                    onDoubleClick={() => pinWorkspaceTab(filePath)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onOpenContextMenu?.(
                        e.clientX,
                        e.clientY,
                        buildTabMenu(filePath, 'left', workspaceOpenFiles, idx, isPreview)
                      );
                    }}
                    className={`group flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 font-mono text-[11.5px] transition ${
                      active
                        ? 'bg-white/[0.08] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                    }`}
                    title={isPreview ? 'Pestaña de vista previa (doble clic para fijar)' : filePath}
                  >
                    <FileIcon name={name} />
                    <span className={isPreview ? 'italic' : ''}>{name}</span>
                    {isSsh && (
                      <span className="rounded bg-emerald-500/20 px-1 text-[9px] text-emerald-300">
                        SSH
                      </span>
                    )}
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
              <button
                onClick={() =>
                  updateIdeSettings({
                    defaultFileOpenTarget:
                      ideSettings.defaultFileOpenTarget === 'splitRight' ? 'active' : 'splitRight',
                  })
                }
                className={`hidden items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] transition sm:flex ${
                  ideSettings.defaultFileOpenTarget === 'splitRight'
                    ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
                    : 'border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
                title="Cambiar si al hacer clic en un archivo se abre encima o a la derecha (Split)"
              >
                <Columns2 className="h-2.5 w-2.5" />
                {ideSettings.defaultFileOpenTarget === 'splitRight' ? t.clickRight : t.clickAbove}
              </button>

              {isPreviewableActive && (
                <button
                  onClick={() => void openLivePreviewForFile(workspaceActiveFile)}
                  className="flex items-center gap-1 whitespace-nowrap rounded bg-emerald-600/20 px-2 py-0.5 text-[10.5px] font-medium text-emerald-300 transition hover:bg-emerald-600/30"
                  title="Probar este archivo HTML/Markdown/SVG en vivo"
                >
                  <Globe className="h-3 w-3" />
                  {t.previewHtml}
                </button>
              )}

              {workspaceScripts.some((sc) => ['dev', 'start', 'preview'].includes(sc.name)) && (
                <button
                  onClick={() => void openDevPreview()}
                  className="hidden items-center gap-1 whitespace-nowrap rounded border border-indigo-500/35 bg-indigo-500/15 px-2 py-0.5 text-[10.5px] font-medium text-indigo-200 transition hover:bg-indigo-500/25 md:flex"
                  title={detectedDevUrl ? `Abrir ${detectedDevUrl}` : 'Iniciar Dev Server y abrir Live Preview'}
                >
                  <Globe className="h-3 w-3 text-indigo-300" />
                  Dev Preview
                </button>
              )}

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
                onClick={() => {
                  if (livePreviewOpen) setLivePreviewOpen(false);
                  else void openLivePreviewForFile(workspaceActiveFile);
                }}
                className={`rounded p-1 transition hover:text-[var(--text-primary)] ${
                  livePreviewOpen ? 'text-emerald-400' : 'text-[var(--text-muted)]'
                }`}
                title="Live Browser Preview (HTML / CSS / JS / localhost)"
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

          {!gitDiffPreview && workspaceActiveFile && (() => {
            const rel = workspaceRoot
              ? relPathFromAbs(workspaceRoot, workspaceActiveFile)
              : workspaceActiveFile;
            const segments = rel.split(/[/\\]/).filter(Boolean);
            return (
              <div
                className="flex h-6 shrink-0 items-center gap-1 overflow-x-auto border-b px-3 font-mono text-[10.5px] text-[var(--text-muted)]"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              >
                {segments.map((seg, idx) => {
                  const isLast = idx === segments.length - 1;
                  return (
                    <span key={`${seg}-${idx}`} className="flex shrink-0 items-center gap-1">
                      {idx > 0 && <ChevronRight className="h-2.5 w-2.5 opacity-60" />}
                      <button
                        onClick={() => (isLast ? void handleLoadSymbols() : setQuickOpenOpen(true))}
                        className={`flex items-center gap-1 rounded px-1 py-0.5 transition hover:bg-white/[0.05] ${
                          isLast ? 'font-medium text-[var(--text-primary)]' : 'hover:text-[var(--text-secondary)]'
                        }`}
                        title={isLast ? 'Ver símbolos del archivo' : 'Ir rápido a otro archivo (Ctrl+P)'}
                      >
                        {isLast && <FileIcon name={seg} />}
                        <span>{seg}</span>
                      </button>
                    </span>
                  );
                })}
              </div>
            );
          })()}
          {!gitDiffPreview && workspaceActiveFile && isHttpFile && <HttpClientBanner content={activeCode} />}
          {!nodeTipDismissed &&
            isTauriEnvironment() &&
            appInfo &&
            !appInfo.runtime &&
            workspaceScripts.some((s) => s.source === 'npm') && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
                style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.08)',
                  borderColor: 'rgba(245, 158, 11, 0.28)',
                }}
              >
                <div className="flex items-center gap-2 text-amber-200">
                  <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>
                    <strong>Tip:</strong> No tienes Node.js instalado en este equipo; por eso no puedes ejecutar scripts npm o ves avisos en imports como <code>react</code>.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href="https://nodejs.org/es/download"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 rounded bg-amber-600/90 px-2 py-0.5 text-[10.5px] font-medium text-white hover:bg-amber-500"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Instalar Node.js
                  </a>
                  <button
                    onClick={() => setNodeTipDismissed(true)}
                    className="rounded p-0.5 text-amber-200/70 hover:text-amber-100"
                    title="Ocultar tip"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

          {!toolchainTipDismissed &&
            isTauriEnvironment() &&
            toolchains.length > 0 && (() => {
              const hasCmake = workspaceScripts.some((s) => s.source === 'cmake');
              const cmakeReady = toolchains.find((t) => t.id === 'cmake')?.available ?? true;
              const hasGradle = workspaceScripts.some((s) => s.source === 'gradle');
              const javaReady = toolchains.find((t) => t.id === 'java')?.available ?? true;
              const adbReady = toolchains.find((t) => t.id === 'adb')?.available ?? true;

              const missing = hasCmake && !cmakeReady
                ? {
                    msg: 'Proyecto CMake detectado pero falta CMake en tu PATH para configurar o compilar.',
                    url: 'https://cmake.org/download/',
                    btn: 'Instalar CMake',
                  }
                : hasGradle && (!javaReady || !adbReady)
                  ? {
                      msg: `Proyecto Android/Gradle detectado (${!javaReady ? 'falta Java JDK' : 'falta Android ADB en PATH'}).`,
                      url: 'https://developer.android.com/tools/releases/platform-tools',
                      btn: 'Descargar Platform Tools',
                    }
                  : null;
              if (!missing) return null;
              return (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
                  style={{
                    backgroundColor: 'rgba(245, 158, 11, 0.08)',
                    borderColor: 'rgba(245, 158, 11, 0.28)',
                  }}
                >
                  <div className="flex items-center gap-2 text-amber-200">
                    <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span>
                      <strong>Tip:</strong> {missing.msg}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={missing.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 rounded bg-amber-600/90 px-2 py-0.5 text-[10.5px] font-medium text-white hover:bg-amber-500"
                    >
                      <ExternalLink className="h-3 w-3" />
                      {missing.btn}
                    </a>
                    <button
                      onClick={() => setToolchainTipDismissed(true)}
                      className="rounded p-0.5 text-amber-200/70 hover:text-amber-100"
                      title="Ocultar tip"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })()}

          <div
            ref={splitContainerRef}
            onDragOver={(e) => {
              if (
                e.dataTransfer.types.includes('application/x-zynk-entry') ||
                e.dataTransfer.types.includes('application/x-zynk-tab')
              ) {
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = e.clientX - rect.left;
                setEditorDropSide(relX > rect.width * 0.58 ? 'right' : 'left');
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setEditorDropSide(null);
              }
            }}
            onDrop={(e) => {
              const side = editorDropSide ?? 'left';
              setEditorDropSide(null);
              const rawEntry = e.dataTransfer.getData('application/x-zynk-entry');
              if (rawEntry) {
                e.preventDefault();
                try {
                  const payload = JSON.parse(rawEntry) as { path: string; isDir: boolean };
                  if (!payload.isDir) {
                    void openWorkspaceFile(payload.path, {
                      target: side === 'right' ? 'right' : 'left',
                      pin: true,
                    });
                  }
                } catch {
                  // ignore
                }
                return;
              }
              const rawTab = e.dataTransfer.getData('application/x-zynk-tab');
              if (rawTab) {
                e.preventDefault();
                try {
                  const tabData = JSON.parse(rawTab) as { filePath: string };
                  void moveTabToGroup(tabData.filePath, side === 'right' ? 'right' : 'left');
                } catch {
                  // ignore
                }
              }
            }}
            className="relative flex min-h-0 flex-1 overflow-hidden"
          >
            {workspaceLoading && !workspaceActiveFile && (
              <div
                className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 backdrop-blur-[1px]"
                style={{ backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 88%, transparent)' }}
              >
                <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
                <div className="text-xs font-medium text-[var(--text-primary)]">{t.loadingProject}</div>
                {workspaceLoadingLabel && (
                  <div className="font-mono text-[11px] text-[var(--text-muted)]">
                    {workspaceLoadingLabel}
                  </div>
                )}
              </div>
            )}

            {editorDropSide && (
              <div
                className={`pointer-events-none absolute top-2 bottom-2 z-30 flex items-center justify-center rounded-lg border-2 border-dashed border-indigo-400/70 bg-indigo-500/15 text-xs font-medium text-indigo-200 backdrop-blur-[1px] ${
                  editorDropSide === 'right' ? 'right-2 w-[46%]' : 'left-2 w-[46%]'
                }`}
              >
                {editorDropSide === 'right'
                  ? 'Soltar para abrir a la derecha (Split)'
                  : 'Soltar para abrir en este panel'}
              </div>
            )}

            <div
              onMouseDown={() => setFocusedEditorGroup('left')}
              style={{
                width: workspaceSplitFile ? `${editorSplitPercent}%` : '100%',
              }}
              className={`min-w-0 shrink-0 overflow-hidden ${
                workspaceSplitFile && focusedEditorGroup === 'left'
                  ? 'ring-1 ring-inset ring-indigo-500/35'
                  : ''
              }`}
            >
              {gitDiffPreview ? (
                <ZynkDiffViewer
                  filename={gitDiffPreview.filePath}
                  original={gitDiffPreview.original}
                  modified={liveDiffModified}
                />
              ) : aiDiffOpenInEditor && pendingAiPatches.length > 0 ? (() => {
                const safeIdx = Math.min(activeAiPatchIdx, pendingAiPatches.length - 1);
                const patch = pendingAiPatches[safeIdx];
                const fileName = patch.filename.split(/[/\\]/).pop() ?? patch.filename;
                const destName = patch.moveToFilename
                  ? patch.moveToFilename.split(/[/\\]/).pop() ?? patch.moveToFilename
                  : '';
                return (
                  <div className="flex h-full flex-col overflow-hidden">
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
                      style={{
                        backgroundColor: 'rgba(99, 102, 241, 0.08)',
                        borderColor: 'rgba(99, 102, 241, 0.3)',
                      }}
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                        <span className="font-semibold text-indigo-200">Cambios IA:</span>
                        {pendingAiPatches.length > 1 ? (
                          pendingAiPatches.map((item, idx) => {
                            const n = item.filename.split(/[/\\]/).pop() ?? item.filename;
                            return (
                              <button
                                key={`${item.filename}-${idx}`}
                                onClick={() => setActiveAiPatchIdx(idx)}
                                className={`rounded border px-1.5 py-0.5 font-mono text-[10.5px] ${
                                  idx === safeIdx
                                    ? 'border-indigo-400/60 bg-indigo-500/20 text-white'
                                    : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-white'
                                }`}
                              >
                                {n}
                              </button>
                            );
                          })
                        ) : (
                          <span className="font-mono text-[var(--text-primary)]">
                            {patch.action === 'move' ? `${fileName} → ${destName}` : fileName}
                          </span>
                        )}
                        {patch.warning && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-200">
                            {patch.warning}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setAiDiffSideBySide(!aiDiffSideBySide)}
                          className="rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          title="Alternar vista lado a lado o inline"
                        >
                          {aiDiffSideBySide ? 'Inline' : 'Lado a lado'}
                        </button>
                        <button
                          onClick={() => rejectPendingAiPatches()}
                          className="flex items-center gap-1 rounded border border-red-500/35 bg-red-500/15 px-2 py-0.5 text-[10.5px] font-medium text-red-200 hover:bg-red-500/25"
                        >
                          <X className="h-3 w-3" />
                          Rechazar
                        </button>
                        <button
                          onClick={() => void acceptPendingAiPatches()}
                          className="flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-0.5 text-[10.5px] font-medium text-white hover:bg-emerald-500"
                        >
                          <Check className="h-3 w-3" />
                          {pendingAiPatches.length > 1 ? 'Aceptar todo' : 'Aceptar'}
                        </button>
                        <button
                          onClick={() => setAiDiffOpenInEditor(false)}
                          className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          title="Cerrar vista grande (mantener en panel IA)"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="min-h-0 flex-1 overflow-hidden">
                      <ZynkDiffViewer
                        filename={patch.filename}
                        original={patch.original}
                        modified={patch.modified}
                        sideBySide={aiDiffSideBySide}
                      />
                    </div>
                  </div>
                );
              })() : workspaceActiveFile ? (
                <ZynkMonacoEditor
                  filename={workspaceActiveFile}
                  workspaceRoot={workspaceRoot}
                  value={activeCode}
                  yjsSession={collabSession}
                  onFocusPane={() => setFocusedEditorGroup('left')}
                  onChange={(val) => updateWorkspaceFileContent(val, workspaceActiveFile)}
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                  <span>Selecciona un archivo del explorador local/SSH o pulsa Ctrl+P.</span>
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
              <>
                <div
                  onMouseDown={(e) => handleEditorSplitResize(e, splitContainerRef.current)}
                  className="w-1 shrink-0 cursor-col-resize bg-white/[0.04] transition hover:bg-indigo-500/70"
                  title="Arrastrar para redimensionar Split View"
                />
                <div
                  onMouseDown={() => setFocusedEditorGroup('right')}
                  className={`flex min-w-0 flex-1 flex-col overflow-hidden ${
                    focusedEditorGroup === 'right' ? 'ring-1 ring-inset ring-indigo-500/45' : ''
                  }`}
                >
                  <div
                    className="flex h-8 shrink-0 items-center justify-between border-b px-2 font-mono text-[11px]"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
                      {(workspaceSplitOpenFiles.length > 0
                        ? workspaceSplitOpenFiles
                        : [workspaceSplitFile]
                      ).map((sp, spIdx, spArr) => {
                        const sName = sp.split(/[/\\]/).pop() ?? sp;
                        const sActive = sp === workspaceSplitFile;
                        const sDirty = workspaceFileContents[sp] !== workspaceSavedContents[sp];
                        return (
                          <div
                            key={sp}
                            onClick={() => {
                              setWorkspaceSplitFile(sp);
                              setFocusedEditorGroup('right');
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              onOpenContextMenu?.(
                                e.clientX,
                                e.clientY,
                                buildTabMenu(sp, 'right', spArr, spIdx, false)
                              );
                            }}
                            className={`group flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 transition ${
                              sActive
                                ? 'bg-white/[0.08] text-[var(--text-primary)]'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                            }`}
                          >
                            <FileIcon name={sName} />
                            <span className="truncate">{sName}</span>
                            {sDirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                closeSplitTab(sp);
                              }}
                              className="rounded opacity-0 hover:bg-white/10 group-hover:opacity-100"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex shrink-0 items-center gap-1 text-[var(--text-muted)]">
                      <button
                        onClick={swapEditorGroups}
                        className="rounded p-1 hover:text-[var(--text-primary)]"
                        title="Intercambiar panel izquierdo y derecho"
                      >
                        <ArrowLeftRight className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => void moveTabToGroup(workspaceSplitFile, 'left')}
                        className="rounded px-1 text-[10px] hover:text-[var(--text-primary)]"
                        title="Mover este archivo al panel izquierdo"
                      >
                        ←
                      </button>
                      <button
                        onClick={() => setWorkspaceSplitFile(null)}
                        className="rounded p-1 hover:text-[var(--text-primary)]"
                        title="Cerrar grupo derecho"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="min-h-0 flex-1 overflow-hidden">
                    <ZynkMonacoEditor
                      filename={workspaceSplitFile}
                      workspaceRoot={workspaceRoot}
                      value={splitCode}
                      onFocusPane={() => setFocusedEditorGroup('right')}
                      onChange={(val) => updateWorkspaceFileContent(val, workspaceSplitFile)}
                    />
                  </div>
                </div>
              </>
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
