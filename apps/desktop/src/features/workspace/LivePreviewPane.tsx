import { useEffect, useState, type MouseEvent } from 'react';
import {
  ExternalLink,
  Monitor,
  RefreshCw,
  Smartphone,
  Tablet,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  bundleHtmlForWebPreview,
  renderMarkdownToPreviewHtml,
} from '../../core/htmlPreviewBundler';
import { useZynkStore } from '../../core/store';

interface PreviewConsoleMsg {
  id: string;
  level: 'log' | 'warn' | 'error';
  message: string;
}

export function LivePreviewPane() {
  const {
    livePreviewOpen,
    livePreviewUrl,
    livePreviewMode,
    livePreviewEntryFile,
    livePreviewServerUrl,
    livePreviewWidth,
    workspaceRoot,
    workspaceActiveFile,
    workspaceFileContents,
    setLivePreviewOpen,
    setLivePreviewUrl,
    setLivePreviewMode,
    setLivePreviewWidth,
    openLivePreviewForFile,
  } = useZynkStore();

  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [reloadKey, setReloadKey] = useState(0);
  const [urlDraft, setUrlDraft] = useState(livePreviewUrl);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [logs, setLogs] = useState<PreviewConsoleMsg[]>([]);

  useEffect(() => {
    setUrlDraft(livePreviewUrl);
  }, [livePreviewUrl]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data && typeof e.data === 'object' && e.data.__zynkPreviewConsole) {
        setLogs((prev) =>
          [
            ...prev,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              level: e.data.level || 'log',
              message: String(e.data.message ?? ''),
            },
          ].slice(-60)
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Re-trigger preview cleanly on live CSS/HTML/JS edits when in bundled/server mode
  useEffect(() => {
    if (!livePreviewOpen) return;
    const t = window.setTimeout(() => setReloadKey((k) => k + 1), 350);
    return () => window.clearTimeout(t);
  }, [workspaceFileContents, livePreviewOpen]);

  if (!livePreviewOpen) return null;

  const isPreviewable = (p?: string | null) =>
    Boolean(p && /\.(html|htm|svg|md)$/i.test(p));

  const targetFile =
    livePreviewMode === 'url'
      ? null
      : isPreviewable(workspaceActiveFile)
        ? workspaceActiveFile!
        : isPreviewable(livePreviewEntryFile)
          ? livePreviewEntryFile!
          : Object.keys(workspaceFileContents).find((k) => isPreviewable(k)) ?? null;

  const isMarkdown = Boolean(targetFile && /\.md$/i.test(targetFile));
  const isHtmlOrSvg = Boolean(targetFile && /\.(html|htm|svg)$/i.test(targetFile));

  const relEntryPath =
    targetFile && workspaceRoot && !workspaceRoot.startsWith('virtual://')
      ? targetFile
          .replace(/\\/g, '/')
          .replace(`${workspaceRoot.replace(/\\/g, '/').replace(/\/+$/, '')}/`, '')
          .replace(/^\/+/, '')
      : null;

  const useRustStaticServer = Boolean(isHtmlOrSvg && livePreviewServerUrl && relEntryPath);
  const serverUrlWithBust = useRustStaticServer
    ? `${livePreviewServerUrl}/${relEntryPath}?v=${reloadKey}`
    : livePreviewUrl;

  let srcDocHtml: string | undefined;
  if (!useRustStaticServer && targetFile) {
    const content = workspaceFileContents[targetFile] ?? '';
    if (isMarkdown) {
      srcDocHtml = renderMarkdownToPreviewHtml(content, targetFile.split(/[/\\]/).pop());
    } else if (/\.svg$/i.test(targetFile)) {
      srcDocHtml = `<!DOCTYPE html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#0d1017">${content}</body></html>`;
    } else if (isHtmlOrSvg) {
      srcDocHtml = bundleHtmlForWebPreview({
        entryFile: targetFile,
        htmlContent: content,
        filesMap: workspaceFileContents,
        workspaceRoot,
      });
    }
  }

  const startResize = (startEvt: MouseEvent) => {
    startEvt.preventDefault();
    const startX = startEvt.clientX;
    const initialW = livePreviewWidth;
    const onMove = (moveEvt: globalThis.MouseEvent) => {
      setLivePreviewWidth(initialW + (startX - moveEvt.clientX));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const iframeWidthClass =
    viewport === 'mobile' ? 'w-[375px]' : viewport === 'tablet' ? 'w-[768px]' : 'w-full';

  return (
    <aside
      className="relative flex shrink-0 flex-col border-l"
      style={{
        width: `${livePreviewWidth}px`,
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {/* Left Vertical Drag Handle */}
      <div
        onMouseDown={startResize}
        className="absolute -left-[2px] top-0 z-20 h-full w-1 cursor-col-resize bg-transparent transition hover:bg-indigo-500/60"
        title="Arrastra para redimensionar Live Preview"
      />

      <div
        className="flex h-9 shrink-0 items-center justify-between gap-2 border-b px-2.5"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        {targetFile ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
            <span className="truncate font-mono text-[11px] text-emerald-300">
              {targetFile.split(/[/\\]/).pop()}
            </span>
            <button
              onClick={() => setLivePreviewMode('url')}
              className="rounded border border-[var(--border-hairline)] px-1.5 py-0.5 text-[9.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              title="Cambiar a URL localhost del servidor dev"
            >
              URL
            </button>
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <input
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setLivePreviewUrl(urlDraft);
                  setReloadKey((k) => k + 1);
                }
              }}
              placeholder="http://localhost:5173"
              className="min-w-0 flex-1 rounded border px-2 py-0.5 font-mono text-[11px] outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
            {Object.keys(workspaceFileContents).some((k) => isPreviewable(k)) && (
              <button
                onClick={() => setLivePreviewMode('auto')}
                className="shrink-0 rounded border border-[var(--border-hairline)] px-1.5 py-0.5 text-[9.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title="Volver a previsualizar archivo HTML/MD"
              >
                Archivo
              </button>
            )}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-0.5 text-[var(--text-muted)]">
          <button
            onClick={() => setViewport('desktop')}
            className={`rounded p-1 hover:text-[var(--text-primary)] ${viewport === 'desktop' ? 'text-indigo-400' : ''}`}
            title="Escritorio (100%)"
          >
            <Monitor className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setViewport('tablet')}
            className={`rounded p-1 hover:text-[var(--text-primary)] ${viewport === 'tablet' ? 'text-indigo-400' : ''}`}
            title="Tablet (768px)"
          >
            <Tablet className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setViewport('mobile')}
            className={`rounded p-1 hover:text-[var(--text-primary)] ${viewport === 'mobile' ? 'text-indigo-400' : ''}`}
            title="Móvil (375px)"
          >
            <Smartphone className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setConsoleOpen((v) => !v)}
            className={`relative rounded p-1 hover:text-[var(--text-primary)] ${consoleOpen ? 'text-amber-400' : ''}`}
            title="Consola del Preview HTML"
          >
            <Terminal className="h-3.5 w-3.5" />
            {logs.some((l) => l.level === 'error') && (
              <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-red-500" />
            )}
          </button>
          {useRustStaticServer && (
            <a
              href={serverUrlWithBust}
              target="_blank"
              rel="noreferrer"
              className="rounded p-1 hover:text-[var(--text-primary)]"
              title="Abrir en navegador del sistema"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
          <button
            onClick={() => {
              if (!targetFile) setLivePreviewUrl(urlDraft);
              else void openLivePreviewForFile(targetFile);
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
          sandbox="allow-scripts allow-forms allow-modals allow-same-origin"
          src={srcDocHtml ? undefined : serverUrlWithBust}
          srcDoc={srcDocHtml}
          className={`h-full rounded border bg-white transition-all ${iframeWidthClass}`}
          style={{ borderColor: 'var(--border-hairline)' }}
        />
      </div>

      {consoleOpen && (
        <div
          className="flex h-36 shrink-0 flex-col border-t"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
        >
          <div className="flex items-center justify-between border-b px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]" style={{ borderColor: 'var(--border-hairline)' }}>
            <span>Consola Web ({logs.length})</span>
            <button onClick={() => setLogs([])} title="Limpiar">
              <Trash2 className="h-3 w-3 hover:text-[var(--text-primary)]" />
            </button>
          </div>
          <div className="selectable-text flex-1 space-y-1 overflow-y-auto px-2.5 py-1.5 font-mono text-[11px]">
            {logs.length === 0 ? (
              <div className="text-[var(--text-muted)]">Sin mensajes de consola en la página.</div>
            ) : (
              logs.map((l) => (
                <div
                  key={l.id}
                  className={
                    l.level === 'error'
                      ? 'text-red-400'
                      : l.level === 'warn'
                        ? 'text-amber-400'
                        : 'text-[var(--text-secondary)]'
                  }
                >
                  {l.message}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
