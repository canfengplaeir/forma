import type {
  ErrorNote,
  FlashcardItemSchema,
  FsrsRating,
  PluginRegistry,
  UserComponentPlugin,
  WidgetSegment,
  WidgetState,
} from '@forma/core';
import type { z } from 'zod';

export type RawFlashcardItem = z.infer<typeof FlashcardItemSchema>;

export interface WidgetActionCallbacks {
  onStateChange?: (widgetId: string, nextState: WidgetState) => void;
  onPinToggle?: (segment: WidgetSegment) => void;
  onOpenCanvas?: (segment: WidgetSegment) => void;
  onQuizMistake?: (mistake: Omit<ErrorNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onFlashcardRate?: (
    card: RawFlashcardItem,
    deck: string,
    rating: FsrsRating,
    sourceWidgetId: string,
  ) => void;
  onPomodoroComplete?: (title: string, completedSessions: number) => void;
  onAskFollowUp?: (prompt: string) => void;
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
