import type { LessonRef } from "./types";
import { LEGACY_WORD_GROUPS } from "./data/legacy-words.ts";
export { LEGACY_WORD_GROUPS };

// Формат ID старого словаря: lessonId + ":" + нормализованное слово без диакритики.
export const legacyNormalize = (value: unknown) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

// Ключ смысла слова: регистр и пунктуация не важны, диакритика важна.
// Именно он отличает «e» (и) от «é» (есть/является) и «Olá!» от «Olá».
export const legacyWordKey = (value: unknown) =>
  String(value ?? "")
    .normalize("NFC")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
export const legacyMeaningKey = (pt: unknown, ru: unknown) =>
  legacyWordKey(pt) + "|" + legacyNormalize(ru);

export type VocabularyStatus = {
  known: boolean;
  reviews: number;
  due: string;
  stage?: number;
};
export type WordEntry = { pt: string; ru: string; lesson: string };
export type LegacyWordIndex = {
  aliasToGroup: Map<string, number>;
  variants: Map<number, Set<string>>;
};
export type LegacyHistoryEntry = {
  lesson: string;
  stage: string;
  correct: boolean;
  answer: string;
  at: string;
};

// Слова, которые React-словарь показывает для урока. У первого диалогового
// урока список words пуст, поэтому используем его части, а не теряем слова.
export function lessonDictionaryPairs(l: LessonRef): string[][] {
  if (l.content) return l.content.phrases;
  const f = l.legacy?.foundation,
    x = l.legacy?.expansion;
  if (f)
    return f.words?.length
      ? f.words
      : f.parts?.length
        ? f.parts
        : l.legacy?.examples || [];
  return x?.words?.length ? x.words : l.legacy?.examples || [];
}

// Точные алиасы и значения берутся из восстановленной карты старого словаря,
// а варианты — из реальных слов текущих уроков с тем же смыслом (pt + ru).
export function buildLegacyWordIndex(lessons: LessonRef[]): LegacyWordIndex {
  const aliasToGroup = new Map<string, number>();
  LEGACY_WORD_GROUPS.forEach((group, index) => {
    for (const alias of group.aliases) aliasToGroup.set(alias, index);
  });
  const groupsByMeaning = new Map<string, number[]>();
  LEGACY_WORD_GROUPS.forEach((group, index) => {
    const key = legacyMeaningKey(group.pt, group.ru),
      found = groupsByMeaning.get(key);
    if (found) found.push(index);
    else groupsByMeaning.set(key, [index]);
  });
  const variants = new Map<number, Set<string>>();
  const add = (pt: unknown, ru: unknown) => {
    if (typeof pt !== "string") return;
    const found = groupsByMeaning.get(legacyMeaningKey(pt, ru));
    if (!found) return;
    for (const index of found) {
      let set = variants.get(index);
      if (!set) variants.set(index, (set = new Set()));
      set.add(pt);
    }
  };
  for (const l of lessons) {
    const f = l.legacy?.foundation,
      x = l.legacy?.expansion;
    for (const pairs of [f?.words, f?.parts, l.legacy?.examples, x?.words, x?.parts])
      if (Array.isArray(pairs))
        for (const pair of pairs)
          if (Array.isArray(pair)) add(pair[0], pair[1]);
    if (Array.isArray(x?.model)) add(x.model[0], x.model[1]);
  }
  return { aliasToGroup, variants };
}

export function combineVocabularyStatus(
  a: VocabularyStatus,
  b: VocabularyStatus,
): VocabularyStatus {
  const known = a.known || b.known,
    date = (value: string) => {
      const parsed = Date.parse(value);
      return Number.isFinite(parsed) ? parsed : 0;
    };
  const due = known
    ? Math.max(a.known ? date(a.due) : 0, b.known ? date(b.due) : 0)
    : Math.max(date(a.due), date(b.due));
  const validStage = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value)
      ? Math.min(5, Math.max(0, Math.floor(value)))
      : null;
  const aStage = validStage(a.stage),
    bStage = validStage(b.stage),
    stage = Math.max(aStage ?? 0, bStage ?? 0);
  return {
    known,
    reviews: Math.max(a.reviews, b.reviews),
    due: new Date(due).toISOString(),
    ...(aStage !== null || bStage !== null ? { stage } : {}),
  };
}

function legacyStatus(raw: any): VocabularyStatus {
  const known = raw.lastKnown === true,
    next = typeof raw.nextReviewAt === "string" ? Date.parse(raw.nextReviewAt) : NaN,
    at = typeof raw.at === "string" ? Date.parse(raw.at) : NaN,
    reviews = Number(raw.reviews);
  return {
    known,
    reviews: Number.isFinite(reviews) && reviews > 0 ? Math.floor(reviews) : 0,
    // Старое «due» смотрело только на nextReviewAt известных алиасов.
    due: new Date(Number.isFinite(known ? next : at) ? (known ? next : at) : 0).toISOString(),
  };
}

