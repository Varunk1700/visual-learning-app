// Writes a new lesson from a topic, with Gemini (free tier), in at most 5 calls:
//   node scripts/generate.mjs --topic "Round-robin CPU scheduling" [--id round-robin] [--style studio|vivid] [--calls 5]
// "studio" (the default) is the grown-up look for Class 11-12 and university: plain labelled blocks,
// no faces, no host robot, no confetti. "vivid" adds faces, moods and Bit the host.
//
//  1. Writer  studies the topic and invents six openings in different styles.
//  2. Judge   (a different model) scores the openings; the rules screen them; the best one is kept.
//  3. Writer  plans the story and writes the script to the plan.
//  4. Judge   checks the facts and reviews the storytelling, in one pass.
//  5. Writer  applies the fixes and writes the storyboard.
// The rules (lessoncheck, storyboard check) run locally and cost nothing. If something still breaks them
// after call 5, the run stops and saves drafts rather than spend a sixth call. Answers are saved in
// out/cache, so a rerun of the same requests is free and does not count.
// Nothing Gemini writes is run as code. A human still reads the lesson before it is published.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { askJson, MODEL, JUDGE } from "../src/gemini.mjs";
import { checkLesson, estimateSeconds, hookProblems } from "../src/lessoncheck.mjs";
import { check as checkBoard, linesOf } from "../src/storyboard.mjs";
import { ANCHORS, judgeSchema, rubricText, verdict, feedback } from "../src/quality.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.GEMINI_CACHE ??= path.join(ROOT, "out", "cache", "gemini");
const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const topic = arg("topic")?.trim();
if (!topic || topic.length > 200) throw new Error('Give a topic: node scripts/generate.mjs --topic "Round-robin CPU scheduling"');
const id = arg("id") ?? topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
if (!/^[a-z0-9-]+$/.test(id)) throw new Error("Bad lesson id");
const STYLE = arg("style") ?? "studio";
if (!["studio", "vivid"].includes(STYLE)) throw new Error("--style is studio or vivid");
const MAX_CALLS = Number(arg("calls") ?? 5);
if (!(Number.isInteger(MAX_CALLS) && MAX_CALLS >= 5 && MAX_CALLS <= 20)) throw new Error("--calls: 5 to 20");

const read = async (p) => JSON.parse(await readFile(path.join(ROOT, p), "utf8"));
const example = await read("lessons/tlb-miss/lesson.json");
for (const s of example.scenes) { delete s.start; delete s.end; }
delete example.pauses;
const format = await readFile(path.join(ROOT, "docs/storyboard.md"), "utf8");
const craft = await readFile(path.join(ROOT, "docs/craft.md"), "utf8");
const log = { topic, id, style: STYLE, model: MODEL, judge: JUDGE, maxCalls: MAX_CALLS, started: new Date().toISOString(), calls: 0, steps: [] };
const show = (o) => JSON.stringify(o, null, 1);

// Every call to Gemini goes through here; saved answers are free, new ones count against the budget.
async function step(name, request) {
  process.stdout.write(`${name}... `);
  if (log.calls >= MAX_CALLS) throw Object.assign(new Error(`${name}: the budget of ${MAX_CALLS} Gemini calls is spent`), { budget: true });
  const r = await askJson({ fallback: JUDGE, ...request });
  if (!r.cached) log.calls++;
  console.log(r.cached ? "saved answer" : `${r.seconds.toFixed(0)} s (call ${log.calls}/${MAX_CALLS})${r.version && r.version !== (request.model ?? MODEL) ? ` (${r.version})` : ""}`);
  log.steps.push({ name, seconds: r.seconds, cached: !!r.cached, version: r.version, tokens: r.usage?.totalTokenCount });
  return r.data;
}
const judge = (name, request) => step(name, { ...request, model: JUDGE, fallback: MODEL, temperature: 0.2 });
const drafts = {};
const saveDrafts = async () => {
  await mkdir(path.join(ROOT, "out", "drafts"), { recursive: true });
  for (const [name, value] of Object.entries(drafts)) await writeFile(path.join(ROOT, "out", "drafts", `${id}-${name}.json`), show(value ?? {}));
  await writeFile(path.join(ROOT, "out", "drafts", `${id}-log.json`), show(log));
};
const stop = async (message, problems = []) => {
  await saveDrafts();
  console.log(`\nStopped: ${message}${problems.length ? `\n  - ${problems.join("\n  - ")}` : ""}\nDrafts are in out/drafts/${id}-*.json (${log.calls} call(s) used).`);
  process.exit(1);
};

