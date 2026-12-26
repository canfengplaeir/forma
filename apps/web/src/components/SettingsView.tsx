import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookMarked,
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  FolderOpen,
  GitBranch,
  Globe,
  HardDrive,
  KeyRound,
  Monitor,
  Pencil,
  Plus,
  Puzzle,
  RefreshCw,
  Server,
  Share2,
  Sliders,
  Smartphone,
  Terminal,
  Trash2,
  Upload,
  Wrench,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  BUILTIN_WIDGET_SCHEMAS,
  DEEPSEEK_DEFAULT_BASE_URL,
  DEEPSEEK_MODELS,
  parseFormaPluginJson,
  PLUGIN_MARKETPLACE_TEMPLATES,
  type AppSettings,
  type PluginRegistry,
  type UserComponentPlugin,
  type WorkspaceSnapshot,
} from '@forma/core';
import { WidgetBlockRenderer } from '@forma/ui-engine';
import { MobileConnectPanel } from './MobileConnectPanel.js';
import {
  getTauriRuntimeInfo,
  inspectNativeObsidianVault,
  isTauriRuntime,
  pickLocalDirectory,
  type TauriRuntimeInfo,
} from '../services/tauriBridge.js';
import { serverSyncPlugin } from '@forma/plugin-sync-server';
import { gitSyncPlugin } from '@forma/plugin-sync-git';
import { webdavSyncPlugin } from '@forma/plugin-sync-webdav';
import { obsidianSyncPlugin } from '@forma/plugin-sync-obsidian';

interface SettingsViewProps {
  settings: AppSettings;
  workspace: WorkspaceSnapshot;
  pluginRegistry: PluginRegistry;
  userPlugins: UserComponentPlugin[];
  isDark?: boolean;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  syncStatus: { busy: boolean; message?: string; error?: string; lastSyncedAt?: string };
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onRunSync: (pluginId: 'sync-server' | 'sync-git' | 'sync-webdav' | 'sync-obsidian') => void;
  onUpsertUserPlugin: (plugin: Omit<UserComponentPlugin, 'createdAt' | 'updatedAt'>) => void;
  onToggleUserPlugin: (id: string) => void;
  onDeleteUserPlugin: (id: string) => void;
  onImportJson: (raw: string) => void;
}

type SettingsSection = 'model' | 'sync' | 'mobile' | 'plugins' | 'general';

