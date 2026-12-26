import { BUILTIN_WIDGET_SCHEMAS } from './schema.js';
import type { WidgetType } from '../types.js';

export interface MarkdownSegment {
  kind: 'markdown';
  content: string;
}

export interface WidgetSegment {
  kind: 'widget';
  /** Deterministic widget ID within a message, e.g. `${messageId}:w0` */
  id: string;
  widgetType: WidgetType;
  status: 'streaming' | 'complete' | 'error';
  raw: string;
  data?: unknown;
  title?: string;
  errorMessage?: string;
}

export type ParsedSegment = MarkdownSegment | WidgetSegment;

const FENCE_OPEN_RE = /^```iui:([a-zA-Z0-9_-]+)(?:\s+title="([^"]*)")?\s*$/;
const FENCE_CLOSE_RE = /^```\s*$/;

/**
 * Best-effort JSON repair for partially streamed JSON blocks so Intelligent UI
 * widgets render progressively while tokens are still arriving.
 */
export function repairPartialJson(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '{}';

  let inString = false;
  let escaped = false;
  const stack: string[] = [];
  let out = '';

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    out += ch;

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      stack.push('}');
    } else if (ch === '[') {
      stack.push(']');
    } else if (ch === '}' || ch === ']') {
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
      }
    }
  }

  if (escaped) {
    out = out.slice(0, -1);
  }
  if (inString) {
    out += '"';
  }

  // Strip dangling trailing commas or colons before auto-closing delimiters
  out = out.replace(/,\s*$/, '');
  if (/:\s*$/.test(out)) {
    out += 'null';
  }
  // If an object ended right after a bare key string (e.g. `{"title"`), drop that incomplete key
  out = out.replace(/,\s*"[^"]*"\s*$/, '');
  if (/\{\s*"[^"]*"\s*$/.test(out)) {
    out = out.replace(/"[^"]*"\s*$/, '');
  }

  while (stack.length > 0) {
    out += stack.pop();
  }

  return out;
}

function parseWidgetPayload(
  widgetType: WidgetType,
  raw: string,
  headerTitle: string | undefined,
  isComplete: boolean,
): { data?: unknown; title?: string; errorMessage?: string } {
  if (widgetType === 'sandbox') {
    const title = headerTitle || extractSandboxTitle(raw) || '交互演示画布';
    return {
      data: {
        title,
        html: raw,
      },
      title,
    };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { title: headerTitle };
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(trimmed);
  } catch {
    if (!isComplete) {
      try {
        parsedRaw = JSON.parse(repairPartialJson(trimmed));
      } catch {
        return { title: headerTitle };
      }
    } else {
      // One last repair attempt even on complete blocks (LLMs occasionally leave a trailing comma)
      try {
        parsedRaw = JSON.parse(repairPartialJson(trimmed));
      } catch (err) {
        return {
          title: headerTitle,
          errorMessage: err instanceof Error ? err.message : 'Invalid widget JSON',
        };
      }
    }
  }

  const schema = BUILTIN_WIDGET_SCHEMAS[widgetType as keyof typeof BUILTIN_WIDGET_SCHEMAS];
  if (!schema) {
    const record = parsedRaw as Record<string, unknown>;
    return {
      data: parsedRaw,
      title: headerTitle || (typeof record?.title === 'string' ? record.title : widgetType),
    };
  }

  const result = schema.safeParse(parsedRaw);
  if (result.success) {
    const data = result.data as Record<string, unknown>;
    return {
      data,
      title: headerTitle || (typeof data.title === 'string' ? data.title : undefined),
    };
  }

  // While streaming, partial arrays/items might fail strict validation; degrade gracefully
  if (!isComplete && typeof parsedRaw === 'object' && parsedRaw !== null) {
    const record = parsedRaw as Record<string, unknown>;
    return {
      data: record,
      title: headerTitle || (typeof record.title === 'string' ? record.title : undefined),
    };
  }

  return {
    title: headerTitle,
    errorMessage: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
  };
}

function extractSandboxTitle(html: string): string | undefined {
  const match = html.match(/<title>([^<]+)<\/title>/i);
  return match?.[1]?.trim();
}

/**
 * Splits a streaming or completed assistant markdown string into interleaved
 * Markdown segments and Intelligent UI widget segments.
 */
export function parseIntelligentContent(content: string, messageId = 'msg'): ParsedSegment[] {
  const lines = content.split(/\r?\n/);
  const segments: ParsedSegment[] = [];

  let markdownBuf: string[] = [];
  let inWidget = false;
  let widgetType: WidgetType = 'checklist';
  let widgetTitle: string | undefined;
  let widgetBuf: string[] = [];
  let widgetCounter = 0;

  // Track nested regular markdown code fences inside normal markdown text
  let inRegularCodeFence = false;

  const flushMarkdown = () => {
    const text = markdownBuf.join('\n');
    if (text.trim().length > 0) {
      segments.push({ kind: 'markdown', content: text });
    }
    markdownBuf = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (!inWidget) {
      if (!inRegularCodeFence) {
        const match = line.match(FENCE_OPEN_RE);
        if (match) {
          flushMarkdown();
          inWidget = true;
          widgetType = match[1] as WidgetType;
          widgetTitle = match[2];
          widgetBuf = [];
          continue;
        }
        if (/^```/.test(line)) {
          inRegularCodeFence = true;
        }
      } else if (FENCE_CLOSE_RE.test(line)) {
        inRegularCodeFence = false;
      }

      markdownBuf.push(line);
    } else {
      if (FENCE_CLOSE_RE.test(line)) {
        const raw = widgetBuf.join('\n');
        const id = `${messageId}:w${widgetCounter++}`;
        const parsed = parseWidgetPayload(widgetType, raw, widgetTitle, true);
        segments.push({
          kind: 'widget',
          id,
          widgetType,
          status: parsed.errorMessage ? 'error' : 'complete',
          raw,
          data: parsed.data,
          title: parsed.title,
          errorMessage: parsed.errorMessage,
        });
        inWidget = false;
        widgetBuf = [];
        widgetTitle = undefined;
      } else {
        widgetBuf.push(line);
      }
    }
  }

  if (inWidget) {
    const raw = widgetBuf.join('\n');
    const id = `${messageId}:w${widgetCounter++}`;
    const parsed = parseWidgetPayload(widgetType, raw, widgetTitle, false);
    segments.push({
      kind: 'widget',
      id,
      widgetType,
      status: 'streaming',
      raw,
      data: parsed.data,
      title: parsed.title,
    });
  } else {
    flushMarkdown();
  }

  return segments;
}
