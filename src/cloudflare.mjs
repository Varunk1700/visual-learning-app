// Cloudflare Workers AI as a second provider, through its REST API with plain fetch. Off unless chosen:
// a model id starting with "@cf/" (KRWAL_WRITER or KRWAL_EXAMINER) sends that role's requests here, e.g.
//   KRWAL_EXAMINER=@cf/google/gemma-4-26b-a4b-it   a different model family checks Gemini's lessons
// It needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (a token with Workers AI Read and Edit), both read
// from the environment and sent only in the request, never printed or logged.
// Free plan: 10,000 Neurons a day, reset at 00:00 UTC; when they are used up Cloudflare answers 429 with
// code 3036, and KRWAL stops instead of switching to another model. Cloudflare says it does not keep or
// train on what is sent to Workers AI (developers.cloudflare.com/workers-ai/platform/data-usage/).
// Only text is sent here: a PDF or a video goes to Gemini or nowhere.
import { GeminiError, record } from "./gemini.mjs";

const API = "https://api.cloudflare.com/client/v4/accounts";
const timeoutSeconds = () => Math.max(30, Number(process.env.GEMINI_TIMEOUT_S) || 240);
const SAFE_TO_RETRY = new Set(["quota-minute", "server-busy", "network-not-sent"]);
const UNKNOWN = new Set(["timeout", "network-unknown"]);
const NOT_SENT = new Set(["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH", "UND_ERR_CONNECT_TIMEOUT"]);

/** Cloudflare's error codes in an answer, e.g. [3036]. */
const codes = (j) => [...(j?.errors ?? []), ...(j?.result?.errors ?? [])].map((e) => Number(e?.code)).filter(Number.isFinite);
const errorText = (j) => [...(j?.errors ?? [])].map((e) => e?.message).filter(Boolean).join("; ").slice(0, 300);

/** What kind of failure, in the same words as Gemini's (src/gemini.mjs classify). */
export function classifyCloudflare(status, j, err) {
  if (status === 0) {
    if (err?.name === "TimeoutError" || err?.cause?.name === "TimeoutError") return "timeout";
    return NOT_SENT.has(err?.cause?.code ?? err?.code) ? "network-not-sent" : "network-unknown";
  }
  const c = codes(j);
  if (c.includes(3036)) return "quota-daily";          // the day's free Neurons are used up
  if (c.includes(5035)) return "paid-only";            // this model needs Workers Paid: never paid for without approval
  if (status === 429 || c.includes(3040)) return "server-busy";
  if (status === 408 || c.includes(3007)) return "timeout";
  if ([500, 502, 503, 504].includes(status)) return "server-busy";
  if (status === 400 || status === 413) return "bad-request";
  if (status === 401 || status === 403) return "auth";
  if (status === 404 || status === 410 || c.includes(5007) || c.includes(3042) || c.includes(5028)) return "model-not-found";
  return `http-${status}`;
}

/** The answer's text, from either answer shape Workers AI uses. A model may already return a parsed object. */
export function answerOf(j) {
  const r = j?.result ?? {};
  const v = r.response ?? r.choices?.[0]?.message?.content ?? r.output_text ?? null;
  if (v && typeof v === "object") return v;
  if (typeof v !== "string" || !v.trim()) return null;
  // Some models wrap JSON in a code fence, or put a sentence before it, even in JSON mode: read the first
  // fenced block, else everything from the first "{" to the last "}". Nothing in it is ever run.
  const t = v.trim(), fenced = /```(?:json)?\s*([\s\S]*?)\s*```/i.exec(t)?.[1];
  for (const text of [t, fenced, t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)]) {
    if (!text) continue;
    try { return JSON.parse(text); } catch {}
  }
  return undefined;
}

