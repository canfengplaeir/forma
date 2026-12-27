import { describe, expect, it } from 'vitest';
import {
  buildDeepSeekChatPayload,
  buildDynamicContextSummary,
  buildPlainSystemPrompt,
  buildStaticSystemPrompt,
  buildStudyHeatmap,
  BUILTIN_STUDIO_THEMES,
  computeWeakTopics,
  createEmptyWorkspace,
  createFlashcardRecord,
  exportFlashcardsToAnkiTsv,
  extractJsonByPath,
  interpolatePluginTemplate,
  isLocalModelEndpoint,
  isUrlAllowedForPlugin,
  mergeWorkspaces,
  normalizeWorkspaceSnapshot,
  parseAnkiTsv,
  parseFormaPluginJson,
  parseFormaPluginRegistryJson,
  parseIntelligentContent,
  parseMcpResponsePayload,
  PLUGIN_MARKETPLACE_TEMPLATES,
  repairPartialJson,
  resolvePluginEffectiveSettings,
  resolveStudioTheme,
  retrieveKnowledgePassages,
  scheduleFlashcard,
  streamOpenAICompatibleChat,
} from './index.js';

describe('Intelligent UI streaming parser', () => {
  it('parses interleaved markdown and completed widgets', () => {
    const content = [
      'Here is your study plan:',
      '```iui:checklist',
      '{"title":"Daily Plan","items":[{"id":"1","text":"Read chapter 1","done":false}]}',
      '```',
      'Let me know once finished!',
    ].join('\n');

    const segments = parseIntelligentContent(content, 'm1');
    expect(segments).toHaveLength(3);
    expect(segments[0]).toEqual({ kind: 'markdown', content: 'Here is your study plan:' });
    expect(segments[1].kind).toBe('widget');
    if (segments[1].kind === 'widget') {
      expect(segments[1].id).toBe('m1:w0');
      expect(segments[1].status).toBe('complete');
      expect(segments[1].widgetType).toBe('checklist');
      expect(segments[1].title).toBe('Daily Plan');
    }
    expect(segments[2]).toEqual({ kind: 'markdown', content: 'Let me know once finished!' });
  });

  it('repairs partial JSON while streaming', () => {
    const partial = '```iui:checklist\n{"title":"Streaming Plan","items":[{"id":"a","text":"Step 1"';
    const segments = parseIntelligentContent(partial, 'm2');
    expect(segments).toHaveLength(1);
    const seg = segments[0];
    expect(seg.kind).toBe('widget');
    if (seg.kind === 'widget') {
      expect(seg.status).toBe('streaming');
      expect(seg.title).toBe('Streaming Plan');
    }
  });

  it('repairs trailing commas and incomplete keys', () => {
    const repaired = repairPartialJson('{"title":"Test","items":[1, 2,');
    expect(JSON.parse(repaired)).toEqual({ title: 'Test', items: [1, 2] });
  });
});

describe('DeepSeek V4/V4.1 payload builder', () => {
  it('uses thinking & reasoning_effort and omits temperature when thinking is enabled', () => {
    const payload = buildDeepSeekChatPayload({
      config: {
        providerId: 'deepseek',
        apiKey: 'sk-test',
        baseUrl: 'https://api.deepseek.com',
        model: 'deepseek-flash',
        thinkingEnabled: true,
        reasoningEffort: 'high',
        temperature: 0.7,
      },
      systemPrompt: 'STATIC_SYSTEM',
      dynamicContext: 'DYNAMIC_TODAY',
      messages: [
        {
          id: 'u1',
          role: 'user',
          content: 'Solve this',
          attachments: [
            {
              id: 'img1',
              name: 'math.png',
              mimeType: 'image/png',
              dataUrl: 'data:image/png;base64,AAAA',
            },
          ],
          createdAt: '2026-12-26T00:00:00Z',
          updatedAt: '2026-12-26T00:00:00Z',
        },
      ],
    });

    expect(payload.model).toBe('deepseek-flash');
    expect(payload.thinking).toEqual({ type: 'enabled' });
    expect(payload.reasoning_effort).toBe('high');
    expect(payload.temperature).toBeUndefined();

    const msgs = payload.messages as Array<{ role: string; content: unknown }>;
    // Static system prompt MUST stay at index 0 for DeepSeek Context Cache
    expect(msgs[0]).toEqual({ role: 'system', content: 'STATIC_SYSTEM' });
    expect(msgs[1]).toEqual({ role: 'system', content: 'DYNAMIC_TODAY' });
    expect(Array.isArray(msgs[2].content)).toBe(true);
  });

  it('disables thinking cleanly and includes temperature', () => {
    const payload = buildDeepSeekChatPayload({
      config: {
        providerId: 'deepseek',
        apiKey: 'sk-test',
        baseUrl: 'https://api.deepseek.com',
        model: 'deepseek-v4-pro',
        thinkingEnabled: false,
        reasoningEffort: 'none',
        temperature: 0.4,
      },
      systemPrompt: 'STATIC',
      messages: [
        {
          id: 'u1',
          role: 'user',
          content: 'Hello',
          createdAt: '2026-12-26T00:00:00Z',
          updatedAt: '2026-12-26T00:00:00Z',
        },
      ],
    });

    expect(payload.thinking).toEqual({ type: 'disabled' });
    expect(payload.temperature).toBe(0.4);
  });
});

