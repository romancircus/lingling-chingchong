import express from 'express';
import webhookRouter from './webhook/receiver.js';

const app = express();
const PORT = 3001;

app.use(express.json());
app.use(webhookRouter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`lingling-chingchong webhook server running on port ${PORT}`);
});