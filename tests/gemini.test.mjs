// The Gemini client records every attempt (and never content), classifies failures, and handles quota errors.
// fetch is replaced in this process: no request leaves the computer.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { askJson, classify, pacificDay, GeminiError } from "../src/gemini.mjs";
import { ok, dailyQuota, minuteQuota, busy } from "./helpers/gemini-answers.mjs";

const KEY = "test-key-not-a-real-key-12345";
const PROMPT = "PRIVATE-NOTES-TEXT-that-must-never-be-logged";
let dir, queue, sent;
const realFetch = globalThis.fetch;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "krwal-gemini-"));
  Object.assign(process.env, { GEMINI_API_KEY: KEY, GEMINI_USAGE: path.join(dir, "usage") });
  delete process.env.GEMINI_CACHE; delete process.env.GEMINI_THINKING;
  queue = []; sent = [];
  globalThis.fetch = async (url, options) => {
    sent.push({ url: String(url), key: options.headers["x-goog-api-key"] });
    const step = queue.shift();
    if (step.network) throw Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error(step.network), { code: step.network }) });
    return new Response(JSON.stringify(step.body), { status: step.status });
  };
});
afterEach(async () => { globalThis.fetch = realFetch; delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_USAGE; await rm(dir, { recursive: true, force: true }); });
const ledger = async () => {
  const files = await readdir(path.join(dir, "usage")).catch(() => []);
  const text = (await Promise.all(files.map((f) => readFile(path.join(dir, "usage", f), "utf8")))).join("");
  return { text, lines: text.trim().split("\n").filter(Boolean).map(JSON.parse), files };
};
const ask = (extra = {}) => askJson({ system: "You are a test.", prompt: PROMPT, model: "gemini-3.8-flash", meta: { role: "writer", stage: "1", lesson: "t" }, ...extra });

test("a successful request is recorded as a dispatch and a result, with tokens by kind and no content", async () => {
  queue.push(ok({ answer: 1 }, { promptTokenCount: 1200, candidatesTokenCount: 300, thoughtsTokenCount: 900, totalTokenCount: 2400 }));
  const r = await ask();
  assert.deepEqual(r.data, { answer: 1 });
  assert.equal(r.attempts, 1);
  const { text, lines, files } = await ledger();
  assert.deepEqual(files, [`attempts-${pacificDay()}.jsonl`]);
  assert.deepEqual(lines.map((l) => l.event), ["dispatch", "result"]);
  const res = lines[1];
  assert.equal(res.outcome, "ok"); assert.equal(res.status, 200); assert.equal(res.role, "writer"); assert.equal(res.stage, "1"); assert.equal(res.model, "gemini-3.8-flash");
  assert.deepEqual(res.usage, { input: 1200, output: 300, thinking: 900, cachedInput: 0, total: 2400 });
  assert.equal(lines[0].id, res.id);
  assert.ok(!text.includes(PROMPT), "the prompt must never be logged");
  assert.ok(!text.includes(KEY), "the key must never be logged");
  assert.ok(!text.includes("You are a test"), "the system prompt must never be logged");
});

test("a daily quota error is classified, keeps Google's quota id and wait, and is never retried", async () => {
  queue.push(dailyQuota());
  await assert.rejects(ask(), (e) => e instanceof GeminiError && e.category === "quota-daily" && e.attempts === 1 && e.retryDelay === 64800);
  assert.equal(sent.length, 1);
  const res = (await ledger()).lines.find((l) => l.event === "result");
  assert.equal(res.category, "quota-daily");
  assert.equal(res.quotas[0].id, "GenerateRequestsPerDayPerProjectPerModel-FreeTier");
  assert.match(res.quotas[0].metric, /requests/);
  assert.equal(res.retryDelay, 64800);
});

test("an answer that is not JSON is recorded as invalid-json with its token counts", async () => {
  queue.push(ok("this is not json"));
  await assert.rejects(ask(), (e) => e.category === "invalid-json");
  const res = (await ledger()).lines.find((l) => l.event === "result");
  assert.equal(res.category, "invalid-json");
  assert.equal(res.usage.total, 180);
});

test("a busy server is retried, and every attempt is recorded", async () => {
  queue.push({ ...busy(), body: { error: { ...busy().body.error, details: [{ retryDelay: "0s" }] } } }, ok({ fine: true }));
  const r = await ask();
  assert.equal(r.attempts, 2);
  const { lines } = await ledger();
  assert.deepEqual(lines.map((l) => `${l.event}:${l.outcome ?? ""}:${l.category ?? ""}`), ["dispatch::", "result:error:server-busy", "dispatch::", "result:ok:"]);
});

