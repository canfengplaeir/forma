import React, { createContext, useContext } from 'react';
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
    <section className="relative my-3.5 overflow-hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-[var(--forma-surface)] transition-colors">
      {streaming && (
        <div className="absolute inset-x-0 top-0 h-[2px] forma-shimmer" />
      )}
      <header className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-2 border-b border-black/[0.06] dark:border-white/[0.07] px-3.5 sm:px-4 py-3">
        <div className="min-w-[160px] flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <div className="flex items-center gap-2 min-w-0">
              {icon && (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center text-zinc-500 dark:text-zinc-400">
                  {icon}
                </span>
              )}
              <h3 className="text-[14px] sm:text-[13.5px] font-semibold tracking-[-0.01em] text-zinc-900 dark:text-zinc-100 truncate">
                {title}
              </h3>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-black/[0.045] dark:bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
              {streaming && <Loader2 className="h-3 w-3 animate-spin" />}
              {badge}
            </span>
          </div>
          {description && (
            <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {description}
            </p>
          )}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1 shrink-0">
          {headerRight}
          {effectiveOpenCanvas && !streaming && (
            <button
              type="button"
              onClick={effectiveOpenCanvas}
              title="在右侧分屏打开"
              aria-label="在右侧分屏打开"
              className="inline-flex h-9 w-9 sm:h-7 sm:w-auto sm:px-2 items-center justify-center gap-1 rounded-lg text-xs text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              <PanelRightOpen className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden lg:inline">分屏</span>
            </button>
          )}
          {onPinToggle && (
            <button
              type="button"
              onClick={onPinToggle}
              title={pinned ? '取消固定' : '固定到工作台'}
              aria-label={pinned ? '取消固定' : '固定到工作台'}
              className={`inline-flex h-9 w-9 sm:h-7 sm:w-auto sm:px-2 items-center justify-center gap-1 rounded-lg text-xs transition-colors cursor-pointer ${
                pinned
                  ? 'bg-black/[0.07] text-zinc-900 dark:bg-white/[0.11] dark:text-zinc-100 font-medium'
                  : 'text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100'
              }`}
            >
              {pinned ? (
                <PinOff className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              ) : (
                <Pin className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              )}
              <span className="hidden sm:inline">{pinned ? '已固定' : '固定'}</span>
            </button>
          )}
        </div>
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
};
