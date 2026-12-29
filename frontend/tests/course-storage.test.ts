// @vitest-environment node
import { expect, it } from "vitest";
import { lessons } from "../src/data";
import { packCourse, unpackCourse } from "../src/course-storage";
import { record } from "../src/domain";
import { stepsFor } from "../src/lesson-engine";
import type { Learner } from "../src/types";

it("round-trips full lessons, reviews and drafts within the progress row limit", async () => {
  const user = { name: "Ana", examDraft: { audio: "Olá!" } } as Learner;
  for (const [i, lesson] of lessons.entries()) {
    const r = record(user, lesson.id);
    r.completedAt = r.startedAt;
    r.reviewStartedAt = r.startedAt;
    stepsFor(lesson.id).forEach((step, index) => {
      const key = step.key || String(index);
      if (step.kind === "writing") {
        r.drafts[key] = step.model![0];
        r.written = { [key]: { text: r.drafts[key], submittedAt: r.startedAt } };
        r.reviewWritten = structuredClone(r.written);
      } else if (step.correct !== undefined || step.answers) {
        r.answers[key] = { value: step.answers?.[0] ?? step.correct!, correct: true,
          firstCorrect: true, attempts: 1, at: new Date(Date.now() + i * 1000 + index).toISOString() };
      }
    });
    r.reviewAnswers = structuredClone(r.answers);
    if (i === 68) expect(await packCourse(user)).toBe(user);
    if (i === 69) expect(await unpackCourse(await packCourse(user))).toEqual(user);
  }
  const stored = await packCourse(user);
  expect(Object.keys(stored.v2!.lessons)).toHaveLength(52);
  expect(Buffer.byteLength(JSON.stringify(stored))).toBeLessThan(400000);
  expect(await unpackCourse(stored)).toEqual(user);
  await expect(unpackCourse({ ...stored, moduleLessonsGzipV1: "broken" })).rejects.toThrow();
});
