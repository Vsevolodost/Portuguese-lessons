import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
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
import { levels, lessons } from "./data";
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
      <div className="atlas-tools">
        <Link to={"/speak/" + practice.id}>
          <Headphones />
          <div>
            <b>Ответить вслух</b>
            <small>{practice.title}</small>
          </div>
          <ArrowUpRight />
        </Link>
        {review.length ? (
          <Link to={"/lesson/" + review[0].id + "?review=1"}>
            <RotateCcw />
            <div>
              <b>Пора повторить · {review.length}</b>
              <small>{review[0].title}</small>
            </div>
            <ArrowUpRight />
          </Link>
        ) : (
          <Link to="/dictionary">
            <BookOpen />
            <div>
              <b>Вспомнить слова</b>
              <small>Карточки с озвучкой</small>
            </div>
            <ArrowUpRight />
          </Link>
        )}
      </div>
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
  const { user } = useLearner(),
    [level, setLevel] = useState<Level>("Старт"),
    [selected, setSelected] = useState("");
  const previewRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (selected) previewRef.current?.scrollIntoView({ block: "start" });
  }, [selected]);
  const visible = lessons.filter((l, i) =>
    term ? indexByLesson[i].includes(term) : l.level === level,
  );
  const chosen = lessons.find((l) => l.id === selected);
  return (
    <>
      <PageHeading
        title="Программа обучения"
        description="Выбери уровень или найди слово, пример и правило во всём курсе."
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
          role="tablist"
          aria-label="Уровень программы"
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
                }}
              >
                {l}
              </button>
            ))}
        </div>
      )}
      <div className="section-heading">
        <div>
          <span className="eyebrow">{term ? "Все уровни" : level}</span>
          <h2>{term ? "Результаты поиска" : levelNames[level]}</h2>
        </div>
        <span className="muted">
          <span role="status">Найдено занятий · {visible.length}</span>
        </span>
      </div>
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
            {chosen.legacy?.foundation?.rule || chosen.legacy?.expansion?.rule}
          </p>
          {chosen.legacy?.examples.map(([pt, ru]) => (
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
  const { user, update } = useLearner(),
    [level, setLevel] = useState<Level>("Старт"),
    [index, setIndex] = useState(0),
    [flipped, setFlipped] = useState(false);
  const all = Array.from(
      new Map(
        lessons
          .filter((l) => l.level === level)
          .flatMap((l) =>
            (
              l.legacy?.foundation?.words ||
              l.legacy?.expansion?.words ||
              l.legacy?.examples ||
              []
            ).map(
              (w) => [w[0], { pt: w[0], ru: w[1], lesson: l.title }] as const,
            ),
          ),
      ).values(),
    ),
    queue = all.filter(
      (w) =>
        !user?.v2?.vocabulary[w.pt]?.known ||
        Date.parse(user.v2.vocabulary[w.pt].due) <= Date.now(),
    ),
    word = queue[index % Math.max(queue.length, 1)];
  function mark(known: boolean) {
    if (!word) return;
    update((u) => {
      const v = state(u).vocabulary;
      v[word.pt] = {
        known,
        reviews: (v[word.pt]?.reviews || 0) + 1,
        due: new Date(Date.now() + (known ? 3 : 0) * 86400000).toISOString(),
      };
    });
    setFlipped(false);
    if (!known) setIndex((i) => i + 1);
  }
  return (
    <>
      <PageHeading
        title="Мои слова"
        description="По одной карточке за раз. Сначала вспомни значение, затем проверь себя."
      />
      <div className="level-tabs">
        {levels.slice(0, 4).map((l) => (
          <button
            aria-pressed={level === l}
            key={l}
            onClick={() => {
              setLevel(l);
              setIndex(0);
              setFlipped(false);
            }}
          >
            {l === "Старт" ? "Самые простые" : l}
          </button>
        ))}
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
                <Button secondary onClick={() => mark(false)}>
                  Ещё повторю
                </Button>
                <Button onClick={() => mark(true)}>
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
export function Progress() {
  const { user } = useLearner();
  if (!user) return null;
  const done = lessons.filter((l) => complete(user, l)).length;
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
            Последний ответ без подсказки —{" "}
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
      <div className="program-list">
        {lessons
          .filter((l) => complete(user, l) || user.v2?.lessons[l.id])
          .map((l) => {
            const e = evidence(user, l);
            return (
              <article className="progress-item" key={l.id}>
                <div>
                  <h3>{l.title}</h3>
                  <p>
                    {e.checked
                      ? e.first + " из " + e.checked + " верно с первой попытки"
                      : "Нет новых ответов для оценки"}
                  </p>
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
          Программа расширяется постепенно. Доступные занятия и план будущих
          разделов отмечены отдельно. Прогресс в занятиях не является
          сертификатом CEFR.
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
