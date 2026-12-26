import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check, Clock, MapPin, MessageCircle } from "lucide-react";
import { Brand } from "./components";
import { useLearner } from "./store";
import {
  EXPERIENCE_OPTIONS,
  GOAL_OPTIONS,
  MINUTE_OPTIONS,
  normalizeExperience,
  normalizeGoal,
  normalizeMinutes,
} from "./profile-options";

const STEPS = ["Знакомство", "Твой ритм", "Готово"];

export function Onboarding() {
  const { user, update, saveBlocked } = useLearner();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(user?.name || "");
  const [goal, setGoal] = useState(normalizeGoal(user?.goal || ""));
  const [minutes, setMinutes] = useState(normalizeMinutes(user?.minutes || ""));
  const [experience, setExperience] = useState(normalizeExperience(user?.experience || ""));
  const cleanName = name.trim().replace(/\s+/g, " ");
  const nameReady = cleanName.length >= 2 && cleanName.length <= 40;
  const chosenGoal = GOAL_OPTIONS.find((item) => item.value === goal)!;
  const chosenMinutes = MINUTE_OPTIONS.find((item) => item.value === minutes)!;
  const chosenExperience = EXPERIENCE_OPTIONS.find((item) => item.value === experience)!;

  function finish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < 2) {
      if (step === 0 && !nameReady) return;
      setStep(step + 1);
      return;
    }
    if (!nameReady || saveBlocked) return;
    window.scrollTo(0, 0);
    update((draft) => {
      draft.name = cleanName;
      draft.goal = goal;
      draft.minutes = minutes;
      draft.experience = experience;
      draft.onboarded = true;
    });
  }

  return (
    <main className="onboarding-shell">
      <section className="onboarding-visual" aria-label="Первый шаг в Bora">
        <div className="onboarding-visual-copy">
          <span className="eyebrow">Seu primeiro passo</span>
          <h1>Vamos encontrar<br />o seu ritmo.</h1>
          <p>Расскажи немного о себе — Bora соберёт спокойный маршрут из коротких уроков, живых фраз и повторений.</p>
          <ol className="onboarding-itinerary" aria-label="Что тебя ждёт">
            {STEPS.map((label, index) => (
              <li key={label} className={index === step ? "active" : index < step ? "done" : ""}>
                <span>{index < step ? <Check size={16} aria-hidden="true" /> : `0${index + 1}`}</span>
                <div>
                  <b>{label}</b>
                  <small>{index === 0 ? "Имя и цель обучения" : index === 1 ? "Удобное время и опыт" : "Выбор темпа и старт"}</small>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="onboarding-panel">
        <div className="auth-brand onboarding-brand"><Brand /></div>
        <form className="onboarding-card" onSubmit={finish} noValidate>
          <div className="onboarding-progress" aria-label={`Шаг ${step + 1} из 3`}>
            <div>
              {STEPS.map((label, index) => (
                <i key={label} className={index <= step ? "on" : ""} />
              ))}
            </div>
            <span>Шаг {step + 1} из 3 · {STEPS[step]}</span>
          </div>

          {step === 0 && (
            <div className="onboarding-step">
              <span className="eyebrow">Vamos começar?</span>
              <h1>Давай знакомиться</h1>
              <p className="onboarding-lead">Как к тебе обращаться и зачем ты учишь португальский?</p>
              <label className="onboarding-name">
                Как тебя называть?
                <input
                  name="name"
                  autoFocus
                  autoComplete="given-name"
                  maxLength={40}
                  placeholder="Например, Ана"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
                <small>{cleanName.length > 0 && !nameReady ? "Введи имя от 2 до 40 символов." : "Так тебя будут встречать в Bora."}</small>
              </label>
              <fieldset className="onboarding-fieldset">
                <legend>Для чего учишь португальский?</legend>
                <div className="onboarding-options onboarding-goals">
                  {GOAL_OPTIONS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={"onboarding-option " + (goal === item.value ? "selected" : "")}
                      aria-pressed={goal === item.value}
                      onClick={() => setGoal(item.value)}
                    >
                      <span className="onboarding-option-mark"><Check size={15} aria-hidden="true" /></span>
                      <span><b>{item.title}</b><small>{item.hint}</small></span>
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          )}

          {step === 1 && (
            <div className="onboarding-step">
              <span className="eyebrow">No seu tempo</span>
              <h1>Твой комфортный ритм</h1>
              <p className="onboarding-lead">Сколько времени удобно уделять занятиям и что уже получается?</p>
              <fieldset className="onboarding-fieldset">
                <legend><Clock size={17} aria-hidden="true" /> Сколько минут в день удобно?</legend>
                <div className="onboarding-options onboarding-compact">
                  {MINUTE_OPTIONS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={"onboarding-option " + (minutes === item.value ? "selected" : "")}
                      aria-pressed={minutes === item.value}
                      onClick={() => setMinutes(item.value)}
                    >
                      <span><b>{item.title}</b><small>{item.hint}</small></span>
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="onboarding-fieldset">
                <legend><MessageCircle size={17} aria-hidden="true" /> Твой опыт с португальским</legend>
                <div className="onboarding-options onboarding-compact">
                  {EXPERIENCE_OPTIONS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={"onboarding-option " + (experience === item.value ? "selected" : "")}
                      aria-pressed={experience === item.value}
                      onClick={() => setExperience(item.value)}
                    >
                      <span><b>{item.title}</b><small>{item.hint}</small></span>
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          )}

          {step === 2 && (
            <div className="onboarding-step">
              <span className="eyebrow">Tudo pronto</span>
              <h1>Твой маршрут готов</h1>
              <p className="onboarding-lead">Проверь настройки. Их всегда можно изменить в профиле.</p>
              <dl className="onboarding-summary">
                <div><dt>Имя</dt><dd>{cleanName}</dd></div>
                <div><dt><MapPin size={16} aria-hidden="true" /> Цель</dt><dd><b>{chosenGoal.title}</b><small>{chosenGoal.hint}</small></dd></div>
                <div><dt><Clock size={16} aria-hidden="true" /> Время</dt><dd><b>{chosenMinutes.title}</b><small>{chosenMinutes.hint}</small></dd></div>
                <div><dt><MessageCircle size={16} aria-hidden="true" /> Опыт</dt><dd><b>{chosenExperience.title}</b><small>{chosenExperience.hint}</small></dd></div>
              </dl>
              <p className="onboarding-callout">Начнём с первых слов и коротких диалогов. Bora сохранит уроки, слова и прогресс в твоём аккаунте.</p>
              {saveBlocked && <p className="auth-error" role="alert">Сохранение сейчас недоступно. Обнови страницу и попробуй ещё раз.</p>}
            </div>
          )}

          <div className="onboarding-actions">
            {step > 0 ? (
              <button type="button" className="button button-secondary" onClick={() => setStep(step - 1)}>
                <ArrowLeft size={17} aria-hidden="true" /> Назад
              </button>
            ) : <span />}
            {step < 2 ? (
              <button type="submit" className="button" disabled={step === 0 && !nameReady}>
                Продолжить <ArrowRight size={17} aria-hidden="true" />
              </button>
            ) : (
              <button type="submit" className="button" disabled={!nameReady || saveBlocked}>
                Начать учиться <ArrowRight size={17} aria-hidden="true" />
              </button>
            )}
          </div>
        </form>
        <p className="auth-footnote">© Bora · Português do Brasil</p>
      </section>
    </main>
  );
}
