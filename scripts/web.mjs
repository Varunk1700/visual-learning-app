// The local web app: type a topic, watch the lesson being made, then watch it.
//   npm run web              then open http://127.0.0.1:4321
//   npm run web -- --port 5000
// It listens on this computer only, so nobody else on the network can start a
// lesson and spend the free Gemini quota. The Gemini key stays in this process's
// environment and is never sent to the browser.
//
// Making a lesson runs the same scripts as the command line, one at a time:
//   generate.mjs (Gemini, at most 5 calls) -> narrate.mjs (Kokoro voice, on this computer)
// A finished pro lesson plays live (src/live.mjs): no video render is needed.
import http from "node:http";
import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { liveHtml } from "../src/live.mjs";
import { moduleFor } from "../src/procheck.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB = path.join(ROOT, "web");
const portArg = process.argv.indexOf("--port");
const PORT = portArg > 0 ? Number(process.argv[portArg + 1]) : 4321;
const ID = /^[a-z0-9-]{1,48}$/;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".wav": "audio/wav", ".m4a": "audio/mp4", ".mp4": "video/mp4", ".svg": "image/svg+xml" };

const exists = (p) => stat(p).then(() => true, () => false);
const readJson = async (p) => JSON.parse(await readFile(p, "utf8"));

/** How a lesson can be watched: "live" (pro, voiced), "video" (a finished MP4), or null. */
async function mediaOf(id) {
  const dir = path.join(ROOT, "lessons", id);
  if (!(await exists(path.join(dir, "timing.json")))) return null;
  const board = await readJson(path.join(dir, "storyboard.json")).catch(() => null);
  if (board?.style === "pro" && (await exists(path.join(ROOT, "audio", `${id}.wav`)))) return "live";
  return (await videoFile(id)) ? "video" : null;
}
async function videoFile(id) {
  for (const f of [path.join(ROOT, "out", `${id}-clean.mp4`), path.join(ROOT, "ios", "Lesson", "Resources", `${id}.mp4`)]) if (await exists(f)) return f;
  return null;
}

async function listLessons() {
  const out = [];
  for (const id of (await readdir(path.join(ROOT, "lessons"))).filter((d) => ID.test(d)).sort()) {
    const media = await mediaOf(id);
    if (!media) continue;
    const lesson = await readJson(path.join(ROOT, "lessons", id, "lesson.json"));
    const timing = await readJson(path.join(ROOT, "lessons", id, "timing.json"));
    const made = (await stat(path.join(ROOT, "lessons", id, "lesson.json"))).mtimeMs;
    out.push({ id, title: lesson.title, objective: lesson.objective, duration: timing.duration, media, made, generated: Boolean(lesson.generated) });
  }
  return out.sort((a, b) => b.made - a.made);
}

/** Everything the lesson page shows besides the picture: the same shape the iPhone app reads. */
async function lessonData(id) {
  const lesson = await readJson(path.join(ROOT, "lessons", id, "lesson.json"));
  const timing = await readJson(path.join(ROOT, "lessons", id, "timing.json"));
  const titles = Object.fromEntries(lesson.scenes.map((s) => [s.id, s.title]));
  return {
    id, media: await mediaOf(id), title: lesson.title, objective: lesson.objective, source: lesson.source, duration: timing.duration,
    simplifications: lesson.simplifications ?? [], keywords: lesson.keywords ?? [],
    scenes: timing.scenes.map((s) => ({ id: s.id, title: titles[s.id] ?? s.id, start: s.start, end: s.end, lines: s.lines })),
    quiz: lesson.quiz, generated: lesson.generated ?? null,
  };
}

// ---- Making a lesson: one job at a time, so the free quota is spent on one lesson only ----
let job = null;
const STEPS = ["Studying the topic", "Judging the openings", "Writing the script", "Checking the facts", "Applying the fixes", "Recording the voice"];

async function freeId(topic) {
  // Whole words only, at most 40 characters, never ending in a hyphen.
  let base = "";
  for (const word of topic.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)) {
    const next = base ? `${base}-${word}` : word;
    if (next.length > 40) break;
    base = next;
  }
  base ||= "lesson";
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (!(await exists(path.join(ROOT, "lessons", id)))) return id; // never overwrite a lesson
  }
}

