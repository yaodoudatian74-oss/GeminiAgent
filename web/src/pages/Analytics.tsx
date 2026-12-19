import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function Analytics() {
  const [rows, setRows] = useState<any[]>([]);
  const [articles, setArticles] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ articleId: '', views: '', likes: '', comments: '', followers: '' });
  const [analysis, setAnalysis] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = () => { api.get<any[]>('/analytics').then(setRows); api.get<any[]>('/articles').then(setArticles); };
  useEffect(() => { load(); }, []);

  async function add() {
    try { await api.post('/analytics', form); setForm({ articleId: '', views: '', likes: '', comments: '', followers: '' }); load(); }
    catch (e) { setErr((e as Error).message); }
  }
  async function analyze() {
    setBusy(true); setErr(''); setAnalysis('');
    try { const r = await api.post<any>('/analytics/analyze'); setAnalysis(r.analysis); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div>
      <h2 className="section-title">データ分析</h2>
      <p className="section-desc">
        noteの実測値(閲覧数・スキ・コメント・フォロワー)を入力して分析します。取得できない数値は推測で補いません。
      </p>
      {err && <div className="notice-banner">{err}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>実データ入力</h3>
        <div className="row">
          <div style={{ flex: 2 }}>
            <label>記事</label>
            <select value={form.articleId} onChange={(e) => setForm({ ...form, articleId: e.target.value })}>
              <option value="">(記事全体/フォロワー等)</option>
              {articles.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
            </select>
          </div>
          {(['views', 'likes', 'comments', 'followers'] as const).map((k) => (
            <div key={k} style={{ width: 90 }}>
              <label>{{ views: '閲覧', likes: 'スキ', comments: 'コメント', followers: 'フォロワー' }[k]}</label>
              <input type="number" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
            </div>
          ))}
          <button className="btn" style={{ alignSelf: 'flex-end' }} onClick={add}>記録</button>
        </div>
      </div>

      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h3>実測データ</h3>
          <table>
            <thead><tr><th>記事</th><th>閲覧</th><th>スキ</th><th>ｺﾒﾝﾄ</th><th>ﾌｫﾛﾜｰ</th></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={5} className="muted">データ未入力</td></tr>}
              {rows.map((r) => <tr key={r.id}><td>{r.title ?? '全体'}</td><td>{r.views ?? '-'}</td><td>{r.likes ?? '-'}</td><td>{r.comments ?? '-'}</td><td>{r.followers ?? '-'}</td></tr>)}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3>AI分析 (運用アナリスト)</h3>
          <button className="btn" onClick={analyze} disabled={busy}>{busy ? <><span className="spin" /> 分析中</> : '分析を実行'}</button>
          {analysis && <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7, marginTop: 12 }}>{analysis}</div>}
        </div>
      </div>
    </div>
  );
}
