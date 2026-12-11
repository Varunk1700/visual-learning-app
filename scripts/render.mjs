// Opens the lesson in a hidden Edge window, steps it frame by frame, and joins
// the frames and the recorded voice into an MP4.
//   node scripts/render.mjs                  full video, captions in the picture
//   node scripts/render.mjs --clean          same without captions (for the app)
//   node scripts/render.mjs --at 5,12.5,40   PNG stills at those seconds
//   add --lesson <id> for a lesson other than tlb-miss
//   vivid lessons also get sound effects and a music loop (--no-music to leave it out)
//   --until 20                               only the first 20 seconds (for timing tests)
//   --screenshots                            force the slow screenshot path
// Lessons drawn on one canvas ("pro") are encoded to H.264 inside the browser
// with WebCodecs, usually on the GPU, and ffmpeg only adds the sound. Others are
// captured screenshot by screenshot, which is several times slower.
import http from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import ffmpeg from "ffmpeg-static";
import { effects, music, wav } from "../src/sfx.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "out"), FPS = 30;
const TYPES = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".json": "application/json" };
const clean = process.argv.includes("--clean");
const still = process.argv.indexOf("--at");
const arg = process.argv.indexOf("--lesson");
const untilArg = process.argv.indexOf("--until");
const LESSON = arg > 0 ? process.argv[arg + 1] : "tlb-miss";
if (!/^[a-z0-9-]+$/.test(LESSON)) throw new Error("Bad lesson id");

const server = http.createServer(async (req, res) => {
  const file = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(ROOT + path.sep)) return res.writeHead(403).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" }).end(body);
  } catch { res.writeHead(404).end(); }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch({ channel: "msedge", args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11"] });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(m.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/src/index.html?lesson=${LESSON}${clean ? "&captions=0" : ""}`);
  await page.waitForFunction(() => window.lesson, null, { timeout: 30000 }).catch(() => { throw new Error("Lesson did not load: " + problems.join("; ")); });
  const { duration, gpu, style, sfx } = await page.evaluate(() => ({ duration: lesson.duration, gpu: lesson.gpu, style: lesson.style, sfx: lesson.sfx }));
  console.log(`Lesson ${LESSON} (${style}), ${duration.toFixed(1)} s | GPU: ${gpu}`);
  await mkdir(OUT, { recursive: true });
  const shoot = async (t, options) => { await page.evaluate((x) => lesson.seekTo(x), t); return page.screenshot(options); };
  if (still > 0) {
    for (const t of process.argv[still + 1].split(",")) await writeFile(path.join(OUT, `at-${Number(t).toFixed(2).padStart(6, "0")}.png`), await shoot(Number(t), { type: "png" }));
  } else {
    const file = path.join(OUT, clean ? `${LESSON}-clean.mp4` : `${LESSON}.mp4`);
    const voice = path.join(ROOT, "audio", `${LESSON}.wav`);
    let audio = ["-i", voice, "-af", "volume=4.5dB,alimiter=limit=0.89:level=false"];
    if (style === "vivid" || style === "studio") {
      // Effects under the voice, and music that ducks whenever the voice speaks.
      const fx = path.join(OUT, `${LESSON}-sfx.wav`), bed = path.join(OUT, `${LESSON}-music.wav`);
      await writeFile(fx, wav(effects(sfx, duration + 1)));
      await writeFile(bed, wav(process.argv.includes("--no-music") ? new Float32Array(48000) : music(duration + 1)));
      console.log(`${sfx.length} sound cues`);
      audio = ["-i", voice, "-i", fx, "-i", bed, "-filter_complex",
        "[1:a]aresample=48000,volume=4.5dB,asplit=2[v][key];[3:a][key]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=350[m];" +
        "[v][2:a][m]amix=inputs=3:normalize=0:duration=first:weights=1 0.4 0.6,alimiter=limit=0.89:level=false[a]", "-map", "0:v", "-map", "[a]"];
    }
    const seconds = untilArg > 0 ? Math.min(duration, Number(process.argv[untilArg + 1])) : duration;
    const total = Math.ceil(seconds * FPS), started = Date.now();
    const fast = !process.argv.includes("--screenshots") && await page.evaluate(() => Boolean(lesson.canvas && window.VideoEncoder));
    if (fast) {
      const h264 = spawn(ffmpeg, ["-y", "-loglevel", "error", "-fflags", "+genpts", "-r", String(FPS), "-f", "h264", "-i", "-", ...audio,
        "-c:v", "copy", "-bsf:v", "h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=1",
        "-ar", "48000", "-c:a", "aac", "-b:a", "160k", "-t", String(seconds), "-movflags", "+faststart", file], { stdio: ["pipe", "inherit", "inherit"] });
      const closed = once(h264, "close");
      await page.exposeFunction("sendVideo", (b64) => { h264.stdin.write(Buffer.from(b64, "base64")); });
      const how = await page.evaluate(async ({ fps, total }) => {
        const config = { codec: "avc1.640028", width: 1920, height: 1080, bitrate: 10_000_000, framerate: fps, avc: { format: "annexb" }, hardwareAcceleration: "prefer-hardware" };
        if (!(await VideoEncoder.isConfigSupported(config)).supported) config.hardwareAcceleration = "no-preference";
        let pending = [], failed = null;
        const encoder = new VideoEncoder({ output: (chunk) => { const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b); pending.push(b); }, error: (e) => (failed = e) });
        encoder.configure(config);
        const send = async () => {
          if (!pending.length) return;
          const all = new Uint8Array(pending.reduce((n, b) => n + b.length, 0));
          let o = 0; for (const b of pending) { all.set(b, o); o += b.length; }
          pending = [];
          let bin = ""; for (let i = 0; i < all.length; i += 0x8000) bin += String.fromCharCode(...all.subarray(i, i + 0x8000));
          await window.sendVideo(btoa(bin));
        };
        for (let i = 0; i < total; i++) {
          if (failed) throw failed;
          lesson.seekTo(i / fps);
          const frame = new VideoFrame(lesson.canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
          encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
          frame.close();
          while (encoder.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 1));
          if (pending.length >= 60) await send();
        }
        await encoder.flush(); await send();
        if (failed) throw failed;
        return config.hardwareAcceleration;
      }, { fps: FPS, total });
      h264.stdin.end();
      const [code] = await closed;
      if (code !== 0) throw new Error(`ffmpeg failed with code ${code}`);
      console.log(`${total} frames in ${((Date.now() - started) / 1000).toFixed(1)} s (in-browser H.264, ${how}) -> ${path.relative(ROOT, file)}`);
    } else {
    const enc = spawn(ffmpeg, ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-", ...audio,
      "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p",
      "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
      "-ar", "48000", "-c:a", "aac", "-b:a", "160k", "-t", String(seconds), "-shortest", "-movflags", "+faststart", file],
      { stdio: ["pipe", "inherit", "inherit"] });
    const closed = once(enc, "close");
    for (let i = 0; i < total; i++) if (!enc.stdin.write(await shoot(i / FPS, { type: "jpeg", quality: 96 }))) await once(enc.stdin, "drain");
    enc.stdin.end();
    const [code] = await closed;
    if (code !== 0) throw new Error(`ffmpeg failed with code ${code}`);
    console.log(`${total} frames in ${((Date.now() - started) / 1000).toFixed(0)} s (screenshots) -> ${path.relative(ROOT, file)}`);
    }
  }
  if (problems.length) console.log("Page messages:", [...new Set(problems)].join("\n"));
} finally {
  await browser.close();
  server.close();
}
