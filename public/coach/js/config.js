/* AI MY COACH — 運営者が書き換える設定はこのファイルだけ
 *
 * ・データはすべて利用者の端末（IndexedDB）に保存。運営側のサーバー・DBは不要。
 * ・課金は「ライセンスコード（電子署名つき）」を端末内で検証するだけ。決済は Stripe Payment Links /
 *   BASE / Gumroad などの外部サービスに任せ、購入完了メールでコードを渡す（tools/license 参照）。
 * ・AI の利用料は (a) 利用者が自分の Claude API キーを入れる「BYOK」= 利用者が直接支払い、または
 *   (b) 「AI付きプラン」の利用者だけが運営の中継（server/ai-proxy）を回数上限つきで使う、の2通り。
 *   どちらも運営が赤字になる使われ方はしない設計。
 */
export const CONFIG = {
  appName: 'AI MY COACH',
  appVersion: '1.0.0',

  // ライセンス検証用の公開鍵（tools/license/issue-license.mjs init で作成して貼り付ける）
  // null のままだと本番では有料プランを有効化できない（localhost では開発用コード DEV-PRO / DEV-PROAI が使える）
  LICENSE_PUBLIC_KEY_JWK: null,

  // 購入ページ（決済サービスのリンク）。未設定なら購入ボタンは「準備中」表示
  CHECKOUT_URLS: {
    pro_month: '',
    pro_year: '',
    proai_month: '',
  },

  // AI付きプラン用の中継URL（server/ai-proxy をデプロイしたURL）。空なら AI付きプランは BYOK のみで動作
  AI_PROXY_URL: '',

  // Claude モデル（利用者が設定画面で変更可能）
  AI_MODELS: [
    { id: 'claude-opus-5-5', label: 'Claude Opus 5.5（最も詳しい・標準）' },
    { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5（速い・安い）' },
    { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5（最安）' },
  ],
  AI_DEFAULT_MODEL: 'claude-opus-5-5',

  // 外部ライブラリ（CDN・バージョン固定）
  CDN: {
    anthropicSdk: 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.8.0/+esm',
    mediapipe: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
    mediapipeWasm: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
    poseModelLite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    poseModelFull: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
  },

  // 料金プラン（表示と機能制限）。金額は自由に変更してよい
  PLANS: {
    free: {
      name: 'フリー', price: '¥0',
      swingPerMonth: 3,          // 端末内スイング解析の回数/月
      historyLimit: 5,           // 一覧で振り返れる件数（データ自体は消さない）
      fullReport: false,         // 課題を全部・練習処方・期待効果まで見せるか
      planner: false,            // 目標と練習計画
      trends: false,             // 推移グラフ
      roundDeep: false,          // ラウンドの詳細分析（弱点の打数換算など）
      backup: true,              // データの書き出しは無料でも可能（利用者のデータは利用者のもの）
      byok: false,               // 自分のAPIキーでAIコーチ
      cloudAiPerMonth: 0,        // 運営の中継で使えるAI回数/月
    },
    pro: {
      name: 'プロ', price: '¥980/月・¥7,800/年',
      swingPerMonth: Infinity, historyLimit: Infinity, fullReport: true, planner: true, trends: true,
      roundDeep: true, backup: true, byok: true, cloudAiPerMonth: 0,
    },
    proai: {
      name: 'プロ＋AI', price: '¥1,980/月',
      swingPerMonth: Infinity, historyLimit: Infinity, fullReport: true, planner: true, trends: true,
      roundDeep: true, backup: true, byok: true, cloudAiPerMonth: 40,
    },
  },
};
