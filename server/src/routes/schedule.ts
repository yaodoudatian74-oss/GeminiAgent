import { Router } from 'express';
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { runSchedule, scheduleNextRun } from '../services/schedule.js';
import { logActivity } from '../services/store.js';

export const scheduleRouter = Router();

function hydrate(s: any) { return { ...s, enabled: !!s.enabled, config: safe(s.config, {}) }; }
function safe<T>(s: string, f: T): T { try { return JSON.parse(s) as T; } catch { return f; } }

scheduleRouter.get('/', (_req, res) => {
  res.json((db.prepare('SELECT * FROM schedules ORDER BY created_at DESC').all() as any[]).map(hydrate));
});

scheduleRouter.post('/', (req, res) => {
  const { name, kind, intervalMinutes, config } = req.body ?? {};
  if (!name || !kind) return res.status(400).json({ error: '名称と種別が必要です' });
  const iv = Math.max(5, Number(intervalMinutes) || 1440);
  const id = nanoid();
  const cfg = { ...(config ?? {}), intervalMinutes: iv };
  db.prepare(
    `INSERT INTO schedules (id, name, cron, kind, enabled, next_run, config)
     VALUES (?, ?, ?, ?, 1, ?, ?)`
  ).run(id, name, `${iv}分ごと`, kind, scheduleNextRun(iv), JSON.stringify(cfg));
  logActivity('president', 'スケジュール作成', name);
  res.status(201).json(hydrate(db.prepare('SELECT * FROM schedules WHERE id = ?').get(id)));
});

scheduleRouter.patch('/:id', (req, res) => {
  const s = db.prepare('SELECT * FROM schedules WHERE id = ?').get(req.params.id) as any;
  if (!s) return res.status(404).json({ error: 'スケジュールが見つかりません' });
  const { enabled, name } = req.body ?? {};
  db.prepare('UPDATE schedules SET enabled = ?, name = ? WHERE id = ?').run(
    enabled === undefined ? s.enabled : enabled ? 1 : 0,
    name ?? s.name,
    req.params.id
  );
  res.json(hydrate(db.prepare('SELECT * FROM schedules WHERE id = ?').get(req.params.id)));
});

scheduleRouter.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM schedules WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// 今すぐ実行
scheduleRouter.post('/:id/run', async (req, res) => {
  try { await runSchedule(req.params.id); res.json({ ok: true }); }
  catch (e) { res.status(502).json({ error: (e as Error).message }); }
});
