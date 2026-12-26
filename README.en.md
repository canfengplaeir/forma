# Forma

**Forma** is an open-source, cross-platform (**Windows + Android**), local-first **Intelligent UI personal assistant & interactive learning studio**.

Inspired by ChatGPT's Intelligent UI, Forma goes beyond static walls of text: models stream interactive micro-apps, guided walkthroughs, flowcharts, code labs, flashcards, quizzes, and sandboxed HTML/Canvas simulations inline inside chat — persisting every state change into your Workspace, FSRS review queue, study heatmap, and Error Notebook.

[中文文档](./README.md) · [Plugin & MCP Guide](./docs/PLUGINS.md) · [Android Guide](./docs/ANDROID.md) · [Contributing](./CONTRIBUTING.md)

## Highlights

- **14 Built-in Intelligent UI Widgets + Error Isolation**
  - `checklist`, `quiz`, `flashcard` (3D flip + FSRS + TTS), `slider-calc` (zero-`eval` formula engine), `chart`, `timeline`, `compare`, `mindmap`, `pomodoro`, `steps`, `habit`, **`diagram`** (offline topological SVG architecture/flowchart renderer), **`code-lab`** (CSP-sandboxed JS runner with automated test assertions), and **`sandbox`** (strict CSP HTML/Canvas/SVG mini-apps with fullscreen mode).
  - Every widget is wrapped in its own React `ErrorBoundary` so malformed JSON or third-party plugin errors never crash a chat.
- **Manifest v2 Plugin Platform & MCP Bridge**
  - Dedicated `PluginCenter` with 8 official one-click plugins (`/cornell`, `/vocab`, `/dict`, `/wiki`, `/algo`, `/decide`, `/kanban`, `/ddl`), auto-generated settings forms, live declarative tool debugger, URL/JSON importer, and Developer Studio.
  - Async `window.forma` v2 RPC bridge with 7 granular permissions and synced non-secret settings + local-only secrets.
  - Streamable HTTP **Model Context Protocol (MCP)** client (direct or via `/api/mcp/proxy`) seamlessly integrated into DeepSeek V4 tool calling.
- **Learning Studio Pro & Organization**
  - 12-week synced Study Activity Heatmap, streak tracker, Weak-Topic Radar with 1-click drill CTA, Anki `.tsv`/`.csv` bulk import & export, searchable Flashcard Library, Conversation Tags, and Starred Insights.
- **First-Class DeepSeek V4 / V4.1 Support**
  - Built for **`deepseek-flash`** (1M context, native Vision, unified thinking mode) and **`deepseek-v4-pro`**, plus any OpenAI-compatible API (Ollama, OpenRouter, etc.).
  - Static System Prompt prefix + dynamic tail context keeps DeepSeek's automatic Context Cache hit rate high (~98% input discount).
- **Frameless Windows Desktop + Native Android APK (Tauri v2)**
  - Custom frameless glass titlebar with persisted window geometry, `Alt+Space` global toggle, system tray, custom sculpted Adaptive Android Icons, and 5 Designer Studio Themes (`alabaster`, `nordic`, `matcha`, `amber`, `cobalt`) + plugin-contributed themes.
- **4 Pluggable Sync Backends + Dual-Stack IPv6 Self-Hosting**
  - Self-Hosted Dual-Stack `[::]` IPv6 Server (`@forma/plugin-sync-server`), GitHub/Local Git (`@forma/plugin-sync-git`), WebDAV (`@forma/plugin-sync-webdav`), and Obsidian Markdown Vault (`@forma/plugin-sync-obsidian`).

## Quick Start

Download pre-built Windows installers (`.exe`/`.msi`) and signed Android APKs (`Forma-android-arm64.apk`) from [GitHub Releases](https://github.com/canfengplaeir/forma/releases), or run locally:

```bash
npm install
npm run dev
```

Open `http://localhost:5173` and click **"体验 Intelligent UI 离线交互演示"** to explore all 14 widgets offline without an API key.

For self-hosted production (Cloud VPS Docker or Home PC IPv6), copy `.env.example` to `.env` and run `docker compose up -d --build` or `.\scripts\start-ipv6.ps1`.

## License

MIT
