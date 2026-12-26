import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  BookOpen,
  Brain,
  Camera,
  Check,
  ChevronDown,
  Copy,
  Cpu,
  Download,
  FileText,
  GitBranch,
  GraduationCap,
  ImagePlus,
  Layers,
  Mic,
  MicOff,
  PanelRightClose,
  Paperclip,
  Pencil,
  Printer,
  RefreshCw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Tag,
  Upload,
  Wand2,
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
import { GlassSelect } from './GlassSelect.js';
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
  onFlashcardRate: (
    card: RawFlashcardItem,
    deck: string,
    rating: FsrsRating,
    sourceWidgetId: string,
  ) => void;
  onPomodoroComplete?: (title: string, completedSessions: number) => void;
  onNotify?: (msg: string) => void;
  onOpenSettings?: () => void;
  onOpenStudy?: () => void;
  onToggleStarMessage?: (convId: string, msgId: string) => void;
  onToggleConversationTag?: (convId: string, tag: string) => void;
  onForkConversation?: (convId: string, msgId: string) => void;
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
    desc: '像导师一样按步骤逐步解锁思路与公式',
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
        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
      >
        <span className="relative flex h-5 w-5 items-center justify-center rounded-lg bg-black/[0.05] dark:bg-white/[0.07]">
          <Brain className="h-3.5 w-3.5 text-zinc-700 dark:text-sky-300" />
          {streaming && (
            <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-sky-500 animate-ping" />
          )}
        </span>
        <span className="tabular-nums">
          {streaming
            ? '深度思考推理中...'
            : durationMs
              ? `深度思考完成 · ${(durationMs / 1000).toFixed(1)}s`
              : '展开深度思考过程'}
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

