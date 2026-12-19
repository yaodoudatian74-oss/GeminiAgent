import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, type Employee } from '../lib/api';

export default function Employees() {
  const [emps, setEmps] = useState<Employee[]>([]);
  const [err, setErr] = useState('');
  const nav = useNavigate();

  useEffect(() => {
    api.get<Employee[]>('/employees').then(setEmps).catch((e) => setErr(e.message));
  }, []);

  if (err) return <div className="empty">エラー: {err}</div>;

  return (
    <div>
      <h2 className="section-title">AI社員一覧</h2>
      <p className="section-desc">
        10部門(A〜J)に各1名の専門社員。社員名をクリックすると詳細・チャットを開きます。
      </p>
      <div className="grid cols-3">
        {emps.map((e) => (
          <div key={e.id} className="card emp-card" onClick={() => nav(`/employees/${e.id}`)}>
            <div className="emp-top">
              <div className="avatar">{e.name.slice(0, 1)}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700 }}>{e.name}</div>
                <div className="muted" style={{ fontSize: 12 }}>{e.role}</div>
              </div>
              <span className={`status-badge status-${e.status}`} style={{ marginLeft: 'auto' }}>
                {e.active ? e.status : '停止'}
              </span>
            </div>
            <div className="dept-chip">{e.department_code}. {e.department_name}</div>
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>{e.expertise}</div>
            <div>
              {e.strengths.slice(0, 3).map((s) => <span key={s} className="tag">{s}</span>)}
            </div>
            <div className="muted" style={{ fontSize: 11 }}>
              モデル: {e.model} ・ 完了タスク {e.tasks_done}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
