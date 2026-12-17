const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const metricsModule = import(pathToFileURL(path.join(__dirname, 'frontend/src/learning-metrics.ts')).href);
const NOW = Date.parse('2026-12-17T12:00:00.000Z');
const PAST = new Date(NOW - 1000).toISOString();
const FUTURE = new Date(NOW + 86400000).toISOString();
const lessons = [
  { id: 'a', title: 'A', level: 'Старт', kind: 'lesson', goal: '', minutes: 1 },
  { id: 'b', title: 'B', level: 'Старт', kind: 'lesson', goal: '', minutes: 1 },
  { id: 'c', title: 'C', level: 'Старт', kind: 'lesson', goal: '', minutes: 1 },
  { id: 'd', title: 'D', level: 'Первые фразы', kind: 'lesson', goal: '', minutes: 1 },
];
const answer = (firstCorrect, correct = true) => ({ value: 'x', correct, attempts: 1, at: PAST, firstCorrect });
const user = {
  name: 'Test',
  courseProgress: { 'pt/c': { done: true } },
  v2: {
    lessons: {
      a: {
        index: 10, drafts: {}, tokens: [], startedAt: PAST, completedAt: PAST, reviewedAt: PAST, reviewAt: FUTURE,
        answers: { 0: answer(true), 1: answer(false) },
        reviewAnswers: { 0: answer(true), 1: answer(true), 2: answer(true) },
      },
      b: {
        index: 10, drafts: {}, tokens: [], startedAt: PAST, completedAt: PAST, reviewAt: PAST,
        answers: { 0: answer(true) },
      },
      d: { index: 1, drafts: {}, tokens: [], startedAt: PAST, answers: { 0: answer(true) } },
    },
    vocabulary: {},
    conversations: {},
    speaking: {
      a: { streak: 2, attempts: 3, due: NOW },
      b: { streak: 0, attempts: 1, due: NOW },
    },
  },
};
const vocabulary = {
  a: { known: true, reviews: 1, due: FUTURE },
  b: { known: true, reviews: 2, due: PAST },
  c: { known: false, reviews: 1, due: FUTURE },
  d: { known: true, reviews: 0, due: PAST },
  e: { known: true, reviews: 0, due: 'bad-date' },
  f: { known: true, reviews: 0, due: new Date(NOW).toISOString() },
};

test('learning metrics aggregate answers, reviews, mastery and due dates', async () => {
  const { buildLearningMetrics } = await metricsModule;
  const m = buildLearningMetrics(user, lessons, vocabulary, NOW);
  assert.equal(m.totalLessons, 4);
  assert.equal(m.completed, 3, 'a, b and legacy c');
  assert.equal(m.mastered, 1, 'only a has a clean timed review');
  assert.equal(m.dueReviews, 1, 'b is due; a future, d incomplete, c legacy');
  assert.equal(m.answered, 4);
  assert.equal(m.firstCorrect, 3);
  assert.equal(m.accuracy, 0.75);
  assert.equal(m.reviewAnswered, 3);
  assert.equal(m.reviewFirstCorrect, 3);
  assert.equal(m.reviewAccuracy, 1);
});

test('vocabulary queue counts known and due/unknown words including invalid due dates', async () => {
  const { buildLearningMetrics } = await metricsModule;
  const m = buildLearningMetrics(user, lessons, vocabulary, NOW);
  assert.equal(m.vocabularyTotal, 6);
  assert.equal(m.vocabularyKnown, 5);
  assert.equal(m.vocabularyToReview, 5, 'b, d, f due (now inclusive); c unknown; e invalid due is due');
});

test('speaking metrics use self-assessment attempts and independent streak only', async () => {
  const { buildLearningMetrics } = await metricsModule;
  const m = buildLearningMetrics(user, lessons, vocabulary, NOW);
  assert.equal(m.speakingTopics, 2);
  assert.equal(m.speakingAttempts, 4);
  assert.equal(m.speakingIndependent, 1);
});

test('stage breakdown follows lesson stages and computes accuracy per stage', async () => {
  const { buildLearningMetrics } = await metricsModule;
  const m = buildLearningMetrics(user, lessons, vocabulary, NOW);
  assert.deepEqual(m.stages.map((s) => s.stage), ['Старт', 'Первые фразы']);
  const start = m.stages[0], first = m.stages[1];
  assert.deepEqual(start, {
    stage: 'Старт', total: 3, completed: 3, mastered: 1, due: 1,
    answered: 3, firstCorrect: 2, accuracy: 2 / 3,
    reviewAnswered: 3, reviewFirstCorrect: 3, reviewAccuracy: 1,
  });
  assert.deepEqual(first, {
    stage: 'Первые фразы', total: 1, completed: 0, mastered: 0, due: 0,
    answered: 1, firstCorrect: 1, accuracy: 1,
    reviewAnswered: 0, reviewFirstCorrect: 0, reviewAccuracy: null,
  });
});

