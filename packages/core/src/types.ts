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

export interface PluginSlashCommand {
  /** e.g. "/cornell" */
  cmd: string;
  title: string;
  desc: string;
  prefix: string;
}

export interface PluginDeclarativeTool {
  name: string;
  description: string;
  /** Optional HTTP endpoint called when the LLM invokes this tool (GET or POST) */
  endpointUrl?: string;
  method?: 'GET' | 'POST';
  parametersSchema?: Record<string, unknown>;
}

/**
 * User-installed / community-authored Intelligent UI plugin package (`.forma-plugin.json`).
 * Bundles a stateful sandboxed UI widget (`window.forma.saveState` / `window.forma.ask`),
 * optional `/` slash commands, and optional declarative agent tools.
 */
export interface UserComponentPlugin {
  id: string;
  name: string;
  version?: string;
  author?: string;
  category?: 'learning' | 'assistant' | 'tool' | 'custom';
  widgetType: string;
  description: string;
  enabled: boolean;
  /** Schema & usage instruction appended to LLM system prompt */
  promptInstruction: string;
  /** Self-contained HTML/CSS/JS template reading `window.__FORMA_DATA__` & `window.__FORMA_STATE__` */
  templateHtml: string;
  /** Sample JSON used by Plugin Center's live interactive preview */
  sampleData?: unknown;
  /** Optional slash commands automatically injected into Chat Composer's `/` menu */
  slashCommands?: PluginSlashCommand[];
  /** Optional declarative tools exposed to Agent Tool Calling */
  tools?: PluginDeclarativeTool[];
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

export interface AppSettings {
  theme: 'system' | 'light' | 'dark';
  language: 'zh-CN' | 'en';
  connectionMode: ConnectionMode;
  activePersona: PersonaId;
  provider: ProviderConfig;
  serverSync: ServerSyncConfig;
  gitSync: GitSyncConfig;
  webdavSync: WebDavSyncConfig;
  obsidianSync: ObsidianSyncConfig;
  autoSync: AutoSyncConfig;
  useKnowledgeInChat: boolean;
  enableAgentTools: boolean;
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
  };
}
