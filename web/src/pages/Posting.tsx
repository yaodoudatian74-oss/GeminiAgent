import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function Posting() {
  const [articles, setArticles] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [paste, setPaste] = useState<any>(null);
  const [copied, setCopied] = useState('');

  const load = () => {
    api.get<any[]>('/articles').then(setArticles);
    api.get<any[]>('/articles/history/posts').then(setHistory);
  };
  useEffect(() => { load(); }, []);

  async function getPaste(id: string) {
    setPaste(await api.get(`/articles/${id}/note-paste`));
    setCopied('');
    load();
  }
  function copy(text: string, label: string) {
    navigator.clipboard?.writeText(text).then(() => setCopied(label)).catch(() => setCopied('コピー不可(手動選択してください)'));
  }

  return (
    <div>
      <h2 className="section-title">投稿管理</h2>
      <p className="section-desc">
        noteに公式投稿APIは無いため、貼り付け用テキストを出力します。内蔵ブラウザでnoteを開き、手動で投稿してください。
      </p>

      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h3>記事を選んで貼り付け出力</h3>
          {articles.map((a) => (
            <div key={a.id} className="row" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <div style={{ flex: 1 }}>{a.title} <span className="muted" style={{ fontSize: 11 }}>({a.status})</span></div>
              <button className="btn sm" onClick={() => getPaste(a.id)}>貼り付け出力</button>
            </div>
          ))}
          {paste && (
            <div className="field" style={{ marginTop: 12 }}>
              <label>貼り付け用 (Markdown)</label>
              <textarea readOnly value={paste.markdown} style={{ minHeight: 200, fontFamily: 'monospace' }} />
              <div className="row" style={{ marginTop: 6 }}>
                <button className="btn sm" onClick={() => copy(paste.markdown, 'Markdownをコピーしました')}>Markdownをコピー</button>
                <button className="btn secondary sm" onClick={() => copy(paste.plain, 'プレーンをコピーしました')}>プレーンをコピー</button>
                {copied && <span className="muted">{copied}</span>}
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h3>投稿履歴</h3>
          {history.length === 0 && <p className="muted">まだありません。</p>}
          <table>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td>{h.title ?? '-'}</td>
                  <td className="muted">{h.action}</td>
                  <td className="muted" style={{ fontSize: 11 }}>{h.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
