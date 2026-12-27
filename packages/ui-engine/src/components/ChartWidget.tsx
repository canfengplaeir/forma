import React, { useId, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import type { ChartWidgetData } from '@forma/core';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  data: Partial<ChartWidgetData>;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
}

const PALETTE = ['#2563eb', '#10b981', '#f59e0b', '#e11d48', '#0ea5e9', '#8b5cf6'];

export const ChartWidget: React.FC<Props> = ({ data, streaming, pinned, onPinToggle }) => {
  const gradPrefix = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const chartType = data.chartType || 'line';
  const xKey = data.xKey || 'name';
  const series = Array.isArray(data.series) ? data.series.filter((s) => s && s.key) : [];
  const rows = Array.isArray(data.data) ? data.data : [];

  const width = 580;
  const height = 240;
  const pad = { top: 24, right: 20, bottom: 34, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allValues: number[] = [];
  for (const row of rows) {
    for (const s of series) {
      const v = Number(row[s.key]);
      if (Number.isFinite(v)) allValues.push(v);
    }
  }

  const rawMin = allValues.length > 0 ? Math.min(0, ...allValues) : 0;
  const rawMax = allValues.length > 0 ? Math.max(0, ...allValues) : 100;
  const span = rawMax - rawMin;
  const maxVal = span === 0 ? rawMin + 1 : rawMax > 0 ? rawMax * 1.12 : 0;
  const minVal = span === 0 ? rawMin : rawMin < 0 ? rawMin * 1.12 : rawMin;

  const xPos = (i: number) => {
    if (rows.length <= 1) return pad.left + plotW / 2;
    if (chartType === 'bar') {
      const band = plotW / rows.length;
      return pad.left + band * i + band / 2;
    }
    return pad.left + (plotW * i) / (rows.length - 1);
  };

  const yPos = (v: number) => pad.top + plotH - ((v - minVal) / (maxVal - minVal)) * plotH;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minVal + (maxVal - minVal) * t);

  const tooltipLeftPct =
    hoveredIdx !== null ? Math.min(78, Math.max(8, (xPos(hoveredIdx) / width) * 100)) : 50;

  return (
    <WidgetShell
      title={data.title || '数据图表'}
      badge={chartType === 'bar' ? '柱状图' : chartType === 'area' ? '面积图' : '折线图'}
      description={data.description}
      icon={<BarChart3 className="h-4 w-4" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
    >
      {rows.length === 0 || series.length === 0 ? (
        <p className="text-xs text-zinc-400">正在绘制图表数据...</p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3.5 text-xs">
            {series.map((s, idx) => (
              <span key={s.key} className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: s.color || PALETTE[idx % PALETTE.length] }}
                />
                {s.label}
              </span>
            ))}
          </div>

          <div className="relative w-full overflow-x-auto">
            {hoveredIdx !== null && rows[hoveredIdx] && (
              <div
                style={{ left: `${tooltipLeftPct}%` }}
                className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-white/95 dark:bg-[#1E2028]/95 backdrop-blur-md px-3 py-2 shadow-lg text-xs whitespace-nowrap transition-[left] duration-100"
              >
                <div className="mb-1 font-semibold text-zinc-900 dark:text-zinc-100">
                  {String(rows[hoveredIdx][xKey] ?? '')}
                </div>
                <div className="space-y-0.5">
                  {series.map((s, idx) => (
                    <div key={s.key} className="flex items-center justify-between gap-3 font-mono tabular-nums text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: s.color || PALETTE[idx % PALETTE.length] }}
                        />
                        {s.label}
                      </span>
                      <strong className="text-zinc-900 dark:text-zinc-100">
                        {String(rows[hoveredIdx][s.key] ?? '—')}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full min-w-[320px] h-auto select-none"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <defs>
                {series.map((s, idx) => {
                  const color = s.color || PALETTE[idx % PALETTE.length];
                  return (
                    <linearGradient
                      key={s.key}
                      id={`forma-grad-${gradPrefix}-${idx}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={color} stopOpacity="0.24" />
                      <stop offset="100%" stopColor={color} stopOpacity="0.01" />
                    </linearGradient>
                  );
                })}
              </defs>

              {yTicks.map((val, idx) => {
                const y = yPos(val);
                return (
                  <g key={idx}>
                    <line
                      x1={pad.left}
                      y1={y}
                      x2={width - pad.right}
                      y2={y}
                      stroke="currentColor"
                      className="text-zinc-200/80 dark:text-zinc-800"
                      strokeDasharray="3 4"
                    />
                    <text
                      x={pad.left - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-zinc-400 text-[10px] font-mono"
                    >
                      {Math.round(val * 10) / 10}
                    </text>
                  </g>
                );
              })}

              {/* Vertical crosshair on hover */}
              {hoveredIdx !== null && (
                <line
                  x1={xPos(hoveredIdx)}
                  y1={pad.top}
                  x2={xPos(hoveredIdx)}
                  y2={height - pad.bottom}
                  stroke="currentColor"
                  className="text-zinc-400/50 dark:text-zinc-600"
                  strokeDasharray="3 3"
                />
              )}

              {chartType === 'bar'
                ? rows.map((row, rowIdx) => {
                    const band = plotW / Math.max(1, rows.length);
                    const groupW = Math.min(band * 0.68, 56);
                    const barW = groupW / Math.max(1, series.length);
                    const startX = xPos(rowIdx) - groupW / 2;
                    const zeroY = yPos(0);
                    return (
                      <g
                        key={rowIdx}
                        onMouseEnter={() => setHoveredIdx(rowIdx)}
                        onTouchStart={() => setHoveredIdx(rowIdx)}
                        onClick={() => setHoveredIdx((cur) => (cur === rowIdx ? null : rowIdx))}
                        className="cursor-pointer"
                      >
                        {series.map((s, sIdx) => {
                          const v = Number(row[s.key]) || 0;
                          const valY = yPos(v);
                          const topY = Math.min(valY, zeroY);
                          const h = Math.max(2, Math.abs(valY - zeroY));
                          return (
                            <rect
                              key={s.key}
                              x={startX + sIdx * barW + 1.5}
                              y={topY}
                              width={Math.max(4, barW - 3)}
                              height={h}
                              rx={5}
                              fill={s.color || PALETTE[sIdx % PALETTE.length]}
                              opacity={hoveredIdx === null || hoveredIdx === rowIdx ? 0.92 : 0.35}
                              className="transition-opacity duration-150"
                            />
                          );
                        })}
                      </g>
                    );
                  })
                : series.map((s, sIdx) => {
                    const color = s.color || PALETTE[sIdx % PALETTE.length];
                    const pts = rows.map((row, i) => ({
                      x: xPos(i),
                      y: yPos(Number(row[s.key]) || 0),
                    }));
                    const linePath = pts
                      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                      .join(' ');
                    const baselineY = yPos(minVal < 0 && maxVal <= 0 ? maxVal : minVal);
                    const areaPath = `${linePath} L ${pts[pts.length - 1].x} ${baselineY} L ${pts[0].x} ${baselineY} Z`;

                    return (
                      <g key={s.key}>
                        {(chartType === 'area' || series.length === 1) && (
                          <path d={areaPath} fill={`url(#forma-grad-${gradPrefix}-${sIdx})`} />
                        )}
                        <path
                          d={linePath}
                          fill="none"
                          stroke={color}
                          strokeWidth={2.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {pts.map((p, i) => (
                          <g
                            key={i}
                            onMouseEnter={() => setHoveredIdx(i)}
                            onTouchStart={() => setHoveredIdx(i)}
                            onClick={() => setHoveredIdx((cur) => (cur === i ? null : i))}
                          >
                            <circle cx={p.x} cy={p.y} r={18} fill="transparent" className="cursor-pointer" />
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r={hoveredIdx === i ? 5.5 : 3.5}
                              fill={color}
                              stroke="white"
                              strokeWidth={2}
                              className="pointer-events-none transition-all duration-150"
                            />
                          </g>
                        ))}
                      </g>
                    );
                  })}

              {rows.map((row, i) => (
                <text
                  key={i}
                  x={xPos(i)}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-zinc-500 dark:fill-zinc-400 text-[10px]"
                >
                  {String(row[xKey] ?? i + 1).slice(0, 10)}
                </text>
              ))}
            </svg>
          </div>
        </div>
      )}
    </WidgetShell>
  );
};
