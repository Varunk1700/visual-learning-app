// A cautious check before work that needs Gemini: is a model already known to be out of free requests
// today, or would the work go over a daily limit you set yourself?
//
// It reads only KRWAL's own attempt ledger (out/usage, written by src/gemini.mjs), so what it reports is
// KRWAL's own count of requests sent, never Google's figure for what is left. Google can count differently
// (requests from other programs on the same project, failed requests) and its 429 answer stays the truth.
//
//   KRWAL_DAILY_LIMITS="gemini-3.8-flash=15,gemini-4-hydrogen=18"   optional: your limits from AI Studio
// Without it, only a daily-quota error that Google actually returned today blocks a model.
import { readFileSync } from "node:fs";
import path from "node:path";
import { pacificDay } from "./gemini.mjs";

/** "model=15,other=18" -> { model: 15, other: 18 }. Bad entries are ignored. */
export function parseLimits(s = "") {
  return Object.fromEntries(String(s).split(",").map((x) => x.trim().split("=")).filter(([m, n]) => m && Number.isInteger(Number(n)) && Number(n) > 0).map(([m, n]) => [m.trim(), Number(n)]));
}

/** Hours until the next midnight in Pacific time, when Gemini's daily quotas reset. */
export function hoursToReset(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "numeric", hourCycle: "h23" })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return Math.max(0, 24 - (Number(p.hour) + Number(p.minute) / 60));
}

/** Today's (Pacific date) usage of each model in the ledger: requests sent, and the last daily-quota error. */
export function usageToday({ dir = process.env.GEMINI_USAGE, now = new Date() } = {}) {
  const day = pacificDay(now), models = {};
  let text = "";
  try { text = dir ? readFileSync(path.join(dir, `attempts-${day}.jsonl`), "utf8") : ""; } catch {}
  for (const line of text.split("\n")) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    const m = (models[e.model] ??= { sent: 0, quotaHitAt: null });
    if (e.event === "dispatch") m.sent++;
    if (e.event === "result" && e.category === "quota-daily") m.quotaHitAt = e.at;
  }
  return { day, models };
}

/** What a student should know about the free limit, added to every quota message. */
export const LIMIT_NOTE = "After the reset you get 20 requests, and a lesson takes 3–5 of them, so about 4–6 lessons a day.";

/** Can work needing `needs` ({ model: requests }) start? { ok, problems: [plain sentences], hoursToReset }.
 *  Conservative: it may refuse work Google would still allow, never the other way round on purpose. */
export function checkQuota(needs, { dir, now = new Date(), limits = parseLimits(process.env.KRWAL_DAILY_LIMITS) } = {}) {
  const { day, models } = usageToday({ dir, now });
  const hours = Math.round(hoursToReset(now) * 10) / 10, problems = [];
  for (const [model, n] of Object.entries(needs)) {
    const u = models[model] ?? { sent: 0, quotaHitAt: null };
    if (u.quotaHitAt) {
      problems.push(`Google reported that ${model} has used its free requests for today (Pacific date ${day}). It resets at midnight Pacific time, in about ${Math.ceil(hours)} h. ${LIMIT_NOTE}`);
    } else if (limits[model] && u.sent + n > limits[model]) {
      problems.push(`KRWAL's own count shows ${u.sent} request(s) sent to ${model} today (Pacific date ${day}); this needs up to ${n} more, which would pass the daily limit of ${limits[model]} you set. This is KRWAL's count, not Google's figure for what is left. It resets at midnight Pacific time, in about ${Math.ceil(hours)} h. ${LIMIT_NOTE}`);
    }
  }
  return { ok: problems.length === 0, problems, hoursToReset: hours };
}

/** Requests a lesson may need from each model: the writer writes once and fixes up to twice; the examiner checks once. */
export function lessonNeeds(writer, examiner, maxCalls = 5) {
  const needs = { [writer]: Math.max(1, Math.min(3, maxCalls - 1)) };
  needs[examiner] = (needs[examiner] ?? 0) + 1;
  return needs;
}
