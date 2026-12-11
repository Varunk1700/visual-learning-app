// The storyboard format: what a lesson's animation does, as data.
// An AI writes it; check() decides whether it may be drawn. Nothing in a
// storyboard is ever run as code. See docs/storyboard.md for the format.
import { sentences } from "./speech.mjs";
import { checkPro } from "./procheck.mjs";

export const COLORS = ["white", "orange", "blue", "green", "purple", "dark", "grey", "yellow", "pink", "teal"];
export const TYPES = ["blocks", "strip", "table", "stack", "token", "diagram", "character", "spot", "line", "counter", "timeline"];
export const VERBS = ["show", "hide", "focus", "label", "paint", "highlight", "move", "put", "split", "join", "scan", "copy", "change", "verdict", "path",
  "mood", "tag", "enqueue", "dequeue", "headline", "burst", "host", "count", "segment", "emit"];
export const MOODS = ["calm", "happy", "proud", "worried", "surprised", "sleepy", "sad", "determined", "impatient", "frozen"];
// Actions that make something visibly happen: a hook needs some of these, not just words.
export const MOTION = ["move", "put", "enqueue", "dequeue", "scan", "copy", "count", "segment", "emit", "mood", "burst", "split", "join"];
// Moods that show without a face: fidgeting while waiting, freezing when stuck.
export const STUDIO_MOODS = ["calm", "impatient", "frozen"];
export const HOST_ACTS = ["wave", "point", "think", "cheer", "wow", "nod", "away"];
const BACK = ["table", "stack", "spot", "line", "counter", "timeline"];
const ID = /^[a-z][a-z0-9_]{0,23}$/i;

// "tlb.row[2].left" -> { id: "tlb", row: 2, side: "left" }
export function parseRef(ref) {
  if (typeof ref !== "string") return null;
  let m;
  if (ref === "wait") return { wait: true };
  if ((m = ref.match(/^(\w+)$/))) return { id: m[1] };
  if ((m = ref.match(/^(\w+)\[(\d+)(?:-(\d+))?\]$/))) return { id: m[1], index: +m[2], to: m[3] === undefined ? +m[2] : +m[3] };
  if ((m = ref.match(/^(\w+)\.row\[(\d+)\]\.step\[(\d+)\]$/))) return { id: m[1], row: +m[2], step: +m[3] };
  if ((m = ref.match(/^(\w+)\.row\[(\d+)\](?:\.(left|right))?$/))) return { id: m[1], row: +m[2], side: m[3] };
  if ((m = ref.match(/^(\w+)\.beside\[(\d+)\]$/))) return { id: m[1], beside: +m[2] };
  if ((m = ref.match(/^(\w+)\.top$/))) return { id: m[1], top: true };
  return null;
}

// What a reference points at: "object", "cell", "cells", "row", "step", "anchor" or "wait".
export function kindOf(r, obj) {
  if (r.wait) return "wait";
  if (r.beside !== undefined || r.top) return "anchor";
  if (r.step !== undefined) return "step";
  if (r.row !== undefined) return r.side ? "cell" : "row";
  if (r.index !== undefined) return r.index === r.to ? "cell" : "cells";
  return obj?.type === "token" ? "token" : obj?.type === "character" ? "character" : "object";
}

export const rowCount = (o) => (o.rows?.length ?? 0) + (o.emptyRows ?? 0);

// Sentence lists per scene, the same split the narration uses.
export const linesOf = (lesson) => Object.fromEntries(lesson.scenes.map((s) => [s.id, sentences(s.narration)]));

// When a beat happens, from the measured narration timings.
export function beatTime(beat, timing) {
  const [scene, index] = beat.line.split(".");
  const line = timing.scenes.find((s) => s.id === scene).lines[+index];
  return Math.max(0, line.start + (line.end - line.start) * (beat.at ?? 0) + (beat.shift ?? 0));
}

