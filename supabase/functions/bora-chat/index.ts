// @ts-nocheck — выполняется в Supabase Edge Runtime (Deno), типы Deno доступны только там.
import {
  buildPracticeMessages,
  parsePracticeReply,
  providerText,
  quotaErrorMessage,
  retryPracticeMessages,
  validatePracticeRequest,
  PracticeRequestError,
  PracticeReplyError,
} from "./practice.ts";

const env = (name: string) => Deno.env.get(name) || "";
const allowedOrigin = () => env("BORA_AI_ALLOWED_ORIGIN") || "https://vsevolodost.github.io";
const cors = () => ({
  "Access-Control-Allow-Origin": allowedOrigin(),
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});
const json = (status: number, value: unknown, origin = "") =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors() },
  });

async function rpc(name: string, payload: unknown, token: string, supabaseUrl: string, anonKey: string) {
  return await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload || {}),
  });
}

async function releaseLease(leaseId: string, token: string, supabaseUrl: string, anonKey: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await rpc("bora_chat_release", { p_id: leaseId }, token, supabaseUrl, anonKey);
      if (response.ok) return;
      console.warn("AI quota release failed", response.status);
    } catch {
      console.warn("AI quota release request failed");
    }
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors() });
  if (req.method !== "POST") return json(405, { error: "Используй POST." }, origin);
  if (!String(req.headers.get("content-type") || "").toLowerCase().startsWith("application/json"))
    return json(415, { error: "Ожидается JSON." }, origin);
  const token = String(req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return json(401, { error: "Войди в аккаунт снова." }, origin);
  const declaredLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(declaredLength) && declaredLength > 64000)
    return json(413, { error: "Сообщение слишком длинное." }, origin);

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return json(400, { error: "Не удалось прочитать запрос." }, origin);
  }
  if (new TextEncoder().encode(raw).length > 64000)
    return json(413, { error: "Сообщение слишком длинное." }, origin);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: "Некорректный JSON." }, origin);
  }
  let input: any;
  try {
    input = validatePracticeRequest(body);
  } catch (error) {
    if (error instanceof PracticeRequestError) return json(error.status, { error: error.message }, origin);
    return json(400, { error: "Некорректный запрос практики." }, origin);
  }

  const supabaseUrl = env("SUPABASE_URL").replace(/\/+$/, "");
  const anonKey = env("SUPABASE_ANON_KEY") || env("SUPABASE_PUBLISHABLE_KEY");
  const apiKey = env("BORA_AI_API_KEY");
  const baseUrl = (env("BORA_AI_BASE_URL") || "https://spiderssense.com/v1").replace(/\/+$/, "");
  const model = env("BORA_AI_MODEL") || "z-ai/glm-5.3-flash";
  if (!supabaseUrl || !anonKey) return json(503, { error: "Квота AI-практики пока не настроена." }, origin);
  if (!apiKey) return json(503, { error: "AI-помощник пока не настроен." }, origin);

  let leaseId = "";
  try {
    if (req.signal?.aborted)
      return json(503, { error: "Запрос отменён." }, origin);
    let acquired: Response;
    try {
      acquired = await rpc("bora_chat_acquire", {}, token, supabaseUrl, anonKey);
    } catch {
      return json(503, { error: "Не удалось проверить лимит AI-практики. Попробуй позже." }, origin);
    }
    if (acquired.status === 401 || acquired.status === 403)
      return json(401, { error: "Войди в аккаунт снова." }, origin);
    if (!acquired.ok) {
      console.error("AI quota acquire failed", acquired.status);
      return json(503, { error: "Квота AI-практики временно недоступна." }, origin);
    }
    let lease: any;
    try {
      lease = await acquired.json();
    } catch {
      return json(503, { error: "Квота AI-практики временно недоступна." }, origin);
    }
    if (!lease || typeof lease !== "object")
      return json(503, { error: "Квота AI-практики временно недоступна." }, origin);
    if (lease.allowed === false) {
      return json(429, { error: quotaErrorMessage(lease?.reason) }, origin);
    }
    if (lease.allowed !== true)
      return json(503, { error: "Квота AI-практики временно недоступна." }, origin);
    if (typeof lease.id !== "string" || !lease.id)
      return json(503, { error: "Квота AI-практики временно недоступна." }, origin);
    leaseId = lease.id;
    if (req.signal?.aborted)
      return json(503, { error: "Запрос отменён." }, origin);

    const timeoutMs = Math.max(5000, Math.min(55000, Number(env("BORA_AI_TIMEOUT_MS")) || 30000));
    const controller = new AbortController();
    try {
      if (req.signal?.aborted) controller.abort();
      else req.signal?.addEventListener("abort", () => controller.abort(), { once: true });
    } catch {}
    if (controller.signal.aborted)
      return json(503, { error: "Запрос отменён." }, origin);
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const callProvider = async (messages: unknown[], maxTokens: number) => {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: maxTokens }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("PROVIDER_HTTP_" + response.status);
      const data = await response.json().catch(() => null);
      const content = providerText(data?.choices?.[0]?.message?.content);
      if (!content.trim()) throw new Error("PROVIDER_EMPTY");
      return content;
    };
    try {
      const messages = buildPracticeMessages(input);
      const first = await callProvider(messages, 900);
      let practice;
      try {
        practice = parsePracticeReply(first);
      } catch (error) {
        if (!(error instanceof PracticeReplyError)) throw error;
        const retry = await callProvider(retryPracticeMessages(messages, first), 900);
        practice = parsePracticeReply(retry);
      }
      return json(200, { practice }, origin);
    } catch (error) {
      console.error("AI practice failed", error instanceof Error ? error.message : "unknown");
      return json(502, { error: "AI-помощник временно не отвечает. Попробуй ещё раз позже." }, origin);
    } finally {
      clearTimeout(timer);
    }
  } finally {
    if (leaseId) {
      await releaseLease(leaseId, token, supabaseUrl, anonKey);
    }
  }
});
