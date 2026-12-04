# Bora — бразильский португальский

Сайт: https://vsevolodost.github.io/Portuguese-lessons/ . Полный учебный интерфейс публикуется на GitHub Pages, без перехода на Vercel. Workflow `.github/workflows/pages.yml` проверяет и собирает `main`, публикует только `outputs/github-pages`. В Settings → Pages выбран GitHub Actions, прежний `docs/index.html` больше не используется.

Регистрация, Google OAuth с PKCE, подтверждение email, восстановление, прогресс и закрытые аватары работают через существующий Supabase. Публичный ключ не даёт административных прав: таблицы и файлы защищены RLS владельца и проверкой активной сессии. В этой версии сессия хранится только в `sessionStorage` вкладки; закрытие вкладки требует нового входа. Прогресс сохраняется в базе, а не в хранилище браузера. Это браузерная сессия Supabase, не прежняя HttpOnly cookie Vercel. `dist/pages-runtime.js` подключается только при сборке Pages; серверные ключи в сборку не входят.

Основной учебный интерфейс — React/TypeScript в `frontend/`, на Pages используются адреса `learn/#/...`, которые работают при прямом открытии и обновлении. Сейчас доступны 52 занятия: 24 начальных и 28 тематических. Планы A1–C2 не считаются готовыми уроками. AI-практика и AI-разборы в выпуске Pages отключены по решению владельца; GigaChat не вызывается, его ключ не переносился в Supabase. Объяснения, упражнения и сохранённая озвучка работают без AI.

Сборка Pages: `npm ci`, `npm ci --include=dev --prefix frontend`, `node scripts/build-github-pages.cjs`. Проверки адаптера: `node --test pages-runtime.test.cjs`. Изменения `main` публикуются автоматически после проверок. Настройки Supabase Site URL и Redirect URLs содержат точный адрес сайта GitHub Pages.

## Текущая учебная версия

- Источник занятий: course-content/lessons.json. Дополнения к тематическим урокам: course-content/lesson-expansion.json. Сборка данных: node scripts/build-course-frontend.cjs.
- Тематические занятия содержат словарь, разбор фразы, чтение с переводом, понимание на слух, сборку предложения, правописание и самостоятельный текст. Письмо сохраняется отдельно и не считается автоматически правильным ответом. Старые ответы сохраняют исходные идентификаторы; новые задания используют стабильные ключи.
- Метаданные сохранённой озвучки: frontend/src/data/audio.json; файлы: dist/assets/audio/. Генератор node scripts/prepare-course-audio.cjs возобновляется с недостающих фраз. Обновлённые записи синтетические, pt-BR-FranciscaNeural. Для новых реплик AI доступность серверной генерации зависит от провайдера; сохранённые уроки работают без неё.
- Аккаунт и аватар остаются в основном интерфейсе. Перед отправкой фото ученик выбирает кадр; исходник обрабатывается в браузере, на сервер отправляется только квадратная копия 512×512.
- Сессия сайта хранится в защищённой HttpOnly cookie; учебный прогресс — в Supabase. Подробности: auth-api.cjs, auth-security.cjs и миграции supabase/migrations/.
- Gemini Live подготовлен в коде, но отключён. Оплата и API-ключ сейчас не требуются для прохождения курса.

Прежняя серверная сборка (сохраняется для разработки): npm ci --prefix frontend, node scripts/build-course-frontend.cjs, npm run build --prefix frontend, node scripts/package-frontend.cjs. Проверки: npm test. Сгенерированный dist/learn не коммитится. Основной хостинг — GitHub Pages.

Ниже сохранены заметки о первоначальном интерфейсе и инфраструктуре; часть старых экранов заменена /learn/.

## Аккаунты и база

Отдельный Supabase-проект Bora Portuguese: nsvnptuxnmutwvmuczjm (Ireland). Email/password — Supabase Auth. Для личного пилота пользователь разрешил регистрацию без подтверждения email. Восстановление по почте выключено в интерфейсе до подключения SMTP; пароль нужно сохранять. После настройки SMTP необходимо включить подтверждение email в Supabase и emailConfirmationRequired в supabase-public.json. Встроенная почта Supabase ограничена участниками команды проекта.

Таблица public.bora_progress: user_id (FK auth.users), state JSONB (профиль, диагностика, ответы, шаги уроков, заметки и история), revision, updated_at. RLS разрешает операции только владельцу. Обновление проверяет revision, триггер увеличивает её: конфликт устройств не приводит к тихой перезаписи. Миграция: supabase/migrations/202611120001_bora_progress.sql. Применена через SQL Editor нового проекта. Проверка supabase/rls-test.sql создаёт временные тестовые данные и откатывает их.

Новый прогресс не записывается в localStorage. В браузере сохраняется только сессия Supabase Auth. Несохранённые изменения остаются в памяти до подтверждения записи; виден статус сохранения, при закрытии вкладки с ними появляется предупреждение. Для старых локальных профилей есть явный импорт в разделе аккаунта. Изменения в базе не заменяются импортом без подтверждения пользователя.

