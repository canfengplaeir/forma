import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { CodeLabWidgetData } from '@forma/core';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  widgetId: string;
  data: Partial<CodeLabWidgetData>;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onAskFollowUp?: (prompt: string) => void;
}

interface RunResult {
  logs: Array<{ level: 'log' | 'warn' | 'error'; text: string }>;
  testResults: Array<{ name: string; pass: boolean; detail?: string }>;
  durationMs: number;
  runtimeError?: string;
}

function buildCodeRunnerHtml(
  runId: string,
  code: string,
  tests: Array<{ name: string; expression: string }>,
): string {
  const safeCode = JSON.stringify(code).replace(/<\/script>/gi, '<\\/script>');
  const safeTests = JSON.stringify(tests).replace(/<\/script>/gi, '<\\/script>');
  return `<!DOCTYPE html><html><head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval';">
</head><body><script>
(function() {
  var logs = [];
  function fmt(v) {
    if (typeof v === 'string') return v;
    try { return JSON.stringify(v); } catch (e) { return String(v); }
  }
  console.log = function() { logs.push({ level: 'log', text: Array.prototype.slice.call(arguments).map(fmt).join(' ') }); };
  console.warn = function() { logs.push({ level: 'warn', text: Array.prototype.slice.call(arguments).map(fmt).join(' ') }); };
  console.error = function() { logs.push({ level: 'error', text: Array.prototype.slice.call(arguments).map(fmt).join(' ') }); };

  var t0 = performance.now();
  var runtimeError = undefined;
  var testResults = [];
  var userCode = ${safeCode};
  var tests = ${safeTests};

  try {
    var testBlock = tests.map(function(t, idx) {
      return 'try { var __r' + idx + ' = Boolean(' + t.expression + '); __tests.push({ name: ' + JSON.stringify(t.name) + ', pass: __r' + idx + ' }); } catch (__e' + idx + ') { __tests.push({ name: ' + JSON.stringify(t.name) + ', pass: false, detail: String(__e' + idx + ') }); }';
    }).join('\\n');
    var fn = new Function('__tests', userCode + '\\n' + testBlock);
    fn(testResults);
  } catch (err) {
    runtimeError = err && err.message ? err.message : String(err);
  }

  var durationMs = Math.max(0, Math.round((performance.now() - t0) * 100) / 100);
  window.parent.postMessage({
    type: 'forma:codelab-result',
    runId: ${JSON.stringify(runId)},
    result: { logs: logs, testResults: testResults, durationMs: durationMs, runtimeError: runtimeError }
  }, '*');
})();
</script></body></html>`;
}

