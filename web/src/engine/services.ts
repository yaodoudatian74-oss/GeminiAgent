/** スタンドアロン版の業務ロジック(サーバーservicesの移植)。 */
import { db, getSetting, id, now, save, notify, logActivity, departments } from './store';
import { generate, generateJson, getEmployee, buildSystemPrompt } from './gemini';

function emp(empId: string): any {
  const e = getEmployee(empId);
  if (!e) throw new Error(`担当社員(${empId})が見つかりません`);
  if (!e.active) throw new Error(`${e.name}は現在停止中です`);
  return e;
}
function setStatus(empId: string, status: string) {
  const e = getEmployee(empId); if (e) { e.status = status; save(); }
}

// ---------- リサーチ ----------
export async function runResearch(theme: string) {
  const r = emp('emp-research');
  const system = buildSystemPrompt(r);
  const prompt = [
    '# リサーチ依頼', `テーマ: ${theme}`, '',
    '以下を分析し、JSONで返してください。',
    '1. 今の需要/流行, 2. 読者が求めるもの, 3. 役立つ対象, 4. 読者の悩み, 5. 不足している記事, 6. 競合との差別化, 7. 提供価値, 8. 情報の鮮度/信頼性。',
    '', '重要な制約:',
    '- あなたは現在ライブWeb検索に接続していません。一般知識に基づく分析です。',
    '- 確実な事実のみ facts に、推測は assumptions に、検証が必要な仮説は hypotheses に分けてください。',
    '- URLを捏造してはいけません。検証済みの情報源が無ければ sources は空配列、または url を空文字にして reliability を「未検証(要確認)」としてください。',
    '', 'JSON形式: { "summary":"", "findings":{"facts":[],"assumptions":[],"hypotheses":[]}, "audienceNeeds":"", "competitor":"", "usage":"", "sources":[{"title":"","url":"","reliability":"","note":""}] }',
  ].join('\n');
  const result = await generateJson<any>({ system, prompt, model: r.model, employeeId: r.id, temperature: 0.6 });
  const rid = id();
  db().research.unshift({ id: rid, theme, summary: result.summary ?? '',
    findings: result.findings ?? { facts: [], assumptions: [], hypotheses: [] },
    audience_needs: result.audienceNeeds ?? '', competitor: result.competitor ?? '',
    usage: result.usage ?? '', employee_id: r.id, created_at: now() });
  for (const s of result.sources ?? []) {
    db().sources.unshift({ id: id(), research_id: rid, title: s.title ?? '', url: s.url ?? '',
      reliability: s.reliability ?? '未検証(要確認)', note: s.note ?? '', created_at: now() });
  }
  setStatus(r.id, '稼働中'); notify('success', 'リサーチ完了', `テーマ「${theme}」を${r.name}が調査`);
  logActivity(r.id, 'リサーチ実行', theme); save();
  return { id: rid, ...result };
}

export async function runPlanning(researchId: string, count = 3) {
  const research = db().research.find((x) => x.id === researchId);
  if (!research) throw new Error('リサーチが見つかりません');
  const ed = emp('emp-editor');
  const system = buildSystemPrompt(ed);
  const prompt = [
    '# 記事企画依頼', `リサーチ要約: ${research.summary}`, `読者ニーズ: ${research.audience_needs}`,
    `競合/差別化: ${research.competitor}`, `活用方法: ${research.usage}`, '',
    `上記リサーチから、${count}本の「互いに独立した」記事企画を作ってください(同じ内容の使い回し禁止)。`,
    '初心者向け/専門/比較/実践/FAQ/事例 など切り口を変え、それぞれ独自の価値を持たせます。',
    '誇張や虚偽によるクリック誘導タイトルは禁止です。', '',
    'JSON配列: [{ "title":"", "target":"", "angle":"", "outline":["",""], "paid":false }]',
  ].join('\n');
  const drafts = await generateJson<any[]>({ system, prompt, model: ed.model, employeeId: ed.id, temperature: 0.8 });
  const out: any[] = [];
  for (const d of Array.isArray(drafts) ? drafts : []) {
    const pid = id();
    db().plans.unshift({ id: pid, title: d.title ?? '(無題)', target: d.target ?? '', angle: d.angle ?? '',
      outline: d.outline ?? [], paid: d.paid ? 1 : 0, status: '企画中', research_id: researchId,
      employee_id: ed.id, created_at: now() });
    out.push({ id: pid, ...d });
  }
  setStatus(ed.id, '稼働中'); notify('success', '記事企画完了', `${ed.name}が${out.length}本の企画を立案`);
  logActivity(ed.id, '企画立案', `${out.length}本`); save();
  return out;
}

