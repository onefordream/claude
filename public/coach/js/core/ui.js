/* 画面部品・小さなヘルパー（フレームワークなし） */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const round = (v, d = 0) => (v == null || Number.isNaN(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
export const pct = (v, d = 0) => (v == null || Number.isNaN(v) ? '—' : `${round(v * 100, d)}%`);
export const fmtDate = (iso) => { if (!iso) return ''; const [y, m, d] = iso.slice(0, 10).split('-'); return `${y}/${+m}/${+d}`; };
export const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let toastTimer;
export function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/** モーダル。html を表示し、[data-close] で閉じる。戻り値の close() でも閉じられる */
export function modal(html, { onMount, wide = false, locked = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true">
    ${locked ? '' : '<button class="icon-btn modal-x" data-close aria-label="閉じる">✕</button>'}${html}</div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  if (!locked) wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  onMount?.(wrap.querySelector('.modal'), close);
  return { el: wrap.querySelector('.modal'), close };
}

export function confirmBox(msg, okLabel = 'OK') {
  return new Promise((resolve) => {
    const m = modal(`<p class="confirm-msg">${esc(msg)}</p>
      <div class="row end"><button class="btn" data-close>キャンセル</button><button class="btn primary" data-ok>${esc(okLabel)}</button></div>`);
    m.el.querySelector('[data-ok]').onclick = () => { m.close(); resolve(true); };
    m.el.parentElement.addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target === m.el.parentElement) resolve(false); });
  });
}

/** 0-100 のスコアリング（円グラフ） */
export function scoreRing(score, label = '', size = 120) {
  const s = score == null ? 0 : clamp(score, 0, 100);
  const r = 46, c = 2 * Math.PI * r;
  const cls = score == null ? 'na' : s >= 75 ? 'good' : s >= 50 ? 'warn' : 'bad';
  return `<div class="ring ${cls}" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="${r}" class="ring-bg"/>
    <circle cx="55" cy="55" r="${r}" class="ring-fg" stroke-dasharray="${(c * s) / 100} ${c}" transform="rotate(-90 55 55)"/></svg>
    <div class="ring-txt"><b>${score == null ? '—' : Math.round(s)}</b><span>${esc(label)}</span></div></div>`;
}

/** シンプルな折れ線グラフ（SVG）。points: [{x:label, y:number}] */
export function lineChart(points, { height = 140, goal = null, invert = false, unit = '', decimals = 0 } = {}) {
  const pts = points.filter((p) => p.y != null && !Number.isNaN(p.y));
  if (pts.length < 2) return `<p class="muted small">データが2件以上になるとグラフが表示されます</p>`;
  const W = 320, H = height, pl = 34, pr = 10, pt = 12, pb = 22;
  const ys = pts.map((p) => p.y).concat(goal != null ? [goal] : []);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi - lo < 1e-6) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const X = (i) => pl + (i * (W - pl - pr)) / (pts.length - 1);
  const Y = (v) => (invert ? pt + ((v - lo) * (H - pt - pb)) / (hi - lo) : H - pb - ((v - lo) * (H - pt - pb)) / (hi - lo));
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  const lbl = (v) => `${round(v, decimals)}${unit}`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="推移グラフ">
    ${ticks.map((t) => `<line x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}" class="grid"/><text x="${pl - 4}" y="${Y(t) + 3}" class="axis" text-anchor="end">${lbl(t)}</text>`).join('')}
    ${goal != null ? `<line x1="${pl}" x2="${W - pr}" y1="${Y(goal)}" y2="${Y(goal)}" class="goal"/><text x="${W - pr}" y="${Y(goal) - 4}" class="axis goal-t" text-anchor="end">目標 ${lbl(goal)}</text>` : ''}
    <path d="${d}" class="line"/>
    ${pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.y)}" r="3.2" class="dot"><title>${esc(p.x)}: ${lbl(p.y)}</title></circle>`).join('')}
    <text x="${pl}" y="${H - 6}" class="axis">${esc(pts[0].x)}</text>
    <text x="${W - pr}" y="${H - 6}" class="axis" text-anchor="end">${esc(pts[pts.length - 1].x)}</text>
  </svg>`;
}

/** 横棒（構成比） items: [{label, value, cls}] */
export function stackBar(items) {
  const total = items.reduce((a, b) => a + (b.value || 0), 0) || 1;
  return `<div class="stack">${items.filter((i) => i.value).map((i) =>
    `<span class="seg-${i.cls}" style="flex:${i.value}" title="${esc(i.label)} ${i.value}"></span>`).join('')}</div>
    <div class="stack-legend">${items.map((i) => `<span><i class="seg-${i.cls}"></i>${esc(i.label)} ${i.value}${i.suffix || ''}${i.showPct ? `（${Math.round((i.value / total) * 100)}%）` : ''}</span>`).join('')}</div>`;
}

export function meter(value01, cls = '') {
  return `<div class="meter ${cls}"><span style="width:${clamp((value01 || 0) * 100, 0, 100)}%"></span></div>`;
}

export function statusBadge(status) {
  const map = { good: ['good', '良好'], warn: ['warn', '要注意'], bad: ['bad', '課題'], na: ['na', '計測外'] };
  const [c, t] = map[status] || map.na;
  return `<span class="badge ${c}">${t}</span>`;
}

export function downloadFile(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
