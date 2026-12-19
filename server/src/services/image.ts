/**
 * PHASE 8: 画像制作
 *
 * 【正直な設計】
 * 現時点で確実に利用できるAI画像生成APIに接続していません(Imagen等は別途アクセス/課金設定が必要)。
 * そこで本実装は:
 *  1) デザイナー(emp-designer)が「画像指示書(spec)」と配色/構図/テキストをGeminiで設計し、
 *  2) その設計から、コードで実際に描画するSVGアイキャッチを生成します(= 本物の生成物)。
 * AI写実画像が必要な場合は未生成(status=未生成)として扱い、生成済みと偽りません。
 */
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { getEmployee, buildSystemPrompt } from './agent.js';
import { generateJson } from './gemini.js';
import { notify, logActivity } from './store.js';

interface ImageSpec {
  concept: string;
  palette: string[];          // hex colors
  headline: string;           // 画像内の主テキスト
  sub?: string;
  layout: string;             // 構図説明
  elements: string[];
}

function esc(s: string): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildSvg(spec: ImageSpec): string {
  const w = 1280, h = 670; // noteアイキャッチ比率に近い
  const [c1, c2, c3] = [spec.palette[0] || '#6c8cff', spec.palette[1] || '#45d0a8', spec.palette[2] || '#1e2238'];
  const headline = esc(spec.headline || '');
  const sub = esc(spec.sub || '');
  // 簡易な見出し折り返し
  const lines = headline.match(/.{1,14}/g)?.slice(0, 3) ?? [headline];
  const tspans = lines.map((ln, i) =>
    `<tspan x="80" dy="${i === 0 ? 0 : 84}">${ln}</tspan>`
  ).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="${c3}"/>
  <rect width="${w}" height="${h}" fill="url(#g)" opacity="0.18"/>
  <rect x="48" y="48" width="${w - 96}" height="${h - 96}" rx="24" fill="none" stroke="${c1}" stroke-width="3" opacity="0.5"/>
  <text x="80" y="200" font-family="sans-serif" font-size="72" font-weight="800" fill="#ffffff">${tspans}</text>
  <text x="80" y="${h - 90}" font-family="sans-serif" font-size="30" fill="${c2}">${sub}</text>
  <circle cx="${w - 150}" cy="150" r="70" fill="${c1}" opacity="0.35"/>
  <circle cx="${w - 90}" cy="260" r="40" fill="${c2}" opacity="0.35"/>
</svg>`;
}

export async function createImage(articleId: string | null, kind: string, brief: string): Promise<{
  id: string; spec: ImageSpec; dataUri: string;
}> {
  const designer = getEmployee('emp-designer')!;
  const article = articleId ? (db.prepare('SELECT title, body FROM articles WHERE id = ?').get(articleId) as any) : null;
  const system = buildSystemPrompt(designer);
  const prompt = [
    '# 画像指示書の作成',
    `画像種別: ${kind}`,
    article ? `記事タイトル: ${article.title}` : '',
    brief ? `要望: ${brief}` : '',
    '',
    'note用の画像デザインを設計してください。画像内テキストは短く力強く。',
    'JSON形式:',
    '{ "concept": "コンセプト", "palette": ["#hex","#hex","#hex"], "headline": "画像内の主テキスト(14文字x3行以内)", "sub": "サブテキスト", "layout": "構図説明", "elements": ["要素"] }',
  ].filter(Boolean).join('\n');

  const spec = await generateJson<ImageSpec>({
    system, prompt, model: designer.model, employeeId: designer.id, temperature: 0.8,
  });
  const svg = buildSvg(spec);
  const dataUri = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);

  const id = nanoid();
  db.prepare(
    `INSERT INTO images (id, article_id, kind, spec, status, data_uri, provider)
     VALUES (?, ?, ?, ?, '生成済', ?, 'svg-code')`
  ).run(id, articleId, kind, JSON.stringify(spec), dataUri);
  db.prepare('UPDATE employees SET status = ? WHERE id = ?').run('稼働中', designer.id);
  notify('success', '画像生成(SVG)', `${kind}を生成しました(コード描画)`);
  logActivity(designer.id, '画像生成', kind);
  return { id, spec, dataUri };
}
