import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { stream } from 'hono/streaming';
import {
  buildDeepSeekChatPayload,
  DEEPSEEK_DEFAULT_BASE_URL,
  isLocalModelEndpoint,
  type ChatMessage,
  type ProviderConfig,
  type WorkspaceSnapshot,
} from '@forma/core';
import { FileWorkspaceStore } from './storage.js';
import { commitAndPushWorkspace, getGitRepoStatus, pullIfRemoteExists } from './git.js';
import { inspectObsidianVault, syncObsidianVault } from './vault.js';

export interface ServerOptions {
  workspaceDir: string;
  staticWebDir?: string;
  authToken?: string;
  defaultApiKey?: string;
  port?: number;
}

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

export function createFormaServer(options: ServerOptions) {
  const app = new Hono();
  const store = new FileWorkspaceStore(options.workspaceDir);

  app.use(
    '/api/*',
    cors({
      origin: '*',
      allowHeaders: ['Content-Type', 'Authorization'],
      allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    }),
  );

  // Optional Bearer Token protection (highly recommended for public IPv6 or Cloud VPS)
  if (options.authToken) {
    app.use('/api/*', async (c, next) => {
      if (c.req.method === 'OPTIONS') return next();
      const auth = c.req.header('Authorization') || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (token !== options.authToken) {
        return c.json({ error: 'Unauthorized: invalid or missing Bearer token' }, 401);
      }
      return next();
    });
  }

  app.get('/api/health', (c) => {
    return c.json({
      status: 'ok',
      name: 'Forma Server',
      version: '1.2.0',
      ipv6Ready: true,
      hasServerApiKey: Boolean(options.defaultApiKey),
      time: new Date().toISOString(),
    });
  });

  app.get('/api/network-info', (c) => {
    const port = options.port || Number(process.env.FORMA_PORT || process.env.PORT || 8787);
    const lanIpv4: string[] = [];
    const publicIpv6: string[] = [];
    const nets = os.networkInterfaces();

    for (const entries of Object.values(nets)) {
      if (!entries) continue;
      for (const net of entries) {
        if (net.internal) continue;
        if (net.family === 'IPv4') {
          lanIpv4.push(`http://${net.address}:${port}`);
        } else if (net.family === 'IPv6' && !net.address.startsWith('fe80:')) {
          publicIpv6.push(`http://[${net.address}]:${port}`);
        }
      }
    }

    return c.json({
      port,
      lanIpv4,
      publicIpv6,
      hasAuthToken: Boolean(options.authToken),
      hasServerApiKey: Boolean(options.defaultApiKey),
    });
  });

  // --- Workspace Sync Endpoints (used by @forma/plugin-sync-server) ---

  app.get('/api/sync/pull', async (c) => {
    const snapshot = await store.read();
    return c.json(snapshot);
  });

  app.post('/api/sync/push', async (c) => {
    const incoming = (await c.req.json()) as WorkspaceSnapshot;
    const res = await store.mergeAndSave(incoming);
    return c.json({
      ok: true,
      pulledCount: res.pulledCount,
      pushedCount: res.pushedCount,
      syncedAt: new Date().toISOString(),
    });
  });

  // --- Native Git Sync Endpoints (used by @forma/plugin-sync-git in server-git mode) ---

  app.get('/api/git/status', async (c) => {
    await store.ensureDir();
    const status = await getGitRepoStatus(options.workspaceDir);
    return c.json(status);
  });

  app.post('/api/git/sync', async (c) => {
    try {
      const incoming = (await c.req.json()) as WorkspaceSnapshot;
      await store.ensureDir();
      await pullIfRemoteExists(options.workspaceDir);
      const { merged, pulledCount, pushedCount } = await store.mergeAndSave(incoming);
      const gitMsg = await commitAndPushWorkspace(options.workspaceDir);

      return c.json({
        merged,
        pulledCount,
        pushedCount,
        syncedAt: new Date().toISOString(),
        message: `${gitMsg}（拉取 ${pulledCount} 项，推送 ${pushedCount} 项）`,
      });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Git sync error' },
        500,
      );
    }
  });

  // --- Obsidian / Local Markdown Vault Sync Endpoints ---

  app.post('/api/vault/status', async (c) => {
    const body = (await c.req.json()) as { vaultPath?: string };
    const effectivePath = body.vaultPath?.trim() || process.env.FORMA_OBSIDIAN_VAULT || '';
    const status = await inspectObsidianVault(effectivePath);
    return c.json(status);
  });

  app.post('/api/vault/sync', async (c) => {
    try {
      const body = (await c.req.json()) as {
        workspace: WorkspaceSnapshot;
        vaultPath?: string;
        exportSubfolder?: string;
        importMarkdownToKnowledge?: boolean;
      };
      const effectivePath = body.vaultPath?.trim() || process.env.FORMA_OBSIDIAN_VAULT || '';
      if (!effectivePath) {
        return c.text('请配置 Obsidian 笔记库路径或服务端环境变量 FORMA_OBSIDIAN_VAULT', 400);
      }
      const result = await syncObsidianVault({
        workspace: body.workspace,
        vaultPath: effectivePath,
        exportSubfolder: body.exportSubfolder || 'Forma',
        importMarkdownToKnowledge: body.importMarkdownToKnowledge !== false,
      });
      await store.mergeAndSave(result.merged);
      return c.json(result);
    } catch (err) {
      return c.text(err instanceof Error ? err.message : 'Vault sync error', 500);
    }
  });

  // --- WebDAV CORS Proxy (allows Browser/Android PWA to sync with Jianguoyun/Nextcloud cleanly) ---

  app.post('/api/webdav/proxy', async (c) => {
    try {
      const body = (await c.req.json()) as {
        targetUrl: string;
        method: 'GET' | 'PUT' | 'PROPFIND' | 'MKCOL';
        username: string;
        password: string;
        body?: string;
      };
      if (!/^https?:\/\//i.test(body.targetUrl)) {
        return c.text('Invalid WebDAV targetUrl', 400);
      }
      const allowedMethods = new Set(['GET', 'PUT', 'PROPFIND', 'MKCOL']);
      if (!allowedMethods.has(body.method)) {
        return c.text('Unsupported WebDAV method', 400);
      }

      const authHeader = `Basic ${Buffer.from(`${body.username}:${body.password}`).toString('base64')}`;
      const upstream = await fetch(body.targetUrl, {
        method: body.method,
        headers: {
          Authorization: authHeader,
          ...(body.method === 'PROPFIND' ? { Depth: '0' } : {}),
          ...(body.body !== undefined ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
        },
        body: body.body,
      });

      const text = await upstream.text();
      return c.text(text, upstream.status as 200);
    } catch (err) {
      return c.text(err instanceof Error ? err.message : 'WebDAV proxy failed', 502);
    }
  });

  // --- MCP Streamable HTTP CORS Proxy (connects Web/Android PWA to any remote or local MCP server) ---

  app.post('/api/mcp/proxy', async (c) => {
    try {
      const body = (await c.req.json()) as {
        targetUrl?: string;
        authToken?: string;
        sessionId?: string;
        payload?: Record<string, unknown>;
      };
      const targetUrl = body.targetUrl?.trim() || '';
      if (!/^https?:\/\//i.test(targetUrl)) {
        return c.text('Invalid MCP targetUrl (must be http:// or https://)', 400);
      }

      const upstream = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          ...(body.authToken ? { Authorization: `Bearer ${body.authToken}` } : {}),
          ...(body.sessionId ? { 'Mcp-Session-Id': body.sessionId } : {}),
        },
        body: JSON.stringify(body.payload ?? {}),
        signal: AbortSignal.timeout(15_000),
      });

      const responseText = await upstream.text();
      return c.json({
        status: upstream.status,
        contentType: upstream.headers.get('content-type') || 'application/json',
        sessionId: upstream.headers.get('mcp-session-id') || undefined,
        body: responseText,
      });
    } catch (err) {
      return c.text(err instanceof Error ? err.message : 'MCP proxy failed', 502);
    }
  });

  // --- Declarative Plugin HTTP Proxy (bypasses browser CORS for self-hosted Forma Server users) ---

  app.post('/api/plugin/fetch', async (c) => {
    try {
      const body = (await c.req.json()) as {
        targetUrl?: string;
        url?: string;
        method?: 'GET' | 'POST';
        headers?: Record<string, string>;
        body?: string;
      };
      const targetUrl = (body.targetUrl ?? body.url ?? '').trim();
      if (!/^https?:\/\//i.test(targetUrl)) {
        return c.text('Invalid targetUrl', 400);
      }
      const method = body.method === 'POST' ? 'POST' : 'GET';
      const upstream = await fetch(targetUrl, {
        method,
        headers: body.headers,
        body: method === 'POST' ? body.body : undefined,
        signal: AbortSignal.timeout(12_000),
      });
      const text = await upstream.text();
      return c.text(text.slice(0, 120_000), upstream.status as 200);
    } catch (err) {
      return c.text(err instanceof Error ? err.message : 'Plugin fetch proxy failed', 502);
    }
  });

  // --- DeepSeek / OpenAI-Compatible Streaming Chat Proxy ---

  app.post('/api/chat', async (c) => {
    const body = (await c.req.json()) as {
      config: ProviderConfig;
      systemPrompt: string;
      dynamicContext?: string | null;
      messages: ChatMessage[];
      extraTurnMessages?: unknown[];
      tools?: unknown[];
    };

    const effectiveBaseUrl = body.config?.baseUrl?.trim() || DEEPSEEK_DEFAULT_BASE_URL;
    const apiKey = body.config?.apiKey?.trim() || options.defaultApiKey || '';
    if (!apiKey && !isLocalModelEndpoint(effectiveBaseUrl)) {
      return c.json(
        { error: '未配置 API Key（请在客户端设置中填写，或在服务端环境变量设置 DEEPSEEK_API_KEY）' },
        400,
      );
    }

    const effectiveConfig: ProviderConfig = {
      ...body.config,
      apiKey,
      baseUrl: effectiveBaseUrl,
    };

    const baseUrl = effectiveConfig.baseUrl.replace(/\/+$/, '');
    const endpoint = baseUrl.endsWith('/chat/completions')
      ? baseUrl
      : `${baseUrl}/chat/completions`;

    const payload = buildDeepSeekChatPayload({
      config: effectiveConfig,
      systemPrompt: body.systemPrompt,
      dynamicContext: body.dynamicContext,
      messages: body.messages,
      extraTurnMessages: body.extraTurnMessages as never,
      tools: body.tools,
    });

    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify(payload),
      signal: c.req.raw.signal,
    });

    if (!upstream.ok || !upstream.body) {
      const errText = await upstream.text().catch(() => upstream.statusText);
      return c.json({ error: `Upstream API ${upstream.status}: ${errText}` }, upstream.status as 400);
    }

    c.header('Content-Type', 'text/event-stream; charset=utf-8');
    c.header('Cache-Control', 'no-cache, no-transform');
    c.header('Connection', 'keep-alive');

    return stream(c, async (s) => {
      const reader = upstream.body!.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          await s.write(value);
        }
      } finally {
        reader.releaseLock();
      }
    });
  });

  // --- Optional Static Web Frontend Serving (Single-Process Cloud VPS / Home IPv6 Deploy) ---

  if (options.staticWebDir) {
    const rootDir = path.resolve(options.staticWebDir);
    app.get('*', async (c) => {
      const reqPath = c.req.path === '/' ? '/index.html' : c.req.path;
      const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
      let fullPath = path.resolve(rootDir, safePath.replace(/^[/\\]+/, ''));
      if (fullPath !== rootDir && !fullPath.startsWith(`${rootDir}${path.sep}`)) {
        fullPath = path.join(rootDir, 'index.html');
      }

      try {
        const stat = await fs.stat(fullPath);
        if (stat.isDirectory()) fullPath = path.join(fullPath, 'index.html');
      } catch {
        // SPA fallback
        fullPath = path.join(rootDir, 'index.html');
      }

      try {
        const content = await fs.readFile(fullPath);
        const ext = path.extname(fullPath).toLowerCase();
        return c.body(content, 200, {
          'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
        });
      } catch {
        return c.text('Forma web bundle not built yet. Run `npm run build` first.', 404);
      }
    });
  }

  return app;
}
