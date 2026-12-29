import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { request, session } from "./api";
import { packCourse, unpackCourse } from "./course-storage";

async function loadProgress() {
  const data = await request<{ state: Learner | null; revision: number }>("/api/progress");
  return { ...data, state: data.state ? await unpackCourse(data.state) : null };
}
import type { Learner } from "./types";
import {
  classifySaveError,
  reloadNeedsConfirmation,
} from "./save-policy.ts";
type Store = {
  user: Learner | null;
  loading: boolean;
  error: string;
  saveError: string;
  saveBlocked: boolean;
  reloading: boolean;
  update: (fn: (u: Learner) => void) => void;
  reload: () => Promise<void>;
  csrfReady: boolean;
};
const Context = createContext<Store>(null!);
function emptyLearner(): Learner {
  return {
    name: "",
    goal: "Общение с бразильцами",
    minutes: "30",
    experience: "С нуля",
    onboarded: false,
  };
}
function reloadErrorMessage(error: unknown) {
  const failure = classifySaveError(error);
  return failure.kind === "auth"
    ? failure.message
    : "Не удалось загрузить сохранённые ответы. Проверь интернет и попробуй ещё раз.";
}
export function LearnerProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient(),
    [local, setLocal] = useState<Learner | null>(null),
    localRef = useRef<Learner | null>(null),
    [saveError, setSaveError] = useState(""),
    [saveBlocked, setSaveBlocked] = useState(false),
    [reloading, setReloading] = useState(false);
  const revision = useRef(0),
    pending = useRef<Learner | null>(null),
    inflight = useRef(false),
    abort = useRef<AbortController | null>(null),
    paused = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    failures = useRef(0),
    owner = useRef<string | undefined>(undefined),
    generation = useRef(0);
  const auth = useQuery({
    queryKey: ["session"],
    queryFn: session,
    retry: false,
    refetchOnWindowFocus: true,
  });
  useEffect(() => {
    const id = auth.data?.user?.id;
    if (owner.current !== id) {
      owner.current = id;
      generation.current++;
      clearTimeout(timer.current);
      localRef.current = null;
      setLocal(null);
      pending.current = null;
      paused.current = false;
      revision.current = 0;
      failures.current = 0;
      setSaveBlocked(false);
      setSaveError("");
      setReloading(false);
    }
  }, [auth.data?.user?.id]);
  const progress = useQuery({
    queryKey: ["progress", auth.data?.user?.id],
    queryFn: loadProgress,
    enabled: !!auth.data?.user && !auth.data?.recovery,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  useEffect(() => {
    if (progress.data) {
      revision.current = progress.data.revision;
      const next = progress.data.state || emptyLearner();
      localRef.current = next;
      setLocal(next);
      paused.current = false;
      failures.current = 0;
      setSaveBlocked(false);
      setSaveError("");
      setReloading(false);
    }
  }, [progress.data]);
  async function flush() {
    if (inflight.current || paused.current || !pending.current) return;
    inflight.current = true;
    const snapshot = pending.current,
      gen = generation.current;
    pending.current = null;
    const controller = new AbortController();
    abort.current = controller;
    try {
      const state = await packCourse(snapshot);
      if (gen !== generation.current || controller.signal.aborted) return;
      const result = await request<{ revision: number }>("/api/progress", {
        method: "PUT",
        body: { state, revision: revision.current },
        signal: controller.signal,
      });
      if (gen !== generation.current) return;
      revision.current = result.revision;
      failures.current = 0;
      setSaveBlocked(false);
      setSaveError("");
    } catch (e) {
      if (gen !== generation.current) return;
      pending.current = pending.current || snapshot;
      failures.current++;
      const failure = classifySaveError(e);
      if (!failure.retry) {
        paused.current = true;
        setSaveBlocked(true);
      }
      setSaveError(failure.message);
    } finally {
      if (abort.current === controller) abort.current = null;
      inflight.current = false;
      if (pending.current && !paused.current) {
        clearTimeout(timer.current);
        timer.current = setTimeout(
          flush,
          failures.current
            ? Math.min(30000, 2000 * 2 ** failures.current)
            : 400,
        );
      }
    }
  }
  function update(fn: (u: Learner) => void) {
    if (!localRef.current || paused.current) return;
    const next = structuredClone(localRef.current);
    fn(next);
    localRef.current = next;
    setLocal(next);
    pending.current = structuredClone(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 400);
  }
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (reloadNeedsConfirmation(pending.current, inflight.current)) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => {
      window.removeEventListener("beforeunload", guard);
      clearTimeout(timer.current);
    };
  }, []);
  async function reload() {
    if (
      reloadNeedsConfirmation(pending.current, inflight.current) &&
      !window.confirm(
        "Загрузить сохранённые ответы? Последние изменения этого устройства будут заменены.",
      )
    )
      return;
    const gen = ++generation.current;
    const hadUnsaved = !!pending.current || inflight.current;
    abort.current?.abort();
    abort.current = null;
    clearTimeout(timer.current);
    pending.current = null;
    paused.current = true;
    failures.current = 0;
    setSaveBlocked(true);
    setReloading(true);
    try {
      const data = await loadProgress();
      if (gen !== generation.current) return;
      const next = data.state || emptyLearner();
      revision.current = data.revision;
      localRef.current = next;
      setLocal(next);
      paused.current = false;
      failures.current = 0;
      setSaveBlocked(false);
      setSaveError("");
    } catch (e) {
      if (gen !== generation.current) return;
      paused.current = true;
      setSaveBlocked(true);
      if (hadUnsaved && localRef.current)
        pending.current = structuredClone(localRef.current);
      setSaveError(reloadErrorMessage(e));
    } finally {
      if (gen === generation.current) setReloading(false);
    }
  }
  return (
    <Context.Provider
      value={{
        user: auth.data?.user && !auth.data?.recovery ? local : null,
        loading: auth.isLoading || (!!auth.data?.user && progress.isLoading),
        error: auth.error?.message || progress.error?.message || "",
        saveError,
        saveBlocked,
        reloading,
        update,
        reload,
        csrfReady: !!auth.data,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useLearner = () => useContext(Context);
