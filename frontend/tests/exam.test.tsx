import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Exam } from "../src/Exam.tsx";

const store = vi.hoisted(() => ({
  user: null as any,
  update: vi.fn(),
  saveBlocked: false,
}));
vi.mock("../src/store", () => ({ useLearner: () => store }));

function renderExam() {
  return render(
    <MemoryRouter>
      <Exam />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  store.user = { name: "Ана", goal: "", minutes: "", experience: "", onboarded: true, examDraft: {} };
  store.saveBlocked = false;
  store.update.mockReset().mockImplementation((fn: (user: any) => void) => fn(store.user));
});
afterEach(() => cleanup());

describe("Celpe-Bras preparation page", () => {
  it("shows four written tasks and four oral topics", () => {
    renderExam();
    expect(screen.getByRole("heading", { level: 1, name: "Подготовка к Celpe-Bras" })).toBeTruthy();
    expect(screen.getAllByRole("tab")).toHaveLength(4);
    expect(document.querySelectorAll(".exam-oral-card")).toHaveLength(4);
    expect(screen.getByRole("heading", { level: 2, name: "Uma praça para todos" })).toBeTruthy();
  });

  it("stores independent drafts for each writing task in learner progress", () => {
    renderExam();
    const area = screen.getByLabelText("Твой черновик") as HTMLTextAreaElement;
    fireEvent.change(area, { target: { value: "Primeiro rascunho" } });
    expect(store.user.examDraft.video).toBe("Primeiro rascunho");
    fireEvent.click(screen.getByRole("tab", { name: /Чтение → мнение/ }));
    expect((screen.getByLabelText("Твой черновик") as HTMLTextAreaElement).value).toBe("");
    fireEvent.change(screen.getByLabelText("Твой черновик"), { target: { value: "Segundo rascunho" } });
    expect(store.user.examDraft.reading2).toBe("Segundo rascunho");
    fireEvent.click(screen.getByRole("tab", { name: /Видео → письмо/ }));
    expect((screen.getByLabelText("Твой черновик") as HTMLTextAreaElement).value).toBe("Primeiro rascunho");
    expect(store.update).toHaveBeenCalledTimes(2);
  });

  it("makes drafts read-only while saving is blocked", () => {
    store.saveBlocked = true;
    renderExam();
    expect((screen.getByLabelText("Твой черновик") as HTMLTextAreaElement).readOnly).toBe(true);
  });
});
