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
