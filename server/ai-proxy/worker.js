/* AI MY COACH — Relay for the "Pro + AI" plan (Cloudflare Workers) *Optional
 *
 * Only needed if you offer a plan where people can use AI without registering their own API key.
 *  - Verifies the license code (signed) and passes only "proai" holders through to the Claude API
 *  - Counts usage per license per month in KV and stops at the cap → no unexpected bills on the operator side
 *  - Never stores the request contents (records stay on the user's device)
 *
 * Setup:
 *   wrangler kv namespace create USAGE            → put the id in wrangler.toml
 *   wrangler secret put ANTHROPIC_API_KEY         → the operator's Claude API key
 *   wrangler secret put LICENSE_PUBLIC_KEY_JWK    → same as config.js (a JSON string)
 *   wrangler deploy                               → put the URL in AI_PROXY_URL in config.js
 *   (Set the monthly cap with MONTHLY_LIMIT in wrangler.toml. Also set a monthly spend limit in the Anthropic Console.)
 */
const ALLOWED_MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'];
const MAX_TOKENS_CAP = 16000;

const b64urlToBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

async function verify(code, env) {
  const parts = (code || '').split('.');
  if (parts.length !== 3 || parts[0] !== 'AMC1') return null;
  const key = await crypto.subtle.importKey('jwk', JSON.parse(env.LICENSE_PUBLIC_KEY_JWK), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, b64urlToBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) return null;
  const p = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
  if (p.exp && p.exp * 1000 < Date.now()) return null;
  return p;
}

function cors(env, res) {
  const h = new Headers(res.headers);
  h.set('Access-Control-Allow-Origin', env.ALLOWED_ORIGIN || '*');
  h.set('Access-Control-Allow-Headers', 'content-type, x-api-key, anthropic-version, anthropic-beta, anthropic-dangerous-direct-browser-access, x-stainless-arch, x-stainless-lang, x-stainless-os, x-stainless-package-version, x-stainless-retry-count, x-stainless-runtime, x-stainless-runtime-version, x-stainless-timeout');
  h.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  return new Response(res.body, { status: res.status, headers: h });
}
const err = (env, status, message) => cors(env, new Response(JSON.stringify({ type: 'error', error: { type: 'proxy_error', message } }), { status, headers: { 'content-type': 'application/json' } }));

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return cors(env, new Response(null, { status: 204 }));
    const url = new URL(req.url);
    if (req.method !== 'POST' || !url.pathname.endsWith('/v1/messages')) return err(env, 404, 'not found');

    const lic = await verify(req.headers.get('x-api-key'), env);
    if (!lic || lic.plan !== 'proai') return err(env, 403, 'AI付きプランのライセンスが必要です');

    const month = new Date().toISOString().slice(0, 7);
    const k = `u:${lic.sub}:${month}`;
    const used = Number(await env.USAGE.get(k)) || 0;
    const limit = Number(env.MONTHLY_LIMIT || 40);
    if (used >= limit) return err(env, 429, `今月のAI回数（${limit}回）を使い切りました`);

    const body = await req.json();
    if (!ALLOWED_MODELS.includes(body.model)) body.model = ALLOWED_MODELS[0];
    body.max_tokens = Math.min(Number(body.max_tokens) || 4000, MAX_TOKENS_CAP);
    delete body.stream; // Disable streaming (keeps it simple)

    await env.USAGE.put(k, String(used + 1), { expirationTtl: 60 * 60 * 24 * 40 });
    const headers = { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': req.headers.get('anthropic-version') || '2023-06-01' };
    const beta = req.headers.get('anthropic-beta'); if (beta) headers['anthropic-beta'] = beta;
    const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok && res.status >= 500) await env.USAGE.put(k, String(used), { expirationTtl: 60 * 60 * 24 * 40 }); // Don't count server-side errors
    return cors(env, res);
  },
};