test("failures are told apart: per-day and per-minute quota, busy, not sent, timeout", () => {
  assert.equal(classify(429, dailyQuota().body), "quota-daily");
  assert.equal(classify(429, minuteQuota().body), "quota-minute");
  assert.equal(classify(503, {}), "server-busy");
  assert.equal(classify(0, {}, { cause: { code: "ECONNREFUSED" } }), "network-not-sent");
  assert.equal(classify(0, {}, { name: "TimeoutError" }), "timeout");
  assert.equal(classify(0, {}, { cause: { code: "ECONNRESET" } }), "network-unknown");
  assert.equal(classify(404, {}), "model-not-found");
});

// ---- R2: no stand-in model, and a cache kept apart by model, role, version and account ----
test("a model out of daily quota is never replaced by another model", async () => {
  queue.push(dailyQuota(), ok({ wrong: "model" }));
  await assert.rejects(ask({ fallback: "gemini-4-hydrogen" }), (e) => e.category === "quota-daily");
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /gemini-3\.8-flash/);
});

test("saved answers are reused only for the same model, role, version and account", async () => {
  process.env.GEMINI_CACHE = path.join(dir, "cache");
  for (let i = 0; i < 8; i++) queue.push(ok({ n: i }));
  const shared = { cache: { scope: "shared", version: "v1" } };
  await ask(shared); await ask(shared);
  assert.equal(sent.length, 1, "the same topic-only request is answered from the cache");
  await ask({ ...shared, model: "gemini-4-hydrogen" });
  assert.equal(sent.length, 2, "another model is another answer");
  await ask({ ...shared, meta: { role: "examiner" } });
  assert.equal(sent.length, 3, "another role is another answer");
  await ask({ cache: { scope: "shared", version: "v2" } });
  assert.equal(sent.length, 4, "a new prompt version is another answer");
  const a = await ask({ cache: { scope: "account:alice", version: "v1" } });
  const a2 = await ask({ cache: { scope: "account:alice", version: "v1" } });
  assert.equal(sent.length, 5); assert.equal(a2.cached, true); assert.deepEqual(a2.data, a.data);
  const b = await ask({ cache: { scope: "account:bob", version: "v1" } });
  assert.equal(sent.length, 6, "one account's answer is never given to another");
  assert.equal(b.cached, false);
  const accounts = await readdir(path.join(dir, "cache", "accounts"));
  assert.equal(accounts.length, 2);
  assert.ok(!accounts.some((d) => /alice|bob/.test(d)), "account folders are hashed");
  const files = await readdir(path.join(dir, "cache", "shared"));
  assert.ok(files.every((f) => f.endsWith(".json")), "no half-written files are left");
  delete process.env.GEMINI_CACHE;
});

test("a request carrying a file is never cached unless it is scoped to an account", async () => {
  process.env.GEMINI_CACHE = path.join(dir, "cache");
  queue.push(ok({ t: 1 }), ok({ t: 2 }));
  const file = { mimeType: "application/pdf", data: Buffer.from("%PDF-1.4 test") };
  await ask({ file }); await ask({ file });
  assert.equal(sent.length, 2);
  delete process.env.GEMINI_CACHE;
});

// ---- R5: a request whose outcome is unknown is never sent again on its own ----
const timeoutError = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
test("a timeout after sending is recorded as unknown and not sent again", async () => {
  globalThis.fetch = async () => { sent.push({}); throw timeoutError(); };
  await assert.rejects(ask(), (e) => e.category === "timeout" && e.unknownOutcome === true && e.attempts === 1 && /did not send it again/.test(e.message));
  assert.equal(sent.length, 1);
  const res = (await ledger()).lines.find((l) => l.event === "result");
  assert.equal(res.outcome, "unknown");
  assert.equal(res.status, 0);
});

test("a connection dropped after sending is not sent again either", async () => {
  queue.push({ network: "ECONNRESET" }, ok({ never: "used" }));
  await assert.rejects(ask(), (e) => e.category === "network-unknown" && e.unknownOutcome === true);
  assert.equal(sent.length, 1);
});

test("a connection that never reached Google is safe to send again", async () => {
  queue.push({ network: "ECONNREFUSED" }, ok({ fine: true }));
  const r = await ask();
  assert.deepEqual(r.data, { fine: true });
  assert.equal(sent.length, 2);
  const results = (await ledger()).lines.filter((l) => l.event === "result").map((l) => `${l.outcome}:${l.category ?? ""}`);
  assert.deepEqual(results, ["error:network-not-sent", "ok:"]);
});

test("a per-minute limit is waited out and sent again; a bad request is not", async () => {
  queue.push(minuteQuota(), ok({ fine: true }));
  assert.deepEqual((await ask()).data, { fine: true });
  assert.equal(sent.length, 2);
  queue.push({ status: 400, body: { error: { status: "INVALID_ARGUMENT", message: "bad schema" } } }, ok({}));
  await assert.rejects(ask(), (e) => e.category === "bad-request");
  assert.equal(sent.length, 3);
});
