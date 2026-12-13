// The shared topic library: matching a student's words to reviewed lessons, and the review command.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalise, similarity, openLibrary, lessonHash } from "../src/library.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const temp = mkdtempSync(path.join(tmpdir(), "krwal-library-"));
after(() => rmSync(temp, { recursive: true, force: true }));

/** A library over a made-up lessons folder, with three entries. */
function fixture() {
  const root = mkdtempSync(path.join(temp, "root-"));
  for (const id of ["gears-12", "heart-11", "draft-11"]) {
    mkdirSync(path.join(root, "lessons", id), { recursive: true });
    for (const f of ["lesson.json", "storyboard.json", "timing.json"]) writeFileSync(path.join(root, "lessons", id, f), `{"id":"${id}","f":"${f}"}`);
  }
  const lib = openLibrary(root);
  const approved = (id) => ({ status: "approved", by: "tester", at: "2026-12-13", lessonHash: lessonHash(root, id) });
  lib.save({ entries: [
    { id: "physics-class12-gears", title: "How gears work", subject: "physics", level: "class12", aliases: ["gear ratio", "gearbox"], lessonId: "gears-12", review: approved("gears-12") },
    { id: "biology-class11-heart", title: "The human heart", subject: "biology", level: "class11", aliases: ["how the heart pumps blood"], lessonId: "heart-11", review: approved("heart-11") },
    { id: "biology-class11-draft", title: "Photosynthesis", subject: "biology", level: "class11", aliases: [], lessonId: "draft-11", review: { status: "unreviewed" } },
  ] });
  return { root, lib };
}

test("the same topic in other words is the same topic", () => {
  assert.equal(normalise("How do Gears work?"), normalise("gear"));
  assert.equal(normalise("Explain the human heart"), normalise("human hearts"));
  assert.notEqual(normalise("gear ratio"), normalise("gear"));
  assert.ok(similarity("gear ratio in a motorcycle", "gear ratio") >= 0.5);
  assert.equal(similarity("photosynthesis", "black holes"), 0);
});

test("an exact match is offered at its own level; a near one only as a suggestion", () => {
  const { lib } = fixture();
  assert.equal(lib.find("how does a gearbox work", "class12").exact?.lessonId, "gears-12");
  const other = lib.find("how gears work", "university");
  assert.equal(other.exact, null, "another level is never the exact match");
  assert.deepEqual(other.suggestions.map((s) => [s.lessonId, s.level]), [["gears-12", "class12"]]);
  const near = lib.find("the heart of a fish", "class11");
  assert.equal(near.exact, null);
  assert.ok(near.suggestions.every((s) => s.lessonId === "heart-11"));
  assert.deepEqual(lib.find("black holes", "class12"), { exact: null, suggestions: [] }, "an unrelated topic gets nothing");
});

test("only approved lessons are offered, and only while unchanged since the approval", () => {
  const { root, lib } = fixture();
  assert.deepEqual(lib.find("photosynthesis", "class11"), { exact: null, suggestions: [] }, "unreviewed is not offered");
  assert.equal(lib.isPublic("draft-11"), false);
  assert.equal(lib.isPublic("gears-12"), true);
  writeFileSync(path.join(root, "lessons", "gears-12", "lesson.json"), '{"changed":true}');
  assert.equal(lib.isPublic("gears-12"), false, "a changed lesson needs a new approval");
  assert.equal(lib.find("gears", "class12").exact, null);
});

const review = (...args) => spawnSync(process.execPath, ["scripts/review.mjs", ...args], { cwd: ROOT, encoding: "utf8", env: { ...process.env, KRWAL_LIBRARY: catalogue } });
const catalogue = path.join(temp, "catalogue.json");

test("the review command: add, refuse to approve without a name, approve, and list", () => {
  let r = review("add", "photosynthesis", "--subject", "biology", "--level", "class11", "--aliases", "light reaction; calvin cycle");
  assert.equal(r.status, 0, r.stderr);
  let entry = JSON.parse(readFileSync(catalogue, "utf8")).entries[0];
  assert.equal(entry.review.status, "unreviewed");
  assert.ok(entry.aliases.includes("Photosynthesis") && entry.aliases.includes("calvin cycle"));
  assert.notEqual(review("approve", "photosynthesis").status, 0, "an approval names its reviewer");
  assert.notEqual(review("reject", "photosynthesis", "--by", "tester").status, 0, "a rejection says why");
  assert.equal(review("approve", "photosynthesis", "--by", "tester").status, 0);
  entry = JSON.parse(readFileSync(catalogue, "utf8")).entries[0];
  assert.equal(entry.review.status, "approved");
  assert.equal(entry.review.lessonHash, lessonHash(ROOT, "photosynthesis"));
  assert.equal(entry.history.length, 2);
  assert.match(review("list").stdout, /photosynthesis\s+class11\s+approved/);
  assert.notEqual(review("add", "photosynthesis", "--subject", "biology").status, 0, "added once only");
});

test("a lesson made from a student's notes can never be added", () => {
  const id = `zz-notes-${process.pid}`, dir = path.join(ROOT, "lessons", id);
  mkdirSync(dir, { recursive: true });
  try {
    writeFileSync(path.join(dir, "lesson.json"), JSON.stringify({ title: "My notes", beyondNotes: [] }));
    writeFileSync(path.join(dir, "timing.json"), "{}");
    writeFileSync(path.join(dir, "generation-log.json"), JSON.stringify({ request: { topic: "My notes", level: "class12", notes: { sha256: "abc", chars: 900 } } }));
    const r = review("add", id, "--subject", "physics", "--level", "class12");
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /stays private/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
