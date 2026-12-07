import type {
  CodeSnippetFile,
  DiscoveredSkill,
  ExtensionEditorAction,
  ExtensionLogEntry,
  ExtensionStatusBadge,
  InstalledZynkExtension,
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
  showToast: (tone: 'info' | 'success' | 'error', msg: string) => void;
  showOutput: (title: string, text: string) => void;
  runTask: (cmd: string) => void;
}

export interface ExtensionHostActivationResult {
  commands: ExtensionRegisteredCommand[];
  contributedThemes: ZynkThemeDefinition[];
  contributedSnippets: CodeSnippetFile[];
  contributedSkills: DiscoveredSkill[];
  statusBadges: ExtensionStatusBadge[];
  editorActions: ExtensionEditorAction[];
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
  const logs: ExtensionLogEntry[] = [];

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

    // 4. Sandboxed JavaScript Extension Runtime (`zynk.*` SDK v3)
    if (ext.mainCode && hasPermission(ext, 'commands:register')) {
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
              if (!hasPermission(ext, 'toast')) return;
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

        const jsBody = ext.mainCode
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
    logs,
  };
}
