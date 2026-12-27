import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Award, CheckCircle2, HelpCircle, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import type { ErrorNote, QuizWidgetData, QuizWidgetState } from '@forma/core';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  widgetId: string;
  data: Partial<QuizWidgetData>;
  state?: QuizWidgetState;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onStateChange?: (state: QuizWidgetState) => void;
  onQuizMistake?: (mistake: Omit<ErrorNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onQuizSubmit?: (score: number, total: number) => void;
  onAskFollowUp?: (prompt: string) => void;
}

export const QuizWidget: React.FC<Props> = ({
  widgetId,
  data,
  state,
  streaming,
  pinned,
  onPinToggle,
  onStateChange,
  onQuizMistake,
  onQuizSubmit,
  onAskFollowUp,
}) => {
  const questions = Array.isArray(data.questions)
    ? data.questions.filter((q) => q && q.id && q.prompt && Array.isArray(q.options))
    : [];
  const answers = state?.answers ?? {};
  const submitted = Boolean(state?.submitted);

  const selectOption = (qId: string, optionIdx: number, multiSelect?: boolean) => {
    if (submitted) return;
    const prev = answers[qId] ?? [];
    let nextSelected: number[];
    if (multiSelect) {
      nextSelected = prev.includes(optionIdx)
        ? prev.filter((i) => i !== optionIdx)
        : [...prev, optionIdx].sort((a, b) => a - b);
    } else {
      nextSelected = [optionIdx];
    }

    onStateChange?.({
      kind: 'quiz',
      answers: { ...answers, [qId]: nextSelected },
      submitted: false,
      updatedAt: new Date().toISOString(),
    });
  };

  const isQuestionCorrect = (q: (typeof questions)[number]): boolean => {
    const picked = [...(answers[q.id] ?? [])].sort((a, b) => a - b);
    const expected = [...(q.correctIndices ?? [])].sort((a, b) => a - b);
    return picked.length === expected.length && picked.every((v, idx) => v === expected[idx]);
  };

  const handleSubmit = () => {
    let score = 0;
    for (const q of questions) {
      if (isQuestionCorrect(q)) {
        score += 1;
      } else {
        const picked = (answers[q.id] ?? []).map((idx) => q.options[idx] ?? String(idx)).join('、');
        const expected = (q.correctIndices ?? [])
          .map((idx) => q.options[idx] ?? String(idx))
          .join('、');
        onQuizMistake?.({
          sourceWidgetId: widgetId,
          topic: data.topic || data.title || '随堂测验',
          question: q.prompt,
          userAnswer: picked || '未作答',
          correctAnswer: expected,
          explanation: q.explanation,
          mastered: false,
        });
      }
    }

    onStateChange?.({
      kind: 'quiz',
      answers,
      submitted: true,
      score,
      total: questions.length,
      updatedAt: new Date().toISOString(),
    });
    onQuizSubmit?.(score, questions.length);
  };

  const handleReset = () => {
    onStateChange?.({
      kind: 'quiz',
      answers: {},
      submitted: false,
      updatedAt: new Date().toISOString(),
    });
  };

  const wrongQuestions = submitted ? questions.filter((q) => !isQuestionCorrect(q)) : [];
  const allCorrect = submitted && questions.length > 0 && wrongQuestions.length === 0;

  return (
    <WidgetShell
      title={data.title || '随堂测验'}
      badge={submitted ? `得分 ${state?.score ?? 0}/${questions.length}` : `${questions.length} 题`}
      description={data.topic ? `主题：${data.topic}` : undefined}
      icon={<HelpCircle className="h-4 w-4" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
    >
      <AnimatePresence>
        {submitted && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
              allCorrect
                ? 'border-emerald-500/25 bg-emerald-500/8 text-emerald-800 dark:text-emerald-200'
                : 'border-amber-500/25 bg-amber-500/8 text-amber-900 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 shrink-0" />
              <span>
                {allCorrect
                  ? `全部答对（${state?.score}/${questions.length}）！掌握得非常扎实。`
                  : `本次得分 ${state?.score}/${questions.length}，${wrongQuestions.length} 道错题已自动收进错题本。`}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="space-y-4">
        {questions.map((q, qIdx) => {
          const selected = answers[q.id] ?? [];
          const correct = submitted && isQuestionCorrect(q);
          return (
            <div
              key={q.id}
              className="rounded-xl border border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8]/60 dark:bg-white/[0.015] p-4"
            >
              <div className="mb-3 flex items-start justify-between gap-2">
                <p className="text-[13.5px] font-medium leading-relaxed text-zinc-900 dark:text-zinc-100">
                  <span className="mr-1.5 font-mono text-xs text-zinc-400">
                    {String(qIdx + 1).padStart(2, '0')}
                  </span>
                  {q.prompt}
                  {q.multiSelect && (
                    <span className="ml-2 rounded-md bg-black/[0.05] dark:bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                      多选
                    </span>
                  )}
                </p>
                {submitted &&
                  (correct ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                  ) : (
                    <XCircle className="h-5 w-5 shrink-0 text-rose-500" />
                  ))}
              </div>

              <div className="space-y-2">
                {q.options.map((opt, optIdx) => {
                  const isPicked = selected.includes(optIdx);
                  const isExpected = (q.correctIndices ?? []).includes(optIdx);

                  let cls =
                    'border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] hover:border-black/[0.2] dark:hover:border-white/[0.2] text-zinc-700 dark:text-zinc-200';
                  if (submitted) {
                    if (isExpected) {
                      cls =
                        'border-emerald-500/50 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 font-medium';
                    } else if (isPicked && !isExpected) {
                      cls =
                        'border-rose-500/50 bg-rose-500/10 text-rose-900 dark:text-rose-200';
                    }
                  } else if (isPicked) {
                    cls =
                      'border-blue-600/60 dark:border-sky-400/60 bg-blue-500/[0.07] dark:bg-sky-400/[0.1] text-zinc-900 dark:text-white font-medium ring-1 ring-blue-500/20';
                  }

                  return (
                    <motion.button
                      key={optIdx}
                      type="button"
                      disabled={submitted}
                      whileTap={submitted ? undefined : { scale: 0.99 }}
                      onClick={() => selectOption(q.id, optIdx, q.multiSelect)}
                      className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-[13.5px] transition-all cursor-pointer disabled:cursor-default ${cls}`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border text-xs font-mono font-semibold ${
                          isPicked && !submitted
                            ? 'border-blue-600 bg-blue-600 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-zinc-950'
                            : 'border-current/20'
                        }`}
                      >
                        {String.fromCharCode(65 + optIdx)}
                      </span>
                      <span className="flex-1 leading-snug">{opt}</span>
                    </motion.button>
                  );
                })}
              </div>

              <AnimatePresence>
                {submitted && q.explanation && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <p className="mt-3 rounded-xl border border-black/[0.05] dark:border-white/[0.06] bg-white dark:bg-[#16181D] px-3.5 py-2.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                      <strong className="text-zinc-900 dark:text-zinc-100">解析：</strong>
                      {q.explanation}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {questions.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {!submitted ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Award className="h-3.5 w-3.5" />
              提交并判分
            </motion.button>
          ) : (
            <>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.1] dark:border-white/[0.1] px-3.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                再做一次
              </motion.button>
              {wrongQuestions.length > 0 && onAskFollowUp && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() =>
                    onAskFollowUp(
                      `我刚才在「${data.title || '随堂测验'}」中做错了 ${wrongQuestions.length} 题（${wrongQuestions
                        .map((q) => q.prompt)
                        .join('；')}），请帮我用更直观的方式重新讲解这些易错点。`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/12 border border-amber-500/25 px-3.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  让 AI 精讲错题
                </motion.button>
              )}
            </>
          )}
        </div>
      )}
    </WidgetShell>
  );
};
