/**
 * PHASE 10/11: note投稿準備 + 混合型公開承認(MIXED MODE)
 *
 * 【正直な設計】note に公式投稿APIは無い。自動投稿は実装せず、
 * 貼り付け用テキストを出力し、内蔵ブラウザでの手動投稿を支援する。
 * 公開(=公開済みへ遷移)は「手動投稿の記録」であり、アプリが勝手にnoteへ送信はしない。
 */
import { nanoid } from 'nanoid';
import { db } from '../db.js';
import { getSetting, notify, logActivity } from './store.js';

export interface AutoPublishCheck { eligible: boolean; reasons: string[]; requiresPresident: boolean }

export function evaluateAutoPublish(articleId: string): AutoPublishCheck {
  const a = db.prepare('SELECT * FROM articles WHERE id = ?').get(articleId) as any;
  if (!a) throw new Error('記事が見つかりません');
  const enabled = getSetting('auto_publish_enabled') === 'true';
  let cond: Record<string, boolean> = {};
  try { cond = JSON.parse(getSetting('auto_publish_conditions') ?? '{}'); } catch { /* noop */ }

  const reasons: string[] = [];
  // 社長承認が必須のケース
  const requiresPresident =
    !!a.paid ||                       // 有料記事
    (a.quality_score != null && a.quality_score < 80); // 品質不確実

  let qa: any = null;
  try { qa = a.qa_result ? JSON.parse(a.qa_result) : null; } catch { /* noop */ }

  if (!enabled) reasons.push('自動公開が無効(社長設定)');
  if (cond.requireQaPass && !(qa && qa.passed)) reasons.push('品質検査が未合格');
  if (cond.requireFactcheck && !(qa && qa.passed)) reasons.push('ファクトチェック未完了/不合格');
  if (a.status !== '公開準備完了' && a.status !== '承認待ち') reasons.push(`状態が公開可ではない(${a.status})`);
  if (requiresPresident) reasons.push('社長承認が必要な記事(有料/品質不確実)');

  return { eligible: enabled && reasons.length === 0 && !requiresPresident, reasons, requiresPresident };
}

/** note貼り付け用テキスト(タイトル+本文) */
export function buildNotePaste(articleId: string): { title: string; markdown: string; plain: string } {
  const a = db.prepare('SELECT * FROM articles WHERE id = ?').get(articleId) as any;
  if (!a) throw new Error('記事が見つかりません');
  const plain = String(a.body).replace(/^#{1,6}\s*/gm, '').replace(/\*\*(.*?)\*\*/g, '$1');
  db.prepare(
    "INSERT INTO post_history (id, article_id, action) VALUES (?, ?, '出力')"
  ).run(nanoid(), articleId);
  return { title: a.title, markdown: `# ${a.title}\n\n${a.body}`, plain: `${a.title}\n\n${plain}` };
}

/** 承認フロー: 承認待ちへ */
export function requestApproval(articleId: string): void {
  db.prepare("UPDATE articles SET status = '承認待ち', updated_at = datetime('now') WHERE id = ?").run(articleId);
  const a = db.prepare('SELECT title FROM articles WHERE id = ?').get(articleId) as any;
  notify('warning', '公開承認待ち', a?.title ?? '');
}

export function approveArticle(articleId: string): void {
  db.prepare("UPDATE articles SET status = '公開準備完了', updated_at = datetime('now') WHERE id = ?").run(articleId);
  logActivity('president', '記事承認', articleId);
}

export function rejectArticle(articleId: string, reason?: string): void {
  db.prepare("UPDATE articles SET status = '却下', updated_at = datetime('now') WHERE id = ?").run(articleId);
  logActivity('president', '記事却下', reason ?? articleId);
  notify('info', '記事を却下', reason ?? '');
}

/** 公開確定(=手動投稿の記録)。note_urlは社長が手動投稿後に入力する想定 */
export function markPublished(articleId: string, noteUrl?: string): void {
  db.prepare(
    "UPDATE articles SET status = '公開済み', note_url = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(noteUrl ?? null, articleId);
  db.prepare(
    "INSERT INTO post_history (id, article_id, action, note_url) VALUES (?, ?, '公開(手動投稿記録)', ?)"
  ).run(nanoid(), articleId, noteUrl ?? null);
  const a = db.prepare('SELECT title FROM articles WHERE id = ?').get(articleId) as any;
  notify('success', '記事を公開済みに記録', a?.title ?? '');
  logActivity('president', '公開記録', articleId);
}
