import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Coffee, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import type { PomodoroWidgetData, PomodoroWidgetState } from '@forma/core';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  widgetId: string;
  data: Partial<PomodoroWidgetData>;
  state?: PomodoroWidgetState;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onStateChange?: (state: PomodoroWidgetState) => void;
  onComplete?: (title: string, completedSessions: number) => void;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.6);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Ignore audio restrictions
  }
}

export const PomodoroWidget: React.FC<Props> = ({
  data,
  state,
  streaming,
  pinned,
  onPinToggle,
  onStateChange,
  onComplete,
}) => {
  const workMins = data.workMinutes ?? 25;
  const breakMins = data.breakMinutes ?? 5;
  const targetSessions = data.targetSessions ?? 4;

  const [phase, setPhase] = useState<'work' | 'break'>('work');
  const [secondsLeft, setSecondsLeft] = useState(workMins * 60);
  const [running, setRunning] = useState(false);
  const hasStartedRef = useRef(false);
  const completedRef = useRef(state?.completedSessions ?? 0);
  completedRef.current = state?.completedSessions ?? 0;

  const completed = state?.completedSessions ?? 0;
  const totalSeconds = (phase === 'work' ? workMins : breakMins) * 60;
  const progress = Math.min(1, Math.max(0, 1 - secondsLeft / Math.max(1, totalSeconds)));

  // Keep duration in sync if workMinutes/breakMinutes arrive while streaming and timer hasn't started yet
  useEffect(() => {
    if (!hasStartedRef.current) {
      setSecondsLeft((phase === 'work' ? workMins : breakMins) * 60);
    }
  }, [workMins, breakMins, phase]);

  // Pure countdown tick (no side effects inside state updater — React 19 StrictMode safe)
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  // Trigger completion side effects cleanly once when countdown hits 0
  useEffect(() => {
    if (!running || secondsLeft > 0) return;
    playGentleChime();
    hasStartedRef.current = false;
    setRunning(false);
    if (phase === 'work') {
      const nextCount = completedRef.current + 1;
      onStateChange?.({
        kind: 'pomodoro',
        completedSessions: nextCount,
        updatedAt: new Date().toISOString(),
      });
      onComplete?.(data.title || '专注番茄钟', nextCount);
      setPhase('break');
      setSecondsLeft(breakMins * 60);
    } else {
      setPhase('work');
      setSecondsLeft(workMins * 60);
    }
  }, [running, secondsLeft, phase, workMins, breakMins, data.title, onComplete, onStateChange]);

  const switchPhase = (nextPhase: 'work' | 'break') => {
    hasStartedRef.current = false;
    setRunning(false);
    setPhase(nextPhase);
    setSecondsLeft((nextPhase === 'work' ? workMins : breakMins) * 60);
  };

  const toggleRunning = () => {
    setRunning((prev) => {
      if (!prev) hasStartedRef.current = true;
      return !prev;
    });
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const radius = 58;
  const circumference = 2 * Math.PI * radius;

  return (
    <WidgetShell
      title={data.title || '专注番茄钟'}
      badge={`已完成 ${completed}/${targetSessions} 轮`}
      description={data.taskName ? `当前目标：${data.taskName}` : '本地计时，完成后响起柔和提示音'}
      icon={<Timer className="h-4 w-4" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
    >
      <div className="flex flex-col sm:flex-row items-center gap-6">
        {/* Circular progress ring */}
        <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
          <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              className="text-black/[0.06] dark:text-white/[0.08]"
            />
            <motion.circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              animate={{ strokeDashoffset: circumference * (1 - progress) }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
              className={
                phase === 'work'
                  ? 'text-blue-600 dark:text-sky-400'
                  : 'text-emerald-500 dark:text-emerald-400'
              }
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-2xl font-bold tabular-nums tracking-tight text-zinc-900 dark:text-zinc-50">
              {mins}:{secs}
            </span>
            <span className="mt-0.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {phase === 'work' ? '深度专注' : '短暂休息'}
            </span>
          </div>
        </div>

        {/* Controls & Session dots */}
        <div className="flex-1 space-y-4 text-center sm:text-left">
          <div className="inline-flex rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-[#F3F3EE] dark:bg-white/[0.04] p-1">
            <button
              type="button"
              onClick={() => switchPhase('work')}
              className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                phase === 'work'
                  ? 'bg-white dark:bg-[#232630] text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
              }`}
            >
              专注 {workMins}m
            </button>
            <button
              type="button"
              onClick={() => switchPhase('break')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                phase === 'break'
                  ? 'bg-white dark:bg-[#232630] text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
              }`}
            >
              <Coffee className="h-3 w-3" />
              休息 {breakMins}m
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={toggleRunning}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
            >
              {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {running ? '暂停计时' : '开始专注'}
            </motion.button>
            <button
              type="button"
              onClick={() => switchPhase(phase)}
              className="inline-flex items-center gap-1 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-3 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重置
            </button>
          </div>

          <div className="flex items-center justify-center sm:justify-start gap-1.5">
            {Array.from({ length: targetSessions }).map((_, idx) => (
              <span
                key={idx}
                className={`h-2 w-6 rounded-full transition-colors ${
                  idx < completed
                    ? 'bg-emerald-500'
                    : 'bg-black/[0.08] dark:bg-white/[0.1]'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </WidgetShell>
  );
};
