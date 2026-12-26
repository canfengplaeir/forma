import type { UserComponentPlugin } from '../types.js';

/**
 * Curated Official Plugin Store packages (`.forma-plugin.json` compatible).
 * All interactive widgets use `window.forma.saveState()` for cross-device persistence
 * and `window.forma.ask()` for direct follow-up questions.
 */
export const PLUGIN_MARKETPLACE_TEMPLATES: Array<
  Omit<UserComponentPlugin, 'enabled' | 'createdAt' | 'updatedAt'>
> = [
  {
    id: 'tpl-cornell',
    name: '康奈尔笔记卡片（Cornell Notes）',
    version: '1.0.0',
    author: 'Forma Official',
    category: 'learning',
    widgetType: 'cornell',
    description: '经典康奈尔三栏笔记（线索提问区 + 详细笔记区 + 底部自测总结），点击线索词可一键向 AI 追问。',
    slashCommands: [
      {
        cmd: '/cornell',
        title: '康奈尔学习笔记',
        desc: '按线索/笔记/总结三栏法拆解知识',
        prefix: '请用康奈尔笔记卡片（iui:cornell）帮我系统整理以下内容：',
      },
    ],
    promptInstruction: `Emit a Cornell Note JSON inside \`\`\`iui:cornell:
{
  "title": "主题名称",
  "cues": ["核心关键词或引导问题1", "问题2"],
  "notes": ["对应详细要点1", "要点2"],
  "summary": "用两三句话提炼底层核心结论"
}`,
    sampleData: {
      title: 'Transformer 自注意力机制',
      cues: ['为什么需要 Q / K / V？', '除以 √d_k 的作用？', '多头注意力的优势？'],
      notes: [
        'Query 表示当前词想找什么信息，Key 表示每个词能提供什么特征，Value 是实际携带的内容。',
        '当维度 d_k 较大时点积方差变大，除以 √d_k 防止 Softmax 进入梯度饱和区。',
        '多个头在不同子空间并行关注语法、语义和长距离指代关系。',
      ],
      summary: 'Self-Attention 通过动态计算序列内部两两相关性，实现并行建模长距离依赖，是现代大模型的基石。',
    },
    templateHtml: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { padding: 14px; font-size: 13px; line-height: 1.65; }
  .grid { display: grid; grid-template-columns: 1fr 2fr; gap: 12px; }
  @media (max-width: 520px) { .grid { grid-template-columns: 1fr; } }
  .box { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 12px 14px; }
  .label { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); margin-bottom: 8px; }
  .cue { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 7px 9px; border-radius: 10px; background: var(--bg); border: 1px solid var(--border); margin-bottom: 6px; font-weight: 500; cursor: pointer; transition: border-color .15s; }
  .cue:hover { border-color: var(--accent); color: var(--accent); }
  .note { padding: 6px 0; border-bottom: 1px dashed var(--border); }
  .note:last-child { border-bottom: none; }
  .sum { margin-top: 12px; background: color-mix(in srgb, var(--accent) 8%, var(--surface)); border: 1px solid color-mix(in srgb, var(--accent) 26%, transparent); border-radius: 14px; padding: 12px 14px; }
  .ask { font-size: 10px; opacity: .7; flex-shrink: 0; }
</style></head><body>
  <div class="grid">
    <div class="box"><div class="label">线索与提问 · 点击追问</div><div id="cues"></div></div>
    <div class="box"><div class="label">核心笔记区</div><div id="notes"></div></div>
  </div>
  <div class="sum"><div class="label">总结提炼</div><div id="summary"></div></div>
  <script>
    const d = window.__FORMA_DATA__ || {};
    const cuesEl = document.getElementById('cues');
    (d.cues || []).forEach((q) => {
      const btn = document.createElement('div');
      btn.className = 'cue';
      btn.innerHTML = '<span>' + q + '</span><span class="ask">精讲 ↗</span>';
      btn.onclick = () => window.forma && window.forma.ask('在《' + (d.title || '康奈尔笔记') + '》中，请展开深入讲讲：' + q);
      cuesEl.appendChild(btn);
    });
    document.getElementById('notes').innerHTML = (d.notes || []).map((n, i) => '<div class="note"><strong>' + (i + 1) + '.</strong> ' + n + '</div>').join('');
    document.getElementById('summary').textContent = d.summary || '';
  </script>
</body></html>`,
  },
  {
    id: 'tpl-vocab',
    name: '词根词缀 + 语音朗读卡（Vocab Studio）',
    version: '1.0.0',
    author: 'Forma Official',
    category: 'learning',
    widgetType: 'vocab',
    description: '外语深度学习卡片：拆解词根词缀、地道例句，支持浏览器原生语音朗读（TTS）与已掌握标记持久化。',
    slashCommands: [
      {
        cmd: '/vocab',
        title: '词根词缀记忆卡',
        desc: '生成带词根拆解、例句与发音朗读的词汇卡',
        prefix: '请用词汇精讲卡（iui:vocab）为我深度拆解以下单词或短语：',
      },
    ],
    promptInstruction: `Emit a vocabulary learning JSON inside \`\`\`iui:vocab:
{
  "title": "高频核心词汇",
  "words": [
    { "word": "ubiquitous", "phonetic": "/juːˈbɪk.wɪ.təs/", "meaning": "无处不在的", "roots": "ubique(到处) + -ous(形容词)", "example": "Smartphones have become ubiquitous in daily life." }
  ]
}`,
    sampleData: {
      title: '高频学术词汇精讲',
      words: [
        {
          word: 'ubiquitous',
          phonetic: '/juːˈbɪk.wɪ.təs/',
          meaning: '无处不在的，普遍存在的',
          roots: 'ubique（到处）+ -ous（形容词后缀）',
          example: 'AI assistants are rapidly becoming ubiquitous across desktop and mobile devices.',
        },
        {
          word: 'ephemeral',
          phonetic: '/ɪˈfem.ər.əl/',
          meaning: '短暂的，转瞬即逝的',
          roots: 'epi-（在…上）+ hemera（一天）',
          example: 'Unlike ephemeral chat text, pinned widgets persist in your workspace.',
        },
      ],
    },
    templateHtml: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { padding: 12px; font-size: 13px; }
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 14px; margin-bottom: 10px; }
  .card.done { opacity: .62; border-color: #10b981; }
  .top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .word { font-size: 18px; font-weight: 700; letter-spacing: -.01em; }
  .ph { font-family: monospace; font-size: 12px; color: var(--muted); margin-left: 6px; }
  .btns { display: flex; gap: 6px; }
  button { border: 1px solid var(--border); background: var(--bg); color: var(--fg); border-radius: 9px; padding: 4px 10px; font-size: 11px; cursor: pointer; }
  button:hover { border-color: var(--accent); color: var(--accent); }
  .mean { margin-top: 6px; font-weight: 600; color: var(--accent); }
  .root { margin-top: 6px; font-size: 12px; color: var(--muted); background: var(--bg); padding: 6px 9px; border-radius: 8px; }
  .ex { margin-top: 6px; font-size: 12.5px; font-style: italic; opacity: .9; }
</style></head><body>
  <div id="list"></div>
  <script>
    const d = window.__FORMA_DATA__ || {};
    const words = Array.isArray(d.words) ? d.words : [];
    const saved = (window.__FORMA_STATE__ && window.__FORMA_STATE__.mastered) || {};
    function speak(text) {
      if (window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-US';
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      }
    }
    function render() {
      const root = document.getElementById('list');
      root.innerHTML = '';
      words.forEach((w) => {
        const isDone = !!saved[w.word];
        const el = document.createElement('div');
        el.className = 'card' + (isDone ? ' done' : '');
        el.innerHTML = '<div class="top"><div><span class="word">' + w.word + '</span><span class="ph">' + (w.phonetic || '') + '</span></div>'
          + '<div class="btns"><button data-speak>🔊 朗读</button><button data-done>' + (isDone ? '✓ 已掌握' : '标记掌握') + '</button></div></div>'
          + '<div class="mean">' + (w.meaning || '') + '</div>'
          + (w.roots ? '<div class="root">词根拆解：' + w.roots + '</div>' : '')
          + (w.example ? '<div class="ex">"' + w.example + '"</div>' : '');
        el.querySelector('[data-speak]').onclick = () => speak(w.word + '. ' + (w.example || ''));
        el.querySelector('[data-done]').onclick = () => {
          saved[w.word] = !saved[w.word];
          window.forma && window.forma.saveState({ mastered: saved });
          render();
        };
        root.appendChild(el);
      });
    }
    render();
  </script>
</body></html>`,
  },
  {
    id: 'tpl-decision',
    name: '加权决策打分矩阵（Decision Matrix）',
    version: '1.0.0',
    author: 'Forma Official',
    category: 'assistant',
    widgetType: 'decision',
    description: '选学校、选 Offer、买装备纠结时，实时拖动各维度权重滑块自动算出最优排序，状态持久化保存。',
    slashCommands: [
      {
        cmd: '/decide',
        title: '加权决策矩阵',
        desc: '拖动权重实时计算各候选方案综合得分',
        prefix: '请用加权决策矩阵（iui:decision）帮我理性评估以下选择：',
      },
    ],
    promptInstruction: `Emit a weighted decision matrix JSON inside \`\`\`iui:decision:
{
  "title": "购机 / 方案决策矩阵",
  "criteria": [
    { "id": "c1", "name": "性价比", "weight": 8 },
    { "id": "c2", "name": "续航体验", "weight": 6 }
  ],
  "options": [
    { "name": "方案 A", "scores": { "c1": 9, "c2": 7 } },
    { "name": "方案 B", "scores": { "c1": 7, "c2": 9 } }
  ]
}`,
    sampleData: {
      title: '个人跨端同步方案决策',
      criteria: [
        { id: 'c1', name: '隐私自主可控', weight: 9 },
        { id: 'c2', name: '配置上手难度', weight: 6 },
        { id: 'c3', name: '外网连通速度', weight: 8 },
      ],
      options: [
        { name: '家用电脑 IPv6', scores: { c1: 10, c2: 7, c3: 9 } },
        { name: '云服务器 Docker', scores: { c1: 9, c2: 8, c3: 10 } },
        { name: 'GitHub 私有仓库', scores: { c1: 8, c2: 9, c3: 7 } },
      ],
    },
    templateHtml: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { padding: 12px; font-size: 13px; }
  .weights { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin-bottom: 14px; }
  .w { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 9px 11px; }
  .w label { display: flex; justify-content: space-between; font-size: 11.5px; color: var(--muted); margin-bottom: 5px; }
  .w span { font-family: monospace; font-weight: 700; color: var(--accent); }
  input[type=range] { width: 100%; accent-color: var(--accent); }
  .row { display: flex; align-items: center; gap: 10px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; margin-bottom: 8px; }
  .row.best { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, var(--surface)); }
  .rank { width: 22px; height: 22px; border-radius: 7px; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 11px; background: var(--bg); }
  .bar-wrap { flex: 1; }
  .bar { height: 6px; border-radius: 99px; background: var(--border); overflow: hidden; margin-top: 5px; }
  .fill { height: 100%; background: var(--accent); border-radius: 99px; transition: width .2s; }
  .score { font-family: monospace; font-size: 16px; font-weight: 700; color: var(--accent); }
