# Forma

[English README](./README.en.md) · [贡献与插件开发指南](./CONTRIBUTING.md)

**Forma** 是一个开源、跨平台、本地优先（Local-First）的 **Intelligent UI 个人助手与交互式学习工作台**。

受到 ChatGPT Intelligent UI 的启发，Forma 不只输出静态文字，而是让大模型按需在对话中流式构建**可交互的微组件与隔离沙箱画布**，并将交互结果持久化沉淀为你的个人工作台、FSRS 复习卡组与自动错题本。

---

## 核心特性

- **双层 Intelligent UI 渲染引擎（`@forma/ui-engine`，内置 12 个组件 + 插件扩展）**
  - **11 个高频声明式组件**：任务清单（`checklist`）、随堂测验（`quiz`）、3D 翻转 FSRS 闪卡（`flashcard`）、安全公式滑块估算器（`slider-calc`）、响应式图表（`chart`）、学习路线/时间轴（`timeline`）、多维对比矩阵（`compare`）、交互思维导图（`mindmap`）、专注番茄钟（`pomodoro`）、分步防剧透推导（`steps`）、习惯打卡追踪器（`habit`）。
  - **隔离交互沙箱（`sandbox`）**：通过严格 CSP + `sandbox="allow-scripts"` `iframe` 本地安全运行模型生成的 HTML/Canvas/SVG 交互演示，支持全屏沉浸体验。
  - **本地 PDF/笔记知识库 & 语音速记**：离线懒加载解析 PDF、Markdown 与代码文档，内置中文二元分词 BM25 本地检索，支持一键生成复习套件（思维导图 + 测验 + 闪卡）与浏览器语音听写提问。
  - **双向状态回写、全局待办聚合与一键钉选**：勾选任务、提交测验错题、评分闪卡均持久化保存并自动回传给 AI 上下文；工作台自动聚合所有未完成待办；任意组件可钉选到工作台长期使用。
- **原生适配最新 DeepSeek V4 / V4.1 API**
  - 默认支持 **`deepseek-flash`**（DeepSeek-V4.1-Flash，1M 上下文、**原生图像识别**、思考/非思考双模式）与 **`deepseek-v4-pro`**，也兼容任意 OpenAI 格式接口（Ollama / OpenRouter 等）。
  - 支持 `thinking` 开关、`reasoning_effort` 调节、`reasoning_content` 思考链折叠展示与截图粘贴/拍题识图。
  - 静态 System Prompt 前缀 + 动态上下文后置，最大化命中 DeepSeek 自动上下文缓存（Cache Hit）。
- **灵活部署与可插拔跨端同步（Windows + Android）**
  - **纯本地模式**：零服务端，浏览器 / 安卓 PWA / Tauri 原生端直连模型 API，数据存本地 IndexedDB。
  - **自建服务同步插件（`@forma/plugin-sync-server`）**：同一份 `apps/server` 既可部署在云服务器，也可跑在自己电脑上，默认双栈监听 `[::]` 原生支持 **IPv6 + IPv4**，带 Bearer Token 鉴权。
  - **Git 同步插件（`@forma/plugin-sync-git`）**：所有数据以人类可读的纯文本 JSON + Markdown 存储，支持纯浏览器/安卓直连 GitHub 私有仓库，或调用本机/云服原生 `git` 自动提交推送。
  - **WebDAV 同步插件（`@forma/plugin-sync-webdav`）**：兼容坚果云、Nextcloud、Alist，内置服务端免 CORS 代理。
  - **Obsidian / 本地 Markdown 笔记库插件（`@forma/plugin-sync-obsidian`）**：一键将本地 `.md` 笔记导入 BM25 知识库，并将错题本、闪卡与记忆反向导出为带 YAML 头的 Markdown。
  - **无感自动同步 + 5 大场景模式**：支持编辑防抖静默同步与切窗自动拉取；支持在「全能助手 / 费曼导师 / 编程教练 / 个人管家 / 考前突击」间秒切，且零破坏 DeepSeek 静态前缀缓存。
  - **原生跨端打包（`apps/desktop` · Tauri v2）**：支持一键打包 Windows 桌面安装包与 Android APK（自带 GitHub Actions CI 与自动 Release 工作流）。

