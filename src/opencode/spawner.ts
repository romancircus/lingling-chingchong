import { client } from './client.js';
import { pollSessionStatus } from './session-poller.js';
import { promptBuilder, OpenCodePromptContext } from './prompt-builder.js';
import { CircuitBreaker } from '../provider/circuit-breaker.js';
import { ProviderRouter } from '../provider/router.js';
import { ProviderType, ProviderSelection } from '../types/index.js';

export interface SpawnOptions {
  apiKey?: string;
  onProgress?: (status: 'queued' | 'started' | 'in_progress' | 'done' | 'error', data?: any) => void;
  timeout?: number;
  provider?: ProviderType;
  maxRetries?: number;
}

export interface SpawnResult {
  sessionId: string;
  status: 'queued' | 'started' | 'in_progress' | 'done' | 'error';
  output?: any;
  error?: string;
  providerUsed?: ProviderType;
  attemptNumber?: number;
  totalRetries?: number;
}

export interface ProviderPromptConfig {
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

const PROVIDER_PROMPT_CONFIGS: Record<ProviderType, ProviderPromptConfig> = {
  'claude-code': {
    systemPrompt: 'You are a helpful AI assistant.',
    temperature: 0.7,
    maxTokens: 4096
  },
  'opencode-glm47': {
    systemPrompt: 'You are a helpful AI assistant.',
    temperature: 0.8,
    maxTokens: 4096
  },
  'claude-code-api': {
    systemPrompt: 'You are a helpful AI assistant.',
    temperature: 0.7,
    maxTokens: 4096
  }
};

export class OpenCodeSpawner {
  private providerRouter: ProviderRouter;
  private circuitBreakers: Map<ProviderType, CircuitBreaker>;

  constructor() {
    this.providerRouter = new ProviderRouter();
    this.circuitBreakers = new Map();
    this.initializeCircuitBreakers();
  }

  private initializeCircuitBreakers(): void {
    const providers = this.providerRouter.getEnabledProviders();
    for (const provider of providers) {
      if (!this.circuitBreakers.has(provider.type)) {
        const breaker = new CircuitBreaker(provider.type);
        breaker.loadState();
        this.circuitBreakers.set(provider.type, breaker);
      }
    }
  }

