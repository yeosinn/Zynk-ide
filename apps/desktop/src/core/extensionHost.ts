import type {
  CodeSnippetFile,
  DiscoveredSkill,
  ExtensionEditorAction,
  ExtensionLogEntry,
  ExtensionStatusBadge,
  InstalledZynkExtension,
  ToolchainProbe,
  WorkspaceProblemItem,
} from '@zynkide/shared';
import { registerMonacoTheme } from './monacoSetup';
import { parseVsCodeThemeJson, type ZynkThemeDefinition } from './themes';

export interface ExtensionRegisteredCommand {
  id: string;
  extensionId: string;
  title: string;
  shortcut?: string;
  run: () => void | Promise<void>;
}

export interface ExtensionHostContext {
  getActiveFile: () => { path: string; name: string; content: string } | null;
  getSelection: () => string;
  replaceSelection: (text: string) => void;
  insertAtCursor: (text: string) => void;
  setActiveContent: (content: string) => void;
  listFiles: () => string[];
  readFile?: (relOrAbsPath: string) => Promise<string | null>;
  writeFile?: (relOrAbsPath: string, content: string) => Promise<void>;
  getToolchains?: () => ToolchainProbe[];
  showToast: (tone: 'info' | 'success' | 'error', msg: string) => void;
  showOutput: (title: string, text: string) => void;
  runTask: (cmd: string) => void;
  onDiagnosticsChange?: (problems: WorkspaceProblemItem[]) => void;
}

export interface ExtensionHostActivationResult {
  commands: ExtensionRegisteredCommand[];
  contributedThemes: ZynkThemeDefinition[];
  contributedSnippets: CodeSnippetFile[];
  contributedSkills: DiscoveredSkill[];
  statusBadges: ExtensionStatusBadge[];
  editorActions: ExtensionEditorAction[];
  diagnostics: WorkspaceProblemItem[];
  logs: ExtensionLogEntry[];
}

function hasPermission(ext: InstalledZynkExtension, perm: string): boolean {
  return Array.isArray(ext.manifest.permissions) && ext.manifest.permissions.includes(perm);
}

/**
 * Evaluates active Zynk Extensions safely with explicit capability permissions.
 */