describe('FSRS spaced repetition & workspace sync merge', () => {
  it('increases interval on Good/Easy ratings and resets on Again', () => {
    const now = new Date('2026-12-26T12:00:00Z');
    const card = createFlashcardRecord({
      id: 'fc1',
      deck: 'Math',
      front: '2+2',
      back: '4',
      now,
    });

    const good = scheduleFlashcard(card, 3, now);
    expect(good.reps).toBe(1);
    expect(new Date(good.dueAt).getTime()).toBeGreaterThan(now.getTime() + 24 * 3600 * 1000);

    const again = scheduleFlashcard(good, 1, now);
    expect(again.lapses).toBe(1);
    expect(new Date(again.dueAt).getTime()).toBeLessThan(now.getTime() + 30 * 60 * 1000);
  });

  it('merges workspaces deterministically using latest updatedAt', () => {
    const local = createEmptyWorkspace();
    const remote = createEmptyWorkspace();

    local.memories['m1'] = {
      id: 'm1',
      content: 'Old local',
      category: 'fact',
      createdAt: '2026-12-20T00:00:00Z',
      updatedAt: '2026-12-20T00:00:00Z',
    };
    remote.memories['m1'] = {
      id: 'm1',
      content: 'Newer remote',
      category: 'fact',
      createdAt: '2026-12-20T00:00:00Z',
      updatedAt: '2026-12-25T00:00:00Z',
    };
    local.memories['m2'] = {
      id: 'm2',
      content: 'Local only',
      category: 'goal',
      createdAt: '2026-12-26T00:00:00Z',
      updatedAt: '2026-12-26T00:00:00Z',
    };

    const res = mergeWorkspaces(local, remote);
    expect(res.merged.memories['m1'].content).toBe('Newer remote');
    expect(res.merged.memories['m2'].content).toBe('Local only');
    expect(res.pulledCount).toBe(1);
    expect(res.pushedCount).toBe(1);
  });
});

