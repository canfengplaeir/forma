import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Code2,
  Download,
  Eye,
  Globe,
  KeyRound,
  Pencil,
  Play,
  Plug,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Settings2,
  Share2,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  BUILTIN_WIDGET_SCHEMAS,
  discoverMcpTools,
  parseFormaPluginJson,
  parseFormaPluginRegistryJson,
  PLUGIN_MARKETPLACE_TEMPLATES,
  PLUGIN_PERMISSION_META,
  resolvePluginEffectiveSettings,
  type AppSettings,
  type McpServerConfig,
  type NormalizedPluginPackage,
  type PluginRegistry,
  type PluginSettingsRecord,
  type UserComponentPlugin,
} from '@forma/core';
import { WidgetBlockRenderer, type PluginBridgeHost } from '@forma/ui-engine';
import { runDeclarativePluginTool } from '../services/agentTools.js';

interface PluginCenterProps {
  settings: AppSettings;
  pluginRegistry: PluginRegistry;
  userPlugins: UserComponentPlugin[];
  pluginSettings: Record<string, PluginSettingsRecord>;
  mcpServers: McpServerConfig[];
  pluginBridge?: PluginBridgeHost;
  isDark?: boolean;
  onUpsertUserPlugin: (plugin: Omit<UserComponentPlugin, 'createdAt' | 'updatedAt'>) => void;
  onToggleUserPlugin: (id: string) => void;
  onDeleteUserPlugin: (id: string) => void;
  onUpdatePluginSetting: (
    pluginId: string,
    key: string,
    value: string | number | boolean,
  ) => void;
  onUpdatePluginSecret: (pluginId: string, key: string, value: string) => void;
  onUpsertMcpServer: (server: Omit<McpServerConfig, 'createdAt' | 'updatedAt'>) => void;
  onToggleMcpServer: (id: string) => void;
  onDeleteMcpServer: (id: string) => void;
  onUpdateMcpSecret: (serverId: string, token: string) => void;
}

type PluginTab = 'marketplace' | 'installed' | 'mcp' | 'studio';

