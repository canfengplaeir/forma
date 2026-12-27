import React, { useMemo } from 'react';
import {
  parseIntelligentContent,
  type ChartWidgetData,
  type ChecklistWidgetData,
  type ChecklistWidgetState,
  type CodeLabWidgetData,
  type CompareWidgetData,
  type DiagramWidgetData,
  type FlashcardWidgetData,
  type FlashcardWidgetState,
  type HabitWidgetData,
  type HabitWidgetState,
  type MathPlotWidgetData,
  type MindmapWidgetData,
  type PluginRegistry,
  type PomodoroWidgetData,
  type PomodoroWidgetState,
  type QuizWidgetData,
  type QuizWidgetState,
  type SandboxWidgetData,
  type SliderCalcWidgetData,
  type SliderCalcWidgetState,
  type StepsWidgetData,
  type StepsWidgetState,
  type TimelineWidgetData,
  type TimelineWidgetState,
  type UserComponentPlugin,
  type WidgetSegment,
  type WidgetState,
} from '@forma/core';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { MarkdownText } from './MarkdownText.js';
import { WidgetShellActionContext } from './components/WidgetShell.js';
import { ChecklistWidget } from './components/ChecklistWidget.js';
import { QuizWidget } from './components/QuizWidget.js';
import { FlashcardWidget } from './components/FlashcardWidget.js';
import { SliderCalcWidget } from './components/SliderCalcWidget.js';
import { ChartWidget } from './components/ChartWidget.js';
import { TimelineWidget } from './components/TimelineWidget.js';
import { CompareWidget } from './components/CompareWidget.js';
import { MindmapWidget } from './components/MindmapWidget.js';
import { PomodoroWidget } from './components/PomodoroWidget.js';
import { StepsWidget } from './components/StepsWidget.js';
import { HabitWidget } from './components/HabitWidget.js';
import { DiagramWidget } from './components/DiagramWidget.js';
import { CodeLabWidget } from './components/CodeLabWidget.js';
import { MathPlotWidget } from './components/MathPlotWidget.js';
import { SandboxWidget } from './components/SandboxWidget.js';
import type { IntelligentRendererProps, WidgetActionCallbacks } from './types.js';

interface SingleWidgetProps extends WidgetActionCallbacks {
  segment: WidgetSegment;
  widgetState?: WidgetState;
  pluginRegistry?: PluginRegistry;
  userPlugins?: UserComponentPlugin[];
  pinned?: boolean;
  isDark?: boolean;
}

function injectPluginDataIntoHtml(templateHtml: string, data: unknown): string {
  // Escape closing script tags safely so untrusted model JSON cannot break out of script block
  const safeJson = JSON.stringify(data ?? {}).replace(/<\/script>/gi, '<\\/script>');
  const dataScript = `<script>window.__FORMA_DATA__ = ${safeJson};</script>`;
  if (/<head[\s>]/i.test(templateHtml)) {
    return templateHtml.replace(/<head([\s>])/i, `<head$1${dataScript}`);
  }
  return `${dataScript}${templateHtml}`;
}

interface WidgetBoundaryProps {
  widgetType: string;
  rawPayload: string;
  children: React.ReactNode;
}

interface WidgetBoundaryState {
  failed: boolean;
  message: string;
}

class WidgetErrorBoundary extends React.Component<WidgetBoundaryProps, WidgetBoundaryState> {
  state: WidgetBoundaryState = { failed: false, message: '' };

  static getDerivedStateFromError(error: Error): WidgetBoundaryState {
    return { failed: true, message: error?.message || '组件渲染异常' };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="my-3 rounded-2xl border border-rose-500/25 bg-rose-500/[0.06] p-4 text-xs text-rose-800 dark:text-rose-200 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            组件渲染保护已隔离异常（iui:{this.props.widgetType}）：{this.state.message}
          </span>
          <button
            type="button"
            onClick={() => this.setState({ failed: false, message: '' })}
            className="inline-flex items-center gap-1 rounded-lg border border-current/25 px-2 py-0.5 text-[11px] hover:bg-black/5 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            重试
          </button>
        </div>
        <pre className="max-h-32 overflow-auto rounded-xl bg-black/80 p-2.5 font-mono text-[11px] text-zinc-200">
          {this.props.rawPayload.slice(0, 800)}
        </pre>
      </div>
    );
  }
}

