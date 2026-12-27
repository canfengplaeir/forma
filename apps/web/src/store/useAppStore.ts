import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createEmptyWorkspace,
  createFlashcardRecord,
  isCardDue,
  mergeWorkspaces,
  normalizeWorkspaceSnapshot,
  parseAnkiTsv,
  PluginRegistry,
  resolvePluginEffectiveSettings,
  retrieveKnowledgePassages,
  scheduleFlashcard,
  type AppSettings,
  type ChatMessage,
  type Conversation,
  type ErrorNote,
  type FsrsRating,
  type ImageAttachment,
  type KnowledgeDoc,
  type McpServerConfig,
  type PromptTemplate,
  type ProviderProfile,
  type RawApiMessage,
  type TextFileAttachment,
  type ToolCallRecord,
  type UserComponentPlugin,
  type UserMemory,
  type WidgetSegment,
  type WidgetState,
  type WorkspaceSnapshot,
} from '@forma/core';
import { serverSyncPlugin } from '@forma/plugin-sync-server';
import { gitSyncPlugin } from '@forma/plugin-sync-git';
import { webdavSyncPlugin } from '@forma/plugin-sync-webdav';
import { obsidianSyncPlugin } from '@forma/plugin-sync-obsidian';
import type { PluginBridgeHost, RawFlashcardItem } from '@forma/ui-engine';
import {
  DEFAULT_SETTINGS,
  flushWorkspaceSave,
  loadSettings,
  loadWorkspace,
  saveSettings,
  saveWorkspace,
} from './db.js';
import { createDemoConversation } from '../data/demoConversation.js';
import { streamFormaChat } from '../services/chatService.js';
import { buildActiveAgentToolsSpec, executeFormaAgentTool } from '../services/agentTools.js';
import {
  isTauriDesktop,
  subscribeBeforeQuit,
  syncNativeObsidianVault,
} from '../services/tauriBridge.js';

export type ActiveTab = 'chat' | 'workspace' | 'study' | 'plugins' | 'settings';

