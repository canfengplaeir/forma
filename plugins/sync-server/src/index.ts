import {
  createEmptyWorkspace,
  mergeWorkspaces,
  type ServerSyncConfig,
  type SyncPlugin,
  type SyncResult,
  type WorkspaceSnapshot,
} from '@forma/core';

function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

function buildHeaders(token?: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...(token?.trim() ? { Authorization: `Bearer ${token.trim()}` } : {}),
  };
}

/**
 * Syncs Forma workspace with a self-hosted Forma Server running either on:
 * - Your cloud VPS (IPv4 / HTTPS domain)
 * - Your home Windows/Linux PC exposed over IPv6 (e.g. http://[240e:...]:8787) or Tailscale/DDNS
 */
export const serverSyncPlugin: SyncPlugin<ServerSyncConfig> = {
  id: 'sync-server',
  name: '自建服务同步（云服务器 / IPv6 本机）',
  description: '通过 HTTP/HTTPS 与自部署的 Forma Server（支持 IPv6 双栈）进行双向增量合并同步',

  async testConnection(config) {
    const base = normalizeBaseUrl(config.serverUrl);
    if (!base) {
      return { ok: false, message: '请先填写服务端地址（支持 IPv4 / IPv6 / 域名）' };
    }
    try {
      const res = await fetch(`${base}/api/health`, {
        headers: buildHeaders(config.authToken),
      });
      if (!res.ok) {
        return { ok: false, message: `连接失败：HTTP ${res.status}` };
      }
      const data = (await res.json()) as { status?: string; ipv6Ready?: boolean; version?: string };
      return {
        ok: true,
        message: `连接成功（Forma Server ${data.version ?? 'v0.1'}，IPv6 双栈：${data.ipv6Ready ? '已启用' : '未知'}）`,
      };
    } catch (err) {
      return {
        ok: false,
        message: `无法连接服务端：${err instanceof Error ? err.message : String(err)}`,
      };
    }
  },

  async sync(local: WorkspaceSnapshot, config: ServerSyncConfig): Promise<SyncResult> {
    const base = normalizeBaseUrl(config.serverUrl);
    if (!base) {
      throw new Error('Server URL is required for server sync');
    }

    const headers = buildHeaders(config.authToken);

    // 1. Pull remote snapshot
    const pullRes = await fetch(`${base}/api/sync/pull`, { headers });
    if (!pullRes.ok) {
      throw new Error(`Pull failed: HTTP ${pullRes.status} ${await pullRes.text()}`);
    }
    const remote = ((await pullRes.json()) as WorkspaceSnapshot) || createEmptyWorkspace();

    // 2. Deterministic entity-level merge
    const { merged, pulledCount, pushedCount } = mergeWorkspaces(local, remote);

    // 3. Push merged state back so server stays up to date
    if (pushedCount > 0 || pulledCount === 0) {
      const pushRes = await fetch(`${base}/api/sync/push`, {
        method: 'POST',
        headers,
        body: JSON.stringify(merged),
      });
      if (!pushRes.ok) {
        throw new Error(`Push failed: HTTP ${pushRes.status} ${await pushRes.text()}`);
      }
    }

    return {
      merged,
      pulledCount,
      pushedCount,
      syncedAt: new Date().toISOString(),
      message: `同步完成：拉取 ${pulledCount} 项，推送 ${pushedCount} 项`,
    };
  },
};
