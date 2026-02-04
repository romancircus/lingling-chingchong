import { Repository, RoutingContext, RoutingResult, RoutingError } from '../types';
import { loadConfig } from './config-loader';

const FALLBACK_PATH = '/home/romancircus/Applications';

export class RoutingEngine {
  private config: Repository[] = [];

  async initialize(): Promise<void> {
    const configData = await loadConfig();
    this.config = configData.repositories.filter((r: Repository) => r.isActive);
  }

  async reload(): Promise<void> {
    await this.initialize();
  }

  route(context: RoutingContext): RoutingResult {
    const { labels = [], projectName, description } = context;

    const byLabel = this.routeByLabel(labels);
    if (byLabel) return { repository: byLabel, method: 'label' };

    if (projectName) {
      const byProject = this.routeByProject(projectName);
      if (byProject) return { repository: byProject, method: 'project' };
    }

    if (description) {
      const byTag = this.routeByDescriptionTag(description);
      if (byTag) return { repository: byTag, method: 'description' };
    }

    return { repository: this.getFallbackRepo(), method: 'fallback' };
  }

  private routeByLabel(labels: string[]): Repository | null {
    const flatLabels = labels.flatMap(l => l.split(',').map(s => s.trim()));
    
    for (const repo of this.config) {
      const repoLabels = repo.routingLabels || [];
      for (const label of flatLabels) {
        if (repoLabels.includes(label)) {
          return repo;
        }
      }
    }
    return null;
  }

  private routeByProject(projectName: string): Repository | null {
    for (const repo of this.config) {
      const projectKeys = repo.projectKeys || [];
      for (const projectKey of projectKeys) {
        if (projectKey.toLowerCase().includes(projectName.toLowerCase()) || 
            projectName.toLowerCase().includes(projectKey.toLowerCase())) {
          return repo;
        }
      }
    }
    return null;
  }

  private routeByDescriptionTag(description: string): Repository | null {
    const tagMatch = description.match(/\[repo=([^\]]+)\]/i);
    if (!tagMatch) return null;

    const tag = tagMatch[1].toLowerCase();
    for (const repo of this.config) {
      const lowerName = repo.name.toLowerCase();
      const lowerId = repo.id.toLowerCase();
      if (lowerName.includes(tag) || lowerId.includes(tag) || tag.includes(lowerName) || tag.includes(lowerId)) {
        return repo;
      }
    }
    return null;
  }

  private getFallbackRepo(): Repository {
    return {
      id: 'fallback',
      name: 'General',
      repositoryPath: FALLBACK_PATH,
      baseBranch: 'main',
      workspaceBaseDir: '/home/romancircus/.cyrus/worktrees/general',
      isActive: true,
      linearWorkspaceId: 'fallback',
      linearWorkspaceName: 'romancircus',
      projectKeys: []
    };
  }

  getAllRepositories(): Repository[] {
    return [...this.config];
  }

  getRepositoryById(id: string): Repository | null {
    return this.config.find(r => r.id === id) || null;
  }
}