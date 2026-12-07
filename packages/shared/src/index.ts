export type MissionType =
  | 'coding_challenge'
  | 'bug_hunt'
  | 'visual_logic'
  | 'audit_ai';

export interface MissionTestCase {
  id: string;
  label: string;
  passed: boolean;
  error?: string;
}

export interface MissionFile {
  name: string;
  language:
    | 'typescript'
    | 'javascript'
    | 'html'
    | 'css'
    | 'python'
    | 'sql'
    | 'json'
    | 'markdown';
  content: string;
  readOnly?: boolean;
}

export interface PredictQuestion {
  snippet: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface FlowNodeDef {
  id: string;
  label: string;
  kind: 'input' | 'branch' | 'action';
  x: number;
  y: number;
  codeHint?: string;
}

export interface FlowEdgeDef {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface MissionDefinition {
  id: string;
  trackId: string;
  order: number;
  type: MissionType;
  title: string;
  estimatedMinutes: number;
  conceptSummaryMd: string;
  predictQuestion?: PredictQuestion;
  files: MissionFile[];
  testsSummary: { id: string; label: string }[];
  hints: string[];
}

export interface TrackSummary {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  languageBadge?: string;
  totalMissions: number;
  completedMissions: number;
}

export interface ConsoleEntry {
  id: string;
  level: 'stdout' | 'stderr' | 'system' | 'pass' | 'fail';
  text: string;
  timestamp: string;
}

export interface WorkspaceTreeEntry {
  name: string;
  path: string;
  isDir: boolean;
  children: WorkspaceTreeEntry[];
}

export interface GitSummary {
  isRepo: boolean;
  branch: string;
  changedFiles: number;
  summaryLines: string[];
}

export interface ServerUser {
  id: string;
  username: string;
  email: string;
  display_name: string;
  friend_code: string;
  xp: number;
  current_streak: number;
}

export interface FriendRecord {
  friendship_id: string;
  status: 'pending' | 'accepted';
  requester_id: string;
  friend_user_id: string;
  username: string;
  display_name: string;
  friend_code: string;
  xp: number;
  current_streak: number;
}

export interface PresenceUser {
  userId: string;
  username: string;
  status: string;
  missionId?: string;
  missionTitle?: string;
}

export interface AchievementItem {
  key: string;
  name: string;
  description: string;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface SharedSnippetSummary {
  slug: string;
  title: string;
  mission_id: string | null;
  created_at: string;
  username: string;
  display_name: string;
}

export interface SharedSnippetDetail {
  slug: string;
  title: string;
  mission_id: string | null;
  files_json: { name: string; content: string }[];
  views: number;
  created_at: string;
  author: { username: string; display_name: string } | null;
}

export interface FriendSolution {
  username: string;
  display_name: string;
  best_code: string;
  completed_at: string;
}

export interface AiTutorConfig {
  provider: 'none' | 'ollama' | 'groq' | 'gemini' | 'github_models' | 'claude' | 'openai_compatible';
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface DiscoveredSkill {
  name: string;
  path: string;
  source: string;
  preview: string;
}

export interface WorkspaceExtensionsScan {
  skills: DiscoveredSkill[];
  rulesFiles: string[];
  mcpConfigRaw: string | null;
}

export interface WorkspaceSearchMatch {
  path: string;
  line: number;
  column: number;
  preview: string;
}

export interface WorkspaceContextFile {
  path: string;
  content: string;
}

export interface CodeSnippetFile {
  name: string;
  path: string;
  rawJson: string;
}

export interface RecentWorkspaceEntry {
  path: string;
  name: string;
  lastOpenedAt: string;
}

export interface McpServerSummary {
  name: string;
  command: string;
  args: string[];
  sourceFile: string;
}

export interface McpToolInfo {
  name: string;
  description?: string | null;
  inputSchema?: unknown;
}

export interface GitBranchList {
  current: string;
  branches: string[];
}

export interface ZynkExtensionManifest {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  category: string;
  permissions: string[];
  main?: string | null;
  contributes?: {
    themes?: string[];
    iconPacks?: string[];
    snippets?: string[];
    skills?: string[];
    commands?: { id: string; title: string; shortcut?: string }[];
  } | null;
}

export interface InstalledZynkExtension {
  manifest: ZynkExtensionManifest;
  installDir: string;
  scope: 'global' | 'workspace' | 'web' | string;
  mainCode?: string | null;
  files: Record<string, string>;
}

export interface MarketplaceExtensionRecord {
  id: string;
  slug: string;
  name: string;
  author_username: string;
  version: string;
  description: string;
  category: string;
  manifest_json: ZynkExtensionManifest;
  files_json?: Record<string, string>;
  downloads: number;
  created_at: string;
}

export interface GlobalSkillEntry {
  name: string;
  path: string;
  source: string;
  preview: string;
}

export interface TimeMachineEntry {
  id: string;
  createdAtMs: number;
  reason: string;
  size: number;
}

export interface LspServerProbe {
  id: string;
  language: string;
  command: string;
  available: boolean;
}

export interface LspSymbolInfo {
  name: string;
  kind: number;
  line: number;
}

export interface HttpClientResponse {
  status: number;
  durationMs: number;
  headersRaw: string;
  body: string;
}

export interface GitIdentity {
  name: string;
  email: string;
}

export interface GithubUserProfile {
  login: string;
  name?: string | null;
  avatarUrl: string;
}

export interface GithubRepoSummary {
  fullName: string;
  cloneUrl: string;
  private: boolean;
  defaultBranch: string;
  updatedAt: string;
}

export interface AiImageAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataBase64: string;
  previewUrl: string;
}

export type AutoSaveMode = 'off' | 'afterDelay' | 'onFocusChange' | 'onWindowChange';

export interface IdeSettings {
  autoSave: AutoSaveMode;
  autoSaveDelayMs: number;
  fontSize: number;
  fontFamily: string;
  tabSize: number;
  wordWrap: 'on' | 'off';
  minimap: boolean;
  lineNumbers: 'on' | 'off' | 'relative';
  formatOnSave: boolean;
  smoothScrolling: boolean;
  cursorBlinking: 'blink' | 'smooth' | 'phase' | 'expand' | 'solid';
  bracketPairColorization: boolean;
  terminalFontSize: number;
  terminalCursorStyle: 'block' | 'underline' | 'bar';
  terminalShell: 'auto' | 'powershell' | 'cmd' | 'git-bash';
  defaultFileOpenTarget: 'active' | 'splitRight';
  keepTabsOpen: boolean;
  trimTrailingWhitespace: boolean;
  insertFinalNewline: boolean;
  confirmDelete: boolean;
}

export interface GitCommitEntry {
  hash: string;
  shortHash: string;
  author: string;
  relativeDate: string;
  message: string;
}

export interface GitAheadBehind {
  ahead: number;
  behind: number;
  hasRemote: boolean;
  remoteUrl: string | null;
}

export interface SshProfile {
  id: string;
  name: string;
  host: string;
  port: number;
  username: string;
  authMethod: 'key' | 'password';
  privateKeyPath: string;
  password: string;
  remoteFolder: string;
}

export interface ExtensionLogEntry {
  id: string;
  extId: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  timestamp: string;
}

export interface ExtensionStatusBadge {
  extId: string;
  label: string;
  commandId?: string;
  tooltip?: string;
}

export interface ExtensionEditorAction {
  extId: string;
  commandId: string;
  title: string;
}

export interface GitCommitFileChange {
  status: string;
  path: string;
}

export interface WorkspaceProblemItem {
  id: string;
  filePath: string;
  fileName: string;
  severity: 'error' | 'warning';
  message: string;
  code?: string;
  line: number;
  column: number;
}

export interface ToolchainProbe {
  id: string;
  name: string;
  command: string;
  available: boolean;
}

export type LanguageCode = 'es' | 'en' | 'fr' | 'pt' | 'de';
