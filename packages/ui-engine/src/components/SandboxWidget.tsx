import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Code2, Copy, Maximize2, RotateCcw, Sparkles, X } from 'lucide-react';
import type { SandboxWidgetData } from '@forma/core';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  widgetId: string;
  data: Partial<SandboxWidgetData>;
  initialState?: Record<string, unknown>;
  streaming?: boolean;
  pinned?: boolean;
  isDark?: boolean;
  onPinToggle?: () => void;
  onPluginStateSave?: (nextData: Record<string, unknown>) => void;
  onAskFollowUp?: (prompt: string) => void;
}

const STRICT_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;";

function buildSandboxedDocument(
  rawHtml: string,
  widgetId: string,
  isDark: boolean,
  initialState?: Record<string, unknown>,
): string {
  const themeVars = isDark
    ? `:root { --bg: #16181d; --surface: #1e2129; --fg: #f4f4f5; --muted: #9ca3af; --border: rgba(255,255,255,0.1); --accent: #38bdf8; color-scheme: dark; }`
    : `:root { --bg: #ffffff; --surface: #f7f7f5; --fg: #18181b; --muted: #71717a; --border: rgba(15,23,42,0.09); --accent: #2563eb; color-scheme: light; }`;

  const safeStateJson = JSON.stringify(initialState ?? {}).replace(/<\/script>/gi, '<\\/script>');
  const bridgeHead = `
<meta http-equiv="Content-Security-Policy" content="${STRICT_CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<script>
window.__FORMA_STATE__ = ${safeStateJson};
window.forma = {
  saveState: function(data) {
    window.__FORMA_STATE__ = data;
    window.parent.postMessage({ type: 'forma:plugin-state', widgetId: ${JSON.stringify(widgetId)}, data: data }, '*');
  },
  ask: function(prompt) {
    if (typeof prompt === 'string' && prompt.trim()) {
      window.parent.postMessage({ type: 'forma:plugin-ask', widgetId: ${JSON.stringify(widgetId)}, prompt: prompt }, '*');
    }
  }
};
</script>
<style>
${themeVars}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--fg);
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  overflow-x: hidden;
}
</style>`;

  const bridgeFoot = `
<script>
(function() {
  var id = ${JSON.stringify(widgetId)};
  function reportHeight() {
    var h = Math.max(
      document.documentElement ? document.documentElement.scrollHeight : 0,
      document.body ? document.body.scrollHeight : 0
    );
    if (h > 0) {
      window.parent.postMessage({ type: 'forma:sandbox-resize', widgetId: id, height: h }, '*');
    }
  }
  window.addEventListener('load', reportHeight);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(reportHeight).observe(document.documentElement);
  }
  setTimeout(reportHeight, 120);
  setTimeout(reportHeight, 450);
})();
</script>`;

  const trimmed = rawHtml.trim();
  if (/<head[\s>]/i.test(trimmed)) {
    return trimmed
      .replace(/<head([\s>])/i, `<head$1${bridgeHead}`)
      .replace(/<\/body>/i, `${bridgeFoot}</body>`);
  }
  if (/<html[\s>]/i.test(trimmed)) {
    return trimmed
      .replace(/<html([^>]*)>/i, `<html$1><head>${bridgeHead}</head>`)
      .replace(/<\/html>/i, `${bridgeFoot}</html>`);
  }
  return `<!DOCTYPE html><html><head>${bridgeHead}</head><body>${trimmed}${bridgeFoot}</body></html>`;
}

