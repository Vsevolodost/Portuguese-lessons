# Bora на Cloudflare Workers Static Assets

Сайт можно отдавать как статические ассеты Cloudflare Workers (бесплатный план) без изменения GitHub Pages-релиза.

## Сборка

```powershell
npm run build:cloudflare
```

Скрипт `scripts/build-cloudflare.cjs` запускает общую сборку с `BORA_PAGES_BASE=/`, поэтому ассеты и ссылки рассчитаны на корень пользовательского домена. `pages-config.js` получает `"base":"/"`. Обычная команда `node scripts/build-github-pages.cjs` без переменной сохраняет прежний base `/Portuguese-lessons/` для GitHub Pages.

## Деплой

`wrangler.toml` описывает assets-only Worker `bora-portuguese` с каталогом `outputs/github-pages` и командой сборки. Нужен авторизованный Wrangler:

```powershell
npx.cmd --yes wrangler@latest deploy
```

Текущий тестовый адрес Worker: <https://bora-portuguese.vsevolod24.workers.dev/>. Он показывает тот же Bora; для входа и прогресса по-прежнему используется Supabase. `pages-config.js` на момент деплоя содержит `aiPractice:false`, пока AI-флаг не включён.

## Пользовательский домен

Для красивого домена (например, зарегистрированного в Beget) нужно:

1. добавить зону в Cloudflare или перевести NS домена у регистратора на выданные Cloudflare nameservers;
2. привязать домен к Worker `bora-portuguese` (Custom Domain / Workers route);
3. проверить HTTPS, `/learn/`, вход и сохранение прогресса.

Без доступа к DNS/панели Beget и без точного имени домена этот шаг не выполняется. Временный `workers.dev`-адрес уже работает.
