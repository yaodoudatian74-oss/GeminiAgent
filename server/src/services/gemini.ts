/**
 * Gemini API 連携サービス (仕様27)
 * - APIキーは settings テーブル or 環境変数 GEMINI_API_KEY から取得 (クライアントに埋め込まない)
 * - エンドポイント: generativelanguage.googleapis.com (*.googleapis.com = プロキシ許可ホスト)
 * - APIキーはログ/出力に表示しない
 * - 使用量を api_usage に記録
 */
import { nanoid } from 'nanoid';
import { db } from '../db.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export class GeminiError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = 'GeminiError';
  }
}

export function getApiKey(): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('gemini_api_key') as
    | { value: string }
    | undefined;
  const fromDb = row?.value?.trim();
  if (fromDb) return fromDb;
  const fromEnv = process.env.GEMINI_API_KEY?.trim();
  return fromEnv || null;
}

export function hasApiKey(): boolean {
  return !!getApiKey();
}

export interface GenerateOptions {
  system?: string;
  prompt: string;
  model?: string;
  employeeId?: string;
  temperature?: number;
  json?: boolean;
}

function logUsage(
  model: string,
  employeeId: string | undefined,
  promptChars: number,
  outputChars: number,
  ok: boolean
): void {
  try {
    db.prepare(
      `INSERT INTO api_usage (id, provider, model, employee_id, prompt_chars, output_chars, ok)
       VALUES (?, 'gemini', ?, ?, ?, ?, ?)`
    ).run(nanoid(), model, employeeId ?? null, promptChars, outputChars, ok ? 1 : 0);
  } catch {
    /* 使用量ログ失敗は本処理を止めない */
  }
}

/** 単発のテキスト生成。失敗時は GeminiError を投げる。 */
export async function generate(opts: GenerateOptions): Promise<string> {
  const key = getApiKey();
  if (!key) {
    throw new GeminiError('Gemini APIキーが未設定です。API設定画面でキーを登録してください。', 401);
  }
  const model = opts.model || getDefaultModel();
  const url = `${BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: opts.prompt }] }],
    generationConfig: {
      temperature: opts.temperature ?? 0.7,
      ...(opts.json ? { responseMimeType: 'application/json' } : {}),
    },
  };
  if (opts.system) {
    body.systemInstruction = { parts: [{ text: opts.system }] };
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (e) {
    logUsage(model, opts.employeeId, opts.prompt.length, 0, false);
    throw new GeminiError(`Gemini APIへの接続に失敗しました: ${(e as Error).message}`);
  }

  if (!res.ok) {
    let detail = '';
    try {
      const err = (await res.json()) as { error?: { message?: string } };
      detail = err?.error?.message ?? '';
    } catch {
      detail = await res.text().catch(() => '');
    }
    logUsage(model, opts.employeeId, opts.prompt.length, 0, false);
    // APIキーをエラーメッセージに含めない (detailはGoogle側の文言のみ)
    throw new GeminiError(
      `Gemini APIエラー (HTTP ${res.status}): ${detail || res.statusText}`,
      res.status
    );
  }

  const json = (await res.json()) as GeminiResponse;
  const text =
    json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  logUsage(model, opts.employeeId, opts.prompt.length, text.length, true);

  if (!text) {
    const reason = json.candidates?.[0]?.finishReason;
    throw new GeminiError(
      `Geminiから有効な応答が得られませんでした${reason ? ` (理由: ${reason})` : ''}。`
    );
  }
  return text;
}

/** JSON出力を期待する生成。パースして返す。 */
export async function generateJson<T = unknown>(opts: GenerateOptions): Promise<T> {
  const text = await generate({ ...opts, json: true });
  try {
    return JSON.parse(stripCodeFence(text)) as T;
  } catch {
    throw new GeminiError('GeminiのJSON応答を解析できませんでした。');
  }
}

function stripCodeFence(s: string): string {
  const t = s.trim();
  const m = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return m ? m[1] : t;
}

export function getDefaultModel(): string {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('gemini_model') as
    | { value: string }
    | undefined;
  return row?.value || 'gemini-2.0-flash';
}

/** 接続テスト。成功可否とメッセージを返す (キーは返さない)。 */
export async function testConnection(): Promise<{ ok: boolean; message: string; model?: string }> {
  if (!hasApiKey()) {
    return { ok: false, message: 'APIキーが未設定です。' };
  }
  try {
    const model = getDefaultModel();
    const text = await generate({
      prompt: '「接続テスト成功」とだけ日本語で返してください。',
      model,
      temperature: 0,
    });
    return { ok: true, message: `接続成功: ${text.slice(0, 40)}`, model };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
}
