// Records the whole lesson with one Kokoro voice and writes the exact start
// time of every sentence to lessons/<id>/timing.json. The animation reads that file.
//
// Every recorded chunk is kept in audio/cache/, keyed by its exact text and voice
// settings, so a chunk is never recorded twice. While Gemini checks and fixes a
// draft (time spent waiting on the network), make.mjs runs
//   node scripts/narrate.mjs --warm <draft lesson.json> --parent <pid>
// which records the draft into the cache; afterwards only the sentences the fix
// changed are new. Warming writes nothing else and stops if its parent goes away.
import { createHash } from "node:crypto";
import { mkdir, writeFile, readdir, stat, unlink, rename } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "@huggingface/transformers";
import { KokoroTTS } from "kokoro-js";
import { chunks, joinWav, sentences, sentenceStarts } from "../src/speech.mjs";
import { readFile } from "node:fs/promises";

const flag = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const WARM = flag("warm");
const LESSON = flag("lesson") ?? "cpu-scheduling";
if (!WARM && !/^[a-z0-9-]+$/.test(LESSON)) throw new Error("Bad lesson id");
const parent = Number(flag("parent"));
if (parent) setInterval(() => { try { process.kill(parent, 0); } catch { process.exit(0); } }, 2000).unref();

const VOICE = "af_heart", SPEED = 0.95;
const LEAD_IN = 0.7, BETWEEN_CHUNKS = 0.35;
// Extra quiet after a scene, so the picture can finish and the idea can land.
// Lessons may list their own pauses in lesson.pauses; otherwise 1.2 s, and 2.5 s at the end.
const AFTER = (scene, i, all) => lesson.pauses?.[scene.id] ?? (i === all.length - 1 ? 2.5 : 1.2);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "lessons", LESSON);
const lesson = JSON.parse(await readFile(WARM ?? path.join(DIR, "lesson.json"), "utf8"));
env.cacheDir = path.join(ROOT, "models");
const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX", DTYPE = "fp32";
let tts = null;
const CACHE = path.join(ROOT, "audio", "cache");
await mkdir(CACHE, { recursive: true });
/** The voice for one chunk: from the cache if this exact text was recorded before, else recorded now and kept. */
async function voice(part) {
  const file = path.join(CACHE, createHash("sha256").update(JSON.stringify([MODEL_ID, DTYPE, VOICE, SPEED, part])).digest("hex").slice(0, 32) + ".f32");
  const saved = await readFile(file).catch(() => null);
  if (saved && saved.byteLength % 4 === 0 && saved.byteLength > 0) return { audio: new Float32Array(saved.buffer.slice(saved.byteOffset, saved.byteOffset + saved.byteLength)), sampling_rate: 24000, cached: true };
  tts ??= await KokoroTTS.from_pretrained(MODEL_ID, { dtype: DTYPE, device: "cpu" });
  const made = await tts.generate(part, { voice: VOICE, speed: SPEED });
  if (made.sampling_rate !== 24000) throw new Error("Unexpected sample rate");
  // Written under a temporary name first, so a half-written file is never read as a chunk.
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, Buffer.from(made.audio.buffer, made.audio.byteOffset, made.audio.byteLength));
  await rename(tmp, file).catch(() => unlink(tmp).catch(() => {}));
  return made;
}
if (WARM) {
  for (const scene of Array.isArray(lesson.scenes) ? lesson.scenes : []) {
    if (typeof scene?.narration !== "string" || !/[.?!]/.test(scene.narration)) continue;
    for (const part of chunks(scene.narration)) await voice(part);
  }
  process.exit(0);
}
// Chunks not used for two days are removed, so the cache stays small.
for (const f of await readdir(CACHE)) { const p = path.join(CACHE, f); if (Date.now() - (await stat(p)).mtimeMs > 2 * 864e5) await unlink(p).catch(() => {}); }
let recorded = 0, reused = 0;

const trim = (a, rate) => {
  let i = 0, j = a.length - 1;
  while (i < j && Math.abs(a[i]) < 0.01) i++;
  while (j > i && Math.abs(a[j]) < 0.01) j--;
  const pad = Math.round(rate * 0.04);
  return a.slice(Math.max(0, i - pad), Math.min(a.length, j + pad));
};

let rate = 24000, t = LEAD_IN;
const pieces = [new Float32Array(Math.round(rate * LEAD_IN))];
const silence = (s) => { pieces.push(new Float32Array(Math.round(rate * s))); t += Math.round(rate * s) / rate; };
const scenes = [];
for (const scene of lesson.scenes) {
  const start = scenes.length ? t : 0, lines = [];
  const all = sentences(scene.narration);
  const parts = chunks(scene.narration);
  for (const [n, part] of parts.entries()) {
    const count = sentences(part).length;
    const own = all.slice(lines.length, lines.length + count);
    const made = await voice(part);
    if (made.cached) reused++; else recorded++;
    const audio = trim(made.audio, rate);
    const starts = sentenceStarts(audio, rate, sentences(part));
    const length = audio.length / rate;
    own.forEach((text, i) => lines.push({ text, start: t + starts[i], end: t + (starts[i + 1] ?? length) }));
    pieces.push(audio);
    t += length;
    if (n < parts.length - 1) silence(BETWEEN_CHUNKS);
  }
  silence(AFTER(scene, lesson.scenes.indexOf(scene), lesson.scenes));
  scenes.push({ id: scene.id, start, end: t, lines });
}
const round = (_, v) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v);
await mkdir(path.join(ROOT, "audio"), { recursive: true });
await writeFile(path.join(ROOT, "audio", `${LESSON}.wav`), joinWav([Float32Array.from(pieces.flatMap((p) => [...p]))], rate, 0, false).wav);
await writeFile(path.join(DIR, "timing.json"), JSON.stringify({ voice: VOICE, duration: t, scenes }, round, 1));
console.log(`Voice: ${recorded} chunk(s) recorded, ${reused} reused from the cache.`);
for (const s of scenes) { console.log(`\n${s.id}  ${s.start.toFixed(1)}-${s.end.toFixed(1)}`); for (const l of s.lines) console.log(`  ${l.start.toFixed(2)}-${l.end.toFixed(2)}  ${l.text}`); }
