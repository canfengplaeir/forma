export type BuiltInWidgetType =
  | 'checklist'
  | 'quiz'
  | 'flashcard'
  | 'slider-calc'
  | 'chart'
  | 'timeline'
  | 'compare'
  | 'mindmap'
  | 'pomodoro'
  | 'steps'
  | 'habit'
  | 'diagram'
  | 'code-lab'
  | 'math-plot'
  | 'sandbox';

export type WidgetType = BuiltInWidgetType | (string & {});

export interface ImageAttachment {
  id: string;
  name: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';
  /** Base64 Data URL (e.g. data:image/png;base64,...) */
  dataUrl: string;
  sizeBytes?: number;
}

export interface TextFileAttachment {
  id: string;
  name: string;
  mimeType: string;
  textContent: string;
  sizeBytes?: number;
}

export interface ToolCallRecord {
  id: string;
  name: string;
  argumentsJson: string;
  resultSummary?: string;
  status: 'running' | 'done' | 'error';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  /** Whether the user bookmarked / starred this message as a key insight */
  starred?: boolean;
  /** Thinking / Chain-of-Thought returned by DeepSeek V4/V4.1 reasoning_content */
  reasoningContent?: string;
  /** Agent tool executions invoked during this assistant turn */
  toolCalls?: ToolCallRecord[];
  /** Optional images attached to user messages (supported natively by deepseek-flash) */
  attachments?: ImageAttachment[];
  /** Optional text/code/markdown documents attached for study & Q&A */
  textAttachments?: TextFileAttachment[];
  createdAt: string;
  updatedAt: string;
  model?: string;
  thinkingDurationMs?: number;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    cacheHitTokens?: number;
    cacheMissTokens?: number;
  };
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  pinned?: boolean;
  /** User-assigned folder/topic tags (e.g. 学习 / 代码 / 英语 / 工作) */
  tags?: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface ChecklistWidgetState {
  kind: 'checklist';
  checkedIds: string[];
  /** User-added quick items persisted alongside AI-generated items */
  customItems?: Array<{ id: string; text: string; priority?: 'low' | 'medium' | 'high' }>;
  updatedAt: string;
}

export interface QuizWidgetState {
  kind: 'quiz';
  /** questionId -> selected option indices */
  answers: Record<string, number[]>;
  submitted: boolean;
  score?: number;
  total?: number;
  updatedAt: string;
}

export interface FlashcardWidgetState {
  kind: 'flashcard';
  currentIndex: number;
  /** cardId -> last rating (1=Again, 2=Hard, 3=Good, 4=Easy) */
  ratings: Record<string, 1 | 2 | 3 | 4>;
  updatedAt: string;
}

export interface SliderCalcWidgetState {
  kind: 'slider-calc';
  values: Record<string, number>;
  updatedAt: string;
}

export interface TimelineWidgetState {
  kind: 'timeline';
  completedStepIds: string[];
  updatedAt: string;
}

export interface PomodoroWidgetState {
  kind: 'pomodoro';
  completedSessions: number;
  updatedAt: string;
}

export interface StepsWidgetState {
  kind: 'steps';
  revealedCount: number;
  updatedAt: string;
}

export interface HabitWidgetState {
  kind: 'habit';
  /** habitId -> ISO date strings (YYYY-MM-DD) checked in */
  checkins: Record<string, string[]>;
  updatedAt: string;
}

export interface GenericWidgetState {
  kind: string;
  data: Record<string, unknown>;
  updatedAt: string;
}

export type WidgetState =
  | ChecklistWidgetState
  | QuizWidgetState
  | FlashcardWidgetState
  | SliderCalcWidgetState
  | TimelineWidgetState
  | PomodoroWidgetState
  | StepsWidgetState
  | HabitWidgetState
  | GenericWidgetState;

