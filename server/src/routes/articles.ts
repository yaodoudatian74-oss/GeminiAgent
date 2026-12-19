import { Router } from 'express';
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { runQa, runQaWithAutoFix } from '../services/qa.js';
import {
  evaluateAutoPublish, buildNotePaste, requestApproval,
  approveArticle, rejectArticle, markPublished,
} from '../services/publish.js';
import { createImage } from '../services/image.js';
import { hasApiKey } from '../services/gemini.js';
import { logActivity } from '../services/store.js';

export const articlesRouter = Router();

function hydrate(a: any) { return { ...a, paid: !!a.paid, qa_result: a.qa_result ? safe(a.qa_result, null) : null }; }
function safe<T>(s: string, f: T): T { try { return JSON.parse(s) as T; } catch { return f; } }

articlesRouter.get('/', (req, res) => {
  const status = req.query.status as string | undefined;
  const rows = status
    ? db.prepare('SELECT * FROM articles WHERE status = ? ORDER BY updated_at DESC').all(status)
    : db.prepare('SELECT * FROM articles ORDER BY updated_at DESC LIMIT 200').all();
  res.json((rows as any[]).map(hydrate));
});

articlesRouter.get('/:id', (req, res) => {
  const a = db.prepare('SELECT * FROM articles WHERE id = ?').get(req.params.id);
  if (!a) return res.status(404).json({ error: '記事が見つかりません' });
  const versions = db.prepare('SELECT id, note, created_at FROM article_versions WHERE article_id = ? ORDER BY created_at DESC').all(req.params.id);
  const images = db.prepare('SELECT * FROM images WHERE article_id = ? ORDER BY created_at DESC').all(req.params.id);
  res.json({ ...hydrate(a), versions, images });
});

// 手動編集(社長/編集) + バージョン保存
articlesRouter.patch('/:id', (req, res) => {
  const a = db.prepare('SELECT * FROM articles WHERE id = ?').get(req.params.id) as any;
  if (!a) return res.status(404).json({ error: '記事が見つかりません' });
  const { title, body, status, series, note } = req.body ?? {};
  if (body !== undefined && body !== a.body) {
    db.prepare('INSERT INTO article_versions (id, article_id, body, note) VALUES (?, ?, ?, ?)')
      .run(nanoid(), req.params.id, body, note ?? '手動編集');
  }
  db.prepare(
    `UPDATE articles SET title = ?, body = ?, status = ?, series = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(title ?? a.title, body ?? a.body, status ?? a.status, series ?? a.series, req.params.id);
  res.json(hydrate(db.prepare('SELECT * FROM articles WHERE id = ?').get(req.params.id)));
});

articlesRouter.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM articles WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

articlesRouter.get('/:id/version/:vid', (req, res) => {
  const v = db.prepare('SELECT * FROM article_versions WHERE id = ? AND article_id = ?').get(req.params.vid, req.params.id);
  if (!v) return res.status(404).json({ error: 'バージョンが見つかりません' });
  res.json(v);
});

// 品質検査 (単発 or 自動修正ループ)
articlesRouter.post('/:id/qa', async (req, res) => {
  if (!hasApiKey()) return res.status(400).json({ error: 'Gemini APIキーが未設定です' });
  try {
    db.prepare("UPDATE articles SET status = '検査待ち' WHERE id = ?").run(req.params.id);
    const autofix = req.body?.autofix !== false; // 既定で自動修正あり
    const result = autofix ? await runQaWithAutoFix(req.params.id) : { passed: (await runQa(req.params.id)).passed };
    res.json(result);
  } catch (e) {
    res.status(502).json({ error: (e as Error).message });
  }
});

// 画像生成(記事に紐付け)
articlesRouter.post('/:id/image', async (req, res) => {
  if (!hasApiKey()) return res.status(400).json({ error: 'Gemini APIキーが未設定です' });
  try {
    const result = await createImage(req.params.id, req.body?.kind || 'アイキャッチ', req.body?.brief || '');
    res.status(201).json(result);
  } catch (e) {
    res.status(502).json({ error: (e as Error).message });
  }
});

// ---- 公開承認(MIXED MODE) ----
articlesRouter.get('/:id/publish-check', (req, res) => {
  try { res.json(evaluateAutoPublish(req.params.id)); }
  catch (e) { res.status(400).json({ error: (e as Error).message }); }
});
articlesRouter.get('/:id/note-paste', (req, res) => {
  try { res.json(buildNotePaste(req.params.id)); }
  catch (e) { res.status(400).json({ error: (e as Error).message }); }
});
articlesRouter.post('/:id/request-approval', (req, res) => { requestApproval(req.params.id); res.json({ ok: true }); });
articlesRouter.post('/:id/approve', (req, res) => { approveArticle(req.params.id); res.json({ ok: true }); });
articlesRouter.post('/:id/reject', (req, res) => { rejectArticle(req.params.id, req.body?.reason); res.json({ ok: true }); });
articlesRouter.post('/:id/publish', (req, res) => {
  // 自動公開条件 or 承認済みのみ。有料/品質不確実は社長承認必須(evaluateで弾く前提)
  const check = evaluateAutoPublish(req.params.id);
  const a = db.prepare('SELECT status FROM articles WHERE id = ?').get(req.params.id) as any;
  const approved = a?.status === '公開準備完了';
  if (!check.eligible && !approved && !req.body?.force) {
    return res.status(409).json({ error: '公開条件を満たしていません', check });
  }
  markPublished(req.params.id, req.body?.noteUrl);
  res.json({ ok: true });
});

// 承認待ち一覧(公開承認室用)
articlesRouter.get('/queue/approval', (_req, res) => {
  const rows = db.prepare(
    "SELECT * FROM articles WHERE status IN ('承認待ち','公開準備完了') ORDER BY updated_at DESC"
  ).all();
  res.json((rows as any[]).map(hydrate));
});

// 投稿履歴
articlesRouter.get('/history/posts', (_req, res) => {
  res.json(db.prepare(
    `SELECT ph.*, a.title FROM post_history ph LEFT JOIN articles a ON a.id = ph.article_id
     ORDER BY ph.created_at DESC LIMIT 200`
  ).all());
});
