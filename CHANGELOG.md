# Changelog

All notable releases of **Forma** (Open-Source Intelligent UI Personal Assistant & Learning Studio for Windows & Android).

---

## [1.4.1] — Fix Immediate Startup Crash on Windows & Android
- **Fixed Cross-Platform Startup Crash (`exit code 101`)**: Removed the invalid `"plugins.notification"` map from `apps/desktop/src-tauri/tauri.conf.json` (`tauri-plugin-notification` 2.8.1 expects unit `()` plugin config and panicked during `PluginInitialization("notification")` at app launch on both Windows and Android). Android monochrome notification icon (`ic_stat_forma`) and accent color (`#2563EB`) continue to be applied cleanly per notification via `tauriBridge.ts`.
- **Regression Guard**: Added a Rust unit test asserting `tauri.conf.json` never sets a map under `plugins.notification`, and verified the built Windows Tauri binary launches cleanly without panicking and self-heals legacy poisoned WebView2 Service Worker caches.

## [1.4.0] — Windows White-Screen Self-Heal, Unified Brand Icons & Flagship Mobile UI Redesign
- **Fixed Windows (and Android) Upgrade White-Screen Bug (3-Layer Self-Healing Fix)**:
  - Root-caused to Tauri v2's `http://tauri.localhost/` secure context registering the PWA `sw.js` Service Worker, which froze old `index.html` and permanently cached Tauri SPA-fallback HTML under `.js`/`.css` MIME types on upgrade.
  - Added Rust `forma-sw-cleanup` `js_init_script` plugin (`apps/desktop/src-tauri/src/lib.rs`) to self-heal already-bricked Windows & Android installs before module scripts execute — with **zero** IndexedDB/API-key data loss; upgraded `sw.js` (`forma-pwa-v3`) to self-destruct inside Tauri and guard static caches against HTML responses; gated PWA SW registration out of Tauri in `main.tsx`.
- **Complete Cross-Platform Brand & Icon Overhaul (Zero Leftover Tauri/NSIS/Android Default Icons)**:
  - Redesigned the Forma mark as a crisp, de-AI **Architectural Geometric "F" Monogram** (no AI sparkle cliché, resolution-aware analytical AA + supersampling) unified identically across SVG (`FormaLogo.tsx`, `favicon.svg`) and raster pipelines (`scripts/generate-icons.mjs`).
  - Upgraded `icon.ico` to spec-compliant 32bpp uncompressed BMP/DIB (`16, 24, 32, 48, 64, 128`) + PNG (`256×256`), added all Windows Store/AppX logos + `icon.icns`, generated 24-bit branded **NSIS & WiX installer icons and wizard artwork** (`nsis-header.bmp`, `nsis-sidebar.bmp`, `wix-banner.bmp`, `wix-dialog.bmp`), and configured `bundle.windows.nsis` & `bundle.windows.wix` in `tauri.conf.json`.
  - Upgraded `scripts/patch-android-manifest.mjs` to delete stale `drawable-v24/ic_launcher_foreground.xml` & `.webp` templates, wire `android:roundIcon`, generate **Android 13+ Material You monochrome icons**, branded **Android 12+ SplashScreen themes**, and monochrome notification icon `ic_stat_forma`. Added opaque `180×180` `apple-touch-icon.png` and `favicon.ico` for Web/PWA.
