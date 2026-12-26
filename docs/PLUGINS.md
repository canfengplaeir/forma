# Forma 插件开发指南（Manifest v2）

Forma 提供跨平台（Windows + Android + 离线 PWA）的 **Manifest v2 插件架构**。开发者无需重新编译 Forma 客户端，只需编写一个纯 JSON 格式的 `.forma-plugin.json` 文件，即可通过「设置 → 插件中心 → 导入 / 开发工坊」一键安装，或托管到 GitHub Raw 供所有用户通过 URL 订阅安装。

---

## 8 大核心扩展点

一个 `.forma-plugin.json` 可以单独实现以下任意 1 项，也可以自由组合成全栈插件：

1. **交互沙箱 UI 组件（`widgetType` + `templateHtml`）**：在严格 CSP 隔离的 `iframe` 沙箱中渲染自定义 HTML/CSS/SVG/Canvas 界面，支持深浅色主题变量与状态跨端持久化。
2. **双向主机 RPC SDK（`window.forma` v2）**：在沙箱内调用主机能力（保存状态、向 AI 追问、弹通知、复制文本、一键写入 FSRS 闪卡/长期记忆、检索本地知识库）。
3. **声明式 Agent HTTP 工具（`tools`）**：为 DeepSeek V4 / OpenAI 兼容模型注入外部 REST API 工具，支持 `{{arg}}` 与 `{{settings.key}}` 模板插值、自定义请求头、域名白名单、点路径结果裁剪（`responsePath`）以及可选的 `useServerProxy: true`（经由自建 Forma Server `/api/plugin/fetch` 转发绕过浏览器 CORS 限制）。
4. **自动生成插件设置表单（`settingsSchema`）**：声明 `string` / `secret` / `number` / `boolean` / `select` 配置项，普通项自动跨端同步，**密钥项（`secret`）仅存本机 IndexedDB 绝不泄露给沙箱 UI 或同步仓库**。
5. **`/` 斜杠快捷指令（`slashCommands`）**：启用后自动融合进对话输入框的 `/` 菜单。
6. **`Ctrl+K` 全局命令与提示词注入（`paletteCommands` + `systemPromptSnippet`）**：支持无界面（Headless）纯工具/工作流插件直接扩展全局命令面板与系统行为。
7. **工作室配色主题插件（`themePreset`）**：只需声明昼/夜 CSS 色板变量即可为 Forma 扩展全新全局主题，启用后自动出现在「外观与备份」与 `Ctrl+K`。
8. **MCP (Model Context Protocol) 远程工具扩展**：在「插件中心 → MCP 扩展」填入任意 Streamable HTTP / JSON-RPC 2.0 MCP 服务地址（支持服务端 `/api/mcp/proxy` 免 CORS 代理），自动发现全部工具并注入对话。

---

## Manifest v2 完整字段说明

