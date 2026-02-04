import express, { Request, Response } from 'express';
import { verifyLinearSignature } from './middleware.js';
import { parseLinearPayload } from './parser.js';

const router = express.Router();

router.post('/webhooks/linear', verifyLinearSignature, async (req: Request, res: Response) => {
  try {
    const payload = parseLinearPayload(req.body);
    
    if (payload.event.delegate !== 'lingling-chingchong') {
      return res.status(202).json({ message: 'Delegate not lingling-chingchong, skipping' });
    }

    console.log('Processing webhook:', payload.action, payload.event.type);
    
    res.status(200).json({ message: 'Webhook received', processed: true });
  } catch (error) {
    console.error('Webhook processing error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

export default router;