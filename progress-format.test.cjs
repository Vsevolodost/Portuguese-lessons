const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const format = import(pathToFileURL(path.join(__dirname, 'frontend/src/progress-format.ts')).href);
const NOW = Date.parse('2026-12-17T12:00:00.000Z');
const DAY = 86400000;
const at = (delta) => new Date(NOW + delta).toISOString();

test('missing and invalid dates produce no label', async () => {
  const { nextReviewLabel } = await format;
  for (const value of [undefined, null, '', 'not-a-date', '2026-13-99', '2026-02-30', '2026-02-29T12:00:00.000Z']) {
    assert.equal(nextReviewLabel(value, NOW), '', String(value));
  }
  assert.equal(nextReviewLabel('2028-02-29T12:00:00.000Z', NOW), 'Следующий повтор через 439 дн.');
});

test('a due or overdue review says it is time to repeat', async () => {
  const { nextReviewLabel } = await format;
  assert.equal(nextReviewLabel(at(0), NOW), 'Пора повторить');
  assert.equal(nextReviewLabel(at(-1), NOW), 'Пора повторить');
  assert.equal(nextReviewLabel(at(-10 * DAY), NOW), 'Пора повторить');
});

test('a review within the next 24 hours is labelled as within 24 hours', async () => {
  const { nextReviewLabel } = await format;
  assert.equal(nextReviewLabel(at(1), NOW), 'Следующий повтор: в течение суток');
  assert.equal(nextReviewLabel(at(6 * 3600000), NOW), 'Следующий повтор: в течение суток');
  assert.equal(nextReviewLabel(at(DAY), NOW), 'Следующий повтор: в течение суток');
});

test('later reviews are rounded up to whole days', async () => {
  const { nextReviewLabel } = await format;
  assert.equal(nextReviewLabel(at(DAY + 1), NOW), 'Следующий повтор через 2 дн.');
  assert.equal(nextReviewLabel(at(3 * DAY), NOW), 'Следующий повтор через 3 дн.');
  assert.equal(nextReviewLabel(at(3 * DAY + 1), NOW), 'Следующий повтор через 4 дн.');
  assert.equal(nextReviewLabel(at(7 * DAY), NOW), 'Следующий повтор через 7 дн.');
  assert.equal(nextReviewLabel(at(30 * DAY), NOW), 'Следующий повтор через 30 дн.');
});

test('the default clock is Date.now and the base day constant is one day', async () => {
  const { nextReviewLabel, DAY_MS } = await format;
  assert.equal(DAY_MS, DAY);
  assert.equal(nextReviewLabel(new Date(Date.now() - 1000).toISOString()), 'Пора повторить');
  assert.match(nextReviewLabel(new Date(Date.now() + 2 * DAY).toISOString()), /через 2 дн\.$/);
});
