# NOTE AI COMPANY ULTIMATE

1〜10人規模のAI社員が協力して、1つの note アカウントを専門的に運用する「自律型AI会社」アプリです。
社長（ユーザー）が指示を出し、各部門の専門AI社員がリサーチ・企画・執筆・画像・品質検査・公開準備・分析までを担当します。

> **正直な方針:** 本プロジェクトは仕様が大規模なため、**実際に動く基盤から1フェーズずつ**積み上げます。
> モックで誤魔化さず、未完成の機能は「開発中」と明示します。開発状況は [`DEVELOPMENT_STATUS.md`](./DEVELOPMENT_STATUS.md) を参照。

## 技術構成
- **サーバー:** Node.js + Express + TypeScript + SQLite (better-sqlite3)
- **フロント:** React + Vite + TypeScript + React Router
- **AI:** Gemini API（`generativelanguage.googleapis.com`）。APIキーはサーバー側のDBに保管し、クライアントに埋め込みません。

## セットアップ
```bash
# 依存関係のインストール（ルートで workspaces 一括）
npm install --workspaces

# 開発起動（サーバー:8787 / フロント:5173、/api はプロキシ）
npm run dev

# 本番ビルド & 起動（サーバーがビルド済みフロントも配信）
npm run build
npm start   # http://localhost:8787
```

起動後、ブラウザで **API設定** 画面を開き、[Google AI Studio](https://aistudio.google.com/apikey) で取得した
Gemini APIキーを登録 → 「接続テスト」で疎通を確認してください。キー登録後、AI社員とのチャットが実際に動作します。

## 外部サービスに関する正直な注意
- **Gemini API** … メインAI。利用には社長のAPIキーが必要（従量課金/無料枠はGoogleの提供条件に従います）。
- **Bing検索** … Microsoftは従来のBing Search APIを2025年に提供終了しました。本アプリでは利用可能な検索手段を調査した上で接続し、
  使えない場合は内蔵ブラウザでのBing検索ページ利用に切り替えます（偽の「API接続済み」表示はしません）。※検索機能は開発中。
- **note投稿** … note に公式の投稿APIは存在しません。規約違反の自動操作は行わず、
  貼り付け用の記事出力＋内蔵ブラウザでの手動投稿支援として実装します。※投稿機能は開発中。
- **画像生成** … 利用可能なAPI/モデルを調査して接続予定。生成できない場合は画像指示書＋代替案を提示し、
  生成済みと偽りません。※画像機能は開発中。

## ディレクトリ
```
server/   APIサーバー（DB・AI社員エージェント・各種ルート）
  src/data/employees.ts  AI社員の組織定義（部門A〜J・各1名の専門社員）
  src/data/skills.ts     スキル初期定義
  src/db.ts              SQLiteスキーマ・シード
  src/services/gemini.ts Gemini API連携
  src/services/agent.ts  社員ペルソナ組み立て + 発話生成
web/      Reactフロント（会社管理ダッシュボード・日本語UI）
```
