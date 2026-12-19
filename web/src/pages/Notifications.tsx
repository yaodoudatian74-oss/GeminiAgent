import { useEffect, useState } from 'react';
import { api, type Notification } from '../lib/api';

const ICON: Record<string, string> = { info: 'ℹ️', success: '✅', warning: '⚠️', error: '❌' };

export default function Notifications({ onChange }: { onChange?: () => void }) {
  const [items, setItems] = useState<Notification[]>([]);
  const load = () => api.get<Notification[]>('/company/notifications').then(setItems);
  useEffect(() => { load(); }, []);

  async function readAll() {
    await api.post('/company/notifications/read-all');
    load(); onChange?.();
  }
  async function readOne(n: Notification) {
    await api.post(`/company/notifications/${n.id}/read`);
    load(); onChange?.();
  }

  return (
    <div>
      <h2 className="section-title">通知</h2>
      <p className="section-desc">記事完成・承認待ち・エラーなど、会社の重要イベントを社長に通知します。</p>
      <div className="row" style={{ marginBottom: 12 }}>
        <button className="btn secondary sm" onClick={readAll}>すべて既読にする</button>
      </div>
      <div className="card">
        {items.length === 0 && <p className="muted">通知はありません。</p>}
        {items.map((n) => (
          <div key={n.id} className="row" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', opacity: n.read ? 0.55 : 1 }}>
            <span>{ICON[n.level] ?? 'ℹ️'}</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600 }}>{n.title}</div>
              {n.body && <div className="muted" style={{ fontSize: 12 }}>{n.body}</div>}
              <div className="muted" style={{ fontSize: 11 }}>{n.created_at}</div>
            </div>
            {!n.read && <button className="btn ghost sm" onClick={() => readOne(n)}>既読</button>}
          </div>
        ))}
      </div>
    </div>
  );
}
