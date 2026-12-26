# Contributing to Forma

Thank you for your interest in contributing to **Forma**! Forma is designed from day one as a modular, plugin-first open-source Intelligent UI personal assistant and interactive learning studio.

## Monorepo Layout

- `packages/core` (`@forma/core`): Types, Zod widget schemas, incremental streaming IUI parser, DeepSeek V4/V4.1 API client, FSRS scheduler, bilingual BM25 retriever, and Plugin SDK.
- `packages/ui-engine` (`@forma/ui-engine`): Built-in Intelligent UI widgets, safe math evaluator, hardened CSP sandbox iframe, and dynamic plugin widget dispatcher.
- `plugins/*`: Official pluggable sync adapters (`sync-server`, `sync-git`, `sync-webdav`, `sync-obsidian`).
- `apps/server` (`@forma/server`): Dual-stack IPv6/IPv4 Hono server with Git/Obsidian/WebDAV bridges and static PWA hosting.
- `apps/web` (`@forma/web`): React 19 + Tailwind CSS v4 + Motion responsive web/mobile PWA.
- `apps/desktop` (`@forma/desktop`): Tauri v2 native wrapper for Windows & Android.

## Development Workflow

```bash
npm install
npm run dev        # Starts web (:5173) + dual-stack server (:8787)
npm run build      # Compiles all 8 workspaces
npm test           # Runs unit & server integration tests
npm run typecheck  # Strict TypeScript check across all workspaces
```

## Authoring a Sync Plugin (`SyncPlugin`)

Implement `SyncPlugin<TConfig>` from `@forma/core` and use `mergeWorkspaces()` for conflict-free LWW merging:

```ts
import { mergeWorkspaces, type SyncPlugin } from '@forma/core';

export const mySyncPlugin: SyncPlugin<MyConfig> = {
  id: 'sync-custom',
  name: 'My Cloud Sync',
  description: 'Syncs Forma workspace with my custom backend',
  async testConnection(config) {
    return { ok: true, message: 'Connected' };
  },
  async sync(local, config) {
    const remote = await fetchRemote(config);
    const { merged, pulledCount, pushedCount } = mergeWorkspaces(local, remote);
    await uploadRemote(config, merged);
    return { merged, pulledCount, pushedCount, syncedAt: new Date().toISOString() };
  },
};
```

## Authoring an Intelligent UI Component Plugin (`ComponentPlugin`)

Register a custom React widget and its LLM prompt instructions via `PluginRegistry`:

```ts
formaPluginRegistry.registerComponent({
  id: 'forma-plugin-kanji',
  name: 'Kanji Stroke Card',
  widgetType: 'kanji',
  promptInstruction: 'Emit {"char":"形","meaning":"form"} inside ```iui:kanji',
  renderer: MyKanjiWidget,
});
```

Forma automatically appends `promptInstruction` to the static system prompt and routes `iui:kanji` blocks to `MyKanjiWidget`.

## Pull Requests

Please ensure `npm run build && npm test && npm run typecheck` pass before opening a PR.
