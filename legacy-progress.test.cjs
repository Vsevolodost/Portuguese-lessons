const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const modulePromise = import(pathToFileURL(path.join(__dirname, 'frontend/src/legacy-progress.ts')).href);
const rawLessons = JSON.parse(fs.readFileSync(path.join(__dirname, 'frontend/src/data/legacy.json'), 'utf8'));
const lessons = rawLessons.map((l) => ({ id: l.id, title: l.title, level: 'Старт', kind: 'lesson', goal: l.scene, legacy: l, minutes: 10 }));
const indexPromise = modulePromise.then((m) => m.buildLegacyWordIndex(lessons));
const OLD = new Date('2026-12-01T10:00:00.000Z').toISOString();
const NEXT = new Date('2026-12-04T10:00:00.000Z').toISOString();

test('the restored legacy map has 445 real groups and 579 aliases', async () => {
  const { LEGACY_WORD_GROUPS } = await modulePromise;
  assert.equal(LEGACY_WORD_GROUPS.length, 445);
  assert.equal(LEGACY_WORD_GROUPS.reduce((n, g) => n + g.aliases.length, 0), 579);
  const byAlias = (id) => LEGACY_WORD_GROUPS.find((g) => g.aliases.includes(id));
  assert.deepEqual([byAlias('artigos:e').pt, byAlias('artigos:e').ru], ['é', 'есть / является']);
  assert.deepEqual([byAlias('voce:e').pt, byAlias('voce:e').ru], ['e', 'и / а']);
  assert.equal(byAlias('oi:ola').pt, 'Olá!');
  assert.equal(byAlias('email:ola').pt, 'Olá');
});

test('every lesson has a non-empty dictionary deck, including the dialogue lesson', async () => {
  const { lessonDictionaryPairs } = await modulePromise;
  assert.equal(lessons.length, 52);
  for (const lesson of lessons) assert.ok(lessonDictionaryPairs(lesson).length > 0, lesson.id);
  const dialogue = lessons.find((l) => l.id === 'primeiro-dialogo');
  assert.equal(dialogue.legacy.foundation.words.length, 0);
  assert.equal(lessonDictionaryPairs(dialogue), dialogue.legacy.foundation.parts);
});

test('mergeVocabulary preserves v2 vocabulary stage while legacy-only statuses have no stage', async () => {
  const { mergeVocabulary } = await modulePromise;
  const index = await indexPromise;
  const merged = mergeVocabulary(
    {
      vocabulary: { 'oi:ola': { lastKnown: true, reviews: 1, nextReviewAt: NEXT } },
      v2: { vocabulary: { 'Olá!': { known: true, reviews: 3, stage: 4, due: NEXT } } },
    },
    index,
  );
  assert.equal(merged['Olá!'].stage, 4);
  assert.equal(merged['Olá!'].reviews, 3);
  const legacyOnly = mergeVocabulary(
    { vocabulary: { 'oi:ola': { lastKnown: true, reviews: 1, nextReviewAt: NEXT } } },
    index,
  );
  assert.equal('stage' in legacyOnly['Olá!'], false);
});

test('homographs é/e stay separate; each legacy ID resolves by its real meaning group', async () => {
  const { mergeVocabulary } = await modulePromise;
  const index = await indexPromise;
  const onlyAccent = mergeVocabulary({
    vocabulary: { 'artigos:e': { lastKnown: true, reviews: 2, at: OLD, nextReviewAt: NEXT } },
  }, index);
  assert.deepEqual(onlyAccent['é'], { known: true, reviews: 2, due: NEXT });
  assert.equal(onlyAccent['e'], undefined);
  assert.equal(onlyAccent['E'], undefined);

  const onlyConjunction = mergeVocabulary({
    vocabulary: { 'voce:e': { lastKnown: true, reviews: 1, at: OLD, nextReviewAt: NEXT } },
  }, index);
  assert.deepEqual(onlyConjunction['e'], { known: true, reviews: 1, due: NEXT });
  assert.equal(onlyConjunction['é'], undefined);

  const both = mergeVocabulary({
    vocabulary: {
      'artigos:e': { lastKnown: true, reviews: 2, at: OLD, nextReviewAt: NEXT },
      'voce:e': { lastKnown: false, reviews: 1, at: OLD },
    },
  }, index);
  assert.deepEqual(both['é'], { known: true, reviews: 2, due: NEXT });
  assert.deepEqual(both['e'], { known: false, reviews: 1, due: OLD });
});

