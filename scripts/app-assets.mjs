// Copies finished lessons into the iPhone app. For each lesson: <id>.json (script,
// measured timings, keywords, quiz) and either
//   <id>.mp4: the caption-free video, re-encoded small for the phone, or
//   <id>.html + <id>.m4a: live playback, drawn on the phone while the narration
//   plays (only "pro" lessons; no video render needed, see src/live.mjs).
// catalog.json lists them in order for the lesson list. The app's captions come
// from the JSON, so neither carries any.
//
//   node scripts/render.mjs --lesson <id> --clean     (once per video lesson)
//   node scripts/app-assets.mjs --lessons tlb-miss,cpu-scheduling --live cpu-scheduling
//
// Files go into one flat folder because Xcode copies resources flat into the app.
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ffmpeg from "ffmpeg-static";
import { liveHtml } from "../src/live.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "ios", "Lesson", "Resources");

/** The app's copy of a lesson: only what the phone needs. */
export function appLesson(id, lesson, timing) {
  const titles = Object.fromEntries(lesson.scenes.map((s) => [s.id, s.title]));
  return {
    id,
    title: lesson.title,
    objective: lesson.objective,
    level: lesson.level ?? "",
    source: lesson.source,
    voice: `Kokoro-82M, voice ${timing.voice}`,
    duration: timing.duration,
    simplifications: lesson.simplifications,
    keywords: lesson.keywords,
    scenes: timing.scenes.map((s) => ({ id: s.id, title: titles[s.id] ?? s.id, start: s.start, end: s.end, lines: s.lines })),
    quiz: { question: lesson.quiz.question, options: lesson.quiz.options.map((o) => ({ text: o.text, correct: o.correct === true, feedback: o.feedback })) },
  };
}

/** One row of the lesson list. */
export const catalogEntry = (a) => ({ id: a.id, title: a.title, objective: a.objective, level: a.level, duration: a.duration });

async function main() {
  const i = process.argv.indexOf("--lessons");
  const ids = i > 0 ? (process.argv[i + 1] ?? "").split(",").filter(Boolean) : [];
  if (!ids.length) throw new Error("Name the lessons, in the order the app lists them: --lessons tlb-miss,cpu-scheduling");
  for (const id of ids) if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Bad lesson id: ${id}`);
  if (new Set(ids).size !== ids.length) throw new Error("A lesson is named twice");
  const j = process.argv.indexOf("--live");
  const live = new Set(j > 0 ? (process.argv[j + 1] ?? "").split(",").filter(Boolean) : []);
  for (const id of live) if (!ids.includes(id)) throw new Error(`--live names ${id}, which is not in --lessons`);

  const read = async (id, name) => JSON.parse(await readFile(path.join(ROOT, "lessons", id, name), "utf8"));
  const lessons = [];
  for (const id of ids) {
    const [lesson, timing] = [await read(id, "lesson.json"), await read(id, "timing.json")];
    let source = live.has(id) ? path.join(ROOT, "audio", `${id}.wav`) : path.join(ROOT, "out", `${id}-clean.mp4`);
    // A video lesson that can no longer be rendered (tlb-miss, made with the removed 3D look) keeps the copy already in the app.
    let shipped = null;
    if (!live.has(id) && !(await stat(source).catch(() => null))) {
      shipped = await readFile(path.join(OUT, `${id}.mp4`)).catch(() => null);
      if (shipped) source = null;
    }
    if (source) await stat(source).catch(() => {
      throw new Error(live.has(id) ? `Narrate ${id} first: node scripts/narrate.mjs --lesson ${id}` : `Render ${id} first: node scripts/render.mjs --lesson ${id} --clean`);
    });
    const html = live.has(id) ? await liveHtml({ lesson, timing, board: await read(id, "storyboard.json"), audio: `${id}.m4a` }) : null;
    lessons.push({ id, source, shipped, html, app: appLesson(id, lesson, timing) });
  }

  // Start clean, so a lesson dropped from the list is not left in the app.
  await mkdir(OUT, { recursive: true });
  for (const f of await readdir(OUT)) if (/\.(json|mp4|html|m4a)$/.test(f)) await rm(path.join(OUT, f));

  const run = promisify(execFile);
  for (const { id, source, shipped, html, app } of lessons) {
    await writeFile(path.join(OUT, `${id}.json`), JSON.stringify(app, null, 1) + "\n");
    if (html) {
      await writeFile(path.join(OUT, `${id}.html`), html);
      await run(ffmpeg, ["-y", "-loglevel", "error", "-i", source, "-c:a", "aac", "-b:a", "96k", path.join(OUT, `${id}.m4a`)]);
      const mb = ((await stat(path.join(OUT, `${id}.m4a`))).size + html.length) / 1e6;
      console.log(`  ${id}: ${app.title} (${Math.round(app.duration)} s, live, ${mb.toFixed(1)} MB)`);
      continue;
    }
    if (shipped) {
      await writeFile(path.join(OUT, `${id}.mp4`), shipped);
      console.log(`  ${id}: ${app.title} (${Math.round(app.duration)} s, kept the video already in the app)`);
      continue;
    }
    const video = source;
    // H.264 at a constant quality: flat dark frames compress about 4x with no visible change.
    // The browser encoder writes full-range video; convert it to the usual TV range for the phone.
    await run(ffmpeg, ["-y", "-loglevel", "error", "-i", video, "-vf", "scale=in_range=full:out_range=tv,format=yuv420p",
      "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-tune", "animation", "-c:a", "aac", "-b:a", "96k",
      "-movflags", "+faststart", path.join(OUT, `${id}.mp4`)], { maxBuffer: 1 << 24 });
    const mb = (await stat(path.join(OUT, `${id}.mp4`))).size / 1e6;
    console.log(`  ${id}: ${app.title} (${Math.round(app.duration)} s, ${mb.toFixed(1)} MB)`);
  }
  await writeFile(path.join(OUT, "catalog.json"), JSON.stringify({ lessons: lessons.map((l) => catalogEntry(l.app)) }, null, 1) + "\n");
  console.log(`Copied ${lessons.length} lesson(s) into ${path.relative(ROOT, OUT)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
