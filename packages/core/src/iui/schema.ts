import { z } from 'zod';

export const ChecklistItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  note: z.string().optional(),
  done: z.boolean().optional().default(false),
  priority: z.enum(['low', 'medium', 'high']).optional(),
});

export const ChecklistWidgetDataSchema = z.object({
  title: z.string().default('任务清单'),
  description: z.string().optional(),
  items: z.array(ChecklistItemSchema).default([]),
});

export const QuizQuestionSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().min(1),
  options: z.array(z.string()).min(2),
  /** 0-based indices of correct options */
  correctIndices: z.array(z.number().int().nonnegative()).min(1),
  multiSelect: z.boolean().optional().default(false),
  explanation: z.string().optional(),
});

export const QuizWidgetDataSchema = z.object({
  title: z.string().default('随堂测验'),
  topic: z.string().optional(),
  questions: z.array(QuizQuestionSchema).default([]),
});

export const FlashcardItemSchema = z.object({
  id: z.string().min(1),
  front: z.string().min(1),
  back: z.string().min(1),
  hint: z.string().optional(),
});

export const FlashcardWidgetDataSchema = z.object({
  title: z.string().default('记忆闪卡'),
  deck: z.string().default('默认卡组'),
  cards: z.array(FlashcardItemSchema).default([]),
});

export const SliderVarSchema = z.object({
  name: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
  label: z.string().min(1),
  min: z.number(),
  max: z.number(),
  step: z.number().positive().default(1),
  defaultValue: z.number(),
  unit: z.string().optional(),
});

export const SliderOutputSchema = z.object({
  label: z.string().min(1),
  /** Safe math expression referencing slider variable names, e.g. "principal * pow(1 + rate/100, years)" */
  expression: z.string().min(1),
  unit: z.string().optional(),
  decimals: z.number().int().min(0).max(6).optional().default(2),
  highlight: z.boolean().optional().default(false),
});

export const SliderCalcWidgetDataSchema = z.object({
  title: z.string().default('交互估算器'),
  description: z.string().optional(),
  sliders: z.array(SliderVarSchema).default([]),
  outputs: z.array(SliderOutputSchema).default([]),
});

export const ChartSeriesSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  color: z.string().optional(),
});

export const ChartWidgetDataSchema = z.object({
  title: z.string().default('数据图表'),
  description: z.string().optional(),
  chartType: z.enum(['line', 'bar', 'area']).default('line'),
  xKey: z.string().min(1).default('name'),
  series: z.array(ChartSeriesSchema).default([]),
  data: z.array(z.record(z.union([z.string(), z.number()]))).default([]),
});

export const TimelineStepSchema = z.object({
  id: z.string().min(1),
  time: z.string().optional(),
  title: z.string().min(1),
  detail: z.string().optional(),
  tag: z.string().optional(),
  done: z.boolean().optional().default(false),
});

export const TimelineWidgetDataSchema = z.object({
  title: z.string().default('时间轴 / 学习路线'),
  description: z.string().optional(),
  steps: z.array(TimelineStepSchema).default([]),
});

export const CompareRowSchema = z.object({
  dimension: z.string().min(1),
  values: z.array(z.string()),
});

export const CompareWidgetDataSchema = z.object({
  title: z.string().default('多维对比'),
  description: z.string().optional(),
  columns: z
    .array(
      z.object({
        name: z.string().min(1),
        badge: z.string().optional(),
        recommended: z.boolean().optional(),
      }),
    )
    .default([]),
  rows: z.array(CompareRowSchema).default([]),
});

export interface MindmapNode {
  id: string;
  label: string;
  note?: string;
  children?: MindmapNode[];
}

export const MindmapNodeSchema: z.ZodType<MindmapNode> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    label: z.string().min(1),
    note: z.string().optional(),
    children: z.array(MindmapNodeSchema).optional(),
  }),
);

export const MindmapWidgetDataSchema = z.object({
  title: z.string().default('知识思维导图'),
  description: z.string().optional(),
  root: MindmapNodeSchema,
});

export const PomodoroWidgetDataSchema = z.object({
  title: z.string().default('专注番茄钟'),
  taskName: z.string().optional(),
  workMinutes: z.number().int().min(1).max(120).optional().default(25),
  breakMinutes: z.number().int().min(1).max(60).optional().default(5),
  targetSessions: z.number().int().min(1).max(12).optional().default(4),
});

export const StepWalkthroughItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  hint: z.string().optional(),
  content: z.string().min(1),
  formula: z.string().optional(),
});

export const StepsWidgetDataSchema = z.object({
  title: z.string().default('分步交互推导'),
  description: z.string().optional(),
  initialRevealed: z.number().int().min(1).optional().default(1),
  steps: z.array(StepWalkthroughItemSchema).default([]),
});