export async function runWriting(planId: string) {
  const plan = db().plans.find((p) => p.id === planId);
  if (!plan) throw new Error('企画が見つかりません');
  if (plan.status === '却下') throw new Error('却下された企画は執筆できません');
  const w = emp('emp-writer');
  const research = plan.research_id ? db().research.find((r) => r.id === plan.research_id) : null;
  const outline: string[] = Array.isArray(plan.outline) ? plan.outline : [];
  const system = buildSystemPrompt(w);
  const policy = getSetting('company_policy') ?? '';
  const prompt = [
    '# 記事執筆依頼', `タイトル案: ${plan.title}`, `読者ターゲット: ${plan.target}`, `切り口/独自価値: ${plan.angle}`,
    outline.length ? `構成案:\n${outline.map((o, i) => `${i + 1}. ${o}`).join('\n')}` : '',
    research ? `リサーチ要約: ${research.summary}` : '', research ? `読者ニーズ: ${research.audience_needs}` : '',
    '', `会社方針: ${policy}`, '',
    '基本構造(タイトル/導入/問題提起/本文/具体例/解決方法/まとめ)を踏まえ、内容に応じて最適化してください。',
    'AIらしい不自然さを避け、自然で読みやすい日本語で執筆します。本文はMarkdown見出し(##)を使ってください。',
    '事実が不確かな箇所は断定せず「[要確認]」と明記してください。', '',
    'JSON形式: { "title":"", "body":"Markdown本文" }',
  ].filter(Boolean).join('\n');
  const result = await generateJson<any>({ system, prompt, model: w.model, employeeId: w.id, temperature: 0.75 });
  const aid = id();
  db().articles.unshift({ id: aid, title: result.title ?? plan.title, body: result.body ?? '', status: '下書き',
    paid: plan.paid ? 1 : 0, plan_id: planId, series: null, qa_result: null, quality_score: null,
    note_url: null, employee_id: w.id, created_at: now(), updated_at: now() });
  db().article_versions.unshift({ id: id(), article_id: aid, body: result.body ?? '', note: '初稿', created_at: now() });
  plan.status = '記事化済';
  setStatus(w.id, '稼働中'); notify('success', '記事ドラフト完成', `${w.name}が「${result.title ?? plan.title}」を執筆`);
  logActivity(w.id, '記事執筆', result.title ?? plan.title); save();
  return { articleId: aid, title: result.title ?? plan.title, body: result.body ?? '' };
}