export const WidgetBlockRenderer: React.FC<SingleWidgetProps> = ({
  segment,
  widgetState,
  pluginRegistry,
  userPlugins,
  pinned,
  isDark,
  onStateChange,
  onPinToggle,
  onOpenCanvas,
  onQuizMistake,
  onQuizSubmit,
  onFlashcardRate,
  onFlashcardsSaveAll,
  onPomodoroComplete,
  onAskFollowUp,
  pluginBridge,
}) => {
  const streaming = segment.status === 'streaming';
  const handlePin = onPinToggle ? () => onPinToggle(segment) : undefined;
  const handleCanvas = onOpenCanvas ? () => onOpenCanvas(segment) : undefined;

  const wrap = (node: React.ReactNode) => (
    <WidgetErrorBoundary widgetType={segment.widgetType} rawPayload={segment.raw}>
      <WidgetShellActionContext.Provider value={{ onOpenCanvas: handleCanvas }}>
        {node}
      </WidgetShellActionContext.Provider>
    </WidgetErrorBoundary>
  );

  if (segment.status === 'error') {
    return (
      <div className="my-3 rounded-xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
        <div className="flex items-center gap-1.5 font-semibold">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          组件解析降级（iui:{segment.widgetType}）：{segment.errorMessage}
        </div>
        <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-slate-900/90 p-2 font-mono text-[11px] text-slate-200">
          {segment.raw}
        </pre>
      </div>
    );
  }

  switch (segment.widgetType) {
    case 'checklist':
      return wrap(
        <ChecklistWidget
          widgetId={segment.id}
          data={(segment.data as Partial<ChecklistWidgetData>) ?? {}}
          state={widgetState?.kind === 'checklist' ? (widgetState as ChecklistWidgetState) : undefined}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
          onStateChange={(st) => onStateChange?.(segment.id, st)}
        />,
      );

    case 'quiz':
      return wrap(
        <QuizWidget
          widgetId={segment.id}
          data={(segment.data as Partial<QuizWidgetData>) ?? {}}
          state={widgetState?.kind === 'quiz' ? (widgetState as QuizWidgetState) : undefined}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
          onStateChange={(st) => onStateChange?.(segment.id, st)}
          onQuizMistake={onQuizMistake}
          onQuizSubmit={onQuizSubmit}
          onAskFollowUp={onAskFollowUp}
        />,
      );

    case 'flashcard':
      return wrap(
        <FlashcardWidget
          widgetId={segment.id}
          data={(segment.data as Partial<FlashcardWidgetData>) ?? {}}
          state={widgetState?.kind === 'flashcard' ? (widgetState as FlashcardWidgetState) : undefined}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
          onStateChange={(st) => onStateChange?.(segment.id, st)}
          onFlashcardRate={onFlashcardRate}
          onFlashcardsSaveAll={onFlashcardsSaveAll}
        />,
      );

    case 'slider-calc':
      return wrap(
        <SliderCalcWidget
          widgetId={segment.id}
          data={(segment.data as Partial<SliderCalcWidgetData>) ?? {}}
          state={widgetState?.kind === 'slider-calc' ? (widgetState as SliderCalcWidgetState) : undefined}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
          onStateChange={(st) => onStateChange?.(segment.id, st)}
        />,
      );

    case 'chart':
      return wrap(
        <ChartWidget
          data={(segment.data as Partial<ChartWidgetData>) ?? {}}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
        />,
      );

    case 'timeline':
      return wrap(
        <TimelineWidget
          widgetId={segment.id}
          data={(segment.data as Partial<TimelineWidgetData>) ?? {}}
          state={widgetState?.kind === 'timeline' ? (widgetState as TimelineWidgetState) : undefined}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
          onStateChange={(st) => onStateChange?.(segment.id, st)}
        />,
      );

    case 'compare':
      return wrap(
        <CompareWidget
          data={(segment.data as Partial<CompareWidgetData>) ?? {}}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
        />,
      );

    case 'mindmap':
      return wrap(
        <MindmapWidget
          data={(segment.data as Partial<MindmapWidgetData>) ?? {}}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
          onAskFollowUp={onAskFollowUp}
        />,
      );

    case 'pomodoro':
      return wrap(
        <PomodoroWidget
          widgetId={segment.id}
          data={(segment.data as Partial<PomodoroWidgetData>) ?? {}}
          state={widgetState?.kind === 'pomodoro' ? (widgetState as PomodoroWidgetState) : undefined}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
          onStateChange={(st) => onStateChange?.(segment.id, st)}
          onComplete={onPomodoroComplete}
        />,
      );

    case 'steps':
      return wrap(
        <StepsWidget
          widgetId={segment.id}
          data={(segment.data as Partial<StepsWidgetData>) ?? {}}
          state={widgetState?.kind === 'steps' ? (widgetState as StepsWidgetState) : undefined}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
          onStateChange={(st) => onStateChange?.(segment.id, st)}
          onAskFollowUp={onAskFollowUp}
        />,
      );

    case 'habit':
      return wrap(
        <HabitWidget
          widgetId={segment.id}
          data={(segment.data as Partial<HabitWidgetData>) ?? {}}
          state={widgetState?.kind === 'habit' ? (widgetState as HabitWidgetState) : undefined}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
          onStateChange={(st) => onStateChange?.(segment.id, st)}
        />,
      );

    case 'diagram':
      return wrap(
        <DiagramWidget
          data={(segment.data as Partial<DiagramWidgetData>) ?? {}}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
          onAskFollowUp={onAskFollowUp}
        />,
      );

    case 'code-lab':
      return wrap(
        <CodeLabWidget
          widgetId={segment.id}
          data={(segment.data as Partial<CodeLabWidgetData>) ?? {}}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
          onAskFollowUp={onAskFollowUp}
        />,
      );

    case 'math-plot':
      return wrap(
        <MathPlotWidget
          data={(segment.data as Partial<MathPlotWidgetData>) ?? {}}
          streaming={streaming}
          pinned={pinned}
          onPinToggle={handlePin}
          onAskFollowUp={onAskFollowUp}
        />,
      );

    case 'sandbox':
      return wrap(
        <SandboxWidget
          widgetId={segment.id}
          data={(segment.data as Partial<SandboxWidgetData>) ?? {}}
          streaming={streaming}
          pinned={pinned}
          isDark={isDark}
          onPinToggle={handlePin}
        />,
      );

    default: {
      const plugin = pluginRegistry?.getComponentPlugin(segment.widgetType);
      if (plugin && typeof plugin.renderer === 'function') {
        const PluginRenderer = plugin.renderer as React.ComponentType<SingleWidgetProps>;
        return wrap(
          <PluginRenderer
            segment={segment}
            widgetState={widgetState}
            pluginRegistry={pluginRegistry}
            userPlugins={userPlugins}
            pinned={pinned}
            isDark={isDark}
            onStateChange={onStateChange}
            onPinToggle={onPinToggle}
            onOpenCanvas={onOpenCanvas}
            onQuizMistake={onQuizMistake}
            onQuizSubmit={onQuizSubmit}
            onFlashcardRate={onFlashcardRate}
            onFlashcardsSaveAll={onFlashcardsSaveAll}
            onAskFollowUp={onAskFollowUp}
          />,
        );
      }

      const userPlugin = userPlugins?.find(
        (p) =>
          !p.deletedAt &&
          p.enabled &&
          p.widgetType &&
          p.templateHtml &&
          p.widgetType === segment.widgetType,
      );
      if (userPlugin) {
        const html = injectPluginDataIntoHtml(userPlugin.templateHtml, segment.data);
        const savedData =
          widgetState && 'data' in widgetState
            ? (widgetState.data as Record<string, unknown>)
            : undefined;
        return wrap(
          <SandboxWidget
            widgetId={segment.id}
            data={{
              title: segment.title || userPlugin.name,
              html,
            }}
            initialState={savedData}
            pluginSettings={pluginBridge?.getPluginSettings?.(userPlugin.id)}
            pluginPermissions={userPlugin.permissions}
            pluginManifestVersion={userPlugin.manifestVersion}
            pluginBridge={pluginBridge}
            streaming={streaming}
            pinned={pinned}
            isDark={isDark}
            onPinToggle={handlePin}
            onPluginStateSave={(nextData) =>
              onStateChange?.(segment.id, {
                kind: userPlugin.widgetType,
                data: nextData,
                updatedAt: new Date().toISOString(),
              })
            }
            onAskFollowUp={onAskFollowUp}
          />,
        );
      }

      return (
        <div className="my-3 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#FAFAF8] dark:bg-white/[0.03] p-3.5 text-xs">
          <div className="font-semibold text-zinc-700 dark:text-zinc-200">
            未注册的插件组件：iui:{segment.widgetType}
          </div>
          <pre className="mt-2 overflow-auto font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
            {segment.raw}
          </pre>
        </div>
      );
    }
  }
};

