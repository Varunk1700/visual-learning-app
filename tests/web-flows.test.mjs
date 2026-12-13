// The web app's accounts, bad input and the one-lesson-at-a-time rule, against a real server.
// Gemini is mocked (tests/helpers/mock-gemini.mjs, through NODE_OPTIONS, so make.mjs is mocked too):
// no request leaves this computer, and the key is a dummy.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomBytes } from "node:crypto";
import { dailyQuota } from "./helpers/gemini-answers.mjs";
import { lessonHash } from "../src/library.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MOCK = pathToFileURL(path.join(ROOT, "tests", "helpers", "mock-gemini.mjs")).href;
const TOPIC = `Web flow test ${randomBytes(3).toString("hex")}`;
const ID = TOPIC.toLowerCase().replace(/ /g, "-");
let server, base, temp, mockFile;

before(async () => {
  temp = await mkdtemp(path.join(tmpdir(), "krwal-flows-"));
  mockFile = path.join(temp, "mock.json");
  // Every Gemini request answers "daily quota used up", so a started lesson stops at once.
  await writeFile(mockFile, JSON.stringify(Array.from({ length: 6 }, () => dailyQuota())));
  // A library with one approved lesson and one waiting for review.
  await writeFile(path.join(temp, "catalogue.json"), JSON.stringify({ entries: [
    { id: "biology-class11-photosynthesis", title: "Photosynthesis", subject: "biology", level: "class11", aliases: ["light and dark reactions"], lessonId: "photosynthesis",
      review: { status: "approved", by: "tester", at: "2026-12-13", lessonHash: lessonHash(ROOT, "photosynthesis") } },
    { id: "physics-class12-electric-motor", title: "How an electric motor works", subject: "physics", level: "class12", aliases: [], lessonId: "electric-motor-test", review: { status: "unreviewed" } }] }));
  // One example topic, kept as a ready lesson.
  await writeFile(path.join(temp, "examples.json"), JSON.stringify([{ topic: "How gears work in a motorcycle", lessonId: "explain-how-gears-work-in-a-motorcycle" }]));
  const env = { ...process.env, KRWAL_EXAMPLES: path.join(temp, "examples.json"), KRWAL_DATA: path.join(temp, "data"), GEMINI_USAGE: path.join(temp, "usage"), GEMINI_CACHE: path.join(temp, "cache"),
    KRWAL_PDF_CACHE: path.join(temp, "pdf"), KRWAL_LIBRARY: path.join(temp, "catalogue.json"), GEMINI_API_KEY: "dummy-key-for-tests", MOCK_GEMINI: mockFile, NODE_OPTIONS: `--import ${MOCK}` };
  delete env.KRWAL_DAILY_LIMITS;
  server = spawn(process.execPath, ["scripts/web.mjs", "--port", "0"], { cwd: ROOT, env });
  let out = "";
  server.stdout.on("data", (d) => (out += d));
  while (!/127\.0\.0\.1:(\d+)/.test(out)) await once(server.stdout, "data");
  base = `http://127.0.0.1:${out.match(/127\.0\.0\.1:(\d+)/)[1]}`;
});
after(async () => {
  server.kill();
  await rm(temp, { recursive: true, force: true });
  for (const id of [ID, ID + "-two"]) {
    for (const k of ["log", "first-draft", "lesson", "storyboard", "review"]) await rm(path.join(ROOT, "out", "drafts", `${id}-${k}.json`), { force: true });
    await rm(path.join(ROOT, "out", "notes", `${id}.txt`), { force: true });
  }
});

const post = (p, body, cookie = "", raw) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", cookie }, body: raw ?? JSON.stringify(body) });
const account = async (email) => {
  const r = await post("/api/signup", { email, password: randomBytes(12).toString("base64url") });
  assert.equal(r.status, 200);
  return r.headers.get("set-cookie").split(";")[0];
};

test("sign up, sign out and sign in, with clear errors", async () => {
  const password = randomBytes(12).toString("base64url");
  assert.equal((await post("/api/signup", { email: "not-an-email", password })).status, 400);
  assert.equal((await post("/api/signup", { email: "a@school.test", password: "short" })).status, 400);
  const r = await post("/api/signup", { email: "a@school.test", password });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);
  const cookie = r.headers.get("set-cookie").split(";")[0];
  assert.equal((await post("/api/signup", { email: "A@School.test", password })).status, 400, "the same email in other capitals");
  assert.equal((await (await fetch(`${base}/api/me`, { headers: { cookie } })).json()).user.email, "a@school.test");
  await post("/api/signout", {}, cookie);
  assert.equal((await (await fetch(`${base}/api/me`, { headers: { cookie } })).json()).user, null, "the old cookie no longer works");
  assert.equal((await post("/api/signin", { email: "a@school.test", password: password + "x" })).status, 401);
  assert.equal((await post("/api/signin", { email: "a@school.test", password })).status, 200);
});

test("a broken cookie or broken JSON is a bad request, not a server error", async () => {
  const page = await fetch(`${base}/`, { headers: { cookie: "krwal=%E0%A4" } });
  assert.equal(page.status, 200, "the app still loads");
  assert.equal((await (await fetch(`${base}/api/me`, { headers: { cookie: "krwal=%E0%A4" } })).json()).user, null);
  const cookie = await account("json@school.test");
  assert.equal((await post("/api/make", null, cookie, "{not json")).status, 400);
  assert.equal((await fetch(`${base}/api/lessons/%E0%A4`, { headers: { cookie } })).status, 400);
});

