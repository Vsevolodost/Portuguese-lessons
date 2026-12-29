import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { activityDay } from "../src/activity.ts";
import { Progress } from "../src/pages.tsx";

const store = vi.hoisted(() => ({ user: null as any }));
vi.mock("../src/store", () => ({ useLearner: () => store }));

const PAST = new Date(Date.now() - 60000).toISOString();
const FUTURE = new Date(Date.now() + 86400000).toISOString();

function renderProgress() {
  return render(
    <MemoryRouter>
      <Progress />
    </MemoryRouter>,
  );
}
function makeUser(activity: Record<string, number>, answered = true) {
  return {
    name: "Ana",
    goal: "",
    minutes: "",
    experience: "",
    onboarded: true,
    v2: {
      version: 1,
      lessons: answered
        ? {
            oi: {
              index: 1,
              drafts: {},
              tokens: [],
              startedAt: PAST,
              completedAt: PAST,
              reviewAt: FUTURE,
              answers: { 0: { value: "Oi", correct: true, attempts: 1, at: PAST, firstCorrect: true } },
              reviewAnswers: {},
            },
          }
        : {},
      vocabulary: {},
      conversations: {},
      speaking: answered ? { oi: { streak: 1, attempts: 2, due: Date.now() + 86400000 } } : {},
      activity,
    },
  };
}

beforeEach(() => {
  store.user = makeUser({ [activityDay()]: 3 });
});
afterEach(() => cleanup());

describe("Progress learning summary and weekly rhythm", () => {
  it("counts only nonempty exam drafts and offers a spoken stage check", () => {
    store.user.examDraft = { video: "Texto", audio: "  ", unrelated: "text" };
    renderProgress();
    expect(screen.getByText(/с черновиком — 1 из 4/)).toBeTruthy();
    expect(screen.getByText("Проверить себя вслух")).toBeTruthy();
    expect(screen.getByText(/Поздоровайся с новым соседом/)).toBeTruthy();
  });
  it("renders the summary cards and seven-day rhythm from the saved answers", () => {
    renderProgress();
    expect(screen.getByText("Твои результаты")).toBeTruthy();
    expect(screen.getByText("Что говорят твои ответы")).toBeTruthy();
    expect(screen.getByText("Ритм недели")).toBeTruthy();
    expect(screen.getByText("Сколько ты отвечаешь")).toBeTruthy();
    expect(screen.getByText("1 из 7")).toBeTruthy();
    const days = screen.getAllByRole("listitem");
    expect(days).toHaveLength(7);
    expect(days.some((day) => /: ответов 3$/.test(day.getAttribute("aria-label") || ""))).toBe(true);
    expect(days.filter((day) => /: ответов 0$/.test(day.getAttribute("aria-label") || ""))).toHaveLength(6);
    expect(screen.getByText("1 из 1 ответов")).toBeTruthy();
  });

  it("shows zero week activity and dash counts when nothing has been answered yet", () => {
    store.user = makeUser({}, false);
    renderProgress();
    expect(screen.getByText("0 из 7")).toBeTruthy();
    const days = screen.getAllByRole("listitem");
    expect(days).toHaveLength(7);
    expect(days.every((day) => /: ответов 0$/.test(day.getAttribute("aria-label") || ""))).toBe(true);
    expect(screen.getByText("Пока нет ответов для оценки")).toBeTruthy();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(7);
  });
});
