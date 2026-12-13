// Local repair of storyboard bookkeeping: only fixes with one right answer; nothing is deleted or reworded.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkScenes } from "../src/scenecheck.mjs";
import { linesOf } from "../src/storyboard.mjs";
import { repairCues, normalId } from "../src/cuerepair.mjs";

const read = (f) => JSON.parse(readFileSync(`lessons/kinds-demo/${f}`, "utf8"));
const lesson = read("lesson.json"), board = read("storyboard.json");
const problems = (b) => checkScenes(b, lesson, linesOf(lesson));
const leaf = (b) => b.scenes.find((s) => s.id === "leaf");
const words = (b) => JSON.stringify(b.scenes.map((s) => [s.data, s.cues.length])).match(/"(label|note|text|title)":"[^"]*"/g);

test("a storyboard that passes is left exactly as it is", () => {
  const b = structuredClone(board);
  assert.deepEqual(repairCues(b, lesson), []);
  assert.deepEqual(b, board);
});

test("an id in the wrong form gets its normal form, and the cues and links that used it follow", () => {
  const b = structuredClone(board), s = leaf(b);
  s.data.nodes[2].id = "Carbon Dioxide";
  s.data.links[2].from = "Carbon Dioxide";
  s.cues[2] = { show: ["Carbon Dioxide", "sugar"], focus: "Carbon Dioxide" };
  assert.ok(problems(b).length > 0);
  const repairs = repairCues(b, lesson);
  assert.deepEqual(repairs, [{ scene: "leaf", kind: "id-format", from: "Carbon Dioxide", to: "carbon_dioxide", references: 3 }]);
  assert.equal(s.data.links[2].from, "carbon_dioxide");
  assert.deepEqual(s.cues[2], { show: ["carbon_dioxide", "sugar"], focus: "carbon_dioxide" });
  assert.deepEqual(problems(b), []);
  assert.deepEqual(words(b), words(board), "no label, note or text is changed");
});

test("an id is not renamed when its normal form would clash with another item", () => {
  const b = structuredClone(board), s = leaf(b);
  s.data.nodes[2].id = "Water"; // "water" already exists
  assert.deepEqual(repairCues(b, lesson), []);
  assert.equal(s.data.nodes[2].id, "Water");
});

test("a cue that names an item by another spelling of its id points at that item", () => {
  const b = structuredClone(board), s = leaf(b);
  s.cues[0] = { show: ["Light", "CHL"], focus: "Light" };
  const repairs = repairCues(b, lesson);
  assert.deepEqual(repairs.map((r) => `${r.kind} ${r.field} ${r.from}->${r.to}`), ["cue-id show Light->light", "cue-id show CHL->chl", "cue-id focus Light->light"]);
  assert.deepEqual(s.cues[0], { show: ["light", "chl"], focus: "light" });
  assert.deepEqual(problems(b), []);
});

test("an unknown id with no matching item is left for the writer, not deleted", () => {
  const b = structuredClone(board), s = leaf(b);
  s.cues[0].show.push("roots");
  assert.deepEqual(repairCues(b, lesson), []);
  assert.deepEqual(s.cues[0].show, ["light", "chl", "roots"]);
  assert.match(problems(b).join("\n"), /"roots" is not an id/);
});

test("a highlight moves only when the sentence names exactly one item", () => {
  let b = structuredClone(board);
  leaf(b).cues[1].focus = "sugar"; // sentence 2 is about water, and names nothing else
  assert.match(problems(b).join("\n"), /doesn't talk about it/);
  assert.deepEqual(repairCues(b, lesson), [{ scene: "leaf", kind: "focus-moved", cue: 1, from: "sugar", to: "water" }]);
  assert.deepEqual(problems(b), []);

  b = structuredClone(board);
  leaf(b).cues[0].focus = "sugar"; // sentence 1 names both the light and the chloroplast: no single answer
  assert.deepEqual(repairCues(b, lesson), []);
  assert.equal(leaf(b).cues[0].focus, "sugar");
  assert.match(problems(b).join("\n"), /doesn't talk about it/);
});

test("normal ids", () => {
  assert.equal(normalId("Spark Plug"), "spark_plug");
  assert.equal(normalId("  CO2 (gas) "), "co2_gas");
  assert.equal(normalId("---"), "");
});

test("powers written as signs count as their words: T² is 'squared', a³ is 'cubed'", async () => {
  const { shares } = await import("../src/scenecheck.mjs");
  assert.ok(shares("3. T² = (4π²/GM)a³", "Orbital period squared scales directly with the semi-major axis cubed."));
  assert.ok(!shares("3. T² = (4π²/GM)a³", "Planets sweep equal areas in equal times."));
});

test("as a last step, a highlight that still doesn't match is taken off and its item shown instead", () => {
  const lesson = { scenes: [{ id: "recap", narration: "Planets move on ellipses. Their speed changes along the way. Bigger orbits take longer." }] };
  const board = { style: "scenes", scenes: [{ id: "recap", kind: "list", data: { items: [
    { id: "a", text: "Ellipses" }, { id: "b", text: "Speed" }, { id: "c", text: "Zeta factor" }] },
    cues: [{ show: ["a"], focus: "a" }, { show: ["b"], focus: "b" }, { focus: "c" }] }] };
  const lines = linesOf(lesson);
  assert.ok(checkScenes(board, lesson, lines).some((p) => p.includes('"c" is highlighted')));
  assert.equal(repairCues(structuredClone(board), lesson).length, 0, "not without dropFocus");
  const r = repairCues(board, lesson, { dropFocus: true });
  assert.deepEqual(r, [{ scene: "recap", kind: "focus-dropped", cue: 2, from: "c" }]);
  assert.deepEqual(board.scenes[0].cues[2], { show: ["c"] });
  assert.deepEqual(checkScenes(board, lesson, lines), []);
});
