import type { McpToolSnapshot } from '../types.js';

export interface McpRequestOptions {
  /** Optional Bearer token for the MCP server */
  authToken?: string;
  /** Optional Forma Server base URL (when routing via `/api/mcp/proxy` to bypass browser CORS) */
  proxyServerUrl?: string;
  /** Optional Forma Server Bearer token */
  proxyAuthToken?: string;
  /** Optional MCP session id returned from `initialize` */
  sessionId?: string;
  timeoutMs?: number;
}

interface JsonRpcResponse {
  jsonrpc?: string;
  id?: string | number | null;
  result?: Record<string, unknown>;
  error?: { code?: number; message?: string; data?: unknown };
}

/**
 * Parses either a plain JSON-RPC 2.0 body OR a Streamable HTTP `text/event-stream` response.
 */
export function parseMcpResponsePayload(rawText: string, contentType = ''): JsonRpcResponse {
  const trimmed = rawText.trim();
  if (!trimmed) return {};
  if (contentType.includes('text/event-stream') || trimmed.startsWith('event:') || trimmed.startsWith('data:')) {
    const lines = trimmed.split(/\r?\n/);
    let lastParsed: JsonRpcResponse = {};
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      const payload = t.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        lastParsed = JSON.parse(payload) as JsonRpcResponse;
      } catch {
        // skip keepalive lines
      }
    }
    return lastParsed;
  }
  return JSON.parse(trimmed) as JsonRpcResponse;
}

async function sendMcpRpc(
  endpointUrl: string,
  rpcBody: Record<string, unknown>,
  opts: McpRequestOptions = {},
): Promise<{ response: JsonRpcResponse; sessionId?: string }> {
  const url = endpointUrl.trim();
  if (!/^https?:\/\//i.test(url)) {
    throw new Error('MCP 服务地址必须以 http:// 或 https:// 开头');
  }

  const timeoutMs = opts.timeoutMs ?? 15_000;

  if (opts.proxyServerUrl?.trim()) {
    const base = opts.proxyServerUrl.trim().replace(/\/+$/, '');
    const res = await fetch(`${base}/api/mcp/proxy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(opts.proxyAuthToken?.trim()
          ? { Authorization: `Bearer ${opts.proxyAuthToken.trim()}` }
          : {}),
      },
      body: JSON.stringify({
        targetUrl: url,
        authToken: opts.authToken?.trim() || undefined,
        sessionId: opts.sessionId,
        payload: rpcBody,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const text = await res.text();
    if (!res.ok) {
      throw new Error(`MCP 代理请求失败 (HTTP ${res.status}): ${text.slice(0, 200)}`);
    }
    const envelope = JSON.parse(text) as {
      status: number;
      contentType?: string;
      sessionId?: string;
      body: string;
    };
    if (envelope.status < 200 || envelope.status >= 300) {
      throw new Error(`MCP 服务返回 HTTP ${envelope.status}: ${envelope.body.slice(0, 200)}`);
    }
    return {
      response: parseMcpResponsePayload(envelope.body, envelope.contentType),
      sessionId: envelope.sessionId || opts.sessionId,
    };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...(opts.authToken?.trim() ? { Authorization: `Bearer ${opts.authToken.trim()}` } : {}),
      ...(opts.sessionId ? { 'Mcp-Session-Id': opts.sessionId } : {}),
    },
    body: JSON.stringify(rpcBody),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const sessionId = res.headers.get('mcp-session-id') ?? opts.sessionId;
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`MCP 服务返回 HTTP ${res.status}: ${text.slice(0, 200)}`);
  }

  return {
    response: parseMcpResponsePayload(text, res.headers.get('content-type') || ''),
    sessionId,
  };
}

/**
 * Connects to a remote/local MCP Streamable HTTP server, performs `initialize` handshake,
 * and discovers all available tools via `tools/list`.
 */
export async function discoverMcpTools(
  endpointUrl: string,
  opts: McpRequestOptions = {},
): Promise<{ serverInfo?: string; tools: McpToolSnapshot[]; sessionId?: string }> {
  const initRes = await sendMcpRpc(
    endpointUrl,
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'Forma', version: '0.3.0' },
      },
    },
    opts,
  );
  if (initRes.response.error) {
    throw new Error(initRes.response.error.message || 'MCP initialize 失败');
  }

  const sessionOpts = { ...opts, sessionId: initRes.sessionId };

  // Best-effort initialized notification
  await sendMcpRpc(
    endpointUrl,
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    sessionOpts,
  ).catch(() => {});

  const listRes = await sendMcpRpc(
    endpointUrl,
    { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
    sessionOpts,
  );
  if (listRes.response.error) {
    throw new Error(listRes.response.error.message || 'MCP tools/list 失败');
  }

  const rawTools = Array.isArray(listRes.response.result?.tools)
    ? (listRes.response.result?.tools as Array<Record<string, unknown>>)
    : [];

  const tools: McpToolSnapshot[] = rawTools
    .filter((t) => typeof t?.name === 'string' && t.name.trim())
    .map((t) => ({
      name: String(t.name).trim(),
      description: String(t.description ?? '').trim() || `MCP tool ${String(t.name)}`,
      inputSchema:
        t.inputSchema && typeof t.inputSchema === 'object'
          ? (t.inputSchema as Record<string, unknown>)
          : { type: 'object', properties: {} },
    }));

  const infoObj = initRes.response.result?.serverInfo as
    | { name?: string; version?: string }
    | undefined;
  const serverInfo = infoObj?.name
    ? `${infoObj.name}${infoObj.version ? ` v${infoObj.version}` : ''}`
    : undefined;

  return { serverInfo, tools, sessionId: initRes.sessionId };
}

/**
 * Invokes a specific tool on an MCP Streamable HTTP server via `tools/call`.
 */
export async function callMcpTool(
  endpointUrl: string,
  toolName: string,
  args: Record<string, unknown>,
  opts: McpRequestOptions = {},
): Promise<{ ok: boolean; text: string; isError?: boolean }> {
  // Perform lightweight initialize to ensure valid session for stateful MCP servers
  const initRes = await sendMcpRpc(
    endpointUrl,
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'Forma', version: '0.3.0' },
      },
    },
    opts,
  ).catch(() => ({ response: {}, sessionId: opts.sessionId }));

  const callRes = await sendMcpRpc(
    endpointUrl,
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: toolName, arguments: args },
    },
    { ...opts, sessionId: initRes.sessionId },
  );

  if (callRes.response.error) {
    return {
      ok: false,
      isError: true,
      text: callRes.response.error.message || JSON.stringify(callRes.response.error),
    };
  }

  const result = callRes.response.result ?? {};
  const isError = Boolean(result.isError);
  const content = Array.isArray(result.content)
    ? (result.content as Array<{ type?: string; text?: string }>)
    : [];

  const textParts = content
    .map((item) => (item.type === 'text' && typeof item.text === 'string' ? item.text : JSON.stringify(item)))
    .filter(Boolean);

  return {
    ok: !isError,
    isError,
    text: textParts.length > 0 ? textParts.join('\n') : JSON.stringify(result),
  };
}
