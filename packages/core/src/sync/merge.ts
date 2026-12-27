import type { StudyActivityDay, WorkspaceSnapshot } from '../types.js';

interface TimestampedEntity {
  updatedAt: string;
}

function mergeEntityMap<T extends TimestampedEntity>(
  local: Record<string, T> | undefined,
  remote: Record<string, T> | undefined,
): { merged: Record<string, T>; pulled: number; pushed: number } {
  const safeLocal = local && typeof local === 'object' && !Array.isArray(local) ? local : {};
  const safeRemote = remote && typeof remote === 'object' && !Array.isArray(remote) ? remote : {};
  const merged: Record<string, T> = {};
  const keys = new Set([...Object.keys(safeLocal), ...Object.keys(safeRemote)]);
  let pulled = 0;
  let pushed = 0;

  for (const key of keys) {
    const l = safeLocal[key];
    const r = safeRemote[key];

    if (l && !r) {
      merged[key] = l;
      pushed += 1;
    } else if (!l && r) {
      merged[key] = r;
      pulled += 1;
    } else if (l && r) {
      const lTime = Date.parse(l.updatedAt) || 0;
      const rTime = Date.parse(r.updatedAt) || 0;
      if (rTime > lTime) {
        merged[key] = r;
        pulled += 1;
      } else if (lTime > rTime) {
        merged[key] = l;
        pushed += 1;
      } else {
        merged[key] = l;
      }
    }
  }

  return { merged, pulled, pushed };
}

/**
 * Monotonic per-day merge for studyActivity so offline reviews/quizzes/pomodoros
 * performed on two devices on the same day never wipe the higher count via pure LWW.
 */
function mergeStudyActivityMap(
  local: Record<string, StudyActivityDay> | undefined,
  remote: Record<string, StudyActivityDay> | undefined,
): { merged: Record<string, StudyActivityDay>; pulled: number; pushed: number } {
  const safeLocal = local && typeof local === 'object' && !Array.isArray(local) ? local : {};
  const safeRemote = remote && typeof remote === 'object' && !Array.isArray(remote) ? remote : {};
  const merged: Record<string, StudyActivityDay> = {};
  const keys = new Set([...Object.keys(safeLocal), ...Object.keys(safeRemote)]);
  let pulled = 0;
  let pushed = 0;

  for (const key of keys) {
    const l = safeLocal[key];
    const r = safeRemote[key];

    if (l && !r) {
      merged[key] = l;
      pushed += 1;
    } else if (!l && r) {
      merged[key] = r;
      pulled += 1;
    } else if (l && r) {
      const lRev = l.reviews || 0;
      const rRev = r.reviews || 0;
      const lQuiz = l.quizSubmitted || 0;
      const rQuiz = r.quizSubmitted || 0;
      const lPom = l.pomodoros || 0;
      const rPom = r.pomodoros || 0;

      const reviews = Math.max(lRev, rRev);
      const quizSubmitted = Math.max(lQuiz, rQuiz);
      const pomodoros = Math.max(lPom, rPom);

      const lTime = Date.parse(l.updatedAt) || 0;
      const rTime = Date.parse(r.updatedAt) || 0;
      const updatedAt = rTime > lTime ? r.updatedAt : l.updatedAt;

      merged[key] = {
        date: l.date || r.date || key,
        reviews,
        quizSubmitted,
        pomodoros,
        updatedAt,
      };

      if (reviews > lRev || quizSubmitted > lQuiz || pomodoros > lPom) {
        pulled += 1;
      }
      if (reviews > rRev || quizSubmitted > rQuiz || pomodoros > rPom) {
        pushed += 1;
      }
    }
  }

  return { merged, pulled, pushed };
}

/**
 * Deterministic entity-level Last-Write-Wins (LWW) merge with soft-delete tombstones
 * (and monotonic per-day metric merging for studyActivity).
 * Used uniformly by Server Sync, Git Sync, WebDAV Sync, and third-party SyncPlugins.
 */
export function mergeWorkspaces(
  local: WorkspaceSnapshot,
  remote: WorkspaceSnapshot,
): { merged: WorkspaceSnapshot; pulledCount: number; pushedCount: number } {
  const conversations = mergeEntityMap(local?.conversations ?? {}, remote?.conversations ?? {});
  const widgetStates = mergeEntityMap(local?.widgetStates ?? {}, remote?.widgetStates ?? {});
  const pinnedWidgets = mergeEntityMap(local?.pinnedWidgets ?? {}, remote?.pinnedWidgets ?? {});
  const flashcards = mergeEntityMap(local?.flashcards ?? {}, remote?.flashcards ?? {});
  const errorNotes = mergeEntityMap(local?.errorNotes ?? {}, remote?.errorNotes ?? {});
  const memories = mergeEntityMap(local?.memories ?? {}, remote?.memories ?? {});
  const knowledgeDocs = mergeEntityMap(local?.knowledgeDocs ?? {}, remote?.knowledgeDocs ?? {});
  const userPlugins = mergeEntityMap(local?.userPlugins ?? {}, remote?.userPlugins ?? {});
  const pluginSettings = mergeEntityMap(local?.pluginSettings ?? {}, remote?.pluginSettings ?? {});
  const mcpServers = mergeEntityMap(local?.mcpServers ?? {}, remote?.mcpServers ?? {});
  const studyActivity = mergeStudyActivityMap(local?.studyActivity ?? {}, remote?.studyActivity ?? {});
  const promptTemplates = mergeEntityMap(local?.promptTemplates ?? {}, remote?.promptTemplates ?? {});

  return {
    merged: {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      conversations: conversations.merged,
      widgetStates: widgetStates.merged,
      pinnedWidgets: pinnedWidgets.merged,
      flashcards: flashcards.merged,
      errorNotes: errorNotes.merged,
      memories: memories.merged,
      knowledgeDocs: knowledgeDocs.merged,
      userPlugins: userPlugins.merged,
      pluginSettings: pluginSettings.merged,
      mcpServers: mcpServers.merged,
      studyActivity: studyActivity.merged,
      promptTemplates: promptTemplates.merged,
    },
    pulledCount:
      conversations.pulled +
      widgetStates.pulled +
      pinnedWidgets.pulled +
      flashcards.pulled +
      errorNotes.pulled +
      memories.pulled +
      knowledgeDocs.pulled +
      userPlugins.pulled +
      pluginSettings.pulled +
      mcpServers.pulled +
      studyActivity.pulled +
      promptTemplates.pulled,
    pushedCount:
      conversations.pushed +
      widgetStates.pushed +
      pinnedWidgets.pushed +
      flashcards.pushed +
      errorNotes.pushed +
      memories.pushed +
      knowledgeDocs.pushed +
      userPlugins.pushed +
      pluginSettings.pushed +
      mcpServers.pushed +
      studyActivity.pushed +
      promptTemplates.pushed,
  };
}
