import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function Research() {
  const [list, setList] = useState<any[]>([]);
  const [theme, setTheme] = useState('');
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<any>(null);
  const [err, setErr] = useState('');

  const load = () => api.get<any[]>('/research').then(setList);
  useEffect(() => { load(); }, []);

  async function run() {
    if (!theme.trim()) return;
    setBusy(true); setErr('');
    try { await api.post('/research', { theme }); setTheme(''); await load(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function open(id: string) {
    setSel(await api.get(`/research/${id}`));
  }
  async function makePlans(id: string) {
    setBusy(true); setErr('');
    try { await api.post(`/research/${id}/plan`, { count: 3 }); await open(id); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div>
      <h2 className="section-title">リサーチ管理</h2>
      <p className="section-desc">
        リサーチャー(調美咲)がテーマを調査します。※現在はGeminiの一般知識に基づく分析です(ライブWeb検索はPHASE 4/6で接続予定)。事実・推測・仮説を区別します。
      </p>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row">
          <input value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="調査テーマ (例: 新NISAの始め方 初心者向け)" style={{ flex: 1 }} />
          <button className="btn" onClick={run} disabled={busy}>{busy ? <><span className="spin" /> 調査中</> : 'リサーチ実行'}</button>
        </div>
        {err && <div className="muted" style={{ color: 'var(--error)', marginTop: 8 }}>{err}</div>}
      </div>

      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h3>リサーチ一覧</h3>
          {list.length === 0 && <p className="muted">まだありません。</p>}
          {list.map((r) => (
            <div key={r.id} className="row" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => open(r.id)}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{r.theme}</div>
                <div className="muted" style={{ fontSize: 11 }}>{r.created_at}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>詳細</h3>
          {!sel ? <p className="muted">左から選択してください。</p> : (
            <div>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>{sel.theme}</div>
              <Block label="要約" text={sel.summary} />
              <FindingList title="事実" items={sel.findings?.facts} color="var(--ok)" />
              <FindingList title="推測" items={sel.findings?.assumptions} color="var(--warn)" />
              <FindingList title="仮説(要検証)" items={sel.findings?.hypotheses} color="var(--accent)" />
              <Block label="読者ニーズ" text={sel.audience_needs} />
              <Block label="競合/差別化" text={sel.competitor} />
              <Block label="記事への活用" text={sel.usage} />
              {sel.sources?.length > 0 && (
                <div className="field">
                  <label>情報源</label>
                  {sel.sources.map((s: any) => (
                    <div key={s.id} className="muted" style={{ fontSize: 12 }}>
                      ・{s.title || '(無題)'} <span className="tag">{s.reliability}</span> {s.url && <a href={s.url} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>{s.url}</a>}
                    </div>
                  ))}
                </div>
              )}
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn" onClick={() => makePlans(sel.id)} disabled={busy}>この調査から記事企画を生成</button>
              </div>
              {sel.plans?.length > 0 && (
                <div className="field" style={{ marginTop: 12 }}>
                  <label>生成済み企画</label>
                  {sel.plans.map((p: any) => <div key={p.id} className="tag">{p.title}</div>)}
                  <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>→「記事企画」画面で承認・執筆できます。</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Block({ label, text }: { label: string; text?: string }) {
  if (!text) return null;
  return <div className="field"><label>{label}</label><div style={{ lineHeight: 1.6 }}>{text}</div></div>;
}
function FindingList({ title, items, color }: { title: string; items?: string[]; color: string }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="field">
      <label style={{ color }}>{title}</label>
      <ul style={{ margin: 0, paddingLeft: 18 }}>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  );
}