</style></head><body>
  <div id="weights" class="weights"></div>
  <div id="results"></div>
  <script>
    const d = window.__FORMA_DATA__ || {};
    const criteria = Array.isArray(d.criteria) ? d.criteria : [];
    const options = Array.isArray(d.options) ? d.options : [];
    const weights = Object.assign({}, ...criteria.map(c => ({ [c.id]: c.weight ?? 5 })), (window.__FORMA_STATE__ && window.__FORMA_STATE__.weights) || {});
    function drawResults() {
      const totalW = criteria.reduce((s, c) => s + Number(weights[c.id] || 0), 0) || 1;
      const ranked = options.map((opt) => {
        const score = criteria.reduce((s, c) => s + (Number(opt.scores?.[c.id] || 0) * Number(weights[c.id] || 0)), 0) / totalW;
        return { name: opt.name, score };
      }).sort((a, b) => b.score - a.score);
      const maxS = Math.max(10, ...ranked.map(r => r.score));
      document.getElementById('results').innerHTML = ranked.map((r, i) =>
        '<div class="row' + (i === 0 ? ' best' : '') + '"><div class="rank">' + (i + 1) + '</div><div class="bar-wrap"><div style="font-weight:600">' + r.name + (i === 0 ? ' · 最优推荐' : '') + '</div><div class="bar"><div class="fill" style="width:' + Math.min(100, (r.score / maxS) * 100) + '%"></div></div></div><div class="score">' + r.score.toFixed(2) + '</div></div>'
      ).join('');
    }
    const wEl = document.getElementById('weights');
    criteria.forEach((c) => {
      const box = document.createElement('div');
      box.className = 'w';
      box.innerHTML = '<label>' + c.name + ' <span id="wv-' + c.id + '">' + weights[c.id] + '</span></label><input type="range" min="1" max="10" step="1" value="' + weights[c.id] + '">';
      box.querySelector('input').oninput = (e) => {
        weights[c.id] = Number(e.target.value);
        document.getElementById('wv-' + c.id).textContent = weights[c.id];
        window.forma && window.forma.saveState({ weights });
        drawResults();
      };
      wEl.appendChild(box);
    });
    drawResults();
  </script>