// ---------- 品質検査 ----------
const CHECKLIST = ['情報の正確性','引用元','数字','日付','情報の鮮度','誤字脱字','不自然な日本語','内容の重複','タイトルと本文の一致','読者への価値','誇張表現','根拠のない情報','著作権','noteの利用規約への配慮'];
export async function runQa(articleId: string) {
  const a = db().articles.find((x) => x.id === articleId);
  if (!a) throw new Error('記事が見つかりません');
  const qa = emp('emp-qa');
  const system = buildSystemPrompt(qa);
  const prompt = [
    '# 記事の品質検査', `タイトル: ${a.title}`, `本文:\n${a.body}`, '',
    '以下の各項目を検査し、合否と理由を返してください。', CHECKLIST.map((c, i) => `${i + 1}. ${c}`).join('\n'),
    '', '判定基準: 重大な問題(誤情報/著作権/規約違反/根拠なし断定)が1つでもあれば不合格。score は0-100。80以上を合格目安。',
    '', 'JSON形式: { "passed":true, "score":85, "items":[{"name":"","pass":true,"comment":""}], "issues":[], "revisionInstructions":"" }',
  ].join('\n');
  const result = await generateJson<any>({ system, prompt, model: qa.model, employeeId: qa.id, temperature: 0.3 });
  a.qa_result = result; a.quality_score = result.score ?? 0;
  a.status = result.passed ? '公開準備完了' : '修正中'; a.updated_at = now();
  setStatus(qa.id, '稼働中');
  notify(result.passed ? 'success' : 'warning', result.passed ? '品質検査 合格' : '品質検査 不合格', `「${a.title}」 スコア${result.score ?? 0}`);
  logActivity(qa.id, '品質検査', `${a.title} → ${result.passed ? '合格' : '不合格'}`); save();
  return result;
}
async function reviseArticle(articleId: string, instructions: string) {
  const a = db().articles.find((x) => x.id === articleId);
  const w = getEmployee('emp-writer');
  const system = buildSystemPrompt(w);
  const prompt = [
    '# 記事の修正依頼(品質検査からの差し戻し)', `タイトル: ${a.title}`, `現在の本文:\n${a.body}`, '',
    `品質監査からの修正指示:\n${instructions}`, '',
    '指示に従って本文を改善してください。根拠のない断定は避け、不確かな点は[要確認]と明記します。',
    'JSON形式: { "title":"", "body":"" }',
  ].join('\n');
  const result = await generateJson<any>({ system, prompt, model: w.model, employeeId: w.id, temperature: 0.6 });
  a.title = result.title ?? a.title; a.body = result.body ?? a.body; a.updated_at = now();
  db().article_versions.unshift({ id: id(), article_id: articleId, body: a.body, note: `修正: ${instructions.slice(0, 40)}`, created_at: now() });
  logActivity(w.id, '記事修正', a.title); save();
}
export async function runQaWithAutoFix(articleId: string) {
  const maxRetry = Math.max(0, Number(getSetting('qa_max_retry') ?? '3'));
  const history: any[] = []; let attempt = 0;
  let result = await runQa(articleId); history.push(result);
  while (!result.passed && attempt < maxRetry) {
    attempt++;
    await reviseArticle(articleId, result.revisionInstructions || history.map((h) => (h.issues || []).join('; ')).join(' / '));
    result = await runQa(articleId); history.push(result);
  }
  if (!result.passed) {
    const a = db().articles.find((x) => x.id === articleId); if (a) { a.status = '修正中'; save(); }
    notify('warning', '自動修正の上限到達', `再試行${maxRetry}回でも合格に至りませんでした。社長の判断が必要です。`);
  }
  return { passed: result.passed, attempts: attempt, finalScore: result.score ?? 0, history };
}

// ---------- 会議 ----------
export function createMeeting(kind: string, topic: string): string {
  const mid = id();
  db().meetings.unshift({ id: mid, kind, topic, status: '開催中', summary: '', conclusions: '[]', created_at: now() });
  logActivity('president', '会議開催', `${kind}: ${topic}`); save();
  return mid;
}
export async function runMeeting(meetingId: string, participantIds: string[]) {
  const meeting = db().meetings.find((m) => m.id === meetingId);
  if (!meeting) throw new Error('会議が見つかりません');
  const participants = participantIds.map((pid) => getEmployee(pid)).filter((e) => e && e.active);
  if (participants.length === 0) throw new Error('稼働中の参加社員がいません');
  const transcript: string[] = [];
  const header = `会議種別: ${meeting.kind}\n議題: ${meeting.topic}`;
  for (const p of participants) {
    const system = buildSystemPrompt(p);
    const prompt = [`# ${meeting.kind}`, header, transcript.length ? `# これまでの発言\n${transcript.join('\n')}` : '', '',
      `${p.name}(${p.role})として、専門家の立場から議題に対する意見・提案を2〜4文で簡潔に述べてください。`,
      '前の発言があれば踏まえ、重複を避けて専門性を出してください。'].filter(Boolean).join('\n');
    try {
      const say = await generate({ system, prompt, model: p.model, employeeId: p.id, temperature: 0.8 });
      db().meeting_messages.push({ id: id(), meeting_id: meetingId, employee_id: p.id, speaker: p.name, content: say, created_at: now() });
      transcript.push(`${p.name}(${p.role}): ${say}`); setStatus(p.id, '稼働中');
    } catch (e) {
      db().meeting_messages.push({ id: id(), meeting_id: meetingId, employee_id: p.id, speaker: p.name, content: `(発言できませんでした: ${(e as Error).message})`, created_at: now() });
    }
  }
  const cmd = getEmployee('emp-cmd');
  const sysCmd = buildSystemPrompt(cmd);
  const promptCmd = [`# ${meeting.kind} の総括`, header, `# 全発言\n${transcript.join('\n')}`, '',
    'あなたは総合司令塔です。会議を総括し、要約と「実行すべき結論」をまとめてください。各結論は具体的なタスクに落とし込みます。担当は参加社員のIDから選べます:',
    participants.map((p) => `- ${p.id}: ${p.name}(${p.role})`).join('\n'), '',
    'JSON形式: { "summary":"", "conclusions":[{"decision":"","taskTitle":"","assigneeId":""}] }'].join('\n');
  const res = await generateJson<any>({ system: sysCmd, prompt: promptCmd, model: cmd.model, employeeId: cmd.id, temperature: 0.5 });
  db().meeting_messages.push({ id: id(), meeting_id: meetingId, employee_id: cmd.id, speaker: `${cmd.name}(総括)`, content: res.summary ?? '', created_at: now() });
  meeting.status = '終了'; meeting.summary = res.summary ?? ''; meeting.conclusions = JSON.stringify(res.conclusions ?? []);
  notify('success', '会議終了', `${meeting.kind}: ${meeting.topic}`); logActivity(cmd.id, '会議総括', meeting.topic); save();
  return { conclusions: res.conclusions ?? [], summary: res.summary ?? '' };
}
export function conclusionsToTasks(meetingId: string): number {
  const meeting = db().meetings.find((m) => m.id === meetingId);
  if (!meeting) throw new Error('会議が見つかりません');
  let conclusions: any[] = []; try { conclusions = JSON.parse(meeting.conclusions ?? '[]'); } catch { /* noop */ }
  let created = 0;
  for (const c of conclusions) {
    if (!c.taskTitle) continue;
    db().tasks.unshift({ id: id(), title: c.taskTitle, detail: c.decision ?? '', status: '未着手', priority: 2,
      assignee_id: c.assigneeId ?? null, parent_id: null, origin: 'meeting', result: null, error: null,
      handover: null, retry_count: 0, related_type: null, related_id: null, created_at: now(), updated_at: now() });
    created++;
  }
  if (created) notify('info', '会議結論をタスク化', `${created}件のタスクを作成`); save();
  return created;
}

