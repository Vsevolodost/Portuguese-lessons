import type { Learner, LessonRef } from "./types";
import { complete, nextLesson } from "./domain.ts";
import {
  isVocabularyDue,
  type VocabularyState,
} from "./learning-metrics.ts";

export type DailyTaskKind = "review" | "lesson" | "words" | "speaking";
export type DailyTask = {
  kind: DailyTaskKind;
  kicker: string;
  title: string;
  detail: string;
  href: string;
  minutes: number | null;
};
export type DailyPlan = {
  tasks: DailyTask[];
  dueReviews: number;
  dueWords: number;
  speakingDue: number;
  hasNextLesson: boolean;
};

export function pluralRu(n: number, one: string, few: string, many: string) {
  const mod10 = Math.abs(n) % 10,
    mod100 = Math.abs(n) % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
function speakingDueTime(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : Infinity;
  if (typeof value === "string" && value.trim()) {
    const time = Date.parse(value);
    return Number.isFinite(time) ? time : Infinity;
  }
  return Infinity;
}

// План — только чтение уже сохранённых данных. Он не назначает домашнее
// задание и не хранит отметки «выполнено»: это подсказка, с чего начать.
export function buildDailyPlan(
  user: Learner,
  lessons: LessonRef[],
  vocabulary: Record<string, VocabularyState> = {},
  now = Date.now(),
): DailyPlan {
  const tasks: DailyTask[] = [];
  const dueLessons = lessons
    .filter((lesson) => {
      const r = user.v2?.lessons[lesson.id],
        at = Date.parse(r?.reviewAt || "");
      return !!(r?.completedAt && r.reviewAt && Number.isFinite(at) && at <= now);
    })
    .sort(
      (a, b) =>
        Date.parse(user.v2!.lessons[a.id].reviewAt!) -
        Date.parse(user.v2!.lessons[b.id].reviewAt!),
    );
  if (dueLessons.length) {
    const first = dueLessons[0];
    tasks.push({
      kind: "review",
      kicker: "Повторение",
      title: "Вернуться к темам",
      detail: `Плановый повтор: ${dueLessons.length} ${pluralRu(dueLessons.length, "тема", "темы", "тем")}. Начни с «${first.title}».`,
      href: "/lesson/" + first.id + "?review=1",
      minutes: first.minutes,
    });
  }

  const unfinished = lessons.filter((lesson) => !complete(user, lesson));
  if (unfinished.length) {
    const next = nextLesson(user, lessons),
      r = user.v2?.lessons[next.id],
      continuing = !!(r?.startedAt && !r.completedAt);
    tasks.push({
      kind: "lesson",
      kicker: continuing ? "Продолжить занятие" : "Следующее занятие",
      title: next.title,
      detail: next.goal,
      href: "/lesson/" + next.id,
      minutes: next.minutes,
    });
  }

  const dueWords = Object.values(vocabulary || {}).filter((v) =>
    isVocabularyDue(v, now),
  ).length;
  if (dueWords > 0) {
    tasks.push({
      kind: "words",
      kicker: "Словарь",
      title: "Повторить слова",
      detail: `${dueWords} ${pluralRu(dueWords, "слово", "слова", "слов")} в очереди на повтор.`,
      href: "/dictionary",
      minutes: null,
    });
  }

  const speaking = user.v2?.speaking || {},
    speakingDue = lessons
      .filter((lesson) => {
        const r = speaking[lesson.id];
        if (!(complete(user, lesson) || r)) return false;
        if (!r) return true;
        return speakingDueTime(r.due) <= now;
      })
      .sort((a, b) => {
        const time = (lesson: LessonRef) => {
          const r = speaking[lesson.id];
          if (!r) return Infinity;
          return speakingDueTime(r.due);
        };
        return time(a) - time(b);
      });
  if (speakingDue.length) {
    const first = speakingDue[0];
    tasks.push({
      kind: "speaking",
      kicker: "Разговорная практика",
      title: "Ответить вслух",
      detail: `Пора потренировать речь: «${first.title}».`,
      href: "/speak/" + first.id,
      minutes: null,
    });
  }

  return {
    tasks,
    dueReviews: dueLessons.length,
    dueWords,
    speakingDue: speakingDue.length,
    hasNextLesson: unfinished.length > 0,
  };
}
