import { create } from 'zustand';
import type {
  AchievementItem,
  AiTutorConfig,
  ConsoleEntry,
  CodeSnippetFile,
  ExtensionEditorAction,
  ExtensionLogEntry,
  ExtensionStatusBadge,
  FriendRecord,
  FriendSolution,
  GitAheadBehind,
  GitBranchList,
  GitCommitEntry,
  GitCommitFileChange,
  GitIdentity,
  GithubRepoSummary,
  GithubUserProfile,
  GitSummary,
  GlobalSkillEntry,
  IdeSettings,
  InstalledZynkExtension,
  LanguageCode,
  LspServerProbe,
  MarketplaceExtensionRecord,
  McpServerSummary,
  MissionTestCase,
  PresenceUser,
  RecentWorkspaceEntry,
  ServerUser,
  SharedSnippetDetail,
  SharedSnippetSummary,
  SshProfile,
  ToolchainProbe,
  WorkspaceExtensionsScan,
  WorkspaceProblemItem,
  WorkspaceSearchMatch,
  WorkspaceTreeEntry,
} from '@zynkide/shared';
import { INITIAL_MISSIONS, INITIAL_TRACKS, findNextMission, type ExtendedMission } from './curriculum';
import {
  BUILTIN_THEMES,
  applyThemeCss,
  parseVsCodeThemeJson,
  type ZynkThemeDefinition,
} from './themes';
import {
  refreshWorkspaceLiveImports,
  registerMonacoTheme,
  registerWorkspaceSnippets,
  syncWorkspaceContextToMonaco,
  type ParsedSnippetDef,
} from './monacoSetup';
import { detectDefaultLanguage } from './i18n';
import { diagnoseError, type ErrorDiagnosis } from './errorDoctor';
import {
  getActiveMonacoSelection,
  insertAtActiveMonacoCursor,
  replaceActiveMonacoSelection,
} from '../components/ZynkMonacoEditor';
import {
  parseProjectAiChatStore,
  sanitizeAiConfig,
  serializeProjectAiChatStore,
  type AiChatMessage,
  type AiUsageInfo,
  type ProjectAiChatStore,
} from './aiEngine';
import {
  computeRemainingTabs,
  hashStorageKey,
  normalizeSessionForTree,
  type BulkTabCloseMode,
  type WorkspaceSessionSnapshot,
} from './tabHelpers';
import { activateZynkExtensions, type ExtensionRegisteredCommand } from './extensionHost';
import { VIRTUAL_DEMO_ROOT } from './virtualWorkspace';
import { importVsixPackage } from './vsixImporter';
import {
  createProjectFromTemplate,
  createWorkspaceEntry,
  dbDeleteSshProfile,
  dbListRecentWorkspaces,
  dbListSshProfiles,
  dbLoadSnapshot,
  dbRecordRecentWorkspace,
  dbRemoveRecentWorkspace,
  dbSaveAuth,
  dbSaveMissionNote,
  dbSaveMissionProgress,
  dbSaveSetting,
  dbSaveSshProfile,
  deleteWorkspaceEntry,
  detectToolchains,
  extCreateScaffold,
  extInstallPackage,
  extListInstalled,
  extScanGlobalAntigravity,
  extUninstallPackage,
  getAppInfo,
  getWindowsContextMenuStatus,
  gitAheadBehind,
  gitCheckoutBranch,
  gitCloneRepo,
  gitCommitDiff,
  gitCommitFileDiff,
  gitCommitFiles,
  gitCommitHistory,
  gitDiscardFile,
  gitFetchRepo,
  gitFileDiff,
  gitGetIdentity,
  githubCreateRepo,
  githubListUserRepos,
  githubVerifyPat,
  gitInitAndCommit,
  gitInitRecommended,
  gitListBranches,
  gitPullRepo,
  gitPushRepo,
  gitSetIdentity,
  gitStageFile,
  gitStashAction,
  gitWorkspaceStatus,
  isTauriEnvironment,
  listWorkspaceTree,
  loadWebSetting,
  loadWorkspaceSnippets,
  loadWorkspaceTsContext,
  lspDetectServers,
  mcpListServers,
  moveWorkspaceEntry,
  pickWorkspaceFolder,
  previewStartServer,
  readWorkspaceFile,
  renameWorkspaceEntry,
  runJsSandbox,
  runMissionTests,
  runTerminalCommand,
  runWorkspaceFile,
  saveAiCheckpoint,
  scanWorkspaceExtensions,
  searchWorkspaceFiles,
  setWindowsContextMenu,
  sshCreateEntry,
  sshDeleteEntry,
  sshDisconnectSession,
  sshListDir,
  sshReadFile,
  sshRenameEntry,
  sshTestConnection,
  sshWriteFile,
  startLongProcess,
  stopLongProcess,
  takeLaunchTarget,
  tmSaveSnapshot,
  writeWorkspaceFile,
  type AppInfo,
  type LaunchTarget,
  type WindowsContextMenuStatus,
} from './bridge';
import {
  acceptFriendRequest,
  connectPresenceSocket,
  createSnippet,
  deleteMarketplaceExtension,
  downloadMarketplaceExtension,
  fetchAchievements,
  fetchFriends,
  fetchFriendSolutions,
  fetchMarketplaceExtensions,
  fetchMe,
  fetchSnippetBySlug,
  fetchSnippetFeed,
  loginAccount,
  publishMarketplaceExtension,
  registerAccount,
  removeFriend,
  sendFriendRequest,
  syncProgress,
} from './apiClient';

export type ActiveView = 'editor' | 'extensions' | 'learn' | 'social' | 'landing';
export type IdeSidebarTab = 'explorer' | 'search' | 'git';
export type LearnSubView = 'overview' | 'studio';
export type RightPanelTab = 'flow' | 'hints' | 'notes' | 'friends';
export type ConsoleTab = 'output' | 'problems' | 'tests' | 'terminal';

function hashWorkspaceKey(raw: string): string {
  return hashStorageKey('ai_chat', raw);
}

function hashWorkspaceSessionKey(raw: string): string {
  return hashStorageKey('ws_session', raw);
}

export interface ToastItem {
  id: string;
  tone: 'info' | 'success' | 'error';
  message: string;
}

export interface PendingAiPatch {
  action: 'modify' | 'create' | 'delete' | 'move';
  filename: string;
  moveToFilename?: string;
  original: string;
  modified: string;
  warning?: string;
}

const DEFAULT_SERVER_URL =
  import.meta.env.VITE_API_URL || 'https://apide.zynkapp.es';

const DEFAULT_AI_CONFIG: AiTutorConfig = {
  provider: 'none',
  baseUrl: 'http://localhost:11434',
  model: 'qwen2.5-coder:7b',
  apiKey: '',
};

let reloadExtensionsQueue: Promise<void> = Promise.resolve();
let liveImportsTimer: ReturnType<typeof setTimeout> | null = null;
let sessionSaveTimer: ReturnType<typeof setTimeout> | null = null;
let isRestoringWorkspaceSession = false;

export const DEFAULT_IDE_SETTINGS: IdeSettings = {
  autoSave: 'afterDelay',
  autoSaveDelayMs: 800,
  fontSize: 13.5,
  fontFamily: '"JetBrains Mono", "Cascadia Code", "Fira Code", ui-monospace, monospace',
  tabSize: 2,
  wordWrap: 'off',
  minimap: false,
  lineNumbers: 'on',
  formatOnSave: false,
  smoothScrolling: true,
  cursorBlinking: 'smooth',
  bracketPairColorization: true,
  terminalFontSize: 12.5,
  terminalCursorStyle: 'block',
  terminalShell: 'auto',
  defaultFileOpenTarget: 'active',
  keepTabsOpen: true,
  trimTrailingWhitespace: true,
  insertFinalNewline: false,
  confirmDelete: true,
};

export interface AiUsageStats {
  totalRequests: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalTokens: number;
  todayDate: string;
  todayRequests: number;
  todayTokens: number;
  lastProvider?: AiTutorConfig['provider'];
  lastModel?: string;
  lastDurationMs?: number;
  rateLimitRemainingRequests?: string;
  rateLimitRemainingTokens?: string;
}

const getTodayIso = () => new Date().toISOString().slice(0, 10);

export const DEFAULT_AI_USAGE_STATS: AiUsageStats = {
  totalRequests: 0,
  totalPromptTokens: 0,
  totalCompletionTokens: 0,
  totalTokens: 0,
  todayDate: getTodayIso(),
  todayRequests: 0,
  todayTokens: 0,
};

function parseAiUsageStats(raw: string | null | undefined): AiUsageStats {
  if (!raw) return { ...DEFAULT_AI_USAGE_STATS, todayDate: getTodayIso() };
  try {
    const parsed = JSON.parse(raw) as Partial<AiUsageStats>;
    const today = getTodayIso();
    const sameDay = parsed.todayDate === today;
    return {
      totalRequests: Number(parsed.totalRequests) || 0,
      totalPromptTokens: Number(parsed.totalPromptTokens) || 0,
      totalCompletionTokens: Number(parsed.totalCompletionTokens) || 0,
      totalTokens: Number(parsed.totalTokens) || 0,
      todayDate: today,
      todayRequests: sameDay ? Number(parsed.todayRequests) || 0 : 0,
      todayTokens: sameDay ? Number(parsed.todayTokens) || 0 : 0,
      lastProvider: parsed.lastProvider,
      lastModel: parsed.lastModel,
      lastDurationMs: parsed.lastDurationMs,
      rateLimitRemainingRequests: parsed.rateLimitRemainingRequests,
      rateLimitRemainingTokens: parsed.rateLimitRemainingTokens,
    };
  } catch {
    return { ...DEFAULT_AI_USAGE_STATS, todayDate: getTodayIso() };
  }
}

export interface WorkspaceScriptEntry {
  name: string;
  command: string;
  source: 'npm' | 'cargo' | 'cmake' | 'gradle';
}

function collectWorkspaceScripts(
  tree: WorkspaceTreeEntry[],
  pkgContent?: string | null
): WorkspaceScriptEntry[] {
  const scripts: WorkspaceScriptEntry[] = [];
  if (pkgContent) {
    try {
      const pkg = JSON.parse(pkgContent) as { scripts?: Record<string, string> };
      for (const key of Object.keys(pkg.scripts ?? {})) {
        scripts.push({ name: key, command: `npm run ${key}`, source: 'npm' });
      }
    } catch {
      // ignore invalid package.json
    }
  }
  const hasRootFile = (names: string[]) =>
    tree.some((e) => !e.isDir && names.includes(e.name.toLowerCase()));

  if (hasRootFile(['cargo.toml'])) {
    scripts.push(
      { name: 'cargo check', command: 'cargo check', source: 'cargo' },
      { name: 'cargo run', command: 'cargo run', source: 'cargo' },
      { name: 'cargo test', command: 'cargo test', source: 'cargo' }
    );
  }
  if (hasRootFile(['cmakelists.txt'])) {
    scripts.push(
      { name: 'cmake configure', command: 'cmake -S . -B build', source: 'cmake' },
      { name: 'cmake build', command: 'cmake --build build', source: 'cmake' },
      { name: 'ctest', command: 'ctest --test-dir build --output-on-failure', source: 'cmake' }
    );
  }
  if (hasRootFile(['build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts'])) {
    const hasBat = hasRootFile(['gradlew.bat']);
    const hasSh = hasRootFile(['gradlew']);
    const isWin = typeof navigator !== 'undefined' && /Win/i.test(navigator.userAgent);
    const runner = isWin && hasBat ? '.\\gradlew.bat' : hasSh ? './gradlew' : 'gradle';
    scripts.push(
      { name: 'assembleDebug', command: `${runner} assembleDebug`, source: 'gradle' },
      { name: 'installDebug', command: `${runner} installDebug`, source: 'gradle' },
      { name: 'adb devices', command: 'adb devices', source: 'gradle' }
    );
  }
  return scripts;
}

export function makeSshUri(profileId: string, remotePath: string): string {
  return `ssh://${profileId}::${remotePath}`;
}

export function parseSshUri(uri: string): { profileId: string; remotePath: string } | null {
  if (!uri.startsWith('ssh://')) return null;
  const body = uri.slice('ssh://'.length);
  const sep = body.indexOf('::');
  if (sep <= 0) return null;
  return {
    profileId: body.slice(0, sep),
    remotePath: body.slice(sep + 2),
  };
}

let presenceHandle: ReturnType<typeof connectPresenceSocket> | null = null;

function buildInitialFiles(drafts: Record<string, string> = {}): Record<string, Record<string, string>> {
  const map: Record<string, Record<string, string>> = {};
  for (const m of INITIAL_MISSIONS) {
    map[m.id] = {};
    for (const f of m.files) {
      map[m.id][f.name] = !f.readOnly && drafts[m.id] ? drafts[m.id] : f.content;
    }
  }
  return map;
}

interface ZynkStore {
  view: ActiveView;
  language: LanguageCode;
  runtimeBooted: boolean;
  workspaceLoading: boolean;
  workspaceLoadingLabel: string;
  themeId: string;
  themes: ZynkThemeDefinition[];
  // App & OS integration
  appInfo: AppInfo | null;
  winContextMenuStatus: WindowsContextMenuStatus | null;
  settingsOpen: boolean;
  settingsSection: 'files' | 'editor' | 'terminal' | 'github' | 'ai' | 'appearance';

  // Editor & IDE customization telemetry
  iconStyle: 'colored' | 'mono';
  pureCodeMode: boolean;
  ideSettings: IdeSettings;
  aiPanelWidth: number;
  sidebarWidth: number;
  sshSplitPercent: number;
  editorSplitPercent: number;
  livePreviewWidth: number;
  terminalHeight: number;
  cursorPosition: { line: number; column: number };
  diagnostics: { errors: number; warnings: number };
  monacoProblems: WorkspaceProblemItem[];
  extensionProblems: WorkspaceProblemItem[];
  workspaceProblems: WorkspaceProblemItem[];

  // Progress & Academy
  xp: number;
  currentStreak: number;
  activeMissionId: string;
  openTabs: string[];
  activeTab: string;
  filesByMission: Record<string, Record<string, string>>;
  completedMissionIds: string[];
  testResultsByMission: Record<string, MissionTestCase[]>;
  unlockedHintsByMission: Record<string, number>;
  notesByMission: Record<string, string>;

  // Real Local & Virtual IDE
  ideSidebarTab: IdeSidebarTab;
  learnSubView: LearnSubView;
  workspaceRoot: string | null;
  recentWorkspaces: RecentWorkspaceEntry[];
  workspaceTree: WorkspaceTreeEntry[];
  workspaceOpenFiles: string[];
  workspaceActiveFile: string | null;
  workspacePreviewFile: string | null;
  workspaceSplitFile: string | null;
  workspaceSplitOpenFiles: string[];
  focusedEditorGroup: 'left' | 'right';
  workspaceFileContents: Record<string, string>;
  workspaceSavedContents: Record<string, string>;
  workspaceScripts: WorkspaceScriptEntry[];
  pendingRevealLocation: { filePath: string; line: number; column: number } | null;
  searchQuery: string;
  searchCaseSensitive: boolean;
  searchResults: WorkspaceSearchMatch[];
  gitSummary: GitSummary | null;
  gitBranches: GitBranchList | null;
  gitAheadBehind: GitAheadBehind | null;
  gitCommits: GitCommitEntry[];
  commitFilesByHash: Record<string, GitCommitFileChange[]>;
  gitDiffPreview: { filePath: string; targetAbsPath?: string; original: string; current: string } | null;
  gitIdentity: GitIdentity;
  githubPat: string | null;
  githubUser: GithubUserProfile | null;
  githubRepos: GithubRepoSummary[];
  processRunning: boolean;
  editorRightOpen: boolean;
  lastAiRollback: {
    kind?: 'write' | 'delete-created' | 'restore-deleted' | 'move-back';
    filePath: string;
    fromPath?: string;
    previousContent: string;
  } | null;
  lastAiRollbacks: {
    kind?: 'write' | 'delete-created' | 'restore-deleted' | 'move-back';
    filePath: string;
    fromPath?: string;
    previousContent: string;
  }[];
  pendingAiPatches: PendingAiPatch[];
  activeAiPatchIdx: number;
  aiDiffOpenInEditor: boolean;
  aiDiffSideBySide: boolean;
  persistedSettings: Record<string, string>;
  quickOpenOpen: boolean;
  gitCloneOpen: boolean;
  timeMachineOpen: boolean;
  livePreviewOpen: boolean;
  livePreviewUrl: string;
  livePreviewMode: 'auto' | 'url';
  detectedDevUrl: string | null;
  livePreviewEntryFile: string | null;
  livePreviewServerUrl: string | null;
  workspaceCollabRoomId: string | null;
  extensionOutputModal: { title: string; content: string } | null;

  // Remote SSH Explorer
  sshProfiles: SshProfile[];
  activeSshProfileId: string | null;
  sshConnected: boolean;
  sshConnecting: boolean;
  sshWorkspaceMode: boolean;
  sshCurrentFolder: string;
  sshTree: WorkspaceTreeEntry[];
  sshChildCache: Record<string, WorkspaceTreeEntry[]>;
  sshError: string | null;
  sshTerminalTrigger: number;

