const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const nativeFetch = globalThis.fetch;
const env = {};
let handler = null;
globalThis.Deno = {
  env: { get: (name) => env[name] },
  serve: (fn) => { handler = fn; return {}; },
};
const edge = import(pathToFileURL(path.join(__dirname, 'supabase/functions/bora-chat/index.ts')).href);
after(() => { globalThis.fetch = nativeFetch; delete globalThis.Deno; });
const VALID = {
  mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: 'Oi! Tudo bem?',
  lessonTitle: 'Первое приветствие', lessonGoal: 'Поздороваться',
  history: [{ role: 'user', content: 'Oi' }],
};
const PRACTICE = { say: 'Oi! Tudo bem? E você?', translation: 'Привет! Как дела? А ты?', feedback: 'Хорошо.' };
const req = (body = VALID, headers = {}) => new Request('https://project.supabase.co/functions/v1/bora-chat', {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: 'Bearer user-test-jwt', origin: 'https://vsevolodost.github.io', ...headers },
  body: JSON.stringify(body),
});
function configure() {
  Object.assign(env, {
    SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'anon-test-key',
    BORA_AI_API_KEY: 'provider-secret-key', BORA_AI_BASE_URL: 'https://llm.example.test/v1',
    BORA_AI_MODEL: 'test-model', BORA_AI_ALLOWED_ORIGIN: 'https://vsevolodost.github.io',
  });
}
const reply = (content) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200, headers: { 'content-type': 'application/json' } });

test('Edge practice: JWT -> quota acquire -> provider -> release, no key leak', async () => {
  await edge; configure();
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).endsWith('/rpc/bora_chat_acquire')) return new Response(JSON.stringify({ allowed: true, id: 'lease-1' }), { status: 200 });
    if (String(url) === 'https://llm.example.test/v1/chat/completions') return reply(JSON.stringify(PRACTICE));
    if (String(url).endsWith('/rpc/bora_chat_release')) return new Response('null', { status: 200 });
    throw new Error('unexpected ' + url);
  };
  const response = await handler(req());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://vsevolodost.github.io');
  const body = await response.text();
  assert.deepEqual(JSON.parse(body), { practice: PRACTICE });
  assert.ok(!body.includes('provider-secret-key'));
  assert.deepEqual(calls.map((c) => c.url), [
    'https://project.supabase.co/rest/v1/rpc/bora_chat_acquire',
    'https://llm.example.test/v1/chat/completions',
    'https://project.supabase.co/rest/v1/rpc/bora_chat_release',
  ]);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer user-test-jwt');
  assert.equal(calls[0].options.headers.apikey, 'anon-test-key');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer provider-secret-key');
  assert.equal(JSON.parse(calls[1].options.body).model, 'test-model');
  assert.equal(JSON.parse(calls[1].options.body).messages[0].role, 'system');
  assert.deepEqual(JSON.parse(calls[2].options.body), { p_id: 'lease-1' });
  assert.deepEqual(JSON.parse(calls[0].options.body), {});
});

test('Edge practice: quota denial returns 429 without provider or release, invalid input needs no lease', async () => {
  await edge; configure();
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ allowed: false, reason: 'minute' }), { status: 200 }); };
  const denied = await handler(req());
  assert.equal(denied.status, 429);
  assert.match((await denied.json()).error, /Подожди минуту/);
  assert.equal(calls, 1);

  calls = 0;
  const invalid = await handler(req({ ...VALID, lessonId: '../bad' }));
  assert.equal(invalid.status, 400);
  assert.equal(calls, 0);
  const noAuth = await handler(req(VALID, { authorization: '' }));
  assert.equal(noAuth.status, 401);
  assert.equal(calls, 0);
});

