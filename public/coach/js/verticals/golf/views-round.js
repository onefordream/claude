/* Round record and analysis screens */
import { esc, fmtDate, toast, lineChart, stackBar, pct, confirmBox, modal, $, $$ } from '../../core/ui.js';
import { imageBlock } from '../../core/ai.js';
import { roundStats, roundInsights, aggregateRounds, TEE_LABEL, CAT_LABEL } from './round-stats.js';
import { ROUND_SCHEMA, roundPrompt, SCORECARD_SCHEMA, SCORECARD_PROMPT } from './prompts.js';

const STD_PARS = [4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 4, 3, 5, 4, 4, 3, 4, 5];

/* ============================== List ============================== */
export async function roundList(ctx) {
  const all = (await ctx.db.list({ type: 'round', vertical: 'golf' }));
  const done = all.filter((r) => r.status !== 'draft');
  const drafts = all.filter((r) => r.status === 'draft');
  const agg = aggregateRounds(done.slice(0, 10));
  const limit = ctx.plan.info.historyLimit;
  const goal = await ctx.getGoal();
  const pts = [...done].reverse().map((r) => { const s = roundStats(r); return { x: fmtDate(r.date).slice(5), y: s.n >= 9 ? s.scale18 : null }; });
  const html = `
  <div class="page-head"><h1>ラウンド</h1><a class="btn primary" href="#/round/new">＋ スコア入力</a></div>
  ${drafts.length ? `<section class="card"><h2>入力途中</h2>${drafts.map((r) => `<a class="row-item" href="#/round/edit/${r.id}"><div class="grow"><b>${esc(r.course || 'コース名なし')}</b><span class="muted small">${fmtDate(r.date)} ・ ${(r.holes || []).filter((h) => +h.strokes).length}ホール入力済み</span></div><span>続ける ›</span></a>`).join('')}</section>` : ''}
  ${agg ? `<section class="card"><h2>直近 ${agg.rounds} ラウンドの平均</h2>
    <div class="stat-grid">
      ${stat('平均スコア', agg.avgScore?.toFixed(1))}${stat('ベスト', agg.best)}
      ${stat('FWキープ', pct(agg.fwPct))}${stat('パーオン', pct(agg.girPct))}
      ${stat('パット', agg.putts?.toFixed(1))}${stat('3パット', agg.three?.toFixed(1))}
      ${stat('リカバリー', pct(agg.scrPct))}${stat('OB・罰打', agg.pens?.toFixed(1))}
    </div>
    <h3>スコアの推移</h3>
    ${ctx.plan.can('trends') ? lineChart(pts, { goal: goal?.target ?? null, invert: true }) : `<div class="locked">${lineChart(pts.length > 1 ? pts : [{ x: '1', y: 105 }, { x: '2', y: 99 }, { x: '3', y: 96 }], { invert: true })}<button class="btn small" data-paywall="trends">プロで推移を見る</button></div>`}
  </section>` : ''}
  <section class="list">
    ${done.slice(0, limit).map((r) => { const s = roundStats(r); return `<a class="row-item" href="#/round/${r.id}">
      <div class="thumb ph">${s.n === 9 ? '9H' : '18H'}</div>
      <div class="grow"><b>${esc(r.course || 'コース名なし')}</b><span class="muted small">${fmtDate(r.date)} ・ パット ${s.putts} ・ FW ${pct(s.fwPct)} ・ パーオン ${pct(s.girPct)}</span></div>
      <span class="score-pill">${s.score}</span></a>`; }).join('') || (drafts.length ? '' : `<div class="empty"><p>まだラウンドの記録がありません。</p><p class="muted small">ホールごとに打数・パット数・ティーショットの結果を入れるだけで、どこでスコアを崩しているかを分析します。</p><a class="btn primary" href="#/round/new">スコアを入力する</a></div>`)}
    ${done.length > limit ? `<div class="locked-row">ほか ${done.length - limit} 件の記録は端末に保存されています <button class="btn small" data-paywall="history">すべて見る</button></div>` : ''}
  </section>`;
  return { html };
}
const stat = (k, v) => `<div class="stat"><span>${k}</span><b>${v ?? '—'}</b></div>`;

