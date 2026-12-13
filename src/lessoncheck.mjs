// The rules every lesson script must follow, whoever wrote it. Returns a list
// of problems written so they can be sent back to the model that wrote it.
import { sentences } from "./speech.mjs";

export const WORDS_PER_MINUTE = 140;
const ID = /^[a-z][a-z0-9_]{0,15}$/;
// Characters the voice can't read naturally, or that suggest code or markup.
const UNSPEAKABLE = /[<>{}[\]\\|^~`@#$%&*_=+/]|->|https?:/;

// With { hook: true } (every new lesson), the first scene must be a short hook,
// and the script must avoid the stock phrases of generic AI narration.
const DULL_OPENERS = /^(in this (video|lesson)|today|hello|hi\b|welcome|let's (learn|explore|talk|look|dive)|we will|we're going to|have you ever|ever wondered|did you know|imagine a world)/i;
export const CLICHES = ["have you ever wondered", "ever wondered", "in this video", "in this lesson", "let's dive", "dive into", "deep dive", "let's explore",
  "buckle up", "without further ado", "fascinating world", "journey into", "in today's", "today we", "we're going to learn", "we will learn",
  "unlock the secrets", "the magic of", "game changer", "game-changer", "in conclusion", "in summary", "imagine a world", "plays a crucial role", "it's important to note"];
/** The rules for a hook's narration, also used to screen hook ideas before judging. */
export function hookProblems(narration) {
  const text = String(narration ?? "").trim(), problems = [];
  const n = text.split(/\s+/).filter(Boolean).length, lines = sentences(text || "x.");
  if (n > 40 || lines.length > 4) problems.push(`the hook is 1-4 sentences and at most 40 words (now ${n}), 5-15 seconds`);
  if (lines.some((l) => l.split(/\s+/).length > 21)) problems.push("keep every sentence to 21 words or fewer");
  if (DULL_OPENERS.test(text)) problems.push('the hook must grab attention at once: no "Today", "In this video", "Have you ever wondered", greetings or "let\'s learn"');
  for (const c of CLICHES) if (text.toLowerCase().replace(/’/g, "'").includes(c)) problems.push(`"${c}" is stock filler; say something specific`);
  if (UNSPEAKABLE.test(text)) problems.push("symbols the voice can't read; write them as words");
  return problems;
}

export function checkLesson(l, { hook = false } = {}) {
  const errors = [];
  const bad = (where, msg) => errors.push(`${where}: ${msg}`);
  if (!l || typeof l !== "object") return ["The lesson must be a JSON object."];
  const str = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
  if (!str(l.title, 60)) bad("title", "1-60 characters");
  if (!str(l.objective, 160)) bad("objective", "one sentence, up to 160 characters");
  if (!str(l.level, 60)) bad("level", "say who it is for, up to 60 characters");
  if (!str(l.source, 200)) bad("source", "name where the facts can be checked, up to 200 characters");
  if (!Array.isArray(l.simplifications) || l.simplifications.length > 6 || !l.simplifications.every((s) => str(s, 140)))
    bad("simplifications", "a list of up to 6 short sentences (can be empty)");

  const scenes = Array.isArray(l.scenes) ? l.scenes : (bad("scenes", "must be a list"), []);
  if (scenes.length < 3 || scenes.length > (hook ? 9 : 7)) bad("scenes", `3-${hook ? 9 : 7} scenes`);
  if (hook && scenes.length) {
    const h = scenes[0];
    if (h?.id !== "hook") bad("scenes[0]", 'the first scene must have id "hook"');
    else for (const p of hookProblems(h.narration).filter((p) => !p.startsWith('"'))) bad("scenes[0]", p);
  }
  const ids = new Set();
  let words = 0;
  scenes.forEach((s, i) => {
    const at = `scenes[${i}]`;
    if (!ID.test(s?.id ?? "") || ids.has(s.id)) bad(at, "id: short, lowercase, unique (letters, digits, _)");
    ids.add(s?.id);
    if (!str(s?.title, 30)) bad(at, "title: up to 30 characters");
    if (!str(s?.visual, 600)) bad(at, "visual: describe what is shown, up to 600 characters");
    if (!str(s?.narration, 900)) return bad(at, "narration: the words spoken, up to 900 characters");
    if (UNSPEAKABLE.test(s.narration)) bad(at, "narration has symbols the voice can't read; write them as words");
    const lines = sentences(s.narration);
    if (lines.join(" ").replace(/\s+/g, " ") !== s.narration.trim().replace(/\s+/g, " ")) bad(at, "every sentence must end with . ? or !");
    if (lines.length < 1 || lines.length > 8) bad(at, "1-8 sentences per scene");
    for (const line of lines) {
      const n = line.split(/\s+/).length;
      if (n > 21) bad(at, `this sentence has ${n} words; keep every sentence to 21 words or fewer: "${line}"`);
    }
    words += s.narration.split(/\s+/).length;
  });
  if (scenes.length && scenes.at(-1).id !== "recap") bad("scenes", 'the last scene must have id "recap" and sum up the lesson');
  const seconds = (words / WORDS_PER_MINUTE) * 60;
  if (words && (words < 170 || words > 360)) bad("scenes", `the narration is ${words} words; aim for 200-340 words (about ${Math.round(seconds)} s now)`);

  const spokenText = scenes.map((s) => s?.narration ?? "").join(" ").toLowerCase();
  if (hook) for (const c of CLICHES) if (spokenText.replace(/’/g, "'").includes(c)) bad("narration", `"${c}" is stock filler of generic AI videos; say something specific instead`);
  if (!Array.isArray(l.keywords) || l.keywords.length < 4 || l.keywords.length > 14) bad("keywords", "4-14 keywords");
  (l.keywords ?? []).forEach((k, i) => {
    // Say the limits, so a fix can meet them (a real term such as "deoxyribonucleoside triphosphates" is long).
    if (!str(k?.term, 40) || !str(k?.meaning, 140)) return bad(`keywords[${i}]`, `needs a term (up to 40 characters; this one has ${String(k?.term ?? "").length}) and a one-sentence meaning (up to 140 characters; this one has ${String(k?.meaning ?? "").length})`);
    if (!spokenText.includes(k.term.toLowerCase())) bad(`keywords[${i}]`, `"${k.term}" is never said in the narration; say it, or drop the keyword`);
  });

  const q = l.quiz;
  if (!str(q?.question, 200)) bad("quiz.question", "up to 200 characters");
  if (!Array.isArray(q?.options) || q.options.length < 3 || q.options.length > 4) bad("quiz.options", "3-4 options");
  else {
    if (q.options.filter((o) => o?.correct === true).length !== 1) bad("quiz.options", "exactly one option must have correct: true");
    q.options.forEach((o, i) => {
      if (!str(o?.text, 130) || !str(o?.feedback, 160)) bad(`quiz.options[${i}]`, `needs text (up to 130 characters; this one has ${o?.text?.length ?? 0}) and feedback explaining why (up to 160; this one has ${o?.feedback?.length ?? 0})`);
    });
  }
  return errors;
}

/** Rough spoken length of a lesson, before it is recorded. */
export const estimateSeconds = (l) => (l.scenes.reduce((n, s) => n + s.narration.split(/\s+/).length, 0) / WORDS_PER_MINUTE) * 60;
