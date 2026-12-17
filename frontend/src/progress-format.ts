export const DAY_MS = 86400000;

// Подпись планового повторения для «Результатов». now передаётся явно,
// чтобы функция была детерминированной и тестируемой.
export function nextReviewLabel(
  iso: string | null | undefined,
  now = Date.now(),
): string {
  if (!iso) return "";
  const calendar = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(iso);
  if (!calendar) return "";
  const year = Number(calendar[1]),
    month = Number(calendar[2]),
    day = Number(calendar[3]),
    check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  )
    return "";
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const diff = at - now;
  if (diff <= 0) return "Пора повторить";
  if (diff <= DAY_MS) return "Следующий повтор: в течение суток";
  const days = Math.ceil(diff / DAY_MS);
  return `Следующий повтор через ${days} дн.`;
}
