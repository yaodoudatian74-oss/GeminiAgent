import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function Approval() {
  const [queue, setQueue] = useState<any[]>([]);
  const [sel, setSel] = useState<any>(null);
  const [check, setCheck] = useState<any>(null);
  const [noteUrl, setNoteUrl] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => api.get<any[]>('/articles/queue/approval').then(setQueue);
  useEffect(() => { load(); }, []);

  async function open(a: any) {
    setSel(await api.get(`/articles/${a.id}`));
    setCheck(await api.get(`/articles/${a.id}/publish-check`));
    setNoteUrl('');
  }
  async function act(fn: () => Promise<any>, okMsg: string) {
    setMsg('');
    try { await fn(); setMsg(okMsg); setSel(null); load(); }
    catch (e) { setMsg((e as Error).message); }
  }

  return (
    <div>
      <h2 className="section-title">公開承認室 (MIXED MODE)</h2>
      <p className="section-desc">
        自動公開条件を満たす通常記事は公開可。有料記事・品質不確実な記事は社長承認が必須です。
        ※noteに公式投稿APIは無いため、「公開」は手動投稿の記録です(アプリが自動送信はしません)。
      </p>
      {msg && <div className="notice-banner">{msg}</div>}

      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h3>承認待ち / 公開準備 ({queue.length})</h3>
          {queue.length === 0 && <p className="muted">対象の記事はありません。</p>}
          {queue.map((a) => (
            <div key={a.id} className="row" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => open(a)}>
              <div style={{ flex: 1 }}><div style={{ fontWeight: 600 }}>{a.title}</div>
                <div className="muted" style={{ fontSize: 11 }}>{a.paid ? '有料 / ' : ''}品質 {a.quality_score ?? '-'}</div></div>
              <span className="status-badge">{a.status}</span>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>承認審査</h3>
          {!sel ? <p className="muted">記事を選択してください。</p> : (
            <div>
              <div style={{ fontWeight: 700 }}>{sel.title} {sel.paid ? <span className="tag" style={{ color: 'var(--warn)' }}>有料</span> : ''}</div>
              {check && (
                <div className="field" style={{ marginTop: 8 }}>
                  <label>自動公開判定</label>
                  <div>{check.eligible ? '✅ 自動公開条件を満たしています' : '⚠️ 社長の承認が必要です'}</div>
                  {check.reasons?.length > 0 && <ul className="muted" style={{ fontSize: 12 }}>{check.reasons.map((r: string, i: number) => <li key={i}>{r}</li>)}</ul>}
                </div>
              )}
              <div className="field">
                <label>本文プレビュー</label>
                <div style={{ maxHeight: 220, overflow: 'auto', background: 'var(--panel-2)', padding: 10, borderRadius: 8, whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.6 }}>{sel.body}</div>
              </div>
              {sel.images?.[0] && <img src={sel.images[0].data_uri} style={{ width: '100%', borderRadius: 8, marginBottom: 10 }} />}
              <div className="field">
                <label>note記事URL (手動投稿後に入力・任意)</label>
                <input value={noteUrl} onChange={(e) => setNoteUrl(e.target.value)} placeholder="https://note.com/.../n/..." />
              </div>
              <div className="row">
                {sel.status === '承認待ち' && <button className="btn" onClick={() => act(() => api.post(`/articles/${sel.id}/approve`), '承認しました(公開準備完了)')}>承認</button>}
                <button className="btn secondary" onClick={() => act(() => api.post(`/articles/${sel.id}/publish`, { noteUrl, force: true }), '公開済みに記録しました')}>公開を記録</button>
                <button className="btn ghost" onClick={() => act(() => api.post(`/articles/${sel.id}/reject`, { reason: '社長判断' }), '却下しました')}>却下</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
