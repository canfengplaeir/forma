import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookmarkPlus, Check, ChevronLeft, ChevronRight, Layers, RotateCw } from 'lucide-react';
import type { FlashcardWidgetData, FlashcardWidgetState, FsrsRating } from '@forma/core';
import type { RawFlashcardItem } from '../types.js';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  widgetId: string;
  data: Partial<FlashcardWidgetData>;
  state?: FlashcardWidgetState;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onStateChange?: (state: FlashcardWidgetState) => void;
  onFlashcardRate?: (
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
}

const RATINGS: Array<{ value: FsrsRating; label: string; style: string }> = [
  {
    value: 1,
    label: '忘了',
    style: 'border-rose-500/20 bg-rose-500/8 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300',
  },
  {
    value: 2,
    label: '模糊',
    style: 'border-amber-500/20 bg-amber-500/8 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300',
  },
  {
    value: 3,
    label: '记得',
    style: 'border-emerald-500/20 bg-emerald-500/8 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300',
  },
  {
    value: 4,
    label: '秒答',
    style: 'border-blue-500/20 bg-blue-500/8 text-blue-700 hover:bg-blue-500/15 dark:text-sky-300',
  },
];

export const FlashcardWidget: React.FC<Props> = ({
  widgetId,
  data,
  state,
  streaming,
  pinned,
  onPinToggle,
  onStateChange,
  onFlashcardRate,
  onFlashcardsSaveAll,
}) => {
  const cards = Array.isArray(data.cards)
    ? data.cards.filter((c) => c && c.id && c.front && c.back)
    : [];
  const deck = data.deck || data.title || '默认卡组';
  const [flipped, setFlipped] = useState(false);
  const [savedAll, setSavedAll] = useState(false);

  const index = Math.min(state?.currentIndex ?? 0, Math.max(0, cards.length - 1));
  const ratings = state?.ratings ?? {};
  const card = cards[index];

  const move = (delta: number) => {
    if (cards.length === 0) return;
    const nextIdx = (index + delta + cards.length) % cards.length;
    setFlipped(false);
    onStateChange?.({
      kind: 'flashcard',
      currentIndex: nextIdx,
      ratings,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRate = (rating: FsrsRating) => {
    if (!card) return;
    onFlashcardRate?.(card, deck, rating, widgetId);
    const nextRatings = { ...ratings, [card.id]: rating };
    const nextIdx = index + 1 < cards.length ? index + 1 : index;
    setFlipped(false);
    onStateChange?.({
      kind: 'flashcard',
      currentIndex: nextIdx,
      ratings: nextRatings,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <WidgetShell
      title={data.title || '记忆闪卡'}
      badge={cards.length > 0 ? `${index + 1} / ${cards.length}` : '0 张'}
      description={`卡组：${deck} · 点击翻转，评分后自动排入 FSRS 间隔重复复习`}
      icon={<Layers className="h-4 w-4" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
      headerRight={
        onFlashcardsSaveAll && cards.length > 0 && !streaming ? (
          <button
            type="button"
            onClick={() => {
              onFlashcardsSaveAll(cards, deck, widgetId);
              setSavedAll(true);
            }}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              savedAll
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.07]'
            }`}
            title="将本组所有闪卡一键存入学习库，稍后按 FSRS 间隔复习"
          >
            {savedAll ? <Check className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
            <span>{savedAll ? '已全部入库' : '全部收入学习库'}</span>
          </button>
        ) : undefined
      }
    >
      {card ? (
        <div className="space-y-4">
          {/* True 3D perspective flip stage */}
          <div style={{ perspective: 1200 }} className="w-full">
            <AnimatePresence mode="wait">
              <motion.div
                key={card.id}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.2 }}
              >
                <motion.div
                  onClick={() => setFlipped((f) => !f)}
                  animate={{ rotateY: flipped ? 180 : 0 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  style={{ transformStyle: 'preserve-3d' }}
                  className="grid min-h-[184px] w-full cursor-pointer select-none"
                >
                  {/* Front face */}
                  <div
                    style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
                    className="col-start-1 row-start-1 relative flex flex-col items-center justify-center rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-gradient-to-b from-[#FAFAF8] to-[#F2F2EC] dark:from-[#1B1E26] dark:to-[#151820] px-6 pt-11 pb-6 text-center shadow-xs"
                  >
                    <span className="absolute top-3.5 left-4 rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Question
                    </span>
                    <RotateCw className="absolute top-3.5 right-4 h-3.5 w-3.5 text-zinc-400" />
                    <p className="text-[15px] font-medium leading-relaxed text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words max-w-full">
                      {card.front}
                    </p>
                    {card.hint && (
                      <p className="mt-2.5 rounded-full bg-black/[0.04] dark:bg-white/[0.06] px-3 py-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        提示：{card.hint}
                      </p>
                    )}
                    <span className="mt-4 text-[11px] text-zinc-400">轻触翻转答案</span>
                  </div>

                  {/* Back face */}
                  <div
                    style={{
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                    }}
                    className="col-start-1 row-start-1 relative flex flex-col items-center justify-center rounded-2xl border border-blue-500/25 dark:border-sky-400/25 bg-gradient-to-b from-blue-50/75 to-white dark:from-sky-950/40 dark:to-[#151820] px-6 pt-11 pb-6 text-center shadow-xs"
                  >
                    <span className="absolute top-3.5 left-4 rounded-full bg-blue-500/12 dark:bg-sky-400/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-700 dark:text-sky-300">
                      Answer
                    </span>
                    <RotateCw className="absolute top-3.5 right-4 h-3.5 w-3.5 text-blue-500/70 dark:text-sky-400/70" />
                    <p className="text-[15px] font-medium leading-relaxed text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words max-w-full">
                      {card.back}
                    </p>
                    <span className="mt-4 text-[11px] text-blue-600/70 dark:text-sky-400/70">
                      选择下方掌握程度完成记录
                    </span>
                  </div>
                </motion.div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => move(-1)}
                className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] p-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                aria-label="上一张"
              >
                <ChevronLeft className="h-4 w-4" />
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => move(1)}
                className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] p-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                aria-label="下一张"
              >
                <ChevronRight className="h-4 w-4" />
              </motion.button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {RATINGS.map((r) => (
                <motion.button
                  key={r.value}
                  type="button"
                  whileTap={{ scale: 0.93 }}
                  onClick={() => handleRate(r.value)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${r.style} ${
                    ratings[card.id] === r.value ? 'ring-2 ring-zinc-900 dark:ring-white' : ''
                  }`}
                >
                  {r.label}
                </motion.button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <p className="text-xs text-zinc-400">正在生成闪卡...</p>
      )}
    </WidgetShell>
  );
};
