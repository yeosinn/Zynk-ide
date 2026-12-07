import type {
  CodeSnippetFile,
  GitBranchList,
  GitIdentity,
  GithubRepoSummary,
  GithubUserProfile,
  GitSummary,
  GlobalSkillEntry,
  HttpClientResponse,
  InstalledZynkExtension,
  LspServerProbe,
  LspSymbolInfo,
  McpServerSummary,
  McpToolInfo,
  MissionTestCase,
  RecentWorkspaceEntry,
  TimeMachineEntry,
  WorkspaceContextFile,
  WorkspaceExtensionsScan,
  WorkspaceSearchMatch,
  WorkspaceTreeEntry,
} from '@zynkide/shared';
import { importPublicGithubRepoForWeb } from './githubWeb';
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
  virtualRenameEntry,
  virtualScanExtensions,
  virtualSearchFiles,
  virtualSnippets,
  virtualWriteFile,
  webInstallExtensionPackage,
  webListInstalledExtensions,
  webListRecentWorkspaces,
  webListTimeMachineSnapshots,
  webReadTimeMachineSnapshot,
  webRecordRecentWorkspace,
  webRemoveRecentWorkspace,
  webSaveTimeMachineSnapshot,
  webUninstallExtensionPackage,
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
  return { version: '0.4.0-web', os: 'browser', runtime: 'web-preview' };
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
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) return virtualBuildTree(rootPath);
  return tauriInvoke<WorkspaceTreeEntry[]>('list_workspace_tree', { rootPath });
}

export async function readWorkspaceFile(rootPath: string, filePath: string): Promise<string> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return virtualReadFile(rootPath, toRelPath(rootPath, filePath));
  }
  return tauriInvoke<string>('read_workspace_file', { rootPath, filePath });
}

export async function writeWorkspaceFile(
  rootPath: string,
  filePath: string,
  content: string
): Promise<void> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    virtualWriteFile(rootPath, toRelPath(rootPath, filePath), content);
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
    return virtualCreateEntry(rootPath, name, isDir);
  }
  return tauriInvoke<string>('create_workspace_entry', { rootPath, name, isDir });
}

export async function deleteWorkspaceEntry(rootPath: string, targetPath: string): Promise<void> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    virtualDeleteEntry(rootPath, toRelPath(rootPath, targetPath));
    return;
  }
  return tauriInvoke<void>('delete_workspace_entry', { rootPath, targetPath });
}

export async function renameWorkspaceEntry(
  rootPath: string,
  oldPath: string,
  newRelPath: string
): Promise<string> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return virtualRenameEntry(rootPath, toRelPath(rootPath, oldPath), newRelPath);
  }
  return tauriInvoke<string>('rename_workspace_entry', { rootPath, oldPath, newRelPath });
}

export async function createProjectFromTemplate(
  parentDir: string,
  projectName: string,
  templateId: string
): Promise<string> {
  if (isVirtualWorkspace(parentDir) || !isTauriEnvironment()) {
    virtualCreateEntry(VIRTUAL_DEMO_ROOT, `${projectName}/src/index.mjs`, false);
    virtualWriteFile(
      VIRTUAL_DEMO_ROOT,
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
    return virtualSearchFiles(rootPath, query, caseSensitive);
  }
  return tauriInvoke<WorkspaceSearchMatch[]>('search_workspace_files', {
    rootPath,
    query,
    caseSensitive,
  });
}

export async function loadWorkspaceTsContext(rootPath: string): Promise<WorkspaceContextFile[]> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return virtualContextFiles(rootPath);
  }
  return tauriInvoke<WorkspaceContextFile[]>('load_workspace_ts_context', { rootPath });
}

export async function loadWorkspaceSnippets(rootPath: string): Promise<CodeSnippetFile[]> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return virtualSnippets(rootPath);
  }
  return tauriInvoke<CodeSnippetFile[]>('load_workspace_snippets', { rootPath });
}

// ---------- Git & GitHub ----------
export async function gitWorkspaceStatus(rootPath: string): Promise<GitSummary | null> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) return virtualGitSummary(rootPath);
  return tauriInvoke<GitSummary>('git_workspace_status', { rootPath });
}

export async function gitInitAndCommit(rootPath: string, message: string): Promise<string> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return 'En modo Web virtual los cambios se persisten automáticamente en almacenamiento local.';
  }
  return tauriInvoke<string>('git_init_and_commit', { rootPath, message });
}

export async function gitFileDiff(rootPath: string, relPath: string): Promise<[string, string]> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return virtualGitDiff(rootPath, relPath);
  }
  return tauriInvoke<[string, string]>('git_file_diff', { rootPath, relPath });
}

