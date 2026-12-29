import type { Learner, LessonRecord, LessonRef, Answer } from "./types";
import { recordActivity } from "./activity.ts";
const DAY_MS = 86400000;
const REVIEW_PASS_RATIO = 0.8;
const REVIEW_INTERVALS_DAYS = [3, 7, 14, 30] as const;
function reviewResult(r: LessonRecord | undefined) {
  const values = Object.values(r?.reviewAnswers || {});
  const first = values.filter((a) => a.firstCorrect).length;
  return {
    total: values.length,
    first,
    ratio: values.length ? first / values.length : 0,
    allCorrect: values.length > 0 && values.every((a) => a.correct),
  };
}
export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
export function state(u: Learner) {
  return (u.v2 ??= {
    version: 1,
    lessons: {},
    vocabulary: {},
    conversations: {},
  });
}
export function record(u: Learner, id: string): LessonRecord {
  return (state(u).lessons[id] ??= {
    index: 0,
    answers: {},
    drafts: {},
    tokens: [],
    startedAt: new Date().toISOString(),
  });
}
export function legacyDone(u: Learner, l: LessonRef) {
  const r = u.courseProgress?.["pt/" + l.id];
  return l.legacy?.foundation
    ? !!r?.guided?.finishedAt && r.guided.version === 2
    : !!r?.done;
}
export function complete(u: Learner, l: LessonRef) {
  return !!u.v2?.lessons[l.id]?.completedAt || legacyDone(u, l);
}
export function evidence(u: Learner, l: LessonRef) {
  const r = u.v2?.lessons[l.id],
    review = reviewResult(r),
    answers = Object.values(r?.answers || {}),
    checked = answers.length,
    first = answers.filter((a) => a.firstCorrect).length;
  return {
    checked,
    first,
    ratio: checked ? first / checked : 0,
    reviewed: !!r?.reviewedAt,
    mastered:
      !!r?.completedAt &&
      review.total >= 3 &&
      review.allCorrect &&
      review.ratio >= REVIEW_PASS_RATIO &&
      !!r.reviewedAt,
  };
}
export function answer(
  u: Learner,
  id: string,
  key: string,
  value: string | number,
  correct: boolean,
  review = false,
) {
  const r = record(u, id),
    answers = review ? (r.reviewAnswers ??= {}) : r.answers,
    previous = answers[key];
  if (review) r.reviewStartedAt ??= new Date().toISOString();
  if (previous?.correct) return;
  answers[key] = {
    value,
    correct,
    attempts: (previous?.attempts || 0) + 1,
    at: new Date().toISOString(),
    firstCorrect: previous ? previous.firstCorrect : correct,
  } satisfies Answer;
  recordActivity(u);
}
export function finish(u: Learner, id: string) {
  const r = record(u, id);
  r.completedAt ??= new Date().toISOString();
  if (r.reviewStage === undefined) r.reviewStage = r.reviewedAt ? 1 : 0;
  if (!r.reviewAt)
    r.reviewAt = new Date(Date.now() + DAY_MS).toISOString();
}
export function startReview(u: Learner, id: string) {
  const r = record(u, id);
  if (r.reviewStage === undefined) r.reviewStage = r.reviewedAt ? 1 : 0;
  r.reviewIndex = 0;
  r.reviewAnswers = {};
  r.reviewWritten = {};
  r.reviewStartedAt = new Date().toISOString();
  delete r.reviewedAt;
}
export function due(u: Learner, lessons: LessonRef[]) {
  return lessons.filter((l) => {
    const r = u.v2?.lessons[l.id];
    return r?.completedAt && r.reviewAt && Date.parse(r.reviewAt) <= Date.now();
  });
}
export function nextLesson(u: Learner, lessons: LessonRef[]) {
  return (
    lessons.find((l) => l.id === u.v2?.current && !complete(u, l)) ||
    lessons.find(l => l.content && l.prerequisite === u.v2?.current && !complete(u, l)) ||
    lessons.find((l) => l.id === u.currentLesson && !complete(u, l)) ||
    lessons.find((l) => !complete(u, l)) ||
    lessons[0]
  );
}
export const levelNames: Record<string, string> = {
  Старт: "С полного нуля",
  "Первые фразы": "Первые фразы: происхождение, состояние, артикли и отрицание",
  "Повседневная жизнь":
    "Повседневная жизнь: семья, распорядок, предпочтения, числа и время",
  Самостоятельность:
    "Самостоятельность в Бразилии: кафе, покупки, город, здоровье, сообщения",
  "Истории и планы": "Истории и планы: будущее, прошлое, сравнения и условия",
  "Связная речь":
    "Связная речь и письменные задачи: связки, мнение, письмо, изложение и разговор",
  // Плановые CEFR-ступени для будущих утверждённых packs; в витрине уроков не используются.
  A1: "Первые разговоры",
  A2: "Самостоятельно в быту",
  B1: "Разговор на знакомые темы",
  B2: "Обсуждать и аргументировать",
  C1: "Точная и гибкая речь",
  C2: "Тонкости и свободное владение",
};
export function estimate(minutes: number, hours: [number, number]) {
  const daily = Math.max(5, minutes) / 60;
  return hours.map((h) => Math.ceil(h / daily / 30)) as [number, number];
}

export function finishReview(u: Learner, id: string, complete: boolean) {
  const r = record(u, id),
    now = Date.now(),
    scheduled = Date.parse(r.reviewAt || ""),
    started = Date.parse(r.reviewStartedAt || "");
  if (
    !complete ||
    !r.completedAt ||
    !r.reviewAt ||
    !(scheduled <= now) ||
    !r.reviewStartedAt ||
    !Number.isFinite(started) ||
    started < scheduled
  )
    return;
  const review = reviewResult(r);
  if (
    review.total < 3 ||
    !review.allCorrect ||
    review.ratio < REVIEW_PASS_RATIO
  ) {
    r.reviewStage = 0;
    delete r.reviewedAt;
    r.reviewAt = new Date(now + DAY_MS).toISOString();
    return;
  }
  const previous = Math.max(0, r.reviewStage ?? (r.reviewedAt ? 1 : 0));
  const days =
    REVIEW_INTERVALS_DAYS[
      Math.min(previous, REVIEW_INTERVALS_DAYS.length - 1)
    ];
  r.reviewStage = Math.min(previous + 1, REVIEW_INTERVALS_DAYS.length);
  r.reviewedAt = new Date(now).toISOString();
  r.reviewAt = new Date(now + days * DAY_MS).toISOString();
}
