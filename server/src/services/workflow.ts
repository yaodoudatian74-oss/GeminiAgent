/**
 * 業務フロー: リサーチ → 企画 → 執筆
 * 各工程を担当社員のペルソナでGeminiに実行させ、結果をDBに永続化する。
 *
 * 【正直な設計上の注意】
 * 現時点ではライブWeb検索(Bing等)が未接続のため、リサーチはGeminiの一般知識に基づく分析です。
 * そのため「事実/推測/仮説」を必ず区別させ、URLの捏造を禁止します(未検証はurl空欄+仮説扱い)。
 * ライブ検索はPHASE 4/6で接続予定。
 */
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { getEmployee, buildSystemPrompt, type EmployeeRow } from './agent.js';
import { generateJson } from './gemini.js';
import { notify, logActivity, getSetting } from './store.js';

function emp(id: string): EmployeeRow {
  const e = getEmployee(id);
  if (!e) throw new Error(`担当社員(${id})が見つかりません`);
  if (!e.active) throw new Error(`${e.name}は現在停止中です`);
  return e;
}

// ---------- リサーチ ----------
export interface ResearchResult {
  summary: string;
  findings: { facts: string[]; assumptions: string[]; hypotheses: string[] };
  audienceNeeds: string;
  competitor: string;
  usage: string;
  sources: Array<{ title: string; url: string; reliability: string; note: string }>;
}

