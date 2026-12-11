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

test("a vivid hook must show something happening; Bit and every sentence are required too", () => {
  const b = docExample();
  b.beats = b.beats.filter((x) => x.line !== "first.1").map((x) => ({ ...x, do: x.do.filter((a) => !("host" in a) && !(x.line.startsWith("hook") && !("focus" in a))) }));
  const errors = check(b, lesson).join("\n");
  assert.match(errors, /must SHOW something happening/);
  assert.match(errors, /Bit, the host, should appear 2-7 times/);
  assert.match(errors, /Missing: first\.1/);
});

test("counters, timelines and emits are checked", () => {
  const b = docExample();
  b.objects.push({ id: "clock", type: "counter", title: "Clock", value: 0, unit: "ms" }, { id: "gantt", type: "timeline", title: "Who ran", span: 6, unit: "ms" });
  b.beats.push({ line: "first.2", do: [{ show: "clock" }, { show: "gantt" }, { count: "clock", to: 5 }, { segment: "gantt", length: 5, text: "K" }] });
  assert.deepEqual(check(b, lesson), []);
  b.beats.push({ line: "first.2", at: 0.9, do: [{ segment: "gantt", length: 2 }, { count: "queue", to: 1 }, { emit: "mo", text: "toolong" }] });
  const errors = check(b, lesson).join("\n");
  assert.match(errors, /only spans 6; it is full/);
  assert.match(errors, /count needs a counter/);
  assert.match(errors, /1-3 characters/);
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

test("the studio look: no host, no confetti, no face moods; Bit is not required", () => {
  const b = docExample();
  b.style = "studio";
  const errors = check(b, lesson).join("\n");
  assert.match(errors, /no host/);
  assert.match(errors, /no confetti/);
  assert.match(errors, /moods can only be calm, impatient, frozen \(not determined, proud\)/);
  b.beats = b.beats.map((x) => ({ ...x, do: x.do.filter((a) => !("host" in a) && !("burst" in a) && !("mood" in a && !["impatient", "frozen", "calm"].includes(a.is))) })).map((x) => (x.do.length ? x : { ...x, do: [{ tag: "kai", text: "5 pg" }] }));
  assert.deepEqual(check(b, lesson), []);
  b.beats.push({ line: "first.2", do: [{ emit: "kai", text: "♪" }] });
  assert.match(check(b, lesson).join("\n"), /no music notes/);
});