test("a player asking for the last bytes of the audio gets the last bytes", async () => {
  const whole = Buffer.from(await (await fetch(`${base}/lesson/krwal-demo/voice.wav`)).arrayBuffer());
  const r = await fetch(`${base}/lesson/krwal-demo/voice.wav`, { headers: { range: "bytes=-100" } });
  assert.equal(r.status, 206);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), whole.subarray(-100));
});

test("an example topic opens its kept lesson and sends no Gemini request", async () => {
  const cookie = await account("examples@school.test");
  const list = await (await fetch(`${base}/api/examples`)).json();
  assert.deepEqual(list.map((e) => [e.topic, e.lessonId]), [["How gears work in a motorcycle", "explain-how-gears-work-in-a-motorcycle"]]);
  assert.equal((await fetch(`${base}/api/lessons/explain-how-gears-work-in-a-motorcycle`, { headers: { cookie } })).status, 200);
  const before = await readFile(mockFile + ".log", "utf8").catch(() => "");
  const r = await (await post("/api/make", { topic: "how gears work in a motorcycle", level: "university" }, cookie)).json();
  assert.equal(r.example.lessonId, "explain-how-gears-work-in-a-motorcycle");
  assert.equal(await readFile(mockFile + ".log", "utf8").catch(() => ""), before, "no request");
});

test("an approved library lesson is offered and watchable by every signed-in student; an unreviewed one is not", async () => {
  const cookie = await account("library@school.test");
  const l = await (await fetch(`${base}/api/lessons/photosynthesis`, { headers: { cookie } })).json();
  assert.equal(l.review, "approved");
  assert.equal((await fetch(`${base}/lesson/photosynthesis/voice.wav`, { headers: { cookie } })).status, 200);
  assert.equal((await fetch(`${base}/api/lessons/photosynthesis`)).status, 404, "not without an account");
  assert.equal((await fetch(`${base}/api/lessons/electric-motor-test`, { headers: { cookie } })).status, 404, "unreviewed stays private");
  let r = await (await post("/api/make", { topic: "How does photosynthesis work?", level: "class11" }, cookie)).json();
  assert.equal(r.library.exact.lessonId, "photosynthesis");
  r = await (await post("/api/make", { topic: "Photosynthesis in plants", level: "class11" }, cookie)).json();
  assert.equal(r.library.exact, null);
  assert.deepEqual(r.library.suggestions.map((s) => s.lessonId), ["photosynthesis"]);
});

test("only one lesson is made at a time, even when two start together", async () => {
  const a = await account("first@school.test"), b = await account("second@school.test");
  // Non-English notes of about 60 kB: more than one network chunk, so characters are split between chunks.
  const notes = "θ = ωt और ∫ x² dx. ".repeat(2600).slice(0, 29000);
  const [r1, r2] = await Promise.all([post("/api/make", { topic: TOPIC, level: "class12", notes }, a), post("/api/make", { topic: TOPIC + " two", level: "class12", notes }, b)]);
  assert.deepEqual([r1.status, r2.status].sort(), [202, 409]);
  const owner = r1.status === 202 ? a : b, other = r1.status === 202 ? b : a;
  // The other student sees only that the computer is busy, nothing of the lesson.
  const seen = await (await fetch(`${base}/api/job`, { headers: { cookie: other } })).json();
  assert.ok(seen === null || seen.state === "busy", JSON.stringify(seen));
  // The mocked Gemini says the daily quota is used up: the job fails with the student's message.
  let job;
  for (let i = 0; i < 100; i++) {
    job = await (await fetch(`${base}/api/job`, { headers: { cookie: owner } })).json();
    if (job.state !== "running") break;
    await new Promise((ok) => setTimeout(ok, 200));
  }
  assert.equal(job.state, "failed");
  assert.match(job.error, /free Gemini limit is used up|used its free requests/);
  assert.match(job.error, /about 4–6 lessons a day/);
  assert.equal(await readFile(path.join(ROOT, "out", "notes", `${job.id}.txt`), "utf8"), notes, "the notes arrived whole");
});

test("after Google says the quota is used up, no lesson starts and no request is sent", async () => {
  const sent = (await readFile(mockFile + ".log", "utf8").catch(() => "")).split("\n").filter(Boolean).length;
  const cookie = await account("later@school.test");
  const r = await post("/api/make", { topic: "Why the sky is blue", level: "class11" }, cookie);
  assert.equal(r.status, 429);
  const { error } = await r.json();
  assert.match(error, /resets at midnight Pacific time/);
  assert.match(error, /about 4–6 lessons a day/);
  assert.equal((await readFile(mockFile + ".log", "utf8")).split("\n").filter(Boolean).length, sent, "no new request");
  // A lesson from the student's own notes is never matched to the library.
  const fromNotes = await post("/api/make", { topic: "Photosynthesis", level: "class11", notes: "My class notes on photosynthesis: light reactions happen in the thylakoids." }, cookie);
  assert.equal(fromNotes.status, 429);
  // An unreviewed lesson is never offered: the request goes on to the quota check instead.
  assert.equal((await post("/api/make", { topic: "How an electric motor works", level: "class12" }, cookie)).status, 429);
});
