// Plays any checked storyboard as a 3D scene: seekTo(t) draws the frame at t.
// The storyboard says what happens and when; this file decides where things
// go, how they move and where the camera looks.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { c, clamp, span, mix, tile, box, Rack, ROW } from "./kit.mjs";
import { parseRef, kindOf, beatTime, rowCount } from "./storyboard.mjs";

const W = 1920, H = 1080;
const ROLE = { white: c.plain, orange: c.page, blue: c.offset, green: c.frame, purple: c.disk, dark: c.rack, grey: c.dim };
const CSS = { orange: "#e04a28", blue: "#2a4a8c", green: "#0a8560", purple: "#6a4fb0", dark: "#232c3b" };
const rgb = (name) => ROLE[name ?? "grey"].toArray();
const inkOf = (name) => (name === "white" ? c.ink.toArray() : c.white.toArray());
const WAIT = [1.2, 3.3, 0.9];
const BIG = [1.3, 1.6, 0.5], SMALL = [ROW.w, ROW.h, ROW.d];

// A value that changes over time: a start value, then timed changes, each eased.
class Track {
  constructor(v) { this.v0 = [].concat(v); this.keys = []; }
  to(t, v, dur = 0.5, arc = 0) {
    const key = { t, v: [].concat(v), dur: Math.max(dur, 0.001), arc };
    const i = this.keys.findIndex((k) => k.t > t);
    i < 0 ? this.keys.push(key) : this.keys.splice(i, 0, key);
    return this;
  }
  at(t) {
    let v = this.v0.slice(), lift = 0;
    for (const k of this.keys) {
      if (t < k.t) break;
      const e = span(t, k.t, k.t + k.dur);
      v = v.map((x, i) => mix(x, k.v[i], e));
      if (k.arc) lift += Math.sin(Math.PI * e) * k.arc;
    }
    return { v, lift };
  }
  value(t) { return this.at(t).v; }
  last() { return (this.keys.at(-1)?.v ?? this.v0).slice(); }
}

