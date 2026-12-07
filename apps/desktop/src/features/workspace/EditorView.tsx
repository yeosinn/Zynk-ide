import { useState } from 'react';
import type { WorkspaceTreeEntry } from '@zynkide/shared';
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GitCommitHorizontal,
  PanelRight,
  Play,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useZynkStore } from '../../core/store';
import { ZynkMonacoEditor } from '../../components/ZynkMonacoEditor';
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
    workspaceRoot,
    workspaceTree,
    workspaceOpenFiles,
    workspaceActiveFile,
    workspaceFileContents,
    workspaceSavedContents,
    gitSummary,
    processRunning,
    editorRightOpen,
    openLocalFolder,
    refreshWorkspaceTree,
    createWorkspaceItem,
    setWorkspaceActiveFile,
    closeWorkspaceTab,
    updateWorkspaceFileContent,
    toggleLongRunningProcess,
    commitWorkspaceGit,
    toggleEditorRightPanel,
  } = useZynkStore();

  const [newItemMode, setNewItemMode] = useState<'file' | 'dir' | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [newProjectOpen, setNewProjectOpen] = useState(false);

  const handleCreateEntry = async () => {
    if (!newItemName.trim() || !newItemMode) return;
    await createWorkspaceItem(newItemName, newItemMode === 'dir');
    setNewItemName('');
    setNewItemMode(null);
  };

  if (!workspaceRoot) {
    return (
      <>
        <div className="flex h-full flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Editor de Proyectos Locales
            </h2>
            <p className="max-w-sm text-xs text-[var(--text-secondary)]">
              Abre cualquier carpeta de tu ordenador o genera un proyecto nuevo (CLI, Mini API HTTP o Bot de Discord) con IntelliSense y Agente IA.
            </p>
          </div>
          <div className="flex gap-2.5">
            <button
              onClick={() => void openLocalFolder()}
              className="flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-500"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Abrir carpeta...
            </button>
            <button
              onClick={() => setNewProjectOpen(true)}
              className="flex items-center gap-2 rounded-md border border-[var(--border-hairline)] px-4 py-2 text-xs text-[var(--text-primary)] transition hover:border-indigo-500/40"
            >
              <Plus className="h-3.5 w-3.5" />
              Nueva plantilla...
            </button>
          </div>
        </div>
        <NewProjectModal open={newProjectOpen} onClose={() => setNewProjectOpen(false)} />
      </>
    );
  }

  const folderName = workspaceRoot.split(/[/\\]/).pop() ?? workspaceRoot;
  const activeCode = workspaceActiveFile ? (workspaceFileContents[workspaceActiveFile] ?? '') : '';

  return (
    <>
      <div className="flex h-full min-h-0 flex-1 overflow-hidden">
        {/* File Explorer */}
        <aside
          className="flex w-60 shrink-0 flex-col justify-between border-r"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col">
            <div
              className="flex h-9 shrink-0 items-center justify-between border-b px-3"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                {folderName}
              </span>
              <div className="flex items-center gap-1 text-[var(--text-muted)]">
                <button onClick={() => setNewItemMode('file')} className="rounded p-1 hover:text-[var(--text-primary)]" title="Nuevo archivo">
                  <FilePlus className="h-3.5 w-3.5" />
                </button>
                <button onClick={() => setNewItemMode('dir')} className="rounded p-1 hover:text-[var(--text-primary)]" title="Nueva carpeta">
                  <FolderPlus className="h-3.5 w-3.5" />
                </button>
                <button onClick={() => void refreshWorkspaceTree()} className="rounded p-1 hover:text-[var(--text-primary)]" title="Actualizar">
                  <RefreshCw className="h-3 w-3" />
                </button>
                <button onClick={() => void openLocalFolder()} className="rounded p-1 hover:text-[var(--text-primary)]" title="Cambiar carpeta">
                  <FolderOpen className="h-3 w-3" />
                </button>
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
                  placeholder={newItemMode === 'dir' ? 'Nombre carpeta...' : 'ej. src/app.mjs'}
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
          </div>

          <div
            className="space-y-2 border-t p-2.5 text-[11px]"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                <GitBranch className="h-3 w-3 text-indigo-400" />
                {gitSummary?.isRepo
                  ? `${gitSummary.branch} (${gitSummary.changedFiles})`
                  : 'Sin Git'}
              </span>
              <button
                onClick={() => void commitWorkspaceGit('chore: snapshot from ZynkIDE')}
                className="flex items-center gap-1 rounded border border-[var(--border-hairline)] px-1.5 py-0.5 text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <GitCommitHorizontal className="h-3 w-3" />
                Commit
              </button>
            </div>

            {workspaceActiveFile && (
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
            )}
          </div>
        </aside>

        {/* Main Monaco Area */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div
            className="flex h-9 shrink-0 items-center justify-between border-b px-2"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center gap-1 overflow-x-auto">
              {workspaceOpenFiles.map((filePath) => {
                const name = filePath.split(/[/\\]/).pop() ?? filePath;
                const active = filePath === workspaceActiveFile;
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
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setNewProjectOpen(true)}
                className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <Plus className="h-3 w-3" />
                Plantilla
              </button>
              <button
                onClick={toggleEditorRightPanel}
                className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title="Panel Agente IA"
              >
                <PanelRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden">
            {workspaceActiveFile ? (
              <ZynkMonacoEditor
                filename={workspaceActiveFile}
                value={activeCode}
                onChange={(val) => updateWorkspaceFileContent(val)}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                Selecciona un archivo del explorador para editarlo.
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
