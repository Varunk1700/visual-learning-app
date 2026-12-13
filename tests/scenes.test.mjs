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

test("science kinds: the circuit, motor, heart and orbit demo passes, and wrong data is sent back", () => {
  const sr = (f) => JSON.parse(readFileSync(`lessons/science-demo/${f}`, "utf8"));
  const sl = sr("lesson.json"), sb = sr("storyboard.json");
  assert.deepEqual(sb.scenes.map((s) => s.kind), ["circuit", "circuit", "motor", "motor", "heart", "orbit"]);
  assert.deepEqual(checkScenes(sb, sl, linesOf(sl)), []);
  const bad = structuredClone(sb);
  bad.scenes[0].data.loads[0].kind = "diode";
  bad.scenes[0].data.arrangement = "mixed";
  bad.scenes[2].data.parts[0].id = "slip_rings"; // a motor has a commutator, not slip rings
  bad.scenes[4].data.parts[0].id = "left_lung";
  bad.scenes[5].data.bodies[0].e = 0.99;
  const p = checkScenes(bad, sl, linesOf(sl)).join("\n");
  assert.match(p, /kind is "bulb" or "resistor"/);
  assert.match(p, /arrangement is "series" or "parallel"/);
  assert.match(p, /a motor has no slip_rings/);
  assert.match(p, /parts\[0\]: id is one of right_atrium/);
  assert.match(p, /e is a number from 0 to 0.9/);
});

test("science kinds: the code does the circuit and orbit arithmetic", () => {
  const series = computed({ kind: "circuit", data: { voltage: 12, arrangement: "series", loads: [{ ohms: 6 }, { ohms: 18 }] } });
  assert.equal(series.R, 24);
  assert.equal(series.I, 0.5);
  assert.deepEqual(series.loads.map((l) => [l.V, l.P]), [[3, 1.5], [9, 4.5]]);
  const par = computed({ kind: "circuit", data: { voltage: 6, arrangement: "parallel", loads: [{ ohms: 3 }, { ohms: 6 }] } });
  assert.equal(par.R, 2);
  assert.equal(par.I, 3);
  assert.deepEqual(par.loads.map((l) => l.I), [2, 1]);
  const planets = computed({ kind: "orbit", data: { unit: "AU", bodies: [{ a: 1 }, { a: 4 }] } });
  assert.deepEqual(planets.periods, [1, 8]);
  assert.deepEqual(planets.periodText, ["1 year", "8 years"]);
  const iss = computed({ kind: "orbit", data: { unit: "km", bodies: [{ a: 6771 }, { a: 42164 }] } });
  assert.match(iss.periodText[0], /^9[0-9](\.\d+)? minutes$/); // the ISS: about 92 minutes
  assert.match(iss.periodText[1], /^23\.9\d* hours$/); // geostationary: one sidereal day
});

test("a number is accepted however a narrator says it: with 'and', or as words for a label's number", () => {
  assert.ok(sayings(5040).includes("five thousand and forty"));
  assert.ok(sayings(1050).includes("one thousand and fifty"));
  assert.ok(sayings(0.8).includes("eight-tenths") && sayings(-0.8).includes("eight tenths") && sayings(0.1).includes("one-tenth"));
  // A highlighted label "0.2" is what a sentence saying "zero point two" talks about.
  const b = copy(), vs = sceneOf(b, "vs");
  vs.data.right.items[0].text = "Each turn: 0.2 s";
  const l = structuredClone(lesson);
  l.scenes.find((s) => s.id === "vs").narration = l.scenes.find((s) => s.id === "vs").narration.replace("Round robin gives every job a short turn.", "Here every job runs for zero point two seconds at a go.");
  assert.deepEqual(checkScenes(b, l, linesOf(l)).filter((p) => p.includes("doesn't talk about")), []);
});

test("an item in a comparison is named by its side's title too", () => {
  const b = copy();
  sceneOf(b, "vs").data.right.items[0].text = "Fair to all";
  assert.deepEqual(problems(b), [], "\"Round robin\" in the sentence names the Round-Robin side");
});

test("real-kind rules: nature kinds validate, themes are checked, and every THEMES name is listed", async () => {
  const { checkScenes, THEME_NAMES, REAL_KINDS, BOX_KINDS, KINDS, computed } = await import("../src/scenecheck.mjs");
  const { THEMES, themeOf } = await import("../src/scenes.mjs");
  assert.deepEqual(Object.keys(THEMES).sort(), [...THEME_NAMES].sort());
  for (const k of [...REAL_KINDS, ...BOX_KINDS]) assert.ok(KINDS.includes(k), k);
  const r = (f) => JSON.parse(readFileSync(`lessons/nature-demo/${f}`, "utf8"));
  const lesson = r("lesson.json"), board = r("storyboard.json");
  const lines = linesOf;
  assert.deepEqual(checkScenes(board, lesson, lines(lesson)), []);
  assert.match(checkScenes({ ...board, theme: "neon" }, lesson, lines(lesson))[0], /storyboard.theme/);
  const bad = structuredClone(board); bad.scenes[0].data.parts.push({ id: "helicase" });
  assert.ok(checkScenes(bad, lesson, lines(lesson)).some((p) => /only in "replication"/.test(p)));
  assert.equal(Math.round(computed({ kind: "pendulum", data: { length: 1, amplitude: 10 } }).period * 100) / 100, 2.01);
  assert.equal(computed({ kind: "wave", data: { frequency: 500, wavelength: 0.68 } }).speed, 340);
  assert.equal(themeOf({ theme: "ember" }, {}).name, "ember");
  assert.equal(themeOf({}, { title: "Same title" }).name, themeOf({}, { title: "Same title" }).name);
});
