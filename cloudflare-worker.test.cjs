const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const worker = import(pathToFileURL(path.join(__dirname, 'worker/index.ts')).href);

const PRACTICE = {
  say: 'Oi! Tudo bem?',
  translation: 'Привет! Всё хорошо?',
  feedback: 'Хорошее начало. Попробуй ответить: Eu me chamo...',
};
const env = () => ({
  SUPABASE_URL: 'https://project.test',
  SUPABASE_ANON_KEY: 'anon-test',
  BORA_AI_API_KEY: 'provider-test-key',
  BORA_AI_BASE_URL: 'https://provider.test/v1',
  BORA_AI_MODEL: 'test-model',
  ASSETS: { fetch: async (req) => new Response('asset:' + new URL(req.url).pathname, { status: 200 }) },
});
function request(pathname, options = {}) {
  return new Request('https://bora-portuguese.ru' + pathname, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer user-jwt', origin: 'https://bora-portuguese.ru' },
    body: JSON.stringify({ mode: 'practice', language: 'pt-BR', lessonId: 'oi', lessonTitle: 'Приветствие', lessonGoal: 'Поздороваться', question: 'Oi! Tudo bem?', history: [] }),
    ...options,
  });
}

test('worker serves non-api static assets through ASSETS binding', async () => {
  const { handleRequest } = await worker;
  const response = await handleRequest(new Request('https://bora-portuguese.ru/learn/'), env());
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'asset:/learn/');
});

test('worker handles OPTIONS and rejects missing token/config without calling provider', async () => {
  const { handleRequest } = await worker;
  const preflight = await handleRequest(new Request('https://bora-portuguese.ru/api/chat', { method: 'OPTIONS', headers: { origin: 'https://bora-portuguese.ru' } }), env());
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), 'https://bora-portuguese.ru');
  const noToken = await handleRequest(request('/api/chat', { headers: { 'content-type': 'application/json' } }), env());
  assert.equal(noToken.status, 401);
  const noKey = await handleRequest(request('/api/chat'), { ...env(), BORA_AI_API_KEY: '' });
  assert.equal(noKey.status, 503);
  assert.match((await noKey.json()).error, /не настроен/);
});

test('worker acquires quota, calls OpenAI-compatible provider with content blocks, returns practice and releases', async () => {
  const { handleRequest } = await worker;
  const calls = [];
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const u = String(url);
    calls.push(u);
    if (u.endsWith('/bora_chat_acquire')) return new Response(JSON.stringify({ allowed: true, id: 'lease-worker' }), { status: 200 });
    if (u.endsWith('/bora_chat_release')) return new Response('null', { status: 200 });
    if (u === 'https://provider.test/v1/chat/completions') {
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'test-model');
      assert.equal(options.headers.Authorization, 'Bearer provider-test-key');
      return new Response(JSON.stringify({ choices: [{ message: { content: [
        { type: 'thinking', thinking: [{ text: 'internal' }] },
        { type: 'text', text: JSON.stringify(PRACTICE) },
      ] } }] }), { status: 200 });
    }
    throw new Error('unexpected fetch ' + u);
  };
  try {
    const response = await handleRequest(request('/api/chat'), env());
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://bora-portuguese.ru');
    assert.deepEqual(await response.json(), { practice: PRACTICE });
    assert.equal(calls.length, 3);
    assert.match(calls[0], /bora_chat_acquire$/);
    assert.equal(calls[1], 'https://provider.test/v1/chat/completions');
    assert.match(calls[2], /bora_chat_release$/);
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test('worker returns 429 when quota denies and never calls provider, with no lease to release', async () => {
  const { handleRequest } = await worker;
  const calls = [];
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    calls.push(u);
    if (u.endsWith('/bora_chat_acquire')) return new Response(JSON.stringify({ allowed: false, reason: 'minute' }), { status: 200 });
    throw new Error('unexpected fetch ' + u);
  };
  try {
    const response = await handleRequest(request('/api/chat'), env());
    assert.equal(response.status, 429);
    assert.match((await response.json()).error, /Слишком часто/);
    assert.equal(calls.length, 1);
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test('worker uses the Workers AI binding without needing the paid provider key', async () => {
  const { handleRequest } = await worker;
  const calls = [], aiCalls = [];
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    calls.push(u);
    if (u.endsWith('/bora_chat_acquire')) return new Response(JSON.stringify({ allowed: true, id: 'lease-free' }), { status: 200 });
    if (u.endsWith('/bora_chat_release')) return new Response('null', { status: 200 });
    throw new Error('unexpected fetch ' + u);
  };
  const freeEnv = {
    ...env(), BORA_AI_API_KEY: '', BORA_AI_PROVIDER: 'workers-ai', BORA_WORKERS_AI_MODEL: '@cf/test/model',
    AI: { run: async (model, input) => { aiCalls.push({ model, input }); return { response: [], choices: [{ message: { role: 'assistant', content: JSON.stringify(PRACTICE) } }] }; } },
  };
  try {
    const response = await handleRequest(request('/api/chat'), freeEnv);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { practice: PRACTICE });
    assert.equal(calls.length, 2);
    assert.match(calls[0], /bora_chat_acquire$/);
    assert.match(calls[1], /bora_chat_release$/);
    assert.equal(aiCalls.length, 1);
    assert.equal(aiCalls[0].model, '@cf/test/model');
    assert.equal(aiCalls[0].input.messages.at(-1).content, 'Oi! Tudo bem?');
    assert.ok(aiCalls[0].input.messages.some((m) => m.role === 'system'));
    assert.equal(aiCalls[0].input.max_tokens, 900);
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test('worker falls back to the configured compatible provider when Workers AI fails', async () => {
  const { handleRequest } = await worker;
  const calls = [], aiCalls = [];
  const nativeFetch = globalThis.fetch, errorLog = console.error;
  console.error = () => {};
  globalThis.fetch = async (url, options = {}) => {
    const u = String(url);
    calls.push(u);
    if (u.endsWith('/bora_chat_acquire')) return new Response(JSON.stringify({ allowed: true, id: 'lease-fallback' }), { status: 200 });
    if (u.endsWith('/bora_chat_release')) return new Response('null', { status: 200 });
    if (u === 'https://provider.test/v1/chat/completions') {
      assert.equal(JSON.parse(options.body).model, 'test-model');
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(PRACTICE) } }] }), { status: 200 });
    }
    throw new Error('unexpected fetch ' + u);
  };
  try {
    const response = await handleRequest(request('/api/chat'), {
      ...env(),
      AI: { run: async () => { aiCalls.push('called'); throw new Error('AI_QUOTA_EXCEEDED'); } },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { practice: PRACTICE });
    assert.equal(aiCalls.length, 1);
    assert.equal(calls.length, 3);
    assert.match(calls[0], /bora_chat_acquire$/);
    assert.equal(calls[1], 'https://provider.test/v1/chat/completions');
    assert.match(calls[2], /bora_chat_release$/);
  } finally {
    globalThis.fetch = nativeFetch;
    console.error = errorLog;
  }
});
