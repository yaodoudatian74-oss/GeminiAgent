import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function QA() {
  const [list, setList] = useState<any[]>([]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => api.get<any[]>('/articles').then((all) =>
    setList(all.filter((a) => ['下書き', '検査待ち', '修正中'].includes(a.status))));
  useEffect(() => { load(); }, []);

  async function check(id: string) {
    setBusy(id); setMsg('');
    try { const r = await api.post<any>(`/articles/${id}/qa`, { autofix: true });
      setMsg(`検査完了: ${r.passed ? '合格' : '不合格'} (試行${r.attempts ?? 0}回 / 最終スコア${r.finalScore ?? '-'})`); load(); }
    catch (e) { setMsg((e as Error).message); } finally { setBusy(''); }
  }

  return (
    <div>
      <h2 className="section-title">品質管理室</h2>
      <p className="section-desc">
        品質監査責任者(監厳)が14項目を検査。不合格ならライターが自動修正し、再検査(上限内で繰り返し)。
      </p>
      {msg && <div className="notice-banner">{msg}</div>}
      <div className="card">
        <table>
          <thead><tr><th>記事</th><th>状態</th><th>品質</th><th>操作</th></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={4} className="muted">検査対象の記事はありません。</td></tr>}
            {list.map((a) => (
              <tr key={a.id}>
                <td>{a.title}</td>
                <td><span className="status-badge">{a.status}</span></td>
                <td>{a.quality_score ?? '-'}</td>
                <td><button className="btn sm" disabled={!!busy} onClick={() => check(a.id)}>{busy === a.id ? <><span className="spin" /> 検査中</> : '検査+自動修正'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
