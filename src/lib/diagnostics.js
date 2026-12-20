// Pure logic for the periodic "診断テスト" (diagnostic test) feature — a
// fixed set of in-studio skill drills the student scores out of 10
// themselves, repeated on a cadence. Kept separate from golfStats.js on
// purpose: these are controlled studio drills, not actual-round stats, so
// the units and benchmarks don't mix with the round-based ability chart.
// The whole point is to give students a concrete, recurring reason to come
// back even when they haven't played a round or had a lesson recently.

export const DIAGNOSTIC_DRILLS = [
  { key: 'driver', label: 'ドライバー 方向性', description: '10球打って、狙った方向(フェアウェイ想定)に打てた本数' },
  { key: 'iron', label: 'アイアン 距離感・方向性', description: '7番アイアンなどで10球打ち、狙った距離・方向に打てた本数' },
  { key: 'approach', label: 'アプローチ', description: '30〜50y想定のアプローチを10球打ち、グリーン(目安円)に乗った本数' },
  { key: 'putting_short', label: 'パッティング(1m)', description: '1mのパットを10球打ち、入った本数' },
  { key: 'putting_long', label: 'パッティング(3m)', description: '3mのパットを10球打ち、1m以内に寄せられた本数' },
];

export const DIAGNOSTIC_MAX_SCORE = 10;

// How many days after the last test before the studio nudges the student
// to take the next one.
export const DIAGNOSTIC_INTERVAL_DAYS = 28;

export function daysBetween(fromDateStr, toDateStr) {
  const from = new Date(`${fromDateStr}T00:00:00Z`);
  const to = new Date(`${toDateStr}T00:00:00Z`);
  return Math.round((to - from) / 86400000);
}

// `lastTestDate` is the most recent diagnostic test's date, or null if the
// student has never taken one.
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

// Converts a diagnostic test's raw per-drill scores (0-10) into the
// {key, label, score} shape renderAbilityRadar() already expects (0-100),
// so the latest diagnostic can reuse that chart without a second renderer.
export function diagnosticRadarItems(scores) {
  return DIAGNOSTIC_DRILLS.filter((d) => scores[d.key] !== undefined && scores[d.key] !== null).map((d) => ({
    key: d.key,
    label: d.label,
    value: scores[d.key],
    score: Math.round((scores[d.key] / DIAGNOSTIC_MAX_SCORE) * 100),
  }));
}
