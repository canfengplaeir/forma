import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { FormaLogo } from './FormaLogo.js';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  compact?: boolean;
  resetKey?: string | number;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, State> {
  state: State = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || '未知渲染错误',
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  componentDidCatch(error: Error) {
    // Keep console diagnostic for developers without crashing the entire runtime silently
    console.error('[Forma ErrorBoundary]', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    const { compact = false } = this.props;

    return (
      <div
        className={`flex w-full items-center justify-center p-6 ${
          compact
            ? 'h-full min-h-[280px] bg-transparent'
            : 'h-[100dvh] bg-[#F8F7F4] dark:bg-[#101114]'
        }`}
      >
        <div className="w-full max-w-md rounded-3xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#16181E] p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <FormaLogo className="h-10 w-10" />
              <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-white shadow-xs ring-2 ring-white dark:ring-[#16181E]">
                <AlertTriangle className="h-3 w-3" />
              </span>
            </div>
            <div>
              <h1 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {compact ? '当前视图遇到了意外渲染异常' : 'Forma 遇到了意外渲染异常'}
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                你的本地对话、闪卡与知识库数据均已安全保存在本地。
              </p>
            </div>
          </div>

          <pre className="max-h-32 overflow-auto rounded-xl bg-black/[0.04] dark:bg-white/[0.05] p-3 font-mono text-[11px] text-rose-600 dark:text-rose-300 whitespace-pre-wrap break-all">
            {this.state.errorMessage}
          </pre>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-900 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              尝试恢复界面
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-10 rounded-xl border border-black/[0.1] dark:border-white/[0.12] px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
            >
              刷新应用
            </button>
          </div>
        </div>
      </div>
    );
  }
}
