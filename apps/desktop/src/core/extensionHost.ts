import type {
  CodeSnippetFile,
  DiscoveredSkill,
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
      } catch {
        // ignore invalid theme file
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

    // 4. Sandboxed JavaScript Extension Runtime (`zynk.*` API)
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
              commands.push({
                id: `${ext.manifest.id}:${def.id}`,
                extensionId: ext.manifest.id,
                title: def.title || def.id,
                shortcut: def.shortcut,
                run: def.run,
              });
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
          ui: {
            showToast: (tone: 'info' | 'success' | 'error', msg: string) => {
              if (!hasPermission(ext, 'toast')) return;
              ctx.showToast(tone, msg);
            },
            showOutput: (title: string, text: string) => {
              ctx.showOutput(title, text);
            },
          },
          terminal: {
            runTask: (cmd: string) => {
              if (!hasPermission(ext, 'terminal:exec')) {
                throw new Error(`La extensión ${ext.manifest.id} no tiene permiso terminal:exec`);
              }
              ctx.runTask(cmd);
            },
          },
        };

        const normalizedSource = ext.mainCode
          .replace(/export\s+function\s+activate\s*\(/g, 'function activate(')
          .replace(/export\s+default\s+/g, 'const __extDefault = ');

        const factory = new Function(
          'zynk',
          `"use strict";\n${normalizedSource}\nif (typeof activate === 'function') activate(zynk);`
        );
        factory(sandboxApi);
      } catch (err) {
        console.warn(`[ZynkExtHost] Error cargando ${ext.manifest.id}:`, err);
      }
    }
  }

  return {
    commands,
    contributedThemes,
    contributedSnippets,
    contributedSkills,
  };
}
