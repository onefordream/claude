/* スイング解析の画面 */
import { esc, fmtDate, toast, scoreRing, lineChart, statusBadge, confirmBox, $, $$ } from '../../core/ui.js';
import { imageBlock, dataUrlBlock } from '../../core/ai.js';
import { loadVideo, extractPose, grabFrame, drawSkeleton, getLandmarker } from './pose.js';
import { analyzeSwing, CLUBS, SHAPES, GROUPS } from './swing-metrics.js';
import { coachReport, DRILLS } from './coach-engine.js';
import { SWING_SCHEMA, swingPrompt } from './prompts.js';

const VIEW_LABEL = { dtl: '後方', face: '正面' };
const CONF_LABEL = { high: '確度：高', mid: '確度：中', low: '確度：低（目安）' };

/* ============================== 一覧 ============================== */
export async function swingList(ctx) {
  const all = await ctx.db.list({ type: 'swing', vertical: 'golf' });
  const limit = ctx.plan.info.historyLimit;
  const shown = all.slice(0, limit);
  const left = await ctx.plan.remaining('swing');
  const trends = ctx.plan.can('trends');
  const pts = [...all].reverse().map((e) => ({ x: fmtDate(e.date).slice(5), y: e.analysis?.score }));
  const html = `
  <div class="page-head"><h1>スイング解析</h1>
    <a class="btn primary" href="#/swing/new">＋ 新しく解析</a></div>
  <p class="muted small">今月の解析：${left === Infinity ? '無制限' : `残り ${left} 回`} ・ 動画は端末の中だけで解析します（送信しません）</p>
  <section class="card">
    <h2>総合スコアの推移</h2>
    ${trends ? lineChart(pts, { unit: '' }) : `<div class="locked">${lineChart(pts.length > 1 ? pts : [{ x: '1', y: 50 }, { x: '2', y: 62 }, { x: '3', y: 70 }])}<button class="btn small" data-paywall="trends">プロで推移を見る</button></div>`}
  </section>
  <section class="list">
    ${shown.length ? shown.map((e) => swingRow(e)).join('') : `<div class="empty"><p>まだスイングの記録がありません。</p><p class="muted small">スマホで後方（飛球線後方）または正面から全身を撮影して、動画を選ぶだけです。</p><a class="btn primary" href="#/swing/new">最初のスイングを解析する</a></div>`}
    ${all.length > shown.length ? `<div class="locked-row">ほか ${all.length - shown.length} 件の記録は端末に保存されています <button class="btn small" data-paywall="history">すべて見る</button></div>` : ''}
  </section>`;
  return { html };
}

function swingRow(e) {
  const a = e.analysis || {};
  const top = e.report?.issues?.[0]?.title?.replace(/（.*?）/g, '') || '大きな課題なし';
  return `<a class="row-item" href="#/swing/${e.id}">
    ${e.thumb ? `<img src="${e.thumb}" alt="" class="thumb">` : '<div class="thumb ph">⛳</div>'}
    <div class="grow"><b>${fmtDate(e.date)} ・ ${esc(CLUBS[a.club]?.label || '')}</b>
    <span class="muted small">${VIEW_LABEL[a.view] || ''} ・ 課題：${esc(top)}</span></div>
    <span class="score-pill ${a.score >= 75 ? 'good' : a.score >= 50 ? 'warn' : 'bad'}">${a.score ?? '—'}</span></a>`;
}

