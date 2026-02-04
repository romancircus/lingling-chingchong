interface SessionStatus {
  status: 'queued' | 'started' | 'in_progress' | 'done' | 'error';
  output?: any;
  error?: string;
}

export async function pollSessionStatus(
  sessionId: string,
  onProgress?: (status: SessionStatus) => void,
  initialDelay: number = 1000,
  maxAttempts: number = 600
): Promise<SessionStatus> {
  const { client } = await import('./client.js');
  const opencodeClient = client.getClient();

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const session = await opencodeClient.getSession(sessionId);
      const status: SessionStatus = {
        status: session.status as any,
        output: session.output,
        error: session.error
      };

      if (onProgress) {
        onProgress(status);
      }

      if (status.status === 'done' || status.status === 'error') {
        return status;
      }

      if (attempt === 0) {
        await new Promise(resolve => setTimeout(resolve, initialDelay));
      } else {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    } catch (error) {
      console.error(`Poll attempt ${attempt + 1} failed:`, error);
      if (attempt === maxAttempts - 1) {
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }

  throw new Error('Session polling timeout');
}