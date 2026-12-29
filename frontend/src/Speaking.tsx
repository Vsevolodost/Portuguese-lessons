import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Mic,
  Square,
  Ear,
  RotateCcw,
} from "lucide-react";
import { Listen } from "./components";
import { byId, lessons } from "./data";
import { complete, state } from "./domain";
import { useLearner } from "./store";
import type { Learner } from "./types";
import scenes from "./data/scenes.json";

export function practiceQueue(user: Learner) {
  const progress = user.v2?.speaking;
  const eligible = lessons.filter((l) => complete(user, l) || progress?.[l.id]);
  const date = (id: string) => progress?.[id]?.due ?? Infinity;
  return eligible
    .filter((l) => !progress?.[l.id] || date(l.id) <= Date.now())
    .sort((a, b) => date(a.id) - date(b.id));
}

function Recorder({ compare }: { compare: boolean }) {
  const playback = useRef<HTMLAudioElement>(null);
  const [mode, setMode] = useState("idle"),
    [src, setSrc] = useState("");
  const active = useRef<MediaRecorder | null>(null),
    version = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  function stop() {
    clearTimeout(timer.current);
    const r = active.current;
    active.current = null;
    if (r && r.state !== "inactive") r.stop();
    r?.stream.getTracks().forEach((t) => t.stop());
  }
  useEffect(() => {
    function cancel(event?: Event) {
      if (!(event instanceof CustomEvent && event.detail === playback.current))
        playback.current?.pause();
      version.current++;
      stop();
      setMode("idle");
    }
    function hide() {
      if (document.hidden) cancel();
    }
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("bora:stop-audio", cancel);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("bora:stop-audio", cancel);
      version.current++;
      stop();
    };
  }, []);
  useEffect(
    () => () => {
      if (src) URL.revokeObjectURL(src);
    },
    [src],
  );
  async function start() {
    window.dispatchEvent(new Event("bora:stop-audio"));
    setSrc("");
    const run = ++version.current;
    setMode("waiting");
    function fail() {
      if (run !== version.current) return;
      version.current++;
      stop();
      setMode("error");
    }
    timer.current = window.setTimeout(fail, 15000);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (run !== version.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      clearTimeout(timer.current);
      const recorder = (active.current = new MediaRecorder(stream));
      const parts: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      recorder.onerror = fail;
      recorder.onstop = () => {
        if (run !== version.current) return;
        if (!parts.length) return fail();
        stop();
        setSrc(
          URL.createObjectURL(
            new Blob(parts, { type: recorder.mimeType || parts[0].type }),
          ),
        );
        setMode("idle");
      };
      recorder.start();
      setMode("live");
      timer.current = window.setTimeout(stop, 30000);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      fail();
    }
  }
  if (
    (compare && !src) ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === "undefined"
  )
    return null;
  return (
    <div className="self-record">
      {compare ? (
        <small>Твой ответ</small>
      ) : mode === "live" ? (
        <button className="button" onClick={stop}>
          <Square />
          Остановить запись
        </button>
      ) : mode === "waiting" ? (
        <button
          className="text-link"
          onClick={() => {
            version.current++;
            stop();
            setMode("idle");
          }}
        >
          Отменить запрос микрофона
        </button>
      ) : (
        <button className="text-link" onClick={start}>
          <Mic />
          {src ? "Записать заново" : "Записать себя"}
        </button>
      )}
      {mode === "error" ? (
        <small role="alert">Микрофон недоступен. Просто ответь вслух.</small>
      ) : (
        !src && <small>До 30 секунд · Только на устройстве</small>
      )}
      {src && (
        <audio
          ref={playback}
          aria-label="Мой ответ"
          controls
          src={src}
          onPlay={() =>
            window.dispatchEvent(
              new CustomEvent("bora:stop-audio", { detail: playback.current }),
            )
          }
        />
      )}
    </div>
  );
}

