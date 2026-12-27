import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookMarked,
  CheckCircle2,
  Cloud,
  Download,
  FolderOpen,
  GitBranch,
  HardDrive,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Server,
  Sliders,
  Smartphone,
  Trash2,
  Upload,
  Wrench,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  BUILTIN_STUDIO_THEMES,
  DEEPSEEK_DEFAULT_BASE_URL,
  DEEPSEEK_MODELS,
  type AppSettings,
  type StudioThemePreset,
  type UserComponentPlugin,
  type WorkspaceSnapshot,
} from '@forma/core';
import { FormaLogo } from './FormaLogo.js';
import { MobileConnectPanel } from './MobileConnectPanel.js';
import {
  getTauriRuntimeInfo,
  inspectNativeObsidianVault,
  isTauriDesktop,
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
  userPlugins: UserComponentPlugin[];
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  syncStatus: { busy: boolean; message?: string; error?: string; lastSyncedAt?: string };
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onSaveProviderProfile?: (name: string) => void;
  onApplyProviderProfile?: (profileId: string) => void;
  onDeleteProviderProfile?: (profileId: string) => void;
  onRunSync: (pluginId: 'sync-server' | 'sync-git' | 'sync-webdav' | 'sync-obsidian') => void;
  onImportJson: (raw: string) => void;
}

