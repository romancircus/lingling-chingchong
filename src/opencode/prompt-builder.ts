import { Repository } from '../types/index.js';

export interface OpenCodePromptContext {
  repository: Repository;
  issueId: string;
  issueTitle: string;
  issueDescription: string;
  labels?: string[];
  projectName?: string;
  assignee?: string;
}

export class PromptBuilder {
  buildIssueExecutionPrompt(context: OpenCodePromptContext): string {
    const { repository, issueId, issueTitle, issueDescription, labels, projectName, assignee } = context;

    const prompt = `
You are working on Linear issue: ${issueId}

Issue: ${issueTitle}
${assignee ? `Assigned to: ${assignee}` : ''}
${projectName ? `Project: ${projectName}` : ''}
${labels && labels.length > 0 ? `Labels: ${labels.join(', ')}` : ''}

Description:
${issueDescription || 'No description provided'}

Repository Context:
- Name: ${repository.name}
- Base Branch: ${repository.baseBranch}
- Workspace: ${repository.workspaceBaseDir}

Execute this issue by implementing the required functionality. Be concise and ship working code.
After completion, update the Linear issue status and add a completion summary as a comment.
`.trim();

    return prompt;
  }

  buildQuickActionPrompt(action: string, context: string): string {
    return `
Execute the following action: ${action}

Context:
${context}

Be concise. Ship working code.
`.trim();
  }
}

export const promptBuilder = new PromptBuilder();