export const IntelligentRenderer: React.FC<IntelligentRendererProps> = ({
  content,
  messageId,
  widgetStates,
  pinnedWidgetIds,
  pluginRegistry,
  userPlugins,
  isDark,
  onStateChange,
  onPinToggle,
  onOpenCanvas,
  onQuizMistake,
  onQuizSubmit,
  onFlashcardRate,
  onFlashcardsSaveAll,
  onPomodoroComplete,
  onAskFollowUp,
  pluginBridge,
}) => {
  const segments = useMemo(
    () => parseIntelligentContent(content, messageId),
    [content, messageId],
  );

  return (
    <div className="space-y-1">
      {segments.map((seg, idx) =>
        seg.kind === 'markdown' ? (
          <MarkdownText key={`md-${idx}`} content={seg.content} />
        ) : (
          <div key={seg.id} className="relative group/widget">
            <WidgetBlockRenderer
              segment={seg}
              widgetState={widgetStates[seg.id]}
              pluginRegistry={pluginRegistry}
              userPlugins={userPlugins}
              pinned={pinnedWidgetIds.has(seg.id)}
              isDark={isDark}
              onStateChange={onStateChange}
              onPinToggle={onPinToggle}
              onOpenCanvas={onOpenCanvas}
              onQuizMistake={onQuizMistake}
              onQuizSubmit={onQuizSubmit}
              onFlashcardRate={onFlashcardRate}
              onFlashcardsSaveAll={onFlashcardsSaveAll}
              onPomodoroComplete={onPomodoroComplete}
              onAskFollowUp={onAskFollowUp}
              pluginBridge={pluginBridge}
            />
          </div>
        ),
      )}
    </div>
  );
};
