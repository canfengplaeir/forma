import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  BookOpen,
  BookmarkPlus,
  Brain,
  Camera,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  FileText,
  GitBranch,
  ImagePlus,
  Layers,
  Lightbulb,
  Mic,
  MicOff,
  MoreHorizontal,
  PanelRightClose,
  Paperclip,
  PenLine,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Settings,
  Sparkles,
  Square,
  Star,
  Tag,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEEPSEEK_MODELS,
  DEFAULT_PROMPT_TEMPLATES,
  getStudioPersona,
  isLocalModelEndpoint,
  modelSupportsVision,
  STUDIO_PERSONAS,
  type AppSettings,
  type ChatMessage,
  type ChatUiMode,
  type Conversation,
  type ErrorNote,
  type FsrsRating,
  type ImageAttachment,
  type PersonaId,
  type PluginRegistry,
  type PromptTemplate,
  type ReasoningEffort,
  type TextFileAttachment,
  type UserComponentPlugin,
  type WidgetSegment,
  type WidgetState,
} from '@forma/core';
import {
  IntelligentRenderer,
  WidgetBlockRenderer,
  type PluginBridgeHost,
  type RawFlashcardItem,
} from '@forma/ui-engine';
import { parseStudyFile } from '../services/fileParser.js';
import { FormaLogo } from './FormaLogo.js';
import { MobileSheet } from './MobileSheet.js';

