# Changelog

All notable releases of **Forma** (Open-Source Intelligent UI Personal Assistant & Learning Studio for Windows & Android).

---

## [1.0.0] — Flagship Cross-Platform Release
- **Mobile & PWA Polish**: Made conversation tag pills, Markdown Export, and Print/PDF accessible on Android & mobile viewports; synced Android status-bar `theme-color` live with the active Studio Theme; bumped PWA Service Worker cache (`forma-pwa-v2`) to guarantee fresh sculpted icons on upgrade.
- **Shortcuts & Gestures Cheat Sheet**: Added quick-reference desktop shortcuts and Android gestures guide in Settings.
- **Documentation**: Complete `CHANGELOG.md`, updated `README.md`, `README.en.md`, `docs/PLUGINS.md`, and `docs/ANDROID.md`.

## [0.9.0] — Conversation Branching & Ctrl+K Superpowers
- **Conversation Branch / Fork**: Fork any conversation from any assistant turn into an independent sibling branch to explore alternative derivations or approaches.
- **Ctrl+K Global Command Palette Superpowers**: Search and invoke Prompt Templates, switch Studio Themes, switch Multi-Provider Profiles, and jump directly to Starred Insights.
- **DeepSeek Context Cache Telemetry**: Display live Context Cache Hit `%` and token usage breakdown per reply.
- **Theme Plugin Starter**: Added 4th Developer Studio starter template (`theme`) for authoring shareable Studio Theme plugins.

## [0.8.0] — Plugin Ecosystem Pro & Android Share Target
- **10 Official Manifest v2 Plugins**: Added **Cloze Study Drill (`/cloze`)** and **Daily Reflection Journal (`/journal`)** alongside Cornell Notes, Vocab Studio, Live English Dictionary, Headless Wikipedia, Algo Trace, Decision Matrix, Kanban, and Countdown.
- **One-Click Plugin Bundle Export**: Export all installed plugins as a single `.forma-plugin.json` registry bundle for backup or sharing.
- **Declarative Tool Server CORS Proxy**: Per-tool `useServerProxy` toggle routing requests through self-hosted Forma Server `POST /api/plugin/fetch`.
- **Android Web Share Target**: Added PWA `share_target` manifest & query receiver (`?share_title=&share_text=&share_url=`).

## [0.7.0] — Interactive Math Function Plotter, Prompt Library & Multi-Provider Profiles
- **15th Built-in Widget (`iui:math-plot`)**: Offline zero-`eval` 2D Cartesian function plotter with interactive parameter sliders, crosshair `(x, y)` coordinate readout, vertical asymptote handling, zoom/pan/reset, SVG export, and Ask-AI analysis.
- **Synced Prompt Template Library**: 6 curated starter templates + custom synced templates accessible in Workspace and Chat Composer.
- **Multi-Provider Profiles**: Save and 1-click switch between DeepSeek, local Ollama, SiliconFlow, OpenRouter, and custom APIs without overwriting API keys (kept strictly device-local).
- **Print / Save as PDF Study Handouts**: Dedicated `@media print` styling for clean paper/PDF exports.

## [0.6.0] — Stability, Performance & Desktop Geometry Persistence
- **Error Isolation**: Root React `ErrorBoundary` + per-widget `WidgetErrorBoundary` isolating malformed JSON or plugin crashes.
- **Route Code-Splitting**: Lazy-loaded `WorkspaceView`, `StudyView`, and `SettingsView` keeping initial bundle trim (< 400 kB) for fast Android cold start.
- **Windows Window State Memory**: Native Tauri v2 persistence of window size and maximized state (`window_state.json`, desktop-only `#[cfg(desktop)]`).

## [0.5.0] — Architecture Diagrams, Code Lab & Organization
- **2 New Built-in Widgets**: Offline topological SVG **`iui:diagram`** (zoom, SVG export, click-node follow-up) and CSP-sandboxed JavaScript **`iui:code-lab`** with automated test assertions.
- **Conversation Tags & Starred Insights**: Tag filtering in sidebar, message bookmarking, and Workspace Starred Insights aggregator.
- **Server Plugin Fetch Proxy**: Added `POST /api/plugin/fetch` with protocol validation.

## [0.4.0] — Studio Themes & Learning Studio Pro
- **5 Designer Studio Themes + Theme Plugin System**: `Alabaster`, `Nordic`, `Matcha`, `Amber`, and `Cobalt` with dynamic CSS variables and live Theme Swatch Gallery.
- **Learning Studio Pro**: 12-week synced Study Activity Heatmap, study streak tracker, Weak-Topic Radar with 1-click drill CTA, Flashcard TTS audio read-aloud, Anki `.tsv`/`.csv` bulk import & export, and searchable Flashcard Library.

## [0.3.0] — Brand-New Sculpted Icon, Android Adaptive Icons & MCP Bridge
- **Custom Sculpted Forma Icon**: Redesigned multi-resolution desktop/PWA icons + full Android Adaptive Icons (`mipmap-anydpi-v26/ic_launcher.xml` + all densities replacing default Tauri icons) + matching vector `FormaLogo`.
- **Model Context Protocol (MCP) Bridge**: Streamable HTTP / JSON-RPC 2.0 client (`initialize`, `tools/list`, `tools/call`) with optional `/api/mcp/proxy` CORS forwarding seamlessly integrated into DeepSeek V4 tool calling.

## [0.2.0] — Frameless Windows Desktop, 15 UI Bug Fixes & Manifest v2 Plugin Platform
- **Frameless Windows Desktop**: Custom glass `DesktopTitlebar` (`decorations: false`, native drag/double-click maximize, Win11 caption controls, Command Center trigger).
- **15 UI & Logic Fixes**: Portaled `GlassSelect` / modals / full-screen sandbox to `document.body`, CSS Grid 3D flashcard overflow fix, StrictMode Pomodoro fix, SVG gradient `useId()` isolation, debounced workspace writes.
- **Manifest v2 Plugin Platform**: `PluginCenter` with 8 official plugins, `window.forma` v2 async RPC bridge, 7 granular permissions, synced settings + local secrets, and live declarative tool debugger.

## [0.1.0] — Initial Cross-Platform Release
- Initial open-source release of **Forma** with DeepSeek V4 / V4.1 streaming + thinking + Vision, 12 built-in Intelligent UI widgets, FSRS spaced repetition, Error Notebook, local BM25 PDF/Markdown Knowledge Base, 4 sync plugins (Dual-Stack IPv6 Server, Git, WebDAV, Obsidian), and Tauri v2 Windows + Android builds.
