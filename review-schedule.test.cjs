const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DAY = 86400000;
const domain = import(pathToFileURL(path.join(__dirname, 'frontend/src/domain.ts')).href);
const lesson = { id: 'x', title: 'Test', level: 'A1', kind: 'lesson', goal: 'Test', minutes: 1 };

function completedLearner(domain, count = 3) {
  const u = {};
  for (let i = 0; i < count; i++) domain.answer(u, 'x', String(i), 'ok', true);
  domain.finish(u, 'x');
  return u;
}

function beginDueReview(domain, u) {
  const r = u.v2.lessons.x;
  r.reviewAt = new Date(Date.now() - 1000).toISOString();
  domain.startReview(u, 'x');
  return r;
}

function answerReview(domain, u, firstTryCorrect) {
  firstTryCorrect.forEach((first, i) => {
    const key = String(i);
    domain.answer(u, 'x', key, 'ok', first, true);
    if (!first) domain.answer(u, 'x', key, 'ok', true, true);
  });
}

function approxDays(iso, expected) {
  const days = (Date.parse(iso) - Date.now()) / DAY;
  assert.ok(Math.abs(days - expected) < 0.001, `expected ~${expected} days, got ${days}`);
}

test('first review is scheduled in one day and finish is idempotent', async () => {
  const d = await domain;
  const u = completedLearner(d);
  const r = u.v2.lessons.x;
  assert.equal(r.reviewStage, 0);
  assert.equal(r.reviewedAt, undefined);
  assert.equal(d.evidence(u, lesson).mastered, false);
  approxDays(r.reviewAt, 1);
  const schedule = r.reviewAt;
  const completedAt = r.completedAt;
  d.finish(u, 'x');
  assert.equal(r.reviewAt, schedule);
  assert.equal(r.completedAt, completedAt);
});

test('successful reviews progress through 3, 7, 14, 30 and then 30 days', async () => {
  const d = await domain;
  const u = completedLearner(d);
  const r = u.v2.lessons.x;
  for (const [index, interval] of [3, 7, 14, 30, 30].entries()) {
    beginDueReview(d, u);
    answerReview(d, u, [true, true, true]);
    d.finishReview(u, 'x', true);
    assert.equal(r.reviewStage, Math.min(index + 1, 4));
    assert.equal(d.evidence(u, lesson).mastered, true);
    assert.equal(typeof r.reviewedAt, 'string');
    approxDays(r.reviewAt, interval);
  }
});

test('2 of 3 correct on the first try fails, resets the streak and returns in one day', async () => {
  const d = await domain;
  const u = completedLearner(d);
  const r = u.v2.lessons.x;
  beginDueReview(d, u);
  answerReview(d, u, [true, false, true]);
  assert.equal(r.reviewAnswers['1'].correct, true);
  assert.equal(r.reviewAnswers['1'].firstCorrect, false);
  d.finishReview(u, 'x', true);
  assert.equal(r.reviewedAt, undefined);
  assert.equal(r.reviewStage, 0);
  assert.equal(d.evidence(u, lesson).mastered, false);
  approxDays(r.reviewAt, 1);

  beginDueReview(d, u);
  answerReview(d, u, [true, true, true]);
  d.finishReview(u, 'x', true);
  assert.equal(r.reviewStage, 1);
  approxDays(r.reviewAt, 3);
});

test('partial or incomplete review never earns mastery and can be finished correctly later', async () => {
  const d = await domain;
  const u = completedLearner(d, 5);
  const r = u.v2.lessons.x;
  beginDueReview(d, u);
  answerReview(d, u, [true, true, true, true, true]);
  d.finishReview(u, 'x', true);
  assert.equal(r.reviewStage, 1);
  assert.equal(d.evidence(u, lesson).mastered, true);

  beginDueReview(d, u);
  const dueAt = r.reviewAt;
  // Begin a new attempt: the previous mastery badge is no longer current.
  assert.equal(r.reviewedAt, undefined);
  for (const key of ['0', '1', '2']) d.answer(u, 'x', key, 'ok', true, true);
  assert.equal(d.evidence(u, lesson).mastered, false);
  d.finishReview(u, 'x', false);
  assert.equal(r.reviewStage, 1);
  assert.equal(r.reviewedAt, undefined);
  assert.equal(r.reviewAt, dueAt);
  assert.equal(d.evidence(u, lesson).mastered, false);

  // "Пройти пропущенные задания": finish the remaining two answers correctly.
  d.answer(u, 'x', '3', 'ok', true, true);
  d.answer(u, 'x', '4', 'ok', true, true);
  d.finishReview(u, 'x', true);
  assert.equal(r.reviewStage, 2);
  assert.equal(d.evidence(u, lesson).mastered, true);
  approxDays(r.reviewAt, 7);
});

