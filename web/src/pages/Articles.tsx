import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';

export default function Articles() {
  const [list, setList] = useState<any[]>([]);
  const [sel, setSel] = useState<any>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [params] = useSearchParams();

  const load = () => api.get<any[]>('/articles').then(setList);
  useEffect(() => { load(); }, []);
  useEffect(() => { const id = params.get('open'); if (id) open(id); }, [params]);

  async function open(id: string) { setSel(await api.get(`/articles/${id}`)); }

  async function act(fn: () => Promise<any>, key: string, okMsg?: string) {
    setBusy(key); setMsg('');
    try { await fn(); if (sel) await open(sel.id); await load(); if (okMsg) setMsg(okMsg); }
    catch (e) { setMsg((e as Error).message); } finally { setBusy(''); }
  }

  const qa = sel?.qa_result;
  const statusColor: Record<string, string> = {
    公開済み: 'status-稼働中', 公開準備完了: 'status-稼働中', 却下: 'status-停止', 修正中: 'status-停止',
  };

  return (
    <div>
      <h2 className="section-title">記事制作室 / 記事一覧</h2>
      <p className="section-desc">執筆済み記事の確認・編集・品質検査(自動修正)・画像生成・公開承認申請。</p>
      {msg && <div className="notice-banner">{msg}</div>}

      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h3>一覧 ({list.length})</h3>
          {list.length === 0 && <p className="muted">記事はまだありません。企画画面から執筆してください。</p>}
          {list.map((a) => (
            <div key={a.id} className="row" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => open(a.id)}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{a.title}</div>
                <div className="muted" style={{ fontSize: 11 }}>
                  {a.paid ? '有料 / ' : ''}更新 {a.updated_at} {a.quality_score != null && `/ 品質${a.quality_score}`}
                </div>
              </div>
              <span className={'status-badge ' + (statusColor[a.status] || '')}>{a.status}</span>
            </div>
          ))}
        </div>

        <div className="card">
          {!sel ? <p className="muted">記事を選択してください。</p> : (
            <div>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <h3 style={{ margin: 0 }}>{sel.title}</h3>
                <span className={'status-badge ' + (statusColor[sel.status] || '')}>{sel.status}</span>
              </div>

              <div className="row" style={{ margin: '10px 0', gap: 6 }}>
                <button className="btn sm" disabled={!!busy} onClick={() => act(() => api.post(`/articles/${sel.id}/qa`, { autofix: true }), 'qa', '品質検査(自動修正)を実行しました')}>
                  {busy === 'qa' ? <><span className="spin" /> 検査中</> : '品質検査+自動修正'}
                </button>
                <button className="btn secondary sm" disabled={!!busy} onClick={() => act(() => api.post(`/articles/${sel.id}/image`, { kind: 'アイキャッチ' }), 'img', 'アイキャッチを生成しました')}>
                  {busy === 'img' ? <><span className="spin" /> 生成中</> : 'アイキャッチ生成'}
                </button>
                <button className="btn secondary sm" disabled={!!busy} onClick={() => act(() => api.post(`/articles/${sel.id}/request-approval`), 'req', '承認待ちにしました')}>公開承認へ</button>
              </div>

              {qa && (
                <div className="field">
                  <label>品質検査結果: {qa.passed ? '✅合格' : '❌不合格'} (スコア {qa.score})</label>
                  {qa.issues?.length > 0 && <div className="muted" style={{ fontSize: 12, color: 'var(--warn)' }}>問題: {qa.issues.join(' / ')}</div>}
                  <details style={{ marginTop: 4 }}>
                    <summary className="muted" style={{ cursor: 'pointer', fontSize: 12 }}>検査項目を表示</summary>
                    {qa.items?.map((it: any, i: number) => (
                      <div key={i} style={{ fontSize: 12 }}>{it.pass ? '✅' : '⚠️'} {it.name} {it.comment && <span className="muted">— {it.comment}</span>}</div>
                    ))}
                  </details>
                </div>
              )}

              {sel.images?.length > 0 && (
                <div className="field">
                  <label>画像 (SVGコード生成)</label>
                  <div className="row">
                    {sel.images.map((im: any) => <img key={im.id} src={im.data_uri} alt={im.kind} style={{ width: 200, borderRadius: 8, border: '1px solid var(--border)' }} />)}
                  </div>
                </div>
              )}

              <div className="field">
                <label>本文 (編集可能・保存でバージョン記録)</label>
                <textarea value={sel.body} onChange={(e) => setSel({ ...sel, body: e.target.value })} style={{ minHeight: 280, fontFamily: 'monospace' }} />
              </div>
              <div className="row">
                <button className="btn" disabled={!!busy} onClick={() => act(() => api.patch(`/articles/${sel.id}`, { body: sel.body, title: sel.title, note: '手動編集' }), 'save', '保存しました')}>保存</button>
                <span className="muted" style={{ fontSize: 12 }}>バージョン {sel.versions?.length ?? 0}件</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
