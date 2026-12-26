import fs from 'node:fs/promises';
import path from 'node:path';
import type { KnowledgeDoc, WorkspaceSnapshot } from '@forma/core';

const IGNORED_DIRS = new Set(['.git', '.obsidian', '.trash', 'node_modules', 'dist']);

async function scanMarkdownFiles(
  rootDir: string,
  excludeSubdir: string,
  maxFiles = 200,
): Promise<Array<{ relPath: string; fullPath: string; mtimeIso: string }>> {
  const results: Array<{ relPath: string; fullPath: string; mtimeIso: string }> = [];
  const normalizedExclude = excludeSubdir.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').toLowerCase();

  async function walk(currentDir: string) {
    if (results.length >= maxFiles) return;
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      const fullPath = path.join(currentDir, entry.name);
      const relPosix = path.relative(rootDir, fullPath).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        if (normalizedExclude && relPosix.toLowerCase() === normalizedExclude) continue;
        await walk(fullPath);
      } else if (entry.isFile() && /\.(md|markdown)$/i.test(entry.name)) {
        const stat = await fs.stat(fullPath);
        results.push({
          relPath: relPosix,
          fullPath,
          mtimeIso: stat.mtime.toISOString(),
        });
      }
    }
  }

  await walk(rootDir);
  return results;
}

export async function inspectObsidianVault(vaultPath: string) {
  const trimmed = vaultPath.trim();
  if (!trimmed) {
    return { ok: false, message: '请先填写本地 Obsidian / Markdown 笔记库文件夹绝对路径' };
  }
  try {
    const stat = await fs.stat(trimmed);
    if (!stat.isDirectory()) {
      return { ok: false, message: '指定路径不是文件夹' };
    }
    const files = await scanMarkdownFiles(trimmed, 'Forma');
    return {
      ok: true,
      markdownCount: files.length,
      message: `目录有效，共发现 ${files.length} 篇 Markdown 笔记`,
    };
  } catch {
    return { ok: false, message: `找不到目录：${trimmed}` };
  }
}

export async function syncObsidianVault(params: {
  workspace: WorkspaceSnapshot;
  vaultPath: string;
  exportSubfolder: string;
  importMarkdownToKnowledge: boolean;
}): Promise<{
  merged: WorkspaceSnapshot;
  pulledCount: number;
  pushedCount: number;
  syncedAt: string;
  message: string;
}> {
  const vaultRoot = path.resolve(params.vaultPath.trim());
  const stat = await fs.stat(vaultRoot);
  if (!stat.isDirectory()) {
    throw new Error(`笔记库路径不是有效目录：${vaultRoot}`);
  }

  const exportSub = (params.exportSubfolder || 'Forma').replace(/^[/\\]+|[/\\]+$/g, '') || 'Forma';
  const nextKnowledge: Record<string, KnowledgeDoc> = { ...(params.workspace.knowledgeDocs ?? {}) };
  let importedCount = 0;

  // 1. Import `.md` notes from vault into Forma Knowledge Base
  if (params.importMarkdownToKnowledge) {
    const mdFiles = await scanMarkdownFiles(vaultRoot, exportSub, 200);
    for (const file of mdFiles) {
      const content = (await fs.readFile(file.fullPath, 'utf-8')).slice(0, 120_000);
      if (!content.trim()) continue;
      const docId = `obsidian:${file.relPath}`;
      const existing = nextKnowledge[docId];
      if (!existing || Date.parse(file.mtimeIso) > Date.parse(existing.updatedAt)) {
        nextKnowledge[docId] = {
          id: docId,
          title: file.relPath.replace(/\.(md|markdown)$/i, ''),
          sourceType: 'markdown',
          content,
          charCount: content.length,
          tags: ['Obsidian'],
          createdAt: existing?.createdAt ?? file.mtimeIso,
          updatedAt: file.mtimeIso,
        };
        importedCount += 1;
      }
    }
  }

  // 2. Export Forma study assets cleanly into <vaultRoot>/<exportSub>/
  const exportDir = path.join(vaultRoot, exportSub);
  await fs.mkdir(exportDir, { recursive: true });
  const nowIso = new Date().toISOString();

  const activeErrors = Object.values(params.workspace.errorNotes).filter((e) => !e.deletedAt);
  const errorNoteMd = [
    '---',
    'source: forma',
    `updated: ${nowIso}`,
    'tags: [forma, error-notebook]',
    '---',
    '',
    '# Forma 自动错题本',
    '',
    ...(activeErrors.length === 0
      ? ['_暂无错题记录_']
      : activeErrors.map(
          (e) =>
            `## ${e.mastered ? '✅' : '🔴'} [${e.topic}] ${e.question}\n- **我的回答**：${e.userAnswer}\n- **正确答案**：${e.correctAnswer}${
              e.explanation ? `\n- **解析**：${e.explanation}` : ''
            }\n`,
        )),
  ].join('\n');

  const activeCards = Object.values(params.workspace.flashcards).filter((c) => !c.deletedAt);
  const flashcardsMd = [
    '---',
    'source: forma',
    `updated: ${nowIso}`,
    'tags: [forma, flashcards]',
    '---',
    '',
    '# Forma FSRS 记忆闪卡',
    '',
    ...(activeCards.length === 0
      ? ['_暂无记忆闪卡_']
      : activeCards.map(
          (c) =>
            `### [${c.deck}] ${c.front}\n\n${c.back}\n\n> 下次复习：\`${c.dueAt.slice(0, 10)}\` · 已复习 ${c.reps} 次\n`,
        )),
  ].join('\n');

  const activeMemories = Object.values(params.workspace.memories).filter((m) => !m.deletedAt);
  const memoriesMd = [
    '---',
    'source: forma',
    `updated: ${nowIso}`,
    'tags: [forma, memory]',
    '---',
    '',
    '# Forma 个人长期记忆',
    '',
    ...(activeMemories.length === 0
      ? ['_暂无长期记忆_']
      : activeMemories.map((m) => `- **[${m.category}]** ${m.content}`)),
    '',
  ].join('\n');

  await Promise.all([
    fs.writeFile(path.join(exportDir, '错题本.md'), errorNoteMd, 'utf-8'),
    fs.writeFile(path.join(exportDir, '闪卡汇总.md'), flashcardsMd, 'utf-8'),
    fs.writeFile(path.join(exportDir, '个人记忆.md'), memoriesMd, 'utf-8'),
  ]);

  const merged: WorkspaceSnapshot = {
    ...params.workspace,
    exportedAt: nowIso,
    knowledgeDocs: nextKnowledge,
  };

  return {
    merged,
    pulledCount: importedCount,
    pushedCount: 3,
    syncedAt: nowIso,
    message: `Obsidian 双向同步完成：导入/更新 ${importedCount} 篇笔记，导出 3 份学习汇总到 ${exportSub}/`,
  };
}
