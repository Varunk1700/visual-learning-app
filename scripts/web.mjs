// The local web app: type a topic (and optionally paste notes), pick a level, watch
// the lesson being made, then watch it, and download the MP4 and transcript.
//   npm run web              then open http://127.0.0.1:4321
//   npm run web -- --port 5000
// It listens on this computer only, so nobody else on the network can start a
// lesson and spend the free Gemini quota. The Gemini key stays in this process's
// environment and is never sent to the browser.
//
// Making a lesson runs the command-line scripts, one lesson at a time:
//   make.mjs (Gemini, at most 5 calls) -> narrate.mjs (Kokoro voice, on this computer)
//   -> ready to watch live (src/live.mjs) -> render.mjs (MP4, in the background)
// The time of every step is saved in lessons/<id>/made.json.
import http from "node:http";
import { spawn } from "node:child_process";
import { appendFileSync, createReadStream, mkdirSync, readFileSync } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { liveHtml } from "../src/live.mjs";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { LEVELS } from "../src/levels.mjs";
import { openAccounts, cookie, AccountError, SESSION_DAYS } from "../src/accounts.mjs";
import { askJson, MODEL, JUDGE, pacificDay, fallbackFor } from "../src/gemini.mjs";
import { checkQuota, lessonNeeds, LIMIT_NOTE } from "../src/quota.mjs";
import { extractionVersion, readPdfText, savePdfText } from "../src/pdfcache.mjs";
import { openLibrary, normalise } from "../src/library.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB = path.join(ROOT, "web");
// Every Gemini request (here and in make.mjs) is recorded in out/usage, and every lesson job's end in
// out/usage/jobs.jsonl: counts, outcomes and kinds of failure only, never notes, PDFs or lesson text.
const USAGE = (process.env.GEMINI_USAGE ??= path.join(ROOT, "out", "usage"));
const hashed = (s) => createHash("sha256").update(String(s)).digest("hex").slice(0, 12);
const portArg = process.argv.indexOf("--port");
const PORT = portArg > 0 ? Number(process.argv[portArg + 1]) : 4321;
const ID = /^[a-z0-9-]{1,48}$/;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".vtt": "text/vtt; charset=utf-8", ".wav": "audio/wav", ".m4a": "audio/mp4", ".mp4": "video/mp4", ".svg": "image/svg+xml" };

// Lessons anyone may watch without an account: the demo on the welcome page.
const PUBLIC = new Set(["krwal-demo"]);
// KRWAL_DATA points the accounts at another folder (the tests use a temporary one).
const accounts = await openAccounts(process.env.KRWAL_DATA || path.join(ROOT, "data"));
const COOKIE = "krwal";
const me = (req) => accounts.who(cookie(req.headers.cookie, COOKIE));
// The shared library (src/library.mjs): lessons a person approved, offered to every signed-in student.
const library = openLibrary(ROOT, process.env.KRWAL_LIBRARY || undefined);
// The example topics on the New lesson page each open a lesson made once and kept (library/examples.json),
// so trying an example never spends a Gemini request. KRWAL_EXAMPLES points elsewhere (the tests use none).
const EXAMPLES = (() => {
  try { return JSON.parse(readFileSync(process.env.KRWAL_EXAMPLES || path.join(ROOT, "library", "examples.json"), "utf8")).filter((e) => ID.test(e?.lessonId ?? "") && e.topic); }
  catch { return []; }
})();
const isExample = (id) => EXAMPLES.some((e) => e.lessonId === id);
const exampleFor = (topic) => EXAMPLES.find((e) => normalise(e.topic) === normalise(topic));
const canWatch = (user, id) => PUBLIC.has(id) || Boolean(user && (accounts.owner(id) === user.id || library.isPublic(id) || isExample(id)));
// Only this page may change anything: a request from another site carries its own Origin.
const sameOrigin = (req) => !req.headers.origin || req.headers.origin === `http://${req.headers.host}`;
const sessionCookie = (token, days = SESSION_DAYS) => `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${days * 86400}`;

const exists = (p) => stat(p).then(() => true, () => false);
const readJson = async (p) => JSON.parse(await readFile(p, "utf8"));

