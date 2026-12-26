# Forma

[English README](./README.en.md) · [插件开发指南 (Manifest v2 & MCP)](./docs/PLUGINS.md) · [Android 安装指南](./docs/ANDROID.md) · [更新日志](./CHANGELOG.md) · [贡献指南](./CONTRIBUTING.md)

**Forma** 是一个开源、跨平台（**Windows + Android**）、本地优先（Local-First）的 **Intelligent UI 个人助手与交互式学习工作台**。

受到 ChatGPT Intelligent UI 的启发，Forma 不只输出静态文字，而是让大模型按需在对话中流式构建**可交互的微组件与隔离沙箱画布**，并将每一次学习与交互沉淀为跨端同步的个人工作台、FSRS 间隔复习卡组、学习热力图与自动错题本。

---

## 核心特性

### 1. 双层 Intelligent UI 渲染引擎（`@forma/ui-engine`，内置 15 个交互组件 + 插件扩展）
- **14 个高频声明式组件**：
  - 任务清单（`checklist`）、随堂测验（`quiz`）、3D 翻转 FSRS 闪卡（`flashcard`，支持语音朗读）
  - 安全公式滑块估算器（`slider-calc`，零 `eval`）、响应式图表（`chart`）、学习路线/时间轴（`timeline`）
  - 多维对比矩阵（`compare`）、交互思维导图（`mindmap`）、专注番茄钟（`pomodoro`）
  - 分步防剧透推导（`steps`）、习惯打卡追踪器（`habit`）
  - **拓扑架构/流程图（`diagram`）**：离线分层 SVG 布局，支持缩放、导出 SVG 与点击节点追问
  - **离线代码实验室（`code-lab`）**：CSP 严格隔离的浏览器 JavaScript 运行环境与自动化断言测试
  - **交互式函数绘图器（`math-plot`）**：离线零 `eval` 绘制带实时参数滑块、准星坐标读数、渐近线断开与 SVG 导出的 2D 数学曲线
- **隔离交互沙箱（`sandbox`）**：严格 CSP + `sandbox="allow-scripts"` `iframe` 本地运行模型生成的 HTML/Canvas/SVG 交互应用，支持桌面端与安卓端全屏沉浸体验。
- **组件级与全局错误隔离**：每个微组件均由独立 `ErrorBoundary` 守护，流式解析异常或插件错误绝不拖垮整个会话。

### 2. 成熟插件平台（Manifest v2）与 MCP 工具协议桥接
- **内置插件中心（`PluginCenter`）**：官方插件市场、已安装管理、**一键打包导出/批量导入插件合集**、自动生成配置表单、声明式工具实时调试器（支持服务端免 CORS 代理开关）、社区 URL 导入器与开发者工坊。
- **10 个官方开箱即用插件**：康奈尔笔记（`/cornell`）、生词本（`/vocab`）、在线英汉词典（`/dict`）、Wikipedia 检索（`/wiki`）、算法步进追踪（`/algo`）、加权决策矩阵（`/decide`）、敏捷看板（`/kanban`）、考试倒计时（`/ddl`）、**主动回忆完形填空（`/cloze`）**、**每日复盘手账（`/journal`）**。
- **`window.forma` v2 异步权限沙箱桥**：7 项细粒度权限控制（`ask` / `addFlashcards` / `saveMemory` / `searchKnowledge` / `getStudySummary` / `notify` / `copy`），插件配置同步且密钥仅留本地。
- **MCP (Model Context Protocol) Streamable HTTP 桥接**：直连或通过服务端 `/api/mcp/proxy` 接入任意标准 MCP Server，自动拉取工具定义并无缝注入 DeepSeek 工具调用循环。

### 3. 学习工作台 Pro & 知识库
- **FSRS 间隔复习 & 错题闭环**：12 周跨端同步学习热力图、连续学习天数、**薄弱点雷达**（自动聚类未掌握错题并一键专项特训）、闪卡中英 TTS 朗读、Anki `.tsv`/`.csv` 批量导入导出、可搜索闪卡库。
- **对话标签、星标洞察、提示词模板库 & 打印讲义**：会话标签筛选、单条消息星标收藏、跨端同步的可复用提示词模板库（支持输入框一键填入）、对话导出 Markdown 与一键打印 / 另存为 PDF 学习讲义。
- **本地 PDF/Markdown 知识库 & 语音速记**：离线懒加载解析 PDF/Markdown/代码文档，内置中文二元分词 BM25 检索，支持一键生成复习套件（思维导图 + 测验 + 闪卡）。

### 4. 原生适配最新 DeepSeek V4 / V4.1 API
- 默认支持 **`deepseek-flash`**（DeepSeek-V4.1-Flash，1M 上下文、**原生识图**、统一思考模式）与 **`deepseek-v4-pro`**，兼容任意 OpenAI 格式接口（Ollama / OpenRouter / 硅基流动等），支持保存多个**本地模型服务商配置档案**一键秒切且密钥绝不外泄。
- 支持 `thinking` 开关、`reasoning_effort` 调节、`reasoning_content` 多轮工具链完整回传、以及静态 System Prompt 前缀最大化 Context Cache 命中率。

