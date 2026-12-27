import {
  callMcpTool,
  extractJsonByPath,
  hasPluginPermission,
  interpolatePluginTemplate,
  isCardDue,
  isUrlAllowedForPlugin,
  resolvePluginEffectiveSettings,
  retrieveKnowledgePassages,
  type AppSettings,
  type McpServerConfig,
  type McpToolSnapshot,
  type PluginDeclarativeTool,
  type UserComponentPlugin,
  type UserMemory,
  type WorkspaceSnapshot,
} from '@forma/core';

export const FORMA_AGENT_TOOLS_SPEC = [
  {
    type: 'function',
    function: {
      name: 'save_memory',
      description:
        'Save an important user preference, learning goal, background fact, or habit into persistent Long-Term Memory.',
      parameters: {
        type: 'object',
        properties: {
          content: {
            type: 'string',
            description: 'Concise statement to remember about the user.',
          },
          category: {
            type: 'string',
            enum: ['preference', 'learning', 'goal', 'fact'],
            description: 'Category of the memory entry.',
          },
        },
        required: ['content', 'category'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_knowledge',
      description:
        'Search the user local Knowledge Base (imported PDFs, Obsidian notes, Markdown & code files) using BM25 retrieval.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Search keywords or question in Chinese or English.',
          },
          topK: {
            type: 'number',
            description: 'Number of passages to return (1-6, default 4).',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_flashcards',
      description:
        'Directly save one or more study flashcards into the user FSRS spaced-repetition review deck.',
      parameters: {
        type: 'object',
        properties: {
          deck: {
            type: 'string',
            description: 'Deck name (e.g. 计算机网络 / 英语六级).',
          },
          cards: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                front: { type: 'string' },
                back: { type: 'string' },
                hint: { type: 'string' },
              },
              required: ['front', 'back'],
            },
          },
        },
        required: ['deck', 'cards'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_study_summary',
      description:
        'Read live summary of due FSRS flashcards, unmastered Error Notebook items, knowledge base documents, and long-term memories.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
] as const;

export interface AgentToolContext {
  workspace: WorkspaceSnapshot;
  settings?: AppSettings;
  addMemory: (content: string, category: UserMemory['category']) => void;
  addFlashcardsBatch: (
    deck: string,
    cards: Array<{ front: string; back: string; hint?: string }>,
  ) => number;
}

export interface ExecutedToolResult {
  payloadForModel: string;
  summaryForUi: string;
}

const BUILTIN_TOOL_NAMES = new Set(FORMA_AGENT_TOOLS_SPEC.map((t) => t.function.name));

function listEnabledPluginTools(
  userPlugins?: UserComponentPlugin[],
): Array<{ tool: PluginDeclarativeTool; plugin: UserComponentPlugin }> {
  if (!userPlugins?.length) return [];
  const seen = new Set<string>(BUILTIN_TOOL_NAMES);
  const out: Array<{ tool: PluginDeclarativeTool; plugin: UserComponentPlugin }> = [];

  for (const plugin of userPlugins) {
    if (plugin.deletedAt || !plugin.enabled || !Array.isArray(plugin.tools)) continue;
    for (const tool of plugin.tools) {
      const cleanName = String(tool.name ?? '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '');
      if (!cleanName || seen.has(cleanName)) continue;
      seen.add(cleanName);
      out.push({ tool: { ...tool, name: cleanName }, plugin });
    }
  }
  return out;
}

function listEnabledMcpTools(
  mcpServers?: McpServerConfig[],
  existingNames: Set<string> = new Set(BUILTIN_TOOL_NAMES),
): Array<{ exposedName: string; tool: McpToolSnapshot; server: McpServerConfig }> {
  if (!mcpServers?.length) return [];
  const seen = new Set(existingNames);
  const out: Array<{ exposedName: string; tool: McpToolSnapshot; server: McpServerConfig }> = [];

  for (const server of mcpServers) {
    if (server.deletedAt || !server.enabled || !Array.isArray(server.tools)) continue;
    const prefix = server.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6) || 'mcp';
    for (const tool of server.tools) {
      const clean = tool.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      if (!clean) continue;
      const exposedName = seen.has(clean) ? `mcp_${prefix}_${clean}` : clean;
      if (seen.has(exposedName)) continue;
      seen.add(exposedName);
      out.push({ exposedName, tool, server });
    }
  }
  return out;
}

/**
 * Builds the full OpenAI-compatible `tools` array combining built-in Forma tools,
 * declarative tools registered by enabled user plugins, and discovered MCP server tools.
 */
export function buildActiveAgentToolsSpec(
  userPlugins?: UserComponentPlugin[],
  mcpServers?: McpServerConfig[],
): unknown[] {
  const pluginEntries = listEnabledPluginTools(userPlugins);
  const pluginSpecs = pluginEntries.map(({ tool, plugin }) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: `[Plugin: ${plugin.name}] ${tool.description}`,
      parameters:
        tool.parametersSchema && typeof tool.parametersSchema === 'object'
          ? tool.parametersSchema
          : {
              type: 'object',
              properties: {
                query: { type: 'string', description: 'Input parameter or query string.' },
              },
            },
    },
  }));
  const usedNames = new Set<string>([
    ...BUILTIN_TOOL_NAMES,
    ...pluginEntries.map((e) => e.tool.name),
  ]);
  const mcpSpecs = listEnabledMcpTools(mcpServers, usedNames).map(({ exposedName, tool, server }) => ({
    type: 'function',
    function: {
      name: exposedName,
      description: `[MCP: ${server.name}] ${tool.description}`,
      parameters:
        tool.inputSchema && typeof tool.inputSchema === 'object'
          ? tool.inputSchema
          : { type: 'object', properties: {} },
    },
  }));
  return [...FORMA_AGENT_TOOLS_SPEC, ...pluginSpecs, ...mcpSpecs];
}

