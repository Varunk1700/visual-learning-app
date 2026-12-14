// Writes a lesson on any subject, at the student's level, with Gemini (free tier):
//   node scripts/make.mjs --topic "How gears work in a motorcycle" --level university [--notes notes.txt] [--id my-id]
// Levels: beginner, class11, class12, university, advanced. With --notes (a text file of the
// student's own material), the lesson follows that material and lists what it adds beyond it.
//
//  1. Writer  writes the script and the storyboard (scene kinds from src/scenecheck.mjs) together.
//     Local rules check both (sentence length, keywords said aloud, every sentence moving the
//     picture, the worked example's arithmetic). Free.
//  2. Judge   (a different model) examines facts, terms, maths, structure, omissions, level fit,
//     whether the picture shows what the words say, and faithfulness to the notes.
//  3. Writer  fixes what the rules and the examiner found (skipped when nothing was found).
//  4. Writer  one more fix, only if the rules still fail. The run stops rather than go past 5 calls.
// Nothing Gemini writes is run as code: the storyboard is data, drawn by src/scenes.mjs.
// Answers are saved in out/cache, so rerunning the same requests is free.
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { askJson, MODEL, JUDGE, tokens, providerOf, fallbackFor } from "../src/gemini.mjs";
import { checkQuota, lessonNeeds } from "../src/quota.mjs";
import { repairCues } from "../src/cuerepair.mjs";
import { checkLesson, estimateSeconds, CLICHES } from "../src/lessoncheck.mjs";
import { check as checkBoard } from "../src/storyboard.mjs";
import { KINDS_GUIDE, REAL_KINDS, BOX_KINDS } from "../src/scenecheck.mjs";
import { LEVELS } from "../src/levels.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.GEMINI_CACHE ??= path.join(ROOT, "out", "cache", "gemini");
// Every request to Gemini is recorded in out/usage (src/gemini.mjs): counts and outcomes only, never content.
process.env.GEMINI_USAGE ??= path.join(ROOT, "out", "usage");
const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };


const topic = arg("topic")?.replace(/\s+/g, " ").trim();
if (!topic || topic.length < 3 || topic.length > 200) throw new Error('Give a topic: node scripts/make.mjs --topic "How gears work in a motorcycle" --level university');
const levelKey = arg("level") ?? "university";
if (!LEVELS[levelKey]) throw new Error(`--level is one of ${Object.keys(LEVELS).join(", ")}`);
const [levelName, levelHow] = LEVELS[levelKey];
const notesFile = arg("notes");
const notes = notesFile ? (await readFile(notesFile, "utf8")).replace(/\r/g, "").trim().slice(0, 30000) : "";
const id = arg("id") ?? topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
if (!/^[a-z0-9-]{1,48}$/.test(id)) throw new Error("Bad lesson id");
// At most 5 calls; fewer when the web app already spent one reading a PDF of the notes (--max-calls 4).
const MAX_CALLS = Math.min(5, Math.max(2, Number(arg("max-calls")) || 5));
// Saved answers are kept apart by who may reuse them (src/gemini.mjs, cacheFile): a topic-only lesson is the
// same for everyone; one made from a student's notes is reused only for that student's account (the web app
// passes it in KRWAL_ACCOUNT). PROMPTS names this version of the prompts: change it to stop reusing answers.
const PROMPTS = "2026-12-13";
const ACCOUNT = process.env.KRWAL_ACCOUNT || "";
const SCOPE = notes ? (ACCOUNT ? `account:${ACCOUNT}` : "local") : "shared";

