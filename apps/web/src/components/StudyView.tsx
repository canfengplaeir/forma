import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookMarked,
  BookOpen,
  CheckCircle2,
  FileText,
  GraduationCap,
  Keyboard,
  Loader2,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  formatNextInterval,
  isCardDue,
  type ErrorNote,
  type FlashcardRecord,
  type FsrsRating,
  type KnowledgeDoc,
} from '@forma/core';
import { parseStudyFile } from '../services/fileParser.js';

interface StudyViewProps {
  flashcards: FlashcardRecord[];
  errorNotes: ErrorNote[];
  knowledgeDocs: KnowledgeDoc[];
  onRateCard: (cardId: string, rating: FsrsRating) => void;
  onCreateFlashcard: (deck: string, front: string, back: string, hint?: string) => void;
  onToggleErrorMastered: (id: string) => void;
  onAskExplainMistake: (prompt: string) => void;
  onAddKnowledgeDoc: (doc: Omit<KnowledgeDoc, 'id' | 'charCount' | 'createdAt' | 'updatedAt'>) => void;
  onDeleteKnowledgeDoc: (id: string) => void;
}

const RATINGS: Array<{ rating: FsrsRating; label: string; style: string }> = [
  {
    rating: 1,
    label: '忘了',
    style: 'border-rose-500/20 bg-rose-500/8 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300',
  },
  {
    rating: 2,
    label: '模糊',
    style:
      'border-amber-500/20 bg-amber-500/8 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300',
  },
  {
    rating: 3,
    label: '记得',
    style:
      'border-emerald-500/20 bg-emerald-500/8 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300',
  },
  {
    rating: 4,
    label: '秒答',
    style: 'border-blue-500/20 bg-blue-500/8 text-blue-700 hover:bg-blue-500/15 dark:text-sky-300',
  },
];

type StudySubTab = 'review' | 'knowledge';

