// Writes a new lesson from a topic, with Gemini:
//   node scripts/generate.mjs --topic "Round-robin CPU scheduling" [--id round-robin]
// 1. Gemini writes the script (lesson.json); the rules check it; mistakes go back to fix.
// 2. A second Gemini call reviews the facts as a strict examiner; errors go back to fix.
// 3. Gemini writes the storyboard; the storyboard checker reads it; mistakes go back to fix.
// Nothing Gemini writes is run as code. The result still needs a human read before it is published.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { askJson, MODEL } from "../src/gemini.mjs";
import { checkLesson, estimateSeconds } from "../src/lessoncheck.mjs";
import { check as checkBoard, linesOf } from "../src/storyboard.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const topic = arg("topic")?.trim();
if (!topic || topic.length > 200) throw new Error('Give a topic: node scripts/generate.mjs --topic "Round-robin CPU scheduling"');
const id = arg("id") ?? topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
if (!/^[a-z0-9-]+$/.test(id)) throw new Error("Bad lesson id");

const read = async (p) => JSON.parse(await readFile(path.join(ROOT, p), "utf8"));
const example = await read("lessons/tlb-miss/lesson.json");
for (const s of example.scenes) { delete s.start; delete s.end; }
delete example.pauses;
const exampleBoard = await read("lessons/tlb-miss/storyboard.json");
const format = await readFile(path.join(ROOT, "docs/storyboard.md"), "utf8");
const log = { topic, id, model: MODEL, started: new Date().toISOString(), steps: [] };
const show = (o) => JSON.stringify(o, null, 1);

async function step(name, request) {
  process.stdout.write(`${name}... `);
  const r = await askJson(request);
  console.log(`${r.seconds.toFixed(0)} s`);
  log.steps.push({ name, seconds: r.seconds, version: r.version, tokens: r.usage?.totalTokenCount });
  return r.data;
}

// Asks, checks, and sends problems back until the check passes or tries run out.
async function untilValid(name, first, validate, fix, tries) {
  let value = await step(name, first);
  for (let attempt = 1; ; attempt++) {
    const problems = validate(value);
    log.steps.at(-1).problems = problems;
    if (!problems.length) return value;
    console.log(`  ${problems.length} problem(s): ${problems.slice(0, 3).join(" | ")}${problems.length > 3 ? " ..." : ""}`);
    if (attempt >= tries) throw Object.assign(new Error(`${name}: still ${problems.length} problem(s) after ${tries} tries`), { value, problems });
    value = await step(`${name} (fix ${attempt})`, fix(value, problems));
  }
}

const WRITER = `You write short narrated 3D lessons that explain one idea to a university student, in very simple words.
Viewers are used to short videos and leave within seconds if nothing grabs them, so the lesson must hook them at once and keep moving.
Return one JSON object shaped exactly like the example lesson (but the example has no hook; yours must).

How the lesson must read:
- About 230-290 spoken words in 5-8 scenes.
- The FIRST scene has id "hook": 1-2 sentences, at most 24 words, about 5 seconds. Open with a surprising fact, a puzzle, or a relatable problem with stakes,
  for example "Your laptop runs a hundred programs on four cores. So how does nothing freeze?" Never open with "Today", "In this video", "Hi" or "Let's learn".
- The last scene has id "recap" and sums up the idea in 2-5 short sentences.
- Give the things that act or wait (processes, threads, packets, requests) short friendly names whose first letter matches their label, like "Ava" for process A,
  and a little personality ("Bo only needs a moment"). Use the names in the narration. Feelings must never bend the facts.
- Keep it lively: a question every so often, "Watch what happens next", "Uh-oh". Simple words still.
- Simple everyday words. Short sentences: never more than 21 words. Every sentence ends with . ? or !
- Each technical term is said out loud and explained the first time it is used. List 6-12 of them as keywords, each with a one-sentence meaning.
- Start with a concrete question or situation, then follow ONE small worked example all the way through, with real numbers or names.
- Write codes or addresses as separated characters, like "2 A 7 C". No symbols, arrows, formulas or markup in narration.
- Be exactly correct. Where you simplify, say so in "simplifications" (for example "Each process runs for exactly 4 ms").
- "source": name a standard textbook or official documentation where a student could check the facts. Name only works you are sure exist.
- The quiz checks understanding, not memory: one question, 3 options, exactly one with "correct": true, each with feedback that explains why.

What the animation can show (describe each scene's "visual" using only these):
rows of big lettered blocks at the front; floating strips of small numbered tiles; standing two-column tables; a stack of discs (storage);
single tiles that fly between them; highlighting, colouring and copying rows; big verdict words at the top; a step path at the top;
and a final summary diagram of 1-4 rows of steps. Choose an explanation that these pictures can actually show.`;

const REVIEWER = `You are a strict examiner checking a short lesson for university students before it is published.
Find real problems only: factual errors, wrong numbers in the worked example, steps in the wrong order, statements that are misleading
even with the listed simplifications, a wrong quiz answer, or a source that does not exist. Ignore style.
Return {"problems": [{"severity": "error" | "warning", "where": "...", "problem": "...", "fix": "..."}]}. Return an empty list if it is correct.`;