---

## 快捷操作与交互亮点

- **`Ctrl + K` / `Cmd + K`**：全局快捷命令面板（秒切页面、切换主题/深度思考、触发同步、检索历史会话）。
- **`Ctrl + B` / `Cmd + B`**：一键折叠/展开桌面侧栏，进入沉浸式阅读与学习。
- **拖放 & 粘贴学习**：直接把题目截图（`Ctrl + V`）或学习文档/代码文件（`.md` / `.txt` / `.py` / `.ts` / `.json`）拖进对话窗即可分析并生成交互式讲解。
- **沉浸全屏沙箱**：点击 `sandbox` 画布右上角全屏按钮，支持在桌面端与安卓手机上全屏操作物理/数学/算法交互动画。

---

## 快速开始

### 1. 安装与本地开发

```bash
npm install
npm run dev
```

- 前端开发地址：`http://localhost:5173`（支持直接点击「体验 Intelligent UI 离线交互演示」，无需配置 API Key 即可试玩全部组件）
- 服务端默认地址：`http://localhost:8787`（已双栈绑定 `[::]`）

### 2. 单进程生产运行（云服务器 / 家用电脑 IPv6）

**方式 A：Windows 本机 IPv6 一键启动**

```powershell
# 自动构建并双栈监听 [::]:8787，自动打印本机 IPv6 地址与访问令牌
.\scripts\start-ipv6.ps1
```

**方式 B：云服务器 Docker Compose 一键部署**

```bash
# 在同目录创建 .env 填入 FORMA_AUTH_TOKEN 与可选 DEEPSEEK_API_KEY
docker compose up -d --build
```

**方式 C：手动 Node 启动**

```bash
npm run build
$env:FORMA_AUTH_TOKEN="your-secret-token"
$env:DEEPSEEK_API_KEY="sk-your-deepseek-key"   # 可选
npm start
```

启动后控制台会自动打印本机的 **LAN IPv4** 和 **公网 IPv6** 访问地址（例如 `http://[240e:...]:8787`），安卓手机打开该地址即可直接使用，并可通过浏览器「添加到主屏幕」作为 PWA 安装。

### 3. 打包原生 Windows 桌面端 / Android APK（Tauri v2）

```bash
# Windows 桌面端开发与打包（需要已安装 Rust 工具链与 WebView2）
npm run dev:windows --workspace=@forma/desktop
npm run build:windows --workspace=@forma/desktop

# Android 端初始化与打包（需要安装 Android SDK / NDK 并配置 ANDROID_HOME、NDK_HOME）
npm run android:init --workspace=@forma/desktop
npm run build:android --workspace=@forma/desktop
```

### 4. 运行测试与类型检查

```bash
npm test
npm run typecheck
```

---

## 目录结构

```text
forma/
├── packages/
│   ├── core/              # 数据模型、IUI Zod Schema、流式解析器、DeepSeek V4 引擎、FSRS、插件 SDK
│   └── ui-engine/         # 7 大内置交互组件 + 安全数学求值器 + 严格 CSP 全屏沙箱画布
├── plugins/
│   ├── sync-server/       # 自建服务（IPv4/IPv6/云服务器）同步插件
│   ├── sync-git/          # Git 同步插件（GitHub API / 本机 Git）与文本编解码器
│   └── sync-webdav/       # WebDAV 同步插件（坚果云 / Nextcloud / Alist）
└── apps/
    ├── server/            # Hono 双栈 IPv6 自托管服务端 + WebDAV 代理 + 静态前端托管
    ├── web/               # React 19 + Vite + Tailwind v4 + Motion 响应式桌面/安卓 PWA 前端
    └── desktop/           # Tauri v2 Windows 桌面端与 Android 原生打包壳
```

## License

MIT
