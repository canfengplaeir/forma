import type {
  PluginDeclarativeTool,
  PluginPaletteCommand,
  PluginPermission,
  PluginSettingField,
  PluginSlashCommand,
  UserComponentPlugin,
} from '../types.js';

export const PLUGIN_PERMISSION_META: Record<
  PluginPermission,
  { label: string; description: string; risk: 'safe' | 'elevated' }
> = {
  'ui:widget': {
    label: '交互沙箱界面',
    description: '在隔离 CSP 沙箱内渲染交互卡片并持久化组件状态',
    risk: 'safe',
  },
  'ai:ask': {
    label: '触发 AI 追问',
    description: '点击插件内按钮可直接向当前对话发送提问',
    risk: 'safe',
  },
  notifications: {
    label: '提示通知',
    description: '在应用内弹出轻提示通知',
    risk: 'safe',
  },
  clipboard: {
    label: '写入剪贴板',
    description: '允许插件将学习内容复制到剪贴板',
    risk: 'safe',
  },
  'workspace:read': {
    label: '读取学习状态',
    description: '读取本地知识库检索片段、待复习闪卡与错题统计',
    risk: 'elevated',
  },
  'workspace:write': {
    label: '写入闪卡/记忆',
    description: '直接向你的 FSRS 闪卡库或长期记忆添加条目',
    risk: 'elevated',
  },
  'network:fetch': {
    label: '外部联网调用',
    description: '通过声明式工具请求外部 HTTP/HTTPS 接口',
    risk: 'elevated',
  },
};

const VALID_PERMISSIONS = new Set<string>(Object.keys(PLUGIN_PERMISSION_META));

export type NormalizedPluginPackage = Omit<
  UserComponentPlugin,
  'enabled' | 'createdAt' | 'updatedAt'
>;

