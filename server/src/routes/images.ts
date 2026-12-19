import { Router } from 'express';
import { db } from '../db.js';
import { createImage } from '../services/image.js';
import { hasApiKey } from '../services/gemini.js';

export const imagesRouter = Router();

function hydrate(i: any) { return { ...i, spec: safe(i.spec, null) }; }
function safe<T>(s: string, f: T): T { try { return JSON.parse(s) as T; } catch { return f; } }

imagesRouter.get('/', (_req, res) => {
  res.json((db.prepare(
    `SELECT im.*, a.title AS article_title FROM images im LEFT JOIN articles a ON a.id = im.article_id
     ORDER BY im.created_at DESC LIMIT 200`
  ).all() as any[]).map(hydrate));
});

// 画像制作室: 記事に紐付けず単体生成も可
imagesRouter.post('/', async (req, res) => {
  if (!hasApiKey()) return res.status(400).json({ error: 'Gemini APIキーが未設定です' });
  try {
    const result = await createImage(req.body?.articleId || null, req.body?.kind || 'アイキャッチ', req.body?.brief || '');
    res.status(201).json(result);
  } catch (e) {
    res.status(502).json({ error: (e as Error).message });
  }
});

imagesRouter.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM images WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});
