import { promises as fs } from 'fs';
import { join } from 'path';
import { spawn, ChildProcess } from 'child_process';
import { execFile } from 'child_process';
import { promisify } from 'util';

import {
  SessionState,
  CompletionReason,
  CleanupAction,
  SessionMetadata,
  SessionConfig,
  Session,
  SessionError
} from './types.js';

const execFileAsync = promisify(execFile);

const SESSIONS_DIR = '/home/romancircus/.lingling/sessions';

export class SessionManager {
  private sessions: Map<string, SessionMetadata> = new Map();
  private processes: Map<string, ChildProcess> = new Map();

  async createSession(config: SessionConfig): Promise<Session> {
    const metadata: SessionMetadata = {
      id: config.id,
      linearIssueId: config.linearIssueId,
      repository: config.repository,
      worktreePath: config.worktreePath,
      state: SessionState.STARTED,
      createdAt: new Date(),
      updatedAt: new Date(),
      cleanupAction: config.cleanupAction
    };

    this.sessions.set(config.id, metadata);
    await this.saveSession(metadata);

    return {
      metadata,
      cleanup: async () => this.performCleanup(config.id),
      complete: async (reason: CompletionReason, commitSha?: string) => {
        await this.completeSession(config.id, reason, commitSha);
      },
      fail: async (error: Error) => {
        await this.failSession(config.id, error);
      }
    };
  }

  async trackProcess(sessionId: string, pid: number, process: ChildProcess): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new SessionError(`Session ${sessionId} not found`, sessionId);
    }

    session.pid = pid;
    session.state = SessionState.IN_PROGRESS;
    session.updatedAt = new Date();

    this.processes.set(sessionId, process);
    await this.saveSession(session);
  }

  async completeSession(
    sessionId: string,
    reason: CompletionReason,
    commitSha?: string
  ): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new SessionError(`Session ${sessionId} not found`, sessionId);
    }

    const verifiedCommitSha = commitSha || await this.verifyGitCommit(session.worktreePath);

    session.state = SessionState.DONE;
    session.completionReason = reason;
    session.completedAt = new Date();
    session.updatedAt = new Date();
    session.commitSha = verifiedCommitSha;

    await this.saveSession(session);
  }

  private async failSession(sessionId: string, error: Error): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new SessionError(`Session ${sessionId} not found`, sessionId);
    }

    session.state = SessionState.ERROR;
    session.completionReason = CompletionReason.FAILURE;
    session.errorMessage = error.message;
    session.completedAt = new Date();
    session.updatedAt = new Date();

    await this.saveSession(session);
    await this.performCleanup(sessionId);
  }

  private async performCleanup(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new SessionError(`Session ${sessionId} not found`, sessionId);
    }

    try {
      const process = this.processes.get(sessionId);
      if (process && !process.killed) {
        process.kill('SIGTERM');
        this.processes.delete(sessionId);
      }

      if (session.cleanupAction === CleanupAction.DELETE_WORKTREE || session.state === SessionState.ERROR) {
        await this.deleteDirectory(session.worktreePath);
      }

      await this.archiveSession(session.id);
    } catch (error) {
      console.error(`Cleanup failed for session ${sessionId}:`, error);
    } finally {
      this.sessions.delete(sessionId);
    }
  }

  async verifyGitCommit(worktreePath: string): Promise<string> {
    try {
      const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD'], {
        cwd: worktreePath,
        encoding: 'utf8'
      });
      const commitSha = stdout.trim();

      if (!commitSha || commitSha === '' || commitSha.length !== 40) {
        throw new Error('Invalid commit SHA');
      }

      return commitSha;
    } catch (error: any) {
      throw new SessionError(
        `Git commit verification failed: ${error.message}`,
        '',
        error
      );
    }
  }

  getSession(sessionId: string): SessionMetadata | undefined {
    return this.sessions.get(sessionId);
  }

  getAllSessions(): SessionMetadata[] {
    return Array.from(this.sessions.values());
  }

  getActiveSessions(): SessionMetadata[] {
    return this.getAllSessions().filter(
      s => s.state === SessionState.IN_PROGRESS || s.state === SessionState.STARTED
    );
  }

  private async saveSession(metadata: SessionMetadata): Promise<void> {
    const sessionPath = join(SESSIONS_DIR, `${metadata.id}.json`);
    await fs.writeFile(sessionPath, JSON.stringify(metadata, null, 2), 'utf8');
  }

  private async archiveSession(sessionId: string): Promise<void> {
    const sessionPath = join(SESSIONS_DIR, `${sessionId}.json`);
    const metadata = this.sessions.get(sessionId);

    if (metadata) {
      const archivePath = join(SESSIONS_DIR, 'archive', `${metadata.id}.json`);
      await fs.mkdir(join(SESSIONS_DIR, 'archive'), { recursive: true });
      await fs.rename(sessionPath, archivePath);
    }
  }

  private async deleteDirectory(dirPath: string): Promise<void> {
    try {
      await fs.rm(dirPath, { recursive: true, force: true });
    } catch (error) {
      console.error(`Failed to delete directory ${dirPath}:`, error);
    }
  }

  async cleanup(): Promise<void> {
    const sessions = this.getAllSessions();
    for (const session of sessions) {
      if (session.state === SessionState.IN_PROGRESS) {
        const elapsed = Date.now() - session.updatedAt.getTime();
        const TIMEOUT_MS = 24 * 60 * 60 * 1000;

        if (elapsed > TIMEOUT_MS) {
          console.log(`Terminating stale session: ${session.id}`);
          await this.failSession(session.id, new Error('Session timeout'));
        }
      }
    }
  }
}