export async function runResearch(theme: string): Promise<{ id: string; result: ResearchResult }> {
  const researcher = emp('emp-research');
  const system = buildSystemPrompt(researcher);
  const prompt = [
    `# リサーチ依頼`,
    `テーマ: ${theme}`,
    '',
    '以下を分析し、JSONで返してください。',
    '1. 今の需要/流行, 2. 読者が求めるもの, 3. 役立つ対象, 4. 読者の悩み, 5. 不足している記事, 6. 競合との差別化, 7. 提供価値, 8. 情報の鮮度/信頼性。',
    '',
    '重要な制約:',
    '- あなたは現在ライブWeb検索に接続していません。一般知識に基づく分析です。',
    '- 確実な事実のみ facts に、推測は assumptions に、検証が必要な仮説は hypotheses に分けてください。',
    '- URLを捏造してはいけません。検証済みの情報源が無ければ sources は空配列、または url を空文字にして reliability を「未検証(要確認)」としてください。',
    '',
    'JSON形式:',
    '{',
    '  "summary": "リサーチ要約",',
    '  "findings": { "facts": [], "assumptions": [], "hypotheses": [] },',
    '  "audienceNeeds": "読者ニーズ",',
    '  "competitor": "競合状況と差別化点",',
    '  "usage": "記事への活用方法",',
    '  "sources": [{ "title": "", "url": "", "reliability": "高/中/低/未検証(要確認)", "note": "" }]',
    '}',
  ].join('\n');

  const result = await generateJson<ResearchResult>({
    system, prompt, model: researcher.model, employeeId: researcher.id, temperature: 0.6,
  });

  const id = nanoid();
  db.prepare(
    `INSERT INTO research (id, theme, summary, findings, audience_needs, competitor, usage, employee_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id, theme, result.summary ?? '',
    JSON.stringify(result.findings ?? { facts: [], assumptions: [], hypotheses: [] }),
    result.audienceNeeds ?? '', result.competitor ?? '', result.usage ?? '', researcher.id
  );
  for (const s of result.sources ?? []) {
    db.prepare(
      'INSERT INTO sources (id, research_id, title, url, reliability, note) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(nanoid(), id, s.title ?? '', s.url ?? '', s.reliability ?? '未検証(要確認)', s.note ?? '');
  }
  db.prepare('UPDATE employees SET status = ? WHERE id = ?').run('稼働中', researcher.id);
  notify('success', 'リサーチ完了', `テーマ「${theme}」を${researcher.name}が調査しました`);
  logActivity(researcher.id, 'リサーチ実行', theme);
  return { id, result };
}

// ---------- 企画 (コンテンツ再利用: 1リサーチ→複数の独立企画) ----------
export interface PlanDraft {
  title: string;
  target: string;
  angle: string;
  outline: string[];
  paid: boolean;
}

export async function runPlanning(
  researchId: string,
  count = 3
): Promise<Array<{ id: string } & PlanDraft>> {
  const research = db.prepare('SELECT * FROM research WHERE id = ?').get(researchId) as any;
  if (!research) throw new Error('リサーチが見つかりません');
  const editor = emp('emp-editor');
  const system = buildSystemPrompt(editor);
  const prompt = [
    '# 記事企画依頼',
    `リサーチ要約: ${research.summary}`,
    `読者ニーズ: ${research.audience_needs}`,
    `競合/差別化: ${research.competitor}`,
    `活用方法: ${research.usage}`,
    '',
    `上記リサーチから、${count}本の「互いに独立した」記事企画を作ってください(同じ内容の使い回し禁止)。`,
    '初心者向け/専門/比較/実践/FAQ/事例 など切り口を変え、それぞれ独自の価値を持たせます。',
    '誇張や虚偽によるクリック誘導タイトルは禁止です。',
    '',
    'JSON配列で返してください:',
    '[{ "title": "", "target": "読者ターゲット", "angle": "切り口/独自価値", "outline": ["見出し1","見出し2"], "paid": false }]',
  ].join('\n');

  const drafts = await generateJson<PlanDraft[]>({
    system, prompt, model: editor.model, employeeId: editor.id, temperature: 0.8,
  });

  const out: Array<{ id: string } & PlanDraft> = [];
  for (const d of Array.isArray(drafts) ? drafts : []) {
    const id = nanoid();
    db.prepare(
      `INSERT INTO plans (id, title, target, angle, outline, paid, status, research_id, employee_id)
       VALUES (?, ?, ?, ?, ?, ?, '企画中', ?, ?)`
    ).run(
      id, d.title ?? '(無題)', d.target ?? '', d.angle ?? '',
      JSON.stringify(d.outline ?? []), d.paid ? 1 : 0, researchId, editor.id
    );
    out.push({ id, ...d });
  }
  db.prepare('UPDATE employees SET status = ? WHERE id = ?').run('稼働中', editor.id);
  notify('success', '記事企画完了', `${editor.name}が${out.length}本の企画を立案しました`);
  logActivity(editor.id, '企画立案', `${out.length}本 (research:${researchId})`);
  return out;
}

// ---------- 執筆 ----------
export interface WriteResult { title: string; body: string }

export async function runWriting(planId: string): Promise<{ articleId: string } & WriteResult> {
  const plan = db.prepare('SELECT * FROM plans WHERE id = ?').get(planId) as any;
  if (!plan) throw new Error('企画が見つかりません');
  if (plan.status === '却下') throw new Error('却下された企画は執筆できません');
  const writer = emp('emp-writer');
  const research = plan.research_id
    ? (db.prepare('SELECT * FROM research WHERE id = ?').get(plan.research_id) as any)
    : null;
  const outline = safeArr(plan.outline);
  const system = buildSystemPrompt(writer);
  const policy = getSetting('company_policy') ?? '';
  const prompt = [
    '# 記事執筆依頼',
    `タイトル案: ${plan.title}`,
    `読者ターゲット: ${plan.target}`,
    `切り口/独自価値: ${plan.angle}`,
    outline.length ? `構成案:\n${outline.map((o, i) => `${i + 1}. ${o}`).join('\n')}` : '',
    research ? `リサーチ要約: ${research.summary}` : '',
    research ? `読者ニーズ: ${research.audience_needs}` : '',
    '',
    `会社方針: ${policy}`,
    '',
    '基本構造(タイトル/導入/問題提起/本文/具体例/解決方法/まとめ)を踏まえ、内容に応じて最適化してください。',
    'AIらしい不自然さを避け、自然で読みやすい日本語で執筆します。本文はMarkdown見出し(##)を使ってください。',
    '事実が不確かな箇所は断定せず「[要確認]」と明記し、品質検査に回せるようにしてください。',
    '',
    'JSON形式で返してください: { "title": "最終タイトル", "body": "Markdown本文" }',
  ].filter(Boolean).join('\n');

  const result = await generateJson<WriteResult>({
    system, prompt, model: writer.model, employeeId: writer.id, temperature: 0.75,
  });

  const articleId = nanoid();
  db.prepare(
    `INSERT INTO articles (id, title, body, status, paid, plan_id, employee_id)
     VALUES (?, ?, ?, '下書き', ?, ?, ?)`
  ).run(articleId, result.title ?? plan.title, result.body ?? '', plan.paid ? 1 : 0, planId, writer.id);
  db.prepare(
    'INSERT INTO article_versions (id, article_id, body, note) VALUES (?, ?, ?, ?)'
  ).run(nanoid(), articleId, result.body ?? '', '初稿');
  db.prepare("UPDATE plans SET status = '記事化済' WHERE id = ?").run(planId);
  db.prepare('UPDATE employees SET status = ? WHERE id = ?').run('稼働中', writer.id);
  notify('success', '記事ドラフト完成', `${writer.name}が「${result.title ?? plan.title}」を執筆しました`);
  logActivity(writer.id, '記事執筆', result.title ?? plan.title);
  return { articleId, title: result.title ?? plan.title, body: result.body ?? '' };
}

function safeArr(s: string): string[] {
  try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch { return []; }
}
