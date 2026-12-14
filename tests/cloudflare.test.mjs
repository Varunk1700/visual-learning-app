// Cloudflare Workers AI as a second provider. Every answer here is canned: no request leaves this computer.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { classifyCloudflare, answerOf } from "../src/cloudflare.mjs";
import { askJson, fallbackFor } from "../src/gemini.mjs";
import { checkQuota } from "../src/quota.mjs";
import { runMake } from "./make.test.mjs";
import { ok, cfOk, cfDailyQuota, dailyQuota } from "./helpers/gemini-answers.mjs";

const CF = "@cf/google/gemma-4-26b-a4b-it", OSS = "@cf/openai/gpt-oss-120b";
const temp = mkdtempSync(path.join(tmpdir(), "krwal-cf-"));
after(() => rmSync(temp, { recursive: true, force: true }));

/** Runs `fn` with fetch answering from `answers`, and the Cloudflare and usage settings of a test. Returns the requests seen. */
async function withCloudflare(answers, fn) {
  const real = globalThis.fetch, seen = [], env = { ...process.env };
  Object.assign(process.env, { CLOUDFLARE_ACCOUNT_ID: "0123456789abcdef0123456789abcdef", CLOUDFLARE_API_TOKEN: "test-token-not-real",
    GEMINI_USAGE: mkdtempSync(path.join(temp, "usage-")), GEMINI_CACHE: "" });
  delete process.env.GEMINI_API_KEY;
  globalThis.fetch = async (url, options) => {
    seen.push({ url: String(url), headers: options.headers, body: JSON.parse(options.body) });
    const a = answers.shift();
    return new Response(JSON.stringify(a.body), { status: a.status, headers: { "content-type": "application/json" } });
  };
  try { await fn(); } finally { globalThis.fetch = real; process.env = env; }
  return seen;
}
const usageLines = () => readdirSync(process.env.GEMINI_USAGE).flatMap((f) => readFileSync(path.join(process.env.GEMINI_USAGE, f), "utf8").trim().split("\n")).map(JSON.parse);

test("Cloudflare's errors are read in the same words as Gemini's", () => {
  assert.equal(classifyCloudflare(429, { errors: [{ code: 3036 }] }), "quota-daily");
  assert.equal(classifyCloudflare(429, { errors: [{ code: 3040 }] }), "server-busy");
  assert.equal(classifyCloudflare(403, { errors: [{ code: 5035 }] }), "paid-only");
  assert.equal(classifyCloudflare(401, {}), "auth");
  assert.equal(classifyCloudflare(0, {}, Object.assign(new Error("t"), { name: "TimeoutError" })), "timeout");
});

test("an answer is read from either shape, fenced or not, and broken JSON is caught", () => {
  assert.deepEqual(answerOf({ result: { response: '{"a":1}' } }), { a: 1 });
  assert.deepEqual(answerOf({ result: { response: { a: 1 } } }), { a: 1 });
  assert.deepEqual(answerOf({ result: { choices: [{ message: { content: '```json\n{"a":2}\n```' } }] } }), { a: 2 });
  assert.equal(answerOf({ result: { response: "{not json" } }), undefined);
  assert.equal(answerOf({ result: {} }), null);
});

test("a model named @cf/... is asked on Cloudflare, in JSON mode, and only counts are logged", async () => {
  let r;
  const seen = await withCloudflare([cfOk({ problems: [], levelFit: 8 })], async () => {
    r = await askJson({ system: "You are an examiner.", prompt: "SECRET-LESSON-TEXT", schema: { type: "object" }, model: CF, meta: { role: "examiner" }, cache: false });
    const lines = usageLines();
    assert.deepEqual(lines.map((l) => l.event), ["dispatch", "result"]);
    assert.equal(lines[1].provider, "cloudflare");
    assert.doesNotMatch(JSON.stringify(lines), /SECRET-LESSON-TEXT|test-token-not-real/, "no prompt or token in the log");
  });
  assert.deepEqual(r.data, { problems: [], levelFit: 8 });
  assert.equal(r.usage.totalTokenCount, 180);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, `https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/run/${CF}`);
  assert.equal(seen[0].headers.authorization, "Bearer test-token-not-real");
  assert.deepEqual(seen[0].body.response_format, { type: "json_schema", json_schema: { type: "object" } });
});

