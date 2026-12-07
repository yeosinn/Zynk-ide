import { loader } from '@monaco-editor/react';
import type { CodeSnippetFile, WorkspaceContextFile } from '@zynkide/shared';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/language/json/json.worker?worker';
import cssWorker from 'monaco-editor/language/css/css.worker?worker';
import htmlWorker from 'monaco-editor/language/html/html.worker?worker';
import tsWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import { BUILTIN_THEMES, type ZynkThemeDefinition } from './themes';

let configured = false;
let snippetDisposables: monaco.IDisposable[] = [];

const NODE_GLOBALS_DTS = `
declare const process: {
  env: Record<string, string | undefined>;
  argv: string[];
  cwd(): string;
  exit(code?: number): never;
};
declare function require(id: string): any;
declare const console: {
  log(...data: any[]): void;
  warn(...data: any[]): void;
  error(...data: any[]): void;
  info(...data: any[]): void;
  table(tabularData?: any, properties?: readonly string[]): void;
};
`;

export function registerMonacoTheme(theme: ZynkThemeDefinition) {
  const t = theme.monacoTokens;
  monaco.editor.defineTheme(theme.id, {
    base: theme.isDark ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: t.comment, fontStyle: 'italic' },
      { token: 'keyword', foreground: t.keyword },
      { token: 'string', foreground: t.string },
      { token: 'number', foreground: t.number },
      { token: 'type', foreground: t.type },
      { token: 'identifier', foreground: t.variable },
      { token: 'function', foreground: t.function },
    ],
    colors: {
      'editor.background': theme.vars.canvas,
      'editor.foreground': theme.vars.textPrimary,
      'editor.lineHighlightBackground': t.lineHighlight,
      'editor.selectionBackground': t.selection,
      'editorLineNumber.foreground': theme.vars.textMuted,
      'editorLineNumber.activeForeground': theme.vars.textPrimary,
      'editorGutter.background': theme.vars.canvas,
      'editorCursor.foreground': theme.vars.accent,
      'editorSuggestWidget.background': theme.vars.elevated,
      'editorSuggestWidget.border': theme.isDark ? '#272B38' : '#E5E7EB',
      'editorSuggestWidget.selectedBackground': t.selection,
      'editorHoverWidget.background': theme.vars.elevated,
      'editorHoverWidget.border': theme.isDark ? '#272B38' : '#E5E7EB',
      'peekView.border': theme.isDark ? '#3B4261' : '#C7D2FE',
      'peekViewTitle.background': theme.vars.elevated,
      'peekViewTitleLabel.foreground': theme.vars.textPrimary,
      'peekViewTitleDescription.foreground': theme.vars.textSecondary,
      'peekViewEditor.background': theme.vars.surface,
      'peekViewEditorGutter.background': theme.vars.surface,
      'peekViewEditor.matchHighlightBackground': theme.isDark ? '#6366F138' : '#6366F128',
      'peekViewResult.background': theme.vars.canvas,
      'peekViewResult.selectionBackground': t.selection,
      'peekViewResult.selectionForeground': theme.vars.textPrimary,
      'peekViewResult.fileForeground': theme.vars.textPrimary,
      'peekViewResult.lineForeground': theme.vars.textSecondary,
      'peekViewResult.matchHighlightBackground': theme.isDark ? '#6366F142' : '#6366F128',
    },
  });
}

const BASE_WORKSPACE_ASSETS_DTS = `
declare module '*.css' { const classes: Record<string, string>; export default classes; }
declare module '*.scss' { const classes: Record<string, string>; export default classes; }
declare module '*.sass' { const classes: Record<string, string>; export default classes; }
declare module '*.less' { const classes: Record<string, string>; export default classes; }
declare module '*.svg' { const src: string; export default src; }
declare module '*.png' { const src: string; export default src; }
declare module '*.jpg' { const src: string; export default src; }
declare module '*.jpeg' { const src: string; export default src; }
declare module '*.webp' { const src: string; export default src; }
declare module '*.gif' { const src: string; export default src; }
declare module '*.json' { const data: any; export default data; }
`;

