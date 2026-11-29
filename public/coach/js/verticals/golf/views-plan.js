/* Goals and practice plan screen */
import { esc, fmtDate, toast, lineChart, meter, modal, $, $$ } from '../../core/ui.js';
import { buildPlan, weeksUntil } from './planner.js';
import { roundStats, roundInsights, aggregateRounds } from './round-stats.js';
import { DRILLS } from './coach-engine.js';

export const weekKey = (d = new Date()) => {
  const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
  return x.toISOString().slice(0, 10);
};

async function context(ctx) {
  const rounds = (await ctx.db.list({ type: 'round', vertical: 'golf' })).filter((r) => r.status !== 'draft');
  const agg = aggregateRounds(rounds.slice(0, 5));
  const lastSwing = (await ctx.db.list({ type: 'swing', vertical: 'golf' }))[0];
  const goal = await ctx.getGoal();
  let insights = null;
  if (rounds.length) {
    // Combine the last 3 rounds to compute recoverable strokes
    const merged = rounds.slice(0, 3).map((r) => roundInsights(roundStats(r), { target: goal?.target }));
    const byCat = {};
    for (const ins of merged) for (const g of ins.gaps) { (byCat[g.label] ||= { ...g, gain: 0 }).gain += g.gain / merged.length; }
    insights = { gaps: Object.values(byCat), weaknesses: merged[0].weaknesses };
  }
  return { rounds, agg, lastSwing, goal, insights };
}

