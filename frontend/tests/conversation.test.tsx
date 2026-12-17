import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { hasAiConsent } from "../src/ai-consent.ts";
import { Conversation } from "../src/Conversation.tsx";

const mocks = vi.hoisted(() => {
  const update = vi.fn();
  const reload = vi.fn();
  return {
    update,
    reload,
    request: vi.fn(),
    store: {
      user: null as any,
      update,
      saveBlocked: false,
      saveError: "",
      reload,
      reloading: false,
    },
    lesson: {
      id: "oi",
      title: "Приветствие",
      goal: "Поздороваться",
      minutes: 7,
      level: "Старт",
      kind: "lesson",
      legacy: {
        mission: "Познакомься с человеком",
        examples: [["Oi! Tudo bem?", "Привет! Как дела?"]],
      },
    },
  };
});

vi.mock("../src/store", () => ({ useLearner: () => mocks.store }));
vi.mock("../src/data", () => ({
  byId: (id: string) => (id === "oi" ? mocks.lesson : undefined),
}));
vi.mock("../src/dictation", () => ({
  createDictation: () => ({
    start: vi.fn(),
    stop: vi.fn(),
    cancel: vi.fn(),
    dispose: vi.fn(),
  }),
  useKeyboardDictation: () => false,
}));
vi.mock("../src/components", () => ({ Listen: () => null }));
vi.mock("../src/api", () => ({ request: mocks.request }));

const CONSENT = "2026-12-17T15:40:00.000Z";
beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
function makeUser(consented: boolean) {
  return {
    name: "Ana",
    goal: "",
    minutes: "",
    experience: "",
    onboarded: true,
    v2: {
      version: 1,
      lessons: {},
      vocabulary: {},
      conversations: {},
      ...(consented ? { aiConsentAt: CONSENT } : {}),
    },
  };
}
function conversationTree() {
  return (
    <MemoryRouter initialEntries={["/conversation/oi"]}>
      <Routes>
        <Route path="/conversation/:id" element={<Conversation />} />
      </Routes>
    </MemoryRouter>
  );
}
function renderConversation() {
  return render(conversationTree());
}

beforeEach(() => {
  mocks.store.user = makeUser(false);
  mocks.store.update.mockReset();
  mocks.store.reload.mockReset();
  mocks.store.saveBlocked = false;
  mocks.store.saveError = "";
  mocks.store.reloading = false;
  mocks.request.mockReset();
});
afterEach(() => cleanup());

