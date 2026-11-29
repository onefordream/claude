/* Round analysis — where you're losing strokes, computed from the score you entered
 * hole: { no, par, strokes, putts, tee:'fw'|'left'|'right'|'ob'|'pen'|'' , bunker:bool(greenside bunker), penalties:number, miss:'short'|'long'|'left'|'right'|'' }
 */
import { DRILLS } from './coach-engine.js';

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const ratio = (a, b) => (b ? a / b : null);

// Average figures for each score level (approximate values based on typical amateur data)
const BENCH = [
  { score: 72, fw: 0.62, gir: 0.65, putts: 30, scr: 0.55, sand: 0.45, pen: 0.4, three: 0.7 },
  { score: 80, fw: 0.55, gir: 0.45, putts: 32, scr: 0.38, sand: 0.3, pen: 1.0, three: 1.5 },
  { score: 90, fw: 0.47, gir: 0.24, putts: 34, scr: 0.24, sand: 0.15, pen: 2.0, three: 2.5 },
  { score: 100, fw: 0.40, gir: 0.11, putts: 36, scr: 0.14, sand: 0.08, pen: 3.2, three: 4.0 },
  { score: 115, fw: 0.33, gir: 0.04, putts: 38, scr: 0.07, sand: 0.04, pen: 4.5, three: 5.5 },
];
export function benchmark(score) {
  if (score <= BENCH[0].score) return BENCH[0];
  for (let i = 1; i < BENCH.length; i++) {
    const a = BENCH[i - 1], b = BENCH[i];
    if (score <= b.score) {
      const k = (score - a.score) / (b.score - a.score);
      return Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + (b[key] - a[key]) * k]));
    }
  }
  return BENCH[BENCH.length - 1];
}

export const TEE_LABEL = { fw: 'FWキープ', left: '左ラフ', right: '右ラフ', ob: 'OB', pen: 'ペナルティ', '': '—' };
export const CAT_LABEL = { tee: 'ティーショット', approach: 'セカンド・アプローチショット（パーオン）', short: 'グリーン周り（寄せ・バンカー）', putt: 'パッティング', penalty: 'OB・ペナルティ' };

export function holeAnalysis(h) {
  const strokes = +h.strokes || 0, par = +h.par || 4, putts = +h.putts || 0;
  let pen = +h.penalties || 0;
  if (h.tee === 'ob') pen = Math.max(pen, 1);
  if (h.tee === 'pen') pen = Math.max(pen, 1);
  const toGreen = strokes - putts;
  const gir = strokes > 0 && toGreen <= par - 2;
  const extra = Math.max(0, toGreen - (par - 2) - pen - (h.tee === 'ob' ? 1 : 0));
  const lost = { tee: 0, approach: 0, short: 0, putt: Math.max(0, putts - 2), penalty: pen + (h.tee === 'ob' ? 1 : 0) };
  if (extra > 0) {
    const missFirst = par >= 4 && (h.tee === 'left' || h.tee === 'right');
    lost.tee += missFirst ? 0.5 : 0;
    lost.approach += missFirst ? 0.5 : 1;
    lost.short += extra - 1;
  }
  const upDown = !gir && strokes > 0 && strokes <= par;
  const sandSave = h.bunker ? (strokes <= par || (!gir && putts <= 1)) : null;
  return { strokes, par, putts, gir, upDown, sandSave, lost, over: strokes - par, pen };
}