describe('Local BM25 Knowledge Base & new IUI widgets', () => {
  it('retrieves relevant Chinese and English passages accurately', () => {
    const docs = [
      {
        id: 'd1',
        title: '操作系统笔记',
        sourceType: 'markdown' as const,
        content: '虚拟内存采用分页机制，通过页表将虚拟地址映射到物理页框。当发生缺页中断时触发页面置换算法，如 LRU 或 Clock 算法。',
        charCount: 60,
        tags: ['OS'],
        createdAt: '2026-12-26T00:00:00Z',
        updatedAt: '2026-12-26T00:00:00Z',
      },
      {
        id: 'd2',
        title: '食谱备忘',
        sourceType: 'text' as const,
        content: '番茄炒蛋需要三个鸡蛋、两个熟透的西红柿、少许白糖和葱花。',
        charCount: 30,
        tags: ['Life'],
        createdAt: '2026-12-26T00:00:00Z',
        updatedAt: '2026-12-26T00:00:00Z',
      },
    ];

    const hits = retrieveKnowledgePassages('缺页中断和 LRU 页面置换是什么？', docs, 2);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].docId).toBe('d1');
  });

  it('parses steps and habit widgets cleanly and appends component plugin prompts', () => {
    const content = [
      '```iui:steps',
      '{"title":"推导","steps":[{"id":"s1","title":"第一步","content":"$x^2=4$"}]}',
      '```',
      '```iui:habit',
      '{"title":"打卡","habits":[{"id":"h1","name":"背单词"}]}',
      '```',
    ].join('\n');

    const segs = parseIntelligentContent(content, 'm9');
    expect(segs).toHaveLength(2);
    expect(segs[0].kind === 'widget' && segs[0].widgetType).toBe('steps');
    expect(segs[1].kind === 'widget' && segs[1].widgetType).toBe('habit');

    const prompt = buildStaticSystemPrompt([
      {
        id: 'custom-weather',
        name: 'Weather Card',
        widgetType: 'weather',
        promptInstruction: 'Emit weather JSON',
      },
    ]);
    expect(prompt).toContain('iui:weather');
  });
});

describe('DeepSeek V4 multi-turn tool calling & user plugin sync', () => {
  it('preserves assistant reasoning_content when tools are active and appends extra tool loop turns', () => {
    const payload = buildDeepSeekChatPayload({
      config: {
        providerId: 'deepseek',
        apiKey: 'sk-test',
        baseUrl: 'https://api.deepseek.com',
        model: 'deepseek-flash',
        thinkingEnabled: true,
        reasoningEffort: 'high',
        temperature: 0.7,
      },
      systemPrompt: 'STATIC_SYS',
      tools: [{ type: 'function', function: { name: 'save_memory', parameters: {} } }],
      messages: [
        {
          id: 'u1',
          role: 'user',
          content: '记住我在备考英语六级',
          createdAt: '2026-12-26T00:00:00Z',
          updatedAt: '2026-12-26T00:00:00Z',
        },
        {
          id: 'a1',
          role: 'assistant',
          content: '好的，我记下了。',
          reasoningContent: 'User wants to remember CET-6 goal.',
          createdAt: '2026-12-26T00:00:01Z',
          updatedAt: '2026-12-26T00:00:01Z',
        },
        {
          id: 'u2',
          role: 'user',
          content: '帮我规划今天的复习',
          createdAt: '2026-12-26T00:00:02Z',
          updatedAt: '2026-12-26T00:00:02Z',
        },
      ],
      extraTurnMessages: [
        {
          role: 'assistant',
          content: null,
          reasoning_content: 'Calling get_study_summary first',
          tool_calls: [
            { id: 'tc1', type: 'function', function: { name: 'get_study_summary', arguments: '{}' } },
          ],
        },
        {
          role: 'tool',
          tool_call_id: 'tc1',
          content: '{"dueFlashcards":5}',
        },
      ],
    });

    const msgs = payload.messages as Array<Record<string, unknown>>;
    expect(msgs[2].reasoning_content).toBe('User wants to remember CET-6 goal.');
    expect(msgs[msgs.length - 2].reasoning_content).toBe('Calling get_study_summary first');
    expect(msgs[msgs.length - 1]).toEqual({
      role: 'tool',
      tool_call_id: 'tc1',
      content: '{"dueFlashcards":5}',
    });
  });

  it('merges userPlugins cleanly across devices', () => {
    const a = createEmptyWorkspace();
    const b = createEmptyWorkspace();
    b.userPlugins = {
      'tpl-kanban': {
        id: 'tpl-kanban',
        name: 'Kanban',
        widgetType: 'kanban',
        description: 'Board',
        enabled: true,
        promptInstruction: 'Emit kanban',
        templateHtml: '<html></html>',
        createdAt: '2026-12-26T00:00:00Z',
        updatedAt: '2026-12-26T01:00:00Z',
      },
    };
    const res = mergeWorkspaces(a, b);
    expect(res.merged.userPlugins?.['tpl-kanban']?.widgetType).toBe('kanban');
    expect(res.pulledCount).toBe(1);
  });
});

