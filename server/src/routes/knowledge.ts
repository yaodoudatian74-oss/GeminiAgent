import { Router } from 'express';
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { logActivity } from '../services/store.js';

export const knowledgeRouter = Router();

function hydrate(k: any) { return { ...k, tags: safe(k.tags, []) }; }
function safe<T>(s: string, f: T): T { try { return JSON.parse(s) as T; } catch { return f; } }

knowledgeRouter.get('/', (req, res) => {
  const q = (req.query.q as string | undefined)?.trim();
  const cat = req.query.category as string | undefined;
  let rows: any[];
  if (q) {
    const like = `%${q}%`;
    rows = db.prepare(
      'SELECT * FROM knowledge WHERE title LIKE ? OR content LIKE ? ORDER BY created_at DESC LIMIT 200'
    ).all(like, like);
  } else if (cat) {
    rows = db.prepare('SELECT * FROM knowledge WHERE category = ? ORDER BY created_at DESC').all(cat);
  } else {
    rows = db.prepare('SELECT * FROM knowledge ORDER BY created_at DESC LIMIT 200').all();
  }
  res.json(rows.map(hydrate));
});

knowledgeRouter.post('/', (req, res) => {
  const { category, title, content, tags } = req.body ?? {};
  if (!title || !content) return res.status(400).json({ error: 'タイトルと内容が必要です' });
  const id = nanoid();
  db.prepare('INSERT INTO knowledge (id, category, title, content, tags) VALUES (?, ?, ?, ?, ?)')
    .run(id, category ?? '方針', title, content, JSON.stringify(tags ?? []));
  logActivity('president', 'ナレッジ追加', title);
  res.status(201).json(hydrate(db.prepare('SELECT * FROM knowledge WHERE id = ?').get(id)));
});

knowledgeRouter.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM knowledge WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

knowledgeRouter.get('/categories', (_req, res) => {
  res.json(db.prepare('SELECT category, COUNT(*) c FROM knowledge GROUP BY category').all());
});
