// The shared topic library: one reviewed lesson per topic and level, found however a student words the topic.
// library/catalogue.json holds the entries; a person reviews each lesson (scripts/review.mjs), and only an
// approved lesson whose files have not changed since its approval is offered to other students.
// Lessons made from a student's own notes never enter the library: they stay private to that student.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import path from "node:path";

export const STATES = ["unreviewed", "approved", "rejected", "needs_revision"];

// Words that say how a question is asked, not what it is about.
const FILLER = new Set(["how", "does", "do", "did", "what", "is", "are", "was", "the", "a", "an", "of", "in", "on", "to", "and", "for", "with",
  "explain", "explained", "explanation", "describe", "work", "works", "working", "why", "about", "introduction", "intro", "basics", "basic",
  "understanding", "understand", "lesson", "topic", "concept", "concepts", "its", "it", "me", "my", "please", "learn", "teach"]);

/** A word in one form: lower case, no accents, singular ("gears" -> "gear", "batteries" -> "battery"). */
function stem(w) {
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}
/** The words of a topic that say what it is about, in one form each. */
export function topicWords(text) {
  return [...new Set(String(text ?? "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/['’]s\b/g, "").match(/[a-z0-9]+/g)?.filter((w) => !FILLER.has(w)).map(stem) ?? [])];
}
/** A topic in one form, for exact matching: "How do Gears work?" and "gear" are the same topic. */
export const normalise = (text) => topicWords(text).sort().join(" ");

/** How alike two topics are, 0 to 1 (shared words over all words, counted both ways). */
export function similarity(a, b) {
  const x = topicWords(a), y = new Set(topicWords(b));
  if (!x.length || !y.size) return 0;
  const shared = x.filter((w) => y.has(w)).length;
  return (2 * shared) / (x.length + y.size);
}

/** A fingerprint of a lesson's files: an approval holds only for the files a person saw. */
export function lessonHash(root, lessonId) {
  const h = createHash("sha256");
  for (const f of ["lesson.json", "storyboard.json", "timing.json"]) {
    h.update(f + "\0");
    try { h.update(readFileSync(path.join(root, "lessons", lessonId, f))); } catch { h.update("(missing)"); }
  }
  return h.digest("hex");
}

export function openLibrary(root, file = path.join(root, "library", "catalogue.json")) {
  const load = () => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return { entries: [] }; } };
  const save = (db) => {
    mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(db, null, 1) + "\n");
    renameSync(tmp, file);
  };
  /** Is this entry approved, for the lesson files exactly as they were approved? */
  const live = (e) => e.review?.status === "approved" && e.review.lessonHash === lessonHash(root, e.lessonId);

  return {
    file, load, save, live,
    entries: () => load().entries,
    /** The entry for a lesson id, or null. */
    byLesson: (lessonId) => load().entries.find((e) => e.lessonId === lessonId) ?? null,
    /** May any signed-in student watch this lesson? Only when approved and unchanged since. */
    isPublic(lessonId) {
      const e = load().entries.find((x) => x.lessonId === lessonId);
      return Boolean(e && live(e));
    },
    /**
     * Approved lessons for a topic typed by a student. { exact, suggestions }:
     *  exact        the entry whose title or alias is this topic at this level (the student still chooses to watch it)
     *  suggestions  up to 3 close entries, best first, each with its level; never served without the student's choice.
     */
    find(topic, level) {
      const key = normalise(topic);
      if (!key) return { exact: null, suggestions: [] };
      const approved = load().entries.filter(live);
      const names = (e) => [e.title, ...(e.aliases ?? [])];
      const exact = approved.find((e) => e.level === level && names(e).some((n) => normalise(n) === key)) ?? null;
      const scored = approved.filter((e) => e !== exact)
        .map((e) => ({ e, score: Math.max(...names(e).map((n) => similarity(topic, n))) - (e.level === level ? 0 : 0.15) }))
        .filter((s) => s.score >= 0.5).sort((a, b) => b.score - a.score).slice(0, 3);
      return { exact, suggestions: scored.map(({ e, score }) => ({ ...e, score: Math.round(score * 100) / 100 })) };
    },
  };
}
