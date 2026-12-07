import type { ExecutionResponse } from './bridge';

let tsModulePromise: Promise<typeof import('typescript')> | null = null;

async function getTypeScriptCompiler() {
  if (!tsModulePromise) {
    tsModulePromise = import('typescript');
  }
  return tsModulePromise;
}

function normalizePosix(p: string): string {
  const parts = p.replace(/\\/g, '/').split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join('/');
}

function dirnamePosix(p: string): string {
  const norm = normalizePosix(p);
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? '' : norm.slice(0, idx);
}

function resolveRelativePath(
  fromFile: string,
  specifier: string,
  knownPaths: Set<string>
): string | null {
  if (!specifier.startsWith('./') && !specifier.startsWith('../') && !specifier.startsWith('/')) {
    return null;
  }

  const baseDir = specifier.startsWith('/') ? '' : dirnamePosix(fromFile);
  const rawJoined = specifier.startsWith('/')
    ? normalizePosix(specifier.slice(1))
    : normalizePosix(baseDir ? `${baseDir}/${specifier}` : specifier);

  const candidates = [
    rawJoined,
    `${rawJoined}.ts`,
    `${rawJoined}.tsx`,
    `${rawJoined}.mts`,
    `${rawJoined}.js`,
    `${rawJoined}.jsx`,
    `${rawJoined}.mjs`,
    `${rawJoined}.json`,
    `${rawJoined}/index.ts`,
    `${rawJoined}/index.tsx`,
    `${rawJoined}/index.js`,
  ];

  for (const cand of candidates) {
    if (knownPaths.has(cand)) return cand;
  }

  // Fallback suffix match when filesMap keys are absolute OS paths instead of workspace-relative
  for (const known of knownPaths) {
    const cleanKnown = known.replace(/\\/g, '/');
    for (const cand of candidates) {
      if (cleanKnown === cand || cleanKnown.endsWith(`/${cand}`)) {
        return known;
      }
    }
  }
  return null;
}

function formatArg(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val instanceof Error) return `${val.name}: ${val.message}`;
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export async function runMultiFileInBrowser(params: {
  entryPath: string;
  code: string;
  workspaceFiles?: Record<string, string>;
}): Promise<ExecutionResponse> {
  const started = performance.now();
  const logs: string[] = [];
  const errors: string[] = [];
  const mockConsole = {
    log: (...args: unknown[]) => logs.push(args.map(formatArg).join(' ')),
    info: (...args: unknown[]) => logs.push(args.map(formatArg).join(' ')),
    warn: (...args: unknown[]) => logs.push(`[warn] ${args.map(formatArg).join(' ')}`),
    error: (...args: unknown[]) => errors.push(args.map(formatArg).join(' ')),
    table: (data: unknown) => logs.push(formatArg(data)),
    dir: (data: unknown) => logs.push(formatArg(data)),
  };

  try {
    const ts = await getTypeScriptCompiler();
    const fileMap = new Map<string, string>();
    const rawMap = params.workspaceFiles ?? {};

    for (const [k, v] of Object.entries(rawMap)) {
      fileMap.set(k.replace(/\\/g, '/').replace(/^\/+/, ''), v);
    }

    const entryNorm = params.entryPath.replace(/\\/g, '/').replace(/^\/+/, '');
    fileMap.set(entryNorm, params.code);

    const knownSet = new Set(fileMap.keys());
    const moduleCache = new Map<string, { exports: unknown }>();

    const execModule = (modKey: string): unknown => {
      const existing = moduleCache.get(modKey);
      if (existing) return existing.exports;

      const source = fileMap.get(modKey);
      if (source === undefined) {
        throw new Error(`No se encontró el módulo '${modKey}'`);
      }

      const modObj = { exports: {} as Record<string, unknown> };
      moduleCache.set(modKey, modObj);

      if (modKey.endsWith('.json')) {
        modObj.exports = JSON.parse(source) as Record<string, unknown>;
        return modObj.exports;
      }

      const transpiled = ts.transpileModule(source, {
        fileName: modKey,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
          allowJs: true,
          removeComments: false,
        },
        reportDiagnostics: false,
      });

      const localRequire = (specifier: string): unknown => {
        const resolved = resolveRelativePath(modKey, specifier, knownSet);
        if (!resolved) {
          throw new Error(
            `Módulo '${specifier}' no disponible en el runner del navegador (usa Node/Bun en Terminal PTY para paquetes externos).`
          );
        }
        return execModule(resolved);
      };

      const fn = new Function(
        'require',
        'module',
        'exports',
        'console',
        `"use strict";\n${transpiled.outputText}`
      );
      fn(localRequire, modObj, modObj.exports, mockConsole);
      return modObj.exports;
    };

    execModule(entryNorm);

    return {
      ok: errors.length === 0,
      stdout: logs.join('\n'),
      stderr: errors.join('\n'),
      exitCode: errors.length === 0 ? 0 : 1,
      timedOut: false,
      durationMs: Math.round(performance.now() - started),
      runtimeUsed: 'zynk-ts-runner',
    };
  } catch (err) {
    return {
      ok: false,
      stdout: logs.join('\n'),
      stderr: err instanceof Error ? err.message : String(err),
      exitCode: 1,
      timedOut: false,
      durationMs: Math.round(performance.now() - started),
      runtimeUsed: 'zynk-ts-runner',
    };
  }
}
