import { Router } from 'express';
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { getEmployee, speakAs, buildSystemPrompt } from '../services/agent.js';
import { logActivity, notify } from '../services/store.js';
import { hasApiKey } from '../services/gemini.js';

export const employeesRouter = Router();

function hydrate(row: any) {
  return {
    ...row,
    strengths: safeJson(row.strengths, []),
    skillIds: safeJson(row.skill_ids, []),
    active: !!row.active,
  };
}
function safeJson<T>(s: string, fallback: T): T {
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

// 社員一覧 (部門情報付き)
employeesRouter.get('/', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT e.*, d.name AS department_name
       FROM employees e JOIN departments d ON d.code = e.department_code
       ORDER BY e.order_no`
    )
    .all();
  res.json(rows.map(hydrate));
});

// 社員詳細
employeesRouter.get('/:id', (req, res) => {
  const row = db
    .prepare(
      `SELECT e.*, d.name AS department_name, d.mission AS department_mission
       FROM employees e JOIN departments d ON d.code = e.department_code
       WHERE e.id = ?`
    )
    .get(req.params.id);
  if (!row) return res.status(404).json({ error: '社員が見つかりません' });
  res.json(hydrate(row));
});

// 社員の状態/在籍 更新 (社長操作)
employeesRouter.patch('/:id', (req, res) => {
  const emp = getEmployee(req.params.id);
  if (!emp) return res.status(404).json({ error: '社員が見つかりません' });
  const { status, active } = req.body ?? {};
  if (status !== undefined) {
    db.prepare('UPDATE employees SET status = ? WHERE id = ?').run(status, emp.id);
  }
  if (active !== undefined) {
    db.prepare('UPDATE employees SET active = ? WHERE id = ?').run(active ? 1 : 0, emp.id);
    logActivity('president', active ? '社員を稼働可に' : '社員を停止', emp.name);
  }
  res.json({ ok: true });
});

// 社員の会話履歴取得
employeesRouter.get('/:id/messages', (req, res) => {
  const channel = `president:${req.params.id}`;
  const rows = db
    .prepare('SELECT * FROM messages WHERE channel = ? ORDER BY created_at ASC LIMIT 200')
    .all(channel);
  res.json(rows);
});

// 社員とチャット (社長 → 社員): Geminiで実際に応答
employeesRouter.post('/:id/chat', async (req, res) => {
  const emp = getEmployee(req.params.id);
  if (!emp) return res.status(404).json({ error: '社員が見つかりません' });
  const message = String(req.body?.message ?? '').trim();
  if (!message) return res.status(400).json({ error: 'メッセージが空です' });
  if (!hasApiKey()) {
    return res
      .status(400)
      .json({ error: 'Gemini APIキーが未設定です。API設定画面で登録してください。' });
  }

  const channel = `president:${emp.id}`;
  const history = db
    .prepare('SELECT from_name AS role, content FROM messages WHERE channel = ? ORDER BY created_at ASC LIMIT 20')
    .all(channel) as Array<{ role: string; content: string }>;

  // 社長の発言を保存
  db.prepare(
    'INSERT INTO messages (id, channel, from_id, from_name, to_id, content) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(nanoid(), channel, 'president', '社長', emp.id, message);

  try {
    const reply = await speakAs(emp, message, history);
    db.prepare(
      'INSERT INTO messages (id, channel, from_id, from_name, to_id, content) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(nanoid(), channel, emp.id, emp.name, 'president', reply);
    db.prepare('UPDATE employees SET status = ? WHERE id = ?').run('稼働中', emp.id);
    res.json({ reply, employee: emp.name });
  } catch (e) {
    const msg = (e as Error).message;
    notify('error', `社員チャット失敗: ${emp.name}`, msg);
    res.status(502).json({ error: msg });
  }
});

// 社員のシステムプロンプト確認 (透明性のため・キーは含まれない)
employeesRouter.get('/:id/persona', (req, res) => {
  const emp = getEmployee(req.params.id);
  if (!emp) return res.status(404).json({ error: '社員が見つかりません' });
  res.json({ systemPrompt: buildSystemPrompt(emp) });
});