- **Flagship Mobile & Desktop UI Redesign (Visually Verified Across `390×844`, `360×800` & `1280×800`)**:
  - **Unified Single Mobile Header**: Eliminated the 95px double stacked mobile headers on Chat and duplicate `<h1>` headers across Settings, Study, Workspace, and Plugins; suppressed narrow-window Windows double headers.
  - **Mobile Bottom-Anchored Composer & Native `<MobileSheet>`**: Composer stays thumb-anchored at the bottom even on empty chat with a balanced 2×2 starter grid, Voice-Mic-to-Send morphing button, and portaled native bottom sheets (`z-[75]`) with pill toggle switches (zero off-top clipping, zero bleed-through). Desktop popovers dynamically measure viewport bounds to avoid clipping.
  - **Markdown Tables, Code Blocks & Widgets**: Wide GFM tables now scroll cleanly horizontally instead of exploding vertically; code blocks restored crisp padding + mobile-friendly Copy buttons; `WidgetShell` locks `[Icon + Title]` without stranding icons.
  - **Action-First Study View & Clean Secondary Views**: Put Flashcard Review Deck immediately above the fold on mobile with a 1-line KPI strip, fixed CJK `font-mono` SimSun serif fallback (`tabular-nums`), fixed 2-line broken CJK Settings/Plugins tabs, hid desktop `Ctrl K` in mobile drawer, and upgraded mobile touch targets to 40–48px.
- **26+ Core, Sync, Native Desktop & Mobile Bug Fixes**:
  - **Native Desktop**: Added desktop-only `tauri-plugin-single-instance`, fixed frameless titlebar double-click maximize conflict, clamped restored window bounds to monitor work area with debounced writes & tray-quit workspace flush, moved default shortcut to `Alt+Shift+Space`, and hardened `storage.rs`/`vault.rs` with async `spawn_blocking`, mutex+retry atomic writes, and `export_subfolder` path-traversal rejection.
  - **Sync & Storage**: Fixed `parseWorkspaceFromCanonicalJson` dropping 4 collections (`pluginSettings`, `mcpServers`, `studyActivity`, `promptTemplates`), added GitHub Blobs API fallback for >1 MB sync files, fixed `runSync` clobbering concurrent local edits, added server write serialization + atomic rename, monotonic per-day `studyActivity` merge, and hardened hydration/import with `normalizeWorkspaceSnapshot`.
  - **Widgets, Tools & Providers**: Fixed `iui:code-lab` self-blocking CSP, fixed Pomodoro Pause resetting countdown to 25:00 + `AudioContext` leak, fixed `-x^2` operator precedence & mobile scroll trap in `MathPlotWidget`, fixed `ChartWidget` tap tooltips & negative datasets, fixed MCP first-connect auth race & Plugin Live Tool Debugger `{}` args, fixed Android Obsidian routing (`isTauriDesktop()`), fixed `127.0.0.1` local Ollama API-key exemption, SSE EOF tail flush & `json.error`, Android `selectionchange` bar, `visualViewport` keyboard height, and Android Back handling.

## [1.3.0] — De-AI Editorial Visual Overhaul & Deep Usability Fixes
- **Complete Visual Refinement (Zero AI-Slop Aesthetics)**: Removed dot-grid/neon radial background glows, rainbow pastel icon squares, glossy gradient widget headers, `✨` emoji buttons, and developer-jargon copywriting across every view. Unified all views, user bubbles, widgets, and popovers onto semantic Studio Theme CSS variables (`--forma-bg`, `--forma-sidebar`, `--forma-surface`, `--forma-surface-2`) for calm, Apple/Linear/Claude-grade clarity.
- **Optically Centered Empty Chat**: Greeting, composer, and 4 quiet starter pills now sit naturally centered on new conversations and glide seamlessly to the bottom once chatting starts.
- **Critical Usability & Bug Fixes**:
  - **Chinese/Japanese IME Composition Guard**: Fixed Enter-to-send accidentally firing while confirming IME composition (`isComposing` / `keyCode === 229`), plus added `Escape` / `Ctrl+Enter` shortcuts when editing sent messages.
  - **Fixed Custom OpenAI-Compatible / Ollama Model Switcher**: Model popover now shows and edits custom model names without overwriting custom `baseUrl` / `providerId`.
  - **Safe 2-Click Conversation Delete & Orphan Tag Reset**: Prevents accidental 1-click deletion of conversations and auto-resets sidebar tag filter when the last tagged conversation is deleted.
  - **StudyView Upgrades**: Added Error Note deletion (`deleteErrorNote`) and **Practice Ahead («提前练习全部卡片»)** mode when today's FSRS queue is complete.
  - **Clean Desktop Titlebar & Mobile Overflow Fix**: Removed duplicated sync/theme controls from `DesktopTitlebar` and fixed wide KaTeX equations overflowing 360px Android viewports.
  - **Clearer API Diagnostics**: Friendly Chinese error messages for HTTP 401/403/404 and network errors in Settings API tester.

