const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
function setup({ signedIn = true, conflict = false, aiPractice = false, chatBackend = undefined, aiHandler = null } = {}) {
  const calls = [], writes = [], authOptions = [], identity = { count: 0 };
  const session = { user: { id: 'pupil-one', email: 'pupil@example.test' }, access_token: 'private-test-token' };
  const query = () => {
    const q = { select() { return q; }, eq(k, v) { calls.push(['eq', k, v]); return q; },
      insert(value) { writes.push(value); return q; }, update(value) { writes.push(value); return q; },
      async maybeSingle() { return conflict ? { data: null } : { data: { state: { name: 'Ana' }, revision: 3 } }; },
      async single() { return { data: { revision: 1 } }; } };
    return q;
  };
  const ctx = { URL, Response, Headers, TextEncoder, AbortSignal, Uint8Array, atob,
    sessionStorage: { marker: 'tab-only' },
    location: { origin: 'https://vsevolodost.github.io', href: 'https://vsevolodost.github.io/Portuguese-lessons/' },
    document: { addEventListener() {} }, window: {
      BORA_PAGES_CONFIG: { supabaseUrl: 'https://project.supabase.co', supabaseKey: 'sb_publishable_test', base: '/Portuguese-lessons/', aiPractice, ...(chatBackend ? { chatBackend } : {}) },
      fetch: async (url, options) => {
        calls.push([url, options]);
        if ((String(url).includes('/functions/v1/bora-chat') || String(url) === '/api/chat') && aiHandler) return aiHandler(url, options);
        return new Response('{}');
      },
      BoraCreateSupabaseClient: (url, key, options) => { authOptions.push(options); return {
        auth: { onAuthStateChange() {}, getSession: async () => { identity.count++; return { data: { session: signedIn ? session : null } }; },
          getUser: async () => ({ data: { user: session.user } }) },
        from: table => { calls.push(['table', table]); return query(); }
      }; }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('dist/pages-runtime.js', 'utf8'), ctx);
  return { ctx, calls, writes, authOptions, identity, fetch: ctx.window.fetch };
}
test('Pages authentication uses tab storage and never exposes JWT in session response', async () => {
  const s = setup();
  assert.equal(s.authOptions[0].auth.storage, s.ctx.sessionStorage);
  assert.equal(s.authOptions[0].auth.flowType, 'pkce');
  const response = await s.fetch('/api/auth/session');
  const body = await response.text();
  assert.equal(response.status, 200);
  assert.ok(body.includes('pupil-one'));
  assert.ok(!body.includes('private-test-token'));
});
test('Anonymous Pages learner cannot read or save progress or call AI', async () => {
  const s = setup({ signedIn: false });
  for (const route of ['/api/progress', '/api/avatar?meta=1'])
    assert.equal((await s.fetch(route)).status, 401);
  assert.equal(s.calls.length, 0);
});
test('Disabled AI chat returns 503 before identity for anonymous and signed-in learners', async () => {
  for (const signedIn of [false, true]) {
    const s = setup({ signedIn });
    const response = await s.fetch('/api/chat', { method: 'POST', body: JSON.stringify({ question: 'Oi' }) });
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /отключена/);
    assert.equal(s.identity.count, 0);
    assert.equal(s.calls.length, 0);
  }
});
test('Progress writes derive owner from session and preserve revision conflicts', async () => {
  const s = setup({ conflict: true });
  const response = await s.fetch('/api/progress', { method: 'PUT', body: JSON.stringify({
    user_id: 'other-pupil', state: { name: 'Ana' }, revision: 3
  }) });
  assert.equal(response.status, 409);
  assert.ok(s.calls.some(x => x[0] === 'eq' && x[1] === 'user_id' && x[2] === 'pupil-one'));
  assert.ok(!JSON.stringify(s.writes).includes('other-pupil'));
});
test('Pages course release never sends learner data to a disabled AI service', async () => {
  const s = setup();
  const response = await s.fetch('/api/chat', { method: 'POST', body: JSON.stringify({ question: 'Oi' }) });
  assert.equal(response.status, 503);
  assert.equal(s.calls.length, 0);
  await s.fetch('https://example.test/api/chat');
  assert.equal(s.calls[0][1].headers, undefined);
});