function sanitizeSettingsSchema(raw: unknown): PluginSettingField[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const validTypes = new Set(['string', 'secret', 'number', 'boolean', 'select']);
  const out: PluginSettingField[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Partial<PluginSettingField>;
    const key = String(f.key ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '');
    if (!key || !f.label?.trim()) continue;
    const type = validTypes.has(String(f.type)) ? (f.type as PluginSettingField['type']) : 'string';
    out.push({
      key,
      label: f.label.trim(),
      type,
      description: f.description?.trim() || undefined,
      placeholder: f.placeholder?.trim() || undefined,
      defaultValue: f.defaultValue,
      required: Boolean(f.required),
      options: Array.isArray(f.options)
        ? f.options
            .filter((o) => o && typeof o.label === 'string' && typeof o.value === 'string')
            .map((o) => ({ label: o.label, value: o.value }))
        : undefined,
    });
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeTools(raw: unknown): PluginDeclarativeTool[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: PluginDeclarativeTool[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Partial<PluginDeclarativeTool>;
    const name = String(t.name ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '');
    if (!name || !t.description?.trim()) continue;
    out.push({
      name,
      description: t.description.trim(),
      endpointUrl: t.endpointUrl?.trim() || undefined,
      method: t.method === 'POST' ? 'POST' : 'GET',
      headers: t.headers && typeof t.headers === 'object' ? { ...t.headers } : undefined,
      bodyTemplate: typeof t.bodyTemplate === 'string' ? t.bodyTemplate : undefined,
      responsePath: t.responsePath?.trim() || undefined,
      allowedDomains: Array.isArray(t.allowedDomains)
        ? t.allowedDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean)
        : undefined,
      useServerProxy: Boolean(t.useServerProxy) || undefined,
      parametersSchema:
        t.parametersSchema && typeof t.parametersSchema === 'object'
          ? t.parametersSchema
          : undefined,
    });
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeSlashCommands(raw: unknown): PluginSlashCommand[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: PluginSlashCommand[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Partial<PluginSlashCommand>;
    const cmdRaw = String(s.cmd ?? '').trim();
    if (!cmdRaw || !s.title?.trim()) continue;
    out.push({
      cmd: cmdRaw.startsWith('/') ? cmdRaw : `/${cmdRaw}`,
      title: s.title.trim(),
      desc: s.desc?.trim() || s.title.trim(),
      prefix: s.prefix?.trim() || `${s.title.trim()}：`,
    });
  }
  return out.length > 0 ? out : undefined;
}

function sanitizePaletteCommands(raw: unknown): PluginPaletteCommand[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: PluginPaletteCommand[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Partial<PluginPaletteCommand>;
    if (!c.label?.trim() || !c.prompt?.trim()) continue;
    out.push({
      id: c.id?.trim() || `cmd-${out.length + 1}`,
      label: c.label.trim(),
      hint: c.hint?.trim() || undefined,
      prompt: c.prompt.trim(),
    });
  }
  return out.length > 0 ? out : undefined;
}

/**
 * Validates and normalizes a `.forma-plugin.json` package (supports Manifest v1 & v2).
 * Supports UI widget plugins, headless Agent Tool plugins, workflow/prompt packs, and hybrids.
 */
export function parseFormaPluginJson(rawJson: string): NormalizedPluginPackage {
  const parsed = JSON.parse(rawJson) as Partial<UserComponentPlugin>;
  return normalizePluginObject(parsed);
}

export function normalizePluginObject(
  parsed: Partial<UserComponentPlugin>,
): NormalizedPluginPackage {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('插件 JSON 必须是一个有效对象');
  }
  if (!parsed.name?.trim()) {
    throw new Error('插件 JSON 缺少插件名称 name');
  }

  const rawType = String(parsed.widgetType ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  const hasTemplate = Boolean(parsed.templateHtml?.trim());
  const tools = sanitizeTools(parsed.tools);
  const slashCommands = sanitizeSlashCommands(parsed.slashCommands);
  const paletteCommands = sanitizePaletteCommands(parsed.paletteCommands);
  const systemPromptSnippet = parsed.systemPromptSnippet?.trim() || undefined;
  const hasHeadlessCap = Boolean(
    tools?.length ||
      slashCommands?.length ||
      paletteCommands?.length ||
      systemPromptSnippet ||
      parsed.themePreset,
  );

  // If templateHtml is supplied, widgetType MUST be valid; if widgetType is supplied, templateHtml MUST exist (unless headless)
  if (hasTemplate && !rawType) {
    throw new Error('包含界面模板的插件缺少有效的 widgetType（仅允许小写字母、数字、-_）');
  }
  if (rawType && !hasTemplate && !hasHeadlessCap) {
    throw new Error('UI 组件插件缺少渲染模板 templateHtml');
  }
  if (!rawType && !hasTemplate && !hasHeadlessCap) {
    throw new Error('插件 JSON 缺少有效的 widgetType 或可执行扩展（tools / slashCommands / paletteCommands）');
  }

  const explicitPerms = Array.isArray(parsed.permissions)
    ? (parsed.permissions.filter((p) => VALID_PERMISSIONS.has(String(p))) as PluginPermission[])
    : undefined;

  // Infer sensible defaults for v1 legacy manifests that didn't declare explicit permissions
  const inferredPerms = new Set<PluginPermission>(explicitPerms ?? []);
  if (!explicitPerms) {
    if (hasTemplate) {
      inferredPerms.add('ui:widget');
      inferredPerms.add('ai:ask');
      inferredPerms.add('notifications');
    }
    if (tools?.some((t) => Boolean(t.endpointUrl))) {
      inferredPerms.add('network:fetch');
    }
  }

  const validCats = new Set(['learning', 'assistant', 'tool', 'workflow', 'custom']);
  const category = validCats.has(String(parsed.category))
    ? (parsed.category as UserComponentPlugin['category'])
    : tools?.length && !hasTemplate
      ? 'tool'
      : 'custom';

  const slug = rawType || parsed.id?.trim() || parsed.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');

  return {
    id: parsed.id?.trim() || `plugin-${slug || 'custom'}-${Date.now().toString(36)}`,
    manifestVersion: parsed.manifestVersion === 2 || explicitPerms || parsed.settingsSchema ? 2 : 1,
    name: parsed.name.trim(),
    version: parsed.version?.trim() || '1.0.0',
    author: parsed.author?.trim() || 'Community',
    homepage: parsed.homepage?.trim() || undefined,
    license: parsed.license?.trim() || undefined,
    tags: Array.isArray(parsed.tags)
      ? parsed.tags.map((t) => String(t).trim()).filter(Boolean)
      : undefined,
    category,
    widgetType: rawType,
    description: parsed.description?.trim() || '社区扩展插件',
    promptInstruction:
      parsed.promptInstruction?.trim() ||
      (rawType ? `Emit valid JSON for ${parsed.name.trim()} inside \`\`\`iui:${rawType}` : ''),
    systemPromptSnippet,
    templateHtml: parsed.templateHtml ?? '',
    sampleData: parsed.sampleData,
    permissions: Array.from(inferredPerms),
    settingsSchema: sanitizeSettingsSchema(parsed.settingsSchema),
    slashCommands,
    paletteCommands,
    tools,
    themePreset: parsed.themePreset,
  };
}

/**
 * Parses either a single `.forma-plugin.json` OR a remote community plugin registry index
 * (`{ "plugins": [...] }` or `[...]`).
 */
export function parseFormaPluginRegistryJson(rawJson: string): NormalizedPluginPackage[] {
  const parsed = JSON.parse(rawJson) as unknown;
  if (Array.isArray(parsed)) {
    return parsed.map((item) => normalizePluginObject(item as Partial<UserComponentPlugin>));
  }
  if (
    parsed &&
    typeof parsed === 'object' &&
    'plugins' in parsed &&
    Array.isArray((parsed as { plugins: unknown }).plugins)
  ) {
    return (parsed as { plugins: unknown[] }).plugins.map((item) =>
      normalizePluginObject(item as Partial<UserComponentPlugin>),
    );
  }
  return [normalizePluginObject(parsed as Partial<UserComponentPlugin>)];
}

/**
 * Checks whether a plugin is authorized for a given capability.
 * Legacy v1 plugins without explicit `permissions` retain basic UI/AI/network permissions
 * while requiring explicit v2 opt-in for elevated `workspace:read` / `workspace:write`.
 */
export function hasPluginPermission(
  plugin: Pick<UserComponentPlugin, 'permissions' | 'manifestVersion'>,
  permission: PluginPermission,
): boolean {
  if (Array.isArray(plugin.permissions)) {
    return plugin.permissions.includes(permission);
  }
  return permission === 'ui:widget' || permission === 'ai:ask' || permission === 'notifications';
}

/**
 * Merges schema defaults + synced non-secret workspace settings + device-local secret settings.
 */
export function resolvePluginEffectiveSettings(
  plugin: Pick<UserComponentPlugin, 'settingsSchema'>,
  syncedValues?: Record<string, string | number | boolean>,
  secretValues?: Record<string, string>,
  includeSecrets = true,
): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const field of plugin.settingsSchema ?? []) {
    if (field.defaultValue !== undefined) {
      result[field.key] = field.defaultValue;
    }
    if (field.type === 'secret') {
      if (includeSecrets && secretValues && secretValues[field.key] !== undefined) {
        result[field.key] = secretValues[field.key];
      }
    } else if (syncedValues && syncedValues[field.key] !== undefined) {
      result[field.key] = syncedValues[field.key];
    }
  }
  return result;
}

/**
 * Interpolates `{{settings.key}}` and `{{argName}}` placeholders safely.
 * When `urlEncodeArgs` is true (for URL paths/query strings), argument values are URI-encoded.
 */
export function interpolatePluginTemplate(
  template: string,
  args: Record<string, unknown>,
  settings: Record<string, string | number | boolean>,
  urlEncodeArgs = false,
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, expr: string) => {
    let rawVal: unknown;
    if (expr.startsWith('settings.')) {
      rawVal = settings[expr.slice('settings.'.length)];
    } else {
      rawVal = args[expr];
    }
    if (rawVal === undefined || rawVal === null) return '';
    const str = typeof rawVal === 'string' ? rawVal : JSON.stringify(rawVal);
    return urlEncodeArgs ? encodeURIComponent(str) : str;
  });
}