export function roundStats(round) {
  const holes = (round.holes || []).filter((h) => +h.strokes > 0);
  const A = holes.map((h) => ({ h, a: holeAnalysis(h) }));
  const n = holes.length;
  const sum = (f) => A.reduce((t, x) => t + (f(x) || 0), 0);
  const score = sum((x) => x.a.strokes), par = sum((x) => x.a.par);
  const fwHoles = A.filter((x) => x.a.par >= 4 && x.h.tee);
  const fw = fwHoles.filter((x) => x.h.tee === 'fw').length;
  const girN = A.filter((x) => x.a.gir).length;
  const putts = sum((x) => x.a.putts);
  const missGreen = A.filter((x) => !x.a.gir);
  const scr = missGreen.filter((x) => x.a.upDown).length;
  const bunkers = A.filter((x) => x.h.bunker);
  const sandSaves = bunkers.filter((x) => x.a.sandSave).length;
  const three = A.filter((x) => x.a.putts >= 3).length;
  const one = A.filter((x) => x.a.putts === 1).length;
  const pens = sum((x) => x.a.pen);
  const ob = A.filter((x) => x.h.tee === 'ob').length;
  const dist = { eagle: 0, birdie: 0, par: 0, bogey: 0, double: 0, triple: 0 };
  for (const x of A) {
    const o = x.a.over;
    if (o <= -2) dist.eagle++; else if (o === -1) dist.birdie++; else if (o === 0) dist.par++;
    else if (o === 1) dist.bogey++; else if (o === 2) dist.double++; else dist.triple++;
  }
  const lost = { tee: 0, approach: 0, short: 0, putt: 0, penalty: 0 };
  for (const x of A) for (const k in lost) lost[k] += x.a.lost[k];
  const byPar = {};
  for (const p of [3, 4, 5]) { const s = A.filter((x) => x.a.par === p); byPar[p] = s.length ? { n: s.length, avg: avg(s.map((x) => x.a.strokes)), over: avg(s.map((x) => x.a.over)) } : null; }
  const front = A.filter((x) => +x.h.no <= 9), back = A.filter((x) => +x.h.no > 9);
  const teeMiss = { left: fwHoles.filter((x) => x.h.tee === 'left').length, right: fwHoles.filter((x) => x.h.tee === 'right').length, ob, pen: fwHoles.filter((x) => x.h.tee === 'pen').length };
  const missDir = { short: 0, long: 0, left: 0, right: 0 };
  for (const x of missGreen) if (x.h.miss && missDir[x.h.miss] != null) missDir[x.h.miss]++;
  // Holes right after a double bogey or worse (do you lose strokes in a row?)
  const afterBlow = [];
  for (let i = 1; i < A.length; i++) if (A[i - 1].a.over >= 2) afterBlow.push(A[i].a.over);

  return {
    n, score, par, toPar: score - par,
    scale18: n && n < 18 ? Math.round((score / n) * 18) : score,
    fwPct: ratio(fw, fwHoles.length), fwHoles: fwHoles.length,
    girPct: ratio(girN, n), gir: girN,
    putts, puttsPerHole: ratio(putts, n), puttsGir: avg(A.filter((x) => x.a.gir).map((x) => x.a.putts)),
    three, one, scrPct: ratio(scr, missGreen.length), scrN: missGreen.length,
    sandPct: ratio(sandSaves, bunkers.length), bunkers: bunkers.length,
    pens, ob, dist, lost, byPar, teeMiss, missDir,
    front: front.length ? front.reduce((t, x) => t + x.a.strokes, 0) : null,
    back: back.length ? back.reduce((t, x) => t + x.a.strokes, 0) : null,
    afterBlow: afterBlow.length ? avg(afterBlow) : null,
    holes: A.map((x) => ({ no: x.h.no, ...x.a, tee: x.h.tee })),
  };
}

