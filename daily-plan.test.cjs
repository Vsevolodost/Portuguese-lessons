const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const planModule = import(pathToFileURL(path.join(__dirname, 'frontend/src/daily-plan.ts')).href);
const NOW = Date.parse('2026-12-17T12:00:00.000Z');
const PAST = new Date(NOW - 60000).toISOString();
const FUTURE = new Date(NOW + 86400000).toISOString();
const PAST_MS = NOW - 60000, FUTURE_MS = NOW + 86400000;
const lessons = [
  { id: 'a', title: 'Приветствие', goal: 'Поздороваться и представить себя.', minutes: 7, level: 'Старт', kind: 'lesson' },
  { id: 'b', title: 'В кафе', goal: 'Заказать еду и напиток.', minutes: 9, level: 'Повседневная жизнь', kind: 'lesson' },
  { id: 'c', title: 'Разговор по телефону', goal: 'Назначить встречу по телефону.', minutes: 8, level: 'Самостоятельность', kind: 'lesson' },
];

test('daily plan orders due reviews oldest first, next lesson, words and speaking', async () => {
  const { buildDailyPlan } = await planModule;
  const user = {
    v2: {
      lessons: { a: { startedAt: PAST, completedAt: PAST, reviewAt: PAST } },
      speaking: { a: { due: PAST_MS, streak: 0, attempts: 1 } },
      vocabulary: {}, conversations: {},
    },
  };
  const vocabulary = {
    w1: { known: true, due: PAST, reviews: 1 },
    w2: { known: true, due: FUTURE, reviews: 1 },
    w3: { known: false, due: FUTURE, reviews: 1 },
    w4: { known: true, due: 'bad-date', reviews: 0 },
  };
  const before = JSON.stringify({ user, lessons, vocabulary });
  const plan = buildDailyPlan(user, lessons, vocabulary, NOW);
  assert.deepEqual(plan.tasks.map((t) => t.kind), ['review', 'lesson', 'words', 'speaking']);
  assert.equal(plan.dueReviews, 1);
  assert.equal(plan.dueWords, 3);
  assert.equal(plan.speakingDue, 1);
  assert.equal(plan.hasNextLesson, true);
  assert.deepEqual(plan.tasks[0], {
    kind: 'review', kicker: 'Повторение', title: 'Вернуться к темам',
    detail: 'Плановый повтор: 1 тема. Начни с «Приветствие».',
    href: '/lesson/a?review=1', minutes: 7,
  });
  assert.deepEqual(plan.tasks[1], {
    kind: 'lesson', kicker: 'Следующее занятие', title: 'В кафе',
    detail: 'Заказать еду и напиток.', href: '/lesson/b', minutes: 9,
  });
  assert.equal(plan.tasks[2].detail, '3 слова в очереди на повтор.');
  assert.equal(plan.tasks[2].href, '/dictionary');
  assert.equal(plan.tasks[2].minutes, null);
  assert.equal(plan.tasks[3].detail, 'Пора потренировать речь: «Приветствие».');
  assert.equal(plan.tasks[3].href, '/speak/a');
  assert.equal(plan.tasks[3].minutes, null);
  assert.equal(JSON.stringify({ user, lessons, vocabulary }), before, 'inputs are not mutated');
});

test('an explicitly current unfinished lesson is offered as continue, not as a new lesson', async () => {
  const { buildDailyPlan } = await planModule;
  const user = {
    v2: {
      current: 'b',
      lessons: {
        a: { startedAt: PAST, completedAt: PAST },
        b: { startedAt: PAST },
      },
      speaking: { a: { due: FUTURE_MS, streak: 1, attempts: 1 } }, vocabulary: {}, conversations: {},
    },
  };
  const plan = buildDailyPlan(user, lessons, {}, NOW);
  assert.deepEqual(plan.tasks.map((t) => t.kind), ['lesson']);
  assert.equal(plan.tasks[0].kicker, 'Продолжить занятие');
  assert.equal(plan.tasks[0].href, '/lesson/b');
  assert.equal(plan.tasks[0].minutes, 9);
  assert.equal(plan.hasNextLesson, true);
});

