export interface LinearWebhookPayload {
  action: string;
  url: string;
  createdAt: string;
  data: any;
  event: {
    type: string;
    delegate?: string;
    [key: string]: any;
  };
}

export function parseLinearPayload(body: any): LinearWebhookPayload {
  return {
    action: body.action || 'unknown',
    url: body.url || '',
    createdAt: body.createdAt || '',
    data: body.data || {},
    event: {
      type: body.event?.type || '',
      delegate: body.event?.delegate || '',
      ...body.event
    }
  };
}