## [1.2.0] — Permanent Android Release Signing & Deep Bug-Fix Sweep
- **Permanent Android APK Release Signing (Fixes Upgrade Signature Conflicts)**: Configured a persistent 25-year RSA-2048 PKCS12 release keystore stored securely in GitHub Actions Secrets (`ANDROID_KEYSTORE_BASE64`), deterministic `arm64` release APK selection, stale `META-INF` cleanup, Android 11–15+ page alignment (`zipalign -P 16` / `-p 4`), full **v1 + v2 + v3 signing**, mandatory **`apksigner verify --verbose --print-certs`** CI gate, `.sha256` checksum publishing, and strictly monotonic `versionCode` patching in `tauri.properties` — enabling seamless in-place APK upgrades on Android without losing user data. Also upgraded local `scripts/build-android.ps1` with persistent signing.
- **Fixed Declarative Plugin Server Proxy Contract**: Fixed `url` vs `targetUrl` field mismatch between `agentTools.ts` and `apps/server` `/api/plugin/fetch`.
- **Fixed Self-Hosted PDF.js Worker Loading & Stream Cancellation**: Added `.mjs`, `.wasm`, and `.webp` MIME types + strict static path containment in `apps/server`, and forwarded `c.req.raw.signal` in `/api/chat` so Stop Generation cancels upstream DeepSeek requests cleanly.
- **Hardened Streaming Widget Parser**: Added interior trailing-comma JSON repair plus indented and 4-backtick (` ````iui:... `) fence support for complex sandboxes.
- **Fixed Study Heatmap, Fork State, Mobile Selection Bar & Sandbox Theming**: Quiz submissions now properly credit the Study Activity Heatmap; conversation forking now preserves all interactive widget states; floating text-selection bar flips below near the top edge so it never clips; sandboxed widgets & plugins now dynamically inherit active Studio Theme CSS colors.

## [1.1.0] — Calm Clarity UI Redesign & General-Purpose Chat Upgrade
- **Plan B Minimalist Navigation (Chat-First)**: Removed mobile bottom tab dock for full-height distraction-free chat; promoted **工作台 / 学习库 / 插件与 MCP** to quiet sidebar utility links and tucked **设置 / 同步 / 主题** into a clean sidebar footer, with 1-click `← 返回对话` navigation.
- **Level-1 Clean Composer, Level-2 Progressive Menus**: Distilled the 11-control composer bar down to 3 calm primary elements (`+` attach/prompt/knowledge menu, unified `Model & Mode` capsule popover, and Send), plus a serene time-of-day greeting welcome screen and clean `···` menus for conversation & message actions.
- **General-Purpose AI Chat First**: Added **「智能按需」 vs 「纯净聊天」** (`chatUiMode: 'auto' | 'plain'`, zero widget schemas in plain mode for ultra-fast, low-token general & Ollama chat), **Global Custom Instructions**, **Lightweight Code Syntax Highlighting** (zero-dependency XSS-safe tokenizer), and **Smart Auto Conversation Titles**.
- **Image Compression & History Image Folding**: Automatically compresses attached photos/screenshots client-side (max 1600px JPEG 0.82) and folds older image turns beyond the latest 2 turns to save bandwidth, storage, and tokens.
- **Effortless Learning Micro-UX**: Added **Floating Text-Selection Bar** on assistant replies (追问 / 存闪卡 / 记记忆), one-click **「全部收入学习库」** button on `iui:flashcard`, inline **Flashcard Editing** in StudyView, and a clean 4-card **Sync Backend Selector** in Settings.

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
