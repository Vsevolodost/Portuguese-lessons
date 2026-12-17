const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const consent = import(pathToFileURL(path.join(__dirname, 'frontend/src/ai-consent.ts')).href);

test('missing, null or empty user has no AI consent', async () => {
  const { hasAiConsent } = await consent;
  for (const value of [null, undefined, {}, { v2: {} }, { v2: { aiConsentAt: '' } }]) assert.equal(hasAiConsent(value), false);
});

test('only a strict UTC ISO timestamp written by toISOString means consent', async () => {
  const { hasAiConsent } = await consent;
  assert.equal(hasAiConsent({ v2: { aiConsentAt: '2026-12-17T15:40:00.000Z' } }), true);
  for (const at of ['not-a-date', 0, null, false, {}, '2026-12-17', '2026-12-17T15:40:00', '2026-12-17T15:40:00Z', '2026-12-17T15:40:00.000+03:00', '0', '12/17/2026', '2026-02-30T15:40:00.000Z', 'Thu, 17 Dec 2026 15:40:00 GMT']) {
    assert.equal(hasAiConsent({ v2: { aiConsentAt: at } }), false, String(at));
  }
});

test('consent stamp is a UTC ISO timestamp that immediately grants consent', async () => {
  const { aiConsentStamp, hasAiConsent } = await consent;
  const stamp = aiConsentStamp(Date.parse('2026-12-17T15:40:00.000Z'));
  assert.equal(stamp, '2026-12-17T15:40:00.000Z');
  assert.equal(hasAiConsent({ v2: { aiConsentAt: stamp } }), true);
  const now = aiConsentStamp();
  assert.ok(Number.isFinite(Date.parse(now)));
  assert.ok(Math.abs(Date.now() - Date.parse(now)) < 5000);
});