const REACT_FALLBACK_DTS = `
declare module 'react' {
  export type ReactNode = any;
  export type FC<P = any> = (props: P) => any;
  export type ComponentType<P = any> = FC<P>;
  export function useState<T = any>(init: T | (() => T)): [T, (v: T | ((prev: T) => T)) => void];
  export function useEffect(effect: () => void | (() => void), deps?: readonly any[]): void;
  export function useRef<T = any>(init: T): { current: T };
  export function useMemo<T = any>(factory: () => T, deps?: readonly any[]): T;
  export function useCallback<T extends (...args: any[]) => any>(fn: T, deps?: readonly any[]): T;
  export function useContext<T = any>(ctx: any): T;
  export function createContext<T = any>(val: T): any;
  export const Fragment: any;
  const React: any;
  export default React;
}
declare module 'react/jsx-runtime' {
  export const Fragment: any;
  export function jsx(type: any, props: any, key?: any): any;
  export function jsxs(type: any, props: any, key?: any): any;
}
declare module 'react-dom/client' {
  export function createRoot(container: Element | DocumentFragment): { render(node: any): void; unmount(): void };
}
declare global {
  namespace JSX {
    interface IntrinsicElements {
      [elemName: string]: any;
    }
  }
}
`;

export function initMonacoEnvironment() {
  if (configured) return;
  configured = true;

  (self as unknown as { MonacoEnvironment: unknown }).MonacoEnvironment = {
    getWorker(_: unknown, label: string) {
      if (label === 'json') return new jsonWorker();
      if (label === 'css' || label === 'scss' || label === 'less') return new cssWorker();
      if (label === 'html' || label === 'handlebars' || label === 'razor') return new htmlWorker();
      if (label === 'typescript' || label === 'javascript') return new tsWorker();
      return new editorWorker();
    },
  };

  loader.config({ monaco });

  const ts = monaco.typescript;
  const compilerOpts: monaco.typescript.CompilerOptions = {
    target: ts.ScriptTarget.ES2020,
    allowNonTsExtensions: true,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    module: ts.ModuleKind.ESNext,
    jsx: ts.JsxEmit.ReactJSX,
    baseUrl: 'file:///workspace',
    allowJs: true,
    checkJs: false,
    noEmit: true,
    strict: false,
    esModuleInterop: true,
    skipLibCheck: true,
  };
  ts.javascriptDefaults.setCompilerOptions(compilerOpts);
  ts.typescriptDefaults.setCompilerOptions({ ...compilerOpts, strict: false });

  ts.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: false,
    noSyntaxValidation: false,
  });

  ts.javascriptDefaults.setExtraLibs([{ content: NODE_GLOBALS_DTS, filePath: 'file:///zynk-node-globals.d.ts' }]);
  ts.typescriptDefaults.setExtraLibs([{ content: NODE_GLOBALS_DTS, filePath: 'file:///zynk-node-globals.d.ts' }]);

  for (const theme of BUILTIN_THEMES) {
    registerMonacoTheme(theme);
  }
}

/**
 * Normalizes a workspace file path into a stable virtual `file:///workspace/...` URI
 * so Monaco TypeScript workers resolve relative sibling imports (`./math`).
 */
export function monacoModelPath(workspaceRoot: string | null, filePath: string): string {
  const normFile = filePath.replace(/\\/g, '/');
  if (!workspaceRoot) {
    return `file:///mission/${normFile.replace(/^\/+/, '')}`;
  }
  const normRoot = workspaceRoot.replace(/\\/g, '/').replace(/\/+$/, '');
  const rel = normFile.startsWith(`${normRoot}/`)
    ? normFile.slice(normRoot.length + 1)
    : normFile.replace(/^\/+/, '');
  return `file:///workspace/${rel}`;
}

const REACT_FALLBACK_BUILTIN_EXPORTS = new Set([
  'ReactNode',
  'FC',
  'ComponentType',
  'useState',
  'useEffect',
  'useRef',
  'useMemo',
  'useCallback',
  'useContext',
  'createContext',
  'Fragment',
  'default',
]);

