import { execSync } from 'child_process';
import { existsSync, mkdirSync, readlinkSync } from 'fs';
import { dirname } from 'path';

export interface WorktreeConfig {
  repositoryPath: string;
  worktreeDir: string;
  branchName: string;
  baseBranch?: string;
}

export interface WorktreeResult {
  worktreePath: string;
  branchName: string;
  repositoryPath: string;
  success: boolean;
}

export class WorktreeManager {
  private activeWorktrees = new Map<string, WorktreeResult>();

  createWorktree(config: WorktreeConfig): WorktreeResult {
    const { repositoryPath, worktreeDir, branchName, baseBranch } = config;

    try {
      if (!existsSync(repositoryPath)) {
        console.error(`[WorktreeManager] Repository path does not exist: ${repositoryPath}`);
        return {
          worktreePath: worktreeDir,
          branchName,
          repositoryPath,
          success: false
        };
      }

      const worktreeParentDir = dirname(worktreeDir);
      if (!existsSync(worktreeParentDir)) {
        mkdirSync(worktreeParentDir, { recursive: true });
      }

      const args = [
        'worktree',
        'add',
        '-b',
        branchName,
        worktreeDir,
      ];

      if (baseBranch) {
        args.push(baseBranch);
      }

      execSync(`git ${args.join(' ')}`, {
        cwd: repositoryPath,
        stdio: 'pipe'
      });

      console.log(`[WorktreeManager] Created worktree at ${worktreeDir}`);

      const result: WorktreeResult = {
        worktreePath: worktreeDir,
        branchName,
        repositoryPath,
        success: true
      };

      this.activeWorktrees.set(branchName, result);

      return result;
    } catch (error) {
      console.error(`[WorktreeManager] Failed to create worktree:`, error);
      return {
        worktreePath: worktreeDir,
        branchName,
        repositoryPath,
        success: false
      };
    }
  }

  removeWorktree(worktreeResult: WorktreeResult): boolean {
    try {
      execSync(`git worktree remove ${worktreeResult.worktreePath}`, {
        cwd: worktreeResult.repositoryPath,
        stdio: 'pipe'
      });

      execSync(`git branch -D ${worktreeResult.branchName}`, {
        cwd: worktreeResult.repositoryPath,
        stdio: 'pipe'
      });

      this.activeWorktrees.delete(worktreeResult.branchName);

      console.log(`[WorktreeManager] Removed worktree at ${worktreeResult.worktreePath}`);
      return true;
    } catch (error) {
      console.error(`[WorktreeManager] Failed to remove worktree:`, error);
      return false;
    }
  }

  hasActiveWorktree(branchName: string): boolean {
    return this.activeWorktrees.has(branchName);
  }

  getActiveWorktree(branchName: string): WorktreeResult | undefined {
    return this.activeWorktrees.get(branchName);
  }

  getActiveWorktrees(): Map<string, WorktreeResult> {
    const map = new Map<string, WorktreeResult>();
    Array.from(this.activeWorktrees.entries()).forEach(([key, value]) => {
      map.set(key, value);
    });
    return map;
  }

  cleanupAll(): number {
    let removed = 0;

    Array.from(this.activeWorktrees.entries()).forEach(([branchName, worktree]) => {
      if (this.removeWorktree(worktree)) {
        removed++;
      }
    });

    return removed;
  }
}