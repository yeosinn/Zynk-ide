import { useState } from 'react';
import type { HttpClientResponse } from '@zynkide/shared';
import { Play, X } from 'lucide-react';
import { httpSendRequest } from '../../core/bridge';

function parseHttpFile(content: string): {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string;
} | null {
  const lines = content.split(/\r?\n/);
  const reqIdx = lines.findIndex((l) =>
    /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+https?:\/\//i.test(l.trim())
  );
  if (reqIdx === -1) return null;

  const [method, url] = lines[reqIdx].trim().split(/\s+/, 2);
  const headers: Record<string, string> = {};
  let i = reqIdx + 1;
  for (; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      break;
    }
    if (line.startsWith('#') || line.startsWith('//')) continue;
    const colon = line.indexOf(':');
    if (colon > 0) {
      headers[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
    }
  }

  const bodyLines: string[] = [];
  for (; i < lines.length; i++) {
    if (lines[i].trim().startsWith('###')) break;
    bodyLines.push(lines[i]);
  }

  return { method: method.toUpperCase(), url, headers, body: bodyLines.join('\n').trim() };
}

export function HttpClientBanner({ content }: { content: string }) {
  const [busy, setBusy] = useState(false);
  const [resp, setResp] = useState<HttpClientResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const parsed = parseHttpFile(content);

  const handleSend = async () => {
    if (!parsed || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await httpSendRequest(
        parsed.method,
        parsed.url,
        JSON.stringify(parsed.headers),
        parsed.body
      );
      setResp(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  let prettyBody = resp?.body ?? '';
  if (resp?.body) {
    try {
      prettyBody = JSON.stringify(JSON.parse(resp.body), null, 2);
    } catch {
      // leave raw text
    }
  }

  return (
    <div
      className="border-b text-xs"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
    >
      <div className="flex items-center justify-between px-3 py-1.5">
        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
          {parsed ? `${parsed.method} ${parsed.url}` : 'Escribe una línea tipo: GET https://api...'}
        </span>
        <button
          disabled={!parsed || busy}
          onClick={() => void handleSend()}
          className="flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
        >
          <Play className="h-3 w-3" />
          {busy ? 'Enviando...' : 'Enviar petición'}
        </button>
      </div>

      {(resp || error) && (
        <div
          className="max-h-56 overflow-y-auto border-t p-3 font-mono text-[11px]"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="mb-1.5 flex items-center justify-between">
            {error ? (
              <span className="text-red-400">{error}</span>
            ) : (
              <span className={resp!.status < 400 ? 'text-emerald-400' : 'text-amber-400'}>
                HTTP {resp!.status} · {resp!.durationMs}ms
              </span>
            )}
            <button
              onClick={() => {
                setResp(null);
                setError(null);
              }}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          {prettyBody && (
            <pre className="whitespace-pre-wrap break-all text-[var(--text-primary)]">{prettyBody}</pre>
          )}
        </div>
      )}
    </div>
  );
}