function currentStatus(value: any): VocabularyStatus {
  const reviews = Number(value.reviews);
  return {
    known: value.known === true,
    reviews: Number.isFinite(reviews) ? Math.max(0, Math.floor(reviews)) : 0,
    due:
      typeof value.due === "string" && Number.isFinite(Date.parse(value.due))
        ? value.due
        : new Date(0).toISOString(),
    ...(typeof value.stage === "number" && Number.isFinite(value.stage)
      ? { stage: Math.min(5, Math.max(0, Math.floor(value.stage))) }
      : {}),
  };
}

export function legacyCustomWords(user: unknown): WordEntry[] {
  const custom = (user as any)?.customVocabulary;
  if (!custom || typeof custom !== "object") return [];
  const seen = new Set<string>(),
    out: WordEntry[] = [];
  for (const w of Object.values(custom) as any[]) {
    if (!w || typeof w.pt !== "string") continue;
    const key = legacyWordKey(w.pt);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      pt: w.pt,
      ru: typeof w.ru === "string" ? w.ru : "",
      lesson: "Своё слово",
    });
  }
  return out;
}

export function legacySavedWords(
  user: unknown,
  index: LegacyWordIndex,
): WordEntry[] {
  const vocab = (user as any)?.vocabulary,
    custom = (user as any)?.customVocabulary;
  if (!vocab || typeof vocab !== "object") return [];
  const seen = new Set<string>(),
    out: WordEntry[] = [];
  for (const [id, raw] of Object.entries(vocab as Record<string, any>)) {
    if (!raw || raw.saved !== true) continue;
    let entry: { pt: string; ru: string } | undefined,
      key: string | undefined;
    if (id.startsWith("custom:")) {
      const own = custom?.[id];
      if (own && typeof own.pt === "string") {
        entry = { pt: own.pt, ru: typeof own.ru === "string" ? own.ru : "" };
        key = "custom:" + legacyWordKey(own.pt);
      }
    } else {
      const groupIndex = index.aliasToGroup.get(id);
      if (groupIndex !== undefined) {
        const group = LEGACY_WORD_GROUPS[groupIndex];
        entry = { pt: group.pt, ru: group.ru };
        key = "group:" + groupIndex;
      }
    }
    if (!entry || !key || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...entry, lesson: "Сохранено раньше" });
  }
  return out;
}

export function legacyPersonalWords(
  user: unknown,
  index: LegacyWordIndex,
): WordEntry[] {
  const seen = new Set<string>(),
    out: WordEntry[] = [];
  for (const word of [
    ...legacySavedWords(user, index),
    ...legacyCustomWords(user),
  ]) {
    const key = legacyWordKey(word.pt);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(word);
  }
  return out;
}

// Старый прогресс не изменяется: возвращается объединённое представление.
// Сначала алиасы одной старой группы объединяются по правилам legacy Bora
// (known — хотя бы один, due — самый поздний срок среди известных),
// затем новые записи v2 имеют точный приоритет по raw-написанию слова.
export function mergeVocabulary(
  user: unknown,
  index: LegacyWordIndex,
): Record<string, VocabularyStatus> {
  const merged: Record<string, VocabularyStatus> = Object.create(null);
  const add = (pt: string, status: VocabularyStatus) => {
    merged[pt] = merged[pt]
      ? combineVocabularyStatus(merged[pt], status)
      : status;
  };
  const vocab = (user as any)?.vocabulary,
    custom = (user as any)?.customVocabulary;
  if (vocab && typeof vocab === "object") {
    for (const [id, raw] of Object.entries(vocab as Record<string, any>)) {
      if (!raw || typeof raw !== "object") continue;
      const status = legacyStatus(raw);
      if (id.startsWith("custom:")) {
        const own = custom?.[id];
        if (own && typeof own.pt === "string") add(own.pt, status);
        continue;
      }
      const groupIndex = index.aliasToGroup.get(id);
      if (groupIndex === undefined) continue;
      const group = LEGACY_WORD_GROUPS[groupIndex];
      add(group.pt, status);
      for (const variant of index.variants.get(groupIndex) || [])
        add(variant, status);
    }
  }
  for (const word of legacyCustomWords(user))
    if (!merged[word.pt])
      merged[word.pt] = {
        known: false,
        reviews: 0,
        due: new Date(0).toISOString(),
      };
  const current = (user as any)?.v2?.vocabulary;
  if (current && typeof current === "object")
    for (const [pt, value] of Object.entries(current as Record<string, any>))
      if (value && typeof value === "object") merged[pt] = currentStatus(value);
  return merged;
}

export function legacyHistoryEntries(user: unknown): LegacyHistoryEntry[] {
  const raw = (user as any)?.learningHistory;
  if (!Array.isArray(raw)) return [];
  const entries: LegacyHistoryEntry[] = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    if (e.course !== undefined && e.course !== "pt") continue;
    if (typeof e.at !== "string" || !Number.isFinite(Date.parse(e.at))) continue;
    entries.push({
      lesson: typeof e.lesson === "string" ? e.lesson : "",
      stage: typeof e.stage === "string" ? e.stage : "",
      correct: e.correct === true,
      answer: typeof e.answer === "string" ? e.answer.slice(0, 200) : "",
      at: e.at,
    });
  }
  return entries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