export const StudyView: React.FC<StudyViewProps> = ({
  flashcards,
  errorNotes,
  knowledgeDocs,
  onRateCard,
  onCreateFlashcard,
  onToggleErrorMastered,
  onAskExplainMistake,
  onAddKnowledgeDoc,
  onDeleteKnowledgeDoc,
}) => {
  const [subTab, setSubTab] = useState<StudySubTab>('review');
  const [selectedDeck, setSelectedDeck] = useState<string>('ALL');
  const [showCardForm, setShowCardForm] = useState(false);
  const [newDeck, setNewDeck] = useState('默认卡组');
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [newHint, setNewHint] = useState('');
  const [flipped, setFlipped] = useState(false);
  const [swipeHint, setSwipeHint] = useState<'left' | 'right' | null>(null);
  const draggedRef = useRef(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeCards = flashcards.filter((c) => !c.deletedAt);
  const deckNames = useMemo(
    () => Array.from(new Set(activeCards.map((c) => c.deck))).sort(),
    [activeCards],
  );
  const filteredCards =
    selectedDeck === 'ALL' ? activeCards : activeCards.filter((c) => c.deck === selectedDeck);
  const dueCards = filteredCards
    .filter((c) => isCardDue(c))
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  const currentCard = dueCards[0];

  // Anki-style keyboard shortcuts: Space to flip, 1-4 to rate
  useEffect(() => {
    if (subTab !== 'review' || !currentCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        onRateCard(currentCard.id, Number(e.key) as FsrsRating);
        setFlipped(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentCard, onRateCard, subTab]);

  const activeErrors = errorNotes
    .filter((e) => !e.deletedAt)
    .sort(
      (a, b) =>
        Number(a.mastered) - Number(b.mastered) || Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
    );

  const activeDocs = knowledgeDocs
    .filter((d) => !d.deletedAt)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  const handleImportFiles = async (files: FileList | File[]) => {
    setImportError(null);
    setImporting(true);
    try {
      for (const file of Array.from(files)) {
        const parsed = await parseStudyFile(file);
        if (!parsed.content.trim()) {
          setImportError(`未能从「${file.name}」提取到可读文本（若为扫描版 PDF，可直接截图用 DeepSeek V4.1 Flash 识图）。`);
          continue;
        }
        onAddKnowledgeDoc({
          title: parsed.title,
          sourceType: parsed.sourceType,
          content: parsed.content,
          pageCount: parsed.pageCount,
          tags: [parsed.sourceType.toUpperCase()],
        });
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '文档解析失败');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6 pb-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-50">
              学习与复习中心
            </h1>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              FSRS 间隔重复闪卡、自动错题本，以及支持 PDF/笔记的本地 BM25 学习知识库。
            </p>
          </div>

          <div className="inline-flex rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[#EFEFEA] dark:bg-white/[0.04] p-1">
            {(
              [
                { id: 'review', label: '闪卡与错题本', icon: <GraduationCap className="h-3.5 w-3.5" /> },
                {
                  id: 'knowledge',
                  label: `本地知识库 (${activeDocs.length})`,
                  icon: <BookMarked className="h-3.5 w-3.5" />,
                },
              ] as const
            ).map((t) => {
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="studySubTab"
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-white dark:bg-[#232630] shadow-xs"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    {t.icon}
                    {t.label}
                  </span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Minimal Study Mastery Overview Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: '今日待复习', value: `${dueCards.length}`, hint: 'FSRS 到期闪卡' },
            { label: '记忆卡库', value: `${activeCards.length}`, hint: '已沉淀闪卡' },
            {
              label: '错题攻克',
              value:
                activeErrors.length > 0
                  ? `${Math.round(
                      (activeErrors.filter((e) => e.mastered).length / activeErrors.length) * 100,
                    )}%`
                  : '100%',
              hint: `${activeErrors.filter((e) => !e.mastered).length} 题待攻克`,
            },
            { label: '本地知识库', value: `${activeDocs.length}`, hint: 'PDF / 笔记文档' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] px-4 py-3 shadow-xs"
            >
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                {stat.label}
              </div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                {stat.value}
              </div>
              <div className="text-[10.5px] text-zinc-400">{stat.hint}</div>
            </div>
          ))}
        </div>

        {subTab === 'review' ? (
          <div className="space-y-8">
            {/* FSRS Flashcards Review */}
            <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 shadow-xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-black/[0.05] dark:bg-white/[0.07] text-zinc-700 dark:text-zinc-200">
                    <GraduationCap className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      FSRS 间隔重复复习
                    </h2>
                    <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] text-zinc-400">
                      <Keyboard className="h-3 w-3" />
                      空格翻转 · 数字键 1~4 极速评分
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="rounded-full bg-black/[0.04] dark:bg-white/[0.06] px-3 py-1 font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-300">
                    待复习 <strong className="text-blue-600 dark:text-sky-400">{dueCards.length}</strong> / {filteredCards.length}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCardForm((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    新建闪卡
                  </button>
                </div>
              </div>

              {/* Deck Filter Pills */}
              {deckNames.length > 0 && (
                <div className="mb-4 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDeck('ALL');
                      setFlipped(false);
                    }}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      selectedDeck === 'ALL'
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-black/[0.045] text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300 hover:bg-black/[0.08]'
                    }`}
                  >
                    全部卡组 ({activeCards.length})
                  </button>
                  {deckNames.map((deck) => (
                    <button
                      key={deck}
                      type="button"
                      onClick={() => {
                        setSelectedDeck(deck);
                        setFlipped(false);
                      }}
                      className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        selectedDeck === deck
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'bg-black/[0.045] text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300 hover:bg-black/[0.08]'
                      }`}
                    >
                      {deck} ({activeCards.filter((c) => c.deck === deck).length})
                    </button>
                  ))}
                </div>
              )}

              {/* Manual Flashcard Creator */}
              <AnimatePresence>
                {showCardForm && (
                  <motion.form
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newFront.trim() || !newBack.trim()) return;
                      onCreateFlashcard(
                        newDeck.trim() || '默认卡组',
                        newFront.trim(),
                        newBack.trim(),
                        newHint.trim() || undefined,
                      );
                      setNewFront('');
                      setNewBack('');
                      setNewHint('');
                      setShowCardForm(false);
                    }}
                    className="mb-4 overflow-hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-[#FAFAF8] dark:bg-white/[0.025] p-4 space-y-2.5"
                  >
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        value={newDeck}
                        onChange={(e) => setNewDeck(e.target.value)}
                        placeholder="所属卡组（如 操作系统）"
                        className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#15171D] px-3 py-2 text-xs focus:outline-none"
                      />
                      <input
                        type="text"
                        value={newHint}
                        onChange={(e) => setNewHint(e.target.value)}
                        placeholder="提示（可选）"
                        className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#15171D] px-3 py-2 text-xs focus:outline-none"
                      />
                    </div>
                    <textarea
                      required
                      rows={2}
                      value={newFront}
                      onChange={(e) => setNewFront(e.target.value)}
                      placeholder="正面问题 / 概念..."
                      className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#15171D] px-3 py-2 text-xs focus:outline-none"
                    />
                    <textarea
                      required
                      rows={2}
                      value={newBack}
                      onChange={(e) => setNewBack(e.target.value)}
                      placeholder="背面答案 / 解析..."
                      className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#15171D] px-3 py-2 text-xs focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowCardForm(false)}
                        className="rounded-xl px-3 py-1.5 text-xs text-zinc-500 cursor-pointer"
                      >
                        取消
                      </button>
                      <button
                        type="submit"
                        className="rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-white dark:text-zinc-900 cursor-pointer"
                      >
                        添加到复习队列
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              {currentCard ? (
                <div className="space-y-4">
                  <div style={{ perspective: 1200 }} className="relative w-full">
                    <AnimatePresence>
                      {swipeHint && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          className={`pointer-events-none absolute top-3 z-20 rounded-full px-3 py-1 text-xs font-semibold shadow-md ${
                            swipeHint === 'right'
                              ? 'right-3 bg-emerald-600 text-white'
                              : 'left-3 bg-rose-600 text-white'
                          }`}
                        >
                          {swipeHint === 'right' ? '松手评分：记得 ✓' : '松手评分：忘了 ↺'}
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={currentCard.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        drag="x"
                        dragConstraints={{ left: 0, right: 0 }}
                        dragElastic={0.42}
                        onDrag={(_e, info) => {
                          if (Math.abs(info.offset.x) > 12) draggedRef.current = true;
                          if (info.offset.x > 48) setSwipeHint('right');
                          else if (info.offset.x < -48) setSwipeHint('left');
                          else setSwipeHint(null);
                        }}
                        onDragEnd={(_e, info) => {
                          setSwipeHint(null);
                          if (info.offset.x > 85) {
                            onRateCard(currentCard.id, 3);
                            setFlipped(false);
                          } else if (info.offset.x < -85) {
                            onRateCard(currentCard.id, 1);
                            setFlipped(false);
                          }
                          setTimeout(() => {
                            draggedRef.current = false;
                          }, 80);
                        }}
                        className="touch-pan-y"
                      >
                        <motion.div
                          onClick={() => {
                            if (draggedRef.current) return;
                            setFlipped((f) => !f);
                          }}
                          animate={{ rotateY: flipped ? 180 : 0 }}
                          transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                          style={{ transformStyle: 'preserve-3d' }}
                          className="grid min-h-[210px] w-full cursor-pointer select-none"
                        >
                          <div
                            style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
                            className="col-start-1 row-start-1 relative flex flex-col items-center justify-center rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-gradient-to-b from-[#FAFAF8] to-[#F2F2EC] dark:from-[#1B1E26] dark:to-[#151820] px-6 pt-12 pb-6 text-center shadow-xs"
                          >
                            <span className="absolute top-4 left-4 rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                              {currentCard.deck} · 正面
                            </span>
                            <RotateCw className="absolute top-4 right-4 h-4 w-4 text-zinc-400" />
                            <p className="text-base font-medium leading-relaxed text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words max-w-full">
                              {currentCard.front}
                            </p>
                            {currentCard.hint && (
                              <p className="mt-2.5 text-xs text-zinc-500">提示：{currentCard.hint}</p>
                            )}
                            <span className="mt-4 text-[11px] text-zinc-400">
                              轻触翻转答案 · 左右滑动快速评分
                            </span>
                          </div>

                          <div
                            style={{
                              backfaceVisibility: 'hidden',
                              WebkitBackfaceVisibility: 'hidden',
                              transform: 'rotateY(180deg)',
                            }}
                            className="col-start-1 row-start-1 relative flex flex-col items-center justify-center rounded-2xl border border-blue-500/25 dark:border-sky-400/25 bg-gradient-to-b from-blue-50/75 to-white dark:from-sky-950/40 dark:to-[#151820] px-6 pt-12 pb-6 text-center shadow-xs"
                          >
                            <span className="absolute top-4 left-4 rounded-full bg-blue-500/12 dark:bg-sky-400/15 px-2.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-sky-300">
                              {currentCard.deck} · 答案
                            </span>
                            <RotateCw className="absolute top-4 right-4 h-4 w-4 text-blue-500/70 dark:text-sky-400/70" />
                            <p className="text-base font-medium leading-relaxed text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words max-w-full">
                              {currentCard.back}
                            </p>
                          </div>
                        </motion.div>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {RATINGS.map((r) => (
                      <motion.button
                        key={r.rating}
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => {
                          onRateCard(currentCard.id, r.rating);
                          setFlipped(false);
                        }}
                        className={`flex flex-col items-center rounded-xl border py-2.5 px-3 transition-colors cursor-pointer ${r.style}`}
                      >
                        <span className="text-sm font-semibold">{r.label}</span>
                        <span className="mt-0.5 font-mono text-[11px] tabular-nums opacity-75">
                          {formatNextInterval(currentCard, r.rating)} 后
                        </span>
                      </motion.button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[#FAFAF8] dark:bg-white/[0.025] p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  {activeCards.length === 0
                    ? '还没有记忆卡片。在对话中让 AI 生成闪卡并评分，即可自动进入 FSRS 复习队列。'
                    : '今天所有到期的记忆卡片都已复习完成！'}
                </div>
              )}
            </section>

            {/* Error Notebook */}
            <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                    <BookOpen className="h-4 w-4" />
                  </span>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">自动错题本</h2>
                </div>
                <span className="font-mono text-xs tabular-nums text-zinc-500">
                  待攻克 {activeErrors.filter((e) => !e.mastered).length} / 总计 {activeErrors.length}
                </span>
              </div>

              {activeErrors.length === 0 ? (
                <p className="rounded-xl bg-[#FAFAF8] dark:bg-white/[0.025] p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  暂无错题记录。完成随堂测验（Quiz）时答错的题目会自动收集到这里。
                </p>
              ) : (
                <div className="space-y-3">
                  {activeErrors.map((err) => (
                    <div
                      key={err.id}
                      className={`rounded-xl border p-4 transition-all ${
                        err.mastered
                          ? 'border-emerald-500/20 bg-emerald-500/[0.04] opacity-70'
                          : 'border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8]/60 dark:bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <span className="rounded-full bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                          {err.topic}
                        </span>
                        <div className="flex items-center gap-2">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.95 }}
                            onClick={() =>
                              onAskExplainMistake(
                                `我在「${err.topic}」有一道错题：\n题目：${err.question}\n我的选择：${err.userAnswer}\n正确答案：${err.correctAnswer}\n请用分步交互推导（iui:steps）帮我剖析易错原因，再出 1 道变式自测题。`,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3 py-1 text-xs font-medium text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
                          >
                            <Sparkles className="h-3 w-3" />
                            让 AI 分步精讲
                          </motion.button>
                          <button
                            type="button"
                            onClick={() => onToggleErrorMastered(err.id)}
                            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-medium cursor-pointer ${
                              err.mastered
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'border border-black/[0.1] dark:border-white/[0.12] text-zinc-600 dark:text-zinc-300'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {err.mastered ? '已掌握' : '标记掌握'}
                          </button>
                        </div>
                      </div>

                      <p className="mt-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {err.question}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                        <span className="text-rose-600 dark:text-rose-400">
                          你的答案：{err.userAnswer}
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400">
                          正确答案：{err.correctAnswer}
                        </span>
                      </div>
                      {err.explanation && (
                        <p className="mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                          解析：{err.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          /* LOCAL KNOWLEDGE BASE (PDF / Markdown / Notes) */
          <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  本地学习资料库（离线 BM25 检索 · 跨端同步）
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  导入 PDF 教材、课件、Markdown 笔记或源码。对话开启「知识库」后会自动检索最相关段落送入 AI 上下文。
                </p>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.md,.markdown,.txt,.json,.csv,.ts,.tsx,.js,.py,.rs,.go,.java,.c,.cpp,.sql"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void handleImportFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                disabled={importing}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                {importing ? '正在解析文档...' : '导入 PDF / 笔记'}
              </motion.button>
            </div>

            {importError && (
              <p className="rounded-xl bg-amber-500/10 border border-amber-500/20 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                {importError}
              </p>
            )}

            {activeDocs.length === 0 ? (
              <div
                onClick={() => fileRef.current?.click()}
                className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-black/[0.1] dark:border-white/[0.1] bg-[#FAFAF8] dark:bg-white/[0.02] py-12 text-center cursor-pointer hover:border-blue-500/50 transition-colors"
              >
                <BookMarked className="h-7 w-7 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                  点击上传 PDF 教材、论文、Markdown 笔记或代码文件
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  所有文本解析均在本地完成，支持 Windows 与 Android 跨端同步
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-xl border border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8]/70 dark:bg-white/[0.02] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400" />
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {doc.title}
                          </h3>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-400">
                            <span className="uppercase">{doc.sourceType}</span>
                            {doc.pageCount ? <span>· {doc.pageCount} 页</span> : null}
                            <span>· {(doc.charCount / 1000).toFixed(1)}k 字符</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          onClick={() =>
                            onAskExplainMistake(
                              `请结合本地知识库中的《${doc.title}》，帮我生成一套交互式复习套件：先用思维导图（iui:mindmap）梳理知识结构，再出 3 道重点自测题（iui:quiz）和 4 张记忆闪卡（iui:flashcard）。`,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3 py-1.5 text-xs font-medium text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          一键生成复习套件
                        </motion.button>
                        <button
                          type="button"
                          onClick={() => onDeleteKnowledgeDoc(doc.id)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                          title="删除文档"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {doc.content.slice(0, 220)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
