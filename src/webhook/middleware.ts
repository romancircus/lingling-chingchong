import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

export function verifyLinearSignature(req: Request, res: Response, next: NextFunction): Response | void {
  const signature = req.headers['linear-signature'] as string;
  const hmacSecret = process.env.LINEAR_WEBHOOK_SECRET;
  
  if (!hmacSecret) {
    console.error('LINEAR_WEBHOOK_SECRET not configured');
    return res.status(500).json({ message: 'Webhook secret not configured' });
  }

  if (!signature) {
    return res.status(401).json({ message: 'Missing signature' });
  }

  const body = req.body;
  const bodyString = typeof body === 'string' ? body : JSON.stringify(body);
  
  const expectedSignature = crypto
    .createHmac('sha256', hmacSecret)
    .update(bodyString)
    .digest('hex');

  if (signature !== expectedSignature) {
    console.warn('Invalid signature from Linear webhook');
    return res.status(401).json({ message: 'Invalid signature' });
  }

  next();
}