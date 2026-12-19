import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const CATS = ['方針', '成功事例', '失敗事例', 'ブランド', '読者分析', '競合', '経営レポート', '改善履歴'];

export default function Knowledge() {
  const [list, setList] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [form, setForm] = useState({ category: '方針', title: '', content: '' });

  const load = (query?: string) => api.get<any[]>('/knowledge' + (query ? `?q=${encodeURIComponent(query)}` : '')).then(setList);
  useEffect(() => { load(); }, []);

  async function add() {
    if (!form.title || !form.content) return;
    await api.post('/knowledge', form); setForm({ category: '方針', title: '', content: '' }); load();
  }
  async function del(id: string) { await api.del(`/knowledge/${id}`); load(); }

  return (
    <div>
      <h2 className="section-title">ナレッジベース / 長期メモリ</h2>
      <p className="section-desc">会社方針・成功/失敗事例・レポート・改善履歴などを長期保存。会議やレポートからも自動で蓄積されます。</p>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="キーワード検索" style={{ flex: 1 }} onKeyDown={(e) => e.key === 'Enter' && load(q)} />
          <button className="btn secondary" onClick={() => load(q)}>検索</button>
          <button className="btn ghost" onClick={() => { setQ(''); load(); }}>全件</button>
        </div>
      </div>

      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h3>新規メモ</h3>
          <div className="field"><label>カテゴリ</label>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="field"><label>タイトル</label><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div className="field"><label>内容</label><textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /></div>
          <button className="btn" onClick={add}>保存</button>
        </div>
        <div className="card">
          <h3>一覧 ({list.length})</h3>
          {list.length === 0 && <p className="muted">まだありません。</p>}
          {list.map((k) => (
            <div key={k.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <div className="row"><span className="tag">{k.category}</span><strong style={{ flex: 1 }}>{k.title}</strong>
                <button className="btn ghost sm" onClick={() => del(k.id)}>削除</button></div>
              <div className="muted" style={{ fontSize: 12, whiteSpace: 'pre-wrap', marginTop: 4 }}>{k.content.slice(0, 300)}{k.content.length > 300 ? '…' : ''}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