test("when the day's free Neurons are used up it stops at once, and the next lesson is held back", async () => {
  const seen = await withCloudflare([cfDailyQuota(), cfOk({})], async () => {
    await assert.rejects(askJson({ system: "s", prompt: "p", model: CF, cache: false }), (e) => e.category === "quota-daily" && /00:00 UTC/.test(e.message));
    assert.equal(checkQuota({ [CF]: 1 }).ok, false);
  });
  assert.equal(seen.length, 1, "not sent again");
});

test("a PDF never goes to Cloudflare, and nothing is sent without both settings", async () => {
  const seen = await withCloudflare([], async () => {
    await assert.rejects(askJson({ system: "s", prompt: "p", model: CF, file: { mimeType: "application/pdf", data: Buffer.from("%PDF-") }, cache: false }), /Only text/);
    delete process.env.CLOUDFLARE_API_TOKEN;
    await assert.rejects(askJson({ system: "s", prompt: "p", model: CF, cache: false }), (e) => e.category === "no-key");
  });
  assert.equal(seen.length, 0);
});

test("a lesson can be examined by a Cloudflare model while Gemini writes it", async () => {
  const lesson = JSON.parse(readFileSync(path.join("lessons", "kinds-demo", "lesson.json"), "utf8"));
  const storyboard = JSON.parse(readFileSync(path.join("lessons", "kinds-demo", "storyboard.json"), "utf8"));
  const run = await runMake([ok({ lesson, storyboard }), cfOk({ problems: [], levelFit: 7 }), dailyQuota(), cfDailyQuota()], [],
    { KRWAL_EXAMINER: CF, CLOUDFLARE_ACCOUNT_ID: "0123456789abcdef0123456789abcdef", CLOUDFLARE_API_TOKEN: "test-token-not-real" });
  try {
    // The fix, out of Gemini requests, moves to a Cloudflare model other than the examiner's.
    assert.deepEqual(run.requests.map((r) => r.model), ["gemini-3.8-flash", CF, "gemini-3.8-flash", OSS]);
    const log = await run.draft("log");
    assert.equal(log.judge, CF);
    assert.equal(log.review.levelFit, 7);
  } finally { await run.cleanup(); }
});

test("the writer and the examiner can't be the same model", async () => {
  const run = await runMake([], [], { KRWAL_WRITER: CF, KRWAL_EXAMINER: CF, CLOUDFLARE_ACCOUNT_ID: "0123456789abcdef0123456789abcdef", CLOUDFLARE_API_TOKEN: "x" });
  try {
    assert.notEqual(run.code, 0);
    assert.match(run.out, /writer and the examiner are both/);
    assert.equal(run.requests.length, 0);
  } finally { await run.cleanup(); }
});

// ---- When Gemini runs out for the day, a free Cloudflare model takes over (topic lessons only) ----
const CF_ENV = { CLOUDFLARE_ACCOUNT_ID: "0123456789abcdef0123456789abcdef", CLOUDFLARE_API_TOKEN: "test-token-not-real" };

