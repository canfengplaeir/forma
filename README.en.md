# Forma

**Forma** is an open-source, cross-platform, local-first **Intelligent UI personal assistant & interactive learning studio** built for **Windows and Android**.

Inspired by ChatGPT's Intelligent UI, Forma goes beyond walls of static text: models dynamically stream interactive micro-apps, guided walkthroughs, flashcards, quizzes, habit trackers, and sandboxed HTML/Canvas simulations inline inside chat — while persisting every state change into your Workspace, FSRS review queue, and Error Notebook.

[中文文档](./README.md) · [Contributing Guide](./CONTRIBUTING.md)

## Highlights

- **12 Built-in Intelligent UI Components + Plugin Architecture**
  - `checklist` (bidirectional task writeback + Workspace global aggregator), `quiz` (auto Error Notebook), `flashcard` (3D flip + FSRS spaced repetition), `slider-calc` (safe zero-`eval` formula evaluator), `chart`, `timeline`, `compare`, `mindmap` (click any node to ask AI to dive deeper), `pomodoro` (SVG ring + WebAudio chime), `steps` (spoiler-free step-by-step KaTeX derivations), `habit` (daily streak tracker), and `sandbox` (strict CSP offline HTML/SVG/Canvas mini-apps with fullscreen mode).
- **First-Class DeepSeek V4 / V4.1 Support**
  - Built for **`deepseek-flash`** (`DeepSeek-V4.1-Flash`, 1M context, native Vision for screenshots/problem photos, unified thinking mode) and **`deepseek-v4-pro`**, plus any OpenAI-compatible API (Ollama, OpenRouter, etc.).
  - Static System Prompt prefix + dynamic tail context keeps DeepSeek's automatic Context Cache hit rate high (~98% input discount), even when switching among the 5 built-in Studio Personas.
- **Local PDF & Markdown Knowledge Base + Voice Input**
  - Lazy-loaded client-side PDF parsing (`pdfjs-dist`), Markdown/code ingestion, bilingual Chinese/English BM25 local retrieval, one-click study suite generation, and Web Speech voice dictation.
- **4 Pluggable Sync Engines + Dual-Stack IPv6 Self-Hosting**
  - **Self-Hosted Server (`@forma/plugin-sync-server`)**: Dual-stack `[::]` IPv6 + IPv4 Hono server (runs on a Cloud VPS via Docker Compose or your own Windows PC via `scripts/start-ipv6.ps1`).
  - **Git Sync (`@forma/plugin-sync-git`)**: Human-readable JSON + Markdown synced via GitHub API (serverless on Android/Web) or native host `git`.
  - **WebDAV Sync (`@forma/plugin-sync-webdav`)**: Compatible with Jianguoyun, Nextcloud, and Alist (with optional server CORS proxy).
  - **Obsidian Vault Sync (`@forma/plugin-sync-obsidian`)**: Bidirectional local Markdown vault import & YAML-frontmatter export.
  - Supports debounced background **Auto-Sync** and window-focus pull.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173` and click **"体验 Intelligent UI 离线交互演示"** to explore the widgets without an API key.

For production deployment (Cloud VPS Docker or Home PC IPv6), copy `.env.example` to `.env` and run `docker compose up -d --build` or `.\scripts\start-ipv6.ps1`.

## License

MIT