const craft = await readFile(path.join(ROOT, "docs/craft.md"), "utf8");
const log = {
  request: { topic, level: levelKey, notes: notes ? { characters: notes.length, sha256: createHash("sha256").update(notes).digest("hex").slice(0, 16) } : null, cache: SCOPE.split(":")[0], prompts: PROMPTS },
  id, style: "scenes", model: MODEL, judge: JUDGE, maxCalls: MAX_CALLS, started: new Date().toISOString(), calls: 0, attempts: 0, outcome: "running", steps: [],
};
const show = (x) => JSON.stringify(x, null, 1);
const drafts = {};
let warm = null; // the draft's voice, recorded in the background
// A run that ends on an error still leaves its log: which step failed, the kind of failure, and every request
// sent (calls counts answers used; attempts counts requests sent, failed ones included).
process.on("uncaughtException", (e) => {
  Object.assign(log, { outcome: "failed", finished: new Date().toISOString(), error: { category: e.category ?? "local", ...(e.unknownOutcome && { outcomeUnknown: true }), message: String(e.message ?? e).slice(0, 300) } });
  try {
    mkdirSync(path.join(ROOT, "out", "drafts"), { recursive: true });
    for (const [k, v] of Object.entries({ ...drafts, log })) writeFileSync(path.join(ROOT, "out", "drafts", `${id}-${k}.json`), show(v));
  } catch {}
  warm?.kill();
  const role = log.steps.at(-1)?.role;
  const independent = e.category === "quota-daily" && role
    ? (notes ? " Lessons from your own notes stay with Gemini and are never sent to another service." : fallbackFor(role, MODEL) ? "" : " Set up Cloudflare (see .env.example) and its free models take over when Gemini runs out.")
      + " Run it again after the reset: the steps that already worked are saved." : "";
  console.error(`Error: ${e.message ?? e}${independent}`); // web.mjs shows the student this line
  console.log(`Drafts and the log are in out/drafts/${id}-*.json (${log.calls} call(s) used, ${log.attempts} request(s) sent).`);
  process.exit(1);
});

async function step(name, role, request) {
  process.stdout.write(`${name}... `);
  if (log.calls >= MAX_CALLS) throw new Error(`${name}: the budget of ${MAX_CALLS} Gemini calls is spent`);
  const model = request.model ?? MODEL, meta = { role, stage: name.slice(0, 1), lesson: id };
  // Only topic lessons may move to Cloudflare when Gemini is out for the day; a student's notes stay with Gemini.
  const fallback = SCOPE === "shared" ? fallbackFor(role, model) : null;
  let r;
  try {
    r = await askJson({ ...request, model, fallback, meta, cache: { scope: SCOPE, version: PROMPTS } });
  } catch (e) {
    log.attempts += e.attempts ?? 0;
    log.steps.push({ name, role, model, failed: e.category ?? "local", attempts: e.attempts ?? 0, ...(e.unknownOutcome && { outcomeUnknown: true }) });
    throw e;
  }
  log.attempts += r.attempts;
  if (!r.cached) log.calls++;
  console.log(r.cached ? "saved answer" : `${r.seconds.toFixed(0)} s (call ${log.calls}/${MAX_CALLS})`);
  const t = tokens(r.usage) ?? {};
  log.steps.push({ name, role, model: r.model ?? model, ...(r.model && r.model !== model && { insteadOf: model }), version: r.version, seconds: r.seconds, cached: !!r.cached, attempts: r.attempts,
    tokens: t.total, inputTokens: t.input, outputTokens: t.output, thinkingTokens: t.thinking, thinking: request.thinking ?? "default" });
  return r.data;
}
async function stop(message, problems = []) {
  Object.assign(log, { outcome: "stopped", finished: new Date().toISOString(), error: { category: "rules", message } });
  await mkdir(path.join(ROOT, "out", "drafts"), { recursive: true });
  for (const [k, v] of Object.entries({ ...drafts, log })) await writeFile(path.join(ROOT, "out", "drafts", `${id}-${k}.json`), show(v));
  console.log(`\nStopped: ${message}${problems.length ? `\n  - ${problems.slice(0, 6).join("\n  - ")}` : ""}\nDrafts are in out/drafts/${id}-*.json (${log.calls} call(s) used).`);
  warm?.kill();
  process.exit(1);
}

