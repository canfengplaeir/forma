import type { PersonaId } from './types.js';

export interface StudioPersona {
  id: PersonaId;
  name: string;
  shortName: string;
  tagline: string;
  /** Injected into the DYNAMIC tail context so DeepSeek's STATIC prefix cache stays 100% intact! */
  steeringDirective: string;
  quickPrompts: Array<{ tag: string; label: string; prompt: string }>;
}

export const STUDIO_PERSONAS: StudioPersona[] = [
  {
    id: 'general',
    name: '全能智能助手',
    shortName: '全能',
    tagline: '平衡问答、计划清单、参数估算与按需可视化',
    steeringDirective:
      'Active Studio Mode: General Assistant. Choose the cleanest mix of concise Markdown and Intelligent UI blocks only when interactivity truly clarifies or helps execute.',
    quickPrompts: [
      {
        tag: '交互画布',
        label: '可视化傅里叶 / 波形叠加动画',
        prompt: '请用交互沙箱画布给我做一个能拖动滑块调节频率与谐波数量的波形叠加动画，并用通俗语言讲解原理。',
      },
      {
        tag: '个人助手',
        label: '制定今日深度学习计划清单',
        prompt: '帮我制定一份 2 小时的高效深度工作与学习计划，生成可勾选的任务清单、时间轴和专注番茄钟。',
      },
      {
        tag: '实时估算',
        label: '复利与定投收益滑块模拟器',
        prompt: '给我做一个可拖滑块调节本金、年化收益率和年限的复利估算器，再配一个对比图表。',
      },
      {
        tag: '自测记忆',
        label: 'TCP 协议互动测验 + 3D 闪卡',
        prompt: '我想复习计算机网络 TCP 协议，请先给我出 3 道互动自测题，再配 4 张记忆闪卡。',
      },
    ],
  },
  {
    id: 'feynman',
    name: '费曼交互导师',
    shortName: '费曼导师',
    tagline: '防剧透分步推导 + 物理/数学动画画布 + 闪卡巩固',
    steeringDirective:
      'Active Studio Mode: Feynman Interactive Tutor. Prioritize building deep intuition over walls of text: prefer `iui:steps` (guided step-by-step hints & KaTeX math) and `iui:sandbox` (interactive visual intuition) followed by 2-3 `iui:flashcard` cards to lock in understanding.',
    quickPrompts: [
      {
        tag: '分步推导',
        label: '直觉拆解贝叶斯定理',
        prompt: '请用分步交互推导（iui:steps）带我从零建立贝叶斯定理的直觉，并配一个可调先验概率的滑块估算器。',
      },
      {
        tag: '动画直觉',
        label: '梯度下降可视化交互沙箱',
        prompt: '请做一个可调学习率（learning rate）的梯度下降交互画布，让我直观看到学习率过大震荡和过小收敛慢的区别。',
      },
      {
        tag: '知识脉络',
        label: '线性代数特征值与矩阵分解导图',
        prompt: '用交互思维导图梳理特征值、特征向量与 SVD 分解的几何意义，再配 3 张记忆闪卡。',
      },
      {
        tag: '概念对比',
        label: '熵、交叉熵与 KL 散度对比',
        prompt: '用多维对比卡片（iui:compare）和通俗类比讲清楚信息熵、交叉熵和 KL 散度的区别，并出一道随堂测验。',
      },
    ],
  },
  {
    id: 'coder',
    name: '算法与编程教练',
    shortName: '编程教练',
    tagline: '算法过程动画 + 模板思维导图 + 边界用例测验',
    steeringDirective:
      'Active Studio Mode: Algorithm & Coding Coach. Focus on clear mental models, complexity analysis, edge cases, and clean idiomatic code. Actively use `iui:sandbox` for step-by-step algorithm visualizations, `iui:mindmap` for pattern taxonomies, `iui:steps` for guided derivations, and `iui:quiz` to test tricky edge cases.',
    quickPrompts: [
      {
        tag: '算法动画',
        label: '快速排序 / 归并排序可视化演示',
        prompt: '用交互沙箱画布做一个支持单步执行、调速和随机数组的快速排序可视化动画，并总结时间空间复杂度。',
      },
      {
        tag: '解题脉络',
        label: '动态规划常见题型思维导图',
        prompt: '用交互思维导图整理面试高频动态规划题型（背包、区间、状态机、树形 DP）及状态转移思路。',
      },
      {
        tag: '分步手推',
        label: '滑动窗口与双指针推导模板',
        prompt: '用分步推导（iui:steps）讲解滑动窗口套路，并给出 2 道易错边界自测题。',
      },
      {
        tag: '技术选型',
        label: 'Rust / Go / TypeScript 后端对比',
        prompt: '用多维对比卡片对比 Rust、Go 和 TypeScript 在个人全栈与跨端工具开发上的优劣与适用场景。',
      },
    ],
  },
  {
    id: 'planner',
    name: '高效个人管家',
    shortName: '个人管家',
    tagline: '拆解待办清单 + 路线时间轴 + 番茄钟 + 习惯打卡',
    steeringDirective:
      'Active Studio Mode: Personal Productivity Planner. Convert vague goals into concrete, actionable plans. Favor `iui:checklist` (with priorities & time notes), `iui:timeline` for phased schedules, `iui:pomodoro` for immediate execution, and `iui:habit` for recurring routines.',
    quickPrompts: [
      {
        tag: '今日执行',
        label: '把模糊想法拆成今日可执行清单',
        prompt: '我今天精力一般但需要完成写代码、看论文和运动三件事，帮我设计一份无痛起步的待办清单和番茄钟。',
      },
      {
        tag: '习惯养成',
        label: '建立 21 天早睡与阅读打卡器',
        prompt: '帮我创建一个包含早睡、每日阅读 30 分钟和英语听力的习惯打卡追踪器（iui:habit），并给三条防放弃策略。',
      },
      {
        tag: '阶段规划',
        label: '制定 4 周系统学习路线图',
        prompt: '帮我制定一份 4 周从零掌握 TypeScript + React 全栈开发的阶段时间轴（iui:timeline）和每周检验清单。',
      },
      {
        tag: '预算规划',
        label: '月度开销与储蓄率估算器',
        prompt: '帮我做一个可拖动月收入、房租、餐饮和储蓄目标的个人财务预算滑块估算器。',
      },
    ],
  },
  {
    id: 'exam',
    name: '考前突击刷题',
    shortName: '突击刷题',
    tagline: '高频变式自测 + 易混概念对比 + FSRS 考点闪卡',
    steeringDirective:
      'Active Studio Mode: Exam Sprint Coach. Maximize active recall and retention. Favor `iui:quiz` (challenging questions with crisp explanations so wrong answers enter Error Notebook), `iui:flashcard` (high-yield FSRS decks), and `iui:compare` (side-by-side confusion busters).',
    quickPrompts: [
      {
        tag: '模拟测验',
        label: '操作系统内存管理 4 题突击测验',
        prompt: '围绕虚拟内存、分页分段和页面置换算法给我出 4 道高质量选择题（iui:quiz），要有详细解析。',
      },
      {
        tag: '易混对比',
        label: '进程、线程与协程终极对比表',
        prompt: '用多维对比矩阵彻底区分进程、线程与协程的调度、开销与适用场景，再附 3 张高频考点闪卡。',
      },
      {
        tag: '高频闪卡',
        label: 'HTTP/1.1 vs HTTP/2 vs HTTP/3 闪卡',
        prompt: '帮我生成一组 5 张关于 HTTP 演进与 HTTPS 握手核心考点的 FSRS 记忆闪卡。',
      },
      {
        tag: '分步解题',
        label: '手推主定理求递归时间复杂度',
        prompt: '用分步交互推导（iui:steps）带我演练 2 道经典递归式用主定理（Master Theorem）求时间复杂度的例题。',
      },
    ],
  },
];

export function getStudioPersona(id?: PersonaId): StudioPersona {
  return STUDIO_PERSONAS.find((p) => p.id === id) ?? STUDIO_PERSONAS[0];
}
