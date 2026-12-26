import fs from 'node:fs/promises';
import path from 'node:path';
import {
  createEmptyWorkspace,
  mergeWorkspaces,
  type WorkspaceSnapshot,
} from '@forma/core';
import {
  parseWorkspaceFromCanonicalJson,
  workspaceToCanonicalFiles,
} from '@forma/plugin-sync-git';

export class FileWorkspaceStore {
  constructor(public readonly workspaceDir: string) {}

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

  async write(snapshot: WorkspaceSnapshot): Promise<void> {
    await this.ensureDir();
    const files = workspaceToCanonicalFiles(snapshot);
    for (const file of files) {
      const target = path.join(this.workspaceDir, file.relativePath);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, file.content, 'utf-8');
    }
  }

  async mergeAndSave(incoming: WorkspaceSnapshot) {
    const current = await this.read();
    const res = mergeWorkspaces(current, incoming);
    await this.write(res.merged);
    return res;
  }
}