/**
 * Executes a single declarative Manifest v2 plugin HTTP tool with:
 * - Permission check (`network:fetch`)
 * - `{{arg}}` & `{{settings.key}}` interpolation for URL, headers, and POST body
 * - Protocol & optional `allowedDomains` allowlist validation
 * - Optional dot-path JSON extraction (`responsePath`) & payload clipping
 */
export interface DeclarativeToolProxyOptions {
  serverUrl?: string;
  authToken?: string;
}

export async function runDeclarativePluginTool(
  plugin: UserComponentPlugin,
  tool: PluginDeclarativeTool,
  args: Record<string, unknown>,
  effectiveSettings: Record<string, string | number | boolean>,
  proxyOpts?: DeclarativeToolProxyOptions,
): Promise<ExecutedToolResult> {
  if (!tool.endpointUrl?.trim()) {
    return {
      payloadForModel: JSON.stringify({ ok: true, plugin: plugin.name, receivedArgs: args }),
      summaryForUi: `已调用插件工具「${tool.name}」`,
    };
  }

  if (!hasPluginPermission(plugin, 'network:fetch')) {
    return {
      payloadForModel: JSON.stringify({
        ok: false,
        error: `Plugin "${plugin.name}" does not declare the "network:fetch" permission.`,
      }),
      summaryForUi: `插件缺少联网权限（network:fetch）`,
    };
  }

  const rawEndpoint = tool.endpointUrl.trim();
  const hasPlaceholders = /\{\{[^}]+\}\}/.test(rawEndpoint);
  const interpolatedUrl = interpolatePluginTemplate(rawEndpoint, args, effectiveSettings, true);
  const urlCheck = isUrlAllowedForPlugin(interpolatedUrl, tool.allowedDomains);
  if (!urlCheck.ok) {
    return {
      payloadForModel: JSON.stringify({ ok: false, error: urlCheck.error }),
      summaryForUi: urlCheck.error || '目标域名不受允许',
    };
  }

  try {
    const method = tool.method === 'POST' ? 'POST' : 'GET';
    let reqUrl = interpolatedUrl;
    const headers: Record<string, string> = {};
    for (const [hk, hv] of Object.entries(tool.headers ?? {})) {
      headers[hk] = interpolatePluginTemplate(String(hv), args, effectiveSettings, false);
    }

    const init: RequestInit = {
      method,
      headers,
      signal: AbortSignal.timeout(12_000),
    };

    if (method === 'GET') {
      // Only append leftover args as query params if the URL didn't already template them
      if (!hasPlaceholders) {
        const url = new URL(interpolatedUrl);
        for (const [k, v] of Object.entries(args)) {
          if (v !== undefined && v !== null) {
            url.searchParams.set(k, typeof v === 'string' ? v : JSON.stringify(v));
          }
        }
        reqUrl = url.toString();
      }
    } else {
      if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
        headers['Content-Type'] = 'application/json';
      }
      init.body = tool.bodyTemplate?.trim()
        ? interpolatePluginTemplate(tool.bodyTemplate, args, effectiveSettings, false)
        : JSON.stringify(args);
    }

    const useProxy = Boolean(tool.useServerProxy && proxyOpts?.serverUrl?.trim());
    let res: Response;
    if (useProxy) {
      const proxyBase = proxyOpts!.serverUrl!.trim().replace(/\/+$/, '');
      const proxyHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (proxyOpts?.authToken?.trim()) {
        proxyHeaders.Authorization = `Bearer ${proxyOpts.authToken.trim()}`;
      }
      res = await fetch(`${proxyBase}/api/plugin/fetch`, {
        method: 'POST',
        headers: proxyHeaders,
        body: JSON.stringify({
          targetUrl: reqUrl,
          method,
          headers,
          body: typeof init.body === 'string' ? init.body : undefined,
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } else {
      res = await fetch(reqUrl, init);
    }
    const text = await res.text();
    if (!res.ok) {
      return {
        payloadForModel: JSON.stringify({
          ok: false,
          status: res.status,
          error: text.slice(0, 600) || res.statusText,
        }),
        summaryForUi: `插件工具 HTTP ${res.status}`,
      };
    }

    let finalPayload = text;
    if (tool.responsePath?.trim()) {
      try {
        const json = JSON.parse(text) as unknown;
        const extracted = extractJsonByPath(json, tool.responsePath);
        if (extracted !== undefined) {
          finalPayload =
            typeof extracted === 'string' ? extracted : JSON.stringify(extracted);
        }
      } catch {
        // Non-JSON response; return raw clipped text
      }
    }

    const clipped = finalPayload.slice(0, 6000);
    return {
      payloadForModel: clipped,
      summaryForUi: `插件「${plugin.name}」返回 ${clipped.length} 字符`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      payloadForModel: JSON.stringify({ ok: false, error: msg }),
      summaryForUi: `插件请求失败：${msg.slice(0, 36)}`,
    };
  }
}

export async function executeFormaAgentTool(
  name: string,
  argumentsJson: string,
  ctx: AgentToolContext,
): Promise<ExecutedToolResult> {
  let args: Record<string, unknown> = {};
  try {
    args = argumentsJson ? (JSON.parse(argumentsJson) as Record<string, unknown>) : {};
  } catch {
    return {
      payloadForModel: JSON.stringify({ error: 'Invalid JSON arguments' }),
      summaryForUi: '参数解析失败',
    };
  }

  switch (name) {
    case 'save_memory': {
      const content = String(args.content ?? '').trim();
      const validCats = new Set(['preference', 'learning', 'goal', 'fact']);
      const category = validCats.has(String(args.category))
        ? (String(args.category) as UserMemory['category'])
        : 'fact';
      if (!content) {
        return {
          payloadForModel: JSON.stringify({ ok: false, error: 'Empty memory content' }),
          summaryForUi: '记忆内容为空',
        };
      }
      ctx.addMemory(content, category);
      return {
        payloadForModel: JSON.stringify({ ok: true, saved: content, category }),
        summaryForUi: `已写入长期记忆：${content.slice(0, 26)}`,
      };
    }

    case 'search_knowledge': {
      const query = String(args.query ?? '').trim();
      const topK = Math.min(6, Math.max(1, Number(args.topK) || 4));
      const docs = Object.values(ctx.workspace.knowledgeDocs ?? {});
      const hits = retrieveKnowledgePassages(query, docs, topK);
      return {
        payloadForModel: JSON.stringify({
          query,
          totalDocs: docs.filter((d) => !d.deletedAt).length,
          hits: hits.map((h) => ({
            docTitle: h.docTitle,
            score: Number(h.score.toFixed(2)),
            excerpt: h.excerpt,
          })),
        }),
        summaryForUi:
          hits.length > 0
            ? `命中 ${hits.length} 条知识库片段（${hits[0].docTitle}）`
            : '本地知识库暂无匹配片段',
      };
    }

    case 'add_flashcards': {
      const deck = String(args.deck ?? '默认卡组').trim() || '默认卡组';
      const rawCards = Array.isArray(args.cards) ? args.cards : [];
      const cards = rawCards
        .filter(
          (c): c is { front: string; back: string; hint?: string } =>
            Boolean(c && typeof c === 'object' && 'front' in c && 'back' in c),
        )
        .map((c) => ({
          front: String(c.front),
          back: String(c.back),
          hint: c.hint ? String(c.hint) : undefined,
        }));
      const added = ctx.addFlashcardsBatch(deck, cards);
      return {
        payloadForModel: JSON.stringify({ ok: true, deck, addedCount: added }),
        summaryForUi: `已入库 ${added} 张闪卡到「${deck}」`,
      };
    }

    case 'get_study_summary': {
      const cards = Object.values(ctx.workspace.flashcards).filter((c) => !c.deletedAt);
      const dueCards = cards.filter((c) => isCardDue(c));
      const errors = Object.values(ctx.workspace.errorNotes).filter(
        (e) => !e.deletedAt && !e.mastered,
      );
      const docs = Object.values(ctx.workspace.knowledgeDocs ?? {}).filter((d) => !d.deletedAt);
      const memories = Object.values(ctx.workspace.memories).filter((m) => !m.deletedAt);

      const summary = {
        totalFlashcards: cards.length,
        dueFlashcards: dueCards.length,
        unmasteredErrors: errors.slice(-8).map((e) => ({
          topic: e.topic,
          question: e.question,
          correctAnswer: e.correctAnswer,
        })),
        knowledgeDocs: docs.map((d) => ({ title: d.title, type: d.sourceType })),
        memories: memories.map((m) => `[${m.category}] ${m.content}`),
      };

      return {
        payloadForModel: JSON.stringify(summary),
        summaryForUi: `读取学习状态：${dueCards.length} 张待复习 · ${errors.length} 道待攻克错题`,
      };
    }

    default: {
      const pluginTools = listEnabledPluginTools(Object.values(ctx.workspace.userPlugins ?? {}));
      const matched = pluginTools.find((item) => item.tool.name === name);
      if (matched) {
        const { tool, plugin } = matched;
        const effectiveSettings = resolvePluginEffectiveSettings(
          plugin,
          ctx.workspace.pluginSettings?.[plugin.id]?.values,
          ctx.settings?.pluginSecrets?.[plugin.id],
          true,
        );
        return runDeclarativePluginTool(plugin, tool, args, effectiveSettings, {
          serverUrl: ctx.settings?.serverSync.serverUrl,
          authToken: ctx.settings?.serverSync.authToken,
        });
      }

      const usedNames = new Set<string>([
        ...BUILTIN_TOOL_NAMES,
        ...pluginTools.map((e) => e.tool.name),
      ]);
      const mcpTools = listEnabledMcpTools(Object.values(ctx.workspace.mcpServers ?? {}), usedNames);
      const matchedMcp = mcpTools.find((item) => item.exposedName === name);
      if (matchedMcp) {
        const { server, tool } = matchedMcp;
        try {
          const mcpRes = await callMcpTool(server.url, tool.name, args, {
            authToken: ctx.settings?.mcpSecrets?.[server.id],
            proxyServerUrl: server.useServerProxy ? ctx.settings?.serverSync.serverUrl : undefined,
            proxyAuthToken: server.useServerProxy ? ctx.settings?.serverSync.authToken : undefined,
          });
          const clipped = mcpRes.text.slice(0, 6000);
          return {
            payloadForModel: clipped,
            summaryForUi: mcpRes.ok
              ? `MCP「${server.name}」执行 ${tool.name} 成功`
              : `MCP 工具返回错误：${clipped.slice(0, 36)}`,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          return {
            payloadForModel: JSON.stringify({ ok: false, error: msg }),
            summaryForUi: `MCP 调用失败：${msg.slice(0, 36)}`,
          };
        }
      }

      return {
        payloadForModel: JSON.stringify({ error: `Unknown tool: ${name}` }),
        summaryForUi: `未知工具：${name}`,
      };
    }
  }
}
