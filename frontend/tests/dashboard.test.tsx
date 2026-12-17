import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { lessons } from "../src/data.ts";
import { Dashboard } from "../src/pages.tsx";

const store = vi.hoisted(() => ({ user: null as any }));
vi.mock("../src/store", () => ({ useLearner: () => store }));

const PAST = new Date(Date.now() - 60000).toISOString();
const FUTURE = new Date(Date.now() + 86400000).toISOString();

function record(extra: Record<string, unknown> = {}) {
  return {
    index: 0,
    drafts: {},
    tokens: [],
    startedAt: PAST,
    completedAt: PAST,
    reviewAt: FUTURE,
    answers: {},
    reviewAnswers: {},
    ...extra,
  };
}
function makeUser(lessonsRecords: Record<string, unknown>, speaking = {}) {
  return {
    name: "Ana",
    goal: "",
    minutes: "",
    experience: "",
    onboarded: true,
    v2: {
      version: 1,
      lessons: lessonsRecords,
      vocabulary: {},
      conversations: {},
      speaking,
    },
  };
}
function renderDashboard() {
  return render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  store.user = makeUser({ oi: record({ reviewAt: PAST }) });
});
afterEach(() => cleanup());

describe("Dashboard daily plan", () => {
  it("renders review, next lesson and speaking tasks from saved progress with the right links", () => {
    renderDashboard();
    expect(screen.getByText("На сегодня")).toBeTruthy();
    const review = screen.getByRole("link", { name: /Вернуться к темам/ });
    expect(review.getAttribute("href")).toBe("/lesson/oi?review=1");
    expect(screen.getByText("Повторение")).toBeTruthy();
    expect(screen.getByText(/Следующее занятие|Продолжить занятие/)).toBeTruthy();
    expect(document.querySelectorAll(".daily-task")).toHaveLength(3);
    const speaking = Array.from(document.querySelectorAll("a")).find(
      (a) => a.getAttribute("href") === "/speak/oi",
    );
    expect(speaking).toBeTruthy();
  });

  it("shows the finished-route state and offers a topic choice when nothing is due", () => {
    const allRecords = Object.fromEntries(
      lessons.map((lesson) => [lesson.id, record()]),
    );
    const allSpeaking = Object.fromEntries(
      lessons.map((lesson) => [
        lesson.id,
        { streak: 1, attempts: 1, due: Date.now() + 86400000 },
      ]),
    );
    store.user = makeUser(allRecords, allSpeaking);
    renderDashboard();
    expect(screen.getByText("Маршрут пройден!")).toBeTruthy();
    expect(screen.getByText(/На сегодня плановых повторов нет/)).toBeTruthy();
    expect(document.querySelectorAll(".daily-task")).toHaveLength(0);
    const choose = screen.getByRole("link", { name: /Выбрать тему/ });
    expect(choose.getAttribute("href")).toBe("/program");
  });
});
