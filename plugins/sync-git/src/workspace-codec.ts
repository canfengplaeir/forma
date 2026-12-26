import { createEmptyWorkspace, type WorkspaceSnapshot } from '@forma/core';

export interface CanonicalTextFile {
  relativePath: string;
  content: string;
}

/**
 * Converts a WorkspaceSnapshot into Git-friendly, human-readable text files
 * (canonical JSON per domain + Markdown overview) so Git diffs stay clean and reviewable.
 */
export function workspaceToCanonicalFiles(snapshot: WorkspaceSnapshot): CanonicalTextFile[] {
  const files: CanonicalTextFile[] = [];

  files.push({
    relativePath: 'workspace.json',
    content: JSON.stringify(snapshot, null, 2) + '\n',
  });

  // Also emit human-readable Markdown summaries for Git browsing / Obsidian interoperability
  const activeNotes = Object.values(snapshot.errorNotes).filter((n) => !n.deletedAt);
  const errorMd = [
    '# Forma 错题本',
    '',
    ...activeNotes.map(
      (n) =>
        `## [${n.topic}] ${n.question}\n- 你的回答：${n.userAnswer}\n- 正确答案：${n.correctAnswer}\n- 状态：${
          n.mastered ? '已掌握' : '待复习'
        }${n.explanation ? `\n- 解析：${n.explanation}` : ''}\n`,
    ),
  ].join('\n');

  files.push({
    relativePath: 'notes/error-notebook.md',
    content: errorMd,
  });

  const activeCards = Object.values(snapshot.flashcards).filter((c) => !c.deletedAt);
  const cardsMd = [
    '# Forma 记忆闪卡',
    '',
    ...activeCards.map(
      (c) => `### [${c.deck}] ${c.front}\n\n${c.back}\n\n> 下次复习：${c.dueAt.slice(0, 10)}（已复习 ${c.reps} 次）\n`,
    ),
  ].join('\n');

  files.push({
    relativePath: 'notes/flashcards.md',
    content: cardsMd,
  });

  return files;
}

export function parseWorkspaceFromCanonicalJson(rawJson: string): WorkspaceSnapshot {
  try {
    const parsed = JSON.parse(rawJson) as Partial<WorkspaceSnapshot>;
    return {
      schemaVersion: 1,
      exportedAt: parsed.exportedAt || new Date().toISOString(),
      conversations: parsed.conversations ?? {},
      widgetStates: parsed.widgetStates ?? {},
      pinnedWidgets: parsed.pinnedWidgets ?? {},
      flashcards: parsed.flashcards ?? {},
      errorNotes: parsed.errorNotes ?? {},
      memories: parsed.memories ?? {},
      knowledgeDocs: parsed.knowledgeDocs ?? {},
      userPlugins: parsed.userPlugins ?? {},
    };
  } catch {
    return createEmptyWorkspace();
  }
}
