import type {
  CodeSnippetFile,
  GitSummary,
  McpServerSummary,
  McpToolInfo,
  MissionTestCase,
  RecentWorkspaceEntry,
  WorkspaceContextFile,
  WorkspaceExtensionsScan,
  WorkspaceSearchMatch,
  WorkspaceTreeEntry,
} from '@zynkide/shared';
import {
  VIRTUAL_DEMO_ROOT,
  isVirtualWorkspace,
  virtualBuildTree,
  virtualContextFiles,
  virtualCreateEntry,
  virtualDeleteEntry,
  virtualGitDiff,
  virtualGitSummary,
  virtualMcpServers,
  virtualReadFile,
  virtualScanExtensions,
  virtualSearchFiles,
  virtualSnippets,
  virtualWriteFile,
  webListRecentWorkspaces,
  webRecordRecentWorkspace,
  webRemoveRecentWorkspace,
} from './virtualWorkspace';

export interface AppInfo {
  version: string;
  os: string;
  runtime: string | null;
}

export interface ExecutionResponse {
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  durationMs: number;
  runtimeUsed: string;
}

export interface LocalDbSnapshot {
  displayName: string;
  xp: number;
  currentStreak: number;
  lastActivityDate: string | null;
  serverUrl: string;
  authToken: string | null;
  userJson: string | null;
  completedMissionIds: string[];
  missionDrafts: Record<string, string>;
  missionNotes: Record<string, string>;
  settings: Record<string, string>;
}

export function isTauriEnvironment(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

function toRelPath(rootPath: string, filePath: string): string {
  const normRoot = rootPath.replace(/\\/g, '/').replace(/\/+$/, '');
  const normFile = filePath.replace(/\\/g, '/');
  if (normFile.startsWith(`${normRoot}/`)) {
    return normFile.slice(normRoot.length + 1);
  }
  return normFile.replace(/^\/+/, '');
}

export async function getAppInfo(): Promise<AppInfo> {
  if (isTauriEnvironment()) return tauriInvoke<AppInfo>('get_app_info');
  return { version: '0.3.0-web', os: 'browser', runtime: 'web-preview' };
}

export async function dbLoadSnapshot(): Promise<LocalDbSnapshot | null> {
  if (!isTauriEnvironment()) return null;
  return tauriInvoke<LocalDbSnapshot>('db_load_snapshot');
}

export async function dbSaveMissionProgress(
  missionId: string,
  trackId: string,
  completed: boolean,
  code: string
): Promise<[number, number] | null> {
  if (!isTauriEnvironment()) return null;
  return tauriInvoke<[number, number]>('db_save_mission_progress', {
    missionId,
    trackId,
    completed,
    code,
  });
}

export async function dbSaveMissionNote(missionId: string, content: string): Promise<void> {
  if (!isTauriEnvironment()) return;
  return tauriInvoke<void>('db_save_mission_note', { missionId, content });
}

export async function dbSaveSetting(key: string, value: string): Promise<void> {
  if (!isTauriEnvironment()) {
    try {
      window.localStorage.setItem(`zynk_setting_${key}`, value);
    } catch {
      // ignore
    }
    return;
  }
  return tauriInvoke<void>('db_save_setting', { key, value });
}

export function loadWebSetting(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(`zynk_setting_${key}`);
  } catch {
    return null;
  }
}

export async function dbSaveAuth(
  serverUrl: string,
  authToken: string | null,
  userJson: string | null
): Promise<void> {
  if (!isTauriEnvironment()) return;
  return tauriInvoke<void>('db_save_auth', { serverUrl, authToken, userJson });
}

export async function dbListRecentWorkspaces(): Promise<RecentWorkspaceEntry[]> {
  if (!isTauriEnvironment()) return webListRecentWorkspaces();
  return tauriInvoke<RecentWorkspaceEntry[]>('db_list_recent_workspaces');
}

export async function dbRecordRecentWorkspace(path: string, name: string): Promise<void> {
  if (!isTauriEnvironment()) {
    webRecordRecentWorkspace(path, name);
    return;
  }
  return tauriInvoke<void>('db_record_recent_workspace', { path, name });
}

export async function dbRemoveRecentWorkspace(path: string): Promise<void> {
  if (!isTauriEnvironment()) {
    webRemoveRecentWorkspace(path);
    return;
  }
  return tauriInvoke<void>('db_remove_recent_workspace', { path });
}

export async function pickWorkspaceFolder(): Promise<string | null> {
  if (!isTauriEnvironment()) return VIRTUAL_DEMO_ROOT;
  return tauriInvoke<string | null>('pick_workspace_folder');
}

export async function listWorkspaceTree(rootPath: string): Promise<WorkspaceTreeEntry[]> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) return virtualBuildTree();
  return tauriInvoke<WorkspaceTreeEntry[]>('list_workspace_tree', { rootPath });
}

