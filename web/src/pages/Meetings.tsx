import { useEffect, useState } from 'react';
import { api, type Employee } from '../lib/api';

const KINDS = ['経営会議', '企画会議', 'リサーチ会議', '品質改善会議', '緊急会議', '部門会議'];

export default function Meetings() {
  const [emps, setEmps] = useState<Employee[]>([]);
  const [list, setList] = useState<any[]>([]);
  const [kind, setKind] = useState('企画会議');
  const [topic, setTopic] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<any>(null);
  const [err, setErr] = useState('');

  const load = () => api.get<any[]>('/meetings').then(setList);
  useEffect(() => {
    api.get<Employee[]>('/employees').then((e) => { setEmps(e); setPicked(e.slice(0, 4).map((x) => x.id)); });
    load();
  }, []);

  function toggle(id: string) {
    setPicked((p) => p.includes(id) ? p.filter((x) => x !== id) : [...p, id]);
  }
  async function run() {
    if (!topic.trim() || picked.length === 0) return;
    setBusy(true); setErr('');
    try {
      const r = await api.post<any>('/meetings/run', { kind, topic, participantIds: picked });
      await load(); open(r.id); setTopic('');
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function open(id: string) { setSel(await api.get(`/meetings/${id}`)); }
  async function toTasks(id: string) {
    const r = await api.post<any>(`/meetings/${id}/tasks`);
    setErr(`${r.created}件のタスクを作成しました`);
  }

  return (
    <div>
      <h2 className="section-title">会議室 / 経営会議</h2>
      <p className="section-desc">参加社員が順に発言し、総合司令塔が総括。結論はタスク化できます。</p>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row" style={{ marginBottom: 10 }}>
          <div style={{ width: 160 }}>
            <label>会議種別</label>
            <select value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
          </div>
          <div style={{ flex: 1 }}>
            <label>議題</label>
            <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="例: 来月の記事テーマと差別化方針" />
          </div>
        </div>
        <label>参加社員 ({picked.length}名)</label>
        <div className="row">
          {emps.map((e) => (
            <span key={e.id} className="tag" style={{ cursor: 'pointer', borderColor: picked.includes(e.id) ? 'var(--accent)' : undefined, color: picked.includes(e.id) ? 'var(--accent)' : undefined }} onClick={() => toggle(e.id)}>
              {picked.includes(e.id) ? '✓ ' : ''}{e.name}
            </span>
          ))}
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn" onClick={run} disabled={busy}>{busy ? <><span className="spin" /> 会議進行中</> : '会議を開催'}</button>
          {err && <span className="muted">{err}</span>}
        </div>
      </div>

      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h3>会議履歴</h3>
          {list.length === 0 && <p className="muted">まだありません。</p>}
          {list.map((m) => (
            <div key={m.id} className="row" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => open(m.id)}>
              <div style={{ flex: 1 }}><div style={{ fontWeight: 600 }}>{m.topic}</div><div className="muted" style={{ fontSize: 11 }}>{m.kind} / {m.created_at}</div></div>
              <span className="tag">{m.status}</span>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>議事録</h3>
          {!sel ? <p className="muted">会議を選択してください。</p> : (
            <div>
              <div style={{ fontWeight: 700 }}>{sel.kind}: {sel.topic}</div>
              <div className="chat-log" style={{ maxHeight: 360, marginTop: 8 }}>
                {sel.messages?.map((m: any) => (
                  <div key={m.id} className="msg employee" style={{ maxWidth: '100%' }}>
                    <div className="who">{m.speaker}</div>{m.content}
                  </div>
                ))}
              </div>
              {sel.summary && <div className="field" style={{ marginTop: 10 }}><label>総括</label><div style={{ lineHeight: 1.6 }}>{sel.summary}</div></div>}
              {sel.conclusions && (() => { try { const c = JSON.parse(sel.conclusions); return c.length ? (
                <div className="field">
                  <label>結論</label>
                  {c.map((x: any, i: number) => <div key={i}>・{x.decision}{x.taskTitle && <span className="tag">タスク: {x.taskTitle}</span>}</div>)}
                  <button className="btn secondary sm" style={{ marginTop: 8 }} onClick={() => toTasks(sel.id)}>結論をタスク化</button>
                </div>) : null; } catch { return null; } })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
