import { useEffect, useMemo, useState } from 'react';
import type { WorkspaceTreeEntry } from '@zynkide/shared';
import { Search, X } from 'lucide-react';
import { useZynkStore } from '../core/store';
import { FileIcon } from './FileIcon';

function flattenFiles(entries: WorkspaceTreeEntry[], out: string[] = []): string[] {
  for (const e of entries) {
    if (e.isDir) flattenFiles(e.children, out);
    else out.push(e.path);
  }
  return out;
}

export function QuickFileOpenModal() {
  const {
    quickOpenOpen,
    workspaceRoot,
    workspaceTree,
    setQuickOpenOpen,
    openWorkspaceFile,
  } = useZynkStore();

  const [query, setQuery] = useState('');
  const [idx, setIdx] = useState(0);

  const allFiles = useMemo(() => flattenFiles(workspaceTree), [workspaceTree]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allFiles.slice(0, 40);
    return allFiles.filter((p) => p.toLowerCase().includes(q)).slice(0, 40);
  }, [allFiles, query]);

  useEffect(() => {
    setIdx(0);
  }, [query, quickOpenOpen]);

  if (!quickOpenOpen || !workspaceRoot) return null;

  const openSelected = (filePath: string | undefined) => {
    if (!filePath) return;
    void openWorkspaceFile(filePath);
    setQuickOpenOpen(false);
    setQuery('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 pt-20 backdrop-blur-[2px]"
      onClick={() => setQuickOpenOpen(false)}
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
          <Search className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIdx((i) => Math.min(i + 1, filtered.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIdx((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                openSelected(filtered[idx]);
              } else if (e.key === 'Escape') {
                setQuickOpenOpen(false);
              }
            }}
            placeholder="Ir al archivo... (Ctrl+P)"
            className="w-full bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
          />
          <button
            onClick={() => setQuickOpenOpen(false)}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
              Sin archivos coincidentes
            </div>
          ) : (
            filtered.map((filePath, i) => {
              const name = filePath.split(/[/\\]/).pop() ?? filePath;
              const rel = workspaceRoot.startsWith('virtual://')
                ? filePath
                : filePath.replace(workspaceRoot, '').replace(/^[/\\]/, '');
              const active = i === idx;
              return (
                <button
                  key={filePath}
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => openSelected(filePath)}
                  className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-xs transition ${
                    active ? 'bg-indigo-500/15 text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <FileIcon name={name} />
                    <span className="font-medium">{name}</span>
                  </span>
                  <span className="truncate font-mono text-[10.5px] text-[var(--text-muted)]">
                    {rel}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
