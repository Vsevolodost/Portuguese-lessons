export const VOCAB_INTERVALS_DAYS = [1, 3, 7, 14, 30] as const;
const DAY_MS = 86400000;

export type ScheduledVocabulary = {
  known: boolean;
  reviews: number;
  due: string;
  stage?: number;
};

function previousStage(previous: ScheduledVocabulary | undefined) {
  if (!previous || previous.known !== true) return 0;
  const stage = Number(previous.stage);
  return Number.isFinite(stage)
    ? Math.min(VOCAB_INTERVALS_DAYS.length, Math.max(0, Math.floor(stage)))
    : 0;
}
function previousReviews(previous: ScheduledVocabulary | undefined) {
  const reviews = Number(previous?.reviews);
  return Number.isFinite(reviews) && reviews > 0 ? Math.floor(reviews) : 0;
}

// Личное расписание узнавания слов. Это не сертификация и не оценка речи:
// при «Помню» серия растёт 1→3→7→14→30 дней и дальше держится 30,
// при «Ещё повторю» слово возвращается в очередь сегодня, серия сбрасывается.
export function nextVocabularyStatus(
  previous: ScheduledVocabulary | undefined,
  remembered: boolean,
  now = Date.now(),
): ScheduledVocabulary {
  const reviews = previousReviews(previous) + 1;
  if (!remembered)
    return {
      known: false,
      reviews,
      stage: 0,
      due: new Date(now).toISOString(),
    };
  const stage = Math.min(
      VOCAB_INTERVALS_DAYS.length,
      previousStage(previous) + 1,
    ),
    days = VOCAB_INTERVALS_DAYS[stage - 1];
  return {
    known: true,
    reviews,
    stage,
    due: new Date(now + days * DAY_MS).toISOString(),
  };
}

export function vocabularyIntervalDays(
  state: ScheduledVocabulary | undefined,
): number | null {
  if (!state || state.known !== true) return null;
  const stage = previousStage(state);
  return stage > 0 ? VOCAB_INTERVALS_DAYS[stage - 1] : null;
}
