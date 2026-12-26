import React, { useId, useMemo, useRef, useState } from 'react';
import { Download, Network, ZoomIn, ZoomOut } from 'lucide-react';
import type { DiagramWidgetData } from '@forma/core';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  data: Partial<DiagramWidgetData>;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onAskFollowUp?: (prompt: string) => void;
}

const ACCENT_MAP: Record<
  string,
  { stroke: string; fillLight: string; dot: string }
> = {
  blue: { stroke: '#3b82f6', fillLight: 'rgba(59,130,246,0.09)', dot: '#3b82f6' },
  emerald: { stroke: '#10b981', fillLight: 'rgba(16,185,129,0.09)', dot: '#10b981' },
  amber: { stroke: '#f59e0b', fillLight: 'rgba(245,158,11,0.09)', dot: '#f59e0b' },
  rose: { stroke: '#f43f5e', fillLight: 'rgba(244,63,94,0.09)', dot: '#f43f5e' },
  violet: { stroke: '#8b5cf6', fillLight: 'rgba(139,92,246,0.09)', dot: '#8b5cf6' },
  slate: { stroke: '#64748b', fillLight: 'rgba(100,116,139,0.09)', dot: '#64748b' },
};

export const DiagramWidget: React.FC<Props> = ({
  data,
  streaming,
  pinned,
  onPinToggle,
  onAskFollowUp,
}) => {
  const markerId = `arrow-${useId().replace(/:/g, '')}`;
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);

  const direction = data.direction === 'TB' ? 'TB' : 'LR';
  const nodes = useMemo(
    () => (Array.isArray(data.nodes) ? data.nodes.filter((n) => n && n.id && n.label) : []),
    [data.nodes],
  );
  const edges = useMemo(
    () => (Array.isArray(data.edges) ? data.edges.filter((e) => e && e.from && e.to) : []),
    [data.edges],
  );

  const layout = useMemo(() => {
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const inDeg = new Map<string, number>();
    const adj = new Map<string, string[]>();
    for (const n of nodes) {
      inDeg.set(n.id, 0);
      adj.set(n.id, []);
    }
    for (const e of edges) {
      if (!nodeMap.has(e.from) || !nodeMap.has(e.to)) continue;
      adj.get(e.from)!.push(e.to);
      inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
    }

    // Cycle-safe BFS topological layering
    const depth = new Map<string, number>();
    const queue: string[] = [];
    for (const n of nodes) {
      if ((inDeg.get(n.id) ?? 0) === 0) {
        depth.set(n.id, 0);
        queue.push(n.id);
      }
    }
    if (queue.length === 0 && nodes[0]) {
      depth.set(nodes[0].id, 0);
      queue.push(nodes[0].id);
    }

    let safety = 0;
    while (queue.length > 0 && safety < nodes.length * 6) {
      safety += 1;
      const cur = queue.shift()!;
      const curD = depth.get(cur) ?? 0;
      for (const nxt of adj.get(cur) ?? []) {
        const nextD = curD + 1;
        if (!depth.has(nxt) || (depth.get(nxt)! < nextD && nextD < nodes.length)) {
          depth.set(nxt, nextD);
          queue.push(nxt);
        }
      }
    }

    for (const n of nodes) {
      if (!depth.has(n.id)) depth.set(n.id, 0);
    }

    const layers = new Map<number, typeof nodes>();
    for (const n of nodes) {
      const d = depth.get(n.id) ?? 0;
      const list = layers.get(d) ?? [];
      list.push(n);
      layers.set(d, list);
    }

    const layerKeys = Array.from(layers.keys()).sort((a, b) => a - b);
    const nodeW = 152;
    const nodeH = 62;
    const gapMain = direction === 'LR' ? 76 : 64;
    const gapCross = direction === 'LR' ? 32 : 36;
    const pad = 28;

    const maxCrossCount = Math.max(1, ...Array.from(layers.values()).map((l) => l.length));
    const totalW =
      direction === 'LR'
        ? pad * 2 + layerKeys.length * nodeW + Math.max(0, layerKeys.length - 1) * gapMain
        : pad * 2 + maxCrossCount * nodeW + Math.max(0, maxCrossCount - 1) * gapCross;
    const totalH =
      direction === 'LR'
        ? pad * 2 + maxCrossCount * nodeH + Math.max(0, maxCrossCount - 1) * gapCross
        : pad * 2 + layerKeys.length * nodeH + Math.max(0, layerKeys.length - 1) * gapMain;

    const positioned = new Map<
      string,
      { x: number; y: number; w: number; h: number; node: (typeof nodes)[number] }
    >();

    layerKeys.forEach((lk, li) => {
      const group = layers.get(lk) ?? [];
      const groupCrossSpan = group.length * (direction === 'LR' ? nodeH : nodeW) + Math.max(0, group.length - 1) * gapCross;
      const totalCross = direction === 'LR' ? totalH - pad * 2 : totalW - pad * 2;
      const startOffset = pad + (totalCross - groupCrossSpan) / 2;

      group.forEach((node, idx) => {
        const x =
          direction === 'LR'
            ? pad + li * (nodeW + gapMain)
            : startOffset + idx * (nodeW + gapCross);
        const y =
          direction === 'LR'
            ? startOffset + idx * (nodeH + gapCross)
            : pad + li * (nodeH + gapMain);
        positioned.set(node.id, { x, y, w: nodeW, h: nodeH, node });
      });
    });

    return { width: Math.max(360, totalW), height: Math.max(180, totalH), positioned };
  }, [direction, edges, nodes]);

  const handleExportSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const serialized = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(data.title || 'forma-diagram').replace(/[\\/:*?"<>|]/g, '_')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <WidgetShell
      title={data.title || '架构 / 流程图'}
      badge={`${nodes.length} 节点 · ${edges.length} 连线`}
      description={data.description || '点击任意节点可让 AI 深入拆解，支持缩放与导出矢量 SVG'}
      icon={<Network className="h-4 w-4" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
      headerRight={
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
            title="缩小"
            className="rounded-lg p-1 text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.07] dark:hover:text-zinc-200 cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-[10px] text-zinc-400 w-9 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
            title="放大"
            className="rounded-lg p-1 text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.07] dark:hover:text-zinc-200 cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExportSvg}
            title="导出矢量 SVG"
            className="rounded-lg p-1 text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.07] dark:hover:text-zinc-200 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      }
    >
      {nodes.length === 0 ? (
        <p className="text-xs text-zinc-400">正在绘制架构拓扑图...</p>
      ) : (
        <div className="overflow-auto rounded-xl border border-black/[0.06] dark:border-white/[0.07] bg-[#FAFAF8]/80 dark:bg-[#0D0F15] p-2">
          <svg
            ref={svgRef}
            width={Math.round(layout.width * zoom)}
            height={Math.round(layout.height * zoom)}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="mx-auto block select-none"
          >
            <defs>
              <marker
                id={markerId}
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" className="text-zinc-400 dark:text-zinc-500" />
              </marker>
            </defs>

            {/* Curved Bezier Edges */}
            {edges.map((edge, idx) => {
              const src = layout.positioned.get(edge.from);
              const dst = layout.positioned.get(edge.to);
              if (!src || !dst) return null;

              let x1: number, y1: number, x2: number, y2: number, d: string;
              if (direction === 'LR') {
                x1 = src.x + src.w;
                y1 = src.y + src.h / 2;
                x2 = dst.x;
                y2 = dst.y + dst.h / 2;
                const cx = (x1 + x2) / 2;
                d = `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`;
              } else {
                x1 = src.x + src.w / 2;
                y1 = src.y + src.h;
                x2 = dst.x + dst.w / 2;
                y2 = dst.y;
                const cy = (y1 + y2) / 2;
                d = `M ${x1} ${y1} C ${x1} ${cy}, ${x2} ${cy}, ${x2} ${y2}`;
              }

              const midX = (x1 + x2) / 2;
              const midY = (y1 + y2) / 2;

              return (
                <g key={`${edge.from}-${edge.to}-${idx}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    markerEnd={`url(#${markerId})`}
                    className="text-zinc-400/80 dark:text-zinc-500"
                  />
                  {edge.label && (
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x={-Math.min(62, edge.label.length * 4.5 + 10)}
                        y={-10}
                        width={Math.min(124, edge.label.length * 9 + 20)}
                        height={20}
                        rx={10}
                        className="fill-white dark:fill-[#171A23] stroke-black/[0.08] dark:stroke-white/[0.12]"
                      />
                      <text
                        textAnchor="middle"
                        dy="3.5"
                        className="fill-zinc-600 dark:fill-zinc-300 text-[10px] font-medium"
                      >
                        {edge.label.slice(0, 14)}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Interactive Node Cards */}
            {Array.from(layout.positioned.values()).map(({ x, y, w, h, node }) => {
              const palette = ACCENT_MAP[node.accent || 'blue'] ?? ACCENT_MAP.blue;
              return (
                <g
                  key={node.id}
                  transform={`translate(${x}, ${y})`}
                  onClick={() =>
                    onAskFollowUp?.(
                      `在「${data.title || '架构/流程图'}」中，请帮我深入剖析节点「${node.label}」${
                        node.sublabel ? `（${node.sublabel}）` : ''
                      }的核心作用与上下游交互细节。`,
                    )
                  }
                  className={onAskFollowUp ? 'cursor-pointer group' : undefined}
                >
                  <rect
                    width={w}
                    height={h}
                    rx={14}
                    fill={palette.fillLight}
                    stroke={palette.stroke}
                    strokeOpacity={0.5}
                    strokeWidth={1.5}
                    className="transition-all group-hover:stroke-[2.2]"
                  />
                  <circle cx={14} cy={node.sublabel ? 22 : h / 2} r={4} fill={palette.dot} />
                  <text
                    x={25}
                    y={node.sublabel ? 26 : h / 2 + 4}
                    className="fill-zinc-900 dark:fill-zinc-100 text-[12px] font-semibold"
                  >
                    {node.label.slice(0, 14)}
                  </text>
                  {node.sublabel && (
                    <text
                      x={14}
                      y={45}
                      className="fill-zinc-500 dark:fill-zinc-400 text-[10px]"
                    >
                      {node.sublabel.slice(0, 20)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </WidgetShell>
  );
};
