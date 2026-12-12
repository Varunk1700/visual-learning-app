// The live page draws a "pro" lesson on the phone instead of a rendered video.
// It must be self-contained: a web view loading a file:// page cannot fetch
// module files, so everything it needs is written into the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inline, liveHtml } from "../src/live.mjs";

const read = (id, f) => JSON.parse(readFileSync(`lessons/${id}/${f}`, "utf8"));
const parts = (id) => ({ lesson: read(id, "lesson.json"), timing: read(id, "timing.json"), board: read(id, "storyboard.json"), audio: `${id}.m4a` });

test("inline removes imports and export keywords", () => {
  const out = inline('import { a } from "./a.mjs";\nexport function f() {}\nexport const x = 1;\nconst y = "export function";\n');
  assert.equal(out.trim(), 'function f() {}\nconst x = 1;\nconst y = "export function";');
});

test("the live page for a pro lesson loads nothing at run time", async () => {
  const html = await liveHtml(parts("cpu-scheduling"));
  const script = html.slice(html.indexOf('<script type="module">'));
  assert.doesNotMatch(script, /^\s*import\s/m, "no import lines");
  assert.doesNotMatch(script, /\bfetch\s*\(/, "no fetch");
  assert.match(html, /<audio id="voice" src="cpu-scheduling\.m4a"/);
  assert.match(script, /function build\(/);
  assert.match(script, /function roundRobin\(/);
  assert.ok(!/<\/script>/i.test(script.slice(0, script.lastIndexOf("</script>"))), "the embedded data cannot end the script early");
});

test("only pro and scenes lessons can play live", async () => {
  await assert.rejects(liveHtml(parts("tlb-miss")), /Only "pro" and "scenes" lessons/);
});

test("the live page for a lesson on any subject carries the scene kinds and nothing else", async () => {
  const html = await liveHtml(parts("kinds-demo"));
  const script = html.slice(html.indexOf('<script type="module">'));
  assert.doesNotMatch(script, /^\s*import\s/m);
  assert.doesNotMatch(script, /\bfetch\s*\(/);
  assert.match(script, /function build\(/);
  assert.match(script, /function evaluate\(/);
  assert.match(script, /function machineKinds\(/);
  assert.match(script, /function scienceKinds\(/);
  assert.doesNotMatch(script, /function roundRobin\(/);
});
