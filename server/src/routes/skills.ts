import { Router } from 'express';
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { logActivity } from '../services/store.js';

export const skillsRouter = Router();

skillsRouter.get('/', (_req, res) => {
  res.json(
    (db.prepare('SELECT * FROM skills ORDER BY category, name').all() as any[]).map((s) => ({
      ...s,
      enabled: !!s.enabled,
    }))
  );
});

skillsRouter.post('/', (req, res) => {
  const { name, category, description } = req.body ?? {};
  if (!name) return res.status(400).json({ error: '名前が必要です' });
  const id = req.body?.id || `skill-${nanoid(6)}`;
  db.prepare(
    'INSERT INTO skills (id, name, category, description, enabled) VALUES (?, ?, ?, ?, 1)'
  ).run(id, name, category ?? 'その他', description ?? '');
  logActivity('president', 'スキル追加', name);
  res.status(201).json(db.prepare('SELECT * FROM skills WHERE id = ?').get(id));
});

skillsRouter.patch('/:id', (req, res) => {
  const skill = db.prepare('SELECT * FROM skills WHERE id = ?').get(req.params.id) as any;
  if (!skill) return res.status(404).json({ error: 'スキルが見つかりません' });
  const { name, category, description, enabled } = req.body ?? {};
  db.prepare(
    'UPDATE skills SET name = ?, category = ?, description = ?, enabled = ? WHERE id = ?'
  ).run(
    name ?? skill.name,
    category ?? skill.category,
    description ?? skill.description,
    enabled === undefined ? skill.enabled : enabled ? 1 : 0,
    req.params.id
  );
  res.json(db.prepare('SELECT * FROM skills WHERE id = ?').get(req.params.id));
});

skillsRouter.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM skills WHERE id = ?').run(req.params.id);
  logActivity('president', 'スキル削除', req.params.id);
  res.json({ ok: true });
});
