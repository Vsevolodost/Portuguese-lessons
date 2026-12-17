export type SaveFailureKind = "retry" | "conflict" | "permanent" | "auth";
export type SaveFailure = {
  kind: SaveFailureKind;
  retry: boolean;
  message: string;
};

// Загрузка с сервера заменяет локальное состояние. Подтверждение нужно и
// когда изменения ждут очереди, и когда PUT уже в полёте: snapshot в этот
// момент не лежит в pending, но ещё не подтверждён сервером.
export function reloadNeedsConfirmation(pending: unknown, inflight: boolean) {
  return pending != null || inflight;
}

export function failureStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object" || !("status" in error))
    return undefined;
  const status = Number((error as { status?: unknown }).status);
  return Number.isFinite(status) && status > 0 ? status : undefined;
}

// Решение о повторе зависит только от класса ошибки. Постоянную ошибку
// (неверный размер, повреждённое состояние, истёкшая сессия или конфликт
// ревизий) бессмысленно повторять теми же данными.
export function classifySaveError(error: unknown): SaveFailure {
  const status = failureStatus(error);
  if (status === 409)
    return {
      kind: "conflict",
      retry: false,
      message:
        "На другом устройстве есть новые ответы. Загрузи их перед продолжением.",
    };
  if (status === 400 || status === 413 || status === 422)
    return {
      kind: "permanent",
      retry: false,
      message:
        "Сохранение отклонено: данные слишком большие или повреждены. Скопируй текст ответа, затем загрузи сохранённую версию.",
    };
  if (status === 401 || status === 403)
    return {
      kind: "auth",
      retry: false,
      message:
        "Сессия истекла или доступ закрыт. Войди снова, затем загрузи сохранённые ответы.",
    };
  if (
    status === undefined ||
    (status >= 100 && status < 400) ||
    status === 408 ||
    status === 425 ||
    status === 429 ||
    status >= 500
  )
    return {
      kind: "retry",
      retry: true,
      message:
        "Не удалось сохранить ответы. Проверь интернет. Повторим сохранение автоматически.",
    };
  return {
    kind: "permanent",
    retry: false,
    message:
      "Сервер отклонил сохранение. Скопируй текст ответа и загрузи сохранённую версию.",
  };
}