/**
 * Extracts a nested JSON value by dot-separated path (supports array indices like `0.meanings.0`).
 */
export function extractJsonByPath(value: unknown, dotPath?: string): unknown {
  if (!dotPath?.trim()) return value;
  const parts = dotPath
    .trim()
    .split('.')
    .filter(Boolean);
  let cur: unknown = value;
  for (const part of parts) {
    if (cur === null || cur === undefined) return undefined;
    if (Array.isArray(cur)) {
      const idx = Number(part);
      cur = Number.isInteger(idx) ? cur[idx] : undefined;
    } else if (typeof cur === 'object') {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

/**
 * Validates that a declarative tool endpoint uses http/https and satisfies optional allowedDomains.
 */
export function isUrlAllowedForPlugin(
  urlStr: string,
  allowedDomains?: string[],
): { ok: boolean; error?: string } {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return { ok: false, error: '无效的 URL 格式' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: '仅允许 http:// 或 https:// 协议' };
  }
  if (allowedDomains && allowedDomains.length > 0) {
    const host = parsed.hostname.toLowerCase();
    const matched = allowedDomains.some((domain) => {
      const clean = domain.trim().toLowerCase().replace(/^\*\./, '');
      return host === clean || host.endsWith(`.${clean}`);
    });
    if (!matched) {
      return {
        ok: false,
        error: `域名 ${host} 不在插件声明的白名单（${allowedDomains.join(', ')}）中`,
      };
    }
  }
  return { ok: true };
}
