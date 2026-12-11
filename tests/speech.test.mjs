import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { phonemize } from "phonemizer";
import { spoken, chunks, joinWav } from "../src/speech.mjs";

const lesson = JSON.parse(readFileSync(new URL("../lessons/tlb-miss/lesson.json", import.meta.url)));

test("the address is read two, ay, seven, see", async () => {
  const sounds = (await phonemize(spoken("2 A 7 C"), "en-us")).join(" ");
  assert.equal(sounds, "tˈuː ˈeɪ sˈɛvən sˈiː");
});

test("no part of the script leaves the letter A to be read as a word", () => {
  for (const s of lesson.scenes) assert.doesNotMatch(spoken(s.narration), /A 7/);
});

test("splitting the script into chunks loses no words", () => {
  for (const s of lesson.scenes) assert.equal(chunks(s.narration).join(" "), spoken(s.narration));
});

test("joined audio has the right length", () => {
  const { wav, seconds } = joinWav([new Float32Array(100).fill(0.5), new Float32Array(50).fill(0.5)], 1000, 0.1);
  assert.equal(seconds, 0.25);
  assert.equal(wav.length, 44 + 250 * 2);
});

test("a lone letter A in mid-sentence is read as the letter, not the word a", async () => {
  const sounds = async (t) => (await phonemize(spoken(t), "en-us")).join(" ");
  assert.match(await sounds("Process A moves."), /ˈeɪ mˈuːvz/);
  assert.match(await sounds("A classic answer."), /^ɐ /);
});