export const HabitItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  targetDaysPerWeek: z.number().int().min(1).max(7).optional().default(7),
  color: z.string().optional(),
});

export const HabitWidgetDataSchema = z.object({
  title: z.string().default('习惯打卡追踪'),
  description: z.string().optional(),
  daysToShow: z.number().int().min(7).max(28).optional().default(14),
  habits: z.array(HabitItemSchema).default([]),
});

export const DiagramNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  sublabel: z.string().optional(),
  accent: z.enum(['blue', 'emerald', 'amber', 'rose', 'violet', 'slate']).optional(),
});

export const DiagramEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().optional(),
});

export const DiagramWidgetDataSchema = z.object({
  title: z.string().default('架构 / 流程图'),
  description: z.string().optional(),
  direction: z.enum(['LR', 'TB']).optional().default('LR'),
  nodes: z.array(DiagramNodeSchema).default([]),
  edges: z.array(DiagramEdgeSchema).default([]),
});

export const CodeLabTestSchema = z.object({
  name: z.string().min(1),
  expression: z.string().min(1),
});

export const CodeLabWidgetDataSchema = z.object({
  title: z.string().default('交互代码实验室'),
  description: z.string().optional(),
  language: z.enum(['javascript']).optional().default('javascript'),
  code: z.string().default(''),
  tests: z.array(CodeLabTestSchema).optional().default([]),
});

export const MathPlotParamSchema = z.object({
  name: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
  label: z.string().min(1),
  min: z.number(),
  max: z.number(),
  step: z.number().positive().default(0.1),
  defaultValue: z.number(),
});

export const MathPlotFunctionSchema = z.object({
  label: z.string().min(1),
  /** Expression in `x` and optional parameter names, e.g. "a * sin(b * x)" */
  expression: z.string().min(1),
  color: z.string().optional(),
});

export const MathPlotPointSchema = z.object({
  x: z.number(),
  y: z.number(),
  label: z.string().optional(),
});

export const MathPlotWidgetDataSchema = z.object({
  title: z.string().default('交互函数图像'),
  description: z.string().optional(),
  xMin: z.number().optional().default(-10),
  xMax: z.number().optional().default(10),
  yMin: z.number().optional().default(-6),
  yMax: z.number().optional().default(6),
  parameters: z.array(MathPlotParamSchema).optional().default([]),
  functions: z.array(MathPlotFunctionSchema).default([]),
  points: z.array(MathPlotPointSchema).optional().default([]),
});

export const SandboxWidgetDataSchema = z.object({
  title: z.string().default('交互演示画布'),
  html: z.string(),
  height: z.number().int().min(120).max(900).optional(),
});

export type ChecklistWidgetData = z.infer<typeof ChecklistWidgetDataSchema>;
export type QuizWidgetData = z.infer<typeof QuizWidgetDataSchema>;
export type FlashcardWidgetData = z.infer<typeof FlashcardWidgetDataSchema>;
export type SliderCalcWidgetData = z.infer<typeof SliderCalcWidgetDataSchema>;
export type ChartWidgetData = z.infer<typeof ChartWidgetDataSchema>;
export type TimelineWidgetData = z.infer<typeof TimelineWidgetDataSchema>;
export type CompareWidgetData = z.infer<typeof CompareWidgetDataSchema>;
export type MindmapWidgetData = z.infer<typeof MindmapWidgetDataSchema>;
export type PomodoroWidgetData = z.infer<typeof PomodoroWidgetDataSchema>;
export type StepsWidgetData = z.infer<typeof StepsWidgetDataSchema>;
export type HabitWidgetData = z.infer<typeof HabitWidgetDataSchema>;
export type DiagramWidgetData = z.infer<typeof DiagramWidgetDataSchema>;
export type CodeLabWidgetData = z.infer<typeof CodeLabWidgetDataSchema>;
export type MathPlotWidgetData = z.infer<typeof MathPlotWidgetDataSchema>;
export type SandboxWidgetData = z.infer<typeof SandboxWidgetDataSchema>;

export const BUILTIN_WIDGET_SCHEMAS = {
  checklist: ChecklistWidgetDataSchema,
  quiz: QuizWidgetDataSchema,
  flashcard: FlashcardWidgetDataSchema,
  'slider-calc': SliderCalcWidgetDataSchema,
  chart: ChartWidgetDataSchema,
  timeline: TimelineWidgetDataSchema,
  compare: CompareWidgetDataSchema,
  mindmap: MindmapWidgetDataSchema,
  pomodoro: PomodoroWidgetDataSchema,
  steps: StepsWidgetDataSchema,
  habit: HabitWidgetDataSchema,
  diagram: DiagramWidgetDataSchema,
  'code-lab': CodeLabWidgetDataSchema,
  'math-plot': MathPlotWidgetDataSchema,
  sandbox: SandboxWidgetDataSchema,
} as const;
