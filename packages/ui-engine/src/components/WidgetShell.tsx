import React, { createContext, useContext } from 'react';
import { motion } from 'motion/react';
import { Loader2, PanelRightOpen, Pin, PinOff } from 'lucide-react';

export const WidgetShellActionContext = createContext<{
  onOpenCanvas?: () => void;
}>({});

interface WidgetShellProps {
  title: string;
  badge: string;
  description?: string;
  icon?: React.ReactNode;
  streaming?: boolean;
  pinned?: boolean;
  onPinToggle?: () => void;
  onOpenCanvas?: () => void;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

export const WidgetShell: React.FC<WidgetShellProps> = ({
  title,
  badge,
  description,
  icon,
  streaming,
  pinned,
  onPinToggle,
  onOpenCanvas,
  headerRight,
  children,
}) => {
  const ctx = useContext(WidgetShellActionContext);
  const effectiveOpenCanvas = onOpenCanvas ?? ctx.onOpenCanvas;
  return (
    <motion.section
      initial={{ opacity: 0, y: 10, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
      className="relative my-4 overflow-hidden rounded-[20px] border border-black/[0.075] dark:border-white/[0.09] bg-white dark:bg-[#14161D] shadow-[0_1px_2px_rgba(15,23,42,0.03),0_12px_32px_-14px_rgba(15,23,42,0.09)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.055),0_16px_38px_-14px_rgba(0,0,0,0.58)] transition-all duration-300 hover:border-black/[0.12] dark:hover:border-white/[0.13] hover:shadow-[0_4px_12px_rgba(15,23,42,0.05),0_16px_38px_-14px_rgba(15,23,42,0.13)]"
    >
      {streaming && (
        <div className="absolute inset-x-0 top-0 h-[2px] forma-shimmer bg-gradient-to-r from-blue-500/40 via-sky-400 to-blue-500/40" />
      )}
      <header className="flex items-start justify-between gap-3 border-b border-black/[0.055] dark:border-white/[0.06] bg-gradient-to-b from-[#FAF9F6] to-[#F6F5F1]/60 dark:from-white/[0.03] dark:to-white/[0.01] px-5 py-3.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            {icon && (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-black/[0.045] dark:bg-white/[0.07] text-zinc-700 dark:text-zinc-200">
                {icon}
              </span>
            )}
            <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-zinc-900 dark:text-zinc-100 truncate">
              {title}
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
              {streaming && <Loader2 className="h-3 w-3 animate-spin text-sky-500" />}
              {badge}
            </span>
          </div>
          {description && (
            <p className="mt-1 pl-9 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {description}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0 pt-0.5">
          {headerRight}
          {effectiveOpenCanvas && !streaming && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={effectiveOpenCanvas}
              title="在右侧分屏画布中打开"
              className="inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              <PanelRightOpen className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">分屏</span>
            </motion.button>
          )}
          {onPinToggle && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.93 }}
              onClick={onPinToggle}
              title={pinned ? '取消钉选' : '钉选到工作台'}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                pinned
                  ? 'bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300 ring-1 ring-amber-500/25'
                  : 'text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100'
              }`}
            >
              {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{pinned ? '已钉选' : '钉选'}</span>
            </motion.button>
          )}
        </div>
      </header>
      <div className="p-5">{children}</div>
    </motion.section>
  );
};
