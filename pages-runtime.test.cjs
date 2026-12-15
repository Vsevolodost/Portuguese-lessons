const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
function setup({ signedIn = true, conflict = false } = {}) {
  const calls = [], writes = [], authOptions = [];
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
      BORA_PAGES_CONFIG: { supabaseUrl: 'https://project.supabase.co', supabaseKey: 'sb_publishable_test', base: '/Portuguese-lessons/' },
      fetch: async (url, options) => { calls.push([url, options]); return new Response('{}'); },
      BoraCreateSupabaseClient: (url, key, options) => { authOptions.push(options); return {
        auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: signedIn ? session : null } }),
          getUser: async () => ({ data: { user: session.user } }) },
        from: table => { calls.push(['table', table]); return query(); }
      }; }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync('dist/pages-runtime.js', 'utf8'), ctx);
  return { ctx, calls, writes, authOptions, fetch: ctx.window.fetch };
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
  for (const route of ['/api/progress', '/api/chat', '/api/avatar?meta=1'])
    assert.equal((await s.fetch(route)).status, 401);
  assert.equal(s.calls.length, 0);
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