</body></html>`,
  },
  {
    id: 'tpl-kanban',
    name: '看板任务板（Kanban）',
    version: '1.1.0',
    author: 'Forma Official',
    category: 'assistant',
    widgetType: 'kanban',
    description: '三列任务看板（待办 / 进行中 / 已完成），点击任务卡片向右流转状态并持久化跨端同步。',
    slashCommands: [
      {
        cmd: '/kanban',
        title: '三列任务看板',
        desc: '生成可点击流转状态的项目/学习看板',
        prefix: '请用任务看板（iui:kanban）帮我拆解以下项目或学习任务：',
      },
    ],
    promptInstruction: `Emit a Kanban board JSON inside \`\`\`iui:kanban:
{
  "title": "项目推进看板",
  "columns": [
    { "id": "todo", "name": "待办", "cards": [{ "id": "k1", "text": "调研需求", "tag": "P0" }] },
    { "id": "doing", "name": "进行中", "cards": [{ "id": "k2", "text": "编写原型", "tag": "开发" }] },
    { "id": "done", "name": "已完成", "cards": [] }
  ]
}`,
    sampleData: {
      title: '示例学习推进看板',
      columns: [
        {
          id: 'todo',
          name: '待办',
          cards: [
            { id: '1', text: '复习动态规划状态转移', tag: '算法' },
            { id: '2', text: '整理英语错题闪卡', tag: '记忆' },
          ],
        },
        {
          id: 'doing',
          name: '进行中',
          cards: [{ id: '3', text: '搭建 Forma 跨端同步', tag: '实战' }],
        },
        { id: 'done', name: '已完成', cards: [] },
      ],
    },
    templateHtml: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { padding: 12px; font-size: 13px; }
  .board { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
  .col { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 10px; }
  .col-h { display: flex; justify-content: space-between; font-weight: 600; font-size: 12px; margin-bottom: 8px; color: var(--muted); }
  .card { background: var(--bg); border: 1px solid var(--border); border-radius: 10px; padding: 8px 10px; margin-bottom: 6px; cursor: pointer; transition: transform .12s, border-color .15s; }
  .card:hover { transform: translateY(-1px); border-color: var(--accent); }
  .tag { display: inline-block; margin-top: 4px; font-size: 10px; padding: 1px 6px; border-radius: 99px; background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent); }
  .hint { margin-top: 8px; font-size: 11px; color: var(--muted); text-align: right; }
