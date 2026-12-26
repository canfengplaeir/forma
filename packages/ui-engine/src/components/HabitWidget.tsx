import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { Check, Flame } from 'lucide-react';
import type { HabitWidgetData, HabitWidgetState } from '@forma/core';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  widgetId: string;
  data: Partial<HabitWidgetData>;
  state?: HabitWidgetState;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onStateChange?: (state: HabitWidgetState) => void;
}

function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildRecentDays(count: number): Array<{ iso: string; label: string; isToday: boolean }> {
  const days: Array<{ iso: string; label: string; isToday: boolean }> = [];
  const today = new Date();
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    days.push({
      iso: toIsoDate(d),
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      isToday: i === 0,
    });
  }
  return days;
}

function computeStreak(dates: string[], todayIso: string): number {
  const set = new Set(dates);
  let streak = 0;
  const cursor = new Date(`${todayIso}T00:00:00`);
  // If not checked in today yet, still count streak ending yesterday
  if (!set.has(toIsoDate(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (set.has(toIsoDate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

const ACCENTS = ['#2563eb', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];

export const HabitWidget: React.FC<Props> = ({
  data,
  state,
  streaming,
  pinned,
  onPinToggle,
  onStateChange,
}) => {
  const habits = Array.isArray(data.habits)
    ? data.habits.filter((h) => h && h.id && h.name)
    : [];
  const daysCount = Math.min(28, Math.max(7, data.daysToShow ?? 14));
  const days = useMemo(() => buildRecentDays(daysCount), [daysCount]);
  const todayIso = days[days.length - 1]?.iso ?? toIsoDate(new Date());
  const checkins = state?.checkins ?? {};

  const toggleDay = (habitId: string, iso: string) => {
    const prev = new Set(checkins[habitId] ?? []);
    if (prev.has(iso)) prev.delete(iso);
    else prev.add(iso);
    onStateChange?.({
      kind: 'habit',
      checkins: { ...checkins, [habitId]: Array.from(prev).sort() },
      updatedAt: new Date().toISOString(),
    });
  };

  const todayDoneCount = habits.filter((h) => (checkins[h.id] ?? []).includes(todayIso)).length;

  return (
    <WidgetShell
      title={data.title || '习惯打卡追踪'}
      badge={`今日 ${todayDoneCount}/${habits.length}`}
      description={data.description || '点击圆点记录打卡，钉选到工作台即可每天追踪连续天数'}
      icon={<Flame className="h-4 w-4 text-amber-500" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
    >
      <div className="space-y-4">
        {habits.map((h, hIdx) => {
          const dates = checkins[h.id] ?? [];
          const dateSet = new Set(dates);
          const streak = computeStreak(dates, todayIso);
          const checkedToday = dateSet.has(todayIso);
          const accent = h.color || ACCENTS[hIdx % ACCENTS.length];

          return (
            <div
              key={h.id}
              className="rounded-2xl border border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8]/70 dark:bg-white/[0.02] p-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: accent }}
                  />
                  <span className="text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100">
                    {h.name}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                    <Flame className="h-3 w-3" />
                    连续 {streak} 天
                  </span>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => toggleDay(h.id, todayIso)}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                      checkedToday
                        ? 'bg-emerald-500 text-white shadow-xs'
                        : 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 hover:opacity-90'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                    {checkedToday ? '今日已打卡' : '打卡今天'}
                  </motion.button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {days.map((day) => {
                  const active = dateSet.has(day.iso);
                  return (
                    <motion.button
                      key={day.iso}
                      type="button"
                      whileTap={{ scale: 0.85 }}
                      onClick={() => toggleDay(h.id, day.iso)}
                      title={`${day.iso}${active ? '（已打卡）' : ''}`}
                      style={active ? { backgroundColor: accent, borderColor: accent } : undefined}
                      className={`flex h-7 w-7 flex-col items-center justify-center rounded-lg border text-[10px] font-mono tabular-nums transition-all cursor-pointer ${
                        active
                          ? 'text-white shadow-xs'
                          : day.isToday
                            ? 'border-zinc-900/40 dark:border-white/40 bg-white dark:bg-white/[0.05] text-zinc-700 dark:text-zinc-200 font-bold'
                            : 'border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-white/[0.03] text-zinc-400 hover:border-black/[0.2] dark:hover:border-white/[0.2]'
                      }`}
                    >
                      {active ? <Check className="h-3.5 w-3.5" /> : day.iso.slice(8)}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </WidgetShell>
  );
};