function run(script, args, onLine) {
  return new Promise((resolve) => {
    // No shell: the topic is passed as one argument and cannot run as a command.
    const child = spawn(process.execPath, [path.join(ROOT, "scripts", script), ...args], { cwd: ROOT, env: process.env });
    job.child = child;
    let buffer = "";
    const take = (chunk) => {
      buffer += chunk.toString();
      const parts = buffer.split(/\r?\n/);
      buffer = parts.pop();
      for (const line of parts) onLine(line);
      // The generator prints a step's name before the step finishes, without a line break.
      const started = buffer.match(/^(\d)\. /);
      if (started) job.step = Number(started[1]) - 1;
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    child.on("close", (code) => { if (buffer) onLine(buffer); job.child = null; resolve(code); });
  });
}

async function makeLesson(topic) {
  const id = await freeId(topic);
  job = { id, topic, state: "running", step: 0, steps: STEPS, log: [], started: Date.now(), finished: null, error: null, child: null };
  const note = (line) => {
    const clean = line.replace(/\u001b\[[0-9;]*m/g, "").trimEnd();
    if (!clean) return;
    job.log.push(clean);
    if (job.log.length > 400) job.log.shift();
    const m = clean.match(/^(\d)\. /);
    if (m) job.step = Number(m[1]) - 1;
  };
  const generated = await run("generate.mjs", ["--topic", topic, "--id", id], note);
  if (job.state === "cancelled") return;
  if (generated !== 0) return fail(whyStopped(job.log) || "the generator stopped; see Details");
  job.step = 5;
  note("6. Recording the voice with Kokoro...");
  const voiced = await run("narrate.mjs", ["--lesson", id], note);
  if (job.state === "cancelled") return;
  if (voiced !== 0) return fail("the voice could not be recorded");
  job.state = "done";
  job.finished = Date.now();
}
/** The generator's own reason: its "Stopped:" line and the problems listed under it, or the last error. */
function whyStopped(log) {
  const at = log.findLastIndex((l) => l.startsWith("Stopped:"));
  if (at >= 0) return log.slice(at, at + 6).filter((l) => !l.startsWith("Drafts are in")).join("\n");
  return log.findLast((l) => /Error: /.test(l))?.replace(/^.*?Error: /, "") ?? null;
}
function fail(message) {
  job.state = "failed";
  job.error = message;
  job.finished = Date.now();
}
const jobView = () => job && { id: job.id, topic: job.topic, state: job.state, step: job.step, steps: job.steps, log: job.log.slice(-60),
  seconds: Math.round(((job.finished ?? Date.now()) - job.started) / 1000), error: job.error };

// ---- HTTP ----
const send = (res, code, body, type = "application/json") =>
  res.writeHead(code, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" })
    .end(type === "application/json" ? JSON.stringify(body) : body);

async function body(req) {
  let text = "";
  for await (const chunk of req) { text += chunk; if (text.length > 4096) throw new Error("too large"); }
  return JSON.parse(text || "{}");
}

async function serveFile(res, file, req) {
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return send(res, 404, { error: "not found" });
  const type = TYPES[path.extname(file)] ?? "application/octet-stream";
  // Audio and video need byte ranges, so the browser can seek.
  const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = range[1] ? Number(range[1]) : 0, end = range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
    if (start > end || start >= info.size) return res.writeHead(416, { "content-range": `bytes */${info.size}` }).end();
    res.writeHead(206, { "content-type": type, "content-range": `bytes ${start}-${end}/${info.size}`, "accept-ranges": "bytes", "content-length": end - start + 1 });
    return createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { "content-type": type, "content-length": info.size, "accept-ranges": "bytes" });
  createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);

    if (url.pathname === "/api/lessons" && req.method === "GET") return send(res, 200, await listLessons());
    if (parts[0] === "api" && parts[1] === "lessons" && ID.test(parts[2] ?? "") && req.method === "GET") {
      if (!(await mediaOf(parts[2]))) return send(res, 404, { error: "no such lesson" });
      return send(res, 200, await lessonData(parts[2]));
    }
    if (url.pathname === "/api/job" && req.method === "GET") return send(res, 200, jobView());
    if (url.pathname === "/api/make" && req.method === "POST") {
      // Only this page may start a lesson: a request from another site would carry its own Origin.
      const origin = req.headers.origin;
      if (origin && origin !== `http://${req.headers.host}`) return send(res, 403, { error: "not allowed" });
      if (job?.state === "running") return send(res, 409, { error: "A lesson is already being made. Wait for it, or cancel it." });
      const topic = String((await body(req)).topic ?? "").replace(/\s+/g, " ").trim();
      if (topic.length < 3 || topic.length > 200) return send(res, 400, { error: "Write a topic of 3 to 200 characters." });
      if (!moduleFor(topic)) return send(res, 400, { error: "That topic can't be animated yet. So far the app can teach CPU scheduling: First-Come First-Served, Round-Robin, time quantum, context switches." });
      if (!process.env.GEMINI_API_KEY) return send(res, 500, { error: "GEMINI_API_KEY is not set on this computer, so a script can't be written." });
      makeLesson(topic).catch((e) => fail(String(e.message ?? e)));
      return send(res, 202, jobView());
    }
    if (url.pathname === "/api/cancel" && req.method === "POST") {
      const origin = req.headers.origin;
      if (origin && origin !== `http://${req.headers.host}`) return send(res, 403, { error: "not allowed" });
      if (job?.state === "running") { job.state = "cancelled"; job.finished = Date.now(); job.child?.kill(); }
      return send(res, 200, jobView());
    }

    // The live page and its audio, or the video, for a lesson.
    if (parts[0] === "lesson" && ID.test(parts[1] ?? "")) {
      const id = parts[1], dir = path.join(ROOT, "lessons", id);
      if (parts.length === 2 || parts[2] === "live.html") {
        if ((await mediaOf(id)) !== "live") return send(res, 404, { error: "not a live lesson" });
        const html = await liveHtml({ lesson: await readJson(path.join(dir, "lesson.json")), timing: await readJson(path.join(dir, "timing.json")),
          board: await readJson(path.join(dir, "storyboard.json")), audio: "voice.wav" });
        return send(res, 200, html, TYPES[".html"]);
      }
      if (parts[2] === "voice.wav") return serveFile(res, path.join(ROOT, "audio", `${id}.wav`), req);
      if (parts[2] === "video.mp4") { const f = await videoFile(id); return f ? serveFile(res, f, req) : send(res, 404, { error: "no video" }); }
      return send(res, 404, { error: "not found" });
    }

    // The app itself.
    const file = path.join(WEB, url.pathname === "/" ? "index.html" : url.pathname);
    if (!file.startsWith(WEB + path.sep)) return send(res, 403, { error: "not allowed" });
    return serveFile(res, file, req);
  } catch (e) {
    send(res, 500, { error: String(e.message ?? e) });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Lessons: http://127.0.0.1:${server.address().port}`);
  console.log(process.env.GEMINI_API_KEY ? "Gemini key found: new lessons can be made." : "No GEMINI_API_KEY: you can watch lessons but not make new ones.");
});
