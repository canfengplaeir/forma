import type {
  ObsidianSyncConfig,
  ServerSyncConfig,
  SyncPlugin,
  SyncResult,
  WorkspaceSnapshot,
} from '@forma/core';

export interface ObsidianPluginRuntimeConfig extends ObsidianSyncConfig {
  serverSync?: ServerSyncConfig;
}

function resolveServerBase(config: ObsidianPluginRuntimeConfig): string {
  const configured = config.serverSync?.serverUrl?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  // When running Forma locally via `npm run dev` or `npm start`, relative /api works directly
  if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
    return window.location.origin;
  }
  return '';
}

function buildHeaders(token?: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...(token?.trim() ? { Authorization: `Bearer ${token.trim()}` } : {}),
  };
}

/**
 * Obsidian / Local Markdown Vault bidirectional sync plugin.
 * - Imports `.md` notes from your local Obsidian vault into Forma's BM25 Knowledge Base
 * - Exports Forma's Error Notebook, Flashcards, and Memories back as clean YAML-frontmatter Markdown
 */
export const obsidianSyncPlugin: SyncPlugin<ObsidianPluginRuntimeConfig> = {
  id: 'sync-obsidian',
  name: 'Obsidian / 本地 Markdown 笔记库双向同步',
  description: '读取本地 Obsidian 仓库 .md 笔记进入知识库检索，并将错题本、闪卡与记忆反向导出为 Markdown',

  async testConnection(config) {
    const base = resolveServerBase(config);
    if (!base) {
      return { ok: false, message: '请先运行本机 Forma Server 或配置自建服务端地址' };
    }
    try {
      const res = await fetch(`${base}/api/vault/status`, {
        method: 'POST',
        headers: buildHeaders(config.serverSync?.authToken),
        body: JSON.stringify({ vaultPath: config.vaultPath }),
      });
      if (!res.ok) {
        return { ok: false, message: `笔记库检查失败：HTTP ${res.status} ${await res.text()}` };
      }
      const info = (await res.json()) as { ok: boolean; markdownCount?: number; message?: string };
      return {
        ok: info.ok,
        message:
          info.message ||
          (info.ok
            ? `已找到笔记库目录，扫描到 ${info.markdownCount ?? 0} 篇 Markdown 笔记`
            : '目录不存在或无法读取'),
      };
    } catch (err) {
      return {
        ok: false,
        message: `无法访问本机 Forma Server：${err instanceof Error ? err.message : String(err)}`,
      };
    }
  },

  async sync(local: WorkspaceSnapshot, config: ObsidianPluginRuntimeConfig): Promise<SyncResult> {
    const base = resolveServerBase(config);
    if (!base) {
      throw new Error('Obsidian 同步需要连接本机或自托管 Forma Server');
    }

    const res = await fetch(`${base}/api/vault/sync`, {
      method: 'POST',
      headers: buildHeaders(config.serverSync?.authToken),
      body: JSON.stringify({
        workspace: local,
        vaultPath: config.vaultPath,
        exportSubfolder: config.exportSubfolder || 'Forma',
        importMarkdownToKnowledge: config.importMarkdownToKnowledge !== false,
      }),
    });

    if (!res.ok) {
      throw new Error(`Obsidian 同步失败 (HTTP ${res.status}): ${await res.text()}`);
    }
    return (await res.json()) as SyncResult;
  },
};