```json
{
  "manifestVersion": 2,
  "id": "community-github-repo",
  "name": "GitHub 仓库信息卡",
  "version": "1.0.0",
  "author": "YourName",
  "license": "MIT",
  "category": "tool",
  "tags": ["GitHub", "开发"],
  "description": "联网查询开源仓库星标与简介，并用卡片展示",
  "permissions": ["ui:widget", "network:fetch", "ai:ask"],
  "settingsSchema": [
    {
      "key": "githubToken",
      "label": "GitHub Token（可选，提高限额）",
      "type": "secret",
      "placeholder": "ghp_..."
    }
  ],
  "slashCommands": [
    {
      "cmd": "/gh",
      "title": "查询 GitHub 仓库",
      "desc": "实时获取仓库元数据",
      "prefix": "请调用 fetch_github_repo 查询并用 iui:github-repo 展示："
    }
  ],
  "paletteCommands": [
    {
      "id": "gh-forma",
      "label": "查看 Forma 仓库实时状态",
      "hint": "GitHub Plugin",
      "prompt": "请调用 fetch_github_repo 查询 canfengplaeir/forma 并用卡片展示。"
    }
  ],
  "tools": [
    {
      "name": "fetch_github_repo",
      "description": "Fetch repository metadata from GitHub REST API",
      "endpointUrl": "https://api.github.com/repos/{{owner}}/{{repo}}",
      "method": "GET",
      "allowedDomains": ["api.github.com"],
      "parametersSchema": {
        "type": "object",
        "properties": {
          "owner": { "type": "string" },
          "repo": { "type": "string" }
        },
        "required": ["owner", "repo"]
      }
    }
  ],
  "widgetType": "github-repo",
  "promptInstruction": "Emit JSON inside ```iui:github-repo: { \"fullName\": \"...\", \"stars\": 0 }",
  "sampleData": { "fullName": "canfengplaeir/forma", "stars": 128 },
  "templateHtml": "<!DOCTYPE html><html>...</html>"
}
```

> **无界面（Headless）纯工具插件**：若插件只需提供 `tools`、`slashCommands`、`paletteCommands` 或 `systemPromptSnippet`，将 `widgetType` 和 `templateHtml` 留空即可。

---

## 权限清单（`permissions`）

用户安装前会在插件卡片上看到清晰权限标记，宿主运行时严格按权限放行：

| 权限 | 说明 | 风险级别 |
| --- | --- | --- |
| `ui:widget` | 渲染隔离 CSP 沙箱组件并保存组件状态 | 常规 |
| `ai:ask` | 调用 `window.forma.ask(prompt)` 向对话追问 | 常规 |
| `notifications` | 调用 `window.forma.notify(msg, tone)` 弹提示 | 常规 |
| `clipboard` | 调用 `window.forma.copy(text)` 写入剪贴板 | 常规 |
| `workspace:read` | 检索本地知识库与读取学习统计 | 敏感 |
| `workspace:write` | 向 FSRS 闪卡库 / 长期记忆写入数据 | 敏感 |
| `network:fetch` | 通过声明式工具发起外部 HTTP/HTTPS 请求 | 敏感 |

---

## 沙箱 `window.forma` v2 SDK API

在 `templateHtml` 的 `<script>` 中可直接访问：

- `window.__FORMA_DATA__`：大模型生成的结构化 JSON 数据
- `window.__FORMA_STATE__`：该卡片上次保存的持久化状态
- `window.forma.getSettings()`：读取当前插件的非密钥配置项（密钥绝不暴露给沙箱）
- `window.forma.saveState(data)`：保存状态并自动跨 Windows / Android 同步
- `window.forma.ask(prompt)`：向当前对话发送追问（需 `ai:ask`）
- `await window.forma.notify(message, 'info' | 'success' | 'error')`（需 `notifications`）
- `await window.forma.copy(text)`（需 `clipboard`）
- `await window.forma.addFlashcards(deck, [{ front, back, hint }])`（需 `workspace:write`）
- `await window.forma.saveMemory(content, 'learning' | 'goal' | 'preference' | 'fact')`（需 `workspace:write`）
- `await window.forma.searchKnowledge(query, topK)`（需 `workspace:read`）
- `await window.forma.getStudySummary()`（需 `workspace:read`）

内置深浅色 CSS 变量：`--bg`、`--surface`、`--fg`、`--muted`、`--border`、`--accent`。

---

## 发布社区插件源（Registry Index）

除了分享单个 `.forma-plugin.json` 外，你也可以在 GitHub 托管一个包含多个插件的索引 JSON：

```json
{
  "plugins": [
    { "manifestVersion": 2, "id": "plugin-a", "..." : "..." },
    { "manifestVersion": 2, "id": "plugin-b", "..." : "..." }
  ]
}
```

用户在 **插件中心 → 导入 / 开发工坊** 粘贴该索引 URL，即可浏览并一键批量安装全部插件；也可以在 **已安装** 页面点「打包导出全部插件」将当前所有插件一键备份为合集 JSON。参考内置示例：[examples/plugins/focus-ambient.forma-plugin.json](../examples/plugins/focus-ambient.forma-plugin.json)。