// Checks a storyboard against its lesson. Returns a list of problems, each
// written so it can be sent back to the model that wrote the storyboard.
export function check(board, lesson) {
  const errors = [];
  const bad = (where, msg) => errors.push(`${where}: ${msg}`);
  if (!board || typeof board !== "object") return ["The storyboard must be a JSON object with objects and beats."];
  if (board.style === "pro") return checkPro(board, lesson, linesOf(lesson));
  if (board.style !== undefined && !["classic", "vivid", "studio", "pro"].includes(board.style)) bad("style", 'use "pro", "studio" or "vivid" (or leave it out for the classic look)');
  const objects = Array.isArray(board.objects) ? board.objects : (bad("objects", "must be a list"), []);
  const beats = Array.isArray(board.beats) ? board.beats : (bad("beats", "must be a list"), []);
  if (objects.length > 40) bad("objects", "at most 40 objects");
  const byId = new Map();
  const text = (v, max = 12) => typeof v === "string" && v.length <= max;
  const color = (where, v) => v === undefined || COLORS.includes(v) || bad(where, `unknown colour "${v}". Use one of: ${COLORS.join(", ")}`);

  objects.forEach((o, i) => {
    const at = `objects[${i}]`;
    if (!o || !ID.test(o.id ?? "")) return bad(at, "needs an id of letters, digits and _ (start with a letter)");
    if (byId.has(o.id) || o.id === "wait") return bad(at, `the id "${o.id}" is used twice or reserved`);
    byId.set(o.id, o);
    if (!TYPES.includes(o.type)) return bad(at, `unknown type "${o.type}". Use one of: ${TYPES.join(", ")}`);
    if (o.type === "blocks" || o.type === "strip") {
      if (!Array.isArray(o.cells) || o.cells.length < 1 || o.cells.length > (o.type === "blocks" ? 6 : 10) || !o.cells.every((x) => text(x, 4) && x))
        bad(at, `${o.type} needs 1-${o.type === "blocks" ? 6 : 10} cells, each 1-4 characters`);
      if (o.colors && (!Array.isArray(o.colors) || o.colors.length !== o.cells?.length)) bad(at, "colors must have one colour per cell");
      o.colors?.forEach((c, j) => color(`${at}.colors[${j}]`, c));
      if (o.split !== undefined && !(Number.isInteger(o.split) && o.split >= 0 && o.split < (o.cells?.length ?? 0) - 1)) bad(at, "split must be a cell index before the last cell");
    }
    if (o.type === "strip" || o.type === "token") color(at, o.color);
    if (o.type === "table") {
      if (!Array.isArray(o.columns) || o.columns.length !== 2 || !o.columns.every((x) => text(x, 12))) bad(at, "a table needs exactly 2 column names, each up to 12 characters");
      if (!Array.isArray(o.rows) || !o.rows.every((r) => Array.isArray(r) && r.length === 2 && r.every((x) => text(x, 5))))
        bad(at, "rows must be pairs of short texts (up to 5 characters, \"\" for empty)");
      const n = rowCount(o);
      if (n < 1 || n > 8) bad(at, "a table has 1-8 rows in total, counting emptyRows");
    }
    if (["table", "stack", "strip"].includes(o.type) && o.title !== undefined && !text(o.title, 16)) bad(at, "title: up to 16 characters");
    if (o.subtitle !== undefined && !text(o.subtitle, 34)) bad(at, "subtitle: up to 34 characters");
    if (o.type === "token" && !(text(o.text, 4) && o.text)) bad(at, "a token needs text of 1-4 characters");
    if (o.type === "character") {
      if (!text(o.name, 10) || !o.name) bad(at, "a character needs a name of 1-10 characters");
      color(at, o.color);
      if (o.mood !== undefined && !MOODS.includes(o.mood)) bad(at, `mood: one of ${MOODS.join(", ")}`);
      if (o.tag !== undefined && !text(o.tag, 5)) bad(at, "tag: up to 5 characters");
    }
    if (o.type === "spot" || o.type === "line") {
      if (!text(o.title, 16) || !o.title) bad(at, `a ${o.type} needs a title of up to 16 characters`);
      color(at, o.color);
    }
    if (o.type === "counter") {
      if (!text(o.title, 16) || !o.title) bad(at, "a counter needs a title of up to 16 characters");
      if (typeof (o.value ?? 0) !== "number") bad(at, "value: the starting number");
      if (o.unit !== undefined && !text(o.unit, 6)) bad(at, "unit: up to 6 characters, like \"ms\"");
      color(at, o.color);
    }
    if (o.type === "timeline") {
      if (!text(o.title, 16) || !o.title) bad(at, "a timeline needs a title of up to 16 characters");
      if (!(Number.isInteger(o.span) && o.span >= 2 && o.span <= 24)) bad(at, "span: the total length it shows, a whole number 2-24");
      if (o.unit !== undefined && !text(o.unit, 6)) bad(at, "unit: up to 6 characters, like \"ms\"");
    }
    if (o.type === "line") {
      if (o.members !== undefined && !(Array.isArray(o.members) && o.members.every((m) => typeof m === "string"))) bad(at, "members: a list of character ids, front first");
      if (o.size !== undefined && !(Number.isInteger(o.size) && o.size >= 2 && o.size <= 6)) bad(at, "size: how many can wait in it, 2-6");
    }
    if (o.type === "diagram") {
      if (!Array.isArray(o.rows) || o.rows.length < 1 || o.rows.length > 4) bad(at, "a diagram has 1-4 rows");
      o.rows?.forEach((r, j) => {
        if (!text(r?.label, 14) || !Array.isArray(r.steps) || r.steps.length < 1 || r.steps.length > 4 || !r.steps.every((s) => text(s, 12)))
          bad(`${at}.rows[${j}]`, "needs a label (up to 14 characters) and 1-4 steps (each up to 12 characters)");
      });
    }
  });
  const strips = objects.filter((o) => o.type === "strip").length;
  if (strips > 2) bad("objects", "at most 2 strips");
  if (objects.filter((o) => BACK.includes(o.type)).length > 6) bad("objects", "at most 6 tables, stacks, spots, lines, counters and timelines together");
  const filled = new Map(objects.filter((o) => o.type === "timeline").map((o) => [o.id, 0]));
  if (objects.filter((o) => o.type === "character").length > 6) bad("objects", "at most 6 characters");
  // Lines start with their members in them; each character can stand in one line.
  const queues = new Map(), inLine = new Map();
  for (const o of objects) {
    if (o.type === "line") {
      const members = (o.members ?? []).filter((m) => {
        if (byId.get(m)?.type !== "character") return bad(`line "${o.id}"`, `member "${m}" is not a character`), false;
        if (inLine.has(m)) return bad(`line "${o.id}"`, `"${m}" is already in line "${inLine.get(m)}"`), false;
        inLine.set(m, o.id);
        return true;
      });
      const size = o.size ?? Math.max(4, members.length);
      if (members.length > size) bad(`line "${o.id}"`, `has ${members.length} members but size ${size}`);
      queues.set(o.id, { kind: "line", members, size });
    }
    if (o.type === "table") queues.set(o.id, { kind: "table", filled: (o.rows ?? []).filter((r) => r?.[0]).length, size: rowCount(o) });
  }

  // A reference is fine if it names something that exists, of an allowed kind.
  const ref = (where, value, allowed) => {
    const r = parseRef(value);
    if (!r) return bad(where, `"${value}" is not a valid reference`), null;
    if (r.wait) return allowed.includes("wait") ? { ...r, kind: "wait" } : (bad(where, `"wait" can't be used here`), null);
    const o = byId.get(r.id);
    if (!o) return bad(where, `no object called "${r.id}"`), null;
    const kind = kindOf(r, o);
    const fits = {
      cell: ["blocks", "strip", "table"], cells: ["blocks", "strip"], row: ["table", "diagram"], step: ["diagram"], anchor: ["table", "stack"],
    }[kind];
    if (kind === "character" && !allowed.includes("character")) return bad(where, `"${value}" is a character; here you need: ${allowed.join(" or ")}`), null;
    if (fits && !fits.includes(o.type)) return bad(where, `"${value}": a ${o.type} has no ${kind === "anchor" ? (r.top ? "top" : "beside") : kind}`), null;
    if (kind === "cell" && o.type === "table" && !r.side) return bad(where, `"${value}": say .left or .right`), null;
    if (kind === "row" && o.type === "diagram") return bad(where, `"${value}": refer to a diagram step, like ${r.id}.row[0].step[0]`), null;
    const size = o.type === "table" ? rowCount(o) : o.type === "diagram" ? o.rows?.length : o.cells?.length;
    const top = Math.max(r.index ?? -1, r.to ?? -1, r.row ?? -1, r.beside ?? -1);
    if (top >= (size ?? 0)) return bad(where, `"${value}": ${r.id} has only ${size} ${o.type === "table" || o.type === "diagram" ? "rows" : "cells"}, counted from 0`), null;
    if (r.step !== undefined && r.step >= o.rows[r.row].steps.length) return bad(where, `"${value}": that row has ${o.rows[r.row].steps.length} steps`), null;
    if (r.index !== undefined && r.to < r.index) return bad(where, `"${value}": write ranges low to high`), null;
    if (!allowed.includes(kind)) return bad(where, `"${value}" is a ${kind}; here you need: ${allowed.join(" or ")}`), null;
    return { ...r, obj: o, kind };
  };

  const lines = linesOf(lesson);
  const shown = new Set();
  let firstFocus = Infinity;
  beats.forEach((b, i) => {
    const at = `beats[${i}]`;
    const [scene, index, extra] = String(b?.line ?? "").split(".");
    if (extra !== undefined || !lines[scene] || !(+index >= 0 && +index < lines[scene].length && Number.isInteger(+index)))
      return bad(at, `line "${b?.line}" must be scene.sentence, like "${lesson.scenes[0].id}.0". Scenes: ${Object.entries(lines).map(([k, v]) => `${k} (${v.length} sentences)`).join(", ")}`);
    if (b.at !== undefined && !(typeof b.at === "number" && b.at >= 0 && b.at <= 1)) bad(at, "at is a fraction of the sentence, 0 to 1");
    if (b.shift !== undefined && !(typeof b.shift === "number" && b.shift >= -2 && b.shift <= 3)) bad(at, "shift is -2 to 3 seconds");
    if (!Array.isArray(b.do) || b.do.length < 1 || b.do.length > 8) return bad(at, "do: a list of 1-8 actions");
    b.do.forEach((a, j) => {
      const w = `${at}.do[${j}]`;
      const verbs = Object.keys(a ?? {}).filter((k) => VERBS.includes(k));
      if (verbs.length !== 1) return bad(w, `each action has exactly one of: ${VERBS.join(", ")}`);
      const verb = verbs[0], v = a[verb];
      const num = (k, lo, hi) => a[k] === undefined || (typeof a[k] === "number" && a[k] >= lo && a[k] <= hi) || bad(w, `${k} must be ${lo} to ${hi}`);
      switch (verb) {
        case "show": case "hide": {
          const r = ref(w, v, ["object", "token", "cell", "cells", "row", "step", "character"]);
          if (r && verb === "show") { shown.add(r.id); queues.get(r.id)?.members?.forEach((m) => shown.add(m)); }
          if (a.at !== undefined) { if (r?.kind !== "token") bad(w, "show ... at only works for tokens"); ref(w, a.at, ["wait", "cell", "row", "anchor", "token"]); }
          num("scale", 0.2, 2.5);
          break;
        }
        case "focus":
          if (!Array.isArray(v) || v.length < 1 || v.length > 4) bad(w, "focus takes a list of 1-4 object ids");
          else { v.forEach((x) => { const r = ref(w, x, ["object", "token", "character"]); if (r) { shown.add(r.id); queues.get(r.id)?.members?.forEach((m) => shown.add(m)); } }); firstFocus = Math.min(firstFocus, i); }
          break;
        case "label":
          ref(w, v, ["object", "token", "cell", "cells", "character"]);
          if (!(a.text === null || text(a.text, 24))) bad(w, "label text: up to 24 characters, or null to remove it");
          if (a.sub !== undefined && !text(a.sub, 34)) bad(w, "sub: up to 34 characters");
          break;
        case "paint": {
          const r = ref(w, v, ["token", "cell", "cells", "row", "object"]);
          if (r?.kind === "object" && r.obj.type !== "spot") bad(w, "paint on a whole object only works for a spot");
          color(w, a.color); if (!a.color) bad(w, "paint needs a color");
          break;
        }
        case "count": {
          const r = ref(w, v, ["object"]);
          if (r && r.obj.type !== "counter") bad(w, "count needs a counter");
          if (typeof a.to !== "number" || Math.abs(a.to) > 1e9) bad(w, "to: the number to count to");
          num("seconds", 0.2, 12);
          break;
        }
        case "segment": {
          const r = ref(w, v, ["object"]);
          if (r && r.obj.type !== "timeline") { bad(w, "segment needs a timeline"); break; }
          if (!(Number.isInteger(a.length) && a.length >= 1)) bad(w, "length: a whole number of units, at least 1");
          if (a.text !== undefined && !text(a.text, 5)) bad(w, "text: up to 5 characters");
          color(w, a.color); num("seconds", 0.2, 8);
          if (r) { filled.set(r.id, filled.get(r.id) + (a.length ?? 0)); if (filled.get(r.id) > r.obj.span) bad(w, `timeline "${r.id}" only spans ${r.obj.span}; it is full here`); }
          break;
        }
        case "emit": {
          ref(w, v, ["character", "object", "token"]);
          if (!(text(a.text, 3) && a.text)) bad(w, "text: 1-3 characters, like a music note or \"!\"");
          if (a.times !== undefined && !(Number.isInteger(a.times) && a.times >= 1 && a.times <= 8)) bad(w, "times: 1-8");
          num("seconds", 0.5, 8);
          break;
        }
        case "highlight":
          ref(w, v, ["row", "cell"]);
          num("seconds", 0.5, 10);
          if (a.colors !== undefined && !(Array.isArray(a.colors) && a.colors.length === 2)) bad(w, "colors: a pair, like [\"orange\", \"green\"]");
          a.colors?.forEach((c) => color(w, c));
          break;
        case "move": {
          const who = ref(w, v, ["token", "cell", "character"]);
          const to = ref(w, a.to, ["wait", "cell", "row", "anchor", "token", "object"]);
          if (to?.kind === "object" && to.obj.type !== "spot") bad(w, `move ... to an object only works for a spot; to join a line, use enqueue`);
          if (who?.kind === "character" && to && !["wait", "anchor", "object"].includes(to.kind)) bad(w, "a character can move to a spot, \"wait\", or a place like table.beside[0]");
          if (who?.kind === "character" && inLine.has(who.id)) { queues.get(inLine.get(who.id)).members = queues.get(inLine.get(who.id)).members.filter((m) => m !== who.id); inLine.delete(who.id); }
          num("scale", 0.2, 2.5); num("arc", 0, 4); num("seconds", 0.3, 4);
          break;
        }
        case "mood": { ref(w, v, ["character"]); if (!MOODS.includes(a.is)) bad(w, `is: one of ${MOODS.join(", ")}`); break; }
        case "tag": { ref(w, v, ["character"]); if (!(a.text === null || (text(a.text, 5) && a.text))) bad(w, "tag text: 1-5 characters, or null to remove it"); color(w, a.color); break; }
        case "enqueue": case "dequeue": {
          const r = ref(w, v, ["object"]);
          if (!r) break;
          const q = queues.get(r.id);
          if (!q) { bad(w, `${verb} needs a line or a table`); break; }
          if (q.kind === "line" && verb === "enqueue") {
            const who = ref(w, a.who, ["character"]);
            if (!who) break;
            if (q.members.includes(who.id)) { bad(w, `"${who.id}" is already in line "${r.id}"`); break; }
            if (q.members.length >= q.size) { bad(w, `line "${r.id}" is full (size ${q.size})`); break; }
            if (inLine.has(who.id)) { const old = queues.get(inLine.get(who.id)); old.members = old.members.filter((m) => m !== who.id); }
            q.members.push(who.id); inLine.set(who.id, r.id);
          } else if (q.kind === "line") {
            if (!q.members.length) { bad(w, `line "${r.id}" is empty here, so nobody can leave it`); break; }
            inLine.delete(q.members.shift());
            if (a.to !== undefined) { const to = ref(w, a.to, ["wait", "anchor", "object"]); if (to?.kind === "object" && to.obj.type !== "spot") bad(w, "dequeue ... to: a spot, \"wait\", or a place like table.beside[0]"); }
          } else if (verb === "enqueue") {
            if (!(Array.isArray(a.row) && a.row.length === 2 && a.row.every((x) => text(x, 5)))) bad(w, "row: a pair of short texts, like [\"A\", \"1 ms\"]");
            if (q.filled >= q.size) bad(w, `table "${r.id}" is full here (${q.size} rows)`); else q.filled++;
            color(w, a.color);
          } else {
            if (q.filled < 1) bad(w, `table "${r.id}" is empty here`); else q.filled--;
          }
          break;
        }
        case "headline":
          if (!(v === null || (text(v, 26) && v))) bad(w, "headline: up to 26 characters, or null");
          color(w, a.color); num("seconds", 1, 6);
          break;
        case "burst": ref(w, v, ["object", "token", "character", "cell", "cells", "row", "step"]); break;
        case "host":
          if (!HOST_ACTS.includes(v)) bad(w, `host: one of ${HOST_ACTS.join(", ")}`);
          if (a.say !== undefined && !(text(a.say, 40) && a.say)) bad(w, "say: up to 40 characters");
          break;
        case "put": {
          ref(w, v, ["token"]);
          const r = ref(w, a.into, ["cell"]);
          if (r && r.obj.type !== "blocks") bad(w, "put ... into needs a blocks cell, like addr[0]");
          num("arc", 0, 4);
          break;
        }
        case "split": { const r = ref(w, v, ["object"]); if (r && r.obj.type !== "blocks") bad(w, "only blocks can split");
          if (r && !(Number.isInteger(a.after) && a.after >= 0 && a.after < r.obj.cells.length - 1)) bad(w, "after: the cell index the gap comes after"); break; }
        case "join": { const r = ref(w, v, ["object"]); if (r && r.obj.type !== "blocks") bad(w, "only blocks can join"); break; }
        case "scan": {
          const r = ref(w, v, ["object"]);
          if (r && r.obj.type !== "table") bad(w, "scan needs a table");
          if (!text(a.value, 4) || !a.value) bad(w, "value: the 1-4 characters being looked for");
          if (r && !(a.match === null || (Number.isInteger(a.match) && a.match >= 0 && a.match < rowCount(r.obj)))) bad(w, "match: the row index that matches, or null for no match");
          if (a.from !== undefined) ref(w, a.from, ["wait", "token", "cell"]);
          num("seconds", 0.5, 10);
          num("judge", 0.3, 4);
          break;
        }
        case "copy": {
          const s = ref(w, v, ["row", "cell"]), d = ref(w, a.to, ["row", "cell"]);
          if (s && d && s.kind !== d.kind) bad(w, "copy a row to a row, or a cell to a cell");
          if ((s && s.obj.type !== "table") || (d && d.obj.type !== "table")) bad(w, "copy works between table rows or table cells");
          break;
        }
        case "change": ref(w, v, ["token", "cell"]); if (!text(a.value, 5)) bad(w, "value: 0-5 characters"); color(w, a.color); break;
        case "verdict": if (!(v === null || text(v, 24))) bad(w, "verdict: up to 24 characters, or null"); break;
        case "path":
          if (!(v === null || (Array.isArray(v) && v.length >= 1 && v.length <= 5 && v.every((x) => text(x, 14))))) bad(w, "path: 1-5 short step names, or null");
          if (v && !(Number.isInteger(a.lit) && a.lit >= 0 && a.lit <= v.length)) bad(w, "lit: how many steps are lit, 0 to the number of steps");
          break;
      }
    });
  });
  if (board.style === "vivid" || board.style === "studio") {
    const first = lesson.scenes[0].id;
    const acts = (pred) => beats.filter((b) => pred(String(b?.line))).flatMap((b) => (Array.isArray(b.do) ? b.do : [])).filter(Boolean);
    const firstActs = acts((l) => l.startsWith(first + "."));
    const moving = firstActs.filter((a) => MOTION.some((m) => m in a)).length;
    if (moving < 3) bad("hook", `the first scene ("${first}") must SHOW something happening, not just words: use at least 3 actions like ${MOTION.slice(0, 9).join(", ")} (now ${moving})`);
    const all = acts(() => true);
    if (all.filter((a) => "headline" in a && a.headline).length > 3) bad("beats", "at most 3 headlines in a lesson");
    const bits = all.filter((a) => "host" in a).length;
    if (board.style === "vivid" && (bits < 2 || bits > 7)) bad("beats", `Bit, the host, should appear 2-7 times (now ${bits})`);
    if (board.style === "studio") {
      // The grown-up look: no host, no confetti, no cartoon faces; only moods that show as motion.
      if (bits) bad("beats", "the studio look has no host: remove every \"host\" action");
      if (all.some((a) => "burst" in a)) bad("beats", "the studio look has no confetti: remove every \"burst\" action");
      const faceMoods = all.filter((a) => "mood" in a && !STUDIO_MOODS.includes(a.is)).map((a) => a.is);
      if (faceMoods.length) bad("beats", `the studio look has no faces; moods can only be ${STUDIO_MOODS.join(", ")} (not ${[...new Set(faceMoods)].join(", ")})`);
      const cute = all.filter((a) => "emit" in a && /[♪♫]|^z+$/i.test(String(a.text))).length;
      if (cute) bad("beats", "the studio look keeps emits to signs that carry meaning, like ?, ! or a number; no music notes or zz");
    }
    const covered = new Set(beats.map((b) => b?.line));
    const missing = Object.entries(lines).flatMap(([id, ls]) => ls.map((_, i) => `${id}.${i}`)).filter((l) => !covered.has(l));
    if (missing.length) bad("beats", `every sentence needs at least one beat, so the screen keeps changing. Missing: ${missing.join(", ")}`);
  }
  if (firstFocus !== 0 && beats.length) bad("beats[0]", "the first beat must include a focus, so the camera knows where to start");
  for (const o of objects) if (!shown.has(o.id) && o.type !== "token") bad(`object "${o.id}"`, "is never shown or focused");
  return errors;
}
