import type { WidgetType, WorkspaceSnapshot } from '../types.js';
import type { ModelProviderPlugin } from '../providers/types.js';

export interface SyncResult {
  merged: WorkspaceSnapshot;
  pulledCount: number;
  pushedCount: number;
  syncedAt: string;
  message?: string;
}

export interface SyncPlugin<TConfig = unknown> {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  testConnection(config: TConfig): Promise<{ ok: boolean; message: string }>;
  sync(local: WorkspaceSnapshot, config: TConfig): Promise<SyncResult>;
}

export interface ComponentPlugin {
  readonly id: string;
  readonly name: string;
  readonly widgetType: WidgetType;
  /** Instruction appended to system prompt so LLM knows when & how to emit this widget */
  readonly promptInstruction: string;
  /** Optional React renderer supplied by the plugin in browser/UI environments */
  readonly renderer?: unknown;
}

export interface ToolPlugin {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly parametersSchema: Record<string, unknown>;
  execute(args: Record<string, unknown>): Promise<unknown>;
}

export interface FormaPluginBundle {
  sync?: SyncPlugin<any>[];
  components?: ComponentPlugin[];
  providers?: ModelProviderPlugin[];
  tools?: ToolPlugin[];
}