  // Auto-Updater
  updateAvailable: { version: string; body?: string } | null;
  updateDownloading: boolean;
  updateCheckedOnce: boolean;

  // Extensions, Marketplace, Skills & MCP
  workspaceExtensions: WorkspaceExtensionsScan | null;
  activeSkillNames: string[];
  globalAntigravitySkills: GlobalSkillEntry[];
  installedExtensions: InstalledZynkExtension[];
  disabledExtensionIds: string[];
  extensionCommands: ExtensionRegisteredCommand[];
  extensionStatusBadges: ExtensionStatusBadge[];
  extensionEditorActions: ExtensionEditorAction[];
  extensionLogs: ExtensionLogEntry[];
  marketplaceExtensions: MarketplaceExtensionRecord[];
  marketplaceQuery: string;
  marketplaceCategory: string;
  busyExtensionSlugs: string[];
  lspServers: LspServerProbe[];
  toolchains: ToolchainProbe[];
  mcpServers: McpServerSummary[];
  loadedSnippetsCount: number;
  loadedSnippetsList: ParsedSnippetDef[];
  lastErrorDiagnosis: ErrorDiagnosis | null;
  aiRepairRequest: { id: number; prompt: string; errorSnippet?: string } | null;

  // Social & Cloud
  serverUrl: string;
  authToken: string | null;
  currentUser: ServerUser | null;
  friends: FriendRecord[];
  presenceUsers: PresenceUser[];
  achievements: AchievementItem[];
  snippetFeed: SharedSnippetSummary[];
  previewSnippet: SharedSnippetDetail | null;
  friendSolutions: Record<string, FriendSolution[]>;
  collabRoomId: string | null;

  // AI Config & Usage
  aiConfig: AiTutorConfig;
  aiUsageStats: AiUsageStats;

  // Shared UI & Console
  consoleOpen: boolean;
  consoleExpanded: boolean;
  consoleTab: ConsoleTab;
  consoleEntries: ConsoleEntry[];
  isRunning: boolean;
  zenMode: boolean;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  rightTab: RightPanelTab;
  commandPaletteOpen: boolean;
  toasts: ToastItem[];

  initRuntime: () => Promise<void>;
  setView: (view: ActiveView) => void;
  setLanguage: (lang: LanguageCode) => void;
  enterIdeFromLanding: () => void;
  toggleWindowsContextMenu: (enabled: boolean) => Promise<void>;
  setThemeById: (id: string) => void;
  setExtensionOutputModal: (modal: { title: string; content: string } | null) => void;
  checkForAppUpdates: (silent?: boolean) => Promise<void>;
  installAppUpdate: () => Promise<void>;
  saveGitIdentity: (name: string, email: string) => Promise<void>;
  connectGithubPat: (token: string) => Promise<void>;
  disconnectGithubPat: () => Promise<void>;
  renameWorkspaceItem: (oldPath: string, newRelPath: string) => Promise<void>;
  moveWorkspaceItem: (fromPath: string, targetDirPath: string) => Promise<void>;
  setIconStyle: (style: 'colored' | 'mono') => void;
  setPureCodeMode: (enabled: boolean) => void;
  updateIdeSettings: (patch: Partial<IdeSettings>) => void;
  setAiPanelWidth: (width: number) => void;
  setSidebarWidth: (width: number) => void;
  setSshSplitPercent: (pct: number) => void;
  setEditorSplitPercent: (pct: number) => void;
  setLivePreviewWidth: (width: number) => void;
  setTerminalHeight: (height: number) => void;
  setFocusedEditorGroup: (group: 'left' | 'right') => void;
  swapEditorGroups: () => void;
  pinWorkspaceTab: (filePath: string) => void;
  reorderWorkspaceTab: (fromIdx: number, toIdx: number) => void;
  moveTabToGroup: (filePath: string, group: 'left' | 'right') => Promise<void>;
  closeSplitTab: (filePath: string) => void;
  cycleTheme: () => void;
  importVsCodeTheme: (rawJson: string) => void;
  getActiveTheme: () => ZynkThemeDefinition;
  setCursorPosition: (line: number, column: number) => void;
  setDiagnostics: (errors: number, warnings: number) => void;
  setWorkspaceProblems: (items: WorkspaceProblemItem[]) => void;
  jumpToProblem: (problem: WorkspaceProblemItem) => Promise<void>;
  setSettingsOpen: (
    open: boolean,
    section?: 'files' | 'editor' | 'terminal' | 'github' | 'ai' | 'appearance'
  ) => void;
  setQuickOpenOpen: (open: boolean) => void;
  setGitCloneOpen: (open: boolean) => void;
  setTimeMachineOpen: (open: boolean) => void;
  setLivePreviewOpen: (open: boolean) => void;
  setLivePreviewUrl: (url: string) => void;
  setLivePreviewMode: (mode: 'auto' | 'url') => void;
  openDevPreview: () => Promise<void>;
  setWorkspaceCollabRoomId: (roomId: string | null) => void;
  saveAiConfig: (cfg: AiTutorConfig) => Promise<void>;
  saveServerUrl: (url: string) => Promise<void>;

  // Academy
  openMission: (missionId: string) => void;
  setActiveTab: (tabName: string) => void;
  closeTab: (tabName: string) => void;
  openAllMissionTabs: () => void;
  updateActiveMissionFile: (content: string) => void;
  saveMissionNote: (content: string) => void;
  applyGeneratedFlowCode: () => void;
  runCurrentMissionCode: () => Promise<void>;
  runCurrentMissionTests: () => Promise<void>;
  advanceToNextMission: () => void;
  getActiveMission: () => ExtendedMission;

  // Workspace IDE
  setIdeSidebarTab: (tab: IdeSidebarTab) => void;
  setLearnSubView: (sub: LearnSubView) => void;
  openLocalFolder: (explicitPath?: string, focusFilePath?: string | null) => Promise<void>;
  handleLaunchTarget: (target: LaunchTarget) => Promise<void>;
  openDemoWorkspace: () => Promise<void>;
  closeWorkspace: () => void;
  removeRecentWorkspace: (path: string) => Promise<void>;
  createTemplateProject: (name: string, templateId: string) => Promise<void>;
  refreshWorkspaceTree: () => Promise<void>;
  openWorkspaceFile: (
    filePath: string,
    opts?: { target?: 'active' | 'left' | 'right'; pin?: boolean }
  ) => Promise<void>;
  createWorkspaceItem: (name: string, isDir: boolean) => Promise<void>;
  deleteWorkspaceItem: (targetPath: string) => Promise<void>;
  closeWorkspaceTab: (filePath: string) => void;
  closeTabsBulk: (targetPath: string, mode: BulkTabCloseMode, group?: 'left' | 'right') => void;
  setWorkspaceActiveFile: (filePath: string) => void;
  setWorkspaceSplitFile: (filePath: string | null) => void;
  openInSplit: (filePath: string) => Promise<void>;
  openLivePreviewForFile: (filePath?: string | null) => Promise<void>;
  restoreTimeMachineVersion: (snapshotContent: string) => Promise<void>;
  clearPendingRevealLocation: () => void;
  runWorkspaceSearch: (query: string, caseSensitive?: boolean) => Promise<void>;
  replaceWorkspaceSearch: (params: {
    query: string;
    replacement: string;
    caseSensitive?: boolean;
    useRegex?: boolean;
    relPath?: string;
  }) => Promise<void>;
  openSearchMatch: (match: WorkspaceSearchMatch) => Promise<void>;
  openGitDiff: (relPath: string) => Promise<void>;
  openGitCommitDiff: (hash: string) => Promise<void>;
  loadGitCommitFiles: (hash: string) => Promise<GitCommitFileChange[]>;
  openCommitFileDiff: (hash: string, relPath: string) => Promise<void>;
  initGitRecommended: (opts?: { createGitignore?: boolean; initialCommit?: boolean }) => Promise<void>;
  closeGitDiff: () => void;
  cloneGithubRepo: (urlOrSlug: string, branch?: string, shallow?: boolean) => Promise<void>;
  pullWorkspaceGit: () => Promise<void>;
  pushWorkspaceGit: () => Promise<void>;
  fetchWorkspaceGit: () => Promise<void>;
  checkoutGitBranch: (branchName: string, createNew: boolean) => Promise<void>;
  runGitStash: (action: 'push' | 'pop') => Promise<void>;
  stageWorkspaceFile: (relPath: string, stage: boolean) => Promise<void>;
  discardWorkspaceFile: (relPath: string) => Promise<void>;
  createAndPublishGithubRepo: (name: string, description: string, isPrivate: boolean) => Promise<void>;
  updateWorkspaceFileContent: (content: string, targetPath?: string) => void;
  saveFileByPath: (filePath: string, silent?: boolean) => Promise<void>;
  saveAllDirtyFiles: (silent?: boolean) => Promise<void>;
  saveCurrentWorkspaceFile: () => Promise<void>;
  runCurrentWorkspaceFile: () => Promise<void>;
  execTerminalCommand: (cmd: string) => Promise<void>;
  toggleLongRunningProcess: () => Promise<void>;
  appendConsoleLog: (level: ConsoleEntry['level'], text: string) => void;
  analyzeErrorForDoctor: (rawError?: string) => void;
  dismissErrorDoctor: () => void;
  applyErrorDoctorFix: () => Promise<void>;
  triggerAiErrorRepair: (errorText?: string) => void;
  clearAiRepairRequest: () => void;
  commitWorkspaceGit: (message: string) => Promise<void>;
  toggleEditorRightPanel: () => void;
  applyAiPatchToWorkspace: (newCode: string, targetFilePath?: string) => Promise<void>;
  applyMultiAiPatchesToWorkspace: (
    patches: {
      action?: 'modify' | 'create' | 'delete' | 'move';
      filePath: string;
      moveToPath?: string;
      content?: string;
    }[]
  ) => Promise<void>;
  rollbackLastAiPatch: () => Promise<void>;
  setPendingAiPatches: (patches: PendingAiPatch[], openInEditor?: boolean) => void;
  removePendingAiPatch: (idx: number) => void;
  setActiveAiPatchIdx: (idx: number) => void;
  setAiDiffOpenInEditor: (open: boolean) => void;
  setAiDiffSideBySide: (sideBySide: boolean) => void;
  acceptPendingAiPatches: () => Promise<void>;
  rejectPendingAiPatches: () => void;
  loadProjectAiChatStore: (workspaceKey: string) => ProjectAiChatStore;
  saveProjectAiChatStore: (workspaceKey: string, chatStore: ProjectAiChatStore) => void;
  loadProjectAiChat: (workspaceKey: string) => AiChatMessage[];
  saveProjectAiChat: (workspaceKey: string, messages: AiChatMessage[]) => void;
  recordAiUsage: (usage: AiUsageInfo) => void;
  resetAiUsageStats: () => void;
  toggleSkillActive: (skillName: string) => void;

  // Extensions Engine & Marketplace
  reloadExtensions: (workspaceSnippetsOverride?: CodeSnippetFile[]) => Promise<void>;
  refreshMarketplace: (query?: string, category?: string) => Promise<void>;
  installMarketplaceExt: (slug: string) => Promise<void>;
  uninstallInstalledExt: (slug: string) => Promise<void>;
  toggleExtensionEnabled: (extId: string) => Promise<void>;
  createAndOpenExtension: (params: {
    extId: string;
    name: string;
    description: string;
    templateKind: 'plugin-js' | 'skill-mcp' | 'theme-snippets' | 'cmake-cpp' | 'android-gradle';
  }) => Promise<void>;
  publishInstalledExt: (ext: InstalledZynkExtension) => Promise<void>;
  removeMarketplaceExt: (slug: string) => Promise<void>;
  installVsixFile: (file: File) => Promise<void>;
  probeLspServers: () => Promise<void>;

  // Remote SSH Explorer
  saveSshProfile: (profile: SshProfile) => Promise<void>;
  deleteSshProfile: (id: string) => Promise<void>;
  connectSshProfile: (profileId: string, overrideFolder?: string) => Promise<void>;
  connectSshAsWorkspace: (profileId: string, overrideFolder?: string) => Promise<void>;
  disconnectSsh: () => void;
  setSshFolder: (folderPath: string) => Promise<void>;
  refreshSshTree: () => Promise<void>;
  expandSshDir: (dirPath: string) => Promise<void>;
  createSshItem: (fullPath: string, isDir: boolean) => Promise<void>;
  renameSshItem: (oldPath: string, newPath: string) => Promise<void>;
  deleteSshItem: (targetPath: string, isDir: boolean) => Promise<void>;
  openSshTerminalPty: () => void;

  // Social & Collab
  loginSocial: (login: string, password: string) => Promise<void>;
  registerSocial: (username: string, email: string, password: string) => Promise<void>;
  logoutSocial: () => Promise<void>;
  syncCloudProgress: () => Promise<void>;
  refreshSocialData: () => Promise<void>;
  sendFriendReq: (query: string) => Promise<void>;
  acceptFriendReq: (friendshipId: string) => Promise<void>;
  removeFriendReq: (friendshipId: string) => Promise<void>;
  shareMissionSnapshot: () => Promise<string | null>;
  openSnippetBySlug: (slug: string) => Promise<void>;
  closeSnippetPreview: () => void;
  loadFriendSolutions: (missionId: string) => Promise<void>;
  setCollabRoomId: (roomId: string | null) => void;

  // Panels
  toggleConsole: () => void;
  toggleConsoleExpanded: () => void;
  setConsoleTab: (tab: ConsoleTab) => void;
  clearConsole: () => void;
  toggleZenMode: () => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: (tab?: RightPanelTab) => void;
  setRightTab: (tab: RightPanelTab) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  unlockNextHint: () => void;
  pushToast: (tone: ToastItem['tone'], message: string) => void;
  dismissToast: (id: string) => void;
}

const initialMission = INITIAL_MISSIONS[0];
applyThemeCss(BUILTIN_THEMES[0]);

const INITIAL_VIEW: ActiveView =
  typeof window !== 'undefined' &&
  !isTauriEnvironment() &&
  !window.localStorage.getItem('zynk_entered_ide')
    ? 'landing'
    : 'editor';

