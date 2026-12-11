// Copies the finished lesson into the iPhone app: the caption-free video and
// one JSON file with the script, measured timings, keywords and quiz.
// Run after: node scripts/render.mjs --clean
import { copyFile, mkdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import lesson from "../src/lesson.json" with { type: "json" };
import timing from "../src/timing.json" with { type: "json" };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "ios", "Lesson", "Resources");
const video = path.join(ROOT, "out", "lesson-clean.mp4");

await stat(video).catch(() => { throw new Error("Render the clean video first: node scripts/render.mjs --clean"); });
await mkdir(OUT, { recursive: true });

const titles = Object.fromEntries(lesson.scenes.map((s) => [s.id, s.title]));
const app = {
  title: lesson.title,
  objective: lesson.objective,
  source: lesson.source,
  voice: `Kokoro-82M, voice ${timing.voice}`,
  duration: timing.duration,
  simplifications: lesson.simplifications,
  keywords: lesson.keywords,
  scenes: timing.scenes.map((s) => ({ id: s.id, title: titles[s.id], start: s.start, end: s.end, lines: s.lines })),
  quiz: { question: lesson.quiz.question, options: lesson.quiz.options.map((o) => ({ text: o.text, correct: o.correct === true, feedback: o.feedback })) },
};
await writeFile(path.join(OUT, "lesson.json"), JSON.stringify(app, null, 1) + "\n");
await copyFile(video, path.join(OUT, "lesson.mp4"));
console.log(`Copied the lesson into ${path.relative(ROOT, OUT)}`);
