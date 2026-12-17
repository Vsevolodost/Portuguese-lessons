export type ConsentCarrier = { v2?: { aiConsentAt?: string } };

// Согласие хранится в прогрессе ученика как ISO-время первого явного включения.
// Отсутствие/повреждённое значение трактуется как отсутствие согласия.
export function hasAiConsent(user: ConsentCarrier | null | undefined): boolean {
  const at = user?.v2?.aiConsentAt;
  if (
    typeof at !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at)
  )
    return false;
  const time = Date.parse(at);
  return Number.isFinite(time) && new Date(time).toISOString() === at;
}

export function aiConsentStamp(now = Date.now()): string {
  return new Date(now).toISOString();
}
