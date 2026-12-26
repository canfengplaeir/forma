import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Eye, Lightbulb, ListOrdered, RotateCcw, Sparkles } from 'lucide-react';
import type { StepsWidgetData, StepsWidgetState } from '@forma/core';
import { MarkdownText } from '../MarkdownText.js';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  widgetId: string;
  data: Partial<StepsWidgetData>;
  state?: StepsWidgetState;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onStateChange?: (state: StepsWidgetState) => void;
  onAskFollowUp?: (prompt: string) => void;
}

export const StepsWidget: React.FC<Props> = ({
  data,
  state,
  streaming,
  pinned,
  onPinToggle,
  onStateChange,
  onAskFollowUp,
}) => {
  const steps = Array.isArray(data.steps) ? data.steps.filter((s) => s && s.id && s.title) : [];
  const defaultRevealed = Math.max(1, data.initialRevealed ?? 1);
  const revealedCount = Math.min(
    steps.length,
    Math.max(1, state?.revealedCount ?? defaultRevealed),
  );
  const [hintRevealed, setHintRevealed] = useState(false);

  const setRevealed = (count: number) => {
    setHintRevealed(false);
    onStateChange?.({
      kind: 'steps',
      revealedCount: Math.min(steps.length, Math.max(1, count)),
      updatedAt: new Date().toISOString(),
    });
  };

  const nextHiddenStep = steps[revealedCount];
  const allRevealed = steps.length > 0 && revealedCount >= steps.length;

  return (
    <WidgetShell
      title={data.title || '分步交互推导'}
      badge={`${Math.min(revealedCount, steps.length)} / ${steps.length} 步`}
      description={data.description || '按节奏逐步解锁思路，避免一眼剧透完整答案'}
      icon={<ListOrdered className="h-4 w-4" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
      headerRight={
        revealedCount > 1 ? (
          <button
            type="button"
            onClick={() => setRevealed(1)}
            title="从第 1 步重新推导"
            className="rounded-xl p-1.5 text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.07] dark:hover:text-zinc-200 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        ) : null
      }
    >
      <div className="space-y-3">
        <AnimatePresence initial={false}>
          {steps.slice(0, revealedCount).map((step, idx) => (
            <motion.div
              key={step.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[#FAFAF8]/80 dark:bg-white/[0.02] p-4"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-zinc-900 dark:bg-zinc-100 font-mono text-[11px] font-bold text-white dark:text-zinc-900">
                    {idx + 1}
                  </span>
                  <h4 className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100">
                    {step.title}
                  </h4>
                </div>
                {onAskFollowUp && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskFollowUp(
                        `在「${data.title || '分步推导'}」的第 ${idx + 1} 步「${step.title}」这里我有点卡壳，请再细化解释一下这一步是怎么想出来的？`,
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-zinc-400 hover:bg-black/[0.05] hover:text-blue-600 dark:hover:bg-white/[0.06] dark:hover:text-sky-300 cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    追问此步
                  </button>
                )}
              </div>

              <div className="pl-8">
                <MarkdownText content={step.content} />
                {step.formula && (
                  <div className="mt-2 rounded-xl border border-blue-500/15 bg-blue-500/[0.05] dark:border-sky-400/20 dark:bg-sky-400/[0.07] px-3.5 py-2 overflow-x-auto">
                    <MarkdownText
                      content={`$$\n${step.formula.trim().replace(/^\$+|\$+$/g, '').trim()}\n$$`}
                    />
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Next step teaser / hint */}
        {!allRevealed && nextHiddenStep && (
          <div className="rounded-2xl border border-dashed border-black/[0.12] dark:border-white/[0.14] bg-white/50 dark:bg-white/[0.015] p-4 space-y-3">
            {hintRevealed && nextHiddenStep.hint && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs text-amber-900 dark:text-amber-200"
              >
                <Lightbulb className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                <span>
                  <strong>第 {revealedCount + 1} 步提示：</strong>
                  {nextHiddenStep.hint}
                </span>
              </motion.div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setRevealed(revealedCount + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
              >
                <span>解锁第 {revealedCount + 1} 步：{nextHiddenStep.title}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </motion.button>

              {nextHiddenStep.hint && !hintRevealed && (
                <button
                  type="button"
                  onClick={() => setHintRevealed(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/25 bg-amber-500/8 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-500/15 cursor-pointer"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  先看提示
                </button>
              )}

              <button
                type="button"
                onClick={() => setRevealed(steps.length)}
                className="ml-auto inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                展开全部
              </button>
            </div>
          </div>
        )}
      </div>
    </WidgetShell>
  );
};