export const useZynkStore = create<ZynkStore>((set, get) => ({
  view: INITIAL_VIEW,
  language: detectDefaultLanguage(),
  runtimeBooted: false,
  workspaceLoading: false,
  workspaceLoadingLabel: '',
  ideSidebarTab: 'explorer',
  learnSubView: 'overview',
  themeId: 'zynk-obsidian',
  themes: BUILTIN_THEMES,
  appInfo: null,
  settingsOpen: false,
  settingsSection: 'files',

  iconStyle: 'colored',
  pureCodeMode: false,
  ideSettings: DEFAULT_IDE_SETTINGS,
  aiPanelWidth: 320,
  sidebarWidth: 260,
  sshSplitPercent: 36,
  editorSplitPercent: 50,
  livePreviewWidth: 420,
  terminalHeight: 208,
  cursorPosition: { line: 1, column: 1 },
  diagnostics: { errors: 0, warnings: 0 },
  monacoProblems: [],
  extensionProblems: [],
  workspaceProblems: [],

  xp: 0,
  currentStreak: 0,
  activeMissionId: initialMission.id,
  openTabs: initialMission.files.map((f) => f.name),
  activeTab: initialMission.files[0].name,
  filesByMission: buildInitialFiles(),
  completedMissionIds: [],
  testResultsByMission: {},
  unlockedHintsByMission: {},
  notesByMission: {},

  winContextMenuStatus: null,
  workspaceRoot: null,
  recentWorkspaces: [],
  workspaceTree: [],
  workspaceOpenFiles: [],
  workspaceActiveFile: null,
  workspacePreviewFile: null,
  workspaceSplitFile: null,
  workspaceSplitOpenFiles: [],
  focusedEditorGroup: 'left',
  workspaceFileContents: {},
  workspaceSavedContents: {},
  workspaceScripts: [],
  pendingRevealLocation: null,
  searchQuery: '',
  searchCaseSensitive: false,
  searchResults: [],
  gitSummary: null,
  gitBranches: null,
  gitAheadBehind: null,
  gitCommits: [],
  commitFilesByHash: {},
  gitDiffPreview: null,
  gitIdentity: { name: '', email: '' },
  githubPat: null,
  githubUser: null,
  githubRepos: [],
  processRunning: false,
  editorRightOpen: true,
  lastAiRollback: null,
  lastAiRollbacks: [],
  pendingAiPatches: [],
  activeAiPatchIdx: 0,
  aiDiffOpenInEditor: false,
  aiDiffSideBySide: true,
  persistedSettings: {},
  quickOpenOpen: false,
  gitCloneOpen: false,
  timeMachineOpen: false,
  livePreviewOpen: false,
  livePreviewUrl: 'http://localhost:4100',
  livePreviewMode: 'auto',
  detectedDevUrl: null,
  livePreviewEntryFile: null,
  livePreviewServerUrl: null,
  workspaceCollabRoomId: null,
  extensionOutputModal: null,
  sshProfiles: [],
  activeSshProfileId: null,
  sshConnected: false,
  sshConnecting: false,
  sshWorkspaceMode: false,
  sshCurrentFolder: '~',
  sshTree: [],
  sshChildCache: {},
  sshError: null,
  sshTerminalTrigger: 0,
  updateAvailable: null,
  updateDownloading: false,
  updateCheckedOnce: false,

  workspaceExtensions: null,
  activeSkillNames: [],
  globalAntigravitySkills: [],
  installedExtensions: [],
  disabledExtensionIds: [],
  extensionCommands: [],
  extensionStatusBadges: [],
  extensionEditorActions: [],
  extensionLogs: [],
  marketplaceExtensions: [],
  marketplaceQuery: '',
  marketplaceCategory: 'all',
  busyExtensionSlugs: [],
  lspServers: [],
  toolchains: [],
  mcpServers: [],
  loadedSnippetsCount: 0,
  loadedSnippetsList: [],
  lastErrorDiagnosis: null,
  aiRepairRequest: null,

  serverUrl: DEFAULT_SERVER_URL,
  authToken: null,
  currentUser: null,
  friends: [],
  presenceUsers: [],
  achievements: [],
  snippetFeed: [],
  previewSnippet: null,
  friendSolutions: {},
  collabRoomId: null,

  aiConfig: DEFAULT_AI_CONFIG,
  aiUsageStats: DEFAULT_AI_USAGE_STATS,

  consoleOpen: false,
  consoleExpanded: false,
  consoleTab: 'output',
  consoleEntries: [
    {
      id: 'welcome',
      level: 'system',
      text: 'ZynkIDE listo · Monaco IntelliSense activo · Ctrl+Enter ejecutar · Ctrl+K comandos.',
      timestamp: new Date().toLocaleTimeString(),
    },
  ],
  isRunning: false,
  zenMode: false,
  leftPanelOpen: true,
  rightPanelOpen: true,
  rightTab: 'flow',
  commandPaletteOpen: false,
  toasts: [],

  initRuntime: async () => {
    try {
      const [info, snap, recent, globalSkills, lsp, tc, gitIdentity, sshList] = await Promise.all([
        getAppInfo(),
        dbLoadSnapshot(),
        dbListRecentWorkspaces().catch(() => []),
        extScanGlobalAntigravity().catch(() => []),
        lspDetectServers().catch(() => []),
        detectToolchains().catch(() => []),
        gitGetIdentity().catch(() => ({ name: '', email: '' })),
        dbListSshProfiles().catch(() => []),
      ]);

      if (snap) {
        const savedThemeId = snap.settings.theme_id || 'zynk-obsidian';
        const foundTheme =
          get().themes.find((t) => t.id === savedThemeId) ?? BUILTIN_THEMES[0];
        applyThemeCss(foundTheme);

        let aiCfg = DEFAULT_AI_CONFIG;
        if (snap.settings.ai_config) {
          try {
            aiCfg = sanitizeAiConfig({ ...DEFAULT_AI_CONFIG, ...JSON.parse(snap.settings.ai_config) });
          } catch {
            // ignore
          }
        }

        let disabledExts: string[] = [];
        if (snap.settings.disabled_exts) {
          try {
            disabledExts = JSON.parse(snap.settings.disabled_exts) as string[];
          } catch {
            // ignore
          }
        }

        let parsedUser: ServerUser | null = null;
        if (snap.userJson) {
          try {
            parsedUser = JSON.parse(snap.userJson) as ServerUser;
          } catch {
            // ignore
          }
        }

        let ghUser: GithubUserProfile | null = null;
        if (snap.settings.github_user_json) {
          try {
            ghUser = JSON.parse(snap.settings.github_user_json) as GithubUserProfile;
          } catch {
            // ignore
          }
        }
        const ghPat = snap.settings.github_pat || null;

        let parsedIdeSettings = DEFAULT_IDE_SETTINGS;
        if (snap.settings.ide_settings) {
          try {
            parsedIdeSettings = { ...DEFAULT_IDE_SETTINGS, ...JSON.parse(snap.settings.ide_settings) };
          } catch {
            // ignore
          }
        }

        const savedLang = snap.settings.ide_language as LanguageCode | undefined;
        const nextLang: LanguageCode =
          savedLang && ['es', 'en', 'fr', 'pt', 'de'].includes(savedLang)
            ? savedLang
            : detectDefaultLanguage();

        set({
          appInfo: info,
          language: nextLang,
          recentWorkspaces: recent,
          sshProfiles: sshList,
          globalAntigravitySkills: globalSkills,
          lspServers: lsp,
          toolchains: tc,
          gitIdentity,
          githubPat: ghPat,
          githubUser: ghUser,
          themeId: foundTheme.id,
          iconStyle: snap.settings.icon_style === 'mono' ? 'mono' : 'colored',
          pureCodeMode: snap.settings.pure_code_mode === 'true',
          ideSettings: parsedIdeSettings,
          editorRightOpen: snap.settings.ai_panel_open !== 'false',
          disabledExtensionIds: disabledExts,
          xp: snap.xp,
          currentStreak: snap.currentStreak,
          completedMissionIds: snap.completedMissionIds,
          filesByMission: buildInitialFiles(snap.missionDrafts),
          notesByMission: snap.missionNotes,
          serverUrl: DEFAULT_SERVER_URL,
          authToken: snap.authToken,
          currentUser: parsedUser,
          aiConfig: aiCfg,
          aiUsageStats: parseAiUsageStats(snap.settings.ai_usage_stats),
          persistedSettings: snap.settings,
        });

        if (snap.authToken) {
          void get().refreshSocialData();
        }
        if (ghPat) {
          void githubListUserRepos(ghPat)
            .then((repos) => set({ githubRepos: repos }))
            .catch(() => {});
        }
      } else {
        const savedWebTheme = loadWebSetting('theme_id');
        const webTheme = savedWebTheme
          ? get().themes.find((t) => t.id === savedWebTheme) ?? BUILTIN_THEMES[0]
          : BUILTIN_THEMES[0];
        applyThemeCss(webTheme);

        let webAi = DEFAULT_AI_CONFIG;
        const savedWebAi = loadWebSetting('ai_config');
        if (savedWebAi) {
          try {
            webAi = sanitizeAiConfig({ ...DEFAULT_AI_CONFIG, ...JSON.parse(savedWebAi) });
          } catch {
            // ignore
          }
        }

        let webDisabled: string[] = [];
        const savedDisabled = loadWebSetting('disabled_exts');
        if (savedDisabled) {
          try {
            webDisabled = JSON.parse(savedDisabled) as string[];
          } catch {
            // ignore
          }
        }

        let webGhUser: GithubUserProfile | null = null;
        const savedGhUser = loadWebSetting('github_user_json');
        if (savedGhUser) {
          try {
            webGhUser = JSON.parse(savedGhUser) as GithubUserProfile;
          } catch {
            // ignore
          }
        }
        const webGhPat = loadWebSetting('github_pat');
        let webIdeSettings = DEFAULT_IDE_SETTINGS;
        const savedIde = loadWebSetting('ide_settings');
        if (savedIde) {
          try {
            webIdeSettings = { ...DEFAULT_IDE_SETTINGS, ...JSON.parse(savedIde) };
          } catch {
            // ignore
          }
        }

        const savedWebLang = loadWebSetting('ide_language') as LanguageCode | null;
        const nextWebLang: LanguageCode =
          savedWebLang && ['es', 'en', 'fr', 'pt', 'de'].includes(savedWebLang)
            ? savedWebLang
            : detectDefaultLanguage();

        set({
          appInfo: info,
          language: nextWebLang,
          recentWorkspaces: recent,
          sshProfiles: sshList,
          globalAntigravitySkills: globalSkills,
          lspServers: lsp,
          toolchains: tc,
          gitIdentity,
          githubPat: webGhPat,
          githubUser: webGhUser,
          themeId: webTheme.id,
          iconStyle: loadWebSetting('icon_style') === 'mono' ? 'mono' : 'colored',
          pureCodeMode: loadWebSetting('pure_code_mode') === 'true',
          ideSettings: webIdeSettings,
          editorRightOpen: loadWebSetting('ai_panel_open') !== 'false',
          disabledExtensionIds: webDisabled,
          serverUrl: DEFAULT_SERVER_URL,
          aiConfig: webAi,
          aiUsageStats: parseAiUsageStats(loadWebSetting('ai_usage_stats')),
        });

        if (webGhPat) {
          void githubListUserRepos(webGhPat)
            .then((repos) => set({ githubRepos: repos }))
            .catch(() => {});
        }
      }

      const launchTarget = isTauriEnvironment()
        ? await takeLaunchTarget().catch(() => null)
        : null;
      const lastRoot =
        (get().persistedSettings.last_workspace_root || loadWebSetting('last_workspace_root') || '').trim();
      if (launchTarget?.workspaceRoot) {
        try {
          await get().openLocalFolder(launchTarget.workspaceRoot, launchTarget.filePath);
        } catch {
          // ignore invalid CLI target
        }
      } else if (
        lastRoot &&
        get().view === 'editor' &&
        (isTauriEnvironment() || lastRoot.startsWith('virtual://'))
      ) {
        try {
          await get().openLocalFolder(lastRoot);
        } catch {
          void dbSaveSetting('last_workspace_root', '');
        }
      }

      await get().reloadExtensions();
      void get().refreshMarketplace();
      if (isTauriEnvironment()) {
        void get().checkForAppUpdates(true);
        void getWindowsContextMenuStatus()
          .then(async (status) => {
            set({ winContextMenuStatus: status });
            const userPref = get().persistedSettings.win_context_menu;
            const label = get().language === 'en' ? 'Open with ZynkIDE' : 'Abrir con ZynkIDE';
            const needsSync =
              status.supported &&
              !status.isDebugBuild &&
              userPref !== 'false' &&
              (!status.enabled ||
                Boolean(
                  status.currentExe &&
                    status.registeredExe?.toLowerCase() !== status.currentExe.toLowerCase()
                ));
            if (needsSync) {
              const updated = await setWindowsContextMenu(true, label);
              set({ winContextMenuStatus: updated });
            }
          })
          .catch(() => {});
      }
    } finally {
      set({ runtimeBooted: true });
    }
  },

  setLanguage: (lang) => {
    set({ language: lang });
    void dbSaveSetting('ide_language', lang);
  },

  enterIdeFromLanding: () => {
    try {
      window.localStorage.setItem('zynk_entered_ide', '1');
    } catch {
      // ignore
    }
    set({ view: 'editor' });
  },

  toggleWindowsContextMenu: async (enabled) => {
    if (!isTauriEnvironment()) return;
    const label = get().language === 'en' ? 'Open with ZynkIDE' : 'Abrir con ZynkIDE';
    try {
      const status = await setWindowsContextMenu(enabled, label);
      await dbSaveSetting('win_context_menu', enabled ? 'true' : 'false');
      set((s) => ({
        winContextMenuStatus: status,
        persistedSettings: {
          ...s.persistedSettings,
          win_context_menu: enabled ? 'true' : 'false',
        },
      }));
      get().pushToast(
        'success',
        enabled
          ? 'Añadido "Abrir con ZynkIDE" al menú contextual de Windows'
          : 'Eliminado "Abrir con ZynkIDE" del menú contextual de Windows'
      );
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  handleLaunchTarget: async (target) => {
    if (!target?.workspaceRoot) return;
    const curRoot = get().workspaceRoot;
    const sameRoot =
      curRoot &&
      curRoot.replace(/\\/g, '/').toLowerCase() ===
        target.workspaceRoot.replace(/\\/g, '/').toLowerCase();
    if (sameRoot && target.filePath) {
      set({ view: 'editor' });
      await get().openWorkspaceFile(target.filePath, { target: 'left', pin: true });
      return;
    }
    await get().openLocalFolder(target.workspaceRoot, target.filePath);
  },

  setExtensionOutputModal: (modal) => set({ extensionOutputModal: modal }),

  checkForAppUpdates: async (silent = false) => {
    if (!isTauriEnvironment()) {
      if (!silent) get().pushToast('info', 'La versión Web siempre está actualizada.');
      return;
    }
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const update = await check();
      if (update) {
        set({
          updateAvailable: { version: update.version, body: update.body ?? undefined },
          updateCheckedOnce: true,
        });
        if (!silent) {
          get().pushToast('info', `Nueva versión v${update.version} disponible`);
        }
      } else {
        set({ updateAvailable: null, updateCheckedOnce: true });
        if (!silent) {
          get().pushToast('success', 'ZynkIDE está en la última versión');
        }
      }
    } catch (err) {
      if (!silent) {
        const msg = err instanceof Error ? err.message : String(err);
        get().pushToast(
          'error',
          `Error buscando actualización: ${msg.slice(0, 140)}`
        );
      }
    }
  },

  installAppUpdate: async () => {
    if (!isTauriEnvironment()) return;
    set({ updateDownloading: true });
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const { relaunch } = await import('@tauri-apps/plugin-process');
      const update = await check();
      if (!update) {
        set({ updateDownloading: false, updateAvailable: null });
        return;
      }
      await update.downloadAndInstall();
      await relaunch();
    } catch (err) {
      set({ updateDownloading: false });
      get().pushToast('error', err instanceof Error ? err.message : String(err));
    }
  },

  saveGitIdentity: async (name, email) => {
    await gitSetIdentity(name, email);
    set({ gitIdentity: { name: name.trim(), email: email.trim() } });
    get().pushToast('success', 'Identidad Git global guardada');
  },

  connectGithubPat: async (token) => {
    const profile = await githubVerifyPat(token);
    const repos = await githubListUserRepos(token).catch(() => []);
    set({ githubPat: token.trim(), githubUser: profile, githubRepos: repos });
    await dbSaveSetting('github_pat', token.trim());
    await dbSaveSetting('github_user_json', JSON.stringify(profile));
    get().pushToast('success', `GitHub conectado: @${profile.login}`);
  },

  disconnectGithubPat: async () => {
    set({ githubPat: null, githubUser: null, githubRepos: [] });
    await dbSaveSetting('github_pat', '');
    await dbSaveSetting('github_user_json', '');
    get().pushToast('info', 'Cuenta de GitHub desconectada');
  },

  setView: (view) => {
    set({ view });
    if (presenceHandle) {
      const m = get().getActiveMission();
      const inStudio = view === 'learn' && get().learnSubView === 'studio';
      presenceHandle.sendPresence(
        inStudio ? 'in_mission' : view === 'editor' ? 'coding' : 'online',
        inStudio ? m.id : undefined,
        inStudio ? m.title : undefined
      );
    }
  },

  setThemeById: (id) => {
    const found = get().themes.find((t) => t.id === id);
    if (!found) return;
    registerMonacoTheme(found);
    applyThemeCss(found);
    set({ themeId: found.id });
    void dbSaveSetting('theme_id', found.id);
  },

  setIconStyle: (style) => {
    set({ iconStyle: style });
    void dbSaveSetting('icon_style', style);
  },

  setPureCodeMode: (enabled) => {
    set({
      pureCodeMode: enabled,
      editorRightOpen: !enabled,
    });
    void dbSaveSetting('pure_code_mode', String(enabled));
    void dbSaveSetting('ai_panel_open', String(!enabled));
    get().pushToast('info', enabled ? 'Modo Puro Código (sin IA) activado' : 'Asistente IA reactivado');
  },

  updateIdeSettings: (patch) => {
    const next = { ...get().ideSettings, ...patch };
    set({ ideSettings: next });
    void dbSaveSetting('ide_settings', JSON.stringify(next));
  },

  setAiPanelWidth: (width) => {
    set({ aiPanelWidth: Math.min(580, Math.max(250, width)) });
  },

  setSidebarWidth: (width) => {
    set({ sidebarWidth: Math.min(480, Math.max(180, width)) });
  },

  setSshSplitPercent: (pct) => {
    set({ sshSplitPercent: Math.min(75, Math.max(18, pct)) });
  },

  setEditorSplitPercent: (pct) => {
    set({ editorSplitPercent: Math.min(80, Math.max(20, pct)) });
  },

  setLivePreviewWidth: (width) => {
    set({ livePreviewWidth: Math.min(760, Math.max(280, width)) });
  },

  setTerminalHeight: (height) => {
    set({ terminalHeight: Math.min(540, Math.max(120, height)) });
  },

  setFocusedEditorGroup: (group) => set({ focusedEditorGroup: group }),

  swapEditorGroups: () =>
    set((s) => {
      if (!s.workspaceActiveFile && !s.workspaceSplitFile) return s;
      return {
        workspaceActiveFile: s.workspaceSplitFile,
        workspaceSplitFile: s.workspaceActiveFile,
        focusedEditorGroup: s.focusedEditorGroup === 'left' ? 'right' : 'left',
      };
    }),

  pinWorkspaceTab: (filePath) =>
    set((s) => (s.workspacePreviewFile === filePath ? { workspacePreviewFile: null } : s)),

  reorderWorkspaceTab: (fromIdx, toIdx) =>
    set((s) => {
      if (
        fromIdx === toIdx ||
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= s.workspaceOpenFiles.length ||
        toIdx >= s.workspaceOpenFiles.length
      ) {
        return s;
      }
      const next = [...s.workspaceOpenFiles];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { workspaceOpenFiles: next };
    }),

  moveTabToGroup: async (filePath, group) => {
    if (group === 'right') {
      set((s) => ({
        workspaceOpenFiles: s.workspaceOpenFiles.filter((f) => f !== filePath),
        workspaceActiveFile:
          s.workspaceActiveFile === filePath
            ? (s.workspaceOpenFiles.filter((f) => f !== filePath)[0] ?? s.workspaceSplitFile)
            : s.workspaceActiveFile,
        workspaceSplitOpenFiles: s.workspaceSplitOpenFiles.includes(filePath)
          ? s.workspaceSplitOpenFiles
          : [...s.workspaceSplitOpenFiles, filePath],
        workspaceSplitFile: filePath,
        focusedEditorGroup: 'right',
      }));
    } else {
      set((s) => ({
        workspaceSplitOpenFiles: s.workspaceSplitOpenFiles.filter((f) => f !== filePath),
        workspaceSplitFile:
          s.workspaceSplitFile === filePath
            ? (s.workspaceSplitOpenFiles.filter((f) => f !== filePath)[0] ?? null)
            : s.workspaceSplitFile,
        workspaceOpenFiles: s.workspaceOpenFiles.includes(filePath)
          ? s.workspaceOpenFiles
          : [...s.workspaceOpenFiles, filePath],
        workspaceActiveFile: filePath,
        focusedEditorGroup: 'left',
      }));
    }
  },

  closeSplitTab: (filePath) =>
    set((s) => {
      const next = s.workspaceSplitOpenFiles.filter((f) => f !== filePath);
      const nextActive =
        s.workspaceSplitFile === filePath ? (next[next.length - 1] ?? null) : s.workspaceSplitFile;
      return {
        workspaceSplitOpenFiles: next,
        workspaceSplitFile: nextActive,
        ...(nextActive === null ? { focusedEditorGroup: 'left' } : {}),
      };
    }),

  cycleTheme: () => {
    const { themes, themeId, setThemeById, pushToast } = get();
    const idx = themes.findIndex((t) => t.id === themeId);
    const next = themes[(idx + 1) % themes.length];
    setThemeById(next.id);
    pushToast('info', `Tema: ${next.name}`);
  },

  importVsCodeTheme: (rawJson) => {
    try {
      const custom = parseVsCodeThemeJson(rawJson);
      registerMonacoTheme(custom);
      applyThemeCss(custom);
      set((s) => ({
        themes: [...s.themes.filter((t) => t.id !== custom.id), custom],
        themeId: custom.id,
      }));
      get().pushToast('success', `Tema JSON importado: ${custom.name}`);
    } catch {
      get().pushToast('error', 'JSON de tema inválido');
    }
  },

  getActiveTheme: () => {
    const { themes, themeId } = get();
    return themes.find((t) => t.id === themeId) ?? BUILTIN_THEMES[0];
  },

  setCursorPosition: (line, column) => set({ cursorPosition: { line, column } }),
  setDiagnostics: (errors, warnings) => set({ diagnostics: { errors, warnings } }),
  setWorkspaceProblems: (items) =>
    set((s) => {
      const merged = [...items, ...s.extensionProblems];
      return {
        monacoProblems: items,
        workspaceProblems: merged,
        diagnostics: {
          errors: merged.filter((i) => i.severity === 'error').length,
          warnings: merged.filter((i) => i.severity === 'warning').length,
        },
      };
    }),
  jumpToProblem: async (problem) => {
    await get().openWorkspaceFile(problem.filePath);
    set({
      gitDiffPreview: null,
      pendingRevealLocation: {
        filePath: problem.filePath,
        line: problem.line,
        column: problem.column,
      },
    });
  },
  setSettingsOpen: (open, section) =>
    set((s) => ({
      settingsOpen: open,
      settingsSection: section ?? (open ? s.settingsSection : s.settingsSection),
    })),
  setQuickOpenOpen: (open) => set({ quickOpenOpen: open }),
  setGitCloneOpen: (open) => set({ gitCloneOpen: open }),
  setTimeMachineOpen: (open) => set({ timeMachineOpen: open }),
  setLivePreviewOpen: (open) => set({ livePreviewOpen: open }),
  setLivePreviewUrl: (url) => set({ livePreviewUrl: url }),
  setLivePreviewMode: (mode) => set({ livePreviewMode: mode }),
  openDevPreview: async () => {
    const s = get();
    const devScript =
      s.workspaceScripts.find((sc) => sc.name === 'dev') ??
      s.workspaceScripts.find((sc) => sc.name === 'start') ??
      s.workspaceScripts.find((sc) => sc.name === 'preview');
    const url = s.detectedDevUrl || 'http://localhost:5173';
    set({
      livePreviewMode: 'url',
      livePreviewUrl: url,
      livePreviewOpen: true,
    });
    if (!s.processRunning && devScript && s.workspaceRoot && !s.workspaceRoot.startsWith('virtual://')) {
      if (isTauriEnvironment()) {
        void s.execTerminalCommand(devScript.command);
      }
    }
  },
  setWorkspaceCollabRoomId: (roomId) => set({ workspaceCollabRoomId: roomId }),

  saveAiConfig: async (cfg) => {
    const clean = sanitizeAiConfig(cfg);
    set({ aiConfig: clean });
    await dbSaveSetting('ai_config', JSON.stringify(clean));
    get().pushToast('success', 'Configuración de IA guardada');
  },

  saveServerUrl: async (url) => {
    const clean = url.trim() || DEFAULT_SERVER_URL;
    const { authToken, currentUser } = get();
    set({ serverUrl: clean });
    await dbSaveAuth(clean, authToken, currentUser ? JSON.stringify(currentUser) : null);
    get().pushToast('success', 'URL del servidor actualizada');
  },

  openMission: (missionId) => {
    const mission = INITIAL_MISSIONS.find((m) => m.id === missionId);
    if (!mission) return;
    set({
      view: 'learn',
      learnSubView: 'studio',
      activeMissionId: mission.id,
      openTabs: mission.files.map((f) => f.name),
      activeTab: mission.files[0].name,
      collabRoomId: null,
    });
    if (presenceHandle) {
      presenceHandle.sendPresence('in_mission', mission.id, mission.title);
    }
  },

  advanceToNextMission: () => {
    const s = get();
    const next = findNextMission(s.activeMissionId, s.completedMissionIds);
    if (next) {
      s.openMission(next.id);
    } else {
      set({ view: 'learn', learnSubView: 'overview' });
      s.pushToast('success', '¡Has completado todas las misiones disponibles!');
    }
  },

  setActiveTab: (tabName) => set({ activeTab: tabName }),

  closeTab: (tabName) =>
    set((state) => {
      if (state.openTabs.length <= 1) return state;
      const nextTabs = state.openTabs.filter((t) => t !== tabName);
      const nextActive =
        state.activeTab === tabName ? nextTabs[nextTabs.length - 1] : state.activeTab;
      return { openTabs: nextTabs, activeTab: nextActive };
    }),

  openAllMissionTabs: () =>
    set((state) => {
      const mission = INITIAL_MISSIONS.find((m) => m.id === state.activeMissionId);
      if (!mission) return state;
      return { openTabs: mission.files.map((f) => f.name) };
    }),

  updateActiveMissionFile: (content) =>
    set((state) => {
      const mId = state.activeMissionId;
      const tab = state.activeTab;
      const mission = state.getActiveMission();
      if (tab === mission.solutionFilename) {
        void dbSaveMissionProgress(
          mId,
          mission.trackId,
          state.completedMissionIds.includes(mId),
          content
        );
      }
      return {
        filesByMission: {
          ...state.filesByMission,
          [mId]: {
            ...(state.filesByMission[mId] || {}),
            [tab]: content,
          },
        },
      };
    }),

  saveMissionNote: (content) => {
    const mId = get().activeMissionId;
    set((s) => ({ notesByMission: { ...s.notesByMission, [mId]: content } }));
    void dbSaveMissionNote(mId, content);
  },

  applyGeneratedFlowCode: () => {
    const m = get().getActiveMission();
    if (!m.generatedFlowCode) return;
    set((s) => ({
      activeTab: m.solutionFilename,
      filesByMission: {
        ...s.filesByMission,
        [m.id]: {
          ...(s.filesByMission[m.id] || {}),
          [m.solutionFilename]: m.generatedFlowCode!,
        },
      },
    }));
    get().pushToast('info', 'Código generado desde el flujo visual');
  },

  runCurrentMissionCode: async () => {
    const state = get();
    const mission = state.getActiveMission();
    const missionFiles = state.filesByMission[mission.id] ?? {};
    const code = missionFiles[mission.solutionFilename] ?? mission.files[0].content;
    const now = new Date().toLocaleTimeString();

    const appendQuickLog = (level: ConsoleEntry['level'], text: string) =>
      set((s) => ({
        isRunning: false,
        consoleOpen: true,
        consoleTab: 'output',
        consoleEntries: [
          ...s.consoleEntries,
          { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, level, text, timestamp: now },
        ].slice(-120),
      }));

    if (/\.(html?|css)$/i.test(mission.solutionFilename)) {
      appendQuickLog(
        'pass',
        `Vista previa ${mission.solutionFilename} actualizada en Studio (pulsa Test para validar criterios).`
      );
      return;
    }

    if (/\.py$/i.test(mission.solutionFilename)) {
      const pyReady = state.toolchains.find((t) => t.id === 'python')?.available ?? false;
      appendQuickLog(
        pyReady ? 'stdout' : 'system',
        pyReady
          ? `Código Python listo (${code.split(/\r?\n/).length} líneas). Pulsa "Test" para validar.`
          : 'Python no detectado en PATH: usa "Test" para validar la lógica o instala Python para ejecución nativa.'
      );
      return;
    }

    if (/\.sql$/i.test(mission.solutionFilename)) {
      appendQuickLog(
        'pass',
        'Consulta SQL lista. Pulsa "Test" para verificar cláusulas, JOIN y columnas.'
      );
      return;
    }

    set({ isRunning: true, consoleOpen: true, consoleTab: 'output' });

    try {
      const res = await runJsSandbox(mission.id, code);
      const entries: ConsoleEntry[] = [
        {
          id: `${Date.now()}-cmd`,
          level: 'system',
          text: `$ ${res.runtimeUsed} ${mission.solutionFilename} (${res.durationMs}ms)`,
          timestamp: now,
        },
      ];
      if (res.stdout.trim()) {
        entries.push({ id: `${Date.now()}-out`, level: 'stdout', text: res.stdout.trim(), timestamp: now });
      }
      if (res.stderr.trim()) {
        entries.push({ id: `${Date.now()}-err`, level: 'stderr', text: res.stderr.trim(), timestamp: now });
      }
      set((s) => ({ isRunning: false, consoleEntries: [...s.consoleEntries, ...entries].slice(-120) }));
    } catch (err) {
      const errEntry: ConsoleEntry = {
        id: `${Date.now()}-err`,
        level: 'stderr',
        text: String(err),
        timestamp: now,
      };
      set((s) => ({
        isRunning: false,
        consoleEntries: [...s.consoleEntries, errEntry].slice(-120),
      }));
    }
  },

  runCurrentMissionTests: async () => {
    const state = get();
    const mission = state.getActiveMission();
    const missionFiles = state.filesByMission[mission.id] ?? {};
    const code = missionFiles[mission.solutionFilename] ?? mission.files[0].content;

    set({ isRunning: true, consoleOpen: true, consoleTab: 'tests' });
    const now = new Date().toLocaleTimeString();

    try {
      const { exec, results } = await runMissionTests(
        mission.id,
        mission.solutionFilename,
        code,
        mission.testHarness,
        mission.evaluateFallback,
        missionFiles
      );

      const allPassed = results.length > 0 && results.every((r) => r.passed);
      const entries: ConsoleEntry[] = [
        {
          id: `${Date.now()}-cmd`,
          level: 'system',
          text: `$ ${exec.runtimeUsed} test ${mission.solutionFilename} (${exec.durationMs}ms)`,
          timestamp: now,
        },
      ];
      if (exec.stdout) {
        entries.push({ id: `${Date.now()}-out`, level: 'stdout', text: exec.stdout, timestamp: now });
      }
      if (exec.stderr) {
        entries.push({ id: `${Date.now()}-err`, level: 'stderr', text: exec.stderr, timestamp: now });
      }
      const passedCount = results.filter((r) => r.passed).length;
      const summaryEntry: ConsoleEntry = {
        id: `${Date.now()}-sum`,
        level: allPassed ? 'pass' : 'fail',
        text: allPassed
          ? `PASS · ${passedCount}/${results.length} tests superados`
          : `FAIL · ${passedCount}/${results.length} tests superados`,
        timestamp: now,
      };
      entries.push(summaryEntry);

      const dbRes = await dbSaveMissionProgress(mission.id, mission.trackId, allPassed, code);

      set((s) => {
        const completed =
          allPassed && !s.completedMissionIds.includes(mission.id)
            ? [...s.completedMissionIds, mission.id]
            : s.completedMissionIds;

        return {
          isRunning: false,
          completedMissionIds: completed,
          xp: dbRes ? dbRes[0] : allPassed && !s.completedMissionIds.includes(mission.id) ? s.xp + 100 : s.xp,
          currentStreak: dbRes ? dbRes[1] : s.currentStreak,
          testResultsByMission: { ...s.testResultsByMission, [mission.id]: results },
          consoleEntries: [...s.consoleEntries, ...entries].slice(-120),
        };
      });

      if (allPassed && get().authToken) {
        void get().syncCloudProgress();
      }

      get().pushToast(
        allPassed ? 'success' : 'error',
        allPassed ? `Misión "${mission.title}" completada` : 'Algunos tests fallaron'
      );
    } catch (err) {
      set({ isRunning: false });
      get().pushToast('error', String(err));
    }
  },

  getActiveMission: () => {
    const id = get().activeMissionId;
    return INITIAL_MISSIONS.find((m) => m.id === id) ?? INITIAL_MISSIONS[0];
  },

  setIdeSidebarTab: (tab) => set({ view: 'editor', ideSidebarTab: tab, leftPanelOpen: true }),

  setLearnSubView: (sub) => set({ view: 'learn', learnSubView: sub }),

  openDemoWorkspace: async () => {
    await get().openLocalFolder(VIRTUAL_DEMO_ROOT);
  },

  closeWorkspace: () => {
    void dbSaveSetting('last_workspace_root', '');
    set({
      workspaceRoot: null,
      sshWorkspaceMode: false,
      workspaceTree: [],
      workspaceOpenFiles: [],
      workspaceActiveFile: null,
      workspaceSplitFile: null,
      workspaceSplitOpenFiles: [],
      workspaceFileContents: {},
      workspaceSavedContents: {},
      workspaceScripts: [],
      gitSummary: null,
      gitBranches: null,
      gitAheadBehind: null,
      gitCommits: [],
      commitFilesByHash: {},
      gitDiffPreview: null,
      pendingAiPatches: [],
      aiDiffOpenInEditor: false,
      searchResults: [],
      workspaceExtensions: null,
      mcpServers: [],
      loadedSnippetsCount: 0,
      loadedSnippetsList: [],
      livePreviewOpen: false,
      workspaceCollabRoomId: null,
    });
  },

  removeRecentWorkspace: async (path) => {
    await dbRemoveRecentWorkspace(path);
    const recent = await dbListRecentWorkspaces().catch(() => []);
    set({ recentWorkspaces: recent });
  },

  openLocalFolder: async (explicitPath, focusFilePath) => {
    try {
      const folder = explicitPath ?? (await pickWorkspaceFolder());
      if (!folder) return;
      const folderName =
        folder === VIRTUAL_DEMO_ROOT
          ? 'Zynk Starter (Demo Web)'
          : folder.startsWith('virtual://')
            ? folder.slice('virtual://'.length)
            : folder.split(/[/\\]/).pop() || folder;

      set({
        view: 'editor',
        ideSidebarTab: 'explorer',
        sshWorkspaceMode: false,
        workspaceLoading: true,
        workspaceLoadingLabel: folderName,
      });

      // Phase 1: fast tree & instant editor ready
      isRestoringWorkspaceSession = true;
      const tree = await listWorkspaceTree(folder);
      const initialScripts = collectWorkspaceScripts(tree);
      const sessionKey = hashWorkspaceSessionKey(folder);
      const savedSessionRaw = isTauriEnvironment()
        ? get().persistedSettings[sessionKey]
        : loadWebSetting(sessionKey);
      const flatPaths: string[] = [];
      const walkTree = (list: WorkspaceTreeEntry[]) => {
        for (const item of list) {
          if (item.isDir) walkTree(item.children);
          else flatPaths.push(item.path);
        }
      };
      walkTree(tree);
      const restoredSession = normalizeSessionForTree(savedSessionRaw, flatPaths);

      set({
        workspaceRoot: folder,
        workspaceTree: tree,
        workspaceOpenFiles: [],
        workspaceActiveFile: null,
        workspacePreviewFile: null,
        workspaceSplitFile: null,
        workspaceSplitOpenFiles: [],
        workspaceScripts: initialScripts,
        gitSummary: null,
        gitBranches: null,
        gitAheadBehind: null,
        gitCommits: [],
        commitFilesByHash: {},
        gitDiffPreview: null,
        searchResults: [],
      });

      if (restoredSession) {
        for (const fp of restoredSession.openFiles) {
          await get().openWorkspaceFile(fp, {
            target: 'left',
            pin: fp !== restoredSession.previewFile,
          });
        }
        for (const sp of restoredSession.splitOpenFiles) {
          await get().openWorkspaceFile(sp, { target: 'right', pin: true });
        }
        set({
          workspaceActiveFile: restoredSession.activeFile,
          workspaceSplitFile: restoredSession.splitActiveFile,
          workspacePreviewFile: restoredSession.previewFile,
          ideSidebarTab: restoredSession.ideSidebarTab,
          focusedEditorGroup: restoredSession.focusedEditorGroup,
        });
      } else {
        const preferred = ['src/index.ts', 'index.ts', 'index.mjs', 'main.ts', 'src/main.rs', 'README.md'];
        let firstFile: string | null = flatPaths[0] ?? null;
        for (const p of preferred) {
          const hit = flatPaths.find((f) => f.replace(/\\/g, '/').endsWith(p));
          if (hit) {
            firstFile = hit;
            break;
          }
        }
        if (firstFile && !focusFilePath) {
          await get().openWorkspaceFile(firstFile);
        }
      }
      if (focusFilePath) {
        await get().openWorkspaceFile(focusFilePath, { target: 'left', pin: true });
      }
      isRestoringWorkspaceSession = false;

      set((s) => ({
        workspaceLoading: false,
        workspaceLoadingLabel: '',
        persistedSettings: { ...s.persistedSettings, last_workspace_root: folder },
      }));
      void dbSaveSetting('last_workspace_root', folder);
      get().pushToast(
        'info',
        restoredSession
          ? `Proyecto restaurado (${restoredSession.openFiles.length} pestañas): ${folderName}`
          : `Proyecto abierto: ${folderName}`
      );

      // Record recents non-blocking
      void dbRecordRecentWorkspace(folder, folderName)
        .then(() => dbListRecentWorkspaces())
        .then((recent) => set({ recentWorkspaces: recent }))
        .catch(() => {});

      // Phase 2: background indexing (Git, TS context, extensions, MCP, snippets)
      void Promise.all([
        gitWorkspaceStatus(folder),
        gitListBranches(folder).catch(() => null),
        gitAheadBehind(folder).catch(() => null),
        gitCommitHistory(folder, 15).catch(() => []),
        scanWorkspaceExtensions(folder),
        mcpListServers(folder).catch(() => []),
        loadWorkspaceTsContext(folder).catch(() => []),
        loadWorkspaceSnippets(folder).catch(() => []),
      ])
        .then(
          async ([
            gitSummary,
            gitBranches,
            aheadBehind,
            commits,
            extScan,
            mcpServers,
            tsContext,
            snippets,
          ]) => {
            if (get().workspaceRoot !== folder) return;
            syncWorkspaceContextToMonaco(tsContext);
            refreshWorkspaceLiveImports(get().workspaceFileContents);

            const pkgCtx = tsContext.find((f) => f.path === 'package.json');
            const scripts = collectWorkspaceScripts(tree, pkgCtx?.content);

            set({
              workspaceScripts: scripts,
              gitSummary,
              gitBranches,
              gitAheadBehind: aheadBehind,
              gitCommits: commits,
              workspaceExtensions: extScan,
              activeSkillNames: extScan?.skills.map((s) => s.name) ?? [],
              mcpServers,
            });
            await get().reloadExtensions(snippets);
          }
        )
        .catch(() => {});
    } catch (err) {
      isRestoringWorkspaceSession = false;
      set({ workspaceLoading: false, workspaceLoadingLabel: '' });
      void dbSaveSetting('last_workspace_root', '');
      get().pushToast('error', String(err));
    }
  },

  createTemplateProject: async (name, templateId) => {
    try {
      const parent = await pickWorkspaceFolder();
      if (!parent) return;
      const createdPath = await createProjectFromTemplate(parent, name, templateId);
      await get().openLocalFolder(createdPath);
      const entry =
        createdPath === VIRTUAL_DEMO_ROOT
          ? `${name}/src/index.mjs`
          : `${createdPath}${createdPath.includes('\\') ? '\\' : '/'}index.mjs`;
      await get().openWorkspaceFile(entry);
      get().pushToast('success', `Proyecto "${name}" creado desde plantilla`);
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  refreshWorkspaceTree: async () => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const [tree, gitSummary, gitBranches, aheadBehind, commits, extScan, mcpServers, tsContext, snippets] =
        await Promise.all([
          listWorkspaceTree(root),
          gitWorkspaceStatus(root),
          gitListBranches(root).catch(() => null),
          gitAheadBehind(root).catch(() => null),
          gitCommitHistory(root, 15).catch(() => []),
          scanWorkspaceExtensions(root),
          mcpListServers(root).catch(() => []),
          loadWorkspaceTsContext(root).catch(() => []),
          loadWorkspaceSnippets(root).catch(() => []),
        ]);
      syncWorkspaceContextToMonaco(tsContext);

      const pkgCtx = tsContext.find((f) => f.path === 'package.json');
      const scripts = collectWorkspaceScripts(tree, pkgCtx?.content);

      set({
        workspaceTree: tree,
        workspaceScripts: scripts,
        gitSummary,
        gitBranches,
        gitAheadBehind: aheadBehind,
        gitCommits: commits,
        workspaceExtensions: extScan,
        mcpServers,
      });
      await get().reloadExtensions(snippets);
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  openWorkspaceFile: async (filePath, opts) => {
    const state = get();
    const ssh = parseSshUri(filePath);
    const root = state.workspaceRoot;
    if (!ssh && !root) return;

    const targetPref = opts?.target ?? 'active';
    const shouldRight =
      targetPref === 'right' ||
      (targetPref === 'active' &&
        (state.focusedEditorGroup === 'right' ||
          (state.ideSettings.defaultFileOpenTarget === 'splitRight' &&
            Boolean(state.workspaceActiveFile) &&
            state.workspaceActiveFile !== filePath)));

    let content = state.workspaceFileContents[filePath];
    if (content === undefined) {
      try {
        if (ssh) {
          const profile = state.sshProfiles.find((p) => p.id === ssh.profileId);
          if (!profile) throw new Error('Perfil SSH no encontrado');
          content = await sshReadFile(profile, ssh.remotePath);
        } else {
          content = await readWorkspaceFile(root!, filePath);
        }
      } catch (err) {
        get().pushToast('error', String(err));
        return;
      }
    }

    const pin = opts?.pin ?? state.ideSettings.keepTabsOpen;
    set((s) => {
      const nextContents =
        filePath in s.workspaceFileContents
          ? s.workspaceFileContents
          : { ...s.workspaceFileContents, [filePath]: content! };
      const nextSaved =
        filePath in s.workspaceSavedContents
          ? s.workspaceSavedContents
          : { ...s.workspaceSavedContents, [filePath]: content! };

      if (shouldRight) {
        const rightTabs = s.workspaceSplitOpenFiles.includes(filePath)
          ? s.workspaceSplitOpenFiles
          : [...s.workspaceSplitOpenFiles, filePath];
        return {
          gitDiffPreview: null,
          workspaceFileContents: nextContents,
          workspaceSavedContents: nextSaved,
          workspaceSplitOpenFiles: rightTabs,
          workspaceSplitFile: filePath,
          focusedEditorGroup: 'right',
        };
      }

      let leftTabs = [...s.workspaceOpenFiles];
      let nextPreview = s.workspacePreviewFile;

      if (leftTabs.includes(filePath)) {
        if (pin && s.workspacePreviewFile === filePath) {
          nextPreview = null;
        }
      } else if (
        !pin &&
        s.workspacePreviewFile &&
        leftTabs.includes(s.workspacePreviewFile) &&
        nextContents[s.workspacePreviewFile] === nextSaved[s.workspacePreviewFile]
      ) {
        leftTabs = leftTabs.map((t) => (t === s.workspacePreviewFile ? filePath : t));
        nextPreview = filePath;
      } else {
        leftTabs.push(filePath);
        if (!pin) nextPreview = filePath;
      }

      return {
        gitDiffPreview: null,
        workspaceFileContents: nextContents,
        workspaceSavedContents: nextSaved,
        workspaceOpenFiles: leftTabs,
        workspaceActiveFile: filePath,
        workspacePreviewFile: nextPreview,
        focusedEditorGroup: 'left',
      };
    });
    refreshWorkspaceLiveImports(get().workspaceFileContents);
  },

  moveWorkspaceItem: async (fromPath, targetDirPath) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const nextPath = await moveWorkspaceEntry(root, fromPath, targetDirPath);
      set((s) => {
        const remap = (p: string) =>
          p === fromPath
            ? nextPath
            : p.startsWith(`${fromPath}/`) || p.startsWith(`${fromPath}\\`)
              ? `${nextPath}${p.slice(fromPath.length)}`
              : p;
        const nextContents: Record<string, string> = {};
        for (const [k, v] of Object.entries(s.workspaceFileContents)) {
          nextContents[remap(k)] = v;
        }
        const nextSaved: Record<string, string> = {};
        for (const [k, v] of Object.entries(s.workspaceSavedContents)) {
          nextSaved[remap(k)] = v;
        }
        return {
          workspaceOpenFiles: s.workspaceOpenFiles.map(remap),
          workspaceSplitOpenFiles: s.workspaceSplitOpenFiles.map(remap),
          workspaceActiveFile: s.workspaceActiveFile ? remap(s.workspaceActiveFile) : null,
          workspaceSplitFile: s.workspaceSplitFile ? remap(s.workspaceSplitFile) : null,
          workspacePreviewFile: s.workspacePreviewFile ? remap(s.workspacePreviewFile) : null,
          workspaceFileContents: nextContents,
          workspaceSavedContents: nextSaved,
        };
      });
      await get().refreshWorkspaceTree();
      get().pushToast('success', 'Elemento movido');
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  renameWorkspaceItem: async (oldPath, newRelPath) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const nextPath = await renameWorkspaceEntry(root, oldPath, newRelPath);
      set((s) => ({
        workspaceOpenFiles: s.workspaceOpenFiles.map((p) => (p === oldPath ? nextPath : p)),
        workspaceActiveFile: s.workspaceActiveFile === oldPath ? nextPath : s.workspaceActiveFile,
        workspaceSplitFile: s.workspaceSplitFile === oldPath ? nextPath : s.workspaceSplitFile,
      }));
      await get().refreshWorkspaceTree();
      get().pushToast('success', 'Renombrado');
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  createWorkspaceItem: async (name, isDir) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const created = await createWorkspaceEntry(root, name, isDir);
      await get().refreshWorkspaceTree();
      if (!isDir) {
        await get().openWorkspaceFile(created);
      }
      get().pushToast('success', `${isDir ? 'Carpeta' : 'Archivo'} creado`);
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  deleteWorkspaceItem: async (targetPath) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      await deleteWorkspaceEntry(root, targetPath);
      get().closeWorkspaceTab(targetPath);
      await get().refreshWorkspaceTree();
      get().pushToast('info', 'Elemento eliminado');
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  closeWorkspaceTab: (filePath) =>
    set((s) => {
      const { nextTabs, nextActive } = computeRemainingTabs(
        s.workspaceOpenFiles,
        s.workspaceActiveFile,
        filePath,
        'single'
      );
      return {
        workspaceOpenFiles: nextTabs,
        workspaceActiveFile: nextActive,
        workspacePreviewFile:
          s.workspacePreviewFile && nextTabs.includes(s.workspacePreviewFile)
            ? s.workspacePreviewFile
            : null,
      };
    }),

  closeTabsBulk: (targetPath, mode, group = 'left') =>
    set((s) => {
      if (group === 'right') {
        const { nextTabs, nextActive } = computeRemainingTabs(
          s.workspaceSplitOpenFiles,
          s.workspaceSplitFile,
          targetPath,
          mode
        );
        return {
          workspaceSplitOpenFiles: nextTabs,
          workspaceSplitFile: nextActive,
          ...(nextActive === null ? { focusedEditorGroup: 'left' } : {}),
        };
      }
      const { nextTabs, nextActive } = computeRemainingTabs(
        s.workspaceOpenFiles,
        s.workspaceActiveFile,
        targetPath,
        mode
      );
      return {
        workspaceOpenFiles: nextTabs,
        workspaceActiveFile: nextActive,
        workspacePreviewFile:
          s.workspacePreviewFile && nextTabs.includes(s.workspacePreviewFile)
            ? s.workspacePreviewFile
            : null,
      };
    }),

  setWorkspaceActiveFile: (filePath) =>
    set({ workspaceActiveFile: filePath, gitDiffPreview: null, aiDiffOpenInEditor: false }),

  setWorkspaceSplitFile: (filePath) => set({ workspaceSplitFile: filePath }),

  openInSplit: async (filePath) => {
    await get().openWorkspaceFile(filePath, { target: 'right', pin: true });
  },

  openLivePreviewForFile: async (filePath) => {
    const target = filePath ?? get().workspaceActiveFile;
    const root = get().workspaceRoot;
    let serverUrl: string | null = null;
    if (root && !root.startsWith('virtual://') && isTauriEnvironment()) {
      serverUrl = await previewStartServer(root).catch(() => null);
    }
    set((s) => ({
      livePreviewOpen: true,
      livePreviewMode: 'auto',
      livePreviewEntryFile: target ?? s.livePreviewEntryFile,
      livePreviewServerUrl: serverUrl,
    }));
  },

  restoreTimeMachineVersion: async (snapshotContent) => {
    const s = get();
    if (!s.workspaceRoot || !s.workspaceActiveFile) return;
    const prev = s.workspaceFileContents[s.workspaceActiveFile] ?? '';
    await tmSaveSnapshot(s.workspaceRoot, s.workspaceActiveFile, prev, 'antes de restaurar');
    await writeWorkspaceFile(s.workspaceRoot, s.workspaceActiveFile, snapshotContent);
    set((state) => ({
      timeMachineOpen: false,
      workspaceFileContents: { ...state.workspaceFileContents, [s.workspaceActiveFile!]: snapshotContent },
      workspaceSavedContents: { ...state.workspaceSavedContents, [s.workspaceActiveFile!]: snapshotContent },
    }));
    get().pushToast('success', 'Versión restaurada desde Time Machine');
  },

  clearPendingRevealLocation: () => set({ pendingRevealLocation: null }),

  runWorkspaceSearch: async (query, caseSensitive) => {
    const root = get().workspaceRoot;
    const cs = caseSensitive ?? get().searchCaseSensitive;
    set({ searchQuery: query, searchCaseSensitive: cs });
    if (!root || !query.trim()) {
      set({ searchResults: [] });
      return;
    }
    try {
      const matches = await searchWorkspaceFiles(root, query, cs);
      set({ searchResults: matches });
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  replaceWorkspaceSearch: async ({ query, replacement, caseSensitive, useRegex, relPath }) => {
    const s = get();
    const root = s.workspaceRoot;
    if (!root || !query.trim()) return;
    const cs = caseSensitive ?? s.searchCaseSensitive;
    const escapeRx = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let rx: RegExp;
    try {
      rx = new RegExp(useRegex ? query : escapeRx(query), cs ? 'g' : 'gi');
    } catch {
      get().pushToast('error', 'Expresión regular inválida');
      return;
    }

    const targets = relPath
      ? [relPath]
      : Array.from(new Set(s.searchResults.map((hit) => hit.path)));
    if (targets.length === 0) return;

    const sep = root.includes('\\') ? '\\' : '/';
    let totalReplaced = 0;
    let touchedFiles = 0;

    for (const rel of targets) {
      const fullPath = root.startsWith('virtual://')
        ? rel
        : `${root.replace(/[/\\]+$/, '')}${sep}${rel.replace(/\//g, sep)}`;
      try {
        const current = s.workspaceFileContents[fullPath] ?? (await readWorkspaceFile(root, fullPath));
        let countInFile = 0;
        const next = current.replace(rx, (...args) => {
          countInFile++;
          return useRegex ? args[0].replace(new RegExp(query, cs ? '' : 'i'), replacement) : replacement;
        });
        if (countInFile > 0 && next !== current) {
          totalReplaced += countInFile;
          touchedFiles++;
          await writeWorkspaceFile(root, fullPath, next);
          if (!root.startsWith('virtual://')) {
            void tmSaveSnapshot(root, fullPath, current, 'antes de reemplazar global');
          }
          set((st) => ({
            workspaceFileContents: { ...st.workspaceFileContents, [fullPath]: next },
            workspaceSavedContents: { ...st.workspaceSavedContents, [fullPath]: next },
          }));
        }
      } catch {
        // skip unreadable file
      }
    }

    await get().runWorkspaceSearch(query, cs);
    get().pushToast(
      touchedFiles > 0 ? 'success' : 'info',
      touchedFiles > 0
        ? `Reemplazadas ${totalReplaced} coincidencia(s) en ${touchedFiles} archivo(s)`
        : 'Sin coincidencias modificadas'
    );
  },

  openSearchMatch: async (match) => {
    const root = get().workspaceRoot;
    if (!root) return;
    const sep = root.includes('\\') ? '\\' : '/';
    const fullPath =
      root.startsWith('virtual://') ? match.path : `${root.replace(/[/\\]+$/, '')}${sep}${match.path.replace(/\//g, sep)}`;
    await get().openWorkspaceFile(fullPath);
    set({
      gitDiffPreview: null,
      pendingRevealLocation: { filePath: fullPath, line: match.line, column: match.column },
    });
  },

  openGitDiff: async (relPath) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const effectiveRel = relPath
        .trim()
        .replace(/\\/g, '/')
        .split(' -> ')
        .pop()!
        .replace(/^"|"$/g, '');
      const [original, current] = await gitFileDiff(root, effectiveRel);
      const sep = root.includes('\\') ? '\\' : '/';
      const abs = root.startsWith('virtual://')
        ? effectiveRel
        : `${root.replace(/[/\\]+$/, '')}${sep}${effectiveRel.replace(/\//g, sep)}`;
      set({
        gitDiffPreview: { filePath: effectiveRel, targetAbsPath: abs, original, current },
      });
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  openGitCommitDiff: async (hash) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const diff = await gitCommitDiff(root, hash);
      set({
        extensionOutputModal: {
          title: `Commit ${hash.slice(0, 7)}`,
          content: diff || '(Sin cambios en este commit)',
        },
      });
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  loadGitCommitFiles: async (hash) => {
    const root = get().workspaceRoot;
    if (!root) return [];
    const cached = get().commitFilesByHash[hash];
    if (cached) return cached;
    try {
      const files = await gitCommitFiles(root, hash);
      set((s) => ({
        commitFilesByHash: { ...s.commitFilesByHash, [hash]: files },
      }));
      return files;
    } catch (err) {
      get().pushToast('error', String(err));
      return [];
    }
  },

  openCommitFileDiff: async (hash, relPath) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const [before, after] = await gitCommitFileDiff(root, hash, relPath);
      set({
        gitDiffPreview: {
          filePath: `${relPath} (${hash.slice(0, 7)})`,
          original: before,
          current: after,
        },
      });
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  initGitRecommended: async (opts) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const msg = await gitInitRecommended({
        rootPath: root,
        createGitignore: opts?.createGitignore ?? true,
        initialCommit: opts?.initialCommit ?? true,
      });
      await get().refreshWorkspaceTree();
      get().pushToast('success', msg);
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  closeGitDiff: () => set({ gitDiffPreview: null }),

  updateWorkspaceFileContent: (content, targetPath) => {
    set((s) => {
      const path =
        targetPath ??
        (s.focusedEditorGroup === 'right' && s.workspaceSplitFile
          ? s.workspaceSplitFile
          : s.workspaceActiveFile);
      if (!path) return s;
      return {
        workspacePreviewFile: s.workspacePreviewFile === path ? null : s.workspacePreviewFile,
        workspaceFileContents: {
          ...s.workspaceFileContents,
          [path]: content,
        },
      };
    });
    if (content.includes('import ') || content.includes('export ')) {
      if (liveImportsTimer) clearTimeout(liveImportsTimer);
      liveImportsTimer = setTimeout(() => {
        refreshWorkspaceLiveImports(get().workspaceFileContents);
      }, 450);
    }
  },

  saveFileByPath: async (filePath, silent = false) => {
    const s = get();
    let content = s.workspaceFileContents[filePath];
    if (content === undefined) return;
    if (content === s.workspaceSavedContents[filePath]) return;

    if (s.ideSettings.trimTrailingWhitespace) {
      content = content.replace(/[ \t]+(\r?\n)/g, '$1');
    }
    if (s.ideSettings.insertFinalNewline && content.length > 0 && !content.endsWith('\n')) {
      content = `${content}\n`;
    }

    const ssh = parseSshUri(filePath);
    try {
      if (ssh) {
        const profile = s.sshProfiles.find((p) => p.id === ssh.profileId);
        if (!profile) throw new Error('Perfil SSH desconectado');
        await sshWriteFile(profile, ssh.remotePath, content);
      } else {
        if (!s.workspaceRoot) return;
        await writeWorkspaceFile(s.workspaceRoot, filePath, content);
        void tmSaveSnapshot(
          s.workspaceRoot,
          filePath,
          content,
          silent ? 'auto-guardado' : 'guardado (Ctrl+S)'
        );
      }

      set((state) => ({
        workspacePreviewFile:
          state.workspacePreviewFile === filePath ? null : state.workspacePreviewFile,
        workspaceFileContents: {
          ...state.workspaceFileContents,
          [filePath]: content,
        },
        workspaceSavedContents: {
          ...state.workspaceSavedContents,
          [filePath]: content,
        },
      }));

      if (!ssh && !silent) {
        void get().refreshWorkspaceTree();
        get().pushToast('success', 'Archivo guardado');
      } else if (ssh && !silent) {
        get().pushToast('success', 'Archivo guardado en servidor SSH');
      }
    } catch (err) {
      if (!silent) get().pushToast('error', String(err));
    }
  },

  saveAllDirtyFiles: async (silent = true) => {
    const s = get();
    const dirtyPaths = Object.keys(s.workspaceFileContents).filter(
      (p) => s.workspaceFileContents[p] !== s.workspaceSavedContents[p]
    );
    for (const p of dirtyPaths) {
      await get().saveFileByPath(p, silent);
    }
  },

  saveCurrentWorkspaceFile: async () => {
    const s = get();
    const target =
      s.focusedEditorGroup === 'right' && s.workspaceSplitFile
        ? s.workspaceSplitFile
        : s.workspaceActiveFile;
    if (!target) return;
    await get().saveFileByPath(target, false);
  },

  runCurrentWorkspaceFile: async () => {
    const s = get();
    const target =
      s.focusedEditorGroup === 'right' && s.workspaceSplitFile
        ? s.workspaceSplitFile
        : s.workspaceActiveFile;
    if (!s.workspaceRoot || !target) return;
    await s.saveFileByPath(target, true);
    set({ isRunning: true, consoleOpen: true, consoleTab: 'output' });
    const now = new Date().toLocaleTimeString();
    try {
      const latestContents = get().workspaceFileContents;
      const res = await runWorkspaceFile(s.workspaceRoot, target, latestContents);
      const name = target.split(/[/\\]/).pop() ?? target;
      const entries: ConsoleEntry[] = [
        {
          id: `${Date.now()}-wcmd`,
          level: 'system',
          text: `$ ${res.runtimeUsed} ${name} (${res.durationMs}ms)`,
          timestamp: now,
        },
      ];
      if (res.stdout.trim()) {
        entries.push({ id: `${Date.now()}-wout`, level: 'stdout', text: res.stdout.trim(), timestamp: now });
      }
      if (res.stderr.trim()) {
        entries.push({ id: `${Date.now()}-werr`, level: 'stderr', text: res.stderr.trim(), timestamp: now });
      }
      set((state) => ({
        isRunning: false,
        consoleEntries: [...state.consoleEntries, ...entries].slice(-120),
      }));
      if (res.stderr.trim()) {
        get().analyzeErrorForDoctor(res.stderr.trim());
      }
    } catch (err) {
      set({ isRunning: false });
      const msg = String(err);
      get().analyzeErrorForDoctor(msg);
      get().pushToast('error', msg);
    }
  },

  execTerminalCommand: async (cmd) => {
    const root = get().workspaceRoot;
    if (!root) {
      get().pushToast('error', 'Abre una carpeta primero para usar la terminal');
      return;
    }
    const now = new Date().toLocaleTimeString();
    get().appendConsoleLog('system', `$ ${cmd}`);
    try {
      const res = await runTerminalCommand(root, cmd);
      if (res.stdout.trim()) get().appendConsoleLog('stdout', res.stdout.trim());
      if (res.stderr.trim()) {
        get().appendConsoleLog('stderr', res.stderr.trim());
        get().analyzeErrorForDoctor(res.stderr.trim());
      }
      await get().refreshWorkspaceTree();
    } catch (err) {
      const msg = `[${now}] ${String(err)}`;
      get().appendConsoleLog('stderr', msg);
      get().analyzeErrorForDoctor(msg);
    }
  },

  toggleLongRunningProcess: async () => {
    const s = get();
    if (s.processRunning) {
      await stopLongProcess();
      set({ processRunning: false });
      s.appendConsoleLog('system', 'Proceso detenido');
      return;
    }
    if (!s.workspaceRoot || !s.workspaceActiveFile) {
      s.pushToast('error', 'Abre un archivo ejecutable primero');
      return;
    }
    await s.saveCurrentWorkspaceFile();
    try {
      const runtime = await startLongProcess(s.workspaceRoot, s.workspaceActiveFile);
      set({ processRunning: true, consoleOpen: true, consoleTab: 'output' });
      s.appendConsoleLog('system', `Proceso iniciado (${runtime}) en segundo plano...`);
    } catch (err) {
      s.pushToast('error', String(err));
    }
  },

  appendConsoleLog: (level, text) => {
    const cleanAnsi = text.replace(/\x1b\[[0-9;]*m/g, '');
    const urlMatch = /(https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):\d{2,5}[^\s"']*)/i.exec(cleanAnsi);
    const detected = urlMatch?.[1]?.replace('0.0.0.0', 'localhost');
    set((s) => ({
      ...(detected
        ? {
            detectedDevUrl: detected,
            ...(s.livePreviewMode === 'url' ? { livePreviewUrl: detected } : {}),
          }
        : {}),
      consoleEntries: [
        ...s.consoleEntries,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          level,
          text,
          timestamp: new Date().toLocaleTimeString(),
        },
      ].slice(-120),
    }));
    if (level === 'stderr') {
      get().analyzeErrorForDoctor(text);
    }
  },

  analyzeErrorForDoctor: (rawError) => {
    const s = get();
    const errText =
      rawError?.trim() ||
      [...s.consoleEntries].reverse().find((e) => e.level === 'stderr')?.text ||
      '';
    if (!errText) return;
    const diagnosis = diagnoseError({
      rawError: errText,
      activeFile: s.workspaceActiveFile,
      workspaceFiles: s.workspaceFileContents,
    });
    if (diagnosis) {
      set({ lastErrorDiagnosis: diagnosis });
    }
  },

  dismissErrorDoctor: () => set({ lastErrorDiagnosis: null }),

  applyErrorDoctorFix: async () => {
    const s = get();
    const diag = s.lastErrorDiagnosis;
    if (!diag?.autoFix) return;
    const fix = diag.autoFix;
    if (fix.kind === 'prependImport') {
      const current = s.workspaceFileContents[fix.filePath] ?? '';
      if (!current.includes(fix.line)) {
        s.updateWorkspaceFileContent(`${fix.line}\n${current}`, fix.filePath);
        await s.saveFileByPath(fix.filePath, false);
      }
      set({ lastErrorDiagnosis: null });
      get().pushToast('success', diag.autoFixLabel ?? 'Importación añadida automáticamente');
    } else if (fix.kind === 'replaceFile') {
      s.updateWorkspaceFileContent(fix.nextContent, fix.filePath);
      await s.saveFileByPath(fix.filePath, false);
      set({ lastErrorDiagnosis: null });
      get().pushToast('success', diag.autoFixLabel ?? 'Archivo corregido');
    } else if (fix.kind === 'terminalCmd') {
      set({ lastErrorDiagnosis: null, consoleOpen: true, consoleTab: 'output' });
      await s.execTerminalCommand(fix.command);
    }
  },

  triggerAiErrorRepair: (errorText) => {
    const s = get();
    const raw =
      errorText?.trim() ||
      s.lastErrorDiagnosis?.rawError ||
      [...s.consoleEntries]
        .filter((e) => e.level === 'stderr' || e.level === 'fail')
        .slice(-8)
        .map((e) => e.text)
        .join('\n') ||
      '';
    const fileLabel = s.workspaceActiveFile?.split(/[/\\]/).pop() ?? 'archivo activo';
    const prompt = raw
      ? `Analiza y corrige este error en ${fileLabel}, devolviendo el archivo completo actualizado listo para aplicar.`
      : `Revisa ${fileLabel} en busca de errores de sintaxis o tipos, corrígelos y devuelve el archivo completo actualizado listo para aplicar.`;
    set({
      view: 'editor',
      pureCodeMode: false,
      editorRightOpen: true,
      lastErrorDiagnosis: null,
      aiRepairRequest: {
        id: Date.now(),
        prompt,
        errorSnippet: raw ? raw.slice(0, 1500) : undefined,
      },
    });
  },

  clearAiRepairRequest: () => set({ aiRepairRequest: null }),

  cloneGithubRepo: async (urlOrSlug, branch, shallow = true) => {
    const pat = get().githubPat;
    const clonedPath = await gitCloneRepo(urlOrSlug, null, branch, shallow, pat);
    set({ gitCloneOpen: false });
    await get().openLocalFolder(clonedPath);
    get().pushToast('success', `Repositorio abierto: ${clonedPath.split(/[/\\]/).pop()}`);
  },

  pullWorkspaceGit: async () => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const msg = await gitPullRepo(root, get().githubPat);
      await get().refreshWorkspaceTree();
      get().pushToast('success', msg.slice(0, 120));
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  pushWorkspaceGit: async () => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const msg = await gitPushRepo(root, get().githubPat);
      await get().refreshWorkspaceTree();
      get().pushToast('success', msg.slice(0, 120));
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  checkoutGitBranch: async (branchName, createNew) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const active = await gitCheckoutBranch(root, branchName, createNew);
      await get().refreshWorkspaceTree();
      get().pushToast('success', `Rama activa: ${active}`);
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  runGitStash: async (action) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const out = await gitStashAction(root, action);
      await get().refreshWorkspaceTree();
      get().pushToast(
        'success',
        action === 'push'
          ? out || 'Cambios guardados en Stash'
          : out || 'Stash recuperado en el árbol de trabajo'
      );
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  fetchWorkspaceGit: async () => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      const msg = await gitFetchRepo(root, get().githubPat);
      await get().refreshWorkspaceTree();
      get().pushToast('success', msg);
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  discardWorkspaceFile: async (relPath) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      await gitDiscardFile(root, relPath);
      await get().refreshWorkspaceTree();
      get().pushToast('info', `Cambios descartados en ${relPath}`);
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  createAndPublishGithubRepo: async (name, description, isPrivate) => {
    const { workspaceRoot, githubPat, pushToast } = get();
    if (!githubPat) {
      pushToast('error', 'Conecta tu cuenta GitHub (PAT) en Ajustes primero');
      return;
    }
    try {
      const created = await githubCreateRepo({
        rootPath: workspaceRoot,
        name,
        description,
        privateRepo: isPrivate,
        patToken: githubPat,
      });
      await get().refreshWorkspaceTree();
      const repos = await githubListUserRepos(githubPat).catch(() => get().githubRepos);
      set({ githubRepos: repos });
      pushToast('success', `Repositorio publicado en GitHub: ${created.fullName}`);
    } catch (err) {
      pushToast('error', String(err));
    }
  },

  stageWorkspaceFile: async (relPath, stage) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      await gitStageFile(root, relPath, stage);
      await get().refreshWorkspaceTree();
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  commitWorkspaceGit: async (message) => {
    const root = get().workspaceRoot;
    if (!root) return;
    try {
      await gitInitAndCommit(root, message);
      await get().refreshWorkspaceTree();
      get().pushToast('success', 'Commit local creado');
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  toggleEditorRightPanel: () =>
    set((s) => {
      if (s.pureCodeMode) {
        void dbSaveSetting('pure_code_mode', 'false');
        void dbSaveSetting('ai_panel_open', 'true');
        return { pureCodeMode: false, editorRightOpen: true };
      }
      const next = !s.editorRightOpen;
      void dbSaveSetting('ai_panel_open', String(next));
      return { editorRightOpen: next };
    }),

  applyAiPatchToWorkspace: async (newCode, targetFilePath) => {
    const s = get();
    const targetPath = targetFilePath ?? s.workspaceActiveFile;
    if (!targetPath) return;
    const prev = s.workspaceFileContents[targetPath] ?? '';
    try {
      if (s.workspaceRoot && !targetPath.startsWith('ssh://')) {
        await saveAiCheckpoint(s.workspaceRoot, targetPath, prev);
        void tmSaveSnapshot(s.workspaceRoot, targetPath, prev, 'antes de parche IA');
      }
      const rb = { filePath: targetPath, previousContent: prev };
      set({
        lastAiRollback: rb,
        lastAiRollbacks: [rb],
      });
      s.updateWorkspaceFileContent(newCode, targetPath);
      await s.saveFileByPath(targetPath, false);
      get().pushToast('success', 'Cambio aceptado y aplicado');
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  applyMultiAiPatchesToWorkspace: async (patches) => {
    const s = get();
    if (patches.length === 0) return;
    const toWorkspaceRel = (root: string, target: string): string => {
      const normRoot = root.replace(/\\/g, '/').replace(/\/+$/, '');
      const normTarget = target.replace(/\\/g, '/');
      if (!root.startsWith('virtual://') && normTarget.startsWith(`${normRoot}/`)) {
        return normTarget.slice(normRoot.length + 1);
      }
      return normTarget.replace(/^\/+/, '');
    };
    const rollbacks: {
      kind: 'write' | 'delete-created' | 'restore-deleted' | 'move-back';
      filePath: string;
      fromPath?: string;
      previousContent: string;
    }[] = [];
    let treeChanged = false;
    try {
      for (const p of patches) {
        const action = p.action ?? 'modify';

        if (action === 'delete' && s.workspaceRoot && !p.filePath.startsWith('ssh://')) {
          let prev = s.workspaceFileContents[p.filePath];
          if (prev === undefined) {
            prev = await readWorkspaceFile(s.workspaceRoot, p.filePath).catch(() => '');
          }
          await deleteWorkspaceEntry(s.workspaceRoot, p.filePath);
          get().closeTabsBulk(p.filePath, 'single', 'left');
          get().closeTabsBulk(p.filePath, 'single', 'right');
          rollbacks.push({ kind: 'restore-deleted', filePath: p.filePath, previousContent: prev ?? '' });
          treeChanged = true;
          continue;
        }

        if (action === 'move' && p.moveToPath && s.workspaceRoot && !p.filePath.startsWith('ssh://')) {
          let prev = s.workspaceFileContents[p.filePath];
          if (prev === undefined) {
            prev = await readWorkspaceFile(s.workspaceRoot, p.filePath).catch(() => '');
          }
          const destRel = toWorkspaceRel(s.workspaceRoot, p.moveToPath);
          const nextAbs = await renameWorkspaceEntry(s.workspaceRoot, p.filePath, destRel);
          set((st) => {
            const remap = (path: string) => (path === p.filePath ? nextAbs : path);
            const nextContents = { ...st.workspaceFileContents };
            const nextSaved = { ...st.workspaceSavedContents };
            if (p.filePath in nextContents) {
              nextContents[nextAbs] = nextContents[p.filePath];
              delete nextContents[p.filePath];
            }
            if (p.filePath in nextSaved) {
              nextSaved[nextAbs] = nextSaved[p.filePath];
              delete nextSaved[p.filePath];
            }
            return {
              workspaceOpenFiles: st.workspaceOpenFiles.map(remap),
              workspaceSplitOpenFiles: st.workspaceSplitOpenFiles.map(remap),
              workspaceActiveFile: st.workspaceActiveFile ? remap(st.workspaceActiveFile) : null,
              workspaceSplitFile: st.workspaceSplitFile ? remap(st.workspaceSplitFile) : null,
              workspaceFileContents: nextContents,
              workspaceSavedContents: nextSaved,
            };
          });
          rollbacks.push({
            kind: 'move-back',
            filePath: nextAbs,
            fromPath: p.filePath,
            previousContent: prev ?? '',
          });
          treeChanged = true;
          continue;
        }

        let exists = p.filePath in s.workspaceFileContents;
        let prev = s.workspaceFileContents[p.filePath];
        if (prev === undefined && s.workspaceRoot && !p.filePath.startsWith('ssh://')) {
          try {
            prev = await readWorkspaceFile(s.workspaceRoot, p.filePath);
            exists = true;
          } catch {
            exists = false;
            prev = '';
          }
        }
        prev = prev ?? '';

        let writeTarget = p.filePath;
        if ((!exists || action === 'create') && s.workspaceRoot && !p.filePath.startsWith('ssh://')) {
          try {
            writeTarget = await createWorkspaceEntry(
              s.workspaceRoot,
              toWorkspaceRel(s.workspaceRoot, p.filePath),
              false
            );
            treeChanged = true;
          } catch {
            // File may already exist on disk
          }
          rollbacks.push({ kind: 'delete-created', filePath: writeTarget, previousContent: '' });
        } else {
          rollbacks.push({ kind: 'write', filePath: writeTarget, previousContent: prev });
          if (s.workspaceRoot && !writeTarget.startsWith('ssh://')) {
            await saveAiCheckpoint(s.workspaceRoot, writeTarget, prev);
            void tmSaveSnapshot(s.workspaceRoot, writeTarget, prev, 'antes de parche multi-archivo IA');
          }
        }

        const nextContent = p.content ?? '';
        s.updateWorkspaceFileContent(nextContent, writeTarget);
        await s.saveFileByPath(writeTarget, true);
        if (!get().workspaceOpenFiles.includes(writeTarget)) {
          await get().openWorkspaceFile(writeTarget, { pin: true });
        }
      }
      if (treeChanged) {
        await get().refreshWorkspaceTree();
      }
      set({
        lastAiRollback: rollbacks[0] ?? null,
        lastAiRollbacks: rollbacks,
      });
      get().pushToast(
        'success',
        patches.length === 1
          ? 'Cambio aceptado y aplicado'
          : `${patches.length} cambios aplicados`
      );
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  rollbackLastAiPatch: async () => {
    const s = get();
    const list =
      s.lastAiRollbacks.length > 0
        ? s.lastAiRollbacks
        : s.lastAiRollback
          ? [s.lastAiRollback]
          : [];
    if (list.length === 0) return;
    const toWorkspaceRel = (root: string, target: string): string => {
      const normRoot = root.replace(/\\/g, '/').replace(/\/+$/, '');
      const normTarget = target.replace(/\\/g, '/');
      if (!root.startsWith('virtual://') && normTarget.startsWith(`${normRoot}/`)) {
        return normTarget.slice(normRoot.length + 1);
      }
      return normTarget.replace(/^\/+/, '');
    };
    let treeChanged = false;
    for (const item of [...list].reverse()) {
      const kind = item.kind ?? 'write';
      try {
        if (kind === 'delete-created' && s.workspaceRoot && !item.filePath.startsWith('ssh://')) {
          await deleteWorkspaceEntry(s.workspaceRoot, item.filePath);
          get().closeTabsBulk(item.filePath, 'single', 'left');
          get().closeTabsBulk(item.filePath, 'single', 'right');
          treeChanged = true;
        } else if (kind === 'restore-deleted' && s.workspaceRoot && !item.filePath.startsWith('ssh://')) {
          const created = await createWorkspaceEntry(
            s.workspaceRoot,
            toWorkspaceRel(s.workspaceRoot, item.filePath),
            false
          );
          s.updateWorkspaceFileContent(item.previousContent, created);
          await s.saveFileByPath(created, true);
          treeChanged = true;
        } else if (kind === 'move-back' && item.fromPath && s.workspaceRoot && !item.filePath.startsWith('ssh://')) {
          await renameWorkspaceEntry(
            s.workspaceRoot,
            item.filePath,
            toWorkspaceRel(s.workspaceRoot, item.fromPath)
          );
          treeChanged = true;
        } else {
          s.updateWorkspaceFileContent(item.previousContent, item.filePath);
          await s.saveFileByPath(item.filePath, true);
        }
      } catch {
        // best-effort per item
      }
    }
    if (treeChanged) {
      await get().refreshWorkspaceTree();
    }
    set({ lastAiRollback: null, lastAiRollbacks: [] });
    get().pushToast(
      'info',
      list.length === 1 ? 'Último cambio IA revertido' : `${list.length} cambios IA revertidos`
    );
  },

  setPendingAiPatches: (patches, openInEditor = true) =>
    set((s) => ({
      pendingAiPatches: patches,
      activeAiPatchIdx: 0,
      aiDiffOpenInEditor: patches.length > 0 ? openInEditor : false,
      ...(patches.length > 0 && openInEditor ? { gitDiffPreview: null } : { gitDiffPreview: s.gitDiffPreview }),
    })),

  removePendingAiPatch: (idx) =>
    set((s) => {
      const next = s.pendingAiPatches.filter((_, i) => i !== idx);
      return {
        pendingAiPatches: next,
        activeAiPatchIdx: Math.max(0, Math.min(s.activeAiPatchIdx, next.length - 1)),
        aiDiffOpenInEditor: next.length > 0 ? s.aiDiffOpenInEditor : false,
      };
    }),

  setActiveAiPatchIdx: (idx) => set({ activeAiPatchIdx: idx }),

  setAiDiffOpenInEditor: (open) =>
    set((s) => ({
      aiDiffOpenInEditor: open && s.pendingAiPatches.length > 0,
      ...(open ? { gitDiffPreview: null } : {}),
    })),

  setAiDiffSideBySide: (sideBySide) => set({ aiDiffSideBySide: sideBySide }),

  acceptPendingAiPatches: async () => {
    const patches = get().pendingAiPatches;
    if (patches.length === 0) return;
    await get().applyMultiAiPatchesToWorkspace(
      patches.map((p) => ({
        action: p.action,
        filePath: p.filename,
        moveToPath: p.moveToFilename,
        content: p.modified,
      }))
    );
    set({ pendingAiPatches: [], activeAiPatchIdx: 0, aiDiffOpenInEditor: false });
  },

  rejectPendingAiPatches: () =>
    set({ pendingAiPatches: [], activeAiPatchIdx: 0, aiDiffOpenInEditor: false }),

  loadProjectAiChatStore: (workspaceKey) => {
    const storageKey = hashWorkspaceKey(workspaceKey || 'no-workspace');
    const raw = isTauriEnvironment()
      ? get().persistedSettings[storageKey]
      : loadWebSetting(storageKey);
    return parseProjectAiChatStore(raw);
  },

  saveProjectAiChatStore: (workspaceKey, chatStore) => {
    const storageKey = hashWorkspaceKey(workspaceKey || 'no-workspace');
    const raw = serializeProjectAiChatStore(chatStore);
    set((s) => ({
      persistedSettings: { ...s.persistedSettings, [storageKey]: raw },
    }));
    void dbSaveSetting(storageKey, raw);
  },

  loadProjectAiChat: (workspaceKey) => {
    const store = get().loadProjectAiChatStore(workspaceKey);
    const active = store.threads.find((t) => t.id === store.activeThreadId) ?? store.threads[0];
    return active?.messages ?? [];
  },

  saveProjectAiChat: (workspaceKey, messages) => {
    const store = get().loadProjectAiChatStore(workspaceKey);
    const updated = store.threads.map((t) =>
      t.id === store.activeThreadId ? { ...t, updatedAt: Date.now(), messages } : t
    );
    get().saveProjectAiChatStore(workspaceKey, { ...store, threads: updated });
  },

  recordAiUsage: (usage) => {
    const today = getTodayIso();
    set((s) => {
      const prev = s.aiUsageStats;
      const sameDay = prev.todayDate === today;
      const next: AiUsageStats = {
        totalRequests: prev.totalRequests + 1,
        totalPromptTokens: prev.totalPromptTokens + (usage.promptTokens || 0),
        totalCompletionTokens: prev.totalCompletionTokens + (usage.completionTokens || 0),
        totalTokens: prev.totalTokens + (usage.totalTokens || 0),
        todayDate: today,
        todayRequests: (sameDay ? prev.todayRequests : 0) + 1,
        todayTokens: (sameDay ? prev.todayTokens : 0) + (usage.totalTokens || 0),
        lastProvider: usage.provider,
        lastModel: usage.model,
        lastDurationMs: usage.durationMs,
        rateLimitRemainingRequests:
          usage.rateLimitRemainingRequests ?? (sameDay ? prev.rateLimitRemainingRequests : undefined),
        rateLimitRemainingTokens:
          usage.rateLimitRemainingTokens ?? (sameDay ? prev.rateLimitRemainingTokens : undefined),
      };
      const raw = JSON.stringify(next);
      void dbSaveSetting('ai_usage_stats', raw);
      return {
        aiUsageStats: next,
        persistedSettings: { ...s.persistedSettings, ai_usage_stats: raw },
      };
    });
  },

  resetAiUsageStats: () => {
    const fresh: AiUsageStats = { ...DEFAULT_AI_USAGE_STATS, todayDate: getTodayIso() };
    const raw = JSON.stringify(fresh);
    void dbSaveSetting('ai_usage_stats', raw);
    set((s) => ({
      aiUsageStats: fresh,
      persistedSettings: { ...s.persistedSettings, ai_usage_stats: raw },
    }));
  },

  toggleSkillActive: (skillName) =>
    set((s) => ({
      activeSkillNames: s.activeSkillNames.includes(skillName)
        ? s.activeSkillNames.filter((n) => n !== skillName)
        : [...s.activeSkillNames, skillName],
    })),

  reloadExtensions: async (workspaceSnippetsOverride?: CodeSnippetFile[]) => {
    const task = reloadExtensionsQueue.then(async () => {
      const s = get();
      try {
        const [installed, globalSkills] = await Promise.all([
          extListInstalled(s.workspaceRoot).catch(() => []),
          extScanGlobalAntigravity().catch(() => []),
        ]);

        const hostResult = activateZynkExtensions(installed, s.disabledExtensionIds, {
          getActiveFile: () => {
            const st = get();
            if (!st.workspaceActiveFile) return null;
            return {
              path: st.workspaceActiveFile,
              name: st.workspaceActiveFile.split(/[/\\]/).pop() ?? st.workspaceActiveFile,
              content: st.workspaceFileContents[st.workspaceActiveFile] ?? '',
            };
          },
          getSelection: () => getActiveMonacoSelection(),
          replaceSelection: (text) => {
            replaceActiveMonacoSelection(text);
          },
          insertAtCursor: (text) => {
            insertAtActiveMonacoCursor(text);
          },
          setActiveContent: (content) => get().updateWorkspaceFileContent(content),
          listFiles: () => Object.keys(get().workspaceFileContents),
          readFile: async (relOrAbsPath) => {
            const st = get();
            if (st.workspaceFileContents[relOrAbsPath] !== undefined) {
              return st.workspaceFileContents[relOrAbsPath];
            }
            if (!st.workspaceRoot || relOrAbsPath.startsWith('ssh://')) return null;
            return readWorkspaceFile(st.workspaceRoot, relOrAbsPath).catch(() => null);
          },
          writeFile: async (relOrAbsPath, content) => {
            const st = get();
            if (!st.workspaceRoot || relOrAbsPath.startsWith('ssh://')) return;
            st.updateWorkspaceFileContent(content, relOrAbsPath);
            await st.saveFileByPath(relOrAbsPath, true);
          },
          getToolchains: () => get().toolchains,
          showToast: (tone, msg) => get().pushToast(tone, msg),
          showOutput: (title, content) => set({ extensionOutputModal: { title, content } }),
          runTask: (cmd) => void get().execTerminalCommand(cmd),
          onDiagnosticsChange: (extProblems) =>
            set((st) => {
              const merged = [...st.monacoProblems, ...extProblems];
              return {
                extensionProblems: extProblems,
                workspaceProblems: merged,
                diagnostics: {
                  errors: merged.filter((i) => i.severity === 'error').length,
                  warnings: merged.filter((i) => i.severity === 'warning').length,
                },
              };
            }),
        });

        const wsSnippets =
          workspaceSnippetsOverride ??
          (s.workspaceRoot ? await loadWorkspaceSnippets(s.workspaceRoot).catch(() => []) : []);
        const snippetReg = registerWorkspaceSnippets([...wsSnippets, ...hostResult.contributedSnippets]);

        const mergedThemes = [
          ...BUILTIN_THEMES,
          ...hostResult.contributedThemes,
          ...s.themes.filter((t) => t.id.startsWith('custom-')),
        ];
        const mergedProblems = [...s.monacoProblems, ...hostResult.diagnostics];

        set({
          installedExtensions: installed,
          globalAntigravitySkills: globalSkills,
          extensionCommands: hostResult.commands,
          extensionStatusBadges: hostResult.statusBadges,
          extensionEditorActions: hostResult.editorActions,
          extensionLogs: hostResult.logs,
          extensionProblems: hostResult.diagnostics,
          workspaceProblems: mergedProblems,
          diagnostics: {
            errors: mergedProblems.filter((i) => i.severity === 'error').length,
            warnings: mergedProblems.filter((i) => i.severity === 'warning').length,
          },
          loadedSnippetsCount: snippetReg.count,
          loadedSnippetsList: snippetReg.snippets,
          themes: mergedThemes,
        });
      } catch (err) {
        get().pushToast('error', String(err));
      }
    });
    reloadExtensionsQueue = task.catch(() => {});
    return task;
  },

  installVsixFile: async (file) => {
    try {
      const installed = await importVsixPackage(file);
      await get().reloadExtensions();
      get().pushToast('success', `.vsix importado: ${installed.manifest.name}`);
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  // ============== REMOTE SSH EXPLORER ==============
  saveSshProfile: async (profile) => {
    await dbSaveSshProfile(profile);
    const list = await dbListSshProfiles().catch(() => []);
    set({ sshProfiles: list });
    get().pushToast('success', `Perfil SSH "${profile.name}" guardado`);
  },

  deleteSshProfile: async (id) => {
    await dbDeleteSshProfile(id);
    const list = await dbListSshProfiles().catch(() => []);
    const disconnected = get().activeSshProfileId === id;
    set((s) => ({
      sshProfiles: list,
      ...(disconnected
        ? {
            activeSshProfileId: null,
            sshConnected: false,
            sshTree: [],
            sshChildCache: {},
            sshError: null,
          }
        : { activeSshProfileId: s.activeSshProfileId }),
    }));
  },

  connectSshProfile: async (profileId, overrideFolder) => {
    const profile = get().sshProfiles.find((p) => p.id === profileId);
    if (!profile) return;
    const targetFolder = (overrideFolder ?? profile.remoteFolder) || '~';
    set({
      activeSshProfileId: profileId,
      sshConnecting: true,
      sshConnected: false,
      sshError: null,
      sshCurrentFolder: targetFolder,
    });
    try {
      const resolvedFolder = await sshTestConnection(profile, targetFolder);
      const entries = await sshListDir(profile, resolvedFolder);
      if (resolvedFolder !== profile.remoteFolder) {
        const updated = { ...profile, remoteFolder: resolvedFolder };
        await dbSaveSshProfile(updated).catch(() => {});
      }
      const latestProfiles = await dbListSshProfiles().catch(() => get().sshProfiles);
      const shouldOwnWorkspace = !get().workspaceRoot;
      set({
        sshProfiles: latestProfiles,
        sshConnected: true,
        sshConnecting: false,
        sshWorkspaceMode: shouldOwnWorkspace || get().sshWorkspaceMode,
        sshCurrentFolder: resolvedFolder,
        sshTree: entries,
        sshChildCache: {},
      });
      get().pushToast('success', `SSH conectado a ${profile.username}@${profile.host}`);
    } catch (err) {
      const msg = String(err);
      set({ sshConnecting: false, sshConnected: false, sshError: msg, sshTree: [] });
      get().pushToast('error', `SSH: ${msg}`);
    }
  },

  connectSshAsWorkspace: async (profileId, overrideFolder) => {
    const dirtyRoot = get().workspaceRoot;
    if (dirtyRoot) {
      await get().saveAllDirtyFiles(true);
    }
    set({
      view: 'editor',
      ideSidebarTab: 'explorer',
      workspaceRoot: null,
      sshWorkspaceMode: true,
    });
    await get().connectSshProfile(profileId, overrideFolder);
  },

  disconnectSsh: () => {
    void sshDisconnectSession();
    set({
      sshConnected: false,
      sshConnecting: false,
      sshWorkspaceMode: false,
      sshTree: [],
      sshChildCache: {},
      sshError: null,
    });
  },

  setSshFolder: async (folderPath) => {
    const id = get().activeSshProfileId;
    if (!id) return;
    await get().connectSshProfile(id, folderPath);
  },

  refreshSshTree: async () => {
    const s = get();
    if (!s.activeSshProfileId || !s.sshConnected) return;
    const profile = s.sshProfiles.find((p) => p.id === s.activeSshProfileId);
    if (!profile) return;
    try {
      const entries = await sshListDir(profile, s.sshCurrentFolder);
      set({ sshTree: entries, sshChildCache: {} });
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  expandSshDir: async (dirPath) => {
    const s = get();
    const profile = s.sshProfiles.find((p) => p.id === s.activeSshProfileId);
    if (!profile || !s.sshConnected) return;
    try {
      const children = await sshListDir(profile, dirPath);
      set((state) => ({
        sshChildCache: { ...state.sshChildCache, [dirPath]: children },
      }));
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  createSshItem: async (fullPath, isDir) => {
    const s = get();
    const profile = s.sshProfiles.find((p) => p.id === s.activeSshProfileId);
    if (!profile || !s.sshConnected) return;
    try {
      await sshCreateEntry(profile, fullPath, isDir);
      await get().refreshSshTree();
      if (!isDir) {
        await get().openWorkspaceFile(makeSshUri(profile.id, fullPath));
      }
      get().pushToast('success', `${isDir ? 'Carpeta remota' : 'Archivo remoto'} creado`);
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  renameSshItem: async (oldPath, newPath) => {
    const s = get();
    const profile = s.sshProfiles.find((p) => p.id === s.activeSshProfileId);
    if (!profile || !s.sshConnected) return;
    try {
      await sshRenameEntry(profile, oldPath, newPath);
      await get().refreshSshTree();
      get().pushToast('success', 'Renombrado en servidor SSH');
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  deleteSshItem: async (targetPath, isDir) => {
    const s = get();
    const profile = s.sshProfiles.find((p) => p.id === s.activeSshProfileId);
    if (!profile || !s.sshConnected) return;
    try {
      await sshDeleteEntry(profile, targetPath, isDir);
      get().closeWorkspaceTab(makeSshUri(profile.id, targetPath));
      await get().refreshSshTree();
      get().pushToast('info', 'Elemento remoto eliminado');
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  openSshTerminalPty: () => {
    const s = get();
    if (!s.activeSshProfileId) {
      get().pushToast('error', 'Selecciona un perfil SSH primero');
      return;
    }
    set((state) => ({
      consoleOpen: true,
      consoleTab: 'terminal',
      sshTerminalTrigger: state.sshTerminalTrigger + 1,
    }));
  },

  refreshMarketplace: async (query?: string, category?: string) => {
    const q = query ?? get().marketplaceQuery;
    const cat = category ?? get().marketplaceCategory;
    set({ marketplaceQuery: q, marketplaceCategory: cat });
    try {
      const res = await fetchMarketplaceExtensions(get().serverUrl, q, cat);
      set({ marketplaceExtensions: res.extensions });
    } catch {
      // ignore if offline
    }
  },

  installMarketplaceExt: async (slug) => {
    if (get().busyExtensionSlugs.includes(slug)) return;
    set((s) => ({ busyExtensionSlugs: [...s.busyExtensionSlugs, slug] }));
    try {
      const res = await downloadMarketplaceExtension(get().serverUrl, slug);
      const rawFiles = res.extension.files_json;
      const files: Record<string, string> =
        typeof rawFiles === 'string'
          ? (JSON.parse(rawFiles) as Record<string, string>)
          : { ...(rawFiles ?? {}) };
      if (!files['zynk-extension.json']) {
        files['zynk-extension.json'] = JSON.stringify(res.extension.manifest_json ?? {}, null, 2);
      }
      await extInstallPackage(res.extension.slug, files);
      await get().reloadExtensions();
      void get().refreshMarketplace();
      get().pushToast('success', `Extensión instalada: ${res.extension.name}`);
    } catch (err) {
      get().pushToast('error', `Error instalando ${slug}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      set((s) => ({
        busyExtensionSlugs: s.busyExtensionSlugs.filter((item) => item !== slug),
      }));
    }
  },

  uninstallInstalledExt: async (slug) => {
    if (get().busyExtensionSlugs.includes(slug)) return;
    set((s) => ({ busyExtensionSlugs: [...s.busyExtensionSlugs, slug] }));
    try {
      await extUninstallPackage(slug);
      await get().reloadExtensions();
      void get().refreshMarketplace();
      get().pushToast('info', `Extensión desinstalada: ${slug}`);
    } catch (err) {
      get().pushToast('error', `Error desinstalando ${slug}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      set((s) => ({
        busyExtensionSlugs: s.busyExtensionSlugs.filter((item) => item !== slug),
      }));
    }
  },

  toggleExtensionEnabled: async (extId) => {
    const prev = get().disabledExtensionIds;
    const next = prev.includes(extId) ? prev.filter((id) => id !== extId) : [...prev, extId];
    set({ disabledExtensionIds: next });
    void dbSaveSetting('disabled_exts', JSON.stringify(next));
    await get().reloadExtensions();
  },

  createAndOpenExtension: async (params) => {
    const user = get().currentUser;
    const hadWorkspace = Boolean(get().workspaceRoot);
    const dir = await extCreateScaffold({
      extId: params.extId,
      name: params.name,
      author: user?.username ?? 'local-dev',
      description: params.description,
      templateKind: params.templateKind,
    });
    await get().reloadExtensions();
    if (!hadWorkspace && !dir.startsWith('web://')) {
      await get().openLocalFolder(dir);
    }
    get().pushToast('success', `Extensión instalada y activa: ${params.name}`);
  },

  publishInstalledExt: async (ext) => {
    const { serverUrl, authToken, pushToast } = get();
    if (!authToken) {
      pushToast('error', 'Inicia sesión en Social para publicar en el Marketplace');
      return;
    }
    try {
      await publishMarketplaceExtension(serverUrl, authToken, {
        slug: ext.manifest.id,
        name: ext.manifest.name,
        version: ext.manifest.version,
        description: ext.manifest.description,
        category: ext.manifest.category || 'commands',
        manifest: ext.manifest,
        files: ext.files,
      });
      await get().refreshMarketplace();
      pushToast('success', `Publicada en Marketplace: ${ext.manifest.name}`);
    } catch (err) {
      pushToast('error', String(err));
    }
  },

  removeMarketplaceExt: async (slug) => {
    const { serverUrl, authToken, pushToast } = get();
    if (!authToken) return;
    try {
      await deleteMarketplaceExtension(serverUrl, authToken, slug);
      await get().refreshMarketplace();
      pushToast('info', 'Extensión eliminada del Marketplace');
    } catch (err) {
      pushToast('error', String(err));
    }
  },

  probeLspServers: async () => {
    const [probes, tc] = await Promise.all([
      lspDetectServers().catch(() => []),
      detectToolchains().catch(() => []),
    ]);
    set({ lspServers: probes, toolchains: tc });
  },

  // ============== SOCIAL & CLOUD ==============
  loginSocial: async (login, password) => {
    const { serverUrl } = get();
    const res = await loginAccount(serverUrl, { login, password });
    set({ authToken: res.accessToken, currentUser: res.user });
    await dbSaveAuth(serverUrl, res.accessToken, JSON.stringify(res.user));
    await get().syncCloudProgress();
    await get().refreshSocialData();
    get().pushToast('success', `Conectado como @${res.user.username}`);
  },

  registerSocial: async (username, email, password) => {
    const { serverUrl } = get();
    const res = await registerAccount(serverUrl, { username, email, password, displayName: username });
    set({ authToken: res.accessToken, currentUser: res.user });
    await dbSaveAuth(serverUrl, res.accessToken, JSON.stringify(res.user));
    await get().syncCloudProgress();
    await get().refreshSocialData();
    get().pushToast('success', `Cuenta creada · Código amigo: ${res.user.friend_code}`);
  },

  logoutSocial: async () => {
    if (presenceHandle) {
      presenceHandle.close();
      presenceHandle = null;
    }
    const { serverUrl } = get();
    set({
      authToken: null,
      currentUser: null,
      friends: [],
      presenceUsers: [],
      achievements: [],
      snippetFeed: [],
    });
    await dbSaveAuth(serverUrl, null, null);
    get().pushToast('info', 'Sesión cerrada');
  },

  syncCloudProgress: async () => {
    const { serverUrl, authToken, completedMissionIds, filesByMission } = get();
    if (!authToken) return;
    const completions = completedMissionIds
      .map((id) => {
        const mission = INITIAL_MISSIONS.find((m) => m.id === id);
        if (!mission) return null;
        return {
          missionId: id,
          bestCode: filesByMission[id]?.[mission.solutionFilename] ?? mission.files[0].content,
        };
      })
      .filter((x): x is { missionId: string; bestCode: string } => Boolean(x));

    try {
      await syncProgress(serverUrl, authToken, completions);
    } catch {
      // silent if offline
    }
  },

  refreshSocialData: async () => {
    const { serverUrl, authToken } = get();
    if (!authToken) return;
    try {
      const [meRes, frRes, achRes, feedRes] = await Promise.all([
        fetchMe(serverUrl, authToken),
        fetchFriends(serverUrl, authToken),
        fetchAchievements(serverUrl, authToken),
        fetchSnippetFeed(serverUrl, authToken),
      ]);
      set({
        currentUser: meRes.user,
        friends: frRes.friends,
        achievements: achRes.achievements,
        snippetFeed: feedRes.snippets,
      });

      if (!presenceHandle) {
        presenceHandle = connectPresenceSocket(serverUrl, authToken, (users) => {
          set({ presenceUsers: users });
        });
      }
    } catch {
      // keep working offline
    }
  },

  sendFriendReq: async (query) => {
    const { serverUrl, authToken } = get();
    if (!authToken) throw new Error('Inicia sesión primero');
    await sendFriendRequest(serverUrl, authToken, query);
    await get().refreshSocialData();
    get().pushToast('success', 'Solicitud de amistad enviada');
  },

  acceptFriendReq: async (friendshipId) => {
    const { serverUrl, authToken } = get();
    if (!authToken) return;
    await acceptFriendRequest(serverUrl, authToken, friendshipId);
    await get().refreshSocialData();
    get().pushToast('success', 'Amigo añadido');
  },

  removeFriendReq: async (friendshipId) => {
    const { serverUrl, authToken } = get();
    if (!authToken) return;
    await removeFriend(serverUrl, authToken, friendshipId);
    await get().refreshSocialData();
  },

  shareMissionSnapshot: async () => {
    const { serverUrl, authToken, filesByMission, getActiveMission, pushToast } = get();
    if (!authToken) {
      pushToast('error', 'Conecta tu cuenta en Amigos para compartir snapshots');
      return null;
    }
    const m = getActiveMission();
    const files = m.files
      .filter((f) => !f.readOnly)
      .map((f) => ({ name: f.name, content: filesByMission[m.id]?.[f.name] ?? f.content }));

    const res = await createSnippet(serverUrl, authToken, {
      title: m.title,
      missionId: m.id,
      files,
    });
    await get().refreshSocialData();
    pushToast('success', `Snapshot compartido · Código: ${res.snippet.slug}`);
    return res.snippet.slug;
  },

  openSnippetBySlug: async (slug) => {
    const { serverUrl, pushToast } = get();
    try {
      const res = await fetchSnippetBySlug(serverUrl, slug.trim());
      set({ previewSnippet: res.snippet, view: 'social' });
    } catch (err) {
      pushToast('error', String(err));
    }
  },

  closeSnippetPreview: () => set({ previewSnippet: null }),

  loadFriendSolutions: async (missionId) => {
    const { serverUrl, authToken, pushToast } = get();
    if (!authToken) return;
    try {
      const res = await fetchFriendSolutions(serverUrl, authToken, missionId);
      set((s) => ({ friendSolutions: { ...s.friendSolutions, [missionId]: res.solutions } }));
    } catch (err) {
      pushToast('error', String(err));
    }
  },

  setCollabRoomId: (roomId) => set({ collabRoomId: roomId }),

  toggleConsole: () => set((s) => ({ consoleOpen: !s.consoleOpen })),
  toggleConsoleExpanded: () => set((s) => ({ consoleExpanded: !s.consoleExpanded })),
  setConsoleTab: (tab) => set({ consoleTab: tab, consoleOpen: true }),
  clearConsole: () => set({ consoleEntries: [] }),

  toggleZenMode: () =>
    set((s) => {
      const nextZen = !s.zenMode;
      return {
        zenMode: nextZen,
        leftPanelOpen: !nextZen,
        rightPanelOpen: !nextZen,
        editorRightOpen: !nextZen,
      };
    }),

  toggleLeftPanel: () => set((s) => ({ leftPanelOpen: !s.leftPanelOpen })),

  toggleRightPanel: (tab) =>
    set((s) => {
      if (tab && s.rightPanelOpen && s.rightTab !== tab) return { rightTab: tab };
      if (tab && !s.rightPanelOpen) return { rightPanelOpen: true, rightTab: tab };
      return { rightPanelOpen: !s.rightPanelOpen };
    }),

  setRightTab: (tab) => set({ rightTab: tab, rightPanelOpen: true }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),

  unlockNextHint: () =>
    set((state) => {
      const mission = state.getActiveMission();
      const current = state.unlockedHintsByMission[mission.id] ?? 0;
      if (current >= mission.hints.length) return state;
      return {
        unlockedHintsByMission: {
          ...state.unlockedHintsByMission,
          [mission.id]: current + 1,
        },
      };
    }),

  pushToast: (tone, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts, { id, tone, message }] }));
    setTimeout(() => get().dismissToast(id), 3200);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

// Auto-persist open tabs, active file, split layout and sidebar state per workspace
useZynkStore.subscribe((state, prev) => {
  if (isRestoringWorkspaceSession || !state.workspaceRoot) return;
  const changed =
    state.workspaceRoot !== prev.workspaceRoot ||
    state.workspaceOpenFiles !== prev.workspaceOpenFiles ||
    state.workspaceActiveFile !== prev.workspaceActiveFile ||
    state.workspacePreviewFile !== prev.workspacePreviewFile ||
    state.workspaceSplitOpenFiles !== prev.workspaceSplitOpenFiles ||
    state.workspaceSplitFile !== prev.workspaceSplitFile ||
    state.ideSidebarTab !== prev.ideSidebarTab ||
    state.focusedEditorGroup !== prev.focusedEditorGroup;
  if (!changed) return;

  if (sessionSaveTimer) clearTimeout(sessionSaveTimer);
  const rootSnapshot = state.workspaceRoot;
  const payload: WorkspaceSessionSnapshot = {
    openFiles: state.workspaceOpenFiles.filter((p) => !p.startsWith('ssh://')),
    activeFile:
      state.workspaceActiveFile && !state.workspaceActiveFile.startsWith('ssh://')
        ? state.workspaceActiveFile
        : null,
    previewFile: state.workspacePreviewFile,
    splitOpenFiles: state.workspaceSplitOpenFiles.filter((p) => !p.startsWith('ssh://')),
    splitActiveFile:
      state.workspaceSplitFile && !state.workspaceSplitFile.startsWith('ssh://')
        ? state.workspaceSplitFile
        : null,
    ideSidebarTab: state.ideSidebarTab,
    focusedEditorGroup: state.focusedEditorGroup,
  };
  sessionSaveTimer = setTimeout(() => {
    const key = hashWorkspaceSessionKey(rootSnapshot);
    const json = JSON.stringify(payload);
    useZynkStore.setState((s) => ({
      persistedSettings: { ...s.persistedSettings, [key]: json },
    }));
    void dbSaveSetting(key, json);
  }, 220);
});

export { INITIAL_TRACKS, INITIAL_MISSIONS };