test('an uncorrected mistake fails even when first-try accuracy is exactly 80 percent', async () => {
  const d = await domain;
  const u = completedLearner(d, 5);
  const r = u.v2.lessons.x;
  beginDueReview(d, u);
  // Four correct after correction/first try, one remains wrong: 4/5 = 0.8.
  d.answer(u, 'x', '0', 'ok', false, true);
  d.answer(u, 'x', '0', 'ok', true, true);
  for (const key of ['1', '2', '3']) d.answer(u, 'x', key, 'ok', true, true);
  d.answer(u, 'x', '4', 'wrong', false, true);
  // Even an inconsistent "complete" caller cannot turn a final mistake into mastery.
  d.finishReview(u, 'x', true);
  assert.equal(r.reviewedAt, undefined);
  assert.equal(r.reviewStage, 0);
  assert.equal(d.evidence(u, lesson).mastered, false);
  approxDays(r.reviewAt, 1);
});

test('the first-try threshold is inclusive at 80 percent when all final answers are correct', async () => {
  const d = await domain;
  const passing = completedLearner(d, 5);
  beginDueReview(d, passing);
  answerReview(d, passing, [false, true, true, true, true]);
  d.finishReview(passing, 'x', true);
  const passed = passing.v2.lessons.x;
  assert.equal(d.evidence(passing, lesson).mastered, true);
  assert.equal(passed.reviewStage, 1);
  approxDays(passed.reviewAt, 3);

  const failing = completedLearner(d, 4);
  beginDueReview(d, failing);
  answerReview(d, failing, [false, true, true, true]);
  d.finishReview(failing, 'x', true);
  const failed = failing.v2.lessons.x;
  assert.equal(d.evidence(failing, lesson).mastered, false);
  assert.equal(failed.reviewedAt, undefined);
  assert.equal(failed.reviewStage, 0);
  approxDays(failed.reviewAt, 1);
});

test('skipping the whole review does not finalize, earn or reset anything', async () => {
  const d = await domain;
  const u = completedLearner(d);
  const r = u.v2.lessons.x;
  r.reviewAt = new Date(Date.now() - 1000).toISOString();
  const firstDue = r.reviewAt;
  d.finishReview(u, 'x', false);
  assert.equal(r.reviewAt, firstDue);
  assert.equal(r.reviewStage, 0);
  assert.equal(r.reviewedAt, undefined);
  // Even an explicit true cannot finish before any review answer started it.
  d.finishReview(u, 'x', true);
  assert.equal(r.reviewAt, firstDue);
  assert.equal(r.reviewStage, 0);
  assert.equal(r.reviewedAt, undefined);

  beginDueReview(d, u);
  answerReview(d, u, [true, true, true]);
  d.finishReview(u, 'x', true);
  assert.equal(r.reviewStage, 1);
  beginDueReview(d, u);
  const secondDue = r.reviewAt;
  // The new attempt cleared the badge, but skipping it leaves the streak intact.
  assert.equal(r.reviewedAt, undefined);
  d.finishReview(u, 'x', false);
  assert.equal(r.reviewAt, secondDue);
  assert.equal(r.reviewStage, 1);
  assert.equal(r.reviewedAt, undefined);
});

test('legacy records without reviewStage keep prior progress and get 7 days after the next success', async () => {
  const d = await domain;
  const u = completedLearner(d);
  const r = u.v2.lessons.x;
  r.reviewStage = undefined;
  r.reviewedAt = new Date().toISOString();
  const schedule = r.reviewAt;
  d.finish(u, 'x');
  assert.equal(r.reviewStage, 1);
  assert.equal(r.reviewAt, schedule);

  beginDueReview(d, u);
  assert.equal(r.reviewStage, 1);
  assert.equal(r.reviewedAt, undefined);
  answerReview(d, u, [true, true, true]);
  d.finishReview(u, 'x', true);
  assert.equal(r.reviewStage, 2);
  approxDays(r.reviewAt, 7);
});