// ---- What the writer is told ----
const wordsOf = (l) => (l?.scenes ?? []).reduce((n, s) => n + String(s?.narration ?? "").split(/\s+/).filter(Boolean).length, 0);
const RULES = `The lesson JSON: {"title" up to 60 chars, "objective" one sentence up to 160, "level": "${levelName}", "source": a real, checkable reference
(a standard textbook with chapter${notes ? ', and "the student\'s notes" first' : ""}) up to 200 chars, "simplifications": up to 6 short sentences (each up to 140 chars)
saying what the lesson leaves out or simplifies, "keywords": [{"term","meaning"}], "scenes": [{"id","title" up to 30 chars,"narration","visual": what the
picture shows, up to 300 chars}], "quiz": {"question","options": [{"text" up to 130 chars,"correct": true on exactly one,"feedback" up to 160 chars, why}] 3 options}${notes ? `,
"beyondNotes": up to 6 short sentences, each something the lesson says that is NOT in the student's notes (empty if nothing)` : ""}}.
Rules for the script:
- 6 to 8 scenes. The first has id "hook" (1-3 sentences, at most 40 words: a specific, surprising situation, question or contradiction about THIS topic,
  never a greeting or "Today"; avoid: ${CLICHES.slice(0, 12).join(", ")}). The second has id "basics": start from the bare basics, as if the student has never met this topic: say what the thing is and what it is for in everyday words, before any term or formula.
  The last has id "recap": the takeaway, not a list of definitions. Other ids: short, lowercase, letters, digits or _.
- 260 to 340 spoken words in all (2 to 2.5 minutes). 2 to 5 sentences per scene; mostly 8 to 15 words, never more than 21. Every sentence ends with . ? or !
- The narration is read by a voice: no digits, symbols or markup in it. Write numbers and units as words ("forty-five teeth", "six newtons").
  Symbols and digits belong in the storyboard's labels and formulas.
- 6 to 12 keywords: every technical word a student at this level might not know. Each meaning is one plain sentence under 110 characters.
  Each keyword is said in the narration spelled exactly the same; it gets an on-screen box when first said.
- One idea per sentence. Explain each new term in plain words the first time it is said. Build one explanation, not a set of slides.
- Every fact, number and formula must be correct. Use real-world numbers only when you are sure of them.
Level: ${levelName}. ${levelHow}`;
const NOTES = notes ? `\n\nThe student's own study material follows. Base the lesson on it: keep its terms, definitions, formulas and notation, and cover its
key points in the order that explains them best. Do not contradict it; if it contains a clear error, teach the correct fact and say so in "beyondNotes"
("Corrected: ..."). Put anything you add that is not in the material into "beyondNotes".
<notes>
${notes}
</notes>` : "";

const SYSTEM_WRITER = `You write short animated lessons that help students understand difficult subjects. You write the narration and the storyboard
the animation is drawn from. The picture must show what each sentence says, at the moment it says it.

${RULES}

The storyboard: {"style": "scenes", "scenes": [one per scene of the script, same ids, same order: {"id", "kind", "data", "cues"}]}.
${KINDS_GUIDE}
Choose kinds that fit the subject (a topic about gears MUST have a gears scene, about forces a forces scene, about neural networks a network
scene, about scheduling a timeline scene, about a cycle a cycle scene): gears for gears and gearboxes, forces for pushes and motion, network for neural networks, cycle for anything that
repeats, equation for formulas and chemical equations, timeline for schedules or history, chart for numbers to compare, parts for a structure, flow for a
process. "title" suits the hook and "list" the recap; use each other kind only where it explains something. Labels on screen are short (2-4 words).

