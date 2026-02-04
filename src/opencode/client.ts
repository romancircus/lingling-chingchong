import { OpenCode } from '@opencode-ai/sdk';

export class OpenCodeClient {
  private client: OpenCode;

  constructor() {
    const apiKey = process.env.OPENCODE_API_KEY;
    if (!apiKey) {
      throw new Error('OPENCODE_API_KEY environment variable required');
    }
    this.client = new OpenCode({ apiKey });
  }

  getClient(): OpenCode {
    return this.client;
  }

  getApiKey(): string {
    const apiKey = process.env.OPENCODE_API_KEY;
    if (!apiKey) {
      throw new Error('OPENCODE_API_KEY not found');
    }
    return apiKey;
  }

  getBaseUrl(): string {
    return process.env.OPENCODE_BASE_URL || 'https://api.opencode.ai';
  }

  isConfigured(): boolean {
    return !!process.env.OPENCODE_API_KEY;
  }
}

export const client = new OpenCodeClient();