export interface PinnedWidget {
  id: string;
  widgetId: string;
  conversationId: string;
  messageId: string;
  widgetType: WidgetType;
  title: string;
  /** Original raw block payload so widget renders identically on Workspace */
  rawPayload: string;
  parsedData: unknown;
  pinnedAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type FsrsRating = 1 | 2 | 3 | 4;

export interface FlashcardRecord {
  id: string;
  sourceWidgetId?: string;
  deck: string;
  front: string;
  back: string;
  hint?: string;
  /** Spaced repetition scheduling state */
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  dueAt: string;
  lastReviewedAt?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface ErrorNote {
  id: string;
  sourceWidgetId?: string;
  topic: string;
  question: string;
  userAnswer: string;
  correctAnswer: string;
  explanation?: string;
  mastered: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface UserMemory {
  id: string;
  content: string;
  category: 'preference' | 'learning' | 'goal' | 'fact';
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface KnowledgeDoc {
  id: string;
  title: string;
  sourceType: 'pdf' | 'markdown' | 'text' | 'code';
  /** Extracted plain/markdown text content (synced as text, searchable via local BM25) */
  content: string;
  pageCount?: number;
  charCount: number;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type PluginPermission =
  | 'ui:widget'
  | 'workspace:read'
  | 'workspace:write'
  | 'ai:ask'
  | 'network:fetch'
  | 'notifications'
  | 'clipboard';

export interface PluginSettingField {
  key: string;
  label: string;
  type: 'string' | 'secret' | 'number' | 'boolean' | 'select';
  description?: string;
  placeholder?: string;
  defaultValue?: string | number | boolean;
  required?: boolean;
  options?: Array<{ label: string; value: string }>;
}

export interface PluginSlashCommand {
  /** e.g. "/cornell" */
  cmd: string;
  title: string;
  desc: string;
  prefix: string;
}

export interface PluginPaletteCommand {
  id: string;
  label: string;
  hint?: string;
  /** Prompt dispatched directly into chat when selected in Ctrl+K */
  prompt: string;
}

export interface PluginDeclarativeTool {
  name: string;
  description: string;
  /** Optional HTTP endpoint called when the LLM invokes this tool (supports {{arg}} & {{settings.key}}) */
  endpointUrl?: string;
  method?: 'GET' | 'POST';
  /** Optional HTTP headers (supports {{settings.key}} interpolation, e.g. Authorization: Bearer {{settings.apiKey}}) */
  headers?: Record<string, string>;
  /** Optional JSON body template for POST requests (supports {{arg}} & {{settings.key}}) */
  bodyTemplate?: string;
  /** Optional dot-path (e.g. "0.meanings" or "data.items") to extract concise JSON for the LLM */
  responsePath?: string;
  /** Optional allowlist of hostnames (e.g. ["api.dictionaryapi.dev", "wikipedia.org"]) */
  allowedDomains?: string[];
  /** Route outbound HTTP request through self-hosted Forma Server `/api/plugin/fetch` to bypass browser CORS */
  useServerProxy?: boolean;
  parametersSchema?: Record<string, unknown>;
}

export interface StudyActivityDay {
  /** YYYY-MM-DD */
  date: string;
  reviews: number;
  quizSubmitted: number;
  pomodoros: number;
  updatedAt: string;
}

export interface PromptTemplate {
  id: string;
  title: string;
  category: string;
  prompt: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface ProviderProfile {
  id: string;
  name: string;
  providerId: 'deepseek' | 'openai-compatible';
  baseUrl: string;
  apiKey: string;
  model: string;
  thinkingEnabled: boolean;
  reasoningEffort: ReasoningEffort;
}

export interface PluginThemeSpec {
  name: string;
  tagline?: string;
  swatches: [string, string, string];
  light: {
    bg: string;
    sidebar: string;
    surface: string;
    accent: string;
    glowA: string;
    glowB: string;
  };
  dark: {
    bg: string;
    sidebar: string;
    surface: string;
    accent: string;
    glowA: string;
    glowB: string;
  };
}

export interface PluginSettingsRecord {
  pluginId: string;
  values: Record<string, string | number | boolean>;
  updatedAt: string;
}

export interface McpToolSnapshot {
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpServerConfig {
  id: string;
  name: string;
  /** Streamable HTTP / JSON-RPC 2.0 MCP endpoint URL (e.g. https://mcp.example.com/mcp) */
  url: string;
  enabled: boolean;
  /** Route requests through self-hosted Forma Server `/api/mcp/proxy` to avoid browser CORS */
  useServerProxy: boolean;
  tools?: McpToolSnapshot[];
  lastConnectedAt?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

/**
 * User-installed / community-authored Forma Plugin package (`.forma-plugin.json`, Manifest v1/v2).
 * Supports 6 extension points: stateful sandboxed UI widgets, typed settings, `/` slash commands,
 * `Ctrl+K` palette actions, declarative HTTP Agent Tools, and system prompt directives.
 */
export interface UserComponentPlugin {
  id: string;
  manifestVersion?: 1 | 2;
  name: string;
  version?: string;
  author?: string;
  homepage?: string;
  license?: string;
  tags?: string[];
  category?: 'learning' | 'assistant' | 'tool' | 'workflow' | 'custom';
  /** Widget fence name (`iui:<widgetType>`). Empty string allowed for headless tool/workflow plugins. */
  widgetType: string;
  description: string;
  enabled: boolean;
  /** Schema & usage instruction appended to LLM system prompt */
  promptInstruction: string;
  /** Optional additional prompt rules for headless tool / workflow plugins */
  systemPromptSnippet?: string;
  /** Self-contained HTML/CSS/JS template reading `window.__FORMA_DATA__`, `window.__FORMA_STATE__`, `window.forma.*` */
  templateHtml: string;
  /** Sample JSON used by Plugin Center's live interactive preview */
  sampleData?: unknown;
  /** Declared runtime permissions shown to users and enforced by host bridge */
  permissions?: PluginPermission[];
  /** Auto-rendered settings schema; non-secret values sync across devices, secret fields stay local */
  settingsSchema?: PluginSettingField[];
  /** Optional slash commands automatically injected into Chat Composer's `/` menu */
  slashCommands?: PluginSlashCommand[];
  /** Optional commands injected into `Ctrl+K` Global Command Palette */
  paletteCommands?: PluginPaletteCommand[];
  /** Optional declarative tools exposed to Agent Tool Calling */
  tools?: PluginDeclarativeTool[];
  /** Optional Studio Theme preset contributed by a Theme Plugin */
  themePreset?: PluginThemeSpec;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface WorkspaceSnapshot {
  schemaVersion: 1;
  exportedAt: string;
  conversations: Record<string, Conversation>;
  widgetStates: Record<string, WidgetState>;
  pinnedWidgets: Record<string, PinnedWidget>;
  flashcards: Record<string, FlashcardRecord>;
  errorNotes: Record<string, ErrorNote>;
  memories: Record<string, UserMemory>;
  knowledgeDocs?: Record<string, KnowledgeDoc>;
  userPlugins?: Record<string, UserComponentPlugin>;
  pluginSettings?: Record<string, PluginSettingsRecord>;
  mcpServers?: Record<string, McpServerConfig>;
  studyActivity?: Record<string, StudyActivityDay>;
  promptTemplates?: Record<string, PromptTemplate>;
}

export type ReasoningEffort = 'none' | 'low' | 'high' | 'max';

export type ConnectionMode = 'standalone' | 'server';

export interface ProviderConfig {
  providerId: 'deepseek' | 'openai-compatible';
  apiKey: string;
  baseUrl: string;
  model: string;
  thinkingEnabled: boolean;
  reasoningEffort: ReasoningEffort;
  temperature: number;
}

export interface ServerSyncConfig {
  enabled: boolean;
  /** Supports IPv4 (http://1.2.3.4:8787) and IPv6 (http://[240e:...]:8787) or HTTPS domain */
  serverUrl: string;
  authToken: string;
  useServerForChat: boolean;
}

export interface GitSyncConfig {
  enabled: boolean;
  mode: 'github-api' | 'server-git';
  owner: string;
  repo: string;
  branch: string;
  basePath: string;
  token: string;
}

export interface WebDavSyncConfig {
  enabled: boolean;
  /** e.g. https://dav.jianguoyun.com/dav/forma or Nextcloud WebDAV URL */
  endpoint: string;
  username: string;
  password: string;
  /** Optional: route WebDAV requests via Forma Server to avoid browser CORS restrictions */
  useServerProxy: boolean;
}

export interface AutoSyncConfig {
  enabled: boolean;
  provider: 'sync-server' | 'sync-git' | 'sync-webdav' | 'sync-obsidian';
  debounceSeconds: number;
  syncOnFocus: boolean;
}

export interface ObsidianSyncConfig {
  enabled: boolean;
  /** Absolute folder path on the machine running Forma Server (e.g. C:\\Users\\Me\\ObsidianVault) */
  vaultPath: string;
  /** Subfolder inside the vault where Forma exports flashcards, error notebook & memories */
  exportSubfolder: string;
  importMarkdownToKnowledge: boolean;
}

export type PersonaId = 'general' | 'feynman' | 'coder' | 'planner' | 'exam';

export type ChatUiMode = 'auto' | 'plain';

export interface AppSettings {
  theme: 'system' | 'light' | 'dark';
  /** Studio color palette preset id (built-in or contributed by an enabled Theme Plugin) */
  themePreset?: string;
  language: 'zh-CN' | 'en';
  connectionMode: ConnectionMode;
  activePersona: PersonaId;
  /** 'auto' = general chat with on-demand Intelligent UI; 'plain' = pure text/code chat (zero widget schemas) */
  chatUiMode?: ChatUiMode;
  /** Optional user-defined global instructions (like ChatGPT Custom Instructions), appended to dynamic tail */
  customInstructions?: string;
  provider: ProviderConfig;
  serverSync: ServerSyncConfig;
  gitSync: GitSyncConfig;
  webdavSync: WebDavSyncConfig;
  obsidianSync: ObsidianSyncConfig;
  autoSync: AutoSyncConfig;
  useKnowledgeInChat: boolean;
  enableAgentTools: boolean;
  /** Device-local secret fields for plugins (`pluginId -> fieldKey -> value`), never synced to Git/WebDAV */
  pluginSecrets?: Record<string, Record<string, string>>;
  /** Device-local Bearer tokens for MCP servers (`mcpServerId -> token`), never synced */
  mcpSecrets?: Record<string, string>;
  /** Saved local multi-provider API profiles (keys stay local, never synced) */
  providerProfiles?: ProviderProfile[];
  activeProviderProfileId?: string;
}

function asRecordMap<T>(value: unknown): Record<string, T> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, T>;
}

export function createEmptyWorkspace(): WorkspaceSnapshot {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    conversations: {},
    widgetStates: {},
    pinnedWidgets: {},
    flashcards: {},
    errorNotes: {},
    memories: {},
    knowledgeDocs: {},
    userPlugins: {},
    pluginSettings: {},
    mcpServers: {},
    studyActivity: {},
    promptTemplates: {},
  };
}

/**
 * Safely normalizes any legacy, partial, or untrusted workspace object so all
 * 12 entity maps are guaranteed to be plain objects (never undefined/null/arrays).
 */
export function normalizeWorkspaceSnapshot(raw: unknown): WorkspaceSnapshot {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createEmptyWorkspace();
  }
  const parsed = raw as Partial<WorkspaceSnapshot>;
  return {
    schemaVersion: 1,
    exportedAt:
      typeof parsed.exportedAt === 'string' && parsed.exportedAt.trim()
        ? parsed.exportedAt
        : new Date().toISOString(),
    conversations: asRecordMap<Conversation>(parsed.conversations),
    widgetStates: asRecordMap<WidgetState>(parsed.widgetStates),
    pinnedWidgets: asRecordMap<PinnedWidget>(parsed.pinnedWidgets),
    flashcards: asRecordMap<FlashcardRecord>(parsed.flashcards),
    errorNotes: asRecordMap<ErrorNote>(parsed.errorNotes),
    memories: asRecordMap<UserMemory>(parsed.memories),
    knowledgeDocs: asRecordMap<KnowledgeDoc>(parsed.knowledgeDocs),
    userPlugins: asRecordMap<UserComponentPlugin>(parsed.userPlugins),
    pluginSettings: asRecordMap<PluginSettingsRecord>(parsed.pluginSettings),
    mcpServers: asRecordMap<McpServerConfig>(parsed.mcpServers),
    studyActivity: asRecordMap<StudyActivityDay>(parsed.studyActivity),
    promptTemplates: asRecordMap<PromptTemplate>(parsed.promptTemplates),
  };
}
