const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const stageModule = import(pathToFileURL(path.join(__dirname, 'frontend/src/course-stage.ts')).href);
const read = (rel) => JSON.parse(fs.readFileSync(path.join(__dirname, rel), 'utf8'));
const content = read('course-content/lessons.json');
const legacy = read('frontend/src/data/legacy.json');
const STAGES = ['Старт', 'Первые фразы', 'Повседневная жизнь', 'Самостоятельность', 'Истории и планы', 'Связная речь'];
const MODULES = {
  'Первые фразы': 'Первые фразы',
  'Повседневная жизнь': 'Повседневная жизнь',
  'Самостоятельность в Бразилии': 'Самостоятельность',
  'Истории и планы': 'Истории и планы',
  'Связная речь и письменные задачи': 'Связная речь',
};

test('all 52 available lessons map to the real content modules', async () => {
  const { stageForLesson } = await stageModule;
  assert.equal(content.length, 52);
  assert.equal(legacy.length, 52);
  for (let i = 0; i < content.length; i++) {
    const source = content[i];
    const foundation = !!source.foundation;
    const expected = foundation ? 'Старт' : MODULES[source.module];
    assert.ok(expected, `${source.id}: unexpected module ${source.module}`);
    assert.equal(stageForLesson(i, foundation), expected, source.id);
    assert.equal(stageForLesson(i, !!legacy[i].foundation), expected, `legacy ${source.id}`);
    assert.equal(legacy[i].id, source.id);
  }
});

test('available stages are exactly six content stages with expected lesson counts', async () => {
  const { COURSE_STAGES, stageForLesson } = await stageModule;
  assert.deepEqual([...COURSE_STAGES], STAGES);
  const counts = Object.fromEntries(STAGES.map((stage) => [stage, 0]));
  for (let i = 0; i < content.length; i++) {
    const stage = stageForLesson(i, !!content[i].foundation);
    assert.ok(STAGES.includes(stage));
    counts[stage]++;
  }
  assert.deepEqual(counts, {
    'Старт': 24,
    'Первые фразы': 4,
    'Повседневная жизнь': 6,
    'Самостоятельность': 6,
    'Истории и планы': 6,
    'Связная речь': 6,
  });
});

test('available lessons never receive a CEFR code', async () => {
  const { stageForLesson } = await stageModule;
  for (let i = 0; i < content.length; i++) {
    assert.doesNotMatch(stageForLesson(i, !!content[i].foundation), /^(A1|A2|B1|B2|C1|C2)$/);
  }
});

test('landing stage slugs are unique and round-trip to the six content stages', async () => {
  const { COURSE_STAGES, COURSE_STAGE_SLUGS, stageFromSlug, stageSlug } = await stageModule;
  const slugs = COURSE_STAGES.map((stage) => stageSlug(stage));
  assert.deepEqual(slugs, ['start', 'first-phrases', 'everyday', 'independence', 'stories-plans', 'connected-speech']);
  assert.equal(new Set(slugs).size, 6);
  for (const stage of COURSE_STAGES) {
    const slug = COURSE_STAGE_SLUGS[stage];
    assert.equal(stageFromSlug(slug), stage);
  }
  assert.equal(stageFromSlug('unknown'), null);
  assert.equal(stageFromSlug(null), null);
  assert.equal(stageSlug('A1'), null);
});
