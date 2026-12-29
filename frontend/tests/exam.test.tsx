import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Exam } from "../src/Exam.tsx";
import exam from "../src/data/exam.json";

type ExamSourceData =
  | { kind: "video" | "audio"; media: string; transcript: string; origin: string }
  | { kind: "text"; text: string; origin: string };
const tasks = exam.tasks as Array<{ id: string; title: string; source: ExamSourceData }>;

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
  window.history.replaceState(null, "", "/");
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

  it("restores a source stimulus for each of the four written tasks", () => {
    renderExam();
    for (const task of tasks) {
      fireEvent.click(screen.getByRole("tab", { name: new RegExp(task.title.replace(/^\d+\.\s*/, "")) }));
      expect(screen.getByRole("heading", { name: "Исходный материал" })).toBeTruthy();
      expect(screen.getByText(task.source.origin)).toBeTruthy();
      if (task.source.kind === "text") {
        expect(screen.getByText(task.source.text)).toBeTruthy();
      } else {
        expect(screen.getByText(task.source.transcript)).toBeTruthy();
        const media = document.querySelector(task.source.kind) as HTMLMediaElement;
        expect(media).toBeTruthy();
        expect(new URL(media.getAttribute("src")!).pathname).toBe(
          `/assets/${task.source.media.slice("assets/".length)}`,
        );
      }
    }
  });

  it("resolves source and oral image assets from a GitHub Pages project subpath", () => {
    window.history.replaceState(null, "", "/Portuguese-lessons/learn/");
    renderExam();
    expect(new URL(document.querySelector("video")!.getAttribute("src")!).pathname).toBe(
      "/Portuguese-lessons/assets/exam/praca.mp4",
    );
    expect(new URL(document.querySelector(".exam-oral-photo img")!.getAttribute("src")!).pathname).toBe(
      "/Portuguese-lessons/assets/lessons/oi.webp",
    );
  });

  it("offers a retry when source media fails to load", () => {
    renderExam();
    const first = document.querySelector("video")!;
    fireEvent.error(first);
    const retry = screen.getByRole("button", { name: "Повторить загрузку" });
    fireEvent.click(retry);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.querySelector("video")).not.toBe(first);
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
