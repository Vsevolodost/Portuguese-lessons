import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  Clock,
  Check,
  ArrowUpRight,
  Flag,
  Headphones,
  MessageCircle,
} from "lucide-react";
import { Button, PageHeading, Shell, Listen } from "./components";
import { byId, levels, lessons } from "./data";
import {
  complete,
  due,
  evidence,
  levelNames,
  nextLesson,
  normalize,
  state,
} from "./domain";
import { useLearner } from "./store";
import type { Level } from "./types";
import { ArrowRight, MapPin, RotateCcw } from "lucide-react";
import stops from "./data/stops.json";
import { practiceQueue } from "./Speaking";
import { nextReviewLabel } from "./progress-format.ts";
import { buildLearningMetrics } from "./learning-metrics.ts";
import { buildDailyPlan } from "./daily-plan.ts";
import { weekActivity } from "./activity.ts";
import { nextVocabularyStatus } from "./vocabulary-schedule.ts";
import { stageFromSlug, stageSlug } from "./course-stage.ts";
import examData from "./data/exam.json";
import {
  buildLegacyWordIndex,
  legacyHistoryEntries,
  legacyPersonalWords,
  lessonDictionaryPairs,
  mergeVocabulary,
} from "./legacy-progress";
const legacyWords = buildLegacyWordIndex(lessons);
type DictionaryDeck = Level | "Сохранённые";
export function Dashboard() {
  const { user } = useLearner();
  if (!user) return null;
  const done = lessons.filter((l) => complete(user, l)).length,
    review = due(user, lessons);
  const finished = done === lessons.length;
  const next = finished
    ? review[0] || lessons[lessons.length - 1]
    : nextLesson(user, lessons);
  const start = lessons.indexOf(next);
  const sequence = lessons.slice(
    Math.min(start, lessons.length - 4),
    Math.min(start, lessons.length - 4) + 4,
  );
  const queue = practiceQueue(user),
    practice = queue[0] || next;
  const plan = buildDailyPlan(user, lessons, mergeVocabulary(user, legacyWords));
  const stop =
    stops[next.id as keyof typeof stops] || stops[start < 4 ? "oi" : "nome"];
  const label = (index: number) => String(index + 1).padStart(2, "0");
  return (
    <div className="atlas">
      <div className="atlas-heading">
        <h1>{user.name ? "Olá, " + user.name + "!" : "Olá!"}</h1>
        <Link to="/progress">
          <span>
            {done} из {lessons.length} пройдено
          </span>
          <progress
            aria-label="Пройдено занятий"
            value={done}
            max={lessons.length}
          />
        </Link>
      </div>
      <section className="postcard">
        <img
          src={"/assets/lessons/" + stop.id + ".webp"}
          alt=""
          fetchPriority="high"
        />
        <Link to="/brazil" className="place">
          <MapPin />
          {stop.name}
          <ArrowUpRight />
        </Link>
        <div className="postcard-copy">
          <div className="atlas-meta">
            {next.level}
            <span />
            Занятие {label(start)}
            <span />
            {next.minutes} мин
          </div>
          <h2>{finished ? "Маршрут пройден!" : next.title}</h2>
          <p>
            {finished
              ? "Выбери ситуацию и попробуй ответить без подсказки."
              : next.goal}
          </p>
          <Link
            className="button"
            to={finished ? "/speak/" + practice.id : "/lesson/" + next.id}
          >
            {finished
              ? "Ответить вслух"
              : user.v2?.lessons[next.id]
                ? "Продолжить урок"
                : "Начать урок"}
            <ArrowRight />
          </Link>
        </div>
      </section>
      <section className="daily-plan" aria-labelledby="daily-plan-title">
        <div className="daily-plan-head">
          <div>
            <span className="eyebrow">Твой план</span>
            <h2 id="daily-plan-title">На сегодня</h2>
          </div>
          <Link className="text-link" to="/progress">
            Учебная сводка <ArrowUpRight />
          </Link>
        </div>
        {plan.tasks.length ? (
          <div className="daily-plan-list">
            {plan.tasks.map((task) => {
              const Icon =
                task.kind === "review"
                  ? RotateCcw
                  : task.kind === "lesson"
                    ? Flag
                    : task.kind === "words"
                      ? BookOpen
                      : Headphones;
              return (
                <Link
                  key={task.kind}
                  to={task.href}
                  className={"daily-task daily-task-" + task.kind}
                >
                  <span className="daily-task-icon">
                    <Icon size={22} aria-hidden="true" />
                  </span>
                  <span className="daily-task-copy">
                    <span className="daily-task-kicker">{task.kicker}</span>
                    <b>{task.title}</b>
                    <small>{task.detail}</small>
                  </span>
                  {task.minutes !== null && (
                    <span className="daily-task-time">
                      ≈ {task.minutes} мин
                    </span>
                  )}
                  <ArrowUpRight
                    className="daily-task-arrow"
                    size={18}
                    aria-hidden="true"
                  />
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="daily-plan-empty">
            <p>
              На сегодня плановых повторов нет. Можно выбрать тему по настроению
              или послушать португальский.
            </p>
            <Link className="button button-secondary" to="/program">
              Выбрать тему <ArrowRight />
            </Link>
          </div>
        )}
      </section>
      <div className="atlas-heading">
        <h2>Маршрут занятий</h2>
        <Link className="text-link" to="/program">
          Все занятия <ArrowUpRight />
        </Link>
      </div>
      {sequence.map((l) => (
        <div
          key={l.id}
          className={"atlas-stop " + (complete(user, l) ? "visited" : "")}
        >
          <Link to={"/lesson/" + l.id}>
            <span>
              {complete(user, l) ? <Check /> : label(lessons.indexOf(l))}
            </span>
            <div>
              <b>{l.title}</b>
              <small>
                {complete(user, l)
                  ? "Пройдено"
                  : l.level + " · " + l.minutes + " мин"}
              </small>
            </div>
          </Link>
          <Link
            className="text-link"
            aria-label={"Ответить вслух · " + l.title}
            to={"/speak/" + l.id}
          >
            <Headphones />
            <span>Вслух</span>
          </Link>
        </div>
      ))}
      <Link className="text-link" to="/brazil">
        <MapPin />
        Моя Бразилия
      </Link>
      <br />
      <Link className="text-link atlas-exam" to="/exam">
        Подготовка к Celpe-Bras <ArrowUpRight />
      </Link>
    </div>
  );
}
const indexByLesson = lessons.map((l) =>
  normalize(
    [
      l.title,
      l.goal,
      l.content?.rule,
      ...(l.content?.phrases || []).flat(),
      l.legacy?.foundation?.rule,
      l.legacy?.expansion?.rule,
      ...(l.legacy?.examples || []).flat(),
      ...(
        l.legacy?.foundation?.words ||
        l.legacy?.expansion?.words ||
        []
      ).flat(),
    ].join(" "),
  ),
);
export function Program() {
  const [query, search] = useState("");
  const term = normalize(query);
  const [searchParams, setSearchParams] = useSearchParams();
  const stageParam = searchParams.get("stage");
  const requestedStage = stageFromSlug(stageParam) || levels.find(l => l === stageParam);
  const [level, setLevel] = useState<Level>(requestedStage || "Старт");
  useEffect(() => {
    if (requestedStage) {
      setLevel(requestedStage);
      setSelected("");
    }
  }, [requestedStage]);
  const { user } = useLearner(),
    [selected, setSelected] = useState("");
  const previewRef = useRef<HTMLElement | null>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tabs = tabsRef.current;
    const active = tabs?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!tabs || !active) return;
    const offset = active.getBoundingClientRect().left - tabs.getBoundingClientRect().left;
    if (offset < 0 || offset + active.offsetWidth > tabs.clientWidth)
      tabs.scrollLeft += offset - (tabs.clientWidth - active.offsetWidth) / 2;
  }, [level, term]);
  useEffect(() => {
    if (selected) previewRef.current?.scrollIntoView({ block: "start" });
  }, [selected]);
  const visible = lessons.filter((l, i) =>
    term ? indexByLesson[i].includes(term) : l.level === level,
  );
  const chosen = lessons.find((l) => l.id === selected);
  const levelLessons = lessons.filter((l) => l.level === level),
    completedInLevel = user
      ? levelLessons.filter((l) => complete(user, l)).length
      : 0,
    levelPercent = levelLessons.length
      ? Math.round((100 * completedInLevel) / levelLessons.length)
      : 0;
  return (
    <>
      <PageHeading
        title="Программа обучения"
        description="Выбери ступень или найди слово, пример и правило во всём курсе."
      />
      <input
        className="phrase-search"
        type="search"
        value={query}
        onChange={(e) => {
          search(e.target.value);
          setSelected("");
        }}
        placeholder="Например, кофе или café"
        aria-label="Поиск по всем занятиям"
      />
      {!term && (
        <div
          className="level-tabs"
          ref={tabsRef}
          role="tablist"
          aria-label="Ступени программы"
        >
          {levels
            .filter((level) => lessons.some((l) => l.level === level))
            .map((l) => (
              <button
                role="tab"
                aria-selected={level === l}
                key={l}
                onClick={() => {
                  setLevel(l);
                  setSelected("");
                  const slug = stageSlug(l) || l;
                  if (slug) setSearchParams({ stage: slug }, { replace: true });
                }}
              >
                {l}
              </button>
            ))}
        </div>
      )}
      <div className="section-heading">
        <div>
          <span className="eyebrow">{term ? "Все ступени" : level}</span>
          <h2>{term ? "Результаты поиска" : levelNames[level]}</h2>
        </div>
        <span className="muted">
          <span role="status">Найдено занятий · {visible.length}</span>
        </span>
      </div>
      {!term && user && levelLessons.length > 0 && (
        <div className="program-progress">
          <div className="program-progress-head">
            <span>Пройдено в ступени «{level}»</span>
            <b>
              {completedInLevel} из {levelLessons.length}
            </b>
          </div>
          <div
            className="program-progress-track"
            role="progressbar"
            aria-label={`Пройдено занятий в ступени ${level}`}
            aria-valuemin={0}
            aria-valuemax={levelLessons.length}
            aria-valuenow={completedInLevel}
            aria-valuetext={`${completedInLevel} из ${levelLessons.length} занятий`}
          >
            <span style={{ width: levelPercent + "%" }} />
          </div>
        </div>
      )}
      {!visible.length && (
        <p>
          Попробуй часть слова или{" "}
          <button className="text-link" onClick={() => search("")}>
            очисти поиск
          </button>
          .
        </p>
      )}
      {chosen && (
        <section className="lesson-overview" ref={previewRef}>
          <button
            className="close-overview"
            onClick={() => setSelected("")}
            aria-label="Закрыть описание"
          >
            ×
          </button>
          <span className="eyebrow">Занятие {lessons.indexOf(chosen) + 1}</span>
          <h2>{chosen.title}</h2>
          <p>{chosen.goal}</p>
          <p>
            {chosen.legacy?.foundation?.rule || chosen.legacy?.expansion?.rule || chosen.content?.rule}
          </p>
          {(chosen.legacy?.examples || chosen.content?.phrases)?.map(([pt, ru]) => (
            <div className="example-row" key={pt}>
              <Listen small text={pt} />
              <div>
                <b lang="pt-BR">{pt}</b>
                <p>{ru}</p>
              </div>
            </div>
          ))}
          <Button to={"/lesson/" + chosen.id}>
            {user && complete(user, chosen)
              ? "Открыть занятие"
              : "Начать занятие"}{" "}
            <ArrowUpRight />
          </Button>{" "}
          <Link className="text-link" to={"/speak/" + chosen.id}>
            <Headphones /> Ответить вслух
          </Link>
        </section>
      )}
      <div className="program-list">
        {visible.map((l) => (
          <button
            key={l.id}
            className={
              "program-item " + (user && complete(user, l) ? "completed" : "")
            }
            onClick={() => setSelected(l.id)}
          >
            <span className="lesson-number">
              {String(lessons.indexOf(l) + 1).padStart(2, "0")}
            </span>
            <div>
              <h3>{l.title}</h3>
              <p>{l.goal}</p>
            </div>
            <span>
              {user && complete(user, l) ? <Check /> : <ArrowUpRight />}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
export function Dictionary() {
  const { user, update, saveBlocked } = useLearner(),
    [deck, setDeck] = useState<DictionaryDeck>("Старт"),
    [index, setIndex] = useState(0),
    [flipped, setFlipped] = useState(false);
  const personal = legacyPersonalWords(user, legacyWords),
    vocabulary = mergeVocabulary(user, legacyWords),
    all =
      deck === "Сохранённые"
        ? personal
        : Array.from(
            new Map(
              lessons
                .filter((l) => l.level === deck)
                .flatMap((l) =>
                  lessonDictionaryPairs(l).map(
                    (w) =>
                      [w[0], { pt: w[0], ru: w[1], lesson: l.title }] as const,
                  ),
                ),
            ).values(),
          ),
    queue = all.filter(
      (w) =>
        !vocabulary[w.pt]?.known ||
        Date.parse(vocabulary[w.pt].due) <= Date.now(),
    ),
    word = queue[index % Math.max(queue.length, 1)];
  function choose(next: DictionaryDeck) {
    setDeck(next);
    setIndex(0);
    setFlipped(false);
  }
  function mark(known: boolean) {
    if (!word || saveBlocked) return;
    const previous = vocabulary[word.pt];
    update((u) => {
      const v = state(u).vocabulary;
      v[word.pt] = nextVocabularyStatus(previous, known);
    });
    setFlipped(false);
    if (!known) setIndex((i) => i + 1);
  }
  useEffect(() => {
    if (!word) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest?.("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return;
      if (event.code === "Space" || event.key === " ") {
        if (target?.closest?.("button, a, summary, [role='button']")) return;
        if (!flipped) {
          event.preventDefault();
          setFlipped(true);
        }
        return;
      }
      if (!flipped) return;
      if (saveBlocked) return;
      if (event.key === "1") {
        event.preventDefault();
        mark(false);
      } else if (event.key === "2") {
        event.preventDefault();
        mark(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [word, flipped, vocabulary, update, saveBlocked]);
  return (
    <>
      <PageHeading
        title="Мои слова"
        description="По одной карточке за раз. Сначала вспомни значение, затем проверь себя."
      />
      <p className="dictionary-intervals">
        Интервалы узнавания: 1 → 3 → 7 → 14 → 30 дней. «Помню» увеличивает
        шаг, «Ещё повторю» возвращает слово в очередь на сегодня.
      </p>
      <p className="dictionary-shortcuts">
        Клавиатура: <kbd>Пробел</kbd> — показать перевод; после перевода{" "}
        <kbd>1</kbd> — «Ещё повторю», <kbd>2</kbd> — «Помню».
      </p>
      <div className="level-tabs">
        {levels
          .filter((l) => lessons.some((lesson) => lesson.level === l))
          .map((l) => (
            <button
              aria-pressed={deck === l}
              key={l}
              onClick={() => choose(l)}
            >
              {l === "Старт" ? "Самые простые" : l}
            </button>
          ))}
        {personal.length > 0 && (
          <button
            aria-pressed={deck === "Сохранённые"}
            onClick={() => choose("Сохранённые")}
          >
            Сохранённые · {personal.length}
          </button>
        )}
      </div>
      {word ? (
        <section className="flashcard">
          <span className="eyebrow">
            {word.lesson} · В очереди {queue.length}
          </span>
          <h2 lang="pt-BR">{word.pt}</h2>
          <Listen text={word.pt} />
          {flipped ? (
            <>
              <p className="flashcard-translation">{word.ru}</p>
              <div className="flashcard-actions">
                <Button secondary disabled={saveBlocked} onClick={() => mark(false)}>
                  Ещё повторю
                </Button>
                <Button disabled={saveBlocked} onClick={() => mark(true)}>
                  <Check />
                  Помню
                </Button>
              </div>
            </>
          ) : (
            <Button secondary onClick={() => setFlipped(true)}>
              Показать перевод
            </Button>
          )}
        </section>
      ) : (
        <section className="empty-state">
          <Check />
          <h2>На сегодня всё!</h2>
          <p>
            Новые слова встречаются в занятиях. Знакомые вернутся через
            несколько дней.
          </p>
          <Button to="/program">К занятиям</Button>
        </section>
      )}
    </>
  );
}
const oralChecks: Record<string, string> = {
  "Старт": "Поздоровайся с новым соседом, назови себя и попроси повторить его имя.",
  "Первые фразы": "Расскажи, откуда ты и где сейчас живёшь. Спроси собеседника о его городе.",
  "Повседневная жизнь": "Позови друга на обед. Скажи, кто придёт, что вы любите есть и во сколько встречаетесь.",
  "Самостоятельность": "Закажи в кафе два блюда. Уточни цену и спроси, можно ли оплатить через Pix.",
  "Истории и планы": "Объясни другу, почему вчера не получилось встретиться. Предложи другое время и место.",
  "Связная речь": "Предложи соседям изменить двор. Обоснуй предложение и ответь на возражение о стоимости.",
};

export function Progress() {
  const { user } = useLearner();
  if (!user) return null;
  const vocabulary = mergeVocabulary(user, legacyWords),
    metrics = buildLearningMetrics(user, lessons, vocabulary),
    week = weekActivity(user),
    done = metrics.completed,
    startedTasks = examData.tasks.filter(task =>
      String(user.examDraft?.[task.id] || "").trim(),
    ).length,
    history = legacyHistoryEntries(user),
    personalCount = legacyPersonalWords(user, legacyWords).length,
    percent = (value: number | null) =>
      value === null ? "—" : Math.round(value * 100) + "%",
    activeStages = metrics.stages.filter(
      (stage) =>
        stage.completed > 0 ||
        stage.answered > 0 ||
        stage.mastered > 0 ||
        stage.reviewAnswered > 0,
    );
  return (
    <>
      <PageHeading
        title="Твои результаты"
        description="Пройти занятие — первый шаг. Закрепить тему — вспомнить её спустя время."
      />
      <div className="progress-hero">
        <span
          className="progress-orbit"
          style={{ "--percent": (done / lessons.length) * 100 + "%" } as any}
        >
          <strong>
            {done}
            <small>из {lessons.length}</small>
          </strong>
        </span>
        <div>
          <h2>Разговорная практика</h2>
          <p>
            Ситуаций с самооценкой —{" "}
            {Object.keys(user.v2?.speaking || {}).length} из {lessons.length}.
            Тем с серией самостоятельных ответов —{" "}
            {
              Object.values(user.v2?.speaking || {}).filter((x) => x.streak > 0)
                .length
            }
            .
          </p>
          <p>
            Проверяем понимание по ответам, а не по количеству открытых страниц.
          </p>
        </div>
      </div>
      <section
        className="learning-summary"
        aria-label="Учебная сводка по ответам и самооценке"
      >
        <div className="learning-summary-head">
          <span className="eyebrow">Твой учебный профиль</span>
          <h2>Что говорят твои ответы</h2>
        </div>
        <div className="metric-grid">
          <article className="metric-card">
            <span className="metric-label">Точность с первой попытки</span>
            <strong>{percent(metrics.accuracy)}</strong>
            <small>
              {metrics.answered
                ? `${metrics.firstCorrect} из ${metrics.answered} ответов`
                : "Пока нет ответов для оценки"}
            </small>
          </article>
          <article className="metric-card">
            <span className="metric-label">Последние повторы: с первой попытки</span>
            <strong>{percent(metrics.reviewAccuracy)}</strong>
            <small>
              {metrics.reviewAnswered
                ? `${metrics.reviewFirstCorrect} из ${metrics.reviewAnswered} на повторе`
                : "Данных о повторах пока нет"}
            </small>
          </article>
          <article className="metric-card">
            <span className="metric-label">Закреплено тем</span>
            <strong>{metrics.mastered}</strong>
            <small>подтверждено повтором спустя время</small>
          </article>
          <article className="metric-card">
            <span className="metric-label">Пора повторить</span>
            <strong>{metrics.dueReviews}</strong>
            <small>из {metrics.completed} пройденных занятий</small>
          </article>
          <article className="metric-card">
            <span className="metric-label">Слов знаю</span>
            <strong>{metrics.vocabularyKnown}</strong>
            <small>{metrics.vocabularyToReview} в очереди на повтор</small>
          </article>
          <article className="metric-card">
            <span className="metric-label">Самостоятельная речь</span>
            <strong>{metrics.speakingIndependent}</strong>
            <small>
              тем с серией · попыток самооценки: {metrics.speakingAttempts}
            </small>
          </article>
        </div>
        {activeStages.length > 0 && (
          <div
            className="stage-metrics"
            role="group"
            aria-label="Прогресс по ступеням"
          >
            {activeStages.map((stage) => (
              <div className="stage-metric" key={stage.stage}>
                <div className="stage-metric-head">
                  <b>{stage.stage}</b>
                  <span>
                    {stage.completed} из {stage.total} пройдено ·{" "}
                    {stage.mastered} закреплено
                  </span>
                </div>
                <div className="stage-metric-bar" aria-hidden="true">
                  <span
                    style={{
                      width:
                        (stage.total
                          ? (100 * stage.completed) / stage.total
                          : 0) + "%",
                    }}
                  />
                </div>
                <span className="stage-accuracy">
                  точность {percent(stage.accuracy)}
                </span>
                {oralChecks[stage.stage] && (
                  <details className="stage-oral-check">
                    <summary>Проверить себя вслух</summary>
                    <p>{oralChecks[stage.stage]}</p>
                    <p>Получилось без подсказки? Представь, что собеседник переспросил. Повтори главную мысль другими словами.</p>
                    {stage.stage === "Связная речь" && (
                      <Link className="text-link" to="/exam">К заданиям Celpe-Bras</Link>
                    )}
                  </details>
                )}
              </div>
            ))}
          </div>
        )}
        <p className="muted metric-note">
          Сводка считается по твоим ответам, повторам, словарю и самооценке
          речи. Показатели повторов относятся к последнему сохранённому
          повтору занятия; начало нового повтора очищает их до первых ответов.
          Закрепление подтверждается успешным повтором и снимается в начале
          следующего. Автоматический план повторов есть у занятий, завершённых
          в новом интерфейсе. Это не оценка CEFR и не сертификат.
        </p>
      </section>
      <section className="reading-panel" aria-labelledby="exam-progress-title">
        <h2 id="exam-progress-title">Практика Celpe-Bras</h2>
        <p>Письменные задания с черновиком — {startedTasks} из {examData.tasks.length}.</p>
        <p>{startedTasks === examData.tasks.length
          ? "Проверь, кому адресован каждый текст, чего ты просишь и какие факты из материала использовал. Затем обсуди устную тему без подсказок."
          : "Начни с одного материала. Передай основные факты своими словами и сверь ответ с чек-листом."}</p>
        <Link className="text-link" to="/exam">Открыть тренажёр Celpe-Bras</Link>
      </section>
      <section className="week-rhythm" aria-labelledby="week-rhythm-title">
        <div className="week-rhythm-head">
          <div>
            <span className="eyebrow">Ритм недели</span>
            <h2 id="week-rhythm-title">Сколько ты отвечаешь</h2>
          </div>
          <p>
            <strong>{week.activeDays} из 7</strong> дней ·{" "}
            <strong>{week.total}</strong> ответов
          </p>
        </div>
        <div className="week-bars" role="list">
          {week.days.map((day) => (
            <div
              className="week-day"
              role="listitem"
              key={day.date}
              aria-label={`${day.label}, ${day.date}: ответов ${day.count}`}
            >
              <span className="week-count">{day.count || "—"}</span>
              <div className="week-bar" aria-hidden="true">
                <span
                  style={{
                    height: day.count
                      ? Math.max(10, (100 * day.count) / Math.max(week.max, 1)) +
                        "%"
                      : "0%",
                  }}
                />
              </div>
              <span className="week-label">{day.label}</span>
            </div>
          ))}
        </div>
        <p className="muted week-note">
          Учитываются сохранённые ответы в уроках и повторах; речь, письменные
          работы без ответа и старая legacy-история не входят. Ритм помогает
          видеть регулярность, а не сравнивать себя с другими.
        </p>
      </section>
      {history.length > 0 && (
        <section className="legacy-history" aria-label="История из прежней версии">
          <span className="eyebrow">Сохранено из прежней версии</span>
          <h2>Твоя история занятий</h2>
          <p className="muted">
            В истории — {history.length} последних ответов.
            {personalCount > 0
              ? " В разделе «Сохранённые» доступно слов: " +
                personalCount +
                "."
              : ""}
          </p>
          <div>
            {history.slice(0, 5).map((entry, i) => {
              const lesson = byId(entry.lesson);
              return (
                <article
                  className="progress-item"
                  key={entry.at + "-" + i}
                >
                  <div>
                    <h3>{lesson?.title || entry.lesson || "Занятие"}</h3>
                    <p>
                      {entry.correct ? "Верно" : "Стоит повторить"} ·{" "}
                      {new Date(entry.at).toLocaleString("ru-RU", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                    {entry.answer && (
                      <p className="muted">Ответ: {entry.answer}</p>
                    )}
                  </div>
                  <span className="status-chip">
                    {entry.correct ? "Верно" : "Повторить"}
                  </span>
                </article>
              );
            })}
          </div>
        </section>
      )}
      <div className="program-list">
        {lessons
          .filter((l) => complete(user, l) || user.v2?.lessons[l.id])
          .map((l) => {
            const e = evidence(user, l);
            const nextReview = nextReviewLabel(user.v2?.lessons[l.id]?.reviewAt);
            return (
              <article className="progress-item" key={l.id}>
                <div>
                  <h3>{l.title}</h3>
                  <p>
                    {e.checked
                      ? e.first + " из " + e.checked + " верно с первой попытки"
                      : "Нет новых ответов для оценки"}
                  </p>
                  {nextReview && <p className="muted">{nextReview}</p>}
                </div>
                <span className="status-chip">
                  {e.mastered
                    ? "Закреплено"
                    : complete(user, l)
                      ? "Пройдено"
                      : "В процессе"}
                </span>
                <Link
                  className="text-link"
                  to={"/lesson/" + l.id + "?review=1"}
                >
                  Повторить
                </Link>
              </article>
            );
          })}
      </div>
    </>
  );
}
export function About() {
  return (
    <>
      <PageHeading
        title="О Bora"
        description="Бразильский португальский с понятными объяснениями на русском."
      />
      <section className="reading-panel">
        <h2>Открытый учебный проект</h2>
        <p>
          Начни с 52 вводных занятий или выбери тему в программе. Дальше доступны
          48 модулей от A1 до C2. В каждом есть фразы, грамматика, аудирование,
          чтение, письмо и разговорная практика. Обозначения уровней помогают выбрать
          материал. Для оценки готовности к Celpe-Bras попробуй задания тренажёра
          и обсуди свои ответы с преподавателем.
        </p>
        <h2>Аудио</h2>
        <p>
          Для примеров используются записи и синтетический бразильский голос.
          Если голосовой сервис недоступен, приложение может использовать голос
          pt-BR устройства. Синтетическая озвучка не является записью носителя;
          наличие голоса зависит от устройства.
        </p>
        <h2>Исходники и лицензии</h2>
        <p>
          План A1–C2 адаптирован из FreeLingo (artcc), AGPL-3.0. Исходники Bora
          доступны пользователям по той же лицензии. У учебных материалов и
          фотографий могут быть отдельные лицензии.
        </p>
        <a
          className="text-link"
          href="https://github.com/Vsevolodost/Portuguese-lessons"
        >
          Исходный код Bora
        </a>
        <a className="text-link" href="https://github.com/artcc/freelingo">
          FreeLingo
        </a>
      </section>
    </>
  );
}
export function Page({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  return <Shell route={location.pathname}>{children}</Shell>;
}
