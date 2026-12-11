import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkLesson } from "../src/lessoncheck.mjs";
import { spoken } from "../src/speech.mjs";

const tlb = () => JSON.parse(readFileSync(new URL("../lessons/tlb-miss/lesson.json", import.meta.url)));

test("the hand-written TLB lesson follows the script rules", () => {
  assert.deepEqual(checkLesson(tlb()), []);
});

test("the rules catch what a model typically gets wrong, with a fix-it message", () => {
  const l = tlb();
  l.scenes[1].narration += " This sentence is far too long because it keeps going and going with many extra words that nobody needs to hear at all.";
  l.keywords.push({ term: "segmentation", meaning: "Another way to divide memory." });
  l.quiz.options.forEach((o) => (o.correct = true));
  l.scenes[0].narration += " Use x -> y here.";
  const errors = checkLesson(l).join("\n");
  assert.match(errors, /21 words or fewer/);
  assert.match(errors, /"segmentation" is never said/);
  assert.match(errors, /exactly one option/);
  assert.match(errors, /symbols the voice can't read/);
});

test("the last scene must be the recap", () => {
  const l = tlb();
  l.scenes.reverse();
  assert.match(checkLesson(l).join(), /recap/);
});

test("codes spelled with spaces are read one character at a time", () => {
  assert.equal(spoken("address 2 A 7 C."), "address 2, A, 7, C.");
  assert.equal(spoken("A program wants page E."), "A program wants page E.");
  assert.equal(spoken("Process P 1 runs."), "Process P, 1 runs.");
});
