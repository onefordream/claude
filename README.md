# DAILY GOLF — PRIVATE OFFER

デイリー社グループ（関西）4コースのシークレットプランへ案内する、1ページ完結の限定ページです。
ビルド不要の静的サイト（HTML / CSS / JavaScript のみ）です。

## ディレクトリ構成

```
public/               ← 公開ディレクトリ（このフォルダをそのまま公開）
├── index.html        ページ本体（title / description もここ）
├── css/style.css     デザイン
├── js/courses.js     ★ ゴルフ場の名前・画像・予約URLの設定
├── js/main.js        カード描画
├── images/           ★ コース写真
└── favicon.svg
```

## 予約リンク（アフィリエイトURL）の変更

`public/js/courses.js` の `url` を書き換えるだけです。

```js
{
  name: "デイリー信楽カントリー倶楽部",
  image: "images/daily-shigaraki.jpg",
  url: "https://..."   // ← ここ
},
```

- `https://` で始まらない値（初期値の `AFFILIATE_URL_...`）は未設定とみなし、クリックしても遷移しません。
- リンクには `rel="sponsored noopener noreferrer"` が自動で付きます。
- 新しいタブで開きたい場合は `GOLF_OPEN_IN_NEW_TAB = true` に変更（Instagram 内ブラウザでは `false` 推奨）。

## 写真の差し替え

`public/images/` 内の同名ファイルを上書きするだけで反映されます。

| ゴルフ場 | ファイル |
| --- | --- |
| デイリー信楽カントリー倶楽部 | `daily-shigaraki.webp` |
| 名阪ロイヤルゴルフクラブ | `meihan-royal.jpg` |
| 京阪カントリー倶楽部 | `keihan-country.jpg` |
| 吉川ロイヤルゴルフクラブ | `yokawa-royal.webp` |

- 推奨：横長 2:1（例 1600×800px）、JPG または WebP、200KB 前後に圧縮。
- 被写体はやや中央下寄り（画像下部には文字が重なり、暗めのグラデーションがかかります）。
- 別のファイル名にする場合は `courses.js` の `image` を変更してください。

## ローカル確認

```sh
npx serve public
```

## 公開

### GitHub Pages（設定済み）

`main` ブランチに push すると `.github/workflows/pages.yml` が `public/` を自動で公開します。
初回のみ GitHub の Settings → Pages → Build and deployment → Source を **GitHub Actions** にしてください。

公開URL：https://onefordream.github.io/claude/

### その他のホスティング

`public/` を公開ディレクトリとして、任意の静的ホスティングに配置してください。

- Netlify：Publish directory を `public`
- Vercel：Output Directory を `public`（ビルドコマンドなし）
- Cloudflare Pages：Build output directory を `public`

---

# SWING CAM（ゴルフ用モーションカメラ）

`public/swing/` — スマホだけで動くスイング解析カメラ。公開URL：https://onefordream.github.io/claude/swing/

- インパクト音 / 動き でショットを自動検知し、直前のスイングを即リプレイ
- コマ送り・スロー（1/2・1/4・1/8）・ループ・線（傾き表示）・角度・円・手書き
- 2台接続（後方＋正面）→ PC/タブレット/TV の「モニター」に2画面同期表示（PeerJS / WebRTC で端末間直接送信）
- アプリのインストール不要（Chrome / iOS Safari 14.5+）。カメラ利用のため https で開く必要があります

---

# AI MY COACH（ゴルフ版）

`public/coach/` — スイング動画とスコアから課題を見つけ、目標までの練習を組み立てる伴走型AIコーチ。公開URL：https://onefordream.github.io/claude/coach/

- スイング解析（端末内で骨格推定）：テンポ・前傾キープ・軸ブレ・スウェー・捻転差・体重移動・軌道・スピードの乗せ方・推定ヘッドスピード ＋ 球筋入力でフェース・打ち出し判定
- 課題（最大3つ）ごとに「原因 → 何をどう変える → どんなショットになり何が見込めるか → 何週間・週何回 → ドリル」
- ラウンド分析：FWキープ・パーオン・パット・リカバリー・バンカーセーブ・OB、原因別に失った打数を推定、スコアカード写真の読み取り（AI）
- 目標と練習計画、記録ノート（全記録の時系列）、AIコーチ（Claude）への相談
- データは端末内（IndexedDB）だけに保存。サーバー・DB不要。課金はライセンスコード（電子署名）を端末内で検証

| ファイル | 内容 |
| --- | --- |
| `public/coach/js/config.js` | ★ 料金プラン・購入リンク・公開鍵・AI中継URL |
| `public/coach/js/core/` | 全業種共通（保存・課金・AI接続・UI） |
| `public/coach/js/verticals/golf/` | ゴルフ専用（解析・課題・ドリル・ラウンド統計・画面） |
| `tools/license/issue-license.mjs` | ライセンスコードの発行（運営者の手元で実行） |
| `server/ai-proxy/` | 「プロ＋AI」プラン用の中継（任意・Cloudflare Workers） |
| `docs/AI-MY-COACH.md` | 設計書（機能・コストのかからない仕組み・販売手順・他業種展開） |
