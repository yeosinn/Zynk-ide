import { create } from 'zustand';
import type {
  AchievementItem,
  AiTutorConfig,
  ConsoleEntry,
  CodeSnippetFile,
  FriendRecord,
  FriendSolution,
  GitBranchList,
  GitIdentity,
  GithubRepoSummary,
  GithubUserProfile,
  GitSummary,
  GlobalSkillEntry,
  InstalledZynkExtension,
  LspServerProbe,
  MarketplaceExtensionRecord,
  McpServerSummary,
  MissionTestCase,
  PresenceUser,
  RecentWorkspaceEntry,
  ServerUser,
  SharedSnippetDetail,
  SharedSnippetSummary,
  WorkspaceExtensionsScan,
  WorkspaceSearchMatch,
  WorkspaceTreeEntry,
} from '@zynkide/shared';
import { INITIAL_MISSIONS, INITIAL_TRACKS, type ExtendedMission } from './curriculum';
import {
  BUILTIN_THEMES,
  applyThemeCss,
  parseVsCodeThemeJson,
  type ZynkThemeDefinition,
} from './themes';
import {
  registerMonacoTheme,
  registerWorkspaceSnippets,
  syncWorkspaceContextToMonaco,
} from './monacoSetup';
import {
  getActiveMonacoSelection,
  insertAtActiveMonacoCursor,
  replaceActiveMonacoSelection,
} from '../components/ZynkMonacoEditor';
import { activateZynkExtensions, type ExtensionRegisteredCommand } from './extensionHost';
import { VIRTUAL_DEMO_ROOT } from './virtualWorkspace';
import {
  createProjectFromTemplate,
  createWorkspaceEntry,
  dbListRecentWorkspaces,
  dbLoadSnapshot,
  dbRecordRecentWorkspace,
  dbRemoveRecentWorkspace,
  dbSaveAuth,
  dbSaveMissionNote,
  dbSaveMissionProgress,
  dbSaveSetting,
  deleteWorkspaceEntry,
  extCreateScaffold,
  extInstallPackage,
  extListInstalled,
  extScanGlobalAntigravity,
  extUninstallPackage,
  getAppInfo,
  gitCheckoutBranch,
  gitCloneRepo,
  gitFileDiff,
  gitGetIdentity,
  githubListUserRepos,
  githubVerifyPat,
  gitInitAndCommit,
  gitListBranches,
  gitPullRepo,
  gitPushRepo,
  gitSetIdentity,
  gitStageFile,
  gitWorkspaceStatus,
  isTauriEnvironment,
  listWorkspaceTree,
  loadWebSetting,
  loadWorkspaceSnippets,
  loadWorkspaceTsContext,
  lspDetectServers,
  mcpListServers,
  pickWorkspaceFolder,
  readWorkspaceFile,
  renameWorkspaceEntry,
  runJsSandbox,
  runMissionTests,
  runTerminalCommand,
  runWorkspaceFile,
  saveAiCheckpoint,
  scanWorkspaceExtensions,
  searchWorkspaceFiles,
  startLongProcess,
  stopLongProcess,
  tmSaveSnapshot,
  writeWorkspaceFile,
  type AppInfo,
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
export type ConsoleTab = 'output' | 'tests' | 'terminal';

export interface ToastItem {
  id: string;
  tone: 'info' | 'success' | 'error';
  message: string;
}

const DEFAULT_SERVER_URL =
  import.meta.env.VITE_API_URL || 'https://apide.zynkapp.es';

const DEFAULT_AI_CONFIG: AiTutorConfig = {
  provider: 'none',
  baseUrl: 'http://localhost:11434',
  model: 'qwen2.5-coder:7b',
  apiKey: '',
};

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
  themeId: string;
  themes: ZynkThemeDefinition[];
  appInfo: AppInfo | null;
  settingsOpen: boolean;

  // Editor & IDE customization telemetry
  iconStyle: 'colored' | 'mono';
  pureCodeMode: boolean;
  aiPanelWidth: number;
  cursorPosition: { line: number; column: number };
  diagnostics: { errors: number; warnings: number };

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
  workspaceSplitFile: string | null;
  workspaceFileContents: Record<string, string>;
  workspaceSavedContents: Record<string, string>;
  workspaceScripts: { name: string; command: string; source: 'npm' | 'cargo' }[];
  pendingRevealLocation: { filePath: string; line: number; column: number } | null;
  searchQuery: string;
  searchCaseSensitive: boolean;
  searchResults: WorkspaceSearchMatch[];
  gitSummary: GitSummary | null;
  gitBranches: GitBranchList | null;
  gitDiffPreview: { filePath: string; targetAbsPath?: string; original: string; current: string } | null;
  gitIdentity: GitIdentity;
  githubPat: string | null;
  githubUser: GithubUserProfile | null;
  githubRepos: GithubRepoSummary[];
  processRunning: boolean;
  editorRightOpen: boolean;
  lastAiRollback: { filePath: string; previousContent: string } | null;
  quickOpenOpen: boolean;
  gitCloneOpen: boolean;
  timeMachineOpen: boolean;
  livePreviewOpen: boolean;
  livePreviewUrl: string;
  workspaceCollabRoomId: string | null;
  extensionOutputModal: { title: string; content: string } | null;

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
  marketplaceExtensions: MarketplaceExtensionRecord[];
  lspServers: LspServerProbe[];
  mcpServers: McpServerSummary[];
  loadedSnippetsCount: number;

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

  // AI Config
  aiConfig: AiTutorConfig;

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
  enterIdeFromLanding: () => void;
  setThemeById: (id: string) => void;
  setExtensionOutputModal: (modal: { title: string; content: string } | null) => void;
  checkForAppUpdates: (silent?: boolean) => Promise<void>;
  installAppUpdate: () => Promise<void>;
  saveGitIdentity: (name: string, email: string) => Promise<void>;
  connectGithubPat: (token: string) => Promise<void>;
  disconnectGithubPat: () => Promise<void>;
  renameWorkspaceItem: (oldPath: string, newRelPath: string) => Promise<void>;
  setIconStyle: (style: 'colored' | 'mono') => void;
  setPureCodeMode: (enabled: boolean) => void;
  setAiPanelWidth: (width: number) => void;
  cycleTheme: () => void;
  importVsCodeTheme: (rawJson: string) => void;
  getActiveTheme: () => ZynkThemeDefinition;
  setCursorPosition: (line: number, column: number) => void;
  setDiagnostics: (errors: number, warnings: number) => void;
  setSettingsOpen: (open: boolean) => void;
  setQuickOpenOpen: (open: boolean) => void;
  setGitCloneOpen: (open: boolean) => void;
  setTimeMachineOpen: (open: boolean) => void;
  setLivePreviewOpen: (open: boolean) => void;
  setLivePreviewUrl: (url: string) => void;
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
  getActiveMission: () => ExtendedMission;

  // Workspace IDE
  setIdeSidebarTab: (tab: IdeSidebarTab) => void;
  setLearnSubView: (sub: LearnSubView) => void;
  openLocalFolder: (explicitPath?: string) => Promise<void>;
  openDemoWorkspace: () => Promise<void>;
  closeWorkspace: () => void;
  removeRecentWorkspace: (path: string) => Promise<void>;
  createTemplateProject: (name: string, templateId: string) => Promise<void>;
  refreshWorkspaceTree: () => Promise<void>;
  openWorkspaceFile: (filePath: string) => Promise<void>;
  createWorkspaceItem: (name: string, isDir: boolean) => Promise<void>;
  deleteWorkspaceItem: (targetPath: string) => Promise<void>;
  closeWorkspaceTab: (filePath: string) => void;
  setWorkspaceActiveFile: (filePath: string) => void;
  setWorkspaceSplitFile: (filePath: string | null) => void;
  openInSplit: (filePath: string) => Promise<void>;
  restoreTimeMachineVersion: (snapshotContent: string) => Promise<void>;
  clearPendingRevealLocation: () => void;
  runWorkspaceSearch: (query: string, caseSensitive?: boolean) => Promise<void>;
  openSearchMatch: (match: WorkspaceSearchMatch) => Promise<void>;
  openGitDiff: (relPath: string) => Promise<void>;
  closeGitDiff: () => void;
  cloneGithubRepo: (urlOrSlug: string, branch?: string, shallow?: boolean) => Promise<void>;
  pullWorkspaceGit: () => Promise<void>;
  pushWorkspaceGit: () => Promise<void>;
  checkoutGitBranch: (branchName: string, createNew: boolean) => Promise<void>;
  stageWorkspaceFile: (relPath: string, stage: boolean) => Promise<void>;
  updateWorkspaceFileContent: (content: string) => void;
  saveCurrentWorkspaceFile: () => Promise<void>;
  runCurrentWorkspaceFile: () => Promise<void>;
  execTerminalCommand: (cmd: string) => Promise<void>;
  toggleLongRunningProcess: () => Promise<void>;
  appendConsoleLog: (level: ConsoleEntry['level'], text: string) => void;
  commitWorkspaceGit: (message: string) => Promise<void>;
  toggleEditorRightPanel: () => void;
  applyAiPatchToWorkspace: (newCode: string) => Promise<void>;
  rollbackLastAiPatch: () => Promise<void>;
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
    templateKind: 'plugin-js' | 'skill-mcp' | 'theme-snippets';
  }) => Promise<void>;
  publishInstalledExt: (ext: InstalledZynkExtension) => Promise<void>;
  removeMarketplaceExt: (slug: string) => Promise<void>;
  probeLspServers: () => Promise<void>;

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
  ideSidebarTab: 'explorer',
  learnSubView: 'overview',
  themeId: 'zynk-obsidian',
  themes: BUILTIN_THEMES,
  appInfo: null,
  settingsOpen: false,

  iconStyle: 'colored',
  pureCodeMode: false,
  aiPanelWidth: 320,
  cursorPosition: { line: 1, column: 1 },
  diagnostics: { errors: 0, warnings: 0 },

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

  workspaceRoot: null,
  recentWorkspaces: [],
  workspaceTree: [],
  workspaceOpenFiles: [],
  workspaceActiveFile: null,
  workspaceSplitFile: null,
  workspaceFileContents: {},
  workspaceSavedContents: {},
  workspaceScripts: [],
  pendingRevealLocation: null,
  searchQuery: '',
  searchCaseSensitive: false,
  searchResults: [],
  gitSummary: null,
  gitBranches: null,
  gitDiffPreview: null,
  gitIdentity: { name: '', email: '' },
  githubPat: null,
  githubUser: null,
  githubRepos: [],
  processRunning: false,
  editorRightOpen: true,
  lastAiRollback: null,
  quickOpenOpen: false,
  gitCloneOpen: false,
  timeMachineOpen: false,
  livePreviewOpen: false,
  livePreviewUrl: 'http://localhost:4100',
  workspaceCollabRoomId: null,
  extensionOutputModal: null,
  updateAvailable: null,
  updateDownloading: false,
  updateCheckedOnce: false,

  workspaceExtensions: null,
  activeSkillNames: [],
  globalAntigravitySkills: [],
  installedExtensions: [],
  disabledExtensionIds: [],
  extensionCommands: [],
  marketplaceExtensions: [],
  lspServers: [],
  mcpServers: [],
  loadedSnippetsCount: 0,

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
    const [info, snap, recent, globalSkills, lsp, gitIdentity] = await Promise.all([
      getAppInfo(),
      dbLoadSnapshot(),
      dbListRecentWorkspaces().catch(() => []),
      extScanGlobalAntigravity().catch(() => []),
      lspDetectServers().catch(() => []),
      gitGetIdentity().catch(() => ({ name: '', email: '' })),
    ]);

    if (snap) {
      const savedThemeId = snap.settings.theme_id || 'zynk-obsidian';
      const foundTheme =
        get().themes.find((t) => t.id === savedThemeId) ?? BUILTIN_THEMES[0];
      applyThemeCss(foundTheme);

      let aiCfg = DEFAULT_AI_CONFIG;
      if (snap.settings.ai_config) {
        try {
          aiCfg = { ...DEFAULT_AI_CONFIG, ...JSON.parse(snap.settings.ai_config) };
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

      set({
        appInfo: info,
        recentWorkspaces: recent,
        globalAntigravitySkills: globalSkills,
        lspServers: lsp,
        gitIdentity,
        githubPat: ghPat,
        githubUser: ghUser,
        themeId: foundTheme.id,
        iconStyle: snap.settings.icon_style === 'mono' ? 'mono' : 'colored',
        pureCodeMode: snap.settings.pure_code_mode === 'true',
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
          webAi = { ...DEFAULT_AI_CONFIG, ...JSON.parse(savedWebAi) };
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

      set({
        appInfo: info,
        recentWorkspaces: recent,
        globalAntigravitySkills: globalSkills,
        lspServers: lsp,
        gitIdentity,
        githubPat: webGhPat,
        githubUser: webGhUser,
        themeId: webTheme.id,
        iconStyle: loadWebSetting('icon_style') === 'mono' ? 'mono' : 'colored',
        pureCodeMode: loadWebSetting('pure_code_mode') === 'true',
        editorRightOpen: loadWebSetting('ai_panel_open') !== 'false',
        disabledExtensionIds: webDisabled,
        serverUrl: DEFAULT_SERVER_URL,
        aiConfig: webAi,
      });

      if (webGhPat) {
        void githubListUserRepos(webGhPat)
          .then((repos) => set({ githubRepos: repos }))
          .catch(() => {});
      }
    }

    await get().reloadExtensions();
    void get().refreshMarketplace();
    if (isTauriEnvironment()) {
      void get().checkForAppUpdates(true);
    }
  },

  enterIdeFromLanding: () => {
    try {
      window.localStorage.setItem('zynk_entered_ide', '1');
    } catch {
      // ignore
    }
    set({ view: 'editor' });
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
        get().pushToast(
          'info',
          err instanceof Error ? err.message : 'No hay releases firmadas publicadas todavía'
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

  setAiPanelWidth: (width) => {
    set({ aiPanelWidth: Math.min(560, Math.max(250, width)) });
  },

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
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setQuickOpenOpen: (open) => set({ quickOpenOpen: open }),
  setGitCloneOpen: (open) => set({ gitCloneOpen: open }),
  setTimeMachineOpen: (open) => set({ timeMachineOpen: open }),
  setLivePreviewOpen: (open) => set({ livePreviewOpen: open }),
  setLivePreviewUrl: (url) => set({ livePreviewUrl: url }),
  setWorkspaceCollabRoomId: (roomId) => set({ workspaceCollabRoomId: roomId }),

  saveAiConfig: async (cfg) => {
    set({ aiConfig: cfg });
    await dbSaveSetting('ai_config', JSON.stringify(cfg));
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
    const code =
      state.filesByMission[mission.id]?.[mission.solutionFilename] ?? mission.files[0].content;

    set({ isRunning: true, consoleOpen: true, consoleTab: 'output' });
    const now = new Date().toLocaleTimeString();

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
    const code =
      state.filesByMission[mission.id]?.[mission.solutionFilename] ?? mission.files[0].content;

    set({ isRunning: true, consoleOpen: true, consoleTab: 'tests' });
    const now = new Date().toLocaleTimeString();

    try {
      const { exec, results } = await runMissionTests(
        mission.id,
        mission.solutionFilename,
        code,
        mission.testHarness,
        mission.evaluateFallback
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

  closeWorkspace: () =>
    set({
      workspaceRoot: null,
      workspaceTree: [],
      workspaceOpenFiles: [],
      workspaceActiveFile: null,
      workspaceSplitFile: null,
      workspaceFileContents: {},
      workspaceSavedContents: {},
      workspaceScripts: [],
      gitSummary: null,
      gitBranches: null,
      gitDiffPreview: null,
      searchResults: [],
      workspaceExtensions: null,
      mcpServers: [],
      loadedSnippetsCount: 0,
      livePreviewOpen: false,
      workspaceCollabRoomId: null,
    }),

  removeRecentWorkspace: async (path) => {
    await dbRemoveRecentWorkspace(path);
    const recent = await dbListRecentWorkspaces().catch(() => []);
    set({ recentWorkspaces: recent });
  },

  openLocalFolder: async (explicitPath) => {
    try {
      const folder = explicitPath ?? (await pickWorkspaceFolder());
      if (!folder) return;
      const folderName =
        folder === VIRTUAL_DEMO_ROOT
          ? 'Zynk Starter (Demo Web)'
          : folder.startsWith('virtual://')
            ? folder.slice('virtual://'.length)
            : folder.split(/[/\\]/).pop() || folder;

      const [tree, gitSummary, gitBranches, extScan, mcpServers, tsContext, snippets] =
        await Promise.all([
          listWorkspaceTree(folder),
          gitWorkspaceStatus(folder),
          gitListBranches(folder).catch(() => null),
          scanWorkspaceExtensions(folder),
          mcpListServers(folder).catch(() => []),
          loadWorkspaceTsContext(folder).catch(() => []),
          loadWorkspaceSnippets(folder).catch(() => []),
        ]);

      syncWorkspaceContextToMonaco(tsContext);

      // Extract npm scripts & Cargo shortcuts automatically
      const scripts: { name: string; command: string; source: 'npm' | 'cargo' }[] = [];
      const pkgCtx = tsContext.find((f) => f.path === 'package.json');
      if (pkgCtx) {
        try {
          const pkg = JSON.parse(pkgCtx.content) as { scripts?: Record<string, string> };
          for (const key of Object.keys(pkg.scripts ?? {})) {
            scripts.push({ name: key, command: `npm run ${key}`, source: 'npm' });
          }
        } catch {
          // ignore
        }
      }
      if (tree.some((e) => !e.isDir && e.name === 'Cargo.toml')) {
        scripts.push(
          { name: 'cargo check', command: 'cargo check', source: 'cargo' },
          { name: 'cargo run', command: 'cargo run', source: 'cargo' },
          { name: 'cargo test', command: 'cargo test', source: 'cargo' }
        );
      }

      await dbRecordRecentWorkspace(folder, folderName).catch(() => {});
      const recent = await dbListRecentWorkspaces().catch(() => []);

      set({
        view: 'editor',
        ideSidebarTab: 'explorer',
        workspaceRoot: folder,
        recentWorkspaces: recent,
        workspaceTree: tree,
        workspaceOpenFiles: [],
        workspaceActiveFile: null,
        workspaceSplitFile: null,
        workspaceScripts: scripts,
        gitSummary,
        gitBranches,
        gitDiffPreview: null,
        searchResults: [],
        workspaceExtensions: extScan,
        activeSkillNames: extScan?.skills.map((s) => s.name) ?? [],
        mcpServers,
      });

      await get().reloadExtensions(snippets);

      // Open default entry file cleanly so editor is immediately ready
      const findStarter = (entries: WorkspaceTreeEntry[]): string | null => {
        const preferred = ['src/index.ts', 'index.ts', 'index.mjs', 'main.ts', 'src/main.rs', 'README.md'];
        const flat: string[] = [];
        const walk = (list: WorkspaceTreeEntry[]) => {
          for (const item of list) {
            if (item.isDir) walk(item.children);
            else flat.push(item.path);
          }
        };
        walk(entries);
        for (const p of preferred) {
          const hit = flat.find((f) => f.replace(/\\/g, '/').endsWith(p));
          if (hit) return hit;
        }
        return flat[0] ?? null;
      };
      const firstFile = findStarter(tree);
      if (firstFile) {
        await get().openWorkspaceFile(firstFile);
      }

      get().pushToast('info', `Proyecto abierto: ${folderName}`);
    } catch (err) {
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
      const [tree, gitSummary, gitBranches, extScan, mcpServers, tsContext, snippets] =
        await Promise.all([
          listWorkspaceTree(root),
          gitWorkspaceStatus(root),
          gitListBranches(root).catch(() => null),
          scanWorkspaceExtensions(root),
          mcpListServers(root).catch(() => []),
          loadWorkspaceTsContext(root).catch(() => []),
          loadWorkspaceSnippets(root).catch(() => []),
        ]);
      syncWorkspaceContextToMonaco(tsContext);

      const scripts: { name: string; command: string; source: 'npm' | 'cargo' }[] = [];
      const pkgCtx = tsContext.find((f) => f.path === 'package.json');
      if (pkgCtx) {
        try {
          const pkg = JSON.parse(pkgCtx.content) as { scripts?: Record<string, string> };
          for (const key of Object.keys(pkg.scripts ?? {})) {
            scripts.push({ name: key, command: `npm run ${key}`, source: 'npm' });
          }
        } catch {
          // ignore
        }
      }
      if (tree.some((e) => !e.isDir && e.name === 'Cargo.toml')) {
        scripts.push(
          { name: 'cargo check', command: 'cargo check', source: 'cargo' },
          { name: 'cargo run', command: 'cargo run', source: 'cargo' },
          { name: 'cargo test', command: 'cargo test', source: 'cargo' }
        );
      }

      set({
        workspaceTree: tree,
        workspaceScripts: scripts,
        gitSummary,
        gitBranches,
        workspaceExtensions: extScan,
        mcpServers,
      });
      await get().reloadExtensions(snippets);
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  openWorkspaceFile: async (filePath) => {
    const root = get().workspaceRoot;
    if (!root) return;
    const state = get();
    if (!state.workspaceOpenFiles.includes(filePath)) {
      try {
        const content = await readWorkspaceFile(root, filePath);
        set((s) => ({
          gitDiffPreview: null,
          workspaceOpenFiles: [...s.workspaceOpenFiles, filePath],
          workspaceActiveFile: filePath,
          workspaceFileContents: { ...s.workspaceFileContents, [filePath]: content },
          workspaceSavedContents: { ...s.workspaceSavedContents, [filePath]: content },
        }));
      } catch (err) {
        get().pushToast('error', String(err));
      }
    } else {
      set({ workspaceActiveFile: filePath, gitDiffPreview: null });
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
      const next = s.workspaceOpenFiles.filter((f) => f !== filePath);
      const nextActive =
        s.workspaceActiveFile === filePath ? (next[next.length - 1] ?? null) : s.workspaceActiveFile;
      return { workspaceOpenFiles: next, workspaceActiveFile: nextActive };
    }),

  setWorkspaceActiveFile: (filePath) => set({ workspaceActiveFile: filePath, gitDiffPreview: null }),

  setWorkspaceSplitFile: (filePath) => set({ workspaceSplitFile: filePath }),

  openInSplit: async (filePath) => {
    const root = get().workspaceRoot;
    if (!root) return;
    if (!(filePath in get().workspaceFileContents)) {
      try {
        const content = await readWorkspaceFile(root, filePath);
        set((s) => ({
          workspaceFileContents: { ...s.workspaceFileContents, [filePath]: content },
          workspaceSavedContents: { ...s.workspaceSavedContents, [filePath]: content },
          workspaceSplitFile: filePath,
        }));
      } catch (err) {
        get().pushToast('error', String(err));
        return;
      }
    } else {
      set({ workspaceSplitFile: filePath });
    }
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

  closeGitDiff: () => set({ gitDiffPreview: null }),

  updateWorkspaceFileContent: (content) =>
    set((s) => {
      if (!s.workspaceActiveFile) return s;
      return {
        workspaceFileContents: {
          ...s.workspaceFileContents,
          [s.workspaceActiveFile]: content,
        },
      };
    }),

  saveCurrentWorkspaceFile: async () => {
    const s = get();
    if (!s.workspaceRoot || !s.workspaceActiveFile) return;
    const content = s.workspaceFileContents[s.workspaceActiveFile];
    if (content === undefined) return;
    try {
      await writeWorkspaceFile(s.workspaceRoot, s.workspaceActiveFile, content);
      void tmSaveSnapshot(s.workspaceRoot, s.workspaceActiveFile, content, 'guardado (Ctrl+S)');
      set((state) => ({
        workspaceSavedContents: {
          ...state.workspaceSavedContents,
          [s.workspaceActiveFile!]: content,
        },
      }));
      void get().refreshWorkspaceTree();
      get().pushToast('success', 'Archivo guardado');
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  runCurrentWorkspaceFile: async () => {
    const s = get();
    if (!s.workspaceRoot || !s.workspaceActiveFile) return;
    await s.saveCurrentWorkspaceFile();
    set({ isRunning: true, consoleOpen: true, consoleTab: 'output' });
    const now = new Date().toLocaleTimeString();
    try {
      const res = await runWorkspaceFile(s.workspaceRoot, s.workspaceActiveFile);
      const name = s.workspaceActiveFile.split(/[/\\]/).pop() ?? s.workspaceActiveFile;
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
    } catch (err) {
      set({ isRunning: false });
      get().pushToast('error', String(err));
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
      if (res.stderr.trim()) get().appendConsoleLog('stderr', res.stderr.trim());
      await get().refreshWorkspaceTree();
    } catch (err) {
      get().appendConsoleLog('stderr', `[${now}] ${String(err)}`);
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

  appendConsoleLog: (level, text) =>
    set((s) => ({
      consoleEntries: [
        ...s.consoleEntries,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          level,
          text,
          timestamp: new Date().toLocaleTimeString(),
        },
      ].slice(-120),
    })),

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

  applyAiPatchToWorkspace: async (newCode) => {
    const s = get();
    if (!s.workspaceRoot || !s.workspaceActiveFile) return;
    const prev = s.workspaceFileContents[s.workspaceActiveFile] ?? '';
    try {
      await saveAiCheckpoint(s.workspaceRoot, s.workspaceActiveFile, prev);
      void tmSaveSnapshot(s.workspaceRoot, s.workspaceActiveFile, prev, 'antes de parche IA');
      await writeWorkspaceFile(s.workspaceRoot, s.workspaceActiveFile, newCode);
      set((state) => ({
        lastAiRollback: { filePath: s.workspaceActiveFile!, previousContent: prev },
        workspaceFileContents: {
          ...state.workspaceFileContents,
          [s.workspaceActiveFile!]: newCode,
        },
        workspaceSavedContents: {
          ...state.workspaceSavedContents,
          [s.workspaceActiveFile!]: newCode,
        },
      }));
      get().pushToast('success', 'Parche aplicado (Checkpoint guardado)');
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  rollbackLastAiPatch: async () => {
    const s = get();
    if (!s.workspaceRoot || !s.lastAiRollback) return;
    const { filePath, previousContent } = s.lastAiRollback;
    await writeWorkspaceFile(s.workspaceRoot, filePath, previousContent);
    set((state) => ({
      lastAiRollback: null,
      workspaceFileContents: { ...state.workspaceFileContents, [filePath]: previousContent },
      workspaceSavedContents: { ...state.workspaceSavedContents, [filePath]: previousContent },
    }));
    get().pushToast('info', 'Último parche IA revertido');
  },

  toggleSkillActive: (skillName) =>
    set((s) => ({
      activeSkillNames: s.activeSkillNames.includes(skillName)
        ? s.activeSkillNames.filter((n) => n !== skillName)
        : [...s.activeSkillNames, skillName],
    })),

  reloadExtensions: async (workspaceSnippetsOverride?: CodeSnippetFile[]) => {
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
        showToast: (tone, msg) => get().pushToast(tone, msg),
        showOutput: (title, content) => set({ extensionOutputModal: { title, content } }),
        runTask: (cmd) => void get().execTerminalCommand(cmd),
      });

      const wsSnippets =
        workspaceSnippetsOverride ??
        (s.workspaceRoot ? await loadWorkspaceSnippets(s.workspaceRoot).catch(() => []) : []);
      const snippetCount = registerWorkspaceSnippets([...wsSnippets, ...hostResult.contributedSnippets]);

      const mergedThemes = [
        ...BUILTIN_THEMES,
        ...hostResult.contributedThemes,
        ...s.themes.filter((t) => t.id.startsWith('custom-')),
      ];

      set({
        installedExtensions: installed,
        globalAntigravitySkills: globalSkills,
        extensionCommands: hostResult.commands,
        loadedSnippetsCount: snippetCount,
        themes: mergedThemes,
      });
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  refreshMarketplace: async (query = '', category = 'all') => {
    try {
      const res = await fetchMarketplaceExtensions(get().serverUrl, query, category);
      set({ marketplaceExtensions: res.extensions });
    } catch {
      // ignore if offline
    }
  },

  installMarketplaceExt: async (slug) => {
    try {
      const res = await downloadMarketplaceExtension(get().serverUrl, slug);
      await extInstallPackage(res.extension.slug, res.extension.files_json ?? {});
      await get().reloadExtensions();
      void get().refreshMarketplace();
      get().pushToast('success', `Extensión instalada: ${res.extension.name}`);
    } catch (err) {
      get().pushToast('error', String(err));
    }
  },

  uninstallInstalledExt: async (slug) => {
    try {
      await extUninstallPackage(slug);
      await get().reloadExtensions();
      get().pushToast('info', `Extensión desinstalada: ${slug}`);
    } catch (err) {
      get().pushToast('error', String(err));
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
    const dir = await extCreateScaffold({
      extId: params.extId,
      name: params.name,
      author: user?.username ?? 'local-dev',
      description: params.description,
      templateKind: params.templateKind,
    });
    await get().reloadExtensions();
    if (!dir.startsWith('web://')) {
      await get().openLocalFolder(dir);
    }
    get().pushToast('success', `Extensión creada: ${params.name}`);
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
    const probes = await lspDetectServers().catch(() => []);
    set({ lspServers: probes });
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

export { INITIAL_TRACKS, INITIAL_MISSIONS };
