// The rules every lesson script must follow, whoever wrote it. Returns a list
// of problems written so they can be sent back to the model that wrote it.
import { sentences } from "./speech.mjs";

export const WORDS_PER_MINUTE = 140;
const ID = /^[a-z][a-z0-9_]{0,15}$/;
// Characters the voice can't read naturally, or that suggest code or markup.
const UNSPEAKABLE = /[<>{}[\]\\|^~`@#$%&*_=+/]|->|https?:/;

// With { hook: true } (every new lesson), the first scene must be a short hook.
const DULL_OPENERS = /^(in this (video|lesson)|today|hello|hi\b|welcome|let's learn|we will learn)/i;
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
  if (scenes.length < 3 || scenes.length > (hook ? 8 : 7)) bad("scenes", `3-${hook ? 8 : 7} scenes`);
  if (hook && scenes.length) {
    const h = scenes[0];
    if (h?.id !== "hook") bad("scenes[0]", 'the first scene must have id "hook"');
    else {
      const n = String(h.narration ?? "").split(/\s+/).filter(Boolean).length;
      if (n > 24 || sentences(h.narration ?? "x.").length > 2) bad("scenes[0]", `the hook is 1-2 sentences and at most 24 words (now ${n}), about 5 seconds`);
      if (DULL_OPENERS.test(String(h.narration ?? "").trim())) bad("scenes[0]", 'the hook must grab attention at once: no "Today", "In this video", greetings or "let\'s learn"');
    }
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
  if (words && (words < 170 || words > 330)) bad("scenes", `the narration is ${words} words; aim for 200-300 words (about ${Math.round(seconds)} s now)`);

  const spokenText = scenes.map((s) => s?.narration ?? "").join(" ").toLowerCase();
  if (!Array.isArray(l.keywords) || l.keywords.length < 4 || l.keywords.length > 14) bad("keywords", "4-14 keywords");
  (l.keywords ?? []).forEach((k, i) => {
    if (!str(k?.term, 32) || !str(k?.meaning, 140)) return bad(`keywords[${i}]`, "needs a term and a one-sentence meaning");
    if (!spokenText.includes(k.term.toLowerCase())) bad(`keywords[${i}]`, `"${k.term}" is never said in the narration; say it, or drop the keyword`);
  });

  const q = l.quiz;
  if (!str(q?.question, 200)) bad("quiz.question", "up to 200 characters");
  if (!Array.isArray(q?.options) || q.options.length < 3 || q.options.length > 4) bad("quiz.options", "3-4 options");
  else {
    if (q.options.filter((o) => o?.correct === true).length !== 1) bad("quiz.options", "exactly one option must have correct: true");
    q.options.forEach((o, i) => {
      if (!str(o?.text, 100) || !str(o?.feedback, 160)) bad(`quiz.options[${i}]`, "needs text and feedback explaining why");
    });
  }
  return errors;
}

/** Rough spoken length of a lesson, before it is recorded. */
export const estimateSeconds = (l) => (l.scenes.reduce((n, s) => n + s.narration.split(/\s+/).length, 0) / WORDS_PER_MINUTE) * 60;
