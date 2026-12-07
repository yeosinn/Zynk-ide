function normalizePosix(p: string): string {
  const parts = p.replace(/\\/g, '/').split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function dirnamePosix(p: string): string {
  const n = normalizePosix(p);
  const idx = n.lastIndexOf('/');
  return idx === -1 ? '' : n.slice(0, idx);
}

function lookupFileContent(
  filesMap: Record<string, string>,
  baseDir: string,
  refPath: string,
  workspaceRoot?: string | null
): string | null {
  if (!refPath || /^(https?:|data:|blob:|mailto:|#)/i.test(refPath)) return null;
  const cleanRef = refPath.split('?')[0].split('#')[0];
  const joined = cleanRef.startsWith('/')
    ? normalizePosix(cleanRef.slice(1))
    : normalizePosix(baseDir ? `${baseDir}/${cleanRef}` : cleanRef);

  const rootNorm = workspaceRoot ? workspaceRoot.replace(/\\/g, '/').replace(/\/+$/, '') : '';
  for (const [key, val] of Object.entries(filesMap)) {
    const kNorm = key.replace(/\\/g, '/');
    const relKey =
      rootNorm && kNorm.startsWith(`${rootNorm}/`) ? kNorm.slice(rootNorm.length + 1) : kNorm.replace(/^\/+/, '');
    if (relKey === joined || kNorm.endsWith(`/${joined}`)) {
      return val;
    }
  }
  return null;
}

const CONSOLE_BRIDGE_SCRIPT = `
<script>
(function () {
  var send = function (level, args) {
    try {
      var msg = Array.prototype.slice.call(args).map(function (a) {
        if (typeof a === 'string') return a;
        try { return JSON.stringify(a); } catch (e) { return String(a); }
      }).join(' ');
      window.parent.postMessage({ __zynkPreviewConsole: true, level: level, message: msg }, '*');
    } catch (e) {}
  };
  var oLog = console.log, oWarn = console.warn, oErr = console.error;
  console.log = function () { send('log', arguments); return oLog.apply(console, arguments); };
  console.warn = function () { send('warn', arguments); return oWarn.apply(console, arguments); };
  console.error = function () { send('error', arguments); return oErr.apply(console, arguments); };
  window.addEventListener('error', function (ev) {
    send('error', [ev.message + (ev.lineno ? ' (L' + ev.lineno + ')' : '')]);
  });
})();
</script>
`;

/**
 * Resolves local relative `<link rel="stylesheet">`, `<script src="...">`, and `<img src="...">`
 * from in-memory workspace contents for Web / fallback preview, and injects a console bridge.
 */
export function bundleHtmlForWebPreview(params: {
  entryFile: string;
  htmlContent: string;
  filesMap: Record<string, string>;
  workspaceRoot?: string | null;
}): string {
  const { entryFile, htmlContent, filesMap, workspaceRoot } = params;
  const relEntry = workspaceRoot
    ? entryFile.replace(/\\/g, '/').replace(`${workspaceRoot.replace(/\\/g, '/').replace(/\/+$/, '')}/`, '')
    : entryFile;
  const baseDir = dirnamePosix(relEntry);

  let bundled = htmlContent;

  // Inline local <link rel="stylesheet" href="...">
  bundled = bundled.replace(
    /<link\b([^>]*?)\bhref=["']([^"']+)["']([^>]*)>/gi,
    (full, before: string, href: string, after: string) => {
      if (!/stylesheet/i.test(`${before} ${after}`)) return full;
      const css = lookupFileContent(filesMap, baseDir, href, workspaceRoot);
      if (css === null) return full;
      return `<style data-source="${href}">\n${css}\n</style>`;
    }
  );

  // Inline local <script src="..."></script>
  bundled = bundled.replace(
    /<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi,
    (full, before: string, src: string, after: string) => {
      const js = lookupFileContent(filesMap, baseDir, src, workspaceRoot);
      if (js === null) return full;
      const isMod = /type=["']module["']/i.test(`${before} ${after}`);
      return `<script${isMod ? ' type="module"' : ''} data-source="${src}">\n${js}\n</script>`;
    }
  );

  // Inline local SVG images cleanly
  bundled = bundled.replace(
    /<img\b([^>]*?)\bsrc=["']([^"']+\.svg)["']([^>]*)>/gi,
    (full, before: string, src: string, after: string) => {
      const svg = lookupFileContent(filesMap, baseDir, src, workspaceRoot);
      if (svg === null) return full;
      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      return `<img${before} src="${dataUrl}"${after}>`;
    }
  );

  if (/<head[^>]*>/i.test(bundled)) {
    return bundled.replace(/<head[^>]*>/i, (m) => `${m}\n${CONSOLE_BRIDGE_SCRIPT}`);
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8">${CONSOLE_BRIDGE_SCRIPT}</head><body>${bundled}</body></html>`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Renders lightweight formatted Markdown to clean standalone HTML for live preview.
 */
export function renderMarkdownToPreviewHtml(md: string, title = 'Markdown Preview'): string {
  const blocks = md.split(/```([\s\S]*?)```/g);
  const parts: string[] = [];

  for (let i = 0; i < blocks.length; i++) {
    if (i % 2 === 1) {
      const firstNewline = blocks[i].indexOf('\n');
      const code = firstNewline >= 0 ? blocks[i].slice(firstNewline + 1) : blocks[i];
      parts.push(`<pre><code>${escapeHtml(code)}</code></pre>`);
    } else {
      const lines = blocks[i].split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          parts.push('<div style="height:8px"></div>');
          continue;
        }
        if (trimmed.startsWith('### ')) {
          parts.push(`<h3>${escapeHtml(trimmed.slice(4))}</h3>`);
        } else if (trimmed.startsWith('## ')) {
          parts.push(`<h2>${escapeHtml(trimmed.slice(3))}</h2>`);
        } else if (trimmed.startsWith('# ')) {
          parts.push(`<h1>${escapeHtml(trimmed.slice(2))}</h1>`);
        } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          parts.push(`<li>${escapeHtml(trimmed.slice(2))}</li>`);
        } else if (trimmed.startsWith('> ')) {
          parts.push(`<blockquote>${escapeHtml(trimmed.slice(2))}</blockquote>`);
        } else {
          const inline = escapeHtml(trimmed)
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/`([^`]+)`/g, '<code>$1</code>');
          parts.push(`<p>${inline}</p>`);
        }
      }
    }
  }

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #0d1017; color: #e5e7eb; padding: 28px; line-height: 1.65; max-width: 780px; margin: 0 auto; }
  h1, h2, h3 { color: #fff; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 6px; margin-top: 24px; }
  code { background: rgba(99,102,241,0.16); color: #a5b4fc; padding: 2px 6px; border-radius: 5px; font-family: ui-monospace, monospace; font-size: 0.9em; }
  pre { background: #151821; border: 1px solid rgba(255,255,255,0.08); padding: 14px; border-radius: 8px; overflow-x: auto; }
  pre code { background: transparent; color: #e5e7eb; padding: 0; }
  blockquote { border-left: 3px solid #6366f1; margin: 12px 0; padding: 4px 12px; color: #9ca3af; background: rgba(99,102,241,0.06); border-radius: 0 6px 6px 0; }
  li { margin-left: 20px; }
</style>
</head>
<body>${parts.join('\n')}</body>
</html>`;
}
