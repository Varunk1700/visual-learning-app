// Loaded with `node --import` in tests: answers Gemini requests from a script of canned responses, so no
// request ever leaves this computer. MOCK_GEMINI is a JSON file holding a list; each request takes the next:
//   { "status": 200, "body": {...} }   an HTTP answer
//   { "hang": true }                   never answers (the client's timeout fires)
//   { "network": "ECONNREFUSED" }      the connection fails before anything is sent
// Every request seen is appended to MOCK_GEMINI + ".log" (model and size only), for the test to check.
import { readFileSync, appendFileSync } from "node:fs";
const script = JSON.parse(readFileSync(process.env.MOCK_GEMINI, "utf8"));
let next = 0;
const real = globalThis.fetch;
globalThis.fetch = async (url, options = {}) => {
  // Gemini and Cloudflare Workers AI are both answered from the script; nothing else is touched.
  if (!/generativelanguage\.googleapis\.com|api\.cloudflare\.com/.test(String(url))) return real(url, options);
  const step = script[next++] ?? { status: 500, body: { error: { message: "the mock ran out of answers" } } };
  appendFileSync(process.env.MOCK_GEMINI + ".log", JSON.stringify({ model: String(url).match(/models\/([^:]+)/)?.[1] ?? String(url).match(/ai\/run\/(@cf\/.+)$/)?.[1], chars: String(options.body ?? "").length }) + "\n");
  if (step.network) throw Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error(step.network), { code: step.network }) });
  if (step.hang) return new Promise((_, no) => options.signal?.addEventListener("abort", () => no(options.signal.reason)));
  return new Response(JSON.stringify(step.body ?? {}), { status: step.status ?? 200, headers: { "content-type": "application/json" } });
};
