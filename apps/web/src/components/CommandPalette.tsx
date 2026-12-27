import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookMarked,
  BookOpen,
  Brain,
  GraduationCap,
  Layers,
  LayoutGrid,
  MessageSquare,
  Moon,
  Palette,
  Pin,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Star,
  Sun,
  X,
} from 'lucide-react';
import {
  DEFAULT_PROMPT_TEMPLATES,
  type Conversation,
  type ErrorNote,
  type KnowledgeDoc,
  type PromptTemplate,
  type ProviderProfile,
  type StudioThemePreset,
  type UserComponentPlugin,
  type UserMemory,
} from '@forma/core';
import type { ActiveTab } from '../store/useAppStore.js';

interface CommandAction {
  id: string;
  group: string;
  label: string;
  hint?: string;
  searchText?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  conversations: Conversation[];
  knowledgeDocs?: KnowledgeDoc[];
  errorNotes?: ErrorNote[];
  memories?: UserMemory[];
  userPlugins?: UserComponentPlugin[];
  promptTemplates?: PromptTemplate[];
  themePresets?: StudioThemePreset[];
  providerProfiles?: ProviderProfile[];
  isDark: boolean;
  thinkingEnabled: boolean;
  chatUiMode?: 'auto' | 'plain';
  onNewChat: () => void;
  onLoadDemo: () => void;
  onSelectConversation: (id: string) => void;
  onNavigate: (tab: ActiveTab) => void;
  onToggleTheme: () => void;
  onToggleThinking: () => void;
  onToggleChatUiMode?: () => void;
  onQuickSync: () => void;
  onRunPluginPrompt?: (prompt: string) => void;
  onInsertPromptTemplate?: (prompt: string) => void;
  onSelectThemePreset?: (presetId: string) => void;
  onApplyProviderProfile?: (profileId: string) => void;
}