В supabase-public.json находятся публичный URL и publishable key, предназначенный для клиента. Он не даёт административных прав: доступ ограничен JWT пользователя и RLS. Пароля базы и service-role ключа в приложении нет. При необходимости конфигурация переопределяется SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY. /api/config публикует только эти клиентские параметры.

## Запуск и проверки

Node.js 24. npm ci. Для обновления браузерных SDK: npm run build:auth и npm run build:live. Запуск: npm start. Локальные секреты GigaChat — в .env (шаблон .env.example); запуск с ними: node --env-file=.env server.cjs. npm test проверяет маршруты, RAG, лимиты, сохранение состояния, конфликты, задания и аудио. Реальные Auth/email и PostgreSQL проверяются отдельно.

Хостинг — только Vercel. server.cjs используется для локального запуска. GigaChat использует серверные GIGACHAT_AUTH_KEY, GIGACHAT_SCOPE, GIGACHAT_MODEL. Помощник доступен только после входа; общие лимиты хранятся в Supabase.

## Материалы и аудио

Русский курс — сокращённая адаптация выбранных тем Português para principiantes (UW–Madison), CC BY-NC-SA 4.0; сайт посвящён только бразильскому португальскому. Ссылки и условия в уроках и knowledge/README.md. Исходные авторы адаптацию не проверяли. Перед платным запуском необходимо исключить или отдельно лицензировать NC-материалы. Учебный прогресс не является оценкой CEFR или сертификатом Celpe-Bras.

Аудио pt-BR: 15 живых записей UW–Madison по CC BY-NC-SA 4.0 и 172 синтезированных записей Microsoft Francisca с отдельными пометками. Точный текст и происхождение — dist/audio-manifest.js. Плеер поддерживает повтор и 0,8×. Генерация заранее: prepare-audio.cjs, инструменты npm ci --prefix audio-tools. Во время урока синтез не вызывается. Список для будущей живой озвучки: audio-recording-list.json. Фото предоставлены пользователем; права отдельно не проверены.

Ручная проверка реальной базы: `node scripts/cloud-smoke.cjs`. Она создаёт два технических аккаунта с адресами @example.invalid, проверяет регистрацию, сохранение после повторного входа и изоляцию чтения/записи. Эти аккаунты остаются в тестовом проекте; скрипт не удаляет пользователей. Данные входа первого сохраняются только в игнорируемом .env.bora-smoke. Не включать этот сценарий в автоматический запуск CI.

## Vercel
Production uses static files from dist and Node API functions from api. Apply supabase/migrations/202611120003_chat_quotas.sql before deployment. Configure GIGACHAT_AUTH_KEY and GIGACHAT_SCOPE as sensitive server environment variables for production and preview. No service-role key is needed. The chat requires a Supabase session; shared database quotas enforce 6 requests per user per minute, 200 total per UTC day and 2 concurrent requests. Leases expire after 5 minutes if a function stops unexpectedly.
Keep the existing Supabase project: users and progress remain available after signing in on the new domain. Add the production URL to Supabase Auth URL configuration. Browser login sessions must be established again on the new domain. No pilot access code is required.


## Adaptive start and expanded Portuguese course
New accounts select Brazilian Portuguese and their learning goal in onboarding, then enter a resumable 4–16 item placement. Four original items per band combine receptive tasks and controlled written production. Promotion needs at least 3/4 including the written item; stop at the first unmet band or the B1 ceiling. This is an uncalibrated low-stakes routing heuristic, not an official CEFR or Celpe-Bras assessment. No speaking/listening level is inferred. Wrong answers link to concrete lessons. Ten past assessments are retained; existing lesson completion is never changed by placement.
The Portuguese course now contains 30 lessons in 5 modules, with explanations, pitfalls, practice, writing and real-life missions. Existing lesson IDs are stable. Additional audio is explicitly labelled synthetic pt-BR; existing native recordings keep attribution.
References: https://www.coe.int/en/web/common-european-framework-reference-languages/level-descriptions and https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/celpe-bras .

## Голосовая практика
После завершения каждого pt-BR урока открывается #practice/<lesson-id>. GigaChat получает проверенный контекст урока с сервера и возвращает отдельные поля: португальская реплика, русский перевод, простая обратная связь. История, черновик и количество ответов хранятся в bora_progress; исходный звук не сохраняется. Завершение практики не считается проверкой произношения.
Бесплатный браузерный адаптер: SpeechRecognition/webkitSpeechRecognition (пользователь явно включает микрофон) и SpeechSynthesis с выбором только pt-BR. Если pt-BR голоса нет, озвучка не подменяется русским или европейским португальским. Наличие/качество голоса и распознавания зависят от устройства; сервер распознавания браузера может получать аудио. Текст можно проверить до отправки в GigaChat. Беседа доступна текстом при отсутствии микрофона. Качество, неотличимое от носителя, не гарантируется; для стабильного голоса нужен отдельный речевой провайдер, например Azure Speech, после выбора владельцем и подключения ключа.
Проверка настоящего ответа: node --env-file=.env.bora-smoke scripts/practice-smoke.cjs (учётные данные технического аккаунта остаются в игнорируемом файле).

