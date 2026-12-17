import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { lessons } from "../src/data.ts";
import { Program } from "../src/pages.tsx";

const store = vi.hoisted(() => ({ user: null as any }));
vi.mock("../src/store", () => ({ useLearner: () => store }));

const PAST = new Date(Date.now() - 60000).toISOString();
const startLessons = lessons.filter((l) => l.level === "Старт");
function makeUser(completed: string[] = []) {
  return {
    name: "Ana",
    goal: "",
    minutes: "",
    experience: "",
    onboarded: true,
    v2: {
      version: 1,
      lessons: Object.fromEntries(
        completed.map((id) => [id, { completedAt: PAST, index: 0, drafts: {}, tokens: [], startedAt: PAST, answers: {} }]),
      ),
      vocabulary: {},
      conversations: {},
      speaking: {},
    },
  };
}
function tree() {
  return (
    <MemoryRouter>
      <Program />
    </MemoryRouter>
  );
}

beforeEach(() => {
  store.user = makeUser([startLessons[0].id, startLessons[1].id]);
});
afterEach(() => cleanup());

describe("Program level progress", () => {
  it("shows completed lessons and a progressbar for the selected level", () => {
    render(tree());
    expect(screen.getByText("Пройдено в ступени «Старт»")).toBeTruthy();
    expect(screen.getByText(`2 из ${startLessons.length}`)).toBeTruthy();
    const bar = screen.getByRole("progressbar", { name: "Пройдено занятий в ступени Старт" });
    expect(bar.getAttribute("aria-valuenow")).toBe("2");
    expect(bar.getAttribute("aria-valuemax")).toBe(String(startLessons.length));
    expect(bar.getAttribute("aria-valuetext")).toBe(`2 из ${startLessons.length} занятий`);
    expect((bar.querySelector("span") as HTMLElement).style.width).toBe(`${Math.round((200 / startLessons.length))}%`);
  });

  it("recomputes progress for another level and hides it without a user", () => {
    render(tree());
    const other = lessons.find((l) => l.level !== "Старт")!;
    fireEvent.click(screen.getByRole("tab", { name: other.level }));
    const otherLessons = lessons.filter((l) => l.level === other.level);
    expect(screen.getByText(`0 из ${otherLessons.length}`)).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: `Пройдено занятий в ступени ${other.level}` }).getAttribute("aria-valuenow")).toBe("0");
    cleanup();
    store.user = null;
    render(tree());
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByText(/Пройдено в ступени/)).toBeNull();
  });
});