/** How a lesson can be watched: "live" (pro, voiced), "video" (a finished MP4), or null. */
async function mediaOf(id) {
  const dir = path.join(ROOT, "lessons", id);
  if (!(await exists(path.join(dir, "timing.json")))) return null;
  const board = await readJson(path.join(dir, "storyboard.json")).catch(() => null);
  if (["pro", "scenes"].includes(board?.style) && (await exists(path.join(ROOT, "audio", `${id}.wav`)))) return "live";
  return (await videoFile(id)) ? "video" : null;
}
async function videoFile(id) {
  for (const f of [path.join(ROOT, "out", `${id}.mp4`), path.join(ROOT, "out", `${id}-clean.mp4`), path.join(ROOT, "ios", "Lesson", "Resources", `${id}.mp4`)]) if (await exists(f)) return f;
  return null;
}

async function listLessons(ids) {
  const out = [];
  for (const id of ids.filter((d) => ID.test(d)).sort()) {
    if (!(await exists(path.join(ROOT, "lessons", id, "lesson.json")))) continue;
    const media = await mediaOf(id);
    if (!media) continue;
    // One damaged lesson file hides that lesson, not the whole list.
    const lesson = await readJson(path.join(ROOT, "lessons", id, "lesson.json")).catch(() => null);
    const timing = await readJson(path.join(ROOT, "lessons", id, "timing.json")).catch(() => null);
    if (!lesson || !timing) continue;
    const made = (await stat(path.join(ROOT, "lessons", id, "lesson.json"))).mtimeMs;
    const times = await readJson(path.join(ROOT, "lessons", id, "made.json")).catch(() => null);
    out.push({ id, title: lesson.title, objective: lesson.objective, level: lesson.level, duration: timing.duration, media, made, generated: Boolean(lesson.generated),
      mp4: Boolean(await videoFile(id)), madeIn: times && { total: times.total, watchableAfter: times.watchableAfter } });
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
    quiz: lesson.quiz, generated: lesson.generated ?? null, level: lesson.level, beyondNotes: lesson.beyondNotes ?? null,
    mp4: Boolean(await videoFile(id)), made: await readJson(path.join(ROOT, "lessons", id, "made.json")).catch(() => null),
    // "approved" only while the files are the ones a person approved.
    review: library.isPublic(id) ? "approved" : (library.byLesson(id)?.review?.status ?? null),
  };
}

// ---- Making a lesson: one job at a time, so the free quota is spent on one lesson only ----
let job = null;
// What the student sees, in order. The generator prints "1. ", "2. "... as it starts each of its steps.
const STEPS = ["Writing the explanation and planning the scenes", "Checking accuracy, level and pictures", "Fixing what the checks found",
  "Recording the narration", "Rendering the MP4"];
const GEN_STEP = { 1: 0, 2: 1, 3: 2, 4: 2 };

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

const notesKey = (notes) => (notes ? createHash("sha256").update(notes).digest("hex").slice(0, 16) : null);
/** A finished lesson made earlier from the same topic, level and notes, if there is one. */
async function sameLesson(topic, level, notes, ids) {
  for (const id of ids.filter((d) => ID.test(d))) {
    const r = (await readJson(path.join(ROOT, "lessons", id, "generation-log.json")).catch(() => null))?.request;
    if (r && r.topic?.toLowerCase() === topic.toLowerCase() && r.level === level && (r.notes?.sha256 ?? null) === notesKey(notes) && (await mediaOf(id))) return id;
  }
  return null;
}