const CAN_SHOW = STYLE === "vivid" ? `What the animation can show (plan only with these):
- characters: little block creatures with faces, names and moods (calm, happy, proud, worried, surprised, sleepy, sad, determined, impatient: fidgets, frozen: goes still and icy), and a short tag on their tummy like "3 ms";
- lines (queues) characters stand in and step forward in; spots (glowing pads such as a CPU, printer or server) a character stands on, which can change colour;
- counters (a big number that rolls up or down, like a clock); timelines that fill left to right with coloured segments (who ran when);
- small symbols floating up from a character or thing (music notes, ?, zz, !); confetti when something finishes;
- standing two-column tables whose rows slide in, out, light up or get copied; rows of big lettered blocks; tiles that fly between things;
- giant words that slam onto the screen; a step path at the top; a final summary diagram of 1-4 rows of steps;
- Bit, a small host robot in the corner who reacts with a short speech bubble.
The camera frames whatever is being talked about. It cannot show real photos, screenshots, code, graphs of functions or people.` : `What the animation can show (plan only with these). The look is grown-up and precise, for Class 11-12 and university students:
no faces, mascots, presenters or cartoon effects. Meaning comes from motion, numbers and colour.
- labelled blocks for things that act or wait (processes, threads, packets, requests): a name, a colour, and a short tag on the front like "3 ms" that can change;
  a waiting block can fidget (impatient) and a stuck one can freeze (goes still and icy); nothing else about them changes;
- lines (queues) blocks stand in and step forward in; spots (glowing pads such as a CPU, printer or server) a block stands on, which can change colour;
- counters (a big number that rolls up or down, like a clock); timelines that fill left to right with coloured segments (who ran when);
- small signs floating up from a block when they carry meaning (?, !, a number);
- standing two-column tables whose rows slide in, out, light up or get copied; rows of big lettered blocks; tiles that fly between things;
- large words on screen (at most two in a lesson); a step path at the top; a final summary diagram of 1-4 rows of steps.
The camera frames whatever is being talked about. It cannot show real photos, screenshots, code, graphs of functions or people.`;

console.log(`Writing a lesson on "${topic}" (${STYLE}) with ${MODEL}; judged by ${JUDGE}; at most ${MAX_CALLS} calls (free tier)\n`);

// ---- Call 1: study the topic and invent openings ----
const briefSchema = {
  type: "object",
  required: ["objective", "audience", "coreIdea", "problemItSolves", "naiveApproach", "misconceptions", "surprising", "everyday", "workedExample", "limits"],
  properties: {
    objective: { type: "string" }, audience: { type: "string" }, coreIdea: { type: "string" }, problemItSolves: { type: "string" },
    naiveApproach: { type: "string" }, misconceptions: { type: "array", items: { type: "string" } }, surprising: { type: "array", items: { type: "string" } },
    everyday: { type: "array", items: { type: "string" } }, workedExample: { type: "string" }, limits: { type: "array", items: { type: "string" } },
  },
};
const conceptItems = { type: "object", required: ["style", "narration", "onScreen", "question", "payoff", "honesty"],
  properties: { style: { type: "string" }, narration: { type: "string" }, onScreen: { type: "array", items: { type: "string" } },
    question: { type: "string" }, payoff: { type: "string" }, honesty: { type: "string" } } };
