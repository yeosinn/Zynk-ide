import type {
  GitSummary,
  MissionTestCase,
  WorkspaceExtensionsScan,
  WorkspaceTreeEntry,
} from '@zynkide/shared';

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

export async function getAppInfo(): Promise<AppInfo> {
  if (isTauriEnvironment()) return tauriInvoke<AppInfo>('get_app_info');
  return { version: '0.2.0-web', os: 'browser', runtime: 'web-preview' };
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
  if (!isTauriEnvironment()) return;
  return tauriInvoke<void>('db_save_setting', { key, value });
}

export async function dbSaveAuth(
  serverUrl: string,
  authToken: string | null,
  userJson: string | null
): Promise<void> {
  if (!isTauriEnvironment()) return;
  return tauriInvoke<void>('db_save_auth', { serverUrl, authToken, userJson });
}

export async function pickWorkspaceFolder(): Promise<string | null> {
  if (!isTauriEnvironment()) return null;
  return tauriInvoke<string | null>('pick_workspace_folder');
}

export async function listWorkspaceTree(rootPath: string): Promise<WorkspaceTreeEntry[]> {
  if (!isTauriEnvironment()) return [];
  return tauriInvoke<WorkspaceTreeEntry[]>('list_workspace_tree', { rootPath });
}

export async function readWorkspaceFile(rootPath: string, filePath: string): Promise<string> {
  return tauriInvoke<string>('read_workspace_file', { rootPath, filePath });
}

export async function writeWorkspaceFile(
  rootPath: string,
  filePath: string,
  content: string
): Promise<void> {
  return tauriInvoke<void>('write_workspace_file', { rootPath, filePath, content });
}

export async function createWorkspaceEntry(
  rootPath: string,
  name: string,
  isDir: boolean
): Promise<string> {
  return tauriInvoke<string>('create_workspace_entry', { rootPath, name, isDir });
}

export async function deleteWorkspaceEntry(rootPath: string, targetPath: string): Promise<void> {
  return tauriInvoke<void>('delete_workspace_entry', { rootPath, targetPath });
}

export async function createProjectFromTemplate(
  parentDir: string,
  projectName: string,
  templateId: string
): Promise<string> {
  return tauriInvoke<string>('create_project_from_template', {
    parentDir,
    projectName,
    templateId,
  });
}

export async function gitWorkspaceStatus(rootPath: string): Promise<GitSummary | null> {
  if (!isTauriEnvironment()) return null;
  return tauriInvoke<GitSummary>('git_workspace_status', { rootPath });
}

export async function gitInitAndCommit(rootPath: string, message: string): Promise<string> {
  return tauriInvoke<string>('git_init_and_commit', { rootPath, message });
}

export async function scanWorkspaceExtensions(
  rootPath: string
): Promise<WorkspaceExtensionsScan | null> {
  if (!isTauriEnvironment()) return null;
  return tauriInvoke<WorkspaceExtensionsScan>('scan_workspace_extensions', { rootPath });
}

export async function saveAiCheckpoint(
  rootPath: string,
  filePath: string,
  previousContent: string
): Promise<string | null> {
  if (!isTauriEnvironment()) return null;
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
  return tauriInvoke<ExecutionResponse>('run_workspace_file', { rootPath, filePath });
}

export async function runTerminalCommand(
  rootPath: string,
  commandLine: string
): Promise<ExecutionResponse> {
  return tauriInvoke<ExecutionResponse>('run_terminal_command', { rootPath, commandLine });
}

export async function startLongProcess(rootPath: string, filePath: string): Promise<string> {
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

async function runInBrowserPreview(code: string): Promise<ExecutionResponse> {
  const started = performance.now();
  const logs: string[] = [];
  const errors: string[] = [];
  const mockConsole = {
    log: (...args: unknown[]) => logs.push(args.map(formatArg).join(' ')),
    warn: (...args: unknown[]) => logs.push(args.map(formatArg).join(' ')),
    error: (...args: unknown[]) => errors.push(args.map(formatArg).join(' ')),
  };

  try {
    const executable = code.replace(/\bexport\s+(?=(async\s+)?function|const|let|class)/g, '');
    const fn = new Function('console', `"use strict";\n${executable}`);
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
