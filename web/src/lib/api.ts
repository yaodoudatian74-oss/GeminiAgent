const BASE = '/api';

// スタンドアロン(APK)ビルドでは端末内エンジンにルーティングし、サーバーを使わない
const STANDALONE = import.meta.env.VITE_STANDALONE === '1';

async function req<T>(path: string, options?: RequestInit): Promise<T> {
  if (STANDALONE) {
    const { localRequest } = await import('../engine/router');
    const method = (options?.method || 'GET').toUpperCase();
    const body = options?.body ? JSON.parse(options.body as string) : undefined;
    try {
      return (await localRequest(method, path, body)) as T;
    } catch (e) {
      throw new Error((e as Error).message);
    }
  }
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(data?.error || `エラー (HTTP ${res.status})`);
  }
  return data as T;
}

export const api = {
  get: <T>(p: string) => req<T>(p),
  post: <T>(p: string, body?: unknown) =>
    req<T>(p, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  put: <T>(p: string, body?: unknown) =>
    req<T>(p, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(p: string, body?: unknown) =>
    req<T>(p, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  del: <T>(p: string) => req<T>(p, { method: 'DELETE' }),
};

export interface Employee {
  id: string;
  order_no: number;
  name: string;
  role: string;
  department_code: string;
  department_name: string;
  department_mission?: string;
  expertise: string;
  personality: string;
  speaking_style: string;
  strengths: string[];
  skillIds: string[];
  model: string;
  status: string;
  active: boolean;
  rating: number;
  tasks_done: number;
}

export interface Dashboard {
  companyName: string;
  noteAccount: string;
  apiConfigured: boolean;
  activeHeadcount: number;
  employees: { total: number; working: number; waiting: number; stopped: number };
  tasks: { running: number; waiting: number; approval: number; done: number; failed: number };
  articles: {
    total: number; draft: number; inspecting: number; approval: number; ready: number; published: number;
  };
  research: number;
  notificationsUnread: number;
  latestResearch: Array<{ id: string; theme: string; created_at: string }>;
  latestMeeting?: { id: string; kind: string; topic: string; created_at: string };
  apiUsage: Array<{ provider: string; calls: number; in_chars: number; out_chars: number; errors: number }>;
}

export interface Task {
  id: string; title: string; detail?: string; status: string; priority: number;
  assignee_id?: string; result?: string; error?: string; origin: string;
  created_at: string; updated_at: string;
}

export interface Skill {
  id: string; name: string; category: string; description: string; enabled: boolean;
}

export interface Notification {
  id: string; level: string; title: string; body?: string; read: number; created_at: string;
}
