import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Clock, MessageCircle } from "lucide-react";
import { PageHeading } from "./components";
import { useLearner } from "./store";
import exam from "./data/exam.json";
import "./exam.css";

function assetUrl(path: string) {
  return new URL(`../${path}`, window.location.href).toString();
}

type ExamSourceData =
  | { kind: "video" | "audio"; media: string; transcript: string; origin: string }
  | { kind: "text"; text: string; origin: string };

function ExamSource({ source }: { source: ExamSourceData }) {
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const retry = () => {
    setLoadFailed(false);
    setAttempt((value) => value + 1);
  };

  return (
    <section className="exam-source" aria-label="Исходный материал задания">
      <h3>Исходный материал</h3>
      {source.kind === "video" && (
        <video
          key={attempt}
          className="exam-source-media"
          controls
          playsInline
          preload="metadata"
          aria-label="Видео «Uma praça para todos»"
          onError={() => setLoadFailed(true)}
          src={assetUrl(source.media)}
        >
          Твой браузер не поддерживает воспроизведение видео.
        </video>
      )}
      {source.kind === "audio" && (
        <audio
          key={attempt}
          className="exam-source-media"
          controls
          preload="metadata"
          aria-label="Аудио «Oficina de conserto e troca»"
          onError={() => setLoadFailed(true)}
          src={assetUrl(source.media)}
        >
          Твой браузер не поддерживает воспроизведение аудио.
        </audio>
      )}
      {loadFailed && (
        <div className="exam-source-error" role="alert">
          <span>Материал не загрузился. Попробуй ещё раз.</span>
          <button type="button" className="exam-source-retry" onClick={retry}>
            Повторить загрузку
          </button>
        </div>
      )}
      {source.kind === "text" ? (
        <p className="exam-source-text" lang="pt-BR">{source.text}</p>
      ) : (
        <details className="exam-transcript">
          <summary>Открыть текст материала</summary>
          <p lang="pt-BR">{source.transcript}</p>
        </details>
      )}
      <p className="exam-source-origin">{source.origin}</p>
    </section>
  );
}

const LESSON_BY_TASK: Record<string, string> = {
  video: "familia",
  audio: "compras",
  reading1: "gostar",
  reading2: "opiniao",
};

export function Exam() {
  const { user, update, saveBlocked } = useLearner();
  const [taskId, setTaskId] = useState(exam.tasks[0].id);
  const task = exam.tasks.find((item) => item.id === taskId) || exam.tasks[0];
  const draft = String(user?.examDraft?.[task.id] || "");
  const practiceLesson = LESSON_BY_TASK[task.id] || "opiniao";

  function writeDraft(value: string) {
    if (saveBlocked) return;
    update((state) => {
      const drafts = (state.examDraft ??= {});
      drafts[task.id] = value;
    });
  }

  return (
    <>
      <PageHeading
        title="Подготовка к Celpe-Bras"
        description="Темы письменной и устной части в формате экзамена. Это учебный тренажёр Bora, а не официальный экзамен и не оценка уровня."
      />
      <div className="exam-intro">
        <div>
          <span className="eyebrow">Prática guiada</span>
          <h2>Пиши, проверяй себя и обсуждай</h2>
          <p>В письменной части — четыре задания с критериями самопроверки. Черновики сохраняются в твоём прогрессе. В устной — темы для размышления вслух и разговора с преподавателем или AI-собеседником.</p>
        </div>
        <div className="exam-time">
          <span><BookOpen size={18} aria-hidden="true" /><b>Письменная часть</b><small>4 задания · ориентир 3 часа</small></span>
          <span><MessageCircle size={18} aria-hidden="true" /><b>Устная часть</b><small>4 темы · ориентир 20 минут</small></span>
        </div>
      </div>

      <section className="exam-section" aria-labelledby="exam-writing-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Parte escrita</span>
            <h2 id="exam-writing-title">Письменные задания</h2>
          </div>
        </div>
        <div className="exam-task-tabs" role="tablist" aria-label="Письменные задания">
          {exam.tasks.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={taskId === item.id}
              className={taskId === item.id ? "active" : ""}
              onClick={() => setTaskId(item.id)}
            >
              <span>0{index + 1}</span>
              <b>{item.title.replace(/^\d+\.\s*/, "")}</b>
            </button>
          ))}
        </div>
        <article className="exam-panel" role="tabpanel">
          <div className="exam-panel-head">
            <div>
              <span className="eyebrow">{task.title}</span>
              <h2 lang="pt-BR">{task.ptTitle}</h2>
            </div>
            <span className="exam-chip"><Clock size={15} aria-hidden="true" /> черновик</span>
          </div>
          <div className="exam-prompt">
            <strong>Задание</strong>
            <p lang="pt-BR">{task.prompt}</p>
          </div>
          <ExamSource key={task.id} source={task.source as ExamSourceData} />
          <details className="exam-help">
            <summary>Подсказка по-русски</summary>
            <p>{task.help}</p>
          </details>
          <label className="exam-draft" htmlFor={`exam-draft-${task.id}`}>
            Твой черновик
            <textarea
              id={`exam-draft-${task.id}`}
              value={draft}
              readOnly={saveBlocked}
              maxLength={8000}
              placeholder="Пиши по-португальски. Черновик сохранится автоматически."
              onChange={(event) => writeDraft(event.target.value)}
            />
          </label>
          <div className="exam-draft-meta">
            <span>{draft.trim() ? `${draft.trim().split(/\s+/).length} слов в черновике` : "Черновик пока пуст"}</span>
            <span>Сохраняется в аккаунте автоматически</span>
          </div>
          <details className="exam-checklist" open>
            <summary>Чек-лист для самопроверки</summary>
            <ul>
              {task.check.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </details>
          <div className="exam-panel-actions">
            <Link className="button button-secondary" to={`/lesson/${practiceLesson}`}>
              Потренировать язык в уроке <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </article>
      </section>

      <section className="exam-section" aria-labelledby="exam-oral-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Parte oral</span>
            <h2 id="exam-oral-title">Устная часть: говори и обсуждай</h2>
          </div>
        </div>
        <div className="exam-oral-grid">
          {exam.oral.map((topic, index) => (
            <article className="exam-oral-card" key={topic.title}>
              <div className="exam-oral-photo">
                <img src={assetUrl(`assets/lessons/${topic.image}.webp`)} alt="" loading="lazy" width="960" height="540" />
                <span>0{index + 1}</span>
              </div>
              <div className="exam-oral-copy">
                <h3>{topic.title}</h3>
                <p lang="pt-BR"><b>{topic.opening}</b></p>
                <details>
                  <summary>Что раскрыть в ответе</summary>
                  <p>{topic.topic}</p>
                </details>
              </div>
            </article>
          ))}
        </div>
        <p className="exam-note">Bora не выставляет официальную оценку Celpe-Bras. Тренажёр помогает разобраться в формате, потренировать письмо и увереннее говорить на разные темы.</p>
      </section>
    </>
  );
}