describe("AI conversation consent and save guardrails", () => {
  it("shows disclosure instead of the composer and grants consent only by explicit action", () => {
    renderConversation();
    expect(screen.getByRole("heading", { name: "AI-разговор: что важно знать" })).toBeTruthy();
    expect(screen.getByText(/Email, имя аккаунта и прогресс других уроков не отправляются/)).toBeTruthy();
    expect(screen.getByText(/Не вводи здесь пароли, платёжные данные/)).toBeTruthy();
    expect(screen.queryByLabelText("Твой ответ")).toBeNull();
    expect((screen.getByRole("button", { name: "Oi! Tudo bem?" }) as HTMLButtonElement).disabled).toBe(true);
    const enable = screen.getByRole("button", { name: /Включить AI-разговор/ }) as HTMLButtonElement;
    expect(enable.disabled).toBe(false);
    fireEvent.click(enable);
    expect(mocks.update).toHaveBeenCalledTimes(1);
    const fn = mocks.update.mock.calls[0][0] as (u: any) => void;
    fn(mocks.store.user);
    expect(hasAiConsent(mocks.store.user)).toBe(true);
    expect(Number.isFinite(Date.parse(mocks.store.user.v2.aiConsentAt))).toBe(true);
    expect(mocks.store.user.v2.aiConsentAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it("shows the composer after consent and revokes consent by deleting the stored timestamp", () => {
    mocks.store.user = makeUser(true);
    renderConversation();
    expect(screen.queryByRole("heading", { name: "AI-разговор: что важно знать" })).toBeNull();
    expect(screen.getByLabelText("Твой ответ")).toBeTruthy();
    expect(screen.getByText(/Реплики, последние сообщения и тема урока уходят AI-провайдеру/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Отключить AI" }));
    expect(mocks.update).toHaveBeenCalledTimes(1);
    const fn = mocks.update.mock.calls[0][0] as (u: any) => void;
    fn(mocks.store.user);
    expect("aiConsentAt" in mocks.store.user.v2).toBe(false);
    expect(hasAiConsent(mocks.store.user)).toBe(false);
  });

  it("blocks composer, starters, revoke and microphone while saveBlocked and offers reload", () => {
    mocks.store.user = makeUser(true);
    mocks.store.saveBlocked = true;
    mocks.store.saveError = "На другом устройстве есть новые ответы. Загрузи их перед продолжением.";
    renderConversation();
    expect(screen.getByRole("alert").textContent).toContain("На другом устройстве");
    const reload = screen.getByRole("button", { name: "Загрузить сохранённые ответы" }) as HTMLButtonElement;
    expect(reload.disabled).toBe(false);
    fireEvent.click(reload);
    expect(mocks.reload).toHaveBeenCalledTimes(1);
    const textarea = screen.getByLabelText("Твой ответ") as HTMLTextAreaElement;
    expect(textarea.readOnly).toBe(true);
    expect((screen.getByRole("button", { name: /Отправить/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Сказать" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Отключить AI" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Oi! Tudo bem?" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows reloading label and disables reload while the saved version is loading", () => {
    mocks.store.user = makeUser(true);
    mocks.store.saveBlocked = true;
    mocks.store.saveError = "Сессия истекла. Войди снова.";
    mocks.store.reloading = true;
    renderConversation();
    const reloading = screen.getByRole("button", { name: /Загружаю сохранённые ответы/ }) as HTMLButtonElement;
    expect(reloading.disabled).toBe(true);
  });

  it("does not allow enabling consent while saving is blocked", () => {
    mocks.store.saveBlocked = true;
    mocks.store.saveError = "Сохранение отклонено.";
    renderConversation();
    expect(screen.getByRole("alert").textContent).toContain("Сохранение отклонено");
    const enable = screen.getByRole("button", { name: /Включить AI-разговор/ }) as HTMLButtonElement;
    expect(enable.disabled).toBe(true);
    fireEvent.click(enable);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("aborts an in-flight request when saving becomes blocked and ignores its late answer", async () => {
    mocks.store.user = makeUser(true);
    let resolveRequest: ((value: any) => void) | undefined;
    let requestSignal: AbortSignal | undefined;
    mocks.request.mockImplementation((_url: string, options: any) => {
      requestSignal = options.signal;
      return new Promise((resolve) => {
        resolveRequest = resolve;
      });
    });
    const view = renderConversation();
    const textarea = screen.getByLabelText("Твой ответ") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "Oi, tudo bem?" } });
    expect(mocks.update).toHaveBeenCalledTimes(1);
    const send = screen.getByRole("button", { name: /Отправить/ }) as HTMLButtonElement;
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    await waitFor(() => expect(mocks.request).toHaveBeenCalledTimes(1));
    expect(requestSignal?.aborted).toBe(false);
    mocks.store.saveBlocked = true;
    mocks.store.saveError = "Сохранение приостановлено.";
    view.rerender(conversationTree());
    await waitFor(() => expect(requestSignal?.aborted).toBe(true));
    expect(screen.getAllByRole("alert").map((node) => node.textContent).join(" ")).toContain("Сохранение приостановлено");
    resolveRequest?.({ practice: { say: "Oi! Tudo bem?", translation: "Привет! Как дела?", feedback: "Хорошо." } });
    await Promise.resolve();
    await Promise.resolve();
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Хорошо.")).toBeNull();
    expect(document.querySelectorAll(".message.assistant").length).toBe(1);
  });
});