describe('Forma plugin package (.forma-plugin.json) & official marketplace templates', () => {
  it('validates and normalizes a valid .forma-plugin.json package with slash commands and tools', () => {
    const raw = JSON.stringify({
      name: '  词典速查卡  ',
      widgetType: 'Dict_Card!',
      description: '支持查词并展示卡片',
      templateHtml: '<html><body>ok</body></html>',
      sampleData: { word: 'forma' },
      slashCommands: [
        { cmd: '/dict', title: '查词卡', desc: '查词', prefix: '查词：' },
      ],
      tools: [
        { name: 'lookup_word', description: 'Lookup dictionary', endpointUrl: 'https://api.example.com/dict' },
      ],
    });

    const parsed = parseFormaPluginJson(raw);
    expect(parsed.widgetType).toBe('dict_card');
    expect(parsed.name).toBe('词典速查卡');
    expect(parsed.version).toBe('1.0.0');
    expect(parsed.slashCommands).toHaveLength(1);
    expect(parsed.tools).toHaveLength(1);
    expect(parsed.sampleData).toEqual({ word: 'forma' });
  });

  it('rejects plugin JSON missing required fields', () => {
    expect(() => parseFormaPluginJson(JSON.stringify({ name: 'NoType', templateHtml: '<div/>' }))).toThrow(
      /widgetType/,
    );
    expect(() => parseFormaPluginJson(JSON.stringify({ widgetType: 'demo', templateHtml: '<div/>' }))).toThrow(
      /name/,
    );
    expect(() => parseFormaPluginJson(JSON.stringify({ name: 'Demo', widgetType: 'demo' }))).toThrow(
      /templateHtml/,
    );
  });

  it('supports headless Manifest v2 tool plugins, registry indices, template interpolation, and domain allowlists', () => {
    const headless = parseFormaPluginJson(
      JSON.stringify({
        manifestVersion: 2,
        id: 'headless-wiki',
        name: 'Headless Wiki',
        permissions: ['network:fetch'],
        settingsSchema: [
          { key: 'lang', label: 'Language', type: 'select', defaultValue: 'zh' },
          { key: 'apiKey', label: 'Secret', type: 'secret' },
        ],
        tools: [
          {
            name: 'wiki_search',
            description: 'Lookup Wikipedia',
            endpointUrl: 'https://{{settings.lang}}.wikipedia.org/api/rest_v1/page/summary/{{query}}',
            allowedDomains: ['wikipedia.org'],
          },
        ],
      }),
    );
    expect(headless.widgetType).toBe('');
    expect(headless.manifestVersion).toBe(2);
    expect(headless.tools).toHaveLength(1);

    // Secrets stay excluded when includeSecrets = false (iframe safety)
    const safeForIframe = resolvePluginEffectiveSettings(
      headless,
      { lang: 'en' },
      { apiKey: 'top-secret' },
      false,
    );
    expect(safeForIframe).toEqual({ lang: 'en' });

    const withSecrets = resolvePluginEffectiveSettings(
      headless,
      { lang: 'en' },
      { apiKey: 'top-secret' },
      true,
    );
    expect(withSecrets).toEqual({ lang: 'en', apiKey: 'top-secret' });

    const url = interpolatePluginTemplate(
      headless.tools![0].endpointUrl!,
      { query: 'Quantum mechanics' },
      withSecrets,
      true,
    );
    expect(url).toBe('https://en.wikipedia.org/api/rest_v1/page/summary/Quantum%20mechanics');
    expect(isUrlAllowedForPlugin(url, ['wikipedia.org']).ok).toBe(true);
    expect(isUrlAllowedForPlugin('https://evil.example.com/steal', ['wikipedia.org']).ok).toBe(false);
    expect(extractJsonByPath({ data: { items: [{ title: 'Forma' }] } }, 'data.items.0.title')).toBe('Forma');

    const registry = parseFormaPluginRegistryJson(
      JSON.stringify({
        plugins: [
          { name: 'P1', widgetType: 'p1', templateHtml: '<div/>' },
          { name: 'P2', tools: [{ name: 't2', description: 'tool' }] },
        ],
      }),
    );
    expect(registry).toHaveLength(2);
  });

  it('merges pluginSettings across devices using LWW timestamps', () => {
    const a = createEmptyWorkspace();
    const b = createEmptyWorkspace();
    a.pluginSettings = {
      'tpl-wiki': { pluginId: 'tpl-wiki', values: { lang: 'zh' }, updatedAt: '2026-12-20T00:00:00Z' },
    };
    b.pluginSettings = {
      'tpl-wiki': { pluginId: 'tpl-wiki', values: { lang: 'en' }, updatedAt: '2026-12-26T00:00:00Z' },
    };
    const res = mergeWorkspaces(a, b);
    expect(res.merged.pluginSettings?.['tpl-wiki']?.values.lang).toBe('en');
  });

  it('ships 10 official Manifest v2 marketplace plugins with valid schema, permissions, and extensions', () => {
    expect(PLUGIN_MARKETPLACE_TEMPLATES).toHaveLength(10);
    const seenTypes = new Set<string>();
    for (const tpl of PLUGIN_MARKETPLACE_TEMPLATES) {
      expect(tpl.manifestVersion).toBe(2);
      expect(tpl.permissions && tpl.permissions.length).toBeGreaterThan(0);
      if (tpl.widgetType) {
        expect(tpl.widgetType).toMatch(/^[a-z0-9_-]+$/);
        expect(seenTypes.has(tpl.widgetType)).toBe(false);
        seenTypes.add(tpl.widgetType);
        expect(tpl.templateHtml).toContain('window.__FORMA_DATA__');
        expect(tpl.sampleData).toBeTruthy();
      } else {
        // Headless plugin must provide tools or directives
        expect(tpl.tools && tpl.tools.length).toBeGreaterThan(0);
      }
      expect(tpl.slashCommands && tpl.slashCommands.length).toBeGreaterThan(0);
      expect(tpl.slashCommands?.[0].cmd.startsWith('/')).toBe(true);
    }
  });

  it('parses MCP JSON-RPC direct and SSE payloads and merges mcpServers across devices', () => {
    const direct = parseMcpResponsePayload('{"jsonrpc":"2.0","id":1,"result":{"tools":[{"name":"ping"}]}}', 'application/json');
    expect(direct.result?.tools).toHaveLength(1);

    const sse = parseMcpResponsePayload(
      'event: message\ndata: {"jsonrpc":"2.0","id":2,"result":{"content":[{"type":"text","text":"pong"}]}}\n\n',
      'text/event-stream',
    );
    expect(sse.id).toBe(2);

    const a = createEmptyWorkspace();
    const b = createEmptyWorkspace();
    b.mcpServers = {
      'mcp-1': {
        id: 'mcp-1',
        name: 'Local MCP',
        url: 'http://localhost:3100/mcp',
        enabled: true,
        useServerProxy: false,
        tools: [{ name: 'ping', description: 'Ping' }],
        createdAt: '2026-12-26T00:00:00Z',
        updatedAt: '2026-12-26T01:00:00Z',
      },
    };
    const merged = mergeWorkspaces(a, b);
    expect(merged.merged.mcpServers?.['mcp-1']?.tools?.[0].name).toBe('ping');
  });
});