/* ============================== 新規解析 ============================== */
export async function swingNew(ctx) {
  const prof = ctx.profile;
  const html = `
  <div class="page-head"><a href="#/swing" class="back">‹ 戻る</a><h1>スイングを解析</h1></div>
  <section class="card">
    <h2>1. 撮影方向</h2>
    <div class="seg wide" id="sv-view">
      <button data-v="dtl" class="on">後方（飛球線後方）</button><button data-v="face">正面</button>
    </div>
    <p class="muted small" id="sv-hint"></p>
    <h2>2. クラブ</h2>
    <select id="sv-club">${Object.entries(CLUBS).map(([k, c]) => `<option value="${k}">${c.label}</option>`).join('')}</select>
    <h2>3. 動画を選ぶ</h2>
    <div class="row wrap">
      <label class="btn primary file-btn">ライブラリから選ぶ<input type="file" accept="video/*" id="sv-file" hidden></label>
      <label class="btn file-btn">今すぐ撮影<input type="file" accept="video/*" capture="environment" id="sv-cap" hidden></label>
      <a class="btn" href="../swing/" target="_blank" rel="noopener">SWING CAM で撮る ↗</a>
    </div>
    <p class="status-line" id="sv-status" hidden></p>
    <p class="muted small">コツ：全身と足元が映るように、腰の高さ・2〜3m 離れて固定。スイングの前後1秒以上を含めて10秒以内。可能なら 60fps（スロー撮影）で。</p>
  </section>
  <section class="card" id="sv-trim" hidden>
    <h2>4. 解析する範囲</h2>
    <div class="video-box"><video id="sv-video" playsinline muted controls></video></div>
    <label class="small">開始 <output id="sv-s-o"></output> 秒<input type="range" id="sv-s" min="0" step="0.05"></label>
    <label class="small">終了 <output id="sv-e-o"></output> 秒<input type="range" id="sv-e" min="0" step="0.05"></label>
    <div class="row wrap">
      <label class="check"><input type="checkbox" id="sv-hq"> 高精度（60fps で解析・時間がかかります）</label>
      <label class="check"><input type="checkbox" id="sv-save" ${ctx.settings.saveVideo !== false ? 'checked' : ''}> 動画も端末に保存する</label>
    </div>
    <button class="btn primary wide" id="sv-go">解析する</button>
    <div id="sv-prog" hidden><div class="meter"><span></span></div><p class="small muted" id="sv-prog-t"></p></div>
  </section>
  <p class="muted small">身長 ${prof.heightCm || 170}cm・${prof.handed === 'L' ? '左打ち' : '右打ち'} で計算します（設定で変更）。</p>`;

  const mount = (root) => {
    let view = 'dtl', file = null, video = null;
    const hint = () => {
      $('#sv-hint', root).textContent = view === 'dtl'
        ? '後方：前傾・軌道・腰の突っ込み・頭の上下を計測。カメラは手元の高さ、飛球線の真後ろから。'
        : '正面：体重移動・スウェー・捻転（肩と腰の回転）・頭の左右ブレを計測。カメラはおへその正面から。';
    };
    hint();
    $$('#sv-view button', root).forEach((b) => b.onclick = () => {
      view = b.dataset.v; $$('#sv-view button', root).forEach((x) => x.classList.toggle('on', x === b)); hint();
    });
    const status = (msg, kind = '') => { const el = $('#sv-status', root); el.hidden = !msg; el.textContent = msg || ''; el.className = `status-line ${kind}`; };
    const onFile = async (f) => {
      if (!f) return;
      file = f;
      status(`動画を読み込み中…（${f.name || '動画'}・${(f.size / 1024 / 1024).toFixed(1)}MB）`);
      try { video = await loadVideo(f); }
      catch (e) { console.error(e); status(e.message, 'err'); return; }
      status(`動画を読み込みました（${video.videoWidth}×${video.videoHeight}・${video.duration.toFixed(1)}秒）。範囲を確認して「解析する」を押してください`, 'ok');
      getLandmarker('full').catch(() => {}); // 解析エンジンを先に準備しておく
      const v = $('#sv-video', root); v.src = video.src;
      const d = video.duration;
      const s = $('#sv-s', root), e = $('#sv-e', root);
      s.max = e.max = d.toFixed(2);
      s.value = d > 8 ? Math.max(0, d - 6).toFixed(2) : 0; e.value = d.toFixed(2);
      const upd = () => { if (+s.value >= +e.value - 0.8) s.value = Math.max(0, +e.value - 0.8); $('#sv-s-o', root).textContent = (+s.value).toFixed(1); $('#sv-e-o', root).textContent = (+e.value).toFixed(1); };
      s.oninput = () => { upd(); v.currentTime = +s.value; };
      e.oninput = () => { upd(); v.currentTime = +e.value; };
      upd();
      $('#sv-trim', root).hidden = false;
      $('#sv-trim', root).scrollIntoView({ behavior: 'smooth' });
    };
    $('#sv-file', root).onchange = (e) => onFile(e.target.files[0]);
    $('#sv-cap', root).onchange = (e) => onFile(e.target.files[0]);

    $('#sv-go', root).onclick = async () => {
      if (!video) return;
      if ((await ctx.plan.remaining('swing')) <= 0) { ctx.paywall('swing'); return; }
      const btn = $('#sv-go', root); btn.disabled = true;
      const prog = $('#sv-prog', root); prog.hidden = false;
      const bar = $('.meter span', prog), txt = $('#sv-prog-t', root);
      try {
        txt.textContent = '準備中…';
        const fps = $('#sv-hq', root).checked ? 60 : 30;
        const pose = await extractPose(video, {
          start: +$('#sv-s', root).value, end: +$('#sv-e', root).value, fps,
          onStage: (m) => { txt.textContent = m; },
          onProgress: (p, found) => { bar.style.width = `${Math.round(p * 100)}%`; txt.textContent = `骨格を解析中… ${Math.round(p * 100)}%（人物を検出したコマ ${found}）`; },
        });
        txt.textContent = '数値を計算中…';
        const params = { view, club: $('#sv-club', root).value, handed: ctx.profile.handed || 'R', heightCm: +ctx.profile.heightCm || 170 };
        const analysis = analyzeSwing(pose, params);
        const goal = await ctx.getGoal();
        const report = coachReport(analysis, { goal });
        const keyImages = {};
        for (const ph of ['address', 'top', 'impact', 'finish']) keyImages[ph] = await grabFrame(video, pose.start + analysis.phases[ph].t, 640);
        const entry = await ctx.db.put({
          type: 'swing', vertical: 'golf', date: ctx.ui.today(),
          params, pose, analysis, report, keyImages, thumb: await grabFrame(video, pose.start + analysis.phases.top.t, 160),
          hasVideo: false, videoStart: pose.start,
        });
        if ($('#sv-save', root).checked && file.size < 80 * 1024 * 1024) {
          try { await ctx.db.mediaPut(entry.id, file); entry.hasVideo = true; await ctx.db.put(entry); } catch { toast('端末の空き容量が足りず、動画は保存できませんでした'); }
        }
        ctx.settings.saveVideo = $('#sv-save', root).checked; ctx.saveSettings();
        await ctx.plan.count('swing');
        location.hash = `#/swing/${entry.id}`;
      } catch (e) {
        console.error(e);
        txt.textContent = `⚠ ${e.message || '解析に失敗しました'}`;
        txt.classList.add('err');
        btn.disabled = false;
      }
    };
  };
  return { html, mount };
}

