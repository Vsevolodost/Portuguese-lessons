# Bora на Cloudflare Workers Static Assets

Сайт можно отдавать как статические ассеты Cloudflare Workers (бесплатный план) без изменения GitHub Pages-релиза.

## Сборка

```powershell
npm run build:cloudflare
```

Скрипт `scripts/build-cloudflare.cjs` запускает общую сборку с `BORA_PAGES_BASE=/`, поэтому ассеты и ссылки рассчитаны на корень пользовательского домена. `pages-config.js` получает `"base":"/"`. Обычная команда `node scripts/build-github-pages.cjs` без переменной сохраняет прежний base `/Portuguese-lessons/` для GitHub Pages.

## Деплой

`wrangler.toml` описывает Worker `bora-portuguese`: статические ассеты из `outputs/github-pages` и обработчик `POST /api/chat` (`worker/index.ts`). Нужен авторизованный Wrangler:

```powershell
npx.cmd --yes wrangler@latest deploy
```

Текущий тестовый адрес Worker: <https://bora-portuguese.vsevolod24.workers.dev/>. Он показывает тот же Bora; для входа и прогресса по-прежнему используется Supabase. `build:cloudflare` выставляет `aiPractice:true` и `chatBackend:"worker"` в `pages-config.js`; обычная GitHub Pages-сборка остаётся с `aiPractice:false`.

### AI-практика на Cloudflare Worker

`worker/index.ts` повторяет контракт `bora-chat`: проверяет JWT пользователя, арендует квоту через Supabase RPC `bora_chat_acquire` (таблица `bora_chat_reservations` уже существует в проекте), вызывает SpidersSense `z-ai/glm-5.3-flash`, разбирает `thinking/text` content blocks, возвращает JSON `{practice}` и освобождает lease. Секрет `BORA_AI_API_KEY` задаётся командой `npx.cmd --yes wrangler@latest secret put BORA_AI_API_KEY` и не хранится в репозитории. `pages-runtime.js` пропускает `/api/chat` к сети, когда `pages-config.js` содержит `chatBackend:"worker"`.

Проверка Worker-тестами: `node --test cloudflare-worker.test.cjs` (4 теста: assets, OPTIONS/401/503, успешный acquire→provider→release с content blocks, 429 без вызова провайдера). После деплоя `GET /pages-config.js` отдал `aiPractice:true, chatBackend:"worker"`, `POST /api/chat` без токена вернул 401 JSON, `/learn/` и `/` — 200. Реальный smoke с авторизованным аккаунтом ещё нужен.

## Пользовательский домен

Для красивого домена (например, зарегистрированного в Beget) нужно:

1. добавить зону в Cloudflare или перевести NS домена у регистратора на выданные Cloudflare nameservers;
2. привязать домен к Worker `bora-portuguese` (Custom Domain / Workers route);
3. проверить HTTPS, `/learn/`, вход и сохранение прогресса.

Без доступа к DNS/панели Beget и без точного имени домена этот шаг не выполняется. Временный `workers.dev`-адрес уже работает.
