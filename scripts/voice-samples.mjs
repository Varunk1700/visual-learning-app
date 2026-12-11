// Records the same lines in several Kokoro voices. Runs on this PC; the model
// (Apache 2.0) is downloaded once from Hugging Face into models/.
import { mkdir, writeFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ffmpeg from "ffmpeg-static";
import { env } from "@huggingface/transformers";
import { KokoroTTS } from "kokoro-js";
import { chunks, joinWav } from "../src/speech.mjs";
import lesson from "../lessons/tlb-miss/lesson.json" with { type: "json" };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
env.cacheDir = path.join(ROOT, "models");
const out = path.join(ROOT, "out", "voices");
await mkdir(out, { recursive: true });

const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "fp32", device: "cpu" });
const text = ["question", "hit"].map((id) => lesson.scenes.find((s) => s.id === id).narration).join(" ");

for (const voice of ["af_heart", "af_bella", "am_michael"]) {
  const started = Date.now();
  const parts = [];
  for (const line of chunks(text)) parts.push(await tts.generate(line, { voice, speed: 0.95 }));
  const { wav, seconds } = joinWav(parts.map((p) => p.audio), parts[0].sampling_rate);
  // Bring every voice to the same loudness, so the louder one doesn't win.
  const raw = path.join(out, `${voice}.wav`);
  await writeFile(raw, wav);
  const heard = spawnSync(ffmpeg, ["-hide_banner", "-i", raw, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const gain = -18 - Number(heard.match(/I:\s+(-[\d.]+) LUFS(?![\s\S]*I:\s+-)/)[1]);
  const made = spawnSync(ffmpeg, ["-y", "-loglevel", "error", "-i", raw, "-af", `volume=${gain}dB,alimiter=limit=0.89:level=false`, "-ar", "48000", "-b:a", "192k", path.join(out, `${voice}.mp3`)], { encoding: "utf8" });
  if (made.status !== 0) throw new Error(made.stderr);
  await rm(raw);
  console.log(`${voice}: ${seconds.toFixed(1)} s of audio, made in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}