function run(script, args, onLine, env = {}) {
  return new Promise((resolve) => {
    // No shell: the topic is passed as one argument and cannot run as a command.
    const child = spawn(process.execPath, [path.join(ROOT, "scripts", script), ...args], { cwd: ROOT, env: { ...process.env, ...env } });
    job.child = child;
    let buffer = "";
    const take = (chunk) => {
      buffer += chunk.toString();
      const parts = buffer.split(/\r?\n/);
      buffer = parts.pop();
      for (const line of parts) onLine(line);
      // The generator prints a step's name before the step finishes, without a line break.
      const started = buffer.match(/^(\d)\. /);
      if (started && script === "make.mjs") enter(GEN_STEP[started[1]] ?? job.step);
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    child.on("close", (code) => { if (buffer) onLine(buffer); job.child = null; resolve(code); });
  });
}
/** Moves the job to a step, recording how long each step took. */
function enter(step) {
  if (step === job.step && job.stages.length) return;
  const now = Date.now();
  if (job.stages.length) job.stages.at(-1).seconds = (now - job.stages.at(-1).at) / 1000;
  job.step = step;
  job.stages.push({ name: STEPS[step], at: now, seconds: null });
}

async function makeLesson(id, topic, level, notes, owner, maxCalls = 5) {
  job = { id, topic, level, owner, state: "running", step: 0, steps: STEPS, stages: [], log: [], started: Date.now(), watchable: null, finished: null, error: null, child: null };
  enter(0);
  const note = (line) => {
    const clean = line.replace(/\u001b\[[0-9;]*m/g, "").trimEnd();
    if (!clean) return;
    job.log.push(clean);
    if (job.log.length > 400) job.log.shift();
  };
  const args = ["--topic", topic, "--level", level, "--id", id, "--max-calls", String(maxCalls)];
  if (notes) {
    // The notes go to the generator in a file: they can be long, and are never put on a command line.
    const file = path.join(ROOT, "out", "notes", `${id}.txt`);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, notes);
    args.push("--notes", file);
  }
  // The account keeps answers made from this student's notes out of everyone else's reach (make.mjs, SCOPE).
  const generated = await run("make.mjs", args, note, { KRWAL_ACCOUNT: owner });
  if (job.state === "cancelled") return;
  if (generated !== 0) return fail(friendly(whyStopped(job.log)) || "the generator stopped; see Details");
  enter(3);
  const voiced = await run("narrate.mjs", ["--lesson", id], note);
  if (job.state === "cancelled") return;
  if (voiced !== 0) return fail("the narration could not be recorded");
  job.watchable = Date.now(); // the lesson plays live from here; the MP4 follows
  enter(4);
  const rendered = await run("render.mjs", ["--lesson", id], note);
  if (job.state === "cancelled") return;
  enter(4);
  job.stages.at(-1).seconds = (Date.now() - job.stages.at(-1).at) / 1000;
  job.state = "done";
  job.finished = Date.now();
  if (rendered !== 0) job.error = "The MP4 could not be rendered; the lesson still plays here.";
  const made = { total: (job.finished - job.started) / 1000, watchableAfter: (job.watchable - job.started) / 1000,
    stages: job.stages.map(({ name, seconds }) => ({ name, seconds: Math.round(seconds * 10) / 10 })), date: new Date().toISOString() };
  await writeFile(path.join(ROOT, "lessons", id, "made.json"), JSON.stringify(made, null, 1) + "\n").catch(() => {});
  logJob();
}
/** Gemini's free-quota messages, in words for a student. */
function friendly(message) {
  const m = String(message ?? "");
  // The quota check's and the unknown-outcome messages are already written for the student
  // (and "Generate" must not be read as "rate" below).
  if (/^(Google reported that|KRWAL's own count)/.test(m) || /did not send it again on its own/.test(m)) return m;
  const hours = m.match(/resets about (\d+) h/)?.[1];
  if (/free requests for today|out of free quota|quota/i.test(m))
    return `Today's free Gemini limit is used up${hours ? `; it resets in about ${hours} hours (midnight Pacific time)` : ""}.`
      + `${/stay independent/.test(m) ? " KRWAL does not switch to another model, so the lesson is still checked by a different model than the one that wrote it." : ""}`
      + " Your notes are kept on this page, so try again then. " + LIMIT_NOTE;
  if (/429|rate|too many requests/i.test(m)) return "Gemini is busy right now. Wait a minute, then try again.";
  return m;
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
  logJob();
}
/** One line per finished, failed or cancelled job. The kind of failure comes from make.mjs's own log. */
function logJob() {
  let failure = null;
  if (job.state === "failed") {
    // make.mjs's log, if this job wrote it (a log left by an earlier run of the same id is not this job's).
    try {
      const l = JSON.parse(readFileSync(path.join(ROOT, "out", "drafts", `${job.id}-log.json`), "utf8"));
      if (Date.parse(l.started) >= job.started - 5000) failure = l.error?.category ?? null;
    } catch {}
    failure ??= `failed while: ${STEPS[job.step] ?? "starting"}`;
  }
  try {
    mkdirSync(USAGE, { recursive: true });
    appendFileSync(path.join(USAGE, "jobs.jsonl"), JSON.stringify({ at: new Date().toISOString(), day: pacificDay(), id: job.id, account: hashed(job.owner),
      state: job.state, failure, mp4: job.state === "done" ? !job.error : undefined, seconds: Math.round(((job.finished ?? Date.now()) - job.started) / 100) / 10,
      stages: job.stages.map((s) => ({ name: s.name, seconds: s.seconds == null ? null : Math.round(s.seconds * 10) / 10 })) }) + "\n");
  } catch {}
}
const jobView = () => job && { id: job.id, topic: job.topic, level: job.level, state: job.state, step: job.step, steps: job.steps, log: job.log.slice(-60),
  seconds: Math.round(((job.finished ?? Date.now()) - job.started) / 1000), watchable: Boolean(job.watchable),
  stages: job.stages.map((s) => ({ name: s.name, seconds: Math.round((s.seconds ?? (Date.now() - s.at) / 1000)) })), error: job.error };

/** The transcript as plain text, and as WebVTT subtitles any video player can show. */
function transcript(lesson, timing) {
  const titles = Object.fromEntries(lesson.scenes.map((s) => [s.id, s.title]));
  return `${lesson.title}\n\n` + timing.scenes.map((s) => `${titles[s.id] ?? s.id}\n${s.lines.map((l) => l.text).join(" ")}`).join("\n\n") + `\n\nSource: ${lesson.source}\n`;
}
function vtt(timing) {
  const ts = (x) => { const ms = Math.round(x * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`; };
  const lines = timing.scenes.flatMap((s) => s.lines);
  return "WEBVTT\n\n" + lines.map((l, i) => `${i + 1}\n${ts(l.start)} --> ${ts(Math.max(l.end, Math.min(lines[i + 1]?.start ?? l.end + 0.8, l.end + 0.6)))}\n${l.text}\n`).join("\n");
}

// ---- HTTP ----
const send = (res, code, body, type = "application/json") =>
  res.writeHead(code, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" })
    .end(type === "application/json" ? JSON.stringify(body) : body);

/** The raw bytes of a request, up to `max`. */
async function bytes(req, max) {
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw new Error("too large"); chunks.push(c); }
  return Buffer.concat(chunks);
}

// A PDF of the student's notes becomes text with one Gemini call, shown to the student before the lesson is made.
const PDF_SYSTEM = `You copy study material out of a PDF for a student's lesson. Return {"title": the topic in 3 to 8 words, "text": the material}.
Copy the text faithfully in reading order, keeping its layout as plain lines: each heading, formula, list item and table row on its own line,
with a blank line between sections. Keep headings, definitions, explanations, formulas (as plain text or Unicode, e.g. v = u + at, x², ∫), worked examples and
table contents. Describe a diagram in one sentence only when it carries information. Leave out page numbers, headers, footers and decoration. Do not add
facts, explanations or comments of your own. Write at most 28000 characters; if the PDF is longer, keep the start and the main topic.`;
const PDF_PROMPT = "Copy out the study material in this PDF.";
const PDF_SCHEMA = { type: "object", properties: { title: { type: "string" }, text: { type: "string" } }, required: ["title", "text"] };
// Text read from a PDF is kept per account and per PDF content (src/pdfcache.mjs), so uploading it again is free.
const PDF_CACHE = process.env.KRWAL_PDF_CACHE || path.join(ROOT, "out", "cache", "pdf");
const PDF_VERSION = extractionVersion({ system: PDF_SYSTEM, prompt: PDF_PROMPT, schema: PDF_SCHEMA, model: MODEL });
async function pdfToText(pdf, account) {
  const key = { account, pdf, version: PDF_VERSION };
  const saved = await readPdfText(PDF_CACHE, key);
  if (saved) return { ...saved, seconds: 0, cached: true };
  // No other model stands in when this one is out of quota, and no shared answer cache: the PDF is private.
  const r = await askJson({ system: PDF_SYSTEM, prompt: PDF_PROMPT, temperature: 0.1, thinking: "low", cache: false,
    meta: { role: "pdf", stage: "pdf", pdfBytes: pdf.length, pdfSha256: createHash("sha256").update(pdf).digest("hex").slice(0, 16) },
    file: { mimeType: "application/pdf", data: pdf }, schema: PDF_SCHEMA });
  const out = { title: String(r.data.title ?? "").slice(0, 120), text: String(r.data.text ?? "").slice(0, 30000) };
  await savePdfText(PDF_CACHE, key, out).catch((e) => console.log(`  (could not keep the PDF's text: ${e.code ?? e.message})`));
  return { ...out, seconds: r.seconds, cached: false };
}

/** An error that is the request's fault: answered with its status and message. */
const bad = (status, message) => Object.assign(new Error(message), { status });
/** A request's JSON body. Bytes are joined before decoding, so a character split between chunks stays whole. */
async function body(req) {
  const raw = await bytes(req, 200_000).catch(() => { throw bad(413, "That request is too large."); });
  try { return JSON.parse(raw.toString("utf8") || "{}") ?? {}; } catch { throw bad(400, "That request is not valid JSON."); }
}

async function serveFile(res, file, req) {
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return send(res, 404, { error: "not found" });
  const type = TYPES[path.extname(file)] ?? "application/octet-stream";
  // Audio and video need byte ranges, so the browser can seek.
  const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    // "bytes=-500" asks for the last 500 bytes.
    const suffix = !range[1] && range[2];
    const start = suffix ? Math.max(0, info.size - Number(range[2])) : range[1] ? Number(range[1]) : 0;
    const end = suffix || !range[2] ? info.size - 1 : Math.min(Number(range[2]), info.size - 1);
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
    let parts;
    try { parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent); } catch { return send(res, 400, { error: "bad address" }); }

    const user = me(req);
    if (req.method === "POST" && !sameOrigin(req)) return send(res, 403, { error: "not allowed" });

    // ---- Accounts ----
    if (url.pathname === "/api/me" && req.method === "GET") return send(res, 200, { user });
    if ((url.pathname === "/api/signup" || url.pathname === "/api/signin") && req.method === "POST") {
      const b = await body(req);
      try {
        const r = url.pathname === "/api/signup" ? await accounts.signUp(b.email, b.password) : await accounts.signIn(b.email, b.password, req.socket.remoteAddress);
        res.setHeader("set-cookie", sessionCookie(r.token));
        return send(res, 200, { user: r.user });
      } catch (e) {
        if (e instanceof AccountError) return send(res, url.pathname === "/api/signup" ? 400 : 401, { error: e.message, field: e.field });
        throw e;
      }
    }
    if (url.pathname === "/api/signout" && req.method === "POST") {
      await accounts.signOut(cookie(req.headers.cookie, COOKIE));
      res.setHeader("set-cookie", sessionCookie("", 0));
      return send(res, 200, { user: null });
    }
    const signedIn = () => (user ? true : (send(res, 401, { error: "Sign in first." }), false));

    if (url.pathname === "/api/examples" && req.method === "GET") {
      const ready = [];
      for (const e of EXAMPLES) {
        if (!(await mediaOf(e.lessonId))) continue;
        const l = await readJson(path.join(ROOT, "lessons", e.lessonId, "lesson.json")).catch(() => null);
        if (l) ready.push({ topic: e.topic, lessonId: e.lessonId, title: l.title, level: l.level });
      }
      return send(res, 200, ready);
    }
    if (url.pathname === "/api/lessons" && req.method === "GET") return signedIn() && send(res, 200, await listLessons(accounts.lessonsOf(user.id)));
    if (parts[0] === "api" && parts[1] === "lessons" && ID.test(parts[2] ?? "") && req.method === "GET") {
      if (!canWatch(user, parts[2]) || !(await mediaOf(parts[2]))) return send(res, 404, { error: "no such lesson" });
      return send(res, 200, await lessonData(parts[2]));
    }
    // One lesson is made at a time on this computer; each student sees only their own.
    if (url.pathname === "/api/job" && req.method === "GET") {
      if (!signedIn()) return;
      if (job && job.owner === user.id) return send(res, 200, jobView());
      return send(res, 200, job?.state === "running" ? { state: "busy" } : null);
    }
    if (url.pathname === "/api/notes/pdf" && req.method === "POST") {
      if (!signedIn()) return;
      if (!process.env.GEMINI_API_KEY) return send(res, 500, { error: "GEMINI_API_KEY is not set on this computer, so a PDF can't be read." });
      const pdf = await bytes(req, 10 * 1024 * 1024).catch(() => null);
      if (!pdf) return send(res, 413, { error: "That PDF is over 10 MB. Upload the chapter this lesson is about." });
      if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") return send(res, 400, { error: "That file is not a PDF." });
      // Read before: a PDF this account already uploaded costs no request, so it skips the quota check.
      const saved = await readPdfText(PDF_CACHE, { account: user.id, pdf, version: PDF_VERSION });
      if (saved) return send(res, 200, { ...saved, seconds: 0, cached: true });
      const quota = checkQuota({ [MODEL]: 1 });
      if (!quota.ok) return send(res, 429, { error: quota.problems.join(" ") });
      try { return send(res, 200, await pdfToText(pdf, user.id)); }
      catch (e) { const why = friendly(e.message ?? e); return send(res, 502, { error: why.startsWith("Today's") || why.startsWith("Gemini is busy") ? why : `The PDF could not be read: ${why.slice(0, 400)}` }); }
    }
    if (url.pathname === "/api/make" && req.method === "POST") {
      if (!signedIn()) return;
      if (job?.state === "running") return send(res, 409, { error: job.owner === user.id ? "Your lesson is still being made. Wait for it, or cancel it." : "Another lesson is being made on this computer. Try again in a few minutes." });
      const b = await body(req);
      const topic = String(b.topic ?? "").replace(/\s+/g, " ").trim(), level = String(b.level ?? "university");
      const notes = String(b.notes ?? "").replace(/\r/g, "").trim();
      if (topic.length < 3 || topic.length > 200) return send(res, 400, { error: "Write a topic of 3 to 200 characters." });
      if (!Object.hasOwn(LEVELS, level)) return send(res, 400, { error: "Choose a level." });
      if (notes.length > 30000) return send(res, 400, { error: "Notes can be up to 30,000 characters; paste the part this lesson is about." });
      if (!b.again) {
        const id = await sameLesson(topic, level, notes, accounts.lessonsOf(user.id));
        if (id) return send(res, 200, { existing: id });
        // An example topic typed in by hand opens its kept lesson too; "make a new one" still makes one.
        const ex = !notes && exampleFor(topic);
        if (ex && (await mediaOf(ex.lessonId))) {
          const l = await readJson(path.join(ROOT, "lessons", ex.lessonId, "lesson.json"));
          return send(res, 200, { example: { lessonId: ex.lessonId, title: l.title, level: l.level } });
        }
        // A reviewed library lesson on this topic costs no request; the student chooses whether to watch it.
        // Not for lessons from notes: those follow the student's own material.
        if (!notes) {
          const found = library.find(topic, level), brief = (e) => e && { lessonId: e.lessonId, title: e.title, level: e.level };
          const offer = [found.exact, ...found.suggestions].filter(Boolean);
          const playable = [];
          for (const e of offer) if (await mediaOf(e.lessonId)) playable.push(e);
          if (playable.length) return send(res, 200, { library: { exact: brief(playable.includes(found.exact) ? found.exact : null),
            suggestions: playable.filter((e) => e !== found.exact).map(brief) } });
        }
      }
      if (!process.env.GEMINI_API_KEY) return send(res, 500, { error: "GEMINI_API_KEY is not set on this computer, so a script can't be written." });
      // Don't start a lesson that would stop halfway for want of quota (KRWAL's own count; Google's answer stays the truth).
      // A topic lesson isn't held back by a Gemini model that has a stand-in on Cloudflare; a lesson from notes is.
      const needs = lessonNeeds(MODEL, JUDGE, b.fromPdf ? 4 : 5);
      if (!notes) for (const [m, role] of [[MODEL, "writer"], [JUDGE, "examiner"]]) if (fallbackFor(role, m)) delete needs[m];
      const quota = checkQuota(needs);
      if (!quota.ok) return send(res, 429, { error: quota.problems.join(" ") });
      // The job exists before this request is answered, so the reply already describes it.
      const id = await freeId(topic);
      // Another request may have started a lesson while this one waited: check again, then start with no wait in between.
      if (job?.state === "running") return send(res, 409, { error: job.owner === user.id ? "Your lesson is still being made. Wait for it, or cancel it." : "Another lesson is being made on this computer. Try again in a few minutes." });
      makeLesson(id, topic, level, notes, user.id, b.fromPdf ? 4 : 5).catch((e) => fail(String(e.message ?? e)));
      await accounts.setOwner(id, user.id);
      return send(res, 202, jobView());
    }
    if (url.pathname === "/api/cancel" && req.method === "POST") {
      if (!signedIn()) return;
      if (job?.owner !== user.id) return send(res, 200, null);
      if (job?.state === "running") { job.state = "cancelled"; job.finished = Date.now(); job.child?.kill(); logJob(); }
      return send(res, 200, jobView());
    }

    // The live page and its audio, or the video, for a lesson.
    if (parts[0] === "lesson" && ID.test(parts[1] ?? "")) {
      const id = parts[1], dir = path.join(ROOT, "lessons", id);
      if (!canWatch(user, id)) return send(res, 404, { error: "not found" });
      if (parts.length === 2 || parts[2] === "live.html") {
        if ((await mediaOf(id)) !== "live") return send(res, 404, { error: "not a live lesson" });
        const html = await liveHtml({ lesson: await readJson(path.join(dir, "lesson.json")), timing: await readJson(path.join(dir, "timing.json")),
          board: await readJson(path.join(dir, "storyboard.json")), audio: "voice.wav" });
        return send(res, 200, html, TYPES[".html"]);
      }
      if (parts[2] === "voice.wav") return serveFile(res, path.join(ROOT, "audio", `${id}.wav`), req);
      if (parts[2] === "video.mp4") {
        const f = await videoFile(id);
        if (!f) return send(res, 404, { error: "no video" });
        if (url.searchParams.has("download")) res.setHeader("content-disposition", `attachment; filename="${id}.mp4"`);
        return serveFile(res, f, req);
      }
      if (parts[2] === "transcript.txt" || parts[2] === "captions.vtt") {
        const lesson = await readJson(path.join(dir, "lesson.json")).catch(() => null), timing = await readJson(path.join(dir, "timing.json")).catch(() => null);
        if (!lesson || !timing) return send(res, 404, { error: "not found" });
        res.setHeader("content-disposition", `${url.searchParams.has("download") ? "attachment" : "inline"}; filename="${id}.${parts[2].split(".")[1]}"`);
        return parts[2] === "captions.vtt" ? send(res, 200, vtt(timing), "text/vtt; charset=utf-8") : send(res, 200, transcript(lesson, timing), "text/plain; charset=utf-8");
      }
      return send(res, 404, { error: "not found" });
    }

    // The app itself.
    const file = path.join(WEB, url.pathname === "/" ? "index.html" : url.pathname);
    if (!file.startsWith(WEB + path.sep)) return send(res, 403, { error: "not allowed" });
    return serveFile(res, file, req);
  } catch (e) {
    send(res, e.status ?? 500, { error: String(e.message ?? e) });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Lessons: http://127.0.0.1:${server.address().port}`);
  console.log(process.env.GEMINI_API_KEY ? "Gemini key found: new lessons can be made." : "No GEMINI_API_KEY: you can watch lessons but not make new ones.");
});