/* ============================== Input ============================== */
export async function roundEdit(ctx, id) {
  let r = id ? await ctx.db.get(id) : null;
  const courses = await ctx.db.kvGet('golf:courses', {});
  if (!r) {
    r = { type: 'round', vertical: 'golf', status: 'draft', date: ctx.ui.today(), course: '', tee: '', holesMode: '18', holes: STD_PARS.map((p, i) => ({ no: i + 1, par: p, strokes: '', putts: '', tee: '', bunker: false, penalties: 0, miss: '' })) };
  }
  const html = `
  <div class="page-head"><a href="#/round" class="back">‹ 戻る</a><h1>スコア入力</h1></div>
  <section class="card">
    <div class="grid2">
      <label>コース名<input id="re-course" list="re-courses" value="${esc(r.course)}" placeholder="例：〇〇カントリー倶楽部" autocomplete="off">
        <datalist id="re-courses">${Object.keys(courses).map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
      <label>日付<input id="re-date" type="date" value="${esc(r.date)}"></label>
      <label>ホール<select id="re-mode"><option value="18">18ホール</option><option value="front">前半9ホール</option><option value="back">後半9ホール</option></select></label>
      <label>ティー<input id="re-tee" value="${esc(r.tee || '')}" placeholder="例：レギュラー"></label>
    </div>
    <div class="row wrap"><button class="btn small" id="re-photo">📷 スコアカードの写真から読み取る（AI）</button>
    <button class="btn small" id="re-pars">パーを編集</button></div>
  </section>

  <section class="card hole-card" id="re-hole"></section>
  <div class="hole-grid" id="re-grid"></div>
  <div class="sticky-actions"><button class="btn" id="re-save">途中保存</button><button class="btn primary" id="re-finish">入力完了して分析</button></div>`;

  const mount = (root) => {
    $('#re-mode', root).value = r.holesMode || '18';
    let cur = 0;
    const visible = () => {
      const m = $('#re-mode', root).value;
      return r.holes.filter((h) => (m === 'front' ? h.no <= 9 : m === 'back' ? h.no > 9 : true));
    };
    const save = async (status = 'draft') => {
      r.course = $('#re-course', root).value.trim(); r.date = $('#re-date', root).value; r.tee = $('#re-tee', root).value;
      r.holesMode = $('#re-mode', root).value; r.status = status;
      const keep = r.holesMode === 'front' ? (h) => h.no <= 9 : r.holesMode === 'back' ? (h) => h.no > 9 : () => true;
      const out = { ...r, holes: r.holes.map((h) => (keep(h) ? h : { ...h, strokes: '', putts: '' })) };
      const saved = await ctx.db.put(out); r.id = saved.id; r.createdAt = saved.createdAt;
      if (r.course) { courses[r.course] = r.holes.map((h) => h.par); await ctx.db.kvSet('golf:courses', courses); }
      return saved;
    };
    const renderGrid = () => {
      const hs = visible();
      $('#re-grid', root).innerHTML = hs.map((h, i) => {
        const o = +h.strokes ? +h.strokes - h.par : null;
        const cls = o == null ? '' : o <= -1 ? 'birdie' : o === 0 ? 'par' : o === 1 ? 'bogey' : 'double';
        return `<button class="hg ${cls} ${i === cur ? 'cur' : ''}" data-i="${i}"><small>${h.no}</small><b>${h.strokes || '·'}</b></button>`;
      }).join('') + `<div class="hg-total">計 <b>${hs.reduce((a, h) => a + (+h.strokes || 0), 0)}</b></div>`;
      $$('.hg', root).forEach((b) => b.onclick = () => { cur = +b.dataset.i; renderHole(); renderGrid(); });
    };
    const stepper = (name, val, min, max) => `<div class="stepper" data-name="${name}"><button type="button" data-d="-1" aria-label="減らす">−</button><output>${val === '' ? '—' : val}</output><button type="button" data-d="1" aria-label="増やす">＋</button></div>`;
    const renderHole = () => {
      const hs = visible();
      cur = Math.max(0, Math.min(hs.length - 1, cur));
      const h = hs[cur];
      const gir = +h.strokes && +h.strokes - (+h.putts || 0) <= h.par - 2;
      $('#re-hole', root).innerHTML = `
        <div class="hole-head"><button class="icon-btn" data-nav="-1" aria-label="前のホール">‹</button>
          <div><b>${h.no}番ホール</b> <span class="muted">パー</span>
          <select data-k="par" class="par-sel">${[3, 4, 5, 6].map((p) => `<option ${p === h.par ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
          <button class="icon-btn" data-nav="1" aria-label="次のホール">›</button></div>
        <div class="steppers">
          <div><span class="muted small">打数</span>${stepper('strokes', h.strokes, 1, 15)}</div>
          <div><span class="muted small">パット</span>${stepper('putts', h.putts, 0, 6)}</div>
          <div><span class="muted small">罰打</span>${stepper('penalties', h.penalties || 0, 0, 6)}</div>
        </div>
        ${h.par >= 4 ? `<p class="muted small">ティーショット</p><div class="chips" data-k="tee">${['fw', 'left', 'right', 'ob', 'pen'].map((t) => `<button type="button" data-v="${t}" class="${h.tee === t ? 'on' : ''}">${TEE_LABEL[t]}</button>`).join('')}</div>`
          : `<p class="muted small">ティーショット（パー3）</p><div class="chips" data-k="tee">${[['fw', 'グリーン方向'], ['left', '左へ外す'], ['right', '右へ外す'], ['ob', 'OB'], ['pen', 'ペナルティ']].map(([t, l]) => `<button type="button" data-v="${t}" class="${h.tee === t ? 'on' : ''}">${l}</button>`).join('')}</div>`}
        ${+h.strokes && !gir ? `<p class="muted small">グリーンを外した方向（パーオンを逃したショット）</p><div class="chips" data-k="miss">${[['short', '手前'], ['long', '奥'], ['left', '左'], ['right', '右']].map(([t, l]) => `<button type="button" data-v="${t}" class="${h.miss === t ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
        <label class="check"><input type="checkbox" data-k="bunker" ${h.bunker ? 'checked' : ''}> グリーン周りのバンカーに入った</label>
        ${+h.strokes ? `<p class="small">${gir ? '✅ パーオン' : 'パーオンならず'} ・ ${+h.strokes - h.par === 0 ? 'パー' : +h.strokes - h.par > 0 ? `+${+h.strokes - h.par}` : `${+h.strokes - h.par}`}</p>` : ''}`;
      const box = $('#re-hole', root);
      $$('.stepper', box).forEach((s) => $$('button', s).forEach((b) => b.onclick = () => {
        const k = s.dataset.name; const d = +b.dataset.d;
        let v = h[k] === '' || h[k] == null ? (k === 'strokes' ? h.par - d : k === 'putts' ? 2 - d : 0) : +h[k];
        v = Math.max(k === 'strokes' ? 1 : 0, Math.min(15, v + d));
        h[k] = v;
        if (k === 'strokes' && h.putts === '') h.putts = 2;
        if (k === 'putts' && +h.putts > +h.strokes && h.strokes !== '') h.putts = h.strokes;
        renderHole(); renderGrid();
      }));
      $$('.chips', box).forEach((c) => $$('button', c).forEach((b) => b.onclick = () => { const k = c.dataset.k; h[k] = h[k] === b.dataset.v ? '' : b.dataset.v; renderHole(); }));
      $('[data-k="bunker"]', box).onchange = (e) => { h.bunker = e.target.checked; };
      $('[data-k="par"]', box).onchange = (e) => { h.par = +e.target.value; renderHole(); renderGrid(); };
      $$('[data-nav]', box).forEach((b) => b.onclick = async () => { cur += +b.dataset.nav; renderHole(); renderGrid(); if (r.id || r.course) save(); });
    };
    $('#re-mode', root).onchange = () => { cur = 0; renderHole(); renderGrid(); };
    $('#re-course', root).onchange = () => {
      const pars = courses[$('#re-course', root).value.trim()];
      if (pars) { pars.forEach((p, i) => { if (r.holes[i]) r.holes[i].par = p; }); renderHole(); renderGrid(); toast('前回のパー設定を読み込みました'); }
    };
    $('#re-pars', root).onclick = () => {
      const m = modal(`<h2>パーの設定</h2><div class="par-edit">${r.holes.map((h) => `<label>${h.no}<select data-no="${h.no}">${[3, 4, 5, 6].map((p) => `<option ${p === h.par ? 'selected' : ''}>${p}</option>`).join('')}</select></label>`).join('')}</div><button class="btn primary wide" data-ok>決定</button>`);
      $('[data-ok]', m.el).onclick = () => { $$('select', m.el).forEach((s) => { r.holes[+s.dataset.no - 1].par = +s.value; }); m.close(); renderHole(); renderGrid(); };
    };
    $('#re-photo', root).onclick = () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return;
        toast('スコアカードを読み取り中…', 20000);
        try {
          const res = await ctx.ai.askJSON({ system: SCORECARD_PROMPT.system, content: [await imageBlock(f, 1600), { type: 'text', text: SCORECARD_PROMPT.text }], schema: SCORECARD_SCHEMA, maxTokens: 8000 });
          for (const x of res.holes || []) {
            const h = r.holes[x.no - 1]; if (!h) continue;
            if (x.par) h.par = x.par; if (x.strokes) h.strokes = x.strokes; if (x.putts) h.putts = x.putts;
          }
          if (res.course && !$('#re-course', root).value) $('#re-course', root).value = res.course;
          if (/^\d{4}-\d{2}-\d{2}$/.test(res.date || '')) $('#re-date', root).value = res.date;
          renderHole(); renderGrid();
          toast('読み取りました。ティーショット結果などを追加・確認してください', 4000);
        } catch (err) {
          if (err.paywall) ctx.paywall('byok'); else toast(err.message, 5000);
        }
      };
      inp.click();
    };
    $('#re-save', root).onclick = async () => { await save('draft'); toast('途中保存しました'); };
    $('#re-finish', root).onclick = async () => {
      const filled = visible().filter((h) => +h.strokes).length;
      if (filled < visible().length && !(await confirmBox(`${visible().length - filled} ホールが未入力です。このまま完了しますか？`, '完了する'))) return;
      const saved = await save('done');
      location.hash = `#/round/${saved.id}`;
    };
    renderHole(); renderGrid();
  };
  return { html, mount };
}

/* ============================== Analysis ============================== */
export async function roundDetail(ctx, id) {
  const r = await ctx.db.get(id);
  if (!r) return { html: '<p>記録が見つかりません</p>' };
  const s = roundStats(r);
  const goal = await ctx.getGoal();
  const ins = roundInsights(s, { target: goal?.target });
  const deep = ctx.plan.can('roundDeep');
  const L = s.lost;
  const html = `
  <div class="page-head"><a href="#/round" class="back">‹ 一覧</a><h1>${esc(r.course || 'ラウンド')}</h1>
    <a class="icon-btn" href="#/round/edit/${r.id}" aria-label="編集">✎</a><button class="icon-btn" id="rd-del" aria-label="削除">🗑</button></div>
  <section class="card">
    <p class="muted small">${fmtDate(r.date)} ・ ${s.n}ホール ${r.tee ? `・ ${esc(r.tee)}` : ''}</p>
    <div class="big-score"><b>${s.score}</b><span>${s.toPar >= 0 ? '+' : ''}${s.toPar}</span>${s.front != null && s.back != null && s.n === 18 ? `<small>前半 ${s.front} ／ 後半 ${s.back}</small>` : ''}</div>
    <div class="stat-grid">
      ${stat('FWキープ', `${pct(s.fwPct)}<small> (${s.fwHoles}H中)</small>`)}${stat('パーオン', `${pct(s.girPct)}<small> (${s.gir}H)</small>`)}
      ${stat('パット', `${s.putts}<small> (${s.puttsPerHole?.toFixed(2)}/H)</small>`)}${stat('3パット', s.three)}
      ${stat('リカバリー率', pct(s.scrPct))}${stat('バンカーセーブ', s.bunkers ? pct(s.sandPct) : '—')}
      ${stat('OB', s.ob)}${stat('罰打 合計', s.pens)}
    </div>
    ${stackBar([{ label: 'バーディ以上', value: s.dist.birdie + s.dist.eagle, cls: 'b' }, { label: 'パー', value: s.dist.par, cls: 'p' }, { label: 'ボギー', value: s.dist.bogey, cls: 'bo' }, { label: 'ダボ', value: s.dist.double, cls: 'd' }, { label: 'トリ以上', value: s.dist.triple, cls: 't' }])}
  </section>

  <section class="card">
    <h2>どこでスコアを崩しているか</h2>
    <p class="muted small">「規定打数でグリーンに乗せて2パット」から何打失ったかを、原因ごとに推定しています。</p>
    ${stackBar(Object.keys(L).map((k, i) => ({ label: CAT_LABEL[k].replace(/（.*?）/, ''), value: Math.round(L[k] * 10) / 10, cls: `c${i}`, suffix: '打' })))}
    <ul class="notes">${(deep ? ins.notes : ins.notes.slice(0, 1)).map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
    ${!deep && ins.notes.length > 1 ? `<div class="unlock"><p>ほか ${ins.notes.length - 1} 件の気づき・弱点の打数換算・練習メニューは「プロ」で表示されます。</p><button class="btn primary" data-paywall="roundDeep">すべて見る</button></div>` : ''}
  </section>

  ${deep ? `<section class="card">
    <h2>伸びしろ（目標 ${ins.goal} を出す人の平均との比較）</h2>
    <table class="tbl"><thead><tr><th>項目</th><th>今回</th><th>目安</th><th>縮む打数</th></tr></thead><tbody>
    ${ins.gaps.map((g) => `<tr><td>${esc(g.label)}</td><td>${g.fmt === 'pct' ? pct(g.cur) : g.cur.toFixed(1)}</td><td>${g.fmt === 'pct' ? pct(g.tgt) : g.tgt.toFixed(1)}</td><td><b>${g.gain >= 0.1 ? `−${g.gain.toFixed(1)}` : '達成'}</b></td></tr>`).join('')}
    </tbody></table>
    <h3>優先して練習すること</h3>
    ${ins.weaknesses.map((w, i) => `<article class="issue"><header><span class="prio">優先 ${i + 1}</span><h3>${esc(w.catLabel)}</h3></header>
      <p class="small">${esc(w.label)}：${w.fmt === 'pct' ? pct(w.cur) : w.cur.toFixed(1)} → ${w.fmt === 'pct' ? pct(w.tgt) : w.tgt.toFixed(1)} で 約 ${w.gain.toFixed(1)} 打縮む見込み</p>
      <div class="drills">${w.drills.map((d) => `<details class="drill"><summary>⛳ ${esc(d.name)} <span class="muted small">${esc(d.where)}・${esc(d.reps)}</span></summary><p>${esc(d.how)}</p></details>`).join('')}</div></article>`).join('') || '<p>目標レベルの数字に届いています。</p>'}
  </section>` : ''}

  <section class="card">
    <h2>ホール別</h2>
    <div class="tbl-wrap"><table class="tbl holes"><thead><tr><th>H</th><th>Par</th><th>打</th><th>パ</th><th>ティー</th><th>GIR</th><th>失点</th></tr></thead><tbody>
    ${s.holes.map((h) => { const lost = Object.entries(h.lost).filter(([, v]) => v > 0).map(([k, v]) => `${{ tee: 'T', approach: 'A', short: '寄', putt: 'P', penalty: '罰' }[k]}${v}`).join(' '); return `<tr class="o${Math.max(-1, Math.min(3, h.over))}"><td>${h.no}</td><td>${h.par}</td><td><b>${h.strokes}</b></td><td>${h.putts}</td><td>${esc(TEE_LABEL[h.tee || ''])}</td><td>${h.gir ? '○' : ''}</td><td class="small">${lost}</td></tr>`; }).join('')}
    </tbody></table></div>
    <p class="muted small">失点：T=ティー A=セカンド 寄=グリーン周り P=パット 罰=OB・ペナルティ</p>
  </section>

  <section class="card ai-card">
    <h2>AIコーチのラウンド分析</h2>
    <div id="rd-ai">${r.ai ? roundAiHtml(r.ai) : ''}</div>
    <button class="btn primary" id="rd-ai-go">${r.ai ? 'もう一度AIに聞く' : 'AIコーチに分析してもらう'}</button>
  </section>
  <section class="card"><h2>振り返りメモ</h2>
    <textarea id="rd-note" rows="3" placeholder="良かったこと・悔しかったこと・次に試すこと">${esc(r.note || '')}</textarea>
    <button class="btn small" id="rd-note-save">メモを保存</button></section>`;

  const mount = (root) => {
    $('#rd-ai-go', root).onclick = async () => {
      const btn = $('#rd-ai-go', root); btn.disabled = true; btn.textContent = 'AIコーチが分析中…';
      try {
        const rounds = (await ctx.db.list({ type: 'round', vertical: 'golf' })).filter((x) => x.status !== 'draft' && x.id !== r.id).slice(0, 10);
        const p = roundPrompt({ round: r, stats: s, insights: ins, profile: ctx.profile, goal, swingSummary: await ctx.swingSummary(), aggregate: aggregateRounds(rounds) });
        const res = await ctx.ai.askJSON({ system: p.system, content: [{ type: 'text', text: p.text }], schema: ROUND_SCHEMA });
        r.ai = { ...res, at: new Date().toISOString() }; await ctx.db.put(r);
        $('#rd-ai', root).innerHTML = roundAiHtml(r.ai); btn.textContent = 'もう一度AIに聞く';
      } catch (err) {
        if (err.paywall) ctx.paywall('byok'); else if (err.settings) { toast(err.message, 4000); location.hash = '#/settings'; } else toast(err.message, 5000);
        btn.textContent = 'AIコーチに分析してもらう';
      }
      btn.disabled = false;
    };
    $('#rd-note-save', root).onclick = async () => { r.note = $('#rd-note', root).value; await ctx.db.put(r); toast('保存しました'); };
    $('#rd-del', root).onclick = async () => { if (await confirmBox('このラウンドを削除しますか？', '削除')) { await ctx.db.del(r.id); location.hash = '#/round'; } };
  };
  return { html, mount };
}

function roundAiHtml(x) {
  return `<div class="ai-result"><p class="headline">${esc(x.summary)}</p>
    ${(x.weaknesses || []).map((w, i) => `<article class="issue"><header><span class="prio">弱点 ${i + 1}</span><h3>${esc(w.area)}</h3><span class="badge good">約${(+w.strokesSaved).toFixed(1)}打縮む</span></header>
      <dl><dt>根拠</dt><dd>${esc(w.evidence)}</dd><dt>改善策</dt><dd>${esc(w.fix)}</dd><dt>練習</dt><dd>${esc(w.practice)}</dd></dl></article>`).join('')}
    ${x.strategy?.length ? `<h3>次のラウンドの戦略</h3><ul>${x.strategy.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${x.practicePlan ? `<div class="rx"><h3>練習プラン：${x.practicePlan.weeks}週間・週${x.practicePlan.sessionsPerWeek}回・1回${x.practicePlan.minutesPerSession}分</h3><ul>${x.practicePlan.menu.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div>` : ''}
    ${x.message ? `<p class="coach-msg">${esc(x.message)}</p>` : ''}</div>`;
}
