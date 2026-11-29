/* Goals and practice plan — distributes time across weaknesses in proportion to how many strokes they cost, and builds a weekly menu */
import { DRILLS } from './coach-engine.js';

const CAT = {
  swing: { label: 'スイング改造', place: '練習場・自宅' },
  tee: { label: 'ティーショット', place: '練習場' },
  approach: { label: 'アイアン・100Y以内', place: '練習場' },
  short: { label: '寄せ・バンカー', place: 'アプローチ練習場' },
  putt: { label: 'パッティング', place: '自宅・練習グリーン' },
  penalty: { label: 'マネジメント（OB回避）', place: 'ラウンド・練習場' },
};
const DEFAULT_DRILLS = { tee: ['teeTarget', 'safeClub'], approach: ['wedge100', 'faceSquare'], short: ['chipLanding', 'bunkerLine'], putt: ['putt1m', 'puttLadder'], penalty: ['safeClub', 'teeTarget'] };

export function weeksUntil(dateStr) {
  if (!dateStr) return 12;
  const d = (new Date(dateStr) - new Date()) / 86400000;
  return Math.max(2, Math.min(52, Math.round(d / 7)));
}

/**
 * @param goal {target:number, deadline:string, hoursPerWeek:number, label?:string}
 * @param ctx  {currentAvg?:number, swingReport?:object, insights?:object}
 */
export function buildPlan(goal, { currentAvg = null, swingReport = null, insights = null } = {}) {
  const weeks = weeksUntil(goal.deadline);
  const minutesWeek = Math.round((goal.hoursPerWeek || 3) * 60);
  const current = currentAvg ?? (goal.target ? goal.target + 10 : null);
  const gap = current != null && goal.target ? Math.max(0, current - goal.target) : null;

  // Weights: strokes recoverable in each category (round analysis) + swing issues
  const w = { swing: 0, tee: 0, approach: 0, short: 0, putt: 0, penalty: 0 };
  for (const x of insights?.gaps || []) w[x.cat] += x.gain;
  const swingIssues = swingReport?.issues || [];
  w.swing += swingIssues.reduce((a, i) => a + 0.6 + i.severity * 1.2, 0);
  // Fall back to defaults when there's no data (swing 35% / short game 25% / putting 25% / tee 15%)
  if (Object.values(w).every((v) => v <= 0.01)) Object.assign(w, { swing: 3.5, short: 2.5, putt: 2.5, tee: 1.5 });
  // Every category gets at least a small share (keeps you from losing your feel)
  for (const k of ['putt', 'short']) w[k] = Math.max(w[k], 0.8);
  const totalW = Object.values(w).reduce((a, b) => a + b, 0);
  const focus = Object.entries(w).filter(([, v]) => v > 0.05)
    .map(([cat, v]) => ({ cat, label: CAT[cat].label, share: v / totalW, minutes: Math.round(((v / totalW) * minutesWeek) / 5) * 5 }))
    .sort((a, b) => b.share - a.share);

  // Drill candidates for each category
  const pool = (cat) => {
    if (cat === 'swing') {
      const ids = [...new Set(swingIssues.flatMap((i) => i.drills))];
      return ids.length ? ids : ['metronome', 'finishHold', 'faceSquare'];
    }
    const fromIns = insights?.weaknesses?.find((x) => x.cat === cat)?.drills?.map((d) => d.id);
    return fromIns?.length ? fromIns : DEFAULT_DRILLS[cat];
  };

  // Decide the number of sessions
  const nSess = minutesWeek <= 120 ? 2 : minutesWeek <= 240 ? 3 : 4;
  const sessions = [];
  const range = focus.filter((f) => ['swing', 'tee', 'approach', 'penalty'].includes(f.cat));
  const green = focus.filter((f) => ['short', 'putt'].includes(f.cat));
  const rangeMin = range.reduce((a, f) => a + f.minutes, 0);
  const greenMin = green.reduce((a, f) => a + f.minutes, 0);
  const nRange = Math.max(1, Math.round((nSess * rangeMin) / (rangeMin + greenMin || 1)));
  const nGreen = Math.max(1, nSess - nRange);
  const mk = (title, place, cats, count) => {
    for (let s = 0; s < count; s++) {
      const items = [];
      for (const f of cats) {
        const mins = Math.round(f.minutes / count / 5) * 5;
        if (mins < 5) continue;
        const ids = pool(f.cat);
        const pick = ids.slice(0, mins >= 25 ? 2 : 1);
        pick.forEach((id) => {
          const m = Math.round(mins / pick.length / 5) * 5 || 5;
          const same = items.find((x) => x.id === id);
          if (same) same.minutes += m; else items.push({ cat: f.cat, id, name: DRILLS[id]?.name || id, minutes: m });
        });
      }
      if (items.length) sessions.push({ title: `${title}${count > 1 ? ` ${s + 1}` : ''}`, place, minutes: items.reduce((a, i) => a + i.minutes, 0), items });
    }
  };
  mk('練習場デー', '練習場', range, nRange);
  mk('ショートゲーム＆パット', '練習グリーン・自宅', green, nGreen);

  // Milestones (check every 4 weeks)
  const milestones = [];
  for (let wk = 4; wk < weeks; wk += 4) {
    milestones.push({ week: wk, score: current != null && gap != null ? Math.round(current - gap * (wk / weeks) * 1.05) : null, text: `${wk}週目：スイングを撮り直して課題の数値を確認・ラウンド1回で数字を比較` });
  }
  milestones.push({ week: weeks, score: goal.target || null, text: `${weeks}週目：目標達成チェック（直近3ラウンドの平均）` });

  // Phases (first half: fundamentals / second half: on-course application)
  const phases = [
    { name: 'フェーズ1：土台づくり', weeks: `1〜${Math.max(1, Math.round(weeks * 0.4))}週`, text: '最優先の課題1つに絞って、ゆっくりした素振り・ハーフスイングで動きを覚える。数値の改善が目的。' },
    { name: 'フェーズ2：実戦スピード', weeks: `${Math.round(weeks * 0.4) + 1}〜${Math.round(weeks * 0.8)}週`, text: 'フルスイング・実際の球数で定着。2つ目の課題とショートゲームの比率を上げる。' },
    { name: 'フェーズ3：スコアにつなげる', weeks: `${Math.round(weeks * 0.8) + 1}〜${weeks}週`, text: 'ラウンドを想定した1球ごとのルーティン練習とマネジメント。ラウンドで数字を確認。' },
  ];

  return {
    createdAt: new Date().toISOString(), weeks, minutesWeek, current, gap,
    perWeekGain: gap != null ? gap / weeks : null,
    focus, sessions, milestones, phases,
    realistic: gap == null ? null : gap / weeks > 1 ? 'hard' : gap / weeks > 0.5 ? 'stretch' : 'ok',
  };
}

export { CAT as PLAN_CATS };