/* ============================== 結果 ============================== */
export async function swingDetail(ctx, id) {
  const e = await ctx.db.get(id);
  if (!e) return { html: '<p>記録が見つかりません</p>' };
  const a = e.analysis, r = e.report;
  const full = ctx.plan.can('fullReport');
  const groups = {};
  for (const m of a.metrics) (groups[m.group] ||= []).push(m);
  const bf = e.ballFlight || {};
  const lh = a.handed === 'L';
  const shapeLabel = (k) => (lh ? SHAPES[k].label.replace(/右/g, '#').replace(/左/g, '右').replace(/#/g, '左') : SHAPES[k].label);

  const issueCard = (it, i, locked) => `
    <article class="issue ${locked ? 'locked-blur' : ''}">
      <header><span class="prio">優先 ${i + 1}</span><h3>${esc(it.title)}</h3></header>
      <dl>
        <dt>原因</dt><dd>${esc(it.why)}</dd>
        <dt>今の球への影響</dt><dd>${esc(it.effect)}</dd>
        <dt>何をどう変える</dt><dd>${esc(it.fix)}</dd>
        <dt>変えるとどうなる</dt><dd class="expect">${esc(it.expected)}</dd>
        <dt>練習量の目安</dt><dd>${it.weeks}週間・週${it.freq}回 ／ 合格ライン：${esc(it.check)}</dd>
      </dl>
      <div class="drills">${it.drills.map((d) => DRILLS[d]).filter(Boolean).map((d) => `<details class="drill"><summary>🏌️ ${esc(d.name)} <span class="muted small">${esc(d.where)}・${esc(d.reps)}</span></summary><p>${esc(d.how)}</p><p class="muted small">道具：${esc(d.tools)}</p></details>`).join('')}</div>
    </article>`;

  const html = `
  <div class="page-head"><a href="#/swing" class="back">‹ 一覧</a><h1>${fmtDate(e.date)} の解析</h1>
    <button class="icon-btn" id="sd-del" aria-label="削除">🗑</button></div>
  <section class="card player-card">
    <div class="player" id="sd-player"><canvas id="sd-cv"></canvas>${e.hasVideo ? '<video id="sd-video" playsinline muted></video>' : ''}</div>
    <input type="range" id="sd-scrub" min="0" max="${e.pose.frames.length - 1}" value="${a.phases.address.i}" step="1" aria-label="コマ送り">
    <div class="row wrap center">
      ${['address', 'top', 'impact', 'finish'].map((p) => `<button class="btn small" data-ph="${p}">${{ address: 'アドレス', top: 'トップ', impact: 'インパクト', finish: 'フィニッシュ' }[p]}</button>`).join('')}
      <button class="btn small" id="sd-play">▶ 再生</button>
      <select id="sd-speed" class="small-sel"><option value="0.25">1/4</option><option value="0.5">1/2</option><option value="1">等速</option></select>
    </div>
    <p class="muted small center">黄色の線＝手元の通り道${a.view === 'dtl' ? '／点線＝アドレス時の基準線' : ''}</p>
  </section>

  <section class="card summary-card">
    <div class="row">${scoreRing(a.score, '総合')}
      <div class="grow"><p class="muted small">${VIEW_LABEL[a.view]}・${esc(CLUBS[a.club]?.label)}・${a.fps}fps</p>
      <p class="headline">${esc(r.headline)}</p>
      ${r.goalNote ? `<p class="small">${esc(r.goalNote)}</p>` : ''}</div></div>
    ${a.warnings.length ? `<ul class="warn-list">${a.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    ${r.strengths.length ? `<p class="small"><b>できていること：</b>${r.strengths.slice(0, 5).map(esc).join('、')}</p>` : ''}
  </section>

  <section class="card">
    <h2>コーチからの課題と処方箋</h2>
    ${r.issues.length ? r.issues.map((it, i) => issueCard(it, i, !full && i > 0)).join('') : '<p>大きな課題は見つかりませんでした。</p>'}
    ${!full && r.issues.length > 1 ? `<div class="unlock"><p>2つ目以降の課題・練習処方・期待できる効果は「プロ」で表示されます。</p><button class="btn primary" data-paywall="fullReport">すべて見る</button></div>` : ''}
    ${full && r.prescription.length ? `<div class="rx"><h3>練習処方（${r.weeks}週間）</h3><p>週 ${r.sessionsPerWeek} 回 × 約 ${r.minutesPerSession} 分。上から順番に、1つの課題が合格ラインに届いたら次へ。</p>
      <a class="btn" href="#/plan">この課題で目標と練習計画を作る</a></div>` : ''}
  </section>

  <section class="card">
    <h2>計測結果</h2>
    ${Object.entries(groups).map(([g, ms]) => `<h3 class="grp">${GROUPS[g] || g}</h3>${ms.map((m) => `
      <div class="metric ${m.status}">
        <div class="metric-top"><span>${esc(m.label)}</span>${m.info ? '' : statusBadge(m.status)}</div>
        <div class="metric-val">${esc(m.display)}</div>
        <div class="muted small">理想：${esc(m.ideal)}${m.detail ? ` ／ ${esc(m.detail)}` : ''}${m.conf ? ` ／ ${CONF_LABEL[m.conf]}` : ''}</div>
      </div>`).join('')}`).join('')}
    <p class="muted small">${a.view === 'dtl' ? '体重移動・スウェー・捻転は「正面」から撮ると計測できます。' : '軌道・前傾・腰の突っ込みは「後方」から撮ると計測できます。'}</p>
  </section>

  <section class="card">
    <h2>球筋・フェース・打ち出し</h2>
    <p class="muted small">フェースの向きや打ち出し角は動画からは見えないため、実際の球筋（または弾道計測器の数値）を入れると判定に加わります。</p>
    <form id="sd-bf" class="grid2">
      <label>球筋<select name="shape"><option value="">選択</option>${Object.keys(SHAPES).map((k) => `<option value="${k}" ${bf.shape === k ? 'selected' : ''}>${esc(shapeLabel(k))}</option>`).join('')}</select></label>
      <label>打ち出しの高さ<select name="launch"><option value="">選択</option>${[['high', '高すぎる'], ['mid', 'ちょうど良い'], ['low', '低い']].map(([v, t]) => `<option value="${v}" ${bf.launch === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>当たり<select name="contact"><option value="">選択</option>${[['good', '芯'], ['thin', 'トップ気味'], ['fat', 'ダフリ気味'], ['toe', 'トゥ寄り'], ['heel', 'ヒール寄り']].map(([v, t]) => `<option value="${v}" ${bf.contact === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <details class="span2"><summary>弾道計測器の数値（任意）</summary><div class="grid2">
        ${[['headSpeed', 'ヘッドスピード m/s'], ['ballSpeed', 'ボール初速 m/s'], ['launchAngle', '打ち出し角 °'], ['faceAngle', 'フェース角 °（＋＝開き）'], ['clubPath', 'クラブパス °（＋＝インアウト）'], ['spin', 'スピン rpm']].map(([k, t]) => `<label>${t}<input name="m_${k}" type="number" step="0.1" inputmode="decimal" value="${esc(bf.monitor?.[k] ?? '')}"></label>`).join('')}
      </div></details>
      <button class="btn primary span2">判定に反映する</button>
    </form>
  </section>

  <section class="card ai-card">
    <h2>AIコーチに詳しく見てもらう</h2>
    <p class="muted small">計測値・静止画4枚・過去の記録・目標をまとめて Claude が分析し、レッスン1回分のアドバイスを作ります。</p>
    <div id="sd-ai">${e.ai ? aiResultHtml(e.ai) : ''}</div>
    <button class="btn primary" id="sd-ai-go">${e.ai ? 'もう一度AIに聞く' : 'AIコーチの分析を見る'}</button>
  </section>

  <section class="card">
    <h2>キーフレーム</h2>
    <div class="keyframes">${['address', 'top', 'impact', 'finish'].map((p) => e.keyImages?.[p] ? `<figure><img src="${e.keyImages[p]}" alt=""><figcaption>${{ address: 'アドレス', top: 'トップ', impact: 'インパクト', finish: 'フィニッシュ' }[p]}</figcaption></figure>` : '').join('')}</div>
  </section>

  <section class="card"><h2>メモ</h2>
    <textarea id="sd-note" rows="3" placeholder="今日の感覚・意識したこと">${esc(e.note || '')}</textarea>
    <button class="btn small" id="sd-note-save">メモを保存</button></section>`;

  const mount = async (root) => {
    /* ---- プレーヤー ---- */
    const cv = $('#sd-cv', root), ctx2 = cv.getContext('2d');
    const W = e.pose.width || 720, H = e.pose.height || 1280;
    const scale = Math.min(1, 900 / Math.max(W, H));
    cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
    $('#sd-player', root).style.aspectRatio = `${W} / ${H}`;
    $('#sd-player', root).style.setProperty('--ar', W / H);
    const vid = $('#sd-video', root);
    if (vid) {
      const blob = await ctx.db.mediaGet(e.id);
      if (blob) vid.src = URL.createObjectURL(blob); else vid.remove();
    }
    const scrub = $('#sd-scrub', root);
    const trailStart = a.overlay.trailStart;
    const draw = (i) => {
      const f = e.pose.frames[i];
      ctx2.clearRect(0, 0, cv.width, cv.height);
      if (!vid?.src) { ctx2.fillStyle = '#0b1612'; ctx2.fillRect(0, 0, cv.width, cv.height); }
      const trail = a.overlay.handsTrail.slice(0, Math.max(0, i - trailStart + 1));
      drawSkeleton(ctx2, f?.lm, cv.width, cv.height, { trail, plane: a.overlay.plane });
    };
    const show = (i) => {
      i = Math.max(0, Math.min(e.pose.frames.length - 1, i));
      scrub.value = i;
      if (vid?.src) {
        const t = (e.videoStart || 0) + e.pose.frames[i].t;
        if (Math.abs(vid.currentTime - t) > 0.02) vid.currentTime = t;
      }
      draw(i);
    };
    scrub.oninput = () => { stop(); show(+scrub.value); };
    $$('[data-ph]', root).forEach((b) => b.onclick = () => { stop(); show(a.phases[b.dataset.ph].i); });
    let playing = null;
    const stop = () => { if (playing) { cancelAnimationFrame(playing); playing = null; $('#sd-play', root).textContent = '▶ 再生'; } };
    $('#sd-play', root).onclick = () => {
      if (playing) { stop(); return; }
      $('#sd-play', root).textContent = '❚❚ 停止';
      const speed = +$('#sd-speed', root).value;
      let i = +scrub.value >= e.pose.frames.length - 1 ? 0 : +scrub.value;
      let last = performance.now();
      const step = (now) => {
        const adv = ((now - last) / 1000) * e.pose.fps * speed;
        if (adv >= 1) { i += Math.floor(adv); last = now; if (i >= e.pose.frames.length) i = 0; show(i); }
        playing = requestAnimationFrame(step);
      };
      playing = requestAnimationFrame(step);
    };
    if (vid) vid.addEventListener('seeked', () => draw(+scrub.value));
    show(a.phases.address.i);

    /* ---- 球筋の反映 ---- */
    $('#sd-bf', root).onsubmit = async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const monitor = {};
      for (const k of ['headSpeed', 'ballSpeed', 'launchAngle', 'faceAngle', 'clubPath', 'spin']) { const v = fd.get(`m_${k}`); if (v !== '') monitor[k] = +v; }
      const ballFlight = { shape: fd.get('shape') || null, launch: fd.get('launch') || null, contact: fd.get('contact') || null, monitor };
      e.ballFlight = ballFlight;
      e.analysis = analyzeSwing(e.pose, { ...e.params, ballFlight });
      e.report = coachReport(e.analysis, { goal: await ctx.getGoal() });
      await ctx.db.put(e);
      toast('判定に反映しました');
      ctx.refresh();
    };

    /* ---- AIコーチ ---- */
    $('#sd-ai-go', root).onclick = async () => {
      const btn = $('#sd-ai-go', root);
      btn.disabled = true; btn.textContent = 'AIコーチが分析中…（30秒〜1分ほど）';
      try {
        const history = (await ctx.db.list({ type: 'swing', vertical: 'golf' })).filter((x) => x.id !== e.id).slice(0, 5)
          .map((x) => ({ date: x.date, score: x.analysis?.score, issues: (x.report?.issues || []).map((i) => i.title) }));
        const p = swingPrompt({ analysis: e.analysis, report: e.report, profile: ctx.profile, history, goal: await ctx.getGoal(), roundSummary: await ctx.roundSummary(), hasImages: !!e.keyImages });
        const content = [];
        if (e.keyImages) for (const ph of ['address', 'top', 'impact', 'finish']) if (e.keyImages[ph]) content.push(dataUrlBlock(e.keyImages[ph]));
        content.push({ type: 'text', text: p.text });
        const res = await ctx.ai.askJSON({ system: p.system, content, schema: SWING_SCHEMA });
        e.ai = { ...res, at: new Date().toISOString() };
        await ctx.db.put(e);
        $('#sd-ai', root).innerHTML = aiResultHtml(e.ai);
        btn.textContent = 'もう一度AIに聞く';
      } catch (err) {
        if (err.paywall) ctx.paywall('byok'); else if (err.settings) { toast(err.message, 4000); location.hash = '#/settings'; } else toast(err.message, 5000);
        btn.textContent = e.ai ? 'もう一度AIに聞く' : 'AIコーチの分析を見る';
      }
      btn.disabled = false;
    };

    $('#sd-note-save', root).onclick = async () => { e.note = $('#sd-note', root).value; await ctx.db.put(e); toast('保存しました'); };
    $('#sd-del', root).onclick = async () => {
      if (!(await confirmBox('この記録を削除しますか？（元に戻せません）', '削除'))) return;
      await ctx.db.del(e.id); await ctx.db.mediaDel(e.id); location.hash = '#/swing';
    };
    return () => stop();
  };
  return { html, mount };
}

export function aiResultHtml(x) {
  return `<div class="ai-result">
    <p class="headline">${esc(x.summary)}</p>
    ${x.strengths?.length ? `<p class="small"><b>良い点：</b>${x.strengths.map(esc).join('、')}</p>` : ''}
    ${x.visualNotes ? `<p class="small"><b>静止画から：</b>${esc(x.visualNotes)}</p>` : ''}
    ${(x.issues || []).sort((a, b) => a.priority - b.priority).map((i) => `<article class="issue"><header><span class="prio">優先 ${i.priority}</span><h3>${esc(i.title)}</h3></header>
      <dl><dt>原因</dt><dd>${esc(i.cause)}</dd><dt>影響</dt><dd>${esc(i.effect)}</dd><dt>変え方</dt><dd>${esc(i.fix)}</dd><dt>期待できる結果</dt><dd class="expect">${esc(i.expected)}</dd><dt>期間</dt><dd>${i.weeks}週間</dd></dl>
      <div class="drills">${(i.drills || []).map((d) => `<details class="drill"><summary>🏌️ ${esc(d.name)} <span class="muted small">${esc(d.where)}・${esc(d.volume)}</span></summary><p>${esc(d.how)}</p></details>`).join('')}</div></article>`).join('')}
    ${x.practicePlan ? `<div class="rx"><h3>練習プラン：${x.practicePlan.weeks}週間・週${x.practicePlan.sessionsPerWeek}回・1回${x.practicePlan.minutesPerSession}分</h3><ul>${x.practicePlan.menu.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div>` : ''}
    ${x.expectedOutcome ? `<p><b>見込める結果：</b>${esc(x.expectedOutcome)}</p>` : ''}
    ${x.nextCheck ? `<p class="small"><b>次に撮って確認：</b>${esc(x.nextCheck)}</p>` : ''}
    ${x.message ? `<p class="coach-msg">${esc(x.message)}</p>` : ''}
    ${x.at ? `<p class="muted small">${fmtDate(x.at)} AIコーチ</p>` : ''}
  </div>`;
}

export { imageBlock };
