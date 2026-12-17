// Содержательные ступени доступного курса. Это не оценка уровня CEFR.
export const COURSE_STAGES = [
  "Старт",
  "Первые фразы",
  "Повседневная жизнь",
  "Самостоятельность",
  "Истории и планы",
  "Связная речь",
] as const;
export type CourseStage = (typeof COURSE_STAGES)[number];

// Границы по порядку уроков в course-content/lessons.json:
// 0–23 — вводные, 24–27 — «Первые фразы», 28–33 — «Повседневная жизнь»,
// 34–39 — «Самостоятельность в Бразилии», 40–45 — «Истории и планы»,
// 46–51 — «Связная речь и письменные задачи».
const THEMATIC_STAGE_ENDS: ReadonlyArray<readonly [number, CourseStage]> = [
  [28, "Первые фразы"],
  [34, "Повседневная жизнь"],
  [40, "Самостоятельность"],
  [46, "Истории и планы"],
];
export function stageForLesson(index: number, foundation: boolean): CourseStage {
  if (foundation) return "Старт";
  for (const [end, stage] of THEMATIC_STAGE_ENDS)
    if (index < end) return stage;
  return "Связная речь";
}