test('Olá! and Olá are different legacy groups and are not conflated', async () => {
  const { mergeVocabulary } = await modulePromise;
  const index = await indexPromise;
  const merged = mergeVocabulary({
    vocabulary: { 'oi:ola': { lastKnown: true, reviews: 3, at: OLD, nextReviewAt: NEXT } },
  }, index);
  assert.deepEqual(merged['Olá!'], { known: true, reviews: 3, due: NEXT });
  assert.equal(merged['Olá'], undefined);
});

test('conflicting aliases of one old group combine as known-if-any and latest known due', async () => {
  const { mergeVocabulary } = await modulePromise;
  const index = await indexPromise;
  const first = { 'oi:oi': { lastKnown: true, reviews: 3, at: OLD, nextReviewAt: NEXT } };
  const second = { 'bem:oi': { lastKnown: false, reviews: 7, at: OLD, nextReviewAt: OLD } };
  for (const vocabulary of [{ ...first, ...second }, { ...second, ...first }]) {
    const merged = mergeVocabulary({ vocabulary }, index);
    assert.deepEqual(merged['Oi!'], { known: true, reviews: 7, due: NEXT });
  }
  const noFuture = mergeVocabulary({
    vocabulary: {
      'oi:oi': { lastKnown: true, reviews: 3, at: OLD, nextReviewAt: OLD },
      'bem:oi': { lastKnown: true, reviews: 3, at: OLD, nextReviewAt: NEXT },
    },
  }, index);
  assert.deepEqual(noFuture['Oi!'], { known: true, reviews: 3, due: NEXT });
});

test('new v2 word state overrides legacy exactly, while legacy data stays untouched', async () => {
  const { mergeVocabulary } = await modulePromise;
  const index = await indexPromise;
  const user = {
    vocabulary: { 'oi:ola': { lastKnown: true, reviews: 2, at: OLD, nextReviewAt: NEXT } },
    v2: { vocabulary: { 'Olá!': { known: false, reviews: 9, due: OLD } } },
  };
  const snapshot = JSON.stringify(user);
  const merged = mergeVocabulary(user, index);
  assert.deepEqual(merged['Olá!'], { known: false, reviews: 9, due: OLD });
  assert.equal(merged['Olá'], undefined);
  assert.equal(JSON.stringify(user), snapshot);
});

test('custom words and legacy saved words survive, keep meaning and are deduplicated', async () => {
  const { legacyCustomWords, legacySavedWords, legacyPersonalWords, mergeVocabulary } = await modulePromise;
  const index = await indexPromise;
  const user = {
    vocabulary: {
      'artigos:e': { saved: true, lastKnown: true, reviews: 1, at: OLD, nextReviewAt: NEXT },
      'oi:oi': { saved: true, lastKnown: true, reviews: 2, at: OLD, nextReviewAt: NEXT },
      'bem:bem': { saved: false, lastKnown: true, reviews: 1, at: OLD, nextReviewAt: NEXT },
      'custom:agua com gas': { saved: true, lastKnown: false, reviews: 3, at: OLD, nextReviewAt: OLD },
    },
    customVocabulary: { 'custom:agua com gas': { pt: 'Água com gás', ru: 'вода с газом' } },
  };
  assert.deepEqual(legacyCustomWords(user), [{ pt: 'Água com gás', ru: 'вода с газом', lesson: 'Своё слово' }]);
  const saved = legacySavedWords(user, index);
  assert.deepEqual(saved.map((w) => w.pt).sort(), ['Água com gás', 'Oi!', 'é'].sort());
  const accent = saved.find((w) => w.pt === 'é');
  assert.equal(accent.ru, 'есть / является');
  assert.equal(saved.find((w) => w.pt === 'Oi!').ru, 'Привет!');
  const personal = legacyPersonalWords(user, index);
  assert.equal(personal.length, 3);
  assert.deepEqual(new Set(personal.map((w) => w.pt)), new Set(['Água com gás', 'Oi!', 'é']));
  assert.ok(!personal.some((w) => w.pt === 'bem'), 'unsaved word is not in the personal deck');
  const merged = mergeVocabulary(user, index);
  assert.deepEqual(merged['Água com gás'], { known: false, reviews: 3, due: OLD });
  assert.deepEqual(merged['bem'], { known: true, reviews: 1, due: NEXT });
});

