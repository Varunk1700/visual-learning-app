import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { check } from "../src/storyboard.mjs";
import { checkLesson } from "../src/lessoncheck.mjs";

// A tiny lesson whose sentences match the example in docs/storyboard.md.
const lesson = {
  scenes: [
    { id: "hook", narration: "Mo has one page to print. Why is Mo still waiting?" },
    { id: "first", narration: "Kai prints first. Five pages later, Kai is done. Now Mo can print." },
  ],
};
const docExample = () => JSON.parse(readFileSync(new URL("../docs/storyboard.md", import.meta.url), "utf8").match(/```json\r?\n(\{ "style": "vivid",\r?\n[\s\S]*?)```/)[1]);

test("the vivid example in the format guide passes the checker", () => {
  assert.deepEqual(check(docExample(), lesson), []);
});

test("a vivid storyboard needs a hook headline, Bit, and a beat on every sentence", () => {
  const b = docExample();
  b.beats = b.beats.filter((x) => x.line !== "first.1").map((x) => ({ ...x, do: x.do.filter((a) => !("headline" in a) && !("host" in a)) }));
  const errors = check(b, lesson).join("\n");
  assert.match(errors, /must show a headline/);
  assert.match(errors, /Bit, the host, must appear/);
  assert.match(errors, /Missing: first\.1/);
});

test("queues are followed beat by beat: no leaving an empty line, no joining twice", () => {
  const b = docExample();
  b.beats.push({ line: "first.2", do: [{ dequeue: "queue" }] });
  b.beats.push({ line: "first.2", do: [{ enqueue: "queue", who: "kai" }, { enqueue: "queue", who: "kai" }] });
  const errors = check(b, lesson).join("\n");
  assert.match(errors, /line "queue" is empty here/);
  assert.match(errors, /"kai" is already in line "queue"/);
});

test("characters can only stand on spots, not inside tables", () => {
  const b = docExample();
  b.objects.push({ id: "jobs", type: "table", title: "Jobs", columns: ["Job", "Pages"], rows: [["K", "5"]] });
  b.beats.push({ line: "first.2", do: [{ show: "jobs" }, { move: "mo", to: "jobs" }] });
  assert.match(check(b, lesson).join("\n"), /only works for a spot/);
});

test("new lessons must open with a short hook, not a greeting", () => {
  const tlb = JSON.parse(readFileSync(new URL("../lessons/tlb-miss/lesson.json", import.meta.url)));
  assert.match(checkLesson(tlb, { hook: true }).join(), /id "hook"/);
  tlb.scenes.unshift({ id: "hook", title: "Hook", visual: "Two characters stare at one CPU.", narration: "Today we will learn about memory." });
  tlb.scenes = tlb.scenes.slice(0, 8);
  assert.match(checkLesson(tlb, { hook: true }).join(), /grab attention/);
});
