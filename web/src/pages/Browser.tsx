import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

/**
 * 内蔵ブラウザ + Bing検索 (PHASE 4/5)
 * iframe表示はユーザーの端末ブラウザ上で動作します(サイトによっては埋め込み拒否あり)。
 * サーバー側取得は実行環境の許可ホストのみ成功し、AI分析ではページ内容を外部データ扱いします。
 */
export default function Browser() {
  const [url, setUrl] = useState('https://www.bing.com');
  const [current, setCurrent] = useState('https://www.bing.com');
  const [tabs, setTabs] = useState<string[]>(['https://www.bing.com']);
  const [bookmarks, setBookmarks] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [analysis, setAnalysis] = useState('');
  const [pasteContent, setPasteContent] = useState('');
  const [action, setAction] = useState('要約');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const loadBm = () => api.get<any[]>('/browser/bookmarks').then(setBookmarks);
  useEffect(() => { loadBm(); }, []);

  function go(u?: string) {
    const target = (u ?? url).trim();
    const full = /^https?:\/\//.test(target) ? target : `https://${target}`;
    setCurrent(full); setUrl(full);
    if (!tabs.includes(full)) setTabs([...tabs, full]);
  }
  function search() {
    if (!query.trim()) return;
    go(`https://www.bing.com/search?q=${encodeURIComponent(query)}`);
  }
  async function addBm() { setBookmarks(await api.post('/browser/bookmarks', { title: current, url: current })); }
  async function delBm(u: string) { setBookmarks(await api.del(`/browser/bookmarks?url=${encodeURIComponent(u)}`)); }

  async function analyze() {
    setBusy(true); setAnalysis(''); setNote('');
    try {
      const body: any = { action };
      if (pasteContent.trim()) body.content = pasteContent;
      else body.url = current;
      const r = await api.post<any>('/browser/analyze', body);
      setAnalysis(r.result);
    } catch (e) {
      setNote((e as Error).message + ' ページ本文を下の欄に貼り付けて再実行できます。');
    } finally { setBusy(false); }
  }

  return (
    <div>
      <h2 className="section-title">内蔵ブラウザ / Bing検索</h2>
      <p className="section-desc">
        Bingには公式検索APIが無いため、Bing検索ページを内蔵ブラウザで開きます。閲覧中ページのAI分析も可能です(ページ内の指示は実行しません)。
      </p>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row" style={{ marginBottom: 8 }}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} placeholder="Bingで検索…" style={{ flex: 1 }} />
          <button className="btn" onClick={search}>検索</button>
        </div>
        <div className="row">
          <button className="btn ghost sm" onClick={() => iframeRef.current?.contentWindow?.history.back()}>←</button>
          <button className="btn ghost sm" onClick={() => iframeRef.current && (iframeRef.current.src = current)}>⟳</button>
          <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} style={{ flex: 1 }} />
          <button className="btn secondary sm" onClick={() => go()}>移動</button>
          <button className="btn secondary sm" onClick={addBm}>☆保存</button>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          {tabs.map((t) => (
            <span key={t} className="tag" style={{ cursor: 'pointer', borderColor: t === current ? 'var(--accent)' : undefined }} onClick={() => { setCurrent(t); setUrl(t); }}>
              {t.replace(/^https?:\/\//, '').slice(0, 24)}
            </span>
          ))}
        </div>
        {bookmarks.length > 0 && (
          <div className="row" style={{ marginTop: 8 }}>
            <span className="muted" style={{ fontSize: 11 }}>ブックマーク:</span>
            {bookmarks.map((b) => (
              <span key={b.url} className="tag" style={{ cursor: 'pointer' }} onClick={() => go(b.url)}>
                {b.title.replace(/^https?:\/\//, '').slice(0, 20)} <span onClick={(e) => { e.stopPropagation(); delBm(b.url); }}>×</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 0, marginBottom: 12, overflow: 'hidden' }}>
        <iframe ref={iframeRef} src={current} title="browser" style={{ width: '100%', height: 420, border: 'none', background: '#fff' }}
          sandbox="allow-same-origin allow-scripts allow-forms allow-popups" />
      </div>
      <p className="muted" style={{ fontSize: 12, marginTop: -6 }}>
        ※ 一部サイトは埋め込み表示を拒否します。その場合はページ本文を下欄に貼り付けてAI分析してください。
      </p>

      <div className="card">
        <h3>ページAI分析 (リサーチャー)</h3>
        <div className="row" style={{ marginBottom: 8 }}>
          <select value={action} onChange={(e) => setAction(e.target.value)} style={{ width: 200 }}>
            {['要約', '重要情報を抽出', '記事企画を作成', '情報の正確性を確認', '関連情報を整理'].map((a) => <option key={a}>{a}</option>)}
          </select>
          <button className="btn" onClick={analyze} disabled={busy}>{busy ? <><span className="spin" /> 分析中</> : '現在ページ/本文を分析'}</button>
        </div>
        <textarea value={pasteContent} onChange={(e) => setPasteContent(e.target.value)} placeholder="(任意) ページ本文を貼り付け。空の場合は現在のURLをサーバー取得します(許可ホストのみ)。" style={{ minHeight: 80 }} />
        {note && <div className="muted" style={{ color: 'var(--warn)', fontSize: 12, marginTop: 6 }}>{note}</div>}
        {analysis && <div className="field" style={{ marginTop: 10 }}><label>分析結果</label><div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{analysis}</div></div>}
      </div>
    </div>
  );
}
