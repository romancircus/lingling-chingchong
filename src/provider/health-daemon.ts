import * as fs from 'fs';
import * as path from 'path';

export interface ProviderHealth {
  name: string;
  healthy: boolean;
  lastCheck: string;
  lastError?: string;
  consecutiveErrors: number;
}

export interface HealthStatus {
  providers: ProviderHealth[];
  lastUpdated: string;
}

const STATUS_FILE = path.join(process.env.HOME || '', '.lingling', 'providers', 'status.json');
const CHECK_INTERVAL = 30000;

export class HealthDaemon {
  private status: HealthStatus;
  private intervalId: NodeJS.Timeout | null = null;

  constructor() {
    this.status = this.loadStatus();
  }

  private loadStatus(): HealthStatus {
    const dir = path.dirname(STATUS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (fs.existsSync(STATUS_FILE)) {
      try {
        return JSON.parse(fs.readFileSync(STATUS_FILE, 'utf-8'));
      } catch (error) {
        console.error('Failed to load status file:', error);
      }
    }

    return {
      providers: [],
      lastUpdated: new Date().toISOString()
    };
  }

  private saveStatus(): void {
    try {
      fs.writeFileSync(STATUS_FILE, JSON.stringify(this.status, null, 2));
    } catch (error) {
      console.error('Failed to save status:', error);
    }
  }

  async checkProvider(provider: string): Promise<boolean> {
    try {
      switch (provider) {
        case 'claude-code':
          this.checkClaudeCode();
          break;
        case 'opencode-glm47':
          this.checkOpenCode();
          break;
        case 'claude-code-api':
          this.checkClaudeCodeAPI();
          break;
        default:
          return false;
      }
      return true;
    } catch (error) {
      console.error(`Health check failed for ${provider}:`, error);
      return false;
    }
  }

  private checkClaudeCode(): boolean {
    const token = process.env.CLAUDE_CODE_ACCESS_TOKEN;
    if (!token || token.length < 10) {
      throw new Error('Missing or invalid CLAUDE_CODE_ACCESS_TOKEN');
    }
    return true;
  }

  private checkOpenCode(): boolean {
    const token = process.env.OPENCODE_API_KEY;
    if (!token || token.length < 10) {
      throw new Error('Missing or invalid OPENCODE_API_KEY');
    }
    return true;
  }

  private checkClaudeCodeAPI(): boolean {
    const token = process.env.CLAUDE_CODE_API_KEY;
    if (!token || token.length < 10) {
      throw new Error('Missing or invalid CLAUDE_CODE_API_KEY');
    }
    return true;
  }

  async runHealthChecks(): Promise<void> {
    const providers = ['claude-code', 'opencode-glm47', 'claude-code-api'];
    
    for (const provider of providers) {
      const isHealthy = await this.checkProvider(provider);
      const existing = this.status.providers.find(p => p.name === provider);

      if (existing) {
        if (isHealthy) {
          existing.healthy = true;
          existing.lastCheck = new Date().toISOString();
          existing.consecutiveErrors = 0;
          delete existing.lastError;
        } else {
          existing.consecutiveErrors++;
          existing.healthy = existing.consecutiveErrors < 3;
          existing.lastCheck = new Date().toISOString();
          existing.lastError = 'Health check failed';
        }
      } else {
        this.status.providers.push({
          name: provider,
          healthy: isHealthy,
          lastCheck: new Date().toISOString(),
          consecutiveErrors: isHealthy ? 0 : 1,
          lastError: isHealthy ? undefined : 'Health check failed'
        });
      }
    }

    this.status.lastUpdated = new Date().toISOString();
    this.saveStatus();
  }

  start(): void {
    console.log('Starting health daemon...');
    this.runHealthChecks().then(() => {
      this.intervalId = setInterval(() => {
        this.runHealthChecks().catch(error => {
          console.error('Health check error:', error);
        });
      }, CHECK_INTERVAL);
      console.log('Health daemon running, checking every 30 seconds');
    });
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      console.log('Health daemon stopped');
    }
  }

  getStatus(): HealthStatus {
    return { ...this.status };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const daemon = new HealthDaemon();
  daemon.start();

  process.on('SIGINT', () => {
    daemon.stop();
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    daemon.stop();
    process.exit(0);
  });
}