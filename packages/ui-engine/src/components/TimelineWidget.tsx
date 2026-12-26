import React from 'react';
import { motion } from 'motion/react';
import { CalendarClock, Check } from 'lucide-react';
import type { TimelineWidgetData, TimelineWidgetState } from '@forma/core';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  widgetId: string;
  data: Partial<TimelineWidgetData>;
  state?: TimelineWidgetState;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onStateChange?: (state: TimelineWidgetState) => void;
}

export const TimelineWidget: React.FC<Props> = ({
  data,
  state,
  streaming,
  pinned,
  onPinToggle,
  onStateChange,
}) => {
  const steps = Array.isArray(data.steps) ? data.steps.filter((s) => s && s.id && s.title) : [];
  const defaultDone = steps.filter((s) => s.done).map((s) => s.id);
  const completedSet = new Set(state ? state.completedStepIds : defaultDone);
  const pct = steps.length > 0 ? Math.round((completedSet.size / steps.length) * 100) : 0;

  const toggleStep = (stepId: string) => {
    const next = new Set(completedSet);
    if (next.has(stepId)) next.delete(stepId);
    else next.add(stepId);
    onStateChange?.({
      kind: 'timeline',
      completedStepIds: Array.from(next),
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <WidgetShell
      title={data.title || '时间轴 / 学习路线'}
      badge={`${completedSet.size}/${steps.length} · ${pct}%`}
      description={data.description}
      icon={<CalendarClock className="h-4 w-4" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
    >
      <div className="relative ml-3">
        <div className="absolute top-3 bottom-3 left-0 w-[2px] rounded-full bg-black/[0.07] dark:bg-white/[0.08]">
          <motion.div
            className="w-full rounded-full bg-emerald-500"
            initial={false}
            animate={{ height: `${pct}%` }}
            transition={{ type: 'spring', stiffness: 220, damping: 26 }}
          />
        </div>

        <ol className="space-y-3">
          {steps.map((step, idx) => {
            const isDone = completedSet.has(step.id);
            return (
              <li key={step.id} className="relative pl-6">
                <span
                  className={`pointer-events-none absolute -left-[10px] top-3.5 z-10 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 text-[10px] font-mono font-bold transition-all ${
                    isDone
                      ? 'border-emerald-500 bg-emerald-500 text-white shadow-xs shadow-emerald-500/30'
                      : 'border-zinc-300 dark:border-zinc-600 bg-white dark:bg-[#16181D] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {isDone ? <Check className="h-3 w-3" /> : idx + 1}
                </span>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  onClick={() => toggleStep(step.id)}
                  className={`flex w-full flex-col rounded-xl border px-3.5 py-3 text-left transition-all cursor-pointer ${
                    isDone
                      ? 'border-emerald-500/20 bg-emerald-500/[0.04] dark:bg-emerald-400/[0.05]'
                      : 'border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8]/60 dark:bg-white/[0.015] hover:border-black/[0.16] dark:hover:border-white/[0.18]'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {step.time && (
                      <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-sky-400">
                        {step.time}
                      </span>
                    )}
                    <span
                      className={`text-[13.5px] font-semibold ${
                        isDone
                          ? 'line-through text-zinc-400'
                          : 'text-zinc-900 dark:text-zinc-100'
                      }`}
                    >
                      {step.title}
                    </span>
                    {step.tag && (
                      <span className="rounded-full bg-black/[0.045] dark:bg-white/[0.07] px-2 py-0.5 text-[10px] text-zinc-600 dark:text-zinc-300">
                        {step.tag}
                      </span>
                    )}
                  </div>
                  {step.detail && (
                    <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {step.detail}
                    </p>
                  )}
                </motion.button>
              </li>
            );
          })}
        </ol>
      </div>
    </WidgetShell>
  );
};
