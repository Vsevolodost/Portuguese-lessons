import type { Learner, LessonRecord } from "./types";

// Keep the original course and other clients' fields readable. Only the new
// module records need packing to stay below the existing progress row limit.
const moduleId = /^[abc][12]-unit-[1-8]-(vocabulary|grammar|listening|reading|writing|review)$/;
const field = "moduleLessonsGzipV1";
const encoder = new TextEncoder();
const maxBytes = 8 * 1024 * 1024;
const invalid = () => Object.assign(new Error("Не удалось прочитать данные курса. Сохранение остановлено."), { status: 422 });

export async function packCourse(user: Learner): Promise<Learner> {
  if (!user.v2 || Object.keys(user.v2.lessons).length < 70) return user;
  const entries = Object.entries(user.v2.lessons);
  const modules = entries.filter(([id]) => moduleId.test(id));
  if (!modules.length) return user;
  const bytes = encoder.encode(JSON.stringify(Object.fromEntries(modules)));
  if (bytes.length > maxBytes) throw invalid();
  if (typeof CompressionStream === "undefined" || typeof DecompressionStream === "undefined") return user;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = "";
  for (let i = 0; i < compressed.length; i += 8192)
    binary += String.fromCharCode(...compressed.subarray(i, i + 8192));
  const lessons = Object.fromEntries(entries.filter(([id]) => !moduleId.test(id)));
  return { ...user, v2: { ...user.v2, lessons }, [field]: btoa(binary) };
}

export async function unpackCourse(user: Learner): Promise<Learner> {
  if (!(field in user)) return user;
  if (!user.v2?.lessons || typeof user[field] !== "string") throw invalid();
  try {
    const bytes = Uint8Array.from(atob(user[field]), c => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    let size = 0;
    const bounded = stream.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.length;
        if (size > maxBytes) throw invalid();
        controller.enqueue(chunk);
      },
    }));
    const records: Record<string, LessonRecord> = await new Response(bounded).json();
    const lessons = { ...user.v2.lessons };
    if (!Object.keys(records).length) throw invalid();
    for (const [id, record] of Object.entries(records)) {
      if (!moduleId.test(id) || id in lessons || !record?.answers || !record.drafts) throw invalid();
      lessons[id] = record;
    }
    const result: Learner = { ...user, v2: { ...user.v2, lessons } };
    delete result[field];
    return result;
  } catch {
    throw invalid();
  }
}
