import type { ChatMessage, ProviderConfig } from '../types.js';
import type { ModelDescriptor, ModelProviderPlugin, StreamChatRequest, StreamChunk } from './types.js';

/**
 * Latest DeepSeek V4 / V4.1 Production Models (verified against api-docs.deepseek.com).
 * Note: Legacy `deepseek-chat` and `deepseek-reasoner` were retired in favor of
 * `deepseek-flash` (DeepSeek-V4.1-Flash) and `deepseek-v4-pro` (DeepSeek-V4-Pro).
 */
export const DEEPSEEK_MODELS: ModelDescriptor[] = [
  {
    id: 'deepseek-flash',
    label: 'DeepSeek Flash (V4.1-Flash)',
    description: '日常主力：支持原生图像识别（拍题/截图）、思考/非思考双模式、1M 上下文，性价比极高',
    supportsVision: true,
    supportsThinking: true,
    contextWindow: 1_000_000,
    maxOutputTokens: 384_000,
  },
  {
    id: 'deepseek-v4-pro',
    label: 'DeepSeek V4 Pro',
    description: '旗舰推理与高级代码：适合复杂数理推导与高难度交互沙箱（纯文本输入，1M 上下文）',
    supportsVision: false,
    supportsThinking: true,
    contextWindow: 1_000_000,
    maxOutputTokens: 384_000,
  },
];

export const DEEPSEEK_DEFAULT_BASE_URL = 'https://api.deepseek.com';

/**
 * Returns true for local/LAN model endpoints (Ollama, LM Studio, vLLM, llama.cpp)
 * that commonly run without requiring a Bearer API key.
 */
export function isLocalModelEndpoint(baseUrl?: string): boolean {
  const raw = (baseUrl || '').trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host === 'host.docker.internal' ||
      host.endsWith('.local')
    ) {
      return true;
    }
    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
    if (/^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
    return false;
  } catch {
    return /localhost|127\.0\.0\.1|\[::1\]/i.test(raw);
  }
}

export function modelSupportsVision(modelId: string, providerId: ProviderConfig['providerId']): boolean {
  if (providerId === 'deepseek') {
    const found = DEEPSEEK_MODELS.find((m) => m.id === modelId);
    if (found) return found.supportsVision;
    // Any future flash/vision alias
    return /flash|vision|vl/i.test(modelId);
  }
  // Assume custom OpenAI-compatible models may support vision unless clearly text-only
  return true;
}

export function buildDeepSeekChatPayload(request: StreamChatRequest): Record<string, unknown> {
  const { config, systemPrompt, dynamicContext, messages, extraTurnMessages, tools } = request;
  const isDeepSeek =
    config.providerId === 'deepseek' || config.baseUrl.includes('deepseek.com');
  const allowVision = modelSupportsVision(config.model, config.providerId);
  const hasTools = Array.isArray(tools) && tools.length > 0;

  const apiMessages: Record<string, unknown>[] = [];

  // 1. STATIC system prompt first -> maximizes DeepSeek automatic Context Cache hit rate (~98% off)
  apiMessages.push({
    role: 'system',
    content: systemPrompt,
  });

  // 2. Conversation turns (keep full Base64 images only on the latest 2 image-bearing turns to save bandwidth & tokens)
  const history = messages.filter((m) => m.role === 'user' || m.role === 'assistant');
  const imageTurnIndices: number[] = [];
  for (let i = 0; i < history.length; i++) {
    const m = history[i];
    if (m.role === 'user' && m.attachments && m.attachments.length > 0) {
      imageTurnIndices.push(i);
    }
  }
  const activeImageTurnSet = new Set(imageTurnIndices.slice(-2));

  for (let i = 0; i < history.length; i++) {
    const msg = history[i];
    const isLastUser = msg.role === 'user' && i === history.length - 1;

    // Inject dynamic live context right before the final user message so prefix stays cacheable
    if (isLastUser && dynamicContext) {
      apiMessages.push({
        role: 'system',
        content: dynamicContext,
      });
    }

    if (msg.role === 'user') {
      const textDocBlock =
        msg.textAttachments && msg.textAttachments.length > 0
          ? msg.textAttachments
              .map(
                (doc) =>
                  `\n\n<attached_document name="${doc.name}">\n${doc.textContent}\n</attached_document>`,
              )
              .join('')
          : '';
      const hasImages = Boolean(msg.attachments && msg.attachments.length > 0);
      const keepImagesInline = allowVision && hasImages && activeImageTurnSet.has(i);
      const foldedImageNote =
        hasImages && !keepImagesInline
          ? `\n\n[历史图片附件已折叠：${msg.attachments!.map((a) => a.name).join('、')}]`
          : '';
      const fullText = `${msg.content}${textDocBlock}${foldedImageNote}`;
      if (keepImagesInline) {
        const parts: Record<string, unknown>[] = [];
        if (fullText.trim().length > 0) {
          parts.push({ type: 'text', text: fullText });
        }
        for (const img of msg.attachments!) {
          parts.push({
            type: 'image_url',
            image_url: { url: img.dataUrl },
          });
        }
        apiMessages.push({ role: 'user', content: parts });
      } else {
        apiMessages.push({ role: 'user', content: fullText });
      }
    } else {
      const assistantMsg: Record<string, unknown> = {
        role: 'assistant',
        content: msg.content,
      };
      // DeepSeek V4 API rule: when `tools` are passed in multi-turn requests,
      // prior assistant `reasoning_content` MUST be passed back on DeepSeek endpoints.
      // Avoid sending `reasoning_content` to strict third-party OpenAI-compatible servers that reject unknown fields.
      if (isDeepSeek && hasTools && msg.reasoningContent) {
        assistantMsg.reasoning_content = msg.reasoningContent;
      }
      apiMessages.push(assistantMsg);
    }
  }

  // Append active tool-calling loop turns (assistant tool_calls + reasoning_content + tool results)
  if (extraTurnMessages && extraTurnMessages.length > 0) {
    for (const extra of extraTurnMessages) {
      apiMessages.push(extra as unknown as Record<string, unknown>);
    }
  }

  const payload: Record<string, unknown> = {
    model: config.model || 'deepseek-flash',
    messages: apiMessages,
    stream: true,
    stream_options: { include_usage: true },
  };

  if (hasTools) {
    payload.tools = tools;
  }

  if (isDeepSeek) {
    if (config.thinkingEnabled && config.reasoningEffort !== 'none') {
      // DeepSeek V4/V4.1 API: thinking mode enabled via `thinking` & `reasoning_effort`.
      // Note: temperature / presence_penalty / frequency_penalty are unsupported in thinking mode.
      payload.thinking = { type: 'enabled' };
      payload.reasoning_effort = config.reasoningEffort || 'high';
    } else {
      payload.thinking = { type: 'disabled' };
      payload.temperature = config.temperature;
    }
  } else {
    payload.temperature = config.temperature;
  }

  return payload;
}