test('Edge practice: malformed JSON/acquire and missing provider config fail safely', async () => {
  await edge; configure();
  globalThis.fetch = async () => new Response('not json', { status: 500 });
  const bad = await handler(new Request('https://project.supabase.co/functions/v1/bora-chat', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer x' }, body: '{' }));
  assert.equal(bad.status, 400);
  const declaredTooLarge = {
    method: 'POST',
    headers: new Headers({ 'content-type': 'application/json', authorization: 'Bearer x', 'content-length': '64001' }),
    signal: new AbortController().signal,
    text: async () => { throw new Error('body must not be read when Content-Length exceeds limit'); },
  };
  const tooLarge = await handler(declaredTooLarge);
  assert.equal(tooLarge.status, 413);
  const noKey = env.BORA_AI_API_KEY; delete env.BORA_AI_API_KEY;
  const unconfigured = await handler(req());
  assert.equal(unconfigured.status, 503);
  assert.match((await unconfigured.json()).error, /не настроен/);
  env.BORA_AI_API_KEY = noKey;
  globalThis.fetch = async () => new Response('not json', { status: 200 });
  const brokenLease = await handler(req());
  assert.equal(brokenLease.status, 503);
  globalThis.fetch = async () => new Response(JSON.stringify({}), { status: 200 });
  const emptyLease = await handler(req());
  assert.equal(emptyLease.status, 503);
});

test('Edge practice: one malformed model reply is retried, then released once', async () => {
  await edge; configure();
  let providerCalls = 0, releaseCalls = 0, retryMessages = null;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).endsWith('/bora_chat_acquire')) return new Response(JSON.stringify({ allowed: true, id: 'lease-2' }), { status: 200 });
    if (String(url).endsWith('/bora_chat_release')) { releaseCalls++; return new Response('null'); }
    providerCalls++;
    if (providerCalls === 1) return reply('not json at all');
    retryMessages = JSON.parse(options.body).messages;
    return reply('```json\n' + JSON.stringify(PRACTICE) + '\n```');
  };
  const response = await handler(req());
  assert.equal(response.status, 200);
  assert.equal(providerCalls, 2);
  assert.equal(releaseCalls, 1);
  assert.equal(retryMessages.at(-1).role, 'user');
  assert.match(retryMessages.at(-1).content, /только корректный JSON/i);
});

test('Edge practice: provider failure hides upstream details and still releases', async () => {
  await edge; configure();
  let releaseCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/bora_chat_acquire')) return new Response(JSON.stringify({ allowed: true, id: 'lease-3' }), { status: 200 });
    if (String(url).endsWith('/bora_chat_release')) { releaseCalls++; return new Response('null'); }
    return new Response('provider secret body', { status: 500 });
  };
  const response = await handler(req());
  assert.equal(response.status, 502);
  const body = await response.text();
  assert.match(body, /временно не отвечает/);
  assert.doesNotMatch(body, /provider secret|500/);
  assert.equal(releaseCalls, 1);
});

test('Edge practice: failed release is retried once and never changes the successful answer', async () => {
  await edge; configure();
  let releaseCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/bora_chat_acquire')) return new Response(JSON.stringify({ allowed: true, id: 'lease-4' }), { status: 200 });
    if (String(url).endsWith('/bora_chat_release')) { releaseCalls++; const status = releaseCalls === 1 ? 500 : 200; return new Response('release', { status }); }
    return reply(JSON.stringify(PRACTICE));
  };
  const response = await handler(req());
  assert.equal(response.status, 200);
  assert.equal(releaseCalls, 2);
});

test('Edge practice: abort during quota acquire does not call provider and still releases the lease', async () => {
  await edge; configure();
  const controller = new AbortController();
  let providerCalls = 0, releaseCalls = 0, releaseBody = null;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).endsWith('/bora_chat_acquire')) {
      controller.abort();
      return new Response(JSON.stringify({ allowed: true, id: 'lease-aborted' }), { status: 200 });
    }
    if (String(url).endsWith('/bora_chat_release')) {
      releaseCalls++;
      releaseBody = JSON.parse(options.body);
      return new Response('null', { status: 200 });
    }
    providerCalls++;
    return reply(JSON.stringify(PRACTICE));
  };
  const request = new Request('https://project.supabase.co/functions/v1/bora-chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer user-test-jwt' },
    body: JSON.stringify(VALID),
    signal: controller.signal,
  });
  const response = await handler(request);
  assert.equal(response.status, 503);
  assert.match(await response.text(), /отменён/);
  assert.equal(providerCalls, 0);
  assert.equal(releaseCalls, 1);
  assert.deepEqual(releaseBody, { p_id: 'lease-aborted' });
});

test('Edge practice: accepts provider content blocks and ignores thinking parts', async () => {
  await edge; configure();
  let providerCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/bora_chat_acquire')) return new Response(JSON.stringify({ allowed: true, id: 'lease-blocks' }), { status: 200 });
    if (String(url).endsWith('/bora_chat_release')) return new Response('null', { status: 200 });
    providerCalls++;
    return new Response(JSON.stringify({
      choices: [{ message: { content: [
        { type: 'thinking', thinking: [{ type: 'text', text: 'internal reasoning must not leak' }] },
        { type: 'text', text: JSON.stringify(PRACTICE) },
      ] } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const response = await handler(req());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { practice: PRACTICE });
  assert.equal(providerCalls, 1);
});