const lessonSchema = {
  type: "object",
  required: ["version", "title", "objective", "level", "prerequisites", "source", "simplifications", "keywords", "scenes", "quiz"],
  properties: {
    version: { type: "integer" }, title: { type: "string" }, objective: { type: "string" }, level: { type: "string" },
    prerequisites: { type: "array", items: { type: "string" } }, source: { type: "string" },
    simplifications: { type: "array", items: { type: "string" } },
    keywords: { type: "array", items: { type: "object", required: ["term", "meaning"], properties: { term: { type: "string" }, meaning: { type: "string" } } } },
    scenes: { type: "array", items: { type: "object", required: ["id", "title", "narration", "visual"],
      properties: { id: { type: "string" }, title: { type: "string" }, narration: { type: "string" }, visual: { type: "string" } } } },
    quiz: { type: "object", required: ["question", "options"], properties: { question: { type: "string" },
      options: { type: "array", items: { type: "object", required: ["text", "feedback"], properties: { text: { type: "string" }, correct: { type: "boolean" }, feedback: { type: "string" } } } } } },
  },
};
const reviewSchema = {
  type: "object", required: ["problems"],
  properties: { problems: { type: "array", items: { type: "object", required: ["severity", "where", "problem", "fix"],
    properties: { severity: { type: "string", enum: ["error", "warning"] }, where: { type: "string" }, problem: { type: "string" }, fix: { type: "string" } } } } },
};

const checkNew = (l) => checkLesson(l, { hook: true });
const fixLesson = (lesson, problems) => ({
  system: WRITER, schema: lessonSchema, temperature: 0.4,
  prompt: `Here is your lesson:\n${show(lesson)}\n\nFix these problems and return the whole corrected lesson. Change nothing else.\n- ${problems.join("\n- ")}`,
});

console.log(`Writing a lesson on "${topic}" with ${MODEL} (free tier)\n`);
// ---- 1. The script ----
let lesson = await untilValid("Writing the script",
  { system: WRITER, schema: lessonSchema, prompt: `Example of a finished lesson (a different topic; copy its shape and style, not its content):\n${show(example)}\n\nNow write a lesson on: ${topic}` },
  checkNew, fixLesson, 3);

// ---- 2. The fact check ----
const review = async () => (await step("Checking the facts", { system: REVIEWER, schema: reviewSchema, temperature: 0.2, prompt: show(lesson) })).problems ?? [];
let problems = await review();
const errorsOf = (list) => list.filter((p) => p.severity === "error").map((p) => `${p.where}: ${p.problem} Fix: ${p.fix}`);
if (errorsOf(problems).length) {
  console.log(`  The examiner found ${errorsOf(problems).length} error(s):\n  - ${errorsOf(problems).join("\n  - ")}`);
  lesson = await untilValid("Correcting the facts", fixLesson(lesson, errorsOf(problems)), checkNew, fixLesson, 2);
  problems = await review();
}
lesson.version = 1;
lesson.generated = {
  by: `${MODEL} (Google Gemini), from the topic "${topic}"`,
  date: new Date().toISOString().slice(0, 10),
  factCheck: problems.length ? problems : "no problems found by the AI examiner",
  humanReview: "not yet",
};
if (errorsOf(problems).length) console.log(`  Still flagged after correcting (kept in the lesson for a human to judge):\n  - ${errorsOf(problems).join("\n  - ")}`);

// ---- 3. The storyboard ----
const sentenceList = (l) => Object.entries(linesOf(l)).map(([scene, lines]) => lines.map((s, i) => `${scene}.${i}: ${s}`).join("\n")).join("\n");
const ARTIST = `You turn a lesson script into an animation storyboard, in the exact JSON format described below. Return only the storyboard JSON.
Use "style": "vivid". Every number and word on screen must match the narration exactly. Focus on what each sentence talks about.
Make the lesson's named actors characters (same colour all lesson), put waiting ones in a line and the resource they want on a spot.
The hook must grab attention in the first second: a headline, the characters already on screen, and Bit waving.
Change something on screen on every sentence. Show feelings with moods, and celebrate finished work with a burst.

${format}`;
const board = await untilValid("Writing the storyboard",
  { system: ARTIST, temperature: 0.5, prompt: `A finished example in the older classic style (a different lesson; it shows how beats follow sentences, but has no hook, characters or Bit). Its sentences:\n${sentenceList(example)}\n\nIts storyboard:\n${JSON.stringify(exampleBoard)}\n\n` +
    `Now write the storyboard for this lesson:\n${show(lesson)}\n\nIts sentences, which beats must refer to by "scene.number":\n${sentenceList(lesson)}` },
  (b) => [...(b?.style === "vivid" ? [] : ['style: set "style": "vivid"']), ...checkBoard(b, lesson)],
  (b, errs) => ({ system: ARTIST, temperature: 0.3, prompt: `The lesson:\n${show(lesson)}\n\nIts sentences:\n${sentenceList(lesson)}\n\nYour storyboard:\n${JSON.stringify(b)}\n\nThe checker rejected it. Fix every problem below and return the whole corrected storyboard:\n- ${errs.join("\n- ")}` }),
  4).catch(async (e) => {
    await mkdir(path.join(ROOT, "out", "drafts"), { recursive: true });
    await writeFile(path.join(ROOT, "out", "drafts", `${id}-storyboard.json`), show(e.value ?? {}));
    await writeFile(path.join(ROOT, "out", "drafts", `${id}-lesson.json`), show(lesson));
    throw e;
  });

// ---- Save ----
const dir = path.join(ROOT, "lessons", id);
await mkdir(dir, { recursive: true });
await writeFile(path.join(dir, "lesson.json"), show(lesson) + "\n");
await writeFile(path.join(dir, "storyboard.json"), show(board) + "\n");
log.finished = new Date().toISOString();
await writeFile(path.join(dir, "generation-log.json"), show(log) + "\n");
console.log(`\nSaved lessons/${id}: "${lesson.title}", ${lesson.scenes.length} scenes, about ${Math.round(estimateSeconds(lesson))} s.`);
console.log(`Next: node scripts/narrate.mjs --lesson ${id}, then node scripts/render.mjs --lesson ${id}`);
