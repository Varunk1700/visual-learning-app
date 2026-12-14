// Live playback: one self-contained HTML file that draws a "pro" lesson in real
// time while its narration plays, instead of a rendered video. The phone loads it
// in a web view next to <id>.m4a. Nothing is fetched: the drawing code and the
// lesson's data are written into the page, so it also works from a file:// URL
// (where browsers refuse to load module files).
//
// The page is driven from outside through window.live:
//   live.play(), live.pause(), live.seek(seconds), live.rate = 1.25
// and reports { t, playing, ended } about ten times a second to
// window.webkit.messageHandlers.live (the iPhone app), or to the parent page
// when it is shown in an iframe (the web app).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** A module's source without its import lines and "export" keywords, to paste into one script. */
export function inline(source) {
  return source
    .replace(/^import\s[^;]+;\s*$/gm, "")
    .replace(/^export\s+(?=(async\s+)?function|const|let|class)/gm, "");
}

/** JSON that is safe inside a <script> element. */
const embed = (value) => JSON.stringify(value).replace(/</g, "\\u003c");

/** The page for one lesson. `audio` is the narration's file name, next to the page. */
export async function liveHtml({ lesson, timing, board, audio }) {
  const files = { pro: ["scheduling.mjs", "pro.mjs"], scenes: ["scenecheck.mjs", "machines.mjs", "science.mjs", "nature.mjs", "scenes.mjs"] }[board.style];
  if (!files) throw new Error(`Only "pro" and "scenes" lessons can play live; this one is "${board.style}"`);
  const src = async (name) => inline(await readFile(path.join(ROOT, "src", name), "utf8"));
  const code = (await Promise.all(files.map(src))).join("\n");
  if (/\bimport\b\s*\(|\bfetch\s*\(/.test(code)) throw new Error("The live page must not load anything at run time");
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>${lesson.title.replace(/[<&]/g, "")}</title>
<style>
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; -webkit-user-select: none; user-select: none; }
  #stage { position: relative; width: 100%; height: 100%; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
</style>
<div id="stage"></div>
<audio id="voice" src="${encodeURI(audio)}" preload="auto" playsinline></audio>
<script type="module">
${code}

const lesson = ${embed(lesson)}, timing = ${embed(timing)}, board = ${embed(board)};
const scene = build(document.getElementById("stage"), board, timing, lesson, { show: false });
const voice = document.getElementById("voice");
const report = window.webkit?.messageHandlers?.live
  ?? (window.parent !== window ? { postMessage: (m) => window.parent.postMessage({ live: m }, location.origin === "null" ? "*" : location.origin) } : null);
let shown = -1, lastReport = 0;

// Draw only when the time has moved, so a paused lesson costs nothing.
function frame(now) {
  const t = Math.min(voice.currentTime, scene.duration);
  if (Math.abs(t - shown) > 0.001) { scene.seekTo(t); shown = t; }
  if (report && now - lastReport > 100) {
    lastReport = now;
    report.postMessage({ t, playing: !voice.paused, ended: voice.ended });
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.live = {
  duration: scene.duration,
  play: () => voice.play().then(() => true, (e) => String(e)),
  pause: () => voice.pause(),
  seek: (t) => { voice.currentTime = Math.max(0, Math.min(t, scene.duration)); },
  get time() { return voice.currentTime; },
  get rate() { return voice.playbackRate; },
  set rate(r) { voice.playbackRate = Math.max(0.5, Math.min(2, Number(r) || 1)); },
};
document.addEventListener("click", () => (voice.paused ? voice.play() : voice.pause()));
</script>
`;
}
