import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Globe, QrCode, RefreshCw, Smartphone, Wifi } from 'lucide-react';
import type { AppSettings } from '@forma/core';

interface NetworkInfo {
  port: number;
  lanIpv4: string[];
  publicIpv6: string[];
  hasAuthToken: boolean;
  hasServerApiKey: boolean;
}

export interface MobilePairPayload {
  serverUrl: string;
  authToken?: string;
  useServerForChat: boolean;
  enableAutoSync: boolean;
}

export function encodePairingHash(payload: MobilePairPayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePairingHash(encoded: string): MobilePairPayload | null {
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const bin = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<MobilePairPayload>;
    if (!parsed.serverUrl || typeof parsed.serverUrl !== 'string') return null;
    return {
      serverUrl: parsed.serverUrl,
      authToken: typeof parsed.authToken === 'string' ? parsed.authToken : '',
      useServerForChat: Boolean(parsed.useServerForChat),
      enableAutoSync: parsed.enableAutoSync !== false,
    };
  } catch {
    return null;
  }
}

interface MobileConnectPanelProps {
  settings: AppSettings;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

export const MobileConnectPanel: React.FC<MobileConnectPanelProps> = ({
  settings,
  canInstallPwa,
  onInstallPwa,
}) => {
  const [netInfo, setNetInfo] = useState<NetworkInfo | null>(null);
  const [loadingNet, setLoadingNet] = useState(false);
  const [selectedUrl, setSelectedUrl] = useState(settings.serverSync.serverUrl.trim());
  const [includeToken, setIncludeToken] = useState(true);
  const [enableAutoSync, setEnableAutoSync] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const fetchNetworkInfo = async () => {
    setLoadingNet(true);
    try {
      const base = settings.serverSync.serverUrl.trim().replace(/\/+$/, '');
      const url = base ? `${base}/api/network-info` : '/api/network-info';
      const res = await fetch(url, {
        headers: settings.serverSync.authToken.trim()
          ? { Authorization: `Bearer ${settings.serverSync.authToken.trim()}` }
          : undefined,
      });
      if (res.ok) {
        const info = (await res.json()) as NetworkInfo;
        setNetInfo(info);
        if (!selectedUrl) {
          const best = info.publicIpv6[0] || info.lanIpv4[0] || '';
          if (best) setSelectedUrl(best);
        }
      }
    } catch {
      // Running in standalone mode without local server
    } finally {
      setLoadingNet(false);
    }
  };

  useEffect(() => {
    void fetchNetworkInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const candidateUrls = useMemo(() => {
    const list: Array<{ label: string; url: string; kind: 'ipv6' | 'lan' | 'custom' }> = [];
    if (settings.serverSync.serverUrl.trim()) {
      list.push({
        label: '已配置的云服 / 服务地址',
        url: settings.serverSync.serverUrl.trim().replace(/\/+$/, ''),
        kind: 'custom',
      });
    }
    for (const u of netInfo?.publicIpv6 ?? []) {
      if (!list.some((x) => x.url === u)) {
        list.push({ label: '公网 IPv6（4G/5G 外网直连）', url: u, kind: 'ipv6' });
      }
    }
    for (const u of netInfo?.lanIpv4 ?? []) {
      if (!list.some((x) => x.url === u)) {
        list.push({ label: '局域网 IPv4（同 Wi-Fi 极速）', url: u, kind: 'lan' });
      }
    }
    return list;
  }, [netInfo, settings.serverSync.serverUrl]);

  const effectiveTarget = (selectedUrl || candidateUrls[0]?.url || '').replace(/\/+$/, '');

  const pairingUrl = useMemo(() => {
    if (!effectiveTarget) return '';
    const encoded = encodePairingHash({
      serverUrl: effectiveTarget,
      authToken: includeToken ? settings.serverSync.authToken.trim() : '',
      useServerForChat: settings.serverSync.useServerForChat || Boolean(netInfo?.hasServerApiKey),
      enableAutoSync,
    });
    return `${effectiveTarget}/#pair=${encoded}`;
  }, [
    effectiveTarget,
    includeToken,
    settings.serverSync.authToken,
    settings.serverSync.useServerForChat,
    netInfo?.hasServerApiKey,
    enableAutoSync,
  ]);

  useEffect(() => {
    if (!pairingUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(pairingUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#111216', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [pairingUrl]);

  const handleCopyLink = async () => {
    if (!pairingUrl) return;
    try {
      await navigator.clipboard.writeText(pairingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      {/* QR Code One-Scan Pairing */}
      <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-sky-400">
              <QrCode className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                安卓手机扫码一键连接（免手敲 IPv6 与 Token）
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                手机扫码后自动写入服务端地址与令牌、开启自动同步并立即拉取数据（Token 走前端 Hash 不进服务端日志）。
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loadingNet}
            onClick={() => void fetchNetworkInfo()}
            className="inline-flex items-center gap-1 rounded-xl border border-black/[0.08] dark:border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingNet ? 'animate-spin' : ''}`} />
            重新检测网卡
          </button>
        </div>

        {/* Detected IPv4 / IPv6 / Custom Endpoint Picker */}
        {candidateUrls.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {candidateUrls.map((c) => {
              const active = effectiveTarget === c.url;
              return (
                <button
                  key={c.url}
                  type="button"
                  onClick={() => setSelectedUrl(c.url)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                    active
                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                      : 'border-black/[0.08] dark:border-white/[0.1] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04]'
                  }`}
                >
                  {c.kind === 'lan' ? <Wifi className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
                  <span>{c.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-12 items-center">
          <div className="sm:col-span-5 flex flex-col items-center justify-center rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.03] p-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Forma 手机配对二维码"
                className="h-48 w-48 rounded-xl bg-white p-1.5 shadow-xs"
              />
            ) : (
              <div className="flex h-48 w-48 flex-col items-center justify-center text-center text-xs text-zinc-400 px-4">
                <QrCode className="h-8 w-8 mb-2 opacity-40" />
                请先启动本机 Forma Server 或在下方输入云服务器地址
              </div>
            )}
            <span className="mt-2.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              用安卓手机相机或 Chrome 扫码打开
            </span>
          </div>

          <div className="sm:col-span-7 space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                目标服务地址（支持 IPv6 / IPv4 / HTTPS 域名）
              </label>
              <input
                type="text"
                value={selectedUrl}
                onChange={(e) => setSelectedUrl(e.target.value)}
                placeholder="http://[240e:...]:8787 或 https://forma.yourdomain.com"
                className="w-full rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#FAFAF8] dark:bg-white/[0.03] px-3 py-2 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500/60"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeToken}
                  onChange={(e) => setIncludeToken(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                二维码中附带当前鉴权 Token（手机扫码免输入密码）
              </label>
              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableAutoSync}
                  onChange={(e) => setEnableAutoSync(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                手机配对后自动开启后台防抖同步
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={!pairingUrl}
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? '已复制一键配对链接' : '复制一键配对链接'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Android App Installation Options */}
      <section className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#16181D] p-5 space-y-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Smartphone className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                安卓手机两种安装方式（完整支持离线复习与拍题）
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                支持离线 PWA 一秒安装，也支持通过 Tauri v2 打包独立原生 Android APK。
              </p>
            </div>
          </div>
          {canInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              立即安装到桌面
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8] dark:bg-white/[0.025] p-3.5 space-y-1.5">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
              方式 1：Android 离线 PWA（推荐，5 秒装好）
            </div>
            <p className="leading-relaxed text-zinc-500 dark:text-zinc-400">
              用安卓 Chrome / Edge 扫码打开上方链接 → 点击浏览器菜单「添加到主屏幕 / 安装应用」。享受无地址栏全屏 App、长按图标快捷入口、后置摄像头拍题与断网离线复习闪卡。
            </p>
          </div>
          <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8] dark:bg-white/[0.025] p-3.5 space-y-1.5">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
              方式 2：Tauri v2 原生 Android APK
            </div>
            <p className="leading-relaxed text-zinc-500 dark:text-zinc-400">
              本机已装 Android Studio 时执行 <code className="font-mono">.\scripts\build-android.ps1</code>；或直接推代码到 GitHub 打 <code className="font-mono">v*</code> 标签，GitHub Actions 云端自动构建可安装 APK（已自动开启局域网/IPv6 明文访问权限）。
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
