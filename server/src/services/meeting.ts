/**
 * PHASE 3: AI社員会議
 * 参加社員が順に発言(各自のペルソナでGemini) → 司令塔が要約+結論 → 結論をタスク化可能。
 */
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { getEmployee, buildSystemPrompt, type EmployeeRow } from './agent.js';
import { generate, generateJson } from './gemini.js';
import { notify, logActivity } from './store.js';

export interface Conclusion { decision: string; taskTitle?: string; assigneeId?: string }

export function createMeeting(kind: string, topic: string): string {
  const id = nanoid();
  db.prepare('INSERT INTO meetings (id, kind, topic, status) VALUES (?, ?, ?, ?)').run(
    id, kind, topic, '開催中'
  );
  logActivity('president', '会議開催', `${kind}: ${topic}`);
  return id;
}

function addMsg(meetingId: string, emp: EmployeeRow | null, speaker: string, content: string): void {
  db.prepare(
    'INSERT INTO meeting_messages (id, meeting_id, employee_id, speaker, content) VALUES (?, ?, ?, ?, ?)'
  ).run(nanoid(), meetingId, emp?.id ?? null, speaker, content);
}

/**
 * 会議を進行。参加社員が順に1回ずつ発言し、最後に司令塔(emp-cmd)が要約と結論を出す。
 */
export async function runMeeting(
  meetingId: string,
  participantIds: string[]
): Promise<{ conclusions: Conclusion[]; summary: string }> {
  const meeting = db.prepare('SELECT * FROM meetings WHERE id = ?').get(meetingId) as any;
  if (!meeting) throw new Error('会議が見つかりません');

  const participants = participantIds
    .map((id) => getEmployee(id))
    .filter((e): e is EmployeeRow => !!e && !!e.active);
  if (participants.length === 0) throw new Error('稼働中の参加社員がいません');

  const transcript: string[] = [];
  const header = `会議種別: ${meeting.kind}\n議題: ${meeting.topic}`;

  // 各社員が順に発言
  for (const p of participants) {
    const system = buildSystemPrompt(p);
    const prompt = [
      `# ${meeting.kind}`,
      header,
      transcript.length ? `# これまでの発言\n${transcript.join('\n')}` : '',
      '',
      `${p.name}(${p.role})として、専門家の立場から議題に対する意見・提案を2〜4文で簡潔に述べてください。`,
      '前の発言があれば踏まえ、重複を避けて専門性を出してください。',
    ].filter(Boolean).join('\n');
    try {
      const say = await generate({ system, prompt, model: p.model, employeeId: p.id, temperature: 0.8 });
      addMsg(meetingId, p, p.name, say);
      transcript.push(`${p.name}(${p.role}): ${say}`);
      db.prepare('UPDATE employees SET status = ? WHERE id = ?').run('稼働中', p.id);
    } catch (e) {
      addMsg(meetingId, p, p.name, `(発言できませんでした: ${(e as Error).message})`);
    }
  }

  // 司令塔が要約+結論
  const cmd = getEmployee('emp-cmd')!;
  const sysCmd = buildSystemPrompt(cmd);
  const promptCmd = [
    `# ${meeting.kind} の総括`,
    header,
    `# 全発言\n${transcript.join('\n')}`,
    '',
    'あなたは総合司令塔です。会議を総括し、要約と「実行すべき結論」をまとめてください。',
    '各結論は可能な限り具体的なタスクに落とし込みます。担当は参加社員のIDから選べます:',
    participants.map((p) => `- ${p.id}: ${p.name}(${p.role})`).join('\n'),
    '',
    'JSON形式:',
    '{ "summary": "会議要約", "conclusions": [{ "decision": "決定事項", "taskTitle": "タスク名(任意)", "assigneeId": "emp-xxx(任意)" }] }',
  ].join('\n');

  const res = await generateJson<{ summary: string; conclusions: Conclusion[] }>({
    system: sysCmd, prompt: promptCmd, model: cmd.model, employeeId: cmd.id, temperature: 0.5,
  });
  addMsg(meetingId, cmd, `${cmd.name}(総括)`, res.summary ?? '');

  db.prepare('UPDATE meetings SET status = ?, summary = ?, conclusions = ? WHERE id = ?').run(
    '終了', res.summary ?? '', JSON.stringify(res.conclusions ?? []), meetingId
  );
  notify('success', '会議終了', `${meeting.kind}: ${meeting.topic}`);
  logActivity(cmd.id, '会議総括', meeting.topic);
  return { conclusions: res.conclusions ?? [], summary: res.summary ?? '' };
}

/** 会議の結論をタスク化 (仕様: 会議結果を実際のタスクに反映) */
export function conclusionsToTasks(meetingId: string): number {
  const meeting = db.prepare('SELECT * FROM meetings WHERE id = ?').get(meetingId) as any;
  if (!meeting) throw new Error('会議が見つかりません');
  let conclusions: Conclusion[] = [];
  try { conclusions = JSON.parse(meeting.conclusions ?? '[]'); } catch { /* noop */ }
  let created = 0;
  for (const c of conclusions) {
    if (!c.taskTitle) continue;
    db.prepare(
      `INSERT INTO tasks (id, title, detail, assignee_id, origin, priority)
       VALUES (?, ?, ?, ?, 'meeting', 2)`
    ).run(nanoid(), c.taskTitle, c.decision ?? '', c.assigneeId ?? null);
    created++;
  }
  if (created) notify('info', '会議結論をタスク化', `${created}件のタスクを作成しました`);
  return created;
}
