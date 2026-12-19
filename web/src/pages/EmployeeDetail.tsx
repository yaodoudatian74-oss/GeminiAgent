import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api, type Employee } from '../lib/api';

interface Msg { id: string; from_name: string; from_id: string | null; content: string; }

export default function EmployeeDetail() {
  const { id } = useParams();
  const [emp, setEmp] = useState<Employee | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const [evalBusy, setEvalBusy] = useState(false);
  const [evalResult, setEvalResult] = useState<any>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!id) return;
    api.get<Employee>(`/employees/${id}`).then(setEmp).catch((e) => setErr(e.message));
    api.get<Msg[]>(`/employees/${id}/messages`).then(setMsgs).catch(() => {});
  }, [id]);

  useEffect(() => {
    logRef.current?.scrollTo(0, logRef.current.scrollHeight);
  }, [msgs]);

  async function send() {
    const text = input.trim();
    if (!text || !id || sending) return;
    setInput('');
    setErr('');
    setMsgs((m) => [...m, { id: 'tmp', from_name: '社長', from_id: 'president', content: text }]);
    setSending(true);
    try {
      await api.post(`/employees/${id}/chat`, { message: text });
      const fresh = await api.get<Msg[]>(`/employees/${id}/messages`);
      setMsgs(fresh);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  if (err && !emp) return <div className="empty">エラー: {err}</div>;
  if (!emp) return <div className="empty"><span className="spin" /> 読み込み中…</div>;

  return (
    <div>
      <Link to="/employees" className="muted" style={{ fontSize: 13 }}>← 社員一覧へ</Link>
      <div className="grid cols-2" style={{ marginTop: 10, alignItems: 'start' }}>
        <div className="card">
          <div className="emp-top" style={{ marginBottom: 12 }}>
            <div className="avatar" style={{ width: 52, height: 52, fontSize: 20 }}>{emp.name.slice(0, 1)}</div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>{emp.name}</div>
              <div className="muted">{emp.role}</div>
              <div className="dept-chip">{emp.department_code}. {emp.department_name}</div>
            </div>
          </div>
          <Field label="専門知識" value={emp.expertise} />
          <Field label="性格" value={emp.personality} />
          <Field label="会話スタイル" value={emp.speaking_style} />
          {emp.department_mission && <Field label="部門の使命" value={emp.department_mission} />}
          <div className="field">
            <label>得意分野</label>
            <div>{emp.strengths.map((s) => <span key={s} className="tag">{s}</span>)}</div>
          </div>
          <div className="field">
            <label>担当スキル</label>
            <div>{emp.skillIds.map((s) => <span key={s} className="tag">{s}</span>)}</div>
          </div>
          <div className="muted" style={{ fontSize: 12 }}>
            使用モデル: {emp.model} ・ 完了タスク {emp.tasks_done} ・ 評価 {emp.rating ?? 0} ・ 状態 {emp.active ? emp.status : '停止'}
          </div>
          <div style={{ marginTop: 12 }}>
            <button className="btn secondary sm" disabled={evalBusy} onClick={async () => {
              setEvalBusy(true); setEvalResult(null);
              try { setEvalResult(await api.post(`/improve/self-eval/${emp.id}`)); }
              catch (e) { setErr((e as Error).message); } finally { setEvalBusy(false); }
            }}>{evalBusy ? <><span className="spin" /> 自己評価中</> : '自己評価を実行 (PHASE15)'}</button>
            {evalResult && (
              <div className="field" style={{ marginTop: 10 }}>
                <label>自己評価 (スコア {evalResult.score})</label>
                <div style={{ lineHeight: 1.6 }}>{evalResult.evaluation}</div>
                {evalResult.improvements?.length > 0 && (
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    {evalResult.improvements.map((x: string, i: number) => <li key={i}>{x}</li>)}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <h3>社員チャット</h3>
          <div className="chat-wrap">
            <div className="chat-log" ref={logRef}>
              {msgs.length === 0 && <p className="muted">メッセージを送ると{emp.name}が専門家として回答します。</p>}
              {msgs.map((m, i) => (
                <div key={m.id + i} className={'msg ' + (m.from_id === 'president' ? 'president' : 'employee')}>
                  <div className="who">{m.from_name}</div>
                  {m.content}
                </div>
              ))}
              {sending && <div className="msg employee"><span className="spin" /> {emp.name}が考えています…</div>}
            </div>
            {err && <div className="muted" style={{ color: 'var(--error)', fontSize: 12 }}>{err}</div>}
            <div className="chat-input">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }}
                placeholder="指示や相談を入力 (Ctrl+Enterで送信)"
                style={{ minHeight: 56 }}
              />
              <button className="btn" onClick={send} disabled={sending || !input.trim()}>送信</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div style={{ lineHeight: 1.6 }}>{value}</div>
    </div>
  );
}
