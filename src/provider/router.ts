import { ProviderConfig, ProviderType, HealthStatus, ProviderSelection, ProviderError } from '../types/index.js';

const PROVIDER_ENDPOINTS: Record<ProviderType, string> = {
  'claude-code': 'https://api.anthropic.com/v1/messages',
  'opencode-glm47': 'https://api.opencode.ai/v1/chat/completions',
  'claude-code-api': 'https://api.anthropic.com/v1/messages'
};

const PROVIDER_TIMEOUT_MS = 5000;

export class ProviderRouter {
  private providers: ProviderConfig[];
  private healthCache: Map<ProviderType, HealthStatus> = new Map();
  private cacheTTL = 30000;
  private lastCacheUpdate = 0;

  constructor() {
    this.providers = this.loadProviders();
  }

  private loadProviders(): ProviderConfig[] {
    const claudeToken = process.env.CLAUDE_CODE_ACCESS_TOKEN || null;
    const opencodeToken = process.env.OPENCODE_API_KEY || null;
    const claudeApiToken = process.env.CLAUDE_CODE_API_KEY || null;

    const allProviders: ProviderConfig[] = [
      {
        type: 'claude-code',
        name: 'Claude Code (Primary)',
        priority: 1,
        accessToken: claudeToken,
        enabled: !!claudeToken
      } as ProviderConfig,
      {
        type: 'opencode-glm47',
        name: 'OpenCode GLM-47 (Fallback)',
        priority: 2,
        accessToken: opencodeToken,
        enabled: !!opencodeToken
      } as ProviderConfig,
      {
        type: 'claude-code-api',
        name: 'Claude Code API (Last Resort)',
        priority: 3,
        accessToken: claudeApiToken,
        enabled: !!claudeApiToken
      } as ProviderConfig
    ];

    return allProviders.filter(p => p.enabled).sort((a, b) => a.priority - b.priority);
  }

  async selectProvider(): Promise<ProviderSelection> {
    await this.refreshHealthStatus();

    for (const provider of this.providers) {
      const status = this.healthCache.get(provider.type);
      if (status?.healthy) {
        return { provider, status };
      }
    }

    throw new ProviderError('No healthy providers available', this.providers[0]?.type || 'claude-code');
  }

  private async refreshHealthStatus(): Promise<void> {
    const now = Date.now();
    if (now - this.lastCacheUpdate < this.cacheTTL && this.healthCache.size > 0) {
      return;
    }

    const healthChecks = this.providers.map(p => this.checkProviderHealth(p));
    const results = await Promise.allSettled(healthChecks);

    results.forEach((result, index) => {
      const provider = this.providers[index];
      if (result.status === 'fulfilled') {
        this.healthCache.set(provider.type, result.value);
      } else {
        this.healthCache.set(provider.type, {
          provider: provider.type,
          healthy: false,
          error: result.reason?.message || 'Unknown error'
        });
      }
    });

    this.lastCacheUpdate = now;
  }

  private async checkProviderHealth(provider: ProviderConfig): Promise<HealthStatus> {
    const startTime = Date.now();

    try {
      if (!provider.accessToken) {
        throw new Error('No access token configured');
      }

      const endpoint = PROVIDER_ENDPOINTS[provider.type];
      const response = await fetch(endpoint, {
        method: 'HEAD',
        headers: {
          'Authorization': `Bearer ${provider.accessToken}`,
          'Content-Type': 'application/json'
        },
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)
      });

      const latency = Date.now() - startTime;
      const healthy = response.status < 500;

      return {
        provider: provider.type,
        healthy,
        latency: healthy ? latency : undefined,
        error: healthy ? undefined : `HTTP ${response.status}`
      };
    } catch (error) {
      return {
        provider: provider.type,
        healthy: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  getEnabledProviders(): ProviderConfig[] {
    return [...this.providers];
  }

  async getHealthStatus(): Promise<HealthStatus[]> {
    await this.refreshHealthStatus();
    return Array.from(this.healthCache.values());
  }

  forceHealthRefresh(): void {
    this.healthCache.clear();
    this.lastCacheUpdate = 0;
  }

  async reloadProviders(): Promise<void> {
    this.providers = this.loadProviders();
    this.forceHealthRefresh();
  }
}