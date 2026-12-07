import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/language/json/json.worker?worker';
import cssWorker from 'monaco-editor/language/css/css.worker?worker';
import htmlWorker from 'monaco-editor/language/html/html.worker?worker';
import tsWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import { BUILTIN_THEMES, type ZynkThemeDefinition } from './themes';

let configured = false;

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
    },
  });
}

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

  // Configure JS/TS IntelliSense & standard library assistance
  const ts = monaco.typescript;
  const compilerOpts: monaco.typescript.CompilerOptions = {
    target: ts.ScriptTarget.ES2020,
    allowNonTsExtensions: true,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    module: ts.ModuleKind.ESNext,
    allowJs: true,
    checkJs: false,
    noEmit: true,
    strict: false,
  };
  ts.javascriptDefaults.setCompilerOptions(compilerOpts);
  ts.typescriptDefaults.setCompilerOptions({ ...compilerOpts, strict: true });

  ts.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: false,
    noSyntaxValidation: false,
  });

  // Add helpful Node/Console ambient helpers so autocomplete works out of the box
  const nodeGlobalsDts = `
declare const process: {
  env: Record<string, string | undefined>;
  argv: string[];
  cwd(): string;
  exit(code?: number): never;
};
declare function require(id: string): any;
`;
  ts.javascriptDefaults.addExtraLib(nodeGlobalsDts, 'ts:zynk-node-globals.d.ts');
  ts.typescriptDefaults.addExtraLib(nodeGlobalsDts, 'ts:zynk-node-globals.d.ts');

  for (const theme of BUILTIN_THEMES) {
    registerMonacoTheme(theme);
  }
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
    default:
      return 'plaintext';
  }
}
