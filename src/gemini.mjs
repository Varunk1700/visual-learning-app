// A small client for the Gemini API (free tier), using plain fetch.
// The key comes from the GEMINI_API_KEY environment variable and is sent only
// in a request header, never printed, logged or written to a file.
// Free-tier note: Google may use what is sent to improve its products, so send
// topics and public material only, never private notes.

export const MODEL = process.env.GEMINI_MODEL ?? "gemini-3.8-flash";
// A different model judges the writer's work, so the writer never grades itself.
// If the judge's free quota runs out, the writer's model stands in (and the log says so).
export const JUDGE = process.env.GEMINI_JUDGE_MODEL ?? "gemini-4-hydrogen";
const URL_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export class GeminiError extends Error {
  /** `category`: what kind of failure (see classify); `model`; `attempts`: how many requests were sent. */
  constructor(message, { category = "other", model, attempts = 0, retryDelay } = {}) {
    super(message);
    this.name = "GeminiError";
    Object.assign(this, { category, model, attempts, retryDelay });
  }
}

// Optional answer cache (GEMINI_CACHE=<folder>): the same request returns the saved answer, so a run that
// fails halfway can be started again without spending free quota on the steps that already worked.
const cacheDir = () => process.env.GEMINI_CACHE || "";
// Keyed by the request only: an answer is reused whichever model gave it (a run can switch models when one
// runs out of free quota). Older entries were keyed with the model name in front, so those are tried too.
const cacheFile = (body, model = "") => path.join(cacheDir(), createHash("sha256").update((model ? model + "\n" : "") + JSON.stringify(body)).digest("hex").slice(0, 32) + ".json");
const OLD_KEYS = ["gemini-4-hydrogen", "gemini-3.8-flash"];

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
 *  `meta` (optional): { role, stage, lesson, ...counts } for the attempt ledger; never content. */
export async function askJson({ system, prompt, schema, temperature = 0.7, model = MODEL, video, file, fallback, thinking, meta = {}, sent = 0 }) {
  thinking = process.env.GEMINI_THINKING || thinking;
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY is not set. See the README section on Gemini.", { category: "no-key", model });
  const parts = [...(video ? [{ inlineData: { mimeType: "video/mp4", data: video.toString("base64") } }] : []),
    ...(file ? [{ inlineData: { mimeType: file.mimeType, data: file.data.toString("base64") } }] : []), { text: prompt }];
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts }],
    generationConfig: { temperature, responseMimeType: "application/json", ...(schema && { responseJsonSchema: schema }),
      ...(thinking && !thinkingRejected && { thinkingConfig: { thinkingLevel: thinking } }) },
  };
  if (cacheDir() && !video) {
    for (const m of ["", ...OLD_KEYS]) {
      const saved = await readFile(cacheFile(body, m), "utf8").then(JSON.parse, () => null);
      if (saved) {
        record({ event: "cache", model, ...meta, version: saved.version });
        return { ...saved, seconds: 0, cached: true, attempts: sent };
      }
    }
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
      signal: AbortSignal.timeout(240_000),
    }).catch((e) => { networkError = e; return { ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }; });
    const j = await r.json().catch(() => ({}));
    const seconds = (Date.now() - started) / 1000;
    const done = (outcome, extra = {}) => record({ event: "result", id, model, ...meta, attempt, outcome, status: r.status, seconds, ...extra });
    if (!r.ok) {
      const category = classify(r.status, j, networkError);
      const { quotas, retryDelay } = quotaInfo(j);
      done("error", { category, ...(quotas.length && { quotas }), ...(retryDelay != null && { retryDelay }), message: (j.error?.status ?? networkError?.name ?? "").slice(0, 40) });
      const fail = (message) => new GeminiError(message, { category, model, attempts: sent, retryDelay });
      if (category === "quota-daily" && fallback && fallback !== model) {
        console.log(`  ${model} is out of free quota; using ${fallback} instead`);
        return askJson({ system, prompt, schema, temperature, model: fallback, video, file, thinking, meta: { ...meta, fallbackFrom: model }, sent });
      }
      // A used-up daily allowance does not come back by waiting a minute: stop at once.
      if (category === "quota-daily") throw fail(`${model} has used its free requests for today; it resets about ${Math.round((retryDelay ?? 0) / 3600)} h from now. Try another model with GEMINI_MODEL.`);
      const busy = r.status === 429 || r.status === 503 || r.status === 500 || r.status === 0;
      if (busy && attempt < 4) {
        // The free tier says how long to wait; otherwise back off.
        const wait = Math.min(90, retryDelay != null ? retryDelay + 1 : 10 * attempt);
        console.log(`  Gemini is busy (${r.status}); waiting ${wait} s, then trying again`);
        await new Promise((ok) => setTimeout(ok, wait * 1000));
        continue;
      }
      if (r.status === 400 && body.generationConfig.thinkingConfig && /thinking/i.test(j.error?.message ?? "")) {
        console.log(`  ${model} does not take a thinking level; asking without it`);
        thinkingRejected = true;
        return askJson({ system, prompt, schema, temperature, model, video, file, fallback, meta, sent });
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
    if (cacheDir() && !video) { await mkdir(cacheDir(), { recursive: true }); await writeFile(cacheFile(body), JSON.stringify(answer)); }
    return { ...answer, attempts: sent };
  }
}
