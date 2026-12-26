import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createFormaServer } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

const PORT = Number(process.env.FORMA_PORT || process.env.PORT || 8787);
// Bind to `::` by default for dual-stack IPv6 + IPv4 support (works on Cloud VPS and Home PC IPv6!)
const HOST = process.env.FORMA_HOST || '::';
const WORKSPACE_DIR = process.env.FORMA_DATA_DIR || path.join(repoRoot, 'data', 'workspace');
const STATIC_WEB_DIR = path.join(repoRoot, 'apps', 'web', 'dist');
const AUTH_TOKEN = process.env.FORMA_AUTH_TOKEN?.trim() || undefined;
const DEFAULT_API_KEY = process.env.DEEPSEEK_API_KEY?.trim() || undefined;

const app = createFormaServer({
  workspaceDir: WORKSPACE_DIR,
  staticWebDir: STATIC_WEB_DIR,
  authToken: AUTH_TOKEN,
  defaultApiKey: DEFAULT_API_KEY,
  port: PORT,
});

function collectNetworkUrls(port: number) {
  const ipv4: string[] = [];
  const ipv6Global: string[] = [];
  const nets = os.networkInterfaces();

  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      if (net.internal) continue;
      if (net.family === 'IPv4') {
        ipv4.push(`http://${net.address}:${port}`);
      } else if (net.family === 'IPv6' && !net.address.startsWith('fe80:')) {
        ipv6Global.push(`http://[${net.address}]:${port}`);
      }
    }
  }
  return { ipv4, ipv6Global };
}

serve(
  {
    fetch: app.fetch,
    port: PORT,
    hostname: HOST,
  },
  (info) => {
    const { ipv4, ipv6Global } = collectNetworkUrls(info.port);
    console.log(`\n✨ Forma Server running on [${HOST}]:${info.port}`);
    console.log(`   Local:   http://localhost:${info.port}`);
    if (ipv4.length > 0) {
      console.log(`   LAN v4:  ${ipv4[0]}`);
    }
    if (ipv6Global.length > 0) {
      console.log(`   IPv6:    ${ipv6Global[0]}`);
    } else {
      console.log(`   IPv6:    Dual-stack bound (::) — no public IPv6 detected on current interface`);
    }
    console.log(`   Data:    ${WORKSPACE_DIR}`);
    console.log(`   Auth:    ${AUTH_TOKEN ? 'Bearer Token ENABLED' : 'Open (set FORMA_AUTH_TOKEN before exposing publicly!)'}\n`);
  },
);
