# Bora на Cloudflare Workers Static Assets

Основной сайт отдаётся как статические ассеты Cloudflare Workers (бесплатный план) вместе с API на `bora-portuguese.ru`. Прежний GitHub Pages-релиз отключён, его workflow удалён.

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

`worker/index.ts` повторяет контракт `bora-chat`: проверяет JWT пользователя, арендует квоту через Supabase RPC `bora_chat_acquire` (таблица `bora_chat_reservations` уже существует в проекте), вызывает языковую модель, разбирает ответ, возвращает JSON `{practice}` и освобождает lease. `pages-runtime.js` при `chatBackend:"worker"` сам добавляет в same-origin запрос `/api/chat` заголовок `Authorization: Bearer <supabase access token>`; без входа Worker отвечает 401.

Основной провайдер — бесплатный Workers AI binding `AI` (`[ai] binding = "AI"` в `wrangler.toml`) с моделью `@cf/meta/llama-3.3-70b-instruct-fp8-fast`; оплаченный API-ключ для него не нужен, действует дневная бесплатная квота Cloudflare. Переменные `BORA_AI_PROVIDER="workers-ai"` и `BORA_WORKERS_AI_MODEL` задают этот режим. Если Workers AI недоступен или вернул ошибку, Worker может откатиться на прежний OpenAI-совместимый SpidersSense (`BORA_AI_BASE_URL`, `BORA_AI_MODEL`, секрет `BORA_AI_API_KEY`); при `BORA_AI_PROVIDER="spiderssense"` порядок обратный. Ответ нового binding приходит как `choices[0].message.content`; Worker также понимает строку/массив блоков и поле `response`. Секрет задаётся командой `npx.cmd --yes wrangler@latest secret put BORA_AI_API_KEY` и не хранится в репозитории.

Проверка Worker-тестами: `node --test cloudflare-worker.test.cjs` (6 тестов: assets, OPTIONS/401/503, OpenAI-совместимый провайдер, 429 без провайдера, Workers AI без платного ключа, fallback при сбое Workers AI). На живом домене проверен полный путь: новый аккаунт → онбординг → согласие AI → сообщение «Oi! Tudo bem?» → `200 POST /api/chat` с моделью Workers AI → ответ `say/translation/feedback` отображён и сохранён в `v2.conversations.oi.messages`.

## Пользовательский домен

Для красивого домена (например, зарегистрированного в Beget) нужно:

1. добавить зону в Cloudflare или перевести NS домена у регистратора на выданные Cloudflare nameservers;
2. привязать домен к Worker `bora-portuguese` (Custom Domain / Workers route);
3. проверить HTTPS, `/learn/`, вход и сохранение прогресса.

Без доступа к DNS/панели Beget и без точного имени домена этот шаг не выполняется. Временный `workers.dev`-адрес уже работает.
