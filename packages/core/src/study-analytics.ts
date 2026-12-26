import type { ErrorNote, FlashcardRecord, StudyActivityDay } from './types.js';

export interface HeatmapCell {
  iso: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface StudyHeatmapSummary {
  cells: HeatmapCell[];
  currentStreak: number;
  totalActions: number;
  activeDays: number;
}

export interface WeakTopicSummary {
  topic: string;
  unmasteredCount: number;
  sampleQuestions: string[];
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Computes a GitHub-style study contribution heatmap combining explicit StudyActivityDay logs
 * and historical flashcard `lastReviewedAt` timestamps.
 */
export function buildStudyHeatmap(
  activity: Record<string, StudyActivityDay> | undefined,
  flashcards: FlashcardRecord[],
  days = 84,
  now = new Date(),
): StudyHeatmapSummary {
  const counts = new Map<string, number>();

  for (const dayRec of Object.values(activity ?? {})) {
    if (!dayRec?.date) continue;
    const total = (dayRec.reviews || 0) + (dayRec.quizSubmitted || 0) * 2 + (dayRec.pomodoros || 0) * 3;
    if (total > 0) {
      counts.set(dayRec.date, (counts.get(dayRec.date) ?? 0) + total);
    }
  }

  // Backfill days where flashcards were reviewed before studyActivity existed
  for (const card of flashcards) {
    if (card.deletedAt || !card.lastReviewedAt) continue;
    const iso = card.lastReviewedAt.slice(0, 10);
    if (!counts.has(iso)) {
      counts.set(iso, 1);
    }
  }

  const cells: HeatmapCell[] = [];
  let totalActions = 0;
  let activeDays = 0;

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const iso = toIsoDate(d);
    const count = counts.get(iso) ?? 0;
    totalActions += count;
    if (count > 0) activeDays += 1;
    const level: HeatmapCell['level'] =
      count === 0 ? 0 : count <= 2 ? 1 : count <= 6 ? 2 : count <= 14 ? 3 : 4;
    cells.push({ iso, count, level });
  }

  // Compute consecutive active streak ending today or yesterday
  let currentStreak = 0;
  const cursor = new Date(now);
  if ((counts.get(toIsoDate(cursor)) ?? 0) === 0) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while ((counts.get(toIsoDate(cursor)) ?? 0) > 0) {
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return { cells, currentStreak, totalActions, activeDays };
}

/**
 * Aggregates unmastered Error Notebook items by topic so users can target weak spots in 1 click.
 */
export function computeWeakTopics(errorNotes: ErrorNote[]): WeakTopicSummary[] {
  const map = new Map<string, { count: number; samples: string[] }>();
  for (const err of errorNotes) {
    if (err.deletedAt || err.mastered) continue;
    const topic = err.topic?.trim() || '综合薄弱点';
    const cur = map.get(topic) ?? { count: 0, samples: [] };
    cur.count += 1;
    if (cur.samples.length < 3) cur.samples.push(err.question);
    map.set(topic, cur);
  }
  return Array.from(map.entries())
    .map(([topic, info]) => ({
      topic,
      unmasteredCount: info.count,
      sampleQuestions: info.samples,
    }))
    .sort((a, b) => b.unmasteredCount - a.unmasteredCount);
}

/**
 * Parses Anki-compatible TSV (tab-separated) or simple CSV text into flashcard entries.
 * Format per line: `front<TAB>back[<TAB>hint[<TAB>deck]]` (lines starting with `#` are skipped).
 */
export function parseAnkiTsv(
  rawText: string,
  defaultDeck = '导入卡组',
): Array<{ deck: string; front: string; back: string; hint?: string }> {
  const lines = rawText.split(/\r?\n/);
  const cards: Array<{ deck: string; front: string; back: string; hint?: string }> = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.includes('\t')
      ? line.split('\t')
      : line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((s) => s.replace(/^"|"$/g, '').replace(/""/g, '"'));

    const front = (parts[0] ?? '').replace(/\\n/g, '\n').trim();
    const back = (parts[1] ?? '').replace(/\\n/g, '\n').trim();
    if (!front || !back) continue;
    // Skip header row
    if (front.toLowerCase() === 'front' && back.toLowerCase() === 'back') continue;

    const hint = (parts[2] ?? '').replace(/\\n/g, '\n').trim() || undefined;
    const deck = (parts[3] ?? '').trim() || defaultDeck;
    cards.push({ deck, front, back, hint });
  }

  return cards;
}

/**
 * Exports active Forma flashcards as an Anki-importable UTF-8 TSV string.
 */
export function exportFlashcardsToAnkiTsv(cards: FlashcardRecord[]): string {
  const clean = (s?: string) => (s ?? '').replace(/\t/g, ' ').replace(/\r?\n/g, '\\n').trim();
  const rows = [
    '#separator:tab',
    '#html:false',
    '#columns:Front\tBack\tHint\tDeck',
    ...cards
      .filter((c) => !c.deletedAt)
      .map((c) => [clean(c.front), clean(c.back), clean(c.hint), clean(c.deck)].join('\t')),
  ];
  return rows.join('\n');
}