export async function gitCloneRepo(
  urlOrSlug: string,
  destParent: string | null,
  branch?: string,
  shallow = true,
  patToken?: string | null
): Promise<string> {
  if (!isTauriEnvironment()) {
    return importPublicGithubRepoForWeb(urlOrSlug, branch);
  }
  const targetParent = destParent || (await pickWorkspaceFolder());
  if (!targetParent) {
    throw new Error('Selecciona una carpeta destino para clonar');
  }
  return tauriInvoke<string>('git_clone_repo', {
    urlOrSlug,
    destParent: targetParent,
    branch: branch || null,
    shallow,
    patToken: patToken || null,
  });
}

export async function gitPullRepo(rootPath: string, patToken?: string | null): Promise<string> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    throw new Error('git pull requiere la app Desktop');
  }
  return tauriInvoke<string>('git_pull_repo', { rootPath, patToken: patToken || null });
}

export async function gitPushRepo(rootPath: string, patToken?: string | null): Promise<string> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    throw new Error('git push requiere la app Desktop');
  }
  return tauriInvoke<string>('git_push_repo', { rootPath, patToken: patToken || null });
}

export async function gitGetIdentity(): Promise<GitIdentity> {
  if (!isTauriEnvironment()) return { name: '', email: '' };
  return tauriInvoke<GitIdentity>('git_get_identity');
}

export async function gitSetIdentity(name: string, email: string): Promise<void> {
  if (!isTauriEnvironment()) return;
  return tauriInvoke<void>('git_set_identity', { name, email });
}

export async function githubVerifyPat(patToken: string): Promise<GithubUserProfile> {
  if (isTauriEnvironment()) {
    return tauriInvoke<GithubUserProfile>('github_verify_pat', { patToken });
  }
  const res = await fetch('https://api.github.com/user', {
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${patToken}` },
  });
  if (!res.ok) throw new Error('Token GitHub inválido');
  const raw = (await res.json()) as { login: string; name?: string; avatar_url: string };
  return { login: raw.login, name: raw.name, avatarUrl: raw.avatar_url };
}

export async function githubListUserRepos(patToken: string): Promise<GithubRepoSummary[]> {
  if (isTauriEnvironment()) {
    return tauriInvoke<GithubRepoSummary[]>('github_list_user_repos', { patToken });
  }
  const res = await fetch('https://api.github.com/user/repos?sort=updated&per_page=25', {
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${patToken}` },
  });
  if (!res.ok) return [];
  const raw = (await res.json()) as {
    full_name: string;
    clone_url: string;
    private: boolean;
    default_branch?: string;
    updated_at?: string;
  }[];
  return raw.map((r) => ({
    fullName: r.full_name,
    cloneUrl: r.clone_url,
    private: r.private,
    defaultBranch: r.default_branch || 'main',
    updatedAt: r.updated_at || '',
  }));
}

export async function gitListBranches(rootPath: string): Promise<GitBranchList> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return { current: 'main', branches: ['main'] };
  }
  return tauriInvoke<GitBranchList>('git_list_branches', { rootPath });
}

export async function gitCheckoutBranch(
  rootPath: string,
  branchName: string,
  createNew: boolean
): Promise<string> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    throw new Error('Cambiar rama requiere la app Desktop');
  }
  return tauriInvoke<string>('git_checkout_branch', { rootPath, branchName, createNew });
}

export async function gitStageFile(
  rootPath: string,
  relPath: string,
  stage: boolean
): Promise<void> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) return;
  return tauriInvoke<void>('git_stage_file', { rootPath, relPath, stage });
}

// ---------- Extensions & Antigravity ----------
export async function scanWorkspaceExtensions(
  rootPath: string
): Promise<WorkspaceExtensionsScan | null> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) return virtualScanExtensions(rootPath);
  return tauriInvoke<WorkspaceExtensionsScan>('scan_workspace_extensions', { rootPath });
}

export async function extListInstalled(
  workspaceRoot: string | null
): Promise<InstalledZynkExtension[]> {
  if (!isTauriEnvironment()) return webListInstalledExtensions();
  return tauriInvoke<InstalledZynkExtension[]>('ext_list_installed', { workspaceRoot });
}

export async function extInstallPackage(
  slug: string,
  files: Record<string, string>
): Promise<InstalledZynkExtension> {
  if (!isTauriEnvironment()) return webInstallExtensionPackage(slug, files);
  return tauriInvoke<InstalledZynkExtension>('ext_install_package', { slug, files });
}

export async function extUninstallPackage(slug: string): Promise<void> {
  if (!isTauriEnvironment()) {
    webUninstallExtensionPackage(slug);
    return;
  }
  return tauriInvoke<void>('ext_uninstall_package', { slug });
}