const PROVIDER_PRESETS: Array<{
  label: string;
  providerId: AppSettings['provider']['providerId'];
  baseUrl: string;
  model: string;
}> = [
  {
    label: 'DeepSeek V4.1 Flash',
    providerId: 'deepseek',
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-flash',
  },
  {
    label: '本地 Ollama',
    providerId: 'openai-compatible',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen3:14b',
  },
  {
    label: '硅基流动',
    providerId: 'openai-compatible',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'deepseek-ai/DeepSeek-V3',
  },
  {
    label: 'OpenRouter',
    providerId: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'deepseek/deepseek-chat',
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  workspace,
  pluginRegistry,
  userPlugins,
  isDark = false,
  canInstallPwa = false,
  onInstallPwa,
  syncStatus,
  onUpdateSettings,
  onRunSync,
  onUpsertUserPlugin,
  onToggleUserPlugin,
  onDeleteUserPlugin,
  onImportJson,
}) => {
  const [section, setSection] = useState<SettingsSection>('model');
  const [tauriInfo, setTauriInfo] = useState<TauriRuntimeInfo | null>(null);
  const [previewPlugin, setPreviewPlugin] = useState<{
    plugin: Omit<UserComponentPlugin, 'createdAt' | 'updatedAt'>;
    sampleData: unknown;
  } | null>(null);

  useEffect(() => {
    void getTauriRuntimeInfo().then(setTauriInfo);
  }, []);

  useEffect(() => {
    if (!previewPlugin) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewPlugin(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewPlugin]);
  const [apiTestMsg, setApiTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [apiTesting, setApiTesting] = useState(false);
  const [serverTestMsg, setServerTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [gitTestMsg, setGitTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [webdavTestMsg, setWebdavTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [obsidianTestMsg, setObsidianTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  // Custom plugin editor & marketplace state
  const [pluginCategory, setPluginCategory] = useState<'all' | 'learning' | 'assistant'>('all');
  const [pluginImportUrl, setPluginImportUrl] = useState('');
  const [pluginImportBusy, setPluginImportBusy] = useState(false);
  const [pluginMsg, setPluginMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [showPluginCreator, setShowPluginCreator] = useState(false);
  const [editingPluginId, setEditingPluginId] = useState<string | null>(null);
  const [newPluginName, setNewPluginName] = useState('');
  const [newPluginType, setNewPluginType] = useState('');
  const [newPluginDesc, setNewPluginDesc] = useState('');
  const [newPluginPrompt, setNewPluginPrompt] = useState('');
  const [newPluginSlashCmd, setNewPluginSlashCmd] = useState('');
  const [newPluginSlashPrefix, setNewPluginSlashPrefix] = useState('');
  const [newPluginSampleJson, setNewPluginSampleJson] = useState(
    '{\n  "title": "示例组件",\n  "items": ["条目 A", "条目 B"]\n}',
  );
  const [newPluginToolName, setNewPluginToolName] = useState('');
  const [newPluginToolDesc, setNewPluginToolDesc] = useState('');
  const [newPluginToolUrl, setNewPluginToolUrl] = useState('');
  const [newPluginHtml, setNewPluginHtml] = useState(
    '<!DOCTYPE html><html><body style="padding:12px"><pre id="out"></pre><script>document.getElementById("out").textContent = JSON.stringify(window.__FORMA_DATA__, null, 2);</script></body></html>',
  );

  const exportPluginPackage = (plugin: UserComponentPlugin) => {
    const pkg = {
      id: plugin.id,
      name: plugin.name,
      version: plugin.version || '1.0.0',
      author: plugin.author || 'Forma User',
      category: plugin.category || 'custom',
      widgetType: plugin.widgetType,
      description: plugin.description,
      promptInstruction: plugin.promptInstruction,
      templateHtml: plugin.templateHtml,
      ...(plugin.sampleData !== undefined ? { sampleData: plugin.sampleData } : {}),
      ...(plugin.slashCommands?.length ? { slashCommands: plugin.slashCommands } : {}),
      ...(plugin.tools?.length ? { tools: plugin.tools } : {}),
    };
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${plugin.widgetType}.forma-plugin.json`;
    a.click();
    URL.revokeObjectURL(url);
    setPluginMsg({ ok: true, text: `已导出插件包 ${plugin.widgetType}.forma-plugin.json` });
  };

  const handleImportPluginRaw = (rawText: string) => {
    try {
      const parsed = parseFormaPluginJson(rawText);
      onUpsertUserPlugin({ ...parsed, enabled: true });
      setPluginMsg({
        ok: true,
        text: `成功安装并启用插件「${parsed.name}」(iui:${parsed.widgetType})`,
      });
    } catch (err) {
      setPluginMsg({
        ok: false,
        text: `插件解析失败：${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const handleInstallPluginFromUrl = async () => {
    const url = pluginImportUrl.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      setPluginMsg({ ok: false, text: '请输入 http:// 或 https:// 开头的插件 JSON 地址' });
      return;
    }
    setPluginImportBusy(true);
    setPluginMsg(null);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      const text = await res.text();
      handleImportPluginRaw(text);
      setPluginImportUrl('');
    } catch (err) {
      setPluginMsg({
        ok: false,
        text: `远程安装失败：${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setPluginImportBusy(false);
    }
  };

  const openPluginEditor = (existing?: UserComponentPlugin) => {
    if (existing) {
      setEditingPluginId(existing.id);
      setNewPluginName(existing.name);
      setNewPluginType(existing.widgetType);
      setNewPluginDesc(existing.description);
      setNewPluginPrompt(existing.promptInstruction);
      setNewPluginHtml(existing.templateHtml);
      setNewPluginSlashCmd(existing.slashCommands?.[0]?.cmd ?? '');
      setNewPluginSlashPrefix(existing.slashCommands?.[0]?.prefix ?? '');
      setNewPluginSampleJson(
        existing.sampleData !== undefined
          ? JSON.stringify(existing.sampleData, null, 2)
          : '{\n  "title": "示例预览"\n}',
      );
      setNewPluginToolName(existing.tools?.[0]?.name ?? '');
      setNewPluginToolDesc(existing.tools?.[0]?.description ?? '');
      setNewPluginToolUrl(existing.tools?.[0]?.endpointUrl ?? '');
    } else {
      setEditingPluginId(null);
      setNewPluginName('');
      setNewPluginType('');
      setNewPluginDesc('');
      setNewPluginPrompt('');
      setNewPluginSlashCmd('');
      setNewPluginSlashPrefix('');
      setNewPluginSampleJson('{\n  "title": "示例组件",\n  "items": ["条目 A", "条目 B"]\n}');
      setNewPluginToolName('');
      setNewPluginToolDesc('');
      setNewPluginToolUrl('');
      setNewPluginHtml(
        '<!DOCTYPE html><html><body style="padding:12px"><pre id="out"></pre><script>document.getElementById("out").textContent = JSON.stringify(window.__FORMA_DATA__, null, 2);</script></body></html>',
      );
    }
    setShowPluginCreator(true);
  };

  const testModelApi = async () => {
    setApiTesting(true);
    setApiTestMsg(null);
    try {
      const base = (settings.provider.baseUrl || DEEPSEEK_DEFAULT_BASE_URL).replace(/\/+$/, '');
      const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(settings.provider.apiKey.trim()
            ? { Authorization: `Bearer ${settings.provider.apiKey.trim()}` }
            : {}),
        },
        body: JSON.stringify({
          model: settings.provider.model,
          messages: [{ role: 'user', content: 'ping' }],
          max_tokens: 8,
          ...(settings.provider.providerId === 'deepseek' ? { thinking: { type: 'disabled' } } : {}),
        }),
      });
      if (res.ok) {
        setApiTestMsg({ ok: true, text: `连通成功！模型 ${settings.provider.model} 响应正常。` });
      } else {
        const txt = await res.text().catch(() => res.statusText);
        setApiTestMsg({ ok: false, text: `HTTP ${res.status}: ${txt.slice(0, 140)}` });
      }
    } catch (err) {
      setApiTestMsg({
        ok: false,
        text: `请求失败：${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setApiTesting(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `forma-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ id: SettingsSection; label: string; icon: React.ReactNode }> = [
    { id: 'model', label: '模型引擎', icon: <KeyRound className="h-3.5 w-3.5" /> },
    { id: 'sync', label: '云同步', icon: <Cloud className="h-3.5 w-3.5" /> },
    { id: 'mobile', label: '手机端', icon: <Smartphone className="h-3.5 w-3.5" /> },
    { id: 'plugins', label: '插件中心', icon: <Puzzle className="h-3.5 w-3.5" /> },
    { id: 'general', label: '外观与备份', icon: <Sliders className="h-3.5 w-3.5" /> },
  ];

  const inputCls =
    'w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#FAFAF8] dark:bg-white/[0.03] px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-blue-500/60 dark:focus:border-sky-400/60 focus:outline-none transition-colors';

  return (
    <div className="h-full overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-3xl space-y-6 pb-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-50">
              设置与插件中心
            </h1>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              配置 DeepSeek V4 / V4.1 引擎，以及自建 IPv6 服务、Git 与 WebDAV 跨端同步插件。
            </p>
          </div>

          {/* Segmented control */}
          <div className="inline-flex rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[#EFEFEA] dark:bg-white/[0.04] p-1">
            {tabs.map((t) => {
              const active = section === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSection(t.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="settingsSegment"
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-white dark:bg-[#232630] shadow-xs"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    {t.icon}
                    {t.label}
                  </span>
                </button>
              );
            })}
          </div>
        </header>

        {/* SECTION: MODEL */}
        {section === 'model' && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 space-y-4 shadow-xs"
          >
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                DeepSeek V4 / V4.1 与通用 OpenAI 兼容模型
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                静态系统提示词前缀固定在消息顶部，最大化命中 DeepSeek 自动上下文缓存（省约 98% 输入费）。
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {PROVIDER_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        provider: {
                          ...prev.provider,
                          providerId: preset.providerId,
                          baseUrl: preset.baseUrl,
                          model: preset.model,
                        },
                      }))
                    }
                    className="rounded-full border border-black/[0.08] dark:border-white/[0.1] bg-[#FAFAF8] dark:bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:border-blue-500/50 transition-colors cursor-pointer"
                  >
                    预设：{preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                  服务商类型
                </label>
                <select
                  value={settings.provider.providerId}
                  onChange={(e) => {
                    const pid = e.target.value as AppSettings['provider']['providerId'];
                    onUpdateSettings((prev) => ({
                      ...prev,
                      provider: {
                        ...prev.provider,
                        providerId: pid,
                        baseUrl:
                          pid === 'deepseek' ? DEEPSEEK_DEFAULT_BASE_URL : prev.provider.baseUrl,
                        model: pid === 'deepseek' ? 'deepseek-flash' : prev.provider.model,
                      },
                    }));
                  }}
                  className={inputCls}
                >
                  <option value="deepseek" className="bg-white dark:bg-[#16181D]">
                    DeepSeek 官方 API（V4.1-Flash / V4-Pro）
                  </option>
                  <option value="openai-compatible" className="bg-white dark:bg-[#16181D]">
                    自定义 OpenAI 兼容（Ollama / OpenRouter 等）
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                  API Base URL
                </label>
                <input
                  type="text"
                  value={settings.provider.baseUrl}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      provider: { ...prev.provider, baseUrl: e.target.value },
                    }))
                  }
                  placeholder="https://api.deepseek.com"
                  className={`${inputCls} font-mono`}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                  API Key（仅保存在当前设备本地 IndexedDB）
                </label>
                <input
                  type="password"
                  value={settings.provider.apiKey}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      provider: { ...prev.provider, apiKey: e.target.value },
                    }))
                  }
                  placeholder="sk-..."
                  className={`${inputCls} font-mono`}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                  选择模型
                </label>
                {settings.provider.providerId === 'deepseek' ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {DEEPSEEK_MODELS.map((m) => {
                      const active = settings.provider.model === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({
                              ...prev,
                              provider: { ...prev.provider, model: m.id },
                            }))
                          }
                          className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-blue-600/60 dark:border-sky-400/60 bg-blue-500/[0.06] dark:bg-sky-400/[0.08] ring-1 ring-blue-500/20'
                              : 'border-black/[0.07] dark:border-white/[0.08] hover:border-black/[0.18] dark:hover:border-white/[0.18]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              {m.label}
                            </span>
                            <span className="rounded-md bg-black/[0.05] dark:bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                              {m.id}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                            {m.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <input
                    type="text"
                    value={settings.provider.model}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        provider: { ...prev.provider, model: e.target.value },
                      }))
                    }
                    placeholder="例如 qwen3:14b / deepseek-flash"
                    className={`${inputCls} font-mono`}
                  />
                )}
              </div>
            </div>

            <div className="border-t border-black/[0.06] dark:border-white/[0.07] pt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableAgentTools}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({ ...prev, enableAgentTools: e.target.checked }))
                  }
                  className="rounded accent-blue-600"
                />
                <Wrench className="h-3.5 w-3.5 text-zinc-500" />
                启用 Agent 自主工具调用（AI 可自动记偏好、查知识库、建闪卡、读学习进度）
              </label>

              <button
                type="button"
                disabled={apiTesting}
                onClick={() => void testModelApi()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-3 py-1.5 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${apiTesting ? 'animate-spin' : ''}`} />
                测试 API 连通性
              </button>
            </div>
            {apiTestMsg && (
              <p
                className={`flex items-center gap-1.5 text-xs ${
                  apiTestMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                }`}
              >
                {apiTestMsg.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                {apiTestMsg.text}
              </p>
            )}
          </motion.section>
        )}

        {/* SECTION: SYNC PLUGINS */}
        {section === 'sync' && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {/* Auto-Sync Control */}
            <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 space-y-3.5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-sky-400">
                    <Zap className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      无感自动跨端同步
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      本地编辑后防抖静默推送，切回窗口自动拉取，Windows ↔ Android 时刻一致。
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoSync.enabled}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        autoSync: { ...prev.autoSync, enabled: e.target.checked },
                      }))
                    }
                    className="rounded accent-blue-600"
                  />
                  启用自动同步
                </label>
              </div>

              {settings.autoSync.enabled && (
                <div className="grid gap-3 sm:grid-cols-3 pt-1">
                  <div>
                    <label className="block text-xs text-zinc-500 mb-1">默认同步插件</label>
                    <select
                      value={settings.autoSync.provider}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          autoSync: {
                            ...prev.autoSync,
                            provider: e.target.value as AppSettings['autoSync']['provider'],
                          },
                        }))
                      }
                      className={inputCls}
                    >
                      <option value="sync-server" className="bg-white dark:bg-[#16181D]">
                        自建服务（IPv6 / 云服）
                      </option>
                      <option value="sync-git" className="bg-white dark:bg-[#16181D]">
                        Git 仓库同步
                      </option>
                      <option value="sync-webdav" className="bg-white dark:bg-[#16181D]">
                        WebDAV 云盘同步
                      </option>
                      <option value="sync-obsidian" className="bg-white dark:bg-[#16181D]">
                        Obsidian 本地笔记库
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-500 mb-1">防抖延迟（秒）</label>
                    <input
                      type="number"
                      min={3}
                      max={120}
                      value={settings.autoSync.debounceSeconds}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          autoSync: {
                            ...prev.autoSync,
                            debounceSeconds: Math.max(3, Number(e.target.value) || 8),
                          },
                        }))
                      }
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.autoSync.syncOnFocus}
                        onChange={(e) =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            autoSync: { ...prev.autoSync, syncOnFocus: e.target.checked },
                          }))
                        }
                        className="rounded accent-blue-600"
                      />
                      回到应用窗口时自动拉取
                    </label>
                  </div>
                </div>
              )}
            </section>

            {/* Plugin 1: Self-hosted Server (IPv6 / Cloud VPS) */}
            <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 space-y-4 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Server className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    自建服务同步（云服务器 / 家用电脑 IPv6）
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    支持 IPv4、域名或直连 IPv6（如 <code className="font-mono">http://[240e:...]:8787</code>）。
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                    Forma Server 地址
                  </label>
                  <input
                    type="text"
                    value={settings.serverSync.serverUrl}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        connectionMode: e.target.value.trim() ? 'server' : 'standalone',
                        serverSync: {
                          ...prev.serverSync,
                          serverUrl: e.target.value,
                          enabled: Boolean(e.target.value.trim()),
                        },
                      }))
                    }
                    placeholder="http://[你的IPv6地址]:8787 或 https://forma.yourdomain.com"
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                    鉴权 Token（FORMA_AUTH_TOKEN）
                  </label>
                  <input
                    type="password"
                    value={settings.serverSync.authToken}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        serverSync: { ...prev.serverSync, authToken: e.target.value },
                      }))
                    }
                    placeholder="公网暴露时强烈建议配置"
                    className={`${inputCls} font-mono`}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.serverSync.useServerForChat}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      connectionMode: e.target.checked ? 'server' : prev.connectionMode,
                      serverSync: { ...prev.serverSync, useServerForChat: e.target.checked },
                    }))
                  }
                  className="rounded accent-blue-600"
                />
                对话也经由自建服务端转发（服务端配置 DEEPSEEK_API_KEY 后，手机端免填 Key）
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await serverSyncPlugin.testConnection(settings.serverSync);
                    setServerTestMsg({ ok: res.ok, text: res.message });
                  }}
                  className="rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-3 py-1.5 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  测试连接
                </button>
                <button
                  type="button"
                  disabled={syncStatus.busy}
                  onClick={() => onRunSync('sync-server')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncStatus.busy ? 'animate-spin' : ''}`} />
                  立即同步
                </button>
              </div>
              {serverTestMsg && (
                <p
                  className={`flex items-center gap-1.5 text-xs ${
                    serverTestMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  {serverTestMsg.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                  {serverTestMsg.text}
                </p>
              )}
            </section>

            {/* Plugin 2: Git Sync */}
            <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 space-y-4 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <GitBranch className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Git 仓库同步（纯文本 JSON + Markdown）
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    无服务器时可用 GitHub API 跨端直连，有自建服务时可触发本机原生 git pull/push。
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                {(['github-api', 'server-git'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        gitSync: { ...prev.gitSync, mode, enabled: true },
                      }))
                    }
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      settings.gitSync.mode === mode
                        ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                        : 'border-black/[0.08] dark:border-white/[0.1] text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {mode === 'github-api' ? 'GitHub API 直连' : '本机/云服原生 Git'}
                  </button>
                ))}
              </div>

              {settings.gitSync.mode === 'github-api' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={settings.gitSync.owner}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        gitSync: { ...prev.gitSync, owner: e.target.value, enabled: true },
                      }))
                    }
                    placeholder="GitHub 用户名 / Org"
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    type="text"
                    value={settings.gitSync.repo}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        gitSync: { ...prev.gitSync, repo: e.target.value, enabled: true },
                      }))
                    }
                    placeholder="私有仓库名 (如 my-forma-data)"
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    type="text"
                    value={settings.gitSync.branch}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        gitSync: { ...prev.gitSync, branch: e.target.value },
                      }))
                    }
                    placeholder="分支名 (main)"
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    type="text"
                    value={settings.gitSync.basePath}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        gitSync: { ...prev.gitSync, basePath: e.target.value },
                      }))
                    }
                    placeholder="目录路径 (forma-data)"
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    type="password"
                    value={settings.gitSync.token}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        gitSync: { ...prev.gitSync, token: e.target.value, enabled: true },
                      }))
                    }
                    placeholder="GitHub Personal Access Token (github_pat_...)"
                    className={`${inputCls} sm:col-span-2 font-mono`}
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await gitSyncPlugin.testConnection({
                      ...settings.gitSync,
                      serverSync: settings.serverSync,
                    });
                    setGitTestMsg({ ok: res.ok, text: res.message });
                  }}
                  className="rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-3 py-1.5 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  检查仓库
                </button>
                <button
                  type="button"
                  disabled={syncStatus.busy}
                  onClick={() => onRunSync('sync-git')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  立即 Git 同步
                </button>
              </div>
              {gitTestMsg && (
                <p
                  className={`flex items-center gap-1.5 text-xs ${
                    gitTestMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  {gitTestMsg.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                  {gitTestMsg.text}
                </p>
              )}
            </section>

            {/* Plugin 3: WebDAV Sync (Jianguoyun / Nextcloud / Alist) */}
            <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 space-y-4 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-sky-400">
                  <HardDrive className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    WebDAV 云盘同步（坚果云 / Nextcloud / Alist）
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    标准 WebDAV 协议；网页端若被云盘 CORS 拦截，可勾选经由自建 Forma Server 代理。
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={settings.webdavSync.endpoint}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      webdavSync: { ...prev.webdavSync, endpoint: e.target.value, enabled: true },
                    }))
                  }
                  placeholder="https://dav.jianguoyun.com/dav/forma"
                  className={`${inputCls} sm:col-span-2 font-mono`}
                />
                <input
                  type="text"
                  value={settings.webdavSync.username}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      webdavSync: { ...prev.webdavSync, username: e.target.value, enabled: true },
                    }))
                  }
                  placeholder="账号邮箱 / 用户名"
                  className={inputCls}
                />
                <input
                  type="password"
                  value={settings.webdavSync.password}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      webdavSync: { ...prev.webdavSync, password: e.target.value, enabled: true },
                    }))
                  }
                  placeholder="应用专用密码"
                  className={`${inputCls} font-mono`}
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.webdavSync.useServerProxy}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      webdavSync: { ...prev.webdavSync, useServerProxy: e.target.checked },
                    }))
                  }
                  className="rounded accent-blue-600"
                />
                通过自建 Forma Server 代理 WebDAV 请求（推荐，避免浏览器跨域拦截）
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await webdavSyncPlugin.testConnection({
                      ...settings.webdavSync,
                      serverSync: settings.serverSync,
                    });
                    setWebdavTestMsg({ ok: res.ok, text: res.message });
                  }}
                  className="rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-3 py-1.5 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  测试 WebDAV
                </button>
                <button
                  type="button"
                  disabled={syncStatus.busy}
                  onClick={() => onRunSync('sync-webdav')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  <HardDrive className="h-3.5 w-3.5" />
                  立即 WebDAV 同步
                </button>
              </div>
              {webdavTestMsg && (
                <p
                  className={`flex items-center gap-1.5 text-xs ${
                    webdavTestMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  {webdavTestMsg.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                  {webdavTestMsg.text}
                </p>
              )}
            </section>

            {/* Plugin 4: Obsidian / Local Markdown Vault Sync */}
            <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 space-y-4 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
                  <BookMarked className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Obsidian / 本地 Markdown 笔记库双向同步
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    通过本机 Forma Server 自动扫描 .md 笔记进知识库，并把错题本/闪卡/记忆导出为带 YAML 头的 Markdown。
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2 flex gap-2">
                  <input
                    type="text"
                    value={settings.obsidianSync.vaultPath}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        obsidianSync: { ...prev.obsidianSync, vaultPath: e.target.value, enabled: true },
                      }))
                    }
                    placeholder="本机笔记库绝对路径，如 C:\Users\HOPE\Documents\ObsidianVault"
                    className={`${inputCls} flex-1 font-mono`}
                  />
                  {isTauriRuntime() && (
                    <button
                      type="button"
                      onClick={async () => {
                        const dir = await pickLocalDirectory('选择 Obsidian 笔记库文件夹');
                        if (dir) {
                          onUpdateSettings((prev) => ({
                            ...prev,
                            obsidianSync: { ...prev.obsidianSync, vaultPath: dir, enabled: true },
                          }));
                        }
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-3 py-2 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      选择目录
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={settings.obsidianSync.exportSubfolder}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      obsidianSync: { ...prev.obsidianSync, exportSubfolder: e.target.value },
                    }))
                  }
                  placeholder="导出子目录名（默认 Forma）"
                  className={`${inputCls} font-mono`}
                />
                <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer px-1">
                  <input
                    type="checkbox"
                    checked={settings.obsidianSync.importMarkdownToKnowledge}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        obsidianSync: {
                          ...prev.obsidianSync,
                          importMarkdownToKnowledge: e.target.checked,
                        },
                      }))
                    }
                    className="rounded accent-blue-600"
                  />
                  同步导入笔记库的 .md 到知识库
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const nativeRes = await inspectNativeObsidianVault(settings.obsidianSync.vaultPath);
                    if (nativeRes) {
                      setObsidianTestMsg({ ok: nativeRes.ok, text: nativeRes.message });
                      return;
                    }
                    const res = await obsidianSyncPlugin.testConnection({
                      ...settings.obsidianSync,
                      serverSync: settings.serverSync,
                    });
                    setObsidianTestMsg({ ok: res.ok, text: res.message });
                  }}
                  className="rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-3 py-1.5 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  扫描笔记库
                </button>
                <button
                  type="button"
                  disabled={syncStatus.busy}
                  onClick={() => onRunSync('sync-obsidian')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  <BookMarked className="h-3.5 w-3.5" />
                  立即双向同步
                </button>
              </div>
              {obsidianTestMsg && (
                <p
                  className={`flex items-center gap-1.5 text-xs ${
                    obsidianTestMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  {obsidianTestMsg.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                  {obsidianTestMsg.text}
                </p>
              )}
            </section>
          </motion.div>
        )}

        {/* SECTION: MOBILE CONNECT & QR PAIRING */}
        {section === 'mobile' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <MobileConnectPanel
              settings={settings}
              canInstallPwa={canInstallPwa}
              onInstallPwa={() => onInstallPwa?.()}
            />
          </motion.div>
        )}

        {/* SECTION: PLUGINS */}
        {section === 'plugins' && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 space-y-4 shadow-xs">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                  已注册同步插件（SyncPlugin）
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  所有同步后端均遵循 <code className="font-mono">@forma/core</code> 统一插件协议，社区可按同一接口扩展 S3/R2、Syncthing 或自定义云存储。
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {pluginRegistry.listSyncPlugins().map((plugin) => (
                  <div
                    key={plugin.id}
                    className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.025] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-sky-400">
                        {plugin.id}
                      </span>
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                        已装载
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {plugin.name}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {plugin.description}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    可视化组件插件市场与生态中心（.forma-plugin.json）
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    插件可绑定交互画布、状态持久化（<code className="font-mono">window.forma.saveState</code>）、自定义 <code className="font-mono">/</code> 斜杠指令与声明式 Agent 工具。
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    导入 JSON
                    <input
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        handleImportPluginRaw(await file.text());
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      showPluginCreator ? setShowPluginCreator(false) : openPluginEditor()
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {showPluginCreator ? '收起编辑器' : '自建组件插件'}
                  </button>
                </div>
              </div>

              {/* Install community plugin from remote URL */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.025] p-2.5">
                <Globe className="h-4 w-4 shrink-0 text-zinc-400 ml-1" />
                <input
                  type="url"
                  value={pluginImportUrl}
                  onChange={(e) => setPluginImportUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleInstallPluginFromUrl();
                    }
                  }}
                  placeholder="粘贴社区插件 .forma-plugin.json 直链 URL（如 GitHub Raw）一键安装..."
                  className="min-w-[200px] flex-1 bg-transparent text-xs text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none font-mono"
                />
                <button
                  type="button"
                  disabled={pluginImportBusy || !pluginImportUrl.trim()}
                  onClick={() => void handleInstallPluginFromUrl()}
                  className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 py-1.5 text-[11px] font-semibold text-white dark:text-zinc-900 disabled:opacity-40 cursor-pointer"
                >
                  {pluginImportBusy ? '安装中...' : '从 URL 安装'}
                </button>
              </div>

              {pluginMsg && (
                <p
                  className={`flex items-center gap-1.5 text-xs ${
                    pluginMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                  }`}
                >
                  {pluginMsg.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0" />
                  )}
                  {pluginMsg.text}
                </p>
              )}

              {/* Category Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `全部官方插件 (${PLUGIN_MARKETPLACE_TEMPLATES.length})` },
                    {
                      id: 'learning',
                      label: `学习工具 (${PLUGIN_MARKETPLACE_TEMPLATES.filter((t) => t.category === 'learning').length})`,
                    },
                    {
                      id: 'assistant',
                      label: `个人助手 (${PLUGIN_MARKETPLACE_TEMPLATES.filter((t) => t.category === 'assistant').length})`,
                    },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPluginCategory(cat.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      pluginCategory === cat.id
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-black/[0.045] text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300 hover:bg-black/[0.08]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Official Marketplace Templates */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {PLUGIN_MARKETPLACE_TEMPLATES.filter(
                  (tpl) => pluginCategory === 'all' || tpl.category === pluginCategory,
                ).map((tpl) => {
                  const installed = userPlugins.find((p) => !p.deletedAt && p.id === tpl.id);
                  return (
                    <div
                      key={tpl.id}
                      className="flex flex-col justify-between rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.025] p-3.5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              {tpl.name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-400">
                              <span>v{tpl.version || '1.0.0'}</span>
                              <span>·</span>
                              <span>{tpl.author || 'Forma Official'}</span>
                              {tpl.slashCommands?.map((sc) => (
                                <span
                                  key={sc.cmd}
                                  className="rounded bg-blue-500/10 px-1.5 py-0.2 font-mono text-blue-700 dark:text-sky-300"
                                >
                                  {sc.cmd}
                                </span>
                              ))}
                            </div>
                          </div>
                          <span className="shrink-0 rounded-md bg-black/[0.05] dark:bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                            iui:{tpl.widgetType}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {tpl.description}
                        </p>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewPlugin({
                              plugin: { ...tpl, enabled: true },
                              sampleData: tpl.sampleData ?? { title: tpl.name },
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-black/[0.08] dark:border-white/[0.1] px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          预览
                        </button>
                        {installed ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onToggleUserPlugin(installed.id)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                                installed.enabled
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-black/[0.06] text-zinc-500 dark:bg-white/[0.08]'
                              }`}
                            >
                              {installed.enabled ? '已启用' : '已停用'}
                            </button>
                            <button
                              type="button"
                              onClick={() => exportPluginPackage(installed)}
                              className="rounded-lg p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
                              title="导出 .forma-plugin.json"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteUserPlugin(installed.id)}
                              className="ml-auto rounded-lg p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                              title="卸载"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onUpsertUserPlugin({ ...tpl, enabled: true })}
                            className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 py-1 text-[11px] font-semibold text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            一键安装启用
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Custom installed user plugins (non-template) */}
              {userPlugins.filter(
                (p) => !p.deletedAt && !PLUGIN_MARKETPLACE_TEMPLATES.some((t) => t.id === p.id),
              ).length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="text-xs font-medium text-zinc-500">已安装的自定义 / 社区插件</div>
                  {userPlugins
                    .filter(
                      (p) =>
                        !p.deletedAt && !PLUGIN_MARKETPLACE_TEMPLATES.some((t) => t.id === p.id),
                    )
                    .map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/[0.06] dark:border-white/[0.08] px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {p.name}
                          </span>
                          <span className="ml-2 font-mono text-[11px] text-blue-600 dark:text-sky-400">
                            iui:{p.widgetType}
                          </span>
                          {p.slashCommands?.map((sc) => (
                            <span
                              key={sc.cmd}
                              className="ml-1.5 rounded bg-black/[0.05] dark:bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500"
                            >
                              {sc.cmd}
                            </span>
                          ))}
                          {p.tools && p.tools.length > 0 && (
                            <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-700 dark:text-amber-300">
                              <Terminal className="h-2.5 w-2.5" />
                              {p.tools.length} Tool
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPlugin({
                                plugin: p,
                                sampleData: p.sampleData ?? { title: p.name },
                              })
                            }
                            className="rounded-lg p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
                            title="预览"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openPluginEditor(p)}
                            className="rounded-lg p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
                            title="编辑"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportPluginPackage(p)}
                            className="rounded-lg p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
                            title="导出 .forma-plugin.json"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleUserPlugin(p.id)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] cursor-pointer ${
                              p.enabled
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-black/[0.05] dark:bg-white/[0.08] text-zinc-500'
                            }`}
                          >
                            {p.enabled ? '已启用' : '已停用'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteUserPlugin(p.id)}
                            className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                            title="卸载"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {/* Inline Custom Plugin Creator / Editor */}
              {showPluginCreator && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleanType = newPluginType.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
                    if (!cleanType || !newPluginName.trim()) return;
                    let parsedSample: unknown = undefined;
                    if (newPluginSampleJson.trim()) {
                      try {
                        parsedSample = JSON.parse(newPluginSampleJson);
                      } catch {
                        setPluginMsg({ ok: false, text: '示例数据 JSON 格式有误，请检查括号与引号。' });
                        return;
                      }
                    }
                    const cleanSlash = newPluginSlashCmd.trim();
                    const slashCommands = cleanSlash
                      ? [
                          {
                            cmd: cleanSlash.startsWith('/') ? cleanSlash : `/${cleanSlash}`,
                            title: newPluginName.trim(),
                            desc: newPluginDesc.trim() || `调用 iui:${cleanType}`,
                            prefix:
                              newPluginSlashPrefix.trim() ||
                              `请用 ${newPluginName.trim()}（iui:${cleanType}）帮我处理：`,
                          },
                        ]
                      : undefined;
                    const cleanTool = newPluginToolName.trim().replace(/[^a-zA-Z0-9_-]/g, '');
                    const tools = cleanTool
                      ? [
                          {
                            name: cleanTool,
                            description: newPluginToolDesc.trim() || `调用插件 ${newPluginName.trim()} 工具`,
                            endpointUrl: newPluginToolUrl.trim() || undefined,
                            method: 'GET' as const,
                          },
                        ]
                      : undefined;

                    onUpsertUserPlugin({
                      id: editingPluginId || `user-plugin-${cleanType}-${Date.now().toString(36)}`,
                      name: newPluginName.trim(),
                      version: '1.0.0',
                      author: 'Custom',
                      category: 'custom',
                      widgetType: cleanType,
                      description: newPluginDesc.trim() || '自定义组件插件',
                      enabled: true,
                      promptInstruction:
                        newPluginPrompt.trim() ||
                        `Emit valid JSON for ${newPluginName.trim()} inside \`\`\`iui:${cleanType}`,
                      templateHtml: newPluginHtml,
                      sampleData: parsedSample,
                      slashCommands,
                      tools,
                    });
                    setPluginMsg({ ok: true, text: `插件「${newPluginName.trim()}」已保存并生效。` });
                    setEditingPluginId(null);
                    setShowPluginCreator(false);
                  }}
                  className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-[#FAFAF8] dark:bg-white/[0.02] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      {editingPluginId ? '编辑组件插件' : '创建新组件插件'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        let sample: unknown = { title: newPluginName || '预览' };
                        try {
                          if (newPluginSampleJson.trim()) sample = JSON.parse(newPluginSampleJson);
                        } catch {
                          // fallback
                        }
                        setPreviewPlugin({
                          plugin: {
                            id: editingPluginId || 'preview-draft',
                            name: newPluginName || '草稿插件',
                            widgetType: newPluginType || 'draft',
                            description: newPluginDesc || '',
                            enabled: true,
                            promptInstruction: newPluginPrompt,
                            templateHtml: newPluginHtml,
                          },
                          sampleData: sample,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-black/[0.08] dark:border-white/[0.1] px-2.5 py-1 text-[11px] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] cursor-pointer"
                    >
                      <Eye className="h-3 w-3" />
                      实时预览草稿
                    </button>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={newPluginName}
                      onChange={(e) => setNewPluginName(e.target.value)}
                      placeholder="插件名称（如 单词词根拆解卡）"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      required
                      value={newPluginType}
                      onChange={(e) => setNewPluginType(e.target.value)}
                      placeholder="区块标识（英文，如 vocab-root）"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <input
                    type="text"
                    value={newPluginDesc}
                    onChange={(e) => setNewPluginDesc(e.target.value)}
                    placeholder="一句话描述用途"
                    className={inputCls}
                  />
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      value={newPluginSlashCmd}
                      onChange={(e) => setNewPluginSlashCmd(e.target.value)}
                      placeholder="可选 / 斜杠指令（如 /mycard）"
                      className={`${inputCls} font-mono text-xs`}
                    />
                    <input
                      type="text"
                      value={newPluginSlashPrefix}
                      onChange={(e) => setNewPluginSlashPrefix(e.target.value)}
                      placeholder="斜杠触发填充语（可选）"
                      className={`${inputCls} text-xs`}
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={newPluginPrompt}
                    onChange={(e) => setNewPluginPrompt(e.target.value)}
                    placeholder="给大模型的 JSON 格式说明（Prompt Instruction）"
                    className={`${inputCls} font-mono text-xs`}
                  />
                  <textarea
                    rows={4}
                    value={newPluginHtml}
                    onChange={(e) => setNewPluginHtml(e.target.value)}
                    placeholder="沙箱渲染 HTML 模板（可用 window.__FORMA_DATA__、window.__FORMA_STATE__、window.forma.saveState()、window.forma.ask()）"
                    className={`${inputCls} font-mono text-xs`}
                  />
                  <textarea
                    rows={3}
                    value={newPluginSampleJson}
                    onChange={(e) => setNewPluginSampleJson(e.target.value)}
                    placeholder="示例预览 JSON（可选，用于点击「预览」即时测试）"
                    className={`${inputCls} font-mono text-xs`}
                  />
                  <details className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] px-3 py-2">
                    <summary className="cursor-pointer text-[11.5px] font-medium text-zinc-600 dark:text-zinc-300">
                      高级：绑定声明式 Agent HTTP 工具（可选，供 AI 自主调用）
                    </summary>
                    <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        value={newPluginToolName}
                        onChange={(e) => setNewPluginToolName(e.target.value)}
                        placeholder="工具名（如 lookup_dict）"
                        className={`${inputCls} font-mono text-xs`}
                      />
                      <input
                        type="text"
                        value={newPluginToolDesc}
                        onChange={(e) => setNewPluginToolDesc(e.target.value)}
                        placeholder="工具用途描述"
                        className={`${inputCls} text-xs`}
                      />
                      <input
                        type="url"
                        value={newPluginToolUrl}
                        onChange={(e) => setNewPluginToolUrl(e.target.value)}
                        placeholder="https://api.example.com/search"
                        className={`${inputCls} font-mono text-xs`}
                      />
                    </div>
                  </details>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 cursor-pointer"
                    >
                      {editingPluginId ? '更新插件' : '保存并立即启用插件'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPluginId(null);
                        setShowPluginCreator(false);
                      }}
                      className="rounded-xl px-3 py-2 text-xs text-zinc-500 cursor-pointer"
                    >
                      取消
                    </button>
                  </div>
                </form>
              )}

              <div className="border-t border-black/[0.06] dark:border-white/[0.07] pt-3">
                <div className="mb-2 text-xs font-medium text-zinc-500">
                  全部内置组件（12）与已启用插件
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(BUILTIN_WIDGET_SCHEMAS).map((name) => (
                    <span
                      key={name}
                      className="rounded-full border border-black/[0.07] dark:border-white/[0.09] bg-[#FAFAF8] dark:bg-white/[0.03] px-3 py-1 font-mono text-[11px] text-zinc-700 dark:text-zinc-200"
                    >
                      iui:{name}
                    </span>
                  ))}
                  {userPlugins
                    .filter((p) => !p.deletedAt && p.enabled)
                    .map((up) => (
                      <span
                        key={up.id}
                        className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 font-mono text-[11px] text-blue-700 dark:text-sky-300"
                      >
                        plugin:{up.widgetType}
                      </span>
                    ))}
                </div>
              </div>
            </section>
          </motion.div>
        )}

        {/* SECTION: GENERAL */}
        {section === 'general' && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 space-y-5 shadow-xs"
          >
            {/* Native Tauri v2 Runtime Status Banner */}
            <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.025] p-4">
              <div className="flex items-center gap-2.5">
                <Monitor className="h-4 w-4 text-blue-600 dark:text-sky-400 shrink-0" />
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {tauriInfo
                    ? `Tauri v2 原生客户端运行中（${tauriInfo.os} / ${tauriInfo.arch} · v${tauriInfo.version}）`
                    : '当前运行在浏览器 / PWA 模式（可随时用 Tauri v2 启动原生 Windows / Android 端）'}
                </div>
              </div>
              {tauriInfo ? (
                <div className="mt-2 space-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {tauriInfo.globalShortcut && (
                    <div>
                      全局快速唤起快捷键：<kbd className="rounded bg-black/[0.06] dark:bg-white/[0.1] px-1.5 py-0.5 font-mono">{tauriInfo.globalShortcut}</kbd> · 点击关闭自动最小化至系统托盘
                    </div>
                  )}
                  <div className="font-mono break-all">
                    原生本地数据目录：{tauriInfo.appDataDir}
                  </div>
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  执行 <code className="font-mono">npm run dev:tauri</code> 体验 Windows 原生托盘、Alt+Space 全局呼出、系统通知与免服务直连 Obsidian。
                </p>
              )}
            </div>

            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">主题风格</h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                暖纸白（浅色）与黑曜石（深色）均与交互沙箱画布自动联动。
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(
                  [
                    { id: 'system', label: '跟随系统' },
                    { id: 'light', label: '暖纸浅色' },
                    { id: 'dark', label: '黑曜石深色' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings((prev) => ({ ...prev, theme: item.id }))
                    }
                    className={`rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                      settings.theme === item.id
                        ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                        : 'border-black/[0.08] dark:border-white/[0.1] text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-black/[0.06] dark:border-white/[0.07] pt-5">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">本地 JSON 备份与迁移</h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                所有对话、交互组件状态、闪卡与错题本完全本地掌控，可随时无损导出。
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-3.5 py-2 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  导出完整备份
                </button>
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-3.5 py-2 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  导入恢复
                  <input
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        onImportJson(await file.text());
                        setBackupMsg('备份导入成功！');
                      } catch (err) {
                        setBackupMsg(`导入失败：${err instanceof Error ? err.message : String(err)}`);
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              {backupMsg && (
                <p className="mt-2 text-xs text-blue-600 dark:text-sky-400">{backupMsg}</p>
              )}
            </div>
          </motion.section>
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
                    className="w-full max-w-2xl max-h-[86vh] overflow-y-auto rounded-3xl border border-black/[0.08] dark:border-white/[0.12] bg-[#F6F6F3] dark:bg-[#0E1015] p-5 shadow-2xl"
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        实时沙箱预览：{previewPlugin.plugin.name}
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewPlugin(null)}
                        className="rounded-xl p-1.5 text-zinc-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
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
                      isDark={isDark}
                    />
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body,
          )}
      </div>
    </div>
  );
};
