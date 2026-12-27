import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  Command,
  Download,
  GraduationCap,
  LayoutGrid,
  Menu,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { Conversation, StudioThemePreset } from '@forma/core';
import { BUILTIN_STUDIO_THEMES, isCardDue, resolveStudioTheme } from '@forma/core';
import { formaPluginRegistry, useAppStore, type ActiveTab } from './store/useAppStore.js';
import { ChatView } from './components/ChatView.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { MobileSheet } from './components/MobileSheet.js';
import { ToastContainer } from './components/ToastContainer.js';
import { CommandPalette } from './components/CommandPalette.js';
import { DesktopTitlebar } from './components/DesktopTitlebar.js';
import { FormaLogo } from './components/FormaLogo.js';
import { decodePairingHash } from './components/MobileConnectPanel.js';

const WorkspaceView = lazy(() =>
  import('./components/WorkspaceView.js').then((m) => ({ default: m.WorkspaceView })),
);
const StudyView = lazy(() =>
  import('./components/StudyView.js').then((m) => ({ default: m.StudyView })),
);
const SettingsView = lazy(() =>
  import('./components/SettingsView.js').then((m) => ({ default: m.SettingsView })),
);
const PluginCenter = lazy(() =>
  import('./components/PluginCenter.js').then((m) => ({ default: m.PluginCenter })),
);
import {
  isTauriDesktop,
  sendNativeNotification,
  subscribeTauriTrayEvents,
} from './services/tauriBridge.js';

