// The local web app's server: it lists and serves lessons, and refuses requests
// that would waste the free Gemini quota or come from another website.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";

let server, base;
before(async () => {
  // No Gemini key here: nothing in these tests may start a real lesson.
  const env = { ...process.env };
  delete env.GEMINI_API_KEY;
  server = spawn(process.execPath, ["scripts/web.mjs", "--port", "0"], { env });
  let out = "";
  server.stdout.on("data", (d) => (out += d));
  while (!/127\.0\.0\.1:(\d+)/.test(out)) await once(server.stdout, "data");
  base = `http://127.0.0.1:${out.match(/127\.0\.0\.1:(\d+)/)[1]}`;
});
after(() => server.kill());

const post = (path, body, headers = {}) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

test("lists the lessons that can be watched, live or as a video", async () => {
  const lessons = await (await fetch(`${base}/api/lessons`)).json();
  const media = Object.fromEntries(lessons.map((l) => [l.id, l.media]));
  assert.equal(media["cpu-scheduling"], "live");
  assert.equal(media["tlb-miss"], "video");
});

test("serves a lesson's data, its live page and its audio with byte ranges", async () => {
  const l = await (await fetch(`${base}/api/lessons/cpu-scheduling`)).json();
  assert.equal(l.media, "live");
  assert.ok(l.scenes.length && l.keywords.length && l.quiz.options.length);
  const page = await fetch(`${base}/lesson/cpu-scheduling/live.html`);
  assert.match(await page.text(), /<audio id="voice" src="voice\.wav"/);
  const audio = await fetch(`${base}/lesson/cpu-scheduling/voice.wav`, { headers: { range: "bytes=0-99" } });
  assert.equal(audio.status, 206);
  assert.equal((await audio.arrayBuffer()).byteLength, 100);
});

test("refuses a level it doesn't know, and notes that are too long, before any Gemini call", async () => {
  let r = await post("/api/make", { topic: "Photosynthesis", level: "phd" });
  assert.equal(r.status, 400);
  r = await post("/api/make", { topic: "Photosynthesis", level: "class11", notes: "x".repeat(30001) });
  assert.equal(r.status, 400);
});

test("serves a lesson's transcript and subtitles", async () => {
  const txt = await (await fetch(`${base}/lesson/cpu-scheduling/transcript.txt`)).text();
  assert.match(txt, /^CPU Scheduling/);
  const vtt = await (await fetch(`${base}/lesson/cpu-scheduling/captions.vtt`)).text();
  assert.match(vtt, /^WEBVTT\n\n1\n00:00:0\d\.\d{3} --> 00:00:\d\d\.\d{3}\n/);
});

test("refuses to start a lesson for another website", async () => {
  const r = await post("/api/make", { topic: "Round-Robin scheduling" }, { origin: "https://example.com" });
  assert.equal(r.status, 403);
});

test("says so when there is no Gemini key, instead of failing later", async () => {
  const r = await post("/api/make", { topic: "How a rainbow forms", level: "beginner", again: true });
  assert.equal(r.status, 500);
  assert.match((await r.json()).error, /GEMINI_API_KEY is not set/);
});

test("does not serve files outside the app, or bad lesson ids", async () => {
  for (const path of ["/..%2Fpackage.json", "/%2e%2e/package.json", "/../package.json"]) {
    const r = await fetch(base + path);
    assert.notEqual(r.status, 200, path);
    assert.doesNotMatch(await r.text(), /"dependencies"/, path);
  }
  assert.equal((await fetch(`${base}/api/lessons/..%2Ftlb-miss`)).status, 404);
  assert.equal((await fetch(`${base}/lesson/tlb-miss/live.html`)).status, 404);
});
