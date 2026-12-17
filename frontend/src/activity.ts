import type { Learner } from "./types";

const DAY_MS = 86400000;
export const ACTIVITY_DAYS = 60;
const WEEKDAYS = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];

export type WeekDay = { date: string; label: string; count: number };
export type WeekActivity = {
  days: WeekDay[];
  total: number;
  activeDays: number;
  max: number;
};

export function activityDay(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}
function countOf(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(value))
    : 0;
}

// Счётчик — только локальная статистика регулярности в прогрессе ученика.
// Никаких идентификаторов, текстов ответов или внешней телеметрии.
export function recordActivity(u: Learner, now = Date.now()) {
  const v = (u.v2 ??= {
      version: 1,
      lessons: {},
      vocabulary: {},
      conversations: {},
    }),
    activity =
      v.activity && typeof v.activity === "object" && !Array.isArray(v.activity)
        ? v.activity
        : (v.activity = {}),
    day = activityDay(now),
    next = Math.min(Number.MAX_SAFE_INTEGER, countOf(activity[day]) + 1);
  activity[day] = next;
  const cutoff = activityDay(now - (ACTIVITY_DAYS - 1) * DAY_MS);
  for (const key of Object.keys(activity))
    if (key < cutoff) delete activity[key];
  return next;
}

export function weekActivity(
  user: Learner | null | undefined,
  now = Date.now(),
): WeekActivity {
  const stored = user?.v2?.activity || {},
    days: WeekDay[] = [];
  for (let i = 6; i >= 0; i--) {
    const time = now - i * DAY_MS,
      date = activityDay(time);
    days.push({
      date,
      label: WEEKDAYS[new Date(time).getUTCDay()],
      count: countOf(stored[date]),
    });
  }
  return {
    days,
    total: days.reduce((sum, day) => sum + day.count, 0),
    activeDays: days.filter((day) => day.count > 0).length,
    max: Math.max(0, ...days.map((day) => day.count)),
  };
}
