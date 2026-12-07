import { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  GitBranch,
  GitCommitHorizontal,
  GitFork,
  History,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  UploadCloud,
} from 'lucide-react';
import { useZynkStore } from '../../core/store';
import { FileIcon } from '../../components/FileIcon';

export function GitSourceControlPanel() {
  const {
    workspaceRoot,
    gitSummary,
    gitBranches,
    gitAheadBehind,
    gitCommits,
    gitDiffPreview,
    gitIdentity,
    githubUser,
    setGitCloneOpen,
    setSettingsOpen,
    pullWorkspaceGit,
    pushWorkspaceGit,
    fetchWorkspaceGit,
    checkoutGitBranch,
    stageWorkspaceFile,
    discardWorkspaceFile,
    commitWorkspaceGit,
    openGitDiff,
    openGitCommitDiff,
    createAndPublishGithubRepo,
  } = useZynkStore();

  const [commitMsg, setCommitMsg] = useState('chore: update from ZynkIDE');
  const [newBranchName, setNewBranchName] = useState('');
  const [branchCreatorOpen, setBranchCreatorOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [repoName, setRepoName] = useState(
    () => workspaceRoot?.split(/[/\\]/).pop()?.replace(/[^a-zA-Z0-9._-]+/g, '-') || 'mi-proyecto'
  );
  const [repoPrivate, setRepoPrivate] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [showHistory, setShowHistory] = useState(true);

  const lines = gitSummary?.summaryLines ?? [];
  const staged = lines.filter((line) => {
    const code = line.slice(0, 2);
    return code[0] !== ' ' && code[0] !== '?';
  });
  const unstaged = lines.filter((line) => {
    const code = line.slice(0, 2);
    return code[0] === ' ' || code[0] === '?' || (code[1] !== ' ' && code[1] !== undefined);
  });

  const handlePublishRepo = async () => {
    if (!repoName.trim()) return;
    setPublishing(true);
    try {
      await createAndPublishGithubRepo(repoName.trim(), 'Publicado desde ZynkIDE', repoPrivate);
      setPublishOpen(false);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2.5 border-b p-3 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="flex items-center justify-between gap-1">
          <span className="flex min-w-0 items-center gap-1.5 font-medium text-[var(--text-primary)]">
            <GitBranch className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
            {gitBranches && gitBranches.branches.length > 0 ? (
              <select
                value={gitBranches.current}
                onChange={(e) => void checkoutGitBranch(e.target.value, false)}
                className="max-w-[95px] truncate bg-transparent font-mono text-[11px] outline-none"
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
              onClick={() => void fetchWorkspaceGit()}
              className="rounded p-1 hover:text-[var(--text-primary)]"
              title="Git Fetch"
            >
              <RefreshCw className="h-3 w-3" />
            </button>
            <button
              onClick={() => void pullWorkspaceGit()}
              className="flex items-center gap-0.5 rounded p-1 hover:text-[var(--text-primary)]"
              title="Git Pull"
            >
              <ArrowDownToLine className="h-3 w-3" />
              {gitAheadBehind && gitAheadBehind.behind > 0 && (
                <span className="font-mono text-[9.5px] text-amber-400">{gitAheadBehind.behind}</span>
              )}
            </button>
            <button
              onClick={() => void pushWorkspaceGit()}
              className="flex items-center gap-0.5 rounded p-1 hover:text-[var(--text-primary)]"
              title="Git Push"
            >
              <ArrowUpFromLine className="h-3 w-3" />
              {gitAheadBehind && gitAheadBehind.ahead > 0 && (
                <span className="font-mono text-[9.5px] text-emerald-400">{gitAheadBehind.ahead}</span>
              )}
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

        {/* GitHub Connection / Publish Bar */}
        {(!gitIdentity.name || !githubUser) && (
          <button
            onClick={() => setSettingsOpen(true)}
            className="flex w-full items-center justify-between rounded border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[10.5px] text-indigo-300 hover:bg-indigo-500/15"
          >
            <span className="truncate">
              {githubUser
                ? `GitHub: @${githubUser.login} (falta email Git)`
                : 'Conectar cuenta GitHub / Git'}
            </span>
            <span>Ajustes</span>
          </button>
        )}

        {githubUser && (!gitAheadBehind?.hasRemote) && (
          <div className="space-y-1.5">
            <button
              onClick={() => setPublishOpen((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10.5px] font-medium text-emerald-300 hover:bg-emerald-500/15"
            >
              <UploadCloud className="h-3 w-3" />
              Publicar proyecto en GitHub (@{githubUser.login})
            </button>

            {publishOpen && (
              <div className="space-y-1.5 rounded border p-2" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}>
                <input
                  value={repoName}
                  onChange={(e) => setRepoName(e.target.value)}
                  placeholder="nombre-repositorio"
                  className="w-full rounded border px-2 py-1 font-mono text-[11px] outline-none"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                />
                <div className="flex items-center justify-between text-[10.5px]">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={repoPrivate}
                      onChange={(e) => setRepoPrivate(e.target.checked)}
                      className="accent-indigo-500"
                    />
                    Repositorio privado
                  </label>
                  <button
                    disabled={publishing}
                    onClick={() => void handlePublishRepo()}
                    className="rounded bg-indigo-600 px-2 py-0.5 text-[10.5px] font-medium text-white hover:bg-indigo-500"
                  >
                    {publishing ? 'Subiendo...' : 'Crear y Push'}
                  </button>
                </div>
              </div>
            )}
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

      {/* Changes & History List */}
      <div className="flex-1 space-y-3 overflow-y-auto p-2 text-xs">
        {staged.length > 0 && (
          <div className="space-y-1">
            <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
              Preparados ({staged.length})
            </div>
            {staged.map((line) => {
              const relPath = line.slice(3).trim();
              const activeDiff = gitDiffPreview?.filePath === relPath.replace(/\\/g, '/');
              return (
                <div
                  key={`staged-${line}`}
                  className={`group flex items-center justify-between gap-1 rounded px-2 py-1 font-mono text-[11px] transition ${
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
                    onClick={() => void stageWorkspaceFile(relPath, false)}
                    className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    title="Unstage"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="text-emerald-400">{line[0]}</span>
                </div>
              );
            })}
          </div>
        )}

        <div className="space-y-1">
          <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Cambios ({unstaged.length})
          </div>
          {unstaged.length === 0 ? (
            <div className="px-2 py-1 text-[11px] text-[var(--text-muted)]">
              Sin cambios sin preparar.
            </div>
          ) : (
            unstaged.map((line) => {
              const relPath = line.slice(3).trim();
              const status = line.slice(0, 2).trim() || 'M';
              const activeDiff = gitDiffPreview?.filePath === relPath.replace(/\\/g, '/');
              return (
                <div
                  key={`chg-${line}`}
                  className={`group flex items-center justify-between gap-1 rounded px-2 py-1 font-mono text-[11px] transition ${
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
                    onClick={() => void discardWorkspaceFile(relPath)}
                    className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-red-400 group-hover:opacity-100"
                    title="Descartar cambios"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => void stageWorkspaceFile(relPath, true)}
                    className="rounded p-0.5 text-[var(--text-muted)] opacity-0 hover:text-[var(--text-primary)] group-hover:opacity-100"
                    title="Stage"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <span className="shrink-0 text-amber-400">{status}</span>
                </div>
              );
            })
          )}
        </div>

        {/* Commit History */}
        {gitCommits.length > 0 && (
          <div className="space-y-1 border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }}>
            <button
              onClick={() => setShowHistory((v) => !v)}
              className="flex w-full items-center justify-between px-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <span className="flex items-center gap-1">
                <History className="h-3 w-3" />
                Commits recientes ({gitCommits.length})
              </span>
            </button>
            {showHistory && (
              <div className="space-y-0.5 pt-1">
                {gitCommits.slice(0, 10).map((c) => (
                  <button
                    key={c.hash}
                    onClick={() => void openGitCommitDiff(c.hash)}
                    className="flex w-full flex-col rounded px-2 py-1 text-left transition hover:bg-white/[0.04]"
                    title="Clic para inspeccionar Diff del commit"
                  >
                    <div className="flex w-full items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-medium text-[var(--text-secondary)]">
                        {c.message}
                      </span>
                      <span className="shrink-0 font-mono text-[9.5px] text-indigo-400">
                        {c.shortHash}
                      </span>
                    </div>
                    <div className="text-[9.5px] text-[var(--text-muted)]">
                      {c.author} · {c.relativeDate}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
