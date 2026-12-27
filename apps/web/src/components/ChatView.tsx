import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Copy,
  Download,
  FileText,
  GitBranch,
  ImagePlus,
  Layers,
  Mic,
  MicOff,
  MoreHorizontal,
  PanelRightClose,
  Paperclip,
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

  // Preserve small images & GIFs directly without re-encoding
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
    <div className="mb-3 overflow-hidden rounded-2xl border border-black/[0.06] dark:border-white/[0.07] bg-[#F1F1EC]/85 dark:bg-white/[0.03]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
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
}) => {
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

  // Clean secondary popovers (only 1 open at a time)
  const [openMenu, setOpenMenu] = useState<'attach' | 'prompts' | 'model' | 'conv' | null>(null);
  const [openMsgMenuId, setOpenMsgMenuId] = useState<string | null>(null);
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

  useEffect(() => {
    if (!externalDraft) return;
    setInput(externalDraft);
    onConsumeExternalDraft?.();
    setTimeout(() => textareaRef.current?.focus(), 0);
  }, [externalDraft, onConsumeExternalDraft]);

  // Close popovers on outside click / Escape
  useEffect(() => {
    if (!openMenu && !openMsgMenuId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setOpenMsgMenuId(null);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-forma-popover="true"]')) return;
      setOpenMenu(null);
      setOpenMsgMenuId(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [openMenu, openMsgMenuId]);

  // Listen for text selection inside assistant replies
  useEffect(() => {
    const onSelectionChange = () => {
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
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        setSelectionBar(null);
        return;
      }
      const placeBelow = rect.top < 96;
      setSelectionBar({
        text,
        x: Math.max(120, Math.min(window.innerWidth - 120, rect.left + rect.width / 2)),
        y: placeBelow ? Math.min(window.innerHeight - 64, rect.bottom + 10) : rect.top - 10,
        below: placeBelow,
      });
    };
    document.addEventListener('mouseup', onSelectionChange);
    document.addEventListener('touchend', onSelectionChange);
    return () => {
      document.removeEventListener('mouseup', onSelectionChange);
      document.removeEventListener('touchend', onSelectionChange);
    };
  }, []);

  const scrollRef = useRef<HTMLDivElement>(null);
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
    setOpenMenu(null);
    setOpenMsgMenuId(null);
    setConfirmDeleteActive(false);
    setSelectionBar(null);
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
    ta.style.height = `${Math.min(168, Math.max(40, ta.scrollHeight))}px`;
  }, [input]);

  const applySlashCommand = (cmd: (typeof allSlashCommands)[number]) => {
    setInput(cmd.prefix);
    setTimeout(() => textareaRef.current?.focus(), 10);
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!input.trim() && attachments.length === 0 && textAttachments.length === 0) || isStreaming) {
      return;
    }
    setOpenMenu(null);
    onSendMessage(input, attachments, textAttachments);
    setInput('');
    setAttachments([]);
    setTextAttachments([]);
  };

  const toggleVoiceInput = () => {
    setOpenMenu(null);
    if (listening) {
      speechRef.current?.stop();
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
  };

  const ingestFiles = async (files: FileList | File[]) => {
    const imgs: ImageAttachment[] = [];
    const docs: TextFileAttachment[] = [];
    for (const f of Array.from(files)) {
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
      }
    }
    if (imgs.length > 0) setAttachments((prev) => [...prev, ...imgs].slice(0, 4));
    if (docs.length > 0) setTextAttachments((prev) => [...prev, ...docs].slice(0, 4));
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
    setOpenMenu(null);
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
  const needsSetup =
    !settings.provider.apiKey.trim() &&
    !settings.serverSync.serverUrl.trim() &&
    !settings.provider.baseUrl.includes('localhost');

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
                onMouseDown={(e) => e.preventDefault()}
                className={`fixed z-[92] -translate-x-1/2 ${
                  selectionBar.below ? '' : '-translate-y-full'
                } flex items-center gap-0.5 rounded-full border border-black/[0.1] dark:border-white/[0.14] bg-zinc-900/95 dark:bg-[#1E212B]/96 px-1.5 py-1 text-[11.5px] font-medium text-white shadow-xl backdrop-blur-xl`}
              >
                <button
                  type="button"
                  onClick={() => {
                    const snippet = selectionBar.text;
                    setSelectionBar(null);
                    window.getSelection()?.removeAllRanges();
                    onSendMessage(`请深入通俗地解释一下这段话：\n> ${snippet}`);
                  }}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 hover:bg-white/15 transition-colors cursor-pointer"
                >
                  <Sparkles className="h-3 w-3 text-sky-300" />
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
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 hover:bg-white/15 transition-colors cursor-pointer"
                  >
                    <BookmarkPlus className="h-3 w-3 text-emerald-300" />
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
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 hover:bg-white/15 transition-colors cursor-pointer"
                  >
                    <Brain className="h-3 w-3 text-amber-300" />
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
            className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-blue-500/50 bg-white/88 dark:bg-[#15171D]/92 backdrop-blur-md"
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
        {/* Ultra-Clean Sticky Conversation Bar (Title + Single `···` Menu) */}
        {conversation && messages.length > 0 && (
          <div className="forma-no-print flex items-center justify-between gap-3 border-b border-black/[0.045] dark:border-white/[0.055] bg-[var(--forma-bg)]/84 backdrop-blur-xl px-4 py-2 md:px-6 z-10">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="truncate text-[13.5px] font-medium tracking-[-0.01em] text-zinc-800 dark:text-zinc-100">
                {conversation.title}
              </h2>
              {conversation.tags && conversation.tags.length > 0 && (
                <div className="hidden sm:flex items-center gap-1">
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
                onClick={() => setOpenMenu((m) => (m === 'conv' ? null : 'conv'))}
                title="对话选项"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-zinc-100 transition-colors cursor-pointer"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              <AnimatePresence>
                {openMenu === 'conv' && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.96 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 top-full mt-1.5 z-50 w-52 rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/96 dark:bg-[#181A22]/96 backdrop-blur-2xl p-1.5 shadow-xl"
                  >
                    {onToggleConversationTag && (
                      <div className="px-2.5 py-2 border-b border-black/[0.05] dark:border-white/[0.06] mb-1">
                        <div className="mb-1.5 flex items-center gap-1 text-[10.5px] font-medium text-zinc-400">
                          <Tag className="h-3 w-3" />
                          <span>归类标签</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {['学习', '代码', '英语', '工作'].map((t) => {
                            const has = conversation.tags?.includes(t);
                            return (
                              <button
                                key={t}
                                type="button"
                                onClick={() => onToggleConversationTag(conversation.id, t)}
                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                                  has
                                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                    : 'bg-black/[0.05] dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300'
                                }`}
                              >
                                {t}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={exportConversationMd}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5 text-zinc-400" />
                      导出为 Markdown
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        window.print();
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5 text-zinc-400" />
                      打印 / 另存为 PDF
                    </button>
                    {onDeleteConversation && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirmDeleteActive) {
                            onDeleteConversation(conversation.id);
                            setOpenMenu(null);
                            setConfirmDeleteActive(false);
                          } else {
                            setConfirmDeleteActive(true);
                          }
                        }}
                        className={`mt-1 flex w-full items-center gap-2 border-t border-black/[0.05] dark:border-white/[0.06] pt-2 rounded-xl px-2.5 py-2 text-xs cursor-pointer ${
                          confirmDeleteActive
                            ? 'bg-rose-600 text-white font-medium'
                            : 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {confirmDeleteActive ? '再次点击确认删除对话' : '删除此对话'}
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* Scrollable conversation stage */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className={`forma-print-scroll flex-1 overflow-y-auto px-4 sm:px-8 ${
            messages.length === 0
              ? 'forma-studio-bg flex flex-col items-center justify-end pb-6 pt-8'
              : 'pt-6 pb-36'
          }`}
        >
          <div className={`mx-auto w-full ${canvasWidget ? 'max-w-[650px]' : 'max-w-[740px]'}`}>
            {messages.length === 0 ? (
              <div className="flex flex-col items-center text-center">
                <FormaLogo className="mb-4 h-11 w-11" />
                <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.025em] text-zinc-900 dark:text-zinc-50">
                  {greeting}，有什么可以帮你？
                </h1>
                {needsSetup && onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>尚未配置模型 API Key · 前往设置</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-7 pb-6">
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
                        <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-br-sm border border-black/[0.06] dark:border-white/[0.08] bg-[var(--forma-surface-2)] px-4 py-2.5 text-[14.5px] leading-relaxed text-zinc-900 dark:text-zinc-100">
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
                                className="w-full rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-[var(--forma-surface)] p-2.5 text-sm focus:outline-none"
                              />
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingMsgId(null)}
                                  className="rounded-lg px-2.5 py-1 text-xs text-zinc-500 hover:bg-black/[0.05] cursor-pointer"
                                >
                                  取消
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onEditResend(msg.id, editingDraft);
                                    setEditingMsgId(null);
                                  }}
                                  className="rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 py-1 text-xs font-medium text-white dark:text-zinc-900 cursor-pointer"
                                >
                                  保存重发
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                          )}
                        </div>
                        {!isStreaming && !isEditingThis && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsgId(msg.id);
                              setEditingDraft(msg.content);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] text-zinc-400 opacity-0 group-hover:opacity-100 hover:text-zinc-700 dark:hover:text-zinc-200 transition-opacity cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                            编辑
                          </button>
                        )}
                      </motion.div>
                    );
                  }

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
                                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.07] dark:border-white/[0.09] bg-[#F1F1EC] dark:bg-white/[0.04] px-2.5 py-1 text-[11px] text-zinc-600 dark:text-zinc-300"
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

                        {/* Calm minimal message footer (secondary actions tucked into `···`) */}
                        {!(isLastAssistant && isStreaming) && msg.content && (
                          <div className="mt-2 flex items-center gap-1 text-zinc-400 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg)}
                              title="复制回复"
                              className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                            >
                              {copiedMsgId === msg.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                            {isLastAssistant && (
                              <button
                                type="button"
                                onClick={onRegenerate}
                                title="重新生成"
                                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <div className="relative" data-forma-popover="true">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenMsgMenuId((cur) => (cur === msg.id ? null : msg.id))
                                }
                                title="更多操作"
                                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                              >
                                <MoreHorizontal className="h-3.5 w-3.5" />
                              </button>

                              <AnimatePresence>
                                {openMsgMenuId === msg.id && (
                                  <motion.div
                                    initial={{ opacity: 0, y: 4, scale: 0.96 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 4, scale: 0.96 }}
                                    transition={{ duration: 0.12 }}
                                    className="absolute left-0 bottom-full mb-1.5 z-40 w-48 rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/96 dark:bg-[#181A22]/96 backdrop-blur-2xl p-1.5 shadow-xl"
                                  >
                                    {conversation && onToggleStarMessage && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onToggleStarMessage(conversation.id, msg.id);
                                          setOpenMsgMenuId(null);
                                        }}
                                        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] cursor-pointer"
                                      >
                                        <Star
                                          className={`h-3.5 w-3.5 ${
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
                                          setOpenMsgMenuId(null);
                                        }}
                                        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] cursor-pointer"
                                      >
                                        <GitBranch className="h-3.5 w-3.5 text-zinc-400" />
                                        从此分叉新对话
                                      </button>
                                    )}
                                    {(msg.model || msg.usage) && (
                                      <div className="mt-1 border-t border-black/[0.05] dark:border-white/[0.06] px-2.5 pt-1.5 pb-1 font-mono text-[10px] text-zinc-400 space-y-0.5">
                                        {msg.model && <div>模型：{msg.model}</div>}
                                        {msg.usage?.completionTokens ? (
                                          <div>
                                            Token：{msg.usage.promptTokens ?? 0} →{' '}
                                            {msg.usage.completionTokens}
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
                                  </motion.div>
                                )}
                              </AnimatePresence>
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

        {/* Floating Scroll-to-Bottom Pill */}
        <AnimatePresence>
          {!pinnedToBottom && messages.length > 0 && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 10, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.92 }}
              onClick={() => {
                setPinnedToBottom(true);
                scrollRef.current?.scrollTo({
                  top: scrollRef.current.scrollHeight,
                  behavior: 'smooth',
                });
              }}
              className="absolute bottom-32 left-1/2 z-20 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-white/95 dark:bg-[#1C1F26]/95 backdrop-blur-md px-3.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 shadow-lg cursor-pointer"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              回到底部
            </motion.button>
          )}
        </AnimatePresence>

        {/* Composer Container: Centered optically on empty chat (Claude/ChatGPT style), pinned to bottom once chat starts */}
        <div
          className={`forma-no-print z-20 px-3 sm:px-6 ${
            messages.length === 0
              ? 'flex-1 pt-1 pb-10'
              : 'pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[var(--forma-bg)] via-[var(--forma-bg)]/95 to-transparent pb-3 pt-6 sm:pb-5 safe-pb'
          }`}
        >
          <div
            className={`pointer-events-auto relative mx-auto ${
              canvasWidget ? 'max-w-[650px]' : 'max-w-[740px]'
            }`}
            data-forma-popover="true"
          >
            {/* Secondary Menu 1: `+` Attachments, Prompts & Knowledge (monochrome refined icons) */}
            <AnimatePresence>
              {openMenu === 'attach' && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ duration: 0.12 }}
                  className="absolute bottom-full left-0 mb-2 w-56 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-[var(--forma-surface)] p-1.5 shadow-xl"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      cameraInputRef.current?.click();
                    }}
                    className="flex sm:hidden w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5 text-zinc-500" />
                    拍照识图
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      imageInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-zinc-500" />
                    上传图片或截图
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      docInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Paperclip className="h-3.5 w-3.5 text-zinc-500" />
                    附加 PDF 或文档
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenMenu('prompts')}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-zinc-500" />
                    提示词模板库
                  </button>
                  {speechSupported && (
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      {listening ? (
                        <MicOff className="h-3.5 w-3.5 text-rose-500" />
                      ) : (
                        <Mic className="h-3.5 w-3.5 text-zinc-500" />
                      )}
                      {listening ? '停止语音听写' : '语音输入'}
                    </button>
                  )}
                  {knowledgeDocCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          useKnowledgeInChat: !prev.useKnowledgeInChat,
                        }))
                      }
                      className="mt-1 flex w-full items-center justify-between border-t border-black/[0.05] dark:border-white/[0.06] pt-2 rounded-lg px-2.5 py-2 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <BookMarked className="h-3.5 w-3.5 text-zinc-500" />
                        知识库检索 ({knowledgeDocCount})
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          settings.useKnowledgeInChat ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-600'
                        }`}
                      />
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Secondary Menu 1b: Prompt Library Sub-Panel */}
            <AnimatePresence>
              {openMenu === 'prompts' && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  transition={{ duration: 0.14 }}
                  className="absolute bottom-full left-0 right-0 mb-2 max-h-72 overflow-y-auto rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/96 dark:bg-[#181A22]/96 backdrop-blur-2xl p-2 shadow-2xl"
                >
                  <div className="mb-1.5 flex items-center justify-between px-2 py-0.5">
                    <span className="text-[11px] font-medium text-zinc-400">
                      提示词模板 · 点击填入
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenMenu(null)}
                      className="rounded-lg p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {availablePromptTemplates.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setInput(tpl.prompt);
                          setOpenMenu(null);
                          setTimeout(() => textareaRef.current?.focus(), 0);
                        }}
                        className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.03] p-2.5 text-left hover:border-blue-500/40 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                            {tpl.title}
                          </span>
                          <span className="shrink-0 rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-1.5 py-0.5 text-[9.5px] text-zinc-500">
                            {tpl.category}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                          {tpl.prompt}
                        </p>
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Secondary Menu 2: Unified Model, Thinking, Mode & Persona Panel */}
            <AnimatePresence>
              {openMenu === 'model' && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className="absolute bottom-full left-0 sm:left-10 mb-2 w-[calc(100vw-24px)] max-w-[340px] max-h-[70vh] overflow-y-auto rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/96 dark:bg-[#181A22]/96 backdrop-blur-2xl p-3.5 shadow-2xl space-y-3.5"
                >
                  {/* 1. Models (supports both DeepSeek official & custom OpenAI-compatible/Ollama models!) */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                        {settings.provider.providerId === 'deepseek' ? 'DeepSeek 模型' : '自定义模型'}
                      </span>
                      {onOpenSettings && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            onOpenSettings();
                          }}
                          className="text-[10.5px] text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                        >
                          配置接口 →
                        </button>
                      )}
                    </div>
                    {settings.provider.providerId === 'deepseek' ? (
                      <div className="grid grid-cols-2 gap-1.5">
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
                              className={`rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                                  : 'border-black/[0.07] dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
                              }`}
                            >
                              <div className="text-xs font-semibold truncate">
                                {m.id === 'deepseek-flash' ? 'DeepSeek Flash' : 'DeepSeek Pro'}
                              </div>
                              <div className={`text-[10px] mt-0.5 ${active ? 'opacity-75' : 'text-zinc-400'}`}>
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
                          className="w-full rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-[var(--forma-surface-2)] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none"
                        />
                        <div className="truncate font-mono text-[10px] text-zinc-400">
                          接口：{settings.provider.baseUrl}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Optional saved provider profiles */}
                  {settings.providerProfiles &&
                    settings.providerProfiles.length > 0 &&
                    onApplyProviderProfile && (
                      <div>
                        <div className="mb-1.5 flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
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
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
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

                  {/* 2. Output Mode (Intelligent On-Demand vs Pure Chat) */}
                  <div className="border-t border-black/[0.05] dark:border-white/[0.06] pt-3">
                    <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                      回复风格
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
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
                            onClick={() =>
                              onUpdateSettings((prev) => ({ ...prev, chatUiMode: mode.id }))
                            }
                            className={`rounded-xl border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                              active
                                ? 'border-blue-600/50 bg-blue-500/10 text-blue-700 dark:border-sky-400/50 dark:bg-sky-400/15 dark:text-sky-300'
                                : 'border-black/[0.07] dark:border-white/[0.08] text-zinc-600 dark:text-zinc-300'
                            }`}
                          >
                            <div className="text-xs font-semibold">{mode.label}</div>
                            <div className="text-[10px] opacity-70">{mode.sub}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Thinking + Effort */}
                  <div className="border-t border-black/[0.05] dark:border-white/[0.06] pt-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200">
                        <Brain className="h-3.5 w-3.5 text-zinc-500" />
                        深度思考推理
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            provider: {
                              ...prev.provider,
                              thinkingEnabled: !prev.provider.thinkingEnabled,
                            },
                          }))
                        }
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          settings.provider.thinkingEnabled
                            ? 'bg-zinc-900 text-white dark:bg-sky-400 dark:text-zinc-950'
                            : 'bg-black/[0.06] dark:bg-white/[0.08] text-zinc-500'
                        }`}
                      >
                        {settings.provider.thinkingEnabled ? '已开启' : '已关闭'}
                      </button>
                    </div>
                    {settings.provider.thinkingEnabled && (
                      <div className="flex items-center gap-1">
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
                            className={`flex-1 rounded-lg py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                              settings.provider.reasoningEffort === ef.id
                                ? 'bg-black/[0.09] dark:bg-white/[0.14] text-zinc-900 dark:text-white'
                                : 'text-zinc-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                            }`}
                          >
                            {ef.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 4. Persona + Tools */}
                  <div className="border-t border-black/[0.05] dark:border-white/[0.06] pt-3 space-y-2.5">
                    <div>
                      <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                        助手角色
                      </div>
                      <div className="flex flex-wrap gap-1">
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
                              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                                  : 'bg-black/[0.045] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300'
                              }`}
                            >
                              {p.shortName}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                        <Wrench className="h-3.5 w-3.5 text-zinc-400" />
                        Agent 工具与插件联网
                      </span>
                      <input
                        type="checkbox"
                        checked={settings.enableAgentTools}
                        onChange={(e) =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            enableAgentTools: e.target.checked,
                          }))
                        }
                        className="rounded accent-blue-600 cursor-pointer"
                      />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* `/` Slash Command Popover */}
            <AnimatePresence>
              {slashMatches.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                  className="absolute bottom-full left-0 right-0 mb-2 overflow-hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/96 dark:bg-[#1A1C23]/96 backdrop-blur-2xl p-1.5 shadow-2xl"
                >
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    斜杠指令 · Enter / Tab 选用
                  </div>
                  <div className="grid sm:grid-cols-2 gap-1 max-h-60 overflow-y-auto">
                    {slashMatches.map((item, idx) => (
                      <button
                        key={item.cmd}
                        type="button"
                        onMouseEnter={() => setSlashIdx(idx)}
                        onClick={() => applySlashCommand(item)}
                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${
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
                            className={`text-[10px] truncate ${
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
              onSubmit={handleSubmit}
              className="forma-composer-shell rounded-[24px] border border-black/[0.09] dark:border-white/[0.11] bg-white/95 dark:bg-[#14161D]/95 backdrop-blur-2xl transition-all focus-within:border-black/[0.2] dark:focus-within:border-sky-400/35"
            >
              {/* Attachment preview strip */}
              {(attachments.length > 0 || textAttachments.length > 0) && (
                <div className="px-4 pt-3 space-y-2">
                  <div className="flex flex-wrap gap-2">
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
                          className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-white shadow cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    {textAttachments.map((doc) => (
                      <div
                        key={doc.id}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#F6F6F3] dark:bg-white/[0.05] px-2.5 py-1.5 text-xs text-zinc-700 dark:text-zinc-200"
                      >
                        <FileText className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                        <span className="max-w-[140px] truncate">{doc.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setTextAttachments((prev) => prev.filter((d) => d.id !== doc.id))
                          }
                          className="rounded-full p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-white cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {attachments.length > 0 && !supportsVision && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300">
                      <span>{settings.provider.model} 不支持识图，请切到 deepseek-flash。</span>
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
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  rows={1}
                  placeholder={listening ? '正在听写语音...' : '发消息给 Forma，或输入 / 召唤组件...'}
                  className="max-h-40 min-h-[38px] w-full resize-none bg-transparent text-[14.5px] leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                />
              </div>

              {/* Ultra-clean Level-1 Toolbar: Only `+`, Model/Mode Pill, and Send */}
              <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === 'attach' ? null : 'attach'))}
                    title="添加图片、文档、提示词模板或知识库"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                      openMenu === 'attach' || openMenu === 'prompts'
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'text-zinc-500 hover:bg-black/[0.06] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-zinc-100'
                    }`}
                  >
                    <Plus className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === 'model' ? null : 'model'))}
                    title="点击调整模型、深度思考、回复风格与助手角色"
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer truncate ${
                      openMenu === 'model'
                        ? 'bg-black/[0.08] dark:bg-white/[0.12] text-zinc-900 dark:text-white'
                        : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.045] dark:hover:bg-white/[0.07]'
                    }`}
                  >
                    <span className="truncate">{modelShortLabel}</span>
                    {settings.provider.thinkingEnabled && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500 dark:bg-sky-400" />
                    )}
                    {chatUiMode === 'plain' && (
                      <span className="rounded bg-black/[0.06] dark:bg-white/[0.09] px-1 py-0.2 text-[10px] text-zinc-500 dark:text-zinc-400">
                        纯净
                      </span>
                    )}
                    {settings.activePersona !== 'general' && (
                      <span className="hidden sm:inline rounded bg-black/[0.06] dark:bg-white/[0.09] px-1.5 py-0.2 text-[10px] text-zinc-500 dark:text-zinc-400">
                        {activePersona.shortName}
                      </span>
                    )}
                    <ChevronDown className="h-3 w-3 shrink-0 opacity-60" />
                  </button>
                </div>

                {isStreaming ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={onStopStreaming}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shadow-xs"
                    title="停止生成"
                  >
                    <Square className="h-3 w-3 fill-current" />
                  </motion.button>
                ) : (
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.9 }}
                    disabled={
                      !input.trim() && attachments.length === 0 && textAttachments.length === 0
                    }
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-20 transition-opacity cursor-pointer shadow-xs"
                    title="发送 (Enter)"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </motion.button>
                )}
              </div>
            </form>

            {/* Quiet starter suggestions directly below centered composer on empty chat */}
            {messages.length === 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {[
                  {
                    label: '润色一段文字',
                    action: () => {
                      setInput('请帮我把下面这段文字改写得更清晰自然：\n\n');
                      textareaRef.current?.focus();
                    },
                  },
                  {
                    label: '解释一个概念',
                    action: () => {
                      setInput('请用直白通俗的话讲清楚：');
                      textareaRef.current?.focus();
                    },
                  },
                  {
                    label: '写代码或排错',
                    action: () => {
                      setInput('请帮我写一段简洁可靠的代码：');
                      textareaRef.current?.focus();
                    },
                  },
                  {
                    label: '查看交互组件示例',
                    action: onLoadDemo,
                  },
                ].map((pill) => (
                  <button
                    key={pill.label}
                    type="button"
                    onClick={pill.action}
                    className="rounded-full border border-black/[0.08] dark:border-white/[0.09] bg-[var(--forma-surface)] px-3.5 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 hover:border-black/[0.18] dark:hover:border-white/[0.2] hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right-Hand Split-Canvas Drawer */}
      <AnimatePresence>
        {canvasWidget && (
          <motion.aside
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className="fixed inset-0 z-40 flex flex-col bg-[#F6F6F3] dark:bg-[#0E1015] lg:static lg:z-auto lg:w-[46%] lg:max-w-[600px] lg:min-w-[400px] lg:border-l lg:border-black/[0.07] lg:dark:border-white/[0.08] shadow-2xl lg:shadow-none"
          >
            <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] dark:border-white/[0.07] bg-white/80 dark:bg-[#15171D]/85 backdrop-blur-xl px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400" />
                <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  分屏画布 · {canvasWidget.segment.title || canvasWidget.segment.widgetType}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCanvasWidget(null)}
                className="inline-flex items-center gap-1 rounded-xl border border-black/[0.08] dark:border-white/[0.1] px-2.5 py-1 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
              >
                <PanelRightClose className="h-3.5 w-3.5" />
                <span>关闭</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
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
