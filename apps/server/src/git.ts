import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

async function runGit(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    windowsHide: true,
    timeout: 30_000,
  });
  return stdout.trim();
}

export interface LocalGitStatus {
  initialized: boolean;
  branch?: string;
  remote?: string;
}

export async function getGitRepoStatus(workspaceDir: string): Promise<LocalGitStatus> {
  try {
    await fs.access(path.join(workspaceDir, '.git'));
  } catch {
    return { initialized: false };
  }

  let branch = 'main';
  let remote = '';
  try {
    branch = await runGit(workspaceDir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  } catch {
    // fresh repo without commits
  }
  try {
    remote = await runGit(workspaceDir, ['remote', 'get-url', 'origin']);
  } catch {
    // no origin remote yet
  }
  return { initialized: true, branch, remote };
}

export async function pullIfRemoteExists(workspaceDir: string): Promise<void> {
  const status = await getGitRepoStatus(workspaceDir);
  if (!status.initialized || !status.remote) return;
  try {
    await runGit(workspaceDir, ['pull', '--rebase', '--autostash', 'origin', status.branch || 'main']);
  } catch {
    // Ignore pull error on empty remote or offline environment
  }
}

export async function commitAndPushWorkspace(workspaceDir: string): Promise<string> {
  const status = await getGitRepoStatus(workspaceDir);
  if (!status.initialized) {
    await runGit(workspaceDir, ['init']);
  }

  await runGit(workspaceDir, ['add', '.']);
  const porcelain = await runGit(workspaceDir, ['status', '--porcelain']);
  if (porcelain.length > 0) {
    await runGit(workspaceDir, [
      'commit',
      '-m',
      `chore(forma): sync workspace ${new Date().toISOString()}`,
    ]);
  }

  const latestStatus = await getGitRepoStatus(workspaceDir);
  if (latestStatus.remote) {
    await runGit(workspaceDir, ['push', 'origin', latestStatus.branch || 'main']);
    return `已提交并推送到远端 (${latestStatus.branch || 'main'})`;
  }
  return '已在本地 Git 仓库提交（未配置 origin 远端，仅本地版本记录）';
}