function deriveSmartTitle(userText: string, assistantText: string, fallback: string): string {
  const cleanUser = userText
    .replace(/```[\s\S]*?```/g, '')
    .replace(/^(请帮我|帮我|请问|请用.*?[：:])\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();

  // If user sent a generic image/doc placeholder or overly verbose prompt, extract heading from AI reply
  const isGeneric =
    !cleanUser ||
    cleanUser === '图像学习分析' ||
    cleanUser.startsWith('文档学习：') ||
    cleanUser.length > 42;

  if (isGeneric && assistantText) {
    const headingMatch = assistantText.match(/^#{1,3}\s+([^\n#*`]{2,26})/m);
    if (headingMatch?.[1]) {
      return headingMatch[1].trim().slice(0, 24);
    }
    const widgetTitle = assistantText.match(/"title"\s*:\s*"([^"]{2,24})"/);
    if (widgetTitle?.[1]) {
      return widgetTitle[1].trim().slice(0, 24);
    }
  }

  if (cleanUser) {
    return cleanUser.slice(0, 22);
  }
  return fallback.slice(0, 22);
}

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

export const formaPluginRegistry = new PluginRegistry()
  .registerSync(serverSyncPlugin)
  .registerSync(gitSyncPlugin)
  .registerSync(webdavSyncPlugin)
  .registerSync(obsidianSyncPlugin);

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useAppStore() {
  const [hydrated, setHydrated] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>(createEmptyWorkspace);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [syncStatus, setSyncStatus] = useState<{
    busy: boolean;
    message?: string;
    error?: string;
    lastSyncedAt?: string;
  }>({ busy: false });

  const abortRef = useRef<AbortController | null>(null);
  const syncingRef = useRef(false);
  const autoSyncTimerRef = useRef<number | null>(null);
  const dirtyVersionRef = useRef(0);
  const workspaceRef = useRef<WorkspaceSnapshot>(workspace);
  workspaceRef.current = workspace;
  const manuallyRenamedConvIdsRef = useRef<Set<string>>(new Set());

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    Promise.all([loadWorkspace(), loadSettings()])
      .then(([ws, cfg]) => {
        const safeWs = normalizeWorkspaceSnapshot(ws);
        workspaceRef.current = safeWs;
        setWorkspace(safeWs);
        setSettings(cfg);
        const sorted = Object.values(safeWs.conversations)
          .filter((c) => !c.deletedAt)
          .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
        if (sorted[0]) setActiveConversationId(sorted[0].id);
        setHydrated(true);
      })
      .catch((err) => {
        console.error('[Forma Store] Hydration failed, falling back to clean workspace:', err);
        const empty = createEmptyWorkspace();
        workspaceRef.current = empty;
        setWorkspace(empty);
        setSettings(DEFAULT_SETTINGS);
        setHydrated(true);
      });
  }, []);

  // Flush any debounced workspace write when desktop tray Quit fires `forma://before-quit`
  useEffect(() => {
    return subscribeBeforeQuit(() => {
      void flushWorkspaceSave();
    });
  }, []);

  const persistWorkspace = useCallback(
    (updater: (prev: WorkspaceSnapshot) => WorkspaceSnapshot, markDirty = true) => {
      if (markDirty) dirtyVersionRef.current += 1;
      setWorkspace((prev) => {
        const next = { ...updater(prev), exportedAt: new Date().toISOString() };
        workspaceRef.current = next;
        void saveWorkspace(next);
        return next;
      });
    },
    [],
  );

  const updateSettings = useCallback((updater: (prev: AppSettings) => AppSettings) => {
    setSettings((prev) => {
      const next = updater(prev);
      void saveSettings(next);
      return next;
    });
  }, []);

  const conversations = useMemo(
    () =>
      Object.values(workspace.conversations)
        .filter((c) => !c.deletedAt)
        .sort(
          (a, b) =>
            Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
            Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
        ),
    [workspace.conversations],
  );

  const activeConversation = useMemo(
    () => (activeConversationId ? workspace.conversations[activeConversationId] ?? null : null),
    [workspace.conversations, activeConversationId],
  );

  const pinnedWidgetIds = useMemo(() => {
    const ids = new Set<string>();
    for (const pw of Object.values(workspace.pinnedWidgets)) {
      if (!pw.deletedAt) ids.add(pw.widgetId);
    }
    return ids;
  }, [workspace.pinnedWidgets]);

  const startNewConversation = useCallback(() => {
    setActiveConversationId(null);
    setActiveTab('chat');
  }, []);

  const loadDemoShowcase = useCallback(() => {
    const demo = createDemoConversation();
    persistWorkspace((prev) => ({
      ...prev,
      conversations: { ...prev.conversations, [demo.id]: demo },
    }));
    setActiveConversationId(demo.id);
    setActiveTab('chat');
    pushToast('已载入 Intelligent UI 离线交互演示', 'success');
  }, [persistWorkspace, pushToast]);

  const deleteConversation = useCallback(
    (convId: string) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const target = prev.conversations[convId];
        if (!target) return prev;
        return {
          ...prev,
          conversations: {
            ...prev.conversations,
            [convId]: { ...target, deletedAt: now, updatedAt: now },
          },
        };
      });
      if (activeConversationId === convId) {
        setActiveConversationId(null);
      }
      pushToast('已删除会话', 'info');
    },
    [activeConversationId, persistWorkspace, pushToast],
  );

  const renameConversation = useCallback(
    (convId: string, nextTitle: string) => {
      const trimmed = nextTitle.trim();
      if (!trimmed) return;
      manuallyRenamedConvIdsRef.current.add(convId);
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const target = prev.conversations[convId];
        if (!target) return prev;
        return {
          ...prev,
          conversations: {
            ...prev.conversations,
            [convId]: { ...target, title: trimmed, updatedAt: now },
          },
        };
      });
      pushToast('已重命名会话', 'success');
    },
    [persistWorkspace, pushToast],
  );

  const togglePinConversation = useCallback(
    (convId: string) => {
      const now = new Date().toISOString();
      let nextPinned = false;
      persistWorkspace((prev) => {
        const target = prev.conversations[convId];
        if (!target) return prev;
        nextPinned = !target.pinned;
        return {
          ...prev,
          conversations: {
            ...prev.conversations,
            [convId]: { ...target, pinned: nextPinned, updatedAt: now },
          },
        };
      });
      pushToast(nextPinned ? '已置顶会话' : '已取消置顶', 'info');
    },
    [persistWorkspace, pushToast],
  );

  const toggleConversationTag = useCallback(
    (convId: string, tag: string) => {
      const clean = tag.trim();
      if (!clean) return;
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const target = prev.conversations[convId];
        if (!target) return prev;
        const curTags = target.tags ?? [];
        const nextTags = curTags.includes(clean)
          ? curTags.filter((t) => t !== clean)
          : [...curTags, clean];
        return {
          ...prev,
          conversations: {
            ...prev.conversations,
            [convId]: { ...target, tags: nextTags, updatedAt: now },
          },
        };
      });
    },
    [persistWorkspace],
  );

  const toggleStarMessage = useCallback(
    (convId: string, messageId: string) => {
      const now = new Date().toISOString();
      let nowStarred = false;
      persistWorkspace((prev) => {
        const conv = prev.conversations[convId];
        if (!conv) return prev;
        const nextMessages = conv.messages.map((m) => {
          if (m.id !== messageId) return m;
          nowStarred = !m.starred;
          return { ...m, starred: nowStarred, updatedAt: now };
        });
        return {
          ...prev,
          conversations: {
            ...prev.conversations,
            [convId]: { ...conv, messages: nextMessages, updatedAt: now },
          },
        };
      });
      pushToast(nowStarred ? '已收藏到「工作台 · 星标精华」' : '已取消收藏', 'info');
    },
    [persistWorkspace, pushToast],
  );

  const forkConversationFromMessage = useCallback(
    (convId: string, messageId: string) => {
      const source = workspace.conversations[convId];
      if (!source) return;
      const idx = source.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;
      const now = new Date().toISOString();
      const newConvId = uid('conv');
      const idRemap: Array<[string, string]> = [];
      const sliced = source.messages.slice(0, idx + 1).map((m, i) => {
        const nextMsgId = `${newConvId}-m${i}`;
        idRemap.push([m.id, nextMsgId]);
        return {
          ...m,
          id: nextMsgId,
          updatedAt: now,
        };
      });
      const forked: Conversation = {
        id: newConvId,
        title: `${source.title.replace(/（分支）$/, '')}（分支）`,
        messages: sliced,
        tags: source.tags ? [...source.tags] : undefined,
        createdAt: now,
        updatedAt: now,
      };
      persistWorkspace((prev) => {
        const nextWidgetStates = { ...prev.widgetStates };
        // Preserve interactive checklist/quiz/slider/habit states across forked branch
        for (const [oldId, newId] of idRemap) {
          const oldPrefix = `${oldId}:`;
          for (const [wKey, wVal] of Object.entries(prev.widgetStates)) {
            if (wKey.startsWith(oldPrefix)) {
              nextWidgetStates[`${newId}:${wKey.slice(oldPrefix.length)}`] = {
                ...wVal,
                updatedAt: now,
              };
            }
          }
        }
        return {
          ...prev,
          conversations: { ...prev.conversations, [newConvId]: forked },
          widgetStates: nextWidgetStates,
        };
      });
      setActiveConversationId(newConvId);
      setActiveTab('chat');
      pushToast('已从此节点分叉出新对话（组件进度已完整继承）', 'success');
    },
    [persistWorkspace, pushToast, workspace.conversations],
  );

  const updateWidgetState = useCallback(
    (widgetId: string, nextState: WidgetState) => {
      persistWorkspace((prev) => ({
        ...prev,
        widgetStates: { ...prev.widgetStates, [widgetId]: nextState },
      }));
    },
    [persistWorkspace],
  );

  const togglePinWidget = useCallback(
    (segment: WidgetSegment, conversationId: string, messageId: string) => {
      const now = new Date().toISOString();
      let wasPinned = false;
      persistWorkspace((prev) => {
        const existing = Object.values(prev.pinnedWidgets).find(
          (p) => p.widgetId === segment.id && !p.deletedAt,
        );
        if (existing) {
          wasPinned = true;
          return {
            ...prev,
            pinnedWidgets: {
              ...prev.pinnedWidgets,
              [existing.id]: { ...existing, deletedAt: now, updatedAt: now },
            },
          };
        }
        const id = uid('pin');
        return {
          ...prev,
          pinnedWidgets: {
            ...prev.pinnedWidgets,
            [id]: {
              id,
              widgetId: segment.id,
              conversationId,
              messageId,
              widgetType: segment.widgetType,
              title: segment.title || segment.widgetType,
              rawPayload: segment.raw,
              parsedData: segment.data,
              pinnedAt: now,
              updatedAt: now,
            },
          },
        };
      });
      pushToast(wasPinned ? '已从工作台移除钉选' : '已钉选到「我的工作台」', 'success');
    },
    [persistWorkspace, pushToast],
  );

  const recordQuizMistake = useCallback(
    (mistake: Omit<ErrorNote, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const dup = Object.values(prev.errorNotes).find(
          (e) =>
            !e.deletedAt &&
            e.sourceWidgetId === mistake.sourceWidgetId &&
            e.question === mistake.question,
        );
        if (dup) {
          return {
            ...prev,
            errorNotes: {
              ...prev.errorNotes,
              [dup.id]: { ...dup, ...mistake, mastered: false, updatedAt: now },
            },
          };
        }
        const id = uid('err');
        return {
          ...prev,
          errorNotes: {
            ...prev.errorNotes,
            [id]: { id, ...mistake, createdAt: now, updatedAt: now },
          },
        };
      });
      pushToast('错题已自动收进「复习中心 · 错题本」', 'info');
    },
    [persistWorkspace, pushToast],
  );

  const toggleErrorMastered = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const note = prev.errorNotes[id];
        if (!note) return prev;
        return {
          ...prev,
          errorNotes: {
            ...prev.errorNotes,
            [id]: { ...note, mastered: !note.mastered, updatedAt: now },
          },
        };
      });
    },
    [persistWorkspace],
  );

  const deleteErrorNote = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const note = prev.errorNotes[id];
        if (!note) return prev;
        return {
          ...prev,
          errorNotes: {
            ...prev.errorNotes,
            [id]: { ...note, deletedAt: now, updatedAt: now },
          },
        };
      });
      pushToast('已删除错题记录', 'info');
    },
    [persistWorkspace, pushToast],
  );

  const recordStudyActivity = useCallback(
    (kind: 'review' | 'quiz' | 'pomodoro', amount = 1) => {
      const now = new Date();
      const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const nowIso = now.toISOString();
      persistWorkspace((prev) => {
        const cur = prev.studyActivity?.[iso] ?? {
          date: iso,
          reviews: 0,
          quizSubmitted: 0,
          pomodoros: 0,
          updatedAt: nowIso,
        };
        return {
          ...prev,
          studyActivity: {
            ...(prev.studyActivity ?? {}),
            [iso]: {
              ...cur,
              reviews: cur.reviews + (kind === 'review' ? amount : 0),
              quizSubmitted: cur.quizSubmitted + (kind === 'quiz' ? amount : 0),
              pomodoros: cur.pomodoros + (kind === 'pomodoro' ? amount : 0),
              updatedAt: nowIso,
            },
          },
        };
      });
    },
    [persistWorkspace],
  );

  const rateWidgetFlashcard = useCallback(
    (card: RawFlashcardItem, deck: string, rating: FsrsRating, sourceWidgetId: string) => {
      const stableId = `fc:${sourceWidgetId}:${card.id}`;
      persistWorkspace((prev) => {
        const existing =
          prev.flashcards[stableId] ??
          createFlashcardRecord({
            id: stableId,
            deck,
            front: card.front,
            back: card.back,
            hint: card.hint,
            sourceWidgetId,
          });
        const nextCard = scheduleFlashcard(existing, rating);
        return {
          ...prev,
          flashcards: { ...prev.flashcards, [stableId]: nextCard },
        };
      });
      recordStudyActivity('review', 1);
      pushToast('已更新 FSRS 复习排期', 'success');
    },
    [persistWorkspace, pushToast, recordStudyActivity],
  );

  const saveAllWidgetFlashcards = useCallback(
    (cards: RawFlashcardItem[], deck: string, sourceWidgetId: string) => {
      if (cards.length === 0) return;
      let addedCount = 0;
      persistWorkspace((prev) => {
        const nextCards = { ...prev.flashcards };
        for (const card of cards) {
          const stableId = `fc:${sourceWidgetId}:${card.id}`;
          if (!nextCards[stableId] || nextCards[stableId].deletedAt) {
            nextCards[stableId] = createFlashcardRecord({
              id: stableId,
              deck,
              front: card.front,
              back: card.back,
              hint: card.hint,
              sourceWidgetId,
            });
            addedCount += 1;
          }
        }
        return { ...prev, flashcards: nextCards };
      });
      pushToast(
        addedCount > 0
          ? `已将 ${addedCount} 张闪卡收入「${deck}」学习库`
          : `本组闪卡已在「${deck}」学习库中`,
        'success',
      );
    },
    [persistWorkspace, pushToast],
  );

  const updateFlashcard = useCallback(
    (
      cardId: string,
      patch: { deck?: string; front?: string; back?: string; hint?: string },
    ) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const target = prev.flashcards[cardId];
        if (!target) return prev;
        return {
          ...prev,
          flashcards: {
            ...prev.flashcards,
            [cardId]: {
              ...target,
              deck: patch.deck?.trim() || target.deck,
              front: patch.front?.trim() || target.front,
              back: patch.back?.trim() || target.back,
              hint: patch.hint !== undefined ? patch.hint.trim() || undefined : target.hint,
              updatedAt: now,
            },
          },
        };
      });
      pushToast('已更新闪卡内容', 'success');
    },
    [persistWorkspace, pushToast],
  );

  const reviewFlashcardById = useCallback(
    (cardId: string, rating: FsrsRating) => {
      persistWorkspace((prev) => {
        const card = prev.flashcards[cardId];
        if (!card) return prev;
        return {
          ...prev,
          flashcards: { ...prev.flashcards, [cardId]: scheduleFlashcard(card, rating) },
        };
      });
      recordStudyActivity('review', 1);
    },
    [persistWorkspace, recordStudyActivity],
  );

  const deleteFlashcard = useCallback(
    (cardId: string) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const target = prev.flashcards[cardId];
        if (!target) return prev;
        return {
          ...prev,
          flashcards: {
            ...prev.flashcards,
            [cardId]: { ...target, deletedAt: now, updatedAt: now },
          },
        };
      });
      pushToast('已删除闪卡', 'info');
    },
    [persistWorkspace, pushToast],
  );

  const importAnkiFlashcards = useCallback(
    (rawText: string, defaultDeck = 'Anki 导入卡组') => {
      const parsed = parseAnkiTsv(rawText, defaultDeck);
      if (parsed.length === 0) {
        pushToast('未解析到有效闪卡（每行请用 Tab 或逗号分隔正反面）', 'error');
        return 0;
      }
      persistWorkspace((prev) => {
        const nextCards = { ...prev.flashcards };
        for (const item of parsed) {
          const id = uid('fc');
          nextCards[id] = createFlashcardRecord({
            id,
            deck: item.deck,
            front: item.front,
            back: item.back,
            hint: item.hint,
          });
        }
        return { ...prev, flashcards: nextCards };
      });
      pushToast(`成功批量导入 ${parsed.length} 张 Anki / 表格闪卡！`, 'success');
      return parsed.length;
    },
    [persistWorkspace, pushToast],
  );

  const addFlashcardsBatch = useCallback(
    (deck: string, cards: Array<{ front: string; back: string; hint?: string }>) => {
      if (cards.length === 0) return 0;
      persistWorkspace((prev) => {
        const nextCards = { ...prev.flashcards };
        for (const c of cards) {
          const id = uid('fc');
          nextCards[id] = createFlashcardRecord({
            id,
            deck,
            front: c.front,
            back: c.back,
            hint: c.hint,
          });
        }
        return { ...prev, flashcards: nextCards };
      });
      pushToast(`AI 已自动入库 ${cards.length} 张闪卡到「${deck}」`, 'success');
      return cards.length;
    },
    [persistWorkspace, pushToast],
  );

  const upsertUserPlugin = useCallback(
    (plugin: Omit<UserComponentPlugin, 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const existing = prev.userPlugins?.[plugin.id];
        return {
          ...prev,
          userPlugins: {
            ...(prev.userPlugins ?? {}),
            [plugin.id]: {
              ...plugin,
              createdAt: existing?.createdAt ?? now,
              updatedAt: now,
              deletedAt: undefined,
            },
          },
        };
      });
      pushToast(`插件「${plugin.name}」已保存`, 'success');
    },
    [persistWorkspace, pushToast],
  );

  const toggleUserPlugin = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const target = prev.userPlugins?.[id];
        if (!target) return prev;
        return {
          ...prev,
          userPlugins: {
            ...(prev.userPlugins ?? {}),
            [id]: { ...target, enabled: !target.enabled, updatedAt: now },
          },
        };
      });
    },
    [persistWorkspace],
  );

  const deleteUserPlugin = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const target = prev.userPlugins?.[id];
        if (!target) return prev;
        return {
          ...prev,
          userPlugins: {
            ...(prev.userPlugins ?? {}),
            [id]: { ...target, deletedAt: now, updatedAt: now },
          },
        };
      });
      pushToast('已卸载自定义插件', 'info');
    },
    [persistWorkspace, pushToast],
  );

  const updatePluginSetting = useCallback(
    (pluginId: string, key: string, value: string | number | boolean) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const existing = prev.pluginSettings?.[pluginId];
        return {
          ...prev,
          pluginSettings: {
            ...(prev.pluginSettings ?? {}),
            [pluginId]: {
              pluginId,
              values: { ...(existing?.values ?? {}), [key]: value },
              updatedAt: now,
            },
          },
        };
      });
    },
    [persistWorkspace],
  );

  const updatePluginSecret = useCallback(
    (pluginId: string, key: string, value: string) => {
      updateSettings((prev) => ({
        ...prev,
        pluginSecrets: {
          ...(prev.pluginSecrets ?? {}),
          [pluginId]: {
            ...(prev.pluginSecrets?.[pluginId] ?? {}),
            [key]: value,
          },
        },
      }));
    },
    [updateSettings],
  );

  const upsertMcpServer = useCallback(
    (server: Omit<McpServerConfig, 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const existing = prev.mcpServers?.[server.id];
        return {
          ...prev,
          mcpServers: {
            ...(prev.mcpServers ?? {}),
            [server.id]: {
              ...server,
              createdAt: existing?.createdAt ?? now,
              updatedAt: now,
              deletedAt: undefined,
            },
          },
        };
      });
      pushToast(`MCP 服务「${server.name}」已保存`, 'success');
    },
    [persistWorkspace, pushToast],
  );

  const toggleMcpServer = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const target = prev.mcpServers?.[id];
        if (!target) return prev;
        return {
          ...prev,
          mcpServers: {
            ...(prev.mcpServers ?? {}),
            [id]: { ...target, enabled: !target.enabled, updatedAt: now },
          },
        };
      });
    },
    [persistWorkspace],
  );

  const deleteMcpServer = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const target = prev.mcpServers?.[id];
        if (!target) return prev;
        return {
          ...prev,
          mcpServers: {
            ...(prev.mcpServers ?? {}),
            [id]: { ...target, deletedAt: now, updatedAt: now },
          },
        };
      });
      pushToast('已移除 MCP 服务', 'info');
    },
    [persistWorkspace, pushToast],
  );

  const updateMcpSecret = useCallback(
    (serverId: string, token: string) => {
      updateSettings((prev) => ({
        ...prev,
        mcpSecrets: {
          ...(prev.mcpSecrets ?? {}),
          [serverId]: token,
        },
      }));
    },
    [updateSettings],
  );

  const addMemory = useCallback(
    (content: string, category: UserMemory['category']) => {
      const trimmed = content.trim();
      if (!trimmed) return;
      const now = new Date().toISOString();
      const id = uid('mem');
      persistWorkspace((prev) => ({
        ...prev,
        memories: {
          ...prev.memories,
          [id]: { id, content: trimmed, category, createdAt: now, updatedAt: now },
        },
      }));
      pushToast('长期记忆已保存', 'success');
    },
    [persistWorkspace, pushToast],
  );

  const deleteMemory = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const target = prev.memories[id];
        if (!target) return prev;
        return {
          ...prev,
          memories: {
            ...prev.memories,
            [id]: { ...target, deletedAt: now, updatedAt: now },
          },
        };
      });
    },
    [persistWorkspace],
  );

  const upsertPromptTemplate = useCallback(
    (tpl: Omit<PromptTemplate, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }) => {
      const title = tpl.title.trim();
      const prompt = tpl.prompt.trim();
      if (!title || !prompt) return;
      const now = new Date().toISOString();
      const id = tpl.id || uid('pt');
      persistWorkspace((prev) => {
        const existing = prev.promptTemplates?.[id];
        return {
          ...prev,
          promptTemplates: {
            ...(prev.promptTemplates ?? {}),
            [id]: {
              id,
              title,
              category: tpl.category.trim() || '自定义',
              prompt,
              createdAt: existing?.createdAt ?? now,
              updatedAt: now,
              deletedAt: undefined,
            },
          },
        };
      });
      pushToast(`提示词模板「${title}」已保存`, 'success');
    },
    [persistWorkspace, pushToast],
  );

  const deletePromptTemplate = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const target = prev.promptTemplates?.[id];
        if (!target) return prev;
        return {
          ...prev,
          promptTemplates: {
            ...(prev.promptTemplates ?? {}),
            [id]: { ...target, deletedAt: now, updatedAt: now },
          },
        };
      });
      pushToast('已删除提示词模板', 'info');
    },
    [persistWorkspace, pushToast],
  );

  const saveProviderProfile = useCallback(
    (name: string) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const profileId = uid('prof');
      updateSettings((prev) => {
        const profile: ProviderProfile = {
          id: profileId,
          name: cleanName,
          providerId: prev.provider.providerId,
          baseUrl: prev.provider.baseUrl,
          apiKey: prev.provider.apiKey,
          model: prev.provider.model,
          thinkingEnabled: prev.provider.thinkingEnabled,
          reasoningEffort: prev.provider.reasoningEffort,
        };
        return {
          ...prev,
          providerProfiles: [...(prev.providerProfiles ?? []), profile],
          activeProviderProfileId: profileId,
        };
      });
      pushToast(`已保存模型配置档案「${cleanName}」`, 'success');
    },
    [pushToast, updateSettings],
  );

  const applyProviderProfile = useCallback(
    (profileId: string) => {
      const target = (settings.providerProfiles ?? []).find((p) => p.id === profileId);
      if (!target) return;
      updateSettings((prev) => ({
        ...prev,
        activeProviderProfileId: target.id,
        provider: {
          ...prev.provider,
          providerId: target.providerId,
          baseUrl: target.baseUrl,
          apiKey: target.apiKey,
          model: target.model,
          thinkingEnabled: target.thinkingEnabled,
          reasoningEffort: target.reasoningEffort,
        },
      }));
      pushToast(`已切换模型档案：${target.name}（${target.model}）`, 'success');
    },
    [pushToast, settings.providerProfiles, updateSettings],
  );

  const deleteProviderProfile = useCallback(
    (profileId: string) => {
      updateSettings((prev) => ({
        ...prev,
        providerProfiles: (prev.providerProfiles ?? []).filter((p) => p.id !== profileId),
        activeProviderProfileId:
          prev.activeProviderProfileId === profileId ? undefined : prev.activeProviderProfileId,
      }));
      pushToast('已删除模型配置档案', 'info');
    },
    [pushToast, updateSettings],
  );

  const addKnowledgeDoc = useCallback(
    (doc: Omit<KnowledgeDoc, 'id' | 'charCount' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const id = uid('doc');
      const record: KnowledgeDoc = {
        id,
        ...doc,
        charCount: doc.content.length,
        createdAt: now,
        updatedAt: now,
      };
      persistWorkspace((prev) => ({
        ...prev,
        knowledgeDocs: { ...(prev.knowledgeDocs ?? {}), [id]: record },
      }));
      pushToast(`已导入知识库：${doc.title}`, 'success');
      return record;
    },
    [persistWorkspace, pushToast],
  );

  const deleteKnowledgeDoc = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      persistWorkspace((prev) => {
        const docs = prev.knowledgeDocs ?? {};
        const target = docs[id];
        if (!target) return prev;
        return {
          ...prev,
          knowledgeDocs: {
            ...docs,
            [id]: { ...target, deletedAt: now, updatedAt: now },
          },
        };
      });
      pushToast('已从知识库移除文档', 'info');
    },
    [persistWorkspace, pushToast],
  );

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }, []);

  const streamAssistantIntoConversation = useCallback(
    async (convId: string, historyForApi: ChatMessage[], assistantMsgId: string) => {
      setIsStreaming(true);
      const controller = new AbortController();
      abortRef.current = controller;

      let accContent = '';
      let accReasoning = '';
      let thinkingStartMs: number | null = null;
      let thinkingDurationMs: number | undefined;
      let usageInfo: ChatMessage['usage'];
      const executedToolsUi: ToolCallRecord[] = [];
      const extraTurnMessages: RawApiMessage[] = [];
      const initialConvTitle = workspaceRef.current.conversations[convId]?.title;
      const activeTools = settings.enableAgentTools
        ? buildActiveAgentToolsSpec(
            Object.values(workspaceRef.current.userPlugins ?? {}),
            Object.values(workspaceRef.current.mcpServers ?? {}),
          )
        : undefined;

      const patchAssistant = () => {
        const tickIso = new Date().toISOString();
        persistWorkspace((prev) => {
          const cur = prev.conversations[convId];
          if (!cur) return prev;
          const updatedMsgs = cur.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: accContent,
                  reasoningContent: accReasoning || undefined,
                  toolCalls: executedToolsUi.length > 0 ? [...executedToolsUi] : undefined,
                  thinkingDurationMs,
                  usage: usageInfo,
                  updatedAt: tickIso,
                }
              : m,
          );
          return {
            ...prev,
            conversations: {
              ...prev.conversations,
              [convId]: { ...cur, messages: updatedMsgs, updatedAt: tickIso },
            },
          };
        });
      };

      try {
        // Multi-round Agent Tool Calling Loop (max 4 rounds to prevent infinite loops)
        for (let round = 0; round < 4; round++) {
          let roundContent = '';
          let roundReasoning = '';
          const pendingToolMap = new Map<number, { id: string; name: string; args: string }>();

          for await (const chunk of streamFormaChat({
            settings,
            workspace: workspaceRef.current,
            messages: historyForApi,
            pluginRegistry: formaPluginRegistry,
            extraTurnMessages: extraTurnMessages.length > 0 ? extraTurnMessages : undefined,
            tools: activeTools,
            signal: controller.signal,
          })) {
            if (chunk.type === 'reasoning' && chunk.text) {
              if (thinkingStartMs === null) thinkingStartMs = Date.now();
              roundReasoning += chunk.text;
              accReasoning += chunk.text;
            } else if (chunk.type === 'content' && chunk.text) {
              if (thinkingStartMs !== null && thinkingDurationMs === undefined) {
                thinkingDurationMs = Date.now() - thinkingStartMs;
              }
              roundContent += chunk.text;
              accContent += chunk.text;
            } else if (chunk.type === 'tool_call_delta' && chunk.toolCallDelta) {
              const d = chunk.toolCallDelta;
              const entry = pendingToolMap.get(d.index) ?? {
                id: d.id || `call_${round}_${d.index}`,
                name: '',
                args: '',
              };
              if (d.id) entry.id = d.id;
              if (d.name) entry.name += d.name;
              if (d.argumentsChunk) entry.args += d.argumentsChunk;
              pendingToolMap.set(d.index, entry);
            } else if (chunk.type === 'usage' && chunk.usage) {
              usageInfo = chunk.usage;
            } else if (chunk.type === 'error') {
              accContent += `\n\n> ⚠️ ${chunk.error}`;
            }

            patchAssistant();
          }

          const calledTools = Array.from(pendingToolMap.values()).filter((t) => t.name);
          if (calledTools.length === 0) {
            break;
          }

          // DeepSeek V4 rule: MUST pass back `reasoning_content` alongside `tool_calls` in multi-turn tool loops!
          extraTurnMessages.push({
            role: 'assistant',
            content: roundContent || null,
            ...(roundReasoning ? { reasoning_content: roundReasoning } : {}),
            tool_calls: calledTools.map((t) => ({
              id: t.id,
              type: 'function',
              function: { name: t.name, arguments: t.args },
            })),
          });

          for (const tc of calledTools) {
            const uiRec: ToolCallRecord = {
              id: tc.id,
              name: tc.name,
              argumentsJson: tc.args,
              status: 'running',
            };
            executedToolsUi.push(uiRec);
            patchAssistant();

            try {
              const result = await executeFormaAgentTool(tc.name, tc.args, {
                workspace: workspaceRef.current,
                settings,
                addMemory,
                addFlashcardsBatch,
              });

              uiRec.status = 'done';
              uiRec.resultSummary = result.summaryForUi;
              patchAssistant();

              extraTurnMessages.push({
                role: 'tool',
                tool_call_id: tc.id,
                content: result.payloadForModel,
              });
            } catch (toolErr) {
              const errMsg = toolErr instanceof Error ? toolErr.message : String(toolErr);
              uiRec.status = 'error';
              uiRec.resultSummary = errMsg.slice(0, 48);
              patchAssistant();

              extraTurnMessages.push({
                role: 'tool',
                tool_call_id: tc.id,
                content: JSON.stringify({ ok: false, error: errMsg }),
              });
            }
          }

          if (roundReasoning) accReasoning += '\n\n';
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          const msg = err instanceof Error ? err.message : String(err);
          accContent += `\n\n> ⚠️ 请求中断：${msg}`;
          patchAssistant();
        }
      } finally {
        // Auto-refine conversation title cleanly after the first assistant reply
        // unless the user manually renamed the conversation mid-stream
        if (
          accContent.trim() &&
          historyForApi.length === 1 &&
          !manuallyRenamedConvIdsRef.current.has(convId)
        ) {
          const firstUser = historyForApi[0];
          const smartTitle = deriveSmartTitle(
            firstUser?.content ?? '',
            accContent,
            firstUser?.content || '新对话',
          );
          if (smartTitle) {
            persistWorkspace((prev) => {
              const cur = prev.conversations[convId];
              if (!cur || cur.messages.length > 2) return prev;
              if (initialConvTitle !== undefined && cur.title !== initialConvTitle) return prev;
              return {
                ...prev,
                conversations: {
                  ...prev.conversations,
                  [convId]: { ...cur, title: smartTitle },
                },
              };
            });
          }
        }
        abortRef.current = null;
        setIsStreaming(false);
        void flushWorkspaceSave();
      }
    },
    [addFlashcardsBatch, addMemory, persistWorkspace, settings],
  );

  const sendMessage = useCallback(
    async (
      text: string,
      attachments: ImageAttachment[] = [],
      textAttachments: TextFileAttachment[] = [],
    ) => {
      const trimmed = text.trim();
      if (!trimmed && attachments.length === 0 && textAttachments.length === 0) return;
      if (isStreaming) return;

      const now = new Date().toISOString();
      let convId = activeConversationId;
      let existingConv = convId ? workspace.conversations[convId] : undefined;

      const fallbackTitle =
        trimmed ||
        (attachments.length > 0 ? '图像学习分析' : `文档学习：${textAttachments[0]?.name ?? '附件'}`);

      const userMsg: ChatMessage = {
        id: uid('u'),
        role: 'user',
        content: trimmed || fallbackTitle,
        attachments: attachments.length > 0 ? attachments : undefined,
        textAttachments: textAttachments.length > 0 ? textAttachments : undefined,
        createdAt: now,
        updatedAt: now,
      };

      const assistantMsgId = uid('a');
      const assistantPlaceholder: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        reasoningContent: '',
        model: settings.provider.model,
        createdAt: now,
        updatedAt: now,
      };

      if (!existingConv) {
        convId = uid('conv');
        existingConv = {
          id: convId,
          title: fallbackTitle.slice(0, 28),
          messages: [],
          createdAt: now,
          updatedAt: now,
        };
        setActiveConversationId(convId);
      }

      const historyForApi = [...existingConv.messages, userMsg];
      const nextConv: Conversation = {
        ...existingConv,
        messages: [...historyForApi, assistantPlaceholder],
        updatedAt: now,
      };

      persistWorkspace((prev) => ({
        ...prev,
        conversations: { ...prev.conversations, [convId!]: nextConv },
      }));
      setActiveTab('chat');

      await streamAssistantIntoConversation(convId!, historyForApi, assistantMsgId);
    },
    [
      activeConversationId,
      isStreaming,
      persistWorkspace,
      settings.provider.model,
      streamAssistantIntoConversation,
      workspace.conversations,
    ],
  );

  const regenerateLastAssistant = useCallback(async () => {
    if (!activeConversation || isStreaming) return;
    const msgs = activeConversation.messages;
    let lastUserIdx = -1;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx === -1) return;

    const historyForApi = msgs.slice(0, lastUserIdx + 1);
    const now = new Date().toISOString();
    const assistantMsgId = uid('a');
    const placeholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      reasoningContent: '',
      model: settings.provider.model,
      createdAt: now,
      updatedAt: now,
    };

    persistWorkspace((prev) => {
      const cur = prev.conversations[activeConversation.id];
      if (!cur) return prev;
      return {
        ...prev,
        conversations: {
          ...prev.conversations,
          [cur.id]: { ...cur, messages: [...historyForApi, placeholder], updatedAt: now },
        },
      };
    });

    await streamAssistantIntoConversation(activeConversation.id, historyForApi, assistantMsgId);
  }, [
    activeConversation,
    isStreaming,
    persistWorkspace,
    settings.provider.model,
    streamAssistantIntoConversation,
  ]);

  const editAndResendMessage = useCallback(
    async (messageId: string, nextContent: string) => {
      if (!activeConversation || isStreaming) return;
      const trimmed = nextContent.trim();
      if (!trimmed) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === messageId && m.role === 'user');
      if (idx === -1) return;

      const now = new Date().toISOString();
      const updatedUserMsg: ChatMessage = {
        ...activeConversation.messages[idx],
        content: trimmed,
        updatedAt: now,
      };
      const historyForApi = [...activeConversation.messages.slice(0, idx), updatedUserMsg];
      const assistantMsgId = uid('a');
      const placeholder: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        reasoningContent: '',
        model: settings.provider.model,
        createdAt: now,
        updatedAt: now,
      };

      persistWorkspace((prev) => {
        const cur = prev.conversations[activeConversation.id];
        if (!cur) return prev;
        return {
          ...prev,
          conversations: {
            ...prev.conversations,
            [cur.id]: { ...cur, messages: [...historyForApi, placeholder], updatedAt: now },
          },
        };
      });

      await streamAssistantIntoConversation(activeConversation.id, historyForApi, assistantMsgId);
    },
    [
      activeConversation,
      isStreaming,
      persistWorkspace,
      settings.provider.model,
      streamAssistantIntoConversation,
    ],
  );

  const runSync = useCallback(
    async (
      pluginId: 'sync-server' | 'sync-git' | 'sync-webdav' | 'sync-obsidian',
      silent = false,
    ) => {
      if (syncingRef.current) return;
      syncingRef.current = true;
      setSyncStatus((prev) => ({ ...prev, busy: true, error: undefined }));
      try {
        const snapshot = workspaceRef.current;
        const res =
          pluginId === 'sync-server'
            ? await serverSyncPlugin.sync(snapshot, settings.serverSync)
            : pluginId === 'sync-git'
              ? await gitSyncPlugin.sync(snapshot, {
                  ...settings.gitSync,
                  serverSync: settings.serverSync,
                })
              : pluginId === 'sync-obsidian'
                ? isTauriDesktop()
                  ? await syncNativeObsidianVault({
                      workspace: snapshot,
                      vaultPath: settings.obsidianSync.vaultPath,
                      exportSubfolder: settings.obsidianSync.exportSubfolder,
                      importMarkdownToKnowledge: settings.obsidianSync.importMarkdownToKnowledge,
                    })
                  : await obsidianSyncPlugin.sync(snapshot, {
                      ...settings.obsidianSync,
                      serverSync: settings.serverSync,
                    })
                : await webdavSyncPlugin.sync(snapshot, {
                    ...settings.webdavSync,
                    serverSync: settings.serverSync,
                  });

        const normalizedMerged = normalizeWorkspaceSnapshot(res.merged);
        persistWorkspace((prev) => mergeWorkspaces(prev, normalizedMerged).merged, false);
        setSyncStatus({ busy: false, message: res.message, lastSyncedAt: res.syncedAt });
        if (!silent) {
          pushToast(res.message || '同步完成', 'success');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setSyncStatus((prev) => ({ ...prev, busy: false, error: msg }));
        if (!silent) {
          pushToast(`同步失败：${msg}`, 'error');
        }
      } finally {
        syncingRef.current = false;
      }
    },
    [
      persistWorkspace,
      pushToast,
      settings.gitSync,
      settings.obsidianSync,
      settings.serverSync,
      settings.webdavSync,
    ],
  );

  // Debounced background auto-sync on local workspace changes
  useEffect(() => {
    if (!hydrated || !settings.autoSync.enabled || isStreaming) return;
    if (dirtyVersionRef.current === 0) return;

    const delayMs = Math.max(3, settings.autoSync.debounceSeconds || 8) * 1000;
    if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
    autoSyncTimerRef.current = window.setTimeout(() => {
      dirtyVersionRef.current = 0;
      void runSync(settings.autoSync.provider, true);
    }, delayMs);

    return () => {
      if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
    };
  }, [
    hydrated,
    isStreaming,
    runSync,
    settings.autoSync.debounceSeconds,
    settings.autoSync.enabled,
    settings.autoSync.provider,
    workspace.exportedAt,
  ]);

  // Pull remote updates automatically when returning to the app window
  useEffect(() => {
    if (!hydrated || !settings.autoSync.enabled || !settings.autoSync.syncOnFocus) return;
    const onFocus = () => {
      if (!isStreaming) void runSync(settings.autoSync.provider, true);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [
    hydrated,
    isStreaming,
    runSync,
    settings.autoSync.enabled,
    settings.autoSync.provider,
    settings.autoSync.syncOnFocus,
  ]);

  const applyMobilePairing = useCallback(
    async (pair: {
      serverUrl: string;
      authToken?: string;
      useServerForChat: boolean;
      enableAutoSync: boolean;
    }) => {
      const nextServerSync = {
        ...settings.serverSync,
        enabled: true,
        serverUrl: pair.serverUrl,
        authToken: pair.authToken ?? settings.serverSync.authToken,
        useServerForChat: pair.useServerForChat,
      };
      updateSettings((prev) => ({
        ...prev,
        connectionMode: 'server',
        serverSync: nextServerSync,
        autoSync: {
          ...prev.autoSync,
          enabled: pair.enableAutoSync,
          provider: 'sync-server',
        },
      }));
      pushToast(`已扫码连接服务端：${pair.serverUrl}，正在同步...`, 'success');

      try {
        const res = await serverSyncPlugin.sync(workspaceRef.current, nextServerSync);
        const normalizedMerged = normalizeWorkspaceSnapshot(res.merged);
        persistWorkspace((prev) => mergeWorkspaces(prev, normalizedMerged).merged, false);
        setSyncStatus({ busy: false, message: res.message, lastSyncedAt: res.syncedAt });
        pushToast(res.message || '扫码配对并同步成功！', 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setSyncStatus({ busy: false, error: msg });
        pushToast(`已保存服务端地址，但首次同步失败：${msg}`, 'error');
      }
    },
    [persistWorkspace, pushToast, settings.serverSync, updateSettings],
  );

  const importWorkspaceJson = useCallback(
    (rawJson: string) => {
      const parsed = JSON.parse(rawJson) as WorkspaceSnapshot;
      if (!parsed || parsed.schemaVersion !== 1) throw new Error('不支持的备份格式版本');
      persistWorkspace(() => normalizeWorkspaceSnapshot(parsed));
      pushToast('备份已成功导入', 'success');
    },
    [persistWorkspace, pushToast],
  );

  const pluginBridge = useMemo<PluginBridgeHost>(
    () => ({
      getPluginSettings: (pluginId) => {
        const plugin = workspace.userPlugins?.[pluginId];
        if (!plugin) return {};
        // Never expose secret fields to untrusted iframe UIs; secrets stay in host declarative tools only
        return resolvePluginEffectiveSettings(
          plugin,
          workspace.pluginSettings?.[pluginId]?.values,
          undefined,
          false,
        );
      },
      notify: (msg, tone = 'info') => pushToast(msg, tone),
      addFlashcards: (deck, cards) => addFlashcardsBatch(deck, cards),
      saveMemory: (content, category) => addMemory(content, category),
      searchKnowledge: (query, topK = 4) =>
        retrieveKnowledgePassages(query, Object.values(workspace.knowledgeDocs ?? {}), topK).map(
          (h) => ({ docTitle: h.docTitle, excerpt: h.excerpt, score: h.score }),
        ),
      getStudySummary: () => {
        const cards = Object.values(workspace.flashcards).filter((c) => !c.deletedAt);
        return {
          dueFlashcards: cards.filter((c) => isCardDue(c)).length,
          totalFlashcards: cards.length,
          unmasteredErrors: Object.values(workspace.errorNotes).filter(
            (e) => !e.deletedAt && !e.mastered,
          ).length,
          knowledgeDocs: Object.values(workspace.knowledgeDocs ?? {}).filter((d) => !d.deletedAt)
            .length,
        };
      },
    }),
    [
      addFlashcardsBatch,
      addMemory,
      pushToast,
      workspace.errorNotes,
      workspace.flashcards,
      workspace.knowledgeDocs,
      workspace.pluginSettings,
      workspace.userPlugins,
    ],
  );

  return {
    hydrated,
    workspace,
    settings,
    activeTab,
    setActiveTab,
    conversations,
    activeConversation,
    activeConversationId,
    setActiveConversationId,
    pinnedWidgetIds,
    isStreaming,
    syncStatus,
    toasts,
    pushToast,
    dismissToast,
    updateSettings,
    startNewConversation,
    loadDemoShowcase,
    deleteConversation,
    renameConversation,
    togglePinConversation,
    toggleConversationTag,
    toggleStarMessage,
    forkConversationFromMessage,
    updateWidgetState,
    togglePinWidget,
    recordQuizMistake,
    toggleErrorMastered,
    deleteErrorNote,
    rateWidgetFlashcard,
    saveAllWidgetFlashcards,
    updateFlashcard,
    reviewFlashcardById,
    deleteFlashcard,
    importAnkiFlashcards,
    recordStudyActivity,
    addFlashcardsBatch,
    addMemory,
    deleteMemory,
    upsertPromptTemplate,
    deletePromptTemplate,
    saveProviderProfile,
    applyProviderProfile,
    deleteProviderProfile,
    addKnowledgeDoc,
    deleteKnowledgeDoc,
    upsertUserPlugin,
    toggleUserPlugin,
    deleteUserPlugin,
    updatePluginSetting,
    updatePluginSecret,
    upsertMcpServer,
    toggleMcpServer,
    deleteMcpServer,
    updateMcpSecret,
    pluginBridge,
    sendMessage,
    regenerateLastAssistant,
    editAndResendMessage,
    stopStreaming,
    runSync,
    applyMobilePairing,
    importWorkspaceJson,
  };
}
