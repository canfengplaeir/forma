import type {
  ErrorNote,
  FlashcardItemSchema,
  FsrsRating,
  PluginRegistry,
  UserComponentPlugin,
  UserMemory,
  WidgetSegment,
  WidgetState,
} from '@forma/core';
import type { z } from 'zod';

export type RawFlashcardItem = z.infer<typeof FlashcardItemSchema>;

/**
 * Host capability bridge exposed to sandboxed Manifest v2 plugins via `window.forma.*`.
 * Every call is permission-checked against the plugin's declared `permissions`.
 */
export interface PluginBridgeHost {
  getPluginSettings?: (pluginId: string) => Record<string, string | number | boolean>;
  notify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  addFlashcards?: (
    deck: string,
    cards: Array<{ front: string; back: string; hint?: string }>,
  ) => number;
  saveMemory?: (content: string, category: UserMemory['category']) => void;
  searchKnowledge?: (
    query: string,
    topK?: number,
  ) => Array<{ docTitle: string; excerpt: string; score: number }>;
  getStudySummary?: () => {
    dueFlashcards: number;
    totalFlashcards: number;
    unmasteredErrors: number;
    knowledgeDocs: number;
  };
}

export interface WidgetActionCallbacks {
  onStateChange?: (widgetId: string, nextState: WidgetState) => void;
  onPinToggle?: (segment: WidgetSegment) => void;
  onOpenCanvas?: (segment: WidgetSegment) => void;
  onQuizMistake?: (mistake: Omit<ErrorNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onQuizSubmit?: (score: number, total: number) => void;
  onFlashcardRate?: (
    card: RawFlashcardItem,
    deck: string,
    rating: FsrsRating,
    sourceWidgetId: string,
  ) => void;
  onFlashcardsSaveAll?: (
    cards: RawFlashcardItem[],
    deck: string,
    sourceWidgetId: string,
  ) => void;
  onPomodoroComplete?: (title: string, completedSessions: number) => void;
  onAskFollowUp?: (prompt: string) => void;
  pluginBridge?: PluginBridgeHost;
}

export interface IntelligentRendererProps extends WidgetActionCallbacks {
  content: string;
  messageId: string;
  widgetStates: Record<string, WidgetState>;
  pinnedWidgetIds: Set<string>;
  pluginRegistry?: PluginRegistry;
  userPlugins?: UserComponentPlugin[];
  isDark?: boolean;
}
