import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  BookOpen,
  Brain,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_PROMPT_TEMPLATES,
  parseIntelligentContent,
  type ChecklistWidgetData,
  type ChecklistWidgetState,
  type Conversation,
  type ErrorNote,
  type FsrsRating,
  type PinnedWidget,
  type PluginRegistry,
  type PromptTemplate,
  type UserComponentPlugin,
  type UserMemory,
  type WidgetSegment,
  type WidgetState,
} from '@forma/core';
import {
  WidgetBlockRenderer,
  type PluginBridgeHost,
  type RawFlashcardItem,
} from '@forma/ui-engine';

interface WorkspaceViewProps {
  conversations: Conversation[];
  pinnedWidgets: PinnedWidget[];
  widgetStates: Record<string, WidgetState>;
  memories: UserMemory[];
  promptTemplates?: PromptTemplate[];
  pluginRegistry?: PluginRegistry;
  userPlugins: UserComponentPlugin[];
  pluginBridge?: PluginBridgeHost;
  isDark: boolean;
  onWidgetStateChange: (widgetId: string, state: WidgetState) => void;
  onUnpin: (pw: PinnedWidget) => void;
  onQuizMistake: (mistake: Omit<ErrorNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onQuizSubmit?: (score: number, total: number) => void;
  onFlashcardRate: (
    card: RawFlashcardItem,
    deck: string,
    rating: FsrsRating,
    sourceWidgetId: string,
  ) => void;
  onFlashcardsSaveAll?: (
    cards: RawFlashcardItem[],
    deck: string,
    sourceWidgetId: string,
  ) => void;
  onPomodoroComplete?: (title: string, completedSessions: number) => void;
  onAddMemory: (content: string, category: UserMemory['category']) => void;
  onDeleteMemory: (id: string) => void;
  onUpsertPromptTemplate?: (tpl: { id?: string; title: string; category: string; prompt: string }) => void;
  onDeletePromptTemplate?: (id: string) => void;
  onAskFollowUp: (prompt: string) => void;
  onSelectConversation?: (convId: string) => void;
  onToggleStarMessage?: (convId: string, msgId: string) => void;
}

const MEMORY_CAT_LABEL: Record<UserMemory['category'], string> = {
  preference: '偏好',
  learning: '学习画像',
  goal: '目标',
  fact: '事实',
};

const DEFAULT_VISIBLE_TASK_LIMIT = 14;

interface AggregatedTask {
  widgetId: string;
  widgetTitle: string;
  itemId: string;
  text: string;
  done: boolean;
  priority?: 'low' | 'medium' | 'high';
  allCheckedIds: string[];
  customItems?: ChecklistWidgetState['customItems'];
}

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  conversations,
  pinnedWidgets,
  widgetStates,
  memories,
  promptTemplates = [],
  pluginRegistry,
  userPlugins,
  pluginBridge,
  isDark,
  onWidgetStateChange,
  onUnpin,
  onQuizMistake,
  onQuizSubmit,
  onFlashcardRate,
  onFlashcardsSaveAll,
  onPomodoroComplete,
  onAddMemory,
  onDeleteMemory,
  onUpsertPromptTemplate,
  onDeletePromptTemplate,
  onAskFollowUp,
  onSelectConversation,
  onToggleStarMessage,
}) => {
  const [memInput, setMemInput] = useState('');
  const [memCat, setMemCat] = useState<UserMemory['category']>('learning');
  const [showCompletedTasks, setShowCompletedTasks] = useState(false);
  const [showAllTasks, setShowAllTasks] = useState(false);
  const [tplTitle, setTplTitle] = useState('');
  const [tplCategory, setTplCategory] = useState('学习');
  const [tplPrompt, setTplPrompt] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const customTemplates = promptTemplates
    .filter((t) => !t.deletedAt)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  const activePinned = pinnedWidgets
    .filter((p) => !p.deletedAt)
    .sort((a, b) => Date.parse(b.pinnedAt) - Date.parse(a.pinnedAt));

  const activeMemories = memories
    .filter((m) => !m.deletedAt)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  const starredInsights = useMemo(() => {
    const list: Array<{
      convId: string;
      convTitle: string;
      msgId: string;
      excerpt: string;
      updatedAt: string;
    }> = [];
    for (const conv of conversations) {
      if (conv.deletedAt) continue;
      for (const msg of conv.messages) {
        if (msg.starred) {
          list.push({
            convId: conv.id,
            convTitle: conv.title,
            msgId: msg.id,
            excerpt: msg.content.replace(/```[\s\S]*?```/g, '[交互组件]').trim().slice(0, 220),
            updatedAt: msg.updatedAt,
          });
        }
      }
    }
    return list.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }, [conversations]);

  // Aggregate all checklist tasks across all active conversations in real time
  const aggregatedTasks = useMemo<AggregatedTask[]>(() => {
    const tasks: AggregatedTask[] = [];
    for (const conv of conversations) {
      if (conv.deletedAt) continue;
      for (const msg of conv.messages) {
        if (msg.role !== 'assistant' || !msg.content.includes('iui:checklist')) continue;
        const segments = parseIntelligentContent(msg.content, msg.id);
        for (const seg of segments) {
          if (seg.kind !== 'widget' || seg.widgetType !== 'checklist' || !seg.data) continue;
          const data = seg.data as Partial<ChecklistWidgetData>;
          const st =
            widgetStates[seg.id]?.kind === 'checklist'
              ? (widgetStates[seg.id] as ChecklistWidgetState)
              : undefined;
          const baseItems = Array.isArray(data.items)
            ? data.items.filter((i) => i?.id && i?.text)
            : [];
          const customItems = st?.customItems ?? [];
          const defaultChecked = baseItems.filter((i) => i.done).map((i) => i.id);
          const checkedIds = st ? st.checkedIds : defaultChecked;
          const checkedSet = new Set(checkedIds);

          for (const item of [...baseItems, ...customItems]) {
            tasks.push({
              widgetId: seg.id,
              widgetTitle: data.title || conv.title,
              itemId: item.id,
              text: item.text,
              done: checkedSet.has(item.id),
              priority: item.priority,
              allCheckedIds: checkedIds,
              customItems,
            });
          }
        }
      }
    }
    return tasks;
  }, [conversations, widgetStates]);

  const pendingCount = aggregatedTasks.filter((t) => !t.done).length;
  const visibleTasks = showCompletedTasks
    ? aggregatedTasks
    : aggregatedTasks.filter((t) => !t.done);
  const displayedTasks = showAllTasks
    ? visibleTasks
    : visibleTasks.slice(0, DEFAULT_VISIBLE_TASK_LIMIT);
  const hasOverflowTasks = visibleTasks.length > DEFAULT_VISIBLE_TASK_LIMIT;

  const toggleAggregatedTask = (task: AggregatedTask) => {
    const next = new Set(task.allCheckedIds);
    if (next.has(task.itemId)) next.delete(task.itemId);
    else next.add(task.itemId);
    onWidgetStateChange(task.widgetId, {
      kind: 'checklist',
      checkedIds: Array.from(next),
      customItems: task.customItems,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-4 md:py-6 sm:px-8 safe-pb">
      <div className="mx-auto max-w-5xl space-y-6 md:space-y-8 pb-8">
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="hidden md:block">
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-50">
              工作台
            </h1>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              集中管理待办、固定工具、星标收藏、常用提示词与个人偏好记忆。
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onAskFollowUp(
                `结合我当前还有 ${pendingCount} 项未完成待办，帮我理一下今天最值得先做的 3 件事，给出简洁清晰的行动清单（iui:checklist）。`,
              )
            }
            className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.12] bg-[var(--forma-surface)] px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-zinc-500" />
            规划今日待办
          </button>
        </header>

        {/* Global Aggregated Tasks */}
        {aggregatedTasks.length > 0 && (
          <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[var(--forma-surface)] p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-zinc-500" />
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  待办清单
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-black/[0.045] dark:bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
                  待办 {pendingCount} / 总计 {aggregatedTasks.length}
                </span>
                <button
                  type="button"
                  onClick={() => setShowCompletedTasks((s) => !s)}
                  className="min-h-9 rounded-lg px-2.5 py-1 text-xs font-medium text-zinc-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  {showCompletedTasks ? '仅看未完成' : '显示已完成'}
                </button>
              </div>
            </div>

            {visibleTasks.length === 0 ? (
              <p className="rounded-xl bg-[#FAFAF8] dark:bg-white/[0.025] py-5 text-center text-xs text-emerald-600 dark:text-emerald-400">
                所有待办任务已全部完成！
              </p>
            ) : (
              <>
                <ul className="space-y-1.5">
                  {displayedTasks.map((t) => (
                    <li key={`${t.widgetId}:${t.itemId}`}>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.99 }}
                        onClick={() => toggleAggregatedTask(t)}
                        className={`flex min-h-11 w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                          t.done
                            ? 'border-emerald-500/20 bg-emerald-500/[0.04] opacity-70'
                            : 'border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8]/70 dark:bg-white/[0.02] hover:border-black/[0.15] dark:hover:border-white/[0.16]'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            t.done
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-zinc-300 dark:border-zinc-600'
                          }`}
                        >
                          {t.done && <Check className="h-3.5 w-3.5" />}
                        </span>
                        <span
                          className={`flex-1 text-[13.5px] leading-snug ${
                            t.done
                              ? 'line-through text-zinc-400'
                              : 'text-zinc-800 dark:text-zinc-100'
                          }`}
                        >
                          {t.text}
                        </span>
                        <span className="hidden sm:inline max-w-[160px] truncate rounded-full bg-black/[0.04] dark:bg-white/[0.06] px-2 py-0.5 text-[10px] text-zinc-500">
                          {t.widgetTitle}
                        </span>
                      </motion.button>
                    </li>
                  ))}
                </ul>

                {hasOverflowTasks && (
                  <div className="mt-3 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setShowAllTasks((v) => !v)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] px-4 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer tabular-nums"
                    >
                      {showAllTasks ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          收起列表
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          展开全部 ({visibleTasks.length})
                        </>
                      )}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* Pinned Widgets */}
        <section>
          <div className="mb-3 flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-zinc-500" />
            <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              已钉选工具与交互组件
            </h2>
            <span className="rounded-full bg-black/[0.05] dark:bg-white/[0.07] px-2 py-0.5 text-[11px] font-medium tabular-nums text-zinc-500">
              {activePinned.length}
            </span>
          </div>

          {activePinned.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/[0.12] dark:border-white/[0.12] bg-white/50 dark:bg-white/[0.02] p-8 sm:p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              还没有钉选任何交互组件。在对话中点击任意估算器、番茄钟、思维导图或沙箱右上角的「钉选」，即可固定到这里长期使用。
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {activePinned.map((pw) => {
                const seg: WidgetSegment = {
                  kind: 'widget',
                  id: pw.widgetId,
                  widgetType: pw.widgetType,
                  status: 'complete',
                  raw: pw.rawPayload,
                  data: pw.parsedData,
                  title: pw.title,
                };
                return (
                  <div key={pw.id} className="min-w-0">
                    <WidgetBlockRenderer
                      segment={seg}
                      widgetState={widgetStates[pw.widgetId]}
                      pluginRegistry={pluginRegistry}
                      userPlugins={userPlugins}
                      pinned
                      isDark={isDark}
                      onStateChange={onWidgetStateChange}
                      onPinToggle={() => onUnpin(pw)}
                      onQuizMistake={onQuizMistake}
                      onQuizSubmit={onQuizSubmit}
                      onFlashcardRate={onFlashcardRate}
                      onFlashcardsSaveAll={onFlashcardsSaveAll}
                      onPomodoroComplete={onPomodoroComplete}
                      onAskFollowUp={onAskFollowUp}
                      pluginBridge={pluginBridge}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Starred Insights / Message Bookmarks */}
        {starredInsights.length > 0 && (
          <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[var(--forma-surface)] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-zinc-500" />
                <h2 className="text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                  收藏内容（{starredInsights.length}）
                </h2>
              </div>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {starredInsights.slice(0, 8).map((item) => (
                <div
                  key={`${item.convId}:${item.msgId}`}
                  className="flex flex-col justify-between rounded-xl border border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8] dark:bg-white/[0.025] p-3.5"
                >
                  <p className="line-clamp-3 text-xs leading-relaxed text-zinc-700 dark:text-zinc-200 whitespace-pre-wrap">
                    {item.excerpt || '（含交互组件回答）'}
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
                    <span className="truncate text-[11px] font-medium text-zinc-400">
                      来自：{item.convTitle}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {onSelectConversation && (
                        <button
                          type="button"
                          onClick={() => onSelectConversation(item.convId)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.1] cursor-pointer"
                        >
                          回原对话
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {onToggleStarMessage && (
                        <button
                          type="button"
                          onClick={() => onToggleStarMessage(item.convId, item.msgId)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-amber-500 hover:opacity-75 cursor-pointer"
                          title="取消收藏"
                          aria-label="取消收藏"
                        >
                          <Star className="h-4 w-4 fill-current" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Reusable Prompt Template Library */}
        <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[var(--forma-surface)] p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-zinc-500" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                常用提示词
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                保存高频提问模板，在对话框 `+` 菜单中一键填入。
              </p>
            </div>
          </div>

          {onUpsertPromptTemplate && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!tplTitle.trim() || !tplPrompt.trim()) return;
                onUpsertPromptTemplate({
                  title: tplTitle,
                  category: tplCategory,
                  prompt: tplPrompt,
                });
                setTplTitle('');
                setTplPrompt('');
              }}
              className="space-y-2.5 rounded-xl border border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8] dark:bg-white/[0.02] p-3.5"
            >
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={tplTitle}
                  onChange={(e) => setTplTitle(e.target.value)}
                  placeholder="模板标题（如：每日英语精读打卡）"
                  className="min-h-11 w-full sm:flex-1 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#14161D] px-3.5 py-2 text-sm sm:text-xs focus:outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tplCategory}
                    onChange={(e) => setTplCategory(e.target.value)}
                    placeholder="分类"
                    className="min-h-11 flex-1 sm:w-28 sm:flex-initial rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#14161D] px-3.5 py-2 text-sm sm:text-xs focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    新增模板
                  </button>
                </div>
              </div>
              <textarea
                rows={2}
                value={tplPrompt}
                onChange={(e) => setTplPrompt(e.target.value)}
                placeholder="输入提示词正文（可指定需要生成的组件，如 iui:steps / iui:math-plot / iui:flashcard）..."
                className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#14161D] px-3.5 py-2.5 text-sm sm:text-xs leading-relaxed focus:outline-none"
              />
            </form>
          )}

          <div className="grid gap-2.5 sm:grid-cols-2">
            {[...customTemplates, ...DEFAULT_PROMPT_TEMPLATES].map((tpl) => {
              const isBuiltin = tpl.id.startsWith('builtin-');
              const delKey = `tpl:${tpl.id}`;
              const confirming = confirmDeleteKey === delKey;
              return (
                <div
                  key={tpl.id}
                  className="flex flex-col justify-between rounded-xl border border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8] dark:bg-white/[0.025] p-3.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {tpl.title}
                      </span>
                      <span className="shrink-0 rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-zinc-500">
                        {tpl.category}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {tpl.prompt}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
                    <span className="text-[11px] text-zinc-400">
                      {isBuiltin ? '官方精选' : '自定义同步'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAskFollowUp(tpl.prompt)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] px-3 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.1] cursor-pointer"
                      >
                        立即发起
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                      {!isBuiltin && onDeletePromptTemplate && (
                        confirming ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeletePromptTemplate(tpl.id);
                                setConfirmDeleteKey(null);
                              }}
                              className="min-h-9 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white cursor-pointer"
                            >
                              确认
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="min-h-9 rounded-lg px-2 text-xs text-zinc-500 cursor-pointer"
                            >
                              取消
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(delKey)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                            title="删除模板"
                            aria-label="删除模板"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* User Long-term Memory */}
        <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[var(--forma-surface)] p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <Brain className="h-4 w-4 text-zinc-500" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                长期记忆与偏好
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                AI 会在对话中参考这些背景与偏好，你可以随时增删。
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!memInput.trim()) return;
              onAddMemory(memInput, memCat);
              setMemInput('');
            }}
            className="mb-4 flex flex-col sm:flex-row gap-2"
          >
            <select
              value={memCat}
              onChange={(e) => setMemCat(e.target.value as UserMemory['category'])}
              className="min-h-11 w-full sm:w-32 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#F7F7F5] dark:bg-white/[0.04] px-3.5 py-2 text-sm sm:text-xs text-zinc-700 dark:text-zinc-200"
            >
              <option value="learning" className="bg-white dark:bg-[#16181D]">
                学习画像
              </option>
              <option value="goal" className="bg-white dark:bg-[#16181D]">
                长期目标
              </option>
              <option value="preference" className="bg-white dark:bg-[#16181D]">
                回答偏好
              </option>
              <option value="fact" className="bg-white dark:bg-[#16181D]">
                个人事实
              </option>
            </select>
            <input
              type="text"
              value={memInput}
              onChange={(e) => setMemInput(e.target.value)}
              placeholder="例如：正在备考计算机 408 / 希望讲解数学概念时优先配交互画布"
              className="min-h-11 w-full sm:flex-1 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-transparent px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-blue-500/60 dark:focus:border-sky-400/60 focus:outline-none"
            />
            <motion.button
              type="submit"
              whileTap={{ scale: 0.96 }}
              className="inline-flex min-h-11 w-full sm:w-auto shrink-0 items-center justify-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              添加记忆
            </motion.button>
          </form>

          {activeMemories.length === 0 ? (
            <p className="text-xs text-zinc-400">暂无长期记忆条目。</p>
          ) : (
            <ul className="space-y-2">
              {activeMemories.map((m) => {
                const delKey = `mem:${m.id}`;
                const confirming = confirmDeleteKey === delKey;
                return (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.05] dark:border-white/[0.06] bg-[#FAFAF8] dark:bg-white/[0.025] px-3.5 py-2.5 text-sm min-h-11"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0 rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2.5 py-0.5 text-[10.5px] font-semibold text-zinc-600 dark:text-zinc-300">
                        {MEMORY_CAT_LABEL[m.category]}
                      </span>
                      <span className="text-[13.5px] text-zinc-800 dark:text-zinc-200 break-words">
                        {m.content}
                      </span>
                    </div>
                    {confirming ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteMemory(m.id);
                            setConfirmDeleteKey(null);
                          }}
                          className="min-h-9 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          确认
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="min-h-9 rounded-lg px-2 text-xs text-zinc-500 cursor-pointer"
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(delKey)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                        title="删除"
                        aria-label="删除记忆"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