const HYBRID_DTS_PRELUDE = `
interface __ZynkAnyCallable {
  <A = any, B = any, C = any, D = any>(...args: any[]): any;
  new <A = any, B = any, C = any, D = any>(...args: any[]): any;
  [key: string]: any;
}
`;

let cachedContextFiles: WorkspaceContextFile[] = [];
let lastDepsDts = '';
let lastLiveFilesKey = '';

function isExternalSpecifier(spec: string): boolean {
  if (!spec || spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('@/') || spec.startsWith('~/')) {
    return false;
  }
  if (/\.(css|scss|sass|less|svg|png|jpe?g|webp|gif|json|woff2?|ttf|wasm)$/i.test(spec)) {
    return false;
  }
  return true;
}

function packageRootName(spec: string): string {
  if (spec.startsWith('@')) {
    const parts = spec.split('/');
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : spec;
  }
  return spec.split('/')[0] ?? spec;
}

export function collectImportedSymbolsByModule(
  sources: { path: string; content: string }[]
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  const importRegex = /(?:import|export)\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;

  for (const src of sources) {
    if (!/\.(ts|tsx|js|jsx|mjs|mts)$/i.test(src.path)) continue;
    for (const match of src.content.matchAll(importRegex)) {
      const clause = match[1]?.trim() ?? '';
      const spec = match[2]?.trim() ?? '';
      if (!isExternalSpecifier(spec)) continue;

      let bucket = map.get(spec);
      if (!bucket) {
        bucket = new Set<string>();
        map.set(spec, bucket);
      }

      const braceMatch = clause.match(/\{([\s\S]*?)\}/);
      if (braceMatch) {
        const parts = braceMatch[1].split(',');
        for (const rawPart of parts) {
          const cleaned = rawPart
            .trim()
            .replace(/^type\s+/, '')
            .split(/\s+as\s+/)[0]
            ?.trim();
          if (cleaned && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(cleaned)) {
            bucket.add(cleaned);
          }
        }
      }
    }
  }
  return map;
}

export function buildWorkspaceAmbientDts(
  contextFiles: WorkspaceContextFile[],
  extraLiveSources: { path: string; content: string }[] = []
): string {
  const hasRealReactDts = contextFiles.some((f) => f.path.includes('@types/react/index.d.ts'));
  const loadedRealPkgs = new Set<string>();
  for (const f of contextFiles) {
    const m = /^node_modules\/(@[^/]+\/[^/]+|[^/]+)\//.exec(f.path.replace(/\\/g, '/'));
    if (m) {
      loadedRealPkgs.add(m[1]);
      if (m[1].startsWith('@types/')) {
        const un = m[1].slice(7).replace(/__/g, '/');
        loadedRealPkgs.add(un.includes('/') ? `@${un}` : un);
      }
    }
  }

  const importedSymbols = collectImportedSymbolsByModule([
    ...contextFiles.filter((f) => !f.path.startsWith('node_modules/')),
    ...extraLiveSources,
  ]);

  const pkgs = new Set<string>(importedSymbols.keys());
  const pkgFile = contextFiles.find((f) => f.path.toLowerCase() === 'package.json');
  if (pkgFile) {
    try {
      const pkg = JSON.parse(pkgFile.content) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        peerDependencies?: Record<string, string>;
      };
      for (const name of [
        ...Object.keys(pkg.dependencies ?? {}),
        ...Object.keys(pkg.devDependencies ?? {}),
        ...Object.keys(pkg.peerDependencies ?? {}),
      ]) {
        if (!name.startsWith('@types/')) pkgs.add(name);
      }
    } catch {
      // ignore invalid package.json
    }
  }

  const ambientDecls: string[] = [BASE_WORKSPACE_ASSETS_DTS, HYBRID_DTS_PRELUDE];
  if (!hasRealReactDts) {
    ambientDecls.push(REACT_FALLBACK_DTS);
  }

  for (const spec of pkgs) {
    const rootPkg = packageRootName(spec);
    if ((rootPkg === 'react' || rootPkg === 'react-dom') && hasRealReactDts) continue;
    if (loadedRealPkgs.has(rootPkg) && rootPkg !== 'react') continue;

    const rawSyms = importedSymbols.get(spec);
    const syms = rawSyms
      ? Array.from(rawSyms).filter(
          (sym) => !(spec === 'react' && !hasRealReactDts && REACT_FALLBACK_BUILTIN_EXPORTS.has(sym))
        )
      : [];

    if (!hasRealReactDts && (spec === 'react' || spec === 'react/jsx-runtime' || spec === 'react-dom/client')) {
      if (syms.length > 0) {
        const extraDecls = syms
          .map(
            (sym) =>
              `  export const ${sym}: __ZynkAnyCallable;\n  export type ${sym}<A = any, B = any, C = any, D = any> = any;`
          )
          .join('\n');
        ambientDecls.push(`declare module '${spec}' {\n${extraDecls}\n}`);
      }
      continue;
    }

    const memberDecls = syms
      .map(
        (sym) =>
          `  export const ${sym}: __ZynkAnyCallable;\n  export type ${sym}<A = any, B = any, C = any, D = any> = any;`
      )
      .join('\n');

    ambientDecls.push(
      `declare module '${spec}' {\n  const _zynkDefault: __ZynkAnyCallable;\n  export default _zynkDefault;\n${memberDecls}\n}`
    );
  }

  return ambientDecls.join('\n');
}

