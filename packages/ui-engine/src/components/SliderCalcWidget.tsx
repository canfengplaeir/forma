import React from 'react';
import { motion } from 'motion/react';
import { RotateCcw, Sliders } from 'lucide-react';
import type { SliderCalcWidgetData, SliderCalcWidgetState } from '@forma/core';
import { evaluateMathExpression } from '../math.js';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  widgetId: string;
  data: Partial<SliderCalcWidgetData>;
  state?: SliderCalcWidgetState;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onStateChange?: (state: SliderCalcWidgetState) => void;
}

export const SliderCalcWidget: React.FC<Props> = ({
  widgetId,
  data,
  state,
  streaming,
  pinned,
  onPinToggle,
  onStateChange,
}) => {
  const sliders = Array.isArray(data.sliders)
    ? data.sliders.filter((s) => s && s.name && typeof s.min === 'number' && typeof s.max === 'number')
    : [];
  const outputs = Array.isArray(data.outputs)
    ? data.outputs.filter((o) => o && o.label && o.expression)
    : [];

  const values: Record<string, number> = {};
  for (const s of sliders) {
    values[s.name] = state?.values?.[s.name] ?? s.defaultValue ?? s.min;
  }

  const updateValue = (name: string, val: number) => {
    onStateChange?.({
      kind: 'slider-calc',
      values: { ...values, [name]: val },
      updatedAt: new Date().toISOString(),
    });
  };

  const handleReset = () => {
    const defaults: Record<string, number> = {};
    for (const s of sliders) defaults[s.name] = s.defaultValue ?? s.min;
    onStateChange?.({
      kind: 'slider-calc',
      values: defaults,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <WidgetShell
      title={data.title || '交互估算器'}
      badge="实时本地求值"
      description={data.description}
      icon={<Sliders className="h-4 w-4" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
      headerRight={
        <motion.button
          type="button"
          whileTap={{ rotate: -90, scale: 0.9 }}
          onClick={handleReset}
          title="恢复默认参数"
          className="rounded-xl p-1.5 text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.07] dark:hover:text-zinc-200 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </motion.button>
      }
    >
      <div className="grid gap-6 md:grid-cols-12">
        <div className="space-y-4 md:col-span-7">
          {sliders.map((s) => {
            const val = values[s.name];
            const span = Math.max(0.00001, s.max - s.min);
            const fillPct = Math.min(100, Math.max(0, ((val - s.min) / span) * 100));
            return (
              <div key={s.name} className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor={`${widgetId}-slider-${s.name}`}
                    className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    {s.label}
                  </label>
                  <span className="rounded-lg bg-black/[0.04] dark:bg-white/[0.06] px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {val.toLocaleString('zh-CN')}
                    {s.unit ? <span className="ml-0.5 text-[11px] font-normal text-zinc-500">{s.unit}</span> : null}
                  </span>
                </div>
                <input
                  id={`${widgetId}-slider-${s.name}`}
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step || 1}
                  value={val}
                  onChange={(e) => updateValue(s.name, Number(e.target.value))}
                  style={{ '--slider-pct': `${fillPct}%` } as React.CSSProperties}
                  className="forma-range w-full cursor-pointer"
                />
                <div className="flex justify-between font-mono text-[10px] tabular-nums text-zinc-400">
                  <span>
                    {s.min}
                    {s.unit ?? ''}
                  </span>
                  <span>
                    {s.max}
                    {s.unit ?? ''}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col justify-center gap-3 md:col-span-5">
          {outputs.map((out, idx) => {
            let formatted = '—';
            try {
              const res = evaluateMathExpression(out.expression, values);
              if (Number.isFinite(res)) {
                formatted = res.toLocaleString('zh-CN', {
                  minimumFractionDigits: out.decimals ?? 2,
                  maximumFractionDigits: out.decimals ?? 2,
                });
              }
            } catch {
              formatted = '计算中...';
            }

            return (
              <div
                key={idx}
                className={`rounded-2xl border px-4 py-3.5 transition-colors ${
                  out.highlight
                    ? 'border-blue-500/20 bg-gradient-to-br from-blue-500/[0.07] via-sky-500/[0.04] to-transparent dark:border-sky-400/25 dark:from-sky-400/[0.12] dark:via-blue-500/[0.05]'
                    : 'border-black/[0.06] bg-[#FAFAF8] dark:border-white/[0.07] dark:bg-white/[0.025]'
                }`}
              >
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  {out.label}
                </div>
                <div
                  className={`mt-1 font-mono font-bold tabular-nums tracking-tight ${
                    out.highlight
                      ? 'text-2xl text-blue-700 dark:text-sky-300'
                      : 'text-lg text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  {formatted}
                  {out.unit ? (
                    <span className="ml-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      {out.unit}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </WidgetShell>
  );
};
