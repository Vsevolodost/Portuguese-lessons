import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthScreen } from "../src/AuthScreen.tsx";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../src/api", () => ({ request: mocks.request }));
vi.mock("../src/components", () => ({ Brand: () => <span>bora</span> }));

beforeEach(() => {
  mocks.request.mockReset();
});
afterEach(() => cleanup());
function view(onAuthenticated = vi.fn()) {
  render(
    <MemoryRouter>
      <AuthScreen onAuthenticated={onAuthenticated} />
    </MemoryRouter>,
  );
  return onAuthenticated;
}
function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(new RegExp("^" + label)), { target: { value } });
}

describe("Bora React authentication screen", () => {
  it("signs in through the runtime API with normalized email", async () => {
    const done = view();
    mocks.request.mockResolvedValue({ user: { id: "u1", email: "ana@example.org" } });
    fill("Электронная почта", "  Ana@Example.org ");
    fill("Пароль", "my-secret-password");
    fireEvent.click(screen.getByRole("button", { name: "Войти" }));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(mocks.request).toHaveBeenCalledWith("/api/auth/login", {
      method: "POST",
      body: { email: "ana@example.org", password: "my-secret-password" },
    });
  });

  it("registers, shows the email-code step and confirms the signup code", async () => {
    const done = view();
    mocks.request
      .mockResolvedValueOnce({ verify: "signup", message: "Подтверди почту кодом из письма." })
      .mockResolvedValueOnce({ user: { id: "u2", email: "novo@example.org" } });
    fireEvent.click(screen.getByRole("tab", { name: "Регистрация" }));
    fill("Электронная почта", "novo@example.org");
    fill("Пароль", "a-strong-password");
    fill("Повтори пароль", "a-strong-password");
    fireEvent.click(screen.getByRole("button", { name: "Создать аккаунт" }));
    await screen.findByRole("heading", { name: "Проверить почту" });
    expect(screen.getByRole("status").textContent).toContain("кодом");
    expect(mocks.request).toHaveBeenNthCalledWith(1, "/api/auth/register", {
      method: "POST",
      body: { email: "novo@example.org", password: "a-strong-password" },
    });
    fill("Код из письма", "123456");
    fireEvent.click(screen.getByRole("button", { name: "Подтвердить" }));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(mocks.request).toHaveBeenNthCalledWith(2, "/api/auth/verify", {
      method: "POST",
      body: { email: "novo@example.org", code: "123456", type: "signup" },
    });
  });

  it("shows password mismatch locally without sending a request", async () => {
    view();
    fireEvent.click(screen.getByRole("tab", { name: "Регистрация" }));
    fill("Электронная почта", "novo@example.org");
    fill("Пароль", "a-strong-password");
    fill("Повтори пароль", "another-password");
    fireEvent.click(screen.getByRole("button", { name: "Создать аккаунт" }));
    expect(screen.getByRole("alert").textContent).toContain("не совпадают");
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("offers only email/password and never renders the removed Google login", () => {
    view();
    expect(screen.getByRole("button", { name: "Войти" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Google/i })).toBeNull();
    expect(screen.queryByRole("form", { name: /Google/i })).toBeNull();
    expect(screen.queryByText("или")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Забыл пароль" }));
    expect(screen.getByRole("heading", { name: "Восстановить доступ" })).toBeTruthy();
  });
});