function buildExtraLibsList(
  files: WorkspaceContextFile[],
  ambientDts: string
): { content: string; filePath: string }[] {
  return [
    { content: NODE_GLOBALS_DTS, filePath: 'file:///zynk-node-globals.d.ts' },
    { content: ambientDts, filePath: 'file:///zynk-workspace-deps.d.ts' },
    ...files
      .filter((f) => /\.(ts|tsx|js|jsx|mjs|d\.ts)$/i.test(f.path))
      .map((f) => ({
        content: f.content,
        filePath: `file:///workspace/${f.path.replace(/\\/g, '/').replace(/^\/+/, '')}`,
      })),
  ];
}

/**
 * Registers project `.ts`/`.tsx`/`.js`/`.jsx` files with Monaco TypeScript/JavaScript
 * language services for real cross-file IntelliSense and type checking.
 */
export function syncWorkspaceContextToMonaco(files: WorkspaceContextFile[]) {
  cachedContextFiles = files;
  const ts = monaco.typescript;

  // Apply tsconfig.json paths aliases (e.g. @/* -> src/*) if present
  const tsconfigFile = files.find((f) => f.path.toLowerCase() === 'tsconfig.json');
  let customPaths: Record<string, string[]> = { '@/*': ['src/*'] };
  if (tsconfigFile) {
    try {
      const parsed = parseJsonc(tsconfigFile.content) as {
        compilerOptions?: { paths?: Record<string, string[]> };
      };
      if (parsed?.compilerOptions?.paths) {
        customPaths = { ...customPaths, ...parsed.compilerOptions.paths };
      }
    } catch {
      // ignore invalid tsconfig
    }
  }

  const nextOpts: monaco.typescript.CompilerOptions = {
    target: ts.ScriptTarget.ES2020,
    allowNonTsExtensions: true,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    module: ts.ModuleKind.ESNext,
    jsx: ts.JsxEmit.ReactJSX,
    baseUrl: 'file:///workspace',
    paths: customPaths,
    allowJs: true,
    checkJs: false,
    noEmit: true,
    strict: false,
    esModuleInterop: true,
    skipLibCheck: true,
  };
  ts.javascriptDefaults.setCompilerOptions(nextOpts);
  ts.typescriptDefaults.setCompilerOptions(nextOpts);

  const ambientDts = buildWorkspaceAmbientDts(files);
  lastDepsDts = ambientDts;
  const libs = buildExtraLibsList(files, ambientDts);

  ts.javascriptDefaults.setExtraLibs(libs);
  ts.typescriptDefaults.setExtraLibs(libs);
}