How to hold attention:
${craft}`;

const GOAL = `Topic: ${topic}\nLevel: ${levelName}${NOTES}`;

// ---- Before any request: is a model already known to be out of free requests today? ----
// (KRWAL's own count from out/usage, or a daily-quota error Google returned today; never a guess at Google's figure.)
// The writer never grades its own work.
if (MODEL === JUDGE) throw Object.assign(new Error(`The writer and the examiner are both ${MODEL}; choose a different examiner (KRWAL_EXAMINER).`), { category: "config" });
// A model with a stand-in on Cloudflare doesn't hold a topic lesson back: its work moves instead.
const needs = lessonNeeds(MODEL, JUDGE, MAX_CALLS);
if (SCOPE === "shared") for (const [m, role] of [[MODEL, "writer"], [JUDGE, "examiner"]]) if (fallbackFor(role, m)) delete needs[m];
const guard = checkQuota(needs);
if (!guard.ok) throw Object.assign(new Error(guard.problems.join(" ")), { category: "quota-guard" });

// ---- Call 1: write ----
const written = await step("1. Writing the explanation and planning the scenes", "writer", {
  system: SYSTEM_WRITER, temperature: 0.6, thinking: "low",
  prompt: `${GOAL}\n\nReturn {"lesson": ..., "storyboard": ...}.`,
});
let lesson = written.lesson, board = written.storyboard;
drafts.lesson = lesson; drafts.storyboard = board;
// While Gemini checks and fixes the draft, record its voice into the cache (the processor is idle meanwhile);
// narrate.mjs then records only the sentences the fix changed. Nothing here is run from the model's output: it is read as text.
if (Array.isArray(lesson?.scenes)) {
  const draftFile = path.join(ROOT, "out", "drafts", `${id}-voice.json`);
  await mkdir(path.dirname(draftFile), { recursive: true });
  await writeFile(draftFile, show({ scenes: lesson.scenes.map((sc) => ({ narration: typeof sc?.narration === "string" ? sc.narration : "" })) }));
  warm = spawn(process.execPath, [path.join(ROOT, "scripts", "narrate.mjs"), "--warm", draftFile, "--parent", String(process.pid)], { cwd: ROOT, stdio: "ignore" });
  warm.on("error", () => (warm = null));
}
// Topics with a kind made for them must use it: those kinds animate and calculate, which a diagram can't.
const MADE_FOR = [
  [/\bgears?\b|gearbox|transmission|sprocket/i, "gears", "the topic is about gears: show at least one scene with kind \"gears\" (the code turns them and calculates the speeds)"],
  [/newton'?s|\bforces?\b|friction|inertia|accelerat/i, "forces", "the topic is about forces: show at least one scene with kind \"forces\" (the code adds the forces and moves the object)"],
  [/neural|neuron|perceptron|deep learning/i, "network", "the topic is about neural networks: show at least one scene with kind \"network\""],
  [/schedul|round[- ]robin|gantt/i, "timeline", "the topic is about scheduling: show the schedule in at least one scene with kind \"timeline\""],
  [/^(?!.*\b(search|game|jet|rocket|steam|web|template|physics|rendering)\s+engines?\b).*(combustion|piston|\b(four|two|4|2)[- ]stroke|spark plug|otto cycle|(car|petrol|gasoline|diesel|motorcycle|bike|vehicle)('s)? engines?|\bengines?\s+(work|run|works|runs)\b|how (an? )?engines?\b)/i, "engine", "the topic is about an engine: show at least one scene with kind \"engine\" (the code runs a real cut-away engine through its strokes)"],
  [/motor ?cycles?|motorbikes?/i, "motorcycle", "the topic is about motorcycles: show at least one scene with kind \"motorcycle\" (the code draws a real motorcycle and moves its drivetrain)"],
  [/\bcircuits?\b|ohm'?s law|resistors? in (series|parallel)|\b(series|parallel) (circuits?|combination)|kirchhoff|current electricity/i, "circuit", "the topic is about circuits: show at least one scene with kind \"circuit\" (the code builds a real circuit and calculates the current)"],
  [/\b(electric|dc|ac|induction)\s+motors?\b|motor effect|\b(ac|dc|electric)\s+generators?\b|\bdynamos?\b|alternators?|electromagnetic induction|faraday'?s law|fleming/i, "motor", "the topic is about electric motors or generators: show at least one scene with kind \"motor\" (the code turns a real coil between magnets)"],
  [/\bhearts?\b|cardiac|circulatory|blood circulation|heartbeat/i, "heart", "the topic is about the heart: show at least one scene with kind \"heart\" (the code draws a real beating heart)"],
  [/\borbits?\b|orbital|kepler|planetary motion|solar system|satellites?\b|geostationary/i, "orbit", "the topic is about orbits: show at least one scene with kind \"orbit\" (the code moves real orbits and calculates the periods)"],
  [/\bdna\b|double helix|nucleotides?|base pairs?|genetic code|chromosom/i, "dna", "the topic is about DNA: show at least one scene with kind \"dna\" (the code turns a real double helix, and opens it for replication)"],
  [/kinetic (theory|energy of (gas|particles|molecules))|ideal gas|gas laws?|boyle'?s|charles'?s? law|diffusion|brownian|rates? of (a )?reactions?|reaction rates?|collision theory|states of matter|particle model/i, "molecules", "the topic is about particles: show at least one scene with kind \"molecules\" (the code moves real particles in a container)"],
  [/\bwaves?\b|wavelength|\bsound\b|longitudinal|transverse|\becho/i, "wave", "the topic is about waves: show at least one scene with kind \"wave\" (the code sends a real wave along a rope or a spring)"],
  [/pendulums?|simple harmonic|\bshm\b|oscillat/i, "pendulum", "the topic is about oscillation: show at least one scene with kind \"pendulum\" (the code swings a real pendulum and calculates its period)"],
  [/^(?!.*\b(engines?|stroke|otto|diesel|combustion|cardiac|heart)\b).*(\bcycles?\b|krebs|calvin)/i, "cycle", "the topic is a cycle: show it in at least one scene with kind \"cycle\""],
];
const rules = (l, b) => {
  if (!l || typeof l !== "object" || !Array.isArray(l.scenes)) return ["lesson: must be an object with a scenes list"];
  const p = [...checkLesson(l, { hook: true })];
  if (l.scenes[1]?.id !== "basics") p.push('scenes[1]: the second scene must have id "basics" and start from the base of the topic');
  if (notes && !Array.isArray(l.beyondNotes)) p.push("beyondNotes: a list (can be empty) of what the lesson adds beyond the student's notes");
  // The storyboard is checked even when the script has problems, so one fix sees them all; only a script
  // too broken to compare against (no narration to split) leaves the storyboard for the next round.
  try { p.push(...checkBoard(b, l)); } catch (e) { if (!p.length) p.push(`storyboard: could not be checked (${e.message})`); }
  const kinds = new Set((b?.scenes ?? []).map((s) => s?.kind));
  for (const [re, kind, msg] of MADE_FOR) if (re.test(topic) && !kinds.has(kind)) p.push(`storyboard: ${msg}`);
  // At least one scene must show the real thing moving, and boxes and lines stay a minority.
  const scenes = Array.isArray(b?.scenes) ? b.scenes : [];
  if (scenes.length && !scenes.some((s) => REAL_KINDS.includes(s?.kind)))
    p.push(`storyboard: no scene shows the real thing moving; use at least one real kind (${REAL_KINDS.join(", ")}), the one closest to the topic, for the scenes about that thing`);
  const boxes = scenes.filter((s) => BOX_KINDS.includes(s?.kind));
  if (boxes.length > 3) p.push(`storyboard: ${boxes.length} scenes are boxes and lines (${boxes.map((s) => s.id).join(", ")}); at most 3: show the real thing with a real kind instead, or use equation or chart`);
  return p;
};
let firstRules = rules(lesson, board);
console.log(`  ${lesson?.scenes?.length ?? 0} scenes, ${wordsOf(lesson)} words; kinds: ${(board?.scenes ?? []).map((s) => s.kind).join(", ") || "none"}`);
// Bookkeeping slips with one right answer (an id in the wrong form, a cue naming an item by another spelling)
// are fixed here, without a request (src/cuerepair.mjs). The writer's draft as it came is kept beside the log.
if (firstRules.some((p) => p.startsWith("storyboard ")) && Array.isArray(lesson?.scenes)) {
  const asWritten = structuredClone(board);
  const repairs = repairCues(board, lesson);
  if (repairs.length) {
    const before = firstRules.length;
    firstRules = rules(lesson, board);
    const firstDraft = path.join(ROOT, "out", "drafts", `${id}-first-draft.json`);
    await mkdir(path.dirname(firstDraft), { recursive: true });
    await writeFile(firstDraft, show({ lesson, storyboard: asWritten }));
    log.localRepair = { problemsBefore: before, problemsAfter: firstRules.length, repairs, firstDraft: path.relative(ROOT, firstDraft).replaceAll("\\", "/") };
    console.log(`  Fixed ${repairs.length} id or cue slip(s) here: ${before} rule problem(s) became ${firstRules.length}.`);
  }
}
if (firstRules.length) console.log(`  The rules found ${firstRules.length} problem(s); they go to the fix.`);

// ---- Call 2: examine ----
const reviewed = await step("2. Checking accuracy, level and pictures", "examiner", {
  model: JUDGE, temperature: 0.2,
  schema: { type: "object", required: ["problems", "levelFit"], properties: {
    problems: { type: "array", items: { type: "object", required: ["severity", "area", "where", "problem", "fix"], properties: {
      severity: { type: "string", enum: ["error", "warning"] },
      area: { type: "string", enum: ["facts", "terms", "maths", "structure", "omission", "level", "picture", "notes"] },
      where: { type: "string" }, problem: { type: "string" }, fix: { type: "string" } } } },
    levelFit: { type: "integer" }, summary: { type: "string" } } },
  system: `You are a strict examiner checking a short animated lesson before it is recorded. Report real problems only, each with a concrete fix:
- facts: anything false or misleading, even with the listed simplifications; a wrong quiz answer; a source that does not exist.
- terms: a term used wrongly or defined wrongly.
- maths: recompute every number, formula and worked example in the narration and the storyboard.
- structure: steps in the wrong order, a jump the student can't follow, an idea used before it is explained.
- omission: a concept essential at this level that is missing.
- level: too hard or too easy for: ${levelName}. ${levelHow}
- picture: a scene whose storyboard does not show what its narration explains, or a label that disagrees with the words.
${notes ? "- notes: the lesson contradicts the student's notes, drops their key terms, definitions or formulas, or adds things not listed in beyondNotes.\n" : ""}"error" means it must be fixed before students see it; "warning" means it could be better. Ignore style and wording.
levelFit: 1-10, how well the depth matches the level. Empty problems list if the lesson is correct.`,
  prompt: `${GOAL}\n\nThe lesson:\n${show(lesson)}\n\nThe storyboard:\n${show(board)}`,
});
const errors = (reviewed.problems ?? []).filter((p) => p.severity === "error");
console.log(`  Examiner: ${errors.length} error(s), ${(reviewed.problems ?? []).length - errors.length} warning(s); level fit ${reviewed.levelFit}/10`);
log.review = reviewed;

// ---- Calls 3 and 4: fix ----
const budget = (l) => `Length now: ${wordsOf(l)} words. The final lesson must be 260-340 words; over 360 is rejected. When a fix adds words, cut the same number elsewhere.`;
// A fix returns only what changes, which is much faster to write than the whole lesson again.
const PATCH = `Return ONLY what changes, as {"lesson": {...}, "storyboard": {"scenes": [...]}}:
- in "lesson", any of "title", "objective", "source", "simplifications", "keywords", "quiz", "beyondNotes" that change (each whole),
  and "scenes": only the scenes whose title, narration or visual change, each whole, with its id;
