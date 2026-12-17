const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const schedule = import(pathToFileURL(path.join(__dirname, 'frontend/src/vocabulary-schedule.ts')).href);
const NOW = Date.parse('2026-12-17T12:00:00.000Z');
const DAY = 86400000;

test('first remembered rating schedules one day and reports stage 1', async () => {
  const { nextVocabularyStatus, vocabularyIntervalDays } = await schedule;
  const next = nextVocabularyStatus(undefined, true, NOW);
  assert.equal(next.known, true);
  assert.equal(next.stage, 1);
  assert.equal(next.reviews, 1);
  assert.equal(Date.parse(next.due), NOW + DAY);
  assert.equal(vocabularyIntervalDays(next), 1);
});

test('remembered series grows 1,3,7,14,30 days and caps at 30 while keeping reviews total', async () => {
  const { nextVocabularyStatus, vocabularyIntervalDays } = await schedule;
  let state;
  const expected = [1, 3, 7, 14, 30, 30, 30];
  for (let i = 0; i < expected.length; i++) {
    state = nextVocabularyStatus(state, true, NOW);
    assert.equal(state.stage, Math.min(i + 1, 5));
    assert.equal(vocabularyIntervalDays(state), expected[i]);
    assert.equal(Date.parse(state.due), NOW + expected[i] * DAY);
    assert.equal(state.reviews, i + 1);
  }
});

test('repeat today resets the success series and makes the word due immediately', async () => {
  const { nextVocabularyStatus, vocabularyIntervalDays } = await schedule;
  let state;
  for (let i = 0; i < 3; i++) state = nextVocabularyStatus(state, true, NOW);
  assert.equal(state.stage, 3);
  const lapsed = nextVocabularyStatus(state, false, NOW);
  assert.deepEqual(lapsed, { known: false, reviews: 4, stage: 0, due: new Date(NOW).toISOString() });
  assert.equal(vocabularyIntervalDays(lapsed), null);
  const again = nextVocabularyStatus(lapsed, true, NOW);
  assert.equal(again.stage, 1);
  assert.equal(again.reviews, 5);
  assert.equal(Date.parse(again.due), NOW + DAY);
});

test('legacy known words without stage restart at one day on the next successful rating', async () => {
  const { nextVocabularyStatus, vocabularyIntervalDays } = await schedule;
  const legacy = { known: true, reviews: 7, due: new Date(NOW + 3 * DAY).toISOString() };
  assert.equal(vocabularyIntervalDays(legacy), null);
  const next = nextVocabularyStatus(legacy, true, NOW);
  assert.equal(next.stage, 1);
  assert.equal(next.reviews, 8);
  assert.equal(Date.parse(next.due), NOW + DAY);
  const forLater = nextVocabularyStatus(legacy, false, NOW);
  assert.equal(forLater.known, false);
  assert.equal(forLater.stage, 0);
  assert.equal(forLater.reviews, 8);
});

test('damaged stage/review values are clamped and inputs are not mutated', async () => {
  const { nextVocabularyStatus } = await schedule;
  for (const stage of [-4, 0, NaN, Infinity, 'bad']) {
    const previous = { known: true, reviews: -9, due: 'not-a-date', stage };
    const snapshot = { ...previous };
    const next = nextVocabularyStatus(previous, true, NOW);
    assert.equal(next.stage, 1);
    assert.equal(next.reviews, 1);
    assert.equal(next.due, new Date(NOW + DAY).toISOString());
    assert.deepEqual(previous, snapshot);
  }
  const high = nextVocabularyStatus({ known: true, reviews: 2, due: '', stage: 999 }, true, NOW);
  assert.equal(high.stage, 5);
  assert.equal(high.due, new Date(NOW + 30 * DAY).toISOString());
});
