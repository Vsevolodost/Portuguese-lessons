// @ts-nocheck — Cloudflare Worker: static assets + opt-in AI practice proxy.
import {
  buildPracticeMessages,
  parsePracticeReply,
  providerText,
  quotaErrorMessage,
  retryPracticeMessages,
  validatePracticeRequest,
  PracticeRequestError,
  PracticeReplyError,
} from "../supabase/functions/bora-chat/practice.ts";

const DEFAULT_ORIGINS = [
  "https://bora-portuguese.ru",
  "https://www.bora-portuguese.ru",
  "https://bora-portuguese.vsevolod24.workers.dev",
  "https://vsevolodost.github.io",
];
const allowedOrigins = (env) =>
  String(env.BORA_AI_ALLOWED_ORIGINS || DEFAULT_ORIGINS.join(","))
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const allowedOrigin = (req, env) => {
  const origin = req.headers.get("origin") || "";
  const origins = allowedOrigins(env);
  return origins.includes(origin) ? origin : origins[0] || DEFAULT_ORIGINS[0];
};
const cors = (req, env) => ({
  "Access-Control-Allow-Origin": allowedOrigin(req, env),
  Vary: "Origin",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});
const json = (req, env, status, value) =>
  new Response(JSON.stringify(value), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...cors(req, env),
    },
  });