async function fileToImageAttachment(file: File): Promise<ImageAttachment> {
  const allowed: ImageAttachment['mimeType'][] = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
  ];
  const mime = allowed.includes(file.type as ImageAttachment['mimeType'])
    ? (file.type as ImageAttachment['mimeType'])
    : 'image/png';

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

  return {
    id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: file.name || 'screenshot.png',
    mimeType: mime,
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
  onFlashcardRate,
  onPomodoroComplete,
  onNotify,
  onOpenSettings,
  onOpenStudy,
  onToggleStarMessage,
  onToggleConversationTag,
  onForkConversation,
  externalDraft,
  onConsumeExternalDraft,
}) => {
  const [input, setInput] = useState('');
  const [dismissedSetupBanner, setDismissedSetupBanner] = useState(false);
  const [attachments, setAttachments] = useState<ImageAttachment[]>([]);
  const [textAttachments, setTextAttachments] = useState<TextFileAttachment[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [pinnedToBottom, setPinnedToBottom] = useState(true);
  const [listening, setListening] = useState(false);
  const [slashIdx, setSlashIdx] = useState(0);
  const [promptLibOpen, setPromptLibOpen] = useState(false);
  const [canvasWidget, setCanvasWidget] = useState<{
    segment: WidgetSegment;
    messageId: string;
  } | null>(null);

  useEffect(() => {
    if (!externalDraft) return;
    setInput(externalDraft);
    onConsumeExternalDraft?.();
    setTimeout(() => textareaRef.current?.focus(), 0);
  }, [externalDraft, onConsumeExternalDraft]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const speechRef = useRef<{ stop: () => void } | null>(null);

  const activePersona = getStudioPersona(settings.activePersona);
  const supportsVision = modelSupportsVision(
    settings.provider.model,
    settings.provider.providerId,
  );

  // Dynamically merge built-in slash commands with enabled plugin slash commands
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

  // Slash command matching when user starts typing `/`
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
  }, [conversation?.id]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setPinnedToBottom(distanceFromBottom < 96);
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !pinnedToBottom) return;
    el.scrollTo({ top: el.scrollHeight, behavior: isStreaming ? 'auto' : 'smooth' });
  }, [conversation?.id, conversation?.messages.length, conversation?.updatedAt, isStreaming, pinnedToBottom]);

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
    onSendMessage(input, attachments, textAttachments);
    setInput('');
    setAttachments([]);
    setTextAttachments([]);
  };

  const toggleVoiceInput = () => {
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
    if (!SpeechCtor) {
      onNotify?.('当前浏览器暂不支持语音听写（建议使用 Chrome / Edge）');
      return;
    }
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
      onNotify?.('已复制 Markdown 内容');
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
    onNotify?.('已导出对话为 Markdown');
  };

  const modelOptions = useMemo(() => {
    const base = DEEPSEEK_MODELS.map((m) => ({
      value: m.id,
      label: m.label,
      shortLabel: m.id === 'deepseek-flash' ? 'DeepSeek V4.1 Flash' : 'DeepSeek V4 Pro',
      description: m.description,
      badge: m.supportsVision ? 'Vision' : 'Pro',
    }));
    if (!base.some((o) => o.value === settings.provider.model)) {
      base.push({
        value: settings.provider.model,
        label: settings.provider.model,
        shortLabel: settings.provider.model,
        description: '当前自定义模型',
        badge: 'Custom',
      });
    }
    return base;
  }, [settings.provider.model]);

  const personaOptions = useMemo(
    () =>
      STUDIO_PERSONAS.map((p) => ({
        value: p.id,
        label: p.name,
        shortLabel: p.shortName,
        description: p.tagline,
      })),
    [],
  );

  const availablePromptTemplates = useMemo(() => {
    const custom = promptTemplates.filter((p) => !p.deletedAt);
    return [...custom, ...DEFAULT_PROMPT_TEMPLATES];
  }, [promptTemplates]);

  const profileOptions = useMemo(
    () =>
      (settings.providerProfiles ?? []).map((p) => ({
        value: p.id,
        label: p.name,
        shortLabel: p.name,
        description: `${p.model} · ${p.baseUrl.replace(/^https?:\/\//, '')}`,
        badge: p.providerId === 'deepseek' ? 'DS' : 'API',
      })),
    [settings.providerProfiles],
  );

  const effortOptions = [
    { value: 'low', label: '轻度推理 (low)', shortLabel: '低', description: '响应极快，适合轻量任务' },
    { value: 'high', label: '深度推理 (high)', shortLabel: '高', description: '平衡速度与严谨度（推荐）' },
    { value: 'max', label: '极限推理 (max)', shortLabel: '极限', description: '攻克复杂数理与算法难题' },
  ];

  const messages: ChatMessage[] = conversation?.messages ?? [];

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
      {/* Drag & drop overlay */}
      <AnimatePresence>
        {dragOver && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-blue-500/60 bg-white/88 dark:bg-[#15171D]/92 backdrop-blur-md"
          >
            <Upload className="h-8 w-8 text-blue-600 dark:text-sky-400 mb-2" />
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              松开即可添加题目截图、PDF 教材或笔记文件
            </p>
            <p className="mt-1 text-xs text-zinc-500">支持图片 / PDF / MD / TXT / 代码文件</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Left / Main Chat Column */}
      <div className="relative flex min-w-0 flex-1 flex-col h-full">
        {/* Sticky Responsive Conversation Glass Bar (Desktop + Mobile) */}
        {conversation && messages.length > 0 && (
          <div className="forma-no-print flex items-center justify-between gap-2.5 border-b border-black/[0.05] dark:border-white/[0.06] bg-[var(--forma-bg)]/84 backdrop-blur-xl px-3.5 py-2 md:px-6 md:py-2.5 z-10">
            <div className="hidden md:flex items-center gap-2.5 min-w-0">
              <h2 className="truncate text-sm font-semibold tracking-[-0.01em] text-zinc-900 dark:text-zinc-100">
                {conversation.title}
              </h2>
              <span className="shrink-0 rounded-full border border-black/[0.07] dark:border-white/[0.08] bg-white/80 dark:bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                {activePersona.name}
              </span>
            </div>
            <div className="flex w-full md:w-auto items-center justify-between md:justify-end gap-1.5 shrink-0">
              {onToggleConversationTag && (
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar mr-1">
                  <Tag className="h-3 w-3 shrink-0 text-zinc-400" />
                  {['学习', '代码', '英语', '工作'].map((t) => {
                    const has = conversation.tags?.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => onToggleConversationTag(conversation.id, t)}
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                          has
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : 'bg-black/[0.04] dark:bg-white/[0.05] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={exportConversationMd}
                  title="导出对话为 Markdown"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.07] dark:border-white/[0.09] bg-white/70 dark:bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">导出 MD</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  title="打印或另存为 PDF 学习讲义"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.07] dark:border-white/[0.09] bg-white/70 dark:bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">打印 / PDF</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Scrollable conversation stage */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className={`forma-print-scroll flex-1 overflow-y-auto px-4 pt-6 pb-36 sm:px-8 ${
            messages.length === 0 ? 'forma-studio-bg' : ''
          }`}
        >
          <div className={`mx-auto ${canvasWidget ? 'max-w-[660px]' : 'max-w-[780px]'}`}>
            {messages.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col items-center justify-center py-6 sm:py-12 text-center"
              >
                {/* Live ambient badge */}
                <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-black/[0.07] dark:border-white/[0.09] bg-white/85 dark:bg-white/[0.04] backdrop-blur px-3.5 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 shadow-2xs">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>DeepSeek V4.1 · 15 交互组件 · 支持 / 斜杠指令</span>
                </div>

                <div className="relative mb-5">
                  <div className="absolute -inset-6 rounded-full bg-gradient-to-tr from-blue-500/25 via-sky-400/20 to-indigo-500/20 blur-2xl" />
                  <FormaLogo className="relative h-15 w-15 drop-shadow-[0_12px_28px_rgba(37,99,235,0.28)]" />
                </div>

                <h1 className="bg-gradient-to-br from-zinc-950 via-zinc-800 to-zinc-500 dark:from-white dark:via-zinc-100 dark:to-zinc-400 bg-clip-text text-2xl sm:text-[34px] font-semibold tracking-[-0.03em] text-transparent">
                  把想法塑造成可交互界面
                </h1>
                <p className="mt-3 max-w-lg text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                  输入问题、键入 <code className="rounded bg-black/[0.06] dark:bg-white/[0.08] px-1.5 py-0.5 font-mono text-xs">/</code> 召唤指定交互组件，或拖入题目截图与 PDF 教材，实时生成可操作画布与复习卡片。
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={onLoadDemo}
                    className="inline-flex items-center gap-2 rounded-full bg-zinc-900 dark:bg-zinc-100 px-5 py-2.5 text-xs sm:text-sm font-medium text-white dark:text-zinc-900 shadow-md shadow-black/10 hover:opacity-92 transition-opacity cursor-pointer"
                  >
                    <Sparkles className="h-4 w-4" />
                    体验 Intelligent UI 离线交互演示
                  </motion.button>
                </div>

                {/* Android / Mobile Thumb-Friendly Quick Capture Bar */}
                <div className="mt-4 flex sm:hidden w-full max-w-sm items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex flex-1 flex-col items-center gap-1 rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-white/90 dark:bg-[#15171D]/90 py-2.5 px-2 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 active:scale-95 transition-transform"
                  >
                    <Camera className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                    <span>拍照识题</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    className={`flex flex-1 flex-col items-center gap-1 rounded-2xl border py-2.5 px-2 text-[11px] font-medium active:scale-95 transition-transform ${
                      listening
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                        : 'border-black/[0.07] dark:border-white/[0.09] bg-white/90 dark:bg-[#15171D]/90 text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    <Mic className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{listening ? '正在听写' : '语音速记'}</span>
                  </button>
                  {onOpenStudy && (
                    <button
                      type="button"
                      onClick={onOpenStudy}
                      className="flex flex-1 flex-col items-center gap-1 rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-white/90 dark:bg-[#15171D]/90 py-2.5 px-2 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 active:scale-95 transition-transform"
                    >
                      <GraduationCap className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      <span>今日复习</span>
                    </button>
                  )}
                </div>

                {/* First-Time Quick Setup Hint Banner */}
                {!dismissedSetupBanner &&
                  !settings.provider.apiKey.trim() &&
                  !settings.serverSync.serverUrl.trim() && (
                    <div className="mt-4 flex w-full max-w-lg items-center justify-between gap-2.5 rounded-2xl border border-blue-500/20 bg-blue-500/[0.06] dark:bg-sky-400/[0.08] px-4 py-2.5 text-left text-xs text-zinc-700 dark:text-zinc-200">
                      <span className="leading-relaxed">
                        尚未配置 DeepSeek API Key 或自建 IPv6 服务端。可先点上方离线演示，或前往设置一键接入。
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {onOpenSettings && (
                          <button
                            type="button"
                            onClick={onOpenSettings}
                            className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-white dark:text-zinc-900 cursor-pointer"
                          >
                            <Settings className="h-3 w-3" />
                            去配置
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDismissedSetupBanner(true)}
                          className="rounded-lg p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                          title="暂时隐藏"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                {/* Studio Persona Switcher */}
                <div className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
                  {STUDIO_PERSONAS.map((p) => {
                    const active = activePersona.id === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({ ...prev, activePersona: p.id }))
                        }
                        className={`relative rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'text-white dark:text-zinc-900'
                            : 'border border-black/[0.07] dark:border-white/[0.08] bg-white/80 dark:bg-white/[0.03] text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/[0.07]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="welcomePersonaPill"
                            transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                            className="absolute inset-0 rounded-full bg-zinc-900 dark:bg-zinc-100 shadow-xs"
                          />
                        )}
                        <span className="relative z-10">{p.name}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-zinc-400">{activePersona.tagline}</p>

                <div className="mt-5 grid w-full gap-3 sm:grid-cols-2 text-left">
                  {activePersona.quickPrompts.map((q, idx) => (
                    <motion.button
                      key={`${activePersona.id}-${q.label}`}
                      type="button"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.04 + idx * 0.04, duration: 0.24 }}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => onSendMessage(q.prompt)}
                      className="group rounded-[20px] border border-black/[0.07] dark:border-white/[0.085] bg-white/88 dark:bg-[#14161D]/90 backdrop-blur-md p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_22px_-12px_rgba(15,23,42,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.055),0_12px_28px_-14px_rgba(0,0,0,0.6)] hover:border-black/[0.16] dark:hover:border-white/[0.18] hover:shadow-md transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-black/[0.045] dark:bg-white/[0.07] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-600 dark:text-zinc-300">
                          {q.tag}
                        </span>
                        <ArrowUp className="h-3.5 w-3.5 rotate-45 text-zinc-300 group-hover:text-zinc-800 dark:text-zinc-600 dark:group-hover:text-zinc-200 transition-colors" />
                      </div>
                      <div className="mt-2.5 text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100">
                        {q.label}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                        {q.prompt}
                      </p>
                    </motion.button>
                  ))}
                </div>
              </motion.div>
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
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22 }}
                        className="group flex flex-col items-end gap-1"
                      >
                        <div className="max-w-[88%] sm:max-w-[78%] rounded-3xl rounded-br-lg border border-black/[0.06] dark:border-white/[0.09] bg-[#EAEAE4] dark:bg-[#22252E] px-4.5 py-3 text-[14.5px] leading-relaxed text-zinc-900 dark:text-zinc-100 shadow-2xs">
                          {msg.attachments && msg.attachments.length > 0 && (
                            <div className="mb-2.5 flex flex-wrap gap-2">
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
                                className="w-full rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-white dark:bg-[#15171D] p-2.5 text-sm focus:outline-none"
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
                                  保存并重发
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
                            编辑重发
                          </button>
                        )}
                      </motion.div>
                    );
                  }

                  return (
                    <motion.article
                      key={msg.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                      className="group"
                    >
                      <div className="mb-2 flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-zinc-900 dark:bg-zinc-100 text-[11px] font-bold text-white dark:text-zinc-900 shadow-2xs">
                          F
                        </span>
                        <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                          Forma
                        </span>
                        {msg.model && (
                          <span className="rounded-full bg-black/[0.045] dark:bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                            {msg.model}
                          </span>
                        )}
                      </div>

                      <div className="pl-0 sm:pl-8">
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
                            onOpenCanvas={(seg) => setCanvasWidget({ segment: seg, messageId: msg.id })}
                            onQuizMistake={onQuizMistake}
                            onFlashcardRate={onFlashcardRate}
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

                        {/* Footer actions & cache telemetry */}
                        {!(isLastAssistant && isStreaming) && msg.content && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                            >
                              {copiedMsgId === msg.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              <span>{copiedMsgId === msg.id ? '已复制' : '复制'}</span>
                            </button>
                            {conversation && onToggleStarMessage && (
                              <button
                                type="button"
                                onClick={() => onToggleStarMessage(conversation.id, msg.id)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                                  msg.starred
                                    ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
                                    : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-zinc-700 dark:hover:text-zinc-200'
                                }`}
                              >
                                <Star className={`h-3.5 w-3.5 ${msg.starred ? 'fill-current' : ''}`} />
                                <span>{msg.starred ? '已收藏' : '收藏'}</span>
                              </button>
                            )}
                            {conversation && onForkConversation && (
                              <button
                                type="button"
                                onClick={() => onForkConversation(conversation.id, msg.id)}
                                title="从此回复分叉出一个独立新对话"
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                              >
                                <GitBranch className="h-3.5 w-3.5" />
                                <span>分叉</span>
                              </button>
                            )}
                            {isLastAssistant && (
                              <button
                                type="button"
                                onClick={onRegenerate}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                <span>重新生成</span>
                              </button>
                            )}
                            {msg.usage &&
                            (msg.usage.cacheHitTokens ||
                              msg.usage.promptTokens ||
                              msg.usage.completionTokens) ? (
                              <div className="ml-auto flex items-center gap-1.5">
                                {msg.usage.cacheHitTokens ? (
                                  <span
                                    title={`输入 ${msg.usage.promptTokens ?? 0} tokens · 缓存命中 ${msg.usage.cacheHitTokens} · 未命中 ${msg.usage.cacheMissTokens ?? 0}`}
                                    className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300 tabular-nums"
                                  >
                                    Cache{' '}
                                    {msg.usage.promptTokens
                                      ? `${Math.round((msg.usage.cacheHitTokens / msg.usage.promptTokens) * 100)}%`
                                      : msg.usage.cacheHitTokens.toLocaleString()}
                                    {' · '}
                                    {msg.usage.cacheHitTokens.toLocaleString()}
                                  </span>
                                ) : null}
                                {msg.usage.completionTokens ? (
                                  <span
                                    title={`Prompt ${msg.usage.promptTokens ?? 0} / Completion ${msg.usage.completionTokens}`}
                                    className="hidden sm:inline-flex rounded-full bg-black/[0.045] dark:bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums"
                                  >
                                    {msg.usage.completionTokens.toLocaleString()} tok
                                  </span>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    </motion.article>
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
              initial={{ opacity: 0, y: 12, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.9 }}
              onClick={() => {
                setPinnedToBottom(true);
                scrollRef.current?.scrollTo({
                  top: scrollRef.current.scrollHeight,
                  behavior: 'smooth',
                });
              }}
              className="absolute bottom-36 left-1/2 z-20 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-white/95 dark:bg-[#1C1F26]/95 backdrop-blur-md px-3.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 shadow-lg hover:bg-white cursor-pointer"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              回到底部
            </motion.button>
          )}
        </AnimatePresence>

        {/* Bottom Gradient Scrim + Floating Glassmorphic Composer */}
        <div className="forma-no-print pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#F7F6F2] via-[#F7F6F2]/92 to-transparent dark:from-[#090A0E] dark:via-[#090A0E]/92 px-3 pb-3 pt-8 sm:px-6 sm:pb-5">
          <div className={`pointer-events-auto relative mx-auto ${canvasWidget ? 'max-w-[660px]' : 'max-w-[780px]'}`}>
            {/* Prompt Library Popover */}
            <AnimatePresence>
              {promptLibOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                  className="absolute bottom-full left-0 right-0 mb-2 max-h-72 overflow-y-auto rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/96 dark:bg-[#1A1C23]/96 backdrop-blur-2xl p-2 shadow-2xl"
                >
                  <div className="mb-1.5 flex items-center justify-between px-2 py-0.5">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                      提示词模板库 · 点击填入（可在工作台自定义）
                    </span>
                    <button
                      type="button"
                      onClick={() => setPromptLibOpen(false)}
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
                          setPromptLibOpen(false);
                          setTimeout(() => textareaRef.current?.focus(), 0);
                        }}
                        className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAF8] dark:bg-white/[0.03] p-2.5 text-left hover:border-blue-500/40 dark:hover:border-sky-400/40 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                            {tpl.title}
                          </span>
                          <span className="shrink-0 rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-1.5 py-0.5 text-[9.5px] font-medium text-zinc-500 dark:text-zinc-400">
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

            {/* `/` Slash Command Popover */}
            <AnimatePresence>
              {slashMatches.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                  className="absolute bottom-full left-0 right-0 mb-2 overflow-hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/95 dark:bg-[#1A1C23]/95 backdrop-blur-2xl p-1.5 shadow-2xl"
                >
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    斜杠指令 · 按 Enter / Tab 选用
                  </div>
                  <div className="grid sm:grid-cols-2 gap-1">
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
                                className={`shrink-0 rounded px-1 py-0.2 text-[9px] font-semibold ${
                                  idx === slashIdx
                                    ? 'bg-white/20 text-white dark:bg-black/15 dark:text-zinc-900'
                                    : 'bg-blue-500/12 text-blue-700 dark:text-sky-300'
                                }`}
                              >
                                插件
                              </span>
                            )}
                          </div>
                          <div className={`text-[10px] truncate ${idx === slashIdx ? 'opacity-75' : 'text-zinc-400'}`}>
                            {item.desc}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <form
              onSubmit={handleSubmit}
              className="forma-composer-shell rounded-[26px] border border-black/[0.09] dark:border-white/[0.11] bg-white/94 dark:bg-[#14161D]/94 backdrop-blur-2xl transition-all focus-within:border-black/[0.2] dark:focus-within:border-sky-400/35"
            >
              {/* Attachment preview strip */}
              {(attachments.length > 0 || textAttachments.length > 0) && (
                <div className="px-4 pt-3.5 space-y-2">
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
                      <span>{settings.provider.model} 为纯文本模型，识图请切换 deepseek-flash。</span>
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
                  placeholder="输入问题、输入 / 选择交互组件、粘贴截图或拖入 PDF..."
                  className="max-h-40 min-h-[38px] w-full resize-none bg-transparent text-[14.5px] leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                />
              </div>

              {/* Integrated refined toolbar (horizontally scrollable single row on Android phones!) */}
              <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
                <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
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
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    title="调用手机后置摄像头拍题识图"
                    className="flex sm:hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    title="上传图片 / 相册识图"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100 transition-colors cursor-pointer"
                  >
                    <ImagePlus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => docInputRef.current?.click()}
                    title="附加 PDF / 笔记 / 代码文件"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100 transition-colors cursor-pointer"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    title={listening ? '点击停止语音听写' : '语音提问'}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                      listening
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 animate-pulse'
                        : 'text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100'
                    }`}
                  >
                    {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPromptLibOpen((o) => !o)}
                    title="打开提示词模板库"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                      promptLibOpen
                        ? 'bg-blue-500/15 text-blue-600 dark:text-sky-400'
                        : 'text-zinc-500 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-zinc-100'
                    }`}
                  >
                    <BookOpen className="h-4 w-4" />
                  </button>

                  {knowledgeDocCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          useKnowledgeInChat: !prev.useKnowledgeInChat,
                        }))
                      }
                      title="结合本地知识库 BM25 检索"
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                        settings.useKnowledgeInChat
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/25'
                          : 'bg-black/[0.04] text-zinc-500 dark:bg-white/[0.05] dark:text-zinc-400'
                      }`}
                    >
                      <BookMarked className="h-3 w-3" />
                      <span>知识库 ({knowledgeDocCount})</span>
                    </button>
                  )}

                  <span className="mx-0.5 hidden sm:block h-4 w-px shrink-0 bg-black/[0.08] dark:bg-white/[0.1]" />

                  <GlassSelect
                    value={settings.activePersona}
                    options={personaOptions}
                    icon={<Wand2 className="h-3 w-3" />}
                    title="切换学习/助手场景模式"
                    onChange={(val) =>
                      onUpdateSettings((prev) => ({ ...prev, activePersona: val as PersonaId }))
                    }
                  />

                  {profileOptions.length > 0 && onApplyProviderProfile && (
                    <GlassSelect
                      value={settings.activeProviderProfileId ?? profileOptions[0].value}
                      options={profileOptions}
                      icon={<Layers className="h-3 w-3" />}
                      title="一键切换本地保存的模型档案"
                      onChange={(val) => onApplyProviderProfile(val)}
                    />
                  )}

                  <GlassSelect
                    value={settings.provider.model}
                    options={modelOptions}
                    icon={<Cpu className="h-3 w-3" />}
                    title="切换 AI 模型"
                    onChange={(val) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        provider: { ...prev.provider, model: val },
                      }))
                    }
                  />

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
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 sm:py-1 text-[11.5px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                      settings.provider.thinkingEnabled
                        ? 'bg-zinc-900 text-white dark:bg-sky-400/20 dark:text-sky-300 dark:ring-1 dark:ring-sky-400/30'
                        : 'bg-black/[0.045] text-zinc-500 dark:bg-white/[0.06] dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Brain className="h-3 w-3" />
                    <span>思考</span>
                  </button>

                  {settings.provider.thinkingEnabled && (
                    <GlassSelect
                      value={settings.provider.reasoningEffort}
                      options={effortOptions}
                      icon={<SlidersHorizontal className="h-3 w-3" />}
                      align="right"
                      title="调节 DeepSeek reasoning_effort"
                      onChange={(val) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          provider: {
                            ...prev.provider,
                            reasoningEffort: val as ReasoningEffort,
                          },
                        }))
                      }
                    />
                  )}
                </div>

                {isStreaming ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={onStopStreaming}
                    className="flex h-9 w-9 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shadow-sm"
                    title="停止生成"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </motion.button>
                ) : (
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.9 }}
                    disabled={
                      !input.trim() && attachments.length === 0 && textAttachments.length === 0
                    }
                    className="flex h-9 w-9 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-25 transition-opacity cursor-pointer shadow-xs"
                    title="发送 (Enter)"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </motion.button>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Right-Hand Split-Canvas Drawer (Desktop side-by-side / Mobile overlay sheet) */}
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
                <span>关闭分屏</span>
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
                onFlashcardRate={onFlashcardRate}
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