export async function planView(ctx) {
  const { rounds, agg, lastSwing, goal, insights } = await context(ctx);
  if (!ctx.plan.can('planner')) {
    return { html: `<div class="page-head"><h1>目標・練習</h1></div>
      <section class="card teaser"><h2>目標から逆算した練習計画</h2>
      <p>「いつまでに・スコアいくつ」を決めると、スイング解析とラウンドの弱点から、毎週の練習メニュー・時間配分・中間目標を自動で組み立てます。練習の記録で達成度も見える化します。</p>
      <ul class="check-list"><li>弱点ごとに縮められる打数を計算して時間を配分</li><li>週ごとの練習メニュー（自宅・練習場・グリーン）</li><li>4週間ごとの中間目標と振り返り</li><li>練習記録と継続率</li></ul>
      <button class="btn primary" data-paywall="planner">プロで使う</button></section>
      ${practiceSection(ctx, await ctx.db.list({ type: 'practice', vertical: 'golf' }))}`, mount: (root) => mountPractice(ctx, root) };
  }
  const plan = await ctx.db.kvGet('golf:plan');
  const wk = weekKey();
  const done = await ctx.db.kvGet(`golf:done:${wk}`, {});
  const practices = await ctx.db.list({ type: 'practice', vertical: 'golf' });
  const weekMin = practices.filter((p) => p.date >= wk).reduce((a, p) => a + (+p.minutes || 0), 0);
  const pts = [...rounds].reverse().map((r) => { const s = roundStats(r); return { x: fmtDate(r.date).slice(5), y: s.n >= 9 ? s.scale18 : null }; });

  const html = `
  <div class="page-head"><h1>目標・練習</h1><button class="btn" id="pl-goal">${goal ? '目標を変更' : '目標を設定'}</button></div>
  ${goal ? `<section class="card goal-card">
    <p class="muted small">目標</p>
    <h2 class="goal-title">${esc(goal.label || `スコア ${goal.target} を出す`)}</h2>
    <p>期限 ${fmtDate(goal.deadline)}（あと ${weeksUntil(goal.deadline)} 週）・週 ${goal.hoursPerWeek} 時間</p>
    ${agg ? `<p>現在の平均 <b>${agg.avgScore.toFixed(1)}</b> → 目標 <b>${goal.target}</b>（あと ${Math.max(0, agg.avgScore - goal.target).toFixed(1)} 打）</p>` : '<p class="muted small">ラウンドを記録すると現在地との差が分かります。</p>'}
    ${lineChart(pts, { goal: goal.target, invert: true })}
  </section>` : `<section class="card"><p>まずは目標を決めましょう。「いつまでに・スコアいくつ」を入れるだけで、記録から練習計画を作ります。</p><button class="btn primary" id="pl-goal2">目標を設定する</button></section>`}

  ${plan ? `<section class="card">
    <div class="row"><h2 class="grow">今週の練習メニュー</h2><button class="btn small" id="pl-rebuild">最新の記録で作り直す</button></div>
    <p class="muted small">今週の練習 ${weekMin} 分 ／ 計画 ${plan.minutesWeek} 分</p>
    ${meter(weekMin / (plan.minutesWeek || 1))}
    ${plan.sessions.map((s, si) => `<div class="session"><h3>${esc(s.title)} <span class="muted small">${esc(s.place)}・約${s.minutes}分</span></h3>
      ${s.items.map((it, ii) => { const k = `${si}-${ii}`; const d = DRILLS[it.id]; return `<label class="todo"><input type="checkbox" data-done="${k}" ${done[k] ? 'checked' : ''}><span><b>${esc(it.name)}</b> <span class="muted small">${it.minutes}分・${esc(d?.reps || '')}</span>${d ? `<br><span class="small muted">${esc(d.how)}</span>` : ''}</span></label>`; }).join('')}</div>`).join('')}
  </section>
  <section class="card">
    <h2>時間配分（弱点の大きさで自動計算）</h2>
    ${plan.focus.map((f) => `<div class="focus-row"><span>${esc(f.label)}</span>${meter(f.share)}<b>${Math.round(f.share * 100)}%</b><span class="muted small">週${f.minutes}分</span></div>`).join('')}
    ${plan.realistic === 'hard' ? '<p class="warn-text">⚠ 1週間あたり1打以上縮める計画です。期限を延ばすか、練習時間を増やすと現実的になります。</p>' : plan.realistic === 'stretch' ? '<p class="small">少し背伸びした目標です。計画通り続ければ届く範囲です。</p>' : ''}
  </section>
  <section class="card">
    <h2>ロードマップ</h2>
    ${plan.phases.map((p) => `<div class="phase"><b>${esc(p.name)}</b> <span class="muted small">${esc(p.weeks)}</span><p class="small">${esc(p.text)}</p></div>`).join('')}
    <h3>中間目標</h3><ul class="timeline">${plan.milestones.map((m) => `<li><b>${m.week}週目${m.score ? `：平均 ${m.score}` : ''}</b><br><span class="small">${esc(m.text)}</span></li>`).join('')}</ul>
  </section>` : goal ? `<section class="card"><button class="btn primary wide" id="pl-rebuild">練習計画を作る</button></section>` : ''}
  ${practiceSection(ctx, practices)}`;

  const mount = (root) => {
    const openGoal = () => goalForm(ctx, goal, agg);
    $('#pl-goal', root)?.addEventListener('click', openGoal);
    $('#pl-goal2', root)?.addEventListener('click', openGoal);
    $('#pl-rebuild', root)?.addEventListener('click', async () => {
      const g = await ctx.getGoal(); if (!g) { openGoal(); return; }
      const p = buildPlan(g, { currentAvg: agg?.avgScore ?? null, swingReport: lastSwing?.report, insights });
      await ctx.db.kvSet('golf:plan', p);
      await ctx.db.put({ type: 'note', vertical: 'golf', date: ctx.ui.today(), title: '練習計画を作成', text: `${p.weeks}週間・週${Math.round(p.minutesWeek / 60 * 10) / 10}時間。重点：${p.focus.slice(0, 3).map((f) => f.label).join('、')}`, auto: true });
      toast('練習計画を作りました'); ctx.refresh();
    });
    $$('[data-done]', root).forEach((c) => c.onchange = async () => {
      const d = await ctx.db.kvGet(`golf:done:${wk}`, {}); d[c.dataset.done] = c.checked; await ctx.db.kvSet(`golf:done:${wk}`, d);
    });
    mountPractice(ctx, root);
  };
  return { html, mount };
}

