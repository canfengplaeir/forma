import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Download,
  FunctionSquare,
  MoveLeft,
  MoveRight,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MathPlotWidgetData } from '@forma/core';
import { evaluateMathExpression } from '../math.js';
import { WidgetShell } from './WidgetShell.js';

interface MathPlotWidgetProps {
  data: Partial<MathPlotWidgetData>;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onAskFollowUp?: (prompt: string) => void;
}

const DEFAULT_PALETTE = ['#2563eb', '#10b981', '#f59e0b', '#e11d48', '#7c3aed'];

const SVG_W = 640;
const SVG_H = 340;
const PAD_L = 46;
const PAD_R = 18;
const PAD_T = 18;
const PAD_B = 34;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

function niceTicks(min: number, max: number, approxCount = 6): number[] {
  const span = max - min;
  if (!Number.isFinite(span) || span <= 0) return [];
  const rawStep = span / approxCount;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / pow10;
  const step = norm < 1.5 ? pow10 : norm < 3.5 ? 2 * pow10 : norm < 7.5 ? 5 * pow10 : 10 * pow10;
  const first = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let v = first; v <= max + step * 1e-6 && ticks.length < 30; v += step) {
    ticks.push(Math.abs(v) < step * 1e-6 ? 0 : Number(v.toPrecision(6)));
  }
  return ticks;
}

function fmtNum(v: number): string {
  if (!Number.isFinite(v)) return '—';
  if (Math.abs(v) < 1e-9) return '0';
  if (Math.abs(v) >= 1000 || Math.abs(v) < 0.001) return v.toExponential(2);
  return Number(v.toFixed(3)).toString();
}

