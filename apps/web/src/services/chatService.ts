import {
  buildDynamicContextSummary,
  buildPlainSystemPrompt,
  buildStaticSystemPrompt,
  retrieveKnowledgePassages,
  streamOpenAICompatibleChat,
  type AppSettings,
  type ChatMessage,
  type ComponentPlugin,
  type PluginRegistry,
  type RawApiMessage,
  type StreamChunk,
  type WorkspaceSnapshot,
} from '@forma/core';

export interface RunChatParams {
  settings: AppSettings;
  workspace: WorkspaceSnapshot;
  messages: ChatMessage[];
  pluginRegistry?: PluginRegistry;
  extraTurnMessages?: RawApiMessage[];
  tools?: unknown[];
  signal?: AbortSignal;
}

/**
 * Streams assistant responses either:
 * 1. Directly from the browser to DeepSeek / OpenAI-compatible endpoint (Standalone mode)
 * 2. Through your self-hosted Forma Server over IPv4 / IPv6 / Cloud VPS (Server Proxy mode)
 */
export async function* streamFormaChat(params: RunChatParams): AsyncIterable<StreamChunk> {
  const { settings, workspace, messages, pluginRegistry, extraTurnMessages, tools, signal } = params;

  // Combine code-registered ComponentPlugins + user-enabled sandbox UserComponentPlugins
  const activeUserPlugins = Object.values(workspace.userPlugins ?? {}).filter(
    (p) => !p.deletedAt && p.enabled,
  );
  const userEnabledPlugins: ComponentPlugin[] = activeUserPlugins
    .filter((p) => Boolean(p.widgetType?.trim()) && Boolean(p.promptInstruction?.trim()))
    .map((p) => ({
      id: p.id,
      name: p.name,
      widgetType: p.widgetType,
      promptInstruction: p.promptInstruction,
    }));
  const extraPluginDirectives = activeUserPlugins
    .filter((p) => Boolean(p.systemPromptSnippet?.trim()))
    .map((p) => ({
      name: p.name,
      snippet: p.systemPromptSnippet!,
    }));

  const isPlainMode = settings.chatUiMode === 'plain';
  const systemPrompt = isPlainMode
    ? buildPlainSystemPrompt(extraPluginDirectives)
    : buildStaticSystemPrompt(
        [...(pluginRegistry?.listComponentPlugins() ?? []), ...userEnabledPlugins],
        extraPluginDirectives,
      );

  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
  const knowledgeDocs = Object.values(workspace.knowledgeDocs ?? {});
  const retrievedKnowledge =
    settings.useKnowledgeInChat && lastUserMsg && knowledgeDocs.length > 0
      ? retrieveKnowledgePassages(lastUserMsg.content, knowledgeDocs, 4).map((p) => ({
          docTitle: p.docTitle,
          excerpt: p.excerpt,
        }))
      : undefined;

  const dynamicContext = buildDynamicContextSummary({
    widgetStates: isPlainMode ? {} : workspace.widgetStates,
    errorNotes: isPlainMode ? [] : Object.values(workspace.errorNotes),
    flashcards: isPlainMode ? [] : Object.values(workspace.flashcards),
    memories: Object.values(workspace.memories),
    activePersona: settings.activePersona,
    customInstructions: settings.customInstructions,
    retrievedKnowledge,
  });

  const useServerProxy =
    settings.connectionMode === 'server' &&
    settings.serverSync.useServerForChat &&
    Boolean(settings.serverSync.serverUrl.trim());

  if (!useServerProxy) {
    if (!settings.provider.apiKey.trim() && !settings.provider.baseUrl.includes('localhost')) {
      yield {
        type: 'error',
        error: '请先在「设置」中填入 DeepSeek API Key，或点击首页的「体验 Intelligent UI 离线交互演示」先试用离线组件。',
      };
      return;
    }

    yield* streamOpenAICompatibleChat({
      config: settings.provider,
      systemPrompt,
      dynamicContext,
      messages,
      extraTurnMessages,
      tools,
      signal,
    });
    return;
  }

  // Server Proxy Mode (supports IPv4, IPv6 http://[240e:...]:8787, or HTTPS domain)
  const baseUrl = settings.serverSync.serverUrl.trim().replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(settings.serverSync.authToken.trim()
        ? { Authorization: `Bearer ${settings.serverSync.authToken.trim()}` }
        : {}),
    },
    body: JSON.stringify({
      config: settings.provider,
      systemPrompt,
      dynamicContext,
      messages,
      extraTurnMessages,
      tools,
    }),
    signal,
  });

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => response.statusText);
    yield { type: 'error', error: `服务端对话请求失败 (${response.status}): ${errText}` };
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (dataStr === '[DONE]') {
          yield { type: 'done' };
          return;
        }
        try {
          const json = JSON.parse(dataStr) as {
            choices?: Array<{
              delta?: {
                content?: string | null;
                reasoning_content?: string | null;
                tool_calls?: Array<{
                  index?: number;
                  id?: string;
                  function?: { name?: string; arguments?: string };
                }>;
              };
            }>;
            usage?: {
              prompt_tokens?: number;
              completion_tokens?: number;
              prompt_cache_hit_tokens?: number;
              prompt_cache_miss_tokens?: number;
              prompt_tokens_details?: { cached_tokens?: number };
            };
          };
          const delta = json.choices?.[0]?.delta;
          if (delta?.reasoning_content) yield { type: 'reasoning', text: delta.reasoning_content };
          if (delta?.content) yield { type: 'content', text: delta.content };
          if (Array.isArray(delta?.tool_calls)) {
            for (const tc of delta.tool_calls) {
              yield {
                type: 'tool_call_delta',
                toolCallDelta: {
                  index: tc.index ?? 0,
                  id: tc.id,
                  name: tc.function?.name,
                  argumentsChunk: tc.function?.arguments,
                },
              };
            }
          }
          if (json.usage) {
            const cacheHit =
              json.usage.prompt_cache_hit_tokens ??
              json.usage.prompt_tokens_details?.cached_tokens;
            yield {
              type: 'usage',
              usage: {
                promptTokens: json.usage.prompt_tokens,
                completionTokens: json.usage.completion_tokens,
                cacheHitTokens: cacheHit,
                cacheMissTokens: json.usage.prompt_cache_miss_tokens,
              },
            };
          }
        } catch {
          // ignore keepalive chunks
        }
      }
    }
    yield { type: 'done' };
  } finally {
    reader.releaseLock();
  }
}
