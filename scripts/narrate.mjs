// Records the whole lesson with one Kokoro voice and writes the exact start
// time of every sentence to lessons/<id>/timing.json. The animation reads that file.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "@huggingface/transformers";
import { KokoroTTS } from "kokoro-js";
import { chunks, joinWav, sentences, sentenceStarts } from "../src/speech.mjs";
import { readFile } from "node:fs/promises";

const arg = process.argv.indexOf("--lesson");
const LESSON = arg > 0 ? process.argv[arg + 1] : "cpu-scheduling";
if (!/^[a-z0-9-]+$/.test(LESSON)) throw new Error("Bad lesson id");

const VOICE = "af_heart", SPEED = 0.95;
const LEAD_IN = 0.7, BETWEEN_CHUNKS = 0.35;
// Extra quiet after a scene, so the picture can finish and the idea can land.
// Lessons may list their own pauses in lesson.pauses; otherwise 1.2 s, and 2.5 s at the end.
const AFTER = (scene, i, all) => lesson.pauses?.[scene.id] ?? (i === all.length - 1 ? 2.5 : 1.2);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "lessons", LESSON);
const lesson = JSON.parse(await readFile(path.join(DIR, "lesson.json"), "utf8"));
env.cacheDir = path.join(ROOT, "models");
const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "fp32", device: "cpu" });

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
    const made = await tts.generate(part, { voice: VOICE, speed: SPEED });
    if (made.sampling_rate !== rate) throw new Error("Unexpected sample rate");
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
for (const s of scenes) { console.log(`\n${s.id}  ${s.start.toFixed(1)}-${s.end.toFixed(1)}`); for (const l of s.lines) console.log(`  ${l.start.toFixed(2)}-${l.end.toFixed(2)}  ${l.text}`); }