/**
 * Refreshes ambient external dependency type declarations whenever open/edited workspace files
 * introduce new imported named symbols or packages (avoids TS2709 without reloading unchanged libs).
 */
export function refreshWorkspaceLiveImports(openContents: Record<string, string>) {
  const entries = Object.entries(openContents)
    .filter(([p]) => /\.(ts|tsx|js|jsx|mjs|mts)$/i.test(p))
    .map(([path, content]) => ({ path, content }));
  if (entries.length === 0) return;

  const key = entries.map((e) => `${e.path}:${e.content.length}`).join('|');
  if (key === lastLiveFilesKey) return;
  lastLiveFilesKey = key;

  const nextAmbient = buildWorkspaceAmbientDts(cachedContextFiles, entries);
  if (nextAmbient === lastDepsDts) return;

  lastDepsDts = nextAmbient;
  const libs = buildExtraLibsList(cachedContextFiles, nextAmbient);
  monaco.typescript.javascriptDefaults.setExtraLibs(libs);
  monaco.typescript.typescriptDefaults.setExtraLibs(libs);
}

export interface ParsedSnippetDef {
  prefix: string;
  body: string;
  description: string;
  scopes: string[];
}

function parseJsonc(raw: string): unknown {
  const stripped = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/,(\s*[}\]])/g, '$1');
  return JSON.parse(stripped);
}

/**
 * Loads VS Code `.code-snippets` files into Monaco autocomplete providers.
 */
export function registerWorkspaceSnippets(snippetFiles: CodeSnippetFile[]): {
  count: number;
  snippets: ParsedSnippetDef[];
} {
  for (const d of snippetDisposables) {
    d.dispose();
  }
  snippetDisposables = [];

  const parsedList: ParsedSnippetDef[] = [];

  for (const file of snippetFiles) {
    try {
      const obj = parseJsonc(file.rawJson) as Record<
        string,
        { prefix?: string | string[]; body?: string | string[]; description?: string; scope?: string }
      >;
      for (const [name, entry] of Object.entries(obj)) {
        if (!entry || !entry.prefix || !entry.body) continue;
        const prefixes = Array.isArray(entry.prefix) ? entry.prefix : [entry.prefix];
        const body = Array.isArray(entry.body) ? entry.body.join('\n') : entry.body;
        const scopes = entry.scope
          ? entry.scope.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
          : ['typescript', 'javascript', 'html', 'css', 'python', 'rust', 'json', 'markdown'];

        for (const p of prefixes) {
          parsedList.push({
            prefix: p,
            body,
            description: entry.description || `${name} (${file.name})`,
            scopes,
          });
        }
      }
    } catch {
      // ignore invalid snippet file
    }
  }

  if (parsedList.length === 0) return { count: 0, snippets: [] };

  const languages = Array.from(new Set(parsedList.flatMap((s) => s.scopes)));
  for (const lang of languages) {
    const itemsForLang = parsedList.filter((s) => s.scopes.includes(lang));
    const disposable = monaco.languages.registerCompletionItemProvider(lang, {
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };
        return {
          suggestions: itemsForLang.map((s) => ({
            label: s.prefix,
            kind: monaco.languages.CompletionItemKind.Snippet,
            documentation: s.description,
            insertText: s.body,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
          })),
        };
      },
    });
    snippetDisposables.push(disposable);
  }

  return { count: parsedList.length, snippets: parsedList };
}

export function languageFromFilename(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'ts':
    case 'tsx':
      return 'typescript';
    case 'js':
    case 'mjs':
    case 'cjs':
    case 'jsx':
      return 'javascript';
    case 'json':
    case 'code-snippets':
      return 'json';
    case 'css':
      return 'css';
    case 'html':
      return 'html';
    case 'md':
      return 'markdown';
    case 'rs':
      return 'rust';
    case 'py':
      return 'python';
    case 'sql':
      return 'sql';
    case 'yml':
    case 'yaml':
      return 'yaml';
    case 'sh':
    case 'ps1':
      return 'shell';
    default:
      return 'plaintext';
  }
}
