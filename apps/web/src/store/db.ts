import {
  createEmptyWorkspace,
  DEEPSEEK_DEFAULT_BASE_URL,
  mergeWorkspaces,
  normalizeWorkspaceSnapshot,
  type AppSettings,
  type WorkspaceSnapshot,
} from '@forma/core';
import { readNativeWorkspace, writeNativeWorkspace } from '../services/tauriBridge.js';

const DB_NAME = 'forma_local_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const WORKSPACE_KEY = 'workspace_v1';
const SETTINGS_KEY = 'settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  themePreset: 'alabaster',
  language: 'zh-CN',
  connectionMode: 'standalone',
  activePersona: 'general',
  chatUiMode: 'auto',
  customInstructions: '',
  provider: {
    providerId: 'deepseek',
    apiKey: '',
    baseUrl: DEEPSEEK_DEFAULT_BASE_URL,
    model: 'deepseek-flash',
    thinkingEnabled: true,
    reasoningEffort: 'high',
    temperature: 0.7,
  },
  serverSync: {
    enabled: false,
    serverUrl: '',
    authToken: '',
    useServerForChat: false,
  },
  gitSync: {
    enabled: false,
    mode: 'github-api',
    owner: '',
    repo: '',
    branch: 'main',
    basePath: 'forma-data',
    token: '',
  },
  webdavSync: {
    enabled: false,
    endpoint: '',
    username: '',
    password: '',
    useServerProxy: true,
  },
  obsidianSync: {
    enabled: false,
    vaultPath: '',
    exportSubfolder: 'Forma',
    importMarkdownToKnowledge: true,
  },
  autoSync: {
    enabled: false,
    provider: 'sync-server',
    debounceSeconds: 8,
    syncOnFocus: true,
  },
  useKnowledgeInChat: true,
  enableAgentTools: true,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota / private-mode localStorage errors
    }
  }
}

export async function loadWorkspace(): Promise<WorkspaceSnapshot> {
  const [idbSaved, nativeSaved] = await Promise.all([
    idbGet<WorkspaceSnapshot>(WORKSPACE_KEY),
    readNativeWorkspace(),
  ]);
  const safeIdb = idbSaved ? normalizeWorkspaceSnapshot(idbSaved) : null;
  const safeNative = nativeSaved ? normalizeWorkspaceSnapshot(nativeSaved) : null;

  if (safeIdb && safeNative) {
    return normalizeWorkspaceSnapshot(mergeWorkspaces(safeIdb, safeNative).merged);
  }
  return safeNative ?? safeIdb ?? createEmptyWorkspace();
}

let pendingWorkspace: WorkspaceSnapshot | null = null;
let saveTimer: number | null = null;

async function commitWorkspaceSave(snapshot: WorkspaceSnapshot): Promise<void> {
  await Promise.all([idbSet(WORKSPACE_KEY, snapshot), writeNativeWorkspace(snapshot)]);
}

/**
 * Debounced workspace save (~380ms) to avoid 60Hz full-JSON disk thrashing
 * during high-speed LLM streaming while guaranteeing zero data loss on flush/exit.
 */
export function saveWorkspace(snapshot: WorkspaceSnapshot, immediate = false): Promise<void> {
  pendingWorkspace = snapshot;
  if (immediate || typeof window === 'undefined') {
    if (saveTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    const snap = pendingWorkspace;
    pendingWorkspace = null;
    return commitWorkspaceSave(snap);
  }
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    if (!pendingWorkspace) return;
    const snap = pendingWorkspace;
    pendingWorkspace = null;
    void commitWorkspaceSave(snap);
  }, 380);
  return Promise.resolve();
}

export function flushWorkspaceSave(): Promise<void> {
  if (!pendingWorkspace) return Promise.resolve();
  if (saveTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  const snap = pendingWorkspace;
  pendingWorkspace = null;
  return commitWorkspaceSave(snap);
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    void flushWorkspaceSave();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushWorkspaceSave();
  });
}

export async function loadSettings(): Promise<AppSettings> {
  const saved = await idbGet<Partial<AppSettings>>(SETTINGS_KEY);
  if (!saved || typeof saved !== 'object') return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    provider: { ...DEFAULT_SETTINGS.provider, ...(saved.provider ?? {}) },
    serverSync: { ...DEFAULT_SETTINGS.serverSync, ...(saved.serverSync ?? {}) },
    gitSync: { ...DEFAULT_SETTINGS.gitSync, ...(saved.gitSync ?? {}) },
    webdavSync: { ...DEFAULT_SETTINGS.webdavSync, ...(saved.webdavSync ?? {}) },
    obsidianSync: { ...DEFAULT_SETTINGS.obsidianSync, ...(saved.obsidianSync ?? {}) },
    autoSync: { ...DEFAULT_SETTINGS.autoSync, ...(saved.autoSync ?? {}) },
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await idbSet(SETTINGS_KEY, settings);
}
