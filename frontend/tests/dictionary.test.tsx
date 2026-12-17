import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Dictionary } from "../src/pages.tsx";

const store = vi.hoisted(() => ({
  user: null as any,
  update: vi.fn(),
}));
vi.mock("../src/store", () => ({ useLearner: () => store }));

const DAY = 86400000;
function makeUser(vocabulary: Record<string, unknown> = {}) {
  return {
    name: "Ana",
    goal: "",
    minutes: "",
    experience: "",
    onboarded: true,
    v2: {
      version: 1,
      lessons: {},
      vocabulary,
      conversations: {},
      speaking: {},
    },
  };
}
function tree() {
  return (
    <MemoryRouter>
      <Dictionary />
    </MemoryRouter>
  );
}

beforeEach(() => {
  store.user = makeUser();
  store.update.mockReset();
  store.update.mockImplementation((fn: (u: any) => void) => fn(store.user));
});
afterEach(() => cleanup());

describe("Dictionary spaced vocabulary", () => {
  it("explains the intervals, and Помню schedules the first review in one day before moving to the next card", () => {
    const view = render(tree());
    expect(screen.getByText(/Интервалы узнавания: 1 → 3 → 7 → 14 → 30 дней/)).toBeTruthy();
    const first = screen.getByRole("heading", { level: 2 }).textContent;
    fireEvent.click(screen.getByRole("button", { name: "Показать перевод" }));
    const before = Date.now();
    fireEvent.click(screen.getByRole("button", { name: /Помню/ }));
    const entry = store.user.v2.vocabulary[first!];
    expect(entry.known).toBe(true);
    expect(entry.stage).toBe(1);
    expect(entry.reviews).toBe(1);
    expect(Date.parse(entry.due)).toBeGreaterThanOrEqual(before + DAY - 50);
    expect(Date.parse(entry.due)).toBeLessThanOrEqual(Date.now() + DAY + 50);
    view.rerender(tree());
    expect(screen.getByRole("heading", { level: 2 }).textContent).not.toBe(first);
  });

  it("Ещё повторю resets the series and returns the word to today's queue", () => {
    render(tree());
    const word = screen.getByRole("heading", { level: 2 }).textContent!;
    cleanup();
    store.user = makeUser({
      [word]: { known: true, reviews: 3, stage: 3, due: new Date(Date.now() - 1000).toISOString() },
    });
    render(tree());
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(word);
    const queueBefore = screen.getByText(/В очереди \d+/).textContent!.match(/В очереди (\d+)/)![1];
    fireEvent.click(screen.getByRole("button", { name: "Показать перевод" }));
    fireEvent.click(screen.getByRole("button", { name: "Ещё повторю" }));
    const entry = store.user.v2.vocabulary[word];
    expect(entry.known).toBe(false);
    expect(entry.stage).toBe(0);
    expect(entry.reviews).toBe(4);
    expect(Date.parse(entry.due)).toBeLessThanOrEqual(Date.now() + 50);
    const queueAfter = screen.getByText(/В очереди \d+/).textContent!.match(/В очереди (\d+)/)![1];
    expect(queueAfter).toBe(queueBefore);
    expect(screen.getByRole("heading", { level: 2 })).toBeTruthy();
  });
});