export async function readWorkspaceFile(rootPath: string, filePath: string): Promise<string> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return virtualReadFile(toRelPath(rootPath, filePath));
  }
  return tauriInvoke<string>('read_workspace_file', { rootPath, filePath });
}

export async function writeWorkspaceFile(
  rootPath: string,
  filePath: string,
  content: string
): Promise<void> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    virtualWriteFile(toRelPath(rootPath, filePath), content);
    return;
  }
  return tauriInvoke<void>('write_workspace_file', { rootPath, filePath, content });
}

export async function createWorkspaceEntry(
  rootPath: string,
  name: string,
  isDir: boolean
): Promise<string> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return virtualCreateEntry(name, isDir);
  }
  return tauriInvoke<string>('create_workspace_entry', { rootPath, name, isDir });
}

export async function deleteWorkspaceEntry(rootPath: string, targetPath: string): Promise<void> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    virtualDeleteEntry(toRelPath(rootPath, targetPath));
    return;
  }
  return tauriInvoke<void>('delete_workspace_entry', { rootPath, targetPath });
}

export async function createProjectFromTemplate(
  parentDir: string,
  projectName: string,
  templateId: string
): Promise<string> {
  if (isVirtualWorkspace(parentDir) || !isTauriEnvironment()) {
    virtualCreateEntry(`${projectName}/src/index.mjs`, false);
    virtualWriteFile(
      `${projectName}/src/index.mjs`,
      `// Plantilla ${templateId} en ZynkIDE Web\nconsole.log('Hola desde ${projectName}');\n`
    );
    return VIRTUAL_DEMO_ROOT;
  }
  return tauriInvoke<string>('create_project_from_template', {
    parentDir,
    projectName,
    templateId,
  });
}

export async function searchWorkspaceFiles(
  rootPath: string,
  query: string,
  caseSensitive = false
): Promise<WorkspaceSearchMatch[]> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return virtualSearchFiles(query, caseSensitive);
  }
  return tauriInvoke<WorkspaceSearchMatch[]>('search_workspace_files', {
    rootPath,
    query,
    caseSensitive,
  });
}

export async function loadWorkspaceTsContext(rootPath: string): Promise<WorkspaceContextFile[]> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return virtualContextFiles();
  }
  return tauriInvoke<WorkspaceContextFile[]>('load_workspace_ts_context', { rootPath });
}

export async function loadWorkspaceSnippets(rootPath: string): Promise<CodeSnippetFile[]> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return virtualSnippets();
  }
  return tauriInvoke<CodeSnippetFile[]>('load_workspace_snippets', { rootPath });
}

export async function gitWorkspaceStatus(rootPath: string): Promise<GitSummary | null> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) return virtualGitSummary();
  return tauriInvoke<GitSummary>('git_workspace_status', { rootPath });
}

export async function gitInitAndCommit(rootPath: string, message: string): Promise<string> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return 'En modo Web demo los cambios se guardan en almacenamiento local del navegador.';
  }
  return tauriInvoke<string>('git_init_and_commit', { rootPath, message });
}

export async function gitFileDiff(rootPath: string, relPath: string): Promise<[string, string]> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return virtualGitDiff(relPath);
  }
  return tauriInvoke<[string, string]>('git_file_diff', { rootPath, relPath });
}

export async function scanWorkspaceExtensions(
  rootPath: string
): Promise<WorkspaceExtensionsScan | null> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) return virtualScanExtensions();
  return tauriInvoke<WorkspaceExtensionsScan>('scan_workspace_extensions', { rootPath });
}

export async function mcpListServers(rootPath: string): Promise<McpServerSummary[]> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) return virtualMcpServers();
  return tauriInvoke<McpServerSummary[]>('mcp_list_servers', { rootPath });
}

export async function mcpListTools(rootPath: string, serverName: string): Promise<McpToolInfo[]> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    throw new Error('La ejecución MCP por stdio requiere la app Desktop (Tauri + Rust).');
  }
  return tauriInvoke<McpToolInfo[]>('mcp_list_tools', { rootPath, serverName });
}

export async function mcpCallTool(
  rootPath: string,
  serverName: string,
  toolName: string,
  argumentsJson: string
): Promise<string> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    throw new Error('La ejecución MCP por stdio requiere la app Desktop (Tauri + Rust).');
  }
  return tauriInvoke<string>('mcp_call_tool', {
    rootPath,
    serverName,
    toolName,
    argumentsJson,
  });
}

export async function saveAiCheckpoint(
  rootPath: string,
  filePath: string,
  previousContent: string
): Promise<string | null> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) return 'browser-memory';
  return tauriInvoke<string>('save_ai_checkpoint', {
    rootPath,
    filePath,
    previousContent,
  });
}

export async function runWorkspaceFile(
  rootPath: string,
  filePath: string
): Promise<ExecutionResponse> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    const code = virtualReadFile(toRelPath(rootPath, filePath));
    return runInBrowserPreview(code);
  }
  return tauriInvoke<ExecutionResponse>('run_workspace_file', { rootPath, filePath });
}

