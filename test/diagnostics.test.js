import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysBetween,
  diagnosticDueInfo,
  toPercentScore,
  levelForScore,
  nextGoalScore,
  buildResultSummary,
  averageScore100,
  suggestFocusCategory,
  categoryByKey,
  isValidCategoryKey,
  DIAGNOSTIC_CATEGORIES,
  CUSTOM_CHALLENGE_TEMPLATES,
  DIAGNOSTIC_INTERVAL_DAYS,
} from '../src/lib/diagnostics.js';

test('daysBetween counts whole days between two date strings', () => {
  assert.equal(daysBetween('2026-01-01', '2026-01-01'), 0);
  assert.equal(daysBetween('2026-01-01', '2026-01-08'), 7);
});

test('diagnosticDueInfo: never tested is due and marked firstTime', () => {
  const info = diagnosticDueInfo(null, '2026-01-08');
  assert.equal(info.due, true);
  assert.equal(info.firstTime, true);
  assert.equal(info.daysSinceLast, null);
});

test('diagnosticDueInfo: not due before the interval elapses, due at/after it', () => {
  const notYet = diagnosticDueInfo('2026-01-01', '2026-01-10');
  assert.equal(notYet.due, false);
  assert.equal(notYet.daysSinceLast, 9);
  assert.equal(notYet.daysUntilNext, DIAGNOSTIC_INTERVAL_DAYS - 9);

  const atBoundary = diagnosticDueInfo('2026-01-01', '2026-01-29');
  assert.equal(daysBetween('2026-01-01', '2026-01-29'), DIAGNOSTIC_INTERVAL_DAYS);
  assert.equal(atBoundary.due, true);
  assert.equal(atBoundary.daysUntilNext, 0);
});

test('toPercentScore converts a raw count to a 0-100 scale', () => {
  assert.equal(toPercentScore(6, 10), 60);
  assert.equal(toPercentScore(10, 10), 100);
  assert.equal(toPercentScore(0, 10), 0);
});

test('levelForScore buckets 0-100 scores into S/A/B/C/D bands', () => {
  assert.equal(levelForScore(39), 'D');
  assert.equal(levelForScore(40), 'C');
  assert.equal(levelForScore(59), 'C');
  assert.equal(levelForScore(60), 'B');
  assert.equal(levelForScore(65), 'B');
  assert.equal(levelForScore(74), 'B');
  assert.equal(levelForScore(75), 'A');
  assert.equal(levelForScore(89), 'A');
  assert.equal(levelForScore(90), 'S');
  assert.equal(levelForScore(100), 'S');
});

test('nextGoalScore aims one better, capped at max (raw scale)', () => {
  assert.equal(nextGoalScore(5, 10), 6);
  assert.equal(nextGoalScore(10, 10), 10);
});

test('buildResultSummary converts to percent, computes level and percent-point diffs', () => {
  const noHistory = buildResultSummary({ score: 6, maxScore: 10, baselineScore: null, previousScore: null });
  assert.equal(noHistory.score100, 60);
  assert.equal(noHistory.level, 'B');
  assert.equal(noHistory.vsBaseline, null);
  assert.equal(noHistory.vsPrevious, null);
  assert.equal(noHistory.nextGoal, 7);

  // Matches the mockup's example: today 90 (S), baseline 70 (+20), previous 80 (+10).
  const withHistory = buildResultSummary({ score: 9, maxScore: 10, baselineScore: 7, previousScore: 8 });
  assert.equal(withHistory.score100, 90);
  assert.equal(withHistory.level, 'S');
  assert.equal(withHistory.vsBaseline, 20);
  assert.equal(withHistory.vsPrevious, 10);
});

test('averageScore100 averages and rounds; empty list is 0', () => {
  assert.equal(averageScore100([60, 70, 50, 80]), 65);
  assert.equal(averageScore100([]), 0);
});

test('suggestFocusCategory picks the lowest-scoring category, null with no history', () => {
  assert.equal(suggestFocusCategory({}), null);

  const latestByCategory = {
    driver: { score: 8, max_score: 10 },
    iron: { score: 3, max_score: 10 },
    approach: { score: 6, max_score: 10 },
  };
  const picked = suggestFocusCategory(latestByCategory);
  assert.equal(picked.category.key, 'iron');
  assert.equal(picked.row.score, 3);
});

test('categoryByKey / isValidCategoryKey cover all four categories, each with a challenge template', () => {
  assert.equal(DIAGNOSTIC_CATEGORIES.length, 4);
  for (const c of DIAGNOSTIC_CATEGORIES) {
    assert.equal(isValidCategoryKey(c.key), true);
    assert.equal(categoryByKey(c.key).key, c.key);
    assert.ok(CUSTOM_CHALLENGE_TEMPLATES[c.key]);
  }
  assert.equal(isValidCategoryKey('nonexistent'), false);
  assert.equal(categoryByKey('nonexistent'), null);
});
