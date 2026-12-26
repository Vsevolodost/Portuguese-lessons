import {
  createDictation,
  useKeyboardDictation,
  type DictationState,
} from "./dictation";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Mic, Square, Send, ArrowLeft } from "lucide-react";
import { byId } from "./data";
import { useLearner } from "./store";
import { state } from "./domain";
import { request } from "./api";
import { Listen } from "./components";
import { aiConsentStamp, hasAiConsent } from "./ai-consent.ts";
export function Conversation() {
  const { id = "" } = useParams(),
    lesson = byId(id),
    { user, update, saveBlocked, saveError, reload, reloading } = useLearner(),
    [draft, setDraft] = useState(user?.v2?.conversations[id]?.draft || ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [micState, setMicState] = useState<DictationState>("idle"),
    [keyboardHelp, setKeyboardHelp] = useState(false),
    mic = useRef<ReturnType<typeof createDictation> | null>(null),
    input = useRef<HTMLTextAreaElement | null>(null),
    requestTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    abort = useRef<AbortController | null>(null),
    active = useRef(true),
    end = useRef<HTMLDivElement>(null),
    viewport = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const fit = () => {
      const el = viewport.current;
      if (!el) return;
      const narrow = window.innerWidth <= 900;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const reserve = narrow ? 86 : 30;
      el.style.height = Math.max(380, Math.floor(v.height - top - reserve)) + "px";
    };
    fit();
    v.addEventListener("resize", fit);
    window.addEventListener("resize", fit);
    return () => {
      v.removeEventListener("resize", fit);
      window.removeEventListener("resize", fit);
    };
  }, []);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) mic.current?.cancel();
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  const saved = user?.v2?.conversations[id],
    messages = saved?.messages || [],
    consented = hasAiConsent(user),
    savedDraft = saved?.draft || "";
  const blockedRef = useRef(saveBlocked),
    consentRef = useRef(consented),
    wasReloading = useRef(reloading);
  blockedRef.current = saveBlocked;
  consentRef.current = consented;
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      mic.current?.dispose();
      clearTimeout(requestTimer.current);
      abort.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!messages.length) return;
    end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [messages.length]);
  useEffect(() => {
    if (!saveBlocked && consented) return;
    mic.current?.cancel();
    const controller = abort.current;
    if (controller) {
      abort.current = null;
      controller.abort();
      clearTimeout(requestTimer.current);
      if (active.current) {
        setBusy(false);
        setError(
          saveBlocked
            ? "AI-запрос отменён: сохранение ответов приостановлено. Загрузи сохранённую версию и попробуй снова."
            : "AI-разговор отключён. Запрос отменён.",
        );
      }
    }
  }, [saveBlocked, consented]);
  useEffect(() => {
    if (wasReloading.current && !reloading) setDraft(savedDraft);
    wasReloading.current = reloading;
  }, [reloading, savedDraft]);
  if (!lesson || !user) return <p>Выбери занятие для разговора.</p>;
  const listening = micState !== "idle";
  function rememberDraft(text: string) {
    if (blockedRef.current || !consentRef.current) return;
    const bounded = text.slice(0, 1500);
    setDraft(bounded);
    update((u) => {
      const c = (state(u).conversations[id] ??= {
        draft: "",
        turns: 0,
        messages: [],
      });
      c.draft = bounded;
    });
  }
  function startMic() {
    if (listening) {
      mic.current?.stop();
      return;
    }
    if (saveBlocked || !consented) return;
    setError("");
    window.dispatchEvent(new Event("bora:stop-audio"));
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    if (
      useKeyboardDictation(
        navigator.userAgent,
        navigator.platform,
        navigator.maxTouchPoints,
      )
    ) {
      setKeyboardHelp(true);
      input.current?.focus();
      return;
    }
    const prefix = draft.trim();
    mic.current?.dispose();
    mic.current = createDictation({
      Recognition:
        (window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition,
      onState: (s) => {
        if (active.current) setMicState(s);
      },
      onText: (t) => {
        if (active.current) rememberDraft((prefix + " " + t).trim());
      },
      onError: (e) => {
        if (active.current) setError(e);
      },
    });
    mic.current.start();
  }
  function cancelSend() {
    abort.current?.abort();
    abort.current = null;
    clearTimeout(requestTimer.current);
    setBusy(false);
    setError("Запрос отменён. Текст ответа сохранён.");
  }
  function enableAi() {
    if (saveBlocked) return;
    setError("");
    update((u) => {
      state(u).aiConsentAt = aiConsentStamp();
    });
  }
  function disableAi() {
    if (saveBlocked) return;
    setError("");
    update((u) => {
      if (u.v2) delete u.v2.aiConsentAt;
    });
  }
  async function send() {
    if (
      !draft.trim() ||
      busy ||
      saveBlocked ||
      !lesson ||
      !user ||
      !hasAiConsent(user)
    )
      return;
    const text = draft.trim(),
      lessonTitle = lesson.title,
      lessonGoal = lesson.goal;
    setBusy(true);
    setError("");
    mic.current?.cancel();
    const controller = new AbortController();
    abort.current = controller;
    const deadline = setTimeout(() => {
      controller.abort();
      if (active.current && abort.current === controller) {
        setBusy(false);
        setError(
          "Ответ задерживается. Твой текст сохранён; попробуй отправить позже.",
        );
      }
    }, 45000);
    requestTimer.current = deadline;
    try {
      const result = await request<any>("/api/chat", {
        method: "POST",
        signal: controller.signal,
        body: {
          mode: "practice",
          language: "pt-BR",
          lessonId: id,
          lessonTitle,
          lessonGoal,
          question: text,
          history: messages
            .slice(-6)
            .map((m) => ({ role: m.role, content: m.content })),
        },
      });
      if (
        !active.current ||
        controller.signal.aborted ||
        blockedRef.current ||
        !consentRef.current
      )
        return;
      const p = result.practice;
      if (!p?.say)
        throw Error("Не удалось продолжить разговор. Попробуй ещё раз.");
      update((u) => {
        const conversations = state(u).conversations,
          c = (conversations[id] ??= { draft: "", turns: 0, messages: [] });
        c.messages.push(
          { role: "user", content: text },
          {
            role: "assistant",
            content: p.say,
            say: p.say,
            translation: p.translation,
            feedback: p.feedback,
          },
        );
        c.messages = c.messages.slice(-12);
        let total = Object.values(conversations).reduce(
          (n, v) => n + v.messages.length,
          0,
        );
        for (const old of Object.keys(conversations))
          while (total > 60 && conversations[old].messages.length > 2) {
            conversations[old].messages.splice(0, 2);
            total -= 2;
          }
        c.draft = "";
        c.turns++;
      });
      setDraft("");
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof Error ? e.message : "Не удалось отправить ответ.",
        );
    } finally {
      clearTimeout(deadline);
      if (abort.current === controller) {
        abort.current = null;
        if (active.current) setBusy(false);
      }
    }
  }
  return (
    <div className="conversation-page" ref={viewport}>
      <header className="conversation-header">
        <Link className="text-link" to={"/lesson/" + id}>
          <ArrowLeft />К занятию
        </Link>
        <Link className="text-link" to="/">
          Завершить разговор
        </Link>
      </header>
      <div className="conversation-title">
        <span className="eyebrow">Практика по теме</span>
        <h1>{lesson.title}</h1>
        <p>{lesson.legacy?.mission || lesson.goal}</p>
      </div>
      {saveBlocked && (
        <div className="save-block conversation-save-block" role="alert">
          <p>
            {saveError ||
              "Сохранение ответов приостановлено. Загрузи сохранённую версию, чтобы продолжить разговор."}
          </p>
          <button
            type="button"
            className="button button-secondary"
            disabled={reloading}
            onClick={reload}
          >
            {reloading
              ? "Загружаю сохранённые ответы…"
              : "Загрузить сохранённые ответы"}
          </button>
        </div>
      )}
      <div className="conversation-messages" role="log" aria-label="Разговор">
        {!messages.length && (
          <article className="message assistant">
            <strong>Давай попробуем вместе</strong>
            <p>
              {consented
                ? "Напиши одну из фраз занятия. Я отвечу коротко, а если будет трудно — объясню по-русски."
                : "AI-разговор требует отдельного согласия. Посмотри, что важно знать, и включи его кнопкой ниже."}
            </p>
            <div className="conversation-starters">
              {lesson.legacy?.examples.slice(0, 2).map((e) => (
                <button
                  className="word-chip"
                  key={e[0]}
                  disabled={saveBlocked || !consented}
                  onClick={() => rememberDraft(e[0])}
                >
                  {e[0]}
                </button>
              ))}
            </div>
          </article>
        )}
        {messages.map((m, i) => (
          <article className={"message " + m.role} key={i}>
            <small>{m.role === "user" ? "Ты" : "Bora"}</small>
            <p lang="pt-BR">{m.say || m.content}</p>
            {m.translation && (
              <p className="message-translation">{m.translation}</p>
            )}
            {m.feedback && <p className="message-feedback">{m.feedback}</p>}
            {m.say && <Listen text={m.say} />}
          </article>
        ))}
        {busy && (
          <div role="status">
            <p>Bora отвечает…</p>
            <button type="button" className="text-link" onClick={cancelSend}>
              Отменить ожидание
            </button>
          </div>
        )}
        <div ref={end} />
      </div>
      {!consented ? (
        <section className="ai-consent" aria-labelledby="ai-consent-title">
          <h2 id="ai-consent-title">AI-разговор: что важно знать</h2>
          <p>
            Bora отправит выбранному AI-провайдеру твой текст, последние
            сообщения этого диалога (до 6) и тему с целью урока. Email, имя
            аккаунта и прогресс других уроков не отправляются.
          </p>
          <p>
            AI может ошибаться и не оценивает произношение. Не вводи здесь
            пароли, платёжные данные, документы или чужие личные данные.
          </p>
          <p>
            Ответы сохраняются в твоём прогрессе. Согласие можно отозвать
            кнопкой «Отключить AI».
          </p>
          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
          <div className="ai-consent-actions">
            <button
              type="button"
              className="button"
              disabled={saveBlocked}
              onClick={enableAi}
            >
              <Send />
              Включить AI-разговор
            </button>
          </div>
        </section>
      ) : (
        <form
        className="conversation-composer"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <label htmlFor="conversation-answer">Твой ответ</label>
        <textarea
          id="conversation-answer"
          ref={input}
          readOnly={listening || saveBlocked}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            update((u) => {
              const c = (state(u).conversations[id] ??= {
                draft: "",
                turns: 0,
                messages: [],
              });
              c.draft = e.target.value;
            });
          }}
          maxLength={1500}
          placeholder="Напиши по-португальски или задай вопрос по-русски"
        />
        <div>
          <button
            className={
              "button button-secondary " + (listening ? "recording" : "")
            }
            type="button"
            disabled={busy || (saveBlocked && !listening)}
            onClick={startMic}
          >
            {listening ? <Square /> : <Mic />}
            {micState === "starting"
              ? "Отменить"
              : micState === "stopping"
                ? "Завершаю…"
                : listening
                  ? "Остановить"
                  : "Сказать"}
          </button>
          <button
            className="button"
            disabled={busy || listening || saveBlocked || !draft.trim()}
          >
            <Send />
            Отправить
          </button>
        </div>
        {keyboardHelp && (
          <p role="status">
            На iPhone используй микрофон на экранной клавиатуре. Для
            португальской речи выбери португальскую клавиатуру. Затем проверь
            текст и нажми «Отправить».
          </p>
        )}
        {listening && (
          <p role="status">
            {micState === "starting"
              ? "Разреши доступ к микрофону. Запуск можно отменить."
              : micState === "stopping"
                ? "Завершаю диктовку…"
                : "Слушаю до 20 секунд. Затем проверь текст и нажми «Отправить»."}
          </p>
        )}
        <p className="ai-privacy-note">
          Реплики, последние сообщения и тема урока уходят AI-провайдеру. Не
          вводи личные данные.{" "}
          <button
            type="button"
            className="text-link"
            disabled={saveBlocked}
            onClick={disableAi}
          >
            Отключить AI
          </button>
        </p>
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
        </form>
      )}
    </div>
  );
}
