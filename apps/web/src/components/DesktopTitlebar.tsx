import React, { useEffect, useState } from 'react';
import {
  Command,
  Minus,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  desktopWindowHideToTray,
  desktopWindowMinimize,
  desktopWindowStartDragging,
  desktopWindowToggleMaximize,
  subscribeWindowMaximized,
} from '../services/tauriBridge.js';

interface DesktopTitlebarProps {
  title: string;
  sidebarCollapsed: boolean;
  isDark: boolean;
  syncBusy: boolean;
  syncError?: string;
  lastSyncedAt?: string;
  onToggleSidebar: () => void;
  onOpenPalette: () => void;
  onQuickSync: () => void;
  onToggleTheme: () => void;
  onMaximizedChange?: (maximized: boolean) => void;
}

/**
 * Custom frameless Windows / Desktop titlebar for Tauri v2 (`decorations: false`).
 * Combines native window dragging, double-click maximize, centered Command Center pill,
 * sync indicator, and precision Windows 11 caption controls.
 */
export const DesktopTitlebar: React.FC<DesktopTitlebarProps> = ({
  title,
  sidebarCollapsed,
  isDark,
  syncBusy,
  syncError,
  lastSyncedAt,
  onToggleSidebar,
  onOpenPalette,
  onQuickSync,
  onToggleTheme,
  onMaximizedChange,
}) => {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let cleanup = () => {};
    void subscribeWindowMaximized((next) => {
      setMaximized(next);
      onMaximizedChange?.(next);
    }).then((fn) => {
      cleanup = fn;
    });
    return () => cleanup();
  }, [onMaximizedChange]);

  const handleDragMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, a, [data-no-drag="true"]')) return;
    if (e.detail === 2) {
      void desktopWindowToggleMaximize().then((next) => {
        setMaximized(next);
        onMaximizedChange?.(next);
      });
      return;
    }
    void desktopWindowStartDragging();
  };

  return (
    <header
      data-tauri-drag-region
      onMouseDown={handleDragMouseDown}
      className="relative z-40 flex h-[38px] w-full shrink-0 select-none items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07] bg-[#F1F1EC]/92 dark:bg-[#0D0E12]/94 backdrop-blur-xl pl-2.5 pr-0"
    >
      {/* Left: Sidebar toggle + refined brand mark + active context breadcrumb */}
      <div className="flex min-w-0 flex-1 items-center gap-2 pr-3" data-tauri-drag-region>
        <button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarCollapsed ? '展开侧栏 (Ctrl+B)' : '收起侧栏 (Ctrl+B)'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-black/[0.06] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-zinc-100 transition-colors cursor-pointer"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-3.5 w-3.5" />
          ) : (
            <PanelLeftClose className="h-3.5 w-3.5" />
          )}
        </button>

        <div className="flex items-center gap-2 min-w-0 pointer-events-none">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-zinc-900 to-zinc-700 dark:from-zinc-100 dark:to-zinc-300 text-white dark:text-zinc-950 shadow-2xs">
            <Sparkles className="h-3 w-3" />
          </span>
          <span className="text-[12px] font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-100">
            Forma
          </span>
          <span className="text-zinc-300 dark:text-zinc-700">/</span>
          <span className="truncate text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 max-w-[240px]">
            {title}
          </span>
        </div>
      </div>

      {/* Center: Linear/Raycast-inspired Command Center Trigger */}
      <div className="hidden sm:flex shrink-0 items-center justify-center px-2">
        <button
          type="button"
          onClick={onOpenPalette}
          className="group flex h-[26px] w-[260px] lg:w-[340px] items-center justify-between gap-2 rounded-lg border border-black/[0.07] dark:border-white/[0.09] bg-white/75 dark:bg-white/[0.04] px-2.5 text-[11.5px] text-zinc-500 dark:text-zinc-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] hover:border-black/[0.15] dark:hover:border-white/[0.16] hover:bg-white dark:hover:bg-white/[0.07] hover:text-zinc-800 dark:hover:text-zinc-200 transition-all cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Search className="h-3 w-3 shrink-0 opacity-70" />
            <span className="truncate">全局搜索对话、知识库或命令...</span>
          </span>
          <kbd className="inline-flex shrink-0 items-center gap-0.5 rounded border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.05] px-1.5 py-0.2 font-mono text-[9.5px] text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-300">
            <Command className="h-2.5 w-2.5" />K
          </kbd>
        </button>
      </div>

      {/* Right: Sync indicator + Theme + Windows 11 Caption Controls */}
      <div className="flex flex-1 items-center justify-end gap-0.5" data-tauri-drag-region>
        <button
          type="button"
          onClick={onQuickSync}
          disabled={syncBusy}
          title={
            syncError
              ? `上次同步失败：${syncError}`
              : lastSyncedAt
                ? `上次同步：${new Date(lastSyncedAt).toLocaleTimeString()}`
                : '立即同步工作区'
          }
          className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-[11px] text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-900 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100 transition-colors cursor-pointer"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              syncBusy
                ? 'bg-sky-500 animate-ping'
                : syncError
                  ? 'bg-rose-500'
                  : lastSyncedAt
                    ? 'bg-emerald-500'
                    : 'bg-zinc-400/60'
            }`}
          />
          <RefreshCw className={`h-3 w-3 ${syncBusy ? 'animate-spin' : ''}`} />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={isDark ? '切换为暖纸浅色' : '切换为黑曜石深色'}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-900 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100 transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        <span className="mx-1 h-3.5 w-px bg-black/[0.08] dark:bg-white/[0.1]" />

        {/* Native-geometry Windows 11 Caption Controls */}
        <div className="flex h-[38px] items-stretch">
          <button
            type="button"
            onClick={() => void desktopWindowMinimize()}
            title="最小化"
            aria-label="最小化"
            className="flex w-[44px] items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5 stroke-[1.75]" />
          </button>

          <button
            type="button"
            onClick={() =>
              void desktopWindowToggleMaximize().then((next) => {
                setMaximized(next);
                onMaximizedChange?.(next);
              })
            }
            title={maximized ? '向下还原' : '最大化'}
            aria-label={maximized ? '向下还原' : '最大化'}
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
            onClick={() => void desktopWindowHideToTray()}
            title="最小化到系统托盘（Alt+Space 随时唤起）"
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