type SettingsSection = 'model' | 'sync' | 'mobile' | 'general';
type SyncBackendTab = 'server' | 'git' | 'webdav' | 'obsidian';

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

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: React.ReactNode;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="inline-flex min-h-11 items-center gap-3 text-left text-xs text-zinc-700 dark:text-zinc-200 cursor-pointer select-none"
  >
    <span
      className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-blue-600 dark:bg-sky-500' : 'bg-black/[0.15] dark:bg-white/[0.16]'
      }`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-[19px]' : 'translate-x-[3px]'
        }`}
      />
    </span>
    <span className="leading-snug">{label}</span>
  </button>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  workspace,
  userPlugins,
  canInstallPwa = false,
  onInstallPwa,
  syncStatus,
  onUpdateSettings,
  onSaveProviderProfile,
  onApplyProviderProfile,
  onDeleteProviderProfile,
  onRunSync,
  onImportJson,
}) => {
  const [section, setSection] = useState<SettingsSection>('model');
  const [activeSyncTab, setActiveSyncTab] = useState<SyncBackendTab>(() =>
    settings.gitSync.enabled
      ? 'git'
      : settings.webdavSync.enabled
        ? 'webdav'
        : settings.obsidianSync.enabled
          ? 'obsidian'
          : 'server',
  );
  const [tauriInfo, setTauriInfo] = useState<TauriRuntimeInfo | null>(null);

  useEffect(() => {
    void getTauriRuntimeInfo().then(setTauriInfo);
  }, []);

  const [apiTestMsg, setApiTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [apiTesting, setApiTesting] = useState(false);
  const [serverTestMsg, setServerTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [gitTestMsg, setGitTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [webdavTestMsg, setWebdavTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [obsidianTestMsg, setObsidianTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [profileNameDraft, setProfileNameDraft] = useState('');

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
        setApiTestMsg({ ok: true, text: `连接正常，模型 ${settings.provider.model} 可用。` });
      } else if (res.status === 401 || res.status === 403) {
        setApiTestMsg({ ok: false, text: `鉴权失败 (${res.status})：请检查 API Key 是否正确或账户余额是否充足。` });
      } else if (res.status === 404) {
        setApiTestMsg({ ok: false, text: `接口或模型不存在 (404)：请检查 Base URL 与模型名称。` });
      } else {
        const txt = await res.text().catch(() => res.statusText);
        setApiTestMsg({ ok: false, text: `HTTP ${res.status}: ${txt.slice(0, 140)}` });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setApiTestMsg({
        ok: false,
        text: /fetch/i.test(msg)
          ? '无法连接接口，请检查网络、代理设置或 Base URL 是否可访问。'
          : `请求失败：${msg}`,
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
    { id: 'model', label: '模型', icon: <KeyRound className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'sync', label: '云同步', icon: <Cloud className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'mobile', label: '手机配对', icon: <Smartphone className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'general', label: '通用外观', icon: <Sliders className="h-3.5 w-3.5 shrink-0" /> },
  ];

  const desktopNative = isTauriDesktop();
  const inputCls =
    'min-h-11 w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#FAFAF8] dark:bg-white/[0.03] px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:border-blue-500/60 dark:focus:border-sky-400/60 focus:outline-none transition-colors';

  return (
    <div className="h-full overflow-y-auto px-4 py-4 md:py-6 sm:px-8 safe-pb">
      <div className="mx-auto max-w-3xl space-y-5 md:space-y-6 pb-10">
        <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 md:gap-4">
          <div className="hidden md:block">
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-50">
              设置
            </h1>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              配置模型接口、全局指令、跨端云同步与外观主题。
            </p>
          </div>

          {/* Single-row responsive segmented control */}
          <div className="flex w-full md:w-auto overflow-x-auto no-scrollbar rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[#EFEFEA] dark:bg-white/[0.04] p-1">
            {tabs.map((t) => {
              const active = section === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSection(t.id)}
                  className={`relative flex-1 md:flex-initial inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl px-2.5 sm:px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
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
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[var(--forma-surface)] p-5 space-y-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                模型与 API 接口
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                支持 DeepSeek 官方及任意 OpenAI 兼容服务（Ollama、硅基流动、OpenRouter 等）。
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
                    DeepSeek 官方 API
                  </option>
                  <option value="openai-compatible" className="bg-white dark:bg-[#16181D]">
                    自定义 OpenAI 兼容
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

            <div className="border-t border-black/[0.06] dark:border-white/[0.07] pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <ToggleSwitch
                checked={settings.enableAgentTools}
                onChange={(checked) =>
                  onUpdateSettings((prev) => ({ ...prev, enableAgentTools: checked }))
                }
                label={
                  <span className="inline-flex items-center gap-1.5">
                    <Wrench className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                    启用 Agent 自主工具调用（记偏好、查知识库、建闪卡）
                  </span>
                }
              />

              <button
                type="button"
                disabled={apiTesting}
                onClick={() => void testModelApi()}
                className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-4 py-2 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-50 cursor-pointer"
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

            {/* Local Multi-Provider Profile Switcher */}
            {onSaveProviderProfile && onApplyProviderProfile && onDeleteProviderProfile && (
              <div className="border-t border-black/[0.06] dark:border-white/[0.07] pt-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      多服务商配置档案（秒切 DeepSeek / Ollama / OpenRouter，密钥仅留本机）
                    </h3>
                    <p className="text-[11px] text-zinc-500">
                      将上方配置存为独立档案，之后可在设置或对话栏一键切换而不会覆盖已有 API Key。
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={profileNameDraft}
                    onChange={(e) => setProfileNameDraft(e.target.value)}
                    placeholder="档案名称（如：DeepSeek 官方 / 家里 Ollama）"
                    className={inputCls}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!profileNameDraft.trim()) return;
                      onSaveProviderProfile(profileNameDraft);
                      setProfileNameDraft('');
                    }}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    保存当前档案
                  </button>
                </div>
                {(settings.providerProfiles ?? []).length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(settings.providerProfiles ?? []).map((prof) => {
                      const active = settings.activeProviderProfileId === prof.id;
                      return (
                        <div
                          key={prof.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                            active
                              ? 'border-blue-500/50 bg-blue-500/[0.06] dark:border-sky-400/50 dark:bg-sky-400/[0.08]'
                              : 'border-black/[0.07] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.025]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onApplyProviderProfile(prof.id)}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                {prof.name}
                              </span>
                              {active && (
                                <span className="rounded-full bg-blue-600/15 dark:bg-sky-400/20 px-1.5 py-0.5 text-[9.5px] font-semibold text-blue-700 dark:text-sky-300">
                                  当前
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate font-mono text-[10.5px] text-zinc-500">
                              {prof.model} · {prof.baseUrl.replace(/^https?:\/\//, '')}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProviderProfile(prof.id)}
                            className="rounded-lg p-1 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                            title="删除档案"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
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
            <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[var(--forma-surface)] p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-zinc-500" />
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      自动同步
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      编辑后自动静默同步，切回窗口自动拉取最新数据。
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={settings.autoSync.enabled}
                  onChange={(checked) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      autoSync: { ...prev.autoSync, enabled: checked },
                    }))
                  }
                  label={<span className="font-medium">启用自动同步</span>}
                />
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
                  <div className="flex items-end">
                    <ToggleSwitch
                      checked={settings.autoSync.syncOnFocus}
                      onChange={(checked) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          autoSync: { ...prev.autoSync, syncOnFocus: checked },
                        }))
                      }
                      label="切回应用自动拉取"
                    />
                  </div>
                </div>
              )}
            </section>

            {/* Clean Sync Provider Picker (only displays selected backend form) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  {
                    id: 'server',
                    label: '自建 IPv6 服务',
                    sub: '云服 / 家用电脑',
                    configured: Boolean(settings.serverSync.serverUrl.trim()),
                    icon: <Server className="h-3.5 w-3.5" />,
                  },
                  {
                    id: 'git',
                    label: 'Git 仓库',
                    sub: 'GitHub / 本机 Git',
                    configured: Boolean(settings.gitSync.enabled),
                    icon: <GitBranch className="h-3.5 w-3.5" />,
                  },
                  {
                    id: 'webdav',
                    label: 'WebDAV 云盘',
                    sub: '坚果云 / Alist',
                    configured: Boolean(settings.webdavSync.enabled),
                    icon: <HardDrive className="h-3.5 w-3.5" />,
                  },
                  {
                    id: 'obsidian',
                    label: 'Obsidian 库',
                    sub: '本地 .md 双向',
                    configured: Boolean(settings.obsidianSync.enabled),
                    icon: <BookMarked className="h-3.5 w-3.5" />,
                  },
                ] as const
              ).map((item) => {
                const active = activeSyncTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSyncTab(item.id)}
                    className={`flex flex-col items-start rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                        : 'border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] text-zinc-700 dark:text-zinc-200 hover:border-black/[0.16] dark:hover:border-white/[0.18]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      {item.icon}
                      {item.configured && (
                        <span
                          className={`h-2 w-2 rounded-full ${
                            active ? 'bg-emerald-400 dark:bg-emerald-600' : 'bg-emerald-500'
                          }`}
                        />
                      )}
                    </div>
                    <div className="mt-2 text-xs font-semibold">{item.label}</div>
                    <div className={`text-[10px] mt-0.5 ${active ? 'opacity-75' : 'text-zinc-400'}`}>
                      {item.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Plugin 1: Self-hosted Server (IPv6 / Cloud VPS) */}
            {activeSyncTab === 'server' && (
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

              <ToggleSwitch
                checked={settings.serverSync.useServerForChat}
                onChange={(checked) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    connectionMode: checked ? 'server' : prev.connectionMode,
                    serverSync: { ...prev.serverSync, useServerForChat: checked },
                  }))
                }
                label="对话也经由自建服务端转发（服务端配置 Key 后手机免填）"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await serverSyncPlugin.testConnection(settings.serverSync);
                      setServerTestMsg({ ok: res.ok, text: res.message });
                    } catch (err) {
                      setServerTestMsg({
                        ok: false,
                        text: `连接失败：${err instanceof Error ? err.message : String(err)}`,
                      });
                    }
                  }}
                  className="min-h-11 sm:min-h-10 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-4 py-2 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  测试连接
                </button>
                <button
                  type="button"
                  disabled={syncStatus.busy}
                  onClick={() => onRunSync('sync-server')}
                  className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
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
            )}

            {/* Plugin 2: Git Sync */}
            {activeSyncTab === 'git' && (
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
                    try {
                      const res = await gitSyncPlugin.testConnection({
                        ...settings.gitSync,
                        serverSync: settings.serverSync,
                      });
                      setGitTestMsg({ ok: res.ok, text: res.message });
                    } catch (err) {
                      setGitTestMsg({
                        ok: false,
                        text: `检查失败：${err instanceof Error ? err.message : String(err)}`,
                      });
                    }
                  }}
                  className="min-h-11 sm:min-h-10 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-4 py-2 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  检查仓库
                </button>
                <button
                  type="button"
                  disabled={syncStatus.busy}
                  onClick={() => onRunSync('sync-git')}
                  className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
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
            )}

            {/* Plugin 3: WebDAV Sync (Jianguoyun / Nextcloud / Alist) */}
            {activeSyncTab === 'webdav' && (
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

              <ToggleSwitch
                checked={settings.webdavSync.useServerProxy}
                onChange={(checked) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    webdavSync: { ...prev.webdavSync, useServerProxy: checked },
                  }))
                }
                label="通过自建 Forma Server 代理 WebDAV 请求（避免跨域拦截）"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await webdavSyncPlugin.testConnection({
                        ...settings.webdavSync,
                        serverSync: settings.serverSync,
                      });
                      setWebdavTestMsg({ ok: res.ok, text: res.message });
                    } catch (err) {
                      setWebdavTestMsg({
                        ok: false,
                        text: `测试失败：${err instanceof Error ? err.message : String(err)}`,
                      });
                    }
                  }}
                  className="min-h-11 sm:min-h-10 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-4 py-2 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  测试 WebDAV
                </button>
                <button
                  type="button"
                  disabled={syncStatus.busy}
                  onClick={() => onRunSync('sync-webdav')}
                  className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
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
            )}

            {/* Plugin 4: Obsidian / Local Markdown Vault Sync */}
            {activeSyncTab === 'obsidian' && (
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
                    {desktopNative
                      ? '桌面端免服务直连本地文件系统：自动扫描 .md 笔记进知识库，并把错题本/闪卡/记忆导出为带 YAML 头的 Markdown。'
                      : '通过自建 Forma Server 自动扫描 .md 笔记进知识库，并把错题本/闪卡/记忆导出为带 YAML 头的 Markdown。'}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2 flex flex-col sm:flex-row gap-2">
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
                  {desktopNative && (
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
                      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-4 py-2 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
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
                <ToggleSwitch
                  checked={settings.obsidianSync.importMarkdownToKnowledge}
                  onChange={(checked) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      obsidianSync: {
                        ...prev.obsidianSync,
                        importMarkdownToKnowledge: checked,
                      },
                    }))
                  }
                  label="同步导入笔记库的 .md 到知识库"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if (desktopNative) {
                        const nativeRes = await inspectNativeObsidianVault(
                          settings.obsidianSync.vaultPath,
                        );
                        if (nativeRes) {
                          setObsidianTestMsg({ ok: nativeRes.ok, text: nativeRes.message });
                          return;
                        }
                      }
                      const res = await obsidianSyncPlugin.testConnection({
                        ...settings.obsidianSync,
                        serverSync: settings.serverSync,
                      });
                      setObsidianTestMsg({ ok: res.ok, text: res.message });
                    } catch (err) {
                      setObsidianTestMsg({
                        ok: false,
                        text: `扫描失败：${err instanceof Error ? err.message : String(err)}`,
                      });
                    }
                  }}
                  className="min-h-11 sm:min-h-10 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-4 py-2 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  扫描笔记库
                </button>
                <button
                  type="button"
                  disabled={syncStatus.busy}
                  onClick={() => onRunSync('sync-obsidian')}
                  className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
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
            )}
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

        {/* SECTION: GENERAL */}
        {section === 'general' && (
          <motion.section
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[var(--forma-surface)] p-5 space-y-5"
          >
            {/* Global Custom Instructions (like ChatGPT Custom Instructions) */}
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                自定义全局指令
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                设定你希望 AI 默认遵守的表达风格、语言习惯或输出偏好。
              </p>
              <textarea
                rows={3}
                value={settings.customInstructions ?? ''}
                onChange={(e) =>
                  onUpdateSettings((prev) => ({ ...prev, customInstructions: e.target.value }))
                }
                placeholder="例如：回答尽量直接精炼、少废话；代码默认使用 TypeScript 严格模式；遇到英文专有名词附带中文注释..."
                className={`${inputCls} mt-2.5 leading-relaxed`}
              />
            </div>

            {/* Native Tauri v2 Runtime Status Banner */}
            <div className="border-t border-black/[0.06] dark:border-white/[0.07] pt-5">
            <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.025] p-4">
              <div className="flex items-center gap-3">
                <FormaLogo className="h-9 w-9 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {tauriInfo
                      ? `Forma 原生客户端（${tauriInfo.os} / ${tauriInfo.arch} · v${tauriInfo.version}）`
                      : '当前运行在浏览器 / PWA 模式（支持 Windows 与 Android 原生客户端）'}
                  </div>
                  {tauriInfo ? (
                    <div className="mt-1 space-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {tauriInfo.globalShortcut && (
                        <div>
                          全局唤起：<kbd className="rounded bg-black/[0.06] dark:bg-white/[0.1] px-1.5 py-0.5 font-mono">{tauriInfo.globalShortcut}</kbd> · 关闭自动最小化至托盘
                        </div>
                      )}
                      <div className="font-mono break-all">
                        本地数据目录：{tauriInfo.appDataDir}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      启动桌面端可体验系统托盘、全局快捷键唤起、原生通知与免服务直连 Obsidian。
                    </p>
                  )}
                </div>
              </div>
            </div>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">明暗模式</h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                所有浅色与深色配色均与交互沙箱画布自动联动。
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(
                  [
                    { id: 'system', label: '跟随系统' },
                    { id: 'light', label: '浅色模式' },
                    { id: 'dark', label: '深色模式' },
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
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Studio 视觉主题画廊（支持社区主题插件扩展）
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                点击即时切换整套画布、侧栏、氛围柔光与控件强调色。
              </p>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ...BUILTIN_STUDIO_THEMES,
                  ...userPlugins
                    .filter((p) => !p.deletedAt && p.enabled && p.themePreset)
                    .map(
                      (p): StudioThemePreset => ({
                        id: `plugin:${p.id}`,
                        name: p.themePreset!.name,
                        tagline: p.themePreset!.tagline || `插件主题 · ${p.name}`,
                        swatches: p.themePreset!.swatches,
                        light: p.themePreset!.light,
                        dark: p.themePreset!.dark,
                      }),
                    ),
                ].map((preset) => {
                  const active = (settings.themePreset || 'alabaster') === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings((prev) => ({ ...prev, themePreset: preset.id }))
                      }
                      className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-blue-600/60 dark:border-sky-400/60 bg-blue-500/[0.06] dark:bg-sky-400/[0.08] ring-1 ring-blue-500/20'
                          : 'border-black/[0.07] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.025] hover:border-black/[0.18] dark:hover:border-white/[0.18]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {preset.swatches.map((hex, i) => (
                            <span
                              key={i}
                              style={{ backgroundColor: hex }}
                              className="h-4 w-4 rounded-full border border-black/15 dark:border-white/20 shadow-2xs"
                            />
                          ))}
                        </div>
                        {active && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                        )}
                      </div>
                      <div className="mt-2.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {preset.name}
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-zinc-500 dark:text-zinc-400">
                        {preset.tagline}
                      </div>
                    </button>
                  );
                })}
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
                  className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-4 py-2 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  导出完整备份
                </button>
                <label className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.1] px-4 py-2 text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer">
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

            <div className="border-t border-black/[0.06] dark:border-white/[0.07] pt-5">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                快捷键与跨端手势速查
              </h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 text-xs">
                {[
                  ['Ctrl / Cmd + K', '全局搜索对话、知识库、主题、模板与命令'],
                  ['Ctrl / Cmd + B', '折叠或展开侧边栏进入沉浸模式'],
                  [tauriInfo?.globalShortcut || 'Alt + Shift + Space', 'Windows 桌面端全局一键唤起 / 隐藏'],
                  ['/ 斜杠指令', '在对话框快速召唤 15 款内置组件或插件'],
                  ['Ctrl + V / 拖放', '直接粘贴题目截图或拖入 PDF/代码文档'],
                  ['Android 手势', '滑关侧栏 · 闪卡右滑记得 / 左滑忘了'],
                ].map(([k, desc]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8] dark:bg-white/[0.025] px-3 py-2"
                  >
                    <kbd className="shrink-0 rounded-md border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#14161D] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-zinc-800 dark:text-zinc-200">
                      {k}
                    </kbd>
                    <span className="text-right text-[11px] text-zinc-500 dark:text-zinc-400">
                      {desc}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </motion.section>
        )}
      </div>
    </div>
  );
};
