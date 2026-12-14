// The lesson writer (scripts/make.mjs) run against canned Gemini answers: no request leaves the computer.
// A run that fails still leaves a log saying why and how many requests it sent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { pacificDay } from "../src/gemini.mjs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { randomBytes } from "node:crypto";
import { dailyQuota } from "./helpers/gemini-answers.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const MOCK = pathToFileURL(path.join(ROOT, "tests", "helpers", "mock-gemini.mjs")).href;

/** Runs make.mjs with a script of Gemini answers. Returns { code, out, dir, requests, drafts(name) }. */
export async function runMake(answers, args = [], extraEnv = {}, usageLines = []) {
  const dir = await mkdtemp(path.join(tmpdir(), "krwal-make-"));
  if (usageLines.length) { await mkdir(path.join(dir, "usage"), { recursive: true }); await writeFile(path.join(dir, "usage", `attempts-${pacificDay()}.jsonl`), usageLines.map((l) => JSON.stringify(l)).join("\n") + "\n"); }
  const mock = path.join(dir, "answers.json");
  await writeFile(mock, JSON.stringify(answers));
  const id = `zz-test-${randomBytes(4).toString("hex")}`;
  const env = { ...process.env, GEMINI_API_KEY: "test-key-not-real", MOCK_GEMINI: mock, GEMINI_CACHE: path.join(dir, "cache"), GEMINI_USAGE: path.join(dir, "usage"), ...extraEnv };
  delete env.GEMINI_MODEL; delete env.GEMINI_JUDGE_MODEL; delete env.GEMINI_THINKING;
  // Cloudflare only where a test sets it up: this computer's own settings must not change what a test does.
  for (const k of ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "KRWAL_WRITER", "KRWAL_EXAMINER", "KRWAL_FALLBACK_WRITER", "KRWAL_FALLBACK_EXAMINER"]) if (!(k in extraEnv)) delete env[k];
  const child = spawn(process.execPath, ["--import", MOCK, "scripts/make.mjs", "--topic", `Test topic ${id}`, "--level", "class12", "--id", id, ...args], { cwd: ROOT, env });
  let out = "";
  child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (out += d));
  const code = await new Promise((ok) => child.on("close", ok));
  const requests = (await readFile(mock + ".log", "utf8").catch(() => "")).trim().split("\n").filter(Boolean).map(JSON.parse);
  const usage = (await readdir(path.join(dir, "usage")).catch(() => [])).length
    ? (await Promise.all((await readdir(path.join(dir, "usage"))).map((f) => readFile(path.join(dir, "usage", f), "utf8")))).join("").trim().split("\n").map(JSON.parse) : [];
  const draft = async (name) => JSON.parse(await readFile(path.join(ROOT, "out", "drafts", `${id}-${name}.json`), "utf8"));
  const cleanup = async () => {
    await rm(dir, { recursive: true, force: true });
    for (const f of await readdir(path.join(ROOT, "out", "drafts")).catch(() => [])) if (f.startsWith(id)) await rm(path.join(ROOT, "out", "drafts", f), { force: true });
    await rm(path.join(ROOT, "lessons", id), { recursive: true, force: true });
  };
  return { code, out, id, dir, requests, usage, draft, cleanup };
}

test("a run stopped by Gemini's daily quota still writes its log, with the kind of failure and the requests sent", async () => {
  const run = await runMake([dailyQuota("gemini-3.8-flash"), dailyQuota("gemini-4-hydrogen")]);
  try {
    assert.equal(run.requests.length, 1, "without Cloudflare set up, no other model is asked to write instead");
    assert.equal(run.requests[0].model, "gemini-3.8-flash");
    assert.match(run.out, /Set up Cloudflare/);
  } catch (e) { await run.cleanup(); throw e; }
  try {
    assert.equal(run.code, 1, run.out);
    const log = await run.draft("log");
    assert.equal(log.outcome, "failed");
    assert.equal(log.error.category, "quota-daily");
    assert.equal(log.calls, 0);
    assert.equal(log.attempts, run.requests.length);
    assert.equal(log.steps.at(-1).failed, "quota-daily");
    assert.equal(run.usage.filter((l) => l.event === "dispatch").length, run.requests.length, "every request sent is in the ledger");
    assert.match(run.out, /Error: .*free requests for today/);
  } finally { await run.cleanup(); }
});

test("a lesson does not start when Google already said a model is out of daily requests today", async () => {
  const run = await runMake([], [], {}, [{ event: "result", model: "gemini-4-hydrogen", category: "quota-daily", at: new Date().toISOString() }]);
  try {
    assert.equal(run.code, 1, run.out);
    assert.equal(run.requests.length, 0, "no request is sent");
    const log = await run.draft("log");
    assert.equal(log.error.category, "quota-guard");
    assert.match(run.out, /Google reported that gemini-4-hydrogen has used its free requests/);
  } finally { await run.cleanup(); }
});

test("a lesson whose request may have counted stops and asks for a decision instead of sending it again", async () => {
  const run = await runMake([{ network: "ECONNRESET" }, { status: 200, body: {} }]);
  try {
    assert.equal(run.code, 1, run.out);
    assert.equal(run.requests.length, 1, "sent once, not again");
    const log = await run.draft("log");
    assert.equal(log.error.category, "network-unknown");
    assert.equal(log.error.outcomeUnknown, true);
    assert.equal(log.steps.at(-1).outcomeUnknown, true);
    assert.match(run.out, /Press Generate to try again/);
    assert.equal(run.usage.find((l) => l.event === "result").outcome, "unknown");
  } finally { await run.cleanup(); }
});

test("the storyboard is checked even when the script itself has a problem, so one fix sees both", async () => {
  const lesson = JSON.parse(await readFile(path.join(ROOT, "lessons", "kinds-demo", "lesson.json"), "utf8"));
  const storyboard = JSON.parse(await readFile(path.join(ROOT, "lessons", "kinds-demo", "storyboard.json"), "utf8"));
  const vs = lesson.scenes.find((s) => s.id === "vs");
  vs.narration = vs.narration.replace("Round robin gives every job a short turn.", "Round robin gives every single job in the waiting queue a short and equal turn on the processor before it moves to the next.");
  storyboard.scenes.find((s) => s.id === "vs").data.left.title = "First-Come First-Served, in arrival order";
  const { ok } = await import("./helpers/gemini-answers.mjs");
  const run = await runMake([ok({ lesson, storyboard }), ok({ problems: [], levelFit: 8 }), dailyQuota("gemini-3.8-flash")]);
  try {
    const log = await run.draft("log");
    const asked = log.fixes[0].problems.join("\n");
    assert.match(asked, /24 words/, "the script problem");
    assert.match(asked, /left\.title up to 26 characters/, "the storyboard problem, in the same fix");
  } finally { await run.cleanup(); }
});
