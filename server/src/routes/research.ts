import { Router } from 'express';
import { db } from '../db.js';
import { runResearch, runPlanning } from '../services/workflow.js';
import { hasApiKey } from '../services/gemini.js';

export const researchRouter = Router();

function hydrateResearch(r: any) {
  return { ...r, findings: safe(r.findings, { facts: [], assumptions: [], hypotheses: [] }) };
}
function safe<T>(s: string, f: T): T { try { return JSON.parse(s) as T; } catch { return f; } }

researchRouter.get('/', (_req, res) => {
  res.json((db.prepare('SELECT * FROM research ORDER BY created_at DESC LIMIT 100').all() as any[]).map(hydrateResearch));
});

researchRouter.get('/:id', (req, res) => {
  const r = db.prepare('SELECT * FROM research WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'リサーチが見つかりません' });
  const sources = db.prepare('SELECT * FROM sources WHERE research_id = ?').all(req.params.id);
  const plans = db.prepare('SELECT * FROM plans WHERE research_id = ? ORDER BY created_at').all(req.params.id);
  res.json({ ...hydrateResearch(r), sources, plans });
});

// リサーチ実行
researchRouter.post('/', async (req, res) => {
  if (!hasApiKey()) return res.status(400).json({ error: 'Gemini APIキーが未設定です' });
  const theme = String(req.body?.theme ?? '').trim();
  if (!theme) return res.status(400).json({ error: 'テーマを入力してください' });
  try {
    const { id, result } = await runResearch(theme);
    res.status(201).json({ id, ...result });
  } catch (e) {
    res.status(502).json({ error: (e as Error).message });
  }
});

// 企画生成(リサーチから複数企画)
researchRouter.post('/:id/plan', async (req, res) => {
  if (!hasApiKey()) return res.status(400).json({ error: 'Gemini APIキーが未設定です' });
  try {
    const plans = await runPlanning(req.params.id, Number(req.body?.count) || 3);
    res.status(201).json(plans);
  } catch (e) {
    res.status(502).json({ error: (e as Error).message });
  }
});
