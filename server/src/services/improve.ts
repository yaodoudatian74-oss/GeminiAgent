/**
 * PHASE 15: 自己評価・改善・自動引き継ぎ
 */
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { getEmployee, buildSystemPrompt } from './agent.js';
import { generateJson } from './gemini.js';
import { notify, logActivity } from './store.js';

export async function selfEvaluate(employeeId: string): Promise<{ score: number; evaluation: string; improvements: string[] }> {
  const emp = getEmployee(employeeId);
  if (!emp) throw new Error('社員が見つかりません');
  const tasks = db.prepare(
    "SELECT title, status, result, error FROM tasks WHERE assignee_id = ? ORDER BY updated_at DESC LIMIT 15"
  ).all(employeeId);
  const system = buildSystemPrompt(emp);
  const prompt = [
    '# 自己評価',
    `あなた(${emp.name})の最近の業務:`,
    JSON.stringify(tasks),
    '',
    '自分の仕事の品質・正確性を振り返り、次回に活かす改善案を作ってください。',
    'JSON形式: { "score": 0-100, "evaluation": "評価文", "improvements": ["改善案"] }',
  ].join('\n');
  const res = await generateJson<{ score: number; evaluation: string; improvements: string[] }>({
    system, prompt, model: emp.model, employeeId: emp.id, temperature: 0.4,
  });
  db.prepare('UPDATE employees SET rating = ? WHERE id = ?').run(res.score ?? 0, employeeId);
  db.prepare(
    `INSERT INTO knowledge (id, category, title, content, tags) VALUES (?, '改善履歴', ?, ?, ?)`
  ).run(
    nanoid(), `${emp.name}の自己評価`,
    `評価(${res.score}): ${res.evaluation}\n改善案:\n- ${(res.improvements ?? []).join('\n- ')}`,
    JSON.stringify(['自己評価', emp.id])
  );
  logActivity(emp.id, '自己評価', `score=${res.score}`);
  return res;
}

/** 自動引き継ぎ: 停止/失敗したタスクを別の適切な社員に引き継ぐ(進捗を保持) */
export function handoverTask(taskId: string, toEmployeeId: string, progressNote?: string): void {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as any;
  if (!task) throw new Error('タスクが見つかりません');
  const to = getEmployee(toEmployeeId);
  if (!to) throw new Error('引き継ぎ先社員が見つかりません');
  const from = task.assignee_id ? getEmployee(task.assignee_id) : null;

  const handover = {
    fromId: task.assignee_id ?? null,
    fromName: from?.name ?? '-',
    toId: toEmployeeId,
    progress: progressNote ?? task.result ?? '',
    error: task.error ?? '',
    at: new Date().toISOString(),
    note: '同じ作業を最初からやり直さず、現在の進捗から継続すること',
  };
  db.prepare(
    `UPDATE tasks SET assignee_id = ?, status = '待機中', handover = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(toEmployeeId, JSON.stringify(handover), taskId);
  notify('info', 'タスク引き継ぎ', `${from?.name ?? '-'} → ${to.name}: ${task.title}`);
  logActivity('system', 'タスク引き継ぎ', `${task.title} → ${to.name}`);
}
