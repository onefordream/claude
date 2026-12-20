// Config-driven definitions for the four diagnostic-test categories, plus
// the pure scoring/level logic behind the 診断テスト (diagnostic test)
// feature. Kept separate from golfStats.js on purpose: these are controlled
// in-studio drills, not actual-round stats, so the units/benchmarks don't
// mix with the round-based ability chart. The whole point is to give
// students a concrete, recurring reason to come back even when they haven't
// played a round or had a lesson recently.
//
// Content, scoring and level bands are kept as plain data/functions here
// (not scattered through server.js/views) so they can be revised later
// without touching the route or UI code.

export const DIAGNOSTIC_CATEGORIES = [
  {
    key: 'driver',
    label: 'ドライバー',
    shortLabel: '飛距離・方向性',
    shots: 10,
    title: 'ドライバー診断',
    criteria: '10球打って、狙った方向(フェアウェイ想定)に打てた本数を測定します。',
  },
  {
    key: 'iron',
    label: 'アイアン',
    shortLabel: '方向性・距離感',
    shots: 10,
    title: 'アイアン診断',
    criteria: '7番アイアンなどで10球打ち、狙った距離・方向に打てた本数を測定します。',
  },
  {
    key: 'approach',
    label: 'アプローチ',
    shortLabel: '寄せの精度',
    shots: 10,
    title: 'アプローチ診断',
    criteria: '30〜50y想定のアプローチを10球打ち、グリーン(目安円)に乗った本数を測定します。',
  },
  {
    key: 'putter',
    label: 'パター',
    shortLabel: '距離感・方向性',
    shots: 10,
    title: 'パター診断',
    criteria: '1mのパットを10球打ち、入った本数を測定します。',
  },
];

// Fixed copy for the "Myオリジナル診断" detail page when a category is
// suggested as the student's current focus. Keyed by category — a simple,
// deterministic stand-in for real AI-authored copy, kept in one place so it
// can be swapped for generated text later without touching the route/view.
export const CUSTOM_CHALLENGE_TEMPLATES = {
  driver: {
    headline: 'ドライバーの方向性を安定させよう',
    description: '狙った方向へ安定して打てるかチェックします。',
    testTitle: 'ドライバー方向性チャレンジ',
    testDescription: 'フェアウェイ想定のエリアに向けて10球。成功した本数を記録しよう。',
  },
  iron: {
    headline: 'アイアンの方向性を安定させよう',
    description: '狙った方向へ安定して打てるかチェックします。',
    testTitle: '7番アイアン方向性チャレンジ',
    testDescription: '目標エリアに向けて10球。成功した本数を記録しよう。',
  },
  approach: {
    headline: 'アプローチの距離感を磨こう',
    description: '寄せの精度を安定させられるかチェックします。',
    testTitle: 'アプローチ距離感チャレンジ',
    testDescription: '30〜50y想定のエリアに向けて10球。グリーンに乗った本数を記録しよう。',
  },
  putter: {
    headline: 'パッティングの安定感を高めよう',
    description: '決めた距離のパットを安定して沈められるかチェックします。',
    testTitle: 'パター距離感チャレンジ',
    testDescription: '1m想定のパットを10球。カップインした本数を記録しよう。',
  },
};

export const INITIAL_SOURCE = 'initial';
export const CUSTOM_SOURCE = 'custom';
export const CATEGORY_SOURCE = 'category';

export function categoryByKey(key) {
  return DIAGNOSTIC_CATEGORIES.find((c) => c.key === key) || null;
}

export function isValidCategoryKey(key) {
  return DIAGNOSTIC_CATEGORIES.some((c) => c.key === key);
}

// How many days after the last test before the studio nudges the student
// to take another one.
export const DIAGNOSTIC_INTERVAL_DAYS = 28;

export function daysBetween(fromDateStr, toDateStr) {
  const from = new Date(`${fromDateStr}T00:00:00Z`);
  const to = new Date(`${toDateStr}T00:00:00Z`);
  return Math.round((to - from) / 86400000);
}

// `lastTestDate` is the most recent diagnostic test's date (any category),
// or null if the student has never taken one.
export function diagnosticDueInfo(lastTestDate, today) {
  if (!lastTestDate) {
    return { due: true, firstTime: true, daysSinceLast: null, daysUntilNext: null };
  }
  const daysSinceLast = daysBetween(lastTestDate, today);
  return {
    due: daysSinceLast >= DIAGNOSTIC_INTERVAL_DAYS,
    firstTime: false,
    daysSinceLast,
    daysUntilNext: Math.max(0, DIAGNOSTIC_INTERVAL_DAYS - daysSinceLast),
  };
}

// Scores are stored as a raw success count out of the drill's shot count,
// but always displayed out of 100 (matching the game-like "LEVEL" framing),
// so every screen converts through this one function.
export function toPercentScore(score, maxScore) {
  return Math.round((score / maxScore) * 100);
}

// Letter-grade bands, highest first — kept as an ordered table so
// thresholds/labels can be tuned later without touching callers. Scores are
// out of 100.
const LEVEL_BANDS = [
  { min: 90, label: 'S' },
  { min: 75, label: 'A' },
  { min: 60, label: 'B' },
  { min: 40, label: 'C' },
  { min: 0, label: 'D' },
];

export function levelForScore(score100) {
  return LEVEL_BANDS.find((b) => score100 >= b.min).label;
}

// Next-goal rule: aim one success better than today, capped at the drill's
// max score. Expressed on the raw (out-of-shots) scale since the goal is
// phrased as "next time, make N/10", not as a percentage.
export function nextGoalScore(score, maxScore) {
  return Math.min(maxScore, score + 1);
}

export function buildResultSummary({ score, maxScore, baselineScore, previousScore }) {
  const score100 = toPercentScore(score, maxScore);
  const baseline100 = baselineScore == null ? null : toPercentScore(baselineScore, maxScore);
  const previous100 = previousScore == null ? null : toPercentScore(previousScore, maxScore);
  return {
    score100,
    baseline100,
    previous100,
    level: levelForScore(score100),
    vsBaseline: baseline100 == null ? null : score100 - baseline100,
    vsPrevious: previous100 == null ? null : score100 - previous100,
    nextGoal: nextGoalScore(score, maxScore),
  };
}

export function averageScore100(score100List) {
  if (!score100List.length) return 0;
  return Math.round(score100List.reduce((sum, s) => sum + s, 0) / score100List.length);
}

// Picks a focus category for the "Myオリジナル診断" feature: the category
// whose latest attempt scored lowest. `latestByCategory` is
// { [categoryKey]: latestTestRow } (rows with at least a numeric `score`).
// Returns null when the student has no diagnostic history yet — they
// should take the 初回診断 first.
//
// NOTE: this is a simple placeholder heuristic for the prototype. A fuller
// version should also weigh lesson/practice record content (e.g. a coach's
// repeated comments about a particular miss), not just the latest score.
export function suggestFocusCategory(latestByCategory) {
  const entries = DIAGNOSTIC_CATEGORIES.map((category) => ({ category, row: latestByCategory[category.key] })).filter(
    (e) => e.row
  );
  if (!entries.length) return null;
  entries.sort((a, b) => a.row.score - b.row.score);
  return entries[0];
}