export const CodeLabWidget: React.FC<Props> = ({
  widgetId,
  data,
  streaming,
  pinned,
  onPinToggle,
  onAskFollowUp,
}) => {
  const initialCode = data.code ?? '';
  const tests = Array.isArray(data.tests)
    ? data.tests.filter((t) => t && t.name && t.expression)
    : [];

  const [code, setCode] = useState(initialCode);
  const [edited, setEdited] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [runnerDoc, setRunnerDoc] = useState<{ runId: string; html: string } | null>(null);
  const timeoutRef = useRef<number | null>(null);

  // Sync streamed code while user hasn't manually edited it yet
  useEffect(() => {
    if (!edited) setCode(initialCode);
  }, [initialCode, edited]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const msg = ev.data;
      if (!msg || msg.type !== 'forma:codelab-result') return;
      if (!runnerDoc || msg.runId !== runnerDoc.runId) return;
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      setResult(msg.result as RunResult);
      setRunning(false);
      setRunnerDoc(null);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [runnerDoc]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, []);

  const handleRun = () => {
    if (streaming || running) return;
    const runId = `${widgetId}-${Date.now()}`;
    setRunning(true);
    setResult(null);
    setRunnerDoc({ runId, html: buildCodeRunnerHtml(runId, code, tests) });

    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = window.setTimeout(() => {
      setRunning(false);
      setRunnerDoc(null);
      setResult({
        logs: [],
        testResults: [],
        durationMs: 3000,
        runtimeError: '执行超时（> 3 秒，已自动中断，请检查是否存在死循环）',
      });
    }, 3000);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const passedTests = result?.testResults.filter((t) => t.pass).length ?? 0;

  return (
    <WidgetShell
      title={data.title || '交互代码实验室'}
      badge={
        result
          ? tests.length > 0
            ? `测试 ${passedTests}/${tests.length} · ${result.durationMs}ms`
            : `运行完成 · ${result.durationMs}ms`
          : 'JS 离线沙箱'
      }
      description={data.description || '可直接编辑代码并在严格 CSP 沙箱中一键运行验证'}
      icon={<Code2 className="h-4 w-4" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
      headerRight={
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleCopy()}
            title="复制代码"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.07] dark:hover:text-zinc-200 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          {edited && (
            <button
              type="button"
              onClick={() => {
                setCode(initialCode);
                setEdited(false);
              }}
              title="还原初始代码"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.07] dark:hover:text-zinc-200 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-3">
        <div className="overflow-hidden rounded-xl border border-black/[0.09] dark:border-white/[0.1] bg-[#13151B]">
          <textarea
            value={code}
            spellCheck={false}
            rows={Math.min(18, Math.max(5, code.split('\n').length + 1))}
            onChange={(e) => {
              setCode(e.target.value);
              setEdited(true);
            }}
            className="w-full resize-y bg-transparent p-3.5 font-mono text-[12.5px] leading-relaxed text-zinc-100 focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-white/[0.025] px-3 py-2">
            <span className="font-mono text-[10.5px] text-zinc-400">
              JavaScript · {tests.length > 0 ? `${tests.length} 个自动断言` : '离线执行'}
            </span>
            <div className="flex items-center gap-2">
              {onAskFollowUp && (
                <button
                  type="button"
                  onClick={() =>
                    onAskFollowUp(
                      `请帮我分析并优化以下「${data.title || '代码实验室'}」代码的时间/空间复杂度与边界情况：\n\`\`\`javascript\n${code}\n\`\`\`${
                        result?.runtimeError ? `\n当前报错：${result.runtimeError}` : ''
                      }`,
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-white/[0.12] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:bg-white/[0.08] cursor-pointer"
                >
                  <Sparkles className="h-3 w-3 text-sky-400" />
                  AI 剖析优化
                </button>
              )}
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                disabled={streaming || running}
                onClick={handleRun}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 text-[11.5px] font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-45 cursor-pointer"
              >
                <Play className="h-3 w-3 fill-current" />
                {running ? '运行中...' : '运行代码'}
              </motion.button>
            </div>
          </div>
        </div>

        {/* Hidden sandboxed execution iframe */}
        {runnerDoc && (
          <iframe
            key={runnerDoc.runId}
            title="Forma CodeLab Runner"
            sandbox="allow-scripts"
            srcDoc={runnerDoc.html}
            className="hidden"
          />
        )}

        {/* Execution Output & Test Assertions */}
        {result && (
          <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.025] p-3.5 space-y-2.5 text-xs">
            {result.runtimeError && (
              <div className="flex items-start gap-2 rounded-lg bg-rose-500/10 border border-rose-500/20 px-3 py-2 font-mono text-rose-600 dark:text-rose-300">
                <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="break-all">{result.runtimeError}</span>
              </div>
            )}

            {result.logs.length > 0 && (
              <div className="rounded-lg bg-[#13151B] p-3 font-mono text-[11.5px] text-zinc-200 space-y-1">
                {result.logs.map((entry, idx) => (
                  <div
                    key={idx}
                    className={
                      entry.level === 'error'
                        ? 'text-rose-400'
                        : entry.level === 'warn'
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                    }
                  >
                    <span className="mr-2 opacity-50">&gt;</span>
                    {entry.text}
                  </div>
                ))}
              </div>
            )}

            {result.testResults.length > 0 && (
              <div className="space-y-1.5">
                {result.testResults.map((tr, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-medium ${
                      tr.pass
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {tr.pass ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{tr.name}</span>
                    {tr.detail && <span className="ml-auto font-mono text-[10.5px] opacity-80">{tr.detail}</span>}
                  </div>
                ))}
              </div>
            )}

            {!result.runtimeError && result.logs.length === 0 && result.testResults.length === 0 && (
              <p className="text-zinc-400">代码执行完毕，无控制台输出。</p>
            )}
          </div>
        )}
      </div>
    </WidgetShell>
  );
};
