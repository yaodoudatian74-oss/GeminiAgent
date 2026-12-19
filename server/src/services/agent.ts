/**
 * AI社員エージェント層
 * 社員のpersona + 会社方針 + 文脈を組み立ててGeminiを呼び出す。
 * ここが「名前だけ社員」ではなく、各社員に実際の専門業務をさせる中核。
 */
import { db } from '../db.js';
import { generate, GeminiError } from './gemini.js';
import { getSetting } from './store.js';

export interface EmployeeRow {
  id: string;
  name: string;
  role: string;
  department_code: string;
  expertise: string;
  personality: string;
  speaking_style: string;
  strengths: string;
  skill_ids: string;
  model: string;
  persona: string;
  status: string;
  active: number;
}

export function getEmployee(id: string): EmployeeRow | undefined {
  return db.prepare('SELECT * FROM employees WHERE id = ?').get(id) as EmployeeRow | undefined;
}

export function buildSystemPrompt(emp: EmployeeRow): string {
  const companyName = getSetting('company_name') ?? 'NOTE AI COMPANY ULTIMATE';
  const policy = getSetting('company_policy') ?? '';
  const noteAccount = getSetting('note_account') || '(未設定)';
  const dept = db.prepare('SELECT name, mission FROM departments WHERE code = ?').get(
    emp.department_code
  ) as { name: string; mission: string } | undefined;

  return [
    `# 会社: ${companyName}`,
    `会社方針: ${policy}`,
    `運用対象noteアカウント: ${noteAccount} (1アカウントのみ)`,
    `あなたの所属部門: ${dept?.name ?? ''} (使命: ${dept?.mission ?? ''})`,
    '',
    emp.persona,
    '',
    '# 全社共通ルール',
    '- ユーザーは会社の社長です。敬意をもって対応します。',
    '- 実行していない作業を完了扱いにしません。',
    '- 事実・推測・仮説を区別します。不確かなことは断定しません。',
    '- noteの利用規約と著作権を守ります。公式投稿APIは無いため自動投稿を「実装済み」と偽りません。',
    '- 有料記事の公開・価格変更・会社方針に関わる決定は社長承認が必要です。',
    '- 秘密情報(APIキー等)を出力しません。',
  ].join('\n');
}

/** 社員として1発話を生成 */
export async function speakAs(
  emp: EmployeeRow,
  userMessage: string,
  history?: Array<{ role: string; content: string }>
): Promise<string> {
  const system = buildSystemPrompt(emp);
  const convo = (history ?? [])
    .map((m) => `${m.role}: ${m.content}`)
    .join('\n');
  const prompt = [
    convo ? `# これまでの会話\n${convo}\n` : '',
    `# 社長からのメッセージ\n${userMessage}`,
    '',
    `上記に対し、${emp.name}(${emp.role})として専門性を活かして簡潔に日本語で回答してください。`,
  ].join('\n');

  return generate({ system, prompt, model: emp.model, employeeId: emp.id });
}

export { GeminiError };
