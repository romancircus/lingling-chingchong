export interface SessionStatus {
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
      const statusResult = await opencodeClient.session.status({});
      const sessionStatusMap = statusResult.data;

      let status: SessionStatus;

      if (sessionStatusMap && sessionStatusMap[sessionId]) {
        const sessionStatus = sessionStatusMap[sessionId];

        if (sessionStatus.type === 'idle') {
          status = { status: 'done' };
        } else if (sessionStatus.type === 'retry') {
          status = { status: 'in_progress' };
        } else if (sessionStatus.type === 'busy') {
          status = { status: 'in_progress' };
        } else {
          status = { status: 'in_progress' };
        }
      } else {
        status = { status: 'done' };
      }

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