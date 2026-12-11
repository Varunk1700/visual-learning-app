import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { check, parseRef, beatTime } from "../src/storyboard.mjs";
import { LESSON, hex, access, newMachine } from "../src/memory.mjs";

const dir = new URL("../lessons/", import.meta.url);
const read = (id, name) => JSON.parse(readFileSync(new URL(`${id}/${name}`, dir)));
const lessons = readdirSync(dir).filter((id) => existsSync(new URL(`${id}/storyboard.json`, dir)));

test("every lesson's storyboard passes the checker", () => {
  assert.ok(lessons.length >= 1);
  for (const id of lessons) assert.deepEqual(check(read(id, "storyboard.json"), read(id, "lesson.json")), [], id);
});

test("every beat lands inside the narration", () => {
  for (const id of lessons) {
    const timing = read(id, "timing.json");
    for (const b of read(id, "storyboard.json").beats ?? []) {
      const t = beatTime(b, timing);
      assert.ok(t >= 0 && t <= timing.duration, `${id} ${b.line}`);
    }
  }
});

test("references are read the way the format describes", () => {
  assert.deepEqual(parseRef("tlb.row[2].left"), { id: "tlb", row: 2, side: "left" });
  assert.deepEqual(parseRef("addr[1-3]"), { id: "addr", index: 1, to: 3 });
  assert.deepEqual(parseRef("recap.row[1].step[0]"), { id: "recap", row: 1, step: 0 });
  assert.equal(parseRef("tlb.row[x]"), null);
  assert.equal(parseRef("alert(1)"), null);
});

test("the checker explains mistakes a model is likely to make", () => {
  const lesson = read("tlb-miss", "lesson.json");
  const board = read("tlb-miss", "storyboard.json");
  const broken = structuredClone(board);
  broken.beats[0].line = "hit.99";
  broken.beats[1].do.push({ move: "tlb.row[9]", to: "nowhere" }, { fly: "tlb" }, { show: "tlb", hide: "tlb" });
  broken.objects.push({ id: "tlb", type: "table" }, { id: "x", type: "cloud" });
  const errors = check(broken, lesson).join("\n");
  for (const words of ['line "hit.99"', "tlb has only 6 rows", 'no object called "nowhere"', "exactly one of", "used twice", 'unknown type "cloud"'])
    assert.ok(errors.includes(words), `expected: ${words}\n${errors}`);
  assert.deepEqual(check(null, lesson).length, 1);
});

test("the TLB storyboard shows the numbers the address rules produce", () => {
  const objects = Object.fromEntries(read("tlb-miss", "storyboard.json").objects.map((o) => [o.id, o]));
  assert.deepEqual(objects.tlb.rows, LESSON.tlb.map(({ page, frame }) => [hex(page, 1), hex(frame, 1)]));
  assert.deepEqual(objects.pt.rows, Object.entries(LESSON.pageTable).map(([p, e]) => [hex(+p, 1), e.present ? hex(e.frame, 1) : "disk"]));
  // Each address's answer token must be the frame the rules compute, in lesson order.
  const machine = newMachine();
  for (const [addr, token] of [["addr1", "f5"], ["addr2", "f6"], ["addr3", "fD"]]) {
    const { physical } = access(machine, parseInt(objects[addr].cells.join(""), 16));
    assert.equal(objects[token].text, hex(physical >>> 12, 1), `${addr} -> ${token}`);
  }
});
