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
    shots: 10,
    title: 'ドライバー診断',
    successLabel: 'フェアウェイキープ',
    criteria: '10球打って、狙った方向(フェアウェイ想定)に打てた本数を測定します。',
  },
  {
    key: 'iron',
    label: 'アイアン',
    shots: 10,
    title: 'アイアン診断',
    successLabel: '距離・方向OK',
    criteria: '7番アイアンなどで10球打ち、狙った距離・方向に打てた本数を測定します。',
  },
  {
    key: 'approach',
    label: 'アプローチ',
    shots: 10,
    title: 'アプローチ診断',
    successLabel: 'グリーンオン',
    criteria: '30〜50y想定のアプローチを10球打ち、グリーン(目安円)に乗った本数を測定します。',
  },
  {
    key: 'putter',
    label: 'パター',
    shots: 10,
    title: 'パター診断',
    successLabel: 'カップイン',
    criteria: '1mのパットを10球打ち、入った本数を測定します。',
  },
];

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

// Level bands, lowest first — an ordered table so thresholds/labels can be
// tuned later without touching callers. Scores are out of 10.
const LEVEL_BANDS = [
  { max: 3, label: '初級' },
  { max: 6, label: '中級' },
  { max: 8, label: '上級' },
  { max: Infinity, label: 'エキスパート' },
];

export function levelForScore(score) {
  return LEVEL_BANDS.find((b) => score <= b.max).label;
}

// Next-goal rule: aim one success better than today, capped at the drill's
// max score.
export function nextGoalScore(score, maxScore) {
  return Math.min(maxScore, score + 1);
}

export function buildResultSummary({ score, maxScore, baselineScore, previousScore }) {
  return {
    level: levelForScore(score),
    vsBaseline: baselineScore == null ? null : score - baselineScore,
    vsPrevious: previousScore == null ? null : score - previousScore,
    nextGoal: nextGoalScore(score, maxScore),
  };
}

// Picks a focus category for the "Myオリジナル診断" card: the category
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