const studied = await step("1. Studying the topic and inventing openings", {
  schema: { type: "object", required: ["brief", "concepts"], properties: { brief: briefSchema, concepts: { type: "array", items: conceptItems } } },
  temperature: 0.85,
  system: `You are a university teacher and the writer of a top educational YouTube channel, planning a 2-minute animated lesson.
First think about what makes this topic worth learning ("brief"), then invent openings ("concepts").

brief:
- objective: what the student can do or explain afterwards (one sentence).
- coreIdea: the one idea that, once understood, makes the rest obvious.
- problemItSolves: what goes wrong in the world without it, concretely.
- naiveApproach: the obvious simpler idea, and exactly how it fails (with numbers if possible).
- misconceptions: what students usually get wrong.
- surprising: true, checkable facts or contrasts that make people say "wait, really?". No exaggeration.
- everyday: situations a student has personally felt that this topic explains.
- workedExample: one small example with real numbers that can be acted out step by step on screen. Check the arithmetic.
- limits: where a short lesson must simplify, and how real systems differ.

concepts: the opening 5-15 seconds, narration and animation together. Read the guide below closely; it is the standard you are held to.

${craft}

${CAN_SHOW}

Write 6 different opening concepts, using at least 4 different styles from the guide's table. For each:
- style: which style it uses.
- narration: 1-4 spoken sentences, at most 40 words, each sentence at most 21 words, simple words. Write numbers and codes as words a voice can read.
- onScreen: 3-6 short steps of what moves on screen while it is said, from second one, using only what the animation can show. The picture must act out the situation.
- question: the one question the viewer now wants answered.
- payoff: how the end of the lesson answers it, in one sentence.
- honesty: anything simplified, and why it is still fair.`,
  prompt: `Topic: ${topic}`,
});
const brief = studied.brief;
drafts.brief = brief;

// ---- Call 2: judge the openings ----
const screened = (studied.concepts ?? []).slice(0, 8).map((c) => ({ ...c, problems: hookProblems(c.narration) }));
const { judgements = [] } = await judge("2. Judging the openings", {
  schema: { type: "object", required: ["judgements"], properties: { judgements: { type: "array", items: { type: "object", required: ["index", "scores", "generic", "critique"],
    properties: { index: { type: "integer" }, scores: judgeSchema("hook").properties.scores, generic: { type: "boolean" }, critique: { type: "string" } } } } } },
  system: `You are a demanding editor at a top educational YouTube channel, judging opening concepts for a 2-minute animated lesson for university students.
${ANCHORS}

The standard (the guide the writer was given):
${craft}

Score every concept on each criterion:
${rubricText("hook")}
Set "generic" to true if the opening could belong to any educational video, or sounds like stock AI narration.
Check any numbers in it. "critique": one or two sentences: the biggest weakness, and how to make it stronger. Judge each concept on its own merits.`,
  prompt: `Topic: ${topic}\nCore idea of the lesson: ${brief.coreIdea}\n\nConcepts (index from 0):\n${show(screened.map(({ problems, ...c }, index) => ({ index, ...c })))}`,
});
const rated = screened.map((c, i) => {
  const j = judgements.find((x) => x.index === i);
  return { ...c, judged: j ?? null, verdict: j ? verdict("hook", j.scores) : { pass: false, mean: 0, low: ["not judged"] } };
});
for (const c of rated) console.log(`  ${c.verdict.pass && !c.judged?.generic && !c.problems.length ? "PASS" : "    "} ${c.verdict.mean.toFixed(1)}  [${c.style}] ${c.narration}`);
log.hooks = rated;
// No budget for another round of ideas: keep the best opening that breaks no rule, and say if it is under the bar.
const usable = rated.filter((c) => c.judged && !c.problems.length && !c.judged.generic).sort((a, b) => b.verdict.mean - a.verdict.mean);
const chosen = usable[0];
if (!chosen) await stop("no opening was usable (all broke a rule or were judged generic)", rated.map((c) => `"${c.narration}": ${c.problems.join("; ") || c.judged?.critique}`));
if (!chosen.verdict.pass) console.log(`  Note: the best opening is under the bar (${chosen.verdict.mean}, ${chosen.verdict.bar}); using it, with the judge's critique.`);
console.log(`  Chosen (${chosen.verdict.mean}/10, ${chosen.style}): ${chosen.narration}`);

