import { expect, it } from "vitest";
import { lessons } from "../src/data";
import { stepsFor } from "../src/lesson-engine";
import { choiceOrder } from "../src/choice-order";

it("keeps source ids, stable positions and varied correct answers across the course", () => {
  const positions: number[] = [];
  for (const lesson of lessons) {
    stepsFor(lesson.id).forEach((step, index) => {
      if (step.kind !== "choice") return;
      const options = step.options!;
      const seed = JSON.stringify([lesson.id, step.key || String(index), "2026-12-29T12:00:00Z"]);
      const order = choiceOrder(options, seed);
      expect(choiceOrder([...options], seed)).toEqual(order);
      expect(order.map(x => x.index).sort()).toEqual(options.map((_, i) => i).sort());
      const position = order.findIndex(x => x.index === step.correct);
      expect(order[position].label).toBe(options[step.correct!]);
      positions.push(position);
    });
  }
  expect(positions.length).toBeGreaterThan(150);
  expect(positions.filter(p => p === 0).length / positions.length).toBeLessThan(0.55);
});
