// Local repair of a "scenes" storyboard's bookkeeping, before the examiner sees it: ids written in the wrong
// form, and cues that name an item by a different spelling of its id. Only fixes with one possible answer are
// made; anything else is left for the writer's fix call. Nothing is ever deleted, and no text the student
// reads or hears is changed: only ids, and which listed item a cue points at.
//
//   1. id-format: an item id that isn't lowercase letters, digits or _ ("Spark Plug") becomes its normal form
//      ("spark_plug") when no other item in the scene has, or would get, that id; cues and links that used the
//      old id exactly follow it.
//   2. cue-id: a cue that shows or focuses an id the scene doesn't have, when its normal form is exactly one
//      of the scene's ids.
//   3. focus-moved: a highlighted item the sentence doesn't talk about, when exactly one item in the scene is
//      named by that sentence (by the same word test the rules use); the highlight moves to that item.
//   4. focus-dropped (only with { dropFocus: true }, the last step before a lesson would be stopped): a highlight
//      that still doesn't match its sentence is taken off; the item is shown at that sentence instead, so the
//      picture still moves. A missing highlight is better than no lesson.
import { checkScenes, ID, shares } from "./scenecheck.mjs";
import { linesOf } from "./storyboard.mjs";

/** "Spark Plug" -> "spark_plug". */
export const normalId = (s) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

/** Every object with a string id inside a scene's data. */
function withIds(v, out = []) {
  if (Array.isArray(v)) v.forEach((x) => withIds(x, out));
  else if (v && typeof v === "object") {
    if (typeof v.id === "string") out.push(v);
    Object.values(v).forEach((x) => withIds(x, out));
  }
  return out;
}
/** Links name items by id in "from" and "to". */
function renameLinks(v, old, nu) {
  let n = 0;
  if (Array.isArray(v)) v.forEach((x) => (n += renameLinks(x, old, nu)));
  else if (v && typeof v === "object") {
    for (const k of ["from", "to"]) if (v[k] === old) { v[k] = nu; n++; }
    Object.values(v).forEach((x) => (n += renameLinks(x, old, nu)));
  }
  return n;
}

/** Repairs `board` in place. Returns the list of repairs made: { scene, kind, cue?, from, to }. */
export function repairCues(board, lesson, { dropFocus = false } = {}) {
  const repairs = [];
  if (board?.style !== "scenes" || !Array.isArray(board.scenes) || !Array.isArray(lesson?.scenes)) return repairs;

  // 1. Ids in the wrong form.
  for (const sc of board.scenes) {
    const objs = withIds(sc?.data);
    for (const o of objs) {
      if (ID.test(o.id)) continue;
      const old = o.id, nu = normalId(old);
      if (!ID.test(nu)) continue; // empty or too long: no single right answer
      if (objs.some((x) => x !== o && (x.id === nu || normalId(x.id) === nu))) continue; // would collide
      o.id = nu;
      let refs = renameLinks(sc.data, old, nu);
      for (const c of Array.isArray(sc.cues) ? sc.cues : []) {
        if (Array.isArray(c?.show)) c.show = c.show.map((x) => (x === old ? (refs++, nu) : x));
        if (c?.focus === old) { c.focus = nu; refs++; }
      }
      repairs.push({ scene: sc.id, kind: "id-format", from: old, to: nu, references: refs });
    }
  }

  // The items of each scene as the rules see them (fixed ids such as "battery" included).
  const seen = new Map(), lines = linesOf(lesson);
  checkScenes(board, lesson, lines, seen);
  for (const sc of board.scenes) {
    const items = seen.get(sc?.id);
    if (!items || sc.kind === "title" || !Array.isArray(sc.cues)) continue;
    const match = (x) => (typeof x === "string" && !items.has(x) && items.has(normalId(x)) ? normalId(x) : null);
    const said = lines[sc.id] ?? [];
    sc.cues.forEach((c, i) => {
      if (!c || typeof c !== "object") return;
      // 2. A cue naming an item by another spelling of its id.
      if (Array.isArray(c.show)) {
        const shown = c.show.map((x) => {
          const to = match(x);
          if (!to) return x;
          repairs.push({ scene: sc.id, kind: "cue-id", cue: i, field: "show", from: x, to });
          return to;
        });
        c.show = shown.filter((x, k) => shown.indexOf(x) === k); // the same id twice shows it once anyway
      }
      const to = match(c.focus);
      if (to) { repairs.push({ scene: sc.id, kind: "cue-id", cue: i, field: "focus", from: c.focus, to }); c.focus = to; }
      // 3. A highlight on something the sentence doesn't talk about, when the sentence names exactly one item.
      if (sc.cues.length !== said.length || !c.focus || c.focus === "example" || !items.has(c.focus)) return;
      if (shares(items.get(c.focus), [said[i - 1], said[i], said[i + 1]].join(" "))) return;
      const named = [...items.keys()].filter((k) => k !== "example" && shares(items.get(k), said[i] ?? ""));
      if (named.length === 1) { repairs.push({ scene: sc.id, kind: "focus-moved", cue: i, from: c.focus, to: named[0] }); c.focus = named[0]; return; }
      // 4. Last resort: no highlight here, but the item still appears.
      if (dropFocus) {
        const from = c.focus;
        delete c.focus;
        c.show = Array.isArray(c.show) ? c.show : [];
        if (!c.show.includes(from)) c.show.push(from);
        repairs.push({ scene: sc.id, kind: "focus-dropped", cue: i, from });
      }
    });
  }
  return repairs;
}
