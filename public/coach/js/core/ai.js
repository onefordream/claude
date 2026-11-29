/* AI コーチ接続
 *  local : 端末内のルールベース・コーチ（常に無料・オフライン）。業種モジュール側で実装
 *  byok  : 利用者自身の Claude API キーで直接呼び出す（料金は利用者→Anthropic に直接。運営コスト0）
 *  cloud : AI付きプランの利用者だけ、運営の中継（server/ai-proxy）経由。ライセンスコードで認証し、
 *          中継側で月の回数上限を管理するので運営が想定外の請求を受けることはない
 */
import { CONFIG } from '../config.js';
import { db } from './db.js';
import { plan } from './plan.js';

let sdkP = null;
const loadSdk = () => (sdkP ||= import(CONFIG.CDN.anthropicSdk).then((m) => m.default || m.Anthropic));

export const ai = {
  async settings() {
    const s = await db.kvGet('aiSettings', {});
    return { provider: 'auto', model: CONFIG.AI_DEFAULT_MODEL, ...s };
  },
  async saveSettings(s) { await db.kvSet('aiSettings', s); },
  async getKey() { return db.kvGet('aiKey', ''); },
  async setKey(k) { await db.kvSet('aiKey', (k || '').trim()); },

  /** 実際に使える接続先を決める。使えなければ理由つきで null */
  async route() {
    const s = await this.settings();
    const key = await this.getKey();
    if (!plan.can('byok')) return { error: 'AIコーチはプラン「プロ」以上で使えます', paywall: true };
    const hasCloud = plan.info.cloudAiPerMonth > 0 && CONFIG.AI_PROXY_URL && plan.license?.code;
    const cloudLeft = hasCloud && (await plan.remaining('cloudAi')) > 0;
    const byok = key ? { kind: 'byok', key, model: s.model } : null;
    const cloud = { kind: 'cloud', model: s.model };
    if (s.provider === 'byok') return byok || { error: '設定 → AIコーチ で Claude API キーを登録してください', settings: true };
    if (cloudLeft) return cloud;
    if (byok) return byok;
    if (hasCloud) return { error: '今月のAI回数を使い切りました（自分のAPIキーを登録すると引き続き使えます）', settings: true };
    return { error: '設定 → AIコーチ で Claude API キーを登録してください', settings: true };
  },

  async client(route) {
    const Anthropic = await loadSdk();
    if (route.kind === 'cloud') {
      return new Anthropic({ apiKey: plan.license.code, baseURL: CONFIG.AI_PROXY_URL, dangerouslyAllowBrowser: true, maxRetries: 1 });
    }
    // 利用者自身のキー。端末内（IndexedDB）にだけ保存し、Anthropic 以外には送らない
    return new Anthropic({ apiKey: route.key, dangerouslyAllowBrowser: true, maxRetries: 1 });
  },

  /**
   * 構造化JSONで答えてもらう
   * @param {{system:string, content:Array, schema:object, maxTokens?:number}} p
   */
  async askJSON({ system, content, schema, maxTokens = 16000 }) {
    const route = await this.route();
    if (route.error) { const e = new Error(route.error); Object.assign(e, route); throw e; }
    const client = await this.client(route);
    let res;
    try {
      res = await client.beta.messages.create({
        model: route.model,
        max_tokens: maxTokens,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        thinking: { type: 'adaptive' },
        output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
        system,
        messages: [{ role: 'user', content }],
      });
    } catch (err) {
      throw new Error(explainError(err));
    }
    if (route.kind === 'cloud') await plan.count('cloudAi');
    if (res.stop_reason === 'refusal') throw new Error('AIがこの依頼に回答できませんでした。内容を変えて再度お試しください');
    if (res.stop_reason === 'max_tokens') throw new Error('回答が長すぎて途中で切れました。もう一度お試しください');
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    try { return JSON.parse(text); } catch { throw new Error('AIの回答を読み取れませんでした'); }
  },
};

function explainError(err) {
  const st = err?.status;
  if (st === 401) return 'APIキーが正しくありません（設定 → AIコーチ）';
  if (st === 402 || st === 403) return 'AIの利用権限がありません（プラン・APIキーの残高を確認してください）';
  if (st === 429) return 'AIが混み合っているか、利用上限に達しました。少し待ってから再度お試しください';
  if (st >= 500) return 'AIサーバーで一時的なエラーが発生しました';
  if (!navigator.onLine) return 'オフラインです。AIコーチの利用にはインターネット接続が必要です';
  return `AIの呼び出しに失敗しました（${err?.message || err}）`;
}

/** 画像ファイル → Claude に渡せる base64（長辺 maxPx に縮小して通信量とコストを抑える） */
export async function imageBlock(fileOrCanvas, maxPx = 1280) {
  let bmp;
  if (fileOrCanvas instanceof HTMLCanvasElement) bmp = fileOrCanvas;
  else bmp = await createImageBitmap(fileOrCanvas);
  const r = Math.min(1, maxPx / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const data = c.toDataURL('image/jpeg', 0.82).split(',')[1];
  return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } };
}
export function dataUrlBlock(dataUrl) {
  const [head, data] = dataUrl.split(',');
  const media_type = head.match(/data:(.*?);/)?.[1] || 'image/jpeg';
  return { type: 'image', source: { type: 'base64', media_type, data } };
}
