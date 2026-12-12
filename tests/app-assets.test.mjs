// The iPhone app decodes these files with Swift's strict JSONDecoder: a missing
// or wrongly typed field makes a lesson fail to open. These tests check the
// files on Windows, before the Mac build.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { appLesson, catalogEntry } from "../scripts/app-assets.mjs";

const DIR = "ios/Lesson/Resources";
const json = (f) => JSON.parse(readFileSync(path.join(DIR, f), "utf8"));
const str = (v) => typeof v === "string";
const num = (v) => typeof v === "number" && Number.isFinite(v);

/** The fields Lesson.swift decodes, with their types. */
function assertDecodable(l, where) {
  for (const k of ["id", "title", "objective", "source", "voice"]) assert.ok(str(l[k]), `${where}.${k}`);
  assert.ok(num(l.duration) && l.duration > 0, `${where}.duration`);
  assert.ok(Array.isArray(l.simplifications) && l.simplifications.every(str), `${where}.simplifications`);
  assert.ok(l.keywords.every((k) => str(k.term) && str(k.meaning)), `${where}.keywords`);
  assert.equal(new Set(l.keywords.map((k) => k.term)).size, l.keywords.length, `${where}: keyword terms are SwiftUI ids, so they must be unique`);
  assert.equal(new Set(l.scenes.map((s) => s.id)).size, l.scenes.length, `${where}: scene ids must be unique`);
  let last = 0;
  for (const s of l.scenes) {
    assert.ok(str(s.id) && str(s.title) && num(s.start) && num(s.end) && s.end >= s.start, `${where}.scenes.${s.id}`);
    for (const line of s.lines) {
      assert.ok(str(line.text) && num(line.start) && num(line.end), `${where}.scenes.${s.id} line`);
      assert.ok(line.start < line.end, `${where}: "${line.text}" has a length`);
      assert.ok(line.start >= last - 0.001, `${where}: captions in order and not overlapping, at "${line.text}"`);
      last = line.end;
    }
  }
  assert.ok(last <= l.duration + 0.001, `${where}: no caption after the end of the video`);
  assert.ok(str(l.quiz.question), `${where}.quiz.question`);
  assert.ok(l.quiz.options.every((o) => str(o.text) && typeof o.correct === "boolean" && str(o.feedback)), `${where}.quiz.options`);
  assert.equal(l.quiz.options.filter((o) => o.correct).length, 1, `${where}: exactly one right answer`);
  assert.equal(new Set(l.quiz.options.map((o) => o.text)).size, l.quiz.options.length, `${where}: option texts are SwiftUI ids, so they must be unique`);
}

test("every lesson in the app's catalog has its JSON and video, and decodes", () => {
  const { lessons } = json("catalog.json");
  assert.ok(lessons.length >= 1);
  for (const e of lessons) {
    assert.ok(str(e.id) && str(e.title) && str(e.objective) && str(e.level) && num(e.duration), `catalog entry ${e.id}`);
    const video = existsSync(path.join(DIR, `${e.id}.mp4`));
    const live = existsSync(path.join(DIR, `${e.id}.html`)) && existsSync(path.join(DIR, `${e.id}.m4a`));
    assert.ok(video !== live, `${e.id}: the app needs either ${e.id}.mp4 or ${e.id}.html with ${e.id}.m4a, not both`);
    if (live) assert.match(readFileSync(path.join(DIR, `${e.id}.html`), "utf8"), new RegExp(`src="${e.id}\\.m4a"`), `${e.id}.html plays ${e.id}.m4a`);
    const l = json(`${e.id}.json`);
    assertDecodable(l, e.id);
    assert.deepEqual(catalogEntry(l), e, `${e.id}: the catalog row matches the lesson`);
  }
});

test("appLesson turns a source lesson into the app's format", () => {
  const lesson = JSON.parse(readFileSync("lessons/cpu-scheduling/lesson.json", "utf8"));
  const timing = JSON.parse(readFileSync("lessons/cpu-scheduling/timing.json", "utf8"));
  const a = appLesson("cpu-scheduling", lesson, timing);
  assertDecodable(a, "cpu-scheduling");
  assert.equal(a.scenes.length, lesson.scenes.length);
  assert.equal(a.scenes[1].title, lesson.scenes[1].title);
});
