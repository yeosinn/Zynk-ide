import type {
  CodeSnippetFile,
  DiscoveredSkill,
  GitSummary,
  InstalledZynkExtension,
  McpServerSummary,
  RecentWorkspaceEntry,
  TimeMachineEntry,
  WorkspaceContextFile,
  WorkspaceExtensionsScan,
  WorkspaceSearchMatch,
  WorkspaceTreeEntry,
  ZynkExtensionManifest,
} from '@zynkide/shared';

export const VIRTUAL_DEMO_ROOT = 'virtual://zynk-starter';

const STORAGE_BUCKETS_KEY = 'zynk_virtual_buckets_v2';
const STORAGE_RECENT_KEY = 'zynk_recent_workspaces_v1';
const STORAGE_WEB_EXT_KEY = 'zynk_web_extensions_v1';
const STORAGE_WEB_TM_KEY = 'zynk_web_timemachine_v1';

const DEFAULT_STARTER_FILES: Record<string, string> = {
  'package.json': `{
  "name": "zynk-starter",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "node src/index.ts",
    "test": "node --test"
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
  'demo.http': `### Probar salud de apide.zynkapp.es
GET https://apide.zynkapp.es/api/health
Accept: application/json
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

function readAllBuckets(): Record<string, Record<string, string>> {
  if (typeof window === 'undefined') {
    return { [VIRTUAL_DEMO_ROOT]: { ...DEFAULT_STARTER_FILES } };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_BUCKETS_KEY);
    if (!raw) {
      const initial = { [VIRTUAL_DEMO_ROOT]: { ...DEFAULT_STARTER_FILES } };
      window.localStorage.setItem(STORAGE_BUCKETS_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Record<string, Record<string, string>>;
    if (!parsed[VIRTUAL_DEMO_ROOT]) {
      parsed[VIRTUAL_DEMO_ROOT] = { ...DEFAULT_STARTER_FILES };
    }
    return parsed;
  } catch {
    return { [VIRTUAL_DEMO_ROOT]: { ...DEFAULT_STARTER_FILES } };
  }
}

function writeAllBuckets(buckets: Record<string, Record<string, string>>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_BUCKETS_KEY, JSON.stringify(buckets));
  } catch {
    // ignore storage quota errors
  }
}

function getBucket(rootPath: string | null): Record<string, string> {
  const key = rootPath || VIRTUAL_DEMO_ROOT;
  const all = readAllBuckets();
  return all[key] ?? all[VIRTUAL_DEMO_ROOT] ?? { ...DEFAULT_STARTER_FILES };
}

function setBucket(rootPath: string | null, files: Record<string, string>) {
  const key = rootPath || VIRTUAL_DEMO_ROOT;
  const all = readAllBuckets();
  all[key] = files;
  writeAllBuckets(all);
}

export function saveVirtualProjectFiles(rootPath: string, files: Record<string, string>) {
  setBucket(rootPath, files);
}

export function isVirtualWorkspace(rootPath: string | null): boolean {
  return Boolean(rootPath && rootPath.startsWith('virtual://'));
}

export function virtualBuildTree(rootPath: string | null = VIRTUAL_DEMO_ROOT): WorkspaceTreeEntry[] {
  const map = getBucket(rootPath);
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

export function virtualReadFile(rootPath: string | null, relPath: string): string {
  const map = getBucket(rootPath);
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!(normalized in map)) {
    throw new Error(`Archivo virtual no encontrado: ${normalized}`);
  }
  return map[normalized];
}

export function virtualWriteFile(rootPath: string | null, relPath: string, content: string): void {
  const map = getBucket(rootPath);
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  map[normalized] = content;
  setBucket(rootPath, map);
}

export function virtualCreateEntry(
  rootPath: string | null,
  relPath: string,
  isDir: boolean
): string {
  const map = getBucket(rootPath);
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (isDir) {
    map[`${normalized}/.keep`] = '';
  } else if (!(normalized in map)) {
    map[normalized] = '// Nuevo archivo en ZynkIDE\n';
  }
  setBucket(rootPath, map);
  return normalized;
}

export function virtualDeleteEntry(rootPath: string | null, relPath: string): void {
  const map = getBucket(rootPath);
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  delete map[normalized];
  const prefix = `${normalized}/`;
  for (const key of Object.keys(map)) {
    if (key.startsWith(prefix)) delete map[key];
  }
  setBucket(rootPath, map);
}

export function virtualRenameEntry(
  rootPath: string | null,
  oldPath: string,
  newRelPath: string
): string {
  const map = getBucket(rootPath);
  const from = oldPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const to = newRelPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!to) throw new Error('Nombre inválido');
  if (from in map) {
    map[to] = map[from];
    delete map[from];
  } else {
    const oldPrefix = `${from}/`;
    const newPrefix = `${to}/`;
    for (const key of Object.keys(map)) {
      if (key.startsWith(oldPrefix)) {
        map[newPrefix + key.slice(oldPrefix.length)] = map[key];
        delete map[key];
      }
    }
  }
  setBucket(rootPath, map);
  return to;
}

export function virtualMoveEntry(
  rootPath: string | null,
  fromPath: string,
  targetDirPath: string
): string {
  const from = fromPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const destDir = targetDirPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const baseName = from.split('/').pop() ?? from;
  const to = destDir ? `${destDir}/${baseName}` : baseName;
  if (from === to) return from;
  if (to.startsWith(`${from}/`)) {
    throw new Error('No puedes mover una carpeta dentro de sí misma');
  }
  return virtualRenameEntry(rootPath, from, to);
}