export async function* streamOpenAICompatibleChat(
  request: StreamChatRequest,
): AsyncIterable<StreamChunk> {
  const baseUrl = (request.config.baseUrl || DEEPSEEK_DEFAULT_BASE_URL).replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const payload = buildDeepSeekChatPayload(request);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(request.config.apiKey ? { Authorization: `Bearer ${request.config.apiKey}` } : {}),
    },
    body: JSON.stringify(payload),
    signal: request.signal,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    yield {
      type: 'error',
      error: `API Error ${response.status}: ${errText || response.statusText}`,
    };
    return;
  }

  if (!response.body) {
    yield { type: 'error', error: 'Empty response stream from model API' };
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const parseSseLine = (rawLine: string): { done?: boolean; chunks: StreamChunk[] } => {
    const line = rawLine.trim();
    if (!line || !line.startsWith('data:')) return { chunks: [] };
    const dataStr = line.slice(5).trim();
    if (dataStr === '[DONE]') {
      return { done: true, chunks: [{ type: 'done' }] };
    }

    try {
      const json = JSON.parse(dataStr) as {
        error?: string | { message?: string; code?: string | number };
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

      const chunks: StreamChunk[] = [];
      if (json.error) {
        const errMsg =
          typeof json.error === 'string'
            ? json.error
            : json.error.message || JSON.stringify(json.error);
        chunks.push({ type: 'error', error: errMsg });
        return { chunks };
      }

      const delta = json.choices?.[0]?.delta;
      if (delta?.reasoning_content) {
        chunks.push({ type: 'reasoning', text: delta.reasoning_content });
      }
      if (delta?.content) {
        chunks.push({ type: 'content', text: delta.content });
      }
      if (Array.isArray(delta?.tool_calls)) {
        for (const tc of delta.tool_calls) {
          chunks.push({
            type: 'tool_call_delta',
            toolCallDelta: {
              index: tc.index ?? 0,
              id: tc.id,
              name: tc.function?.name,
              argumentsChunk: tc.function?.arguments,
            },
          });
        }
      }
      if (json.usage) {
        const cacheHit =
          json.usage.prompt_cache_hit_tokens ??
          json.usage.prompt_tokens_details?.cached_tokens;
        chunks.push({
          type: 'usage',
          usage: {
            promptTokens: json.usage.prompt_tokens,
            completionTokens: json.usage.completion_tokens,
            cacheHitTokens: cacheHit,
            cacheMissTokens: json.usage.prompt_cache_miss_tokens,
          },
        });
      }
      return { chunks };
    } catch {
      // Ignore malformed keepalive chunks
      return { chunks: [] };
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const parsed = parseSseLine(rawLine);
        for (const chunk of parsed.chunks) {
          yield chunk;
        }
        if (parsed.done) return;
      }
    }

    // Flush any remaining decoded bytes and trailing line without final newline
    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const rawLine of buffer.split(/\r?\n/)) {
        const parsed = parseSseLine(rawLine);
        for (const chunk of parsed.chunks) {
          yield chunk;
        }
        if (parsed.done) return;
      }
    }

    yield { type: 'done' };
  } finally {
    reader.releaseLock();
  }
}

export const deepSeekProviderPlugin: ModelProviderPlugin = {
  id: 'deepseek',
  name: 'DeepSeek (V4 / V4.1)',
  defaultBaseUrl: DEEPSEEK_DEFAULT_BASE_URL,
  models: DEEPSEEK_MODELS,
  streamChat: streamOpenAICompatibleChat,
};
