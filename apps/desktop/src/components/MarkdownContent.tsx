import { useState, type ReactNode } from 'react';
import { Check, Copy, Wand2 } from 'lucide-react';

interface MarkdownContentProps {
  content: string;
  canProposeChange?: boolean;
  onProposeCode?: (code: string) => void;
}

type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'hr' }
  | { kind: 'code'; lang: string; code: string }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'paragraph'; text: string };

function parseInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const regex = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\))/g;
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > last) {
      nodes.push(text.slice(last, idx));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key++}
          className="rounded border border-white/10 bg-white/[0.06] px-1 py-0.5 font-mono text-[10.5px] text-indigo-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold text-[var(--text-primary)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key++} className="italic text-[var(--text-primary)]">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/.exec(token);
      if (m) {
        nodes.push(
          <a
            key={key++}
            href={m[2]}
            target="_blank"
            rel="noreferrer"
            className="text-indigo-400 underline hover:text-indigo-300"
          >
            {m[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    }
    last = idx + token.length;
  }
  if (last < text.length) {
    nodes.push(text.slice(last));
  }
  return nodes;
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function parseBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    const fenceMatch = /^```([a-zA-Z0-9_-]*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const lang = fenceMatch[1] || 'text';
      i++;
      const codeLines: string[] = [];
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ kind: 'code', lang: lang.toLowerCase(), code: codeLines.join('\n') });
      continue;
    }

    if (/^([-*_]){3,}$/.test(trimmed)) {
      blocks.push({ kind: 'hr' });
      i++;
      continue;
    }

    const hMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (hMatch) {
      blocks.push({
        kind: 'heading',
        level: hMatch[1].length as 1 | 2 | 3,
        text: hMatch[2].trim(),
      });
      i++;
      continue;
    }

    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && !lines[i].trim().startsWith('```')) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    const isUnordered = /^[-*•]\s+/.test(trimmed);
    const isOrdered = /^\d+\.\s+/.test(trimmed);
    if (isUnordered || isOrdered) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (isUnordered && /^[-*•]\s+/.test(cur)) {
          items.push(cur.replace(/^[-*•]\s+/, ''));
          i++;
        } else if (isOrdered && /^\d+\.\s+/.test(cur)) {
          items.push(cur.replace(/^\d+\.\s+/, ''));
          i++;
        } else {
          break;
        }
      }
      blocks.push({ kind: 'list', ordered: isOrdered, items });
      continue;
    }

    const paraLines: string[] = [line];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        /^```/.test(next) ||
        /^#{1,3}\s+/.test(next) ||
        /^([-*_]){3,}$/.test(next) ||
        /^[-*•]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        (next.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({ kind: 'paragraph', text: paraLines.join('\n') });
  }

  return blocks;
}

function CodeBlockCard({
  lang,
  code,
  canProposeChange,
  onProposeCode,
}: {
  lang: string;
  code: string;
  canProposeChange?: boolean;
  onProposeCode?: (code: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const isZynkDirective = lang === 'zynk_patch' || lang === 'zynk_edit';
  const cleanedCode = isZynkDirective
    ? code.replace(/<<<(?:END_)?ZYNK_[A-Z_]+>>>/g, '').trim()
    : code;
  const lines = cleanedCode.split('\n');
  const isDiff = lang === 'diff';
  const showApply =
    canProposeChange &&
    onProposeCode &&
    !isDiff &&
    !['bash', 'sh', 'shell', 'powershell', 'cmd', 'text', 'txt'].includes(lang) &&
    lines.length >= 4;

  const handleCopy = () => {
    void navigator.clipboard.writeText(cleanedCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div
      className="my-1.5 overflow-hidden rounded-md border"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div
        className="flex items-center justify-between border-b px-2.5 py-1 text-[10px]"
        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'rgba(255,255,255,0.025)' }}
      >
        <span className="font-mono uppercase tracking-wide text-[var(--text-muted)]">
          {isZynkDirective ? 'cambio propuesto' : lang}
        </span>
        <div className="flex items-center gap-1.5">
          {showApply && (
            <button
              type="button"
              onClick={() => onProposeCode(cleanedCode)}
              className="flex items-center gap-1 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300 transition hover:bg-indigo-500/35"
              title="Revisar y aplicar este bloque en el archivo activo"
            >
              <Wand2 className="h-2.5 w-2.5" />
              Revisar diff
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] transition hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
          >
            {copied ? <Check className="h-2.5 w-2.5 text-emerald-400" /> : <Copy className="h-2.5 w-2.5" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </div>
      </div>

      <pre className="overflow-x-auto p-2.5 font-mono text-[11px] leading-relaxed">
        {lines.map((l, idx) => {
          const isAdd = isDiff && l.startsWith('+') && !l.startsWith('+++');
          const isDel = isDiff && l.startsWith('-') && !l.startsWith('---');
          const isHunk = isDiff && (l.startsWith('@@') || l.startsWith('+++') || l.startsWith('---'));
          return (
            <div
              key={idx}
              className={
                isAdd
                  ? '-mx-2.5 bg-emerald-500/15 px-2.5 text-emerald-300'
                  : isDel
                    ? '-mx-2.5 bg-red-500/15 px-2.5 text-red-300'
                    : isHunk
                      ? 'text-indigo-300 opacity-80'
                      : 'text-[var(--text-primary)]'
              }
            >
              {l || ' '}
            </div>
          );
        })}
      </pre>
    </div>
  );
}

export function MarkdownContent({ content, canProposeChange, onProposeCode }: MarkdownContentProps) {
  const blocks = parseBlocks(content);

  return (
    <div className="space-y-2 text-xs leading-relaxed">
      {blocks.map((block, idx) => {
        if (block.kind === 'hr') {
          return <hr key={idx} className="my-2 border-t" style={{ borderColor: 'var(--border-hairline)' }} />;
        }
        if (block.kind === 'heading') {
          const cls =
            block.level === 1
              ? 'text-[13px] font-bold text-[var(--text-primary)] pt-1'
              : block.level === 2
                ? 'text-xs font-semibold text-indigo-300 pt-1'
                : 'text-[11.5px] font-semibold text-[var(--text-primary)]';
          return (
            <div key={idx} className={cls}>
              {parseInline(block.text)}
            </div>
          );
        }
        if (block.kind === 'code') {
          return (
            <CodeBlockCard
              key={idx}
              lang={block.lang}
              code={block.code}
              canProposeChange={canProposeChange}
              onProposeCode={onProposeCode}
            />
          );
        }
        if (block.kind === 'table') {
          return (
            <div
              key={idx}
              className="overflow-x-auto rounded-md border"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr style={{ backgroundColor: 'rgba(255,255,255,0.035)' }}>
                    {block.headers.map((h, ci) => (
                      <th
                        key={ci}
                        className="border-b px-2.5 py-1.5 font-semibold text-[var(--text-primary)]"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        {parseInline(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, ri) => (
                    <tr key={ri} className="border-t border-white/[0.04]">
                      {block.headers.map((_, ci) => (
                        <td key={ci} className="px-2.5 py-1.5 align-top text-[var(--text-secondary)]">
                          {parseInline(row[ci] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.kind === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag
              key={idx}
              className={`space-y-1 pl-4 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-indigo-400`}
            >
              {block.items.map((item, ii) => (
                <li key={ii} className="text-[var(--text-secondary)]">
                  {parseInline(item)}
                </li>
              ))}
            </Tag>
          );
        }
        return (
          <p key={idx} className="whitespace-pre-wrap text-[var(--text-secondary)]">
            {parseInline(block.text)}
          </p>
        );
      })}
    </div>
  );
}