describe('Studio Themes & Study Analytics (v0.4.0)', () => {
  it('resolves built-in and plugin-contributed themes cleanly', () => {
    expect(BUILTIN_STUDIO_THEMES).toHaveLength(5);
    expect(resolveStudioTheme('matcha').id).toBe('matcha');
    expect(resolveStudioTheme('unknown-id').id).toBe('alabaster');
    const custom = resolveStudioTheme('plugin:custom-rose', [
      {
        ...BUILTIN_STUDIO_THEMES[0],
        id: 'plugin:custom-rose',
        name: 'Custom Rose',
      },
    ]);
    expect(custom.name).toBe('Custom Rose');
  });

  it('computes 84-day heatmap streak, weak topics, and Anki TSV roundtrip', () => {
    const now = new Date('2026-12-26T12:00:00Z');
    const summary = buildStudyHeatmap(
      {
        '2026-12-25': { date: '2026-12-25', reviews: 5, quizSubmitted: 1, pomodoros: 0, updatedAt: now.toISOString() },
        '2026-12-26': { date: '2026-12-26', reviews: 3, quizSubmitted: 0, pomodoros: 1, updatedAt: now.toISOString() },
      },
      [],
      84,
      now,
    );
    expect(summary.cells).toHaveLength(84);
    expect(summary.currentStreak).toBe(2);
    expect(summary.activeDays).toBe(2);

    const weak = computeWeakTopics([
      {
        id: 'e1',
        topic: '操作系统',
        question: '什么是页表？',
        userAnswer: 'A',
        correctAnswer: 'B',
        mastered: false,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      {
        id: 'e2',
        topic: '操作系统',
        question: 'LRU 原理？',
        userAnswer: 'A',
        correctAnswer: 'C',
        mastered: false,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    ]);
    expect(weak[0].topic).toBe('操作系统');
    expect(weak[0].unmasteredCount).toBe(2);

    const imported = parseAnkiTsv('#comment\nFront\tBack\nTCP\t传输控制协议\t四层\t计算机网络\nUDP\t用户数据报协议', '默认');
    expect(imported).toHaveLength(2);
    expect(imported[0].deck).toBe('计算机网络');
    expect(imported[1].deck).toBe('默认');

    const exported = exportFlashcardsToAnkiTsv([
      createFlashcardRecord({ id: 'c1', deck: '计网', front: 'SYN', back: '同步位', now }),
    ]);
    expect(exported).toContain('SYN\t同步位\t\t计网');
  });

  it('parses new iui:diagram and iui:code-lab built-in widgets (v0.5.0)', () => {
    const content = [
      '```iui:diagram',
      '{"title":"TCP","direction":"LR","nodes":[{"id":"a","label":"Client"},{"id":"b","label":"Server"}],"edges":[{"from":"a","to":"b","label":"SYN"}]}',
      '```',
      '```iui:code-lab',
      '{"title":"Sum","code":"console.log(1+2);","tests":[{"name":"add","expression":"1+2===3"}]}',
      '```',
    ].join('\n');

    const segs = parseIntelligentContent(content, 'm-v5');
    expect(segs).toHaveLength(2);
    expect(segs[0].kind === 'widget' && segs[0].widgetType).toBe('diagram');
    expect(segs[1].kind === 'widget' && segs[1].widgetType).toBe('code-lab');
  });

  it('parses iui:math-plot widget and merges synced promptTemplates (v0.7.0)', () => {
    const content = [
      '```iui:math-plot',
      '{"title":"Sine","xMin":-6,"xMax":6,"parameters":[{"name":"a","label":"Amp","min":1,"max":3,"defaultValue":2}],"functions":[{"label":"a*sin(x)","expression":"a*sin(x)"}]}',
      '```',
    ].join('\n');
    const segs = parseIntelligentContent(content, 'm-v7');
    expect(segs).toHaveLength(1);
    expect(segs[0].kind === 'widget' && segs[0].widgetType).toBe('math-plot');

    const local = createEmptyWorkspace();
    const remote = createEmptyWorkspace();
    remote.promptTemplates = {
      'pt-1': {
        id: 'pt-1',
        title: '论文精读',
        category: '科研',
        prompt: '精读这篇论文',
        createdAt: '2026-12-26T00:00:00Z',
        updatedAt: '2026-12-26T02:00:00Z',
      },
    };
    const merged = mergeWorkspaces(local, remote);
    expect(merged.merged.promptTemplates?.['pt-1']?.title).toBe('论文精读');
    expect(merged.pulledCount).toBe(1);
  });

  it('ships 10 official Manifest v2 plugins and preserves tool useServerProxy flag (v0.8.0)', () => {
    expect(PLUGIN_MARKETPLACE_TEMPLATES.length).toBeGreaterThanOrEqual(10);
    expect(PLUGIN_MARKETPLACE_TEMPLATES.some((p) => p.widgetType === 'cloze')).toBe(true);
    expect(PLUGIN_MARKETPLACE_TEMPLATES.some((p) => p.widgetType === 'journal')).toBe(true);

    const parsed = parseFormaPluginJson(
      JSON.stringify({
        manifestVersion: 2,
        name: 'Proxied Tool',
        permissions: ['network:fetch'],
        tools: [
          {
            name: 'proxied_api',
            description: 'Needs CORS proxy',
            endpointUrl: 'https://api.example.com/v1',
            useServerProxy: true,
          },
        ],
      }),
    );
    expect(parsed.tools?.[0]?.useServerProxy).toBe(true);
  });

  it('supports plain chat mode, custom instructions, and folds old history images (v1.1.0)', () => {
    const plain = buildPlainSystemPrompt();
    expect(plain).not.toContain('iui:checklist');

    const dyn = buildDynamicContextSummary({
      widgetStates: {},
      errorNotes: [],
      flashcards: [],
      memories: [],
      customInstructions: '回答请简洁，优先给出 TypeScript 代码',
    });
    expect(dyn).toContain('优先给出 TypeScript 代码');

    const makeImgMsg = (id: string, name: string) => ({
      id,
      role: 'user' as const,
      content: `看图 ${name}`,
      attachments: [
        {
          id: `a-${id}`,
          name,
          mimeType: 'image/jpeg' as const,
          dataUrl: 'data:image/jpeg;base64,AAA',
        },
      ],
      createdAt: '2026-12-27T00:00:00Z',
      updatedAt: '2026-12-27T00:00:00Z',
    });

    const payload = buildDeepSeekChatPayload({
      config: {
        providerId: 'deepseek',
        apiKey: 'sk-test',
        baseUrl: 'https://api.deepseek.com',
        model: 'deepseek-flash',
        thinkingEnabled: false,
        reasoningEffort: 'none',
        temperature: 0.7,
      },
      systemPrompt: plain,
      messages: [makeImgMsg('u1', 'old.jpg'), makeImgMsg('u2', 'mid.jpg'), makeImgMsg('u3', 'new.jpg')],
    });
    const apiMsgs = payload.messages as Array<{ role: string; content: unknown }>;
    expect(typeof apiMsgs[1].content).toBe('string');
    expect(String(apiMsgs[1].content)).toContain('old.jpg');
    expect(Array.isArray(apiMsgs[2].content)).toBe(true);
    expect(Array.isArray(apiMsgs[3].content)).toBe(true);
  });

  it('repairs interior trailing commas and parses 4-backtick indented iui fences (v1.2.0)', () => {
    const messy = [
      '  ````iui:checklist',
      '  {',
      '    "title": "修 Bug 清单",',
      '    "items": [',
      '      { "id": "1", "text": "修复安卓签名", },',
      '    ],',
      '  }',
      '  ````',
    ].join('\n');
    const segs = parseIntelligentContent(messy, 'm-v12');
    expect(segs).toHaveLength(1);
    expect(segs[0].kind).toBe('widget');
    if (segs[0].kind === 'widget') {
      expect(segs[0].status).toBe('complete');
      expect(segs[0].widgetType).toBe('checklist');
    }
  });

  it('normalizes legacy/partial snapshots and merges same-day studyActivity monotonically (v1.4.0)', () => {
    const normalizedNull = normalizeWorkspaceSnapshot(null);
    expect(Object.keys(normalizedNull)).toEqual(
      expect.arrayContaining([
        'conversations',
        'widgetStates',
        'pinnedWidgets',
        'flashcards',
        'errorNotes',
        'memories',
        'knowledgeDocs',
        'userPlugins',
        'pluginSettings',
        'mcpServers',
        'studyActivity',
        'promptTemplates',
      ]),
    );

    const legacyPartial = normalizeWorkspaceSnapshot({
      conversations: { c1: { id: 'c1', title: 'Old', messages: [], createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' } },
      flashcards: null,
      studyActivity: undefined,
    });
    expect(legacyPartial.conversations.c1?.title).toBe('Old');
    expect(legacyPartial.flashcards).toEqual({});
    expect(legacyPartial.pluginSettings).toEqual({});
    expect(legacyPartial.mcpServers).toEqual({});
    expect(legacyPartial.studyActivity).toEqual({});
    expect(legacyPartial.promptTemplates).toEqual({});

    const pc = createEmptyWorkspace();
    const android = createEmptyWorkspace();
    pc.studyActivity = {
      '2026-12-27': {
        date: '2026-12-27',
        reviews: 8,
        quizSubmitted: 1,
        pomodoros: 2,
        updatedAt: '2026-12-27T10:00:00Z',
      },
    };
    android.studyActivity = {
      '2026-12-27': {
        date: '2026-12-27',
        reviews: 3,
        quizSubmitted: 4,
        pomodoros: 0,
        updatedAt: '2026-12-27T11:00:00Z',
      },
    };

    const firstMerge = mergeWorkspaces(pc, android);
    expect(firstMerge.merged.studyActivity?.['2026-12-27']).toEqual({
      date: '2026-12-27',
      reviews: 8,
      quizSubmitted: 4,
      pomodoros: 2,
      updatedAt: '2026-12-27T11:00:00Z',
    });
    // Idempotent on repeat sync
    const secondMerge = mergeWorkspaces(firstMerge.merged, android);
    expect(secondMerge.merged.studyActivity?.['2026-12-27']?.reviews).toBe(8);
    expect(secondMerge.merged.studyActivity?.['2026-12-27']?.quizSubmitted).toBe(4);
  });

  it('detects local model endpoints, gates reasoning_content by provider, and flushes SSE tail & errors', async () => {
    expect(isLocalModelEndpoint('http://localhost:11434/v1')).toBe(true);
    expect(isLocalModelEndpoint('http://127.0.0.1:1234/v1')).toBe(true);
    expect(isLocalModelEndpoint('http://[::1]:11434/v1')).toBe(true);
    expect(isLocalModelEndpoint('http://192.168.1.50:11434/v1')).toBe(true);
    expect(isLocalModelEndpoint('https://api.deepseek.com')).toBe(false);
    expect(isLocalModelEndpoint('https://openrouter.ai/api/v1')).toBe(false);

    const compatPayload = buildDeepSeekChatPayload({
      config: {
        providerId: 'openai-compatible',
        apiKey: 'sk-compat',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4.1',
        thinkingEnabled: false,
        reasoningEffort: 'none',
        temperature: 0.7,
      },
      systemPrompt: 'SYS',
      tools: [{ type: 'function', function: { name: 'save_memory', parameters: {} } }],
      messages: [
        {
          id: 'u1',
          role: 'user',
          content: 'hi',
          createdAt: '2026-12-27T00:00:00Z',
          updatedAt: '2026-12-27T00:00:00Z',
        },
        {
          id: 'a1',
          role: 'assistant',
          content: 'hello',
          reasoningContent: 'internal thought',
          createdAt: '2026-12-27T00:00:01Z',
          updatedAt: '2026-12-27T00:00:01Z',
        },
      ],
    });
    const compatMsgs = compatPayload.messages as Array<Record<string, unknown>>;
    expect(compatMsgs[2].reasoning_content).toBeUndefined();

    // Test SSE tail flush (no trailing newline) and mid-stream json.error emission
    const originalFetch = globalThis.fetch;
    try {
      const encoder = new TextEncoder();
      const ssePayload =
        'data: {"choices":[{"delta":{"content":"Hi"}}]}\n' +
        'data: {"error":{"message":"Upstream rate limit"}}';
      globalThis.fetch = (async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode(ssePayload));
              controller.close();
            },
          }),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        )) as typeof fetch;

      const chunks = [];
      for await (const ch of streamOpenAICompatibleChat({
        config: {
          providerId: 'deepseek',
          apiKey: 'sk-test',
          baseUrl: 'https://api.deepseek.com',
          model: 'deepseek-flash',
          thinkingEnabled: false,
          reasoningEffort: 'none',
          temperature: 0.7,
        },
        systemPrompt: 'SYS',
        messages: [
          {
            id: 'u1',
            role: 'user',
            content: 'test',
            createdAt: '2026-12-27T00:00:00Z',
            updatedAt: '2026-12-27T00:00:00Z',
          },
        ],
      })) {
        chunks.push(ch);
      }
      expect(chunks).toContainEqual({ type: 'content', text: 'Hi' });
      expect(chunks).toContainEqual({ type: 'error', error: 'Upstream rate limit' });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
