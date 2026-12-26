import type { PromptTemplate } from './types.js';

export const DEFAULT_PROMPT_TEMPLATES: PromptTemplate[] = [
  {
    id: 'builtin-feynman',
    title: '费曼拆解核心概念',
    category: '学习',
    prompt:
      '请用费曼学习法帮我拆解下面这个概念：先用一句生活化类比建立直觉，再用分步推导（iui:steps）讲清底层原理，最后出 3 道随堂测验（iui:quiz）检验我是否真懂：\n\n主题：',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-math-intuition',
    title: '数学公式图像直觉',
    category: '数理',
    prompt:
      '请帮我直观理解下面的函数或公式，用交互式函数图像（iui:math-plot）配可调参数滑块展示它的几何变化，并解释关键特征（极值、渐近线、物理/工程意义）：\n\n公式/主题：',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-paper-read',
    title: '论文/长文结构化精读',
    category: '科研',
    prompt:
      '请精读我提供的材料，按以下结构输出：1）核心问题与创新点（思维导图 iui:mindmap）；2）方法架构流程（iui:diagram）；3）与基线方案对比（iui:compare）；4）提炼 5 张复习闪卡（iui:flashcard）：\n\n材料：',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-code-review',
    title: '代码重构与算法演练',
    category: '编程',
    prompt:
      '请审查下面的代码或算法思路：先指出潜在 Bug 与时间/空间复杂度瓶颈，再给出更优雅的写法，并用离线代码实验室（iui:code-lab）提供可直接运行与验证断言的示例：\n\n代码/问题：',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-english-sentence',
    title: '英文长难句剖析 + 生词卡',
    category: '英语',
    prompt:
      '请拆解下面这段英文长难句的主干与从句语法结构，给出信达雅中文翻译，并把其中的高阶地道表达做成 3D 记忆闪卡（iui:flashcard）：\n\n英文段落：',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-daily-review',
    title: '每日复盘与明日计划',
    category: '效率',
    prompt:
      '请结合我今天的进展帮我做 3 分钟高效复盘，并把明天最重要的任务拆解为可执行待办清单（iui:checklist）、节奏时间轴（iui:timeline）和一个起步番茄钟（iui:pomodoro）：\n\n今日情况：',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];
