import { useEffect, useState } from 'react';
import { GitBranch, GitFork, Loader2, X } from 'lucide-react';
import { isTauriEnvironment } from '../core/bridge';
import { useZynkStore } from '../core/store';

export function GitCloneModal() {
  const { gitCloneOpen, setGitCloneOpen, cloneGithubRepo, pushToast } = useZynkStore();
  const [urlOrSlug, setUrlOrSlug] = useState('yeosinn/Zynk-ide');
  const [branch, setBranch] = useState('');
  const [shallow, setShallow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!gitCloneOpen || !isTauriEnvironment()) return;
    let unlisten: (() => void) | undefined;

    (async () => {
      const { listen } = await import('@tauri-apps/api/event');
      unlisten = await listen<{ message: string }>('git-progress', (ev) => {
        setStatusMsg(ev.payload.message);
      });
    })();

    return () => {
      if (unlisten) unlisten();
    };
  }, [gitCloneOpen]);

  if (!gitCloneOpen) return null;

  const handleClone = async () => {
    if (!urlOrSlug.trim() || busy) return;
    setBusy(true);
    setStatusMsg(
      isTauriEnvironment()
        ? 'Elige dónde guardar el repositorio y espera un segundo...'
        : 'Importando árbol público desde GitHub...'
    );
    try {
      await cloneGithubRepo(urlOrSlug.trim(), branch.trim() || undefined, shallow);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err));
      setStatusMsg(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px]"
      onClick={() => !busy && setGitCloneOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-lg border p-5"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <GitFork className="h-4 w-4 text-indigo-400" />
            Clonar repositorio de GitHub
          </h2>
          <button
            onClick={() => !busy && setGitCloneOpen(false)}
            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 text-xs">
          <div className="space-y-1.5">
            <label className="text-[var(--text-secondary)]">URL o formato corto `usuario/repo`</label>
            <input
              autoFocus
              value={urlOrSlug}
              onChange={(e) => setUrlOrSlug(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleClone();
              }}
              placeholder="yeosinn/Zynk-ide o https://github.com/..."
              className="w-full rounded-md border px-2.5 py-2 font-mono text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <GitBranch className="h-3 w-3" />
                Rama (opcional)
              </label>
              <input
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="w-full rounded-md border px-2.5 py-1.5 font-mono text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
            </div>

            {isTauriEnvironment() && (
              <label className="flex cursor-pointer items-center gap-2 pt-5 text-[11.5px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={shallow}
                  onChange={(e) => setShallow(e.target.checked)}
                  className="accent-indigo-500"
                />
                Clon rápido (`--depth 1`)
              </label>
            )}
          </div>

          <p className="text-[11px] text-[var(--text-muted)]">
            {isTauriEnvironment()
              ? 'Al pulsar Clonar te pedirá la carpeta destino y abrirá el proyecto directo en el IDE.'
              : 'En versión Web importa los archivos de repositorios públicos al entorno virtual del navegador.'}
          </p>

          {statusMsg && (
            <div className="flex items-center gap-2 rounded border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 font-mono text-[11px] text-indigo-300">
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
              <span className="truncate">{statusMsg}</span>
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            disabled={busy}
            onClick={() => setGitCloneOpen(false)}
            className="rounded-md border px-3 py-1.5 text-xs text-[var(--text-secondary)]"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            Cancelar
          </button>
          <button
            disabled={busy || !urlOrSlug.trim()}
            onClick={() => void handleClone()}
            className="rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            {busy ? 'Clonando...' : isTauriEnvironment() ? 'Elegir carpeta y clonar' : 'Importar repo'}
          </button>
        </div>
      </div>
    </div>
  );
}
