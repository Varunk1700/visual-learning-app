import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fcfs, roundRobin, stats, usefulFraction } from "../src/scheduling.mjs";

const board = JSON.parse(readFileSync(new URL("../lessons/round-robin/storyboard.json", import.meta.url)));
const lesson = JSON.parse(readFileSync(new URL("../lessons/round-robin/lesson.json", import.meta.url)));
const say = (id) => lesson.scenes.find((s) => s.id === id).narration;
const { processes, quantum, switchCost } = board.data;

test("the processes are the ones the narration describes", () => {
  assert.deepEqual(processes.map((p) => p.burst), [7, 2, 4]);
  assert.match(say("problem"), /P1 needs seven milliseconds, P2 needs two, and P3 needs four/);
  assert.equal(quantum, 3);
  assert.match(say("demonstration"), /quantum of three milliseconds/);
});

test("FCFS: P2 and P3 wait seven and nine milliseconds", () => {
  const s = stats(fcfs(processes));
  assert.deepEqual([s.by.P2.first, s.by.P3.first], [7, 9]);
  assert.match(say("problem"), /waiting seven and nine milliseconds/);
});

test("round-robin with a 3 ms quantum: the schedule the narration walks through", () => {
  const runs = roundRobin(processes, quantum);
  assert.deepEqual(runs.map((r) => `${r.id} ${r.start}-${r.end}`), ["P1 0-3", "P2 3-5", "P3 5-8", "P1 8-11", "P3 11-12", "P1 12-13"]);
  const s = stats(runs);
  assert.deepEqual([s.by.P2.completion, s.by.P3.completion, s.by.P1.completion], [5, 12, 13]);
  assert.match(say("demonstration"), /finishes at five.*P3 finishes at twelve, and P1 at thirteen/s);
});

test("response and completion averages are the ones spoken", () => {
  const f = stats(fcfs(processes)), r = stats(roundRobin(processes, quantum));
  assert.equal(f.avgResponse.toFixed(1), "5.3");
  assert.equal(r.avgResponse.toFixed(1), "2.7");
  assert.equal(f.avgCompletion.toFixed(1), "9.7");
  assert.equal(r.avgCompletion.toFixed(1), "10.0");
  assert.match(say("compare"), /five point three.*two point seven.*nine point seven to ten/s);
});

test("a half-millisecond quantum with a one-millisecond switch leaves one third useful", () => {
  assert.equal(switchCost, 1);
  assert.equal(usefulFraction(0.5, switchCost).toFixed(3), "0.333");
  assert.match(say("payoff"), /one third of CPU time does useful work, and two thirds is overhead/);
  assert.ok(usefulFraction(10, 0.01) > 0.999, "real systems: 10 ms quantum, 10 microsecond switch");
});

test("the pro checker catches a clock that runs backwards or stops early", async () => {
  const { check } = await import("../src/storyboard.mjs");
  assert.deepEqual(check(board, lesson), []);
  const b = structuredClone(board);
  b.clocks.rr[3][3] = 1;
  b.clocks.fcfs.at(-1)[3] = 12;
  const errors = check(b, lesson);
  assert.ok(errors.some((e) => e.startsWith("clocks.rr[3]")), errors.join("\n"));
  assert.ok(errors.some((e) => e.startsWith("clocks.fcfs") && e.includes("end at 13")), errors.join("\n"));
});

test("the pro checker makes the narration say the numbers the simulation computes", async () => {
  const { check } = await import("../src/storyboard.mjs");
  const b = structuredClone(board);
  b.data.processes[1].burst = 3; // the narration still says "P2 needs two"
  const errors = check(b, lesson);
  assert.ok(errors.some((e) => e.includes("P2's burst")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("compare scene")), errors.join("\n"));
});