/** Token counts in Gemini's usageMetadata shape, so the logs and reports read both providers the same way. */
const usageOf = (u) => u && { promptTokenCount: u.prompt_tokens ?? null, candidatesTokenCount: u.completion_tokens ?? null, thoughtsTokenCount: 0,
  totalTokenCount: u.total_tokens ?? ((u.prompt_tokens ?? 0) + (u.completion_tokens ?? 0)) };

/** Asks a Workers AI model for JSON matching `schema`. Returns what askJson returns: { data, usage, seconds, version, cached, attempts }. */
export async function askCloudflare({ system, prompt, schema, temperature = 0.6, model, meta = {}, sent = 0, maxTokens = 16384 }) {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID, token = process.env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) throw new GeminiError("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are not both set, so Cloudflare can't be used.", { category: "no-key", model });
  if (!/^[a-f0-9]{32}$/i.test(account)) throw new GeminiError("CLOUDFLARE_ACCOUNT_ID should be the 32-character account id.", { category: "no-key", model });
  const body = {
    messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
    temperature, max_tokens: maxTokens,
    ...(schema && { response_format: { type: "json_schema", json_schema: schema } }),
  };
  const requestChars = JSON.stringify(body).length;
  for (let attempt = 1; ; attempt++) {
    const started = Date.now(), id = Math.random().toString(16).slice(2, 14);
    record({ event: "dispatch", id, model, provider: "cloudflare", ...meta, attempt, requestChars });
    sent++;
    let networkError = null;
    // The model id is part of the path ("@cf/google/..."): its slashes stay, nothing else is allowed in.
    if (!/^@cf\/[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(model)) throw new GeminiError(`"${model}" is not a Workers AI model id`, { category: "model-not-found", model, attempts: sent - 1 });
    const r = await fetch(`${API}/${account}/ai/run/${model}`, {
      method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutSeconds() * 1000),
    }).catch((e) => { networkError = e; return { ok: false, status: 0, json: async () => ({}) }; });
    const j = await r.json().catch(() => ({}));
    const seconds = (Date.now() - started) / 1000;
    const done = (outcome, extra = {}) => record({ event: "result", id, model, provider: "cloudflare", ...meta, attempt, outcome, status: r.status, seconds, ...extra });
    if (!r.ok || j.success === false) {
      const category = classifyCloudflare(r.status, j, networkError);
      done(UNKNOWN.has(category) ? "unknown" : "error", { category, codes: codes(j) });
      const fail = (message) => new GeminiError(message, { category, model, attempts: sent, unknownOutcome: UNKNOWN.has(category) });
      if (category === "quota-daily") throw fail(`${model} has used Cloudflare's free Neurons for today; they reset at 00:00 UTC.`);
      if (category === "paid-only") throw fail(`${model} needs Cloudflare's paid plan. KRWAL does not pay for anything without your approval: choose a free model.`);
      if (UNKNOWN.has(category)) throw fail(`${model} on Cloudflare did not answer in time. The request may still have counted, so KRWAL did not send it again on its own. Press Generate to try again.`);
      if (SAFE_TO_RETRY.has(category) && attempt < 4) {
        const wait = 10 * attempt;
        console.log(`  Cloudflare is busy (${r.status || "not reached"}); waiting ${wait} s, then trying again`);
        await new Promise((ok) => setTimeout(ok, wait * 1000));
        continue;
      }
      throw fail(`Cloudflare said ${r.status}: ${errorText(j)} (request ${requestChars} characters)`);
    }
    const usage = usageOf(j.result?.usage);
    const data = answerOf(j);
    if (data === null) { done("error", { category: "no-text", usage }); throw new GeminiError("Cloudflare returned no text", { category: "no-text", model, attempts: sent }); }
    if (data === undefined) { done("error", { category: "invalid-json", usage }); throw new GeminiError(`${model}'s answer was not valid JSON`, { category: "invalid-json", model, attempts: sent }); }
    done("ok", { usage, version: j.result?.model ?? model });
    return { data, usage, seconds, version: j.result?.model ?? model, cached: false, attempts: sent };
  }
}