function groupConversationsByDate(list: Conversation[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 86_400_000;

  const pinnedItems: Conversation[] = [];
  const groups: Array<{ label: string; items: Conversation[] }> = [
    { label: '今天', items: [] },
    { label: '昨天', items: [] },
    { label: '近 7 天', items: [] },
    { label: '更早', items: [] },
  ];

  for (const conv of list) {
    if (conv.pinned) {
      pinnedItems.push(conv);
      continue;
    }
    const t = Date.parse(conv.updatedAt) || 0;
    if (t >= startOfToday) groups[0].items.push(conv);
    else if (t >= startOfToday - dayMs) groups[1].items.push(conv);
    else if (t >= startOfToday - dayMs * 7) groups[2].items.push(conv);
    else groups[3].items.push(conv);
  }

  const out: Array<{ label: string; items: Conversation[] }> = [];
  if (pinnedItems.length > 0) out.push({ label: '置顶会话', items: pinnedItems });
  for (const g of groups) {
    if (g.items.length > 0) out.push(g);
  }
  return out;
}

export const App: React.FC = () => {
  const store = useAppStore();
  const desktopFrameless = useMemo(() => isTauriDesktop(), []);
  const [windowMaximized, setWindowMaximized] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [convSearch, setConvSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('ALL');
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteConvId, setConfirmDeleteConvId] = useState<string | null>(null);
  const [mobileConvMenuOpen, setMobileConvMenuOpen] = useState(false);
  const [mobileConvSheetId, setMobileConvSheetId] = useState<string | null>(null);
  const [confirmDeleteSheetConvId, setConfirmDeleteSheetConvId] = useState<string | null>(null);
  const [hasChatBackHandler, setHasChatBackHandler] = useState(false);
  const [sharedDraft, setSharedDraft] = useState<string | null>(null);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<{
    prompt: () => Promise<void>;
  } | null>(null);
  const drawerTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const chatBackHandlerRef = useRef<(() => boolean) | null>(null);
  const [systemDark, setSystemDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  const handleRegisterBackHandler = useCallback((handler: (() => boolean) | null) => {
    chatBackHandlerRef.current = handler;
    setHasChatBackHandler(Boolean(handler));
  }, []);

  const handleCloseMobileConvMenu = useCallback(() => {
    setMobileConvMenuOpen(false);
  }, []);

  const handleToggleSidebar = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setMobileMenuOpen((v) => !v);
    } else {
      setSidebarCollapsed((v) => !v);
    }
  }, []);

  // Sync visualViewport height into --forma-vvh so Android WebView soft keyboards never clip the composer
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const syncViewportHeight = () => {
      document.documentElement.style.setProperty('--forma-vvh', `${Math.round(vv.height)}px`);
    };
    syncViewportHeight();
    vv.addEventListener('resize', syncViewportHeight);
    window.addEventListener('resize', syncViewportHeight);
    return () => {
      vv.removeEventListener('resize', syncViewportHeight);
      window.removeEventListener('resize', syncViewportHeight);
      document.documentElement.style.removeProperty('--forma-vvh');
    };
  }, []);

  // Subscribe to Tauri v2 Desktop System Tray events (New Chat / Navigate) with StrictMode-safe cleanup
  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | null = null;
    void subscribeTauriTrayEvents({
      onNewChat: () => store.startNewConversation(),
      onNavigate: (tab) => {
        if (
          tab === 'chat' ||
          tab === 'workspace' ||
          tab === 'study' ||
          tab === 'plugins' ||
          tab === 'settings'
        ) {
          store.setActiveTab(tab);
        }
      },
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        cleanup = fn;
      }
    });
    return () => {
      disposed = true;
      cleanup?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Capture Android / Desktop PWA install prompt
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as unknown as { prompt: () => Promise<void> });
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const triggerPwaInstall = async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    setDeferredInstallPrompt(null);
  };

  // Handle Android PWA Shortcut (?tab=study|workspace|chat) & QR Code One-Scan Pairing (#pair=...)
  useEffect(() => {
    if (!store.hydrated) return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (
      tabParam === 'chat' ||
      tabParam === 'workspace' ||
      tabParam === 'study' ||
      tabParam === 'plugins' ||
      tabParam === 'settings'
    ) {
      store.setActiveTab(tabParam);
    }

    // Android PWA Web Share Target (?share_title=&share_text=&share_url=)
    const shareTitle = params.get('share_title')?.trim();
    const shareText = params.get('share_text')?.trim();
    const shareUrl = params.get('share_url')?.trim();
    if (shareTitle || shareText || shareUrl) {
      const parts = [
        shareTitle ? `标题：${shareTitle}` : '',
        shareText ? `内容：${shareText}` : '',
        shareUrl ? `链接：${shareUrl}` : '',
      ].filter(Boolean);
      setSharedDraft(`请帮我分析以下分享内容，并按需生成结构化笔记或交互卡片：\n\n${parts.join('\n')}`);
      store.setActiveTab('chat');
      store.pushToast('已接收来自分享菜单的内容，可直接发送', 'success');
      window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    }

    const hash = window.location.hash;
    if (hash.startsWith('#pair=')) {
      const decoded = decodePairingHash(hash.slice(6));
      // Immediately clear secret pairing hash from URL bar
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      if (decoded) {
        void store.applyMobilePairing(decoded);
      }
    }
    // Run once right after hydration
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.hydrated]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Reset external mobile conversation sheet if active conversation or tab changes
  useEffect(() => {
    setMobileConvMenuOpen(false);
  }, [store.activeTab, store.activeConversationId]);

  // Android hardware / gesture Back button stack:
  // Closes Drawer Conv Sheet -> Chat Conv Menu -> Chat Registered Overlay (Split-Canvas/Sheets) -> Palette -> Mobile Drawer -> Non-root Tab before exiting.
  const navStateRef = useRef({
    mobileConvSheetId: null as string | null,
    mobileConvMenuOpen: false,
    hasChatBackHandler: false,
    paletteOpen: false,
    mobileMenuOpen: false,
    activeTab: 'chat' as ActiveTab,
  });
  navStateRef.current = {
    mobileConvSheetId,
    mobileConvMenuOpen,
    hasChatBackHandler,
    paletteOpen,
    mobileMenuOpen,
    activeTab: store.activeTab,
  };

  useEffect(() => {
    const isNonRoot = Boolean(
      mobileConvSheetId ||
        mobileConvMenuOpen ||
        hasChatBackHandler ||
        paletteOpen ||
        mobileMenuOpen ||
        store.activeTab !== 'chat',
    );
    if (isNonRoot && window.history.state?.formaGuard !== true) {
      window.history.pushState({ formaGuard: true }, '');
    }
  }, [
    mobileConvSheetId,
    mobileConvMenuOpen,
    hasChatBackHandler,
    paletteOpen,
    mobileMenuOpen,
    store.activeTab,
  ]);

  useEffect(() => {
    const onPopState = () => {
      const cur = navStateRef.current;
      const keepGuardIfMore = (hasMore: boolean) => {
        if (hasMore) {
          window.history.pushState({ formaGuard: true }, '');
        }
      };

      if (cur.mobileConvSheetId) {
        setMobileConvSheetId(null);
        setConfirmDeleteSheetConvId(null);
        keepGuardIfMore(
          cur.mobileConvMenuOpen ||
            cur.hasChatBackHandler ||
            cur.paletteOpen ||
            cur.mobileMenuOpen ||
            cur.activeTab !== 'chat',
        );
      } else if (cur.mobileConvMenuOpen) {
        setMobileConvMenuOpen(false);
        keepGuardIfMore(
          cur.hasChatBackHandler ||
            cur.paletteOpen ||
            cur.mobileMenuOpen ||
            cur.activeTab !== 'chat',
        );
      } else if (chatBackHandlerRef.current && chatBackHandlerRef.current()) {
        keepGuardIfMore(cur.paletteOpen || cur.mobileMenuOpen || cur.activeTab !== 'chat');
      } else if (cur.paletteOpen) {
        setPaletteOpen(false);
        keepGuardIfMore(cur.mobileMenuOpen || cur.activeTab !== 'chat');
      } else if (cur.mobileMenuOpen) {
        setMobileMenuOpen(false);
        keepGuardIfMore(cur.activeTab !== 'chat');
      } else if (cur.activeTab !== 'chat') {
        store.setActiveTab('chat');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global keyboard shortcuts: Ctrl/Cmd+K (Command Palette), Ctrl/Cmd+B (Toggle Sidebar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isDark =
    store.settings.theme === 'dark' || (store.settings.theme === 'system' && systemDark);

  const activeUserPlugins = useMemo(
    () => Object.values(store.workspace.userPlugins ?? {}).filter((p) => !p.deletedAt),
    [store.workspace.userPlugins],
  );

  const pluginThemes = useMemo<StudioThemePreset[]>(
    () =>
      activeUserPlugins
        .filter((p) => p.enabled && p.themePreset)
        .map((p) => ({
          id: `plugin:${p.id}`,
          name: p.themePreset!.name,
          tagline: p.themePreset!.tagline || `由插件「${p.name}」提供`,
          swatches: p.themePreset!.swatches,
          light: p.themePreset!.light,
          dark: p.themePreset!.dark,
        })),
    [activeUserPlugins],
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    const preset = resolveStudioTheme(store.settings.themePreset, pluginThemes);
    const palette = isDark ? preset.dark : preset.light;
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--forma-bg', palette.bg);
    rootStyle.setProperty('--forma-sidebar', palette.sidebar);
    rootStyle.setProperty('--forma-surface', palette.surface);
    rootStyle.setProperty('--forma-surface-2', palette.sidebar);
    rootStyle.setProperty('--forma-accent', palette.accent);
    rootStyle.setProperty('--forma-glow-a', palette.glowA);
    rootStyle.setProperty('--forma-glow-b', palette.glowB);
    // Sync Android / PWA status bar color dynamically with active Studio Theme
    const themeMetas = document.querySelectorAll('meta[name="theme-color"]');
    themeMetas.forEach((m) => m.setAttribute('content', palette.bg));
  }, [isDark, store.settings.themePreset, pluginThemes]);

  const dueCardsCount = useMemo(
    () => Object.values(store.workspace.flashcards).filter((c) => isCardDue(c)).length,
    [store.workspace.flashcards],
  );
  const activeErrorNotes = useMemo(
    () => Object.values(store.workspace.errorNotes).filter((e) => !e.deletedAt),
    [store.workspace.errorNotes],
  );
  const activeMemories = useMemo(
    () => Object.values(store.workspace.memories).filter((m) => !m.deletedAt),
    [store.workspace.memories],
  );

  const activePinnedCount = store.pinnedWidgetIds.size;
  const activeKnowledgeDocs = useMemo(
    () => Object.values(store.workspace.knowledgeDocs ?? {}).filter((d) => !d.deletedAt),
    [store.workspace.knowledgeDocs],
  );

  // Auto-reset orphan tag filter if the last conversation with that tag was deleted/untagged
  useEffect(() => {
    if (selectedTag === 'ALL') return;
    const stillExists = store.conversations.some((c) => c.tags?.includes(selectedTag));
    if (!stillExists) setSelectedTag('ALL');
  }, [selectedTag, store.conversations]);

  // Auto-clear 2-step delete confirmation after 3 seconds
  useEffect(() => {
    if (!confirmDeleteConvId) return;
    const t = window.setTimeout(() => setConfirmDeleteConvId(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteConvId]);

  const canQuickSync =
    Boolean(store.settings.serverSync.serverUrl.trim()) ||
    Boolean(store.settings.gitSync.enabled) ||
    Boolean(store.settings.webdavSync.enabled) ||
    Boolean(store.settings.obsidianSync.enabled);

  const handleQuickSync = () => {
    if (store.settings.autoSync.enabled) {
      void store.runSync(store.settings.autoSync.provider);
    } else if (store.settings.serverSync.serverUrl.trim()) {
      void store.runSync('sync-server');
    } else if (store.settings.gitSync.enabled) {
      void store.runSync('sync-git');
    } else if (store.settings.webdavSync.enabled) {
      void store.runSync('sync-webdav');
    } else if (store.settings.obsidianSync.enabled) {
      void store.runSync('sync-obsidian');
    } else {
      store.setActiveTab('settings');
      store.pushToast('请先在设置中配置一种同步插件', 'info');
    }
  };

  const enabledPluginCount = useMemo(
    () => activeUserPlugins.filter((p) => p.enabled).length,
    [activeUserPlugins],
  );

  const sidebarUtilityLinks: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'workspace',
      label: '工作台',
      icon: <LayoutGrid className="h-3.5 w-3.5" />,
      badge: activePinnedCount || undefined,
    },
    {
      id: 'study',
      label: '学习库',
      icon: <GraduationCap className="h-3.5 w-3.5" />,
      badge: dueCardsCount || undefined,
    },
    {
      id: 'plugins',
      label: '插件与 MCP',
      icon: <Puzzle className="h-3.5 w-3.5" />,
      badge: enabledPluginCount || undefined,
    },
  ];

  const activePageTitle =
    store.activeTab === 'chat'
      ? store.activeConversation?.title || '新对话'
      : store.activeTab === 'workspace'
        ? '工作台'
        : store.activeTab === 'study'
          ? '学习库'
          : store.activeTab === 'plugins'
            ? '插件与 MCP'
            : '设置';

  const renderSidebar = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[var(--forma-sidebar)] border-r border-black/[0.06] dark:border-white/[0.065]">
      {/* Brand Header (hidden on desktop Tauri frameless since DesktopTitlebar owns the brand & toggle) */}
      {(!desktopFrameless || isMobile) && (
        <div className={`flex items-center justify-between px-4 py-3.5 ${isMobile ? 'safe-pt' : ''}`}>
          <div className="flex items-center gap-2.5">
            <FormaLogo className="h-8 w-8 shrink-0 drop-shadow-xs" />
            <div>
              <div className="text-sm font-bold tracking-[-0.02em] text-zinc-900 dark:text-zinc-100">
                Forma
              </div>
              <div className="text-[10px] text-zinc-500">Intelligent UI</div>
            </div>
          </div>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="关闭侧栏"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-black/[0.05] dark:text-zinc-400 dark:hover:bg-white/[0.07] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              title="收起侧栏 (Ctrl+B)"
              className="rounded-xl p-1.5 text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.07] dark:hover:text-zinc-200 cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Quick Command & New Chat */}
      <div className={`px-3 pb-2 space-y-1.5 ${desktopFrameless && !isMobile ? 'pt-3' : ''}`}>
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            store.startNewConversation();
            setMobileMenuOpen(false);
          }}
          className={`flex w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-xs font-semibold text-white dark:text-zinc-900 shadow-[0_1px_2px_rgba(0,0,0,0.12)] hover:opacity-92 transition-opacity cursor-pointer ${
            isMobile ? 'min-h-11 text-[13.5px]' : 'py-2'
          }`}
        >
          <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          开启新对话
        </motion.button>

        {!desktopFrameless && !isMobile && (
          <button
            type="button"
            onClick={() => {
              setPaletteOpen(true);
              setMobileMenuOpen(false);
            }}
            className="flex w-full items-center justify-between rounded-xl border border-black/[0.07] dark:border-white/[0.07] bg-white/75 dark:bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-500 dark:text-zinc-400 hover:bg-white dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Command className="h-3 w-3" />
              快捷命令...
            </span>
            <kbd className="font-mono text-[10px] opacity-70">Ctrl K</kbd>
          </button>
        )}
      </div>

      {/* Plan B: Quiet utility links above conversation history (like ChatGPT/Claude) */}
      <nav className="px-3 py-1 space-y-0.5">
        {sidebarUtilityLinks.map((item) => {
          const active = store.activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                store.setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`relative flex w-full items-center justify-between rounded-xl px-3 font-medium transition-colors cursor-pointer ${
                isMobile ? 'min-h-11 text-[13.5px]' : 'py-1.5 text-xs'
              } ${
                active
                  ? 'bg-white dark:bg-white/[0.08] text-zinc-900 dark:text-zinc-50 shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
                  : 'text-zinc-600 hover:bg-black/[0.04] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-zinc-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span className="rounded-full bg-black/[0.06] dark:bg-white/[0.1] px-2 py-0.5 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Conversations */}
      <div className="px-3 pt-3 pb-1.5 space-y-2">
        <span className="px-1 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
          近期会话
        </span>
        {(() => {
          const allTags = Array.from(
            new Set(store.conversations.flatMap((c) => c.tags ?? [])),
          );
          if (allTags.length === 0) return null;
          return (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedTag('ALL')}
                className={`rounded-full font-medium cursor-pointer transition-colors ${
                  isMobile ? 'h-8 px-3 text-xs' : 'px-2 py-0.5 text-[10px]'
                } ${
                  selectedTag === 'ALL'
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-black/[0.05] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300'
                }`}
              >
                全部
              </button>
              {allTags.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSelectedTag(selectedTag === t ? 'ALL' : t)}
                  className={`rounded-full font-medium cursor-pointer transition-colors ${
                    isMobile ? 'h-8 px-3 text-xs' : 'px-2 py-0.5 text-[10px]'
                  } ${
                    selectedTag === t
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'bg-black/[0.05] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  #{t}
                </button>
              ))}
            </div>
          );
        })()}
        {store.conversations.length > 3 && (
          <div
            className={`flex items-center gap-2 rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.03] px-3 ${
              isMobile ? 'min-h-10' : 'py-1'
            }`}
          >
            <Search className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
              placeholder="筛选会话..."
              className="w-full bg-transparent text-xs text-zinc-700 dark:text-zinc-200 placeholder:text-zinc-400 focus:outline-none"
            />
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-3 space-y-3">
        {store.conversations.length === 0 ? (
          <p className="px-2 py-5 text-center text-xs text-zinc-400">暂无历史会话</p>
        ) : (
          groupConversationsByDate(
            store.conversations.filter(
              (c) =>
                (selectedTag === 'ALL' || Boolean(c.tags?.includes(selectedTag))) &&
                (!convSearch.trim() ||
                  c.title.toLowerCase().includes(convSearch.trim().toLowerCase())),
            ),
          ).map((group) => (
            <div key={group.label} className="space-y-0.5">
              <div className="px-2 pb-1 text-[10.5px] font-semibold text-zinc-400/90">
                {group.label}
              </div>
              {group.items.map((conv) => {
                const active = store.activeConversationId === conv.id && store.activeTab === 'chat';
                const isEditing = editingConvId === conv.id;
                return (
                  <div
                    key={conv.id}
                    className={`group flex items-center justify-between gap-1 rounded-xl transition-colors ${
                      isMobile ? 'min-h-11 pl-3 pr-1 text-[13.5px]' : 'px-2.5 py-2 text-xs'
                    } ${
                      active
                        ? 'bg-black/[0.065] dark:bg-white/[0.09] text-zinc-900 dark:text-zinc-100 font-medium'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/[0.035] dark:hover:bg-white/[0.045]'
                    }`}
                  >
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          store.renameConversation(conv.id, editingTitle);
                          setEditingConvId(null);
                        }}
                        className="flex flex-1 items-center gap-1.5 py-1"
                      >
                        <input
                          autoFocus
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onBlur={() => {
                            if (editingTitle.trim()) store.renameConversation(conv.id, editingTitle);
                            setEditingConvId(null);
                          }}
                          className="min-w-0 flex-1 rounded-lg bg-white dark:bg-zinc-800 px-2 py-1 text-xs focus:outline-none ring-1 ring-blue-500/50"
                        />
                        <button
                          type="submit"
                          aria-label="保存重命名"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-emerald-500 cursor-pointer"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            store.setActiveConversationId(conv.id);
                            store.setActiveTab('chat');
                            setMobileMenuOpen(false);
                          }}
                          className={`flex min-w-0 flex-1 items-center gap-1.5 truncate text-left cursor-pointer ${
                            isMobile ? 'py-2' : ''
                          }`}
                        >
                          {conv.pinned && (
                            <Pin className="h-3 w-3 shrink-0 text-amber-500" />
                          )}
                          <span className="truncate">{conv.title}</span>
                        </button>
                        {isMobile ? (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteSheetConvId(null);
                              setMobileConvSheetId(conv.id);
                            }}
                            aria-label="更多会话操作"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.08] dark:hover:text-zinc-100 cursor-pointer"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        ) : (
                          <div
                            className={`items-center shrink-0 ${
                              confirmDeleteConvId === conv.id
                                ? 'flex'
                                : 'hidden group-hover:flex focus-within:flex'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => store.togglePinConversation(conv.id)}
                              className={`rounded-lg p-1 cursor-pointer ${
                                conv.pinned
                                  ? 'text-amber-500 hover:text-amber-600'
                                  : 'text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100'
                              }`}
                              title={conv.pinned ? '取消置顶' : '置顶会话'}
                            >
                              <Pin className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingConvId(conv.id);
                                setEditingTitle(conv.title);
                              }}
                              className="rounded-lg p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
                              title="重命名"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirmDeleteConvId === conv.id) {
                                  store.deleteConversation(conv.id);
                                  setConfirmDeleteConvId(null);
                                } else {
                                  setConfirmDeleteConvId(conv.id);
                                }
                              }}
                              className={`rounded-md px-1 py-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                                confirmDeleteConvId === conv.id
                                  ? 'bg-rose-600 text-white'
                                  : 'p-1 text-zinc-400 hover:text-rose-500'
                              }`}
                              title={confirmDeleteConvId === conv.id ? '再次点击确认删除' : '删除会话'}
                            >
                              {confirmDeleteConvId === conv.id ? '确认' : <Trash2 className="h-3 w-3" />}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Minimalist Bottom Utility Bar: Sync, Theme & Settings */}
      <div className="border-t border-black/[0.06] dark:border-white/[0.06] p-2.5 space-y-2 safe-pb">
        {deferredInstallPrompt && (
          <button
            type="button"
            onClick={() => void triggerPwaInstall()}
            className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-black/[0.12] dark:border-white/[0.14] bg-[var(--forma-surface)] px-3 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
            安装到主屏幕
          </button>
        )}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              store.setActiveTab('settings');
              setMobileMenuOpen(false);
            }}
            className={`inline-flex h-10 flex-1 items-center gap-2 rounded-xl px-3 text-xs font-medium transition-colors cursor-pointer ${
              store.activeTab === 'settings'
                ? 'bg-white dark:bg-white/[0.08] text-zinc-900 dark:text-zinc-50 shadow-2xs'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
            }`}
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>设置</span>
          </button>
          <button
            type="button"
            onClick={handleQuickSync}
            disabled={store.syncStatus.busy}
            aria-label="立即同步"
            title={
              store.syncStatus.error
                ? `同步失败：${store.syncStatus.error}`
                : store.syncStatus.lastSyncedAt
                  ? `上次同步：${new Date(store.syncStatus.lastSyncedAt).toLocaleTimeString()}`
                  : canQuickSync
                    ? '立即同步数据'
                    : '配置云同步'
            }
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-900 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${store.syncStatus.busy ? 'animate-spin' : ''}`} />
            <span
              className={`absolute top-2 right-2 h-1.5 w-1.5 rounded-full ${
                store.syncStatus.busy
                  ? 'bg-sky-500 animate-ping'
                  : store.syncStatus.error
                    ? 'bg-rose-500'
                    : store.syncStatus.lastSyncedAt
                      ? 'bg-emerald-500'
                      : 'bg-zinc-400/50'
              }`}
            />
          </button>
          <button
            type="button"
            onClick={() =>
              store.updateSettings((prev) => ({
                ...prev,
                theme: isDark ? 'light' : 'dark',
              }))
            }
            aria-label="切换明暗主题"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-900 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100 transition-colors cursor-pointer"
            title="切换明暗主题"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );

  const hasActiveChatMessages =
    store.activeTab === 'chat' &&
    Boolean(store.activeConversation && store.activeConversation.messages.length > 0);

  const mobileConvSheetConv = useMemo(
    () =>
      mobileConvSheetId
        ? store.conversations.find((c) => c.id === mobileConvSheetId) ?? null
        : null,
    [mobileConvSheetId, store.conversations],
  );

  const { recordStudyActivity, pushToast } = store;
  const handlePomodoroComplete = useCallback(
    (title: string, count: number) => {
      recordStudyActivity('pomodoro', 1);
      pushToast(`🍅 「${title}」已完成第 ${count} 轮专注，休息一下吧！`, 'success');
      void sendNativeNotification(
        'Forma 专注轮次已完成',
        `「${title}」已完成第 ${count} 轮，起来活动 5 分钟吧！`,
      );
    },
    [pushToast, recordStudyActivity],
  );

  return (
    <div
      className={`flex h-[var(--forma-vvh,100dvh)] w-full flex-col overflow-hidden bg-[var(--forma-bg)] ${
        desktopFrameless && !windowMaximized
          ? 'border border-black/[0.12] dark:border-white/[0.11]'
          : ''
      }`}
    >
      {desktopFrameless && (
        <DesktopTitlebar
          title={activePageTitle}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={handleToggleSidebar}
          onOpenPalette={() => setPaletteOpen(true)}
          onMaximizedChange={setWindowMaximized}
        />
      )}

      <ToastContainer
        toasts={store.toasts}
        hasDesktopTitlebar={desktopFrameless}
        onDismiss={store.dismissToast}
      />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        conversations={store.conversations}
        knowledgeDocs={activeKnowledgeDocs}
        errorNotes={activeErrorNotes}
        memories={activeMemories}
        userPlugins={activeUserPlugins}
        promptTemplates={Object.values(store.workspace.promptTemplates ?? {})}
        themePresets={[...BUILTIN_STUDIO_THEMES, ...pluginThemes]}
        providerProfiles={store.settings.providerProfiles ?? []}
        isDark={isDark}
        thinkingEnabled={store.settings.provider.thinkingEnabled}
        chatUiMode={store.settings.chatUiMode ?? 'auto'}
        onNewChat={store.startNewConversation}
        onLoadDemo={store.loadDemoShowcase}
        onSelectConversation={(id) => {
          store.setActiveConversationId(id);
          store.setActiveTab('chat');
        }}
        onNavigate={store.setActiveTab}
        onToggleTheme={() =>
          store.updateSettings((prev) => ({ ...prev, theme: isDark ? 'light' : 'dark' }))
        }
        onToggleThinking={() =>
          store.updateSettings((prev) => ({
            ...prev,
            provider: { ...prev.provider, thinkingEnabled: !prev.provider.thinkingEnabled },
          }))
        }
        onToggleChatUiMode={() => {
          const nextMode = (store.settings.chatUiMode ?? 'auto') === 'plain' ? 'auto' : 'plain';
          store.updateSettings((prev) => ({ ...prev, chatUiMode: nextMode }));
          store.pushToast(
            nextMode === 'plain'
              ? '已切换为「纯净聊天」模式（零组件、极速省 Token）'
              : '已切换为「智能按需」模式（需要时自动生成交互组件）',
            'success',
          );
        }}
        onQuickSync={handleQuickSync}
        onRunPluginPrompt={(prompt) => void store.sendMessage(prompt)}
        onInsertPromptTemplate={(prompt) => {
          setSharedDraft(prompt);
          store.setActiveTab('chat');
        }}
        onSelectThemePreset={(presetId) => {
          store.updateSettings((prev) => ({ ...prev, themePreset: presetId }));
          store.pushToast('已切换工作室配色主题', 'success');
        }}
        onApplyProviderProfile={store.applyProviderProfile}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Desktop Collapsible Sidebar */}
      <AnimatePresence initial={false}>
        {!sidebarCollapsed && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 256, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            className="hidden md:block shrink-0 h-full overflow-hidden"
          >
            <div className="w-64 h-full">{renderSidebar(false)}</div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile Drawer (with swipe-left-to-close) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex md:hidden"
          >
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 400, damping: 36 }}
              onTouchStart={(e) => {
                const t = e.touches[0];
                if (t) drawerTouchStartRef.current = { x: t.clientX, y: t.clientY };
              }}
              onTouchEnd={(e) => {
                const start = drawerTouchStartRef.current;
                drawerTouchStartRef.current = null;
                const end = e.changedTouches[0];
                if (
                  start &&
                  end &&
                  start.x - end.clientX > 64 &&
                  Math.abs(end.clientY - start.y) < 55
                ) {
                  setMobileMenuOpen(false);
                }
              }}
              className="w-72 max-w-[84vw] h-full shadow-2xl"
            >
              {renderSidebar(true)}
            </motion.div>
            <div
              className="flex-1 bg-black/45 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Drawer Conversation Action Sheet (Pin / Rename / 2-step Delete) */}
      <MobileSheet
        open={Boolean(mobileConvSheetConv)}
        onClose={() => {
          setMobileConvSheetId(null);
          setConfirmDeleteSheetConvId(null);
        }}
        title={mobileConvSheetConv?.title || '会话操作'}
      >
        {mobileConvSheetConv && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                store.togglePinConversation(mobileConvSheetConv.id);
                setMobileConvSheetId(null);
                setConfirmDeleteSheetConvId(null);
              }}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-zinc-800 dark:text-zinc-100 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <Pin
                className={`h-4.5 w-4.5 ${
                  mobileConvSheetConv.pinned ? 'text-amber-500' : 'text-zinc-400'
                }`}
              />
              <span>{mobileConvSheetConv.pinned ? '取消置顶' : '置顶会话'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingConvId(mobileConvSheetConv.id);
                setEditingTitle(mobileConvSheetConv.title);
                setMobileConvSheetId(null);
                setConfirmDeleteSheetConvId(null);
              }}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-zinc-800 dark:text-zinc-100 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <Pencil className="h-4.5 w-4.5 text-zinc-400" />
              <span>重命名会话</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (confirmDeleteSheetConvId === mobileConvSheetConv.id) {
                  store.deleteConversation(mobileConvSheetConv.id);
                  setMobileConvSheetId(null);
                  setConfirmDeleteSheetConvId(null);
                } else {
                  setConfirmDeleteSheetConvId(mobileConvSheetConv.id);
                }
              }}
              className={`mt-1 flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                confirmDeleteSheetConvId === mobileConvSheetConv.id
                  ? 'bg-rose-600 text-white'
                  : 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
              }`}
            >
              <Trash2 className="h-4.5 w-4.5" />
              <span>
                {confirmDeleteSheetConvId === mobileConvSheetConv.id
                  ? '再次轻触确认删除此会话'
                  : '删除会话'}
              </span>
            </button>
          </div>
        )}
      </MobileSheet>

      {/* Main Column */}
      <div className="relative flex min-w-0 flex-1 flex-col h-full">
        {/* Desktop Floating Re-open Sidebar Button when collapsed (Browser mode only; Tauri uses Titlebar button) */}
        {sidebarCollapsed && !desktopFrameless && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            title="展开侧栏 (Ctrl+B)"
            className="hidden md:flex fixed top-3.5 left-3.5 z-30 h-9 w-9 items-center justify-center rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/90 dark:bg-[#16181D]/90 backdrop-blur text-zinc-600 dark:text-zinc-300 shadow-xs hover:text-zinc-900 dark:hover:text-white cursor-pointer"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}

        {/* Unified Single Mobile Header (suppressed on frameless desktop Tauri to prevent narrow-window double headers) */}
        {!desktopFrameless && (
          <header className="flex md:hidden min-h-[52px] shrink-0 items-center justify-between gap-1 border-b border-black/[0.06] dark:border-white/[0.07] bg-[var(--forma-bg)]/92 backdrop-blur-xl px-1.5 pb-1 safe-pt">
            {/* Left Slot */}
            {store.activeTab !== 'chat' ? (
              <button
                type="button"
                onClick={() => store.setActiveTab('chat')}
                aria-label="返回对话"
                className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2.5 text-[14px] font-medium text-zinc-700 dark:text-zinc-200 active:bg-black/[0.05] dark:active:bg-white/[0.08] cursor-pointer"
              >
                <ArrowLeft className="h-5 w-5" />
                <span>对话</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-700 dark:text-zinc-200 active:bg-black/[0.05] dark:active:bg-white/[0.08] cursor-pointer"
                aria-label="打开侧栏"
              >
                <Menu className="h-5 w-5" />
              </button>
            )}

            {/* Center Slot */}
            {store.activeTab === 'chat' && !hasActiveChatMessages ? (
              <div className="flex items-center gap-2 min-w-0">
                <FormaLogo className="h-[22px] w-[22px] shrink-0" />
                <span className="text-[15px] font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-100">
                  Forma
                </span>
              </div>
            ) : (
              <span className="max-w-[52vw] truncate text-[15px] font-semibold tracking-[-0.015em] text-zinc-900 dark:text-zinc-100">
                {store.activeTab === 'chat'
                  ? store.activeConversation?.title || 'Forma'
                  : activePageTitle}
              </span>
            )}

            {/* Right Slot */}
            {hasActiveChatMessages ? (
              <div className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileConvMenuOpen(true)}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 active:bg-black/[0.05] dark:active:bg-white/[0.08] cursor-pointer"
                  aria-label="对话选项"
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={store.startNewConversation}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-700 dark:text-zinc-200 active:bg-black/[0.05] dark:active:bg-white/[0.08] cursor-pointer"
                  aria-label="新对话"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 active:bg-black/[0.05] dark:active:bg-white/[0.08] cursor-pointer"
                aria-label="搜索与命令"
              >
                <Search className="h-5 w-5" />
              </button>
            )}
          </header>
        )}

        {/* Desktop Subtle Return-to-Chat Strip on Secondary Views */}
        {store.activeTab !== 'chat' && (
          <div className="hidden md:flex items-center justify-between border-b border-black/[0.05] dark:border-white/[0.06] bg-[var(--forma-bg)]/84 backdrop-blur-xl px-6 py-2">
            <button
              type="button"
              onClick={() => store.setActiveTab('chat')}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回对话
            </button>
            <span className="text-xs font-medium text-zinc-400">{activePageTitle}</span>
          </div>
        )}

        {/* Active View (instant swap without AnimatePresence blank-flash delay; tab-scoped ErrorBoundary) */}
        <main className="min-h-0 flex-1 overflow-hidden">
          {store.activeTab === 'chat' && (
            <ChatView
              conversation={store.activeConversation}
              settings={store.settings}
              widgetStates={store.workspace.widgetStates}
              pinnedWidgetIds={store.pinnedWidgetIds}
              knowledgeDocCount={activeKnowledgeDocs.length}
              pluginRegistry={formaPluginRegistry}
              userPlugins={activeUserPlugins}
              promptTemplates={Object.values(store.workspace.promptTemplates ?? {})}
              pluginBridge={store.pluginBridge}
              isStreaming={store.isStreaming}
              isDark={isDark}
              onUpdateSettings={store.updateSettings}
              onApplyProviderProfile={store.applyProviderProfile}
              onSendMessage={(text, atts, docs) => void store.sendMessage(text, atts, docs)}
              onRegenerate={() => void store.regenerateLastAssistant()}
              onEditResend={(id, next) => void store.editAndResendMessage(id, next)}
              onStopStreaming={store.stopStreaming}
              onLoadDemo={store.loadDemoShowcase}
              onWidgetStateChange={store.updateWidgetState}
              onPinToggle={store.togglePinWidget}
              onQuizMistake={store.recordQuizMistake}
              onQuizSubmit={() => store.recordStudyActivity('quiz', 1)}
              onFlashcardRate={store.rateWidgetFlashcard}
              onFlashcardsSaveAll={store.saveAllWidgetFlashcards}
              onQuickSaveFlashcard={(front, back, deck) =>
                store.addFlashcardsBatch(deck || '划词摘录', [{ front, back }])
              }
              onQuickSaveMemory={(content) => store.addMemory(content, 'learning')}
              onPomodoroComplete={handlePomodoroComplete}
              onNotify={(msg) => store.pushToast(msg, 'success')}
              onOpenSettings={() => store.setActiveTab('settings')}
              onToggleStarMessage={store.toggleStarMessage}
              onToggleConversationTag={store.toggleConversationTag}
              onForkConversation={store.forkConversationFromMessage}
              onDeleteConversation={store.deleteConversation}
              externalDraft={sharedDraft}
              onConsumeExternalDraft={() => setSharedDraft(null)}
              externalConvMenuOpen={mobileConvMenuOpen}
              onExternalConvMenuClose={handleCloseMobileConvMenu}
              onRegisterBackHandler={handleRegisterBackHandler}
            />
          )}

          {store.activeTab !== 'chat' && (
            <ErrorBoundary compact resetKey={store.activeTab}>
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center p-8">
                    <div className="w-full max-w-md space-y-3">
                      <div className="h-4 w-1/3 rounded-full forma-shimmer" />
                      <div className="h-24 w-full rounded-2xl forma-shimmer" />
                      <div className="h-24 w-full rounded-2xl forma-shimmer" />
                    </div>
                  </div>
                }
              >
                {store.activeTab === 'workspace' && (
                  <WorkspaceView
                    conversations={store.conversations}
                    pinnedWidgets={Object.values(store.workspace.pinnedWidgets)}
                    widgetStates={store.workspace.widgetStates}
                    memories={Object.values(store.workspace.memories)}
                    promptTemplates={Object.values(store.workspace.promptTemplates ?? {})}
                    pluginRegistry={formaPluginRegistry}
                    userPlugins={activeUserPlugins}
                    pluginBridge={store.pluginBridge}
                    isDark={isDark}
                    onWidgetStateChange={store.updateWidgetState}
                    onUnpin={(pw) =>
                      store.togglePinWidget(
                        {
                          kind: 'widget',
                          id: pw.widgetId,
                          widgetType: pw.widgetType,
                          status: 'complete',
                          raw: pw.rawPayload,
                          data: pw.parsedData,
                          title: pw.title,
                        },
                        pw.conversationId,
                        pw.messageId,
                      )
                    }
                    onQuizMistake={store.recordQuizMistake}
                    onQuizSubmit={() => store.recordStudyActivity('quiz', 1)}
                    onFlashcardRate={store.rateWidgetFlashcard}
                    onFlashcardsSaveAll={store.saveAllWidgetFlashcards}
                    onPomodoroComplete={handlePomodoroComplete}
                    onAddMemory={store.addMemory}
                    onDeleteMemory={store.deleteMemory}
                    onUpsertPromptTemplate={store.upsertPromptTemplate}
                    onDeletePromptTemplate={store.deletePromptTemplate}
                    onAskFollowUp={(prompt) => void store.sendMessage(prompt)}
                    onSelectConversation={(id) => {
                      store.setActiveConversationId(id);
                      store.setActiveTab('chat');
                    }}
                    onToggleStarMessage={store.toggleStarMessage}
                  />
                )}

                {store.activeTab === 'study' && (
                  <StudyView
                    flashcards={Object.values(store.workspace.flashcards)}
                    errorNotes={Object.values(store.workspace.errorNotes)}
                    knowledgeDocs={activeKnowledgeDocs}
                    studyActivity={store.workspace.studyActivity}
                    onRateCard={store.reviewFlashcardById}
                    onCreateFlashcard={(deck, front, back, hint) =>
                      store.addFlashcardsBatch(deck, [{ front, back, hint }])
                    }
                    onUpdateFlashcard={store.updateFlashcard}
                    onDeleteFlashcard={store.deleteFlashcard}
                    onImportAnki={(raw, deck) => store.importAnkiFlashcards(raw, deck)}
                    onToggleErrorMastered={store.toggleErrorMastered}
                    onDeleteErrorNote={store.deleteErrorNote}
                    onAskExplainMistake={(prompt) => void store.sendMessage(prompt)}
                    onAddKnowledgeDoc={store.addKnowledgeDoc}
                    onDeleteKnowledgeDoc={store.deleteKnowledgeDoc}
                  />
                )}

                {store.activeTab === 'plugins' && (
                  <div className="h-full overflow-y-auto px-4 py-5 sm:px-8 sm:py-6 safe-pb">
                    <div className="mx-auto max-w-4xl pb-10">
                      <PluginCenter
                        settings={store.settings}
                        pluginRegistry={formaPluginRegistry}
                        userPlugins={activeUserPlugins}
                        pluginSettings={store.workspace.pluginSettings ?? {}}
                        mcpServers={Object.values(store.workspace.mcpServers ?? {})}
                        pluginBridge={store.pluginBridge}
                        isDark={isDark}
                        onUpsertUserPlugin={store.upsertUserPlugin}
                        onToggleUserPlugin={store.toggleUserPlugin}
                        onDeleteUserPlugin={store.deleteUserPlugin}
                        onUpdatePluginSetting={store.updatePluginSetting}
                        onUpdatePluginSecret={store.updatePluginSecret}
                        onUpsertMcpServer={store.upsertMcpServer}
                        onToggleMcpServer={store.toggleMcpServer}
                        onDeleteMcpServer={store.deleteMcpServer}
                        onUpdateMcpSecret={store.updateMcpSecret}
                      />
                    </div>
                  </div>
                )}

                {store.activeTab === 'settings' && (
                  <SettingsView
                    settings={store.settings}
                    workspace={store.workspace}
                    userPlugins={activeUserPlugins}
                    canInstallPwa={Boolean(deferredInstallPrompt)}
                    onInstallPwa={() => void triggerPwaInstall()}
                    syncStatus={store.syncStatus}
                    onUpdateSettings={store.updateSettings}
                    onSaveProviderProfile={store.saveProviderProfile}
                    onApplyProviderProfile={store.applyProviderProfile}
                    onDeleteProviderProfile={store.deleteProviderProfile}
                    onRunSync={(id) => void store.runSync(id)}
                    onImportJson={store.importWorkspaceJson}
                  />
                )}
              </Suspense>
            </ErrorBoundary>
          )}
        </main>
      </div>
      </div>
    </div>
  );
};