test('custom word with the same spelling as a lesson word never erases lesson progress', async () => {
  const { mergeVocabulary, legacyPersonalWords } = await modulePromise;
  const index = await indexPromise;
  const custom = { 'custom:oi': { saved: true, lastKnown: false, reviews: 0, at: OLD, nextReviewAt: OLD } };
  const lessonWord = { 'oi:oi': { lastKnown: true, reviews: 5, at: OLD, nextReviewAt: NEXT } };
  const customVocabulary = { 'custom:oi': { pt: 'Oi!', ru: 'Привет!' } };
  for (const vocabulary of [{ ...custom, ...lessonWord }, { ...lessonWord, ...custom }]) {
    const merged = mergeVocabulary({ vocabulary, customVocabulary }, index);
    assert.deepEqual(merged['Oi!'], { known: true, reviews: 5, due: NEXT });
  }
  const personal = legacyPersonalWords({ vocabulary: { ...custom, ...lessonWord }, customVocabulary }, index);
  assert.equal(personal.filter((w) => w.pt === 'Oi!').length, 1);
});

test('saved canonical word wins over a differently written custom duplicate', async () => {
  const { legacyPersonalWords } = await modulePromise;
  const index = await indexPromise;
  const user = {
    vocabulary: {
      'oi:oi': { saved: true, lastKnown: true, reviews: 4, at: OLD, nextReviewAt: NEXT },
      'custom:oi': { saved: true, lastKnown: false, reviews: 0, at: OLD, nextReviewAt: OLD },
    },
    customVocabulary: { 'custom:oi': { pt: 'oi', ru: 'привет' } },
  };
  const personal = legacyPersonalWords(user, index);
  assert.equal(personal.length, 1);
  assert.equal(personal[0].pt, 'Oi!');
  assert.equal(personal[0].lesson, 'Сохранено раньше');
});

test('legacy custom words without vocabulary state still remain visible', async () => {
  const { mergeVocabulary, legacyPersonalWords } = await modulePromise;
  const index = await indexPromise;
  const user = { customVocabulary: { 'custom:agua': { pt: 'água', ru: 'вода' } } };
  assert.equal(legacyPersonalWords(user, index).length, 1);
  assert.deepEqual(mergeVocabulary(user, index)['água'], { known: false, reviews: 0, due: new Date(0).toISOString() });
});

test('malformed legacy records are ignored without throwing', async () => {
  const { mergeVocabulary, legacyPersonalWords, legacyHistoryEntries } = await modulePromise;
  const index = await indexPromise;
  for (const bad of [null, undefined, 'text', 42, [], { vocabulary: 'bad', customVocabulary: [], learningHistory: 'bad' }]) {
    assert.doesNotThrow(() => mergeVocabulary(bad, index));
    assert.deepEqual(legacyPersonalWords(bad, index), []);
    assert.deepEqual(legacyHistoryEntries(bad), []);
  }
});

test('legacy history is filtered, sanitized, sorted newest first and limited per answer', async () => {
  const { legacyHistoryEntries } = await modulePromise;
  const long = 'x'.repeat(250);
  const rows = [
    { course: 'pt', lesson: 'oi', stage: 'guided', correct: true, answer: 'oi', at: '2026-12-01T10:00:00.000Z' },
    { course: 'pt', lesson: 'bem', stage: 'review', correct: false, answer: long, at: '2026-12-03T10:00:00.000Z' },
    { course: 'es', lesson: 'other', stage: 'guided', correct: true, answer: 'hola', at: '2026-12-04T10:00:00.000Z' },
    { course: 'pt', lesson: 'broken', stage: 'guided', correct: true, answer: 'x', at: 'not-a-date' },
    { lesson: 'nome', stage: 'guided', correct: 1, answer: 42, at: '2026-12-02T10:00:00.000Z' },
  ];
  const entries = legacyHistoryEntries({ learningHistory: rows });
  assert.equal(entries.length, 3);
  assert.deepEqual(entries.map((e) => e.lesson), ['bem', 'nome', 'oi']);
  assert.equal(entries[0].correct, false);
  assert.equal(entries[0].answer.length, 200);
  assert.equal(entries[1].correct, false);
  assert.equal(entries[1].answer, '');
  assert.equal(entries[2].correct, true);
});