export async function runTerminalCommand(
  rootPath: string,
  commandLine: string
): Promise<ExecutionResponse> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return {
      ok: true,
      stdout: `[web-shell] Usa la pestaña Terminal interactiva para ejecutar ls, cat o node en el workspace demo.`,
      stderr: '',
      exitCode: 0,
      timedOut: false,
      durationMs: 1,
      runtimeUsed: 'web-shell',
    };
  }
  return tauriInvoke<ExecutionResponse>('run_terminal_command', { rootPath, commandLine });
}

export async function ptySpawn(
  sessionId: string,
  cwd: string | null,
  cols: number,
  rows: number
): Promise<string> {
  return tauriInvoke<string>('pty_spawn', { sessionId, cwd, cols, rows });
}

export async function ptyWrite(sessionId: string, data: string): Promise<void> {
  return tauriInvoke<void>('pty_write', { sessionId, data });
}

export async function ptyResize(sessionId: string, cols: number, rows: number): Promise<void> {
  return tauriInvoke<void>('pty_resize', { sessionId, cols, rows });
}

export async function ptyKill(sessionId: string): Promise<void> {
  if (!isTauriEnvironment()) return;
  return tauriInvoke<void>('pty_kill', { sessionId });
}

export async function startLongProcess(rootPath: string, filePath: string): Promise<string> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    throw new Error('Los procesos persistentes en segundo plano requieren la app Desktop.');
  }
  return tauriInvoke<string>('start_long_process', { rootPath, filePath });
}

export async function stopLongProcess(): Promise<void> {
  if (!isTauriEnvironment()) return;
  return tauriInvoke<void>('stop_long_process');
}

export async function runJsSandbox(missionId: string, code: string): Promise<ExecutionResponse> {
  if (isTauriEnvironment()) {
    return tauriInvoke<ExecutionResponse>('run_js_sandbox', { missionId, code });
  }
  return runInBrowserPreview(code);
}

export async function runMissionTests(
  missionId: string,
  solutionFilename: string,
  code: string,
  harnessCode: string,
  browserFallback: (code: string) => MissionTestCase[]
): Promise<{ exec: ExecutionResponse; results: MissionTestCase[] }> {
  if (isTauriEnvironment()) {
    const exec = await tauriInvoke<ExecutionResponse>('run_mission_tests', {
      missionId,
      solutionFilename,
      code,
      harnessCode,
    });

    const marker = '__ZYNK_RESULTS__:';
    const lines = exec.stdout.split(/\r?\n/);
    const cleanLines: string[] = [];
    let parsedResults: MissionTestCase[] | null = null;

    for (const line of lines) {
      if (line.startsWith(marker)) {
        try {
          parsedResults = JSON.parse(line.slice(marker.length)) as MissionTestCase[];
        } catch {
          // ignore malformed line
        }
      } else {
        cleanLines.push(line);
      }
    }

    const cleanedExec: ExecutionResponse = {
      ...exec,
      stdout: cleanLines.join('\n').trim(),
    };

    if (parsedResults) {
      return { exec: cleanedExec, results: parsedResults };
    }
    return { exec: cleanedExec, results: browserFallback(code) };
  }

  const exec = await runInBrowserPreview(code);
  return { exec, results: browserFallback(code) };
}

export async function runInBrowserPreview(code: string): Promise<ExecutionResponse> {
  const started = performance.now();
  const logs: string[] = [];
  const errors: string[] = [];
  const mockConsole = {
    log: (...args: unknown[]) => logs.push(args.map(formatArg).join(' ')),
    warn: (...args: unknown[]) => logs.push(args.map(formatArg).join(' ')),
    error: (...args: unknown[]) => errors.push(args.map(formatArg).join(' ')),
  };

  try {
    const stripped = code
      .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
      .replace(/\bexport\s+(?=(async\s+)?function|const|let|class)/g, '')
      .replace(/\bexport\s+(?:type|interface)\s+[\s\S]*?\}\n?/g, '');
    const fn = new Function('console', `"use strict";\n${stripped}`);
    fn(mockConsole);
    return {
      ok: errors.length === 0,
      stdout: logs.join('\n'),
      stderr: errors.join('\n'),
      exitCode: errors.length === 0 ? 0 : 1,
      timedOut: false,
      durationMs: Math.round(performance.now() - started),
      runtimeUsed: 'browser-preview',
    };
  } catch (err) {
    return {
      ok: false,
      stdout: logs.join('\n'),
      stderr: err instanceof Error ? err.message : String(err),
      exitCode: 1,
      timedOut: false,
      durationMs: Math.round(performance.now() - started),
      runtimeUsed: 'browser-preview',
    };
  }
}

function formatArg(val: unknown): string {
  if (typeof val === 'string') return val;
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}