test('empty or missing user returns stable zeros and null accuracies', async () => {
  const { buildLearningMetrics } = await metricsModule;
  for (const value of [null, undefined, {}]) {
    const m = buildLearningMetrics(value, lessons, {}, NOW);
    assert.equal(m.totalLessons, 4);
    assert.equal(m.completed, 0);
    assert.equal(m.mastered, 0);
    assert.equal(m.dueReviews, 0);
    assert.equal(m.answered, 0);
    assert.equal(m.accuracy, null);
    assert.equal(m.reviewAccuracy, null);
    assert.equal(m.vocabularyTotal, 0);
    assert.equal(m.speakingAttempts, 0);
    assert.equal(m.stages.length, 2);
    assert.equal(m.stages[0].accuracy, null);
    assert.equal(m.stages[0].total, 3);
  }
});

test('review due boundary is inclusive; invalid or missing reviewAt is not due', async () => {
  const { buildLearningMetrics } = await metricsModule;
  const items = [
    { id: 'now', title: 'Now', level: 'Старт', kind: 'lesson', goal: '', minutes: 1 },
    { id: 'bad', title: 'Bad', level: 'Старт', kind: 'lesson', goal: '', minutes: 1 },
    { id: 'missing', title: 'Missing', level: 'Старт', kind: 'lesson', goal: '', minutes: 1 },
  ];
  const m = buildLearningMetrics({
    v2: {
      lessons: {
        now: { completedAt: PAST, reviewAt: new Date(NOW).toISOString() },
        bad: { completedAt: PAST, reviewAt: 'not-a-date' },
        missing: { completedAt: PAST },
      },
      vocabulary: {}, conversations: {},
    },
  }, items, {}, NOW);
  assert.equal(m.completed, 3);
  assert.equal(m.dueReviews, 1);
  assert.equal(m.stages[0].due, 1);
});

test('legacy foundation completion counts only for guided version 2 with finishedAt', async () => {
  const { buildLearningMetrics } = await metricsModule;
  const items = [
    { id: 'f', title: 'F', level: 'Старт', kind: 'foundation', goal: '', minutes: 1, legacy: { foundation: {} } },
    { id: 'g', title: 'G', level: 'Старт', kind: 'foundation', goal: '', minutes: 1, legacy: { foundation: {} } },
  ];
  const m = buildLearningMetrics({
    courseProgress: {
      'pt/f': { guided: { version: 2, finishedAt: PAST } },
      'pt/g': { guided: { version: 1, finishedAt: PAST } },
    },
    v2: { lessons: {}, vocabulary: {}, conversations: {} },
  }, items, {}, NOW);
  assert.equal(m.completed, 1);
  assert.equal(m.mastered, 0);
  assert.equal(m.dueReviews, 0);
  assert.equal(m.stages[0].completed, 1);
});

test('mastered count rejects missing reviewedAt, fewer than 3 reviews, final error or low first-try ratio', async () => {
  const { buildLearningMetrics } = await metricsModule;
  const items = [{ id: 'x', title: 'X', level: 'Старт', kind: 'lesson', goal: '', minutes: 1 }];
  const base = {
    completedAt: PAST, reviewedAt: PAST, reviewAt: FUTURE,
    reviewAnswers: { 0: answer(true), 1: answer(true), 2: answer(true) },
  };
  const cases = [
    { ...base, reviewedAt: undefined },
    { ...base, reviewAnswers: { 0: answer(true), 1: answer(true) } },
    { ...base, reviewAnswers: { 0: answer(true), 1: answer(true), 2: answer(true, false) } },
    { ...base, reviewAnswers: { 0: answer(true), 1: answer(true), 2: answer(false, true) } },
  ];
  for (const rec of cases) {
    const m = buildLearningMetrics({ v2: { lessons: { x: rec }, vocabulary: {}, conversations: {} } }, items, {}, NOW);
    assert.equal(m.mastered, 0, JSON.stringify(rec));
  }
  const good = buildLearningMetrics({ v2: { lessons: { x: base }, vocabulary: {}, conversations: {} } }, items, {}, NOW);
  assert.equal(good.mastered, 1);
});