// ---- Call 3: story plan and script ----
const planSchema = {
  type: "object", required: ["question", "payoff", "takeaway", "scenes"],
  properties: { question: { type: "string" }, payoff: { type: "string" }, takeaway: { type: "string" },
    scenes: { type: "array", items: { type: "object", required: ["id", "role", "job", "leadsInto", "visual"],
      properties: { id: { type: "string" }, role: { type: "string", enum: ["hook", "problem", "idea", "demonstration", "twist", "payoff", "takeaway"] },
        job: { type: "string" }, leadsInto: { type: "string" }, visual: { type: "string" } } } } },
};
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
const RULES = `Rules for the script:
- 5-8 scenes. The first has id "hook" and speaks the chosen opening (you may polish the words, but keep its idea and its picture); the last has id "recap".
- Scene ids: short, lowercase letters, digits and _. Scene titles up to 30 characters. Each scene's "visual" up to 600 characters.
- About 230-310 spoken words in all. Short sentences: never more than 21 words. Every sentence ends with . ? or !
- Each technical term is said and explained the first time it is used; list 6-12 as keywords with a one-sentence meaning.
- Name the things that act or wait with short names whose first letter matches their label (Ava for process A). Use the names.
- Follow ONE worked example with real numbers all the way through; check every number. Numbers and codes as words a voice can read; no symbols or markup.
- The payoff scene answers the hook's question in plain words, pointing back to the hook's picture. The recap gives the takeaway; never a list of definitions.
- Be exactly correct. "simplifications": up to 6 short sentences (each up to 140 characters), including how real systems differ.
- "source": a standard textbook or official documentation where the facts can be checked. Only works you are sure exist.
- Quiz: one question that checks understanding, not memory; 3 options, exactly one "correct": true, each with feedback explaining why.`;
const written = await step("3. Planning the story and writing the script", {
  schema: { type: "object", required: ["plan", "lesson"], properties: { plan: planSchema, lesson: lessonSchema } },
  temperature: 0.6,
  system: `You plan and write short animated lessons for university students: simple everyday words, ONE explanation that builds, not a set of slides, no filler.
First the plan ("plan"): scene by scene, each with one job no other scene shares; "leadsInto" is the small question that pulls into the next scene;
"visual" is what is acted out, following the same things all lesson; "payoff" answers the hook's question; "takeaway" is one idea the student can carry to other problems.
Then the lesson ("lesson"), shaped like the example, following the plan with the same scene ids.

${craft}

${RULES}

${CAN_SHOW}`,
  prompt: `Example of a finished lesson on another topic, for its JSON shape only (it is older and has no hook; do not copy its style):\n${show(example)}\n\nTopic: ${topic}\nWhat the teacher found:\n${show(brief)}\n\nThe chosen opening:\n${show({ style: chosen.style, narration: chosen.narration, onScreen: chosen.onScreen, question: chosen.question, payoff: chosen.payoff, editorsCritique: chosen.judged.critique })}`,
});
const plan = written.plan;
let lesson = written.lesson;
drafts.plan = plan; drafts.lesson = lesson;
const ruleProblems = (l) => checkLesson(l, { hook: true });
const firstRules = ruleProblems(lesson);
if (firstRules.length) console.log(`  The rules found ${firstRules.length} problem(s); they go to the last call to fix.`);

