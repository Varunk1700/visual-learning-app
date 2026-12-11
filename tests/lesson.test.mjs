import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LESSON, newMachine, access, hex } from "../src/memory.mjs";

const lesson = JSON.parse(readFileSync(new URL("../lessons/tlb-miss/lesson.json", import.meta.url)));
const scene = (id) => lesson.scenes.find((s) => s.id === id);

test("hit: only the TLB is used", () => {
  const r = access(newMachine(), LESSON.hit);
  assert.deepEqual(r.steps, ["tlb-hit"]);
  assert.equal(hex(r.physical, 4), "5A7C");
});

test("miss: page table, TLB update, retry, hit, and no disk", () => {
  const r = access(newMachine(), LESSON.miss);
  assert.deepEqual(r.steps, ["tlb-miss", "read-page-table", "update-tlb", "retry", "tlb-hit"]);
  assert.equal(hex(r.physical, 4), "6A7C");
});

test("fault: disk load, then a second TLB miss before the final hit", () => {
  const r = access(newMachine(), LESSON.fault);
  assert.deepEqual(r.steps, [
    "tlb-miss", "read-page-table", "page-fault", "load-from-disk", "update-page-table", "retry",
    "tlb-miss", "read-page-table", "update-tlb", "retry", "tlb-hit",
  ]);
  assert.equal(hex(r.physical, 4), "DA7C");
});

test("repeating the miss or the fault is a plain hit", () => {
  const m = newMachine();
  for (const a of [LESSON.miss, LESSON.fault]) {
    access(m, a);
    assert.deepEqual(access(m, a).steps, ["tlb-hit"]);
  }
});

test("the starting TLB agrees with the page table", () => {
  for (const { page, frame } of LESSON.tlb) assert.deepEqual(LESSON.pageTable[page], { present: true, frame });
});

test("the script names the pages, frames and results the rules produce", () => {
  for (const id of ["hit", "miss", "fault"]) {
    const { physical } = access(newMachine(), LESSON[id]);
    const page = hex(LESSON[id] >>> 12, 1), frame = hex(physical >>> 12, 1);
    assert.match(scene(id).narration, new RegExp(`page ${page}\\b`, "i"));
    assert.match(scene(id).narration + scene(id).visual, new RegExp(`(frame|green) ${frame}\\b`));
  }
});

test("scenes follow on without gaps and leave time to speak", () => {
  let t = 0;
  for (const s of lesson.scenes) {
    assert.equal(s.start, t, s.id);
    const wpm = s.narration.split(/\s+/).length / ((s.end - s.start) / 60);
    console.log(`${s.id}: ${s.end - s.start}s, ${Math.round(wpm)} words a minute`);
    assert.ok(wpm <= 150, `${s.id} is too fast`);
    t = s.end;
  }
});

test("the quiz has exactly one right answer", () => {
  assert.equal(lesson.quiz.options.filter((o) => o.correct).length, 1);
});

test("every keyword is spoken in the script", () => {
  const spoken = lesson.scenes.map((s) => s.narration).join(" ").toLowerCase();
  for (const { term } of lesson.keywords) assert.ok(spoken.includes(term.toLowerCase()), term);
});

test("the wording stays simple: short sentences", () => {
  for (const s of lesson.scenes) {
    for (const line of s.narration.split(/[.?!]\s*/)) {
      assert.ok(line.split(/\s+/).length <= 21, `Too long: ${line}`);
    }
  }
});