</style></head><body>
  <div id="app" class="board"></div>
  <div class="hint">轻触任务卡片流转至下一列（状态自动持久化）</div>
  <script>
    const raw = window.__FORMA_DATA__ || {};
    const savedCols = window.__FORMA_STATE__ && Array.isArray(window.__FORMA_STATE__.columns) ? window.__FORMA_STATE__.columns : null;
    const cols = JSON.parse(JSON.stringify(savedCols || (Array.isArray(raw.columns) ? raw.columns : [])));
    const app = document.getElementById('app');
    function render() {
      app.innerHTML = '';
      cols.forEach((col, cIdx) => {
        const el = document.createElement('div');
        el.className = 'col';
        const cards = Array.isArray(col.cards) ? col.cards : [];
        el.innerHTML = '<div class="col-h"><span>' + (col.name || '列') + '</span><span>' + cards.length + '</span></div>';
        cards.forEach((card, idx) => {
          const c = document.createElement('div');
          c.className = 'card';
          c.innerHTML = '<div>' + (card.text || '') + '</div>' + (card.tag ? '<span class="tag">' + card.tag + '</span>' : '');
          c.onclick = () => {
            const moved = cards.splice(idx, 1)[0];
            const nextCol = cols[(cIdx + 1) % cols.length];
            nextCol.cards = Array.isArray(nextCol.cards) ? nextCol.cards : [];
            nextCol.cards.push(moved);
            window.forma && window.forma.saveState({ columns: cols });
            render();
          };
          el.appendChild(c);
        });
        app.appendChild(el);
      });
    }
    render();
  </script>
