import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysBetween,
  diagnosticDueInfo,
  levelForScore,
  nextGoalScore,
  buildResultSummary,
  suggestFocusCategory,
  categoryByKey,
  isValidCategoryKey,
  DIAGNOSTIC_CATEGORIES,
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

test('levelForScore buckets 0-10 scores into bands', () => {
  assert.equal(levelForScore(0), '初級');
  assert.equal(levelForScore(3), '初級');
  assert.equal(levelForScore(4), '中級');
  assert.equal(levelForScore(6), '中級');
  assert.equal(levelForScore(7), '上級');
  assert.equal(levelForScore(8), '上級');
  assert.equal(levelForScore(9), 'エキスパート');
  assert.equal(levelForScore(10), 'エキスパート');
});

test('nextGoalScore aims one better, capped at max', () => {
  assert.equal(nextGoalScore(5, 10), 6);
  assert.equal(nextGoalScore(10, 10), 10);
});

test('buildResultSummary computes level and diffs, treating missing history as null', () => {
  const noHistory = buildResultSummary({ score: 6, maxScore: 10, baselineScore: null, previousScore: null });
  assert.equal(noHistory.level, '中級');
  assert.equal(noHistory.vsBaseline, null);
  assert.equal(noHistory.vsPrevious, null);
  assert.equal(noHistory.nextGoal, 7);

  const withHistory = buildResultSummary({ score: 8, maxScore: 10, baselineScore: 5, previousScore: 6 });
  assert.equal(withHistory.vsBaseline, 3);
  assert.equal(withHistory.vsPrevious, 2);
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

test('categoryByKey / isValidCategoryKey cover all four categories', () => {
  assert.equal(DIAGNOSTIC_CATEGORIES.length, 4);
  for (const c of DIAGNOSTIC_CATEGORIES) {
    assert.equal(isValidCategoryKey(c.key), true);
    assert.equal(categoryByKey(c.key).key, c.key);
  }
  assert.equal(isValidCategoryKey('nonexistent'), false);
  assert.equal(categoryByKey('nonexistent'), null);
});
