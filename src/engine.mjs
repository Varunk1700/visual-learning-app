// Plays any checked storyboard as a 3D scene: seekTo(t) draws the frame at t.
// The storyboard says what happens and when; this file decides where things
// go, how they move and where the camera looks.
// Two looks: "classic" (the first lesson) and "vivid" (characters, the host,
// colour, a hook headline, word-by-word captions and sound cues).
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { c, clamp, span, mix, tile, box, Rack, ROW, backOut } from "./kit.mjs";
import { parseRef, kindOf, beatTime, rowCount } from "./storyboard.mjs";
import { makeCharacter, makeHost, faceTexture, hostFace } from "./characters.mjs";

const W = 1920, H = 1080;
const PALETTES = {
  classic: { white: 0xf1f4f8, orange: 0xe04a28, blue: 0x2a4a8c, green: 0x0a8560, purple: 0x6a4fb0, dark: 0x232c3b, grey: 0x56647a, yellow: 0xe8a91c, pink: 0xd6457f, teal: 0x1a9e9e },
  vivid: { white: 0xf4f6ff, orange: 0xff8a4c, blue: 0x4c8dff, green: 0x2fd59a, purple: 0xa07bff, dark: 0x1a2048, grey: 0x5d6a9a, yellow: 0xffcf4d, pink: 0xff6b9d, teal: 0x2ad4d4 },
};
const WAIT = [1.2, 3.3, 0.9];
const BIG = [1.3, 1.6, 0.5], SMALL = [ROW.w, ROW.h, ROW.d];
const LIVELY = ["happy", "proud", "surprised"];

// A value that changes over time: a start value, then timed changes, each eased.
// `hops` turns the arc into that many little jumps (a character walking).
class Track {
  constructor(v) { this.v0 = [].concat(v); this.keys = []; }
  to(t, v, dur = 0.5, arc = 0, ease = null, hops = 0) {
    const key = { t, v: [].concat(v), dur: Math.max(dur, 0.001), arc, ease, hops };
    const i = this.keys.findIndex((k) => k.t > t);
    i < 0 ? this.keys.push(key) : this.keys.splice(i, 0, key);
    return this;
  }
  at(t) {
    let v = this.v0.slice(), lift = 0;
    for (const k of this.keys) {
      if (t < k.t) break;
      const x = clamp((t - k.t) / k.dur);
      const e = k.ease ? k.ease(x) : span(t, k.t, k.t + k.dur);
      v = v.map((a, i) => mix(a, k.v[i], e));
      if (k.arc) lift += (k.hops ? Math.abs(Math.sin(Math.PI * k.hops * x)) : Math.sin(Math.PI * e)) * k.arc;
    }
    return { v, lift };
  }
  value(t) { return this.at(t).v; }
  last() { return (this.keys.at(-1)?.v ?? this.v0).slice(); }
}

