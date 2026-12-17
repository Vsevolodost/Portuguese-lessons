const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const activityModule = import(pathToFileURL(path.join(__dirname, 'frontend/src/activity.ts')).href);
const domainModule = import(pathToFileURL(path.join(__dirname, 'frontend/src/domain.ts')).href);
const NOW = Date.parse('2026-12-17T12:00:00.000Z');
const DAY = 86400000;

test('activityDay uses the UTC calendar date, including offset boundaries', async () => {
  const { activityDay } = await activityModule;
  assert.equal(activityDay(NOW), '2026-12-17');
  assert.equal(activityDay(Date.parse('2026-12-17T23:30:00-03:00')), '2026-12-18');
  assert.equal(activityDay(Date.parse('2026-12-17T00:30:00+03:00')), '2026-12-16');
});

test('recordActivity creates v2 if needed and counts each recorded attempt on its UTC day', async () => {
  const { recordActivity, activityDay } = await activityModule;
  const u = { name: 'Test' };
  assert.equal(recordActivity(u, NOW), 1);
  assert.equal(recordActivity(u, NOW + 1000), 2);
  assert.equal(u.v2.version, 1);
  assert.equal(u.v2.activity[activityDay(NOW)], 2);
  assert.equal(recordActivity(u, NOW + DAY), 1);
  assert.equal(Object.keys(u.v2.activity).length, 2);
});

test('recordActivity keeps the last 60 UTC days and removes older keys only', async () => {
  const { recordActivity } = await activityModule;
  const u = { v2: { version: 1, lessons: {}, vocabulary: {}, conversations: {}, activity: {
    '2026-10-18': 5, '2026-10-19': 2, '2026-12-17': 1,
  } } };
  recordActivity(u, NOW);
  assert.deepEqual(u.v2.activity, { '2026-10-19': 2, '2026-12-17': 2 });
});

test('weekActivity returns seven UTC days oldest to today with labels and safe counts', async () => {
  const { weekActivity } = await activityModule;
  const user = { v2: { activity: {
    '2026-12-11': 2, '2026-12-12': -2, '2026-12-15': 3,
    '2026-12-16': 'bad', '2026-12-17': 1, '2026-12-18': 100,
  } } };
  const week = weekActivity(user, NOW);
  assert.deepEqual(week.days.map((d) => d.date), [
    '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14',
    '2026-12-15', '2026-12-16', '2026-12-17',
  ]);
  assert.deepEqual(week.days.map((d) => d.label), ['пт', 'сб', 'вс', 'пн', 'вт', 'ср', 'чт']);
  assert.deepEqual(week.days.map((d) => d.count), [2, 0, 0, 0, 3, 0, 1]);
  assert.equal(week.total, 6);
  assert.equal(week.activeDays, 3);
  assert.equal(week.max, 3);
});

test('weekActivity and recordActivity are safe for missing/invalid learner data', async () => {
  const { weekActivity, recordActivity } = await activityModule;
  for (const value of [null, undefined, {}, { v2: {} }]) {
    const week = weekActivity(value, NOW);
    assert.equal(week.days.length, 7);
    assert.equal(week.total, 0);
    assert.equal(week.activeDays, 0);
    assert.equal(week.max, 0);
  }
  const u = { v2: { version: 1, lessons: {}, vocabulary: {}, conversations: {}, activity: { '2026-12-17': 0 } } };
  recordActivity(u, NOW);
  recordActivity(u, NOW);
  assert.equal(u.v2.activity['2026-12-17'], 2);
  const damaged = { v2: { version: 1, lessons: {}, vocabulary: {}, conversations: {}, activity: 'broken' } };
  assert.equal(recordActivity(damaged, NOW), 1);
  assert.deepEqual(damaged.v2.activity, { '2026-12-17': 1 });
  const maxed = { v2: { version: 1, lessons: {}, vocabulary: {}, conversations: {}, activity: { '2026-12-17': Number.MAX_SAFE_INTEGER } } };
  assert.equal(recordActivity(maxed, NOW), Number.MAX_SAFE_INTEGER);
  assert.equal(maxed.v2.activity['2026-12-17'], Number.MAX_SAFE_INTEGER);
});

test('domain.answer records only actual answer writes: wrong, corrected, then ignored duplicate and review write', async () => {
  const { answer } = await domainModule;
  const { activityDay } = await activityModule;
  const u = {};
  answer(u, 'oi', 'k', 'oi', false, false);
  assert.equal(u.v2.activity[activityDay()], 1);
  answer(u, 'oi', 'k', 'oi', true, false);
  assert.equal(u.v2.activity[activityDay()], 2);
  answer(u, 'oi', 'k', 'oi', true, false);
  assert.equal(u.v2.activity[activityDay()], 2, 'already-correct answer is ignored');
  answer(u, 'oi', 'r', 'tudo bem', true, true);
  assert.equal(u.v2.activity[activityDay()], 3, 'review answer is recorded');
});
