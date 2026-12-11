// Checks the file the iPhone app reads, so a mistake shows up here on Windows
// instead of as a blank screen on the phone.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const file = new URL("../ios/Lesson/Resources/lesson.json", import.meta.url);
const ready = existsSync(file);

test("app lesson has every field the Swift code decodes", { skip: !ready && "run npm run app first" }, () => {
  const l = JSON.parse(readFileSync(file));
  for (const k of ["title", "objective", "source", "voice", "duration", "simplifications", "keywords", "scenes", "quiz"]) assert.ok(k in l, k);
  for (const k of l.keywords) assert.ok(typeof k.term === "string" && typeof k.meaning === "string");
  for (const o of l.quiz.options) assert.equal(typeof o.correct, "boolean");
  assert.equal(l.quiz.options.filter((o) => o.correct).length, 1);
  assert.ok(l.scenes.every((s) => typeof s.title === "string" && s.lines.length > 0));
});

test("app captions are in order and inside the video", { skip: !ready && "run npm run app first" }, () => {
  const l = JSON.parse(readFileSync(file));
  const lines = l.scenes.flatMap((s) => s.lines);
  lines.forEach((line, i) => {
    assert.ok(line.start < line.end, line.text);
    if (i) assert.ok(line.start >= lines[i - 1].end - 0.001, line.text);
  });
  assert.ok(lines.at(-1).end <= l.duration);
  assert.ok(existsSync(new URL("../ios/Lesson/Resources/lesson.mp4", import.meta.url)));
});