// Small deterministic random numbers, so every render is identical.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function build(stage, board, timing, captions = true) {
  // "studio" is the grown-up variant of vivid: same stage, but faceless blocks, no host, no confetti.
  const studio = board.style === "studio", vivid = board.style === "vivid" || studio;
  const P = PALETTES[vivid ? "vivid" : "classic"];
  const ROLE = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, new THREE.Color(v)]));
  const CSS = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, `#${v.toString(16).padStart(6, "0")}`]));
  const rgb = (name) => ROLE[name ?? "grey"].toArray();
  const inkOf = (name) => (name === "white" || (vivid && name === "yellow") ? c.ink.toArray() : c.white.toArray());
  if (vivid) { c.rack.setHex(0x1f2756); c.slot.setHex(0x2e3873); c.disk.setHex(P.purple); stage.classList.add("vivid"); if (studio) stage.classList.add("studio"); }

  // ---- Stage ----
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: vivid });
  renderer.setSize(W, H);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  if (vivid) { renderer.setClearColor(0x000000, 0); renderer.autoClear = false; } else scene.background = c.bg;
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = vivid ? 0.6 : 0.42;
  if (vivid) {
    // A dark studio stage: a faint floor grid fading into fog, soft fill light.
    scene.add(new THREE.HemisphereLight(0xbfd0ff, 0x1a1f40, 0.7));
    const grid = new THREE.GridHelper(240, 120, 0x3b4a8f, 0x29336a);
    grid.material.transparent = true; grid.material.opacity = 0.4; grid.position.y = 0.003;
    scene.add(grid);
    scene.fog = new THREE.Fog(0x131a3c, 26, 70);
  }
  const sun = new THREE.DirectionalLight(0xffffff, 1.75);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 14, bottom: -12, far: 50 });
  sun.shadow.radius = 4;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 160), new THREE.ShadowMaterial({ color: vivid ? 0x000000 : 0x1b2a44, opacity: vivid ? 0.45 : 0.22 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);

  // Sound cues for the renderer to mix in (vivid only).
  const sfx = [];
  const sound = (t, kind) => { if (vivid) sfx.push({ t: Math.max(0, t), kind }); };

  // ---- Pieces: every tile that can move, fade or change colour ----
  const pieces = [];
  function piece(text, color, size, pos, { op = 1, scale = 1, owner = null, shadow = true } = {}) {
    const p = {
      text, mesh: tile(scene, text, ROLE[color ?? "grey"], ...size),
      pos: new Track(pos), scale: new Track(scale), op: new Track(op), base: new Track(rgb(color)), ink: new Track(inkOf(color)),
      lit: new Track(0), litColor: new Track(rgb("orange")), lift: new Track(0), owners: new Set(owner ? [owner] : []),
    };
    p.mesh.noShadow = !shadow;
    pieces.push(p);
    return p;
  }
  const pop = (track, t, from = 0.55) => vivid && track.to(t, from, 0.001).to(t + 0.001, 1, 0.5, 0, backOut);
  const cA = new THREE.Color(), cB = new THREE.Color();
  function drawPiece(p, t) {
    const { v, lift } = p.pos.at(t);
    p.mesh.position.set(v[0], v[1] + lift, v[2] + p.lift.value(t)[0]);
    p.mesh.scale.setScalar(p.scale.value(t)[0]);
    cA.fromArray(p.base.value(t)); cB.fromArray(p.litColor.value(t));
    p.mesh.paint(cA, cB, p.lit.value(t)[0]);
    cA.fromArray(p.ink.value(t)); p.mesh.ink(cA, cA, 0);
    let o = p.op.value(t)[0];
    for (const owner of p.owners) o *= owner.vis.value(t)[0];
    p.mesh.fade(o);
  }

  // ---- Objects, placed automatically ----
  const objs = new Map();
  // Tables, stacks, spots and lines stand in a row behind the front, far enough
  // apart that a neighbour doesn't peek into a shot of one of them. A line and
  // the spot it feeds stand close, so they can share a shot.
  const GAP = 6.5, NEAR = 2.2;
  let backX = 4.25, strips = 0, lastBack = null;
  const RX = 80; // the diagram stands far away, reached by a cut
  const CLOSE = ["spot", "line", "counter", "timeline"];
  const gapFor = (type) => (lastBack && CLOSE.includes(type) && CLOSE.includes(lastBack) ? NEAR - GAP : 0);
  const labelColor = (name) => CSS[name] ?? CSS.orange;
  for (const o of board.objects) {
    const ob = { ...o, vis: new Track(0), pop: new Track(1) };
    objs.set(o.id, ob);
    if (o.type === "blocks") {
      ob.split = o.split ?? null;
      ob.slot = (i) => [(i - (o.cells.length - 1) / 2) * 1.36 + (ob.split === null ? 0 : i <= ob.split ? -1.26 : 0.13), 0.8, 3];
      ob.members = o.cells.map((x, i) => [{ t: -1, p: piece(x, o.colors?.[i] ?? "white", BIG, [ob.slot(i)[0], 1.7, 3], { owner: ob }) }]);
      ob.shownOnce = false;
    }
    if (o.type === "strip") {
      const y = 4.75 - 2.3 * strips++;
      ob.cellsP = o.cells.map((x, i) => piece(x, o.color ?? "orange", [1, 0.8, 0.5], [(i - (o.cells.length - 1) / 2) * 1.14, y, 0], { owner: ob, shadow: false }));
      ob.titleAt = [-(o.cells.length * 1.14) / 2 - 1.9, y, 0];
    }
    if (o.type === "table") {
      const n = rowCount(o);
      ob.x = backX + 2.75; backX += 5.5 + GAP;
      ob.rack = new Rack(scene, ob.x, n);
      ob.rack.place(0, false);
      ob.slotZ = ob.rack.slots.map(() => new Track(0.38));
      const at = (i, side) => (side === "left" ? ob.rack.left(i) : ob.rack.right(i));
      ob.cells = Array.from({ length: n }, (_, i) => Object.fromEntries(["left", "right"].map((side, j) => {
        const text = o.rows[i]?.[j];
        return [side, text ? [{ t: -1, p: piece(text, "grey", SMALL, at(i, side), { owner: ob }) }] : []];
      })));
      ob.cellPos = at;
      ob.height = ob.rack.height;
    }
    if (o.type === "stack") {
      ob.x = backX + 1.8; backX += 3.6 + GAP;
      ob.meshes = [0.35, 1.0, 1.65].map((y) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.42, 72), new THREE.MeshStandardMaterial({ color: c.disk, roughness: 0.45, transparent: true }));
        m.position.set(ob.x, y, 0);
        m.castShadow = m.receiveShadow = true;
        scene.add(m);
        return m;
      });
      ob.meshes.push(box(scene, 0.8, 1.8, 0.8, c.rack, ob.x, 0.95, 0, 0.1));
      ob.meshes.at(-1).material.transparent = true;
    }
    if (o.type === "spot") {
      backX += gapFor("spot");
      ob.x = backX + 1.9; backX += 3.8 + GAP;
      const glow = ROLE[o.color ?? "yellow"];
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 0.16, 72), new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 0.35, roughness: 0.3, transparent: true }));
      pad.position.set(ob.x, 0.08, 0);
      pad.receiveShadow = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.07, 12, 96), new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 0.9, transparent: true }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(ob.x, 0.1, 0);
      scene.add(pad, ring);
      ob.meshes = [pad, ring];
      ob.padColor = new Track(rgb(o.color ?? "yellow"));
      ob.occupants = [];
      ob.place = (i, n) => [ob.x + (i - (n - 1) / 2) * 1.85, 0.16, 0];
    }
    if (o.type === "line") {
      backX += gapFor("line");
      const size = o.size ?? Math.max(4, o.members?.length ?? 0);
      const len = size * 1.9 + 0.5;
      ob.x = backX + len / 2; backX += len + GAP;
      ob.len = len;
      const lane = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 1.9), new THREE.MeshStandardMaterial({ color: ROLE[o.color ?? "teal"], roughness: 0.5, transparent: true, opacity: 0.55 }));
      lane.position.set(ob.x, 0.03, 0);
      lane.receiveShadow = true;
      scene.add(lane);
      ob.meshes = [lane];
      // Arrows on the floor point to the front (the right-hand end).
      for (let i = 0; i < size - 1; i++) {
        const a = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 3), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
        a.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
        a.position.set(ob.x + len / 2 - 0.25 - 1.9 * (i + 1), 0.08, 0.75);
        scene.add(a);
        ob.meshes.push(a);
      }
      ob.slotPos = (i) => [ob.x + len / 2 - 1.2 - i * 1.9, 0.06, 0];
      ob.queue = [];
    }
    if (o.type === "counter") {
      backX += gapFor("counter");
      ob.x = backX + 1.8; backX += 3.6 + GAP;
      ob.meshes = [box(scene, 3.4, 1.7, 0.35, c.rack, ob.x, 2.35, 0, 0.18), box(scene, 0.3, 1.5, 0.3, c.rack, ob.x, 0.75, 0, 0.08)];
      ob.meshes.forEach((m) => (m.material.transparent = true));
      ob.val = new Track(o.value ?? 0);
    }
    if (o.type === "timeline") {
      backX += gapFor("timeline");
      ob.len = 8.4; ob.x = backX + ob.len / 2 + 0.3; backX += ob.len + 0.6 + GAP;
      ob.u = ob.len / o.span; ob.x0 = ob.x - ob.len / 2;
      ob.meshes = [box(scene, ob.len + 0.4, 1.0, 0.3, c.rack, ob.x, 1.95, -0.05, 0.12),
        ...[-1, 1].map((sd) => box(scene, 0.2, 1.45, 0.2, c.rack, ob.x + sd * (ob.len / 2 - 0.3), 0.72, -0.05, 0.06))];
      ob.meshes.forEach((m) => (m.material.transparent = true));
      ob.segs = []; ob.cursor = 0;
    }
    if (["table", "stack", "spot", "line", "counter", "timeline"].includes(o.type)) lastBack = o.type;
    if (o.type === "token") {
      ob.p = piece(o.text, o.color ?? "orange", BIG, WAIT, { op: 0 });
      ob.vis.v0 = [1];
    }
    if (o.type === "diagram") {
      const palette = vivid ? ["purple", "blue", "pink", "green", "orange"] : ["dark", "blue", "purple", "green", "orange"];
      ob.rowY = o.rows.map((_, i) => 1.2 + (o.rows.length - 1 - i) * 1.75);
      ob.steps = o.rows.map((r, i) => r.steps.map((s, j) => {
        const x = RX - 1.2 + j * 4.2;
        const p = piece(s, palette[j % palette.length], [3.3, 1.35, 0.6], [x, ob.rowY[i], -1.2], { op: 0, owner: ob, shadow: false });
        const link = j ? box(scene, 0.9, 0.12, 0.12, vivid ? new THREE.Color(0x8d99d6) : c.ink, x - 2.1, ob.rowY[i], 0, 0.05) : null;
        if (link) { link.castShadow = false; link.visible = false; }
        return { p, link, x };
      }));
    }
    if (o.type === "character") {
      ob.ch = makeCharacter(scene, ROLE[o.color ?? "orange"], { face: !studio });
      ob.moods = [{ t: -1, mood: o.mood ?? "calm" }];
      ob.jumps = [];
      ob.tags = [];
      ob.phase = objs.size * 1.37;
      ob.where = null; // the line or spot it stands in
    }
  }
  // Characters start in their line, or side by side at the front.
  const chars = [...objs.values()].filter((o) => o.type === "character");
  for (const ln of [...objs.values()].filter((o) => o.type === "line")) {
    for (const id of ln.members ?? []) { const ch = objs.get(id); ln.queue.push(ch); ch.where = ln; ch.pos = new Track(ln.slotPos(ln.queue.length - 1)); }
  }
  const free = chars.filter((ch) => !ch.pos);
  free.forEach((ch, i) => (ch.pos = new Track([(i - (free.length - 1) / 2) * 2.4, 0, 4.4])));
  function setTag(ch, t, text, color) {
    if (text === null || text === undefined) return void ch.tags.push({ t, tile: null });
    const tg = tile(scene, text, ROLE.white, 0.95, 0.46, 0.14);
    tg.ink(c.ink, c.ink, 0);
    ch.ch.addTag(tg);
    ch.tags.push({ t, tile: tg, color: color ? ROLE[color] : null });
  }
  for (const ch of chars) if (ch.tag) setTag(ch, -1, ch.tag);

  // Which piece fills a place at a time (pieces can be replaced or copied in).
  const pick = (list, t) => [...list].reverse().find((e) => e.t <= t)?.p ?? null;
  function piecesOf(ref, t) {
    const r = parseRef(ref), o = objs.get(r.id);
    const kind = kindOf(r, o);
    if (kind === "token") return [o.p];
    if (o.type === "blocks") {
      const idx = kind === "object" ? o.members.map((_, i) => i) : range(r.index, r.to);
      return idx.map((i) => pick(o.members[i], t)).filter(Boolean);
    }
    if (o.type === "strip") return (kind === "object" ? o.cellsP : range(r.index, r.to).map((i) => o.cellsP[i]));
    if (o.type === "table") {
      if (kind === "object") return o.cells.flatMap((row) => [pick(row.left, t), pick(row.right, t)]).filter(Boolean);
      const sides = r.side ? [r.side] : ["left", "right"];
      return sides.map((s) => pick(o.cells[r.row][s], t)).filter(Boolean);
    }
    if (o.type === "diagram") return kind === "object" ? o.steps.flat().map((s) => s.p) : [o.steps[r.row][r.step].p];
    return [];
  }
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

  // A place in the world named by a reference, at a time.
  function where(ref, t) {
    const r = parseRef(ref);
    if (r.wait) return WAIT.slice();
    const o = objs.get(r.id), kind = kindOf(r, o);
    if (kind === "token") return o.p.pos.value(t);
    if (kind === "character") return o.pos.value(t).map((v, i) => v + [0, 1, 0.6][i]);
    if (o.type === "blocks") return o.slot(r.index);
    if (o.type === "strip") return o.cellsP[r.index].pos.value(t);
    if (o.type === "table") {
      if (r.beside !== undefined) return o.rack.beside(r.beside);
      if (r.top) return [o.x, o.height + 0.3, 0.6];
      if (r.side) return o.cellPos(r.row, r.side);
      return [o.x, o.rack.y(r.row), 0.6];
    }
    if (o.type === "stack") return [o.x, 2.5, 0.6];
    if (o.type === "spot") return [o.x, 0.16, 0];
    if (o.type === "line") return o.slotPos(0);
    return [0, 1, 0];
  }

  // ---- Characters walking between places ----
  function walk(ch, to, t, delay = 0) {
    const from = ch.pos.value(t + delay);
    const d = Math.hypot(to[0] - from[0], to[2] - from[2]);
    if (d < 0.05) return;
    const dur = Math.min(1.6, Math.max(0.5, d / 4.5));
    ch.pos.to(t + delay, to, dur, 0.3, (x) => x, Math.max(1, Math.round(d / 1.3)));
    sound(t + delay, "hop");
  }
  function arrange(place, t) {
    if (place.type === "line") place.queue.forEach((ch, i) => walk(ch, place.slotPos(i), t, 0.12 * i));
    else place.occupants.forEach((ch, i) => walk(ch, place.place(i, place.occupants.length), t));
  }
  function leave(ch, t) {
    const old = ch.where;
    if (!old) return;
    ch.where = null;
    if (old.type === "line") { old.queue = old.queue.filter((x) => x !== ch); arrange(old, t + 0.15); }
    else { old.occupants = old.occupants.filter((x) => x !== ch); arrange(old, t + 0.15); }
  }
  function goTo(ch, ref, t) {
    const r = parseRef(ref), target = r.wait ? null : objs.get(r.id);
    if (target?.type === "spot" && kindOf(r, target) === "object") {
      target.occupants.push(ch); ch.where = target;
      arrange(target, t);
    } else walk(ch, where(ref, t).map((v, i) => (i === 1 ? 0 : v)), t);
  }

  // ---- Overlays: labels, verdict, path, headline, host, captions ----
  const labels = [], verdicts = [], paths = [], focuses = [], headlines = [], hostEvents = [], bursts = [];
  const labelOn = new Map();
  function addLabel(html, cls, at, opacity, style = "") {
    const el = document.createElement("div");
    el.className = `label ${cls}`;
    el.innerHTML = html;
    if (style) el.style.cssText = style;
    stage.insertBefore(el, stage.querySelector("#fade"));
    labels.push({ el, at, opacity });
    return el;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  const visOf = (o) => (t) => o.vis.value(t)[0];
  for (const o of objs.values()) {
    const sub = o.subtitle ? `<small>${esc(o.subtitle)}</small>` : "";
    if (o.type === "table") {
      if (o.title) addLabel(esc(o.title) + sub, "", () => [o.x, o.height + 0.62, 0], visOf(o));
      o.columns.forEach((col, j) => addLabel(esc(col), "small light", () => [o.x + (j ? 1.55 : -1.55), o.height - 0.42, 0.4], visOf(o)));
    }
    if (o.type === "strip" && o.title) addLabel(esc(o.title) + sub, "", () => o.titleAt, visOf(o));
    if (o.type === "stack" && o.title) addLabel(esc(o.title), "", () => [o.x, 3.5, 0], visOf(o));
    if (o.type === "spot") addLabel(esc(o.title), "place", () => [o.x, 3.35, 0], visOf(o), `--tint:${labelColor(o.color ?? "yellow")}`);
    if (o.type === "line") {
      addLabel(esc(o.title), "place", () => [o.x, 3.35, 0], visOf(o), `--tint:${labelColor(o.color ?? "teal")}`);
      addLabel("front", "small", () => [o.x + o.len / 2 + 0.75, 0.35, 0.6], visOf(o));
    }
    if (o.type === "counter") {
      addLabel(esc(o.title), "place", () => [o.x, 3.65, 0], visOf(o), `--tint:${labelColor(o.color ?? "yellow")}`);
      o.numEl = addLabel("", "counter", () => [o.x, 2.35, 0.25], visOf(o), `--tint:${labelColor(o.color ?? "yellow")}`);
    }
    if (o.type === "timeline") {
      addLabel(esc(o.title), "place", () => [o.x, 3.05, 0], visOf(o), "--tint:#c9d2ff");
      const every = o.span > 12 ? 2 : 1;
      for (let i = 0; i <= o.span; i += every) addLabel(`${i}${i === o.span && o.unit ? ` ${esc(o.unit)}` : ""}`, "small light tick", () => [o.x0 + i * o.u, 1.2, 0.2], visOf(o));
    }
    if (o.type === "character") addLabel(esc(o.name), "name", (t) => { const p = o.pos.value(t); return [p[0], -0.05, p[2] + 1.0]; }, visOf(o), `--tint:${labelColor(o.color ?? "orange")}`);
    if (o.type === "diagram") o.rows.forEach((row, i) => {
      const first = o.steps[i][0].p;
      addLabel(esc(row.label), "side", () => [RX - 5.2, o.rowY[i], 0], (t) => first.op.value(t)[0]);
    });
  }
  function labelAnchor(ref) {
    const r = parseRef(ref), o = objs.get(r.id), kind = kindOf(r, o);
    return (t) => {
      if (o.type === "table") return [o.x, o.height + 1.5, 0];
      if (o.type === "stack") return [o.x, 4.3, 0];
      if (["spot", "line", "counter", "timeline"].includes(o.type)) return [o.x, 4.2, 0];
      if (kind === "character") { const p = o.pos.value(t); return [p[0], p[1] + 2.75, p[2] + 0.3]; }
      const ps = piecesOf(ref, t);
      const avg = [0, 1, 2].map((i) => ps.reduce((s, p) => s + p.pos.value(t)[i], 0) / Math.max(ps.length, 1));
      const up = kind === "token" ? 1.25 : o.type === "strip" ? 0.75 : 1.4;
      return [avg[0], avg[1] + up, avg[2] + 0.25];
    };
  }

  // ---- Confetti ----
  const CONFETTI = ["orange", "blue", "green", "purple", "yellow", "pink", "teal"];
  function burst(at, t) {
    const n = 56, rand = seeded(bursts.length * 7919 + 17);
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.12), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, transparent: true }), n);
    const bits = Array.from({ length: n }, (_, i) => {
      mesh.setColorAt(i, ROLE[CONFETTI[i % CONFETTI.length]]);
      const a = rand() * Math.PI * 2, up = 4 + rand() * 4, out = 1.5 + rand() * 3;
      return { v: [Math.cos(a) * out, up, Math.sin(a) * out * 0.6 + 1], w: [rand() * 9, rand() * 9, rand() * 9] };
    });
    mesh.visible = false;
    scene.add(mesh);
    bursts.push({ t, at, mesh, bits });
    sound(t, "sparkle");
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), s4 = new THREE.Vector3(), p4 = new THREE.Vector3();
  function drawBursts(t) {
    for (const b of bursts) {
      const k = t - b.t;
      b.mesh.visible = k >= 0 && k < 2.4;
      if (!b.mesh.visible) continue;
      const fade = 1 - span(k, 1.5, 2.4);
      b.bits.forEach((bit, i) => {
        p4.set(b.at[0] + bit.v[0] * k, b.at[1] + bit.v[1] * k - 4.9 * k * k, b.at[2] + bit.v[2] * k);
        q4.setFromEuler(e4.set(bit.w[0] * k, bit.w[1] * k, bit.w[2] * k));
        m4.compose(p4, q4, s4.setScalar(fade));
        b.mesh.setMatrixAt(i, m4);
      });
      b.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ---- Actions ----
  const highlight = (ps, t, colors, seconds, slot) => {
    ps.forEach((p, i) => {
      p.litColor.to(t, rgb(colors[i] ?? colors[0]), 0.001);
      p.lit.to(t, 1, 0.4).to(t + seconds, 0, 0.4);
      p.lift.to(t, 0.35, 0.4).to(t + seconds, 0, 0.4);
    });
    slot?.to(t, 0.68, 0.4).to(t + seconds, 0.38, 0.4);
  };
  // Showing a line or a spot shows whoever stands in it.
  const appear = (o, t) => {
    if (o.vis.value(t)[0] < 0.5) { sound(t, "pop"); pop(o.pop, t, o.type === "character" ? 0.2 : 0.7); }
    o.vis.to(t, 1, 0.4);
    for (const ch of o.queue ?? o.occupants ?? []) if (ch.vis.value(t)[0] < 0.5) appear(ch, t + 0.15);
  };
  const firstEmptyRow = (o, t) => o.cells.findIndex((row) => !pick(row.left, t) && !pick(row.right, t));
  const act = {
    show(a, t) {
      const r = parseRef(a.show), o = objs.get(r.id), kind = kindOf(r, o);
      if (kind === "object" || kind === "character") {
        appear(o, t);
        if (o.type === "blocks" && !o.shownOnce) {
          o.shownOnce = true;
          o.members.forEach((m, i) => m[0].p.pos.to(t + i * 0.1, o.slot(i), 0.5, 0, vivid ? backOut : null));
        }
        if (o.type === "strip" && vivid) o.cellsP.forEach((p, i) => pop(p.scale, t + i * 0.04));
        return;
      }
      if (kind === "token") {
        if (a.at) o.p.pos.to(t, where(a.at, t), 0.001);
        if (a.scale) o.p.scale.to(t, a.scale, 0.001);
        o.p.op.to(t, 1, 0.35);
        sound(t, "pop");
        return;
      }
      if (kind === "step") {
        const s = o.steps[r.row][r.step];
        s.p.op.to(t - 0.15, 1, 0.5);
        s.p.pos.to(t - 0.15, [s.x, o.rowY[r.row], 0], 0.5, 0, vivid ? backOut : null);
        s.shownAt = t + 0.1;
        sound(t, "pop");
        return;
      }
      for (const p of piecesOf(a.show, t)) p.op.to(t, 1, 0.4);
    },
    hide(a, t) {
      const r = parseRef(a.hide), o = objs.get(r.id), kind = kindOf(r, o);
      if (kind === "object" || kind === "character") return void o.vis.to(t, 0, 0.4);
      for (const p of piecesOf(a.hide, t)) p.op.to(t, 0, 0.4);
    },
    focus(a, t) {
      for (const id of a.focus) {
        const o = objs.get(id);
        if (o.vis.value(t)[0] < 1 && o.type !== "token") appear(o, t);
      }
      focuses.push({ t, ids: a.focus });
    },
    label(a, t) {
      const prev = labelOn.get(a.label);
      if (prev) prev.end = t;
      if (a.text === null) return void labelOn.delete(a.label);
      const seg = { t, end: 1e9 }; // a finite "never", so the fade maths can't turn into NaN
      labelOn.set(a.label, seg);
      const at = labelAnchor(a.label), owner = objs.get(parseRef(a.label).id);
      addLabel(esc(a.text) + (a.sub ? `<small>${esc(a.sub)}</small>` : ""), vivid ? "bubble" : "", at, (time) => span(time, seg.t, seg.t + 0.3) * (1 - span(time, seg.end - 0.1, seg.end + 0.2)) * owner.vis.value(time)[0]);
    },
    paint(a, t) {
      const target = objs.get(parseRef(a.paint).id);
      if (target.type === "spot") return void target.padColor.to(t, rgb(a.color), 0.5);
      for (const p of piecesOf(a.paint, t)) { p.base.to(t, rgb(a.color), 0.5); p.ink.to(t, inkOf(a.color), 0.5); }
    },
    highlight(a, t) {
      const r = parseRef(a.highlight), o = objs.get(r.id);
      const ps = piecesOf(a.highlight, t);
      highlight(ps, t, a.colors ?? (ps.length > 1 ? ["orange", "green"] : ["orange"]), a.seconds ?? 3.5, o.type === "table" && r.row !== undefined && !r.side ? o.slotZ[r.row] : null);
      sound(t, "tick");
    },
    move(a, t) {
      const r = parseRef(a.move), o = objs.get(r.id);
      if (kindOf(r, o) === "character") { if (o.vis.value(t)[0] < 0.5) appear(o, t); leave(o, t); return goTo(o, a.to, t); }
      const [p] = piecesOf(a.move, t);
      const dur = a.seconds ?? 1;
      if (p.op.value(t)[0] < 0.5) p.op.to(t, 1, 0.3);
      p.pos.to(t, where(a.to, t), dur, a.arc ?? 0.3);
      if (a.scale) p.scale.to(t, a.scale, dur);
      sound(t, "whoosh");
    },
    put(a, t) {
      const tok = objs.get(a.put), r = parseRef(a.into), o = objs.get(r.id);
      const old = pick(o.members[r.index], t);
      if (old && old !== tok.p) old.op.to(t, 0, 0.4);
      tok.p.pos.to(t, o.slot(r.index), 1, a.arc ?? 2);
      tok.p.scale.to(t, 1, 1);
      tok.p.owners.add(o);
      o.members[r.index].push({ t, p: tok.p });
      sound(t, "whoosh");
    },
    split(a, t) { const o = objs.get(a.split); o.split = a.after; o.members.forEach((m, i) => pick(m, t)?.pos.to(t, o.slot(i), 0.8)); },
    join(a, t) { const o = objs.get(a.join); o.split = null; o.members.forEach((m, i) => pick(m, t)?.pos.to(t, o.slot(i), 0.5)); },
    scan(a, t) {
      const o = objs.get(a.scan), from = a.from ? where(a.from, t) : WAIT;
      const judge = t + (a.judge ?? 1.6), seconds = a.seconds ?? 3.5;
      o.cells.forEach((row, i) => {
        const left = pick(row.left, t);
        if (!left || left.op.value(t)[0] < 0.5) return;
        const p = piece(a.value, "orange", SMALL, [from[0], from[1], from[2] - 0.5], { op: 0, scale: 0.7, owner: o });
        p.op.to(t, 1, 0.2);
        p.pos.to(t, o.rack.beside(i), 0.55);
        p.scale.to(t, 1, 0.55);
        if (i === a.match) {
          highlight([left, pick(row.right, t)].filter(Boolean), judge, ["orange", "green"], seconds, o.slotZ[i]);
          p.op.to(judge + seconds, 0, 0.4);
        } else p.op.to(judge, 0, 0.4);
      });
      sound(t, "whoosh");
      sound(judge, a.match === null ? "buzz" : "ding");
    },
    copy(a, t) {
      const s = parseRef(a.copy), d = parseRef(a.to), so = objs.get(s.id), dob = objs.get(d.id);
      const sides = s.side ? [[s.side, d.side]] : [["left", "left"], ["right", "right"]];
      for (const [ss, ds] of sides) {
        const src = pick(so.cells[s.row][ss], t);
        if (!src) continue;
        const from = so.cellPos(s.row, ss);
        const p = piece(src.text, "grey", SMALL, [from[0], from[1], 1], { op: 0, owner: dob });
        p.op.to(t, 1, 0.2);
        p.pos.to(t, dob.cellPos(d.row, ds), 1.1, 0.7);
        p.litColor.to(t, rgb(ds === "left" ? "orange" : "green"), 0.001);
        p.lit.to(t, 1, 0.2).to(t + 1.6, 0, 0.5);
        dob.cells[d.row][ds].push({ t: t + 0.5, p });
      }
      sound(t, "whoosh");
    },
    change(a, t) {
      const r = parseRef(a.change), o = objs.get(r.id);
      const [old] = piecesOf(a.change, t);
      const p = piece(a.value || " ", "grey", r.side ? SMALL : BIG, old ? old.pos.value(t) : where(a.change, t), { op: 0, owner: o.type === "token" ? null : o });
      p.base.v0 = old ? old.base.value(t) : rgb("grey");
      p.scale.v0 = old ? old.scale.value(t) : [1];
      p.op.to(t, 1, 0.35);
      old?.op.to(t, 0, 0.35);
      if (a.color) { p.litColor.to(t, rgb(a.color), 0.001); p.lit.v0 = [1]; p.lit.to(t + 2.5, 0, 0.5); }
      if (o.type === "table") o.cells[r.row][r.side].push({ t, p });
      else if (o.type === "blocks") o.members[r.index].push({ t, p });
      sound(t, "tick");
    },
    verdict(a, t) { verdicts.push({ t, text: a.verdict }); if (a.verdict) sound(t, "ding"); },
    path(a, t) { paths.push({ t, steps: a.path, lit: a.lit ?? 0 }); },
    mood(a, t) {
      const o = objs.get(a.mood);
      o.moods.push({ t, mood: a.is });
      if (LIVELY.includes(a.is) && !studio) { o.jumps.push(t); sound(t, "boing"); }
    },
    tag(a, t) { const o = objs.get(a.tag); setTag(o, t, a.text, a.color); sound(t, "tick"); },
    enqueue(a, t) {
      const o = objs.get(a.enqueue);
      if (o.type === "line") {
        const ch = objs.get(a.who);
        if (ch.vis.value(t)[0] < 0.5) appear(ch, t);
        leave(ch, t);
        o.queue.push(ch); ch.where = o;
        return walk(ch, o.slotPos(o.queue.length - 1), t);
      }
      const i = firstEmptyRow(o, t);
      if (i < 0) return;
      ["left", "right"].forEach((side, j) => {
        const to = o.cellPos(i, side);
        const p = piece(a.row[j] || " ", "grey", SMALL, [to[0] + 4.5, to[1], 1.2], { op: 0, owner: o });
        p.op.to(t, 1, 0.2);
        p.pos.to(t + j * 0.08, to, 0.7, 0.4);
        if (a.color) { p.litColor.to(t, rgb(a.color), 0.001); p.lit.v0 = [1]; p.lit.to(t + 2.2, 0, 0.5); }
        o.cells[i][side].push({ t, p });
      });
      sound(t, "whoosh");
    },
    dequeue(a, t) {
      const o = objs.get(a.dequeue);
      if (o.type === "line") {
        const ch = o.queue.shift();
        if (!ch) return;
        ch.where = null;
        arrange(o, t + 0.25);
        if (a.to) return goTo(ch, a.to, t);
        const p = ch.pos.value(t);
        walk(ch, [p[0] + 3, 0, p[2] + 2], t);
        return void ch.vis.to(t + 0.7, 0, 0.4);
      }
      const shift = t + 0.3;
      for (const side of ["left", "right"]) {
        const gone = pick(o.cells[0][side], t);
        if (gone) { gone.op.to(t, 0, 0.35); gone.pos.to(t, gone.pos.value(t).map((v, i) => v + [0, 1.2, 0.6][i]), 0.4); }
        for (let i = 0; i < o.cells.length; i++) {
          const next = i + 1 < o.cells.length ? pick(o.cells[i + 1][side], t) : null;
          o.cells[i][side].push({ t: shift, p: next });
          if (next) next.pos.to(shift, o.cellPos(i, side), 0.5, 0.15);
        }
      }
      sound(t, "whoosh");
    },
    headline(a, t) { headlines.push({ t, text: a.headline, color: a.color ?? "pink", seconds: a.seconds ?? 2.6 }); if (a.headline) sound(t, "hit"); },
    burst(a, t) {
      const r = parseRef(a.burst), o = objs.get(r.id), kind = kindOf(r, o);
      let at;
      if (kind === "character") at = o.pos.value(t + 0.3).map((v, i) => v + [0, 2.2, 0.4][i]);
      else if (o.type === "diagram" || kind === "object") { const b = boxOf(o.id, t + 0.3); at = [(b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2 + 0.5]; }
      else at = where(a.burst, t);
      if (!studio) burst(at, t);
    },
    count(a, t) {
      const o = objs.get(a.count);
      o.val.to(t, a.to, a.seconds ?? 1.5, 0, (x) => x);
      o.decimals = Math.max(o.decimals ?? 0, Number.isInteger(a.to) ? 0 : 1);
      sound(t, "tick"); sound(t + (a.seconds ?? 1.5), "tick");
    },
    segment(a, t) {
      const o = objs.get(a.segment), dur = a.seconds ?? 1.2;
      const w = a.length * o.u, start = o.x0 + o.cursor * o.u;
      o.cursor += a.length;
      const g = tile(scene, a.text || " ", ROLE[a.color ?? "blue"], Math.max(0.1, w - 0.08), 0.7, 0.36);
      g.position.set(start + w / 2, 1.95, 0.2);
      o.segs.push({ g, t, dur, w });
      sound(t, "tick");
    },
    emit(a, t) {
      const r = parseRef(a.emit), o = objs.get(r.id), n = a.times ?? 3, seconds = a.seconds ?? 2;
      const rand = seeded(Math.round(t * 1000) + n);
      for (let i = 0; i < n; i++) {
        const t0 = t + (i * seconds) / n, dx = (rand() - 0.5) * 1.1;
        const base = (time) => {
          if (kindOf(r, o) === "character") { const p = o.pos.value(time); return [p[0], p[1] + 2.3, p[2]]; }
          if (o.type === "token") return o.p.pos.value(time);
          return [o.x ?? 0, 2.6, 0];
        };
        addLabel(esc(a.text), "emit", (time) => { const k = clamp((time - t0) / 1.6), b = base(time); return [b[0] + dx + Math.sin(k * 6) * 0.15, b[1] + k * 1.7, b[2] + 0.3]; },
          (time) => (time < t0 || time > t0 + 1.6 ? 0 : Math.sin(Math.PI * clamp((time - t0) / 1.6))), `--tint:${CSS[a.color ?? "yellow"]}`);
      }
    },
    host(a, t) { hostEvents.push({ t, act: a.host, say: a.say ?? null }); sound(t, a.say ? "blip" : "pop"); },
  };

  // ---- Camera helpers: the box an object fills at a time ----
  function boxOf(id, t) {
    const o = objs.get(id), b = new THREE.Box3();
    const add = (p, half) => { b.expandByPoint(new THREE.Vector3(p[0] - half[0], p[1] - half[1], p[2] - half[2])); b.expandByPoint(new THREE.Vector3(p[0] + half[0], p[1] + half[1], p[2] + half[2])); };
    if (o.type === "blocks") { o.members.forEach((m) => add(pick(m, t).pos.value(t), [0.65, 0.8, 0.25])); b.max.y += 1.5; }
    if (o.type === "token") add(o.p.pos.value(t), [0.8, 1, 0.3]);
    if (o.type === "strip") { o.cellsP.forEach((p) => add(p.pos.value(t), [0.5, 0.4, 0.25])); if (o.title) b.min.x -= 3.6; }
    if (o.type === "table") add([o.x, (o.height + 1.2) / 2, 0], [2.75, (o.height + 1.2) / 2, 0.35]); // floor up to the title
    if (o.type === "stack") add([o.x, 1.9, 0], [1.8, 2, 1.8]);
    if (o.type === "spot") add([o.x, 1.8, 0], [2.1, 1.8, 1.2]);
    if (o.type === "line") add([o.x, 1.8, 0], [o.len / 2 + 0.2, 1.8, 1.2]);
    if (o.type === "counter") add([o.x, 2.1, 0], [1.9, 2.0, 0.4]);
    if (o.type === "timeline") add([o.x, 1.9, 0], [o.len / 2 + 0.5, 1.6, 0.4]);
    if (o.type === "character") { const p = o.pos.value(t); add([p[0], p[1] + 1.15, p[2]], [1.0, 1.75, 0.7]); }
    if (o.type === "diagram") { o.steps.forEach((row, i) => row.forEach((s) => add([s.x, o.rowY[i], 0], [1.65, 0.7, 0.3]))); b.min.x = Math.min(b.min.x, RX - (vivid ? 10 : 6.8)); }
    return b;
  }

  const beats = board.beats.map((b, i) => ({ ...b, time: beatTime(b, timing), i })).sort((x, y) => x.time - y.time || x.i - y.i);
  for (const b of beats) for (const a of b.do) act[Object.keys(a).find((k) => k in act)](a, b.time);

  // ---- Camera: frame what each focus names, after things have moved ----
  const tanV = Math.tan(THREE.MathUtils.degToRad(15)), tanH = tanV * (W / H);
  const DIR = new THREE.Vector3(0.03, 0.2, 1).normalize();
  const camPos = new Track([0, 3, 15]), camLook = new Track([0, 1, 0]), cuts = [];
  focuses.forEach((f, i) => {
    const b = new THREE.Box3();
    for (const id of f.ids) b.union(boxOf(id, f.t + 1.2));
    const size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3());
    // Vivid frames leave room at the bottom left for Bit and the captions.
    const d = Math.max((size.x / 2) / (tanH * (vivid ? 0.8 : 0.9)), (size.y / 2) / (tanV * (vivid ? 0.6 : 0.66)), 9) + size.z / 2;
    const look = [mid.x - (vivid ? d * 0.03 : 0), mid.y + size.y * 0.02 - (vivid ? d * 0.035 : 0), mid.z];
    const pos = [look[0] + DIR.x * d, look[1] + DIR.y * d, look[2] + DIR.z * d];
    if (i === 0) { camPos.v0 = pos; camLook.v0 = look; return; }
    const far = Math.abs(look[0] - camLook.last()[0]) > 30;
    if (far) { cuts.push(f.t); sound(f.t, "whoosh"); }
    camPos.to(f.t, pos, far ? 0.001 : 1.4);
    camLook.to(f.t, look, far ? 0.001 : 1.4);
  });
  // A small push-in on big moments.
  const punches = [...headlines, ...verdicts].filter((x) => x.text).map((x) => x.t);
  const punch = (t) => Math.max(0, ...punches.map((p) => span(t, p, p + 0.25) * (1 - span(t, p + 0.7, p + 1.6))));

  // ---- Bit, the host, and the moving background (vivid) ----
  const host = vivid && !studio ? makeHost() : null;
  const bubbleEl = stage.querySelector("#bubble"), headlineEl = stage.querySelector("#headline");
  const shapes = [];
  if (vivid) {
    const bg = document.createElement("div");
    bg.id = "bg";
    stage.prepend(bg);
    const rand = seeded(42), tints = ["blue", "purple", "teal", "pink", "blue", "purple"];
    for (let i = 0; i < 6; i++) {
      const el = document.createElement("i");
      el.className = "glow";
      el.style.setProperty("--c", CSS[tints[i]]);
      const size = 380 + rand() * 420;
      el.style.width = el.style.height = `${size}px`;
      bg.append(el);
      shapes.push({ el, x: rand() * 100 - 15, y: rand() * 100, speed: 0.25 + rand() * 0.35, spin: 0, sway: rand() * 6, size });
    }
    shapes.bg = bg;
  }
  function drawHost(t) {
    if (!host) return false;
    const ev = [...hostEvents].reverse().find((e) => e.t <= t);
    const first = hostEvents[0];
    if (!ev) return false;
    const awayK = ev.act === "away" ? clamp((t - ev.t) / 0.5) : 0;
    if (awayK >= 1) return false;
    const k = t - ev.t, enter = clamp((t - first.t) / 0.6);
    const g = host.group;
    g.position.set(0, -3.2 * (1 - backOut(enter)) - 3.2 * span(awayK, 0, 1) + Math.sin(t * 2.4) * 0.05, 0);
    g.rotation.set(0, Math.sin(t * 0.7) * 0.12, 0);
    g.scale.setScalar(1);
    const [L, R] = host.hands;
    L.position.set(-1.02, -0.28 + Math.sin(t * 2.4 + 1) * 0.04, 0.15);
    R.position.set(1.02, -0.28 + Math.sin(t * 2.4 + 2) * 0.04, 0.15);
    const live = (dur) => k < dur;
    if (ev.act === "wave" && live(1.8)) R.position.set(1.05 + Math.sin(k * 12) * 0.16, 0.55, 0.2);
    if (ev.act === "point") { R.position.set(1.4, 0.15, 0.45); g.rotation.y += 0.35 * span(k, 0, 0.3); }
    if (ev.act === "think") { L.position.set(-0.45, -0.45, 0.7); g.rotation.z = 0.08; }
    if (ev.act === "cheer" && live(1.4)) { L.position.set(-0.95, 0.85, 0.2); R.position.set(0.95, 0.85, 0.2); g.position.y += Math.abs(Math.sin(k * 9)) * 0.3; }
    if (ev.act === "wow") { L.position.set(-1.3, 0.25, 0.3); R.position.set(1.3, 0.25, 0.3); g.scale.setScalar(1 + 0.08 * Math.exp(-k * 4) * Math.sin(k * 20)); }
    if (ev.act === "nod" && live(1.1)) g.rotation.x = Math.sin(k * 11) * 0.14;
    const blink = (t % 4.3) < 0.13;
    host.setFace(hostFace(ev.act, blink));
    return true;
  }

  // ---- Captions: whole sentences (classic) or short word-by-word chunks (vivid) ----
  const fadeEl = stage.querySelector("#fade"), captionEl = stage.querySelector("#caption"), verdictEl = stage.querySelector("#verdict"), pathEl = stage.querySelector("#path");
  const lines = timing.scenes.flatMap((s) => s.lines);
  const termList = captions.terms ?? [];
  const keywords = termList.length ? new RegExp(`\\b(${termList.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "g") : null;
  const chunks = [];
  if (vivid) for (const l of lines) {
    const words = [...l.text.matchAll(/\S+/g)].map((m) => ({ text: m[0], at: m.index }));
    const keyRanges = keywords ? [...l.text.matchAll(new RegExp(keywords.source, "gi"))].map((m) => [m.index, m.index + m[0].length]) : [];
    const weight = (w) => w.text.length + 2 + (/[,;:]$/.test(w.text) ? 4 : 0);
    const total = words.reduce((s, w) => s + weight(w), 0);
    let acc = 0;
    for (const w of words) {
      w.start = l.start + (l.end - l.start) * (acc / total);
      acc += weight(w);
      w.key = keyRanges.some(([a, b]) => w.at < b && w.at + w.text.length > a);
    }
    let cur = [];
    words.forEach((w, i) => {
      cur.push(w);
      const long = cur.length >= 6 || (cur.length >= 3 && /[,;:]$/.test(w.text));
      if (long || i === words.length - 1) { chunks.push({ words: cur, start: cur[0].start, end: l.end }); cur = []; }
    });
  }
  chunks.forEach((ch, i) => { const next = chunks[i + 1]; if (next && next.start < ch.end) ch.end = next.start; });
  const latest = (list, t) => [...list].reverse().find((x) => x.t <= t);
  let pathKey = "", capKey = "";
  const v = new THREE.Vector3();

  function seekTo(t) {
    const look = camLook.value(t);
    const pos = camPos.value(t);
    if (vivid) {
      pos[0] += Math.sin(t * 0.21) * 0.35; pos[1] += Math.sin(t * 0.17 + 1) * 0.18;
      const k = 1 - 0.045 * punch(t);
      for (let i = 0; i < 3; i++) pos[i] = look[i] + (pos[i] - look[i]) * k;
    }
    camera.position.fromArray(pos);
    camera.lookAt(...look);
    camera.updateMatrixWorld();
    sun.position.set(look[0] - 6, 13, 11);
    sun.target.position.set(look[0], 0, 0);

    for (const p of pieces) drawPiece(p, t);
    for (const o of objs.values()) {
      const vis = o.vis.value(t)[0];
      if (o.type === "table") {
        o.rack.place(0, vis > 0.01);
        o.rack.group.traverse((m) => { if (m.material) { m.material.transparent = vis < 1; m.material.opacity = vis; } });
        o.rack.slots.forEach((s, i) => (s.position.z = o.slotZ[i].value(t)[0]));
      }
      if (o.type === "stack") for (const m of o.meshes) { m.visible = vis > 0.01; m.material.opacity = vis; }
      if (o.type === "counter") {
        for (const m of o.meshes) { m.visible = vis > 0.01; m.material.opacity = vis; }
        const val = o.val.value(t)[0];
        o.numEl.innerHTML = `${o.decimals ? val.toFixed(1) : Math.round(val)}${o.unit ? `<small> ${esc(o.unit)}</small>` : ""}`;
      }
      if (o.type === "timeline") {
        for (const m of o.meshes) { m.visible = vis > 0.01; m.material.opacity = vis; }
        for (const sg of o.segs) {
          const k = span(t, sg.t, sg.t + sg.dur), [body, face] = sg.g.children;
          sg.g.visible = t >= sg.t && vis > 0.01;
          body.scale.x = Math.max(0.001, k);
          body.position.x = -(sg.w / 2) * (1 - k);
          body.material.opacity = vis;
          face.material.opacity = vis * span(t, sg.t + sg.dur - 0.15, sg.t + sg.dur + 0.2);
        }
      }
      if (o.type === "spot") { cA.fromArray(o.padColor.value(t)); for (const m of o.meshes) { m.material.color.copy(cA); m.material.emissive.copy(cA); } o.meshes[0].material.color.multiplyScalar(0.55); }
      if (o.type === "spot" || o.type === "line") for (const m of o.meshes) {
        m.visible = vis > 0.01;
        m.material.opacity = vis * (m === o.meshes[0] && o.type === "line" ? 0.55 : 1);
        if (o.type === "spot" && m === o.meshes[0]) m.material.emissiveIntensity = 0.16 + 0.06 * Math.sin(t * 3);
      }
      if (o.type === "diagram") o.steps.flat().forEach((s) => s.link && (s.link.visible = s.shownAt !== undefined && t >= s.shownAt));
      if (o.type === "character") {
        const { v: at, lift } = o.pos.at(t);
        const jump = Math.max(0, ...o.jumps.map((j) => (t >= j && t < j + 0.5 ? Math.sin(Math.PI * (t - j) / 0.5) : 0)));
        const g = o.ch.group;
        g.position.set(at[0], at[1] + lift + jump * 0.55, at[2]);
        const s = o.pop.value(t)[0];
        g.scale.setScalar(s);
        const m = latest(o.moods, t), mood = m.mood;
        const frozen = mood === "frozen" ? span(t, m.t, m.t + 0.6) : 0;
        const breathe = Math.sin(t * 2.6 + o.phase) * (1 - frozen);
        o.ch.inner.scale.set(1 - 0.012 * breathe, 1 + 0.025 * breathe, 1);
        o.ch.inner.rotation.set(0, Math.sin(t * 0.6 + o.phase) * 0.12 * (1 - frozen), lift ? Math.sin(t * 14) * 0.05 : 0);
        if (mood === "impatient") { g.position.x += Math.sin(t * 38) * 0.035; o.ch.inner.rotation.z = Math.sin(t * 9) * 0.04; }
        o.ch.tint(frozen);
        o.ch.setFace(faceTexture(mood, mood !== "frozen" && ((t + o.phase) % 3.9) < 0.13));
        o.ch.fade(vis);
        const tag = latest(o.tags, t);
        for (const tg of o.tags) if (tg.tile) {
          const on = tg === tag;
          tg.tile.fade(on ? vis : 0);
          if (on) {
            tg.tile.scale.setScalar(tg.t > 0 ? 0.6 + 0.4 * backOut(clamp((t - tg.t) / 0.4)) : 1);
            if (tg.color) tg.tile.paint(ROLE.white, tg.color, 1 - span(t, tg.t + 1.2, tg.t + 2));
          }
        }
      }
    }
    drawBursts(t);
    for (const l of labels) {
      v.fromArray(l.at(t)).project(camera);
      const off = Math.abs(v.x) > 1.3 || v.z > 1;
      l.el.style.opacity = off ? 0 : l.opacity(t);
      if (!off) l.el.style.transform = `translate(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px) translate(-50%, -50%)`;
    }

    const path = latest(paths, t);
    const key = path?.steps ? path.steps.join("|") + path.lit : "";
    if (key !== pathKey) {
      pathKey = key;
      const tint = vivid ? ["purple", "blue", "pink", "green", "orange"] : ["dark", "blue", "purple", "green", "orange"];
      pathEl.innerHTML = path?.steps ? path.steps.map((s, i) => `${i ? `<i style="background:${i < path.lit ? "#18202e" : ""}"></i>` : ""}<span style="${i < path.lit ? `background:${CSS[tint[i]]};color:#fff` : ""}">${esc(s)}</span>`).join("") : "";
    }
    const pathStart = path?.steps ? [...paths].reverse().find((x) => x.t <= t && (paths.indexOf(x) === 0 || !paths[paths.indexOf(x) - 1].steps)) : null;
    pathEl.style.opacity = path?.steps ? span(t, pathStart?.t ?? path.t, (pathStart?.t ?? path.t) + 0.4) : 0;
    const verdict = latest(verdicts, t);
    verdictEl.textContent = verdict?.text ?? "";
    verdictEl.style.opacity = verdict?.text ? clamp((t - verdict.t) / 0.2) : 0;
    if (vivid) verdictEl.style.transform = `scale(${verdict?.text ? 0.5 + 0.5 * backOut(clamp((t - verdict.t) / 0.4)) : 1})`;

    if (vivid) {
      const h = latest(headlines, t);
      const k = h ? t - h.t : 0;
      const on = h?.text && k < h.seconds;
      headlineEl.textContent = on ? h.text : "";
      if (on) {
        headlineEl.style.setProperty("--c", CSS[h.color]);
        headlineEl.style.opacity = clamp(k / 0.1) * (1 - span(k, h.seconds - 0.3, h.seconds));
        headlineEl.style.transform = studio ? `scale(${0.9 + 0.1 * clamp(k / 0.3)})` : `scale(${0.3 + 0.7 * backOut(clamp(k / 0.45))}) rotate(${-3 + Math.sin(k * 6) * 1.5 * Math.exp(-k * 1.5)}deg)`;
      } else headlineEl.style.opacity = 0;
      if (shapes.bg) shapes.bg.style.backgroundPosition = `${t * 6}px ${-t * 3}px`;
      for (const s of shapes) {
        const y = ((s.y - t * s.speed) % 130 + 130) % 130 - 30;
        s.el.style.transform = `translate(${(s.x + Math.sin(t * 0.3 + s.sway) * 2) * 19.2}px, ${y * 10.8}px) rotate(${t * s.spin}deg)`;
      }
      const ev = latest(hostEvents, t);
      const sayOn = ev?.say && t < ev.t + Math.min(4.5, Math.max(2.4, ev.say.length * 0.08 + 1.6));
      bubbleEl.textContent = sayOn ? ev.say : "";
      bubbleEl.style.opacity = sayOn ? clamp((t - ev.t) / 0.15) : 0;
      bubbleEl.style.transform = `scale(${sayOn ? 0.4 + 0.6 * backOut(clamp((t - ev.t) / 0.35)) : 1})`;
    }

    const cut = Math.max(0, ...cuts.map((ct) => 1 - clamp(Math.abs(t - ct) / 0.35)));
    fadeEl.style.opacity = Math.max(cut, 1 - span(t, 0, 0.3));
    if (vivid) {
      const chunk = captions.show ? chunks.find((ch) => t >= ch.start - 0.05 && t < ch.end) : null;
      const active = chunk ? chunk.words.findLastIndex((w) => w.start <= t) : -1;
      const ck = chunk ? `${chunks.indexOf(chunk)}|${active}` : "";
      if (ck !== capKey) {
        capKey = ck;
        captionEl.innerHTML = chunk ? chunk.words.map((w, i) => `<span class="${[w.key ? "key" : "", i === active ? "on" : ""].join(" ").trim()}">${esc(w.text)}</span>`).join(" ") : "";
      }
    } else {
      const line = lines.find((l) => t >= l.start - 0.05 && t < l.end);
      captionEl.innerHTML = captions.show && line ? (keywords ? esc(line.text).replace(keywords, "<b>$1</b>") : esc(line.text)) : "";
    }

    if (vivid) {
      renderer.setViewport(0, 0, W, H);
      renderer.clear();
      renderer.render(scene, camera);
      if (drawHost(t)) {
        renderer.setViewport(14, 0, 380, 440);
        renderer.clearDepth();
        renderer.render(host.scene, host.camera);
      }
    } else renderer.render(scene, camera);
  }

  sfx.sort((a, b) => a.t - b.t);
  const cues = sfx.filter((s, i) => !sfx.slice(Math.max(0, i - 4), i).some((p) => s.t - p.t < (p.kind === s.kind ? 0.15 : 0.06)));
  const gl = renderer.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info");
  return { seekTo, duration: timing.duration, style: studio ? "studio" : vivid ? "vivid" : "classic", sfx: cues, gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown" };
}