// ---------- アドバイザリ / 分析 ----------
function recentAnalytics() {
  return db().analytics.slice(0, 20).map((an) => {
    const a = db().articles.find((x) => x.id === an.article_id);
    return { title: a?.title ?? null, views: an.views, likes: an.likes, comments: an.comments, followers: an.followers, recorded_at: an.recorded_at };
  });
}
export async function marketingAdvice(question: string) {
  const e = getEmployee('emp-marketer'); const data = recentAnalytics();
  const prompt = ['# マーケティング相談', `社長からの相談: ${question}`,
    data.length ? `# 実測データ\n${JSON.stringify(data)}` : '# 実測データ: まだありません', '',
    '施策と期待効果をセットで提案してください。実測値と予測値は必ず分け、データが無い部分は「推測」と明記してください。'].join('\n');
  const out = await generate({ system: buildSystemPrompt(e), prompt, model: e.model, employeeId: e.id });
  logActivity(e.id, 'マーケ提案', question.slice(0, 40)); return out;
}
export async function revenueAdvice(question: string) {
  const e = getEmployee('emp-revenue');
  const prompt = ['# 収益化相談', `社長からの相談: ${question}`, '',
    '有料記事/価格戦略/無料→有料導線/メンバーシップ/収益分析の観点で提案してください。金額・前提・リスクを明示し、実際の収益と予測値を必ず分けてください。',
    '重要: 有料記事の公開・価格変更・メンバーシップ関連は社長承認が必要です。提案に留めます。'].join('\n');
  const out = await generate({ system: buildSystemPrompt(e), prompt, model: e.model, employeeId: e.id });
  logActivity(e.id, '収益提案', question.slice(0, 40)); return out;
}
export async function analyzeData() {
  const e = getEmployee('emp-ops'); const data = recentAnalytics();
  if (data.length === 0) return '分析対象の実データがまだありません。データ分析画面から実測値を入力してください。(取得できない数値は推測で補いません)';
  const prompt = ['# 記事成果の分析', `# 実測データ\n${JSON.stringify(data)}`, '',
    '人気/不人気記事、成功要因、改善点を分析してください。事実と推測を明確に分け、推測で数値を創作しないこと。'].join('\n');
  return generate({ system: buildSystemPrompt(e), prompt, model: e.model, employeeId: e.id, temperature: 0.4 });
}

