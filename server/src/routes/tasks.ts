import { Router } from 'express';
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { logActivity, notify } from '../services/store.js';

export const tasksRouter = Router();

const STATUSES = [
  '未着手', '待機中', '実行中', '確認中', '修正中', '承認待ち', '完了', '失敗', '停止',
];

tasksRouter.get('/', (req, res) => {
  const status = req.query.status as string | undefined;
  const rows = status
    ? db.prepare('SELECT * FROM tasks WHERE status = ? ORDER BY priority, created_at DESC').all(status)
    : db.prepare('SELECT * FROM tasks ORDER BY priority, created_at DESC').all();
  res.json(rows);
});

tasksRouter.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'タスクが見つかりません' });
  const subtasks = db.prepare('SELECT * FROM tasks WHERE parent_id = ? ORDER BY created_at').all(req.params.id);
  res.json({ ...row, subtasks });
});

// タスク作成 (社長の指示)
tasksRouter.post('/', (req, res) => {
  const { title, detail, priority, assigneeId, parentId, origin, relatedType, relatedId } = req.body ?? {};
  if (!title || !String(title).trim()) return res.status(400).json({ error: 'タイトルが必要です' });
  const id = nanoid();
  db.prepare(
    `INSERT INTO tasks (id, title, detail, priority, assignee_id, parent_id, origin, related_type, related_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    String(title).trim(),
    detail ?? null,
    priority ?? 3,
    assigneeId ?? null,
    parentId ?? null,
    origin ?? 'president',
    relatedType ?? null,
    relatedId ?? null
  );
  logActivity('president', 'タスク作成', String(title));
  res.status(201).json(db.prepare('SELECT * FROM tasks WHERE id = ?').get(id));
});

// タスク更新 (状態遷移・結果・引き継ぎ)
tasksRouter.patch('/:id', (req, res) => {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id) as any;
  if (!task) return res.status(404).json({ error: 'タスクが見つかりません' });
  const { status, result, error, assigneeId, handover, priority, detail } = req.body ?? {};
  if (status && !STATUSES.includes(status)) {
    return res.status(400).json({ error: `不正な状態: ${status}` });
  }
  const fields: string[] = [];
  const vals: any[] = [];
  const set = (col: string, val: any) => { fields.push(`${col} = ?`); vals.push(val); };
  if (status !== undefined) set('status', status);
  if (result !== undefined) set('result', result);
  if (error !== undefined) set('error', error);
  if (assigneeId !== undefined) set('assignee_id', assigneeId);
  if (handover !== undefined) set('handover', typeof handover === 'string' ? handover : JSON.stringify(handover));
  if (priority !== undefined) set('priority', priority);
  if (detail !== undefined) set('detail', detail);
  fields.push(`updated_at = datetime('now')`);
  vals.push(req.params.id);
  db.prepare(`UPDATE tasks SET ${fields.join(', ')} WHERE id = ?`).run(...vals);

  if (status === '完了') {
    if (task.assignee_id) {
      db.prepare('UPDATE employees SET tasks_done = tasks_done + 1 WHERE id = ?').run(task.assignee_id);
    }
    notify('success', 'タスク完了', task.title);
  } else if (status === '失敗') {
    notify('error', 'タスク失敗', `${task.title}: ${error ?? ''}`);
  } else if (status === '承認待ち') {
    notify('warning', '承認待ちタスク', task.title);
  }
  res.json(db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id));
});

tasksRouter.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});
