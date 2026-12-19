import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const KINDS = [
  { v: 'research', label: '市場リサーチ' },
  { v: 'report', label: '経営レポート' },
  { v: 'meeting', label: '経営会議' },
];

export default function Schedule() {
  const [list, setList] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ name: '', kind: 'research', intervalMinutes: 1440, theme: '', period: '週次', topic: '' });
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => api.get<any[]>('/schedule').then(setList);
  useEffect(() => { load(); }, []);

  async function add() {
    if (!form.name) return;
    const config: any = {};
    if (form.kind === 'research') config.theme = form.theme;
    if (form.kind === 'report') config.period = form.period;
    if (form.kind === 'meeting') config.topic = form.topic;
    await api.post('/schedule', { name: form.name, kind: form.kind, intervalMinutes: Number(form.intervalMinutes), config });
    setForm({ ...form, name: '', theme: '', topic: '' }); load();
  }
  async function toggle(s: any) { await api.patch(`/schedule/${s.id}`, { enabled: !s.enabled }); load(); }
  async function del(s: any) { await api.del(`/schedule/${s.id}`); load(); }
  async function run(s: any) {
    setBusy(s.id); setMsg('');
    try { await api.post(`/schedule/${s.id}/run`); setMsg(`「${s.name}」を実行しました`); load(); }
    catch (e) { setMsg((e as Error).message); } finally { setBusy(''); }
  }

  return (
    <div>
      <h2 className="section-title">スケジュール / 自律運用</h2>
      <p className="section-desc">
        定期的にリサーチ・レポート・経営会議を自動実行します。
        ※バックグラウンド実行はサーバー起動中のみ有効(OS制約)。定義はDBに保存され再起動後も復元されます。
      </p>
      {msg && <div className="notice-banner">{msg}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>スケジュール追加</h3>
        <div className="row">
          <div style={{ flex: 1 }}><label>名称</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="毎日の市場リサーチ" /></div>
          <div style={{ width: 160 }}><label>種別</label>
            <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{KINDS.map((k) => <option key={k.v} value={k.v}>{k.label}</option>)}</select></div>
          <div style={{ width: 140 }}><label>間隔(分)</label><input type="number" value={form.intervalMinutes} onChange={(e) => setForm({ ...form, intervalMinutes: e.target.value })} /></div>
        </div>
        <div className="field" style={{ marginTop: 10 }}>
          {form.kind === 'research' && <><label>調査テーマ</label><input value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value })} /></>}
          {form.kind === 'report' && <><label>期間</label><select value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })}><option>日次</option><option>週次</option><option>月次</option></select></>}
          {form.kind === 'meeting' && <><label>議題</label><input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} /></>}
        </div>
        <button className="btn" onClick={add}>追加</button>
      </div>

      <div className="card">
        <table>
          <thead><tr><th>名称</th><th>種別</th><th>間隔</th><th>次回</th><th>状態</th><th>操作</th></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={6} className="muted">スケジュールはありません。</td></tr>}
            {list.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td><td>{s.kind}</td><td>{s.cron}</td>
                <td className="muted" style={{ fontSize: 11 }}>{s.next_run?.slice(0, 16).replace('T', ' ')}</td>
                <td><span className={'status-badge ' + (s.enabled ? 'status-稼働中' : 'status-停止')}>{s.enabled ? '有効' : '停止'}</span></td>
                <td className="row">
                  <button className="btn sm" disabled={busy === s.id} onClick={() => run(s)}>{busy === s.id ? '実行中' : '今すぐ'}</button>
                  <button className="btn secondary sm" onClick={() => toggle(s)}>{s.enabled ? '停止' : '有効化'}</button>
                  <button className="btn ghost sm" onClick={() => del(s)}>削除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