export async function extCreateScaffold(params: {
  extId: string;
  name: string;
  author: string;
  description: string;
  templateKind: 'plugin-js' | 'skill-mcp' | 'theme-snippets';
}): Promise<string> {
  if (!isTauriEnvironment()) {
    const cleanId = params.extId.trim().toLowerCase();
    const manifest = {
      id: cleanId,
      name: params.name,
      version: '1.0.0',
      author: params.author || 'community',
      description: params.description,
      category:
        params.templateKind === 'skill-mcp'
          ? 'skills'
          : params.templateKind === 'theme-snippets'
            ? 'themes'
            : 'commands',
      permissions: ['editor:read', 'editor:write', 'commands:register', 'toast'],
      ...(params.templateKind === 'plugin-js' ? { main: './index.js' } : {}),
      ...(params.templateKind === 'skill-mcp' ? { contributes: { skills: ['./SKILL.md'] } } : {}),
      ...(params.templateKind === 'theme-snippets'
        ? { contributes: { snippets: ['./snippets.code-snippets'] } }
        : {}),
    };
    const files: Record<string, string> = {
      'zynk-extension.json': JSON.stringify(manifest, null, 2),
    };
    if (params.templateKind === 'plugin-js') {
      files['index.js'] = `export function activate(zynk) {\n  zynk.commands.register({\n    id: '${cleanId}.run',\n    title: '${params.name}: Ejecutar acción',\n    run: () => {\n      zynk.ui.showToast('success', 'Hola desde ${params.name}');\n    }\n  });\n}`;
    } else if (params.templateKind === 'skill-mcp') {
      files['SKILL.md'] = `---\nname: ${cleanId}\ndescription: ${params.description}\n---\n# ${params.name}\n\n- Aplica buenas prácticas de ingeniería limpia.\n`;
    } else {
      files['snippets.code-snippets'] = JSON.stringify(
        {
          'Custom Snippet': {
            scope: 'typescript,javascript',
            prefix: 'zext',
            body: ["console.log('Zynk Extension:', $1);"],
            description: params.description,
          },
        },
        null,
        2
      );
    }
    const ext = webInstallExtensionPackage(cleanId, files);
    return ext.installDir;
  }
  return tauriInvoke<string>('ext_create_scaffold', params);
}

export async function extScanGlobalAntigravity(): Promise<GlobalSkillEntry[]> {
  if (!isTauriEnvironment()) return [];
  return tauriInvoke<GlobalSkillEntry[]>('ext_scan_global_antigravity');
}

// ---------- MCP ----------
export async function mcpListServers(rootPath: string): Promise<McpServerSummary[]> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) return virtualMcpServers(rootPath);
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

// ---------- Time Machine & LSP & HTTP Client ----------
export async function tmSaveSnapshot(
  rootPath: string,
  filePath: string,
  content: string,
  reason: string
): Promise<void> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    webSaveTimeMachineSnapshot(rootPath, filePath, content, reason);
    return;
  }
  return tauriInvoke<void>('tm_save_snapshot', { rootPath, filePath, content, reason });
}

export async function tmListSnapshots(
  rootPath: string,
  filePath: string
): Promise<TimeMachineEntry[]> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return webListTimeMachineSnapshots(rootPath, filePath);
  }
  return tauriInvoke<TimeMachineEntry[]>('tm_list_snapshots', { rootPath, filePath });
}

export async function tmReadSnapshot(
  rootPath: string,
  filePath: string,
  snapshotId: string
): Promise<string> {
  if (isVirtualWorkspace(rootPath) || !isTauriEnvironment()) {
    return webReadTimeMachineSnapshot(rootPath, filePath, snapshotId);
  }
  return tauriInvoke<string>('tm_read_snapshot', { rootPath, filePath, snapshotId });
}

export async function lspDetectServers(): Promise<LspServerProbe[]> {
  if (!isTauriEnvironment()) return [];
  return tauriInvoke<LspServerProbe[]>('lsp_detect_servers');
}

export async function lspDocumentSymbols(
  command: string,
  rootPath: string,
  filePath: string,
  languageId: string,
  content: string
): Promise<LspSymbolInfo[]> {
  if (!isTauriEnvironment()) return [];
  return tauriInvoke<LspSymbolInfo[]>('lsp_document_symbols', {
    command,
    rootPath,
    filePath,
    languageId,
    content,
  });
}

export async function httpSendRequest(
  method: string,
  url: string,
  headersJson: string,
  body: string
): Promise<HttpClientResponse> {
  if (isTauriEnvironment()) {
    return tauriInvoke<HttpClientResponse>('http_send_request', {
      method,
      url,
      headersJson,
      body,
    });
  }
  const started = performance.now();
  const headers = headersJson.trim() ? (JSON.parse(headersJson) as Record<string, string>) : {};
  const res = await fetch(url, {
    method,
    headers,
    body: method !== 'GET' && method !== 'HEAD' && body.trim() ? body : undefined,
  });
  const text = await res.text();
  const headersLines: string[] = [];
  res.headers.forEach((v, k) => headersLines.push(`${k}: ${v}`));
  return {
    status: res.status,
    durationMs: Math.round(performance.now() - started),
    headersRaw: headersLines.join('\n'),
    body: text,
  };
}

// ---------- Execution & Checkpoints ----------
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
    const code = virtualReadFile(rootPath, toRelPath(rootPath, filePath));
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
      stdout: `[web-shell] Usa la pestaña Shell Web (help, ls, cat, node) o instala la app Desktop para ejecutar comandos nativos.`,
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
