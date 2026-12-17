const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const gate = import(pathToFileURL(path.join(__dirname, 'frontend/src/ai-practice.ts')).href);

test('non-Pages dev/server build keeps AI practice available by default', async () => {
  const { canUseAiPractice } = await gate;
  assert.equal(canUseAiPractice(false, false), true);
  assert.equal(canUseAiPractice(false, undefined), true);
});

test('Pages build exposes AI practice only with explicit boolean true flag', async () => {
  const { canUseAiPractice } = await gate;
  assert.equal(canUseAiPractice(true, true), true);
  for (const value of [false, undefined, null, 'true', 1, {}]) assert.equal(canUseAiPractice(true, value), false, JSON.stringify(value));
});

test('Node smoke import evaluates without browser globals and stays non-Pages', async () => {
  const { aiPracticeAvailable } = await gate;
  assert.equal(aiPracticeAvailable, true);
});
