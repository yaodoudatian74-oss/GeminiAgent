import { Router } from 'express';
import { db } from '../db.js';
import {
  getAllSettings,
  getSetting,
  setSetting,
  logActivity,
  maskSecret,
  notify,
} from '../services/store.js';
import { testConnection, hasApiKey } from '../services/gemini.js';

export const companyRouter = Router();

// 秘密情報として扱うキー
const SECRET_KEYS = new Set(['gemini_api_key', 'huggingface_token', 'search_api_key']);

// ホーム: ダッシュボード集計 (仕様30)
companyRouter.get('/dashboard', (_req, res) => {
  const count = (sql: string, ...p: any[]) =>
    (db.prepare(sql).get(...p) as { c: number }).c;

  const dashboard = {
    companyName: getSetting('company_name'),
    noteAccount: getSetting('note_account') || '(未設定)',
    apiConfigured: hasApiKey(),
    activeHeadcount: Number(getSetting('active_headcount') ?? '10'),
    employees: {
      total: count('SELECT COUNT(*) c FROM employees'),
      working: count("SELECT COUNT(*) c FROM employees WHERE status = '稼働中'"),
      waiting: count("SELECT COUNT(*) c FROM employees WHERE status = '待機中'"),
      stopped: count('SELECT COUNT(*) c FROM employees WHERE active = 0'),
    },
    tasks: {
      running: count("SELECT COUNT(*) c FROM tasks WHERE status = '実行中'"),
      waiting: count("SELECT COUNT(*) c FROM tasks WHERE status IN ('未着手','待機中')"),
      approval: count("SELECT COUNT(*) c FROM tasks WHERE status = '承認待ち'"),
      done: count("SELECT COUNT(*) c FROM tasks WHERE status = '完了'"),
      failed: count("SELECT COUNT(*) c FROM tasks WHERE status = '失敗'"),
    },
    articles: {
      total: count('SELECT COUNT(*) c FROM articles'),
      draft: count("SELECT COUNT(*) c FROM articles WHERE status = '下書き'"),
      inspecting: count("SELECT COUNT(*) c FROM articles WHERE status IN ('検査待ち','修正中')"),
      approval: count("SELECT COUNT(*) c FROM articles WHERE status = '承認待ち'"),
      ready: count("SELECT COUNT(*) c FROM articles WHERE status = '公開準備完了'"),
      published: count("SELECT COUNT(*) c FROM articles WHERE status = '公開済み'"),
    },
    research: count('SELECT COUNT(*) c FROM research'),
    notificationsUnread: count('SELECT COUNT(*) c FROM notifications WHERE read = 0'),
    latestResearch: db
      .prepare('SELECT id, theme, created_at FROM research ORDER BY created_at DESC LIMIT 5')
      .all(),
    latestMeeting: db
      .prepare('SELECT id, kind, topic, created_at FROM meetings ORDER BY created_at DESC LIMIT 1')
      .get(),
    apiUsage: db
      .prepare(
        `SELECT provider, COUNT(*) AS calls, SUM(prompt_chars) AS in_chars, SUM(output_chars) AS out_chars,
                SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END) AS errors
         FROM api_usage GROUP BY provider`
      )
      .all(),
  };
  res.json(dashboard);
});

// 設定取得 (秘密情報はマスク + 設定済みフラグ)
companyRouter.get('/settings', (_req, res) => {
  const all = getAllSettings();
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(all)) {
    if (SECRET_KEYS.has(k)) {
      out[k] = { configured: !!v, masked: v ? maskSecret(k, v) : '' };
    } else {
      out[k] = v;
    }
  }
  res.json(out);
});

// 設定更新
companyRouter.put('/settings', (req, res) => {
  const body = req.body ?? {};
  const changed: string[] = [];
  for (const [k, v] of Object.entries(body)) {
    if (v === undefined || v === null) continue;
    // 秘密情報で空文字が来た場合は「変更なし」とみなす (誤消去防止)
    if (SECRET_KEYS.has(k) && String(v).trim() === '') continue;
    setSetting(k, typeof v === 'string' ? v : JSON.stringify(v));
    changed.push(k);
  }
  // active_headcount は 1〜10 に丸める
  const hc = getSetting('active_headcount');
  if (hc !== null) {
    const n = Math.min(10, Math.max(1, Number(hc) || 10));
    setSetting('active_headcount', String(n));
  }
  logActivity('president', '設定更新', changed.filter((k) => !SECRET_KEYS.has(k)).join(', '));
  res.json({ ok: true, changed });
});

// Gemini接続テスト
companyRouter.post('/settings/test-gemini', async (_req, res) => {
  const result = await testConnection();
  notify(result.ok ? 'success' : 'error', 'Gemini接続テスト', result.message);
  res.json(result);
});

// 通知一覧
companyRouter.get('/notifications', (req, res) => {
  const unreadOnly = req.query.unread === '1';
  const rows = db
    .prepare(
      `SELECT * FROM notifications ${unreadOnly ? 'WHERE read = 0' : ''} ORDER BY created_at DESC LIMIT 100`
    )
    .all();
  res.json(rows);
});
companyRouter.post('/notifications/:id/read', (req, res) => {
  db.prepare('UPDATE notifications SET read = 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});
companyRouter.post('/notifications/read-all', (_req, res) => {
  db.prepare('UPDATE notifications SET read = 1 WHERE read = 0').run();
  res.json({ ok: true });
});

// 操作履歴
companyRouter.get('/activity', (_req, res) => {
  res.json(db.prepare('SELECT * FROM activity_log ORDER BY created_at DESC LIMIT 200').all());
});

// 部門一覧
companyRouter.get('/departments', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT d.*, COUNT(e.id) AS headcount
       FROM departments d LEFT JOIN employees e ON e.department_code = d.code
       GROUP BY d.code ORDER BY d.code`
    )
    .all();
  res.json(rows);
});