function buildSnippet(text: string, q: string): string {
  const lower = text.toLowerCase();
  const idx = lower.indexOf(q);
  if (idx === -1) return text.slice(0, 40);
  const start = Math.max(0, idx - 12);
  const end = Math.min(text.length, idx + q.length + 28);
  return `${start > 0 ? '…' : ''}${text.slice(start, end).replace(/\s+/g, ' ')}${end < text.length ? '…' : ''}`;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  conversations,
  knowledgeDocs = [],
  errorNotes = [],
  memories = [],
  userPlugins = [],
  promptTemplates = [],
  themePresets = [],
  providerProfiles = [],
  isDark,
  thinkingEnabled,
  chatUiMode = 'auto',
  onNewChat,
  onLoadDemo,
  onSelectConversation,
  onNavigate,
  onToggleTheme,
  onToggleThinking,
  onToggleChatUiMode,
  onQuickSync,
  onRunPluginPrompt,
  onInsertPromptTemplate,
  onSelectThemePreset,
  onApplyProviderProfile,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const baseActions = useMemo<CommandAction[]>(() => {
    const core: CommandAction[] = [
      {
        id: 'new-chat',
        group: '快捷操作',
        label: '新建空白对话',
        hint: 'Chat',
        icon: <Plus className="h-4 w-4" />,
        run: onNewChat,
      },
      {
        id: 'load-demo',
        group: '快捷操作',
        label: '载入 Intelligent UI 交互演示',
        hint: '无需 API Key',
        icon: <Sparkles className="h-4 w-4" />,
        run: onLoadDemo,
      },
      {
        id: 'toggle-thinking',
        group: '快捷操作',
        label: thinkingEnabled ? '关闭 DeepSeek 深度思考模式' : '开启 DeepSeek 深度思考模式',
        hint: 'Thinking',
        icon: <Brain className="h-4 w-4" />,
        run: onToggleThinking,
      },
      ...(onToggleChatUiMode
        ? [
            {
              id: 'toggle-ui-mode',
              group: '快捷操作',
              label:
                chatUiMode === 'plain'
                  ? '切换为「智能按需」模式（支持交互组件）'
                  : '切换为「纯净聊天」模式（零组件，极速省 Token）',
              hint: chatUiMode === 'plain' ? '当前：纯净' : '当前：智能按需',
              icon: <Sparkles className="h-4 w-4" />,
              run: onToggleChatUiMode,
            },
          ]
        : []),
      {
        id: 'toggle-theme',
        group: '快捷操作',
        label: isDark ? '切换为暖纸浅色主题' : '切换为黑曜石深色主题',
        hint: 'Theme',
        icon: isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />,
        run: onToggleTheme,
      },
      {
        id: 'quick-sync',
        group: '快捷操作',
        label: '立即跨端同步数据',
        hint: 'Sync',
        icon: <RefreshCw className="h-4 w-4" />,
        run: onQuickSync,
      },
      {
        id: 'nav-chat',
        group: '导航切换',
        label: '前往：智能对话',
        icon: <MessageSquare className="h-4 w-4" />,
        run: () => onNavigate('chat'),
      },
      {
        id: 'nav-workspace',
        group: '导航切换',
        label: '前往：我的工作台（已钉选工具与记忆）',
        icon: <LayoutGrid className="h-4 w-4" />,
        run: () => onNavigate('workspace'),
      },
      {
        id: 'nav-study',
        group: '导航切换',
        label: '前往：学习库（FSRS 闪卡、错题本与知识库）',
        icon: <GraduationCap className="h-4 w-4" />,
        run: () => onNavigate('study'),
      },
      {
        id: 'nav-plugins',
        group: '导航切换',
        label: '前往：插件与 MCP 扩展中心',
        icon: <Puzzle className="h-4 w-4" />,
        run: () => onNavigate('plugins'),
      },
      {
        id: 'nav-settings',
        group: '导航切换',
        label: '前往：设置',
        icon: <Settings className="h-4 w-4" />,
        run: () => onNavigate('settings'),
      },
    ];

    const pluginCmds: CommandAction[] = [];
    if (onRunPluginPrompt) {
      for (const p of userPlugins) {
        if (p.deletedAt || !p.enabled || !p.paletteCommands?.length) continue;
        for (const pc of p.paletteCommands) {
          pluginCmds.push({
            id: `plugin-cmd-${p.id}-${pc.id}`,
            group: '插件指令',
            label: pc.label,
            hint: pc.hint || p.name,
            icon: <Puzzle className="h-4 w-4 text-blue-500 dark:text-sky-400" />,
            run: () => onRunPluginPrompt(pc.prompt),
          });
        }
      }
    }

    const extraCmds: CommandAction[] = [];
    if (onSelectThemePreset) {
      for (const preset of themePresets) {
        extraCmds.push({
          id: `theme-preset-${preset.id}`,
          group: '配色主题',
          label: `切换工作室配色：${preset.name}`,
          hint: preset.tagline,
          icon: <Palette className="h-4 w-4 text-violet-500" />,
          run: () => onSelectThemePreset(preset.id),
        });
      }
    }
    if (onApplyProviderProfile) {
      for (const prof of providerProfiles) {
        extraCmds.push({
          id: `provider-prof-${prof.id}`,
          group: '模型档案',
          label: `切换模型档案：${prof.name}`,
          hint: `${prof.model} · ${prof.baseUrl.replace(/^https?:\/\//, '')}`,
          icon: <Layers className="h-4 w-4 text-sky-500" />,
          run: () => onApplyProviderProfile(prof.id),
        });
      }
    }
    if (onInsertPromptTemplate) {
      const mergedTemplates = [
        ...promptTemplates.filter((t) => !t.deletedAt),
        ...DEFAULT_PROMPT_TEMPLATES,
      ];
      for (const tpl of mergedTemplates) {
        extraCmds.push({
          id: `prompt-tpl-${tpl.id}`,
          group: '提示词模板',
          label: tpl.title,
          hint: `${tpl.category} · ${tpl.prompt.slice(0, 42)}`,
          icon: <BookOpen className="h-4 w-4 text-indigo-500" />,
          run: () => onInsertPromptTemplate(tpl.prompt),
        });
      }
    }

    return [...core, ...pluginCmds, ...extraCmds];
  }, [
    chatUiMode,
    isDark,
    onApplyProviderProfile,
    onInsertPromptTemplate,
    onLoadDemo,
    onNavigate,
    onNewChat,
    onQuickSync,
    onRunPluginPrompt,
    onSelectThemePreset,
    onToggleChatUiMode,
    onToggleTheme,
    onToggleThinking,
    promptTemplates,
    providerProfiles,
    themePresets,
    thinkingEnabled,
    userPlugins,
  ]);

  const filtered = useMemo<CommandAction[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const recentConvs: CommandAction[] = conversations.slice(0, 8).map((c) => ({
        id: `conv-${c.id}`,
        group: c.pinned ? '置顶会话' : '历史会话',
        label: c.title,
        hint: `${c.messages.length} 条消息`,
        icon: c.pinned ? (
          <Pin className="h-3.5 w-3.5 text-amber-500" />
        ) : (
          <MessageSquare className="h-4 w-4 opacity-60" />
        ),
        run: () => onSelectConversation(c.id),
      }));
      return [...baseActions, ...recentConvs];
    }

    const hits: CommandAction[] = [];

    // 1. Matching commands
    for (const a of baseActions) {
      if (
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        (a.hint && a.hint.toLowerCase().includes(q))
      ) {
        hits.push(a);
      }
    }

    // 2. Full-text search across all Conversations (title + message snippets)
    for (const c of conversations) {
      const titleHit = c.title.toLowerCase().includes(q);
      const matchedMsg = !titleHit
        ? c.messages.find((m) => m.content.toLowerCase().includes(q))
        : undefined;
      if (titleHit || matchedMsg) {
        hits.push({
          id: `conv-${c.id}`,
          group: '会话全文',
          label: c.title,
          hint: matchedMsg ? buildSnippet(matchedMsg.content, q) : `${c.messages.length} 条消息`,
          icon: <MessageSquare className="h-4 w-4 text-blue-500" />,
          run: () => onSelectConversation(c.id),
        });
      }
    }

    // 3. Search Local Knowledge Base docs
    for (const doc of knowledgeDocs) {
      if (doc.deletedAt) continue;
      const hitTitle = doc.title.toLowerCase().includes(q);
      const hitContent = !hitTitle && doc.content.toLowerCase().includes(q);
      if (hitTitle || hitContent) {
        hits.push({
          id: `doc-${doc.id}`,
          group: '知识库',
          label: doc.title,
          hint: hitContent ? buildSnippet(doc.content, q) : doc.sourceType.toUpperCase(),
          icon: <BookMarked className="h-4 w-4 text-emerald-500" />,
          run: () => onNavigate('study'),
        });
      }
    }

    // 4. Search Error Notebook items
    for (const err of errorNotes) {
      if (err.deletedAt) continue;
      if (
        err.topic.toLowerCase().includes(q) ||
        err.question.toLowerCase().includes(q) ||
        (err.explanation && err.explanation.toLowerCase().includes(q))
      ) {
        hits.push({
          id: `err-${err.id}`,
          group: '错题本',
          label: err.question,
          hint: `${err.topic}${err.mastered ? ' · 已掌握' : ' · 待攻克'}`,
          icon: <BookOpen className="h-4 w-4 text-rose-500" />,
          run: () => onNavigate('study'),
        });
      }
    }

    // 5. Search Starred Insights
    for (const c of conversations) {
      for (const m of c.messages) {
        if (!m.starred) continue;
        if (m.content.toLowerCase().includes(q) || c.title.toLowerCase().includes(q)) {
          hits.push({
            id: `star-${c.id}-${m.id}`,
            group: '星标精华',
            label: buildSnippet(m.content, q),
            hint: `来自：${c.title}`,
            icon: <Star className="h-4 w-4 text-amber-500 fill-current" />,
            run: () => onSelectConversation(c.id),
          });
        }
      }
    }

    // 6. Search Long-Term Memories
    for (const mem of memories) {
      if (mem.deletedAt) continue;
      if (mem.content.toLowerCase().includes(q) || mem.category.toLowerCase().includes(q)) {
        hits.push({
          id: `mem-${mem.id}`,
          group: '长期记忆',
          label: mem.content,
          hint: mem.category,
          icon: <Sparkles className="h-4 w-4 text-amber-500" />,
          run: () => onNavigate('workspace'),
        });
      }
    }

    return hits.slice(0, 30);
  }, [
    baseActions,
    conversations,
    errorNotes,
    knowledgeDocs,
    memories,
    onNavigate,
    onSelectConversation,
    query,
  ]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // Prevent confirming Chinese/Japanese IME candidates from immediately triggering a command
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) =>
          filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (e.key === 'Enter' && filtered[selectedIdx]) {
        e.preventDefault();
        filtered[selectedIdx].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filtered, onClose, open, selectedIdx]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-[85] flex items-start justify-center bg-black/48 backdrop-blur-sm pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-[12vh] px-2 sm:px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-xl max-h-[82dvh] flex-col overflow-hidden rounded-2xl border border-black/[0.085] dark:border-white/[0.12] bg-white/97 dark:bg-[#15171F]/97 backdrop-blur-2xl shadow-[0_24px_64px_-16px_rgba(0,0,0,0.3)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_28px_72px_-16px_rgba(0,0,0,0.8)]"
          >
            <div className="flex shrink-0 items-center gap-2.5 border-b border-black/[0.06] dark:border-white/[0.07] pl-4 pr-2 sm:pr-4 py-2 sm:py-3">
              <Search className="h-4 w-4 shrink-0 text-zinc-400" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="全局搜索：命令、对话全文、知识库、错题本、长期记忆..."
                className="min-w-0 flex-1 bg-transparent py-1.5 text-[15px] sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
              />
              <kbd className="hidden sm:inline-block rounded-md border border-black/[0.08] dark:border-white/[0.1] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                ESC
              </kbd>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭搜索"
                className="flex sm:hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-black/[0.05] dark:text-zinc-400 dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:max-h-96">
              {filtered.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-400">
                  未找到匹配的命令、会话、知识库或记忆
                </p>
              ) : (
                filtered.map((item, idx) => {
                  const active = idx === selectedIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => {
                        item.run();
                        onClose();
                      }}
                      className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] sm:text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                          : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="shrink-0 opacity-85">{item.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-medium">{item.label}</span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.2 text-[10px] font-medium ${
                              active
                                ? 'bg-white/20 text-white dark:bg-black/15 dark:text-zinc-900'
                                : 'bg-black/[0.05] text-zinc-500 dark:bg-white/[0.08] dark:text-zinc-400'
                            }`}
                          >
                            {item.group}
                          </span>
                        </div>
                        {item.hint && (
                          <div
                            className={`mt-0.5 truncate text-[11px] sm:text-[10.5px] ${
                              active ? 'opacity-75' : 'text-zinc-400'
                            }`}
                          >
                            {item.hint}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex shrink-0 items-center justify-between border-t border-black/[0.05] dark:border-white/[0.06] bg-[#FAFAF8]/80 dark:bg-white/[0.02] px-4 py-2 text-[11px] text-zinc-400">
              <span className="hidden sm:inline">↑↓ 选择 · Enter 执行</span>
              <span className="ml-auto tabular-nums">{filtered.length} 项结果</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};