test("the facts sheet gives the model the computed schedule", async () => {
  const { factSheet } = await import("../src/scheduling.mjs");
  const { checkData, spoken } = await import("../src/procheck.mjs");
  const sheet = factSheet(board.data);
  assert.match(sheet, /P1 runs 0-3 ms \(preempted with 4 ms left/);
  assert.match(sheet, /average 2\.7 ms/);
  assert.deepEqual(checkData(board.data), []);
  assert.ok(checkData({ ...board.data, processes: [{ id: "P1", burst: 3 }, { id: "P2", burst: 2 }], quantum: 3 }).some((e) => e.includes("longest burst")));
  assert.equal(spoken(5.333), "five point three");
  assert.equal(spoken(10), "ten");
});

const scenes = async (l) => (await import("../src/storyboard.mjs")).linesOf(l);
const swap = (id, from, to) => {
  const l = structuredClone(lesson), s = l.scenes.find((x) => x.id === id);
  assert.ok(s.narration.includes(from), `"${from}" is in the ${id} scene`);
  s.narration = s.narration.replace(from, to);
  return l;
};

test("numbers are read from words and digits, and P1 is a name", async () => {
  const { readNumbers } = await import("../src/procheck.mjs");
  const read = (s) => readNumbers(s).filter((x) => typeof x === "object").map((x) => +x.n.toFixed(3));
  assert.deepEqual(read("P1 averages five point three, then ten to a hundred milliseconds."), [5.3, 10, 100]);
  assert.deepEqual(read("Thirty-three percent, sixty-seven percent, ninety-nine point nine percent."), [33, 67, 99.9]);
  assert.deepEqual(read("One third works, two thirds is overhead, with a half-millisecond quantum."), [0.333, 0.667, 0.5]);
  assert.deepEqual(read("P2 waits 7 ms, 7ms or 2.7 milliseconds, one hundred and twenty-five in all."), [7, 7, 2.7, 125]);
});

test("both finished CPU lessons say only computed numbers", async () => {
  const { wrongNumbers } = await import("../src/procheck.mjs");
  for (const id of ["round-robin", "cpu-scheduling"]) {
    const read = (f) => JSON.parse(readFileSync(new URL(`../lessons/${id}/${f}.json`, import.meta.url)));
    assert.deepEqual(wrongNumbers(read("storyboard").data, await scenes(read("lesson"))), [], id);
  }
});

test("a wrong number is caught even when the right one is also said", async () => {
  const { check } = await import("../src/storyboard.mjs");
  const cases = [
    ["demonstration", "so it finishes at five.", "so it finishes at five. P2 finishes at eight milliseconds.", /P2 finishes at five milliseconds, not "eight"/],
    ["demonstration", "P3 finishes at twelve, and P1 at thirteen.", "P3 finishes at twelve, and P1 at thirteen. P1 at last finishes at twelve.", /P1 finishes at thirteen/],
    ["problem", "This convoy effect", "P3 waits seven milliseconds. This convoy effect", /P3 waits nine milliseconds, not "seven"/],
    ["problem", "This convoy effect", "P2 needs four milliseconds. This convoy effect", /P2 needs two milliseconds, not "four"/],
    ["compare", "about half.", "about half. The gap is six point one milliseconds.", /"six point one" is not one of/],
    ["compare", "about half.", "about half. Round-Robin averages five point three milliseconds.", /"five point three" is First-Come First-Served's number/],
    ["payoff", "Shrink the quantum further", "Overhead is eighty percent. Shrink the quantum further", /"eighty" is not one of/],
  ];
  for (const [id, from, to, message] of cases) {
    const errors = check(board, swap(id, from, to));
    assert.equal(errors.length, 1, `${to}\n${errors.join("\n")}`);
    assert.match(errors[0], message);
  }
});

test("counts and ordinary uses of small numbers are not treated as measurements", async () => {
  const { check } = await import("../src/storyboard.mjs");
  for (const [id, from, to] of [
    ["demonstration", "P3 runs three,", "Now the other two wait while one runs. P3 runs three,"],
    ["problem", "This convoy effect", "All three share one core. This convoy effect"],
    ["compare", "about half.", "about half. Round-Robin lowers it from five point three to two point seven."],
    ["demonstration", "P3 finishes at twelve", "P1 still needs two more milliseconds. P3 finishes at twelve"],
  ]) assert.deepEqual(check(board, swap(id, from, to)), [], to);
});
