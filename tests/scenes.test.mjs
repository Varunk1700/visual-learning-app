// The storyboard format for any subject: the checker, and the arithmetic the code does itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkScenes, evaluate, formatNumber, sayings, computed } from "../src/scenecheck.mjs";
import { linesOf } from "../src/storyboard.mjs";

const read = (f) => JSON.parse(readFileSync(`lessons/kinds-demo/${f}`, "utf8"));
const lesson = read("lesson.json"), board = read("storyboard.json");
const copy = () => structuredClone(board);
const problems = (b) => checkScenes(b, lesson, linesOf(lesson));
const sceneOf = (b, id) => b.scenes.find((s) => s.id === id);

test("the demo lesson uses every kind and passes", () => {
  assert.deepEqual([...new Set(board.scenes.map((s) => s.kind))].sort(), ["chart", "compare", "cycle", "equation", "flow", "forces", "gears", "list", "network", "parts", "timeline", "title"]);
  assert.deepEqual(problems(board), []);
});

test("arithmetic is parsed, never run as code", () => {
  assert.equal(evaluate("m * a", { m: 2, a: 3 }), 6);
  assert.equal(evaluate("(v - u) / t", { v: 20, u: 5, t: 3 }), 5);
  assert.equal(evaluate("2 ^ 3 ^ 2", {}), 512);
  assert.equal(evaluate("-x + 4", { x: 1 }), 3);
  assert.throws(() => evaluate("process.exit()", {}), /not a number or a symbol/);
  assert.throws(() => evaluate("m * (a", { m: 1, a: 1 }), /bracket/);
  assert.throws(() => evaluate("1 / 0", {}), /finite/);
});

test("numbers are written and said the way people do", () => {
  assert.equal(formatNumber(2.5), "2.5");
  assert.equal(formatNumber(1000 / 3), "333");
  assert.ok(sayings(45).includes("forty-five"));
  assert.ok(sayings(2.5).includes("two point five"));
  assert.ok(sayings(1200).includes("one thousand two hundred"));
});

test("gear speeds, ratio and net force come from the code", () => {
  assert.deepEqual(computed(sceneOf(board, "gearsx")), { rpm: [3000, 1000], ratio: 3 });
  assert.deepEqual(computed(sceneOf(board, "push")), { x: 5, y: 0, accel: 2.5 });
});

test("a worked example whose result the narration doesn't say is sent back", () => {
  const b = copy();
  sceneOf(b, "newton").data.example.values[1].value = 4; // 2 x 4 = 8, but the narration says six
  assert.match(problems(b).join("\n"), /works out to 8 N; the narration of this scene must say that result/);
});

test("cues must match the sentences and name real items", () => {
  let b = copy();
  sceneOf(b, "leaf").cues.pop();
  assert.match(problems(b).join("\n"), /exactly one per sentence/);
  b = copy();
  sceneOf(b, "leaf").cues[0].show.push("roots");
  assert.match(problems(b).join("\n"), /"roots" is not an id/);
  b = copy();
  sceneOf(b, "leaf").cues[0].focus = "sugar"; // sentence 1 is about light, not glucose
  assert.match(problems(b).join("\n"), /doesn't talk about it/);
});

test("kinds keep their limits", () => {
  let b = copy();
  sceneOf(b, "gearsx").data.gears[0].teeth = 4;
  assert.match(problems(b).join("\n"), /teeth is a whole number from 8 to 60/);
  b = copy();
  sceneOf(b, "gantt").data.segments[1].start = 2; // overlaps the first
  assert.match(problems(b).join("\n"), /overlap/);
  b = copy();
  sceneOf(b, "push").data.forces[0].direction = "north";
  assert.match(problems(b).join("\n"), /direction is left, right, up or down/);
  b = copy();
  sceneOf(b, "hook").kind = "hologram";
  assert.match(problems(b).join("\n"), /kind must be one of/);
});

test("machine kinds: the engine and motorcycle demo passes, and wrong part names are sent back", () => {
  const mr = (f) => JSON.parse(readFileSync(`lessons/machines-demo/${f}`, "utf8"));
  const ml = mr("lesson.json"), mb = mr("storyboard.json");
  assert.deepEqual(mb.scenes.map((s) => s.kind), ["gears", "engine", "motorcycle"]);
  assert.deepEqual(checkScenes(mb, ml, linesOf(ml)), []);
  const bad = structuredClone(mb);
  bad.scenes[1].data.parts[0].id = "carburettor";
  bad.scenes[2].data.parts[0].id = "sidecar";
  bad.scenes[2].data.gear = 9;
  const p = checkScenes(bad, ml, linesOf(ml)).join("\n");
  assert.match(p, /parts\[0\]: id is one of spark_plug/);
  assert.match(p, /parts\[0\]: id is one of engine/);
  assert.match(p, /gear is a whole number/);
  const empty = structuredClone(mb);
  empty.scenes[1].data = { parts: [], strokes: [] };
  empty.scenes[1].cues = empty.scenes[1].cues.map(() => ({ show: [], focus: "" }));
  assert.match(checkScenes(empty, ml, linesOf(ml)).join("\n"), /at least one part or stroke/);
});
