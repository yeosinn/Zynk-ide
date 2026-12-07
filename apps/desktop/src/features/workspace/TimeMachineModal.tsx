import { useEffect, useState } from 'react';
import type { TimeMachineEntry } from '@zynkide/shared';
import { Clock, RotateCcw, X } from 'lucide-react';
import { tmListSnapshots, tmReadSnapshot } from '../../core/bridge';
import { useZynkStore } from '../../core/store';
import { ZynkDiffViewer } from '../../components/ZynkMonacoEditor';

export function TimeMachineModal() {
  const {
    timeMachineOpen,
    workspaceRoot,
    workspaceActiveFile,
    workspaceFileContents,
    setTimeMachineOpen,
    restoreTimeMachineVersion,
  } = useZynkStore();

  const [entries, setEntries] = useState<TimeMachineEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [snapshotCode, setSnapshotCode] = useState<string>('');

  useEffect(() => {
    if (!timeMachineOpen || !workspaceRoot || !workspaceActiveFile) return;
    void (async () => {
      const list = await tmListSnapshots(workspaceRoot, workspaceActiveFile).catch(() => []);
      setEntries(list);
      if (list[0]) {
        setSelectedId(list[0].id);
        const content = await tmReadSnapshot(workspaceRoot, workspaceActiveFile, list[0].id).catch(
          () => ''
        );
        setSnapshotCode(content);
      } else {
        setSelectedId(null);
        setSnapshotCode('');
      }
    })();
  }, [timeMachineOpen, workspaceRoot, workspaceActiveFile]);

  if (!timeMachineOpen || !workspaceRoot || !workspaceActiveFile) return null;

  const currentCode = workspaceFileContents[workspaceActiveFile] ?? '';
  const fileName = workspaceActiveFile.split(/[/\\]/).pop() ?? workspaceActiveFile;

  const selectEntry = async (id: string) => {
    setSelectedId(id);
    const content = await tmReadSnapshot(workspaceRoot, workspaceActiveFile, id).catch(() => '');
    setSnapshotCode(content);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-[2px]"
      onClick={() => setTimeMachineOpen(false)}
    >
      <div
        className="flex h-[75vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex h-10 shrink-0 items-center justify-between border-b px-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <Clock className="h-3.5 w-3.5 text-indigo-400" />
            Local Time Machine · {fileName}
          </span>
          <div className="flex items-center gap-2">
            {selectedId && (
              <button
                onClick={() => void restoreTimeMachineVersion(snapshotCode)}
                className="flex items-center gap-1 rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
              >
                <RotateCcw className="h-3 w-3" />
                Restaurar esta versión
              </button>
            )}
            <button
              onClick={() => setTimeMachineOpen(false)}
              className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside
            className="w-64 shrink-0 overflow-y-auto border-r p-2"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            {entries.length === 0 ? (
              <div className="p-3 text-xs text-[var(--text-muted)]">
                Aún no hay snapshots locales. Cada vez que guardas (`Ctrl+S`) o aplicas un parche IA se guarda una copia aquí.
              </div>
            ) : (
              <div className="space-y-1">
                {entries.map((item) => {
                  const active = item.id === selectedId;
                  return (
                    <button
                      key={item.id}
                      onClick={() => void selectEntry(item.id)}
                      className={`w-full rounded px-2.5 py-2 text-left text-xs transition ${
                        active ? 'bg-indigo-500/15 text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="font-mono text-[11px]">
                        {new Date(item.createdAtMs).toLocaleTimeString()}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-[var(--text-muted)]">
                        <span className="truncate">{item.reason}</span>
                        <span>{item.size}B</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          <div className="min-w-0 flex-1">
            {selectedId ? (
              <ZynkDiffViewer
                filename={workspaceActiveFile}
                original={snapshotCode}
                modified={currentCode}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                Sin versión seleccionada
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
