#!/usr/bin/env node
/* AI MY COACH license code issuing tool (run only on the operator's own PC)
 *
 *  1) Create the key pair the first time:  node tools/license/issue-license.mjs init
 *       → writes private-key.jwk.json (never upload it anywhere; keep a backup) and prints the public key
 *       → paste the public key into LICENSE_PUBLIC_KEY_JWK in public/coach/js/config.js
 *  2) Issue a code after a purchase:  node tools/license/issue-license.mjs issue --plan pro --days 31 --id order_123
 *       plan: pro | proai     days: validity period (month 31 / year 366 / omit for no expiry)
 *       → send the printed AMC1.xxx code to the purchaser by email
 *
 * Can be automated with a payment service's (Stripe, etc.) "post-purchase webhook". In that case keep the private key only in the secret storage of the automation platform
 * (Cloudflare Workers Secrets, etc.).
 */
import { webcrypto as crypto } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const KEY_FILE = process.env.AMC_PRIVATE_KEY_FILE || join(here, 'private-key.jwk.json');
const b64url = (buf) => Buffer.from(buf).toString('base64url');
const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : d; };

async function init() {
  if (existsSync(KEY_FILE)) { console.error(`Already exists: ${KEY_FILE}（新しく作ると発行済みのコードが全部無効になります）`); process.exit(1); }
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const priv = await crypto.subtle.exportKey('jwk', kp.privateKey);
  const pub = await crypto.subtle.exportKey('jwk', kp.publicKey);
  writeFileSync(KEY_FILE, JSON.stringify(priv, null, 2), { mode: 0o600 });
  const { kty, crv, x, y } = pub;
  console.log(`Private key: ${KEY_FILE}\n\nPaste the following into LICENSE_PUBLIC_KEY_JWK in public/coach/js/config.js:\n`);
  console.log(JSON.stringify({ kty, crv, x, y }));
}

async function issue() {
  const plan = arg('plan', 'pro');
  if (!['pro', 'proai'].includes(plan)) throw new Error('--plan must be pro or proai');
  const days = arg('days');
  const now = Math.floor(Date.now() / 1000);
  const payload = { sub: arg('id', `lic_${now.toString(36)}`), plan, iat: now, ...(days ? { exp: now + Number(days) * 86400 } : {}) };
  const jwk = JSON.parse(readFileSync(KEY_FILE, 'utf8'));
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = `AMC1.${b64url(JSON.stringify(payload))}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(head));
  console.log(`${head}.${b64url(sig)}`);
  console.error(`\nplan=${plan} id=${payload.sub} expires=${payload.exp ? new Date(payload.exp * 1000).toISOString().slice(0, 10) : 'none'}`);
}

const cmd = process.argv[2];
if (cmd === 'init') await init();
else if (cmd === 'issue') await issue();
else console.log('usage: node issue-license.mjs init | issue --plan pro|proai [--days 31] [--id ORDER_ID]');