async function rpc(env, name, payload, token) {
  return await fetch(`${String(env.SUPABASE_URL).replace(/\/+$/, "")}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload || {}),
  });
}
async function releaseLease(env, leaseId, token) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await rpc(env, "bora_chat_release", { p_id: leaseId }, token);
      if (response.ok) return;
      console.warn("AI quota release failed", response.status);
    } catch {
      console.warn("AI quota release request failed");
    }
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

async function handleChat(req, env) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req, env) });
  if (req.method !== "POST") return json(req, env, 405, { error: "Используй POST." });
  if (!String(req.headers.get("content-type") || "").toLowerCase().startsWith("application/json"))
    return json(req, env, 415, { error: "Ожидается JSON." });
  const token = String(req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return json(req, env, 401, { error: "Войди в аккаунт снова." });
  const declaredLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(declaredLength) && declaredLength > 64000)
    return json(req, env, 413, { error: "Сообщение слишком длинное." });

  let raw;
  try {
    raw = await req.text();
  } catch {
    return json(req, env, 400, { error: "Не удалось прочитать запрос." });
  }
  if (new TextEncoder().encode(raw).length > 64000)
    return json(req, env, 413, { error: "Сообщение слишком длинное." });
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(req, env, 400, { error: "Некорректный JSON." });
  }
  let input;
  try {
    input = validatePracticeRequest(body);
  } catch (error) {
    if (error instanceof PracticeRequestError) return json(req, env, error.status, { error: error.message });
    return json(req, env, 400, { error: "Некорректный запрос практики." });
  }

  const supabaseUrl = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  const anonKey = env.SUPABASE_ANON_KEY || "";
  const apiKey = env.BORA_AI_API_KEY;
  const baseUrl = (env.BORA_AI_BASE_URL || "https://spiderssense.com/v1").replace(/\/+$/, "");
  const model = env.BORA_AI_MODEL || "z-ai/glm-5.3-flash";
  const workersModel = env.BORA_WORKERS_AI_MODEL || "@cf/meta/llama-3.1-8b-instruct";
  const hasWorkersAi = !!env.AI && typeof env.AI.run === "function";
  const providerPreference = env.BORA_AI_PROVIDER || (hasWorkersAi ? "workers-ai" : "spiderssense");
  if (!supabaseUrl || !anonKey) return json(req, env, 503, { error: "Квота AI-практики пока не настроена." });
  if (!apiKey && !hasWorkersAi) return json(req, env, 503, { error: "AI-помощник пока не настроен." });

  let leaseId = "";
  try {
    if (req.signal?.aborted) return json(req, env, 503, { error: "Запрос отменён." });
    let acquired;
    try {
      acquired = await rpc(env, "bora_chat_acquire", {}, token);
    } catch {
      return json(req, env, 503, { error: "Не удалось проверить лимит AI-практики. Попробуй позже." });
    }
    if (acquired.status === 401 || acquired.status === 403)
      return json(req, env, 401, { error: "Войди в аккаунт снова." });
    if (!acquired.ok) {
      console.error("AI quota acquire failed", acquired.status);
      return json(req, env, 503, { error: "Квота AI-практики временно недоступна." });
    }
    let lease;
    try {
      lease = await acquired.json();
    } catch {
      return json(req, env, 503, { error: "Квота AI-практики временно недоступна." });
    }
    if (!lease || typeof lease !== "object")
      return json(req, env, 503, { error: "Квота AI-практики временно недоступна." });
    if (lease.allowed === false)
      return json(req, env, 429, { error: quotaErrorMessage(lease.reason) });
    if (lease.allowed !== true || typeof lease.id !== "string" || !lease.id)
      return json(req, env, 503, { error: "Квота AI-практики временно недоступна." });
    leaseId = lease.id;
    if (req.signal?.aborted) return json(req, env, 503, { error: "Запрос отменён." });

    const timeoutMs = Math.max(5000, Math.min(55000, Number(env.BORA_AI_TIMEOUT_MS) || 30000));
    const controller = new AbortController();
    try {
      if (req.signal?.aborted) controller.abort();
      else req.signal?.addEventListener("abort", () => controller.abort(), { once: true });
    } catch {}
    if (controller.signal.aborted) return json(req, env, 503, { error: "Запрос отменён." });
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const callOpenAiCompatible = async (messages, maxTokens) => {
      if (!apiKey) throw new Error("PROVIDER_NOT_CONFIGURED");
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
    const callWorkersAi = async (messages, maxTokens) => {
      if (!hasWorkersAi) throw new Error("WORKERS_AI_UNAVAILABLE");
      if (controller.signal.aborted) throw new Error("WORKERS_AI_ABORTED");
      let onAbort;
      const aborted = new Promise((_, reject) => {
        onAbort = () => reject(new Error("WORKERS_AI_ABORTED"));
        controller.signal.addEventListener("abort", onAbort, { once: true });
      });
      let data;
      try {
        data = await Promise.race([
          env.AI.run(workersModel, { messages, max_tokens: maxTokens, temperature: 0.4 }),
          aborted,
        ]);
      } finally {
        controller.signal.removeEventListener("abort", onAbort);
      }
      const content = providerText(data?.choices?.[0]?.message?.content ?? data?.response ?? data?.result?.response);
      if (!content.trim()) throw new Error("WORKERS_AI_EMPTY");
      return content;
    };
    const preferred = providerPreference === "spiderssense"
      ? [["spiderssense", callOpenAiCompatible], ["workers-ai", callWorkersAi]]
      : [["workers-ai", callWorkersAi], ["spiderssense", callOpenAiCompatible]];
    const providers = preferred.filter(([name]) => name === "workers-ai" ? hasWorkersAi : !!apiKey);
    const practiceFrom = async (call, messages) => {
      const first = await call(messages, 900);
      try {
        return parsePracticeReply(first);
      } catch (error) {
        if (!(error instanceof PracticeReplyError)) throw error;
        const retry = await call(retryPracticeMessages(messages, first), 900);
        return parsePracticeReply(retry);
      }
    };
    try {
      const messages = buildPracticeMessages(input);
      let practice = null, lastError = null;
      for (const [name, call] of providers) {
        try {
          practice = await practiceFrom(call, messages);
          break;
        } catch (error) {
          lastError = error;
          console.error("AI provider failed", name, error instanceof Error ? error.message : "unknown");
        }
      }
      if (!practice) throw lastError || new Error("PROVIDER_NOT_CONFIGURED");
      return json(req, env, 200, { practice });
    } catch (error) {
      console.error("AI practice failed", error instanceof Error ? error.message : "unknown");
      return json(req, env, 502, { error: "AI-помощник временно не отвечает. Попробуй ещё раз позже." });
    } finally {
      clearTimeout(timer);
    }
  } finally {
    if (leaseId) await releaseLease(env, leaseId, token);
  }
}

export async function handleRequest(req, env) {
  const url = new URL(req.url);
  if (url.hostname === "www.bora-portuguese.ru")
    return Response.redirect("https://bora-portuguese.ru" + url.pathname + url.search, 308);
  if (url.pathname === "/api/chat") return handleChat(req, env);
  if (env.ASSETS) return env.ASSETS.fetch(req);
  return new Response("Not found", { status: 404 });
}

export default {
  async fetch(req, env) {
    return handleRequest(req, env);
  },
};
