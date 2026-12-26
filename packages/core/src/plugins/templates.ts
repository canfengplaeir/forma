import type { NormalizedPluginPackage } from './manifest.js';

/**
 * Curated Official Plugin Store packages (`.forma-plugin.json`, Manifest v2).
 * Demonstrates all 6 extension points: stateful sandbox UI (`window.forma.saveState`),
 * async host RPC (`window.forma.addFlashcards` / `ask` / `notify`), typed settings
 * (`settingsSchema`), `/` slash commands, `Ctrl+K` palette commands, and declarative HTTP tools.
 */
export const PLUGIN_MARKETPLACE_TEMPLATES: NormalizedPluginPackage[] = [
  {
    id: 'tpl-cornell',
    manifestVersion: 2,
    name: '康奈尔笔记卡片（Cornell Notes）',
    version: '2.0.0',
    author: 'Forma Official',
    license: 'MIT',
    category: 'learning',
    tags: ['笔记', '费曼学习', 'FSRS'],
    widgetType: 'cornell',
    description:
      '经典康奈尔三栏笔记（线索提问区 + 详细笔记区 + 底部自测总结），支持点击线索向 AI 追问及一键沉淀为 FSRS 记忆闪卡。',
    permissions: ['ui:widget', 'ai:ask', 'workspace:write', 'notifications'],
    slashCommands: [
      {
        cmd: '/cornell',
        title: '康奈尔学习笔记',
        desc: '按线索/笔记/总结三栏法拆解知识，并支持一键转闪卡',
        prefix: '请用康奈尔笔记卡片（iui:cornell）帮我系统整理以下内容：',
      },
    ],
    paletteCommands: [
      {
        id: 'cornell-quick',
        label: '新建康奈尔结构化学习笔记',
        hint: '/cornell',
        prompt: '请帮我用康奈尔笔记卡片（iui:cornell）整理我接下来要学习的主题，请先问我想学什么。',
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
      summary:
        'Self-Attention 通过动态计算序列内部两两相关性，实现并行建模长距离依赖，是现代大模型的基石。',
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
  .bar { margin-top: 10px; display: flex; justify-content: flex-end; gap: 8px; }
  button { border: 1px solid var(--border); background: var(--surface); color: var(--fg); border-radius: 10px; padding: 6px 12px; font-size: 11.5px; font-weight: 600; cursor: pointer; }
  button:hover { border-color: var(--accent); color: var(--accent); }
  .ask { font-size: 10px; opacity: .7; flex-shrink: 0; }
</style></head><body>
  <div class="grid">
    <div class="box"><div class="label">线索与提问 · 点击追问</div><div id="cues"></div></div>
    <div class="box"><div class="label">核心笔记区</div><div id="notes"></div></div>
  </div>
  <div class="sum"><div class="label">总结提炼</div><div id="summary"></div></div>
  <div class="bar"><button id="to-fc">✨ 一键沉淀为 FSRS 记忆闪卡</button></div>
  <script>
    const d = window.__FORMA_DATA__ || {};
    const cues = Array.isArray(d.cues) ? d.cues : [];
    const notes = Array.isArray(d.notes) ? d.notes : [];
    const cuesEl = document.getElementById('cues');
    cues.forEach((q) => {
      const btn = document.createElement('div');
      btn.className = 'cue';
      btn.innerHTML = '<span>' + q + '</span><span class="ask">精讲 ↗</span>';
      btn.onclick = () => window.forma && window.forma.ask('在《' + (d.title || '康奈尔笔记') + '》中，请展开深入讲讲：' + q);
      cuesEl.appendChild(btn);
    });
    document.getElementById('notes').innerHTML = notes.map((n, i) => '<div class="note"><strong>' + (i + 1) + '.</strong> ' + n + '</div>').join('');
    document.getElementById('summary').textContent = d.summary || '';
    document.getElementById('to-fc').onclick = async () => {
      const cards = cues.map((q, i) => ({ front: q, back: notes[i] || d.summary || '' })).filter(c => c.front && c.back);
      if (!cards.length || !window.forma?.addFlashcards) return;
      const res = await window.forma.addFlashcards(d.title || '康奈尔笔记', cards);
      if (res?.ok) {
        document.getElementById('to-fc').textContent = '✓ 已入库 ' + (res.added || cards.length) + ' 张闪卡';
      }
    };
  </script>
</body></html>`,
  },
  {
    id: 'tpl-vocab',
    manifestVersion: 2,
    name: '词根词缀 + 语音朗读卡（Vocab Studio）',
    version: '2.0.0',
    author: 'Forma Official',
    license: 'MIT',
    category: 'learning',
    tags: ['英语', 'TTS朗读', 'FSRS'],
    widgetType: 'vocab',
    description:
      '外语深度学习卡片：拆解词根词缀与例句，支持美式/英式朗读切换、掌握状态跨端同步以及一键加入 FSRS 词汇复习卡组。',
    permissions: ['ui:widget', 'workspace:write', 'notifications'],
    settingsSchema: [
      {
        key: 'accent',
        label: '默认朗读口音',
        type: 'select',
        defaultValue: 'en-US',
        options: [
          { label: '美式英语 (en-US)', value: 'en-US' },
          { label: '英式英语 (en-GB)', value: 'en-GB' },
        ],
      },
      {
        key: 'defaultDeck',
        label: '默认入库卡组名',
        type: 'string',
        defaultValue: '核心词汇库',
        placeholder: '如：英语六级 / 考研词汇',
      },
    ],
    slashCommands: [
      {
        cmd: '/vocab',
        title: '词根词缀记忆卡',
        desc: '生成带词根拆解、例句、发音朗读与一键入库的词汇卡',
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
  .card.done { opacity: .66; border-color: #10b981; }
  .top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .word { font-size: 18px; font-weight: 700; letter-spacing: -.01em; }
  .ph { font-family: monospace; font-size: 12px; color: var(--muted); margin-left: 6px; }
  .btns { display: flex; gap: 6px; flex-wrap: wrap; }
  button { border: 1px solid var(--border); background: var(--bg); color: var(--fg); border-radius: 9px; padding: 4px 10px; font-size: 11px; cursor: pointer; }
  button:hover { border-color: var(--accent); color: var(--accent); }
  .mean { margin-top: 6px; font-weight: 600; color: var(--accent); }
  .root { margin-top: 6px; font-size: 12px; color: var(--muted); background: var(--bg); padding: 6px 9px; border-radius: 8px; }
  .ex { margin-top: 6px; font-size: 12.5px; font-style: italic; opacity: .9; }
</style></head><body>
  <div id="list"></div>
  <script>
    const d = window.__FORMA_DATA__ || {};
    const cfg = (window.forma && window.forma.getSettings()) || {};
    const words = Array.isArray(d.words) ? d.words : [];
    const saved = (window.__FORMA_STATE__ && window.__FORMA_STATE__.mastered) || {};
    function speak(text) {
      if (window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = cfg.accent || 'en-US';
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
          + '<div class="btns"><button data-speak>🔊 朗读</button><button data-fc>+ 闪卡</button><button data-done>' + (isDone ? '✓ 已掌握' : '标记掌握') + '</button></div></div>'
          + '<div class="mean">' + (w.meaning || '') + '</div>'
          + (w.roots ? '<div class="root">词根拆解：' + w.roots + '</div>' : '')
          + (w.example ? '<div class="ex">"' + w.example + '"</div>' : '');
        el.querySelector('[data-speak]').onclick = () => speak(w.word + '. ' + (w.example || ''));
        el.querySelector('[data-fc]').onclick = async (ev) => {
          if (!window.forma?.addFlashcards) return;
          const deck = String(cfg.defaultDeck || d.title || '核心词汇库');
          const res = await window.forma.addFlashcards(deck, [{
            front: w.word + (w.phonetic ? ' ' + w.phonetic : ''),
            back: (w.meaning || '') + (w.roots ? '\\n词根：' + w.roots : '') + (w.example ? '\\n例句：' + w.example : ''),
            hint: w.roots || undefined
          }]);
          if (res?.ok) ev.target.textContent = '✓ 已入库';
        };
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
    id: 'tpl-dict',
    manifestVersion: 2,
    name: '权威英语词典（联网工具 + 卡片）',
    version: '2.0.0',
    author: 'Forma Official',
    license: 'MIT',
    category: 'tool',
    tags: ['Agent工具', '免费API', '英语'],
    widgetType: 'dict',
    description:
      '全栈混合插件示例：内置免 Key 英语词典查询工具（lookup_english_dict），AI 自动查实时权威音标与释义并用精美卡片展示。',
    permissions: ['ui:widget', 'network:fetch', 'workspace:write', 'notifications'],
    slashCommands: [
      {
        cmd: '/dict',
        title: '权威词典实时查询',
        desc: '先联网查询权威英英释义与音标，再生成词典卡',
        prefix: '请先调用 lookup_english_dict 工具查询以下单词的实时权威释义，再用词典卡片（iui:dict）配中文精解展示：',
      },
    ],
    tools: [
      {
        name: 'lookup_english_dict',
        description:
          'Fetch live English phonetic transcription, definitions, synonyms, and example sentences from Free Dictionary API.',
        endpointUrl: 'https://api.dictionaryapi.dev/api/v2/entries/en/{{word}}',
        method: 'GET',
        responsePath: '0',
        allowedDomains: ['api.dictionaryapi.dev'],
        parametersSchema: {
          type: 'object',
          properties: {
            word: { type: 'string', description: 'English word to look up (e.g. serendipity).' },
          },
          required: ['word'],
        },
      },
    ],
    promptInstruction: `Emit a Dictionary Card JSON inside \`\`\`iui:dict:
{
  "title": "词典精查",
  "word": "serendipity",
  "phonetic": "/ˌsɛr.ənˈdɪp.ɪ.ti/",
  "zhMeaning": "意外发现珍奇事物的运气；机缘巧合",
  "meanings": [
    { "pos": "noun", "definition": "The occurrence of finding valuable things not sought for.", "example": "Finding Forma was pure serendipity." }
  ]
}`,
    sampleData: {
      title: '权威词典卡片',
      word: 'serendipity',
      phonetic: '/ˌsɛr.ənˈdɪp.ɪ.ti/',
      zhMeaning: '意外发现珍宝的运气；机缘巧合',
      meanings: [
        {
          pos: 'noun',
          definition: 'The occurrence and development of events by chance in a happy or beneficial way.',
          example: 'A fortunate stroke of serendipity brought the two researchers together.',
        },
      ],
    },
    templateHtml: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { padding: 14px; font-size: 13px; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .w { font-size: 22px; font-weight: 800; letter-spacing: -.02em; }
  .ph { font-family: monospace; color: var(--muted); font-size: 12.5px; margin-left: 8px; }
  .zh { margin-top: 6px; font-size: 14px; font-weight: 600; color: var(--accent); }
  .m { margin-top: 10px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; }
  .pos { display: inline-block; font-family: monospace; font-size: 10.5px; font-weight: 700; padding: 1px 7px; border-radius: 99px; background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent); margin-bottom: 5px; }
  .ex { margin-top: 5px; font-size: 12px; color: var(--muted); font-style: italic; }
  button { border: 1px solid var(--border); background: var(--surface); color: var(--fg); border-radius: 9px; padding: 5px 10px; font-size: 11px; cursor: pointer; font-weight: 600; }
  button:hover { border-color: var(--accent); color: var(--accent); }
</style></head><body>
  <div class="head">
    <div><span class="w" id="w"></span><span class="ph" id="ph"></span></div>
    <div style="display:flex;gap:6px"><button id="speak">🔊 朗读</button><button id="add">+ 加入 FSRS 闪卡</button></div>
  </div>
  <div class="zh" id="zh"></div>
  <div id="meanings"></div>
  <script>
    const d = window.__FORMA_DATA__ || {};
    document.getElementById('w').textContent = d.word || '';
    document.getElementById('ph').textContent = d.phonetic || '';
    document.getElementById('zh').textContent = d.zhMeaning || '';
    document.getElementById('meanings').innerHTML = (d.meanings || []).map((m) =>
      '<div class="m"><span class="pos">' + (m.pos || 'def') + '</span><div>' + (m.definition || '') + '</div>'
      + (m.example ? '<div class="ex">"' + m.example + '"</div>' : '') + '</div>'
    ).join('');
    document.getElementById('speak').onclick = () => {
      if (window.speechSynthesis && d.word) {
        const u = new SpeechSynthesisUtterance(d.word);
        u.lang = 'en-US';
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      }
    };
    document.getElementById('add').onclick = async (ev) => {
      if (!window.forma?.addFlashcards || !d.word) return;
      const firstDef = (d.meanings && d.meanings[0] && d.meanings[0].definition) || '';
      const res = await window.forma.addFlashcards('词典生词本', [{
        front: d.word + (d.phonetic ? ' ' + d.phonetic : ''),
        back: (d.zhMeaning || '') + (firstDef ? '\\n' + firstDef : '')
      }]);
      if (res?.ok) ev.target.textContent = '✓ 已入库';
    };
  </script>
</body></html>`,
  },
  {
    id: 'tpl-wiki',
    manifestVersion: 2,
    name: '维基百科知识检索（Headless 工具插件）',
    version: '2.0.0',
    author: 'Forma Official',
    license: 'MIT',
    category: 'tool',
    tags: ['Agent工具', '免UI工具', '百科'],
    widgetType: '',
    description:
      '无界面纯 Agent 工具插件示例：为 AI 注入实时维基百科词条摘要检索能力，支持在插件设置中切换中文/英文维基。',
    permissions: ['network:fetch'],
    settingsSchema: [
      {
        key: 'lang',
        label: '维基百科语言站点',
        type: 'select',
        defaultValue: 'zh',
        options: [
          { label: '中文维基 (zh.wikipedia.org)', value: 'zh' },
          { label: '英文维基 (en.wikipedia.org)', value: 'en' },
        ],
      },
    ],
    slashCommands: [
      {
        cmd: '/wiki',
        title: '维基百科实查',
        desc: '调用维基百科摘要 API 核验词条并结构化讲解',
        prefix: '请先调用 search_wikipedia 工具检索以下词条的背景事实，再为我清晰总结：',
      },
    ],
    paletteCommands: [
      {
        id: 'wiki-lookup',
        label: '用维基百科工具核查概念',
        hint: 'Plugin Tool',
        prompt: '请先调用 search_wikipedia 帮我核查并科普「量子退相干」的核心概念。',
      },
    ],
    systemPromptSnippet:
      'When the user asks to verify historical facts, encyclopedic definitions, or invokes /wiki, call the `search_wikipedia` tool first to ground your answer.',
    tools: [
      {
        name: 'search_wikipedia',
        description:
          'Fetch the concise Wikipedia summary extract and URL for a topic title using the Wikipedia REST API.',
        endpointUrl: 'https://{{settings.lang}}.wikipedia.org/api/rest_v1/page/summary/{{query}}',
        method: 'GET',
        allowedDomains: ['wikipedia.org'],
        parametersSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Exact encyclopedia topic title (e.g. Transformer or 量子力学).',
            },
          },
          required: ['query'],
        },
      },
    ],
    promptInstruction: '',
    templateHtml: '',
  },
  {
    id: 'tpl-algo-trace',
    manifestVersion: 2,
    name: '算法单步追踪与复杂度卡（Algo Trace）',
    version: '2.0.0',
    author: 'Forma Official',
    license: 'MIT',
    category: 'learning',
    tags: ['算法', '刷题', '可视化'],
    widgetType: 'algo-trace',
    description:
      '算法与数据结构单步播放器：拖滑块或点下一步观察数组/指针/窗口状态演化，展示时间空间复杂度并支持单步追问。',
    permissions: ['ui:widget', 'ai:ask'],
    slashCommands: [
      {
        cmd: '/algo',
        title: '算法单步可视化追踪',
        desc: '逐步演示指针、滑动窗口、DP 状态演化',
        prefix: '请用算法单步追踪卡（iui:algo-trace）逐步演示以下算法的执行过程：',
      },
    ],
    promptInstruction: `Emit an Algorithm Step Trace JSON inside \`\`\`iui:algo-trace:
{
  "title": "二分查找单步演示",
  "timeComplexity": "O(log n)",
  "spaceComplexity": "O(1)",
  "steps": [
    { "note": "初始化左右边界 l=0, r=5, mid=2", "array": [2, 5, 8, 12, 16, 23], "highlights": [0, 2, 5], "vars": { "l": 0, "mid": 2, "r": 5, "target": 16 } }
  ]
}`,
    sampleData: {
      title: '二分查找（Target = 16）',
      timeComplexity: 'O(log n)',
      spaceComplexity: 'O(1)',
      steps: [
        {
          note: '初始化边界 l=0, r=5，计算中点 mid=2，nums[2]=8 < 16，向右半区收缩。',
          array: [2, 5, 8, 12, 16, 23],
          highlights: [2],
          vars: { l: 0, mid: 2, r: 5 },
        },
        {
          note: '更新 l=3, r=5，中点 mid=4，nums[4]=16 恰好命中目标！',
          array: [2, 5, 8, 12, 16, 23],
          highlights: [4],
          vars: { l: 3, mid: 4, r: 5 },
        },
      ],
    },
    templateHtml: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { padding: 14px; font-size: 13px; }
  .meta { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
  .chip { font-family: monospace; font-size: 11px; padding: 3px 9px; border-radius: 99px; background: var(--surface); border: 1px solid var(--border); color: var(--muted); }
  .cells { display: flex; gap: 8px; flex-wrap: wrap; margin: 12px 0; }
  .cell { min-width: 44px; padding: 8px 10px; text-align: center; border-radius: 11px; border: 1px solid var(--border); background: var(--surface); font-family: monospace; font-weight: 700; transition: all .18s; }
  .cell.hi { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, var(--surface)); color: var(--accent); transform: translateY(-2px); }
  .idx { font-size: 9.5px; color: var(--muted); font-weight: 500; margin-top: 2px; }
  .vars { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
  .v { font-family: monospace; font-size: 11.5px; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 3px 8px; }
  .note { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; line-height: 1.6; }
  .ctrl { margin-top: 12px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  button { border: 1px solid var(--border); background: var(--surface); color: var(--fg); border-radius: 9px; padding: 5px 11px; font-size: 11.5px; cursor: pointer; font-weight: 600; }
  button:hover { border-color: var(--accent); color: var(--accent); }
  input[type=range] { flex: 1; min-width: 100px; accent-color: var(--accent); }
</style></head><body>
  <div class="meta" id="meta"></div>
  <div class="cells" id="cells"></div>
  <div class="vars" id="vars"></div>
  <div class="note" id="note"></div>
  <div class="ctrl">
    <button id="prev">← 上一步</button>
    <input id="slider" type="range" min="0" value="0" />
    <button id="next">下一步 →</button>
    <button id="ask">追问此步 ↗</button>
  </div>
  <script>
    const d = window.__FORMA_DATA__ || {};
    const steps = Array.isArray(d.steps) ? d.steps : [];
    let idx = Math.min(steps.length - 1, Math.max(0, Number(window.__FORMA_STATE__?.step || 0)));
    document.getElementById('meta').innerHTML =
      (d.timeComplexity ? '<span class="chip">时间 ' + d.timeComplexity + '</span>' : '') +
      (d.spaceComplexity ? '<span class="chip">空间 ' + d.spaceComplexity + '</span>' : '') +
      '<span class="chip" id="stepTag"></span>';
    const slider = document.getElementById('slider');
    slider.max = Math.max(0, steps.length - 1);
    function render() {
      const s = steps[idx] || {};
      slider.value = idx;
      document.getElementById('stepTag').textContent = '步骤 ' + (idx + 1) + ' / ' + Math.max(1, steps.length);
      const hi = new Set(Array.isArray(s.highlights) ? s.highlights : []);
      document.getElementById('cells').innerHTML = (Array.isArray(s.array) ? s.array : []).map((val, i) =>
        '<div class="cell' + (hi.has(i) ? ' hi' : '') + '"><div>' + val + '</div><div class="idx">[' + i + ']</div></div>'
      ).join('');
      const vars = s.vars && typeof s.vars === 'object' ? Object.entries(s.vars) : [];
      document.getElementById('vars').innerHTML = vars.map(([k, v]) => '<span class="v">' + k + ' = <strong>' + v + '</strong></span>').join('');
      document.getElementById('note').textContent = s.note || '';
      window.forma && window.forma.saveState({ step: idx });
    }
    document.getElementById('prev').onclick = () => { if (idx > 0) { idx--; render(); } };
    document.getElementById('next').onclick = () => { if (idx < steps.length - 1) { idx++; render(); } };
    slider.oninput = (e) => { idx = Number(e.target.value); render(); };
    document.getElementById('ask').onclick = () => {
      const s = steps[idx] || {};
      window.forma && window.forma.ask('在《' + (d.title || '算法演示') + '》第 ' + (idx + 1) + ' 步（' + (s.note || '') + '），请详细讲讲为什么这里要这样更新状态？');
    };
    render();
  </script>
</body></html>`,
  },
  {
    id: 'tpl-decision',
    manifestVersion: 2,
    name: '加权决策打分矩阵（Decision Matrix）',
    version: '2.0.0',
    author: 'Forma Official',
    license: 'MIT',
    category: 'assistant',
    tags: ['决策', '滑块计算'],
    widgetType: 'decision',
    description:
      '选学校、选 Offer、买装备纠结时，实时拖动各维度权重滑块自动算出最优排序，状态跨端持久化保存。',
    permissions: ['ui:widget'],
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
    manifestVersion: 2,
    name: '看板任务板（Kanban）',
    version: '2.0.0',
    author: 'Forma Official',
    license: 'MIT',
    category: 'assistant',
    tags: ['看板', '项目规划'],
    widgetType: 'kanban',
    description:
      '三列任务看板（待办 / 进行中 / 已完成），点击卡片流转状态并支持直接在看板中追加新任务，自动跨端同步。',
    permissions: ['ui:widget'],
    slashCommands: [
      {
        cmd: '/kanban',
        title: '三列任务看板',
        desc: '生成可点击流转状态与内联新增的项目/学习看板',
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
  .add-form { display: flex; gap: 6px; margin-top: 10px; }
  .add-form input { flex: 1; background: var(--surface); color: var(--fg); border: 1px dashed var(--border); border-radius: 9px; padding: 6px 10px; font-size: 12px; outline: none; }
  .add-form button { border: none; background: var(--accent); color: #fff; border-radius: 9px; padding: 6px 12px; font-size: 11.5px; font-weight: 600; cursor: pointer; }
  .hint { margin-top: 6px; font-size: 11px; color: var(--muted); text-align: right; }
</style></head><body>
  <div id="app" class="board"></div>
  <form id="addForm" class="add-form"><input id="newText" placeholder="追加新待办卡片..." /><button type="submit">+ 添加</button></form>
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
    document.getElementById('addForm').onsubmit = (e) => {
      e.preventDefault();
      const input = document.getElementById('newText');
      const val = input.value.trim();
      if (!val || !cols[0]) return;
      cols[0].cards = Array.isArray(cols[0].cards) ? cols[0].cards : [];
      cols[0].cards.push({ id: 'u-' + Date.now(), text: val, tag: '新增' });
      input.value = '';
      window.forma && window.forma.saveState({ columns: cols });
      render();
    };
    render();
  </script>
</body></html>`,
  },
  {
    id: 'tpl-countdown',
    manifestVersion: 2,
    name: '考试 / DDL 倒数日卡片',
    version: '2.0.0',
    author: 'Forma Official',
    license: 'MIT',
    category: 'assistant',
    tags: ['倒计时', '工作台'],
    widgetType: 'countdown',
    description: '考试、论文或项目截止倒数日卡片，钉选到工作台每天查看剩余天数。',
    permissions: ['ui:widget'],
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
  {
    id: 'tpl-cloze',
    manifestVersion: 2,
    name: '互动完形填空特训（Cloze Drill）',
    version: '2.0.0',
    author: 'Forma Official',
    license: 'MIT',
    category: 'learning',
    tags: ['主动回忆', '背诵', 'FSRS'],
    widgetType: 'cloze',
    description:
      '主动回忆挖空特训卡片：支持输入填空即时判分、点击偷看提示，并可将错漏考点一键转存为 FSRS 记忆闪卡。',
    permissions: ['ui:widget', 'ai:ask', 'workspace:write', 'notifications'],
    slashCommands: [
      {
        cmd: '/cloze',
        title: '主动回忆挖空特训',
        desc: '把核心概念或段落挖空成互动填空题，检验真实掌握度',
        prefix: '请用互动完形填空卡片（iui:cloze）把以下核心知识点做成主动回忆特训：',
      },
    ],
    promptInstruction: `Emit a Cloze Drill JSON inside \`\`\`iui:cloze using \`{{answer}}\` markers inside each sentence:
{
  "title": "TCP 拥塞控制挖空特训",
  "deck": "计算机网络",
  "items": [
    { "id": "cl1", "sentence": "慢开始阶段拥塞窗口 cwnd 每经过一个 RTT 会呈 {{指数}} 增长，达到 {{ssthresh}} 后转为拥塞避免。", "hint": "前期翻倍，阈值英文缩写" }
  ]
}`,
    sampleData: {
      title: '计算机网络主动回忆挖空特训',
      deck: '计算机网络',
      items: [
        {
          id: 'cl1',
          sentence: 'TCP 慢开始阶段拥塞窗口 cwnd 每经过一个 RTT 呈 {{指数}} 增长，达到 {{ssthresh}} 后进入拥塞避免。',
          hint: '前期翻倍；慢开始门限英文缩写',
        },
        {
          id: 'cl2',
          sentence: 'HTTPS 在 HTTP 与 TCP 之间加入了 {{TLS}} 协议层，通过 {{非对称加密}} 协商对称会话密钥。',
          hint: '传输层安全协议；公钥/私钥体制',
        },
      ],
    },
    templateHtml: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { padding: 14px; font-size: 13.5px; line-height: 1.9; }
  .item { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 13px 15px; margin-bottom: 10px; }
  input.blank { display: inline-block; width: 108px; margin: 0 4px; padding: 2px 8px; border-radius: 8px; border: 1.5px solid var(--border); background: var(--bg); color: var(--fg); font-size: 13px; font-weight: 600; text-align: center; outline: none; transition: border-color .15s; }
  input.blank:focus { border-color: var(--accent); }
  input.blank.ok { border-color: #10b981; background: color-mix(in srgb, #10b981 12%, var(--surface)); color: #059669; }
  input.blank.bad { border-color: #f43f5e; background: color-mix(in srgb, #f43f5e 10%, var(--surface)); }
  .hint { margin-top: 6px; font-size: 11.5px; color: var(--muted); }
  .bar { margin-top: 10px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
  .btns { display: flex; gap: 6px; flex-wrap: wrap; }
  button { border: 1px solid var(--border); background: var(--surface); color: var(--fg); border-radius: 10px; padding: 5px 11px; font-size: 11.5px; font-weight: 600; cursor: pointer; }
  button.primary { background: var(--accent); color: #fff; border-color: transparent; }
  .score { font-family: monospace; font-size: 12px; font-weight: 700; color: var(--accent); }
</style></head><body>
  <div id="list"></div>
  <div class="bar">
    <div class="score" id="score">填写空白后点击判分</div>
    <div class="btns">
      <button id="check" class="primary">判分</button>
      <button id="reveal">显示答案</button>
      <button id="to-fc">+ 错题转闪卡</button>
    </div>
  </div>
  <script>
    const d = window.__FORMA_DATA__ || {};
    const items = Array.isArray(d.items) ? d.items : [];
    const saved = (window.__FORMA_STATE__ && window.__FORMA_STATE__.answers) || {};
    const list = document.getElementById('list');
    const blanks = [];
    items.forEach((it, idx) => {
      const box = document.createElement('div');
      box.className = 'item';
      const parts = String(it.sentence || '').split(/(\\{\\{[^}]+\\}\\})/g);
      const line = document.createElement('div');
      parts.forEach((part, pIdx) => {
        const m = part.match(/^\\{\\{(.+)\\}\\}$/);
        if (!m) { line.appendChild(document.createTextNode(part)); return; }
        const answer = m[1].trim();
        const key = idx + '_' + pIdx;
        const inp = document.createElement('input');
        inp.className = 'blank';
        inp.placeholder = '填空';
        inp.value = saved[key] || '';
        inp.oninput = () => {
          saved[key] = inp.value;
          window.forma && window.forma.saveState({ answers: saved });
        };
        blanks.push({ inp, answer, sentence: it.sentence, hint: it.hint });
        line.appendChild(inp);
      });
      box.appendChild(line);
      if (it.hint) {
        const h = document.createElement('div');
        h.className = 'hint';
        h.textContent = '💡 提示：' + it.hint;
        box.appendChild(h);
      }
      list.appendChild(box);
    });
    function grade() {
      let ok = 0;
      blanks.forEach((b) => {
        const match = b.inp.value.trim().toLowerCase() === b.answer.toLowerCase();
        b.inp.classList.remove('ok', 'bad');
        b.inp.classList.add(match ? 'ok' : 'bad');
        if (match) ok++;
      });
      document.getElementById('score').textContent = '正确 ' + ok + ' / ' + blanks.length;
    }
    document.getElementById('check').onclick = grade;
    document.getElementById('reveal').onclick = () => {
      blanks.forEach((b) => { b.inp.value = b.answer; b.inp.classList.remove('bad'); b.inp.classList.add('ok'); });
      document.getElementById('score').textContent = '已展示全部参考答案';
    };
    document.getElementById('to-fc').onclick = async (ev) => {
      if (!window.forma?.addFlashcards) return;
      const missed = blanks.filter((b) => b.inp.value.trim().toLowerCase() !== b.answer.toLowerCase());
      const targets = missed.length ? missed : blanks;
      const cards = targets.map((b) => ({
        front: String(b.sentence).replace(/\\{\\{[^}]+\\}\\}/g, ' ______ '),
        back: b.answer,
        hint: b.hint || undefined
      }));
      const res = await window.forma.addFlashcards(d.deck || d.title || '完形填空卡组', cards);
      if (res?.ok) ev.target.textContent = '✓ 已入库 ' + cards.length + ' 张';
    };
  </script>
</body></html>`,
  },
  {
    id: 'tpl-journal',
    manifestVersion: 2,
    name: '每日复盘与情绪手账（Daily Journal）',
    version: '2.0.0',
    author: 'Forma Official',
    license: 'MIT',
    category: 'assistant',
    tags: ['复盘', '习惯', '长期记忆'],
    widgetType: 'journal',
    description:
      '静谧高雅的每日复盘与情绪手账卡片：记录今日状态、三件收获与明日首要目标，支持跨端持久化并一键沉淀至长期记忆或让 AI 点评。',
    permissions: ['ui:widget', 'ai:ask', 'workspace:write', 'notifications'],
    slashCommands: [
      {
        cmd: '/journal',
        title: '每日复盘手账卡',
        desc: '打开交互式每日复盘与情绪记录卡片，支持写入长期记忆',
        prefix: '请为我生成一张今日复盘与情绪手账卡（iui:journal），并给出 2 个温柔的反思引导问题：',
      },
    ],
    paletteCommands: [
      {
        id: 'journal-today',
        label: '开启今日复盘手账卡',
        hint: '/journal',
        prompt: '请帮我生成一张今日复盘手账卡（iui:journal），主题围绕高效学习与身心平衡。',
      },
    ],
    promptInstruction: `Emit a Daily Journal JSON inside \`\`\`iui:journal:
{
  "title": "今日复盘手账",
  "date": "2026-12-27",
  "prompts": ["今天最有成就感的一件小事是什么？", "明天最值得优先推进的 1 件事？"]
}`,
    sampleData: {
      title: '每日复盘与情绪手账',
      date: '今日复盘',
      prompts: ['今天最让你有掌控感的一刻是什么？', '如果明天只完成一件核心任务，你会选哪件？'],
    },
    templateHtml: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  body { padding: 14px; font-size: 13px; }
  .moods { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
  .mood { border: 1px solid var(--border); background: var(--surface); color: var(--fg); border-radius: 99px; padding: 5px 12px; font-size: 12px; cursor: pointer; transition: all .15s; }
  .mood.active { background: var(--accent); color: #fff; border-color: transparent; }
  .field { margin-bottom: 10px; }
  label { display: block; font-size: 11.5px; font-weight: 600; color: var(--muted); margin-bottom: 4px; }
  textarea { width: 100%; min-height: 58px; resize: vertical; border-radius: 12px; border: 1px solid var(--border); background: var(--surface); color: var(--fg); padding: 9px 11px; font-family: inherit; font-size: 13px; line-height: 1.55; outline: none; }
  textarea:focus { border-color: var(--accent); }
  .bar { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
  button.act { border: 1px solid var(--border); background: var(--surface); color: var(--fg); border-radius: 10px; padding: 6px 12px; font-size: 11.5px; font-weight: 600; cursor: pointer; }
  button.act.primary { background: var(--accent); color: #fff; border-color: transparent; }
</style></head><body>
  <div class="moods" id="moods"></div>
  <div id="fields"></div>
  <div class="bar">
    <button class="act" id="mem">🧠 写入长期记忆</button>
    <button class="act primary" id="coach">✨ 请 AI 点评复盘</button>
  </div>
  <script>
    const d = window.__FORMA_DATA__ || {};
    const state = Object.assign({ mood: '充实', notes: {} }, window.__FORMA_STATE__ || {});
    const MOODS = ['🚀 状态极佳', '🌿 充实平静', '🤔 略有思绪', '😮‍💨 需要休整'];
    const prompts = Array.isArray(d.prompts) && d.prompts.length ? d.prompts : ['今日最大收获', '明日首要目标'];
    const moodBox = document.getElementById('moods');
    function save() { window.forma && window.forma.saveState(state); }
    function renderMoods() {
      moodBox.innerHTML = '';
      MOODS.forEach((m) => {
        const b = document.createElement('button');
        b.className = 'mood' + (state.mood === m ? ' active' : '');
        b.textContent = m;
        b.onclick = () => { state.mood = m; save(); renderMoods(); };
        moodBox.appendChild(b);
      });
    }
    const fields = document.getElementById('fields');
    prompts.forEach((q, i) => {
      const wrap = document.createElement('div');
      wrap.className = 'field';
      wrap.innerHTML = '<label>' + q + '</label>';
      const ta = document.createElement('textarea');
      ta.placeholder = '写下你的真实想法（自动跨端保存）...';
      ta.value = state.notes[i] || '';
      ta.oninput = () => { state.notes[i] = ta.value; save(); };
      wrap.appendChild(ta);
      fields.appendChild(wrap);
    });
    renderMoods();
    document.getElementById('mem').onclick = async (ev) => {
      const summary = prompts.map((q, i) => state.notes[i] ? q + ' ' + state.notes[i] : '').filter(Boolean).join('；');
      if (!summary || !window.forma?.saveMemory) return;
      const res = await window.forma.saveMemory('复盘记录（' + state.mood + '）：' + summary.slice(0, 180), 'goal');
      if (res?.ok) ev.target.textContent = '✓ 已写入记忆';
    };
    document.getElementById('coach').onclick = () => {
      const summary = prompts.map((q, i) => '- ' + q + '：' + (state.notes[i] || '（未填）')).join('\\n');
      window.forma && window.forma.ask('以下是我今天的复盘手账（状态：' + state.mood + '）：\\n' + summary + '\\n\\n请给我简短温暖的反馈，并帮我规划明日第 1 个 25 分钟行动！');
    };
  </script>
</body></html>`,
  },
];
