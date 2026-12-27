import {
  createEmptyWorkspace,
  mergeWorkspaces,
  type GitSyncConfig,
  type ServerSyncConfig,
  type SyncPlugin,
  type SyncResult,
  type WorkspaceSnapshot,
} from '@forma/core';
import {
  parseWorkspaceFromCanonicalJson,
  workspaceToCanonicalFiles,
} from './workspace-codec.js';

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeUtf8Base64(b64: string): string {
  const cleaned = b64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function joinRepoPath(basePath: string, relativePath: string): string {
  const cleanBase = basePath.replace(/^\/+|\/+$/g, '');
  return cleanBase ? `${cleanBase}/${relativePath}` : relativePath;
}

async function githubFetchFile(
  config: GitSyncConfig,
  repoPath: string,
): Promise<{ content: string; sha: string } | null> {
  const url = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
    config.repo,
  )}/contents/${repoPath}?ref=${encodeURIComponent(config.branch || 'main')}`;

  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${config.token}`,
    },
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`GitHub read failed (${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as {
    content?: string;
    encoding?: string;
    size?: number;
    sha: string;
  };

  // GitHub Contents API omits `content` (or returns encoding: "none") for files > 1 MB.
  // Fall back to Git Blobs API so large workspaces (with PDFs/screenshots) are never wiped!
  if ((!data.content || data.encoding === 'none') && data.sha && (data.size === undefined || data.size > 0)) {
    const blobUrl = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
      config.repo,
    )}/git/blobs/${encodeURIComponent(data.sha)}`;
    const blobRes = await fetch(blobUrl, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${config.token}`,
      },
    });
    if (!blobRes.ok) {
      throw new Error(`GitHub blob read failed (${blobRes.status}): ${await blobRes.text()}`);
    }
    const blobData = (await blobRes.json()) as { content?: string; encoding?: string };
    const decoded =
      blobData.content && blobData.encoding === 'base64'
        ? decodeUtf8Base64(blobData.content)
        : blobData.content ?? '';
    return {
      content: decoded,
      sha: data.sha,
    };
  }

  return {
    content: data.content ? decodeUtf8Base64(data.content) : '',
    sha: data.sha,
  };
}

async function githubPutFile(
  config: GitSyncConfig,
  repoPath: string,
  content: string,
  message: string,
  existingSha?: string,
): Promise<void> {
  const url = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
    config.repo,
  )}/contents/${repoPath}`;

  const body: Record<string, unknown> = {
    message,
    content: encodeUtf8Base64(content),
    branch: config.branch || 'main',
  };
  if (existingSha) body.sha = existingSha;

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.token}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`GitHub commit failed (${res.status}): ${await res.text()}`);
  }
}

export interface GitPluginRuntimeConfig extends GitSyncConfig {
  /** Only required when mode === 'server-git' */
  serverSync?: ServerSyncConfig;
}

/**
 * Git Sync Plugin supporting two modes:
 * 1. `github-api`: Works directly from Windows/Android browser or PWA via GitHub REST API (zero server needed!)
 * 2. `server-git`: Delegates to native `git pull/commit/push` on your self-hosted Forma Server
 */
export const gitSyncPlugin: SyncPlugin<GitPluginRuntimeConfig> = {
  id: 'sync-git',
  name: 'Git 仓库同步（GitHub API / 本机 Git）',
  description: '将对话、工作台、闪卡与错题本以纯文本 JSON/Markdown 同步到私有 Git 仓库，天然支持版本回溯',

  async testConnection(config) {
    if (config.mode === 'server-git') {
      const serverUrl = config.serverSync?.serverUrl?.trim().replace(/\/+$/, '');
      if (!serverUrl) {
        return { ok: false, message: 'server-git 模式需要先填写自建服务端地址' };
      }
      try {
        const res = await fetch(`${serverUrl}/api/git/status`, {
          headers: config.serverSync?.authToken
            ? { Authorization: `Bearer ${config.serverSync.authToken}` }
            : undefined,
        });
        if (!res.ok) return { ok: false, message: `服务端 Git 状态检查失败：HTTP ${res.status}` };
        const info = (await res.json()) as { initialized: boolean; branch?: string; remote?: string };
        return {
          ok: info.initialized,
          message: info.initialized
            ? `本机 Git 仓库已就绪（分支：${info.branch || 'main'}，远端：${info.remote || '未配置'}）`
            : '服务端数据目录尚未初始化 Git 仓库（可在 data/workspace 中执行 git init）',
        };
      } catch (err) {
        return {
          ok: false,
          message: `无法连接服务端检查 Git 状态：${err instanceof Error ? err.message : String(err)}`,
        };
      }
    }

    if (!config.owner || !config.repo || !config.token) {
      return { ok: false, message: '请填写 GitHub Owner、仓库名和 Personal Access Token' };
    }
    try {
      const res = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`,
        {
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${config.token}`,
          },
        },
      );
      if (!res.ok) return { ok: false, message: `GitHub 连接失败：HTTP ${res.status}` };
      const repoInfo = (await res.json()) as { full_name?: string; private?: boolean };
      return {
        ok: true,
        message: `已连接 GitHub 仓库 ${repoInfo.full_name}（${repoInfo.private ? '私有' : '公开'}）`,
      };
    } catch (err) {
      return {
        ok: false,
        message: `连接失败：${err instanceof Error ? err.message : String(err)}`,
      };
    }
  },

  async sync(local: WorkspaceSnapshot, config: GitPluginRuntimeConfig): Promise<SyncResult> {
    if (config.mode === 'server-git') {
      const serverUrl = config.serverSync?.serverUrl?.trim().replace(/\/+$/, '');
      if (!serverUrl) {
        throw new Error('Server URL is required for server-git mode');
      }
      const res = await fetch(`${serverUrl}/api/git/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(config.serverSync?.authToken
            ? { Authorization: `Bearer ${config.serverSync.authToken}` }
            : {}),
        },
        body: JSON.stringify(local),
      });
      if (!res.ok) {
        throw new Error(`Server Git sync failed: HTTP ${res.status} ${await res.text()}`);
      }
      return (await res.json()) as SyncResult;
    }

    // Mode: github-api (pure browser/Android/Windows, no server required!)
    const workspaceFilePath = joinRepoPath(config.basePath || 'forma-data', 'workspace.json');
    const existing = await githubFetchFile(config, workspaceFilePath);
    const remote = existing
      ? parseWorkspaceFromCanonicalJson(existing.content)
      : createEmptyWorkspace();

    const { merged, pulledCount, pushedCount } = mergeWorkspaces(local, remote);

    const files = workspaceToCanonicalFiles(merged);
    const commitMsg = `chore(forma): sync workspace (${new Date().toISOString()})`;

    for (const file of files) {
      const targetPath = joinRepoPath(config.basePath || 'forma-data', file.relativePath);
      const currentMeta =
        targetPath === workspaceFilePath ? existing : await githubFetchFile(config, targetPath);

      if (currentMeta && currentMeta.content === file.content) {
        continue;
      }

      await githubPutFile(config, targetPath, file.content, commitMsg, currentMeta?.sha);
    }

    return {
      merged,
      pulledCount,
      pushedCount,
      syncedAt: new Date().toISOString(),
      message: `GitHub 同步成功：拉取 ${pulledCount} 项，推送 ${pushedCount} 项`,
    };
  },
};

export * from './workspace-codec.js';
