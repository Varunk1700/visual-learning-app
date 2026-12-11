// The storyboard format: what a lesson's animation does, as data.
// An AI writes it; check() decides whether it may be drawn. Nothing in a
// storyboard is ever run as code. See docs/storyboard.md for the format.
import { sentences } from "./speech.mjs";

export const COLORS = ["white", "orange", "blue", "green", "purple", "dark", "grey"];
export const TYPES = ["blocks", "strip", "table", "stack", "token", "diagram"];
export const VERBS = ["show", "hide", "focus", "label", "paint", "highlight", "move", "put", "split", "join", "scan", "copy", "change", "verdict", "path"];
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
  return obj?.type === "token" ? "token" : "object";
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
  if (objects.filter((o) => o.type === "table" || o.type === "stack").length > 4) bad("objects", "at most 4 tables and stacks together");

  // A reference is fine if it names something that exists, of an allowed kind.
  const ref = (where, value, allowed) => {
    const r = parseRef(value);
    if (!r) return bad(where, `"${value}" is not a valid reference`), null;
    if (r.wait) return allowed.includes("wait") ? r : (bad(where, `"wait" can't be used here`), null);
    const o = byId.get(r.id);
    if (!o) return bad(where, `no object called "${r.id}"`), null;
    const kind = kindOf(r, o);
    const fits = {
      cell: ["blocks", "strip", "table"], cells: ["blocks", "strip"], row: ["table", "diagram"], step: ["diagram"], anchor: ["table", "stack"],
    }[kind];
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
          const r = ref(w, v, ["object", "token", "cell", "cells", "row", "step"]);
          if (r && verb === "show") shown.add(r.id);
          if (a.at !== undefined) { if (r?.kind !== "token") bad(w, "show ... at only works for tokens"); ref(w, a.at, ["wait", "cell", "row", "anchor", "token"]); }
          num("scale", 0.2, 2.5);
          break;
        }
        case "focus":
          if (!Array.isArray(v) || v.length < 1 || v.length > 4) bad(w, "focus takes a list of 1-4 object ids");
          else { v.forEach((x) => { const r = ref(w, x, ["object", "token"]); if (r) shown.add(r.id); }); firstFocus = Math.min(firstFocus, i); }
          break;
        case "label":
          ref(w, v, ["object", "token", "cell", "cells"]);
          if (!(a.text === null || text(a.text, 24))) bad(w, "label text: up to 24 characters, or null to remove it");
          if (a.sub !== undefined && !text(a.sub, 34)) bad(w, "sub: up to 34 characters");
          break;
        case "paint": ref(w, v, ["token", "cell", "cells", "row"]); color(w, a.color); if (!a.color) bad(w, "paint needs a color"); break;
        case "highlight":
          ref(w, v, ["row", "cell"]);
          num("seconds", 0.5, 10);
          if (a.colors !== undefined && !(Array.isArray(a.colors) && a.colors.length === 2)) bad(w, "colors: a pair, like [\"orange\", \"green\"]");
          a.colors?.forEach((c) => color(w, c));
          break;
        case "move":
          ref(w, v, ["token", "cell"]);
          ref(w, a.to, ["wait", "cell", "row", "anchor", "token"]);
          num("scale", 0.2, 2.5); num("arc", 0, 4); num("seconds", 0.3, 4);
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
  if (firstFocus !== 0 && beats.length) bad("beats[0]", "the first beat must include a focus, so the camera knows where to start");
  for (const o of objects) if (!shown.has(o.id) && o.type !== "token") bad(`object "${o.id}"`, "is never shown or focused");
  return errors;
}