interface ChatViewProps {
  conversation: Conversation | null;
  settings: AppSettings;
  widgetStates: Record<string, WidgetState>;
  pinnedWidgetIds: Set<string>;
  knowledgeDocCount: number;
  pluginRegistry: PluginRegistry;
  userPlugins: UserComponentPlugin[];
  promptTemplates?: PromptTemplate[];
  pluginBridge?: PluginBridgeHost;
  isStreaming: boolean;
  isDark: boolean;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onApplyProviderProfile?: (profileId: string) => void;
  onSendMessage: (
    text: string,
    attachments?: ImageAttachment[],
    textAttachments?: TextFileAttachment[],
  ) => void;
  onRegenerate: () => void;
  onEditResend: (messageId: string, nextContent: string) => void;
  onStopStreaming: () => void;
  onLoadDemo: () => void;
  onWidgetStateChange: (widgetId: string, state: WidgetState) => void;
  onPinToggle: (segment: WidgetSegment, convId: string, msgId: string) => void;
  onQuizMistake: (mistake: Omit<ErrorNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onQuizSubmit?: (score: number, total: number) => void;
  onFlashcardRate: (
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
  onQuickSaveFlashcard?: (front: string, back: string, deck?: string) => void;
  onQuickSaveMemory?: (content: string) => void;
  onPomodoroComplete?: (title: string, completedSessions: number) => void;
  onNotify?: (msg: string) => void;
  onOpenSettings?: () => void;
  onToggleStarMessage?: (convId: string, msgId: string) => void;
  onToggleConversationTag?: (convId: string, tag: string) => void;
  onForkConversation?: (convId: string, msgId: string) => void;
  onDeleteConversation?: (convId: string) => void;
  externalDraft?: string | null;
  onConsumeExternalDraft?: () => void;
  externalConvMenuOpen?: boolean;
  onExternalConvMenuClose?: () => void;
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void;
}

const SLASH_COMMANDS = [
  {
    cmd: '/plot',
    title: '交互函数图像',
    desc: '绘制带实时参数滑块与坐标读数的 2D 数学曲线',
    prefix: '请用交互函数图像（iui:math-plot）绘制并配参数滑块：',
  },
  {
    cmd: '/diagram',
    title: '架构与流程图',
    desc: '生成可缩放、可点击追问、支持导出 SVG 的拓扑图',
    prefix: '请用架构/流程图（iui:diagram）清晰画出以下系统或流程：',
  },
  {
    cmd: '/codelab',
    title: '在线代码实验室',
    desc: '生成可编辑、在沙箱中实时运行并带断言测试的代码实验',
    prefix: '请用交互代码实验室（iui:code-lab）演示并附带测试用例：',
  },
  {
    cmd: '/sandbox',
    title: '交互动画沙箱',
    desc: '生成独立 HTML/Canvas 实时可调参演示',
    prefix: '请用交互沙箱画布（iui:sandbox）为我可视化演示：',
  },
  {
    cmd: '/steps',
    title: '分步防剧透推导',
    desc: '按步骤逐步解锁思路与公式',
    prefix: '请用分步交互推导（iui:steps）带我一步步理解：',
  },
  {
    cmd: '/mindmap',
    title: '知识思维导图',
    desc: '生成可折叠分支并支持节点精讲的知识脉络',
    prefix: '请用交互思维导图（iui:mindmap）系统梳理：',
  },
  {
    cmd: '/quiz',
    title: '随堂互动测验',
    desc: '出 3~4 道自测题，答错自动收进错题本',
    prefix: '请围绕以下主题出 3 道高质量互动自测题（iui:quiz）并配详细解析：',
  },
  {
    cmd: '/flashcard',
    title: 'FSRS 3D 记忆闪卡',
    desc: '生成正反面 3D 翻转闪卡并接入间隔重复',
    prefix: '请提炼核心考点生成 5 张 3D 记忆闪卡（iui:flashcard）：',
  },
  {
    cmd: '/plan',
    title: '计划清单 + 番茄钟',
    desc: '拆解为待办清单、时间轴与专注计时器',
    prefix: '请帮我制定可执行计划（含 iui:checklist、iui:timeline 和 iui:pomodoro）：',
  },
  {
    cmd: '/calc',
    title: '实时滑块估算器',
    desc: '拖滑块本地零延迟联动计算结果',
    prefix: '请做一个实时滑块参数估算器（iui:slider-calc）：',
  },
  {
    cmd: '/compare',
    title: '多维方案对比',
    desc: '并排对比优劣、成本与推荐结论',
    prefix: '请用多维对比矩阵（iui:compare）深入对比：',
  },
];

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(query);
    setMatches(mq.matches);
    const handler = (e: MediaQueryListEvent) => setMatches(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [query]);
  return matches;
}

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

function hasSpeechRecognitionSupport(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/**
 * Accessible tactile pill toggle switch with generous mobile hit zone (>=44px height).
 */
const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={onChange}
    className="relative inline-flex h-10 w-12 shrink-0 items-center justify-end cursor-pointer focus:outline-none"
  >
    <span
      className={`inline-flex h-6 w-10 items-center rounded-full p-0.5 transition-colors ${
        checked
          ? 'bg-zinc-900 dark:bg-sky-400'
          : 'bg-zinc-300 dark:bg-zinc-700'
      }`}
    >
      <span
        className={`h-5 w-5 rounded-full bg-white dark:bg-zinc-950 shadow-xs transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </span>
  </button>
);

/**
 * Automatically compresses large photos/screenshots on the client via an offscreen canvas
 * (max edge 1600px, JPEG 0.82) to prevent multi-megabyte Base64 bloat in local DB & cloud sync.
 */
async function fileToImageAttachment(file: File): Promise<ImageAttachment> {
  const allowed: ImageAttachment['mimeType'][] = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
  ];
  const fallbackMime: ImageAttachment['mimeType'] = allowed.includes(
    file.type as ImageAttachment['mimeType'],
  )
    ? (file.type as ImageAttachment['mimeType'])
    : 'image/png';

  const readRaw = () =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

  if (file.type === 'image/gif' || file.size <= 220_000) {
    const dataUrl = await readRaw();
    return {
      id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name || 'image.png',
      mimeType: fallbackMime,
      dataUrl,
      sizeBytes: file.size,
    };
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });
    URL.revokeObjectURL(objectUrl);

    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const compressed = canvas.toDataURL('image/jpeg', 0.82);
      const approxBytes = Math.round((compressed.length * 3) / 4);
      return {
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name || 'photo.jpg',
        mimeType: 'image/jpeg',
        dataUrl: compressed,
        sizeBytes: approxBytes,
      };
    }
  } catch {
    // Fallback to raw data URL if canvas compression is unavailable
  }

  const dataUrl = await readRaw();
  return {
    id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: file.name || 'screenshot.png',
    mimeType: fallbackMime,
    dataUrl,
    sizeBytes: file.size,
  };
}

async function fileToTextAttachment(file: File): Promise<TextFileAttachment> {
  const parsed = await parseStudyFile(file);
  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: file.name,
    mimeType: file.type || 'text/plain',
    textContent: parsed.content.slice(0, 80_000),
    sizeBytes: file.size,
  };
}

const ReasoningAccordion: React.FC<{
  text: string;
  durationMs?: number;
  streaming?: boolean;
}> = ({ text, durationMs, streaming }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="mb-3 overflow-hidden rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F1F0EB]/90 dark:bg-white/[0.035]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 sm:min-h-9 w-full items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
      >
        <span className="relative flex h-5 w-5 items-center justify-center rounded-lg bg-black/[0.05] dark:bg-white/[0.07]">
          <Brain className="h-3.5 w-3.5 text-zinc-700 dark:text-sky-300" />
          {streaming && (
            <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-sky-500 animate-ping" />
          )}
        </span>
        <span className="tabular-nums">
          {streaming
            ? '深度思考中...'
            : durationMs
              ? `已思考 ${(durationMs / 1000).toFixed(1)}s`
              : '查看思考过程'}
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.18 }}
          className="ml-auto text-zinc-400"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="border-t border-black/[0.05] dark:border-white/[0.06] px-4 py-3 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400 whitespace-pre-wrap font-mono max-h-64 overflow-y-auto">
              {text}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const ChatView: React.FC<ChatViewProps> = ({
  conversation,
  settings,
  widgetStates,
  pinnedWidgetIds,
  knowledgeDocCount,
  pluginRegistry,
  userPlugins,
  promptTemplates = [],
  pluginBridge,
  isStreaming,
  isDark,
  onUpdateSettings,
  onApplyProviderProfile,
  onSendMessage,
  onRegenerate,
  onEditResend,
  onStopStreaming,
  onLoadDemo,
  onWidgetStateChange,
  onPinToggle,
  onQuizMistake,
  onQuizSubmit,
  onFlashcardRate,
  onFlashcardsSaveAll,
  onQuickSaveFlashcard,
  onQuickSaveMemory,
  onPomodoroComplete,
  onNotify,
  onOpenSettings,
  onToggleStarMessage,
  onToggleConversationTag,
  onForkConversation,
  onDeleteConversation,
  externalDraft,
  onConsumeExternalDraft,
  externalConvMenuOpen = false,
  onExternalConvMenuClose,
  onRegisterBackHandler,
}) => {
  const isMobileViewport = useMediaQuery('(max-width: 767px)');
  const isCoarsePointer = useMediaQuery('(pointer: coarse)');

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ImageAttachment[]>([]);
  const [textAttachments, setTextAttachments] = useState<TextFileAttachment[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [pinnedToBottom, setPinnedToBottom] = useState(true);
  const [listening, setListening] = useState(false);
  const [slashIdx, setSlashIdx] = useState(0);

  // Clean secondary popovers / mobile bottom sheets (only 1 open at a time)
  const [openMenu, setOpenMenu] = useState<'attach' | 'prompts' | 'model' | 'conv' | null>(null);
  const [composerPopoverLayout, setComposerPopoverLayout] = useState<{
    openDownward: boolean;
    maxHeight: number;
  }>({ openDownward: false, maxHeight: 460 });
  const [openMsgMenu, setOpenMsgMenu] = useState<{
    id: string;
    openDownward: boolean;
  } | null>(null);
  const [confirmDeleteActive, setConfirmDeleteActive] = useState(false);

  // Text-selection floating mini-bar for effortless learning & follow-up
  const [selectionBar, setSelectionBar] = useState<{
    text: string;
    x: number;
    y: number;
    below: boolean;
  } | null>(null);

  const [canvasWidget, setCanvasWidget] = useState<{
    segment: WidgetSegment;
    messageId: string;
  } | null>(null);

  const speechSupported = useMemo(() => hasSpeechRecognitionSupport(), []);
  const greeting = useMemo(() => getTimeGreeting(), []);

  const isConvMenuOpen = openMenu === 'conv' || externalConvMenuOpen;

  const closeConvMenu = useCallback(() => {
    setOpenMenu((prev) => (prev === 'conv' ? null : prev));
    if (externalConvMenuOpen) onExternalConvMenuClose?.();
    setConfirmDeleteActive(false);
  }, [externalConvMenuOpen, onExternalConvMenuClose]);

  const closeAllMenus = useCallback(() => {
    setOpenMenu(null);
    setOpenMsgMenu(null);
    if (externalConvMenuOpen) onExternalConvMenuClose?.();
    setConfirmDeleteActive(false);
  }, [externalConvMenuOpen, onExternalConvMenuClose]);

  useEffect(() => {
    if (!externalDraft) return;
    setInput(externalDraft);
    onConsumeExternalDraft?.();
    setTimeout(() => textareaRef.current?.focus(), 0);
  }, [externalDraft, onConsumeExternalDraft]);

  // Stop SpeechRecognition cleanly on unmount
  useEffect(() => {
    return () => {
      try {
        speechRef.current?.stop();
      } catch {
        // ignore
      }
      speechRef.current = null;
    };
  }, []);

  // Register Android hardware / gesture Back handler for overlays (Split-Canvas -> Sheets/Menus)
  const overlayStateRef = useRef({
    canvasWidget,
    openMenu,
    externalConvMenuOpen,
    openMsgMenu,
  });
  overlayStateRef.current = {
    canvasWidget,
    openMenu,
    externalConvMenuOpen,
    openMsgMenu,
  };

  useEffect(() => {
    if (!onRegisterBackHandler) return;
    const hasOpenOverlay = Boolean(
      canvasWidget || openMenu || externalConvMenuOpen || openMsgMenu,
    );
    if (!hasOpenOverlay) {
      onRegisterBackHandler(null);
      return;
    }
    onRegisterBackHandler(() => {
      const cur = overlayStateRef.current;
      if (cur.canvasWidget) {
        setCanvasWidget(null);
        return true;
      }
      if (cur.openMenu || cur.externalConvMenuOpen || cur.openMsgMenu) {
        closeAllMenus();
        return true;
      }
      return false;
    });
    return () => onRegisterBackHandler(null);
  }, [
    canvasWidget,
    closeAllMenus,
    externalConvMenuOpen,
    onRegisterBackHandler,
    openMenu,
    openMsgMenu,
  ]);

  // Close desktop popovers on outside click / Escape
  useEffect(() => {
    if (isMobileViewport) return;
    if (!openMenu && !openMsgMenu && !externalConvMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAllMenus();
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-forma-popover="true"]')) return;
      closeAllMenus();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [closeAllMenus, externalConvMenuOpen, isMobileViewport, openMenu, openMsgMenu]);

  // Listen for text selection inside assistant replies (debounced selectionchange for Android WebView!)
  useEffect(() => {
    let timer: number | null = null;
    const evaluateSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setSelectionBar(null);
        return;
      }
      const text = sel.toString().trim();
      if (text.length < 2 || text.length > 400) {
        setSelectionBar(null);
        return;
      }
      const anchorEl =
        sel.anchorNode instanceof HTMLElement ? sel.anchorNode : sel.anchorNode?.parentElement;
      if (!anchorEl?.closest('[data-assistant-prose="true"]')) {
        setSelectionBar(null);
        return;
      }
      if (sel.rangeCount === 0) {
        setSelectionBar(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        setSelectionBar(null);
        return;
      }
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const halfPad = Math.min(132, Math.max(96, vw / 2 - 12));
      const clampedX = Math.max(halfPad, Math.min(vw - halfPad, rect.left + rect.width / 2));
      const placeBelow = rect.top < 108;
      setSelectionBar({
        text,
        x: clampedX,
        y: placeBelow ? Math.min(vh - 76, rect.bottom + 12) : Math.max(64, rect.top - 10),
        below: placeBelow,
      });
    };
    const scheduleEval = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(evaluateSelection, 220);
    };
    document.addEventListener('selectionchange', scheduleEval);
    document.addEventListener('mouseup', evaluateSelection);
    document.addEventListener('touchend', scheduleEval);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('selectionchange', scheduleEval);
      document.removeEventListener('mouseup', evaluateSelection);
      document.removeEventListener('touchend', scheduleEval);
    };
  }, []);

  const scrollRef = useRef<HTMLDivElement>(null);
  const composerFormRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const speechRef = useRef<{ stop: () => void } | null>(null);

  const activePersona = getStudioPersona(settings.activePersona);
  const chatUiMode: ChatUiMode = settings.chatUiMode ?? 'auto';
  const supportsVision = modelSupportsVision(
    settings.provider.model,
    settings.provider.providerId,
  );

  const allSlashCommands = useMemo<
    Array<{
      cmd: string;
      title: string;
      desc: string;
      prefix: string;
      fromPlugin?: string;
    }>
  >(() => {
    const pluginCmds: Array<{
      cmd: string;
      title: string;
      desc: string;
      prefix: string;
      fromPlugin?: string;
    }> = [];
    const seen = new Set(SLASH_COMMANDS.map((c) => c.cmd.toLowerCase()));
    for (const p of userPlugins) {
      if (p.deletedAt || !p.enabled || !p.slashCommands?.length) continue;
      for (const sc of p.slashCommands) {
        const normalized = sc.cmd.startsWith('/') ? sc.cmd : `/${sc.cmd}`;
        if (seen.has(normalized.toLowerCase())) continue;
        seen.add(normalized.toLowerCase());
        pluginCmds.push({
          cmd: normalized,
          title: sc.title,
          desc: sc.desc,
          prefix: sc.prefix,
          fromPlugin: p.name,
        });
      }
    }
    return [...SLASH_COMMANDS, ...pluginCmds];
  }, [userPlugins]);

  const slashMatches = useMemo(() => {
    if (!input.startsWith('/') || input.includes(' ') || input.includes('\n')) return [];
    const q = input.toLowerCase();
    return allSlashCommands.filter(
      (c) => c.cmd.startsWith(q) || c.title.toLowerCase().includes(q.slice(1)),
    );
  }, [allSlashCommands, input]);

  useEffect(() => {
    setSlashIdx(0);
  }, [slashMatches.length]);

  useEffect(() => {
    setCanvasWidget(null);
    setPinnedToBottom(true);
    closeAllMenus();
    setSelectionBar(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation?.id]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setPinnedToBottom(distanceFromBottom < 96);
    if (selectionBar) setSelectionBar(null);
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !pinnedToBottom) return;
    el.scrollTo({ top: el.scrollHeight, behavior: isStreaming ? 'auto' : 'smooth' });
  }, [
    conversation?.id,
    conversation?.messages.length,
    conversation?.updatedAt,
    isStreaming,
    pinnedToBottom,
  ]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    const maxHeight = isMobileViewport ? 120 : 168;
    ta.style.height = `${Math.min(maxHeight, Math.max(38, ta.scrollHeight))}px`;
  }, [input, isMobileViewport]);

  const applySlashCommand = (cmd: (typeof allSlashCommands)[number]) => {
    setInput(cmd.prefix);
    setTimeout(() => textareaRef.current?.focus(), 10);
  };

  const hasDraftContent =
    Boolean(input.trim()) || attachments.length > 0 || textAttachments.length > 0;

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!hasDraftContent || isStreaming) {
      return;
    }
    closeAllMenus();
    onSendMessage(input, attachments, textAttachments);
    setInput('');
    setAttachments([]);
    setTextAttachments([]);
  };

  const toggleVoiceInput = () => {
    setOpenMenu(null);
    if (listening) {
      try {
        speechRef.current?.stop();
      } catch {
        // ignore
      }
      speechRef.current = null;
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechCtor) return;
    try {
      const rec = new SpeechCtor();
      rec.lang = 'zh-CN';
      rec.interimResults = false;
      rec.continuous = false;
      rec.onresult = (ev) => {
        const parts: string[] = [];
        for (let i = 0; i < ev.results.length; i++) {
          const transcript = ev.results[i]?.[0]?.transcript;
          if (transcript) parts.push(transcript);
        }
        if (parts.length > 0) {
          setInput((prev) => (prev ? `${prev} ${parts.join('')}` : parts.join('')));
        }
      };
      rec.onerror = () => {
        setListening(false);
        speechRef.current = null;
      };
      rec.onend = () => {
        setListening(false);
        speechRef.current = null;
      };
      speechRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      speechRef.current = null;
      onNotify?.('当前环境暂不支持语音识别');
    }
  };

  const ingestFiles = async (files: FileList | File[]) => {
    const imgs: ImageAttachment[] = [];
    const docs: TextFileAttachment[] = [];
    const failedNames: string[] = [];

    for (const f of Array.from(files)) {
      try {
        if (f.type.startsWith('image/')) {
          imgs.push(await fileToImageAttachment(f));
        } else if (
          f.type === 'application/pdf' ||
          f.type.startsWith('text/') ||
          /\.(pdf|md|markdown|txt|json|csv|ts|tsx|js|jsx|py|rs|go|java|c|cpp|h|css|html|yml|yaml|sql)$/i.test(
            f.name,
          )
        ) {
          docs.push(await fileToTextAttachment(f));
        } else {
          failedNames.push(`${f.name}（不支持的格式）`);
        }
      } catch (err) {
        const reason = err instanceof Error ? err.message : '解析失败';
        failedNames.push(`${f.name}（${reason.slice(0, 36)}）`);
      }
    }

    if (imgs.length > 0) setAttachments((prev) => [...prev, ...imgs].slice(0, 4));
    if (docs.length > 0) setTextAttachments((prev) => [...prev, ...docs].slice(0, 4));
    if (failedNames.length > 0) {
      onNotify?.(`部分文件未能加载：${failedNames.join('、')}`);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const imageFiles: File[] = [];
    for (const item of Array.from(e.clipboardData.items)) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      await ingestFiles(imageFiles);
    }
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      onNotify?.('已复制内容');
      setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // ignore
    }
  };

  const exportConversationMd = () => {
    if (!conversation) return;
    const md = [
      `# ${conversation.title}`,
      '',
      ...conversation.messages.map((m) =>
        m.role === 'user' ? `## 用户\n\n${m.content}\n` : `## Forma\n\n${m.content}\n`,
      ),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${conversation.title.replace(/[\\/:*?"<>|]/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
    closeConvMenu();
    onNotify?.('已导出对话为 Markdown');
  };

  const availablePromptTemplates = useMemo(() => {
    const custom = promptTemplates.filter((p) => !p.deletedAt);
    return [...custom, ...DEFAULT_PROMPT_TEMPLATES];
  }, [promptTemplates]);

  const modelShortLabel = useMemo(() => {
    if (settings.provider.model === 'deepseek-flash') return 'DeepSeek Flash';
    if (settings.provider.model === 'deepseek-v4-pro') return 'DeepSeek Pro';
    return settings.provider.model.length > 18
      ? `${settings.provider.model.slice(0, 16)}…`
      : settings.provider.model;
  }, [settings.provider.model]);

  const messages: ChatMessage[] = conversation?.messages ?? [];
  const isEmpty = messages.length === 0;
  const isDesktopEmpty = isEmpty && !isMobileViewport;

  const computeComposerPopoverLayout = useCallback(() => {
    if (typeof window === 'undefined' || !composerFormRef.current) {
      setComposerPopoverLayout({ openDownward: false, maxHeight: 440 });
      return;
    }
    const rect = composerFormRef.current.getBoundingClientRect();
    const spaceAbove = Math.max(0, rect.top - 16);
    const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 16);
    // Prefer opening downward on empty desktop chat ONLY when there is sufficient room (>= 340px) or more room below than above
    const preferDown = isDesktopEmpty && (spaceBelow >= 340 || spaceBelow > spaceAbove);
    const openDownward = preferDown || (spaceAbove < 280 && spaceBelow > spaceAbove);
    const avail = openDownward ? spaceBelow : spaceAbove;
    setComposerPopoverLayout({
      openDownward,
      maxHeight: Math.max(200, Math.min(480, Math.floor(avail))),
    });
  }, [isDesktopEmpty]);

  useEffect(() => {
    if (isMobileViewport) return;
    if (!openMenu && slashMatches.length === 0) return;
    computeComposerPopoverLayout();
    window.addEventListener('resize', computeComposerPopoverLayout);
    return () => window.removeEventListener('resize', computeComposerPopoverLayout);
  }, [computeComposerPopoverLayout, isMobileViewport, openMenu, slashMatches.length]);

  const desktopPopoverPosCls = composerPopoverLayout.openDownward
    ? 'top-full mt-2'
    : 'bottom-full mb-2';

  const needsSetup =
    !settings.provider.apiKey.trim() &&
    !settings.serverSync.serverUrl.trim() &&
    !isLocalModelEndpoint(settings.provider.baseUrl);

  const activeMenuMsg = useMemo(
    () => (openMsgMenu ? messages.find((m) => m.id === openMsgMenu.id) ?? null : null),
    [messages, openMsgMenu],
  );

  const starterItems = useMemo(
    () => [
      {
        label: '润色文字',
        desktopLabel: '润色一段文字',
        desc: '改写得更清晰自然',
        icon: <PenLine className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />,
        action: () => {
          setInput('请帮我把下面这段文字改写得更清晰自然：\n\n');
          textareaRef.current?.focus();
        },
      },
      {
        label: '拆解概念',
        desktopLabel: '解释一个概念',
        desc: '通俗直觉与结构梳理',
        icon: <Lightbulb className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />,
        action: () => {
          setInput('请用直白通俗的话讲清楚：');
          textareaRef.current?.focus();
        },
      },
      {
        label: '代码排错',
        desktopLabel: '写代码或排错',
        desc: '编写实现或定位缺陷',
        icon: <Code2 className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />,
        action: () => {
          setInput('请帮我写一段简洁可靠的代码：');
          textareaRef.current?.focus();
        },
      },
      {
        label: '交互示例',
        desktopLabel: '查看交互组件示例',
        desc: '离线体验 15 款组件',
        icon: <Sparkles className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />,
        action: onLoadDemo,
      },
    ],
    [onLoadDemo],
  );

  // Shared content renderer for Attach / Tools panel (Sheet on mobile, Popover on desktop)
  const renderAttachMenuContent = (mobile: boolean) => {
    const rowCls = mobile
      ? 'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium text-zinc-800 dark:text-zinc-100 active:bg-black/[0.06] dark:active:bg-white/[0.08] transition-colors cursor-pointer'
      : 'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] transition-colors cursor-pointer';
    const iconBoxCls = mobile
      ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/[0.045] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300'
      : 'flex h-4 w-4 shrink-0 items-center justify-center text-zinc-500 dark:text-zinc-400';

    return (
      <div className={mobile ? 'space-y-1' : 'space-y-0.5'}>
        {mobile && (
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              cameraInputRef.current?.click();
            }}
            className={rowCls}
          >
            <span className={iconBoxCls}>
              <Camera className="h-4.5 w-4.5" />
            </span>
            <span>拍照识图</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            imageInputRef.current?.click();
          }}
          className={rowCls}
        >
          <span className={iconBoxCls}>
            <ImagePlus className={mobile ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} />
          </span>
          <span>上传图片或截图</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            docInputRef.current?.click();
          }}
          className={rowCls}
        >
          <span className={iconBoxCls}>
            <Paperclip className={mobile ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} />
          </span>
          <span>附加 PDF 或文档</span>
        </button>
        <button
          type="button"
          onClick={() => setOpenMenu('prompts')}
          className={rowCls}
        >
          <span className={iconBoxCls}>
            <BookOpen className={mobile ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} />
          </span>
          <span>提示词模板库</span>
        </button>
        {speechSupported && (
          <button type="button" onClick={toggleVoiceInput} className={rowCls}>
            <span className={iconBoxCls}>
              {listening ? (
                <MicOff className={`${mobile ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} text-rose-500`} />
              ) : (
                <Mic className={mobile ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} />
              )}
            </span>
            <span>{listening ? '停止语音听写' : '语音输入'}</span>
          </button>
        )}
        {knowledgeDocCount > 0 && (
          <div
            className={
              mobile
                ? 'mt-1.5 flex min-h-12 items-center justify-between border-t border-black/[0.06] dark:border-white/[0.08] pt-2 px-3'
                : 'mt-1 flex items-center justify-between border-t border-black/[0.05] dark:border-white/[0.06] pt-1.5 px-2.5'
            }
          >
            <span
              className={`flex items-center ${mobile ? 'gap-3 text-[14px] font-medium' : 'gap-2 text-xs'} text-zinc-700 dark:text-zinc-200`}
            >
              <span className={iconBoxCls}>
                <BookMarked className={mobile ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} />
              </span>
              <span>知识库检索 ({knowledgeDocCount})</span>
            </span>
            <ToggleSwitch
              checked={settings.useKnowledgeInChat}
              ariaLabel="切换知识库检索"
              onChange={() =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  useKnowledgeInChat: !prev.useKnowledgeInChat,
                }))
              }
            />
          </div>
        )}
      </div>
    );
  };

  // Shared content renderer for Model / Mode / Thinking / Persona panel
  const renderModelMenuContent = (mobile: boolean) => (
    <div className={mobile ? 'space-y-4' : 'space-y-3.5'}>
      {/* 1. Models */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            {settings.provider.providerId === 'deepseek' ? 'DeepSeek 模型' : '自定义模型'}
          </span>
          {onOpenSettings && !mobile && (
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                onOpenSettings();
              }}
              className="rounded-md px-1.5 py-0.5 text-[11px] text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100 cursor-pointer"
            >
              配置接口 →
            </button>
          )}
        </div>
        {settings.provider.providerId === 'deepseek' ? (
          <div className="grid grid-cols-2 gap-2">
            {DEEPSEEK_MODELS.map((m) => {
              const active = settings.provider.model === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      provider: { ...prev.provider, model: m.id },
                    }))
                  }
                  className={`rounded-xl border text-left transition-colors cursor-pointer ${
                    mobile ? 'min-h-[58px] px-3.5 py-2.5' : 'px-2.5 py-2'
                  } ${
                    active
                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                      : 'border-black/[0.08] dark:border-white/[0.09] text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <div className={`${mobile ? 'text-[13.5px]' : 'text-xs'} font-semibold truncate`}>
                    {m.id === 'deepseek-flash' ? 'DeepSeek Flash' : 'DeepSeek Pro'}
                  </div>
                  <div className={`${mobile ? 'text-[11px]' : 'text-[10px]'} mt-0.5 ${active ? 'opacity-75' : 'text-zinc-400'}`}>
                    {m.supportsVision ? '主力 · 识图' : '旗舰纯文本'}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-1.5">
            <input
              type="text"
              value={settings.provider.model}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  provider: { ...prev.provider, model: e.target.value },
                }))
              }
              placeholder="输入模型名称，如 qwen3:14b"
              className={`w-full rounded-xl border border-black/[0.09] dark:border-white/[0.12] bg-[var(--forma-surface-2)] font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500/60 ${
                mobile ? 'min-h-11 px-3.5 py-2 text-sm' : 'px-2.5 py-1.5 text-xs'
              }`}
            />
            <div className="truncate font-mono text-[11px] text-zinc-400">
              接口：{settings.provider.baseUrl}
            </div>
          </div>
        )}
      </div>

      {/* Saved provider profiles */}
      {settings.providerProfiles &&
        settings.providerProfiles.length > 0 &&
        onApplyProviderProfile && (
          <div>
            <div className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <Layers className="h-3 w-3" />
              <span>已保存模型档案</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {settings.providerProfiles.map((prof) => {
                const active = settings.activeProviderProfileId === prof.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => onApplyProviderProfile(prof.id)}
                    className={`rounded-xl font-medium transition-colors cursor-pointer ${
                      mobile ? 'min-h-9 px-3.5 text-xs' : 'px-2.5 py-1 text-[11px]'
                    } ${
                      active
                        ? 'bg-blue-600 text-white dark:bg-sky-400 dark:text-zinc-950'
                        : 'bg-black/[0.05] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {prof.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

      {/* 2. Output Mode */}
      <div className="border-t border-black/[0.06] dark:border-white/[0.07] pt-3.5">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          回复风格
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'auto', label: '智能按需', sub: '日常纯聊 · 需时出组件' },
              { id: 'plain', label: '纯净聊天', sub: '零组件 · 极速省 Token' },
            ] as const
          ).map((mode) => {
            const active = chatUiMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onUpdateSettings((prev) => ({ ...prev, chatUiMode: mode.id }))}
                className={`rounded-xl border text-left transition-colors cursor-pointer ${
                  mobile ? 'min-h-[56px] px-3.5 py-2.5' : 'px-2.5 py-2'
                } ${
                  active
                    ? 'border-blue-600/50 bg-blue-500/10 text-blue-700 dark:border-sky-400/50 dark:bg-sky-400/15 dark:text-sky-300'
                    : 'border-black/[0.08] dark:border-white/[0.09] text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <div className={`${mobile ? 'text-[13.5px]' : 'text-xs'} font-semibold`}>
                  {mode.label}
                </div>
                <div className={`${mobile ? 'text-[11px]' : 'text-[10px]'} mt-0.5 opacity-75`}>
                  {mode.sub}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Thinking + Effort */}
      <div className="border-t border-black/[0.06] dark:border-white/[0.07] pt-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <span
            className={`flex items-center gap-2 font-medium text-zinc-800 dark:text-zinc-100 ${
              mobile ? 'text-[14px]' : 'text-xs'
            }`}
          >
            <Brain className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
            深度思考推理
          </span>
          <ToggleSwitch
            checked={settings.provider.thinkingEnabled}
            ariaLabel="切换深度思考推理"
            onChange={() =>
              onUpdateSettings((prev) => ({
                ...prev,
                provider: {
                  ...prev.provider,
                  thinkingEnabled: !prev.provider.thinkingEnabled,
                },
              }))
            }
          />
        </div>
        {settings.provider.thinkingEnabled && (
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] p-1">
            {(
              [
                { id: 'low', label: '轻度' },
                { id: 'high', label: '深度' },
                { id: 'max', label: '极限' },
              ] as const
            ).map((ef) => (
              <button
                key={ef.id}
                type="button"
                onClick={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    provider: {
                      ...prev.provider,
                      reasoningEffort: ef.id as ReasoningEffort,
                    },
                  }))
                }
                className={`rounded-lg font-medium transition-colors cursor-pointer ${
                  mobile ? 'min-h-10 text-xs' : 'py-1.5 text-[11px]'
                } ${
                  settings.provider.reasoningEffort === ef.id
                    ? 'bg-[var(--forma-surface)] text-zinc-900 dark:text-white shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {ef.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 4. Persona + Tools */}
      <div className="border-t border-black/[0.06] dark:border-white/[0.07] pt-3.5 space-y-3">
        <div>
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            助手角色
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STUDIO_PERSONAS.map((p) => {
              const active = settings.activePersona === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      activePersona: p.id as PersonaId,
                    }))
                  }
                  className={`rounded-full font-medium transition-colors cursor-pointer ${
                    mobile ? 'min-h-9 px-3.5 text-xs' : 'px-2.5 py-1 text-[11px]'
                  } ${
                    active
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'bg-black/[0.05] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {p.shortName}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <span
            className={`flex items-center gap-2 font-medium text-zinc-700 dark:text-zinc-200 ${
              mobile ? 'text-[14px]' : 'text-xs'
            }`}
          >
            <Wrench className="h-4 w-4 text-zinc-400" />
            Agent 工具与插件联网
          </span>
          <ToggleSwitch
            checked={settings.enableAgentTools}
            ariaLabel="切换 Agent 工具与插件联网"
            onChange={() =>
              onUpdateSettings((prev) => ({
                ...prev,
                enableAgentTools: !prev.enableAgentTools,
              }))
            }
          />
        </div>

        {mobile && onOpenSettings && (
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onOpenSettings();
            }}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-black/[0.09] dark:border-white/[0.12] bg-[var(--forma-surface-2)] text-xs font-semibold text-zinc-800 dark:text-zinc-100 active:opacity-80 cursor-pointer"
          >
            <Settings className="h-4 w-4 text-zinc-500" />
            配置模型接口与 API Key
          </button>
        )}
      </div>
    </div>
  );

  // Shared content renderer for Prompt Templates
  const renderPromptTemplatesContent = (mobile: boolean) => (
    <div className={`grid gap-2 ${mobile ? 'grid-cols-1' : 'sm:grid-cols-2'}`}>
      {availablePromptTemplates.map((tpl) => (
        <button
          key={tpl.id}
          type="button"
          onClick={() => {
            setInput(tpl.prompt);
            setOpenMenu(null);
            setTimeout(() => textareaRef.current?.focus(), 0);
          }}
          className={`rounded-xl border border-black/[0.07] dark:border-white/[0.09] bg-[var(--forma-surface-2)]/70 text-left hover:border-blue-500/40 active:opacity-85 transition-colors cursor-pointer ${
            mobile ? 'p-3.5' : 'p-2.5'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={`${mobile ? 'text-[13.5px]' : 'text-xs'} font-semibold text-zinc-800 dark:text-zinc-100 truncate`}>
              {tpl.title}
            </span>
            <span className="shrink-0 rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
              {tpl.category}
            </span>
          </div>
          <p className={`mt-1 line-clamp-2 leading-snug text-zinc-500 dark:text-zinc-400 ${mobile ? 'text-xs' : 'text-[11px]'}`}>
            {tpl.prompt}
          </p>
        </button>
      ))}
    </div>
  );

  // Shared content renderer for Conversation Actions (`···`)
  const renderConvMenuContent = (mobile: boolean) => {
    if (!conversation) return null;
    const rowCls = mobile
      ? 'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium text-zinc-800 dark:text-zinc-100 active:bg-black/[0.06] dark:active:bg-white/[0.08] cursor-pointer'
      : 'flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] cursor-pointer';

    return (
      <div className={mobile ? 'space-y-1.5' : 'space-y-0.5'}>
        {onToggleConversationTag && (
          <div className={`${mobile ? 'pb-3 mb-1' : 'px-2.5 py-2 mb-1'} border-b border-black/[0.06] dark:border-white/[0.07]`}>
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400">
              <Tag className="h-3.5 w-3.5" />
              <span>归类标签</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['学习', '代码', '英语', '工作'].map((t) => {
                const has = conversation.tags?.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onToggleConversationTag(conversation.id, t)}
                    className={`rounded-full font-medium transition-colors cursor-pointer ${
                      mobile ? 'min-h-9 px-3.5 text-xs' : 'px-2.5 py-1 text-[11px]'
                    } ${
                      has
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-black/[0.05] dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <button type="button" onClick={exportConversationMd} className={rowCls}>
          <Download className={`${mobile ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} text-zinc-400`} />
          导出为 Markdown
        </button>
        <button
          type="button"
          onClick={() => {
            closeConvMenu();
            window.print();
          }}
          className={rowCls}
        >
          <Printer className={`${mobile ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} text-zinc-400`} />
          打印 / 另存为 PDF
        </button>
        {onDeleteConversation && (
          <div className="border-t border-black/[0.06] dark:border-white/[0.07] pt-1.5 mt-1">
            <button
              type="button"
              onClick={() => {
                if (confirmDeleteActive) {
                  onDeleteConversation(conversation.id);
                  closeConvMenu();
                } else {
                  setConfirmDeleteActive(true);
                }
              }}
              className={`flex w-full items-center rounded-xl transition-colors cursor-pointer ${
                mobile
                  ? 'min-h-12 gap-3 px-3 py-2.5 text-[14px] font-medium'
                  : 'gap-2 px-2.5 py-2 text-xs'
              } ${
                confirmDeleteActive
                  ? 'bg-rose-600 text-white font-semibold'
                  : 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
              }`}
            >
              <Trash2 className={mobile ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} />
              {confirmDeleteActive ? '再次点击确认删除对话' : '删除此对话'}
            </button>
          </div>
        )}
      </div>
    );
  };

  // Shared content renderer for Message Actions (`···`)
  const renderMessageMenuContent = (msg: ChatMessage, mobile: boolean) => {
    const rowCls = mobile
      ? 'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium text-zinc-800 dark:text-zinc-100 active:bg-black/[0.06] dark:active:bg-white/[0.08] cursor-pointer'
      : 'flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] cursor-pointer';

    return (
      <div className={mobile ? 'space-y-1' : 'space-y-0.5'}>
        {conversation && onToggleStarMessage && (
          <button
            type="button"
            onClick={() => {
              onToggleStarMessage(conversation.id, msg.id);
              setOpenMsgMenu(null);
            }}
            className={rowCls}
          >
            <Star
              className={`${mobile ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} ${
                msg.starred ? 'text-amber-500 fill-current' : 'text-zinc-400'
              }`}
            />
            {msg.starred ? '取消星标收藏' : '收藏到工作台'}
          </button>
        )}
        {conversation && onForkConversation && (
          <button
            type="button"
            onClick={() => {
              onForkConversation(conversation.id, msg.id);
              setOpenMsgMenu(null);
            }}
            className={rowCls}
          >
            <GitBranch className={`${mobile ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} text-zinc-400`} />
            从此分叉新对话
          </button>
        )}
        {(msg.model || msg.usage) && (
          <div
            className={`mt-1.5 border-t border-black/[0.06] dark:border-white/[0.07] font-mono text-zinc-400 space-y-1 ${
              mobile
                ? 'rounded-xl bg-[var(--forma-surface-2)]/70 px-3.5 py-2.5 text-[11.5px]'
                : 'px-2.5 pt-1.5 pb-1 text-[10px]'
            }`}
          >
            {msg.model && <div>模型：{msg.model}</div>}
            {msg.usage?.completionTokens ? (
              <div>
                Token：{msg.usage.promptTokens ?? 0} → {msg.usage.completionTokens}
              </div>
            ) : null}
            {msg.usage?.cacheHitTokens ? (
              <div className="text-emerald-600 dark:text-emerald-400">
                Cache 命中：
                {msg.usage.promptTokens
                  ? `${Math.round((msg.usage.cacheHitTokens / msg.usage.promptTokens) * 100)}%`
                  : msg.usage.cacheHitTokens}
              </div>
            ) : null}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="relative flex h-full w-full overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) void ingestFiles(e.dataTransfer.files);
      }}
    >
      {/* Mobile Native Bottom Sheets (< 768px only) */}
      {isMobileViewport && (
        <>
          <MobileSheet
            open={openMenu === 'attach'}
            onClose={() => setOpenMenu(null)}
            title="添加内容与工具"
          >
            {renderAttachMenuContent(true)}
          </MobileSheet>

          <MobileSheet
            open={openMenu === 'model'}
            onClose={() => setOpenMenu(null)}
            title="模型与对话设置"
          >
            {renderModelMenuContent(true)}
          </MobileSheet>

          <MobileSheet
            open={openMenu === 'prompts'}
            onClose={() => setOpenMenu(null)}
            title="提示词模板"
          >
            {renderPromptTemplatesContent(true)}
          </MobileSheet>

          <MobileSheet
            open={isConvMenuOpen && Boolean(conversation)}
            onClose={closeConvMenu}
            title="对话选项"
          >
            {renderConvMenuContent(true)}
          </MobileSheet>

          <MobileSheet
            open={Boolean(activeMenuMsg)}
            onClose={() => setOpenMsgMenu(null)}
            title="消息操作"
          >
            {activeMenuMsg ? renderMessageMenuContent(activeMenuMsg, true) : null}
          </MobileSheet>
        </>
      )}

      {/* Floating Text-Selection Action Pill (Ask / Save Flashcard / Save Memory) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selectionBar && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.95 }}
                transition={{ duration: 0.14 }}
                style={{ left: selectionBar.x, top: selectionBar.y }}
                onPointerDown={(e) => e.preventDefault()}
                className={`fixed z-[92] -translate-x-1/2 max-w-[calc(100vw-16px)] ${
                  selectionBar.below ? '' : '-translate-y-full'
                } flex items-center gap-0.5 rounded-full border border-black/[0.12] dark:border-white/[0.16] bg-zinc-900/96 dark:bg-[#1E212B]/98 px-1.5 py-1 text-xs font-medium text-white shadow-xl backdrop-blur-xl`}
              >
                <button
                  type="button"
                  onClick={() => {
                    const snippet = selectionBar.text;
                    setSelectionBar(null);
                    window.getSelection()?.removeAllRanges();
                    onSendMessage(`请深入通俗地解释一下这段话：\n> ${snippet}`);
                  }}
                  className="inline-flex min-h-9 sm:min-h-7 items-center gap-1 whitespace-nowrap rounded-full px-3 sm:px-2.5 py-1 hover:bg-white/15 active:bg-white/20 transition-colors cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                  追问
                </button>
                {onQuickSaveFlashcard && (
                  <button
                    type="button"
                    onClick={() => {
                      const snippet = selectionBar.text;
                      setSelectionBar(null);
                      window.getSelection()?.removeAllRanges();
                      onQuickSaveFlashcard(
                        `回顾要点（来自：${conversation?.title || '对话'}）`,
                        snippet,
                        conversation?.title?.slice(0, 14) || '划词摘录',
                      );
                    }}
                    className="inline-flex min-h-9 sm:min-h-7 items-center gap-1 whitespace-nowrap rounded-full px-3 sm:px-2.5 py-1 hover:bg-white/15 active:bg-white/20 transition-colors cursor-pointer"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5 text-emerald-300" />
                    存闪卡
                  </button>
                )}
                {onQuickSaveMemory && (
                  <button
                    type="button"
                    onClick={() => {
                      const snippet = selectionBar.text;
                      setSelectionBar(null);
                      window.getSelection()?.removeAllRanges();
                      onQuickSaveMemory(snippet);
                    }}
                    className="inline-flex min-h-9 sm:min-h-7 items-center gap-1 whitespace-nowrap rounded-full px-3 sm:px-2.5 py-1 hover:bg-white/15 active:bg-white/20 transition-colors cursor-pointer"
                  >
                    <Brain className="h-3.5 w-3.5 text-amber-300" />
                    记记忆
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}

      {/* Drag & drop overlay */}
      <AnimatePresence>
        {dragOver && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-blue-500/50 bg-[var(--forma-surface)]/92 backdrop-blur-md"
          >
            <Upload className="h-7 w-7 text-blue-600 dark:text-sky-400 mb-2" />
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              松开即可添加图片、PDF 或代码文档
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Chat Column */}
      <div className="relative flex min-w-0 flex-1 flex-col h-full">
        {/* Desktop-Only Sticky Conversation Bar (Hidden on mobile — App.tsx renders unified single header) */}
        {conversation && messages.length > 0 && (
          <div className="forma-no-print hidden md:flex items-center justify-between gap-3 border-b border-black/[0.045] dark:border-white/[0.055] bg-[var(--forma-bg)]/90 backdrop-blur-xl px-6 py-2 z-20 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="truncate text-[13.5px] font-medium tracking-[-0.01em] text-zinc-800 dark:text-zinc-100">
                {conversation.title}
              </h2>
              {conversation.tags && conversation.tags.length > 0 && (
                <div className="flex items-center gap-1">
                  {conversation.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-black/[0.045] dark:bg-white/[0.07] px-2 py-0.5 text-[10px] text-zinc-500 dark:text-zinc-400"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="relative shrink-0" data-forma-popover="true">
              <button
                type="button"
                onClick={() => {
                  if (isConvMenuOpen) closeConvMenu();
                  else setOpenMenu('conv');
                }}
                title="对话选项"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-zinc-100 transition-colors cursor-pointer"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              {!isMobileViewport && (
                <AnimatePresence>
                  {isConvMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.96 }}
                      transition={{ duration: 0.14 }}
                      className="absolute right-0 top-full mt-1.5 z-50 w-56 rounded-2xl border border-black/[0.09] dark:border-white/[0.13] bg-[var(--forma-surface)] p-1.5 shadow-xl"
                    >
                      {renderConvMenuContent(false)}
                    </motion.div>
                  )}
                </AnimatePresence>
              )}
            </div>
          </div>
        )}

        {/* Scrollable conversation stage */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className={`forma-print-scroll flex-1 overflow-y-auto px-4 sm:px-8 ${
            isEmpty
              ? 'forma-studio-bg flex flex-col items-center justify-center pt-6 pb-4 md:justify-end md:pb-6 md:pt-8'
              : 'pt-4 md:pt-6 pb-6'
          }`}
        >
          <div className={`mx-auto w-full ${canvasWidget ? 'max-w-[650px]' : 'max-w-[740px]'}`}>
            {isEmpty ? (
              <div className="flex flex-col items-center text-center">
                <FormaLogo className="mb-4 h-12 w-12 md:h-11 md:w-11 drop-shadow-xs" />
                <h1 className="text-[22px] sm:text-[28px] font-semibold tracking-[-0.025em] text-zinc-900 dark:text-zinc-50">
                  {greeting}，有什么可以帮你？
                </h1>
                {needsSetup && onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="mt-3.5 inline-flex min-h-10 sm:min-h-8 items-center gap-2 rounded-full border border-black/[0.09] dark:border-white/[0.14] bg-[var(--forma-surface)] px-4 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 shadow-2xs hover:border-black/[0.2] dark:hover:border-white/[0.26] transition-colors cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span>尚未配置模型 API Key · 前往设置</span>
                  </button>
                )}

                {/* Mobile Balanced 2x2 Starter Card Grid (sits cleanly above bottom-anchored composer) */}
                <div className="mt-7 grid w-full max-w-[380px] grid-cols-2 gap-2.5 md:hidden">
                  {starterItems.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.action}
                      className="flex min-h-[72px] flex-col items-start justify-between rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-[var(--forma-surface)] p-3.5 text-left shadow-2xs active:scale-[0.98] transition-transform cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        {item.icon}
                        <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.label}
                        </span>
                      </div>
                      <span className="mt-1.5 text-[11.5px] leading-snug text-zinc-500 dark:text-zinc-400 line-clamp-1">
                        {item.desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6 sm:space-y-7 pb-4">
                {messages.map((msg, idx) => {
                  const isLastAssistant =
                    msg.role === 'assistant' && idx === messages.length - 1;

                  if (msg.role === 'user') {
                    const isEditingThis = editingMsgId === msg.id;
                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                        className="group flex flex-col items-end gap-1"
                      >
                        <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-br-sm border border-black/[0.06] dark:border-white/[0.09] bg-[var(--forma-surface-2)] px-4 py-2.5 text-[15px] sm:text-[14.5px] leading-[1.68] text-zinc-900 dark:text-zinc-100">
                          {msg.attachments && msg.attachments.length > 0 && (
                            <div className="mb-2 flex flex-wrap gap-2">
                              {msg.attachments.map((att) => (
                                <img
                                  key={att.id}
                                  src={att.dataUrl}
                                  alt={att.name}
                                  className="max-h-48 rounded-xl border border-black/[0.08] dark:border-white/[0.1] object-contain bg-white/50 dark:bg-black/20"
                                />
                              ))}
                            </div>
                          )}
                          {msg.textAttachments && msg.textAttachments.length > 0 && (
                            <div className="mb-2 flex flex-wrap gap-1.5">
                              {msg.textAttachments.map((doc) => (
                                <span
                                  key={doc.id}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/80 dark:bg-black/30 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200"
                                >
                                  <FileText className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                                  {doc.name}
                                </span>
                              ))}
                            </div>
                          )}
                          {isEditingThis ? (
                            <div className="space-y-2 min-w-[240px]">
                              <textarea
                                autoFocus
                                rows={3}
                                value={editingDraft}
                                onChange={(e) => setEditingDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                                  if (e.key === 'Escape') {
                                    setEditingMsgId(null);
                                  } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                                    e.preventDefault();
                                    onEditResend(msg.id, editingDraft);
                                    setEditingMsgId(null);
                                  }
                                }}
                                className="w-full rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-[var(--forma-surface)] p-2.5 text-[15px] sm:text-sm focus:outline-none"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingMsgId(null)}
                                  className="min-h-9 sm:min-h-7 rounded-lg px-3 py-1 text-xs text-zinc-500 hover:bg-black/[0.05] cursor-pointer"
                                >
                                  取消
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onEditResend(msg.id, editingDraft);
                                    setEditingMsgId(null);
                                  }}
                                  className="min-h-9 sm:min-h-7 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3.5 py-1 text-xs font-medium text-white dark:text-zinc-900 cursor-pointer"
                                >
                                  保存重发
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                          )}
                        </div>
                        {!isStreaming && !isEditingThis && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsgId(msg.id);
                              setEditingDraft(msg.content);
                            }}
                            className="inline-flex min-h-8 sm:min-h-6 items-center gap-1 rounded-lg px-2.5 py-1 text-xs sm:text-[11px] text-zinc-500 dark:text-zinc-400 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-within:opacity-100 hover:text-zinc-800 dark:hover:text-zinc-200 transition-opacity cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                            编辑
                          </button>
                        )}
                      </motion.div>
                    );
                  }

                  const isThisMsgMenuOpen = openMsgMenu?.id === msg.id;

                  return (
                    <article key={msg.id} className="group min-w-0">
                      <div className="mb-1.5 flex items-center gap-2">
                        <FormaLogo className="h-5 w-5 shrink-0" />
                        <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                          Forma
                        </span>
                        {msg.starred && (
                          <Star className="h-3 w-3 text-amber-500 fill-current" />
                        )}
                      </div>

                      <div className="min-w-0 pl-0 sm:pl-7" data-assistant-prose="true">
                        {msg.reasoningContent && (
                          <ReasoningAccordion
                            text={msg.reasoningContent}
                            durationMs={msg.thinkingDurationMs}
                            streaming={isLastAssistant && isStreaming && !msg.content}
                          />
                        )}

                        {msg.toolCalls && msg.toolCalls.length > 0 && (
                          <div className="mb-3 flex flex-wrap gap-1.5">
                            {msg.toolCalls.map((tc) => (
                              <span
                                key={tc.id}
                                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.07] dark:border-white/[0.09] bg-[#F1F0EB] dark:bg-white/[0.04] px-2.5 py-1 text-[11px] text-zinc-600 dark:text-zinc-300"
                              >
                                <Wrench
                                  className={`h-3 w-3 ${
                                    tc.status === 'running'
                                      ? 'animate-spin text-blue-500'
                                      : 'text-emerald-500'
                                  }`}
                                />
                                <span className="font-mono font-semibold">{tc.name}</span>
                                {tc.resultSummary && (
                                  <span className="text-zinc-500 dark:text-zinc-400">
                                    · {tc.resultSummary}
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        )}

                        {msg.content ? (
                          <IntelligentRenderer
                            content={msg.content}
                            messageId={msg.id}
                            widgetStates={widgetStates}
                            pinnedWidgetIds={pinnedWidgetIds}
                            pluginRegistry={pluginRegistry}
                            userPlugins={userPlugins}
                            isDark={isDark}
                            onStateChange={onWidgetStateChange}
                            onPinToggle={(seg) =>
                              conversation && onPinToggle(seg, conversation.id, msg.id)
                            }
                            onOpenCanvas={(seg) =>
                              setCanvasWidget({ segment: seg, messageId: msg.id })
                            }
                            onQuizMistake={onQuizMistake}
                            onQuizSubmit={onQuizSubmit}
                            onFlashcardRate={onFlashcardRate}
                            onFlashcardsSaveAll={onFlashcardsSaveAll}
                            onPomodoroComplete={onPomodoroComplete}
                            onAskFollowUp={(prompt) => onSendMessage(prompt)}
                            pluginBridge={pluginBridge}
                          />
                        ) : isLastAssistant && isStreaming ? (
                          <div className="space-y-2.5 py-2">
                            <div className="h-3.5 w-3/4 rounded-full forma-shimmer" />
                            <div className="h-3.5 w-1/2 rounded-full forma-shimmer" />
                          </div>
                        ) : null}

                        {/* Touch-accessible minimal message footer */}
                        {!(isLastAssistant && isStreaming) && msg.content && (
                          <div className="mt-2.5 flex items-center gap-1 text-zinc-400 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg)}
                              title="复制回复"
                              aria-label="复制回复"
                              className="flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                            >
                              {copiedMsgId === msg.id ? (
                                <Check className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                              )}
                            </button>
                            {isLastAssistant && (
                              <button
                                type="button"
                                onClick={onRegenerate}
                                title="重新生成"
                                aria-label="重新生成"
                                className="flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                              >
                                <RefreshCw className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                              </button>
                            )}
                            <div className="relative" data-forma-popover="true">
                              <button
                                type="button"
                                onClick={(e) => {
                                  if (isThisMsgMenuOpen) {
                                    setOpenMsgMenu(null);
                                  } else {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setOpenMenu(null);
                                    setOpenMsgMenu({
                                      id: msg.id,
                                      openDownward: rect.top < 220,
                                    });
                                  }
                                }}
                                title="更多操作"
                                aria-label="更多操作"
                                className="flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                              >
                                <MoreHorizontal className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                              </button>

                              {!isMobileViewport && (
                                <AnimatePresence>
                                  {isThisMsgMenuOpen && (
                                    <motion.div
                                      initial={{ opacity: 0, y: openMsgMenu?.openDownward ? -4 : 4, scale: 0.96 }}
                                      animate={{ opacity: 1, y: 0, scale: 1 }}
                                      exit={{ opacity: 0, y: openMsgMenu?.openDownward ? -4 : 4, scale: 0.96 }}
                                      transition={{ duration: 0.12 }}
                                      className={`absolute left-0 z-50 w-52 rounded-2xl border border-black/[0.09] dark:border-white/[0.13] bg-[var(--forma-surface)] p-1.5 shadow-xl ${
                                        openMsgMenu?.openDownward
                                          ? 'top-full mt-1.5'
                                          : 'bottom-full mb-1.5'
                                      }`}
                                    >
                                      {renderMessageMenuContent(msg, false)}
                                    </motion.div>
                                  )}
                                </AnimatePresence>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Composer Container: Always bottom-anchored on mobile (< md); centered on desktop empty chat, bottom-docked on active chat */}
        <div
          className={`forma-no-print relative z-20 shrink-0 px-3 sm:px-6 ${
            isEmpty
              ? 'pt-2 pb-2.5 safe-pb md:flex-1 md:pt-1 md:pb-10'
              : 'border-t border-black/[0.045] dark:border-white/[0.055] bg-[var(--forma-bg)]/95 backdrop-blur-xl pt-2.5 pb-2.5 sm:pt-3 sm:pb-4 safe-pb'
          }`}
        >
          <div
            className={`relative mx-auto ${
              canvasWidget ? 'max-w-[650px]' : 'max-w-[740px]'
            }`}
            data-forma-popover="true"
          >
            {/* Tight relative anchor around the composer form so downward/upward popovers never sit past starter pills */}
            <div className="relative">
            {/* Floating Scroll-to-Bottom Pill — anchored cleanly above composer, z-10 so it NEVER bleeds through sheets/popovers */}
            <AnimatePresence>
              {!pinnedToBottom && !isEmpty && !openMenu && !openMsgMenu && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, y: 8, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.92 }}
                  onClick={() => {
                    setPinnedToBottom(true);
                    scrollRef.current?.scrollTo({
                      top: scrollRef.current.scrollHeight,
                      behavior: 'smooth',
                    });
                  }}
                  className="absolute bottom-full left-1/2 z-10 mb-3 -translate-x-1/2 inline-flex min-h-9 sm:min-h-8 items-center gap-1.5 rounded-full border border-black/[0.09] dark:border-white/[0.14] bg-[var(--forma-surface)] px-3.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 shadow-lg cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                  回到底部
                </motion.button>
              )}
            </AnimatePresence>

            {/* Desktop Popover 1: `+` Attachments, Prompts & Knowledge */}
            {!isMobileViewport && (
              <AnimatePresence>
                {openMenu === 'attach' && (
                  <motion.div
                    initial={{ opacity: 0, y: composerPopoverLayout.openDownward ? -6 : 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: composerPopoverLayout.openDownward ? -4 : 4, scale: 0.97 }}
                    transition={{ duration: 0.12 }}
                    style={{ maxHeight: composerPopoverLayout.maxHeight }}
                    className={`absolute left-0 z-50 w-60 overflow-y-auto rounded-2xl border border-black/[0.09] dark:border-white/[0.13] bg-[var(--forma-surface)] p-1.5 shadow-xl ${desktopPopoverPosCls}`}
                  >
                    {renderAttachMenuContent(false)}
                  </motion.div>
                )}
              </AnimatePresence>
            )}

            {/* Desktop Popover 1b: Prompt Library Sub-Panel */}
            {!isMobileViewport && (
              <AnimatePresence>
                {openMenu === 'prompts' && (
                  <motion.div
                    initial={{ opacity: 0, y: composerPopoverLayout.openDownward ? -8 : 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: composerPopoverLayout.openDownward ? -6 : 6, scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    style={{ maxHeight: Math.min(340, composerPopoverLayout.maxHeight) }}
                    className={`absolute left-0 right-0 z-50 overflow-y-auto rounded-2xl border border-black/[0.09] dark:border-white/[0.13] bg-[var(--forma-surface)] p-2.5 shadow-2xl ${desktopPopoverPosCls}`}
                  >
                    <div className="mb-2 flex items-center justify-between px-1.5">
                      <span className="text-[11px] font-medium text-zinc-400">
                        提示词模板 · 点击填入
                      </span>
                      <button
                        type="button"
                        onClick={() => setOpenMenu(null)}
                        className="rounded-lg p-1 text-zinc-400 hover:bg-black/[0.05] hover:text-zinc-700 dark:hover:bg-white/[0.07] dark:hover:text-zinc-200 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {renderPromptTemplatesContent(false)}
                  </motion.div>
                )}
              </AnimatePresence>
            )}

            {/* Desktop Popover 2: Unified Model, Thinking, Mode & Persona Panel (viewport-measured clamp, zero top/bottom clipping!) */}
            {!isMobileViewport && (
              <AnimatePresence>
                {openMenu === 'model' && (
                  <motion.div
                    initial={{ opacity: 0, y: composerPopoverLayout.openDownward ? -8 : 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: composerPopoverLayout.openDownward ? -6 : 6, scale: 0.96 }}
                    transition={{ duration: 0.14 }}
                    style={{ maxHeight: composerPopoverLayout.maxHeight }}
                    className={`absolute left-10 z-50 w-[356px] overflow-y-auto rounded-2xl border border-black/[0.09] dark:border-white/[0.13] bg-[var(--forma-surface)] p-4 shadow-2xl ${desktopPopoverPosCls}`}
                  >
                    {renderModelMenuContent(false)}
                  </motion.div>
                )}
              </AnimatePresence>
            )}

            {/* `/` Slash Command Popover (viewport-measured direction & maxHeight) */}
            <AnimatePresence>
              {slashMatches.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: composerPopoverLayout.openDownward ? -8 : 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: composerPopoverLayout.openDownward ? -6 : 6, scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                  style={{ maxHeight: Math.min(300, composerPopoverLayout.maxHeight) }}
                  className={`absolute left-0 right-0 z-50 overflow-hidden rounded-2xl border border-black/[0.09] dark:border-white/[0.13] bg-[var(--forma-surface)] p-1.5 shadow-2xl ${
                    !isMobileViewport && composerPopoverLayout.openDownward ? 'top-full mt-2' : 'bottom-full mb-2'
                  }`}
                >
                  <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                    斜杠指令{isMobileViewport ? ' · 点击选用' : ' · Enter / Tab 选用'}
                  </div>
                  <div className="grid sm:grid-cols-2 gap-1 max-h-60 overflow-y-auto">
                    {slashMatches.map((item, idx) => (
                      <button
                        key={item.cmd}
                        type="button"
                        onMouseEnter={() => setSlashIdx(idx)}
                        onClick={() => applySlashCommand(item)}
                        className={`flex min-h-11 sm:min-h-0 items-center gap-2.5 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${
                          idx === slashIdx
                            ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                            : 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="font-mono text-xs font-bold shrink-0">{item.cmd}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-xs font-medium truncate">
                            <span className="truncate">{item.title}</span>
                            {item.fromPlugin && (
                              <span
                                className={`shrink-0 rounded px-1 text-[9px] font-semibold ${
                                  idx === slashIdx
                                    ? 'bg-white/20 text-white dark:bg-black/15 dark:text-zinc-900'
                                    : 'bg-blue-500/12 text-blue-700 dark:text-sky-300'
                                }`}
                              >
                                插件
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[10.5px] truncate ${
                              idx === slashIdx ? 'opacity-75' : 'text-zinc-400'
                            }`}
                          >
                            {item.desc}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Hidden file inputs */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void ingestFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void ingestFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={docInputRef}
              type="file"
              accept=".pdf,.md,.txt,.json,.csv,.ts,.tsx,.js,.jsx,.py,.rs,.go,.java,.c,.cpp,.html,.css,.sql,.yaml,.yml"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void ingestFiles(e.target.files);
                e.target.value = '';
              }}
            />

            <form
              ref={composerFormRef}
              onSubmit={handleSubmit}
              className="forma-composer-shell rounded-[26px] border border-black/[0.09] dark:border-white/[0.11] bg-[var(--forma-surface)] transition-all focus-within:border-black/[0.22] dark:focus-within:border-sky-400/40"
            >
              {/* Attachment preview strip */}
              {(attachments.length > 0 || textAttachments.length > 0) && (
                <div className="px-4 pt-3 space-y-2">
                  <div className="flex flex-wrap gap-2.5">
                    {attachments.map((att) => (
                      <div key={att.id} className="relative group">
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          className="h-14 w-14 rounded-xl border border-black/[0.08] dark:border-white/[0.1] object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) => prev.filter((a) => a.id !== att.id))
                          }
                          aria-label={`移除图片 ${att.name}`}
                          className="absolute -top-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-zinc-900 text-white shadow-md ring-2 ring-[var(--forma-surface)] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    {textAttachments.map((doc) => (
                      <div
                        key={doc.id}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[var(--forma-surface-2)] pl-2.5 pr-1.5 py-1 text-xs text-zinc-700 dark:text-zinc-200"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400" />
                        <span className="max-w-[140px] truncate">{doc.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setTextAttachments((prev) => prev.filter((d) => d.id !== doc.id))
                          }
                          aria-label={`移除文档 ${doc.name}`}
                          className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 hover:bg-black/[0.06] hover:text-zinc-700 dark:hover:bg-white/[0.1] dark:hover:text-white cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {attachments.length > 0 && !supportsVision && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                      <span>
                        {settings.provider.providerId === 'deepseek'
                          ? `${settings.provider.model} 不支持识图，请切到 deepseek-flash。`
                          : `当前模型 ${settings.provider.model} 可能不支持识图，请切换支持视觉的模型。`}
                      </span>
                      {settings.provider.providerId === 'deepseek' ? (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({
                              ...prev,
                              provider: { ...prev.provider, model: 'deepseek-flash' },
                            }))
                          }
                          className="shrink-0 font-semibold underline cursor-pointer"
                        >
                          一键切换
                        </button>
                      ) : onOpenSettings ? (
                        <button
                          type="button"
                          onClick={onOpenSettings}
                          className="shrink-0 font-semibold underline cursor-pointer"
                        >
                          去设置
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
              )}

              <div className="px-4 pt-3 pb-1">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onPaste={handlePaste}
                  onKeyDown={(e) => {
                    // Prevent accidental sends while confirming Chinese/Japanese IME composition!
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                    if (slashMatches.length > 0) {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setSlashIdx((i) => (i + 1) % slashMatches.length);
                        return;
                      }
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setSlashIdx((i) => (i - 1 + slashMatches.length) % slashMatches.length);
                        return;
                      }
                      if (e.key === 'Enter' || e.key === 'Tab') {
                        e.preventDefault();
                        applySlashCommand(slashMatches[slashIdx]);
                        return;
                      }
                      if (e.key === 'Escape') {
                        setInput('');
                        return;
                      }
                    }
                    // On coarse touch pointers (Android/iOS), Enter inserts a newline; tap Send to submit.
                    if (e.key === 'Enter' && !e.shiftKey && !isCoarsePointer) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  rows={1}
                  placeholder={listening ? '正在听写语音...' : '发消息给 Forma，或输入 / 召唤组件...'}
                  className="max-h-[120px] md:max-h-[168px] min-h-[38px] w-full resize-none bg-transparent text-[15px] sm:text-[14.5px] leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                />
              </div>

              {/* Flagship Level-1 Toolbar: 40x40 Mobile Targets (`+`, Model/Mode Pill, Mic/Send/Stop) */}
              <div className="flex items-center justify-between gap-2 px-2.5 sm:px-3 pb-2.5 pt-0.5">
                <div className="flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === 'attach' ? null : 'attach'))}
                    title="添加图片、文档、提示词模板或知识库"
                    aria-label="添加内容与工具"
                    className={`flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                      openMenu === 'attach' || openMenu === 'prompts'
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'text-zinc-600 hover:bg-black/[0.06] hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-white/[0.08] dark:hover:text-zinc-100'
                    }`}
                  >
                    <Plus className="h-5 w-5 sm:h-4 sm:w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === 'model' ? null : 'model'))}
                    title="点击调整模型、深度思考、回复风格与助手角色"
                    className={`inline-flex h-9 sm:h-8 items-center gap-1.5 rounded-full px-3 sm:px-2.5 text-[13px] sm:text-xs font-medium transition-colors cursor-pointer truncate ${
                      openMenu === 'model'
                        ? 'bg-black/[0.08] dark:bg-white/[0.12] text-zinc-900 dark:text-white'
                        : 'text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.07]'
                    }`}
                  >
                    <span className="truncate">{modelShortLabel}</span>
                    {settings.provider.thinkingEnabled && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500 dark:bg-sky-400" />
                    )}
                    {chatUiMode === 'plain' && (
                      <span className="rounded bg-black/[0.06] dark:bg-white/[0.09] px-1.5 py-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                        纯净
                      </span>
                    )}
                    {settings.activePersona !== 'general' && (
                      <span className="hidden sm:inline rounded bg-black/[0.06] dark:bg-white/[0.09] px-1.5 py-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                        {activePersona.shortName}
                      </span>
                    )}
                    <ChevronDown className="h-3.5 w-3.5 sm:h-3 sm:w-3 shrink-0 opacity-60" />
                  </button>
                </div>

                {isStreaming ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={onStopStreaming}
                    className="flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shadow-xs"
                    title="停止生成"
                    aria-label="停止生成"
                  >
                    <Square className="h-3.5 w-3.5 sm:h-3 sm:w-3 fill-current" />
                  </motion.button>
                ) : !hasDraftContent && speechSupported ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={toggleVoiceInput}
                    className={`flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                      listening
                        ? 'bg-rose-600 text-white animate-pulse shadow-xs'
                        : 'bg-black/[0.06] dark:bg-white/[0.09] text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.1] dark:hover:bg-white/[0.14]'
                    }`}
                    title={listening ? '停止语音听写' : '语音输入'}
                    aria-label={listening ? '停止语音听写' : '语音输入'}
                  >
                    {listening ? (
                      <MicOff className="h-4.5 w-4.5 sm:h-4 sm:w-4" />
                    ) : (
                      <Mic className="h-4.5 w-4.5 sm:h-4 sm:w-4" />
                    )}
                  </motion.button>
                ) : (
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.92 }}
                    disabled={!hasDraftContent}
                    className="flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-25 transition-opacity cursor-pointer shadow-xs"
                    title="发送 (Enter)"
                    aria-label="发送消息"
                  >
                    <ArrowUp className="h-5 w-5 sm:h-4 sm:w-4" />
                  </motion.button>
                )}
              </div>
            </form>
            </div>

            {/* Desktop Quiet Starter Pills directly below centered composer on empty chat */}
            {isEmpty && (
              <div className="mt-4 hidden md:flex flex-wrap items-center justify-center gap-2">
                {starterItems.map((pill) => (
                  <button
                    key={pill.desktopLabel}
                    type="button"
                    onClick={pill.action}
                    className="rounded-full border border-black/[0.08] dark:border-white/[0.09] bg-[var(--forma-surface)] px-3.5 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 hover:border-black/[0.18] dark:hover:border-white/[0.2] hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                  >
                    {pill.desktopLabel}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right-Hand Split-Canvas Drawer (Mobile fullscreen modal with safe-area padding) */}
      <AnimatePresence>
        {canvasWidget && (
          <motion.aside
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className="fixed inset-0 z-50 flex flex-col bg-[var(--forma-bg)] lg:static lg:z-auto lg:w-[46%] lg:max-w-[600px] lg:min-w-[400px] lg:border-l lg:border-black/[0.07] lg:dark:border-white/[0.08] shadow-2xl lg:shadow-none"
          >
            <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] dark:border-white/[0.07] bg-[var(--forma-surface)]/92 backdrop-blur-xl px-4 pb-3 pt-3 safe-pt">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400" />
                <span className="truncate text-[13.5px] sm:text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  分屏画布 · {canvasWidget.segment.title || canvasWidget.segment.widgetType}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCanvasWidget(null)}
                className="inline-flex min-h-10 sm:min-h-8 items-center gap-1.5 rounded-xl border border-black/[0.09] dark:border-white/[0.12] px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
              >
                <PanelRightClose className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                <span>关闭</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 safe-pb">
              <WidgetBlockRenderer
                segment={canvasWidget.segment}
                widgetState={widgetStates[canvasWidget.segment.id]}
                pluginRegistry={pluginRegistry}
                userPlugins={userPlugins}
                pinned={pinnedWidgetIds.has(canvasWidget.segment.id)}
                isDark={isDark}
                onStateChange={onWidgetStateChange}
                onPinToggle={(seg) =>
                  conversation && onPinToggle(seg, conversation.id, canvasWidget.messageId)
                }
                onQuizMistake={onQuizMistake}
                onQuizSubmit={onQuizSubmit}
                onFlashcardRate={onFlashcardRate}
                onFlashcardsSaveAll={onFlashcardsSaveAll}
                onPomodoroComplete={onPomodoroComplete}
                onAskFollowUp={(prompt) => onSendMessage(prompt)}
                pluginBridge={pluginBridge}
              />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
};
