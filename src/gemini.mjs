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

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export class GeminiError extends Error {}

// Optional answer cache (GEMINI_CACHE=<folder>): the same request returns the saved answer, so a run that
// fails halfway can be started again without spending free quota on the steps that already worked.
const cacheDir = () => process.env.GEMINI_CACHE || "";
// Keyed by the request only: an answer is reused whichever model gave it (a run can switch models when one
// runs out of free quota). Older entries were keyed with the model name in front, so those are tried too.
const cacheFile = (body, model = "") => path.join(cacheDir(), createHash("sha256").update((model ? model + "\n" : "") + JSON.stringify(body)).digest("hex").slice(0, 32) + ".json");
const OLD_KEYS = ["gemini-4-hydrogen", "gemini-3.8-flash"];

// How long a model may "think" before answering (thinkingLevel: "low", "medium" or "high"). Thinking is most
// of the tokens and most of the waiting, so the writer and fixer use "low"; GEMINI_THINKING overrides it.
// If a model rejects the setting, the request is sent once more without it, and later requests skip it.
let thinkingRejected = false;

/** Asks for JSON matching `schema`. Returns { data, usage, seconds, version }.
 *  `video` (optional): an MP4 as a Buffer, sent inline (keep it under 20 MB).
 *  `file` (optional): { mimeType, data: Buffer }, e.g. a PDF of the student's notes, sent inline. */
export async function askJson({ system, prompt, schema, temperature = 0.7, model = MODEL, video, file, fallback, thinking }) {
  thinking = process.env.GEMINI_THINKING || thinking;
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY is not set. See the README section on Gemini.");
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
      if (saved) return { ...saved, seconds: 0, cached: true };
    }
  }
  for (let attempt = 1; ; attempt++) {
    const started = Date.now();
    const r = await fetch(`${URL_BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(240_000),
    }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
    const j = await r.json().catch(() => ({}));
    const busy = r.status === 429 || r.status === 503 || r.status === 500 || r.status === 0;
    if (r.status === 429 && fallback && fallback !== model && /per day|quota/i.test(j.error?.message ?? "") && (j.error?.details ?? []).some((d) => d.violations?.some((v) => /PerDay/i.test(v.quotaId ?? "")))) {
      console.log(`  ${model} is out of free quota; using ${fallback} instead`);
      return askJson({ system, prompt, schema, temperature, model: fallback, video, file, thinking });
    }
    // A used-up daily allowance does not come back by waiting a minute: stop at once.
    const daily = r.status === 429 && (j.error?.details ?? []).some((d) => d.violations?.some((v) => /PerDay/i.test(v.quotaId ?? "")));
    if (daily) throw new GeminiError(`${model} has used its free requests for today; it resets about ${Math.round(parseFloat(j.error.details.find((d) => d.retryDelay)?.retryDelay ?? "0") / 3600)} h from now. Try another model with GEMINI_MODEL.`);
    if (!r.ok && busy && attempt < 4) {
      // The free tier says how long to wait; otherwise back off.
      const hint = j.error?.details?.find((d) => d.retryDelay)?.retryDelay;
      const wait = Math.min(90, hint ? parseFloat(hint) + 1 : 10 * attempt);
      console.log(`  Gemini is busy (${r.status}); waiting ${wait} s, then trying again`);
      await new Promise((ok) => setTimeout(ok, wait * 1000));
      continue;
    }
    if (r.status === 400 && body.generationConfig.thinkingConfig && /thinking/i.test(j.error?.message ?? "")) {
      console.log(`  ${model} does not take a thinking level; asking without it`);
      thinkingRejected = true;
      return askJson({ system, prompt, schema, temperature, model, video, file, fallback });
    }
    if (!r.ok) throw new GeminiError(`Gemini said ${r.status}: ${j.error?.status ?? ""} ${(j.error?.message ?? "").slice(0, 300)}${j.error?.details ? ` ${JSON.stringify(j.error.details).slice(0, 600)}` : ""} (request ${JSON.stringify(body).length} characters)`);
    const candidate = j.candidates?.[0];
    const text = candidate?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("") ?? "";
    if (!text) throw new GeminiError(`Gemini returned no text (finish reason: ${candidate?.finishReason ?? j.promptFeedback?.blockReason ?? "unknown"})`);
    try {
      const answer = { data: JSON.parse(text), usage: j.usageMetadata, seconds: (Date.now() - started) / 1000, version: j.modelVersion };
      if (cacheDir() && !video) { await mkdir(cacheDir(), { recursive: true }); await writeFile(cacheFile(body), JSON.stringify(answer)); }
      return answer;
    } catch {
      throw new GeminiError("Gemini's answer was not valid JSON");
    }
  }
}