export function Speaking() {
  const { id = "" } = useParams();
  return <Round key={id} id={id} />;
}
function Round({ id }: { id: string }) {
  const { user, update } = useLearner();
  const [show, reveal] = useState(false),
    [result, setResult] = useState("");
  const [help, hint] = useState(false);
  const lesson = byId(id), unit = lesson?.content;
  const turn = lesson?.kind === "grammar" || lesson?.kind === "reading" ? 2 : 0;
  const free = lesson?.kind === "review";
  const scene = unit ? {
    cue: free ? "" : unit.phrases[turn][0],
    cueRu: free ? "Попробуй ответить без опоры на текст." : unit.phrases[turn][1],
    task: free ? unit.oral : "Ответь собеседнику своими словами. Продолжи диалог.",
    answer: unit.phrases[turn + 1][0],
    answerRu: unit.phrases[turn + 1][1],
    tip: unit.rule,
  } : scenes[id as keyof typeof scenes];
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [show, result]);
  if (!user || !lesson || !scene) return <Link to="/">К занятиям</Link>;
  const next = practiceQueue(user).find((l) => l.id !== id);
  function rate(solo: boolean) {
    window.dispatchEvent(new Event("bora:stop-audio"));
    let delay = -1;
    update((u) => {
      const log = (state(u).speaking ??= {});
      const last = log[id];
      const streak = solo ? Math.min(5, (last?.streak ?? 0) + 1) : 0;
      delay = [0, 1, 3, 7, 14, 30][streak];
      log[id] = {
        streak,
        attempts: (last?.attempts ?? 0) + 1,
        due: Date.now() + (delay ? delay * 86400000 : 600000),
      };
    });
    if (delay < 0) return;
    setResult(
      delay === 0
        ? "Повтори через 10 минут"
        : delay === 1
          ? "Повтори завтра"
          : "Повтори через " + delay + " дн.",
    );
  }
  return (
    <section className="studio">
      <Link className="text-link" to="/">
        <ArrowLeft />К занятиям
      </Link>
      <div className="studio-body">
        <span className="eyebrow">Разговорная практика · {lesson.level}</span>
        <h1>{lesson.title}</h1>
        {result ? (
          <div role="status">
            <h2>{result}</h2>
            <div className="studio-actions">
              {next && (
                <Link className="button" to={"/speak/" + next.id}>
                  Ещё ситуация <ArrowRight />
                </Link>
              )}
              <button
                className="button button-secondary"
                onClick={() => {
                  setResult("");
                  reveal(false);
                  hint(false);
                }}
              >
                <RotateCcw />
                Ещё раз
              </button>
              <Link className="text-link" to="/">
                Закончить практику
              </Link>
            </div>
          </div>
        ) : (
          <>
            {show ? null : scene.cue ? (
              <div className="prompt-line">
                <Listen text={scene.cue} />
                <details>
                  <summary>Текст и перевод</summary>
                  <b lang="pt-BR">{scene.cue}</b>
                  <p>{scene.cueRu}</p>
                </details>
              </div>
            ) : (
              <p>{scene.cueRu}</p>
            )}
            <h2>{show ? free ? "Полезная фраза из диалога" : "Пример ответа" : scene.task}</h2>
            {!show && (
              <button
                className="text-link"
                aria-expanded={help}
                onClick={() => hint(!help)}
              >
                {help ? "Скрыть подсказку" : "Нужна подсказка"}
              </button>
            )}
            {help && !show && <p>{scene.tip}</p>}
            <Recorder compare={show} />
            {show ? (
              <div className="compare" aria-live="polite">
                <div className="model-line">
                  <strong lang="pt-BR">{scene.answer}</strong>
                  <Listen text={scene.answer} small />
                </div>
                <p>{scene.answerRu}</p>
                <p>{scene.tip}</p>
                <b>Удалось передать смысл без подсказки?</b>
                <p>Сравни свой ответ с примером. Можно сказать иначе. Проверь, что ответил на вопрос и произнёс ключевые слова разборчиво.</p>
                <div className="studio-actions">
                  <button className="button" onClick={() => rate(true)}>
                    <Check />
                    Ответил сам
                  </button>
                  <button
                    className="button button-secondary"
                    onClick={() => rate(false)}
                  >
                    С подсказкой
                  </button>
                  <button
                    className="text-link"
                    onClick={() => {
                      reveal(false);
                      hint(false);
                    }}
                  >
                    Попробовать ещё
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="button"
                onClick={() => {
                  window.dispatchEvent(new Event("bora:stop-audio"));
                  reveal(true);
                }}
              >
                <Ear />
                Сравнить с примером
              </button>
            )}
          </>
        )}
      </div>
      <Link className="text-link" to={"/lesson/" + id}>
        Открыть урок <ArrowRight />
      </Link>
    </section>
  );
}
