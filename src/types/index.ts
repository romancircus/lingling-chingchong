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