export function virtualSearchFiles(
  rootPath: string | null,
  query: string,
  caseSensitive: boolean
): WorkspaceSearchMatch[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const needle = caseSensitive ? trimmed : trimmed.toLowerCase();
  const map = getBucket(rootPath);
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

export function virtualContextFiles(rootPath: string | null): WorkspaceContextFile[] {
  const map = getBucket(rootPath);
  return Object.entries(map)
    .filter(([p]) => /\.(ts|tsx|js|jsx|mjs|json)$/i.test(p) && !p.endsWith('/.keep'))
    .map(([path, content]) => ({ path, content }));
}

export function virtualSnippets(rootPath: string | null): CodeSnippetFile[] {
  const map = getBucket(rootPath);
  return Object.entries(map)
    .filter(([p]) => p.endsWith('.code-snippets'))
    .map(([path, rawJson]) => ({
      name: path.split('/').pop() ?? path,
      path,
      rawJson,
    }));
}

export function virtualScanExtensions(rootPath: string | null): WorkspaceExtensionsScan {
  const map = getBucket(rootPath);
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

export function virtualMcpServers(rootPath: string | null): McpServerSummary[] {
  const map = getBucket(rootPath);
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

export function virtualGitSummary(rootPath: string | null): GitSummary {
  const map = getBucket(rootPath);
  const isStarter = !rootPath || rootPath === VIRTUAL_DEMO_ROOT;
  const changed = isStarter
    ? Object.keys(map).filter((k) => DEFAULT_STARTER_FILES[k] !== map[k])
    : [];
  return {
    isRepo: true,
    branch: isStarter ? 'main (demo)' : 'main (github)',
    changedFiles: changed.length,
    summaryLines: changed.map((p) => ` M ${p}`),
  };
}

export function virtualGitDiff(rootPath: string | null, relPath: string): [string, string] {
  const map = getBucket(rootPath);
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const base = !rootPath || rootPath === VIRTUAL_DEMO_ROOT ? (DEFAULT_STARTER_FILES[normalized] ?? '') : '';
  return [base, map[normalized] ?? ''];
}

// ---------- Web Fallback: Recent Workspaces ----------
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

// ---------- Web Fallback: Zynk Extensions Storage ----------
export function webListInstalledExtensions(): InstalledZynkExtension[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_WEB_EXT_KEY);
    return raw ? (JSON.parse(raw) as InstalledZynkExtension[]) : [];
  } catch {
    return [];
  }
}

export function webInstallExtensionPackage(
  slug: string,
  files: Record<string, string>
): InstalledZynkExtension {
  const manifestRaw = files['zynk-extension.json'];
  if (!manifestRaw) {
    throw new Error('Paquete sin zynk-extension.json');
  }
  const manifest = JSON.parse(manifestRaw) as ZynkExtensionManifest;
  const mainKey = manifest.main?.replace(/^\.\//, '');
  const ext: InstalledZynkExtension = {
    manifest,
    installDir: `web://extensions/${slug}`,
    scope: 'web',
    mainCode: mainKey ? files[mainKey] ?? null : null,
    files,
  };
  const prev = webListInstalledExtensions().filter((e) => e.manifest.id !== manifest.id);
  try {
    window.localStorage.setItem(STORAGE_WEB_EXT_KEY, JSON.stringify([ext, ...prev]));
  } catch {
    // ignore
  }
  return ext;
}

export function webUninstallExtensionPackage(slug: string): void {
  const next = webListInstalledExtensions().filter((e) => e.manifest.id !== slug);
  try {
    window.localStorage.setItem(STORAGE_WEB_EXT_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

// ---------- Web Fallback: Local Time Machine ----------
interface WebTmItem {
  id: string;
  createdAtMs: number;
  reason: string;
  content: string;
}

function readWebTmAll(): Record<string, WebTmItem[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_WEB_TM_KEY);
    return raw ? (JSON.parse(raw) as Record<string, WebTmItem[]>) : {};
  } catch {
    return {};
  }
}

export function webSaveTimeMachineSnapshot(
  rootPath: string,
  filePath: string,
  content: string,
  reason: string
): void {
  const key = `${rootPath}::${filePath}`;
  const all = readWebTmAll();
  const arr = all[key] ?? [];
  if (arr[0]?.content === content) return;
  const item: WebTmItem = {
    id: `${Date.now()}`,
    createdAtMs: Date.now(),
    reason,
    content,
  };
  all[key] = [item, ...arr].slice(0, 15);
  try {
    window.localStorage.setItem(STORAGE_WEB_TM_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}

export function webListTimeMachineSnapshots(rootPath: string, filePath: string): TimeMachineEntry[] {
  const key = `${rootPath}::${filePath}`;
  const arr = readWebTmAll()[key] ?? [];
  return arr.map((item) => ({
    id: item.id,
    createdAtMs: item.createdAtMs,
    reason: item.reason,
    size: item.content.length,
  }));
}

export function webReadTimeMachineSnapshot(
  rootPath: string,
  filePath: string,
  snapshotId: string
): string {
  const key = `${rootPath}::${filePath}`;
  const arr = readWebTmAll()[key] ?? [];
  const hit = arr.find((i) => i.id === snapshotId);
  if (!hit) throw new Error('Snapshot no encontrado');
  return hit.content;
}
