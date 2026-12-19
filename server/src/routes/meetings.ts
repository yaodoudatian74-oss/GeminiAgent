import { Router } from 'express';
import { db } from '../db.js';
import { createMeeting, runMeeting, conclusionsToTasks } from '../services/meeting.js';
import { hasApiKey } from '../services/gemini.js';

export const meetingsRouter = Router();

meetingsRouter.get('/', (_req, res) => {
  res.json(db.prepare('SELECT * FROM meetings ORDER BY created_at DESC LIMIT 100').all());
});

meetingsRouter.get('/:id', (req, res) => {
  const m = db.prepare('SELECT * FROM meetings WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: '会議が見つかりません' });
  const messages = db
    .prepare('SELECT * FROM meeting_messages WHERE meeting_id = ? ORDER BY created_at ASC')
    .all(req.params.id);
  res.json({ ...m, messages });
});

// 会議を作成して即実行
meetingsRouter.post('/run', async (req, res) => {
  if (!hasApiKey()) return res.status(400).json({ error: 'Gemini APIキーが未設定です' });
  const { kind, topic, participantIds } = req.body ?? {};
  if (!topic || !Array.isArray(participantIds) || participantIds.length === 0) {
    return res.status(400).json({ error: '議題と参加社員を指定してください' });
  }
  try {
    const id = createMeeting(kind || '企画会議', topic);
    const result = await runMeeting(id, participantIds);
    res.json({ id, ...result });
  } catch (e) {
    res.status(502).json({ error: (e as Error).message });
  }
});

// 結論をタスク化
meetingsRouter.post('/:id/tasks', (req, res) => {
  try {
    const created = conclusionsToTasks(req.params.id);
    res.json({ created });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});
