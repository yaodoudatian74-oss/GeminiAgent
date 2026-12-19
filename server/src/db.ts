/**
 * データベース層 (仕様31: 永続保存)
 * better-sqlite3 を使用。スキーマは IF NOT EXISTS で冪等に作成。
 * 初回起動時に部門・社員・スキルをシードする。
 */
import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { DEPARTMENTS, EMPLOYEES, DEFAULT_ACTIVE_HEADCOUNT } from './data/employees.js';
import { SKILLS } from './data/skills.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, '..', 'data');
mkdirSync(dataDir, { recursive: true });
const dbPath = process.env.DB_PATH || join(dataDir, 'company.db');

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS departments (
  code    TEXT PRIMARY KEY,
  name    TEXT NOT NULL,
  mission TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS employees (
  id              TEXT PRIMARY KEY,
  order_no        INTEGER NOT NULL,
  name            TEXT NOT NULL,
  role            TEXT NOT NULL,
  department_code TEXT NOT NULL REFERENCES departments(code),
  expertise       TEXT NOT NULL,
  personality     TEXT NOT NULL,
  speaking_style  TEXT NOT NULL,
  strengths       TEXT NOT NULL,          -- JSON array
  skill_ids       TEXT NOT NULL,          -- JSON array
  model           TEXT NOT NULL,
  persona         TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT '待機中', -- 稼働中/待機中/停止
  active          INTEGER NOT NULL DEFAULT 1,      -- 1=在籍, 0=停止(社長操作)
  rating          REAL NOT NULL DEFAULT 0,
  tasks_done      INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS skills (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  category    TEXT NOT NULL,
  description TEXT NOT NULL,
  enabled     INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS tasks (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  detail        TEXT,
  status        TEXT NOT NULL DEFAULT '未着手', -- 未着手/待機中/実行中/確認中/修正中/承認待ち/完了/失敗/停止
  priority      INTEGER NOT NULL DEFAULT 3,      -- 1(高)〜5(低)
  assignee_id   TEXT REFERENCES employees(id),
  parent_id     TEXT REFERENCES tasks(id),
  origin        TEXT NOT NULL DEFAULT 'president', -- president/orchestrator/meeting/schedule
  result        TEXT,
  error         TEXT,
  handover      TEXT,                            -- JSON: 引き継ぎ情報
  retry_count   INTEGER NOT NULL DEFAULT 0,
  related_type  TEXT,                            -- article/research/image など
  related_id    TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS meetings (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,       -- 経営/企画/リサーチ/品質改善/緊急/部門
  topic      TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT '開催中', -- 開催中/終了
  summary    TEXT,
  conclusions TEXT,               -- JSON array
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS meeting_messages (
  id          TEXT PRIMARY KEY,
  meeting_id  TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  employee_id TEXT REFERENCES employees(id),
  speaker     TEXT NOT NULL,       -- 表示名 (社長 or 社員名)
  content     TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
  id          TEXT PRIMARY KEY,
  channel     TEXT NOT NULL,       -- 会話チャンネル (direct:empId / group:xxx / president:empId)
  from_id     TEXT,                -- employee id or 'president'
  from_name   TEXT NOT NULL,
  to_id       TEXT,                -- employee id or null(group)
  content     TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS research (
  id          TEXT PRIMARY KEY,
  theme       TEXT NOT NULL,
  summary     TEXT,
  findings    TEXT,                -- JSON: {facts:[],assumptions:[],hypotheses:[]}
  audience_needs TEXT,
  competitor  TEXT,
  usage       TEXT,                -- 記事への活用方法
  employee_id TEXT REFERENCES employees(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sources (
  id          TEXT PRIMARY KEY,
  research_id TEXT REFERENCES research(id) ON DELETE CASCADE,
  title       TEXT,
  url         TEXT,
  reliability TEXT,                -- 高/中/低 + 理由
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plans (          -- 記事企画
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  target      TEXT,
  angle       TEXT,
  outline     TEXT,                -- JSON array
  paid        INTEGER NOT NULL DEFAULT 0,
  status      TEXT NOT NULL DEFAULT '企画中', -- 企画中/承認済/記事化済/却下
  research_id TEXT REFERENCES research(id),
  employee_id TEXT REFERENCES employees(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS articles (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  body          TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT '下書き', -- 下書き/検査待ち/修正中/承認待ち/公開準備完了/公開済み/却下
  paid          INTEGER NOT NULL DEFAULT 0,
  plan_id       TEXT REFERENCES plans(id),
  series        TEXT,
  qa_result     TEXT,              -- JSON: 検査結果
  quality_score REAL,
  note_url      TEXT,
  employee_id   TEXT REFERENCES employees(id),
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS article_versions (
  id         TEXT PRIMARY KEY,
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  body       TEXT NOT NULL,
  note       TEXT,                 -- 修正理由
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS images (
  id          TEXT PRIMARY KEY,
  article_id  TEXT REFERENCES articles(id) ON DELETE SET NULL,
  kind        TEXT NOT NULL,       -- アイキャッチ/図解/サムネイル/本文画像
  spec        TEXT,                -- 画像指示書
  status      TEXT NOT NULL DEFAULT '企画', -- 企画/生成済/未生成
  data_uri    TEXT,                -- 実データ(生成できた場合のみ)
  provider    TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS knowledge (
  id         TEXT PRIMARY KEY,
  category   TEXT NOT NULL,        -- 方針/成功事例/失敗事例/ブランド/読者分析/競合 等
  title      TEXT NOT NULL,
  content    TEXT NOT NULL,
  tags       TEXT,                 -- JSON array
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS schedules (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  cron       TEXT,                 -- 表示用スケジュール式
  kind       TEXT NOT NULL,        -- research/plan/write/qa/report/meeting ...
  enabled    INTEGER NOT NULL DEFAULT 1,
  last_run   TEXT,
  next_run   TEXT,
  config     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS post_history (
  id         TEXT PRIMARY KEY,
  article_id TEXT REFERENCES articles(id),
  action     TEXT NOT NULL,        -- 出力/手動投稿記録/公開
  note_url   TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS analytics (
  id         TEXT PRIMARY KEY,
  article_id TEXT REFERENCES articles(id),
  views      INTEGER,
  likes      INTEGER,
  comments   INTEGER,
  followers  INTEGER,
  recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
  source     TEXT NOT NULL DEFAULT 'manual' -- 実データのみ(手入力/取得)
);

CREATE TABLE IF NOT EXISTS notifications (
  id         TEXT PRIMARY KEY,
  level      TEXT NOT NULL DEFAULT 'info', -- info/success/warning/error
  title      TEXT NOT NULL,
  body       TEXT,
  read       INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activity_log (
  id         TEXT PRIMARY KEY,
  actor      TEXT NOT NULL,        -- president/employeeId/system
  action     TEXT NOT NULL,
  detail     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS api_usage (
  id         TEXT PRIMARY KEY,
  provider   TEXT NOT NULL,        -- gemini/huggingface/search
  model      TEXT,
  employee_id TEXT,
  prompt_chars INTEGER DEFAULT 0,
  output_chars INTEGER DEFAULT 0,
  ok         INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_messages_channel ON messages(channel);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);
CREATE INDEX IF NOT EXISTS idx_meeting_msg ON meeting_messages(meeting_id);
`;

export function initDb(): void {
  db.exec(SCHEMA);
  seed();
}

function seed(): void {
  const txn = db.transaction(() => {
    // 部門
    const insDept = db.prepare(
      'INSERT OR IGNORE INTO departments (code, name, mission) VALUES (?, ?, ?)'
    );
    for (const d of DEPARTMENTS) insDept.run(d.code, d.name, d.mission);

    // スキル
    const insSkill = db.prepare(
      'INSERT OR IGNORE INTO skills (id, name, category, description, enabled) VALUES (?, ?, ?, ?, ?)'
    );
    for (const s of SKILLS) insSkill.run(s.id, s.name, s.category, s.description, s.enabled ? 1 : 0);

    // 社員
    const insEmp = db.prepare(`
      INSERT OR IGNORE INTO employees
        (id, order_no, name, role, department_code, expertise, personality,
         speaking_style, strengths, skill_ids, model, persona, active)
      VALUES
        (@id, @order_no, @name, @role, @department_code, @expertise, @personality,
         @speaking_style, @strengths, @skill_ids, @model, @persona, @active)
    `);
    for (const e of EMPLOYEES) {
      insEmp.run({
        id: e.id,
        order_no: e.order,
        name: e.name,
        role: e.role,
        department_code: e.departmentCode,
        expertise: e.expertise,
        personality: e.personality,
        speaking_style: e.speakingStyle,
        strengths: JSON.stringify(e.strengths),
        skill_ids: JSON.stringify(e.skillIds),
        model: e.defaultModel,
        persona: e.persona,
        active: e.order <= DEFAULT_ACTIVE_HEADCOUNT ? 1 : 1,
      });
    }

    // 既定設定
    const insSetting = db.prepare(
      'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
    );
    const defaults: Record<string, string> = {
      company_name: 'NOTE AI COMPANY ULTIMATE',
      active_headcount: String(DEFAULT_ACTIVE_HEADCOUNT),
      note_account: '',
      company_policy: 'noteの利用規約と著作権を守り、読者に本当に役立つ、正確で読みやすい記事を継続的に提供する。',
      gemini_model: 'gemini-2.0-flash',
      auto_publish_enabled: 'false',
      auto_publish_conditions: JSON.stringify({
        requireQaPass: true,
        requireFactcheck: true,
        requireCitation: true,
        requireCopyright: true,
        requireDuplicationCheck: true,
        requireScheduleConfirmed: true,
        forbidProhibitedContent: true,
      }),
      qa_max_retry: '3',
    };
    for (const [k, v] of Object.entries(defaults)) insSetting.run(k, v);
  });
  txn();
}
