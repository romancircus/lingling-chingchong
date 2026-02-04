export interface Repository {
  id: string;
  name: string;
  repositoryPath: string;
  baseBranch: string;
  workspaceBaseDir: string;
  isActive: boolean;
  linearWorkspaceId: string;
  linearWorkspaceName: string;
  routingLabels?: string[];
  projectKeys?: string[];
  linearToken?: string;
  linearRefreshToken?: string;
}

export interface Config {
  repositories: Repository[];
}

export interface RoutingContext {
  labels?: string[];
  projectName?: string;
  description?: string;
}

export interface RoutingResult {
  repository: Repository;
  method: 'label' | 'project' | 'description' | 'fallback';
}

export interface RoutingError extends Error {
  code: 'NO_CONFIG' | 'NO_MATCH';
}

export type ProviderType = 'claude-code' | 'opencode-glm47' | 'claude-code-api';

export interface ProviderConfig {
  type: ProviderType;
  name: string;
  priority: number;
  accessToken: string | null;
  enabled: boolean;
}

export interface HealthStatus {
  provider: ProviderType;
  healthy: boolean;
  latency?: number;
  error?: string;
}

export interface ProviderSelection {
  provider: ProviderConfig;
  status: HealthStatus;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    public provider: ProviderType,
    public cause?: Error
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}