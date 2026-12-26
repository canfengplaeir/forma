import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createEmptyWorkspace } from '@forma/core';
import { createFormaServer } from './app.js';

const tempDirs: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('Forma Server integration tests', () => {
  it('enforces Bearer Token authentication on /api/* endpoints', async () => {
    const workspaceDir = await makeTempDir('forma-ws-');
    const app = createFormaServer({ workspaceDir, authToken: 'secret-123' });

    const unauthorized = await app.request('/api/health');
    expect(unauthorized.status).toBe(401);

    const authorized = await app.request('/api/health', {
      headers: { Authorization: 'Bearer secret-123' },
    });
    expect(authorized.status).toBe(200);
    const json = (await authorized.json()) as { ipv6Ready: boolean };
    expect(json.ipv6Ready).toBe(true);
  });

  it('merges workspace sync push/pull and writes Git-friendly Markdown notes', async () => {
    const workspaceDir = await makeTempDir('forma-sync-');
    const app = createFormaServer({ workspaceDir });

    const ws = createEmptyWorkspace();
    ws.errorNotes['err-1'] = {
      id: 'err-1',
      topic: 'Algorithms',
      question: 'Time complexity of binary search?',
      userAnswer: 'O(n)',
      correctAnswer: 'O(log n)',
      mastered: false,
      createdAt: '2026-12-26T00:00:00Z',
      updatedAt: '2026-12-26T00:00:00Z',
    };

    const pushRes = await app.request('/api/sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ws),
    });
    expect(pushRes.status).toBe(200);

    const pullRes = await app.request('/api/sync/pull');
    const pulled = (await pullRes.json()) as typeof ws;
    expect(pulled.errorNotes['err-1']?.correctAnswer).toBe('O(log n)');

    const exportedMd = await fs.readFile(
      path.join(workspaceDir, 'notes', 'error-notebook.md'),
      'utf-8',
    );
    expect(exportedMd).toContain('Algorithms');
    expect(exportedMd).toContain('O(log n)');
  });

  it('performs bidirectional Obsidian Markdown vault import and export', async () => {
    const workspaceDir = await makeTempDir('forma-ws-vault-');
    const vaultDir = await makeTempDir('forma-obsidian-');

    await fs.writeFile(
      path.join(vaultDir, 'LinearAlgebra.md'),
      '# Eigenvalues\nAv = lambda v describes invariant directions under linear transformation.\n',
      'utf-8',
    );

    const app = createFormaServer({ workspaceDir });

    const statusRes = await app.request('/api/vault/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vaultPath: vaultDir }),
    });
    const statusJson = (await statusRes.json()) as { ok: boolean; markdownCount: number };
    expect(statusJson.ok).toBe(true);
    expect(statusJson.markdownCount).toBe(1);

    const ws = createEmptyWorkspace();
    ws.memories['m1'] = {
      id: 'm1',
      content: 'Prefer visual geometric intuition for math',
      category: 'learning',
      createdAt: '2026-12-26T00:00:00Z',
      updatedAt: '2026-12-26T00:00:00Z',
    };

    const syncRes = await app.request('/api/vault/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workspace: ws,
        vaultPath: vaultDir,
        exportSubfolder: 'Forma',
        importMarkdownToKnowledge: true,
      }),
    });
    expect(syncRes.status).toBe(200);
    const syncJson = (await syncRes.json()) as {
      pulledCount: number;
      merged: { knowledgeDocs: Record<string, { title: string; content: string }> };
    };
    expect(syncJson.pulledCount).toBe(1);
    expect(syncJson.merged.knowledgeDocs['obsidian:LinearAlgebra.md']?.content).toContain(
      'Eigenvalues',
    );

    const exportedMem = await fs.readFile(path.join(vaultDir, 'Forma', '个人记忆.md'), 'utf-8');
    expect(exportedMem).toContain('Prefer visual geometric intuition');
  });

  it('returns detected network interface URLs via /api/network-info for mobile QR pairing', async () => {
    const workspaceDir = await makeTempDir('forma-net-');
    const app = createFormaServer({ workspaceDir, port: 9876 });

    const res = await app.request('/api/network-info');
    expect(res.status).toBe(200);
    const info = (await res.json()) as {
      port: number;
      lanIpv4: string[];
      publicIpv6: string[];
      hasAuthToken: boolean;
    };
    expect(info.port).toBe(9876);
    expect(Array.isArray(info.lanIpv4)).toBe(true);
    expect(Array.isArray(info.publicIpv6)).toBe(true);
    expect(info.hasAuthToken).toBe(false);
  });

  it('rejects non-HTTP protocols on /api/mcp/proxy and /api/plugin/fetch', async () => {
    const workspaceDir = await makeTempDir('forma-proxy-');
    const app = createFormaServer({ workspaceDir });

    const badMcp = await app.request('/api/mcp/proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUrl: 'file:///etc/passwd', payload: {} }),
    });
    expect(badMcp.status).toBe(400);

    const badPlugin = await app.request('/api/plugin/fetch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUrl: 'javascript:alert(1)' }),
    });
    expect(badPlugin.status).toBe(400);
  });
});