// ---- Call 4: facts and story, reviewed together ----
const reviewed = await judge("4. Checking the facts and reviewing the story", {
  schema: { type: "object", required: ["facts", "story"], properties: {
    facts: { type: "array", items: { type: "object", required: ["severity", "where", "problem", "fix"],
      properties: { severity: { type: "string", enum: ["error", "warning"] }, where: { type: "string" }, problem: { type: "string" }, fix: { type: "string" } } } },
    story: judgeSchema("script") } },
  system: `You review a short animated lesson for university students before any animation is made, in two roles.
1. "facts": a strict examiner. Find real problems only: factual errors, wrong numbers in the worked example (recompute them), steps in the wrong order,
   statements that are misleading even with the listed simplifications, a wrong quiz answer, or a source that does not exist. Ignore style. Empty if correct.
2. "story": a demanding editor at a top educational YouTube channel, judging storytelling and engagement.
${ANCHORS}

The standard the writer was given:
${craft}

Criteria for "story":
${rubricText("script")}
"strengths": what works. "mustFix": specific, actionable changes (name the scene), most important first. Empty only if nothing important needs changing.`,
  prompt: `Topic: ${topic}\nThe question the hook plants: ${plan.question}\nIntended payoff: ${plan.payoff}\n\nThe lesson:\n${show(lesson)}`,
});
const facts = reviewed.facts ?? [];
const factErrors = facts.filter((p) => p.severity === "error").map((p) => `${p.where}: ${p.problem} Fix: ${p.fix}`);
const storyVerdict = verdict("script", reviewed.story?.scores);
console.log(`  Facts: ${factErrors.length ? `${factErrors.length} error(s)` : "no errors"}. Story: ${storyVerdict.mean}/10${storyVerdict.pass ? "" : ` (under the bar; weak: ${storyVerdict.low.join(", ") || "overall"})`}`);
log.review = { facts, story: reviewed.story, verdict: storyVerdict };

// ---- Call 5: fix the script and write the storyboard ----
const fixes = [...firstRules.map((p) => `rule: ${p}`), ...factErrors.map((p) => `fact: ${p}`), ...(storyVerdict.pass ? reviewed.story?.mustFix ?? [] : feedback("script", reviewed.story)).map((p) => `story: ${p}`)];
const ARTIST = `You are the writer and the animation director. Return one JSON object: {"lesson": the final lesson, "storyboard": its storyboard}.

First, the lesson: return it whole, with every listed fix applied (keep the facts and the worked example's numbers correct; keep the hook's idea and picture).
${RULES}

Then the storyboard, in the exact format described below, for the final lesson's sentences. Use "style": "${STYLE}". Every number and word on screen must match the narration exactly.
- The hook ACTS OUT its situation from the first beat, following the opening's plan of what moves on screen. The picture should raise the question even with the sound off.
- Every movement shows an idea: cause and effect, waiting, taking turns, time passing. Use counters for clocks and amounts, timelines to show who ran when,
  ${STYLE === "vivid" ? "moods to show what a character is going through, emits for activity (music notes) or confusion (?)." : "impatient for a block left waiting, frozen for one that is stuck, emits (?, !) only where they carry meaning."} Nothing decorative or random.
- One focus at a time. Clear old labels. Keep each thing's colour all lesson.
${STYLE === "vivid" ? "- Mature and sparing: Bit appears 2-5 times, only to react at turning points; at most 2 headlines (optional); confetti only when something truly finishes." : "- Grown-up and precise: no host, no confetti, no faces. Moods only calm, impatient or frozen. At most 2 headlines (optional). Emits only ?, ! or numbers."}
- The payoff scene calls back to the hook's picture, so the viewer sees the question answered.
- Beats refer to sentences as "sceneId.number", counting the final lesson's sentences from 0 in each scene; every sentence needs at least one beat, and something changes on screen on every sentence.
- Follow queues beat by beat: never take from an empty line, never add a thing that is already in it.

${CAN_SHOW}

${format}`;
const sentenceList = (l) => Object.entries(linesOf(l)).map(([scene, ls]) => ls.map((x, i) => `${scene}.${i}: ${x}`).join("\n")).join("\n");
const final = await step("5. Fixing the script and writing the storyboard", {
  system: ARTIST, temperature: 0.4,
  prompt: `The opening's plan of what moves on screen:\n${show(chosen.onScreen)}\n\nThe story plan:\n${show(plan)}\n\nThe lesson:\n${show(lesson)}\n\nIts sentences as numbered now (if a fix changes a scene, number its new sentences the same way: from 0, split at . ? !):\n${sentenceList(lesson)}\n\n` +
    (fixes.length ? `Fixes to apply to the lesson first:\n- ${fixes.join("\n- ")}` : "No fixes are needed; return the lesson as it is."),
});
lesson = final.lesson ?? lesson;
const board = repairBoard(final.storyboard, lesson);
drafts.lesson = lesson; drafts.storyboard = board;
const left = ruleProblems(lesson);
if (left.length) await stop("the final lesson still breaks the rules", left);
const boardLeft = [...(board?.style === STYLE ? [] : [`style: set "style": "${STYLE}"`]), ...checkBoard(board, lesson)];
if (boardLeft.length) await stop("the storyboard does not pass the checker; fix these by hand, or rerun with --calls 6 to allow one repair call", boardLeft);

