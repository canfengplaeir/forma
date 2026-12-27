import React, { useEffect, useState } from 'react';
import {
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from 'lucide-react';
import { FormaLogo } from './FormaLogo.js';
import {
  desktopWindowHideToTray,
  desktopWindowMinimize,
  desktopWindowToggleMaximize,
  getTauriRuntimeInfo,
  subscribeWindowMaximized,
} from '../services/tauriBridge.js';

interface DesktopTitlebarProps {
  title: string;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onOpenPalette: () => void;
  onMaximizedChange?: (maximized: boolean) => void;
}

/**
 * Clean frameless Windows / Desktop titlebar for Tauri v2 (`decorations: false`).
 * Relies purely on native `data-tauri-drag-region` so single-drag, Aero Snap,
 * and native double-click maximize/restore work reliably without JS race conditions.
 */
export const DesktopTitlebar: React.FC<DesktopTitlebarProps> = ({
  title,
  sidebarCollapsed,
  onToggleSidebar,
  onOpenPalette,
  onMaximizedChange,
}) => {
  const [maximized, setMaximized] = useState(false);
  const [globalShortcut, setGlobalShortcut] = useState<string | null>(null);

  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | null = null;

    void subscribeWindowMaximized((next) => {
      if (disposed) return;
      setMaximized(next);
      onMaximizedChange?.(next);
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        cleanup = fn;
      }
    });

    void getTauriRuntimeInfo().then((info) => {
      if (!disposed) {
        setGlobalShortcut(info?.globalShortcut ?? null);
      }
    });

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [onMaximizedChange]);

  const hideTooltip = globalShortcut
    ? `隐藏到托盘（${globalShortcut} 唤起）`
    : '隐藏到系统托盘';

  return (
    <header
      data-tauri-drag-region
      className="relative z-40 flex h-[38px] w-full shrink-0 select-none items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07] bg-[var(--forma-sidebar)] pl-2.5 pr-0"
    >
      {/* Left: Sidebar toggle + brand + breadcrumb */}
      <div className="flex min-w-0 flex-1 items-center gap-2 pr-3" data-tauri-drag-region>
        <button
          type="button"
          data-tauri-drag-region="false"
          onClick={onToggleSidebar}
          title={sidebarCollapsed ? '展开侧栏 (Ctrl+B)' : '收起侧栏 (Ctrl+B)'}
          aria-label={sidebarCollapsed ? '展开侧栏' : '收起侧栏'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100 transition-colors cursor-pointer"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-3.5 w-3.5" />
          ) : (
            <PanelLeftClose className="h-3.5 w-3.5" />
          )}
        </button>

        <div className="flex items-center gap-2 min-w-0 pointer-events-none">
          <FormaLogo className="h-4.5 w-4.5 shrink-0" />
          <span className="text-[12px] font-semibold tracking-[-0.015em] text-zinc-900 dark:text-zinc-100">
            Forma
          </span>
          <span className="text-zinc-300 dark:text-zinc-700">/</span>
          <span className="truncate text-[11.5px] text-zinc-500 dark:text-zinc-400 max-w-[220px]">
            {title}
          </span>
        </div>
      </div>

      {/* Center: Quiet Search / Command Trigger */}
      <div className="hidden sm:flex shrink-0 items-center justify-center px-2">
        <button
          type="button"
          data-tauri-drag-region="false"
          onClick={onOpenPalette}
          className="flex h-[26px] w-[240px] lg:w-[300px] items-center justify-between gap-2 rounded-md border border-black/[0.07] dark:border-white/[0.08] bg-[var(--forma-surface)]/80 px-2.5 text-[11.5px] text-zinc-400 hover:border-black/[0.14] dark:hover:border-white/[0.16] hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Search className="h-3 w-3 shrink-0" />
            <span className="truncate">搜索对话、知识库或命令...</span>
          </span>
          <kbd className="font-mono text-[10px] opacity-75">Ctrl K</kbd>
        </button>
      </div>

      {/* Right: Windows 11 Caption Controls */}
      <div className="flex flex-1 items-center justify-end" data-tauri-drag-region>
        <div className="flex h-[38px] items-stretch" data-tauri-drag-region="false">
          <button
            type="button"
            data-tauri-drag-region="false"
            onClick={() => void desktopWindowMinimize()}
            title="最小化"
            aria-label="最小化"
            className="flex w-[44px] items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5 stroke-[1.75]" />
          </button>

          <button
            type="button"
            data-tauri-drag-region="false"
            onClick={() =>
              void desktopWindowToggleMaximize().then((next) => {
                setMaximized(next);
                onMaximizedChange?.(next);
              })
            }
            title={maximized ? '还原' : '最大化'}
            aria-label={maximized ? '还原' : '最大化'}
            className="flex w-[44px] items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            {maximized ? (
              <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.2">
                <rect x="1.5" y="3.5" width="7" height="7" rx="1" />
                <path d="M3.5 3.5V2.5a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-1" />
              </svg>
            ) : (
              <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.2">
                <rect x="1.75" y="1.75" width="8.5" height="8.5" rx="1.25" />
              </svg>
            )}
          </button>

          <button
            type="button"
            data-tauri-drag-region="false"
            onClick={() => void desktopWindowHideToTray()}
            title={hideTooltip}
            aria-label="关闭窗口"
            className="flex w-[46px] items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-[#E81123] hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5 stroke-[1.75]" />
          </button>
        </div>
      </div>
    </header>
  );
};
