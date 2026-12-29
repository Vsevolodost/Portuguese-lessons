import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Classroom } from "../src/Classroom.tsx";

const mocks = vi.hoisted(() => {
  const lesson = {
    id: "oi",
    title: "Приветствие",
    goal: "Поздороваться",
    minutes: 7,
    level: "Старт",
    kind: "lesson",
    legacy: { mission: "Поздороваться", examples: [["Oi", "Привет"]] },
  };
  return {
    lesson,
    steps: [{ kind: "short", key: "k", title: "Напиши приветствие", answers: ["oi"], why: "Oi — привет." }],
    update: vi.fn(),
    reload: vi.fn(),
    store: {
      user: null as any,
      update: vi.fn(),
      saveBlocked: false,
      saveError: "",
      reload: vi.fn(),
      reloading: false,
    },
  };
});

vi.mock("../src/store", () => ({ useLearner: () => mocks.store }));
vi.mock("../src/data", () => ({
  byId: (id: string) => (id === "oi" ? mocks.lesson : undefined),
  lessons: [mocks.lesson],
}));
vi.mock("../src/lesson-engine", () => ({ stepsFor: () => mocks.steps }));
vi.mock("../src/components", () => ({
  ArrowLeft: () => null,
  ArrowRight: () => null,
  Check: () => null,
  Listen: () => null,
  ThemeToggle: () => null,
}));

