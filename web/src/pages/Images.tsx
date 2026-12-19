import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const KINDS = ['アイキャッチ', 'サムネイル', '図解', '本文画像'];

export default function Images() {
  const [list, setList] = useState<any[]>([]);
  const [articles, setArticles] = useState<any[]>([]);
  const [form, setForm] = useState({ kind: 'アイキャッチ', brief: '', articleId: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = () => { api.get<any[]>('/images').then(setList); api.get<any[]>('/articles').then(setArticles); };
  useEffect(() => { load(); }, []);

  async function gen() {
    setBusy(true); setErr('');
    try { await api.post('/images', { kind: form.kind, brief: form.brief, articleId: form.articleId || null }); setForm({ ...form, brief: '' }); load(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function del(id: string) { await api.del(`/images/${id}`); load(); }

  return (
    <div>
      <h2 className="section-title">画像制作室</h2>
      <p className="section-desc">
        デザイナー(絵麻衣)が画像指示書を設計し、コードでSVG画像を実生成します。
        ※AI写実画像の生成APIは未接続のため、写実画像が必要な場合は指示書を外部ツールでご利用ください(生成済みと偽りません)。
      </p>
      {err && <div className="notice-banner">{err}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row">
          <div style={{ width: 150 }}><label>種別</label>
            <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></div>
          <div style={{ flex: 1 }}><label>記事(任意)</label>
            <select value={form.articleId} onChange={(e) => setForm({ ...form, articleId: e.target.value })}>
              <option value="">(単体生成)</option>{articles.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</select></div>
        </div>
        <div className="field" style={{ marginTop: 10 }}><label>要望</label>
          <input value={form.brief} onChange={(e) => setForm({ ...form, brief: e.target.value })} placeholder="例: 青基調で信頼感のある金融系デザイン" /></div>
        <button className="btn" onClick={gen} disabled={busy}>{busy ? <><span className="spin" /> 生成中</> : '画像を生成'}</button>
      </div>

      <div className="grid cols-3">
        {list.length === 0 && <p className="muted">まだ画像はありません。</p>}
        {list.map((im) => (
          <div key={im.id} className="card">
            <img src={im.data_uri} alt={im.kind} style={{ width: '100%', borderRadius: 8, border: '1px solid var(--border)' }} />
            <div className="row" style={{ marginTop: 8 }}>
              <span className="tag">{im.kind}</span>
              {im.article_title && <span className="muted" style={{ fontSize: 11, flex: 1 }}>{im.article_title}</span>}
              <button className="btn ghost sm" onClick={() => del(im.id)}>削除</button>
            </div>
            {im.spec?.concept && <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{im.spec.concept}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
