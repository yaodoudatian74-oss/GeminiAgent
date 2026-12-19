import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';

export default function Plans() {
  const [list, setList] = useState<any[]>([]);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const nav = useNavigate();

  const load = () => api.get<any[]>('/plans').then(setList);
  useEffect(() => { load(); }, []);

  async function setStatus(id: string, status: string) {
    await api.patch(`/plans/${id}`, { status }); load();
  }
  async function write(id: string) {
    setBusy(id); setErr('');
    try { const r = await api.post<any>(`/plans/${id}/write`); await load(); nav(`/articles?open=${r.articleId}`); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
  }

  const badge: Record<string, string> = { 企画中: '', 承認済: 'status-稼働中', 記事化済: '', 却下: 'status-停止' };

  return (
    <div>
      <h2 className="section-title">記事企画</h2>
      <p className="section-desc">編集長(編直樹)がリサーチから立案した企画。承認すると執筆できます(1リサーチ→複数の独立企画)。</p>
      {err && <div className="notice-banner">{err}</div>}
      <div className="card">
        <table>
          <thead><tr><th>タイトル / 切り口</th><th>ターゲット</th><th>種別</th><th>状態</th><th>操作</th></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={5} className="muted">企画はまだありません。リサーチ画面から生成してください。</td></tr>}
            {list.map((p) => (
              <tr key={p.id}>
                <td>
                  <div style={{ fontWeight: 600 }}>{p.title}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{p.angle}</div>
                  {p.outline?.length > 0 && <div className="muted" style={{ fontSize: 11 }}>構成: {p.outline.join(' / ')}</div>}
                </td>
                <td className="muted">{p.target}</td>
                <td>{p.paid ? <span className="tag" style={{ color: 'var(--warn)' }}>有料</span> : '無料'}</td>
                <td><span className={'status-badge ' + (badge[p.status] || '')}>{p.status}</span></td>
                <td className="row">
                  {p.status === '企画中' && <>
                    <button className="btn sm" onClick={() => setStatus(p.id, '承認済')}>承認</button>
                    <button className="btn ghost sm" onClick={() => setStatus(p.id, '却下')}>却下</button>
                  </>}
                  {(p.status === '承認済') && (
                    <button className="btn sm" onClick={() => write(p.id)} disabled={busy === p.id}>
                      {busy === p.id ? <><span className="spin" /> 執筆中</> : '執筆'}
                    </button>
                  )}
                  {p.status === '記事化済' && <span className="muted" style={{ fontSize: 12 }}>記事化済み</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
