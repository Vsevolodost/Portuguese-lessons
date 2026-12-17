import type { Learner, LessonRef } from "./types";
import { complete, evidence } from "./domain.ts";

export type VocabularyState = {
  known: boolean;
  reviews: number;
  due: string;
};
export type StageMetrics = {
  stage: string;
  total: number;
  completed: number;
  mastered: number;
  due: number;
  answered: number;
  firstCorrect: number;
  accuracy: number | null;
  reviewAnswered: number;
  reviewFirstCorrect: number;
  reviewAccuracy: number | null;
};
export type LearningMetrics = {
  totalLessons: number;
  completed: number;
  mastered: number;
  dueReviews: number;
  answered: number;
  firstCorrect: number;
  accuracy: number | null;
  reviewAnswered: number;
  reviewFirstCorrect: number;
  reviewAccuracy: number | null;
  vocabularyTotal: number;
  vocabularyKnown: number;
  vocabularyToReview: number;
  speakingTopics: number;
  speakingAttempts: number;
  speakingIndependent: number;
  stages: StageMetrics[];
};

const ratio = (first: number, total: number) => (total ? first / total : null);
const isDue = (date: string | undefined, now: number) => {
  const time = Date.parse(date || "");
  return Number.isFinite(time) && time <= now;
};
export function isVocabularyDue(v: VocabularyState, now: number) {
  if (v.known !== true) return true;
  const due = Date.parse(v.due);
  return !Number.isFinite(due) || due <= now;
}

// Все показатели выводятся из уже сохранённых ответов/словаря/самооценки.
// Это описание учебной активности, а не измерение уровня CEFR или сертификация.
export function buildLearningMetrics(
  user: Learner | null | undefined,
  lessons: LessonRef[],
  vocabulary: Record<string, VocabularyState> = {},
  now = Date.now(),
): LearningMetrics {
  const stages = new Map<
    string,
    Omit<StageMetrics, "accuracy" | "reviewAccuracy">
  >();
  let completed = 0,
    mastered = 0,
    dueReviews = 0,
    answered = 0,
    firstCorrect = 0,
    reviewAnswered = 0,
    reviewFirstCorrect = 0;
  for (const lesson of lessons) {
    const e = user ? evidence(user, lesson) : { checked: 0, first: 0, mastered: false },
      record = user?.v2?.lessons[lesson.id],
      done = user ? complete(user, lesson) : false,
      due = !!(record?.completedAt && isDue(record.reviewAt, now)),
      reviews = Object.values(record?.reviewAnswers || {}),
      reviewFirst = reviews.filter((a) => a.firstCorrect).length;
    let stage = stages.get(lesson.level);
    if (!stage) {
      stage = {
        stage: lesson.level,
        total: 0,
        completed: 0,
        mastered: 0,
        due: 0,
        answered: 0,
        firstCorrect: 0,
        reviewAnswered: 0,
        reviewFirstCorrect: 0,
      };
      stages.set(lesson.level, stage);
    }
    stage.total++;
    stage.completed += done ? 1 : 0;
    stage.mastered += e.mastered ? 1 : 0;
    stage.due += due ? 1 : 0;
    stage.answered += e.checked;
    stage.firstCorrect += e.first;
    stage.reviewAnswered += reviews.length;
    stage.reviewFirstCorrect += reviewFirst;
    completed += done ? 1 : 0;
    mastered += e.mastered ? 1 : 0;
    dueReviews += due ? 1 : 0;
    answered += e.checked;
    firstCorrect += e.first;
    reviewAnswered += reviews.length;
    reviewFirstCorrect += reviewFirst;
  }
  const vocab = Object.values(vocabulary || {}),
    vocabularyKnown = vocab.filter((v) => v.known === true).length,
    vocabularyToReview = vocab.filter((v) => isVocabularyDue(v, now)).length,
    speaking = Object.values(user?.v2?.speaking || {}),
    speakingAttempts = speaking.reduce((sum, item) => {
      const n = Number(item?.attempts);
      return sum + (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
    }, 0);
  return {
    totalLessons: lessons.length,
    completed,
    mastered,
    dueReviews,
    answered,
    firstCorrect,
    accuracy: ratio(firstCorrect, answered),
    reviewAnswered,
    reviewFirstCorrect,
    reviewAccuracy: ratio(reviewFirstCorrect, reviewAnswered),
    vocabularyTotal: vocab.length,
    vocabularyKnown,
    vocabularyToReview,
    speakingTopics: speaking.length,
    speakingAttempts,
    speakingIndependent: speaking.filter((x) => Number(x?.streak) > 0).length,
    stages: [...stages.values()].map((stage) => ({
      ...stage,
      accuracy: ratio(stage.firstCorrect, stage.answered),
      reviewAccuracy: ratio(stage.reviewFirstCorrect, stage.reviewAnswered),
    })),
  };
}
