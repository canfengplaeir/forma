import fs from 'node:fs/promises';
import path from 'node:path';
import {
  createEmptyWorkspace,
  mergeWorkspaces,
  normalizeWorkspaceSnapshot,
  type WorkspaceSnapshot,
} from '@forma/core';
import {
  parseWorkspaceFromCanonicalJson,
  workspaceToCanonicalFiles,
} from '@forma/plugin-sync-git';

async function atomicWriteFile(target: string, content: string): Promise<void> {
  await fs.mkdir(path.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
  try {
    await fs.writeFile(tmp, content, 'utf-8');
    await fs.rename(tmp, target);
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => {});
    throw err;
  }
}

export class FileWorkspaceStore {
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(public readonly workspaceDir: string) {}

  private withLock<T>(task: () => Promise<T>): Promise<T> {
    const run = this.writeQueue.then(task, task);
    this.writeQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async ensureDir(): Promise<void> {
    await fs.mkdir(this.workspaceDir, { recursive: true });
  }

  async read(): Promise<WorkspaceSnapshot> {
    await this.ensureDir();
    const mainFile = path.join(this.workspaceDir, 'workspace.json');
    try {
      const raw = await fs.readFile(mainFile, 'utf-8');
      return parseWorkspaceFromCanonicalJson(raw);
    } catch {
      return createEmptyWorkspace();
    }
  }

  private async writeUnlocked(snapshot: WorkspaceSnapshot): Promise<void> {
    await this.ensureDir();
    const files = workspaceToCanonicalFiles(snapshot);
    for (const file of files) {
      const target = path.join(this.workspaceDir, file.relativePath);
      await atomicWriteFile(target, file.content);
    }
  }

  async write(snapshot: WorkspaceSnapshot): Promise<void> {
    return this.withLock(() => this.writeUnlocked(normalizeWorkspaceSnapshot(snapshot)));
  }

  async mergeAndSave(incoming: WorkspaceSnapshot) {
    return this.withLock(async () => {
      const current = await this.read();
      const res = mergeWorkspaces(current, normalizeWorkspaceSnapshot(incoming));
      await this.writeUnlocked(res.merged);
      return res;
    });
  }
}
