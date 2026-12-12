// The quota check before a lesson: it blocks a model Google said is out of daily requests, and a model that
// would pass a limit you set; it reads only KRWAL's own ledger and says so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkQuota, lessonNeeds, parseLimits, hoursToReset, usageToday } from "../src/quota.mjs";
import { pacificDay } from "../src/gemini.mjs";

async function ledger(lines, day = pacificDay()) {
  const dir = await mkdtemp(path.join(tmpdir(), "krwal-quota-"));
  await writeFile(path.join(dir, `attempts-${day}.jsonl`), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
  return dir;
}
const dispatch = (model) => ({ event: "dispatch", model, at: new Date().toISOString() });

test("with nothing in the ledger, a lesson may start", () => {
  const r = checkQuota(lessonNeeds("w", "e"), { dir: path.join(tmpdir(), "krwal-no-such-folder"), limits: {} });
  assert.equal(r.ok, true);
});

test("a daily-quota error from Google today blocks that model, and the message says it came from Google", async () => {
  const dir = await ledger([dispatch("e"), { event: "result", model: "e", category: "quota-daily", at: new Date().toISOString() }]);
  const r = checkQuota(lessonNeeds("w", "e"), { dir, limits: {} });
  assert.equal(r.ok, false);
  assert.match(r.problems[0], /^Google reported that e has used its free requests/);
  assert.match(r.problems[0], /midnight Pacific/);
  await rm(dir, { recursive: true });
});

test("a limit you set blocks a lesson that could pass it, and says the count is KRWAL's own", async () => {
  const dir = await ledger(Array.from({ length: 13 }, () => dispatch("w")));
  const r = checkQuota(lessonNeeds("w", "e"), { dir, limits: parseLimits("w=15, e=18") });
  assert.equal(r.ok, false, "13 sent + up to 3 needed > 15");
  assert.match(r.problems[0], /KRWAL's own count shows 13 request\(s\)/);
  assert.match(r.problems[0], /not Google's figure/);
  assert.equal(checkQuota(lessonNeeds("w", "e"), { dir, limits: parseLimits("w=16") }).ok, true);
  await rm(dir, { recursive: true });
});

test("yesterday's ledger does not count today", async () => {
  const dir = await ledger([{ event: "result", model: "w", category: "quota-daily" }], "2000-01-01");
  assert.equal(checkQuota({ w: 1 }, { dir, limits: {} }).ok, true);
  assert.deepEqual(usageToday({ dir }).models, {});
  await rm(dir, { recursive: true });
});

test("what a lesson needs, the limits setting, and the reset time", () => {
  assert.deepEqual(lessonNeeds("w", "e", 5), { w: 3, e: 1 });
  assert.deepEqual(lessonNeeds("w", "e", 3), { w: 2, e: 1 });
  assert.deepEqual(lessonNeeds("same", "same", 5), { same: 4 });
  assert.deepEqual(parseLimits("a=1,b=x,=3,c=0, d = 7"), { a: 1, d: 7 });
  const h = hoursToReset(new Date("2026-12-13T07:30:00Z")); // 23:30 the day before in Pacific (PST, UTC-8)
  assert.ok(Math.abs(h - 0.5) < 1e-9, String(h));
});
