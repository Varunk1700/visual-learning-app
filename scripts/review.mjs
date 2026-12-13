// A person's review of the shared topic library (library/catalogue.json). Run on this computer only.
//   node scripts/review.mjs list
//   node scripts/review.mjs add <lesson-id> --title "Photosynthesis" --subject biology --level class11
//                               [--syllabus "NCERT 2026-27"] [--unit "Ch 13 Photosynthesis"] [--aliases "light reaction; calvin cycle"]
//   node scripts/review.mjs show <lesson-id>
//   node scripts/review.mjs approve <lesson-id> --by <your name> [--notes "..."]
//   node scripts/review.mjs reject <lesson-id> --by <your name> --notes "why"
//   node scripts/review.mjs revise <lesson-id> --by <your name> --notes "what to fix"
// Watch the lesson before approving it. An approval covers the lesson's files as they are now: if they change,
// the lesson is no longer offered until it is approved again. Lessons made from a student's notes can't be added.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openLibrary, lessonHash } from "../src/library.mjs";
import { LEVELS } from "../src/levels.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const library = openLibrary(ROOT, process.env.KRWAL_LIBRARY || undefined);
const [command, lessonId] = process.argv.slice(2);
const opt = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? String(process.argv[i + 1] ?? "").trim() : undefined; };
const die = (message) => { console.error(message); process.exit(1); };
const readJson = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const ID = /^[a-z0-9-]{1,48}$/;

function entryFor(id) {
  if (!ID.test(id ?? "")) die("Give a lesson id (lowercase letters, digits and hyphens).");
  const db = library.load(), e = db.entries.find((x) => x.lessonId === id);
  if (!e) die(`${id} is not in the library. Add it first: node scripts/review.mjs add ${id} --title ... --subject ... --level ...`);
  return { db, e };
}
function decide(status) {
  const { db, e } = entryFor(lessonId);
  const by = opt("by"), notes = opt("notes") ?? "";
  if (!by) die("Say who reviewed it: --by <your name>");
  if (status !== "approved" && !notes) die("Say why, so it can be fixed: --notes \"...\"");
  const at = new Date().toISOString();
  e.review = { status, by, at, notes, lessonHash: lessonHash(ROOT, e.lessonId) };
  e.history = [...(e.history ?? []), { status, by, at, notes }];
  library.save(db);
  console.log(`${e.lessonId}: ${status}${status === "approved" ? " (now offered to every signed-in student)" : ""}.`);
}

switch (command) {
  case "list": {
    const entries = library.entries();
    if (!entries.length) console.log("The library is empty.");
    for (const e of entries) {
      const changed = e.review?.status === "approved" && !library.live(e);
      console.log(`${e.lessonId.padEnd(40)} ${String(e.level).padEnd(10)} ${(e.review?.status ?? "unreviewed").padEnd(15)}${changed ? " CHANGED since approval: not offered" : ""}  ${e.title}`);
    }
    break;
  }
  case "add": {
    if (!ID.test(lessonId ?? "")) die("Give a lesson id.");
    const dir = path.join(ROOT, "lessons", lessonId);
    const lesson = readJson(path.join(dir, "lesson.json"));
    if (!lesson || !readJson(path.join(dir, "timing.json"))) die(`lessons/${lessonId} has no finished lesson (lesson.json and timing.json).`);
    const request = readJson(path.join(dir, "generation-log.json"))?.request;
    // A lesson from a student's notes may carry their private material: it never becomes shared.
    if (request?.notes || lesson.beyondNotes) die(`${lessonId} was made from a student's notes, so it stays private and can't join the library.`);
    const title = opt("title") || lesson.title, subject = opt("subject"), level = opt("level") || request?.level;
    if (!subject) die("Say the subject: --subject physics (or chemistry, biology, maths, computer-science, ...)");
    if (!Object.hasOwn(LEVELS, level ?? "")) die(`--level is one of ${Object.keys(LEVELS).join(", ")}`);
    const db = library.load();
    if (db.entries.some((x) => x.lessonId === lessonId)) die(`${lessonId} is already in the library.`);
    const aliases = (opt("aliases") ?? "").split(";").map((s) => s.trim()).filter(Boolean);
    if (request?.topic && !aliases.includes(request.topic)) aliases.push(request.topic);
    const topicId = `${subject}-${level}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`.slice(0, 80);
    db.entries.push({ id: topicId, title, subject, level, syllabus: opt("syllabus") ?? null, unit: opt("unit") ?? null, aliases, lessonId,
      review: { status: "unreviewed" }, history: [{ status: "unreviewed", at: new Date().toISOString(), notes: "added" }] });
    library.save(db);
    console.log(`Added ${lessonId} as "${title}" (${level}). Watch it, then: node scripts/review.mjs approve ${lessonId} --by <your name>`);
    break;
  }
  case "show": {
    const { e } = entryFor(lessonId);
    const lesson = readJson(path.join(ROOT, "lessons", lessonId, "lesson.json"));
    console.log(JSON.stringify({ ...e, changedSinceApproval: e.review?.status === "approved" && !library.live(e) }, null, 1));
    console.log(`\nObjective: ${lesson?.objective}\nSource: ${lesson?.source}`);
    for (const p of lesson?.generated?.examiner?.problems ?? []) console.log(`  examiner ${p.severity} (${p.area}): ${p.problem}`);
    console.log(`\nWatch it before deciding: out/${lessonId}.mp4 (or in the web app, signed in as the account that made it).`);
    break;
  }
  case "approve": decide("approved"); break;
  case "reject": decide("rejected"); break;
  case "revise": decide("needs_revision"); break;
  default: die("Commands: list, add, show, approve, reject, revise. See the top of scripts/review.mjs.");
}