const STUDIO_STARTERS: Record<'ui' | 'tool' | 'hybrid' | 'theme', NormalizedPluginPackage> = {
  ui: {
    id: 'custom-note-card',
    manifestVersion: 2,
    name: '自定义交互学习卡',
    version: '1.0.0',
    author: 'Forma Developer',
    category: 'learning',
    widgetType: 'my-card',
    description: '带状态持久化与 AI 追问的轻量级交互组件模板。',
    permissions: ['ui:widget', 'ai:ask', 'notifications'],
    slashCommands: [
      {
        cmd: '/mycard',
        title: '自定义学习卡',
        desc: '生成自定义交互卡片',
        prefix: '请用自定义学习卡（iui:my-card）整理：',
      },
    ],
    promptInstruction:
      'Emit JSON inside ```iui:my-card:\n{ "title": "卡片标题", "points": ["要点 1", "要点 2"] }',
    sampleData: { title: '示例自定义卡片', points: ['支持 window.forma.saveState 跨端同步', '支持 window.forma.ask 向 AI 追问'] },
    templateHtml: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { padding: 14px; font-size: 13px; }
  .item { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 9px 12px; margin-bottom: 8px; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); }
  button { border: 1px solid var(--border); background: var(--bg); color: var(--fg); border-radius: 8px; padding: 4px 10px; font-size: 11px; cursor: pointer; }
  button:hover { border-color: var(--accent); color: var(--accent); }
</style></head><body>
  <div id="root"></div>
  <script>
    const d = window.__FORMA_DATA__ || {};
    const root = document.getElementById('root');
    (d.points || []).forEach((pt) => {
      const row = document.createElement('div');
      row.className = 'item';
      row.innerHTML = '<span>' + pt + '</span><button>追问 ↗</button>';
      row.querySelector('button').onclick = () => window.forma.ask('请深入展开讲讲：' + pt);
      root.appendChild(row);
    });
  </script>
</body></html>`,
  },
  tool: {
    id: 'custom-http-tool',
    manifestVersion: 2,
    name: '自定义外部 API 工具插件',
    version: '1.0.0',
    author: 'Forma Developer',
    category: 'tool',
    widgetType: '',
    description: '无界面纯 Agent 工具插件：让 AI 自主调用任意外部 REST API（支持自定义密钥与域名白名单）。',
    permissions: ['network:fetch'],
    settingsSchema: [
      {
        key: 'apiToken',
        label: 'API Token（可选，仅存本机）',
        type: 'secret',
        placeholder: 'sk-...',
      },
    ],
    systemPromptSnippet: 'When the user asks to query custom API data, call `query_custom_api`.',
    tools: [
      {
        name: 'query_custom_api',
        description: 'Fetch JSON data from a configured external REST API endpoint.',
        endpointUrl: 'https://httpbin.org/get?q={{query}}',
        method: 'GET',
        allowedDomains: ['httpbin.org'],
        parametersSchema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Search keyword' },
          },
          required: ['query'],
        },
      },
    ],
    promptInstruction: '',
    templateHtml: '',
  },
  hybrid: {
    id: 'custom-hybrid-plugin',
    manifestVersion: 2,
    name: '全栈混合插件（工具 + UI + 配置）',
    version: '1.0.0',
    author: 'Forma Developer',
    category: 'tool',
    widgetType: 'github-repo',
    description: '查询 GitHub 开源仓库实时星标与简介，并用定制卡片渲染展示。',
    permissions: ['ui:widget', 'network:fetch', 'ai:ask'],
    slashCommands: [
      {
        cmd: '/gh',
        title: '查询 GitHub 仓库',
        desc: '调用 GitHub API 获取仓库实时信息并卡片展示',
        prefix: '请先调用 fetch_github_repo 获取以下仓库信息，再用 iui:github-repo 卡片展示：',
      },
    ],
    tools: [
      {
        name: 'fetch_github_repo',
        description: 'Fetch repository metadata (stars, language, description) from GitHub public API.',
        endpointUrl: 'https://api.github.com/repos/{{owner}}/{{repo}}',
        method: 'GET',
        allowedDomains: ['api.github.com'],
        parametersSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string', description: 'Repository owner' },
            repo: { type: 'string', description: 'Repository name' },
          },
          required: ['owner', 'repo'],
        },
      },
    ],
    promptInstruction:
      'Emit GitHub Repo JSON inside ```iui:github-repo:\n{ "fullName": "owner/repo", "description": "简介", "stars": 1200, "language": "TypeScript" }',
    sampleData: {
      fullName: 'canfengplaeir/forma',
      description: 'Cross-platform Intelligent UI personal assistant & learning studio',
      stars: 128,
      language: 'TypeScript / Rust',
    },
    templateHtml: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { padding: 14px; font-size: 13px; }
  .box { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 14px; }
  .name { font-family: monospace; font-size: 15px; font-weight: 700; color: var(--accent); }
  .desc { margin-top: 6px; color: var(--muted); line-height: 1.5; }
  .meta { margin-top: 10px; display: flex; gap: 10px; font-family: monospace; font-size: 12px; }
</style></head><body>
  <div class="box">
    <div class="name" id="name"></div>
    <div class="desc" id="desc"></div>
    <div class="meta"><span id="stars"></span><span id="lang"></span></div>
  </div>
  <script>
    const d = window.__FORMA_DATA__ || {};
    document.getElementById('name').textContent = d.fullName || 'repo';
    document.getElementById('desc').textContent = d.description || '';
    document.getElementById('stars').textContent = '★ ' + (d.stars ?? 0);
    document.getElementById('lang').textContent = '· ' + (d.language || '');
  </script>
</body></html>`,
  },
  theme: {
    id: 'custom-rose-theme',
    manifestVersion: 2,
    name: '绯樱暮色工作室主题（Theme Plugin）',
    version: '1.0.0',
    author: 'Forma Developer',
    category: 'custom',
    widgetType: '',
    description: '纯主题插件示例：安装启用后会在「外观与备份」及 Ctrl+K 命令面板自动新增一套专属昼夜配色。',
    permissions: [],
    promptInstruction: '',
    templateHtml: '',
    themePreset: {
      name: 'Sakura 绯樱暮色',
      tagline: '轻盈樱粉高光与暖灰纸感',
      swatches: ['#fdf7f8', '#e11d48', '#141115'],
      light: {
        bg: '#fdf7f8',
        sidebar: '#f7ecee',
        surface: '#ffffff',
        accent: '#e11d48',
        glowA: 'rgba(225, 29, 72, 0.065)',
        glowB: 'rgba(244, 114, 182, 0.05)',
      },
      dark: {
        bg: '#110d10',
        sidebar: '#171115',
        surface: '#1f171d',
        accent: '#fb7185',
        glowA: 'rgba(251, 113, 133, 0.09)',
        glowB: 'rgba(192, 132, 252, 0.06)',
      },
    },
  },
};

function getDefaultSampleArgs(toolName: string): string {
  if (toolName === 'lookup_english_dict') return '{"word": "serendipity"}';
  if (toolName === 'search_wikipedia') return '{"query": "Transformer"}';
  return '{"query": "forma"}';
}

export const PluginCenter: React.FC<PluginCenterProps> = ({
  settings,
  pluginRegistry,
  userPlugins,
  pluginSettings,
  mcpServers,
  pluginBridge,
  isDark = false,
  onUpsertUserPlugin,
  onToggleUserPlugin,
  onDeleteUserPlugin,
  onUpdatePluginSetting,
  onUpdatePluginSecret,
  onUpsertMcpServer,
  onToggleMcpServer,
  onDeleteMcpServer,
  onUpdateMcpSecret,
}) => {
  const [subTab, setSubTab] = useState<PluginTab>('marketplace');
  const [mcpName, setMcpName] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpToken, setMcpToken] = useState('');
  const [mcpUseProxy, setMcpUseProxy] = useState(Boolean(settings.serverSync.serverUrl.trim()));
  const [mcpBusyId, setMcpBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | 'learning' | 'assistant' | 'tool'>('all');
  const [expandedPluginId, setExpandedPluginId] = useState<string | null>(null);
  const [pluginMsg, setPluginMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Remote URL / Registry importer
  const [importUrl, setImportUrl] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [remoteRegistryList, setRemoteRegistryList] = useState<NormalizedPluginPackage[] | null>(
    null,
  );

  // Live Tool Tester state
  const [toolTestArgs, setToolTestArgs] = useState<Record<string, string>>({});
  const [toolTestResult, setToolTestResult] = useState<
    Record<string, { busy: boolean; summary?: string; output?: string }>
  >({});

  // Manifest v2 JSON Developer Studio
  const [studioJson, setStudioJson] = useState(() =>
    JSON.stringify(STUDIO_STARTERS.ui, null, 2),
  );
  const [editingId, setEditingId] = useState<string | null>(null);

  // Live Preview Modal
  const [previewPlugin, setPreviewPlugin] = useState<{
    plugin: Omit<UserComponentPlugin, 'createdAt' | 'updatedAt'>;
    sampleData: unknown;
  } | null>(null);

  useEffect(() => {
    if (!previewPlugin) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewPlugin(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewPlugin]);

  const installedActive = useMemo(
    () => userPlugins.filter((p) => !p.deletedAt),
    [userPlugins],
  );

  const activeMcpServers = useMemo(
    () => mcpServers.filter((s) => !s.deletedAt),
    [mcpServers],
  );

  const handleConnectMcpServer = async (server: McpServerConfig, explicitToken?: string) => {
    setMcpBusyId(server.id);
    setPluginMsg(null);
    try {
      const token =
        explicitToken !== undefined ? explicitToken : settings.mcpSecrets?.[server.id];
      const discovered = await discoverMcpTools(server.url, {
        authToken: token,
        proxyServerUrl: server.useServerProxy ? settings.serverSync.serverUrl : undefined,
        proxyAuthToken: server.useServerProxy ? settings.serverSync.authToken : undefined,
      });
      onUpsertMcpServer({
        ...server,
        tools: discovered.tools,
        lastConnectedAt: new Date().toISOString(),
      });
      setPluginMsg({
        ok: true,
        text: `已连接 MCP 服务「${discovered.serverInfo || server.name}」，自动发现 ${discovered.tools.length} 个工具并注入 AI 上下文！`,
      });
    } catch (err) {
      setPluginMsg({
        ok: false,
        text: `MCP 连接失败：${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setMcpBusyId(null);
    }
  };

  const filteredMarketplace = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PLUGIN_MARKETPLACE_TEMPLATES.filter((tpl) => {
      if (category !== 'all' && tpl.category !== category) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.widgetType.toLowerCase().includes(q) ||
        (tpl.tags ?? []).some((t) => t.toLowerCase().includes(q)) ||
        (tpl.slashCommands ?? []).some((s) => s.cmd.toLowerCase().includes(q))
      );
    });
  }, [category, search]);

  const exportPluginPackage = (plugin: UserComponentPlugin) => {
    const { createdAt: _c, updatedAt: _u, deletedAt: _d, enabled: _e, ...manifest } = plugin;
    const blob = new Blob([JSON.stringify({ manifestVersion: 2, ...manifest }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${plugin.widgetType || plugin.id}.forma-plugin.json`;
    a.click();
    URL.revokeObjectURL(url);
    setPluginMsg({ ok: true, text: `已导出插件包 ${a.download}` });
  };

  const exportPluginBundle = () => {
    if (installedActive.length === 0) return;
    const bundle = {
      schema: 'forma-plugin-registry/v2',
      exportedAt: new Date().toISOString(),
      plugins: installedActive.map(({ createdAt: _c, updatedAt: _u, deletedAt: _d, enabled: _e, ...rest }) => ({
        manifestVersion: 2,
        ...rest,
      })),
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `forma-plugins-bundle-${new Date().toISOString().slice(0, 10)}.forma-plugin.json`;
    a.click();
    URL.revokeObjectURL(url);
    setPluginMsg({
      ok: true,
      text: `已将 ${installedActive.length} 个已安装插件打包导出为合集（可在「导入 / 工坊」一键批量安装）`,
    });
  };

  const handleInstallRawJson = (rawText: string) => {
    try {
      const packages = parseFormaPluginRegistryJson(rawText);
      if (packages.length === 1) {
        onUpsertUserPlugin({ ...packages[0], enabled: true });
        setPluginMsg({
          ok: true,
          text: `成功安装并启用插件「${packages[0].name}」（v${packages[0].version || '1.0.0'}）`,
        });
        setRemoteRegistryList(null);
      } else if (packages.length > 1) {
        setRemoteRegistryList(packages);
        setPluginMsg({
          ok: true,
          text: `已解析插件源，共发现 ${packages.length} 个社区插件，请在下方勾选安装。`,
        });
      }
    } catch (err) {
      setPluginMsg({
        ok: false,
        text: `插件 JSON 校验失败：${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleInstallFromUrl = async () => {
    const url = importUrl.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      setPluginMsg({ ok: false, text: '请输入 http:// 或 https:// 开头的插件包或插件源地址' });
      return;
    }
    setImportBusy(true);
    setPluginMsg(null);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      const text = await res.text();
      handleInstallRawJson(text);
      setImportUrl('');
    } catch (err) {
      setPluginMsg({
        ok: false,
        text: `拉取失败：${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setImportBusy(false);
    }
  };

  const openInStudio = (plugin: UserComponentPlugin) => {
    const { createdAt: _c, updatedAt: _u, deletedAt: _d, enabled: _e, ...manifest } = plugin;
    setEditingId(plugin.id);
    setStudioJson(JSON.stringify({ manifestVersion: 2, ...manifest }, null, 2));
    setSubTab('studio');
  };

  const handleRunToolTest = async (plugin: UserComponentPlugin, toolIdx: number) => {
    const tool = plugin.tools?.[toolIdx];
    if (!tool) return;
    const key = `${plugin.id}:${tool.name}`;
    let parsedArgs: Record<string, unknown> = {};
    const rawArgs = (toolTestArgs[key] ?? getDefaultSampleArgs(tool.name)).trim();
    if (rawArgs) {
      try {
        parsedArgs = JSON.parse(rawArgs) as Record<string, unknown>;
      } catch {
        setToolTestResult((prev) => ({
          ...prev,
          [key]: { busy: false, summary: '参数 JSON 格式错误', output: '请输入合法 JSON 对象，例如 {"word":"serendipity"}' },
        }));
        return;
      }
    }
    setToolTestResult((prev) => ({ ...prev, [key]: { busy: true } }));
    try {
      const effectiveSettings = resolvePluginEffectiveSettings(
        plugin,
        pluginSettings[plugin.id]?.values,
        settings.pluginSecrets?.[plugin.id],
        true,
      );
      const res = await runDeclarativePluginTool(plugin, tool, parsedArgs, effectiveSettings, {
        serverUrl: settings.serverSync.serverUrl,
        authToken: settings.serverSync.authToken,
      });
      setToolTestResult((prev) => ({
        ...prev,
        [key]: { busy: false, summary: res.summaryForUi, output: res.payloadForModel },
      }));
    } catch (err) {
      setToolTestResult((prev) => ({
        ...prev,
        [key]: {
          busy: false,
          summary: '调用异常',
          output: err instanceof Error ? err.message : String(err),
        },
      }));
    }
  };

  const inputCls =
    'min-h-11 w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#FAFAF8] dark:bg-white/[0.03] px-3.5 py-2 text-sm sm:text-xs text-zinc-900 dark:text-zinc-100 focus:border-blue-500/60 dark:focus:border-sky-400/60 focus:outline-none transition-colors';

  return (
    <div className="space-y-4">
      {/* Header + Single-Row Scrollable Sub-tabs */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 md:rounded-2xl md:border md:border-black/[0.07] md:dark:border-white/[0.08] md:bg-[var(--forma-surface)] md:p-4">
        <div className="hidden md:flex items-center gap-2.5">
          <Puzzle className="h-4.5 w-4.5 text-zinc-500 shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              插件与 MCP 扩展
            </h2>
            <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
              按需安装扩展组件、联网工具或接入外部 MCP 服务。
            </p>
          </div>
        </div>

        <div className="flex w-full md:w-auto overflow-x-auto no-scrollbar rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-[#F1F1EC] dark:bg-white/[0.04] p-1">
          {(
            [
              { id: 'marketplace', label: `官方市场 (${PLUGIN_MARKETPLACE_TEMPLATES.length})` },
              { id: 'installed', label: `已安装 (${installedActive.length})` },
              { id: 'mcp', label: `MCP (${activeMcpServers.length})` },
              { id: 'studio', label: '导入 / 工坊' },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`min-h-10 flex-1 md:flex-initial whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium tabular-nums transition-all cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#232630] text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {pluginMsg && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            pluginMsg.ok
              ? 'border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/25 bg-rose-500/[0.07] text-rose-600 dark:text-rose-300'
          }`}
        >
          <span className="flex items-center gap-1.5">
            {pluginMsg.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0" />
            )}
            {pluginMsg.text}
          </span>
          <button
            type="button"
            onClick={() => setPluginMsg(null)}
            className="opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* SUBTAB 1: OFFICIAL MARKETPLACE */}
      {subTab === 'marketplace' && (
        <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[var(--forma-surface)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="flex w-full sm:w-auto overflow-x-auto no-scrollbar items-center gap-1.5 pb-0.5">
              {(
                [
                  { id: 'all', label: '全部' },
                  { id: 'learning', label: '学习工具' },
                  { id: 'tool', label: '联网 Agent 工具' },
                  { id: 'assistant', label: '个人助手' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`min-h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    category === cat.id
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'bg-black/[0.045] text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300 hover:bg-black/[0.08]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex min-h-11 w-full sm:w-64 items-center gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#FAFAF8] dark:bg-white/[0.03] px-3.5 py-1.5">
              <Search className="h-4 w-4 shrink-0 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索插件、/指令或标签..."
                className="w-full bg-transparent text-sm sm:text-xs text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {filteredMarketplace.map((tpl) => {
              const installed = installedActive.find((p) => p.id === tpl.id);
              const hasUi = Boolean(tpl.widgetType && tpl.templateHtml);
              return (
                <div
                  key={tpl.id}
                  className="flex flex-col justify-between rounded-2xl border border-black/[0.07] dark:border-white/[0.085] bg-[#FAFAF8] dark:bg-white/[0.025] p-4 transition-all hover:border-black/[0.14] dark:hover:border-white/[0.16]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
                          {tpl.name}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-400">
                          <span className="font-mono">v{tpl.version || '2.0.0'}</span>
                          <span>·</span>
                          <span>{tpl.author}</span>
                          {tpl.slashCommands?.map((sc) => (
                            <span
                              key={sc.cmd}
                              className="rounded bg-blue-500/10 px-1.5 py-0.2 font-mono text-blue-700 dark:text-sky-300"
                            >
                              {sc.cmd}
                            </span>
                          ))}
                          {tpl.tools && tpl.tools.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/12 px-1.5 py-0.2 font-mono text-amber-700 dark:text-amber-300">
                              <Terminal className="h-2.5 w-2.5" />
                              {tpl.tools.length} Tool
                            </span>
                          )}
                          {tpl.settingsSchema && tpl.settingsSchema.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/12 px-1.5 py-0.2 text-emerald-700 dark:text-emerald-300">
                              <SlidersHorizontal className="h-2.5 w-2.5" />
                              可配置
                            </span>
                          )}
                        </div>
                      </div>
                      {hasUi ? (
                        <span className="shrink-0 rounded-md bg-black/[0.05] dark:bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                          iui:{tpl.widgetType}
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-md bg-violet-500/10 px-1.5 py-0.5 font-mono text-[10px] text-violet-700 dark:text-violet-300">
                          Headless
                        </span>
                      )}
                    </div>

                    <p className="mt-2 text-[11.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {tpl.description}
                    </p>

                    {/* Permission pills */}
                    {tpl.permissions && tpl.permissions.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1">
                        <Shield className="h-3 w-3 text-zinc-400 mr-0.5" />
                        {tpl.permissions.map((perm) => {
                          const meta = PLUGIN_PERMISSION_META[perm];
                          return (
                            <span
                              key={perm}
                              title={meta?.description}
                              className={`rounded-full px-2 py-0.5 text-[9.5px] font-medium ${
                                meta?.risk === 'elevated'
                                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                  : 'bg-black/[0.045] dark:bg-white/[0.06] text-zinc-500 dark:text-zinc-400'
                              }`}
                            >
                              {meta?.label || perm}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center gap-2 pt-2.5 border-t border-black/[0.05] dark:border-white/[0.06]">
                    {hasUi && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewPlugin({
                            plugin: { ...tpl, enabled: true },
                            sampleData: tpl.sampleData ?? { title: tpl.name },
                          })
                        }
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        预览
                      </button>
                    )}

                    {installed ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onToggleUserPlugin(installed.id)}
                          className={`min-h-10 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer ${
                            installed.enabled
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-black/[0.06] text-zinc-500 dark:bg-white/[0.08]'
                          }`}
                        >
                          {installed.enabled ? '已启用' : '已停用'}
                        </button>
                        {(installed.settingsSchema?.length || installed.tools?.length) ? (
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedPluginId(installed.id);
                              setSubTab('installed');
                            }}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] px-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] cursor-pointer"
                          >
                            <Settings2 className="h-3.5 w-3.5" />
                            配置 / 调试
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => onDeleteUserPlugin(installed.id)}
                          className="ml-auto flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                          title="卸载"
                          aria-label="卸载插件"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onUpsertUserPlugin({ ...tpl, enabled: true });
                          setPluginMsg({
                            ok: true,
                            text: `已安装并启用「${tpl.name}」${tpl.slashCommands?.[0] ? `，对话输入 ${tpl.slashCommands[0].cmd} 即可使用` : ''}`,
                          });
                        }}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        一键安装启用
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SUBTAB 2: INSTALLED PLUGINS, AUTO SETTINGS FORMS & LIVE TOOL TESTER */}
      {subTab === 'installed' && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[var(--forma-surface)] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                已安装功能插件（{installedActive.length}）
              </h3>
              <div className="flex items-center gap-2">
                {installedActive.length > 0 && (
                  <button
                    type="button"
                    onClick={exportPluginBundle}
                    className="inline-flex items-center gap-1 rounded-lg border border-black/[0.08] dark:border-white/[0.1] px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    打包导出全部插件
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSubTab('marketplace')}
                  className="text-xs font-medium text-blue-600 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  + 浏览官方市场
                </button>
              </div>
            </div>

            {installedActive.length === 0 ? (
              <div className="rounded-xl border border-dashed border-black/[0.1] dark:border-white/[0.1] py-10 text-center text-xs text-zinc-400">
                暂未安装功能插件，去「官方市场」一键安装体验康奈尔笔记、联网词典、维基检索或算法追踪卡。
              </div>
            ) : (
              <div className="space-y-2.5">
                {installedActive.map((plugin) => {
                  const isExpanded = expandedPluginId === plugin.id;
                  const hasUi = Boolean(plugin.widgetType && plugin.templateHtml);
                  const syncedValues = pluginSettings[plugin.id]?.values ?? {};
                  const secretValues = settings.pluginSecrets?.[plugin.id] ?? {};

                  return (
                    <div
                      key={plugin.id}
                      className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.025] overflow-hidden"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              {plugin.name}
                            </span>
                            <span className="font-mono text-[10px] text-zinc-400">
                              v{plugin.version || '1.0.0'}
                            </span>
                            {hasUi && (
                              <span className="rounded bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] text-blue-700 dark:text-sky-300">
                                iui:{plugin.widgetType}
                              </span>
                            )}
                            {plugin.slashCommands?.map((sc) => (
                              <span
                                key={sc.cmd}
                                className="rounded bg-black/[0.05] dark:bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500"
                              >
                                {sc.cmd}
                              </span>
                            ))}
                            {plugin.tools && plugin.tools.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/12 px-1.5 py-0.5 font-mono text-[10px] text-amber-700 dark:text-amber-300">
                                <Terminal className="h-2.5 w-2.5" />
                                {plugin.tools.map((t) => t.name).join(', ')}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                            {plugin.description}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setExpandedPluginId(isExpanded ? null : plugin.id)}
                            className={`inline-flex min-h-10 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                              isExpanded
                                ? 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-sky-300'
                                : 'border-black/[0.08] dark:border-white/[0.1] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04]'
                            }`}
                          >
                            <Settings2 className="h-3.5 w-3.5" />
                            {isExpanded ? '收起详情' : '配置与调试'}
                          </button>
                          {hasUi && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewPlugin({
                                  plugin,
                                  sampleData: plugin.sampleData ?? { title: plugin.name },
                                })
                              }
                              className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-black/[0.04] hover:text-zinc-800 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100 cursor-pointer"
                              title="实时预览"
                              aria-label="实时预览"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openInStudio(plugin)}
                            className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-black/[0.04] hover:text-zinc-800 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100 cursor-pointer"
                            title="在开发工坊编辑 Manifest JSON"
                            aria-label="编辑 Manifest JSON"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportPluginPackage(plugin)}
                            className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-black/[0.04] hover:text-zinc-800 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100 cursor-pointer"
                            title="导出 .forma-plugin.json"
                            aria-label="导出插件"
                          >
                            <Share2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleUserPlugin(plugin.id)}
                            className={`min-h-10 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer ${
                              plugin.enabled
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-black/[0.06] dark:bg-white/[0.08] text-zinc-500'
                            }`}
                          >
                            {plugin.enabled ? '已启用' : '已停用'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteUserPlugin(plugin.id)}
                            className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                            title="卸载"
                            aria-label="卸载插件"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Expanded Auto-Generated Plugin Settings + Live Tool Debugger */}
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden border-t border-black/[0.06] dark:border-white/[0.07] bg-white/70 dark:bg-[#11131A]"
                          >
                            <div className="p-4 space-y-4">
                              {/* Permissions overview */}
                              <div>
                                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                                  <Shield className="h-3.5 w-3.5" />
                                  已授权运行权限
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {(plugin.permissions ?? ['ui:widget']).map((perm) => {
                                    const meta = PLUGIN_PERMISSION_META[perm];
                                    return (
                                      <span
                                        key={perm}
                                        className="rounded-lg border border-black/[0.07] dark:border-white/[0.09] px-2 py-1 text-[10.5px] text-zinc-600 dark:text-zinc-300"
                                      >
                                        <strong>{meta?.label || perm}</strong>
                                        {meta?.description ? ` — ${meta.description}` : ''}
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* Auto-generated typed settings form */}
                              {plugin.settingsSchema && plugin.settingsSchema.length > 0 && (
                                <div className="space-y-2.5">
                                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                                    <SlidersHorizontal className="h-3.5 w-3.5" />
                                    插件配置项（普通项跨端自动同步，密钥项仅存本机）
                                  </div>
                                  <div className="grid gap-3 sm:grid-cols-2">
                                    {plugin.settingsSchema.map((field) => {
                                      const val =
                                        field.type === 'secret'
                                          ? secretValues[field.key] ?? ''
                                          : syncedValues[field.key] ?? field.defaultValue ?? '';
                                      return (
                                        <div key={field.key} className="space-y-1">
                                          <label className="flex items-center gap-1 text-[11.5px] font-medium text-zinc-700 dark:text-zinc-200">
                                            {field.type === 'secret' && (
                                              <KeyRound className="h-3 w-3 text-amber-500" />
                                            )}
                                            <span>{field.label}</span>
                                          </label>
                                          {field.type === 'select' ? (
                                            <select
                                              value={String(val)}
                                              onChange={(e) =>
                                                onUpdatePluginSetting(
                                                  plugin.id,
                                                  field.key,
                                                  e.target.value,
                                                )
                                              }
                                              className={inputCls}
                                            >
                                              {(field.options ?? []).map((opt) => (
                                                <option
                                                  key={opt.value}
                                                  value={opt.value}
                                                  className="bg-white dark:bg-[#14161D]"
                                                >
                                                  {opt.label}
                                                </option>
                                              ))}
                                            </select>
                                          ) : field.type === 'boolean' ? (
                                            <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
                                              <input
                                                type="checkbox"
                                                checked={Boolean(val)}
                                                onChange={(e) =>
                                                  onUpdatePluginSetting(
                                                    plugin.id,
                                                    field.key,
                                                    e.target.checked,
                                                  )
                                                }
                                                className="rounded accent-blue-600"
                                              />
                                              <span>{field.description || '启用'}</span>
                                            </label>
                                          ) : (
                                            <input
                                              type={
                                                field.type === 'secret'
                                                  ? 'password'
                                                  : field.type === 'number'
                                                    ? 'number'
                                                    : 'text'
                                              }
                                              value={String(val)}
                                              placeholder={field.placeholder}
                                              onChange={(e) => {
                                                if (field.type === 'secret') {
                                                  onUpdatePluginSecret(
                                                    plugin.id,
                                                    field.key,
                                                    e.target.value,
                                                  );
                                                } else if (field.type === 'number') {
                                                  onUpdatePluginSetting(
                                                    plugin.id,
                                                    field.key,
                                                    Number(e.target.value),
                                                  );
                                                } else {
                                                  onUpdatePluginSetting(
                                                    plugin.id,
                                                    field.key,
                                                    e.target.value,
                                                  );
                                                }
                                              }}
                                              className={`${inputCls} ${
                                                field.type === 'secret' ? 'font-mono' : ''
                                              }`}
                                            />
                                          )}
                                          {field.description && field.type !== 'boolean' && (
                                            <p className="text-[10.5px] text-zinc-400">
                                              {field.description}
                                            </p>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* Built-in Declarative Agent Tool Live Debugger */}
                              {plugin.tools && plugin.tools.length > 0 && (
                                <div className="space-y-2.5">
                                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                                    <Terminal className="h-3.5 w-3.5" />
                                    声明式 Agent 工具在线调试器
                                  </div>
                                  {plugin.tools.map((tool, tIdx) => {
                                    const tKey = `${plugin.id}:${tool.name}`;
                                    const testState = toolTestResult[tKey];
                                    const defaultSampleArgs = getDefaultSampleArgs(tool.name);
                                    return (
                                      <div
                                        key={tool.name}
                                        className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.02] p-3 space-y-2"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                          <div>
                                            <span className="font-mono font-bold text-blue-600 dark:text-sky-400">
                                              {tool.name}
                                            </span>
                                            <span className="ml-2 text-[11px] text-zinc-500">
                                              {tool.method || 'GET'} {tool.endpointUrl || '(本地回显)'}
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-2">
                                            {tool.endpointUrl && (
                                              <label
                                                title="开启后将经由自建 Forma Server /api/plugin/fetch 转发，解决跨域 CORS 限制"
                                                className="inline-flex items-center gap-1 text-[11px] text-zinc-500 cursor-pointer"
                                              >
                                                <input
                                                  type="checkbox"
                                                  checked={Boolean(tool.useServerProxy)}
                                                  onChange={(e) => {
                                                    const nextTools = (plugin.tools ?? []).map((item, i) =>
                                                      i === tIdx
                                                        ? { ...item, useServerProxy: e.target.checked }
                                                        : item,
                                                    );
                                                    const { createdAt: _c, updatedAt: _u, ...rest } = plugin;
                                                    onUpsertUserPlugin({ ...rest, tools: nextTools });
                                                  }}
                                                  className="rounded accent-blue-600"
                                                />
                                                <span>服务端代理</span>
                                              </label>
                                            )}
                                            <button
                                              type="button"
                                              disabled={testState?.busy}
                                              onClick={() => void handleRunToolTest(plugin, tIdx)}
                                              className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-white dark:text-zinc-900 disabled:opacity-40 cursor-pointer"
                                            >
                                              <Play className="h-3 w-3" />
                                              {testState?.busy ? '请求中...' : '实时测试'}
                                            </button>
                                          </div>
                                        </div>
                                        <input
                                          type="text"
                                          value={toolTestArgs[tKey] ?? defaultSampleArgs}
                                          onChange={(e) =>
                                            setToolTestArgs((prev) => ({
                                              ...prev,
                                              [tKey]: e.target.value,
                                            }))
                                          }
                                          placeholder='输入测试参数 JSON，例如 {"query": "..."}'
                                          className={`${inputCls} font-mono`}
                                        />
                                        {testState && !testState.busy && (
                                          <div className="rounded-lg bg-[#141519] p-2.5 text-[11px] font-mono text-zinc-200">
                                            <div className="mb-1 text-emerald-400">
                                              {testState.summary}
                                            </div>
                                            <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-all opacity-90">
                                              {testState.output?.slice(0, 1200)}
                                            </pre>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Registered Sync Plugins + Built-in Widgets Overview */}
          <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14161D] p-5 space-y-4 shadow-xs">
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-white">
                已装载同步引擎插件（SyncPlugin · {pluginRegistry.listSyncPlugins().length}）
              </h3>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {pluginRegistry.listSyncPlugins().map((sp) => (
                  <div
                    key={sp.id}
                    className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.025] px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-sky-400">
                        {sp.id}
                      </span>
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300">
                        内置装载
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-medium text-zinc-800 dark:text-zinc-200">
                      {sp.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-black/[0.06] dark:border-white/[0.07] pt-3">
              <div className="mb-2 text-xs font-medium text-zinc-500">
                全部内置组件（{Object.keys(BUILTIN_WIDGET_SCHEMAS).length}）与已启用插件区块
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.keys(BUILTIN_WIDGET_SCHEMAS).map((name) => (
                  <span
                    key={name}
                    className="rounded-full border border-black/[0.07] dark:border-white/[0.09] bg-[#FAFAF8] dark:bg-white/[0.03] px-2.5 py-0.5 font-mono text-[10.5px] text-zinc-600 dark:text-zinc-300"
                  >
                    iui:{name}
                  </span>
                ))}
                {installedActive
                  .filter((p) => p.enabled && p.widgetType)
                  .map((up) => (
                    <span
                      key={up.id}
                      className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 font-mono text-[10.5px] text-blue-700 dark:text-sky-300"
                    >
                      plugin:{up.widgetType}
                    </span>
                  ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SUBTAB 3: MCP (MODEL CONTEXT PROTOCOL) SERVER BRIDGE */}
      {subTab === 'mcp' && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14161D] p-5 space-y-4 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Plug className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  MCP 远程协议服务接入（Streamable HTTP / JSON-RPC 2.0）
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  连接任意兼容 Model Context Protocol 的外部工具服务，自动发现 <code className="font-mono">tools/list</code> 并直接挂载到 DeepSeek V4 工具调用。
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!mcpName.trim() || !mcpUrl.trim()) return;
                const id = `mcp-${Date.now().toString(36)}`;
                const trimmedToken = mcpToken.trim();
                if (trimmedToken) {
                  onUpdateMcpSecret(id, trimmedToken);
                }
                const nextServer: McpServerConfig = {
                  id,
                  name: mcpName.trim(),
                  url: mcpUrl.trim(),
                  enabled: true,
                  useServerProxy: mcpUseProxy,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                };
                onUpsertMcpServer(nextServer);
                setMcpName('');
                setMcpUrl('');
                setMcpToken('');
                void handleConnectMcpServer(nextServer, trimmedToken || undefined);
              }}
              className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.025] p-4 space-y-3"
            >
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={mcpName}
                  onChange={(e) => setMcpName(e.target.value)}
                  placeholder="服务名称（如 Notion MCP / 本地文件工具）"
                  className={inputCls}
                />
                <input
                  type="url"
                  required
                  value={mcpUrl}
                  onChange={(e) => setMcpUrl(e.target.value)}
                  placeholder="https://mcp.example.com/mcp 或 http://localhost:3100/mcp"
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 items-center">
                <input
                  type="password"
                  value={mcpToken}
                  onChange={(e) => setMcpToken(e.target.value)}
                  placeholder="可选 Bearer Token（仅存本机 IndexedDB）"
                  className={`${inputCls} font-mono`}
                />
                <label className="flex min-h-11 items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer px-1">
                  <input
                    type="checkbox"
                    checked={mcpUseProxy}
                    onChange={(e) => setMcpUseProxy(e.target.checked)}
                    className="h-4 w-4 rounded accent-blue-600"
                  />
                  通过自建 Forma Server 代理转发（避免浏览器跨域 CORS）
                </label>
              </div>
              <button
                type="submit"
                className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                添加并自动发现工具
              </button>
            </form>

            {activeMcpServers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-black/[0.1] dark:border-white/[0.1] py-8 text-center text-xs text-zinc-400">
                暂未接入 MCP 服务。添加任意兼容 MCP Streamable HTTP 协议的接口后，所有工具会立即供 AI 自主调用。
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeMcpServers.map((srv) => (
                  <div
                    key={srv.id}
                    className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.025] p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {srv.name}
                          </span>
                          <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-indigo-700 dark:text-indigo-300">
                            {srv.tools?.length ?? 0} 个工具
                          </span>
                          {srv.useServerProxy && (
                            <span className="rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 text-[10px] text-zinc-500">
                              服务端代理
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-zinc-400 truncate">
                          {srv.url}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={mcpBusyId === srv.id}
                          onClick={() => void handleConnectMcpServer(srv)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] cursor-pointer"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${mcpBusyId === srv.id ? 'animate-spin' : ''}`}
                          />
                          同步工具
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleMcpServer(srv.id)}
                          className={`min-h-10 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer ${
                            srv.enabled
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-black/[0.06] text-zinc-500 dark:bg-white/[0.08]'
                          }`}
                        >
                          {srv.enabled ? '已启用' : '已停用'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMcpServer(srv.id)}
                          className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                          title="删除"
                          aria-label="删除 MCP 服务"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {srv.tools && srv.tools.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {srv.tools.map((t) => (
                          <span
                            key={t.name}
                            title={t.description}
                            className="rounded-lg border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#14161D] px-2 py-1 font-mono text-[10.5px] text-zinc-700 dark:text-zinc-300"
                          >
                            {t.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUBTAB 4: COMMUNITY INSTALL & MANIFEST V2 DEVELOPER STUDIO */}
      {subTab === 'studio' && (
        <div className="space-y-4">
          {/* Import from Local File / Remote URL / Community Registry */}
          <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14161D] p-5 space-y-3.5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  导入本地插件包或订阅远程插件源
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  支持单个 <code className="font-mono">.forma-plugin.json</code> 文件，也支持包含多个插件的社区索引 JSON（<code className="font-mono">{`{ "plugins": [...] }`}</code>）。
                </p>
              </div>
              <label className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                从本地导入 .json
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    handleInstallRawJson(await file.text());
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border border-black/[0.07] dark:border-white/[0.09] bg-[#FAFAF8] dark:bg-white/[0.025] p-2">
              <div className="flex min-h-10 flex-1 items-center gap-2 px-1.5">
                <Globe className="h-4 w-4 shrink-0 text-zinc-400" />
                <input
                  type="url"
                  value={importUrl}
                  onChange={(e) => setImportUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleInstallFromUrl();
                    }
                  }}
                  placeholder="粘贴 GitHub Raw 直链或社区插件源 URL..."
                  className="w-full bg-transparent text-xs font-mono text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={importBusy || !importUrl.trim()}
                onClick={() => void handleInstallFromUrl()}
                className="min-h-10 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 disabled:opacity-40 cursor-pointer"
              >
                {importBusy ? '拉取中...' : '拉取并解析'}
              </button>
            </div>

            {remoteRegistryList && remoteRegistryList.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  <span>远程插件源列表（{remoteRegistryList.length}）</span>
                  <button
                    type="button"
                    onClick={() => {
                      for (const pkg of remoteRegistryList) {
                        onUpsertUserPlugin({ ...pkg, enabled: true });
                      }
                      setPluginMsg({
                        ok: true,
                        text: `已批量安装全部 ${remoteRegistryList.length} 个社区插件`,
                      });
                      setRemoteRegistryList(null);
                    }}
                    className="text-blue-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    全部一键安装
                  </button>
                </div>
                {remoteRegistryList.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.06] dark:border-white/[0.08] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {pkg.name}
                      </span>
                      <span className="ml-2 text-[11px] text-zinc-500">{pkg.description}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onUpsertUserPlugin({ ...pkg, enabled: true });
                        setPluginMsg({ ok: true, text: `已安装「${pkg.name}」` });
                      }}
                      className="shrink-0 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-white dark:text-zinc-900 cursor-pointer"
                    >
                      安装
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Interactive Manifest v2 Plugin Developer Studio */}
          <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14161D] p-5 space-y-3.5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  {editingId ? `编辑插件 Manifest (${editingId})` : 'Manifest v2 插件开发工坊'}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-zinc-400">起步模板：</span>
                {(
                  [
                    { id: 'ui', label: '交互 UI 卡片' },
                    { id: 'tool', label: '纯联网 API 工具' },
                    { id: 'hybrid', label: '全栈混合插件' },
                    { id: 'theme', label: '配色主题插件' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setStudioJson(JSON.stringify(STUDIO_STARTERS[st.id], null, 2));
                    }}
                    className="rounded-lg border border-black/[0.08] dark:border-white/[0.1] px-2.5 py-1 text-[11px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={15}
              spellCheck={false}
              value={studioJson}
              onChange={(e) => setStudioJson(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.09] dark:border-white/[0.1] bg-[#141519] p-4 font-mono text-xs leading-relaxed text-zinc-100 focus:border-sky-400/60 focus:outline-none"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    const parsed = parseFormaPluginJson(studioJson);
                    onUpsertUserPlugin({ ...parsed, enabled: true });
                    setPluginMsg({
                      ok: true,
                      text: `插件「${parsed.name}」已保存并立即生效！`,
                    });
                    setEditingId(parsed.id);
                  } catch (err) {
                    setPluginMsg({
                      ok: false,
                      text: `保存失败：${err instanceof Error ? err.message : String(err)}`,
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                校验并立即安装启用
              </button>

              <button
                type="button"
                onClick={() => {
                  try {
                    const parsed = parseFormaPluginJson(studioJson);
                    if (!parsed.widgetType || !parsed.templateHtml) {
                      setPluginMsg({
                        ok: true,
                        text: '校验通过！当前是无界面（Headless）工具/工作流插件，保存后可在「已安装与配置」里直接在线调试工具。',
                      });
                      return;
                    }
                    setPreviewPlugin({
                      plugin: { ...parsed, enabled: true },
                      sampleData: parsed.sampleData ?? { title: parsed.name },
                    });
                  } catch (err) {
                    setPluginMsg({
                      ok: false,
                      text: `JSON 校验失败：${err instanceof Error ? err.message : String(err)}`,
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                实时沙箱预览
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="rounded-xl px-3 py-2 text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  重置为新建
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Live Plugin Sandbox Preview Modal (Portaled to document.body) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {previewPlugin && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setPreviewPlugin(null)}
                className="fixed inset-0 z-[85] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 10 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-2xl max-h-[86dvh] overflow-y-auto rounded-3xl border border-black/[0.08] dark:border-white/[0.12] bg-[#F7F6F2] dark:bg-[#0E1015] p-5 shadow-2xl safe-pb"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      实时沙箱预览：{previewPlugin.plugin.name}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewPlugin(null)}
                      aria-label="关闭预览"
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <WidgetBlockRenderer
                    segment={{
                      kind: 'widget',
                      id: `preview-${previewPlugin.plugin.id}`,
                      widgetType: previewPlugin.plugin.widgetType,
                      status: 'complete',
                      raw: JSON.stringify(previewPlugin.sampleData),
                      data: previewPlugin.sampleData,
                      title: previewPlugin.plugin.name,
                    }}
                    userPlugins={[
                      {
                        ...previewPlugin.plugin,
                        createdAt: '',
                        updatedAt: '',
                      },
                    ]}
                    pluginBridge={pluginBridge}
                    isDark={isDark}
                  />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
};