</body></html>`,
  },
  {
    id: 'tpl-countdown',
    name: '考试 / DDL 倒数日卡片',
    version: '1.1.0',
    author: 'Forma Official',
    category: 'assistant',
    widgetType: 'countdown',
    description: '考试、论文或项目截止倒数日卡片，钉选到工作台每天查看剩余天数。',
    slashCommands: [
      {
        cmd: '/ddl',
        title: '考试/DDL 倒数日',
        desc: '生成关键日期倒计时卡片并可钉选工作台',
        prefix: '请用倒数日卡片（iui:countdown）帮我记录以下重要日期：',
      },
    ],
    promptInstruction: `Emit a countdown JSON inside \`\`\`iui:countdown:
{
  "title": "关键目标倒计时",
  "events": [
    { "name": "考研初试", "targetDate": "2027-12-20", "note": "稳扎稳打" }
  ]
}`,
    sampleData: {
      title: '重要目标倒计时',
      events: [
        { name: '阶段冲刺目标', targetDate: '2027-06-15', note: '每日坚持 1 番茄钟' },
        { name: '年度里程碑', targetDate: '2027-12-20', note: '复盘输出总结' },
      ],
    },
    templateHtml: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { padding: 12px; font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; }
  .item { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 14px; }
  .name { font-weight: 600; font-size: 14px; }
  .date { font-size: 11px; color: var(--muted); margin-top: 2px; font-family: monospace; }
  .days { font-size: 28px; font-weight: 700; color: var(--accent); margin-top: 8px; font-family: monospace; }
  .unit { font-size: 12px; color: var(--muted); font-weight: 500; margin-left: 4px; }
  .note { margin-top: 6px; font-size: 11.5px; color: var(--muted); }
</style></head><body>
  <div id="grid" class="grid"></div>
  <script>
    const raw = window.__FORMA_DATA__ || {};
    const events = Array.isArray(raw.events) ? raw.events : [];
    const grid = document.getElementById('grid');
    const now = Date.now();
    grid.innerHTML = events.map((ev) => {
      const target = Date.parse(ev.targetDate || '') || now;
      const days = Math.ceil((target - now) / 86400000);
      const label = Math.abs(days);
      const suffix = days >= 0 ? '天后' : '天前';
      return '<div class="item"><div class="name">' + (ev.name || '目标') + '</div>'
        + '<div class="date">' + (ev.targetDate || '') + '</div>'
        + '<div class="days">' + label + '<span class="unit">' + suffix + '</span></div>'
        + (ev.note ? '<div class="note">' + ev.note + '</div>' : '') + '</div>';
    }).join('');
  </script>
</body></html>`,
  },
];

/**
 * Validates and normalizes an imported `.forma-plugin.json` package.
 */
export function parseFormaPluginJson(
  rawJson: string,
): Omit<UserComponentPlugin, 'enabled' | 'createdAt' | 'updatedAt'> {
  const parsed = JSON.parse(rawJson) as Partial<UserComponentPlugin>;
  const widgetType = String(parsed.widgetType ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  if (!widgetType) {
    throw new Error('插件 JSON 缺少有效的 widgetType（仅允许小写字母、数字、-_）');
  }
  if (!parsed.name?.trim()) {
    throw new Error('插件 JSON 缺少插件名称 name');
  }
  if (!parsed.templateHtml?.trim()) {
    throw new Error('插件 JSON 缺少渲染模板 templateHtml');
  }

  return {
    id: parsed.id?.trim() || `plugin-${widgetType}-${Date.now().toString(36)}`,
    name: parsed.name.trim(),
    version: parsed.version?.trim() || '1.0.0',
    author: parsed.author?.trim() || 'Community',
    category: parsed.category || 'custom',
    widgetType,
    description: parsed.description?.trim() || '社区自定义组件插件',
    promptInstruction:
      parsed.promptInstruction?.trim() ||
      `Emit valid JSON for ${parsed.name.trim()} inside \`\`\`iui:${widgetType}`,
    templateHtml: parsed.templateHtml,
    sampleData: parsed.sampleData,
    slashCommands: Array.isArray(parsed.slashCommands) ? parsed.slashCommands : undefined,
    tools: Array.isArray(parsed.tools) ? parsed.tools : undefined,
  };
}