export const SandboxWidget: React.FC<Props> = ({
  widgetId,
  data,
  initialState,
  streaming,
  pinned,
  isDark = false,
  onPinToggle,
  onPluginStateSave,
  onAskFollowUp,
}) => {
  const [height, setHeight] = useState<number>(data.height ?? 320);
  const [fullscreen, setFullscreen] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const fsIframeRef = useRef<HTMLIFrameElement>(null);
  const initialStateRef = useRef(initialState);
  initialStateRef.current = initialState;

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const fromMain = ev.source === iframeRef.current?.contentWindow;
      const fromFs = ev.source === fsIframeRef.current?.contentWindow;
      if (!fromMain && !fromFs) return;
      const msg = ev.data;
      if (!msg || msg.widgetId !== widgetId) return;

      if (msg.type === 'forma:sandbox-resize') {
        const nextH = Math.min(720, Math.max(180, Number(msg.height) + 10));
        if (Number.isFinite(nextH)) setHeight(nextH);
      } else if (msg.type === 'forma:plugin-state' && msg.data && typeof msg.data === 'object') {
        onPluginStateSave?.(msg.data as Record<string, unknown>);
      } else if (msg.type === 'forma:plugin-ask' && typeof msg.prompt === 'string') {
        onAskFollowUp?.(msg.prompt);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [widgetId, onPluginStateSave, onAskFollowUp]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  const srcDoc = useMemo(() => {
    if (streaming || !data.html) return '';
    return buildSandboxedDocument(data.html, widgetId, isDark, initialStateRef.current);
  }, [data.html, widgetId, isDark, streaming, reloadNonce]);

  const handleCopyCode = async () => {
    if (!data.html) return;
    try {
      await navigator.clipboard.writeText(data.html);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <>
      <WidgetShell
        title={data.title || '交互演示画布'}
        badge={streaming ? '生成画布中...' : '离线安全沙箱'}
        description="严格 CSP 隔离运行 · 支持实时交互与全屏沉浸体验"
        icon={<Sparkles className="h-4 w-4" />}
        streaming={streaming}
        pinned={pinned}
        onPinToggle={onPinToggle}
        headerRight={
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowCode((s) => !s)}
              title={showCode ? '返回画布' : '查看 HTML 源码'}
              className={`rounded-xl p-1.5 transition-colors cursor-pointer ${
                showCode
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.07] dark:hover:text-zinc-200'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              title="重置画布状态"
              className="rounded-xl p-1.5 text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.07] dark:hover:text-zinc-200 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              title="沉浸全屏演示"
              className="rounded-xl p-1.5 text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.07] dark:hover:text-zinc-200 cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      >
        {streaming ? (
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-black/[0.12] dark:border-white/[0.14] bg-[#FAFAF8] dark:bg-white/[0.02] py-12 text-center">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-600 dark:text-sky-400">
              <Sparkles className="h-5 w-5 animate-pulse" />
            </div>
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
              正在编织交互演示代码（{(data.html?.length ?? 0).toLocaleString()} 字符）...
            </p>
            <p className="text-[11px] text-zinc-400">完成后立即在离线沙箱中启动</p>
          </div>
        ) : showCode ? (
          <div className="overflow-hidden rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-[#141519]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-2 text-[11px] text-zinc-400">
              <span className="font-mono">HTML / CANVAS SANDBOX</span>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copied ? '已复制' : '复制源码'}
              </button>
            </div>
            <pre className="max-h-96 overflow-auto p-4 text-xs text-zinc-200 font-mono leading-relaxed">
              {data.html}
            </pre>
          </div>
        ) : (
          <iframe
            key={`${widgetId}-${reloadNonce}-${isDark ? 'dark' : 'light'}`}
            ref={iframeRef}
            title={data.title || 'Forma Interactive Sandbox'}
            sandbox="allow-scripts"
            srcDoc={srcDoc}
            style={{ height }}
            className="w-full rounded-xl border border-black/[0.06] dark:border-white/[0.07] bg-transparent transition-[height] duration-200"
          />
        )}
      </WidgetShell>

      {/* Immersive Fullscreen Modal (Portaled to document.body to escape transformed parents) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {fullscreen && !streaming && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 backdrop-blur-md p-3 sm:p-6"
                onClick={() => setFullscreen(false)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 12 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#14161D] shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-black/[0.07] dark:border-white/[0.08] px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {data.title || '交互演示画布'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFullscreen(false)}
                      className="inline-flex items-center gap-1 rounded-xl border border-black/[0.08] dark:border-white/[0.1] px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      退出全屏 (ESC)
                    </button>
                  </div>
                  <iframe
                    ref={fsIframeRef}
                    key={`fs-${widgetId}-${reloadNonce}-${isDark ? 'dark' : 'light'}`}
                    title={`${data.title || 'Sandbox'} Fullscreen`}
                    sandbox="allow-scripts"
                    srcDoc={srcDoc}
                    className="flex-1 w-full bg-transparent"
                  />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
};
