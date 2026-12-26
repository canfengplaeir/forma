import React from 'react';
import { Columns3, Star } from 'lucide-react';
import type { CompareWidgetData } from '@forma/core';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  data: Partial<CompareWidgetData>;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
}

export const CompareWidget: React.FC<Props> = ({ data, streaming, pinned, onPinToggle }) => {
  const columns = Array.isArray(data.columns) ? data.columns.filter((c) => c && c.name) : [];
  const rows = Array.isArray(data.rows) ? data.rows.filter((r) => r && r.dimension) : [];

  return (
    <WidgetShell
      title={data.title || '多维对比'}
      badge={`${columns.length} 项对比`}
      description={data.description}
      icon={<Columns3 className="h-4 w-4" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
    >
      {columns.length === 0 ? (
        <p className="text-xs text-zinc-400">正在生成对比矩阵...</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-black/[0.06] dark:border-white/[0.07]">
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 border-b border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8] dark:bg-[#1C1F26] px-3.5 py-3 text-left text-xs font-semibold text-zinc-500 dark:text-zinc-400 shadow-[1px_0_0_rgba(0,0,0,0.06)] dark:shadow-[1px_0_0_rgba(255,255,255,0.07)]">
                  维度
                </th>
                {columns.map((col, idx) => (
                  <th
                    key={idx}
                    className={`border-b border-black/[0.06] dark:border-white/[0.07] px-3.5 py-3 text-left text-xs font-semibold ${
                      col.recommended
                        ? 'bg-blue-500/[0.08] dark:bg-sky-400/[0.1] text-blue-900 dark:text-sky-200'
                        : 'bg-[#FAFAF8] dark:bg-[#1C1F26] text-zinc-800 dark:text-zinc-100'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{col.name}</span>
                      {col.recommended && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-zinc-900 dark:bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-white dark:text-zinc-900">
                          <Star className="h-2.5 w-2.5 fill-current" />
                          推荐
                        </span>
                      )}
                      {col.badge && !col.recommended && (
                        <span className="rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 text-[10px] font-normal text-zinc-600 dark:text-zinc-300">
                          {col.badge}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="even:bg-black/[0.015] dark:even:bg-white/[0.015]">
                  <td className="sticky left-0 border-t border-black/[0.05] dark:border-white/[0.05] bg-white dark:bg-[#16181D] px-3.5 py-3 text-xs font-semibold text-zinc-600 dark:text-zinc-300 whitespace-nowrap shadow-[1px_0_0_rgba(0,0,0,0.06)] dark:shadow-[1px_0_0_rgba(255,255,255,0.07)]">
                    {row.dimension}
                  </td>
                  {columns.map((col, cIdx) => (
                    <td
                      key={cIdx}
                      className={`border-t border-black/[0.05] dark:border-white/[0.05] px-3.5 py-3 text-xs leading-relaxed ${
                        col.recommended
                          ? 'bg-blue-500/[0.03] dark:bg-sky-400/[0.04] text-zinc-900 dark:text-zinc-100 font-medium'
                          : 'text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {row.values?.[cIdx] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WidgetShell>
  );
};
