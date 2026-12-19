/**
 * スキルシステム定義 (仕様26)
 * スキルは追加/編集/削除/無効化可能。ここは初期シード。
 */
export interface SkillSeed {
  id: string;
  name: string;
  category: string;
  description: string;
  enabled: boolean;
}

export const SKILLS: SkillSeed[] = [
  { id: 'bing_search', name: 'Bing検索', category: 'リサーチ', description: 'Web/ニュース/トレンドの検索と要約', enabled: true },
  { id: 'note_research', name: 'note市場調査', category: 'リサーチ', description: 'note内の人気記事・ジャンル・競合調査', enabled: true },
  { id: 'trend', name: 'トレンド調査', category: 'リサーチ', description: '世の中のトレンドと需要の把握', enabled: true },
  { id: 'competitor', name: '競合分析', category: 'リサーチ', description: '競合クリエイター/記事の分析と差別化点抽出', enabled: true },
  { id: 'audience_needs', name: '読者ニーズ分析', category: 'リサーチ', description: '読者の悩み・求める情報の分析', enabled: true },
  { id: 'keyword', name: 'キーワード調査', category: 'リサーチ', description: '検索需要・関連キーワードの調査', enabled: true },
  { id: 'planning', name: '記事企画', category: '編集', description: 'テーマ/ターゲット/切り口の企画立案', enabled: true },
  { id: 'writing', name: '記事執筆', category: '制作', description: '自然で読みやすい日本語での執筆', enabled: true },
  { id: 'seo', name: 'SEO', category: '編集', description: '検索意図分析・見出し最適化(誇張誘導禁止)', enabled: true },
  { id: 'title', name: 'タイトル制作', category: '編集', description: '読者価値に基づくタイトル案作成', enabled: true },
  { id: 'image', name: '画像制作', category: 'デザイン', description: 'アイキャッチ/図解/サムネイルの企画・生成', enabled: true },
  { id: 'factcheck', name: 'ファクトチェック', category: '品質', description: '事実・数字・日付・鮮度の確認', enabled: true },
  { id: 'proofread', name: '文章校正', category: '品質', description: '誤字脱字・不自然な日本語の修正', enabled: true },
  { id: 'quality', name: '品質管理', category: '品質', description: '最終品質判定とフロー管理', enabled: true },
  { id: 'copyright', name: '著作権監査', category: '品質', description: '引用元・著作権・note規約の確認', enabled: true },
  { id: 'posting', name: '投稿管理', category: '運用', description: '貼り付け用出力と手動投稿支援・投稿履歴', enabled: true },
  { id: 'analytics', name: 'データ分析', category: '運用', description: '実データの分析と改善点発見', enabled: true },
  { id: 'revenue', name: '収益分析', category: '収益', description: '有料記事/価格/収益の分析(実測と予測を区別)', enabled: true },
  { id: 'marketing', name: 'マーケティング', category: 'マーケ', description: '集客・ブランド・回遊設計', enabled: true },
  { id: 'management', name: '経営管理', category: '経営', description: 'タスク分解・割当・進捗・問題解決', enabled: true },
  { id: 'self_improve', name: '自動改善', category: '技術', description: '失敗分析と改善案作成(実装は承認後)', enabled: true },
  { id: 'meeting', name: '会議管理', category: '経営', description: '会議進行と結論のタスク化', enabled: true },
  { id: 'report', name: 'レポート作成', category: '経営', description: '日次/週次/月次の成果レポート', enabled: true },
  { id: 'reuse', name: 'コンテンツ再利用', category: '編集', description: '1リサーチから独立した複数企画を生成', enabled: true },
  { id: 'brand', name: 'ブランド管理', category: 'マーケ', description: 'ブランド設定の一貫性維持', enabled: true },
  { id: 'automation', name: '自動化', category: '技術', description: 'スケジュール/Agent連携/エラー監視', enabled: true },
];
