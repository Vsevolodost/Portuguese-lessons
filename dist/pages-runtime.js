// Loaded only by the GitHub Pages build. Tokens live in this tab's sessionStorage.
(() => {
  'use strict';
  const config = window.BORA_PAGES_CONFIG;
  if (!config) return;
  const nativeFetch = window.fetch.bind(window);
  const client = window.BoraCreateSupabaseClient(config.supabaseUrl, config.supabaseKey, {
    auth: { storage: sessionStorage, storageKey: 'bora.pages.auth.v1', persistSession: true,
      autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
  });
  // Auth e-mail links and OAuth return to the React app, not to the public landing.
  const root = location.origin + config.base + 'learn/';
  const fail = (status, error) => Object.assign(Error(error), { status });
  const json = (value, status = 200) => new Response(JSON.stringify(value), {
    status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });
  let avatarUrl = '', avatarOwner = '', avatarUpdated = '', recovery = false;
  client.auth.onAuthStateChange(event => { if (event === 'PASSWORD_RECOVERY') recovery = true; });
  async function identity() {
    const { data, error } = await client.auth.getSession();
    if (error || !data.session) throw fail(401, 'Войди в аккаунт снова.');
    return data.session;
  }
  function authError(error) {
    if (error?.status === 429 || String(error?.code).startsWith('over_'))
      return fail(429, 'Слишком много попыток. Подожди немного и попробуй снова.');
    if (['user_already_exists', 'email_exists'].includes(error?.code))
      return fail(409, 'Этот email уже зарегистрирован. Перейди ко входу.');
    if (error?.code === 'email_not_confirmed')
      return fail(401, 'Подтверди почту по письму и войди снова.');
    if (error?.code === 'weak_password') return fail(400, 'Выбери более длинный уникальный пароль.');
    return fail(401, 'Не удалось войти. Проверь почту и пароль.');
  }
  async function auth(action, body, method) {
    if (['session', 'me'].includes(action)) {
      if (method !== 'GET') throw fail(405, 'Используй GET.');
      const { data, error } = await client.auth.getSession();
      if (error) throw authError(error);
      if (!data.session) return { user: null, csrf: null, recovery: false };
      const checked = await client.auth.getUser();
      if (checked.error || !checked.data.user) throw fail(401, 'Войди в аккаунт снова.');
      return { user: { id: checked.data.user.id, email: checked.data.user.email },
        csrf: 'supabase-bearer', recovery };
    }
    if (method !== 'POST') throw fail(405, 'Используй POST.');
    if (action === 'login') {
      const result = await client.auth.signInWithPassword({ email: body.email, password: body.password });
      if (result.error) throw authError(result.error);
      return { user: result.data.user, csrf: 'supabase-bearer', recovery: false };
    }
    if (action === 'register') {
      if (typeof body.password !== 'string' || body.password.length < 12 || body.password.length > 128)
        throw fail(400, 'Придумай пароль от 12 до 128 символов.');
      const result = await client.auth.signUp({ email: body.email, password: body.password,
        options: { emailRedirectTo: root } });
      if (result.error) throw authError(result.error);
      if (result.data.user?.identities?.length === 0) throw fail(409, 'Этот email уже зарегистрирован. Перейди ко входу.');
      if (result.data.session) return { user: result.data.user, csrf: 'supabase-bearer' };
      return { verify: 'signup', message: 'Подтверди почту кодом из письма.' };
    }
    if (action === 'recover') {
      const result = await client.auth.resetPasswordForEmail(body.email, { redirectTo: root });
      if (result.error) throw fail(503, 'Не удалось отправить письмо. Попробуй позже.');
      return { verify: 'recovery', message: 'Если аккаунт существует, придёт письмо с кодом.' };
    }
    if (action === 'resend') {
      const result = await client.auth.resend({ type: 'signup', email: body.email, options: { emailRedirectTo: root } });
      if (result.error) throw fail(503, 'Не удалось отправить письмо. Попробуй позже.');
      return { verify: 'signup', message: 'Проверь почту.' };
    }
    if (action === 'verify') {
      if (!['signup', 'recovery'].includes(body.type)) throw fail(400, 'Некорректный тип кода.');
      const result = await client.auth.verifyOtp({ email: body.email, token: body.code, type: body.type });
      if (result.error) throw fail(400, 'Код неверный или срок его действия истёк.');
      recovery = body.type === 'recovery';
      return { user: result.data.user, csrf: 'supabase-bearer', recovery };
    }
    if (action === 'logout') {
      const result = await client.auth.signOut({ scope: body.all ? 'global' : 'local' });
      if (result.error) throw fail(503, 'Не удалось выйти. Попробуй ещё раз.');
      recovery = false; clearAvatar(); return { ok: true };
    }
    if (action === 'password') {
      if (!recovery) throw fail(403, 'Сначала запроси письмо восстановления.');
      if (typeof body.password !== 'string' || body.password.length < 12 || body.password.length > 128)
        throw fail(400, 'Придумай пароль от 12 до 128 символов.');
      const result = await client.auth.updateUser({ password: body.password });
      if (result.error) throw fail(400, 'Не удалось изменить пароль. Запроси новое письмо.');
      const signedOut = await client.auth.signOut({ scope: 'global' });
      if (signedOut.error) throw fail(503, 'Пароль изменён. Повтори выход из аккаунта.');
      recovery = false; return { ok: true, message: 'Пароль изменён. Войди с новым паролем.' };
    }
    throw fail(404, 'Это действие пока недоступно.');
  }
  async function progress(body, method) {
    const s = await identity(), owner = s.user.id;
    if (recovery) throw fail(403, 'Сначала установи новый пароль.');
    if (method === 'GET') {
      const result = await client.from('bora_progress').select('state,revision').eq('user_id', owner).maybeSingle();
      if (result.error) throw fail(503, 'Не удалось загрузить прогресс.');
      return result.data || { state: {}, revision: 0 };
    }
    if (method !== 'PUT') throw fail(405, 'Используй GET или PUT.');
    if (!body.state || typeof body.state !== 'object' || Array.isArray(body.state) ||
        new TextEncoder().encode(JSON.stringify(body.state)).length > 480000 ||
        !Number.isSafeInteger(body.revision) || body.revision < 0)
      throw fail(400, 'Некорректные данные прогресса.');
    const result = body.revision === 0
      ? await client.from('bora_progress').insert({ user_id: owner, state: body.state }).select('revision').single()
      : await client.from('bora_progress').update({ state: body.state }).eq('user_id', owner)
        .eq('revision', body.revision).select('revision').maybeSingle();
    if (result.error?.code === '23505' || !result.error && !result.data)
      throw fail(409, 'Прогресс изменён на другом устройстве. Загрузи актуальную версию.');
    if (result.error) throw fail(503, 'Не удалось сохранить прогресс.');
    return { revision: result.data.revision };
  }
  function clearAvatar() {
    if (avatarUrl) URL.revokeObjectURL(avatarUrl);
    avatarUrl = avatarOwner = avatarUpdated = '';
  }
  async function avatar(url, method, body) {
    const s = await identity(), owner = s.user.id, path = owner + '/avatar.webp';
    const storage = client.storage.from('bora-avatars');
    if (recovery) throw fail(403, 'Сначала установи новый пароль.');
    if (method === 'GET' && url.searchParams.has('meta')) {
      const result = await client.from('bora_profiles').select('avatar_path,updated_at').eq('user_id', owner).maybeSingle();
      if (result.error) throw fail(503, 'Не удалось загрузить профиль.');
      if (!result.data) { clearAvatar(); return { avatar: null }; }
      if (!avatarUrl || avatarOwner !== owner || avatarUpdated !== result.data.updated_at) {
        const downloaded = await storage.download(path);
        if (downloaded.error) throw fail(503, 'Не удалось загрузить фото.');
        clearAvatar(); avatarUrl = URL.createObjectURL(downloaded.data);
        avatarOwner = owner; avatarUpdated = result.data.updated_at;
      }
      return { avatar: { path: result.data.avatar_path, updatedAt: result.data.updated_at, url: avatarUrl } };
    }
    if (method === 'DELETE') {
      if ((await storage.remove([path])).error) throw fail(503, 'Не удалось удалить фото.');
      if ((await client.from('bora_profiles').delete().eq('user_id', owner)).error) throw fail(503, 'Не удалось обновить профиль.');
      clearAvatar(); return { avatar: null };
    }
    if (method !== 'POST') throw fail(405, 'Неподдерживаемое действие.');
    if (typeof body.image !== 'string' || body.image.length > 2800000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.image))
      throw fail(400, 'Выбери и обрежь фотографию заново.');
    const bytes = Uint8Array.from(atob(body.image), c => c.charCodeAt(0));
    if (bytes.length > 2097152 || String.fromCharCode(...bytes.slice(0, 4)) !== 'RIFF' ||
        String.fromCharCode(...bytes.slice(8, 12)) !== 'WEBP') throw fail(400, 'Нужна обрезанная фотография WebP до 2 МБ.');
    if ((await storage.upload(path, bytes, { contentType: 'image/webp', upsert: true, cacheControl: '0' })).error)
      throw fail(503, 'Не удалось сохранить фото.');
    const updatedAt = new Date().toISOString();
    if ((await client.from('bora_profiles').upsert({ user_id: owner, avatar_path: path, updated_at: updatedAt })).error)
      throw fail(503, 'Не удалось обновить профиль.');
    clearAvatar(); return avatar(new URL('/api/avatar?meta=1', location.origin), 'GET', {});
  }
  async function chatPractice(s, body, method, signal) {
    if (recovery) throw fail(403, 'Сначала установи новый пароль.');
    if (method !== 'POST') throw fail(405, 'Используй POST.');
    if (!body || body.mode !== 'practice' || body.language !== 'pt-BR' ||
        typeof body.lessonId !== 'string' || !/^[a-z0-9-]{1,60}$/.test(body.lessonId))
      throw fail(400, 'Некорректный запрос разговорной практики.');
    if (typeof body.question !== 'string' || !body.question.trim() || body.question.length > 1500)
      throw fail(400, 'Сообщение должно содержать от 1 до 1500 символов.');
    const history = Array.isArray(body.history) ? body.history.slice(-6).filter(m =>
        m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .map(m => ({ role: m.role, content: m.content.slice(0, 1800) })) : [];
    const payload = { mode: 'practice', language: 'pt-BR', lessonId: body.lessonId,
      question: body.question.trim(), history };
    if (typeof body.lessonTitle === 'string') payload.lessonTitle = body.lessonTitle.slice(0, 160);
    if (typeof body.lessonGoal === 'string') payload.lessonGoal = body.lessonGoal.slice(0, 400);
    let response;
    try {
      response = await nativeFetch(String(config.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/bora-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: config.supabaseKey,
          Authorization: 'Bearer ' + s.access_token },
        body: JSON.stringify(payload),
        ...(signal ? { signal } : {})
      });
    } catch {
      throw fail(503, 'AI-помощник временно недоступен. Попробуй ещё раз позже.');
    }
    let data = null;
    try { data = await response.json(); } catch {}
    if (!response.ok) {
      const safe = data && typeof data.error === 'string' && data.error.length <= 300 ? data.error : '';
      if (response.status === 429) throw fail(429, safe || 'Слишком много запросов. Попробуй позже.');
      if (response.status === 401 || response.status === 403)
        throw fail(response.status, safe || 'Войди в аккаунт снова.');
      if (response.status === 400 || response.status === 413)
        throw fail(response.status, safe || 'Некорректный запрос разговорной практики.');
      throw fail(503, 'AI-помощник временно не отвечает. Попробуй ещё раз позже.');
    }
    if (!data || !data.practice || typeof data.practice.say !== 'string' ||
        typeof data.practice.translation !== 'string' || typeof data.practice.feedback !== 'string')
      throw fail(503, 'AI-помощник вернул неожиданный ответ. Попробуй ещё раз.');
    return data;
  }
  async function handle(url, options) {
    const method = (options.method || 'GET').toUpperCase();
    let body = {};
    if (options.body) {
      if (typeof options.body !== 'string' || new TextEncoder().encode(options.body).length > 2900000)
        throw fail(413, 'Запрос слишком большой.');
      try { body = JSON.parse(options.body); } catch { throw fail(400, 'Некорректный запрос.'); }
    }
    if (url.pathname === '/api/config') return json({ ...config, authMode: 'server',
      emailAuthReady: true, googleAuthReady: true, emailConfirmationRequired: true,
      speechProvider: 'browser', live: { enabled: false }, aiPractice: config.aiPractice === true });
    if (url.pathname.startsWith('/api/auth/')) return json(await auth(url.pathname.split('/').at(-1), body, method));
    if (url.pathname === '/api/progress') return json(await progress(body, method));
    if (url.pathname === '/api/avatar') return json(await avatar(url, method, body));
    if (url.pathname === '/api/chat') {
      if (config.aiPractice !== true)
        throw fail(503, 'AI-практика пока отключена. Продолжай занятия: объяснения, задания и аудио доступны.');
      const s = await identity();
      return json(await chatPractice(s, body, method, options.signal));
    }
    if (url.pathname === '/api/exam-feedback') {
      await identity();
      if (recovery) throw fail(403, 'Сначала установи новый пароль.');
      throw fail(503, 'AI-практика пока отключена. Продолжай занятия: объяснения, задания и аудио доступны.');
    }
    throw fail(503, 'Этот режим пока недоступен. Продолжай занятие или напиши ответ текстом.');
  }
  window.fetch = async (input, options = {}) => {
    // Intercept only Bora's existing same-origin API calls. Supabase traffic is untouched.
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return nativeFetch(input, options);
    try {
      // The Cloudflare Worker owns /api/chat. It verifies the Supabase access token,
      // so the tab must attach the short-lived bearer for this same-origin call.
      if (url.pathname === '/api/chat' && config.chatBackend === 'worker') {
        if (config.aiPractice !== true)
          throw fail(503, 'AI-практика пока отключена. Продолжай занятия: объяснения, задания и аудио доступны.');
        const s = await identity();
        if (recovery) throw fail(403, 'Сначала установи новый пароль.');
        const headers = new Headers(options.headers || {});
        headers.set('Authorization', 'Bearer ' + s.access_token);
        return await nativeFetch(input, { ...options, headers });
      }
      if ((options.method || 'GET') !== 'GET' || !['/api/auth/session','/api/progress'].includes(url.pathname) || typeof setTimeout === 'undefined')
        return await handle(url, options);
      let timer;
      const read = async () => {
        try { return await handle(url, options); }
        catch (error) {
          if (error.status && error.status !== 503) throw error;
          return handle(url, options);
        }
      };
      try {
        return await Promise.race([read(), new Promise((_, reject) => {
          timer = setTimeout(() => reject(fail(504, 'Ответ задерживается. Проверь интернет и повтори загрузку.')), 15000);
        })]);
      } finally { clearTimeout(timer); }
    }
    catch (error) { return json({ error: error.status ? error.message : 'Нет связи с сервисом. Попробуй ещё раз.' }, error.status || 503); }
  };
  document.addEventListener('submit', async event => {
    if (!event.target.matches?.('.google-signin-form')) return;
    event.preventDefault();
    const button = event.target.querySelector('button');
    if (button) button.disabled = true;
    const result = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: root } });
    if (result.error) {
      if (button) button.disabled = false;
      const output = document.querySelector('#server-feedback');
      if (output) output.textContent = 'Не удалось открыть вход Google. Попробуй ещё раз.';
    }
  }, true);
  window.BoraPages = { root, base: config.base, avatarUrl: () => avatarUrl };
})();
