/* AI MY COACH — App shell (shared across all industries)
 *  Home / Record notes / Consult the coach / Settings / Plans & billing
 */
import { CONFIG } from './config.js';
import { db } from './core/db.js';
import { plan } from './core/plan.js';
import { ai } from './core/ai.js';
import * as ui from './core/ui.js';
import { VERTICALS, DEFAULT_VERTICAL } from './verticals/registry.js';
import { CONSULT_SCHEMA, consultPrompt } from './verticals/golf/prompts.js';

const { $, $$, esc, toast, modal, confirmBox, fmtDate } = ui;

const ctx = {
  db, plan, ai, ui, CONFIG,
  vertical: null, profile: {}, settings: {},
  async getGoal() { return db.kvGet(ctx.vertical.goalKey); },
  async roundSummary() { return ctx.vertical.roundSummary?.(ctx); },
  async swingSummary() { return ctx.vertical.swingSummary?.(ctx); },
  saveSettings() { return db.kvSet('settings', ctx.settings); },
  refresh: () => route(),
  paywall: (feature) => showPaywall(feature),
};

/* ============================== Router ============================== */
let cleanup = null;
const SHELL_ROUTES = {
  'home': () => homeView(),
  'note': () => noteView(),
  'consult': () => consultView(),
  'settings': () => settingsView(),
};

function match(path) {
  const all = { ...SHELL_ROUTES, ...ctx.vertical.routes };
  if (all[path]) return () => all[path](ctx);
  for (const [pat, fn] of Object.entries(all)) {
    if (!pat.includes(':')) continue;
    const re = new RegExp(`^${pat.replace(/:[^/]+/g, '([^/]+)')}$`);
    const m = path.match(re);
    if (m) return () => fn(ctx, ...m.slice(1));
  }
  return null;
}