test("a Gemini model out for the day hands the request to its Cloudflare stand-in, and later requests go straight there", async () => {
  const seen = await withCloudflare([dailyQuota(), cfOk({ a: 1 }), cfOk({ b: 2 })], async () => {
    process.env.GEMINI_API_KEY = "test-key-not-real";
    const r = await askJson({ system: "s", prompt: "p", model: "gemini-3.8-flash", fallback: CF, cache: false, meta: { role: "writer" } });
    assert.deepEqual(r.data, { a: 1 });
    assert.equal(r.model, CF);
    assert.equal(r.attempts, 2, "the refused Gemini request is counted too");
    const again = await askJson({ system: "s", prompt: "p2", model: "gemini-3.8-flash", fallback: CF, cache: false });
    assert.equal(again.model, CF);
    assert.ok(usageLines().some((l) => l.event === "fallback" && l.model === "gemini-3.8-flash" && l.to === CF));
  });
  assert.equal(seen.length, 3);
  assert.match(seen[0].url, /generativelanguage/);
  assert.match(seen[1].url, /cloudflare/);
  assert.match(seen[2].url, /cloudflare/, "no second request to Gemini today");
});

test("a request with a file, or with no Cloudflare settings, never moves", async () => {
  const seen = await withCloudflare([dailyQuota("gemini-2-file-test"), dailyQuota("gemini-2-nokey-test")], async () => {
    process.env.GEMINI_API_KEY = "test-key-not-real";
    await assert.rejects(askJson({ system: "s", prompt: "p", model: "gemini-2-file-test", fallback: CF, cache: false,
      file: { mimeType: "application/pdf", data: Buffer.from("%PDF-") } }), (e) => e.category === "quota-daily");
    delete process.env.CLOUDFLARE_API_TOKEN;
    await assert.rejects(askJson({ system: "s", prompt: "p", model: "gemini-2-nokey-test", fallback: CF, cache: false }), (e) => e.category === "quota-daily");
  });
  assert.equal(seen.length, 2);
  assert.ok(seen.every((s) => /generativelanguage/.test(s.url)));
});

test("the writer's and the examiner's stand-ins are never the same model or the other role's model", async () => {
  const env = { ...process.env };
  Object.assign(process.env, CF_ENV);
  try {
    assert.equal(fallbackFor("writer", "gemini-3.8-flash", "gemini-4-hydrogen"), OSS);
    assert.equal(fallbackFor("examiner", "gemini-4-hydrogen", "gemini-3.8-flash"), CF);
    assert.equal(fallbackFor("examiner", "gemini-4-hydrogen", OSS), CF);
    assert.equal(fallbackFor("writer", "gemini-3.8-flash", OSS), CF, "the examiner already is the writer's usual stand-in");
    assert.equal(fallbackFor("examiner", CF, "gemini-3.8-flash"), null, "a Cloudflare model has no stand-in");
  } finally { process.env = env; }
});

test("a topic lesson keeps going on Cloudflare when Gemini runs out; the log says which model did each step", async () => {
  const lesson = JSON.parse(readFileSync(path.join("lessons", "kinds-demo", "lesson.json"), "utf8"));
  const storyboard = JSON.parse(readFileSync(path.join("lessons", "kinds-demo", "storyboard.json"), "utf8"));
  const run = await runMake([dailyQuota(), cfOk({ lesson, storyboard }), ok({ problems: [], levelFit: 7 }), cfDailyQuota()], [], CF_ENV);
  try {
    assert.deepEqual(run.requests.slice(0, 3).map((r) => r.model), ["gemini-3.8-flash", OSS, "gemini-4-hydrogen"]);
    const log = await run.draft("log");
    assert.equal(log.steps[0].model, OSS);
    assert.equal(log.steps[0].insteadOf, "gemini-3.8-flash");
    assert.equal(log.steps[1].model, "gemini-4-hydrogen");
  } finally { await run.cleanup(); }
});

test("a lesson from the student's notes never goes to Cloudflare, even when Gemini is out", async () => {
  const notes = path.join(temp, "notes.txt");
  writeFileSync(notes, "Synthetic test notes about levers: effort, load and fulcrum.");
  const run = await runMake([dailyQuota(), cfOk({})], ["--notes", notes], CF_ENV);
  try {
    assert.notEqual(run.code, 0);
    assert.deepEqual(run.requests.map((r) => r.model), ["gemini-3.8-flash"]);
    assert.match(run.out, /stay with Gemini/);
  } finally { await run.cleanup(); }
});
