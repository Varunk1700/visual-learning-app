// A small client for the Gemini API (free tier), using plain fetch.
// The key comes from the GEMINI_API_KEY environment variable and is sent only
// in a request header, never printed, logged or written to a file.
// Free-tier note: Google may use what is sent to improve its products, so send
// topics and public material only, never private notes.

// KRWAL_WRITER / KRWAL_EXAMINER may name a Cloudflare Workers AI model ("@cf/..."): see src/cloudflare.mjs.
export const MODEL = process.env.KRWAL_WRITER || process.env.GEMINI_MODEL || "gemini-3.8-flash";
// A different model judges the writer's work, so the writer never grades itself. Neither model ever stands
// in for the other.
export const JUDGE = process.env.KRWAL_EXAMINER || process.env.GEMINI_JUDGE_MODEL || "gemini-4-hydrogen";
// When a Gemini model has used its free requests for the day, its role's work moves to a free Cloudflare
// Workers AI model, if Cloudflare is set up (CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN). The writer's and
// the examiner's stand-ins are different model families, so the writer still never grades itself. The caller
// decides whether a request may move: lessons from a student's own notes or PDF never do (see scripts/make.mjs).
export const FALLBACK = {
  // Tried on a real lesson (Dec 2026): gpt-oss-120b wrote valid lessons in JSON; Gemma timed out writing one on
  // Cloudflare's side but checked one well; Llama 4 Scout ignored JSON mode.
  writer: process.env.KRWAL_FALLBACK_WRITER || "@cf/openai/gpt-oss-120b",
  examiner: process.env.KRWAL_FALLBACK_EXAMINER || "@cf/google/gemma-4-26b-a4b-it",
};
export const cloudflareReady = () => Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN);
/** The Cloudflare model that takes over `role`'s work when `model` (a Gemini model) is out for the day, or null.
 *  `other` is the other role's model. The stand-in is never the other role's model or the other role's stand-in,
 *  so the writer never grades itself; when no free model is left that differs, there is no stand-in. */
export function fallbackFor(role, model, other = role === "examiner" ? MODEL : JUDGE) {
  if (!cloudflareReady() || String(model).startsWith("@cf/")) return null;
  const mine = role === "examiner" ? FALLBACK.examiner : FALLBACK.writer, theirs = role === "examiner" ? FALLBACK.writer : FALLBACK.examiner;
  const taken = [other, String(other).startsWith("@cf/") ? other : theirs];
  return [mine, theirs].find((m) => !taken.includes(m)) ?? null;
}
// Gemini models Google said were out of free requests today (Pacific date), so later requests go straight to the stand-in.
const outToday = new Map();
/** Which service a model id belongs to. */
export const providerOf = (model) => (String(model).startsWith("@cf/") ? "Cloudflare Workers AI" : "Google Gemini");
const URL_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export class GeminiError extends Error {
  /** `category`: what kind of failure (see classify); `model`; `attempts`: how many requests were sent;
   *  `unknownOutcome`: the request went out and no answer came back, so it may have counted against the quota. */
  constructor(message, { category = "other", model, attempts = 0, retryDelay, unknownOutcome = false } = {}) {
    super(message);
    this.name = "GeminiError";
    Object.assign(this, { category, model, attempts, retryDelay, unknownOutcome });
  }
}
// Failures after which sending the same request again is known to be safe: Google answered and said to wait
// (a per-minute limit, an overloaded server), or the connection failed before anything was sent. A timeout or
// a dropped connection after sending is not on this list: Google may have done the work and counted it.
const SAFE_TO_RETRY = new Set(["quota-minute", "server-busy", "network-not-sent"]);
const UNKNOWN = new Set(["timeout", "network-unknown"]);
const timeoutSeconds = () => Math.max(30, Number(process.env.GEMINI_TIMEOUT_S) || 240);