async function route() {
  const path = location.hash.replace(/^#\/?/, '') || 'home';
  const fn = match(path) || (() => homeView());
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  const main = $('#main');
  try {
    const view = await fn();
    main.innerHTML = view.html;
    window.scrollTo(0, 0);
    const c = await view.mount?.(main);
    if (typeof c === 'function') cleanup = c;
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="card"><p>画面を表示できませんでした：${esc(e.message)}</p><a class="btn" href="#/home">ホームへ</a></div>`;
  }
  const top = path.split('/')[0];
  $$('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.path === top));
  $('#plan-badge').textContent = plan.info.name;
  $('#plan-badge').className = `plan-badge ${plan.current}`;
}

document.addEventListener('click', (e) => {
  const p = e.target.closest('[data-paywall]');
  if (p) { e.preventDefault(); showPaywall(p.dataset.paywall); }
  const a = e.target.closest('[data-action]');
  if (a) { e.preventDefault(); ctx.vertical.actions?.[a.dataset.action]?.(ctx); }
});

/* ============================== Home ============================== */
async function homeView() {
  const V = ctx.vertical;
  const goal = await ctx.getGoal();
  const issues = await V.currentIssues(ctx);
  const stats = await V.homeStats(ctx);
  const recent = (await db.list({ vertical: V.id })).slice(0, 5);
  const name = ctx.profile.name ? `${esc(ctx.profile.name)}さん` : '';
  const hour = new Date().getHours();
  const hello = hour < 11 ? 'おはようございます' : hour < 18 ? 'こんにちは' : 'こんばんは';
  const swingLeft = await plan.remaining('swing');
  const html = `
  <section class="hero">
    <p class="muted small">${hello}${name ? `、${name}` : ''}</p>
    <h1>${goal ? esc(goal.label || `目標：スコア ${goal.target}`) : 'あなた専用のゴルフコーチ'}</h1>
    ${goal ? `<p class="small">期限 ${fmtDate(goal.deadline)} ・ <a href="#/plan">練習計画を見る ›</a></p>` : '<p class="small">スイング動画とスコアを記録するほど、あなたの課題と練習メニューが明確になります。</p>'}
  </section>
  <div class="stat-grid four">${stats.map((s) => `<div class="stat"><span>${esc(s.label)}</span><b>${esc(s.value)}${esc(s.suffix || '')}</b></div>`).join('')}</div>
  <div class="quick">${V.quickActions.map((q) => q.href ? `<a class="quick-btn" href="${q.href}"><span>${q.icon}</span>${esc(q.label)}</a>` : `<button class="quick-btn" data-action="${q.action}"><span>${q.icon}</span>${esc(q.label)}</button>`).join('')}</div>
  <section class="card">
    <h2>今の課題</h2>
    ${issues.length ? issues.map((i) => `<a class="issue-row" href="${i.href}"><span class="tag">${esc(i.kind)}</span><div><b>${esc(i.title)}</b><p class="small muted">${esc(i.sub)}</p></div></a>`).join('')
      : '<p class="muted">まだ記録がありません。まずはスイングを1本解析するか、最近のラウンドのスコアを入力してみましょう。</p>'}
  </section>
  <section class="card">
    <div class="row"><h2 class="grow">コーチに相談</h2><a class="btn small" href="#/consult">相談する ›</a></div>
    <p class="small muted">「スライスが直らない」「次のラウンドの作戦は？」など、記録をふまえて AI コーチが答えます。</p>
  </section>
  <section class="card">
    <div class="row"><h2 class="grow">最近の記録</h2><a class="small" href="#/note">ノートを見る ›</a></div>
    ${recent.map(entryRow).join('') || '<p class="muted small">記録はここに時系列で残ります。</p>'}
  </section>
  ${plan.current === 'free' ? `<section class="card upsell"><b>フリープラン</b><p class="small">今月のスイング解析 残り ${swingLeft} 回。プロにすると、解析無制限・全ての課題と処方箋・目標と練習計画・推移グラフ・AIコーチが使えます。</p><button class="btn primary" data-paywall="home">プランを見る</button></section>` : ''}
  <p class="muted small center">データはこの端末の中だけに保存されています。機種変更の前に「設定 → バックアップ」で書き出してください。</p>`;
  return { html };
}

function entryRow(e) {
  let v = ctx.vertical.entryView(e);
  if (!v && e.type === 'note') v = { icon: e.auto ? '📌' : '📝', title: e.title || 'メモ', sub: e.text || '', href: null, note: e.id };
  if (!v) return '';
  const inner = `<span class="ico">${v.icon}</span><div class="grow"><b>${esc(v.title)}</b><span class="muted small">${fmtDate(e.date)} ・ ${esc((v.sub || '').slice(0, 60))}</span></div>`;
  return v.href ? `<a class="row-item" href="${v.href}">${inner}<span>›</span></a>` : `<div class="row-item static" ${v.note ? `data-note="${v.note}"` : ''}>${inner}</div>`;
}

/* ============================== Record notes (timeline of all records) ============================== */
async function noteView() {
  const all = await db.list({ vertical: ctx.vertical.id });
  const filter = sessionStorage.getItem('noteFilter') || 'all';
  const types = { all: 'すべて', swing: 'スイング', round: 'ラウンド', practice: '練習', note: 'メモ' };
  const list = all.filter((e) => filter === 'all' || e.type === filter);
  const byMonth = {};
  for (const e of list) (byMonth[e.date.slice(0, 7)] ||= []).push(e);
  const html = `
  <div class="page-head"><h1>記録ノート</h1><button class="btn primary" id="nt-add">＋ メモ</button></div>
  <div class="chips" id="nt-filter">${Object.entries(types).map(([k, v]) => `<button data-f="${k}" class="${k === filter ? 'on' : ''}">${v}</button>`).join('')}</div>
  ${Object.entries(byMonth).map(([m, es]) => `<h3 class="month">${m.replace('-', '年')}月 <span class="muted small">${es.length}件</span></h3>${es.map(entryRow).join('')}`).join('') || '<div class="empty"><p>記録はまだありません。</p></div>'}`;
  const mount = (root) => {
    $$('#nt-filter button', root).forEach((b) => b.onclick = () => { sessionStorage.setItem('noteFilter', b.dataset.f); route(); });
    $('#nt-add', root).onclick = () => noteForm();
    $$('[data-note]', root).forEach((el) => el.onclick = async () => noteForm(await db.get(el.dataset.note)));
  };
  return { html, mount };
}

function noteForm(n = null) {
  const m = modal(`<h2>${n ? 'メモを編集' : 'メモを書く'}</h2><form id="nf" class="grid2">
    <label>日付<input type="date" name="date" value="${n?.date || ui.today()}"></label>
    <label>タイトル<input name="title" value="${esc(n?.title || '')}" placeholder="例：レッスンで言われたこと"></label>
    <label class="span2">内容<textarea name="text" rows="6">${esc(n?.text || '')}</textarea></label>
    <div class="row span2">${n ? '<button type="button" class="btn" id="nf-del">削除</button>' : ''}<button class="btn primary grow">保存</button></div></form>`);
  $('#nf', m.el).onsubmit = async (e) => {
    e.preventDefault(); const fd = new FormData(e.target);
    await db.put({ ...(n || {}), type: 'note', vertical: ctx.vertical.id, date: fd.get('date'), title: fd.get('title').trim(), text: fd.get('text').trim(), auto: false });
    m.close(); route();
  };
  $('#nf-del', m.el)?.addEventListener('click', async () => { await db.del(n.id); m.close(); route(); });
}

/* ============================== Consult the coach (Q&A based on your records) ============================== */
async function consultView() {
  const hist = await db.kvGet(`${ctx.vertical.id}:consult`, []);
  const html = `
  <div class="page-head"><a href="#/home" class="back">‹ ホーム</a><h1>コーチに相談</h1></div>
  <p class="muted small">これまでのスイング・ラウンド・練習・メモをふまえて答えます（AIコーチ機能）。</p>
  <div class="chat" id="cs-log">${hist.map(chatHtml).join('') || '<div class="bubble coach">何でも相談してください。例：「ドライバーのスライスを1か月で減らしたい。何から始める？」</div>'}</div>
  <form id="cs-form" class="chat-form"><textarea name="q" rows="2" placeholder="相談したいこと" required></textarea><button class="btn primary">送信</button></form>
  ${hist.length ? '<button class="btn small" id="cs-clear">履歴を消す</button>' : ''}`;
  const mount = (root) => {
    $('#cs-form', root).onsubmit = async (e) => {
      e.preventDefault();
      const q = e.target.q.value.trim(); if (!q) return;
      const log = $('#cs-log', root);
      log.insertAdjacentHTML('beforeend', chatHtml({ role: 'user', text: q }) + '<div class="bubble coach typing">考えています…</div>');
      e.target.q.value = '';
      try {
        const context = await ctx.vertical.consultContext(ctx);
        const recent = hist.slice(-6).map((h) => `${h.role === 'user' ? '利用者' : 'コーチ'}: ${h.text}`).join('\n');
        const p = consultPrompt({ question: q, context: `${context}\n\n# 直前のやりとり\n${recent}` });
        const res = await ai.askJSON({ system: p.system, content: [{ type: 'text', text: p.text }], schema: CONSULT_SCHEMA, maxTokens: 8000 });
        hist.push({ role: 'user', text: q }, { role: 'coach', text: res.answer, actions: res.actions });
        await db.kvSet(`${ctx.vertical.id}:consult`, hist.slice(-40));
        $('.typing', log).outerHTML = chatHtml(hist[hist.length - 1]);
      } catch (err) {
        $('.typing', log).remove();
        if (err.paywall) showPaywall('byok'); else if (err.settings) { toast(err.message, 4000); location.hash = '#/settings'; } else toast(err.message, 5000);
      }
    };
    $('#cs-clear', root)?.addEventListener('click', async () => { await db.kvSet(`${ctx.vertical.id}:consult`, []); route(); });
  };
  return { html, mount };
}
function chatHtml(h) {
  if (h.role === 'user') return `<div class="bubble user">${esc(h.text)}</div>`;
  return `<div class="bubble coach">${esc(h.text).replace(/\n/g, '<br>')}${h.actions?.length ? `<ul>${h.actions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</div>`;
}

/* ============================== Settings ============================== */
async function settingsView() {
  const V = ctx.vertical;
  const p = ctx.profile;
  const aiS = await ai.settings();
  const key = await ai.getKey();
  const usage = await plan.usage();
  const est = await db.estimate();
  const lic = plan.license;
  const html = `
  <div class="page-head"><h1>設定</h1></div>
  <section class="card"><h2>プロフィール</h2>
    <form id="st-prof" class="grid2">
      <label>ニックネーム<input name="name" value="${esc(p.name || '')}"></label>
      ${V.profileFields.map((f) => f.type === 'select'
        ? `<label>${f.label}<select name="${f.key}">${f.options.map(([v, t]) => `<option value="${v}" ${p[f.key] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`
        : `<label>${f.label}<input name="${f.key}" type="${f.type}" value="${esc(p[f.key] ?? '')}" placeholder="${esc(f.placeholder || '')}" ${f.type === 'number' ? 'inputmode="decimal"' : ''}>${f.hint ? `<small class="muted">${esc(f.hint)}</small>` : ''}</label>`).join('')}
      <button class="btn primary span2">保存</button></form></section>

  <section class="card"><h2>プラン</h2>
    <p>現在：<b>${esc(plan.info.name)}</b> ${lic ? `<span class="muted small">（${lic.dev ? '開発用' : `有効期限 ${lic.exp ? fmtDate(new Date(lic.exp * 1000).toISOString()) : 'なし'}`}）</span>` : ''}</p>
    <p class="small muted">今月の利用：スイング解析 ${usage.swing || 0} 回 ${plan.info.cloudAiPerMonth ? `／ AI ${usage.cloudAi || 0} / ${plan.info.cloudAiPerMonth} 回` : ''}</p>
    <div class="row wrap"><button class="btn primary" data-paywall="settings">プランを見る・購入</button>${lic ? '<button class="btn" id="st-unlic">この端末のライセンスを解除</button>' : ''}</div></section>

  <section class="card"><h2>AIコーチ</h2>
    <p class="small muted">AIコーチは Claude（Anthropic）を使います。プロプランでは自分の Claude API キーを登録して使います（AIの利用料は Anthropic から直接請求され、1回あたり数円〜十数円程度）。プロ＋AIプランは毎月の回数分がキー不要で使えます。</p>
    <form id="st-ai" class="grid2">
      <label>接続方法<select name="provider">
        <option value="auto" ${aiS.provider === 'auto' ? 'selected' : ''}>自動（プランの回数 → 自分のキーの順）</option>
        <option value="byok" ${aiS.provider === 'byok' ? 'selected' : ''}>常に自分のAPIキーを使う</option></select></label>
      <label>モデル<select name="model">${CONFIG.AI_MODELS.map((m) => `<option value="${m.id}" ${aiS.model === m.id ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select></label>
      <label class="span2">Claude API キー（この端末の中だけに保存されます）
        <input name="key" type="password" autocomplete="off" value="${esc(key)}" placeholder="sk-ant-...">
        <small class="muted">キーは console.anthropic.com で作成できます。バックアップには含まれません。共有端末では登録しないでください。</small></label>
      <div class="row span2"><button class="btn primary">保存</button><button type="button" class="btn" id="st-ai-test">接続テスト</button></div>
    </form></section>

  <section class="card"><h2>データ（この端末に保存）</h2>
    <p class="small muted">${est ? `使用量 約 ${(est.usage / 1024 / 1024).toFixed(1)} MB` : ''} ・ 記録・動画は運営者のサーバーには送られません。</p>
    <div class="row wrap">
      <button class="btn" id="st-export">バックアップを書き出す</button>
      <label class="btn file-btn">バックアップから復元<input type="file" accept="application/json,.json" id="st-import" hidden></label>
      <button class="btn" id="st-persist">消えにくくする（永続化）</button>
      <button class="btn danger" id="st-wipe">すべて削除</button>
    </div>
    <p class="small muted">動画はバックアップに含まれません（解析結果・骨格データ・静止画は含まれます）。</p></section>

  <section class="card"><h2>このアプリについて</h2>
    <p class="small">${esc(CONFIG.appName)} v${esc(CONFIG.appVersion)} ・ スイングの数値はスマホ動画からの推定値です。痛みがある場合は練習を中止し、医療機関に相談してください。</p>
    <p class="small"><a href="../swing/">SWING CAM（撮影用カメラ）</a></p></section>`;

  const mount = (root) => {
    $('#st-prof', root).onsubmit = async (e) => {
      e.preventDefault(); const fd = new FormData(e.target);
      const np = { ...ctx.profile };
      for (const [k, v] of fd.entries()) np[k] = v;
      ctx.profile = np; await db.kvSet('profile', np); toast('保存しました');
    };
    $('#st-ai', root).onsubmit = async (e) => {
      e.preventDefault(); const fd = new FormData(e.target);
      await ai.saveSettings({ provider: fd.get('provider'), model: fd.get('model') });
      await ai.setKey(fd.get('key')); toast('保存しました');
    };
    $('#st-ai-test', root).onclick = async () => {
      toast('接続テスト中…', 10000);
      try {
        const r = await ai.askJSON({ system: '短く答えてください。', content: [{ type: 'text', text: 'ゴルフの上達に一番大事なことを一言で。' }], schema: CONSULT_SCHEMA, maxTokens: 2000 });
        toast(`接続OK：${r.answer.slice(0, 40)}`, 5000);
      } catch (err) { if (err.paywall) showPaywall('byok'); else toast(err.message, 5000); }
    };
    $('#st-unlic', root)?.addEventListener('click', async () => { if (await confirmBox('この端末のライセンスを解除しますか？（コードは別の端末で使えます）', '解除')) { await plan.deactivate(); route(); } });
    $('#st-export', root).onclick = async () => {
      const data = await db.exportAll();
      ui.downloadFile(`aimycoach-backup-${ui.today()}.json`, JSON.stringify(data));
      await db.kvSet('lastBackup', new Date().toISOString());
    };
    $('#st-import', root).onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        const merge = await confirmBox('今の記録に追加しますか？（キャンセルで中止）', '追加して復元');
        if (!merge) return;
        await db.importAll(data, { merge: true });
        await boot(); toast('復元しました');
      } catch (err) { toast(err.message, 5000); }
    };
    $('#st-persist', root).onclick = async () => toast((await db.persist()) ? '端末に永続化をお願いしました（自動削除されにくくなります）' : 'このブラウザでは永続化できませんでした。定期的にバックアップしてください', 4000);
    $('#st-wipe', root).onclick = async () => {
      if (!(await confirmBox('すべての記録・設定・動画を削除します。元に戻せません。', 'すべて削除'))) return;
      await db.wipe(); await boot(); location.hash = '#/home';
    };
  };
  return { html, mount };
}

/* ============================== Plans and billing ============================== */
function showPaywall(feature) {
  const P = CONFIG.PLANS;
  const reason = {
    swing: '今月の無料解析回数を使い切りました。', history: '過去の記録をすべて振り返るにはプロプランが必要です。',
    fullReport: 'すべての課題・処方箋・期待できる効果はプロプランで表示されます。', planner: '目標と練習計画はプロプランの機能です。',
    trends: '推移グラフはプロプランの機能です。', roundDeep: 'ラウンドの詳細分析はプロプランの機能です。', byok: 'AIコーチはプロプラン以上で使えます。',
  }[feature] || '';
  const row = (label, f) => `<tr><td>${label}</td>${['free', 'pro', 'proai'].map((k) => `<td>${f(P[k])}</td>`).join('')}</tr>`;
  const yes = (v) => (v ? '✓' : '—');
  const buy = (k, label) => CONFIG.CHECKOUT_URLS[k] ? `<a class="btn primary" href="${CONFIG.CHECKOUT_URLS[k]}" target="_blank" rel="noopener">${label}</a>` : `<button class="btn" disabled>${label}（準備中）</button>`;
  const m = modal(`<h2>プランを選ぶ</h2>${reason ? `<p class="small">${esc(reason)}</p>` : ''}
    <div class="tbl-wrap"><table class="tbl plans"><thead><tr><th></th><th>${P.free.name}<br><small>${P.free.price}</small></th><th>${P.pro.name}<br><small>${P.pro.price}</small></th><th>${P.proai.name}<br><small>${P.proai.price}</small></th></tr></thead><tbody>
      ${row('スイング解析（端末内）', (p) => (p.swingPerMonth === Infinity ? '無制限' : `月${p.swingPerMonth}回`))}
      ${row('課題と処方箋', (p) => (p.fullReport ? '全部' : '1つ目'))}
      ${row('ラウンド入力・基本スタッツ', () => '✓')}
      ${row('ラウンド詳細分析', (p) => yes(p.roundDeep))}
      ${row('目標と練習計画', (p) => yes(p.planner))}
      ${row('推移グラフ・全履歴', (p) => yes(p.trends))}
      ${row('AIコーチ', (p) => (p.cloudAiPerMonth ? `月${p.cloudAiPerMonth}回＋自分のキー` : p.byok ? '自分のキー' : '—'))}
      ${row('バックアップ', () => '✓')}
    </tbody></table></div>
    <div class="row wrap center">${buy('pro_month', 'プロ 月額')}${buy('pro_year', 'プロ 年額')}${buy('proai_month', 'プロ＋AI')}</div>
    <p class="small muted">購入後にメールで届く「ライセンスコード」を下に入力してください。アカウント登録は不要で、記録は端末の中に残ります。</p>
    <form id="pw-code" class="row"><input name="code" placeholder="AMC1.xxxxx" autocomplete="off" class="grow"><button class="btn primary">有効化</button></form>`, { wide: true });
  $('#pw-code', m.el).onsubmit = async (e) => {
    e.preventDefault();
    try { const p = await plan.activate(e.target.code.value); m.close(); toast(`「${CONFIG.PLANS[p.plan].name}」を有効にしました`); route(); }
    catch (err) { toast(err.message, 4000); }
  };
}

/* ============================== Initial setup ============================== */
async function onboarding() {
  return new Promise((resolve) => {
    const V = ctx.vertical;
    const m = modal(`<div class="onb">
      <div class="logo big">AI MY <span>COACH</span></div>
      <p>あなた専用の${esc(V.name)}コーチへようこそ。<br>スイング動画とスコアから課題を見つけ、目標までの練習を一緒に組み立てます。</p>
      <ul class="check-list small"><li>動画も記録もこの端末の中だけに保存（アカウント登録不要）</li><li>スイング解析は端末内で計算するので無料で始められます</li><li>AIコーチは必要な人だけプランで追加</li></ul>
      <form id="ob" class="grid2">
        <label>ニックネーム<input name="name" placeholder="任意"></label>
        ${V.profileFields.slice(0, 3).map((f) => f.type === 'select' ? `<label>${f.label}<select name="${f.key}">${f.options.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>` : `<label>${f.label}<input name="${f.key}" type="${f.type}" placeholder="${esc(f.placeholder || '')}" inputmode="decimal"></label>`).join('')}
        <button class="btn primary span2">はじめる</button></form></div>`, { locked: true });
    $('#ob', m.el).onsubmit = async (e) => {
      e.preventDefault(); const fd = new FormData(e.target);
      ctx.profile = Object.fromEntries(fd.entries());
      if (!ctx.profile.heightCm) ctx.profile.heightCm = 170;
      await db.kvSet('profile', ctx.profile);
      m.close(); resolve();
    };
  });
}

async function boot() {
  ctx.vertical = VERTICALS[(await db.kvGet('vertical')) || DEFAULT_VERTICAL] || VERTICALS[DEFAULT_VERTICAL];
  ctx.profile = await db.kvGet('profile', null);
  ctx.settings = await db.kvGet('settings', {});
  await plan.load();
  $('#tabs').innerHTML = [
    { path: 'home', label: 'ホーム', icon: '🏠' }, ...ctx.vertical.tabs, { path: 'note', label: 'ノート', icon: '📒' },
  ].map((t) => `<a href="#/${t.path}" data-path="${t.path}"><span>${t.icon}</span>${esc(t.label)}</a>`).join('');
  if (!ctx.profile) { ctx.profile = {}; await onboarding(); }
  route();
}

window.addEventListener('hashchange', route);
boot();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
