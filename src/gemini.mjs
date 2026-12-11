// A small client for the Gemini API (free tier), using plain fetch.
// The key comes from the GEMINI_API_KEY environment variable and is sent only
// in a request header, never printed, logged or written to a file.
// Free-tier note: Google may use what is sent to improve its products, so send
// topics and public material only, never private notes.

export const MODEL = process.env.GEMINI_MODEL ?? "gemini-3.8-flash";
const URL_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export class GeminiError extends Error {}

/** Asks for JSON matching `schema`. Returns { data, usage, seconds }. */
export async function askJson({ system, prompt, schema, temperature = 0.7, model = MODEL }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY is not set. See the README section on Gemini.");
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature, responseMimeType: "application/json", ...(schema && { responseJsonSchema: schema }) },
  };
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
    if (!r.ok && busy && attempt < 4) {
      // The free tier says how long to wait; otherwise back off.
      const hint = j.error?.details?.find((d) => d.retryDelay)?.retryDelay;
      const wait = Math.min(90, hint ? parseFloat(hint) + 1 : 10 * attempt);
      console.log(`  Gemini is busy (${r.status}); waiting ${wait} s, then trying again`);
      await new Promise((ok) => setTimeout(ok, wait * 1000));
      continue;
    }
    if (!r.ok) throw new GeminiError(`Gemini said ${r.status}: ${j.error?.status ?? ""} ${(j.error?.message ?? "").slice(0, 300)}`);
    const candidate = j.candidates?.[0];
    const text = candidate?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("") ?? "";
    if (!text) throw new GeminiError(`Gemini returned no text (finish reason: ${candidate?.finishReason ?? j.promptFeedback?.blockReason ?? "unknown"})`);
    try {
      return { data: JSON.parse(text), usage: j.usageMetadata, seconds: (Date.now() - started) / 1000, version: j.modelVersion };
    } catch {
      throw new GeminiError("Gemini's answer was not valid JSON");
    }
  }
}
