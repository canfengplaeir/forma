import React, { useState } from 'react';
import { motion } from 'motion/react';
import { CheckSquare, Plus } from 'lucide-react';
import type { ChecklistWidgetData, ChecklistWidgetState } from '@forma/core';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  widgetId: string;
  data: Partial<ChecklistWidgetData>;
  state?: ChecklistWidgetState;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onStateChange?: (state: ChecklistWidgetState) => void;
}

const PRIORITY_STYLE: Record<string, { dot: string; label: string; pill: string }> = {
  high: {
    dot: 'bg-rose-500',
    label: '高优',
    pill: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  medium: {
    dot: 'bg-amber-500',
    label: '中优',
    pill: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  low: {
    dot: 'bg-emerald-500',
    label: '低优',
    pill: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
};

export const ChecklistWidget: React.FC<Props> = ({
  data,
  state,
  streaming,
  pinned,
  onPinToggle,
  onStateChange,
}) => {
  const [newItemText, setNewItemText] = useState('');

  const baseItems = Array.isArray(data.items)
    ? data.items.filter((i) => i && i.id && i.text)
    : [];
  const customItems = state?.customItems ?? [];
  const items = [
    ...baseItems,
    ...customItems.map((c) => ({ ...c, done: false, note: undefined })),
  ];

  const defaultChecked = baseItems.filter((i) => i.done).map((i) => i.id);
  const checkedSet = new Set(state ? state.checkedIds : defaultChecked);

  const completedCount = items.filter((i) => checkedSet.has(i.id)).length;
  const pct = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;

  const emitState = (nextChecked: Set<string>, nextCustom = customItems) => {
    onStateChange?.({
      kind: 'checklist',
      checkedIds: Array.from(nextChecked),
      customItems: nextCustom,
      updatedAt: new Date().toISOString(),
    });
  };

  const toggle = (itemId: string) => {
    const next = new Set(checkedSet);
    if (next.has(itemId)) next.delete(itemId);
    else next.add(itemId);
    emitState(next);
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    const nextCustom = [
      ...customItems,
      { id: `custom-${Date.now().toString(36)}`, text: trimmed },
    ];
    emitState(checkedSet, nextCustom);
    setNewItemText('');
  };

  return (
    <WidgetShell
      title={data.title || '任务清单'}
      badge={`${completedCount}/${items.length} · ${pct}%`}
      description={data.description}
      icon={<CheckSquare className="h-4 w-4" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
    >
      {items.length > 0 && (
        <div className="mb-4">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.07]">
            <motion.div
              className={`h-full rounded-full ${
                pct === 100
                  ? 'bg-emerald-500'
                  : 'bg-gradient-to-r from-blue-600 to-sky-500 dark:from-sky-400 dark:to-teal-300'
              }`}
              initial={false}
              animate={{ width: `${pct}%` }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            />
          </div>
        </div>
      )}

      <ul className="space-y-2">
        {items.map((item) => {
          const isDone = checkedSet.has(item.id);
          const prio = item.priority ? PRIORITY_STYLE[item.priority] : null;
          return (
            <li key={item.id}>
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => toggle(item.id)}
                className={`group flex w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                  isDone
                    ? 'border-emerald-500/20 bg-emerald-500/[0.04] dark:bg-emerald-400/[0.05]'
                    : 'border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8]/60 dark:bg-white/[0.015] hover:border-black/[0.15] dark:hover:border-white/[0.18] hover:bg-white dark:hover:bg-white/[0.03]'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all duration-200 ${
                    isDone
                      ? 'border-emerald-500 bg-emerald-500 text-white shadow-xs shadow-emerald-500/30'
                      : 'border-zinc-300 dark:border-zinc-600 group-hover:border-zinc-500 dark:group-hover:border-zinc-400'
                  }`}
                >
                  <svg viewBox="0 0 14 14" className="h-3.5 w-3.5" fill="none">
                    <motion.path
                      d="M2.5 7.5L5.5 10.5L11.5 3.5"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={false}
                      animate={{ pathLength: isDone ? 1 : 0, opacity: isDone ? 1 : 0 }}
                      transition={{ duration: 0.22, ease: 'easeOut' }}
                    />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[13.5px] leading-snug transition-colors ${
                        isDone
                          ? 'line-through text-zinc-400 dark:text-zinc-500'
                          : 'text-zinc-800 dark:text-zinc-100'
                      }`}
                    >
                      {item.text}
                    </span>
                    {prio && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${prio.pill}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${prio.dot}`} />
                        {prio.label}
                      </span>
                    )}
                  </div>
                  {item.note && (
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{item.note}</p>
                  )}
                </div>
              </motion.button>
            </li>
          );
        })}
      </ul>

      {!streaming && (
        <form onSubmit={handleAddItem} className="mt-3 flex items-center gap-2">
          <input
            type="text"
            value={newItemText}
            onChange={(e) => setNewItemText(e.target.value)}
            placeholder="补充一条待办（回车添加）..."
            className="flex-1 rounded-xl border border-dashed border-black/[0.1] dark:border-white/[0.1] bg-transparent px-3 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 placeholder:text-zinc-400 focus:border-blue-500/60 dark:focus:border-sky-400/60 focus:outline-none transition-colors"
          />
          {newItemText.trim() && (
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3 py-1.5 text-xs font-medium text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              添加
            </button>
          )}
        </form>
      )}
    </WidgetShell>
  );
};