  private log(message: string, level: 'info' | 'warn' | 'error' = 'info'): void {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] [OpenCodeSpawner] ${level.toUpperCase()}: ${message}`);
  }

  private formatPromptForProvider(prompt: string, provider: ProviderType): string {
    const config = PROVIDER_PROMPT_CONFIGS[provider];

    let formatted = '';
    if (config?.systemPrompt) {
      formatted += `${config.systemPrompt}\n\n`;
    }

    formatted += prompt;

    return formatted;
  }

  private isRateLimitError(error: unknown): boolean {
    if (error instanceof Error) {
      return error.message.includes('429') ||
             error.message.includes('rate limit') ||
             error.message.includes('too many requests');
    }
    return false;
  }

  private async executeOpenCodePrompt(prompt: string, directory: string): Promise<string> {
    const opencodeClient = client.getClient();

    const sessionCreateResult = await opencodeClient.session.create({
      query: { directory }
    });

    const sessionId = sessionCreateResult.data?.id;
    if (!sessionId) {
      throw new Error('Failed to create session - no session ID returned');
    }

    await opencodeClient.session.prompt({
      path: { id: sessionId },
      body: {
        parts: [{ type: 'text', text: prompt }]
      }
    });

    return sessionId;
  }

  async spawnIssueExecution(
    context: OpenCodePromptContext,
    options: SpawnOptions = {}
  ): Promise<SpawnResult> {
    this.log(`Starting issue execution with ${options.provider ? 'requested provider: ' + options.provider : 'auto-selection'}`, 'info');

    let attempts = 0;
    const maxAttempts = options.maxRetries ?? 3;

    while (attempts < maxAttempts) {
      attempts++;

      try {
        const availableProviders = this.providerRouter.getEnabledProviders();

        if (availableProviders.length === 0) {
          throw new Error('No enabled providers available');
        }

        let targetProviderType = options.provider;
        let providerSelection: ProviderSelection | null = null;

        if (targetProviderType) {
          const requestedProvider = availableProviders.find(p => p.type === targetProviderType);
          if (!requestedProvider) {
            this.log(`Requested provider ${targetProviderType} not found, falling back to auto-selection`, 'warn');
            targetProviderType = undefined;
          } else {
            const breaker = this.circuitBreakers.get(requestedProvider.type);
            if (breaker?.allowRequest()) {
              providerSelection = { provider: requestedProvider, status: { provider: requestedProvider.type, healthy: true } };
            } else {
              this.log(`Requested provider ${targetProviderType} circuit breaker is open, falling back to auto-selection`, 'warn');
              targetProviderType = undefined;
            }
          }
        }

        if (!targetProviderType || !providerSelection) {
          providerSelection = await this.providerRouter.selectProvider();
          targetProviderType = providerSelection.provider.type;
        }

        this.log(`Selected provider: ${providerSelection.provider.name}`, 'info');

        const prompt = promptBuilder.buildIssueExecutionPrompt(context);
        const directory = context.repository.repositoryPath;

        const sessionId = await this.executeOpenCodePrompt(prompt, directory);

        if (options.onProgress) {
          options.onProgress('started', { sessionId, provider: providerSelection.provider.type });
        }

        const status = await pollSessionStatus(
          sessionId,
          (status) => {
            if (options.onProgress) {
              options.onProgress(status.status as any, status);
            }
          },
          options.timeout ? options.timeout / 1000 : 600
        );

        this.circuitBreakers.get(targetProviderType!)?.recordSuccess();
        this.log(`Success with provider: ${providerSelection.provider.name}`, 'info');

        return {
          sessionId,
          status: status.status,
          output: status.output,
          error: status.error,
          providerUsed: providerSelection.provider.type,
          attemptNumber: attempts,
          totalRetries: attempts - 1
        };

      } catch (error: any) {
        const isRateLimit = this.isRateLimitError(error);

        if (isRateLimit) {
          this.log(`Attempt ${attempts} failed due to rate limit, will try next provider`, 'warn');
        } else {
          this.log(`Attempt ${attempts} failed: ${error}`, 'error');
        }

        if (attempts >= maxAttempts) {
          this.log(`Max attempts (${maxAttempts}) reached, giving up`, 'error');
          if (error.response?.data?.error) {
            throw new Error(`OpenCode API error: ${error.response.data.error}`);
          }
          if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
            throw new Error('Failed to connect to OpenCode service');
          }
          throw error;
        }

        await this.providerRouter.forceHealthRefresh();
        await new Promise(resolve => setTimeout(resolve, 1000 * attempts));
      }
    }

    throw new Error('No providers available');
  }

  async spawnQuickAction(
    action: string,
    context: string,
    options: SpawnOptions = {}
  ): Promise<SpawnResult> {
    this.log(`Starting quick action with ${options.provider ? 'requested provider: ' + options.provider : 'auto-selection'}`, 'info');

    let attempts = 0;
    const maxAttempts = options.maxRetries ?? 3;

    while (attempts < maxAttempts) {
      attempts++;

      try {
        const availableProviders = this.providerRouter.getEnabledProviders();

        if (availableProviders.length === 0) {
          throw new Error('No enabled providers available');
        }

        let targetProviderType = options.provider;
        let providerSelection: ProviderSelection | null = null;

        if (targetProviderType) {
          const requestedProvider = availableProviders.find(p => p.type === targetProviderType);
          if (!requestedProvider) {
            this.log(`Requested provider ${targetProviderType} not found, falling back to auto-selection`, 'warn');
            targetProviderType = undefined;
          } else {
            const breaker = this.circuitBreakers.get(requestedProvider.type);
            if (breaker?.allowRequest()) {
              providerSelection = { provider: requestedProvider, status: { provider: requestedProvider.type, healthy: true } };
            } else {
              this.log(`Requested provider ${targetProviderType} circuit breaker is open, falling back to auto-selection`, 'warn');
              targetProviderType = undefined;
            }
          }
        }

        if (!targetProviderType || !providerSelection) {
          providerSelection = await this.providerRouter.selectProvider();
          targetProviderType = providerSelection.provider.type;
        }

        this.log(`Selected provider: ${providerSelection.provider.name}`, 'info');

        const prompt = promptBuilder.buildQuickActionPrompt(action, context);
        const directory = (options as any).directory || process.cwd();

        const sessionId = await this.executeOpenCodePrompt(prompt, directory);

        if (options.onProgress) {
          options.onProgress('started', { sessionId, provider: providerSelection.provider.type });
        }

        const status = await pollSessionStatus(
          sessionId,
          (status) => {
            if (options.onProgress) {
              options.onProgress(status.status as any, status);
            }
          },
          600
        );

        this.circuitBreakers.get(targetProviderType!)?.recordSuccess();
        this.log(`Success with provider: ${providerSelection.provider.name}`, 'info');

        return {
          sessionId,
          status: status.status,
          output: status.output,
          error: status.error,
          providerUsed: providerSelection.provider.type,
          attemptNumber: attempts,
          totalRetries: attempts - 1
        };

      } catch (error: any) {
        const isRateLimit = this.isRateLimitError(error);

        if (isRateLimit) {
          this.log(`Attempt ${attempts} failed due to rate limit, will try next provider`, 'warn');
        } else {
          this.log(`Attempt ${attempts} failed: ${error}`, 'error');
        }

        if (attempts >= maxAttempts) {
          this.log(`Max attempts (${maxAttempts}) reached, giving up`, 'error');
          if (error.response?.data?.error) {
            throw new Error(`OpenCode API error: ${error.response.data.error}`);
          }
          if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
            throw new Error('Failed to connect to OpenCode service');
          }
          throw error;
        }

        await this.providerRouter.forceHealthRefresh();
        await new Promise(resolve => setTimeout(resolve, 1000 * attempts));
      }
    }

    throw new Error('No providers available');
  }

  fireAndForget(
    context: OpenCodePromptContext,
    options: Omit<SpawnOptions, 'onProgress' | 'timeout'> = {}
  ): void {
    this.spawnIssueExecution(context, {
      ...options,
      onProgress: (status, data) => {
        console.log(`[OpenCode] Session ${data?.sessionId}: ${status}`);
      }
    }).catch(error => {
      console.error(`[OpenCode] Fire-and-forget failed:`, error.message);
    });
  }

  getCircuitBreakerStates(): Record<string, any> {
    const states: Record<string, any> = {};
    for (const [type, breaker] of this.circuitBreakers) {
      states[type] = breaker.getState();
    }
    return states;
  }

  async refreshProviders(): Promise<void> {
    await this.providerRouter.reloadProviders();
    this.initializeCircuitBreakers();
    this.log('Providers and circuit breakers refreshed', 'info');
  }
}

export const spawner = new OpenCodeSpawner();