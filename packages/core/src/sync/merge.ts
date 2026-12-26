import type { WorkspaceSnapshot } from '../types.js';

interface TimestampedEntity {
  updatedAt: string;
}

function mergeEntityMap<T extends TimestampedEntity>(
  local: Record<string, T>,
  remote: Record<string, T>,
): { merged: Record<string, T>; pulled: number; pushed: number } {
  const merged: Record<string, T> = {};
  const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
  let pulled = 0;
  let pushed = 0;

  for (const key of keys) {
    const l = local[key];
    const r = remote[key];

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
 * Deterministic entity-level Last-Write-Wins (LWW) merge with soft-delete tombstones.
 * Used uniformly by Server Sync, Git Sync, and any future third-party SyncPlugin.
 */
export function mergeWorkspaces(
  local: WorkspaceSnapshot,
  remote: WorkspaceSnapshot,
): { merged: WorkspaceSnapshot; pulledCount: number; pushedCount: number } {
  const conversations = mergeEntityMap(local.conversations, remote.conversations);
  const widgetStates = mergeEntityMap(local.widgetStates, remote.widgetStates);
  const pinnedWidgets = mergeEntityMap(local.pinnedWidgets, remote.pinnedWidgets);
  const flashcards = mergeEntityMap(local.flashcards, remote.flashcards);
  const errorNotes = mergeEntityMap(local.errorNotes, remote.errorNotes);
  const memories = mergeEntityMap(local.memories, remote.memories);
  const knowledgeDocs = mergeEntityMap(local.knowledgeDocs ?? {}, remote.knowledgeDocs ?? {});
  const userPlugins = mergeEntityMap(local.userPlugins ?? {}, remote.userPlugins ?? {});
  const pluginSettings = mergeEntityMap(local.pluginSettings ?? {}, remote.pluginSettings ?? {});
  const mcpServers = mergeEntityMap(local.mcpServers ?? {}, remote.mcpServers ?? {});
  const studyActivity = mergeEntityMap(local.studyActivity ?? {}, remote.studyActivity ?? {});
  const promptTemplates = mergeEntityMap(local.promptTemplates ?? {}, remote.promptTemplates ?? {});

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