// Optional answer cache (GEMINI_CACHE=<folder>): the same request returns the saved answer, so a run that
// fails halfway can be started again without spending free quota on the steps that already worked.
// An answer's identity is the model, the role (writer, examiner, repair...), the prompt version, the schema
// and the whole request. Its scope says who may reuse it:
//   "shared"           topic-only requests, the same for everyone      -> <cache>/shared/
//   "account:<id>"     anything with a student's notes or files         -> <cache>/accounts/<hash of id>/
//   "local"            notes given on the command line, no account      -> <cache>/local/
// so an answer made from one student's notes is never found by another account. Entries from before scopes
// existed (files directly in <cache>) are not read: they were keyed without the model.
const cacheDir = () => process.env.GEMINI_CACHE || "";
const sha = (s) => createHash("sha256").update(s).digest("hex");
export function scopeDir(scope = "shared") {
  if (scope === "shared" || scope === "local") return scope;
  const m = /^account:(.+)$/.exec(scope);
  if (!m) throw new GeminiError(`unknown cache scope "${scope}"`, { category: "local" });
  return path.join("accounts", sha("account\n" + m[1]).slice(0, 16));
}
export function cacheFile({ model, role = "unknown", scope = "shared", version = "" }, body) {
  const schema = body.generationConfig?.responseJsonSchema;
  const key = sha(JSON.stringify({ v: 2, model, role, scope, version, schema: schema ? sha(JSON.stringify(schema)) : "none", body }));
  return path.join(cacheDir(), scopeDir(scope), key.slice(0, 32) + ".json");
}