export function activateZynkExtensions(
  extensions: InstalledZynkExtension[],
  disabledIds: string[],
  ctx: ExtensionHostContext
): ExtensionHostActivationResult {
  const commands: ExtensionRegisteredCommand[] = [];
  const contributedThemes: ZynkThemeDefinition[] = [];
  const contributedSnippets: CodeSnippetFile[] = [];
  const contributedSkills: DiscoveredSkill[] = [];
  const statusBadges: ExtensionStatusBadge[] = [];
  const editorActions: ExtensionEditorAction[] = [];
  const diagnostics: WorkspaceProblemItem[] = [];
  const diagnosticsByOwner = new Map<string, WorkspaceProblemItem[]>();
  const logs: ExtensionLogEntry[] = [];

  const emitDiagnostics = () => {
    const merged: WorkspaceProblemItem[] = [];
    for (const list of diagnosticsByOwner.values()) {
      merged.push(...list);
    }
    diagnostics.splice(0, diagnostics.length, ...merged);
    ctx.onDiagnosticsChange?.(merged);
  };

  const pushLog = (extId: string, level: ExtensionLogEntry['level'], message: string) => {
    logs.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      extId,
      level,
      message,
      timestamp: new Date().toLocaleTimeString(),
    });
  };

  for (const ext of extensions) {
    if (disabledIds.includes(ext.manifest.id)) continue;

    const contribs = ext.manifest.contributes;

    // 1. Contributed Themes
    for (const rel of contribs?.themes ?? []) {
      const cleanRel = rel.replace(/^\.\//, '');
      const rawJson = ext.files[cleanRel];
      if (!rawJson) continue;
      try {
        const theme = parseVsCodeThemeJson(rawJson, ext.manifest.name);
        theme.id = `ext-${ext.manifest.id}-${cleanRel}`;
        registerMonacoTheme(theme);
        contributedThemes.push(theme);
      } catch (err) {
        pushLog(ext.manifest.id, 'warn', `Tema inválido (${cleanRel}): ${String(err)}`);
      }
    }

    // 2. Contributed Snippets
    for (const rel of contribs?.snippets ?? []) {
      const cleanRel = rel.replace(/^\.\//, '');
      const rawJson = ext.files[cleanRel];
      if (!rawJson) continue;
      contributedSnippets.push({
        name: `${ext.manifest.name}/${cleanRel}`,
        path: cleanRel,
        rawJson,
      });
    }

    // 3. Contributed Skills (SKILL.md)
    for (const rel of contribs?.skills ?? []) {
      const cleanRel = rel.replace(/^\.\//, '');
      const md = ext.files[cleanRel];
      if (!md) continue;
      contributedSkills.push({
        name: ext.manifest.id,
        path: `${ext.installDir}/${cleanRel}`,
        source: `ext:${ext.manifest.id}`,
        preview: md.slice(0, 260),
      });
    }

    // 4. Sandboxed JavaScript Extension Runtime (`zynk.*` SDK v4)
    const entryMain = ext.manifest.main?.replace(/^\.\//, '').replace(/\\/g, '/');
    const resolvedCode = ext.mainCode ?? (entryMain ? ext.files[entryMain] : undefined);
    if (resolvedCode && (hasPermission(ext, 'commands:register') || Boolean(ext.manifest.main))) {
      try {
        const sandboxApi = {
          commands: {
            register: (def: {
              id: string;
              title: string;
              shortcut?: string;
              run: () => void | Promise<void>;
            }) => {
              if (!def?.id || typeof def.run !== 'function') return;
              const fullId = `${ext.manifest.id}:${def.id}`;
              const entry: ExtensionRegisteredCommand = {
                id: fullId,
                extensionId: ext.manifest.id,
                title: def.title || def.id,
                shortcut: def.shortcut,
                run: () => {
                  try {
                    return def.run();
                  } catch (err) {
                    pushLog(ext.manifest.id, 'error', `Error ejecutando '${def.id}': ${String(err)}`);
                    ctx.showToast('error', `Extensión ${ext.manifest.name}: ${String(err)}`);
                  }
                },
              };
              const existing = commands.findIndex((c) => c.id === fullId);
              if (existing >= 0) commands[existing] = entry;
              else commands.push(entry);
            },
          },
          editor: {
            getActiveFile: () => {
              if (!hasPermission(ext, 'editor:read')) {
                throw new Error(`La extensión ${ext.manifest.id} no tiene permiso editor:read`);
              }
              return ctx.getActiveFile();
            },
            getSelection: () => {
              if (!hasPermission(ext, 'editor:read')) {
                throw new Error(`La extensión ${ext.manifest.id} no tiene permiso editor:read`);
              }
              return ctx.getSelection();
            },
            replaceSelection: (text: string) => {
              if (!hasPermission(ext, 'editor:write')) {
                throw new Error(`La extensión ${ext.manifest.id} no tiene permiso editor:write`);
              }
              ctx.replaceSelection(text);
            },
            insertAtCursor: (text: string) => {
              if (!hasPermission(ext, 'editor:write')) {
                throw new Error(`La extensión ${ext.manifest.id} no tiene permiso editor:write`);
              }
              ctx.insertAtCursor(text);
            },
            setContent: (newContent: string) => {
              if (!hasPermission(ext, 'editor:write')) {
                throw new Error(`La extensión ${ext.manifest.id} no tiene permiso editor:write`);
              }
              ctx.setActiveContent(newContent);
            },
          },
          workspace: {
            listFiles: () => {
              if (!hasPermission(ext, 'workspace:read')) {
                throw new Error(`La extensión ${ext.manifest.id} no tiene permiso workspace:read`);
              }
              return ctx.listFiles();
            },
            findFiles: (fragment: string) => {
              if (!hasPermission(ext, 'workspace:read')) {
                throw new Error(`La extensión ${ext.manifest.id} no tiene permiso workspace:read`);
              }
              const q = String(fragment ?? '').toLowerCase();
              return ctx.listFiles().filter((p) => !q || p.toLowerCase().includes(q));
            },
            readFile: async (targetPath: string) => {
              if (!hasPermission(ext, 'workspace:read')) {
                throw new Error(`La extensión ${ext.manifest.id} no tiene permiso workspace:read`);
              }
              return ctx.readFile ? ctx.readFile(targetPath) : null;
            },
            writeFile: async (targetPath: string, content: string) => {
              if (!hasPermission(ext, 'workspace:write')) {
                throw new Error(`La extensión ${ext.manifest.id} no tiene permiso workspace:write`);
              }
              if (ctx.writeFile) {
                await ctx.writeFile(targetPath, content);
              }
            },
          },
          diagnostics: {
            set: (
              owner: string,
              items: {
                filePath: string;
                severity?: 'error' | 'warning';
                message: string;
                line?: number;
                column?: number;
                code?: string;
              }[]
            ) => {
              const key = `${ext.manifest.id}:${owner || 'default'}`;
              const mapped: WorkspaceProblemItem[] = (Array.isArray(items) ? items : []).map((it, idx) => ({
                id: `${key}:${idx}:${it.line ?? 1}`,
                filePath: it.filePath,
                fileName: it.filePath.split(/[/\\]/).pop() ?? it.filePath,
                severity: it.severity === 'warning' ? 'warning' : 'error',
                message: it.message,
                code: it.code,
                line: Math.max(1, it.line ?? 1),
                column: Math.max(1, it.column ?? 1),
              }));
              diagnosticsByOwner.set(key, mapped);
              emitDiagnostics();
            },
            clear: (owner?: string) => {
              const key = `${ext.manifest.id}:${owner || 'default'}`;
              diagnosticsByOwner.delete(key);
              emitDiagnostics();
            },
          },
          toolchains: {
            list: () => ctx.getToolchains?.() ?? [],
          },
          statusBar: {
            setBadge: (def: { label: string; commandId?: string; tooltip?: string }) => {
              if (!def?.label) return;
              const existingIdx = statusBadges.findIndex((b) => b.extId === ext.manifest.id);
              const badge: ExtensionStatusBadge = {
                extId: ext.manifest.id,
                label: def.label,
                commandId: def.commandId ? `${ext.manifest.id}:${def.commandId}` : undefined,
                tooltip: def.tooltip,
              };
              if (existingIdx >= 0) statusBadges[existingIdx] = badge;
              else statusBadges.push(badge);
            },
          },
          menus: {
            registerEditorAction: (def: { commandId: string; title: string }) => {
              if (!def?.commandId || !def?.title) return;
              const fullId = `${ext.manifest.id}:${def.commandId}`;
              if (!editorActions.some((a) => a.commandId === fullId)) {
                editorActions.push({
                  extId: ext.manifest.id,
                  commandId: fullId,
                  title: def.title,
                });
              }
            },
          },
          ui: {
            showToast: (tone: 'info' | 'success' | 'error', msg: string) => {
              ctx.showToast(tone, msg);
            },
            showOutput: (title: string, text: string) => {
              ctx.showOutput(title || ext.manifest.name, String(text ?? ''));
            },
          },
          tasks: {
            run: (cmd: string) => {
              if (!hasPermission(ext, 'tasks:run')) {
                throw new Error(`La extensión ${ext.manifest.id} no tiene permiso tasks:run`);
              }
              ctx.runTask(cmd);
            },
          },
          console: {
            log: (...args: unknown[]) => pushLog(ext.manifest.id, 'info', args.map(String).join(' ')),
            warn: (...args: unknown[]) => pushLog(ext.manifest.id, 'warn', args.map(String).join(' ')),
            error: (...args: unknown[]) => pushLog(ext.manifest.id, 'error', args.map(String).join(' ')),
          },
        };

        const jsBody = resolvedCode
          .replace(/export\s+default\s+function\s+activate/g, 'function activate')
          .replace(/export\s+function\s+activate/g, 'function activate')
          .replace(/export\s+default\s+activate\s*;?/g, '')
          .replace(/export\s*\{[^}]*\}\s*;?/g, '');

        const mod = { exports: {} as unknown };
        const factory = new Function(
          'zynk',
          'console',
          'module',
          'exports',
          `"use strict";\n${jsBody}\n` +
            `if (typeof activate === 'function') activate(zynk);\n` +
            `else if (typeof module.exports === 'function') module.exports(zynk);\n` +
            `else if (module.exports && typeof module.exports.activate === 'function') module.exports.activate(zynk);`
        );
        factory(sandboxApi, sandboxApi.console, mod, mod.exports);
        pushLog(ext.manifest.id, 'info', `Activada v${ext.manifest.version}`);
      } catch (err) {
        pushLog(ext.manifest.id, 'error', `Fallo de activación: ${String(err)}`);
      }
    }
  }

  return {
    commands,
    contributedThemes,
    contributedSnippets,
    contributedSkills,
    statusBadges,
    editorActions,
    diagnostics,
    logs,
  };
}