/** Weakness analysis: compare against the benchmark for your target score and convert into "strokes you can recover" */
export function roundInsights(stats, { target = null } = {}) {
  if (!stats.n) return { weaknesses: [], notes: [] };
  const per18 = 18 / stats.n;
  const goal = target || Math.max(72, stats.scale18 - 10);
  const B = benchmark(goal);
  const gaps = [];
  const g = (cat, label, cur, tgt, strokesPerUnit, unitTxt, fmt) => {
    if (cur == null) return;
    const diff = (tgt - cur) * strokesPerUnit;
    gaps.push({ cat, label, cur, tgt, gain: Math.max(0, diff), fmt, unitTxt });
  };
  g('tee', 'フェアウェイキープ率', stats.fwPct, B.fw, 14 * 0.25 * 1, '', 'pct');
  g('approach', 'パーオン率', stats.girPct, B.gir, 18 * 0.55, '', 'pct');
  g('short', 'リカバリー率（パーオンしなかったホールでパー以上）', stats.scrPct, B.scr, (18 - B.gir * 18) * 0.9, '', 'pct');
  g('putt', 'パット数（18H換算）', stats.putts * per18, B.putts, -1, '打', 'num');
  g('penalty', 'OB・ペナルティ（18H換算）', stats.pens * per18, B.pen, -1.4, '打', 'num');
  if (stats.bunkers) g('short', 'バンカーセーブ率', stats.sandPct, B.sand, stats.bunkers * per18 * 0.8, '', 'pct');
  gaps.sort((a, b) => b.gain - a.gain);

  const lostTotal = Object.values(stats.lost).reduce((a, b) => a + b, 0) || 1;
  const notes = [];
  const L = stats.lost;
  const worst = Object.entries(L).sort((a, b) => b[1] - a[1])[0];
  if (worst && worst[1] > 0) notes.push(`一番打数を失っているのは「${CAT_LABEL[worst[0]]}」で、約 ${worst[1].toFixed(1)} 打（失った打数全体の ${Math.round((worst[1] / lostTotal) * 100)}%）。`);
  if (stats.pens >= 2) notes.push(`OB・ペナルティで約 ${(L.penalty).toFixed(0)} 打ロス。OBが怖いホールは UT・FW で刻むだけでスコアが縮みます。`);
  if (stats.three >= 3) notes.push(`3パットが ${stats.three} 回。ファーストパットを「カップを50cm越える距離」に合わせるだけで 2〜3 打縮みます。`);
  if (stats.front != null && stats.back != null && stats.n === 18 && stats.back - stats.front >= 5) notes.push(`後半に ${stats.back - stats.front} 打崩れています。体力・集中力の配分、昼食後の準備（素振り・パット練習）を見直しましょう。`);
  if (stats.front != null && stats.back != null && stats.n === 18 && stats.front - stats.back >= 5) notes.push(`前半が ${stats.front - stats.back} 打悪いです。スタート前の練習（アプローチとパット10分）で出だしを整えましょう。`);
  if (stats.afterBlow != null && stats.afterBlow >= 1.5) notes.push(`大叩き（ダボ以上）の次のホールも平均 +${stats.afterBlow.toFixed(1)} と崩れが連鎖しています。ミスの後は「次の1打だけ」に集中するルーティンを。`);
  if (stats.byPar[3]?.over >= 1.5) notes.push(`パー3 が平均 +${stats.byPar[3].over.toFixed(1)}。ティーショットの番手選び（大きめの番手でグリーン中央）を見直しましょう。`);
  if (stats.byPar[5] && stats.byPar[5].over >= 1.5) notes.push(`パー5 が平均 +${stats.byPar[5].over.toFixed(1)}。無理に2オンを狙わず、3打目を得意距離で打つ「刻み」が有効です。`);
  const { left, right } = stats.teeMiss;
  if (left + right >= 4) {
    if (right >= left * 2) notes.push(`ティーショットのミスは右が ${right} 回と多く、スライス系のミスが中心です（スイング解析の「軌道」「フェース」と合わせて改善）。`);
    else if (left >= right * 2) notes.push(`ティーショットのミスは左が ${left} 回と多く、引っかけ・フック系が中心です。`);
  }
  const md = stats.missDir;
  if (md.short >= 3 && md.short >= md.long * 2) notes.push(`グリーンを外すのは「手前」が ${md.short} 回。番手を1つ上げる（キャリーで届かせる）のが簡単な改善策です。`);

  const DRILL_BY_CAT = { tee: ['teeTarget', 'safeClub'], approach: ['wedge100', 'faceSquare'], short: ['chipLanding', 'bunkerLine'], putt: ['putt1m', 'puttLadder'], penalty: ['safeClub', 'teeTarget'] };
  const weaknesses = gaps.filter((x) => x.gain >= 0.5).slice(0, 3).map((x) => ({
    ...x, catLabel: CAT_LABEL[x.cat],
    drills: DRILL_BY_CAT[x.cat].map((id) => ({ id, ...DRILLS[id] })),
  }));
  const totalGain = gaps.reduce((a, b) => a + b.gain, 0);
  return { goal, bench: B, gaps, weaknesses, notes, totalGain };
}

/** Aggregate multiple rounds (for trends) */
export function aggregateRounds(rounds) {
  const S = rounds.map((r) => ({ r, s: roundStats(r) })).filter((x) => x.s.n >= 9);
  if (!S.length) return null;
  const m = (f) => avg(S.map((x) => f(x.s)).filter((v) => v != null));
  return {
    rounds: S.length,
    avgScore: m((s) => s.scale18), best: Math.min(...S.map((x) => x.s.scale18)),
    fwPct: m((s) => s.fwPct), girPct: m((s) => s.girPct), putts: m((s) => s.putts * (18 / s.n)),
    scrPct: m((s) => s.scrPct), sandPct: m((s) => s.sandPct), pens: m((s) => s.pens * (18 / s.n)),
    three: m((s) => s.three * (18 / s.n)),
    lost: ['tee', 'approach', 'short', 'putt', 'penalty'].reduce((o, k) => ({ ...o, [k]: m((s) => s.lost[k] * (18 / s.n)) }), {}),
  };
}