// Small mechanical repairs, free and local: a beat that points past a scene's last sentence moves to that
// sentence, and a sentence with no beat keeps the camera on what was last in focus. Each repair is logged.
function repairBoard(b, l) {
  if (!b || !Array.isArray(b.beats)) return b;
  const lines = linesOf(l), repairs = [];
  for (const beat of b.beats) {
    const [scene, n] = String(beat?.line ?? "").split(".");
    const count = lines[scene]?.length;
    if (count && Number(n) >= count) { repairs.push(`${beat.line} -> ${scene}.${count - 1}`); beat.line = `${scene}.${count - 1}`; }
  }
  const order = Object.entries(lines).flatMap(([scene, ls]) => ls.map((_, i) => `${scene}.${i}`));
  let focus = null;
  for (const line of order) {
    const here = b.beats.filter((x) => x?.line === line);
    for (const x of here) for (const a of x.do ?? []) if (a && "focus" in a) focus = a.focus;
    if (!here.length && focus) { b.beats.push({ line, do: [{ focus }] }); repairs.push(`${line}: added a beat that keeps the focus`); }
  }
  if (repairs.length) { console.log(`  Repaired the storyboard locally: ${repairs.join("; ")}`); log.repairs = repairs; }
  return b;
}

// ---- Save ----
lesson.version = 1;
lesson.generated = {
  by: `${MODEL} (Google Gemini) from the topic "${topic}", judged by ${JUDGE}, in ${log.calls} call(s)`,
  date: new Date().toISOString().slice(0, 10),
  factCheck: facts.length ? facts : "no problems found by the AI examiner (checked before the last fixes were applied)",
  humanReview: "not yet",
  quality: {
    judge: JUDGE,
    hook: { style: chosen.style, question: plan.question, payoff: plan.payoff, mean: chosen.verdict.mean, pass: chosen.verdict.pass,
      scores: Object.fromEntries(Object.entries(chosen.judged.scores).map(([k, v]) => [k, v.score])), ideasConsidered: rated.length },
    script: { mean: storyVerdict.mean, pass: storyVerdict.pass, reviewedBeforeFixes: true },
    storyboard: "checked by the rules; review the rendered frames",
  },
};
log.brief = brief;
log.plan = plan;
const dir = path.join(ROOT, "lessons", id);
await mkdir(dir, { recursive: true });
await writeFile(path.join(dir, "lesson.json"), show(lesson) + "\n");
await writeFile(path.join(dir, "storyboard.json"), show(board) + "\n");
log.finished = new Date().toISOString();
await writeFile(path.join(dir, "generation-log.json"), show(log) + "\n");
console.log(`\nSaved lessons/${id}: "${lesson.title}", ${lesson.scenes.length} scenes, about ${Math.round(estimateSeconds(lesson))} s, in ${log.calls} Gemini call(s).`);
console.log(`Hook ${chosen.verdict.mean}, story ${storyVerdict.mean} (out of 10, judged by ${JUDGE}).`);
console.log(`Next: node scripts/narrate.mjs --lesson ${id}, then node scripts/render.mjs --lesson ${id}`);
