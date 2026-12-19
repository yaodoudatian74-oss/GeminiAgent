/**
 * PHASE 12: マーケティング / 収益化アドバイザリ
 * 実測値と予測値を必ず分離。有料記事の公開・価格変更・メンバーシップは社長承認必須。
 */
import { db } from '../db.js';
import { getEmployee, buildSystemPrompt } from './agent.js';
import { generate } from './gemini.js';
import { logActivity } from './store.js';

function recentAnalytics(): any[] {
  return db.prepare(
    `SELECT a.title, an.views, an.likes, an.comments, an.followers, an.recorded_at
     FROM analytics an LEFT JOIN articles a ON a.id = an.article_id
     ORDER BY an.recorded_at DESC LIMIT 20`
  ).all();
}

export async function marketingAdvice(question: string): Promise<string> {
  const emp = getEmployee('emp-marketer')!;
  const data = recentAnalytics();
  const system = buildSystemPrompt(emp);
  const prompt = [
    '# マーケティング相談',
    `社長からの相談: ${question}`,
    data.length ? `# 実測データ(手入力/取得済み)\n${JSON.stringify(data)}` : '# 実測データ: まだありません',
    '',
    '施策と期待効果をセットで提案してください。実測値と予測値は必ず分けて示し、',
    'データが無い部分は「推測」と明記してください。',
  ].join('\n');
  const out = await generate({ system, prompt, model: emp.model, employeeId: emp.id });
  logActivity(emp.id, 'マーケ提案', question.slice(0, 40));
  return out;
}

export async function revenueAdvice(question: string): Promise<string> {
  const emp = getEmployee('emp-revenue')!;
  const system = buildSystemPrompt(emp);
  const prompt = [
    '# 収益化相談',
    `社長からの相談: ${question}`,
    '',
    '有料記事/価格戦略/無料→有料導線/メンバーシップ/収益分析の観点で提案してください。',
    '金額・前提・リスクを明示し、実際の収益と予測値を必ず分けて示してください。',
    '重要: 有料記事の公開・価格変更・メンバーシップ関連は社長承認が必要です。提案に留め、勝手に実行はできません。',
  ].join('\n');
  const out = await generate({ system, prompt, model: emp.model, employeeId: emp.id });
  logActivity(emp.id, '収益提案', question.slice(0, 40));
  return out;
}

/** PHASE 13: データ分析 (実データのみ) */
export async function analyzeData(): Promise<string> {
  const emp = getEmployee('emp-ops')!;
  const data = recentAnalytics();
  if (data.length === 0) {
    return '分析対象の実データがまだありません。データ分析画面から記事の閲覧数・スキ・コメント等の実測値を入力してください。(取得できない数値は推測で補いません)';
  }
  const system = buildSystemPrompt(emp);
  const prompt = [
    '# 記事成果の分析',
    `# 実測データ\n${JSON.stringify(data)}`,
    '',
    '人気/不人気記事、成功要因、改善点を分析してください。',
    'この実測データに基づく事実と、そこからの推測を明確に分けてください。推測で数値を創作しないこと。',
  ].join('\n');
  return generate({ system, prompt, model: emp.model, employeeId: emp.id, temperature: 0.4 });
}
