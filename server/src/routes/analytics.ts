import { Router } from 'express';
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { marketingAdvice, revenueAdvice, analyzeData } from '../services/advisory.js';
import { hasApiKey } from '../services/gemini.js';
import { logActivity } from '../services/store.js';

export const analyticsRouter = Router();

// 実データ一覧
analyticsRouter.get('/', (_req, res) => {
  res.json(db.prepare(
    `SELECT an.*, a.title FROM analytics an LEFT JOIN articles a ON a.id = an.article_id
     ORDER BY an.recorded_at DESC LIMIT 200`
  ).all());
});

// 実データ入力(取得できた実測値のみ。推測で補わない)
analyticsRouter.post('/', (req, res) => {
  const { articleId, views, likes, comments, followers } = req.body ?? {};
  const id = nanoid();
  db.prepare(
    `INSERT INTO analytics (id, article_id, views, likes, comments, followers, source)
     VALUES (?, ?, ?, ?, ?, ?, 'manual')`
  ).run(id, articleId ?? null, num(views), num(likes), num(comments), num(followers));
  logActivity('president', '実データ入力', articleId ?? '');
  res.status(201).json(db.prepare('SELECT * FROM analytics WHERE id = ?').get(id));
});
function num(v: any): number | null { return v === '' || v == null ? null : Number(v); }

// AI分析
analyticsRouter.post('/analyze', async (_req, res) => {
  if (!hasApiKey()) return res.status(400).json({ error: 'Gemini APIキーが未設定です' });
  try { res.json({ analysis: await analyzeData() }); }
  catch (e) { res.status(502).json({ error: (e as Error).message }); }
});

// マーケ相談
analyticsRouter.post('/marketing', async (req, res) => {
  if (!hasApiKey()) return res.status(400).json({ error: 'Gemini APIキーが未設定です' });
  const q = String(req.body?.question ?? '').trim();
  if (!q) return res.status(400).json({ error: '相談内容を入力してください' });
  try { res.json({ advice: await marketingAdvice(q) }); }
  catch (e) { res.status(502).json({ error: (e as Error).message }); }
});

// 収益相談
analyticsRouter.post('/revenue', async (req, res) => {
  if (!hasApiKey()) return res.status(400).json({ error: 'Gemini APIキーが未設定です' });
  const q = String(req.body?.question ?? '').trim();
  if (!q) return res.status(400).json({ error: '相談内容を入力してください' });
  try { res.json({ advice: await revenueAdvice(q) }); }
  catch (e) { res.status(502).json({ error: (e as Error).message }); }
});
