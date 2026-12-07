import { useState } from 'react';
import { Monitor, RefreshCw, Smartphone, X } from 'lucide-react';
import { useZynkStore } from '../../core/store';

export function LivePreviewPane() {
  const {
    livePreviewOpen,
    livePreviewUrl,
    workspaceActiveFile,
    workspaceFileContents,
    setLivePreviewOpen,
    setLivePreviewUrl,
  } = useZynkStore();

  const [mobileWidth, setMobileWidth] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [urlDraft, setUrlDraft] = useState(livePreviewUrl);

  if (!livePreviewOpen) return null;

  const isHtml = Boolean(
    workspaceActiveFile && /\.(html|htm|svg)$/i.test(workspaceActiveFile)
  );
  const activeHtml = isHtml && workspaceActiveFile ? (workspaceFileContents[workspaceActiveFile] ?? '') : '';

  return (
    <aside
      className="flex w-96 shrink-0 flex-col border-l"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div
        className="flex h-9 shrink-0 items-center justify-between gap-2 border-b px-2.5"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        {isHtml ? (
          <span className="truncate font-mono text-[11px] text-emerald-400">
            Preview HTML en vivo
          </span>
        ) : (
          <input
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setLivePreviewUrl(urlDraft);
                setReloadKey((k) => k + 1);
              }
            }}
            placeholder="http://localhost:4100"
            className="min-w-0 flex-1 rounded border px-2 py-0.5 font-mono text-[11px] outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          />
        )}

        <div className="flex shrink-0 items-center gap-1 text-[var(--text-muted)]">
          <button
            onClick={() => setMobileWidth((v) => !v)}
            className="rounded p-1 hover:text-[var(--text-primary)]"
            title={mobileWidth ? 'Vista escritorio' : 'Vista móvil (375px)'}
          >
            {mobileWidth ? <Monitor className="h-3.5 w-3.5" /> : <Smartphone className="h-3.5 w-3.5" />}
          </button>
          <button
            onClick={() => {
              if (!isHtml) setLivePreviewUrl(urlDraft);
              setReloadKey((k) => k + 1);
            }}
            className="rounded p-1 hover:text-[var(--text-primary)]"
            title="Recargar preview"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
          <button
            onClick={() => setLivePreviewOpen(false)}
            className="rounded p-1 hover:text-[var(--text-primary)]"
            title="Cerrar preview"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#0b0c10] p-2">
        <iframe
          key={reloadKey}
          title="ZynkIDE Live Preview"
          src={isHtml ? undefined : livePreviewUrl}
          srcDoc={isHtml ? activeHtml : undefined}
          className={`h-full rounded border bg-white transition-all ${
            mobileWidth ? 'w-[375px]' : 'w-full'
          }`}
          style={{ borderColor: 'var(--border-hairline)' }}
        />
      </div>
    </aside>
  );
}
