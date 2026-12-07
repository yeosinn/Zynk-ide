import type {
  CodeSnippetFile,
  DiscoveredSkill,
  GitSummary,
  McpServerSummary,
  RecentWorkspaceEntry,
  WorkspaceContextFile,
  WorkspaceExtensionsScan,
  WorkspaceSearchMatch,
  WorkspaceTreeEntry,
} from '@zynkide/shared';

export const VIRTUAL_DEMO_ROOT = 'virtual://zynk-starter';

const STORAGE_FILES_KEY = 'zynk_virtual_files_v1';
const STORAGE_RECENT_KEY = 'zynk_recent_workspaces_v1';

const DEFAULT_VIRTUAL_FILES: Record<string, string> = {
  'package.json': `{
  "name": "zynk-starter",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "node src/index.ts"
  }
}
`,
  'tsconfig.json': `{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true
  }
}
`,
  'src/math.ts': `export interface ScoreReport {
  total: number;
  bonusApplied: boolean;
  label: string;
}

/**
 * Calcula la puntuación acumulada de un proyecto o misión en ZynkIDE.
 */
export function buildScoreReport(points: number, streakDays: number): ScoreReport {
  const bonusApplied = streakDays >= 3;
  const total = bonusApplied ? points + streakDays * 15 : points;
  return {
    total,
    bonusApplied,
    label: bonusApplied ? \`Racha activa (\${streakDays}d)\` : 'Sin bonus de racha',
  };
}
`,
  'src/index.ts': `import { buildScoreReport } from './math';

const report = buildScoreReport(240, 4);
console.log('Resultado:', report.label, '-> XP total:', report.total);
`,
  'AGENTS.md': `# Reglas del proyecto Zynk Starter
- Responde en español conciso.
- Mantén funciones puras y tipado estricto en TypeScript.
- Antes de proponer cambios grandes, explica qué archivo y función se va a tocar.
`,
  '.zynk/skills/clean-ts/SKILL.md': `---
name: clean-ts
description: Convenciones limpias de TypeScript para ZynkIDE
---
# Skill: TypeScript Limpio

- Evita \`any\` salvo en boundaries de serialización.
- Extrae helpers pequeños en \`src/\` cuando una función supere 40 líneas.
`,
  '.zynk/mcp.json': `{
  "mcpServers": {
    "filesystem-demo": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "."]
    }
  }
}
`,
  '.vscode/zynk.code-snippets': `{
  "Zynk Trace Log": {
    "scope": "typescript,javascript",
    "prefix": "zlog",
    "body": [
      "console.log('[Zynk]', $1);"
    ],
    "description": "Inserta un console.log con prefijo [Zynk]"
  },
  "Pure Helper Function": {
    "scope": "typescript,javascript",
    "prefix": "zfn",
    "body": [
      "export function \${1:myHelper}(\${2:input}: string): string {",
      "  return \${2:input}.trim();",
      "}"
    ],
    "description": "Crea una función helper exportada"
  }
}
`,
};

function readVirtualMap(): Record<string, string> {
  if (typeof window === 'undefined') return { ...DEFAULT_VIRTUAL_FILES };
  try {
    const raw = window.localStorage.getItem(STORAGE_FILES_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_FILES_KEY, JSON.stringify(DEFAULT_VIRTUAL_FILES));
      return { ...DEFAULT_VIRTUAL_FILES };
    }
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return { ...DEFAULT_VIRTUAL_FILES };
  }
}

function writeVirtualMap(map: Record<string, string>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_FILES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function isVirtualWorkspace(rootPath: string | null): boolean {
  return Boolean(rootPath && rootPath.startsWith('virtual://'));
}

export function resetVirtualWorkspace(): void {
  writeVirtualMap({ ...DEFAULT_VIRTUAL_FILES });
}

export function virtualBuildTree(): WorkspaceTreeEntry[] {
  const map = readVirtualMap();
  const root: WorkspaceTreeEntry = { name: 'root', path: '', isDir: true, children: [] };

  const sortedPaths = Object.keys(map).sort((a, b) => a.localeCompare(b));
  for (const fullPath of sortedPaths) {
    if (fullPath.endsWith('/.keep')) {
      const folderPart = fullPath.slice(0, -'/.keep'.length);
      ensureFolderNode(root, folderPart.split('/'));
      continue;
    }
    const parts = fullPath.split('/');
    const fileName = parts.pop()!;
    const parent = ensureFolderNode(root, parts);
    parent.children.push({
      name: fileName,
      path: fullPath,
      isDir: false,
      children: [],
    });
  }

  sortTreeNodes(root.children);
  return root.children;
}

function ensureFolderNode(root: WorkspaceTreeEntry, parts: string[]): WorkspaceTreeEntry {
  let curr = root;
  let acc = '';
  for (const part of parts) {
    if (!part) continue;
    acc = acc ? `${acc}/${part}` : part;
    let next = curr.children.find((c) => c.isDir && c.name === part);
    if (!next) {
      next = { name: part, path: acc, isDir: true, children: [] };
      curr.children.push(next);
    }
    curr = next;
  }
  return curr;
}

function sortTreeNodes(nodes: WorkspaceTreeEntry[]) {
  nodes.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const node of nodes) {
    if (node.isDir) sortTreeNodes(node.children);
  }
}

