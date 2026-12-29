import basic from "./data/units-a.json";
import intermediate from "./data/units-b.json";
import advanced from "./data/units-c.json";
import rawLegacy from "./data/legacy.json";
import rawCurriculum from "./data/curriculum.json";
import rawPacks from "./data/packs.json";
import type { LegacyLesson, LessonRef, Unit, Pack, Level } from "./types";
import { stageForLesson } from "./course-stage";
export const legacy = rawLegacy as unknown as LegacyLesson[];
export const packs = rawPacks as unknown as Pack[];
export const units = (rawCurriculum as unknown as Unit[]).map((u) => ({
  ...u,
  pack: packs.find((p) => p.id === u.id && p.reviewStatus === "reviewed"),
}));
export const lessons: LessonRef[] = legacy.map((l, i) => ({
  id: l.id,
  title: l.title,
  level: stageForLesson(i, !!l.foundation),
  kind: l.foundation ? "foundation" : "lesson",
  goal: l.foundation?.goal || l.scene,
  legacy: l,
  minutes: l.foundation
    ? Math.max(
        5,
        Number((l.foundation as any).minutes?.match(/[0-9]+/)?.[0]) || 12,
      )
    : 25,
  prerequisite: i ? legacy[i - 1].id : undefined,
}));
const kinds = [
  ["vocabulary", "Слова и фразы"],
  ["grammar", "Как устроена фраза"],
  ["listening", "Понимаю на слух"],
  ["reading", "Читаю и понимаю"],
  ["writing", "Пишу по ситуации"],
  ["review", "Закрепляю и общаюсь"],
];
const materials = [...basic, ...intermediate, ...advanced];
for (const u of units) {
  const content = materials.find(item => item.id === u.id);
  if (!content) throw new Error("Missing module " + u.id);
  const goals = [
    u.goals[0], u.goals[1] || u.goals[0], "Узнай на слух, что говорят собеседники.",
    content.question, content.prompt, content.oral,
  ];
  kinds.forEach(([kind, title], index) => {
    lessons.push({
      id: u.id + "-" + kind, unitId: u.id, content,
      title: title + ": " + u.titleRu,
      level: u.level, kind, goal: goals[index],
      prerequisite: lessons[lessons.length - 1].id,
      minutes: [7, 9, 8, 10, 15, 12][index],
    });
  });
}
export const byId = (id: string) => lessons.find((l) => l.id === id);
export const levels: Level[] = [...new Set(lessons.map((l) => l.level))];
export const knownAudio: Record<string, string> = {};