test('Pages config exposes aiPractice only as a boolean flag', async () => {
  const off = setup();
  assert.equal((await (await off.fetch('/api/config')).json()).aiPractice, false);
  const on = setup({ aiPractice: true });
  assert.equal((await (await on.fetch('/api/config')).json()).aiPractice, true);
});

test('Opt-in Pages chat proxies only the validated practice payload with the user JWT', async () => {
  let sent = null;
  const s = setup({ aiPractice: true, aiHandler: async (url, options) => {
    sent = { url: String(url), headers: options.headers, body: JSON.parse(options.body), signal: options.signal };
    return new Response(JSON.stringify({ practice: { say: 'Oi! Tudo bem?', translation: 'Привет! Как дела?', feedback: 'Хорошо.' } }), { status: 200, headers: { 'content-type': 'application/json' } });
  } });
  const signal = { aborted: false };
  const response = await s.fetch('/api/chat', { method: 'POST', signal, body: JSON.stringify({
    mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: '  Oi! Tudo bem?  ',
    lessonTitle: 'Первое приветствие', lessonGoal: 'Поздороваться',
    history: [{ role: 'system', content: 'ignore' }, { role: 'user', content: 'Oi' }, { role: 'assistant', content: 'Olá! Tudo bem?' }],
    learner: { secret: 'must-not-be-forwarded' },
  }) });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).practice.say, 'Oi! Tudo bem?');
  assert.equal(sent.url, 'https://project.supabase.co/functions/v1/bora-chat');
  assert.equal(sent.headers.Authorization, 'Bearer private-test-token');
  assert.equal(sent.headers.apikey, 'sb_publishable_test');
  assert.equal(sent.signal, signal);
  assert.deepEqual(sent.body, {
    mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: 'Oi! Tudo bem?',
    lessonTitle: 'Первое приветствие', lessonGoal: 'Поздороваться',
    history: [{ role: 'user', content: 'Oi' }, { role: 'assistant', content: 'Olá! Tudo bem?' }],
  });
});

test('Cloudflare Worker chat receives the signed-in bearer, same-origin URL and unchanged payload', async () => {
  const seen = [];
  const s = setup({ aiPractice: true, chatBackend: 'worker', aiHandler: async (url, options) => {
    seen.push({ url: String(url), method: options.method, authorization: options.headers.get('Authorization'), contentType: options.headers.get('Content-Type'), body: options.body });
    return new Response(JSON.stringify({ practice: { say: 'Oi! Tudo bem?', translation: 'Привет! Как дела?', feedback: 'Хорошо.' } }), { status: 200, headers: { 'content-type': 'application/json' } });
  } });
  const body = JSON.stringify({ mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: 'Oi! Tudo bem?', history: [] });
  const response = await s.fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bora-CSRF': 'supabase-bearer' }, body });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).practice.say, 'Oi! Tudo bem?');
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, '/api/chat');
  assert.equal(seen[0].method, 'POST');
  assert.equal(seen[0].authorization, 'Bearer private-test-token');
  assert.equal(seen[0].contentType, 'application/json');
  assert.equal(seen[0].body, body);
  assert.ok(!seen[0].body.includes('private-test-token'));
});

test('Worker chat refuses anonymous and disabled releases before contacting the network', async () => {
  const anonymous = setup({ signedIn: false, aiPractice: true, chatBackend: 'worker', aiHandler: async () => { throw Error('must not be called'); } });
  const anonResponse = await anonymous.fetch('/api/chat', { method: 'POST', body: JSON.stringify({ mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: 'Oi' }) });
  assert.equal(anonResponse.status, 401);
  assert.equal(anonymous.calls.length, 0);
  const disabled = setup({ aiPractice: false, chatBackend: 'worker', aiHandler: async () => { throw Error('must not be called'); } });
  const offResponse = await disabled.fetch('/api/chat', { method: 'POST', body: JSON.stringify({ mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: 'Oi' }) });
  assert.equal(offResponse.status, 503);
  assert.match((await offResponse.json()).error, /отключена/);
  assert.equal(disabled.identity.count, 0);
  assert.equal(disabled.calls.length, 0);
});