export const MathPlotWidget: React.FC<MathPlotWidgetProps> = ({
  data,
  streaming,
  pinned,
  onPinToggle,
  onAskFollowUp,
}) => {
  const initXMin = typeof data.xMin === 'number' && Number.isFinite(data.xMin) ? data.xMin : -10;
  const initXMax = typeof data.xMax === 'number' && Number.isFinite(data.xMax) && data.xMax > initXMin ? data.xMax : initXMin + 20;
  const initYMin = typeof data.yMin === 'number' && Number.isFinite(data.yMin) ? data.yMin : -6;
  const initYMax = typeof data.yMax === 'number' && Number.isFinite(data.yMax) && data.yMax > initYMin ? data.yMax : initYMin + 12;

  const parameters = useMemo(
    () => (Array.isArray(data.parameters) ? data.parameters.filter((p) => p?.name && p?.label) : []),
    [data.parameters],
  );
  const functions = useMemo(
    () =>
      Array.isArray(data.functions)
        ? data.functions.filter((f) => f?.expression && f?.label)
        : [],
    [data.functions],
  );
  const points = useMemo(
    () =>
      Array.isArray(data.points)
        ? data.points.filter((pt) => typeof pt?.x === 'number' && typeof pt?.y === 'number')
        : [],
    [data.points],
  );

  const [userAdjustedViewport, setUserAdjustedViewport] = useState(false);
  const [viewport, setViewport] = useState({
    xMin: initXMin,
    xMax: initXMax,
    yMin: initYMin,
    yMax: initYMax,
  });

  // Sync streamed xMin/xMax/yMin/yMax domains until the user manually pans or zooms
  useEffect(() => {
    if (!userAdjustedViewport) {
      setViewport({ xMin: initXMin, xMax: initXMax, yMin: initYMin, yMax: initYMax });
    }
  }, [initXMin, initXMax, initYMin, initYMax, userAdjustedViewport]);

  const [paramValues, setParamValues] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const p of parameters) {
      map[p.name] = typeof p.defaultValue === 'number' ? p.defaultValue : p.min;
    }
    return map;
  });

  const [hoverX, setHoverX] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const clipId = useId();

  const effectiveParams = useMemo(() => {
    const merged: Record<string, number> = {};
    for (const p of parameters) {
      merged[p.name] =
        typeof paramValues[p.name] === 'number'
          ? paramValues[p.name]
          : typeof p.defaultValue === 'number'
            ? p.defaultValue
            : p.min;
    }
    return merged;
  }, [parameters, paramValues]);

  const toSvgX = (x: number) =>
    PAD_L + ((x - viewport.xMin) / (viewport.xMax - viewport.xMin)) * PLOT_W;
  const toSvgY = (y: number) =>
    PAD_T + ((viewport.yMax - y) / (viewport.yMax - viewport.yMin)) * PLOT_H;

  const xTicks = useMemo(() => niceTicks(viewport.xMin, viewport.xMax, 7), [viewport.xMin, viewport.xMax]);
  const yTicks = useMemo(() => niceTicks(viewport.yMin, viewport.yMax, 5), [viewport.yMin, viewport.yMax]);

  const curves = useMemo(() => {
    const samples = 280;
    const dx = (viewport.xMax - viewport.xMin) / samples;
    const ySpan = viewport.yMax - viewport.yMin;
    const yClampMax = viewport.yMax + ySpan * 4;
    const yClampMin = viewport.yMin - ySpan * 4;

    return functions.map((fn, idx) => {
      const color = fn.color || DEFAULT_PALETTE[idx % DEFAULT_PALETTE.length];
      const segments: string[] = [];
      let currentPath = '';
      let prevY: number | null = null;
      let errMsg: string | null = null;

      for (let i = 0; i <= samples; i++) {
        const x = viewport.xMin + i * dx;
        let y: number;
        try {
          y = evaluateMathExpression(fn.expression, { ...effectiveParams, x });
        } catch (err) {
          errMsg = err instanceof Error ? err.message : '表达式求值失败';
          break;
        }

        if (!Number.isFinite(y) || y > yClampMax || y < yClampMin) {
          if (currentPath) {
            segments.push(currentPath);
            currentPath = '';
          }
          prevY = null;
          continue;
        }

        // Break curve across vertical asymptotes (e.g. tan(x), 1/x)
        if (prevY !== null && Math.abs(y - prevY) > ySpan * 1.45) {
          if (currentPath) {
            segments.push(currentPath);
            currentPath = '';
          }
        }

        const sx = toSvgX(x).toFixed(2);
        const sy = toSvgY(y).toFixed(2);
        currentPath += currentPath ? ` L ${sx} ${sy}` : `M ${sx} ${sy}`;
        prevY = y;
      }

      if (currentPath) segments.push(currentPath);

      let hoverY: number | null = null;
      if (hoverX !== null && !errMsg) {
        try {
          const val = evaluateMathExpression(fn.expression, { ...effectiveParams, x: hoverX });
          if (Number.isFinite(val)) hoverY = val;
        } catch {
          hoverY = null;
        }
      }

      return { label: fn.label, expression: fn.expression, color, segments, errMsg, hoverY };
    });
  }, [functions, effectiveParams, viewport, hoverX]);

  const zoom = (factor: number) => {
    setUserAdjustedViewport(true);
    setViewport((v) => {
      const cx = (v.xMin + v.xMax) / 2;
      const cy = (v.yMin + v.yMax) / 2;
      const hx = ((v.xMax - v.xMin) / 2) * factor;
      const hy = ((v.yMax - v.yMin) / 2) * factor;
      return { xMin: cx - hx, xMax: cx + hx, yMin: cy - hy, yMax: cy + hy };
    });
  };

  const panX = (direction: -1 | 1) => {
    setUserAdjustedViewport(true);
    setViewport((v) => {
      const shift = (v.xMax - v.xMin) * 0.18 * direction;
      return { ...v, xMin: v.xMin + shift, xMax: v.xMax + shift };
    });
  };

  const resetAll = () => {
    setUserAdjustedViewport(false);
    setViewport({ xMin: initXMin, xMax: initXMax, yMin: initYMin, yMax: initYMax });
    const resetParams: Record<string, number> = {};
    for (const p of parameters) {
      resetParams[p.name] = typeof p.defaultValue === 'number' ? p.defaultValue : p.min;
    }
    setParamValues(resetParams);
  };

  const handlePointer = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * SVG_W;
    if (relX < PAD_L || relX > SVG_W - PAD_R) {
      setHoverX(null);
      return;
    }
    const worldX = viewport.xMin + ((relX - PAD_L) / PLOT_W) * (viewport.xMax - viewport.xMin);
    setHoverX(worldX);
  };

  const exportSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(data.title || 'forma-plot').replace(/[\\/:*?"<>|]/g, '_')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const zeroX = toSvgX(0);
  const zeroY = toSvgY(0);
  const showYAxis = zeroX >= PAD_L && zeroX <= SVG_W - PAD_R;
  const showXAxis = zeroY >= PAD_T && zeroY <= SVG_H - PAD_B;

  return (
    <WidgetShell
      icon={<FunctionSquare className="h-4 w-4" />}
      title={data.title || '交互函数图像'}
      description={data.description}
      badge={`${functions.length} 条曲线`}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
      headerRight={
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => panX(-1)}
            title="左移视口"
            className="rounded-lg p-1 text-zinc-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
          >
            <MoveLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => panX(1)}
            title="右移视口"
            className="rounded-lg p-1 text-zinc-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
          >
            <MoveRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoom(0.72)}
            title="放大"
            className="rounded-lg p-1 text-zinc-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoom(1.38)}
            title="缩小"
            className="rounded-lg p-1 text-zinc-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetAll}
            title="重置视口与参数"
            className="rounded-lg p-1 text-zinc-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={exportSvg}
            title="导出 SVG"
            className="rounded-lg p-1 text-zinc-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      }
    >
      <div className="space-y-3.5">
        {/* Legend + Live Readout */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
          <div className="flex flex-wrap items-center gap-2">
            {curves.map((c, idx) => (
              <span
                key={`${c.label}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.07] dark:border-white/[0.09] bg-[#FAFAF8] dark:bg-white/[0.03] px-2.5 py-0.5 font-mono text-[11px] text-zinc-700 dark:text-zinc-200"
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />
                <span>{c.label}</span>
                {c.hoverY !== null && (
                  <span className="font-semibold text-zinc-900 dark:text-white">
                    = {fmtNum(c.hoverY)}
                  </span>
                )}
              </span>
            ))}
          </div>
          {hoverX !== null && (
            <span className="rounded-full bg-zinc-900 dark:bg-zinc-100 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-white dark:text-zinc-900 tabular-nums">
              x = {fmtNum(hoverX)}
            </span>
          )}
        </div>

        {/* SVG Cartesian Plane */}
        <div className="relative overflow-hidden rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-[#0D0F14]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="block h-auto w-full select-none touch-pan-y"
            onMouseMove={(e) => handlePointer(e.clientX)}
            onMouseLeave={() => setHoverX(null)}
            onTouchStart={(e) => {
              if (e.touches[0]) handlePointer(e.touches[0].clientX);
            }}
            onTouchMove={(e) => {
              if (e.touches[0]) handlePointer(e.touches[0].clientX);
            }}
            onTouchEnd={() => setHoverX(null)}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={PAD_L} y={PAD_T} width={PLOT_W} height={PLOT_H} />
              </clipPath>
            </defs>

            {/* Grid Lines */}
            {xTicks.map((t) => {
              const sx = toSvgX(t);
              return (
                <g key={`gx-${t}`}>
                  <line
                    x1={sx}
                    y1={PAD_T}
                    x2={sx}
                    y2={SVG_H - PAD_B}
                    stroke="currentColor"
                    className="text-black/[0.06] dark:text-white/[0.06]"
                    strokeWidth={1}
                  />
                  <text
                    x={sx}
                    y={SVG_H - PAD_B + 16}
                    textAnchor="middle"
                    className="fill-zinc-400 font-mono text-[10px]"
                  >
                    {fmtNum(t)}
                  </text>
                </g>
              );
            })}
            {yTicks.map((t) => {
              const sy = toSvgY(t);
              return (
                <g key={`gy-${t}`}>
                  <line
                    x1={PAD_L}
                    y1={sy}
                    x2={SVG_W - PAD_R}
                    y2={sy}
                    stroke="currentColor"
                    className="text-black/[0.06] dark:text-white/[0.06]"
                    strokeWidth={1}
                  />
                  <text
                    x={PAD_L - 8}
                    y={sy + 3.5}
                    textAnchor="end"
                    className="fill-zinc-400 font-mono text-[10px]"
                  >
                    {fmtNum(t)}
                  </text>
                </g>
              );
            })}

            {/* Origin Axes */}
            {showXAxis && (
              <line
                x1={PAD_L}
                y1={zeroY}
                x2={SVG_W - PAD_R}
                y2={zeroY}
                stroke="currentColor"
                className="text-zinc-400/70 dark:text-zinc-500/70"
                strokeWidth={1.3}
              />
            )}
            {showYAxis && (
              <line
                x1={zeroX}
                y1={PAD_T}
                x2={zeroX}
                y2={SVG_H - PAD_B}
                stroke="currentColor"
                className="text-zinc-400/70 dark:text-zinc-500/70"
                strokeWidth={1.3}
              />
            )}

            {/* Plotted Curves */}
            <g clipPath={`url(#${clipId})`}>
              {curves.map((c, idx) =>
                c.segments.map((d, sIdx) => (
                  <path
                    key={`curve-${idx}-${sIdx}`}
                    d={d}
                    fill="none"
                    stroke={c.color}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )),
              )}

              {/* Highlighted key points */}
              {points.map((pt, idx) => {
                const px = toSvgX(pt.x);
                const py = toSvgY(pt.y);
                return (
                  <g key={`pt-${idx}`}>
                    <circle
                      cx={px}
                      cy={py}
                      r={4.5}
                      fill="#f59e0b"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                    {pt.label && (
                      <text
                        x={px + 8}
                        y={py - 6}
                        className="fill-zinc-700 dark:fill-zinc-200 font-mono text-[10.5px] font-semibold"
                      >
                        {pt.label}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Interactive Crosshair */}
              {hoverX !== null && (
                <g>
                  <line
                    x1={toSvgX(hoverX)}
                    y1={PAD_T}
                    x2={toSvgX(hoverX)}
                    y2={SVG_H - PAD_B}
                    stroke="currentColor"
                    strokeDasharray="4 4"
                    className="text-zinc-500/60"
                    strokeWidth={1.2}
                  />
                  {curves.map((c, idx) =>
                    c.hoverY !== null ? (
                      <circle
                        key={`hc-${idx}`}
                        cx={toSvgX(hoverX)}
                        cy={toSvgY(c.hoverY)}
                        r={4.5}
                        fill={c.color}
                        stroke="#ffffff"
                        strokeWidth={1.8}
                      />
                    ) : null,
                  )}
                </g>
              )}
            </g>

            {/* Plot Frame */}
            <rect
              x={PAD_L}
              y={PAD_T}
              width={PLOT_W}
              height={PLOT_H}
              fill="none"
              stroke="currentColor"
              className="text-black/[0.08] dark:text-white/[0.1]"
              strokeWidth={1}
            />
          </svg>
        </div>

        {/* Formula Parse Errors (if any) */}
        {curves.some((c) => c.errMsg) && (
          <div className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            {curves
              .filter((c) => c.errMsg)
              .map((c) => `${c.label}: ${c.errMsg}`)
              .join('；')}
          </div>
        )}

        {/* Interactive Parameter Sliders */}
        {parameters.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 rounded-2xl border border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8]/80 dark:bg-white/[0.02] p-3.5">
            {parameters.map((p) => {
              const val = effectiveParams[p.name] ?? p.min;
              const pct = p.max > p.min ? ((val - p.min) / (p.max - p.min)) * 100 : 50;
              return (
                <div key={p.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-200">{p.label}</span>
                    <span className="rounded-md bg-black/[0.05] dark:bg-white/[0.08] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {p.name} = {fmtNum(val)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={p.min}
                    max={p.max}
                    step={p.step || 0.1}
                    value={val}
                    style={{ '--slider-pct': `${Math.max(0, Math.min(100, pct))}%` } as React.CSSProperties}
                    onChange={(e) =>
                      setParamValues((prev) => ({
                        ...prev,
                        [p.name]: Number(e.target.value),
                      }))
                    }
                    className="forma-range w-full"
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Ask AI Follow-Up */}
        {onAskFollowUp && functions.length > 0 && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
            <span>在图像上移动指针或滑动触摸可读取精确 (x, y) 坐标</span>
            <button
              type="button"
              onClick={() => {
                const paramSummary = parameters
                  .map((p) => `${p.name}=${fmtNum(effectiveParams[p.name] ?? p.defaultValue)}`)
                  .join(', ');
                const fnSummary = functions.map((f) => `${f.label} (${f.expression})`).join('；');
                onAskFollowUp(
                  `请结合当前图像参数（${paramSummary || '默认参数'}）深入解析函数 ${fnSummary} 的单调性、极值、渐近线与直觉意义。`,
                );
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-black/[0.045] dark:bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.08] cursor-pointer"
            >
              <Sparkles className="h-3 w-3" />
              解析当前曲线
            </button>
          </div>
        )}
      </div>
    </WidgetShell>
  );
};
