import type { ChatMessage, ProviderConfig } from '../types.js';

export interface ModelDescriptor {
  id: string;
  label: string;
  description: string;
  supportsVision: boolean;
  supportsThinking: boolean;
  contextWindow: number;
  maxOutputTokens: number;
}

export interface ToolCallDelta {
  index: number;
  id?: string;
  name?: string;
  argumentsChunk?: string;
}

export interface StreamChunk {
  type: 'reasoning' | 'content' | 'tool_call_delta' | 'usage' | 'done' | 'error';
  text?: string;
  toolCallDelta?: ToolCallDelta;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    cacheHitTokens?: number;
    cacheMissTokens?: number;
  };
  error?: string;
}

export interface RawApiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: unknown;
  reasoning_content?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

export interface StreamChatRequest {
  config: ProviderConfig;
  systemPrompt: string;
  dynamicContext?: string | null;
  messages: ChatMessage[];
  /** Extra turn messages appended during an active agent tool-calling loop */
  extraTurnMessages?: RawApiMessage[];
  tools?: unknown[];
  signal?: AbortSignal;
}

export interface ModelProviderPlugin {
  readonly id: string;
  readonly name: string;
  readonly defaultBaseUrl: string;
  readonly models: ModelDescriptor[];
  streamChat(request: StreamChatRequest): AsyncIterable<StreamChunk>;
}
