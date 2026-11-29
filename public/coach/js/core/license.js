/* ライセンスコードの検証（端末内・オフライン）
 *  コード形式: AMC1.<payload(base64url JSON)>.<署名(base64url, ECDSA P-256 / SHA-256)>
 *  payload: { sub: 購入ID, plan: 'pro'|'proai', exp: 有効期限(UNIX秒), iat }
 *  発行は運営の手元で tools/license/issue-license.mjs を使う（秘密鍵はサーバーにもリポジトリにも置かない）。
 */
import { CONFIG } from '../config.js';

const b64urlToBytes = (s) => {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};
const isLocal = () => ['localhost', '127.0.0.1', ''].includes(location.hostname);

export async function verifyLicense(code) {
  code = (code || '').trim();
  if (!code) throw new Error('コードを入力してください');

  if (/^DEV-(PRO|PROAI)$/.test(code)) {
    if (CONFIG.LICENSE_PUBLIC_KEY_JWK || !isLocal()) throw new Error('開発用コードはこの環境では使えません');
    const plan = code === 'DEV-PROAI' ? 'proai' : 'pro';
    return { sub: 'dev', plan, exp: Math.floor(Date.now() / 1000) + 86400 * 30, dev: true };
  }
  if (!CONFIG.LICENSE_PUBLIC_KEY_JWK) throw new Error('ライセンス機能が未設定です（運営者向け: config.js に公開鍵を設定）');

  const parts = code.split('.');
  if (parts.length !== 3 || parts[0] !== 'AMC1') throw new Error('コードの形式が正しくありません');
  const key = await crypto.subtle.importKey('jwk', CONFIG.LICENSE_PUBLIC_KEY_JWK, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' }, key,
    b64urlToBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!ok) throw new Error('コードが無効です');
  const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
  if (!CONFIG.PLANS[payload.plan] || payload.plan === 'free') throw new Error('不明なプランです');
  if (payload.exp && payload.exp * 1000 < Date.now()) throw new Error('有効期限が切れています。更新コードを入力してください');
  return payload;
}
