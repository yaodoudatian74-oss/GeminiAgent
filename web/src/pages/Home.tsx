import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Dashboard } from '../lib/api';

function Stat({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

export default function Home() {
  const [d, setD] = useState<Dashboard | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    api.get<Dashboard>('/company/dashboard').then(setD).catch((e) => setErr(e.message));
  }, []);

  if (err) return <div className="empty">読み込みエラー: {err}</div>;
  if (!d) return <div className="empty"><span className="spin" /> 読み込み中…</div>;

  return (
    <div>
      <h2 className="section-title">会社ダッシュボード</h2>
      <p className="section-desc">
        {d.companyName} / 運用note: {d.noteAccount}
      </p>

      {!d.apiConfigured && (
        <div className="notice-banner">
          Gemini APIキーが未設定です。AI社員を実際に稼働させるには
          <Link to="/settings" style={{ textDecoration: 'underline', marginLeft: 4 }}>API設定</Link>
          からキーを登録してください。
        </div>
      )}

      <div className="grid cols-4" style={{ marginBottom: 14 }}>
        <Stat label="在籍社員" value={d.employees.total} sub={`稼働中 ${d.employees.working} / 待機 ${d.employees.waiting} / 停止 ${d.employees.stopped}`} />
        <Stat label="実行中タスク" value={d.tasks.running} sub={`待機 ${d.tasks.waiting} / 承認待ち ${d.tasks.approval}`} />
        <Stat label="完成記事" value={d.articles.published} sub={`公開準備 ${d.articles.ready} / 承認待ち ${d.articles.approval}`} />
        <Stat label="検査待ち記事" value={d.articles.inspecting} sub={`下書き ${d.articles.draft}`} />
      </div>
      <div className="grid cols-4" style={{ marginBottom: 20 }}>
        <Stat label="リサーチ資料" value={d.research} />
        <Stat label="完了タスク" value={d.tasks.done} sub={`失敗 ${d.tasks.failed}`} />
        <Stat label="未読通知" value={d.notificationsUnread} />
        <Stat label="稼働設定" value={`${d.activeHeadcount} / 10 人`} />
      </div>

      <div className="grid cols-2">
        <div className="card">
          <h3>最新リサーチ</h3>
          {d.latestResearch.length === 0 ? (
            <p className="muted">まだリサーチはありません。</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {d.latestResearch.map((r) => (
                <li key={r.id}>{r.theme} <span className="muted">({r.created_at})</span></li>
              ))}
            </ul>
          )}
        </div>
        <div className="card">
          <h3>API使用状況</h3>
          {d.apiUsage.length === 0 ? (
            <p className="muted">まだAPI呼び出しはありません。</p>
          ) : (
            <table>
              <thead><tr><th>提供元</th><th>呼出</th><th>入力字</th><th>出力字</th><th>失敗</th></tr></thead>
              <tbody>
                {d.apiUsage.map((u) => (
                  <tr key={u.provider}>
                    <td>{u.provider}</td><td>{u.calls}</td>
                    <td>{u.in_chars ?? 0}</td><td>{u.out_chars ?? 0}</td>
                    <td>{u.errors ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