- in "storyboard", "scenes": only the storyboard scenes that change, each whole ({"id","kind","data","cues"}).
When a scene's narration changes, its storyboard cues must still be exactly one per sentence: return that storyboard scene too.
Keep the scene ids and their order. Leave out everything that does not change.`;
function merge(patch) {
  const L = patch?.lesson ?? {}, B = patch?.storyboard ?? {};
  for (const k of ["title", "objective", "source", "simplifications", "keywords", "quiz", "beyondNotes"]) if (L[k] !== undefined) lesson[k] = L[k];
  const into = (list, changes) => {
    for (const c of Array.isArray(changes) ? changes : []) {
      const i = list.findIndex((x) => x.id === c?.id);
      if (i >= 0) list[i] = { ...list[i], ...c };
    }
  };
  into(lesson.scenes, L.scenes);
  into(board.scenes, B.scenes);
}
async function fix(name, problems) {
  log.fixes = [...(log.fixes ?? []), { step: name, problems }];
  const patch = await step(name, "repair", {
    system: SYSTEM_WRITER, temperature: 0.4, thinking: "low",
    prompt: `${GOAL}\n\nThe lesson:\n${show(lesson)}\n\nThe storyboard:\n${show(board)}\n\nFix every one of these problems and change nothing else:
- ${problems.join("\n- ")}\n\n${budget(lesson)}\n\n${PATCH}`,
  });
  merge(patch);
  console.log(`  Changed: ${[...(patch?.lesson?.scenes ?? []).map((x) => x.id), ...Object.keys(patch?.lesson ?? {}).filter((k) => k !== "scenes")].join(", ") || "nothing"}`
    + `; storyboard: ${(patch?.storyboard?.scenes ?? []).map((x) => x.id).join(", ") || "nothing"}`);
  drafts.lesson = lesson; drafts.storyboard = board;
}
const toFix = [...firstRules.map((p) => `rule: ${p}`), ...errors.map((p) => `${p.area} (${p.where}): ${p.problem} Fix: ${p.fix}`)];
if (toFix.length) await fix("3. Fixing what the checks found", toFix);
else console.log("3. Nothing to fix: call skipped");
let left = rules(lesson, board);
if (left.length && log.calls < MAX_CALLS) {
  console.log(`  ${left.length} rule problem(s) left; one more fix:\n  - ${left.slice(0, 4).join("\n  - ")}`);
  await fix("4. Fixing the remaining rule problems", left.map((p) => `rule: ${p}`));
  left = rules(lesson, board);
}
// Before giving up: fix the bookkeeping slips again, and take off highlights that still don't match their sentence.
if (left.some((p) => p.startsWith("storyboard "))) {
  const repairs = repairCues(board, lesson, { dropFocus: true });
  if (repairs.length) {
    const before = left.length;
    left = rules(lesson, board);
    log.finalRepair = { problemsBefore: before, problemsAfter: left.length, repairs };
    console.log(`  Fixed ${repairs.length} cue slip(s) here: ${before} rule problem(s) became ${left.length}.`);
    drafts.storyboard = board;
  }
}
if (left.length) await stop("the lesson still breaks the rules", left);

// ---- Save ----
// Let the draft's voice finish first: what it recorded is reused, and two voices at once would only slow each other.
if (warm && warm.exitCode === null) { const t = Date.now(); await new Promise((r) => warm.once("close", r)); console.log(`  Draft voice finished (waited ${((Date.now() - t) / 1000).toFixed(0)} s).`); }
// Which models did each role's work, with their service ("gemini-3.8-flash (Google Gemini), @cf/... (Cloudflare Workers AI)").
const used = (...roles) => [...new Set(log.steps.filter((s) => roles.includes(s.role) && !s.failed).map((s) => s.model))].map((m) => `${m} (${providerOf(m)})`).join(", ");
lesson.version = 1;
lesson.level = levelName;
lesson.generated = {
  by: `${used("writer", "repair") || MODEL} from the topic "${topic}" at level ${levelName}${notes ? ", from the student's notes" : ""}, examined by ${used("examiner") || JUDGE}, in ${log.calls} call(s)`,
  date: new Date().toISOString().slice(0, 10),
  examiner: { problems: reviewed.problems ?? [], levelFit: reviewed.levelFit, checkedBeforeFixes: true },
  humanReview: "not yet",
};
const dir = path.join(ROOT, "lessons", id);
await mkdir(dir, { recursive: true });
await writeFile(path.join(dir, "lesson.json"), show(lesson) + "\n");
await writeFile(path.join(dir, "storyboard.json"), show(board) + "\n");
log.finished = new Date().toISOString();
log.outcome = "ok";
log.tokens = log.steps.reduce((n, s) => n + (s.tokens ?? 0), 0);
log.cost = "0 (Gemini free tier, no billing)";
await writeFile(path.join(dir, "generation-log.json"), show(log) + "\n");
console.log(`\nSaved lessons/${id}: "${lesson.title}", ${lesson.scenes.length} scenes, about ${Math.round(estimateSeconds(lesson))} s, ${log.calls} Gemini call(s), ${log.tokens} tokens.`);
