import {
  createEmptyWorkspace,
  mergeWorkspaces,
  type ServerSyncConfig,
  type SyncPlugin,
  type SyncResult,
  type WebDavSyncConfig,
  type WorkspaceSnapshot,
} from '@forma/core';
import { parseWorkspaceFromCanonicalJson } from '@forma/plugin-sync-git';

export interface WebDavRuntimeConfig extends WebDavSyncConfig {
  serverSync?: ServerSyncConfig;
}

function normalizeEndpoint(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function basicAuthHeader(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `Basic ${btoa(bin)}`;
}

async function davRequest(
  config: WebDavRuntimeConfig,
  method: 'GET' | 'PUT' | 'PROPFIND' | 'MKCOL',
  relativePath: string,
  body?: string,
): Promise<{ status: number; text: string }> {
  const targetUrl = relativePath
    ? `${normalizeEndpoint(config.endpoint)}/${relativePath.replace(/^\/+/, '')}`
    : normalizeEndpoint(config.endpoint);

  // If browser CORS blocks direct WebDAV (e.g. Jianguoyun), optionally proxy via Forma Server
  if (config.useServerProxy && config.serverSync?.serverUrl?.trim()) {
    const serverBase = config.serverSync.serverUrl.trim().replace(/\/+$/, '');
    const res = await fetch(`${serverBase}/api/webdav/proxy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.serverSync.authToken.trim()
          ? { Authorization: `Bearer ${config.serverSync.authToken.trim()}` }
          : {}),
      },
      body: JSON.stringify({
        targetUrl,
        method,
        username: config.username,
        password: config.password,
        body,
      }),
    });
    const text = await res.text();
    return { status: res.status, text };
  }

  const res = await fetch(targetUrl, {
    method,
    headers: {
      Authorization: basicAuthHeader(config.username, config.password),
      ...(method === 'PROPFIND' ? { Depth: '0' } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
    },
    body,
  });

  return { status: res.status, text: await res.text() };
}

/**
 * WebDAV Sync Plugin (compatible with Jianguoyun 坚果云, Nextcloud, OwnCloud, Alist).
 */
export const webdavSyncPlugin: SyncPlugin<WebDavRuntimeConfig> = {
  id: 'sync-webdav',
  name: 'WebDAV 云盘同步（坚果云 / Nextcloud / Alist）',
  description: '通过标准 WebDAV 协议同步纯文本工作区，支持经由自建服务端代理绕过浏览器 CORS 限制',

  async testConnection(config) {
    if (!config.endpoint.trim() || !config.username.trim() || !config.password.trim()) {
      return { ok: false, message: '请完整填写 WebDAV 地址、账号与应用密码' };
    }
    try {
      const res = await davRequest(config, 'PROPFIND', '');
      if (res.status >= 200 && res.status < 300) {
        return { ok: true, message: 'WebDAV 连接成功！目录可正常读写。' };
      }
      if (res.status === 404) {
        return { ok: true, message: '服务可达（目标子目录尚未创建，首次同步时会自动创建）' };
      }
      return { ok: false, message: `WebDAV 返回 HTTP ${res.status}` };
    } catch (err) {
      return {
        ok: false,
        message: `连接失败（若遇到浏览器 CORS 拦截，请勾选「通过 Forma 服务端代理」）：${
          err instanceof Error ? err.message : String(err)
        }`,
      };
    }
  },

  async sync(local: WorkspaceSnapshot, config: WebDavRuntimeConfig): Promise<SyncResult> {
    if (!config.endpoint.trim()) {
      throw new Error('请先配置 WebDAV 地址');
    }

    // Ensure target folder exists (best-effort MKCOL)
    try {
      await davRequest(config, 'MKCOL', '');
    } catch {
      // Ignore if already exists
    }

    const pullRes = await davRequest(config, 'GET', 'workspace.json');
    let remote = createEmptyWorkspace();
    if (pullRes.status >= 200 && pullRes.status < 300 && pullRes.text.trim()) {
      remote = parseWorkspaceFromCanonicalJson(pullRes.text);
    } else if (pullRes.status !== 404) {
      throw new Error(`WebDAV 读取失败：HTTP ${pullRes.status}`);
    }

    const { merged, pulledCount, pushedCount } = mergeWorkspaces(local, remote);

    const putRes = await davRequest(
      config,
      'PUT',
      'workspace.json',
      JSON.stringify(merged, null, 2) + '\n',
    );
    if (putRes.status < 200 || putRes.status >= 300) {
      throw new Error(`WebDAV 写入失败：HTTP ${putRes.status} ${putRes.text}`);
    }

    return {
      merged,
      pulledCount,
      pushedCount,
      syncedAt: new Date().toISOString(),
      message: `WebDAV 同步成功：拉取 ${pulledCount} 项，推送 ${pushedCount} 项`,
    };
  },
};
