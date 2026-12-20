import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysBetween,
  diagnosticDueInfo,
  diagnosticRadarItems,
  DIAGNOSTIC_DRILLS,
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

test('diagnosticDueInfo: not due before the interval elapses', () => {
  const info = diagnosticDueInfo('2026-01-01', '2026-01-10');
  assert.equal(info.due, false);
  assert.equal(info.daysSinceLast, 9);
  assert.equal(info.daysUntilNext, DIAGNOSTIC_INTERVAL_DAYS - 9);
});

test('diagnosticDueInfo: due exactly at and past the interval', () => {
  const dueAtBoundary = diagnosticDueInfo('2026-01-01', '2026-01-29');
  assert.equal(daysBetween('2026-01-01', '2026-01-29'), DIAGNOSTIC_INTERVAL_DAYS);
  assert.equal(dueAtBoundary.due, true);
  assert.equal(dueAtBoundary.daysUntilNext, 0);

  const pastBoundary = diagnosticDueInfo('2026-01-01', '2026-03-01');
  assert.equal(pastBoundary.due, true);
  assert.equal(pastBoundary.daysUntilNext, 0);
});

test('diagnosticRadarItems maps 0-10 drill scores to 0-100 and skips missing drills', () => {
  const scores = { driver: 7, iron: 10 };
  const items = diagnosticRadarItems(scores);
  assert.equal(items.length, 2);
  const driver = items.find((i) => i.key === 'driver');
  assert.equal(driver.score, 70);
  assert.equal(driver.value, 7);
  const iron = items.find((i) => i.key === 'iron');
  assert.equal(iron.score, 100);

  const missingKeys = items.map((i) => i.key);
  for (const d of DIAGNOSTIC_DRILLS) {
    if (!(d.key in scores)) assert.equal(missingKeys.includes(d.key), false);
  }
});