export function build(stage, board, timing, captions = true) {
  // ---- Stage ----
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = c.bg;
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  const sun = new THREE.DirectionalLight(0xffffff, 1.75);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 14, bottom: -12, far: 50 });
  sun.shadow.radius = 4;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 160), new THREE.ShadowMaterial({ color: 0x1b2a44, opacity: 0.22 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);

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
  // Tables and stacks stand in a row behind the front, far enough apart that a
  // neighbour doesn't peek into a shot of one of them.
  const GAP = 6.5;
  let backX = 4.25, strips = 0;
  const RX = 80; // the diagram stands far away, reached by a cut
  for (const o of board.objects) {
    const ob = { ...o, vis: new Track(0) };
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
    if (o.type === "token") {
      ob.p = piece(o.text, o.color ?? "orange", BIG, WAIT, { op: 0 });
      ob.vis.v0 = [1];
    }
    if (o.type === "diagram") {
      const palette = ["dark", "blue", "purple", "green", "orange"];
      ob.rowY = o.rows.map((_, i) => 1.2 + (o.rows.length - 1 - i) * 1.75);
      ob.steps = o.rows.map((r, i) => r.steps.map((s, j) => {
        const x = RX - 1.2 + j * 4.2;
        const p = piece(s, palette[j % palette.length], [3.3, 1.35, 0.6], [x, ob.rowY[i], -1.2], { op: 0, owner: ob, shadow: false });
        const link = j ? box(scene, 0.9, 0.12, 0.12, c.ink, x - 2.1, ob.rowY[i], 0, 0.05) : null;
        if (link) { link.castShadow = false; link.visible = false; }
        return { p, link, x };
      }));
    }
  }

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
    if (o.type === "blocks") return o.slot(r.index);
    if (o.type === "strip") return o.cellsP[r.index].pos.value(t);
    if (o.type === "table") {
      if (r.beside !== undefined) return o.rack.beside(r.beside);
      if (r.top) return [o.x, o.height + 0.3, 0.6];
      if (r.side) return o.cellPos(r.row, r.side);
      return [o.x, o.rack.y(r.row), 0.6];
    }
    if (o.type === "stack") return [o.x, 2.5, 0.6];
    return [0, 1, 0];
  }

  // ---- Overlays: labels, verdict, path, captions ----
  const labels = [], verdicts = [], paths = [], focuses = [];
  const labelOn = new Map();
  function addLabel(html, cls, at, opacity) {
    const el = document.createElement("div");
    el.className = `label ${cls}`;
    el.innerHTML = html;
    stage.insertBefore(el, stage.querySelector("#fade"));
    labels.push({ el, at, opacity });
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
      const ps = piecesOf(ref, t);
      const avg = [0, 1, 2].map((i) => ps.reduce((s, p) => s + p.pos.value(t)[i], 0) / Math.max(ps.length, 1));
      const up = kind === "token" ? 1.25 : o.type === "strip" ? 0.75 : 1.4;
      return [avg[0], avg[1] + up, avg[2] + 0.25];
    };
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
  const act = {
    show(a, t) {
      const r = parseRef(a.show), o = objs.get(r.id), kind = kindOf(r, o);
      if (kind === "object") {
        o.vis.to(t, 1, 0.4);
        if (o.type === "blocks" && !o.shownOnce) {
          o.shownOnce = true;
          o.members.forEach((m, i) => m[0].p.pos.to(t + i * 0.1, o.slot(i), 0.5));
        }
        return;
      }
      if (kind === "token") {
        if (a.at) o.p.pos.to(t, where(a.at, t), 0.001);
        if (a.scale) o.p.scale.to(t, a.scale, 0.001);
        o.p.op.to(t, 1, 0.35);
        return;
      }
      if (kind === "step") {
        const s = o.steps[r.row][r.step];
        s.p.op.to(t - 0.15, 1, 0.5);
        s.p.pos.to(t - 0.15, [s.x, o.rowY[r.row], 0], 0.5);
        s.shownAt = t + 0.1;
        return;
      }
      for (const p of piecesOf(a.show, t)) p.op.to(t, 1, 0.4);
    },
    hide(a, t) {
      const r = parseRef(a.hide), o = objs.get(r.id), kind = kindOf(r, o);
      if (kind === "object") return void o.vis.to(t, 0, 0.4);
      for (const p of piecesOf(a.hide, t)) p.op.to(t, 0, 0.4);
    },
    focus(a, t) {
      for (const id of a.focus) { const o = objs.get(id); if (o.vis.value(t)[0] < 1 && o.type !== "token") o.vis.to(t, 1, 0.4); }
      focuses.push({ t, ids: a.focus });
    },
    label(a, t) {
      const prev = labelOn.get(a.label);
      if (prev) prev.end = t;
      if (a.text === null) return void labelOn.delete(a.label);
      const seg = { t, end: 1e9 }; // a finite "never", so the fade maths can't turn into NaN
      labelOn.set(a.label, seg);
      const at = labelAnchor(a.label), owner = objs.get(parseRef(a.label).id);
      addLabel(esc(a.text) + (a.sub ? `<small>${esc(a.sub)}</small>` : ""), "", at, (time) => span(time, seg.t, seg.t + 0.3) * (1 - span(time, seg.end - 0.1, seg.end + 0.2)) * owner.vis.value(time)[0]);
    },
    paint(a, t) {
      for (const p of piecesOf(a.paint, t)) { p.base.to(t, rgb(a.color), 0.5); p.ink.to(t, inkOf(a.color), 0.5); }
    },
    highlight(a, t) {
      const r = parseRef(a.highlight), o = objs.get(r.id);
      const ps = piecesOf(a.highlight, t);
      highlight(ps, t, a.colors ?? (ps.length > 1 ? ["orange", "green"] : ["orange"]), a.seconds ?? 3.5, o.type === "table" && r.row !== undefined && !r.side ? o.slotZ[r.row] : null);
    },
    move(a, t) {
      const [p] = piecesOf(a.move, t);
      const dur = a.seconds ?? 1;
      if (p.op.value(t)[0] < 0.5) p.op.to(t, 1, 0.3);
      p.pos.to(t, where(a.to, t), dur, a.arc ?? 0.3);
      if (a.scale) p.scale.to(t, a.scale, dur);
    },
    put(a, t) {
      const tok = objs.get(a.put), r = parseRef(a.into), o = objs.get(r.id);
      const old = pick(o.members[r.index], t);
      if (old && old !== tok.p) old.op.to(t, 0, 0.4);
      tok.p.pos.to(t, o.slot(r.index), 1, a.arc ?? 2);
      tok.p.scale.to(t, 1, 1);
      tok.p.owners.add(o);
      o.members[r.index].push({ t, p: tok.p });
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
    },
    verdict(a, t) { verdicts.push({ t, text: a.verdict }); },
    path(a, t) { paths.push({ t, steps: a.path, lit: a.lit ?? 0 }); },
  };

  const beats = board.beats.map((b, i) => ({ ...b, time: beatTime(b, timing), i })).sort((x, y) => x.time - y.time || x.i - y.i);
  for (const b of beats) for (const a of b.do) act[Object.keys(a).find((k) => k in act)](a, b.time);

  // ---- Camera: frame what each focus names, after things have moved ----
  const tanV = Math.tan(THREE.MathUtils.degToRad(15)), tanH = tanV * (W / H);
  const DIR = new THREE.Vector3(0.03, 0.2, 1).normalize();
  function boxOf(id, t) {
    const o = objs.get(id), b = new THREE.Box3();
    const add = (p, half) => { b.expandByPoint(new THREE.Vector3(p[0] - half[0], p[1] - half[1], p[2] - half[2])); b.expandByPoint(new THREE.Vector3(p[0] + half[0], p[1] + half[1], p[2] + half[2])); };
    if (o.type === "blocks") { o.members.forEach((m) => add(pick(m, t).pos.value(t), [0.65, 0.8, 0.25])); b.max.y += 1.5; }
    if (o.type === "token") add(o.p.pos.value(t), [0.8, 1, 0.3]);
    if (o.type === "strip") { o.cellsP.forEach((p) => add(p.pos.value(t), [0.5, 0.4, 0.25])); if (o.title) b.min.x -= 3.6; }
    if (o.type === "table") add([o.x, (o.height + 1.2) / 2, 0], [2.75, (o.height + 1.2) / 2, 0.35]); // floor up to the title
    if (o.type === "stack") add([o.x, 1.9, 0], [1.8, 2, 1.8]);
    if (o.type === "diagram") { o.steps.forEach((row, i) => row.forEach((s) => add([s.x, o.rowY[i], 0], [1.65, 0.7, 0.3]))); b.min.x = Math.min(b.min.x, RX - 6.8); }
    return b;
  }
  const camPos = new Track([0, 3, 15]), camLook = new Track([0, 1, 0]), cuts = [];
  focuses.forEach((f, i) => {
    const b = new THREE.Box3();
    for (const id of f.ids) b.union(boxOf(id, f.t + 1.2));
    const size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3());
    const d = Math.max((size.x / 2) / (tanH * 0.9), (size.y / 2) / (tanV * 0.66), 9) + size.z / 2;
    const look = [mid.x, mid.y + size.y * 0.02, mid.z];
    const pos = [look[0] + DIR.x * d, look[1] + DIR.y * d, look[2] + DIR.z * d];
    if (i === 0) { camPos.v0 = pos; camLook.v0 = look; return; }
    const far = Math.abs(look[0] - camLook.last()[0]) > 30;
    if (far) cuts.push(f.t);
    camPos.to(f.t, pos, far ? 0.001 : 1.4);
    camLook.to(f.t, look, far ? 0.001 : 1.4);
  });

  // ---- Drawing ----
  const fadeEl = stage.querySelector("#fade"), captionEl = stage.querySelector("#caption"), verdictEl = stage.querySelector("#verdict"), pathEl = stage.querySelector("#path");
  const lines = timing.scenes.flatMap((s) => s.lines);
  const keywords = captions.terms?.length ? new RegExp(`\\b(${captions.terms.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "g") : null;
  const latest = (list, t) => [...list].reverse().find((x) => x.t <= t);
  let pathKey = "";
  const v = new THREE.Vector3();

  function seekTo(t) {
    const look = camLook.value(t);
    camera.position.fromArray(camPos.value(t));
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
      if (o.type === "diagram") o.steps.flat().forEach((s) => s.link && (s.link.visible = s.shownAt !== undefined && t >= s.shownAt));
    }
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
      const tint = ["dark", "blue", "purple", "green", "orange"];
      pathEl.innerHTML = path?.steps ? path.steps.map((s, i) => `${i ? `<i style="background:${i < path.lit ? "#18202e" : ""}"></i>` : ""}<span style="${i < path.lit ? `background:${CSS[tint[i]]};color:#fff` : ""}">${esc(s)}</span>`).join("") : "";
    }
    const pathStart = path?.steps ? [...paths].reverse().find((x) => x.t <= t && (paths.indexOf(x) === 0 || !paths[paths.indexOf(x) - 1].steps)) : null;
    pathEl.style.opacity = path?.steps ? span(t, pathStart?.t ?? path.t, (pathStart?.t ?? path.t) + 0.4) : 0;
    const verdict = latest(verdicts, t);
    verdictEl.textContent = verdict?.text ?? "";
    verdictEl.style.opacity = verdict?.text ? clamp((t - verdict.t) / 0.2) : 0;

    const cut = Math.max(0, ...cuts.map((ct) => 1 - clamp(Math.abs(t - ct) / 0.35)));
    fadeEl.style.opacity = Math.max(cut, 1 - span(t, 0, 0.3));
    const line = lines.find((l) => t >= l.start - 0.05 && t < l.end);
    captionEl.innerHTML = captions.show && line ? (keywords ? esc(line.text).replace(keywords, "<b>$1</b>") : esc(line.text)) : "";
    renderer.render(scene, camera);
  }

  const gl = renderer.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info");
  return { seekTo, duration: timing.duration, gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown" };
}
