import type { FlashcardRecord, FsrsRating } from './types.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function createFlashcardRecord(input: {
  id: string;
  deck: string;
  front: string;
  back: string;
  hint?: string;
  sourceWidgetId?: string;
  now?: Date;
}): FlashcardRecord {
  const nowIso = (input.now ?? new Date()).toISOString();
  return {
    id: input.id,
    sourceWidgetId: input.sourceWidgetId,
    deck: input.deck || '默认卡组',
    front: input.front,
    back: input.back,
    hint: input.hint,
    stability: 0.5,
    difficulty: 5.0,
    reps: 0,
    lapses: 0,
    dueAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Lightweight FSRS-inspired scheduler (zero external deps, deterministic).
 * Ratings: 1 = Again (忘了), 2 = Hard (模糊), 3 = Good (记得), 4 = Easy (秒答)
 */
export function scheduleFlashcard(
  card: FlashcardRecord,
  rating: FsrsRating,
  now: Date = new Date(),
): FlashcardRecord {
  const nowMs = now.getTime();
  const prevStability = Math.max(0.25, card.stability || 0.5);
  const prevDifficulty = Math.min(10, Math.max(1, card.difficulty || 5));

  let nextStability = prevStability;
  let nextDifficulty = prevDifficulty;
  let nextReps = card.reps;
  let nextLapses = card.lapses;
  let intervalDays = 1;

  if (rating === 1) {
    // Again: relearn shortly
    nextLapses += 1;
    nextDifficulty = Math.min(10, prevDifficulty + 1.2);
    nextStability = Math.max(0.25, prevStability * 0.35);
    intervalDays = 10 / (24 * 60); // 10 minutes
  } else if (rating === 2) {
    // Hard
    nextReps += 1;
    nextDifficulty = Math.min(10, prevDifficulty + 0.4);
    nextStability = card.reps === 0 ? 0.8 : prevStability * 1.35;
    intervalDays = Math.max(0.5, nextStability);
  } else if (rating === 3) {
    // Good
    nextReps += 1;
    nextDifficulty = Math.max(1, prevDifficulty - 0.15);
    const factor = Math.max(1.4, 2.5 - (nextDifficulty - 1) * 0.12);
    nextStability = card.reps === 0 ? 1.5 : prevStability * factor;
    intervalDays = Math.max(1, Math.round(nextStability * 10) / 10);
  } else {
    // Easy
    nextReps += 1;
    nextDifficulty = Math.max(1, prevDifficulty - 0.55);
    const factor = Math.max(1.9, 3.2 - (nextDifficulty - 1) * 0.14);
    nextStability = card.reps === 0 ? 4.0 : prevStability * factor;
    intervalDays = Math.max(3, Math.round(nextStability * 10) / 10);
  }

  const dueAt = new Date(nowMs + intervalDays * DAY_MS).toISOString();
  const nowIso = now.toISOString();

  return {
    ...card,
    stability: Number(nextStability.toFixed(3)),
    difficulty: Number(nextDifficulty.toFixed(2)),
    reps: nextReps,
    lapses: nextLapses,
    dueAt,
    lastReviewedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function isCardDue(card: FlashcardRecord, now: Date = new Date()): boolean {
  if (card.deletedAt) return false;
  return new Date(card.dueAt).getTime() <= now.getTime();
}

export function formatNextInterval(card: FlashcardRecord, rating: FsrsRating, now: Date = new Date()): string {
  const preview = scheduleFlashcard(card, rating, now);
  const diffMs = Math.max(0, new Date(preview.dueAt).getTime() - now.getTime());
  const mins = Math.round(diffMs / 60000);
  if (mins < 60) return `${mins} 分钟`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} 小时`;
  const days = Math.round(diffMs / DAY_MS);
  return `${days} 天`;
}