// ---------- 画像 ----------
function esc(s: string) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function buildSvg(spec: any): string {
  const w = 1280, h = 670;
  const c1 = spec.palette?.[0] || '#6c8cff', c2 = spec.palette?.[1] || '#45d0a8', c3 = spec.palette?.[2] || '#1e2238';
  const lines = (esc(spec.headline || '').match(/.{1,14}/g) || [esc(spec.headline || '')]).slice(0, 3);
  const tspans = lines.map((ln, i) => `<tspan x="80" dy="${i === 0 ? 0 : 84}">${ln}</tspan>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="${c3}"/><rect width="${w}" height="${h}" fill="url(#g)" opacity="0.18"/><rect x="48" y="48" width="${w - 96}" height="${h - 96}" rx="24" fill="none" stroke="${c1}" stroke-width="3" opacity="0.5"/><text x="80" y="200" font-family="sans-serif" font-size="72" font-weight="800" fill="#fff">${tspans}</text><text x="80" y="${h - 90}" font-family="sans-serif" font-size="30" fill="${c2}">${esc(spec.sub || '')}</text><circle cx="${w - 150}" cy="150" r="70" fill="${c1}" opacity="0.35"/><circle cx="${w - 90}" cy="260" r="40" fill="${c2}" opacity="0.35"/></svg>`;
}
export async function createImage(articleId: string | null, kind: string, brief: string) {
  const d = getEmployee('emp-designer');
  const article = articleId ? db().articles.find((a) => a.id === articleId) : null;
  const prompt = ['# 画像指示書の作成', `画像種別: ${kind}`, article ? `記事タイトル: ${article.title}` : '', brief ? `要望: ${brief}` : '', '',
    'note用の画像デザインを設計してください。画像内テキストは短く力強く。',
    'JSON形式: { "concept":"", "palette":["#hex","#hex","#hex"], "headline":"14文字x3行以内", "sub":"", "layout":"", "elements":[] }'].filter(Boolean).join('\n');
  const spec = await generateJson<any>({ system: buildSystemPrompt(d), prompt, model: d.model, employeeId: d.id, temperature: 0.8 });
  const svg = buildSvg(spec);
  const dataUri = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  const iid = id();
  db().images.unshift({ id: iid, article_id: articleId, article_title: article?.title ?? null, kind, spec, status: '生成済', data_uri: dataUri, provider: 'svg-code', created_at: now() });
  setStatus(d.id, '稼働中'); notify('success', '画像生成(SVG)', `${kind}を生成しました(コード描画)`); logActivity(d.id, '画像生成', kind); save();
  return { id: iid, spec, dataUri };
}

// ---------- 公開 ----------
export function evaluateAutoPublish(articleId: string) {
  const a = db().articles.find((x) => x.id === articleId); if (!a) throw new Error('記事が見つかりません');
  const enabled = getSetting('auto_publish_enabled') === 'true';
  let cond: any = {}; try { cond = JSON.parse(getSetting('auto_publish_conditions') ?? '{}'); } catch { /* noop */ }
  const reasons: string[] = [];
  const requiresPresident = !!a.paid || (a.quality_score != null && a.quality_score < 80);
  const qa = a.qa_result;
  if (!enabled) reasons.push('自動公開が無効(社長設定)');
  if (cond.requireQaPass && !(qa && qa.passed)) reasons.push('品質検査が未合格');
  if (cond.requireFactcheck && !(qa && qa.passed)) reasons.push('ファクトチェック未完了/不合格');
  if (a.status !== '公開準備完了' && a.status !== '承認待ち') reasons.push(`状態が公開可ではない(${a.status})`);
  if (requiresPresident) reasons.push('社長承認が必要な記事(有料/品質不確実)');
  return { eligible: enabled && reasons.length === 0 && !requiresPresident, reasons, requiresPresident };
}
export function buildNotePaste(articleId: string) {
  const a = db().articles.find((x) => x.id === articleId); if (!a) throw new Error('記事が見つかりません');
  const plain = String(a.body).replace(/^#{1,6}\s*/gm, '').replace(/\*\*(.*?)\*\*/g, '$1');
  db().post_history.unshift({ id: id(), article_id: articleId, action: '出力', note_url: null, created_at: now() }); save();
  return { title: a.title, markdown: `# ${a.title}\n\n${a.body}`, plain: `${a.title}\n\n${plain}` };
}
export function articleStatus(articleId: string, status: string) {
  const a = db().articles.find((x) => x.id === articleId); if (a) { a.status = status; a.updated_at = now(); save(); } return a;
}
export function markPublished(articleId: string, noteUrl?: string) {
  const a = db().articles.find((x) => x.id === articleId); if (!a) return;
  a.status = '公開済み'; a.note_url = noteUrl ?? null; a.updated_at = now();
  db().post_history.unshift({ id: id(), article_id: articleId, action: '公開(手動投稿記録)', note_url: noteUrl ?? null, created_at: now() });
  notify('success', '記事を公開済みに記録', a.title); logActivity('president', '公開記録', articleId); save();
}

// ---------- 改善 / 引き継ぎ ----------
export async function selfEvaluate(employeeId: string) {
  const e = getEmployee(employeeId); if (!e) throw new Error('社員が見つかりません');
  const tasks = db().tasks.filter((t) => t.assignee_id === employeeId).slice(0, 15)
    .map((t) => ({ title: t.title, status: t.status, result: t.result, error: t.error }));
  const prompt = ['# 自己評価', `あなた(${e.name})の最近の業務:`, JSON.stringify(tasks), '',
    '自分の仕事の品質・正確性を振り返り、次回に活かす改善案を作ってください。',
    'JSON形式: { "score":0-100, "evaluation":"", "improvements":[] }'].join('\n');
  const res = await generateJson<any>({ system: buildSystemPrompt(e), prompt, model: e.model, employeeId: e.id, temperature: 0.4 });
  e.rating = res.score ?? 0;
  db().knowledge.unshift({ id: id(), category: '改善履歴', title: `${e.name}の自己評価`,
    content: `評価(${res.score}): ${res.evaluation}\n改善案:\n- ${(res.improvements ?? []).join('\n- ')}`,
    tags: ['自己評価', e.id], created_at: now() });
  logActivity(e.id, '自己評価', `score=${res.score}`); save();
  return res;
}
export function handoverTask(taskId: string, toEmployeeId: string, progressNote?: string) {
  const task = db().tasks.find((t) => t.id === taskId); if (!task) throw new Error('タスクが見つかりません');
  const to = getEmployee(toEmployeeId); if (!to) throw new Error('引き継ぎ先社員が見つかりません');
  const from = task.assignee_id ? getEmployee(task.assignee_id) : null;
  task.assignee_id = toEmployeeId; task.status = '待機中';
  task.handover = JSON.stringify({ fromId: task.assignee_id ?? null, fromName: from?.name ?? '-', toId: toEmployeeId,
    progress: progressNote ?? task.result ?? '', error: task.error ?? '', at: now(), note: '同じ作業を最初からやり直さず、現在の進捗から継続すること' });
  task.updated_at = now();
  notify('info', 'タスク引き継ぎ', `${from?.name ?? '-'} → ${to.name}: ${task.title}`); logActivity('system', 'タスク引き継ぎ', task.title); save();
}

// ---------- レポート / スケジュール ----------
export async function runReport(period: string) {
  const e = getEmployee('emp-ops');
  const stats = { articles: db().articles.length, published: db().articles.filter((a) => a.status === '公開済み').length,
    tasksDone: db().tasks.filter((t) => t.status === '完了').length, research: db().research.length };
  const out = await generate({ system: buildSystemPrompt(e),
    prompt: [`# ${period}レポート作成`, `会社の実績データ: ${JSON.stringify(stats)}`, '会社の状態と成果を社長向けに分かりやすくまとめてください。実測と推測は分けてください。'].join('\n'),
    model: e.model, employeeId: e.id, temperature: 0.4 });
  db().knowledge.unshift({ id: id(), category: '経営レポート', title: `${period}レポート ${new Date().toLocaleDateString('ja-JP')}`, content: out, tags: [period, 'レポート'], created_at: now() });
  notify('info', `${period}レポート作成`, 'ナレッジに保存しました'); save();
  return out;
}
export async function runScheduleJob(scheduleId: string) {
  const s = db().schedules.find((x) => x.id === scheduleId); if (!s) throw new Error('スケジュールが見つかりません');
  const config = typeof s.config === 'object' ? s.config : (() => { try { return JSON.parse(s.config ?? '{}'); } catch { return {}; } })();
  if (s.kind === 'research') await runResearch(config.theme || '今注目のテーマ');
  else if (s.kind === 'report') await runReport(config.period || '週次');
  else if (s.kind === 'meeting') {
    const mid = createMeeting('経営会議', config.topic || '週次の運用状況と次週の目標');
    const heads = db().employees.filter((e) => e.active && ['A','B','C','F','G','H'].includes(e.department_code)).map((e) => e.id);
    await runMeeting(mid, heads);
  }
  s.last_run = now(); save();
  logActivity('system', 'スケジュール実行', s.name);
}
export { departments };
