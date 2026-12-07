import { useState } from 'react';
import type { WorkspaceTreeEntry } from '@zynkide/shared';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  FileCode2,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GitCommitHorizontal,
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
  X,
} from 'lucide-react';
import { isTauriEnvironment } from '../../core/bridge';
import { useZynkStore } from '../../core/store';
import { ZynkDiffViewer, ZynkMonacoEditor } from '../../components/ZynkMonacoEditor';
import { TerminalDrawer } from '../runner/TerminalDrawer';
import { NewProjectModal } from '../../components/NewProjectModal';
import { AiAgentPanel } from '../agent/AiAgentPanel';

function TreeItem({ entry, depth }: { entry: WorkspaceTreeEntry; depth: number }) {
  const { workspaceActiveFile, openWorkspaceFile, deleteWorkspaceItem } = useZynkStore();
  const [expanded, setExpanded] = useState(depth < 1);

  if (entry.isDir) {
    return (
      <div>
        <div className="group flex items-center pr-1 hover:bg-white/[0.04]">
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
            <Folder className="h-3.5 w-3.5 shrink-0 text-indigo-400/80" strokeWidth={1.6} />
            <span className="truncate">{entry.name}</span>
          </button>
          <button
            onClick={() => void deleteWorkspaceItem(entry.path)}
            className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-red-400 group-hover:opacity-100"
            title="Eliminar carpeta"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
        {expanded &&
          entry.children.map((child) => (
            <TreeItem key={child.path} entry={child} depth={depth + 1} />
          ))}
      </div>
    );
  }

  const active = workspaceActiveFile === entry.path;

  return (
    <div
      className={`group flex items-center pr-1 transition ${
        active ? 'bg-indigo-500/15' : 'hover:bg-white/[0.04]'
      }`}
    >
      <button
        onClick={() => void openWorkspaceFile(entry.path)}
        style={{ paddingLeft: `${22 + depth * 12}px` }}
        className={`flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-xs ${
          active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
        <span className="truncate">{entry.name}</span>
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

export function EditorView() {
  const {
    ideSidebarTab,
    leftPanelOpen,
    workspaceRoot,
    recentWorkspaces,
    workspaceTree,
    workspaceOpenFiles,
    workspaceActiveFile,
    workspaceFileContents,
    workspaceSavedContents,
    searchQuery,
    searchCaseSensitive,
    searchResults,
    gitSummary,
    gitDiffPreview,
    processRunning,
    editorRightOpen,
    setIdeSidebarTab,
    toggleLeftPanel,
    setView,
    openLocalFolder,
    openDemoWorkspace,
    closeWorkspace,
    removeRecentWorkspace,
    refreshWorkspaceTree,
    createWorkspaceItem,
    setWorkspaceActiveFile,
    closeWorkspaceTab,
    updateWorkspaceFileContent,
    runWorkspaceSearch,
    openSearchMatch,
    openGitDiff,
    closeGitDiff,
    toggleLongRunningProcess,
    commitWorkspaceGit,
    toggleEditorRightPanel,
    toggleConsole,
    setConsoleTab,
  } = useZynkStore();

  const [newItemMode, setNewItemMode] = useState<'file' | 'dir' | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [commitMsg, setCommitMsg] = useState('chore: update from ZynkIDE');

  const handleCreateEntry = async () => {
    if (!newItemName.trim() || !newItemMode) return;
    await createWorkspaceItem(newItemName, newItemMode === 'dir');
    setNewItemName('');
    setNewItemMode(null);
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
                Editor minimalista con Monaco IntelliSense multi-archivo, terminal PTY interactiva, control Git con Diff, Skills (`SKILL.md`), servidores MCP y agente IA con Checkpoints.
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
                onClick={() => void openDemoWorkspace()}
                className={`flex items-center gap-2 rounded-md px-4 py-2 text-xs font-medium transition ${
                  isTauriEnvironment()
                    ? 'border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-indigo-500/40'
                    : 'bg-indigo-600 text-white hover:bg-indigo-500'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Abrir proyecto demo TypeScript</span>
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
                  Aún no has abierto proyectos recientes. Abre una carpeta o prueba el proyecto demo.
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
                        <Folder className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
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

            {/* Quick CTA to integrated Learning module */}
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
      : workspaceRoot.split(/[/\\]/).pop() ?? workspaceRoot;
  const activeCode = workspaceActiveFile ? (workspaceFileContents[workspaceActiveFile] ?? '') : '';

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
              {/* Sidebar Tab Strip */}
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
                      <button onClick={() => setNewItemMode('file')} className="rounded p-1 hover:text-[var(--text-primary)]" title="Nuevo archivo">
                        <FilePlus className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => setNewItemMode('dir')} className="rounded p-1 hover:text-[var(--text-primary)]" title="Nueva carpeta">
                        <FolderPlus className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => void refreshWorkspaceTree()} className="rounded p-1 hover:text-[var(--text-primary)]" title="Actualizar">
                        <RefreshCw className="h-3 w-3" />
                      </button>
                      {isTauriEnvironment() && (
                        <button onClick={() => void openLocalFolder()} className="rounded p-1 hover:text-[var(--text-primary)]" title="Cambiar carpeta">
                          <FolderOpen className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {newItemMode && (
                    <div className="border-b p-2" style={{ borderColor: 'var(--border-hairline)' }}>
                      <input
                        autoFocus
                        value={newItemName}
                        onChange={(e) => setNewItemName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleCreateEntry();
                          if (e.key === 'Escape') setNewItemMode(null);
                        }}
                        placeholder={newItemMode === 'dir' ? 'Nombre carpeta...' : 'ej. src/app.ts'}
                        className="w-full rounded border px-2 py-1 font-mono text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-hairline)',
                        }}
                      />
                    </div>
                  )}

                  <div className="flex-1 overflow-y-auto py-1.5">
                    {workspaceTree.map((entry) => (
                      <TreeItem key={entry.path} entry={entry} depth={0} />
                    ))}
                  </div>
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
                          <span className="truncate text-indigo-400">{hit.path}</span>
                          <span className="shrink-0 text-[var(--text-muted)]">:{hit.line}</span>
                        </div>
                        <div className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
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
                  <div className="space-y-2 border-b p-3 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                        <GitBranch className="h-3.5 w-3.5 text-indigo-400" />
                        {gitSummary?.isRepo ? gitSummary.branch : 'Sin repositorio Git'}
                      </span>
                      <button
                        onClick={() => void refreshWorkspaceTree()}
                        className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <RefreshCw className="h-3 w-3" />
                      </button>
                    </div>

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
                          const status = line.slice(0, 2).trim() || 'M';
                          const relPath = line.slice(3).trim();
                          return (
                            <button
                              key={line}
                              onClick={() => void openGitDiff(relPath)}
                              className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left font-mono text-[11px] transition hover:bg-white/[0.05]"
                            >
                              <span className="truncate text-[var(--text-secondary)]">{relPath}</span>
                              <span className="shrink-0 text-amber-400">{status}</span>
                            </button>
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
            className="flex h-9 shrink-0 items-center justify-between border-b px-2"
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
                    className={`group flex cursor-pointer items-center gap-2 rounded px-2.5 py-1 font-mono text-[11.5px] transition ${
                      active
                        ? 'bg-white/[0.07] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                    }`}
                  >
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
              <button
                onClick={() => setConsoleTab('terminal')}
                className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title="Abrir Terminal PTY"
              >
                <Terminal className="h-3 w-3" />
                Terminal
              </button>
              <button
                onClick={() => setNewProjectOpen(true)}
                className="hidden items-center gap-1 rounded px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:flex"
              >
                <Plus className="h-3 w-3" />
                Plantilla
              </button>
              <button
                onClick={toggleEditorRightPanel}
                className={`rounded p-1 transition hover:text-[var(--text-primary)] ${
                  editorRightOpen ? 'text-indigo-400' : 'text-[var(--text-muted)]'
                }`}
                title="Panel Agente IA"
              >
                <PanelRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden">
            {gitDiffPreview ? (
              <ZynkDiffViewer
                filename={gitDiffPreview.filePath}
                original={gitDiffPreview.original}
                modified={gitDiffPreview.current}
              />
            ) : workspaceActiveFile ? (
              <ZynkMonacoEditor
                filename={workspaceActiveFile}
                workspaceRoot={workspaceRoot}
                value={activeCode}
                onChange={(val) => updateWorkspaceFileContent(val)}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <span>Selecciona un archivo del explorador para editarlo.</span>
                <button
                  onClick={toggleConsole}
                  className="text-[11px] text-indigo-400 hover:underline"
                >
                  O abre la Terminal PTY (Ctrl+J)
                </button>
              </div>
            )}
          </div>

          <TerminalDrawer showTerminalInput />
        </section>

        {editorRightOpen && <AiAgentPanel />}
      </div>
      <NewProjectModal open={newProjectOpen} onClose={() => setNewProjectOpen(false)} />
    </>
  );
}
