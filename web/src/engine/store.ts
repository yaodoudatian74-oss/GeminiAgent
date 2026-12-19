/**
 * スタンドアロン版の永続ストア (localStorage)。
 * サーバーのSQLiteテーブルに相当するコレクションをJSONで保持する。
 */
import { DEPARTMENTS, EMPLOYEES, SKILLS, DEFAULT_ACTIVE_HEADCOUNT } from './data';

const ROOT = 'note_ai_company_v1';

export interface DB {
  settings: Record<string, string>;
  employees: any[];
  skills: any[];
  tasks: any[];
  meetings: any[];
  meeting_messages: any[];
  messages: any[];
  research: any[];
  sources: any[];
  plans: any[];
  articles: any[];
  article_versions: any[];
  images: any[];
  knowledge: any[];
  schedules: any[];
  post_history: any[];
  analytics: any[];
  notifications: any[];
  activity_log: any[];
  api_usage: any[];
}

const EMPTY: DB = {
  settings: {}, employees: [], skills: [], tasks: [], meetings: [], meeting_messages: [],
  messages: [], research: [], sources: [], plans: [], articles: [], article_versions: [],
  images: [], knowledge: [], schedules: [], post_history: [], analytics: [],
  notifications: [], activity_log: [], api_usage: [],
};

let cache: DB | null = null;

export function id(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}
export function now(): string { return new Date().toISOString(); }

function read(): DB {
  if (cache) return cache;
  let next: DB;
  try {
    const raw = localStorage.getItem(ROOT);
    next = raw ? { ...EMPTY, ...JSON.parse(raw) } : { ...EMPTY };
  } catch {
    next = { ...EMPTY };
  }
  cache = next;
  return next;
}

export function save(): void {
  if (cache) localStorage.setItem(ROOT, JSON.stringify(cache));
}

export function db(): DB { return read(); }

export function seedIfNeeded(): void {
  const d = read();
  if (d.employees.length === 0) {
    d.employees = EMPLOYEES.map((e) => ({
      id: e.id, order_no: e.order, name: e.name, role: e.role, department_code: e.departmentCode,
      department_name: DEPARTMENTS.find((x) => x.code === e.departmentCode)?.name ?? '',
      department_mission: DEPARTMENTS.find((x) => x.code === e.departmentCode)?.mission ?? '',
      expertise: e.expertise, personality: e.personality, speaking_style: e.speakingStyle,
      strengths: e.strengths, skillIds: e.skillIds, skill_ids: e.skillIds,
      model: e.defaultModel, persona: e.persona, status: '待機中', active: true,
      rating: 0, tasks_done: 0, created_at: now(),
    }));
  }
  if (d.skills.length === 0) {
    d.skills = SKILLS.map((s) => ({ ...s }));
  }
  if (Object.keys(d.settings).length === 0) {
    d.settings = {
      company_name: 'NOTE AI COMPANY ULTIMATE',
      active_headcount: String(DEFAULT_ACTIVE_HEADCOUNT),
      note_account: '',
      company_policy: 'noteの利用規約と著作権を守り、読者に本当に役立つ、正確で読みやすい記事を継続的に提供する。',
      gemini_model: 'gemini-2.0-flash',
      gemini_api_key: '',
      auto_publish_enabled: 'false',
      auto_publish_conditions: JSON.stringify({
        requireQaPass: true, requireFactcheck: true, requireCitation: true,
        requireCopyright: true, requireDuplicationCheck: true, requireScheduleConfirmed: true,
        forbidProhibitedContent: true,
      }),
      qa_max_retry: '3',
    };
  }
  // 部門マスタ(参照用)
  (d as any).__departments = DEPARTMENTS;
  save();
}

// ---- 汎用ヘルパ ----
export function coll<T = any>(name: keyof DB): T[] {
  return read()[name] as unknown as T[];
}
export function getSetting(key: string): string | null {
  return read().settings[key] ?? null;
}
export function setSetting(key: string, value: string): void {
  read().settings[key] = value; save();
}
export function notify(level: string, title: string, body?: string): void {
  read().notifications.unshift({ id: id(), level, title, body: body ?? '', read: 0, created_at: now() });
  save();
}
export function logActivity(actor: string, action: string, detail?: string): void {
  read().activity_log.unshift({ id: id(), actor, action, detail: detail ?? '', created_at: now() });
  save();
}
export function departments() { return DEPARTMENTS; }
