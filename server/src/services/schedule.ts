/**
 * PHASE 14: スケジュール・自律運用
 * サーバー内のインターバルで、期限が来たスケジュールを実行する。
 * スケジュール定義はDBに永続化され、再起動後も next_run から復元される。
 * 【OS制約の正直な注意】バックグラウンド実行はサーバープロセスが起動している間のみ有効。
 */
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { getEmployee, buildSystemPrompt } from './agent.js';
import { generate, hasApiKey } from './gemini.js';
import { notify, logActivity } from './store.js';
import { runResearch } from './workflow.js';
import { createMeeting, runMeeting } from './meeting.js';

function nextRunFrom(now: Date, intervalMinutes: number): string {
  return new Date(now.getTime() + intervalMinutes * 60_000).toISOString();
}

export async function runReport(period: '日次' | '週次' | '月次'): Promise<string> {
  const emp = getEmployee('emp-ops')!;
  const stats = {
    articles: (db.prepare('SELECT COUNT(*) c FROM articles').get() as any).c,
    published: (db.prepare("SELECT COUNT(*) c FROM articles WHERE status='公開済み'").get() as any).c,
    tasksDone: (db.prepare("SELECT COUNT(*) c FROM tasks WHERE status='完了'").get() as any).c,
    research: (db.prepare('SELECT COUNT(*) c FROM research').get() as any).c,
  };
  const system = buildSystemPrompt(emp);
  const out = await generate({
    system,
    prompt: [
      `# ${period}レポート作成`,
      `会社の実績データ: ${JSON.stringify(stats)}`,
      '会社の状態と成果を社長向けに分かりやすくまとめてください。実測と推測は分けてください。',
    ].join('\n'),
    model: emp.model, employeeId: emp.id, temperature: 0.4,
  });
  db.prepare(
    `INSERT INTO knowledge (id, category, title, content, tags) VALUES (?, '経営レポート', ?, ?, ?)`
  ).run(nanoid(), `${period}レポート ${new Date().toLocaleDateString('ja-JP')}`, out, JSON.stringify([period, 'レポート']));
  notify('info', `${period}レポート作成`, 'ナレッジに保存しました');
  return out;
}

export async function runSchedule(scheduleId: string): Promise<void> {
  const s = db.prepare('SELECT * FROM schedules WHERE id = ?').get(scheduleId) as any;
  if (!s) throw new Error('スケジュールが見つかりません');
  if (!hasApiKey()) {
    notify('error', 'スケジュール実行失敗', `${s.name}: Gemini APIキーが未設定です`);
    return;
  }
  let config: any = {};
  try { config = JSON.parse(s.config ?? '{}'); } catch { /* noop */ }

  try {
    if (s.kind === 'research') {
      await runResearch(config.theme || '今注目のテーマ');
    } else if (s.kind === 'report') {
      await runReport(config.period || '週次');
    } else if (s.kind === 'meeting') {
      const mid = createMeeting('経営会議', config.topic || '週次の運用状況と次週の目標');
      const heads = (db.prepare(
        "SELECT id FROM employees WHERE active=1 AND department_code IN ('A','B','C','F','G','H') ORDER BY order_no"
      ).all() as any[]).map((r) => r.id);
      await runMeeting(mid, heads);
    }
    db.prepare("UPDATE schedules SET last_run = datetime('now') WHERE id = ?").run(scheduleId);
    logActivity('system', 'スケジュール実行', s.name);
  } catch (e) {
    notify('error', 'スケジュール実行エラー', `${s.name}: ${(e as Error).message}`);
  }
}

let timer: NodeJS.Timeout | null = null;

export function startScheduler(): void {
  if (timer) return;
  const tick = async () => {
    const nowIso = new Date().toISOString();
    const due = db.prepare(
      'SELECT * FROM schedules WHERE enabled = 1 AND next_run IS NOT NULL AND next_run <= ?'
    ).all(nowIso) as any[];
    for (const s of due) {
      let config: any = {};
      try { config = JSON.parse(s.config ?? '{}'); } catch { /* noop */ }
      const interval = Math.max(5, Number(config.intervalMinutes) || 1440);
      // 先に次回をずらしてから実行(多重起動防止)
      db.prepare('UPDATE schedules SET next_run = ? WHERE id = ?').run(nextRunFrom(new Date(), interval), s.id);
      await runSchedule(s.id);
    }
  };
  timer = setInterval(() => { tick().catch(() => {}); }, 60_000);
  // 起動直後にも一度
  tick().catch(() => {});
}

export function scheduleNextRun(intervalMinutes: number): string {
  return nextRunFrom(new Date(), Math.max(5, intervalMinutes));
}