Живая озвучка обновлена: /api/speech выдаёт MP3 голосом pt-BR-FranciscaNeural через node-edge-tts 1.2.12. Это неофициальный адаптер речевого сервиса Edge без SLA; для коммерческого/стабильного сервиса нужен официальный речевой API. По умолчанию ответ озвучивается на сервере, а не случайным голосом устройства. Endpoint требует Supabase JWT и использует те же общие лимиты, что чат; генерация аудио тоже считается запросом. Повторное прослушивание уже полученной реплики в открытой странице использует временный аудиокеш, который очищается при уходе. Голос и язык на сервере фиксированы; текст ограничен 600 символами. Никаких ключей речевого провайдера в браузере нет. Браузерные голоса pt-BR оставлены как явный дополнительный выбор.

Текущая модель по умолчанию: GigaChat-3-Ultra (доступна ключу GIGACHAT_API_PERS в Freemium на момент проверки). GigaChat-2 перестала возвращаться в /v1/models и отвечала No such model, поэтому заменена. Русские вопросы «почему» обрабатываются отдельно: обычное короткое русское объяснение и точный пример с переводом из курса. Это исключает попадание русского объяснения в pt-BR озвучку. Португальский диалог использует проверяемый JSON с одной попыткой исправить формат при необходимости.

## Официальный Azure Speech
Подготовлены TTS и STT через сервер, без передачи ключей или сервисных токенов в браузер. Активация: AZURE_SPEECH_KEY + AZURE_SPEECH_REGION, затем redeploy. До предоставления ключа работает прежний режим; настоящий Azure ещё не проверен. Инструкция: [AZURE_SETUP.md](AZURE_SETUP.md).

## Gemini Live — подготовлен, пока выключен
Живой разговор с микрофоном, перебиванием и сохранением текстовой расшифровки подготовлен отдельно от практики GigaChat. Без ключа и выбранной доступной Live-модели режим скрыт. Реальный разговор с Google пока не проверен. Настройка и ограничения: [GEMINI_LIVE_SETUP.md](GEMINI_LIVE_SETUP.md).

## Повторение и разбор своих фраз
На главной и в прогрессе доступен блок «На сегодня» с конкретным следующим уроком и назначенными повторами. Ссылка на голосовую практику есть на каждом этапе pt-BR урока. Отдельный маршрут #review/pt/<lesson-id> содержит два вопроса и короткое письмо; ответы, завершение и заметка исходного урока не сбрасываются. Незавершённое повторение сохраняется в reviewDraft. Первое повторение назначается через день после окончания урока; после успешных повторений интервалы — 3, 7, 14, 30 дней, после ошибки — один день. Это простой учебный график, не калиброванная модель памяти.
Новые попытки хранятся в learningHistory (последние 100); прежние агрегаты сохранены, история старых ответов задним числом не восстанавливается. Повторы имеют собственные счётчики.
Собственная фраза разбирается через существующий защищённый /api/chat прямо в уроке. Разбор — по запросу ученика, максимум 600 символов, результат сохраняется вместе с исходной фразой. Он не определяет зачёт и не оценивает произношение. При изменении текста старый разбор скрывается; уход со страницы отменяет запрос. SMTP/восстановление пароля и Gemini Live всё ещё требуют отдельного подключения.

## Независимая квота озвучки и отзывы пилота
Применить supabase/migrations/202611130001_speech_quotas.sql до публикации кода. Для чата остаётся 6 запросов на пользователя в минуту / 200 общих за UTC-день / 2 одновременных. Для TTS и будущего STT — отдельные 12 запросов на пользователя в минуту / 400 общих за UTC-день / 3 одновременных; резерв живёт две минуты. Ошибки лимитов различают ожидание минуты, дневной бюджет и занятую очередь. Повтор полученного аудио внутри страницы по-прежнему использует временный кеш.
Реальная проверка квот: node --env-file=.env.bora-smoke scripts/quota-smoke.cjs. Только вручную: расходует 12 резервов озвучки и 2 резерва чата технического ученика, поэтому повторять не раньше чем через минуту. Проверяет доступ без входа, независимость бюджетов и запрет чтения сырых резервов.
В каждом уроке есть раскрываемый отзыв. Черновик и последний отправленный отзыв сохраняются в JSON прогресса ученика, включая этап, оценку и комментарий до 500 символов. Отдельной панели преподавателя и автоматических уведомлений пока нет; разбор пилота — через данные в Supabase. Результаты урока отзыв не изменяет.
