/** 共通ストアヘルパ: 設定・通知・操作履歴 */
import { nanoid } from 'nanoid';
import { db } from '../db.js';

export function getSetting(key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(key, value);
}

export function getAllSettings(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function notify(
  level: 'info' | 'success' | 'warning' | 'error',
  title: string,
  body?: string
): void {
  db.prepare(
    'INSERT INTO notifications (id, level, title, body) VALUES (?, ?, ?, ?)'
  ).run(nanoid(), level, title, body ?? null);
}

export function logActivity(actor: string, action: string, detail?: string): void {
  db.prepare(
    'INSERT INTO activity_log (id, actor, action, detail) VALUES (?, ?, ?, ?)'
  ).run(nanoid(), actor, action, detail ?? null);
}

/** セキュリティ: 設定値のうち秘密情報はマスクして返す */
export function maskSecret(key: string, value: string): string {
  if (!value) return '';
  if (/key|secret|token|password/i.test(key)) {
    return value.length <= 4 ? '••••' : `••••••${value.slice(-4)}`;
  }
  return value;
}