function goalForm(ctx, goal, agg) {
  const d = new Date(); d.setMonth(d.getMonth() + 3);
  const g = goal || { target: agg ? Math.max(72, Math.round(agg.avgScore - 8)) : 99, deadline: d.toISOString().slice(0, 10), hoursPerWeek: 3, label: '' };
  const m = modal(`<h2>目標を設定</h2>
    <form id="gf" class="grid2">
      <label>目標スコア（18H）<input name="target" type="number" min="60" max="150" value="${g.target}" required inputmode="numeric"></label>
      <label>期限<input name="deadline" type="date" value="${g.deadline}" required></label>
      <label>練習できる時間（週・時間）<input name="hours" type="number" min="0.5" max="30" step="0.5" value="${g.hoursPerWeek}" inputmode="decimal"></label>
      <label>目標の言葉（任意）<input name="label" value="${esc(g.label || '')}" placeholder="例：秋のコンペで100切り"></label>
      ${agg ? `<p class="span2 small muted">現在の平均スコア ${agg.avgScore.toFixed(1)}（直近 ${agg.rounds} ラウンド）</p>` : ''}
      <button class="btn primary span2">保存して計画を作る</button></form>`);
  $('#gf', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const ng = { target: +fd.get('target'), deadline: fd.get('deadline'), hoursPerWeek: +fd.get('hours') || 3, label: fd.get('label').trim(), startAvg: agg?.avgScore ?? null, setAt: new Date().toISOString() };
    await ctx.db.kvSet('golf:goal', ng);
    await ctx.db.put({ type: 'note', vertical: 'golf', date: ctx.ui.today(), title: '目標を設定', text: `${ng.label || `スコア ${ng.target}`}（期限 ${fmtDate(ng.deadline)}）`, auto: true });
    const { agg: a2, lastSwing, insights } = await context(ctx);
    await ctx.db.kvSet('golf:plan', buildPlan(ng, { currentAvg: a2?.avgScore ?? null, swingReport: lastSwing?.report, insights }));
    m.close(); toast('目標と練習計画を保存しました'); ctx.refresh();
  };
}

function practiceSection(ctx, practices) {
  return `<section class="card">
    <div class="row"><h2 class="grow">練習記録</h2><button class="btn small primary" id="pr-add">＋ 記録する</button></div>
    ${practices.slice(0, 8).map((p) => `<div class="row-item static"><div class="grow"><b>${fmtDate(p.date)} ・ ${p.minutes}分</b><span class="muted small">${esc(p.place || '')} ${esc((p.items || []).map((i) => DRILLS[i]?.name || i).join('、'))}</span>${p.text ? `<span class="small">${esc(p.text)}</span>` : ''}</div><span>${'★'.repeat(p.feel || 0)}</span></div>`).join('') || '<p class="muted small">練習したら記録しましょう。継続が見える化されます。</p>'}
  </section>`;
}

function mountPractice(ctx, root) {
  $('#pr-add', root)?.addEventListener('click', () => practiceForm(ctx));
}

export async function practiceForm(ctx) {
  const plan = await ctx.db.kvGet('golf:plan');
  const suggest = [...new Set((plan?.sessions || []).flatMap((s) => s.items.map((i) => i.id)))];
  const ids = suggest.length ? suggest : Object.keys(DRILLS).slice(0, 10);
  const m = modal(`<h2>練習を記録</h2><form id="pf" class="grid2">
    <label>日付<input type="date" name="date" value="${ctx.ui.today()}"></label>
    <label>時間（分）<input type="number" name="minutes" value="60" min="5" step="5" inputmode="numeric"></label>
    <label class="span2">場所<select name="place"><option>練習場</option><option>自宅</option><option>アプローチ・パター練習場</option><option>ラウンド</option><option>レッスン</option></select></label>
    <fieldset class="span2"><legend class="small muted">やったドリル</legend><div class="chips multi">${ids.map((id) => `<label><input type="checkbox" name="items" value="${id}"><span>${esc(DRILLS[id]?.name || id)}</span></label>`).join('')}</div></fieldset>
    <label class="span2">手ごたえ<select name="feel"><option value="3">★★★ 普通</option><option value="5">★★★★★ とても良い</option><option value="4">★★★★ 良い</option><option value="2">★★ いまいち</option><option value="1">★ 悪い</option></select></label>
    <label class="span2">メモ<textarea name="text" rows="3" placeholder="気づいたこと・できたこと"></textarea></label>
    <button class="btn primary span2">保存</button></form>`);
  $('#pf', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await ctx.db.put({ type: 'practice', vertical: 'golf', date: fd.get('date'), minutes: +fd.get('minutes'), place: fd.get('place'), items: fd.getAll('items'), feel: +fd.get('feel'), text: fd.get('text').trim() });
    m.close(); toast('練習を記録しました'); ctx.refresh();
  };
}
