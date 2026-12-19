/** スタンドアロン版: 端末から直接 Gemini API を呼ぶ。キーは端末のlocalStorageに保存。 */
import { db, getSetting, id, now, save } from './store';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export function getApiKey(): string | null {
  return (getSetting('gemini_api_key') || '').trim() || null;
}
export function hasApiKey(): boolean { return !!getApiKey(); }
export function getDefaultModel(): string { return getSetting('gemini_model') || 'gemini-2.0-flash'; }

function logUsage(model: string, employeeId: string | undefined, inC: number, outC: number, ok: boolean) {
  db().api_usage.unshift({ id: id(), provider: 'gemini', model, employee_id: employeeId ?? null,
    prompt_chars: inC, output_chars: outC, ok: ok ? 1 : 0, created_at: now() });
  save();
}

export interface GenOpts { system?: string; prompt: string; model?: string; employeeId?: string; temperature?: number; json?: boolean; }

export async function generate(opts: GenOpts): Promise<string> {
  const key = getApiKey();
  if (!key) throw new Error('Gemini APIキーが未設定です。API設定画面でキーを登録してください。');
  const model = opts.model || getDefaultModel();
  const url = `${BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const body: any = {
    contents: [{ role: 'user', parts: [{ text: opts.prompt }] }],
    generationConfig: { temperature: opts.temperature ?? 0.7, ...(opts.json ? { responseMimeType: 'application/json' } : {}) },
  };
  if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };

  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch (e) {
    logUsage(model, opts.employeeId, opts.prompt.length, 0, false);
    throw new Error(`Gemini APIへの接続に失敗しました: ${(e as Error).message}`);
  }
  if (!res.ok) {
    let detail = '';
    try { const j = await res.json(); detail = j?.error?.message ?? ''; } catch { detail = ''; }
    logUsage(model, opts.employeeId, opts.prompt.length, 0, false);
    throw new Error(`Gemini APIエラー (HTTP ${res.status}): ${detail || res.statusText}`);
  }
  const j = await res.json();
  const text = j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '';
  logUsage(model, opts.employeeId, opts.prompt.length, text.length, true);
  if (!text) throw new Error('Geminiから有効な応答が得られませんでした。');
  return text;
}

function stripFence(s: string): string {
  const t = s.trim(); const m = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/); return m ? m[1] : t;
}
export async function generateJson<T = any>(opts: GenOpts): Promise<T> {
  const text = await generate({ ...opts, json: true });
  try { return JSON.parse(stripFence(text)) as T; }
  catch { throw new Error('GeminiのJSON応答を解析できませんでした。'); }
}

export async function testConnection(): Promise<{ ok: boolean; message: string; model?: string }> {
  if (!hasApiKey()) return { ok: false, message: 'APIキーが未設定です。' };
  try {
    const model = getDefaultModel();
    const text = await generate({ prompt: '「接続テスト成功」とだけ日本語で返してください。', model, temperature: 0 });
    return { ok: true, message: `接続成功: ${text.slice(0, 40)}`, model };
  } catch (e) { return { ok: false, message: (e as Error).message }; }
}

// ---- agent ----
export function getEmployee(empId: string): any {
  return db().employees.find((e) => e.id === empId);
}
export function buildSystemPrompt(emp: any): string {
  const companyName = getSetting('company_name') ?? 'NOTE AI COMPANY ULTIMATE';
  const policy = getSetting('company_policy') ?? '';
  const noteAccount = getSetting('note_account') || '(未設定)';
  return [
    `# 会社: ${companyName}`, `会社方針: ${policy}`,
    `運用対象noteアカウント: ${noteAccount} (1アカウントのみ)`,
    `あなたの所属部門: ${emp.department_name} (使命: ${emp.department_mission})`,
    '', emp.persona, '',
    '# 全社共通ルール',
    '- ユーザーは会社の社長です。敬意をもって対応します。',
    '- 実行していない作業を完了扱いにしません。',
    '- 事実・推測・仮説を区別します。不確かなことは断定しません。',
    '- noteの利用規約と著作権を守ります。公式投稿APIは無いため自動投稿を「実装済み」と偽りません。',
    '- 有料記事の公開・価格変更・会社方針に関わる決定は社長承認が必要です。',
    '- 秘密情報(APIキー等)を出力しません。',
  ].join('\n');
}
export async function speakAs(emp: any, userMessage: string, history?: Array<{ role: string; content: string }>): Promise<string> {
  const system = buildSystemPrompt(emp);
  const convo = (history ?? []).map((m) => `${m.role}: ${m.content}`).join('\n');
  const prompt = [convo ? `# これまでの会話\n${convo}\n` : '', `# 社長からのメッセージ\n${userMessage}`, '',
    `上記に対し、${emp.name}(${emp.role})として専門性を活かして簡潔に日本語で回答してください。`].join('\n');
  return generate({ system, prompt, model: emp.model, employeeId: emp.id });
}
