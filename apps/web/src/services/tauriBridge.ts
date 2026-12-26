import { isTauri, invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { SyncResult, WorkspaceSnapshot } from '@forma/core';

export interface TauriRuntimeInfo {
  isTauri: boolean;
  os: string;
  arch: string;
  version: string;
  appDataDir: string;
  globalShortcut?: string | null;
}

export function isTauriRuntime(): boolean {
  try {
    return isTauri();
  } catch {
    return false;
  }
}

export function isTauriDesktop(): boolean {
  if (!isTauriRuntime()) return false;
  if (typeof navigator === 'undefined') return true;
  return !/android|iphone|ipad|ipod/i.test(navigator.userAgent);
}

export async function desktopWindowMinimize(): Promise<void> {
  if (!isTauriDesktop()) return;
  try {
    await invoke('window_minimize');
  } catch {
    // ignore
  }
}

export async function desktopWindowToggleMaximize(): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    return await invoke<boolean>('window_toggle_maximize');
  } catch {
    return false;
  }
}

export async function desktopWindowIsMaximized(): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    return await invoke<boolean>('window_is_maximized');
  } catch {
    return false;
  }
}

export async function desktopWindowHideToTray(): Promise<void> {
  if (!isTauriDesktop()) return;
  try {
    await invoke('window_hide_to_tray');
  } catch {
    // ignore
  }
}

export async function desktopWindowStartDragging(): Promise<void> {
  if (!isTauriDesktop()) return;
  try {
    await invoke('window_start_dragging');
  } catch {
    // ignore
  }
}

export async function subscribeWindowMaximized(
  onChange: (maximized: boolean) => void,
): Promise<() => void> {
  if (!isTauriDesktop()) return () => {};
  try {
    const initial = await desktopWindowIsMaximized();
    onChange(initial);
    const unlisten = await listen<boolean>('forma://window-maximized', (event) => {
      if (typeof event.payload === 'boolean') onChange(event.payload);
    });
    return () => unlisten();
  } catch {
    return () => {};
  }
}

export async function getTauriRuntimeInfo(): Promise<TauriRuntimeInfo | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<TauriRuntimeInfo>('get_runtime_info');
  } catch {
    return null;
  }
}

export async function readNativeWorkspace(): Promise<WorkspaceSnapshot | null> {
  if (!isTauriRuntime()) return null;
  try {
    const raw = await invoke<string | null>('read_native_workspace');
    if (!raw) return null;
    return JSON.parse(raw) as WorkspaceSnapshot;
  } catch {
    return null;
  }
}

export async function writeNativeWorkspace(snapshot: WorkspaceSnapshot): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('write_native_workspace', { json: JSON.stringify(snapshot) });
  } catch {
    // Non-fatal: IndexedDB still holds the latest state
  }
}

export async function pickLocalDirectory(title = '选择本地文件夹'): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  try {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const selected = await open({ directory: true, multiple: false, title });
    return typeof selected === 'string' ? selected : null;
  } catch {
    return null;
  }
}

export async function inspectNativeObsidianVault(
  vaultPath: string,
): Promise<{ ok: boolean; markdownCount?: number; message: string } | null> {
  if (!isTauriRuntime()) return null;
  return await invoke<{ ok: boolean; markdownCount: number; message: string }>(
    'inspect_native_vault',
    { vaultPath },
  );
}

export async function syncNativeObsidianVault(params: {
  workspace: WorkspaceSnapshot;
  vaultPath: string;
  exportSubfolder: string;
  importMarkdownToKnowledge: boolean;
}): Promise<SyncResult> {
  return await invoke<SyncResult>('sync_native_vault', {
    workspace: params.workspace,
    vaultPath: params.vaultPath,
    exportSubfolder: params.exportSubfolder || 'Forma',
    importMarkdownToKnowledge: params.importMarkdownToKnowledge,
    nowIso: new Date().toISOString(),
  });
}

export async function sendNativeNotification(title: string, body: string): Promise<void> {
  if (isTauriRuntime()) {
    try {
      const notif = await import('@tauri-apps/plugin-notification');
      let granted = await notif.isPermissionGranted();
      if (!granted) {
        const perm = await notif.requestPermission();
        granted = perm === 'granted';
      }
      if (granted) {
        notif.sendNotification({ title, body });
      }
      return;
    } catch {
      // Fallback below
    }
  }

  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    new Notification(title, { body });
  }
}

export async function subscribeTauriTrayEvents(handlers: {
  onNewChat: () => void;
  onNavigate: (tab: string) => void;
}): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  try {
    const unlistenNew = await listen('forma://new-chat', () => handlers.onNewChat());
    const unlistenNav = await listen<string>('forma://navigate', (event) => {
      if (typeof event.payload === 'string') handlers.onNavigate(event.payload);
    });
    return () => {
      unlistenNew();
      unlistenNav();
    };
  } catch {
    return () => {};
  }
}