export function virtualReadFile(relPath: string): string {
  const map = readVirtualMap();
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!(normalized in map)) {
    throw new Error(`Archivo virtual no encontrado: ${normalized}`);
  }
  return map[normalized];
}

export function virtualWriteFile(relPath: string, content: string): void {
  const map = readVirtualMap();
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  map[normalized] = content;
  writeVirtualMap(map);
}

export function virtualCreateEntry(relPath: string, isDir: boolean): string {
  const map = readVirtualMap();
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (isDir) {
    map[`${normalized}/.keep`] = '';
  } else if (!(normalized in map)) {
    map[normalized] = '// Nuevo archivo en ZynkIDE\n';
  }
  writeVirtualMap(map);
  return normalized;
}

export function virtualDeleteEntry(relPath: string): void {
  const map = readVirtualMap();
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  delete map[normalized];
  const prefix = `${normalized}/`;
  for (const key of Object.keys(map)) {
    if (key.startsWith(prefix)) delete map[key];
  }
  writeVirtualMap(map);
}

export function virtualSearchFiles(query: string, caseSensitive: boolean): WorkspaceSearchMatch[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const needle = caseSensitive ? trimmed : trimmed.toLowerCase();
  const map = readVirtualMap();
  const results: WorkspaceSearchMatch[] = [];

  for (const [path, content] of Object.entries(map)) {
    if (path.endsWith('/.keep')) continue;
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const hay = caseSensitive ? lines[i] : lines[i].toLowerCase();
      const idx = hay.indexOf(needle);
      if (idx !== -1) {
        results.push({
          path,
          line: i + 1,
          column: idx + 1,
          preview: lines[i].trim().slice(0, 160),
        });
        if (results.length >= 200) return results;
      }
    }
  }
  return results;
}

export function virtualContextFiles(): WorkspaceContextFile[] {
  const map = readVirtualMap();
  return Object.entries(map)
    .filter(([p]) => /\.(ts|tsx|js|jsx|mjs|json)$/i.test(p) && !p.endsWith('/.keep'))
    .map(([path, content]) => ({ path, content }));
}

export function virtualSnippets(): CodeSnippetFile[] {
  const map = readVirtualMap();
  return Object.entries(map)
    .filter(([p]) => p.endsWith('.code-snippets'))
    .map(([path, rawJson]) => ({
      name: path.split('/').pop() ?? path,
      path,
      rawJson,
    }));
}

export function virtualScanExtensions(): WorkspaceExtensionsScan {
  const map = readVirtualMap();
  const skills: DiscoveredSkill[] = [];
  const rulesFiles: string[] = [];

  for (const [path, content] of Object.entries(map)) {
    if (path.endsWith('/SKILL.md')) {
      const parts = path.split('/');
      skills.push({
        name: parts[parts.length - 2] || 'skill',
        path,
        source: path.startsWith('.zynk/') ? '.zynk/skills' : '.agents/skills',
        preview: content.slice(0, 240),
      });
    } else if (path === 'AGENTS.md') {
      rulesFiles.push(path);
    }
  }

  return {
    skills,
    rulesFiles,
    mcpConfigRaw: map['.zynk/mcp.json'] ?? null,
  };
}

export function virtualMcpServers(): McpServerSummary[] {
  const map = readVirtualMap();
  const raw = map['.zynk/mcp.json'];
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as {
      mcpServers?: Record<string, { command?: string; args?: string[] }>;
    };
    return Object.entries(parsed.mcpServers ?? {}).map(([name, cfg]) => ({
      name,
      command: cfg.command ?? '',
      args: cfg.args ?? [],
      sourceFile: '.zynk/mcp.json',
    }));
  } catch {
    return [];
  }
}

export function virtualGitSummary(): GitSummary {
  const map = readVirtualMap();
  const changed = Object.keys(map).filter((k) => DEFAULT_VIRTUAL_FILES[k] !== map[k]);
  return {
    isRepo: true,
    branch: 'main (demo)',
    changedFiles: changed.length,
    summaryLines: changed.map((p) => ` M ${p}`),
  };
}

export function virtualGitDiff(relPath: string): [string, string] {
  const map = readVirtualMap();
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  return [DEFAULT_VIRTUAL_FILES[normalized] ?? '', map[normalized] ?? ''];
}

export function webListRecentWorkspaces(): RecentWorkspaceEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_RECENT_KEY);
    return raw ? (JSON.parse(raw) as RecentWorkspaceEntry[]) : [];
  } catch {
    return [];
  }
}

export function webRecordRecentWorkspace(path: string, name: string): void {
  if (typeof window === 'undefined') return;
  const list = webListRecentWorkspaces().filter((w) => w.path !== path);
  const next: RecentWorkspaceEntry[] = [
    { path, name, lastOpenedAt: new Date().toISOString() },
    ...list,
  ].slice(0, 10);
  try {
    window.localStorage.setItem(STORAGE_RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function webRemoveRecentWorkspace(path: string): void {
  if (typeof window === 'undefined') return;
  const next = webListRecentWorkspaces().filter((w) => w.path !== path);
  try {
    window.localStorage.setItem(STORAGE_RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}
