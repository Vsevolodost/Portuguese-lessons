import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Onboarding } from "../src/Onboarding.tsx";

const store = vi.hoisted(() => ({
  user: null as any,
  update: vi.fn(),
  saveBlocked: false,
}));
vi.mock("../src/store", () => ({ useLearner: () => store }));

function renderOnboarding() {
  return render(
    <MemoryRouter>
      <Onboarding />
    </MemoryRouter>,
  );
}
function button(name: RegExp) {
  return screen.getByRole("button", { name }) as HTMLButtonElement;
}

beforeEach(() => {
  store.user = { name: "", goal: "", minutes: "", experience: "", onboarded: false };
  store.saveBlocked = false;
  store.update.mockReset().mockImplementation((fn: (user: any) => void) => fn(store.user));
});
afterEach(() => cleanup());

describe("Native onboarding", () => {
  it("walks a new learner through three steps and persists the selected profile", () => {
    renderOnboarding();
    expect(screen.getByRole("heading", { level: 1, name: "Давай знакомиться" })).toBeTruthy();
    expect(button(/Продолжить/).disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox", { name: /Как тебя называть/ }), { target: { value: "  Ана  " } });
    expect(button(/Продолжить/).disabled).toBe(false);
    fireEvent.click(button(/Путешествие и повседневная жизнь/));
    expect(button(/Путешествие и повседневная жизнь/).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button(/Продолжить/));
    expect(screen.getByRole("heading", { level: 1, name: "Твой комфортный ритм" })).toBeTruthy();
    fireEvent.click(button(/25 минут/));
    fireEvent.click(button(/Немного говорю/));
    fireEvent.click(button(/Продолжить/));
    expect(screen.getByRole("heading", { level: 1, name: "Твой маршрут готов" })).toBeTruthy();
    expect(screen.getByText("Ана")).toBeTruthy();
    expect(screen.getByText("Путешествие и повседневная жизнь")).toBeTruthy();
    expect(screen.getByText("25 минут")).toBeTruthy();
    expect(screen.getByText("Немного говорю")).toBeTruthy();
    fireEvent.click(button(/Начать учиться/));
    expect(store.update).toHaveBeenCalledTimes(1);
    expect(store.user).toMatchObject({
      name: "Ана",
      goal: "Поездка в Бразилию",
      minutes: "25",
      experience: "Немного говорю",
      onboarded: true,
    });
  });

  it("does not submit an empty or single-character name and keeps values when going back", () => {
    renderOnboarding();
    const input = screen.getByRole("textbox", { name: /Как тебя называть/ }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "А" } });
    expect(button(/Продолжить/).disabled).toBe(true);
    fireEvent.change(input, { target: { value: "Ана" } });
    fireEvent.click(button(/Продолжить/));
    fireEvent.click(button(/25 минут/));
    fireEvent.click(button(/Назад/));
    expect(screen.getByRole("heading", { level: 1, name: "Давай знакомиться" })).toBeTruthy();
    expect((screen.getByRole("textbox", { name: /Как тебя называть/ }) as HTMLInputElement).value).toBe("Ана");
    expect(store.update).not.toHaveBeenCalled();
  });
});
