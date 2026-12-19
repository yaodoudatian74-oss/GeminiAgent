/**
 * PHASE 9: 品質検査・自動修正
 * 品質監査責任者(emp-qa)が記事を検査し、不合格ならライター(emp-writer)が修正。
 * 再試行は qa_max_retry 回まで(無限ループ防止)。
 */
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { getEmployee, buildSystemPrompt } from './agent.js';
import { generateJson } from './gemini.js';
import { notify, logActivity, getSetting } from './store.js';

export interface QaItem { name: string; pass: boolean; comment: string }
export interface QaResult {
  passed: boolean;
  score: number;             // 0-100
  items: QaItem[];
  issues: string[];
  revisionInstructions: string;
}

const CHECKLIST = [
  '情報の正確性', '引用元', '数字', '日付', '情報の鮮度', '誤字脱字',
  '不自然な日本語', '内容の重複', 'タイトルと本文の一致', '読者への価値',
  '誇張表現', '根拠のない情報', '著作権', 'noteの利用規約への配慮',
];

export async function runQa(articleId: string): Promise<QaResult> {
  const article = db.prepare('SELECT * FROM articles WHERE id = ?').get(articleId) as any;
  if (!article) throw new Error('記事が見つかりません');
  const qa = getEmployee('emp-qa');
  if (!qa) throw new Error('品質監査担当が見つかりません');

  const system = buildSystemPrompt(qa);
  const prompt = [
    '# 記事の品質検査',
    `タイトル: ${article.title}`,
    `本文:\n${article.body}`,
    '',
    '以下の各項目を検査し、合否と理由を返してください。',
    CHECKLIST.map((c, i) => `${i + 1}. ${c}`).join('\n'),
    '',
    '判定基準: 重大な問題(誤情報/著作権/規約違反/根拠なし断定)が1つでもあれば不合格。',
    'score は総合品質0-100。80以上を合格目安とします。',
    '',
    'JSON形式:',
    '{',
    '  "passed": true,',
    '  "score": 85,',
    '  "items": [{ "name": "情報の正確性", "pass": true, "comment": "" }],',
    '  "issues": ["問題点があれば具体的に"],',
    '  "revisionInstructions": "不合格の場合、ライターへの具体的な修正指示"',
    '}',
  ].join('\n');

  const result = await generateJson<QaResult>({
    system, prompt, model: qa.model, employeeId: qa.id, temperature: 0.3,
  });

  db.prepare(
    `UPDATE articles SET qa_result = ?, quality_score = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(
    JSON.stringify(result),
    result.score ?? 0,
    result.passed ? '公開準備完了' : '修正中',
    articleId
  );
  db.prepare('UPDATE employees SET status = ? WHERE id = ?').run('稼働中', qa.id);
  notify(
    result.passed ? 'success' : 'warning',
    result.passed ? '品質検査 合格' : '品質検査 不合格',
    `「${article.title}」 スコア${result.score ?? 0}`
  );
  logActivity(qa.id, '品質検査', `${article.title} → ${result.passed ? '合格' : '不合格'}`);
  return result;
}

/** 1回の修正: ライターが指示に基づき本文を改稿し、新バージョンを保存 */
async function reviseArticle(articleId: string, instructions: string): Promise<void> {
  const article = db.prepare('SELECT * FROM articles WHERE id = ?').get(articleId) as any;
  const writer = getEmployee('emp-writer');
  if (!writer) throw new Error('ライターが見つかりません');
  const system = buildSystemPrompt(writer);
  const prompt = [
    '# 記事の修正依頼(品質検査からの差し戻し)',
    `タイトル: ${article.title}`,
    `現在の本文:\n${article.body}`,
    '',
    `品質監査からの修正指示:\n${instructions}`,
    '',
    '指示に従って本文を改善してください。根拠のない断定は避け、不確かな点は[要確認]と明記します。',
    'JSON形式で返してください: { "title": "タイトル", "body": "改稿後のMarkdown本文" }',
  ].join('\n');
  const result = await generateJson<{ title: string; body: string }>({
    system, prompt, model: writer.model, employeeId: writer.id, temperature: 0.6,
  });
  db.prepare(
    `UPDATE articles SET title = ?, body = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(result.title ?? article.title, result.body ?? article.body, articleId);
  db.prepare(
    'INSERT INTO article_versions (id, article_id, body, note) VALUES (?, ?, ?, ?)'
  ).run(nanoid(), articleId, result.body ?? article.body, `修正: ${instructions.slice(0, 40)}`);
  logActivity(writer.id, '記事修正', article.title);
}

/** 検査→不合格なら修正→再検査 を上限まで繰り返す */
export async function runQaWithAutoFix(articleId: string): Promise<{
  passed: boolean; attempts: number; finalScore: number; history: QaResult[];
}> {
  const maxRetry = Math.max(0, Number(getSetting('qa_max_retry') ?? '3'));
  const history: QaResult[] = [];
  let attempt = 0;
  let result = await runQa(articleId);
  history.push(result);

  while (!result.passed && attempt < maxRetry) {
    attempt++;
    await reviseArticle(articleId, result.revisionInstructions || history.map(h => h.issues.join('; ')).join(' / '));
    result = await runQa(articleId);
    history.push(result);
  }

  if (!result.passed) {
    db.prepare(`UPDATE articles SET status = '修正中' WHERE id = ?`).run(articleId);
    notify('warning', '自動修正の上限到達', `再試行${maxRetry}回でも合格に至りませんでした。社長の判断が必要です。`);
  }
  return { passed: result.passed, attempts: attempt, finalScore: result.score ?? 0, history };
}
