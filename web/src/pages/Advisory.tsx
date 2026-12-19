import { useState } from 'react';
import { api } from '../lib/api';

function AdvicePanel({ title, desc, endpoint, placeholder }: {
  title: string; desc: string; endpoint: string; placeholder: string;
}) {
  const [q, setQ] = useState('');
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function ask() {
    if (!q.trim()) return;
    setBusy(true); setErr(''); setOut('');
    try { const r = await api.post<any>(endpoint, { question: q }); setOut(r.advice); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div>
      <h2 className="section-title">{title}</h2>
      <p className="section-desc">{desc}</p>
      <div className="card">
        <div className="field">
          <label>相談内容</label>
          <textarea value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} />
        </div>
        <button className="btn" onClick={ask} disabled={busy}>{busy ? <><span className="spin" /> 回答生成中</> : '相談する'}</button>
        {err && <div className="muted" style={{ color: 'var(--error)', marginTop: 8 }}>{err}</div>}
        {out && <div className="field" style={{ marginTop: 14 }}><label>回答</label><div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{out}</div></div>}
      </div>
    </div>
  );
}

export function Marketing() {
  return <AdvicePanel title="マーケティング" endpoint="/analytics/marketing"
    desc="マーケティング責任者(客里奈)に集客・ブランド・回遊設計を相談。実測と予測を分けて提案します。"
    placeholder="例: フォロワーを増やすための記事シリーズ戦略を提案して" />;
}
export function Revenue() {
  return <AdvicePanel title="収益管理" endpoint="/analytics/revenue"
    desc="収益戦略担当(益大輔)に有料記事・価格・メンバーシップを相談。有料公開や価格変更は社長承認が必須です。"
    placeholder="例: 初めての有料記事の価格設定と無料記事からの導線を提案して" />;
}
