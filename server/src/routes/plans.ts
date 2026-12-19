import { Router } from 'express';
import { db } from '../db.js';
import { runWriting } from '../services/workflow.js';
import { hasApiKey } from '../services/gemini.js';
import { logActivity } from '../services/store.js';

export const plansRouter = Router();

function hydrate(p: any) { return { ...p, outline: safe(p.outline, []), paid: !!p.paid }; }
function safe<T>(s: string, f: T): T { try { return JSON.parse(s) as T; } catch { return f; } }

plansRouter.get('/', (_req, res) => {
  res.json((db.prepare('SELECT * FROM plans ORDER BY created_at DESC LIMIT 200').all() as any[]).map(hydrate));
});

plansRouter.patch('/:id', (req, res) => {
  const p = db.prepare('SELECT * FROM plans WHERE id = ?').get(req.params.id) as any;
  if (!p) return res.status(404).json({ error: '企画が見つかりません' });
  const { status } = req.body ?? {};
  if (status) {
    db.prepare('UPDATE plans SET status = ? WHERE id = ?').run(status, req.params.id);
    logActivity('president', '企画' + status, p.title);
  }
  res.json(hydrate(db.prepare('SELECT * FROM plans WHERE id = ?').get(req.params.id)));
});

// 企画から執筆
plansRouter.post('/:id/write', async (req, res) => {
  if (!hasApiKey()) return res.status(400).json({ error: 'Gemini APIキーが未設定です' });
  try {
    const result = await runWriting(req.params.id);
    res.status(201).json(result);
  } catch (e) {
    res.status(502).json({ error: (e as Error).message });
  }
});