function makeUser(draft: string) {
  return {
    name: "Ana",
    goal: "",
    minutes: "",
    experience: "",
    onboarded: true,
    v2: {
      version: 1,
      lessons: {
        oi: {
          index: 0,
          drafts: { k: draft },
          tokens: [],
          startedAt: "2026-12-17T15:00:00.000Z",
          answers: {},
        },
      },
      speaking: {},
      vocabulary: {},
      conversations: {},
    },
  };
}
function classroomTree() {
  return (
    <MemoryRouter initialEntries={["/lesson/oi"]}>
      <Routes>
        <Route path="/lesson/:id" element={<Classroom />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  mocks.store.user = makeUser("Oi");
  mocks.store.update.mockReset();
  mocks.store.reload.mockReset();
  mocks.store.saveBlocked = false;
  mocks.store.saveError = "";
  mocks.store.reloading = false;
});
afterEach(() => cleanup());

it("checks and restores the original option id after shuffling", () => {
  const original = mocks.steps;
  try {
    mocks.steps = [{ kind: "choice", key: "k", title: "Приветствие", options: ["Olá", "Até logo", "Tchau"], correct: 0 }] as any;
    mocks.store.update.mockImplementation(fn => fn(mocks.store.user));
    const view = render(classroomTree());
    const option = screen.getByRole("button", { name: /Olá/ });
    const label = option.textContent;
    fireEvent.click(option);
    fireEvent.click(screen.getByRole("button", { name: "Проверить" }));
    expect(mocks.store.user.v2.lessons.oi.answers.k).toMatchObject({ value: 0, correct: true });
    view.unmount();
    render(classroomTree());
    const restored = screen.getByRole("button", { name: /Olá/ });
    expect(restored.textContent).toBe(label);
    expect(restored.classList.contains("selected")).toBe(true);
  } finally {
    mocks.steps = original;
  }
});

describe("Classroom draft synchronization around reload", () => {
  it("keeps local typing until a reload actually finishes, then replaces it with the stored draft", () => {
    const view = render(classroomTree());
    const input = screen.getByPlaceholderText("Напиши по-португальски") as HTMLInputElement;
    expect(input.value).toBe("Oi");
    fireEvent.change(input, { target: { value: "Meu texto local" } });
    expect(input.value).toBe("Meu texto local");
    expect(mocks.store.update).toHaveBeenCalledTimes(1);
    view.rerender(classroomTree());
    expect(input.value).toBe("Meu texto local");
    mocks.store.user = makeUser("Texto salvo");
    mocks.store.reloading = true;
    view.rerender(classroomTree());
    expect(input.value).toBe("Meu texto local");
    mocks.store.reloading = false;
    view.rerender(classroomTree());
    expect(input.value).toBe("Texto salvo");
  });

  it("does not reset local typing on an ordinary rerender without a reload transition", () => {
    const view = render(classroomTree());
    const input = screen.getByPlaceholderText("Напиши по-португальски") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Oi!" } });
    mocks.store.user = makeUser("Texto salvo");
    view.rerender(classroomTree());
    expect(input.value).toBe("Oi!");
  });
});

describe("Classroom first-try mistakes", () => {
  it("lists corrected first-try mistakes and returns to the chosen non-zero step with focus", async () => {
    mocks.steps = [
      { kind: "short", key: "a", title: "Напиши приветствие", answers: ["oi"], why: "Oi — привет." },
      { kind: "short", key: "b", title: "Скажи спасибо", answers: ["obrigado"], why: "Obrigado — спасибо." },
      { kind: "short", key: "c", title: "Скажи до свидания", answers: ["tchau"], why: "Tchau — пока." },
    ];
    const user = makeUser("");
    user.v2.lessons.oi.index = 3;
    user.v2.lessons.oi.completedAt = "2026-12-17T15:00:00.000Z";
    user.v2.lessons.oi.answers = {
      a: { value: "errado", correct: false, attempts: 1, at: "2026-12-17T15:01:00.000Z", firstCorrect: false },
      b: { value: "obrigado", correct: true, attempts: 2, at: "2026-12-17T15:02:00.000Z", firstCorrect: false },
      c: { value: "tchau", correct: true, attempts: 1, at: "2026-12-17T15:03:00.000Z", firstCorrect: true },
    };
    mocks.store.user = user;
    mocks.store.update.mockImplementation((fn: (u: any) => void) => fn(user));
    const view = render(classroomTree());
    expect(screen.getByRole("heading", { name: "Работа над ошибками" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Напиши приветствие" })).toBeTruthy();
    const retry = screen.getByRole("button", { name: "Скажи спасибо" });
    expect(screen.queryByRole("button", { name: "Скажи до свидания" })).toBeNull();
    fireEvent.click(retry);
    expect(user.v2.lessons.oi.index).toBe(1);
    view.rerender(classroomTree());
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.textContent).toBe("Скажи спасибо");
    await vi.waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it("does not show the mistakes section when both answers were correct on the first try", () => {
    mocks.steps = [
      { kind: "short", key: "a", title: "Напиши приветствие", answers: ["oi"], why: "Oi — привет." },
      { kind: "short", key: "b", title: "Скажи спасибо", answers: ["obrigado"], why: "Obrigado — спасибо." },
    ];
    const user = makeUser("");
    user.v2.lessons.oi.index = 2;
    user.v2.lessons.oi.completedAt = "2026-12-17T15:00:00.000Z";
    user.v2.lessons.oi.answers = {
      a: { value: "oi", correct: true, attempts: 1, at: "2026-12-17T15:01:00.000Z", firstCorrect: true },
      b: { value: "obrigado", correct: true, attempts: 1, at: "2026-12-17T15:02:00.000Z", firstCorrect: true },
    };
    mocks.store.user = user;
    render(classroomTree());
    expect(screen.getByText("Ты справился!")).toBeTruthy();
    expect(screen.queryByText("Работа над ошибками")).toBeNull();
  });

  it("uses reviewAnswers/reviewIndex in review mode for mistakes", () => {
    mocks.steps = [
      { kind: "short", key: "a", title: "Напиши приветствие", answers: ["oi"], why: "Oi — привет." },
      { kind: "short", key: "b", title: "Скажи спасибо", answers: ["obrigado"], why: "Obrigado — спасибо." },
      { kind: "short", key: "c", title: "Скажи до свидания", answers: ["tchau"], why: "Tchau — пока." },
    ];
    const user = makeUser("");
    user.v2.lessons.oi.reviewIndex = 3;
    user.v2.lessons.oi.completedAt = "2026-12-17T15:00:00.000Z";
    user.v2.lessons.oi.reviewAt = "2027-01-01T00:00:00.000Z";
    user.v2.lessons.oi.reviewedAt = "2026-12-17T19:00:00.000Z";
    user.v2.lessons.oi.reviewAnswers = {
      a: { value: "errado", correct: false, attempts: 1, at: "2026-12-17T15:01:00.000Z", firstCorrect: false },
      b: { value: "obrigado", correct: true, attempts: 2, at: "2026-12-17T15:02:00.000Z", firstCorrect: false },
      c: { value: "tchau", correct: true, attempts: 1, at: "2026-12-17T15:03:00.000Z", firstCorrect: true },
    };
    mocks.store.user = user;
    mocks.store.update.mockImplementation((fn: (u: any) => void) => fn(user));
    const view = render(
      <MemoryRouter initialEntries={["/lesson/oi?review=1"]}>
        <Routes>
          <Route path="/lesson/:id" element={<Classroom />} />
        </Routes>
      </MemoryRouter>,
    );
    const retry = screen.getByRole("button", { name: "Скажи спасибо" });
    fireEvent.click(retry);
    expect(user.v2.lessons.oi.reviewIndex).toBe(1);
    view.rerender(
      <MemoryRouter initialEntries={["/lesson/oi?review=1"]}>
        <Routes>
          <Route path="/lesson/:id" element={<Classroom />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Скажи спасибо");
  });

  it("disables mistake retry while saving is blocked", () => {
    mocks.steps = [{ kind: "short", key: "a", title: "Напиши приветствие", answers: ["oi"], why: "Oi — привет." }];
    const user = makeUser("");
    user.v2.lessons.oi.index = 1;
    user.v2.lessons.oi.completedAt = "2026-12-17T15:00:00.000Z";
    user.v2.lessons.oi.answers = {
      a: { value: "errado", correct: false, attempts: 1, at: "2026-12-17T15:01:00.000Z", firstCorrect: false },
    };
    mocks.store.user = user;
    mocks.store.saveBlocked = true;
    mocks.store.update.mockImplementation((fn: (u: any) => void) => fn(user));
    render(classroomTree());
    const retry = screen.getByRole("button", { name: "Напиши приветствие" }) as HTMLButtonElement;
    expect(retry.disabled).toBe(true);
    fireEvent.click(retry);
    expect(user.v2.lessons.oi.index).toBe(1);
  });
});
