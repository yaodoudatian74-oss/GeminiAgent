import { useEffect, useState } from 'react';
import { api, type Task, type Employee } from '../lib/api';

const STATUSES = ['未着手', '待機中', '実行中', '確認中', '修正中', '承認待ち', '完了', '失敗', '停止'];

export default function Tasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [emps, setEmps] = useState<Employee[]>([]);
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [assignee, setAssignee] = useState('');
  const [priority, setPriority] = useState(3);
  const [err, setErr] = useState('');

  const load = () => api.get<Task[]>('/tasks').then(setTasks).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
    api.get<Employee[]>('/employees').then(setEmps).catch(() => {});
  }, []);

  async function create() {
    if (!title.trim()) return;
    try {
      await api.post('/tasks', { title, detail, assigneeId: assignee || null, priority });
      setTitle(''); setDetail(''); setAssignee(''); setPriority(3);
      load();
    } catch (e) { setErr((e as Error).message); }
  }
  async function setStatus(t: Task, status: string) {
    await api.patch(`/tasks/${t.id}`, { status });
    load();
  }
  async function remove(t: Task) {
    await api.del(`/tasks/${t.id}`);
    load();
  }
  async function handover(t: Task, toId: string) {
    if (!toId) return;
    await api.post('/improve/handover', { taskId: t.id, toEmployeeId: toId, progressNote: t.result });
    load();
  }

  const empName = (id?: string) => emps.find((e) => e.id === id)?.name ?? '-';

  return (
    <div>
      <h2 className="section-title">タスク管理</h2>
      <p className="section-desc">社長から社員へのタスク指示。状態: {STATUSES.join(' → ')}</p>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>新規タスク</h3>
        <div className="field"><label>タイトル</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例: 初心者向けNFT解説記事のリサーチ" /></div>
        <div className="field"><label>詳細</label>
          <textarea value={detail} onChange={(e) => setDetail(e.target.value)} /></div>
        <div className="row">
          <div style={{ flex: 1 }}>
            <label>担当社員</label>
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">(未割当)</option>
              {emps.map((e) => <option key={e.id} value={e.id}>{e.name} / {e.role}</option>)}
            </select>
          </div>
          <div style={{ width: 120 }}>
            <label>優先度</label>
            <select value={priority} onChange={(e) => setPriority(Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((p) => <option key={p} value={p}>{p}{p === 1 ? '(高)' : p === 5 ? '(低)' : ''}</option>)}
            </select>
          </div>
          <button className="btn" style={{ alignSelf: 'flex-end' }} onClick={create}>タスク作成</button>
        </div>
      </div>

      {err && <div className="notice-banner">{err}</div>}

      <div className="card">
        <table>
          <thead><tr><th>タイトル</th><th>担当</th><th>優先</th><th>状態</th><th>操作</th></tr></thead>
          <tbody>
            {tasks.length === 0 && <tr><td colSpan={5} className="muted">タスクはありません。</td></tr>}
            {tasks.map((t) => (
              <tr key={t.id}>
                <td>
                  <div>{t.title}</div>
                  {t.detail && <div className="muted" style={{ fontSize: 12 }}>{t.detail}</div>}
                  {t.error && <div style={{ color: 'var(--error)', fontSize: 12 }}>⚠ {t.error}</div>}
                </td>
                <td>{empName(t.assignee_id)}</td>
                <td>{t.priority}</td>
                <td>
                  <select value={t.status} onChange={(e) => setStatus(t, e.target.value)} style={{ width: 110 }}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td className="row">
                  <select defaultValue="" onChange={(e) => { handover(t, e.target.value); e.target.value=''; }} style={{ width: 110 }} title="別の社員に引き継ぎ">
                    <option value="">引き継ぎ…</option>
                    {emps.filter((e) => e.id !== t.assignee_id).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                  <button className="btn ghost sm" onClick={() => remove(t)}>削除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