// ---- The attempt ledger (GEMINI_USAGE=<folder>) ----
// One JSON line per event in <folder>/attempts-<Pacific date>.jsonl: "dispatch" just before a request is sent,
// "result" when its outcome is known, "cache" when a saved answer is used (no request). A "dispatch" with no
// "result" means the process ended while the request was out: its outcome is unknown.
// Recorded: model, role, stage, lesson id, HTTP status, error category, Google's quota ids and retry delay,
// token counts. Never the key, the prompt, the notes, a PDF or the answer.
const usageDir = () => process.env.GEMINI_USAGE || "";
/** The date in Pacific time (YYYY-MM-DD): Gemini's daily quotas reset at midnight there. */
export const pacificDay = (d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export function record(entry) {
  const dir = usageDir();
  if (!dir) return;
  const at = new Date();
  const line = { at: at.toISOString(), day: pacificDay(at), ...entry };
  try {
    mkdirSync(dir, { recursive: true });
    appendFileSync(path.join(dir, `attempts-${line.day}.jsonl`), JSON.stringify(line) + "\n");
  } catch (e) {
    console.log(`  (could not write the usage log: ${e.code ?? e.message})`);
  }
}
/** Token counts from Gemini's usageMetadata, by kind. */
export const tokens = (u) => u && { input: u.promptTokenCount ?? null, output: u.candidatesTokenCount ?? null, thinking: u.thoughtsTokenCount ?? 0,
  cachedInput: u.cachedContentTokenCount ?? 0, total: u.totalTokenCount ?? null };
/** Google's quota details from an error body: which quota (id, metric, value) and how long to wait. */
export function quotaInfo(j) {
  const details = j?.error?.details ?? [];
  const quotas = details.flatMap((d) => d.violations ?? []).filter((v) => v.quotaId || v.quotaMetric)
    .map((v) => ({ id: v.quotaId, metric: v.quotaMetric, value: v.quotaValue, model: v.quotaDimensions?.model }));
  const delay = details.find((d) => d.retryDelay)?.retryDelay;
  return { quotas, retryDelay: delay ? parseFloat(delay) : null };
}
// Errors that show the request never left this computer (no connection was made).
const NOT_SENT = new Set(["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH", "UND_ERR_CONNECT_TIMEOUT"]);
/** What kind of failure: quota-daily, quota-minute, server-busy, bad-request, auth, model-not-found,
 *  timeout, network-not-sent, network-unknown, or http-<status>. */
export function classify(status, j, err) {
  if (status === 0) {
    if (err?.name === "TimeoutError" || err?.cause?.name === "TimeoutError") return "timeout";
    const code = err?.cause?.code ?? err?.code;
    return NOT_SENT.has(code) ? "network-not-sent" : "network-unknown";
  }
  if (status === 429) return quotaInfo(j).quotas.some((q) => /PerDay/i.test(q.id ?? "")) ? "quota-daily" : "quota-minute";
  if ([500, 502, 503, 504].includes(status)) return "server-busy";
  if (status === 400) return "bad-request";
  if (status === 401 || status === 403) return "auth";
  if (status === 404) return "model-not-found";
  return `http-${status}`;
}

// How long a model may "think" before answering (thinkingLevel: "low", "medium" or "high"). Thinking is most
// of the tokens and most of the waiting, so the writer and fixer use "low"; GEMINI_THINKING overrides it.
// If a model rejects the setting, the request is sent once more without it, and later requests skip it.
let thinkingRejected = false;

/** Asks for JSON matching `schema`. Returns { data, usage, seconds, version, cached, attempts }.
 *  `video` (optional): an MP4 as a Buffer, sent inline (keep it under 20 MB).
 *  `file` (optional): { mimeType, data: Buffer }, e.g. a PDF of the student's notes, sent inline.
 *  `meta` (optional): { role, stage, lesson, ...counts } for the attempt ledger; never content.
 *  `cache` (optional): { scope, version } for the answer cache (see cacheFile), or false for no caching.
 *  A request with a `file` is cached only with an explicit account scope. */
export async function askJson(args) {
  const { system, prompt, schema, temperature = 0.7, model = MODEL, video, file, fallback, meta = {}, cache = {} } = args;
  let sent = args.sent ?? 0;
  // `fallback` (optional): a Cloudflare model ("@cf/...") that takes over when `model` is out of free requests today.
  // Only text can move: a request with a PDF or a video stays with Gemini.
  const standIn = !video && !file && String(fallback ?? "").startsWith("@cf/") && cloudflareReady() ? fallback : null;
  const moveTo = (attempts) => {
    console.log(`  ${model} has used its free requests for today; ${standIn} on Cloudflare takes over this step`);
    record({ event: "fallback", model, to: standIn, ...meta });
    return askJson({ ...args, model: standIn, fallback: null, sent: attempts, meta: { ...meta, insteadOf: model } });
  };
  if (standIn && outToday.get(model) === pacificDay()) return moveTo(sent);
  let thinking = process.env.GEMINI_THINKING || args.thinking;
  const cloudflare = String(model).startsWith("@cf/");
  if (cloudflare && (video || file)) throw new GeminiError("Only text goes to Cloudflare; a PDF or a video is read by Gemini.", { category: "unsupported", model });
  const key = process.env.GEMINI_API_KEY;
  if (!key && !cloudflare) throw new GeminiError("GEMINI_API_KEY is not set. See the README section on Gemini.", { category: "no-key", model });
  const parts = [...(video ? [{ inlineData: { mimeType: "video/mp4", data: video.toString("base64") } }] : []),
    ...(file ? [{ inlineData: { mimeType: file.mimeType, data: file.data.toString("base64") } }] : []), { text: prompt }];
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts }],
    generationConfig: { temperature, responseMimeType: "application/json", ...(schema && { responseJsonSchema: schema }),
      ...(thinking && !thinkingRejected && { thinkingConfig: { thinkingLevel: thinking } }) },
  };
  const useCache = cacheDir() && !video && cache !== false && !(file && !String(cache.scope ?? "").startsWith("account:"));
  const where = useCache && cacheFile({ model, role: meta.role, scope: cache.scope, version: cache.version }, body);
  if (where) {
    const saved = await readFile(where, "utf8").then(JSON.parse, () => null);
    if (saved) {
      record({ event: "cache", model, ...meta, version: saved.version });
      return { ...saved, seconds: 0, cached: true, attempts: sent, model };
    }
  }
  // Written whole or not at all: a half-written file would read as a miss and cost a request.
  const keep = async (answer) => {
    if (!where) return;
    await mkdir(path.dirname(where), { recursive: true });
    const tmp = `${where}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(answer));
    await rename(tmp, where);
  };
  if (cloudflare) {
    const { askCloudflare } = await import("./cloudflare.mjs");
    const r = await askCloudflare({ system, prompt, schema, temperature, model, meta, sent });
    await keep({ data: r.data, usage: r.usage, seconds: r.seconds, version: r.version });
    return { ...r, model };
  }
  const requestChars = JSON.stringify(body).length;
  for (let attempt = 1; ; attempt++) {
    const started = Date.now();
    const id = randomBytes(6).toString("hex");
    record({ event: "dispatch", id, model, ...meta, attempt, requestChars, thinking: body.generationConfig.thinkingConfig?.thinkingLevel ?? "default" });
    sent++;
    let networkError = null;
    const r = await fetch(`${URL_BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutSeconds() * 1000),
    }).catch((e) => { networkError = e; return { ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }; });
    const j = await r.json().catch(() => ({}));
    const seconds = (Date.now() - started) / 1000;
    const done = (outcome, extra = {}) => record({ event: "result", id, model, ...meta, attempt, outcome, status: r.status, seconds, ...extra });
    if (!r.ok) {
      const category = classify(r.status, j, networkError);
      const { quotas, retryDelay } = quotaInfo(j);
      done(UNKNOWN.has(category) ? "unknown" : "error", { category, ...(quotas.length && { quotas }), ...(retryDelay != null && { retryDelay }), message: (j.error?.status ?? networkError?.name ?? "").slice(0, 40) });
      const fail = (message) => new GeminiError(message, { category, model, attempts: sent, retryDelay });
      // A used-up daily allowance does not come back by waiting a minute: move to the stand-in if this
      // request may move, otherwise stop at once.
      if (category === "quota-daily") outToday.set(model, pacificDay());
      if (category === "quota-daily" && standIn) return moveTo(sent);
      if (category === "quota-daily") throw fail(`${model} has used its free requests for today; it resets about ${Math.round((retryDelay ?? 0) / 3600)} h from now.`);
      // Sent, but no answer: it may have counted, so it is not sent again without the student deciding to.
      if (UNKNOWN.has(category)) throw new GeminiError(category === "timeout"
        ? `${model} did not answer within ${timeoutSeconds()} s. The request may still have used one of today's free requests, so KRWAL did not send it again on its own. Press Generate to try again: the steps that already worked are saved.`
        : `The connection to ${model} broke after the request was sent. It may still have used one of today's free requests, so KRWAL did not send it again on its own. Press Generate to try again: the steps that already worked are saved.`,
        { category, model, attempts: sent, unknownOutcome: true });
      if (SAFE_TO_RETRY.has(category) && attempt < 4) {
        // The free tier says how long to wait; otherwise back off.
        const wait = Math.min(90, retryDelay != null ? retryDelay + 1 : 10 * attempt);
        console.log(`  Gemini is busy (${r.status || "not reached"}); waiting ${wait} s, then trying again`);
        await new Promise((ok) => setTimeout(ok, wait * 1000));
        continue;
      }
      if (r.status === 400 && body.generationConfig.thinkingConfig && /thinking/i.test(j.error?.message ?? "")) {
        console.log(`  ${model} does not take a thinking level; asking without it`);
        thinkingRejected = true;
        return askJson({ ...args, sent });
      }
      throw fail(`Gemini said ${r.status}: ${j.error?.status ?? ""} ${(j.error?.message ?? "").slice(0, 300)}${j.error?.details ? ` ${JSON.stringify(j.error.details).slice(0, 600)}` : ""} (request ${requestChars} characters)`);
    }
    const usage = tokens(j.usageMetadata);
    const candidate = j.candidates?.[0];
    const text = candidate?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("") ?? "";
    if (!text) {
      const why = candidate?.finishReason ?? j.promptFeedback?.blockReason ?? "unknown";
      done("error", { category: "no-text", finishReason: why, usage, version: j.modelVersion });
      throw new GeminiError(`Gemini returned no text (finish reason: ${why})`, { category: "no-text", model, attempts: sent });
    }
    let data;
    try { data = JSON.parse(text); } catch {
      done("error", { category: "invalid-json", usage, version: j.modelVersion });
      throw new GeminiError("Gemini's answer was not valid JSON", { category: "invalid-json", model, attempts: sent });
    }
    done("ok", { usage, version: j.modelVersion, tier: j.usageMetadata?.serviceTier });
    const answer = { data, usage: j.usageMetadata, seconds, version: j.modelVersion };
    await keep(answer);
    return { ...answer, cached: false, attempts: sent, model };
  }
}