### 5. 旗舰跨端体验（Windows 无边框桌面 + Android 原生 APK）
- **Windows 无边框高定桌面端**：自定义毛玻璃顶栏（拖拽、命令面板、同步灯、主题切换、Win11 窗口控制）+ 自动记忆窗口尺寸与最大化状态 + 全局快捷键 `Alt+Space` 唤起 + 系统托盘。
- **Android 原生 APK（Tauri v2）**：定制雕塑感自适应图标（Adaptive Icon，支持圆形/方圆形/水滴形裁切）、底部导航与安全区适配、同时也支持离线 PWA 安装及系统「分享到 Forma」接收（Web Share Target）。
- **5 套设计师主题 + 插件主题系统**：Alabaster 陶瓷白、Nordic 极光蓝、Matcha 和风茶、Amber 暖羊皮、Cobalt 暗夜钴，支持亮/暗模式自由组合。

### 6. 灵活部署与 4 大可插拔同步引擎
- **自建服务同步（`@forma/plugin-sync-server`）**：同一份 `apps/server` 可部署云服务器或家用电脑，默认双栈 `[::]` 原生支持 **IPv6 + IPv4**，并内置 WebDAV / MCP / Plugin 免 CORS 代理。
- **Git 同步（`@forma/plugin-sync-git`）**：可读 JSON + Markdown 同步至 GitHub 私有仓库（纯前端/安卓免服务端直连）或本机 `git`。
- **WebDAV 同步（`@forma/plugin-sync-webdav`）**：兼容坚果云、Nextcloud、Alist。
- **Obsidian 双向笔记同步（`@forma/plugin-sync-obsidian`）**：一键导入本地 `.md` 知识库并反向导出带 YAML 头的错题/闪卡/记忆。

---

## 快捷操作

- **`Ctrl + K` / `Cmd + K`**：全局命令面板（跳转页面、切换主题/思考模式、同步、搜索历史会话）
- **`Ctrl + B` / `Cmd + B`**：折叠/展开桌面侧栏
- **`Alt + Space`**（Windows 原生端）：全局快捷唤起/隐藏 Forma
- **拖放 & 粘贴学习**：截图粘贴（`Ctrl + V`）或拖入 `.pdf` / `.md` / `.py` / `.ts` 等文档直接交互式分析

---

## 快速开始

### 1. 直接下载安装包（推荐）
前往 [GitHub Releases](https://github.com/canfengplaeir/forma/releases) 下载最新版本的：
- **Windows**：`Forma_*_x64-setup.exe` 或 `.msi`
- **Android**：`Forma-android-arm64.apk`（详见 [Android 安装指南](./docs/ANDROID.md)）

### 2. 本地源码开发

```bash
npm install
npm run dev
```

- 前端：`http://localhost:5173`（无需 API Key 即可点击「体验 Intelligent UI 离线交互演示」体验全部 15 个组件）
- 服务端：`http://localhost:8787`（双栈监听 `[::]`）

### 3. 单进程生产运行（云服务器 / 家用电脑 IPv6）

```powershell
# Windows 本机一键 IPv6 启动
.\scripts\start-ipv6.ps1
```

```bash
# 云服务器 Docker Compose 部署（先复制 .env.example 为 .env）
docker compose up -d --build
```

### 4. 构建原生端与测试

```bash
npm run build && npm test && npm run typecheck

# Windows 原生打包（需 Rust + WebView2）
npm run build:windows --workspace=@forma/desktop

# Android 原生打包（需 Android SDK / NDK）
npm run android:init --workspace=@forma/desktop
npm run build:android --workspace=@forma/desktop
```

---

## 目录结构

```text
forma/
├── packages/
│   ├── core/              # 数据模型、14 组件 Zod Schema、流式解析器、DeepSeek V4 引擎、FSRS、Manifest v2 插件 & MCP 协议、主题与学习统计
│   └── ui-engine/         # 14 大内置交互组件（含 Diagram & CodeLab）、安全数学求值器、CSP 全屏沙箱、插件渲染桥
├── plugins/
│   ├── sync-server/       # 自建服务（IPv4/IPv6/云服务器）同步插件
│   ├── sync-git/          # Git 同步插件（GitHub API / 本机 Git）
│   ├── sync-webdav/       # WebDAV 同步插件（坚果云 / Nextcloud / Alist）
│   └── sync-obsidian/     # Obsidian 本地 Markdown 双向同步插件
├── apps/
│   ├── server/            # Hono 双栈 IPv6 自托管服务端 + WebDAV/MCP/Plugin CORS 代理
│   ├── web/               # React 19 + Vite + Tailwind v4 + Motion 懒加载响应式桌面/安卓 PWA 前端
│   └── desktop/           # Tauri v2 无边框 Windows 桌面端 + Android 原生打包壳
├── docs/                  # 插件开发指南（PLUGINS.md）、Android 安装指南（ANDROID.md）
└── examples/plugins/      # 示例社区插件包（.forma-plugin.json）
```

## License

MIT