test('due===now is inclusive for reviews, words and speaking and review order uses oldest date', async () => {
  const { buildDailyPlan } = await planModule;
  const two = lessons.slice(0, 2);
  const user = {
    v2: {
      lessons: {
        a: { startedAt: PAST, completedAt: PAST, reviewAt: PAST },
        b: { startedAt: PAST, completedAt: PAST, reviewAt: new Date(NOW).toISOString() },
      },
      speaking: {
        a: { due: FUTURE_MS, streak: 1, attempts: 2 },
        b: { due: NOW, streak: 0, attempts: 1 },
      },
      vocabulary: {}, conversations: {},
    },
  };
  const plan = buildDailyPlan(user, two, { w: { known: true, due: new Date(NOW).toISOString(), reviews: 1 } }, NOW);
  assert.deepEqual(plan.tasks.map((t) => t.kind), ['review', 'words', 'speaking']);
  assert.equal(plan.dueReviews, 2);
  assert.equal(plan.dueWords, 1);
  assert.equal(plan.speakingDue, 1);
  assert.equal(plan.tasks[0].detail, 'Плановый повтор: 2 темы. Начни с «Приветствие».');
  assert.equal(plan.tasks[0].href, '/lesson/a?review=1');
  assert.equal(plan.tasks[1].detail, '1 слово в очереди на повтор.');
  assert.equal(plan.tasks[2].href, '/speak/b');
  assert.equal(plan.hasNextLesson, false);
});

test('finished route with nothing due yields an empty plan', async () => {
  const { buildDailyPlan } = await planModule;
  const user = {
    v2: {
      lessons: Object.fromEntries(lessons.map((l) => [l.id, { startedAt: PAST, completedAt: PAST, reviewAt: FUTURE }])),
      speaking: Object.fromEntries(lessons.map((l) => [l.id, { due: FUTURE_MS, streak: 1, attempts: 1 }])),
      vocabulary: {}, conversations: {},
    },
  };
  const plan = buildDailyPlan(user, lessons, { w: { known: true, due: FUTURE, reviews: 2 } }, NOW);
  assert.deepEqual(plan, { tasks: [], dueReviews: 0, dueWords: 0, speakingDue: 0, hasNextLesson: false });
});

test('Russian plural helper handles 1, 2-4, 5-20 and 21+', async () => {
  const { pluralRu } = await planModule;
  const f = (n) => pluralRu(n, 'слово', 'слова', 'слов');
  assert.equal(f(1), 'слово');
  assert.equal(f(2), 'слова');
  assert.equal(f(4), 'слова');
  assert.equal(f(5), 'слов');
  assert.equal(f(11), 'слов');
  assert.equal(f(14), 'слов');
  assert.equal(f(21), 'слово');
  assert.equal(f(22), 'слова');
  assert.equal(f(111), 'слов');
});

test('numeric speaking due: zero is due and earliest, invalid is not due, never-practiced completed is last', async () => {
  const { buildDailyPlan } = await planModule;
  const user = {
    v2: {
      lessons: {
        a: { startedAt: PAST, completedAt: PAST },
        b: { startedAt: PAST, completedAt: PAST },
        c: { startedAt: PAST, completedAt: PAST },
      },
      speaking: {
        b: { due: 0, streak: 0, attempts: 1 },
        c: { due: 'invalid', streak: 0, attempts: 1 },
      },
      vocabulary: {}, conversations: {},
    },
  };
  const plan = buildDailyPlan(user, lessons, {}, NOW);
  assert.deepEqual(plan.tasks.map((t) => t.kind), ['speaking']);
  assert.equal(plan.speakingDue, 2, 'b due at 0 and a never practiced; c invalid is not due');
  assert.equal(plan.tasks[0].href, '/speak/b');
  assert.equal(plan.tasks[0].detail, 'Пора потренировать речь: «В кафе».');
});
