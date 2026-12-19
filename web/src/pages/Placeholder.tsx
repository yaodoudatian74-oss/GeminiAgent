export default function Placeholder({ title }: { title: string }) {
  return (
    <div>
      <h2 className="section-title">{title}</h2>
      <div className="notice-banner" style={{ background: 'rgba(108,140,255,.1)', borderColor: 'var(--accent)', color: 'var(--accent)' }}>
        この画面は開発ロードマップ上の次フェーズで実装予定です。基盤(DB・社員・API)は構築済みのため、
        この機能もその上に順次接続していきます。
      </div>
      <p className="muted">
        完成済み: ホーム / AI社員一覧・詳細・チャット / タスク管理 / スキル管理 / 通知 / API・会社設定
      </p>
    </div>
  );
}
