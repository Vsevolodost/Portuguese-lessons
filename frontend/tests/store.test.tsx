import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LearnerProvider, useLearner } from "../src/store.tsx";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  request: vi.fn(),
}));
vi.mock("../src/api", () => ({ session: mocks.session, request: mocks.request }));

const serverState = {
  name: "Server",
  goal: "",
  minutes: "",
  experience: "",
  onboarded: true,
  v2: { version: 1, lessons: {}, vocabulary: {}, conversations: {} },
};
let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      <LearnerProvider>{children}</LearnerProvider>
    </QueryClientProvider>
  );
}
function renderStore() {
  return renderHook(() => useLearner(), { wrapper });
}
function progressGet() {
  return Promise.resolve({ state: structuredClone(serverState), revision: 1 });
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mocks.session.mockReset().mockResolvedValue({ user: { id: "u1", email: "a@example.test" }, csrf: "c" });
  mocks.request.mockReset();
  Object.defineProperty(window, "confirm", { configurable: true, writable: true, value: vi.fn(() => true) });
});
afterEach(() => {
  cleanup();
  client.clear();
});

describe("LearnerProvider save and reload guards", () => {
  it("requires confirmation for reload while a PUT is in flight, then aborts it and loads the server copy", async () => {
    let rejectPut!: (reason?: unknown) => void;
    let putSignal: AbortSignal | undefined;
    let gets = 0, puts = 0;
    const put = new Promise<{ revision: number }>((_resolve, reject) => {
      rejectPut = reject;
    });
    mocks.request.mockImplementation((path: string, options: any = {}) => {
      if (path !== "/api/progress") throw Error("unexpected " + path);
      if (options.method === "PUT") {
        puts++;
        putSignal = options.signal;
        return put;
      }
      gets++;
      return progressGet();
    });
    const { result } = renderStore();
    await waitFor(() => expect(result.current.user?.name).toBe("Server"));
    act(() => result.current.update((u) => { u.name = "Local"; }));
    expect(result.current.user?.name).toBe("Local");
    await waitFor(() => expect(putSignal).toBeTruthy(), { timeout: 2500 });
    expect(putSignal?.aborted).toBe(false);
    const confirm = vi.fn(() => false);
    window.confirm = confirm;
    await act(async () => { await result.current.reload(); });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(putSignal?.aborted).toBe(false);
    expect(gets).toBe(1);
    expect(result.current.user?.name).toBe("Local");
    window.confirm = vi.fn(() => true);
    await act(async () => { await result.current.reload(); });
    await waitFor(() => expect(result.current.user?.name).toBe("Server"));
    expect(putSignal?.aborted).toBe(true);
    expect(gets).toBe(2);
    expect(result.current.saveBlocked).toBe(false);
    // The aborted request rejects only after reload has already installed Server.
    // Without the generation guard in catch this would restore Local, show an error and schedule a retry.
    await act(async () => {
      rejectPut(Object.assign(new Error("aborted"), { name: "AbortError" }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(puts).toBe(1);
    expect(result.current.user?.name).toBe("Server");
    expect(result.current.saveBlocked).toBe(false);
    expect(result.current.saveError).toBe("");
  });

  it("ignores a late success from the aborted PUT and saves the next edit against the reloaded revision", async () => {
    let resolveFirstPut!: (value: { revision: number }) => void;
    let firstSignal: AbortSignal | undefined;
    let puts = 0;
    let secondBody: any = null;
    mocks.request.mockImplementation((path: string, options: any = {}) => {
      if (path !== "/api/progress") throw Error("unexpected " + path);
      if (options.method === "PUT") {
        puts++;
        if (puts === 1) {
          firstSignal = options.signal;
          return new Promise<{ revision: number }>((resolve) => { resolveFirstPut = resolve; });
        }
        secondBody = options.body;
        return Promise.resolve({ revision: 3 });
      }
      return progressGet();
    });
    const { result } = renderStore();
    await waitFor(() => expect(result.current.user?.name).toBe("Server"));
    act(() => result.current.update((u) => { u.name = "Local"; }));
    await waitFor(() => expect(puts).toBe(1), { timeout: 2500 });
    window.confirm = vi.fn(() => true);
    await act(async () => { await result.current.reload(); });
    await waitFor(() => expect(result.current.user?.name).toBe("Server"));
    expect(firstSignal?.aborted).toBe(true);
    await act(async () => {
      resolveFirstPut({ revision: 2 });
      await Promise.resolve();
      await Promise.resolve();
    });
    act(() => result.current.update((u) => { u.name = "Next"; }));
    await waitFor(() => expect(puts).toBe(2), { timeout: 2500 });
    expect(secondBody.revision).toBe(1);
    expect(secondBody.state.name).toBe("Next");
  });

  it("blocks new edits on 409 conflict and loads the saved version only after confirmation", async () => {
    mocks.request.mockImplementation((path: string, options: any = {}) => {
      if (path !== "/api/progress") throw Error("unexpected " + path);
      if (options.method === "PUT") return Promise.reject(Object.assign(new Error("conflict"), { status: 409 }));
      return progressGet();
    });
    const { result } = renderStore();
    await waitFor(() => expect(result.current.user?.name).toBe("Server"));
    act(() => result.current.update((u) => { u.name = "Local"; }));
    await waitFor(() => expect(result.current.saveBlocked).toBe(true), { timeout: 2500 });
    expect(result.current.saveError).toMatch(/другом устройстве/);
    act(() => result.current.update((u) => { u.name = "Blocked"; }));
    expect(result.current.user?.name).toBe("Local");
    window.confirm = vi.fn(() => false);
    const requestsBefore = mocks.request.mock.calls.length;
    await act(async () => { await result.current.reload(); });
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(mocks.request.mock.calls.length).toBe(requestsBefore);
    expect(result.current.user?.name).toBe("Local");
    expect(result.current.saveBlocked).toBe(true);
    window.confirm = vi.fn(() => true);
    await act(async () => { await result.current.reload(); });
    await waitFor(() => expect(result.current.user?.name).toBe("Server"));
    expect(result.current.saveBlocked).toBe(false);
    expect(result.current.saveError).toBe("");
  });
});
