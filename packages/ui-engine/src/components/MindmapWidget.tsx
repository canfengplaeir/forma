import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, GitFork, Sparkles } from 'lucide-react';
import type { MindmapNode, MindmapWidgetData } from '@forma/core';
import { WidgetShell } from './WidgetShell.js';

interface Props {
  data: Partial<MindmapWidgetData>;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onAskFollowUp?: (prompt: string) => void;
}

const DEPTH_ACCENTS = [
  'border-zinc-900/20 bg-zinc-900 text-white dark:border-white/20 dark:bg-zinc-100 dark:text-zinc-900',
  'border-blue-500/25 bg-blue-500/10 text-blue-900 dark:text-sky-200',
  'border-emerald-500/25 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200',
  'border-amber-500/25 bg-amber-500/10 text-amber-900 dark:text-amber-200',
  'border-black/[0.08] bg-[#FAFAF8] text-zinc-800 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-200',
];

interface BranchProps {
  node: MindmapNode;
  depth: number;
  rootTitle: string;
  collapsedIds: Set<string>;
  onToggleCollapse: (id: string) => void;
  onAskFollowUp?: (prompt: string) => void;
}

const MindmapBranch: React.FC<BranchProps> = ({
  node,
  depth,
  rootTitle,
  collapsedIds,
  onToggleCollapse,
  onAskFollowUp,
}) => {
  const children = Array.isArray(node.children) ? node.children.filter((c) => c && c.id && c.label) : [];
  const hasChildren = children.length > 0;
  const isCollapsed = collapsedIds.has(node.id);
  const styleCls = DEPTH_ACCENTS[Math.min(depth, DEPTH_ACCENTS.length - 1)];

  return (
    <div className={depth === 0 ? '' : 'relative pl-5 pt-2'}>
      {depth > 0 && (
        <>
          <span className="pointer-events-none absolute top-0 bottom-0 left-2 w-px bg-black/[0.09] dark:bg-white/[0.1]" />
          <span className="pointer-events-none absolute top-6 left-2 h-px w-3 bg-black/[0.09] dark:bg-white/[0.1]" />
        </>
      )}

      <div className="group flex items-start gap-2">
        <div
          className={`inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-xs transition-all ${styleCls}`}
        >
          {hasChildren && (
            <button
              type="button"
              onClick={() => onToggleCollapse(node.id)}
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              aria-label={isCollapsed ? '展开分支' : '收起分支'}
            >
              <motion.span
                animate={{ rotate: isCollapsed ? 0 : 90 }}
                transition={{ duration: 0.16 }}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </motion.span>
            </button>
          )}
          <span className="font-semibold text-[13px]">{node.label}</span>
          {node.note && (
            <span className="text-[11px] opacity-75 font-normal">— {node.note}</span>
          )}
          {hasChildren && isCollapsed && (
            <span className="rounded-full bg-black/10 dark:bg-white/15 px-1.5 py-0.2 font-mono text-[10px]">
              +{children.length}
            </span>
          )}
        </div>

        {onAskFollowUp && depth > 0 && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() =>
              onAskFollowUp(
                `在「${rootTitle}」知识体系中，请为我深入浅出地讲解「${node.label}」${
                  node.note ? `（${node.note}）` : ''
                }，并配一个直观示例或随堂自测题。`,
              )
            }
            className="mt-1.5 inline-flex shrink-0 items-center gap-1 rounded-lg border border-black/[0.07] dark:border-white/[0.09] bg-white dark:bg-[#1C1F26] px-2 py-1 text-[10.5px] font-medium text-zinc-500 opacity-75 hover:opacity-100 hover:text-blue-600 dark:text-zinc-400 dark:hover:text-sky-300 transition-all cursor-pointer"
            title="让 AI 深入讲解这个节点"
          >
            <Sparkles className="h-3 w-3" />
            <span>精讲</span>
          </motion.button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {hasChildren && !isCollapsed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="pl-2">
              {children.map((child, idx) => (
                <MindmapBranch
                  key={`${child.id}-${idx}`}
                  node={child}
                  depth={depth + 1}
                  rootTitle={rootTitle}
                  collapsedIds={collapsedIds}
                  onToggleCollapse={onToggleCollapse}
                  onAskFollowUp={onAskFollowUp}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const MindmapWidget: React.FC<Props> = ({
  data,
  streaming,
  pinned,
  onPinToggle,
  onAskFollowUp,
}) => {
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const root = data.root;

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const countNodes = (n?: MindmapNode): number => {
    if (!n || typeof n !== 'object') return 0;
    const kids = Array.isArray(n.children) ? n.children : [];
    return 1 + kids.reduce((sum, c) => sum + countNodes(c), 0);
  };

  const total = countNodes(root);

  return (
    <WidgetShell
      title={data.title || '知识思维导图'}
      badge={`${total} 个节点`}
      description={data.description || '点击箭头展开/收起分支，点「精讲」随时让 AI 深入拆解'}
      icon={<GitFork className="h-4 w-4" />}
      streaming={streaming}
      pinned={pinned}
      onPinToggle={onPinToggle}
      headerRight={
        collapsedIds.size > 0 ? (
          <button
            type="button"
            onClick={() => setCollapsedIds(new Set())}
            className="rounded-xl px-2 py-1 text-[11px] text-zinc-500 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] cursor-pointer"
          >
            全部展开
          </button>
        ) : null
      }
    >
      {root && root.label ? (
        <div className="overflow-x-auto pb-1">
          <MindmapBranch
            node={root}
            depth={0}
            rootTitle={data.title || root.label}
            collapsedIds={collapsedIds}
            onToggleCollapse={toggleCollapse}
            onAskFollowUp={onAskFollowUp}
          />
        </div>
      ) : (
        <p className="text-xs text-zinc-400">正在构建知识脉络...</p>
      )}
    </WidgetShell>
  );
};
