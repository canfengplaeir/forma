import type { Conversation } from '@forma/core';

export function createDemoConversation(): Conversation {
  const now = new Date().toISOString();
  const id = `conv-demo-${Date.now()}`;

  const assistantDemoContent = `欢迎体验 **Forma Intelligent UI**！下面展示几个在「个人助手」和「学习工具」中最常用的交互组件——你可以直接操作它们，点击右上角 **「钉选」** 还能固定到你的工作台：

### 1. 学习演示：可拖拽调参的正弦波叠加沙箱
试着拖动下方的频率与振幅滑块，直观感受波形叠加（在严格 CSP 离线沙箱中本地运行）：

\`\`\`iui:sandbox title="交互式波形叠加实验室"
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>交互式波形叠加实验室</title>
<style>
  body { padding: 14px; font-size: 13px; }
  canvas { width: 100%; height: 170px; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); display: block; }
  .controls { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-top: 12px; }
  .ctrl { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 8px 10px; }
  .ctrl label { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); margin-bottom: 4px; }
  .ctrl span { color: var(--accent); font-weight: 600; font-family: monospace; }
  input[type=range] { width: 100%; accent-color: var(--accent); }
</style>
</head>
<body>
  <canvas id="c" width="640" height="200"></canvas>
  <div class="controls">
    <div class="ctrl"><label>主波频率 f₁ <span id="v1">2</span></label><input id="f1" type="range" min="1" max="8" step="0.5" value="2"></div>
    <div class="ctrl"><label>谐波频率 f₂ <span id="v2">5</span></label><input id="f2" type="range" min="1" max="12" step="0.5" value="5"></div>
    <div class="ctrl"><label>谐波振幅 A₂ <span id="v3">0.45</span></label><input id="a2" type="range" min="0" max="1" step="0.05" value="0.45"></div>
  </div>
  <script>
    const c = document.getElementById('c');
    const ctx = c.getContext('2d');
    const f1 = document.getElementById('f1'), f2 = document.getElementById('f2'), a2 = document.getElementById('a2');
    let phase = 0;
    function draw() {
      const w = c.width, h = c.height, mid = h / 2;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(148,163,184,0.28)';
      ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();
      const freq1 = +f1.value, freq2 = +f2.value, amp2 = +a2.value;
      document.getElementById('v1').textContent = freq1;
      document.getElementById('v2').textContent = freq2;
      document.getElementById('v3').textContent = amp2.toFixed(2);
      const accentColor = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#2563eb';
      ctx.strokeStyle = accentColor; ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let x = 0; x < w; x++) {
        const t = (x / w) * Math.PI * 2;
        const y = Math.sin(t * freq1 + phase) * 0.6 + Math.sin(t * freq2 + phase * 1.5) * amp2 * 0.6;
        const py = mid - y * (h * 0.38);
        if (x === 0) ctx.moveTo(x, py); else ctx.lineTo(x, py);
      }
      ctx.stroke();
      phase += 0.035;
      requestAnimationFrame(draw);
    }
    draw();
  </script>
</body>
</html>
\`\`\`

### 2. 个人助手：本地实时参数估算器 & 可勾选学习清单
下方滑块计算完全在本地运行；勾选清单或答错测验题后，进度会自动写回下一轮 AI 上下文：

\`\`\`iui:slider-calc
{
  "title": "每日学习投入复利估算",
  "description": "调整每天有效专注时长，观察一年累计深度掌握小时数",
  "sliders": [
    { "name": "minutes", "label": "每日深度专注", "min": 15, "max": 240, "step": 15, "defaultValue": 60, "unit": "分钟" },
    { "name": "daysPerWeek", "label": "每周坚持天数", "min": 1, "max": 7, "step": 1, "defaultValue": 5, "unit": "天" },
    { "name": "weeks", "label": "持续周数", "min": 4, "max": 52, "step": 4, "defaultValue": 52, "unit": "周" }
  ],
  "outputs": [
    { "label": "累计专注时长", "expression": "minutes * daysPerWeek * weeks / 60", "unit": "小时", "decimals": 1, "highlight": true },
    { "label": "相当于完整工作日 (8h)", "expression": "minutes * daysPerWeek * weeks / 480", "unit": "天", "decimals": 1 }
  ]
}
\`\`\`

\`\`\`iui:checklist
{
  "title": "Forma 上手体验清单",
  "description": "勾选状态会自动持久化，也可通过 IPv6 服务端或 Git 同步到安卓手机",
  "items": [
    { "id": "d1", "text": "拖动上方波形滑块与学习时长估算器", "priority": "high", "done": false },
    { "id": "d2", "text": "点击任一卡片右上角「钉选」，到工作台查看效果", "priority": "medium", "done": false },
    { "id": "d3", "text": "在设置页填入 DeepSeek API Key（默认支持 V4.1-Flash 拍题识图）", "priority": "high", "done": false }
  ]
}
\`\`\`

### 3. 随堂测验 & FSRS 闪卡（答错自动入错题本、评分自动排期复习）

\`\`\`iui:quiz
{
  "title": "快速自测：DeepSeek V4.1-Flash 特性",
  "topic": "AI 工程基础",
  "questions": [
    {
      "id": "dq1",
      "prompt": "为了让 DeepSeek 的自动上下文缓存（Context Cache）高频命中，System Prompt 应该怎么设计？",
      "options": [
        "每次请求都在最开头插入当前精确到秒的时间戳",
        "将静态指令与组件规范固定在最前缀，把动态状态放到后置消息中",
        "把对话历史全部倒序排列",
        "每次都随机更换提示词措辞"
      ],
      "correctIndices": [1],
      "explanation": "前缀字节完全一致才能命中缓存，静态前置 + 动态后置可将缓存命中输入成本降低约 98%。"
    }
  ]
}
\`\`\`

\`\`\`iui:flashcard
{
  "title": "3D 翻转记忆闪卡示例",
  "deck": "高效学习法",
  "cards": [
    {
      "id": "fc-demo-1",
      "front": "什么是费曼学习法的核心步骤？",
      "back": "选定概念 → 用通俗语言讲给外行听 → 发现卡壳处回溯补漏 → 简化并类比迁移。",
      "hint": "以教代学"
    },
    {
      "id": "fc-demo-2",
      "front": "为什么文本化分文件存储比单文件 SQLite 更适合 Git 同步？",
      "back": "纯文本 JSON/Markdown 具备清晰行级 Diff，可按实体时间戳做确定性合并，避免二进制文件冲突。",
      "hint": "Local-First"
    }
  ]
}
\`\`\`

### 4. 交互思维导图（点击任意节点「精讲」可触发追问）& 专注番茄钟

\`\`\`iui:mindmap
{
  "title": "Forma 个人助手与学习架构",
  "description": "点箭头展开/收起分支，点节点旁的「精讲」可立刻发起深度追问",
  "root": {
    "id": "r",
    "label": "Forma Intelligent UI",
    "children": [
      {
        "id": "m1",
        "label": "双层渲染引擎",
        "note": "声明式组件 + 离线 CSP 沙箱",
        "children": [
          { "id": "m1a", "label": "学习组件", "note": "3D 闪卡 / 测验 / 思维导图 / 图表" },
          { "id": "m1b", "label": "助手组件", "note": "待办清单 / 滑块估算 / 番茄钟" }
        ]
      },
      {
        "id": "m2",
        "label": "跨端与插件同步",
        "note": "Windows + Android",
        "children": [
          { "id": "m2a", "label": "IPv6 自建服务", "note": "云服或家用电脑双栈监听" },
          { "id": "m2b", "label": "Git / WebDAV", "note": "纯文本 JSON + Markdown" }
        ]
      }
    ]
  }
}
\`\`\`

\`\`\`iui:pomodoro
{
  "title": "今日深度学习计时器",
  "taskName": "试着点右上角「钉选」，把番茄钟固定到工作台随时开启",
  "workMinutes": 25,
  "breakMinutes": 5,
  "targetSessions": 4
}
\`\`\`

### 5. 分步交互推导（防剧透学习）& 习惯打卡追踪

\`\`\`iui:steps
{
  "title": "分步推导：为什么二进制检索只需 O(log n)？",
  "description": "逐步解锁提示与直觉推导，支持 KaTeX 数学公式",
  "initialRevealed": 1,
  "steps": [
    { "id": "ds1", "title": "每次比较把搜索区间缩小一半", "content": "假设有序数组长度为 $n$，每次检查中点后都会丢弃一半元素，剩余规模依次为 $n \\to \\frac{n}{2} \\to \\frac{n}{4} \\dots$" },
    { "id": "ds2", "title": "建立停止条件方程", "hint": "经过 k 步后区间长度降为 1", "content": "设最坏情况下需要比较 $k$ 次，此时剩余区间只剩 1 个元素：", "formula": "\\frac{n}{2^k} = 1 \\implies 2^k = n" },
    { "id": "ds3", "title": "两边取对数得出复杂度", "content": "解出 $k = \\log_2 n$，因此时间复杂度为 $O(\\log n)$。哪怕 $n = 1{,}000{,}000$，最多也只需约 20 次比较！" }
  ]
}
\`\`\`

\`\`\`iui:habit
{
  "title": "每日学习习惯追踪",
  "description": "点亮今天日期圆点即可累计连续打卡天数（可钉选到工作台）",
  "daysToShow": 14,
  "habits": [
    { "id": "demo-h1", "name": "专注学习至少 1 个番茄钟", "targetDaysPerWeek": 7 },
    { "id": "demo-h2", "name": "复习当天到期的 FSRS 闪卡", "targetDaysPerWeek": 7 }
  ]
}
\`\`\`

### 6. 架构流程图（支持缩放、导 SVG、点节点追问）& 在线代码运行实验室

\`\`\`iui:diagram
{
  "title": "Forma 跨端智能架构拓扑",
  "description": "点击任意节点可让 AI 展开精讲，右上角支持缩放与导出矢量 SVG",
  "direction": "LR",
  "nodes": [
    { "id": "ui", "label": "Windows / Android", "sublabel": "Tauri v2 + 离线 PWA", "accent": "blue" },
    { "id": "iui", "label": "15 款交互组件", "sublabel": "函数绘图 + 沙箱 + 插件", "accent": "violet" },
    { "id": "llm", "label": "DeepSeek V4.1", "sublabel": "思考 + 识图 + MCP 工具", "accent": "amber" },
    { "id": "sync", "label": "多端自由同步", "sublabel": "IPv6 / Git / WebDAV / Obsidian", "accent": "emerald" }
  ],
  "edges": [
    { "from": "ui", "to": "iui", "label": "流式渲染" },
    { "from": "iui", "to": "llm", "label": "双向状态回传" },
    { "from": "ui", "to": "sync", "label": "LWW 合并" }
  ]
}
\`\`\`

\`\`\`iui:code-lab
{
  "title": "二分查找实时演练（点击运行验证断言）",
  "description": "在严格 CSP 离线沙箱中安全执行 JavaScript 并自动校验用例",
  "language": "javascript",
  "code": "function binarySearch(nums, target) {\n  let l = 0, r = nums.length - 1;\n  while (l <= r) {\n    const mid = (l + r) >> 1;\n    if (nums[mid] === target) return mid;\n    if (nums[mid] < target) l = mid + 1;\n    else r = mid - 1;\n  }\n  return -1;\n}\nconsole.log('查找 16 的下标 =', binarySearch([2, 5, 8, 12, 16, 23], 16));",
  "tests": [
    { "name": "正确找到目标元素 16", "expression": "binarySearch([2, 5, 8, 12, 16, 23], 16) === 4" },
    { "name": "找不到元素时返回 -1", "expression": "binarySearch([2, 5, 8], 99) === -1" }
  ]
}
\`\`\`

### 7. 交互函数图像绘图器（拖参数滑块 + 实时读数 + 导出 SVG）

\`\`\`iui:math-plot
{
  "title": "阻尼谐振子波形与包络线",
  "description": "拖动下方振幅、阻尼系数与频率滑块，实时观察物理曲线衰减，在画布上滑动可读取精确坐标",
  "xMin": 0,
  "xMax": 12,
  "yMin": -3,
  "yMax": 3,
  "parameters": [
    { "name": "a", "label": "初始振幅 A", "min": 0.5, "max": 2.5, "step": 0.1, "defaultValue": 2.2 },
    { "name": "d", "label": "阻尼系数 γ", "min": 0, "max": 0.7, "step": 0.05, "defaultValue": 0.22 },
    { "name": "w", "label": "角频率 ω", "min": 0.6, "max": 4, "step": 0.1, "defaultValue": 2.1 }
  ],
  "functions": [
    { "label": "位移 y = A·e^(-γx)·cos(ωx)", "expression": "a * exp(-d * x) * cos(w * x)", "color": "#2563eb" },
    { "label": "衰减包络 A·e^(-γx)", "expression": "a * exp(-d * x)", "color": "#10b981" }
  ]
}
\`\`\``;

  return {
    id,
    title: 'Intelligent UI 交互体验演示',
    createdAt: now,
    updatedAt: now,
    messages: [
      {
        id: `${id}-u1`,
        role: 'user',
        content: '演示一下 Forma 的 Intelligent UI 在个人助手和学习场景里能做什么？',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `${id}-a1`,
        role: 'assistant',
        content: assistantDemoContent,
        reasoningContent:
          '用户希望直观体验 Forma 的 Intelligent UI 能力。我将组合一个离线波形叠加交互沙箱、一个本地参数估算器、一个可持久化任务清单、一道自动记错题的随堂测验，以及一组接入 FSRS 的记忆闪卡，完整展示学习与助手闭环。',
        createdAt: now,
        updatedAt: now,
        model: 'demo-offline',
      },
    ],
  };
}