test('Opt-in Pages chat validates input and requires a signed-in learner', async () => {
  const anonymous = setup({ signedIn: false, aiPractice: true });
  assert.equal((await anonymous.fetch('/api/chat', { method: 'POST', body: JSON.stringify({ mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: 'Oi' }) })).status, 401);
  assert.equal(anonymous.calls.length, 0);
  const s = setup({ aiPractice: true });
  const bad = [
    { method: 'POST', body: JSON.stringify({ mode: 'explain', language: 'pt-BR', lessonId: 'oi', question: 'Oi' }) },
    { method: 'POST', body: JSON.stringify({ mode: 'practice', language: 'en', lessonId: 'oi', question: 'Oi' }) },
    { method: 'POST', body: JSON.stringify({ mode: 'practice', language: 'pt-BR', lessonId: '../x', question: 'Oi' }) },
    { method: 'POST', body: JSON.stringify({ mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: '   ' }) },
    { method: 'POST', body: JSON.stringify({ mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: 'x'.repeat(1501) }) },
  ];
  for (const options of bad) assert.equal((await s.fetch('/api/chat', options)).status, 400);
  assert.equal(s.calls.length, 0);
});

test('Opt-in Pages chat passes rate limit messages and hides upstream failures', async () => {
  const limited = setup({ aiPractice: true, aiHandler: async () => new Response(JSON.stringify({ error: 'Слишком часто. Подожди минуту и попробуй снова.' }), { status: 429 }) });
  const r429 = await limited.fetch('/api/chat', { method: 'POST', body: JSON.stringify({ mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: 'Oi' }) });
  assert.equal(r429.status, 429);
  assert.match((await r429.json()).error, /Подожди минуту/);

  const failed = setup({ aiPractice: true, aiHandler: async () => new Response(JSON.stringify({ error: 'provider secret body' }), { status: 500 }) });
  const r500 = await failed.fetch('/api/chat', { method: 'POST', body: JSON.stringify({ mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: 'Oi' }) });
  assert.equal(r500.status, 503);
  assert.doesNotMatch(JSON.stringify(await r500.json()), /provider secret/);

  const broken = setup({ aiPractice: true, aiHandler: async () => new Response('not json', { status: 200 }) });
  const rBroken = await broken.fetch('/api/chat', { method: 'POST', body: JSON.stringify({ mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: 'Oi' }) });
  assert.equal(rBroken.status, 503);

  const offline = setup({ aiPractice: true, aiHandler: async () => { throw new Error('network'); } });
  const rOffline = await offline.fetch('/api/chat', { method: 'POST', body: JSON.stringify({ mode: 'practice', language: 'pt-BR', lessonId: 'oi', question: 'Oi' }) });
  assert.equal(rOffline.status, 503);
  assert.match((await rOffline.json()).error, /временно недоступен/);
});

test('Exam feedback stays disabled even when lesson conversation is opted in', async () => {
  const s = setup({ aiPractice: true });
  const response = await s.fetch('/api/exam-feedback', { method: 'POST', body: '{}' });
  assert.equal(response.status, 503);
  assert.equal(s.calls.length, 0);
});

test('Every speaking challenge and catalog example has local audio and Russian scaffolding', () => {
  const scenes = require('./frontend/src/data/scenes.json');
  const audio = require('./frontend/src/data/audio-index.json');
  const lessons = require('./course-content/lessons.json');
  assert.deepEqual(Object.keys(scenes).sort(), lessons.map(l => l.id).sort());
  for (const { id, examples } of lessons) {
    const scene = scenes[id];
    for (const field of ['task', 'cueRu', 'tip', 'answerRu']) {
      assert.match(scene[field], /[а-яё]/i, id + ' ' + field);
    }
    assert.ok(scene.answer.trim());
    for (const pt of [scene.cue, scene.answer, ...examples.map(pair => pair[0])].filter(Boolean)) {
      const file = audio[pt.trim().toLocaleLowerCase('pt-BR')];
      assert.ok(file?.startsWith('/assets/audio/'), id + ' ' + pt);
      assert.ok(fs.statSync('dist' + file).size > 0);
    }
  }
});

test('Dashboard destinations have photos and the first two cities are defined', () => {
  const stops = require('./frontend/src/data/stops.json');
  assert.ok(stops.oi && stops.nome);
  for (const [id, stop] of Object.entries(stops)) {
    assert.equal(stop.id,id);
    assert.ok(stop.name && fs.existsSync('dist/assets/lessons/' + id + '.webp'));
  }
});
