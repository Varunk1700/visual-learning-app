// The whole lesson as one function of time, seekTo(t). Every cue comes from
// timing.json, which is measured from the recorded voice, and every number
// comes from memory.mjs.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { LESSON, newMachine, access, split, hex } from "./memory.mjs";
import { c, clamp, span, mix, during, follow, tile, box, Rack } from "./kit.mjs";
import timing from "./timing.json" with { type: "json" };
import lesson from "./lesson.json" with { type: "json" };

const W = 1920, H = 1080;
const part = Object.fromEntries(timing.scenes.map((s) => [s.id, s]));
// A moment inside a spoken sentence: at("hit", 3, 0.5) is halfway through line 3.
const at = (id, line, k = 0) => mix(part[id].lines[line].start, part[id].lines[line].end, k);

// ---- Stage ----
const stage = document.getElementById("stage");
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
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 13, bottom: -12, far: 45 });
sun.shadow.radius = 4;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(260, 120), new THREE.ShadowMaterial({ color: 0x1b2a44, opacity: 0.22 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 150);

// ---- Places, left to right: address, TLB, page table, memory, disk ----
const tlb = new Rack(scene, 7, 6);
const table = new Rack(scene, 16.6, Object.keys(LESSON.pageTable).length);
const memory = new Rack(scene, 23.4, 6);
const DISK_X = 29.7;
const platters = [0.35, 1.0, 1.65].map((y) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.42, 72), new THREE.MeshStandardMaterial({ color: c.disk, roughness: 0.45 }));
  m.position.set(DISK_X, y, 0);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  return m;
});
const spindle = box(scene, 0.8, 1.8, 0.8, c.rack, DISK_X, 0.95, 0, 0.1);

const ADDR_Y = 0.8, ADDR_Z = 3;
const joined = [-2.04, -0.68, 0.68, 2.04], apart = [-3.3, -0.55, 0.81, 2.17];
const HOME = [apart[0], ADDR_Y, ADDR_Z], WAIT = [1.2, 3.3, 0.9];

// ---- The three memory accesses, worked out by the rules in memory.mjs ----
const machine = newMachine();
const run = (address) => ({ address, ...split(address), ...access(machine, address) });
const runs = { hit: run(LESSON.hit), miss: run(LESSON.miss), fault: run(LESSON.fault) };
for (const r of Object.values(runs)) r.frame = split(r.physical).page;

// ---- Cue sheet, in seconds ----
const hitT = {
  in: 0.1, splitPage: at("split", 2), splitOffset: at("split", 3), out: at("miss", 0) - 0.5,
  up: at("hit", 1, 0.35), wait: at("hit", 1, 0.95), ask: at("hit", 2, 0.45), judge: at("hit", 3, 0.1),
  bring: at("hit", 4, 0.05), land: at("hit", 4, 0.42), join: at("hit", 4, 0.5),
};
const missT = {
  in: at("miss", 0) - 0.35, out: at("fault", 0) - 0.5,
  up: at("miss", 0, 0.45), wait: at("miss", 1, 0.1), ask: at("miss", 1, 0.1), judge: at("miss", 1, 0.75),
  go: at("miss", 3, 0.1), there: at("miss", 3, 0.75), found: at("miss", 4, 0.3),
  save: at("miss", 5, 0.02), saved: at("miss", 5, 0.28), back: at("miss", 5, 0.3), home: at("miss", 5, 0.5),
  ask2: at("miss", 5, 0.5), judge2: at("miss", 5, 0.7), bring: at("miss", 5, 0.86), land: at("miss", 5, 1) + 0.55,
};
// Simplification shown here: the operating system also fills the TLB while it
// handles the page fault (OSTEP 21.3 allows this), so the retry is a hit.
const faultT = {
  in: at("fault", 0) - 0.35, out: part.fault.end + 0.3,
  up: at("fault", 0, 0.4), wait: at("fault", 0, 0.98), ask: at("fault", 0, 0.98), judge: at("fault", 1, 0.2),
  go: at("fault", 1, 0.35), there: at("fault", 1, 0.95), found: at("fault", 2, 0.3), pan: at("fault", 2, 0.72), onDisk: at("fault", 3, 0.15),
  load: at("fault", 5, 0.08), loaded: at("fault", 5, 0.62), update: at("fault", 5, 0.66), updated: at("fault", 5, 0.9),
  save: at("fault", 5, 0.95), saved: at("fault", 6, 0.3), back: at("fault", 5, 0.95), home: at("fault", 6, 0.32),
  ask2: at("fault", 6, 0.32), judge2: at("fault", 6, 0.55), bring: at("fault", 6, 0.75), land: at("fault", 6, 1) + 0.35,
};
for (const T of [missT, faultT]) T.join = T.land + 0.1;

// ---- Address blocks ----
const addresses = [["hit", hitT], ["miss", missT], ["fault", faultT]].map(([id, T]) => {
  const r = runs[id];
  return {
    id, T, r,
    digits: [...hex(r.address, 4)].map((d) => tile(scene, d)),
    flyer: tile(scene, hex(r.page, 1), c.page),
    answer: tile(scene, hex(r.frame, 1), c.frame),
  };
});

// ---- Page table and TLB rows. The TLB starts with four; it learns two. ----
const tableRows = Object.entries(LESSON.pageTable).map(([p, e], i) => ({
  page: Number(p), entry: e, i, left: table.small(hex(Number(p), 1)), right: table.small(e.present ? hex(e.frame, 1) : "disk"),
}));
const rowOf = (page) => tableRows.find((r) => r.page === page);
const tlbRows = machine.tlb.map((e, i) => {
  const learned = addresses.find((a) => i >= LESSON.tlb.length && a.r.page === e.page);
  return { ...e, i, left: tlb.small(hex(e.page, 1)), right: tlb.small(hex(e.frame, 1)), learned };
});
const filledAt = (row, t) => !row.learned || t >= row.learned.T.saved;

// One "is it in the TLB?" check: copies go to every filled row at once.
const checks = addresses.flatMap(({ id, T, r }) => [[T.ask, T.judge, id === "hit" ? T.bring : T.judge + 0.9, id === "hit"], [T.ask2, T.judge2, T.bring, true]]
  .filter(([ask]) => ask !== undefined)
  .map(([ask, judge, end, hit]) => ({ ask, judge, end, hit, page: r.page, copies: tlbRows.map(() => tlb.small(hex(r.page, 1), c.page)) })));

// ---- Memory and disk ----
const newPage = runs.fault.page, newFrame = runs.fault.frame;
const frames = tableRows.filter((r) => r.entry.present).map((r) => ({ frame: r.entry.frame, page: r.page }))
  .concat({ frame: newFrame, page: null }).sort((a, b) => a.frame - b.frame)
  .map((f, i) => ({ ...f, i, left: memory.small(hex(f.frame, 1)), right: f.page === null ? null : memory.small(hex(f.page, 1)) }));
const emptyRow = frames.find((f) => f.page === null);
const cargo = tile(scene, hex(newPage, 1), c.page, 1.15, 0.62, 0.3);
const newEntry = table.small(hex(newFrame, 1), c.frame);

// ---- Pages and frames strips for the definitions ----
const strip = (n, color) => Array.from({ length: n }, (_, i) => tile(scene, hex(i, 1), color, 1, 0.8, 0.5));
const pages = strip(8, c.page), realFrames = strip(6, c.frame);
// They float, so their shadows would land as stray streaks on the floor.
for (const b of [...pages, ...realFrames]) b.noShadow = true;
const pin = box(scene, 0.09, 0.62, 0.12, c.offset, 0, 0, 0, 0.04);
const pinHead = tile(scene, hex(runs.hit.offset, 3), c.offset, 1.0, 0.5, 0.2);

// ---- Recap lanes, far to the right ----
const RX = 70, laneY = [4.7, 2.95, 1.2], laneX = [RX - 1.2, RX + 3.0, RX + 7.2];
const stopColor = { TLB: c.rack, "Page table": c.offset, Disk: c.disk };
const lanes = [
  { name: "TLB hit", steps: [["TLB", at("recap", 0)]] },
  { name: "TLB miss", steps: [["TLB", at("recap", 1)], ["Page table", at("recap", 2, 0.25)]] },
  { name: "Page fault", steps: [["TLB", at("recap", 3)], ["Page table", at("recap", 3, 0.4)], ["Disk", at("recap", 4, 0.3)]] },
].map((lane, n) => ({
  ...lane, y: laneY[n],
  blocks: lane.steps.map(([text, t], i) => ({
    t, x: laneX[i], block: Object.assign(tile(scene, text, stopColor[text], 3.3, 1.35, 0.6), { noShadow: true }),
    link: i ? box(scene, 0.9, 0.12, 0.12, c.ink, (laneX[i] + laneX[i - 1]) / 2, laneY[n], 0, 0.05) : null,
  })),
}));

// ---- Labels that follow things in 3D ----
const labels = [];
function label(html, cls, where, opacity) {
  const el = document.createElement("div");
  el.className = `label ${cls}`;
  el.innerHTML = html;
  stage.insertBefore(el, document.getElementById("fade"));
  labels.push({ el, where, opacity });
}
const above = (a, b, y = 2.2) => () => {
  const d = addresses.find((x) => x.digits[1].visible)?.digits ?? addresses[0].digits;
  return [(d[a].position.x + d[b].position.x) / 2, y, ADDR_Z + 0.25];
};
label("Virtual address", "", above(0, 3), (t) => during(t, 0.9, at("split", 0) - 0.1));
label("Page number", "", above(0, 0), (t) => during(t, hitT.splitPage + 0.5, hitT.up - 0.5));
label("Offset", "", above(1, 3), (t) => during(t, hitT.splitOffset + 0.2, hitT.up - 0.5));
label("Physical address", "", above(0, 3), (t) => Math.max(during(t, at("hit", 5, 0.1), hitT.out - 0.2), during(t, missT.join + 0.4, missT.out - 0.2, 0.3), during(t, faultT.join + 0.4, part.fault.end)));
label("Pages<small>the program's memory</small>", "", () => [-6.7, 4.75, 0], (t) => during(t, at("split", 0, 0.1), at("split", 2) - 0.1));
label("Frames<small>real memory</small>", "", () => [-5.5, 2.45, 0], (t) => during(t, at("split", 1), at("split", 2) - 0.1));
label("TLB<small>translation lookaside buffer</small>", "", () => [tlb.x + tlb.shift, tlb.height + 0.62, 0], () => 1);
label("Page table<small>the full list, kept in memory</small>", "", () => [table.x, table.height + 0.62, 0], () => (table.group.visible ? 1 : 0));
label("Memory", "", () => [memory.x, memory.height + 0.45, 0], () => (memory.group.visible ? 1 : 0));
label("Disk", "", () => [DISK_X, 3.5, 0], () => (memory.group.visible ? 1 : 0));
for (const [r, a, b] of [[tlb, "Page", "Frame"], [table, "Page", "Frame"], [memory, "Frame", "Page inside"]]) {
  label(a, "small light", () => [r.x + r.shift - 1.55, r.height - 0.42, 0.4], () => (r.group.visible ? 1 : 0));
  label(b, "small light", () => [r.x + r.shift + 1.55, r.height - 0.42, 0.4], () => (r.group.visible ? 1 : 0));
}
for (const l of lanes) label(l.name, "side", () => [RX - 5.2, l.y, 0], (t) => (t < CUT ? 0 : span(t, l.steps[0][1] - 0.2, l.steps[0][1] + 0.2)));

// ---- Camera ----
const VIEW = {
  close: { p: [1.5, 2.5, 14], l: [0, 0.55, 3] },
  blocks: { p: [0.8, 3.6, 18.2], l: [0, 2.35, 1] },
  tlb: { p: [2.5, 4.9, 21.8], l: [2.9, 3.55, 0.5] },
  answer: { p: [-1.1, 2.5, 13.6], l: [0, 0.55, 3] },
  table: { p: [11.8, 5.0, 21.4], l: [12.2, 3.6, 0] },
  disk: { p: [22.2, 5.0, 22.2], l: [22.7, 3.55, 0] },
  recap: { p: [RX + 1.4, 3.3, 21], l: [RX + 1.4, 2.95, 0] },
};
const CUT = part.recap.start;
const moves = [
  ["close", 0], ["close", at("split", 0) - 0.6], ["blocks", at("split", 0, 0.2)], ["blocks", at("hit", 1) - 0.5], ["tlb", at("hit", 1, 0.4)],
  ["tlb", hitT.join], ["answer", at("hit", 5, 0.05)], ["answer", missT.in - 0.5], ["tlb", missT.in + 0.9],
  ["tlb", missT.go], ["table", missT.there], ["table", missT.back], ["tlb", missT.home], ["tlb", faultT.go], ["table", faultT.there],
  ["table", faultT.pan], ["disk", faultT.onDisk + 0.5], ["disk", faultT.back], ["tlb", faultT.home], ["tlb", CUT], ["recap", CUT + 0.001], ["recap", timing.duration],
].map(([v, t]) => ({ t, ...VIEW[v] }));
for (let i = 1; i < moves.length; i++) if (moves[i].t < moves[i - 1].t) throw new Error(`Camera moves out of order at ${moves[i].t}`);

function aim(t) {
  const i = Math.max(0, moves.findLastIndex((m) => t >= m.t));
  const a = moves[i], b = moves[i + 1] ?? a, k = a === b ? 0 : span(t, a.t, b.t);
  const look = a.l.map((x, j) => mix(x, b.l[j], k));
  camera.position.set(...a.p.map((x, j) => mix(x, b.p[j], k)));
  camera.lookAt(...look);
  camera.updateMatrixWorld();
  sun.position.set(look[0] - 6, 13, 11);
  sun.target.position.set(look[0], 0, 0);
}

// ---- Drawing ----
const captionEl = document.getElementById("caption"), fadeEl = document.getElementById("fade"), verdictEl = document.getElementById("verdict"), pathEl = document.getElementById("path");
const pills = [...pathEl.querySelectorAll("span")], bars = [...pathEl.querySelectorAll("i")];
const showCaptions = new URLSearchParams(location.search).get("captions") !== "0";
// Keywords are bold in the captions. Plain "page" and "frame" are left out: they come up too often.
const bold = lesson.keywords.map((k) => k.term).filter((k) => !["page", "frame"].includes(k)).concat("pages", "frames").sort((a, b) => b.length - a.length);
const keywords = new RegExp(`\\b(${bold.join("|")})\\b`, "g");
const lines = timing.scenes.flatMap((s) => s.lines);
const v = new THREE.Vector3();

function drawAddress({ id, T, r, digits, flyer, answer }, t) {
  const first = id === "hit";
  const apartK = first ? span(t, T.splitPage, T.splitPage + 0.8) : 1;
  const joinK = span(t, T.join, T.join + 0.5);
  const gone = span(t, T.out, T.out + 0.4);
  digits.forEach((d, i) => {
    const drop = span(t, T.in + i * 0.1, T.in + 0.5 + i * 0.1);
    d.position.set(mix(mix(joined[i], apart[i], apartK), joined[i], joinK), mix(ADDR_Y + 0.9, ADDR_Y, drop), ADDR_Z);
    const k = first ? (i ? span(t, T.splitOffset, T.splitOffset + 0.5) : apartK) : 1;
    d.paint(c.plain, i ? c.offset : c.page, k);
    d.ink(c.ink, c.white, k);
    d.fade((i === 0 && t >= T.up ? 0 : drop) * (1 - gone));
  });
  const path = [{ t: T.up, p: HOME }, { t: T.wait, p: WAIT, s: 0.8, arc: 0.4 }];
  if (T.go) {
    const side = table.beside(rowOf(r.page).i);
    path.push({ t: T.go, p: WAIT, s: 0.8 }, { t: T.there, p: side, s: 0.42, arc: 0.6 }, { t: T.back, p: side, s: 0.42 }, { t: T.home, p: WAIT, s: 0.8, arc: 0.6 });
  }
  follow(flyer, t, path);
  flyer.fade(t < T.up ? 0 : 1 - span(t, T.bring, T.bring + 0.4));
  const from = tlb.right(tlbRows.find((x) => x.page === r.page).i);
  follow(answer, t, [{ t: T.bring, p: [from[0], from[1], 1.3], s: 0.42 }, { t: T.land, p: HOME, arc: 2.4 }]);
  answer.position.x = mix(answer.position.x, joined[0], joinK);
  answer.fade(t < T.bring ? 0 : 1 - gone);
}

function drawTlb(t) {
  const away = 1 - span(t, at("hit", 1) - 0.45, at("hit", 1, 0.42)) + span(t, hitT.join - 0.1, at("hit", 5)) - span(t, missT.in - 0.3, missT.in + 0.9);
  tlb.place(away * 12, t < CUT);
  for (const row of tlbRows) {
    const lit = Math.max(0, ...checks.filter((k) => k.hit && k.page === row.page).map((k) => during(t, k.judge, k.end + 1.4)));
    tlb.slots[row.i].position.z = 0.38 + lit * 0.3;
    let fresh = 0, shown = t < CUT ? 1 : 0;
    if (row.learned) {
      const T = row.learned.T, src = rowOf(row.page).i;
      follow(row.left, t, [{ t: T.save, p: [table.left(src)[0], table.left(src)[1], 1] }, { t: T.saved, p: tlb.left(row.i), arc: 0.7 }]);
      follow(row.right, t, [{ t: T.save, p: [table.right(src)[0], table.right(src)[1], 1] }, { t: T.saved, p: tlb.right(row.i), arc: 0.7 }]);
      fresh = 1 - span(t, T.saved + 0.1, T.saved + 0.5);
      if (t < T.save) shown = 0;
    } else {
      row.left.position.set(...tlb.left(row.i));
      row.right.position.set(...tlb.right(row.i));
    }
    for (const [x, colour] of [[row.left, c.page], [row.right, c.frame]]) {
      x.position.x += tlb.shift;
      x.position.z += lit * 0.35;
      x.paint(c.dim, colour, Math.max(lit, fresh));
      x.fade(shown);
    }
  }
  for (const k of checks) k.copies.forEach((copy, i) => {
    const row = tlbRows[i], send = span(t, k.ask, k.ask + 0.55), to = tlb.beside(i);
    copy.position.set(mix(WAIT[0], to[0], send), mix(WAIT[1], to[1], send), mix(WAIT[2] - 0.5, to[2], send));
    copy.scale.setScalar(mix(0.7, 1, send));
    const end = k.hit && row.page === k.page ? k.end : k.judge;
    copy.fade(send > 0 && filledAt(row, k.ask) ? 1 - span(t, end, end + 0.4) : 0);
  });
}

function drawTable(t) {
  const shown = t > missT.in + 1 && t < CUT;
  table.place(0, shown);
  for (const row of tableRows) {
    const a = addresses.find((x) => x.T.go && x.r.page === row.page);
    const lit = a ? during(t, a.T.found, a.T.saved + 0.3) : 0;
    table.slots[row.i].position.z = 0.38 + lit * 0.3;
    row.left.position.set(...table.left(row.i));
    row.right.position.set(...table.right(row.i));
    row.left.position.z += lit * 0.35;
    row.right.position.z += lit * 0.35;
    row.left.paint(c.dim, c.page, lit);
    row.right.paint(c.dim, row.entry.present ? c.frame : c.disk, lit);
    row.left.fade(shown ? 1 : 0);
    row.right.fade(shown ? (row.entry.present ? 1 : 1 - span(t, faultT.updated - 0.35, faultT.updated)) : 0);
  }
  // The operating system writes the new frame number into the page table
  const from = memory.left(emptyRow.i), to = table.right(rowOf(newPage).i);
  follow(newEntry, t, [{ t: faultT.update, p: [from[0], from[1], 1.1] }, { t: faultT.updated, p: [to[0], to[1], 0.95], arc: 0.5 }]);
  newEntry.paint(c.frame, c.dim, span(t, faultT.saved + 0.3, faultT.saved + 0.8));
  newEntry.fade(shown && t >= faultT.update ? 1 : 0);
}

function drawMemory(t) {
  const shown = t > faultT.pan - 0.1 && t < CUT;
  memory.place(0, shown);
  for (const p of [...platters, spindle]) p.visible = shown;
  for (const f of frames) {
    const lit = f === emptyRow ? during(t, faultT.load - 0.2, faultT.saved) : 0;
    memory.slots[f.i].position.z = 0.38 + lit * 0.3;
    f.left.position.set(...memory.left(f.i));
    f.left.position.z += lit * 0.35;
    f.left.paint(c.dim, c.frame, lit);
    f.left.fade(shown ? 1 : 0);
    if (f.right) { f.right.position.set(...memory.right(f.i)); f.right.fade(shown ? 1 : 0); }
  }
  const to = memory.right(emptyRow.i);
  follow(cargo, t, [{ t: faultT.load, p: [DISK_X, 2.5, 0.6], s: 1.35 }, { t: faultT.loaded, p: [to[0], to[1], 0.95], arc: 1.3 }]);
  cargo.fade(shown ? 1 : 0);
}

function drawStrips(t) {
  const a = at("split", 0, 0.12), b = at("split", 1, 0.05), end = at("split", 2);
  const look = span(t, at("split", 3, 0.05), at("split", 3, 0.3)), leave = span(t, at("split", 3) + 3.9, at("split", 3) + 4.4);
  const cutP = span(t, at("split", 0, 0.45), at("split", 0, 0.65)), cutF = span(t, at("split", 1, 0.35), at("split", 1, 0.55));
  const lay = (set, y, cut, show, special) => set.forEach((blk, i) => {
    const me = i === special;
    blk.position.set((i - (set.length - 1) / 2) * mix(0.93, 1.14, cut), y, 0);
    blk.scale.setScalar(1);
    blk.fade(show * (me ? 1 - leave : 1 - span(t, end - 0.1, end + 0.3)));
    if (me) { blk.position.x = mix(blk.position.x, 0, look); blk.position.y = mix(y, 3.5, look); blk.scale.setScalar(mix(1, 1.9, look)); }
  });
  lay(pages, 4.75, cutP, span(t, a, a + 0.5), runs.hit.page);
  lay(realFrames, 2.45, cutF, span(t, b, b + 0.5), -1);
  // The offset as a real distance along the page
  const inside = (runs.hit.offset / 4096 - 0.5) * 1.9;
  const show = span(t, at("split", 3, 0.35), at("split", 3, 0.55)) * (1 - leave);
  pin.visible = show > 0.5;
  pin.position.set(mix(-0.95, inside, span(t, at("split", 3, 0.4), at("split", 3, 0.8))), 4.5, 0.6);
  pinHead.position.set(pin.position.x, 5.05, 0.6);
  pinHead.fade(show > 0.5 ? 1 : 0);
}

function drawRecap(t) {
  for (const l of lanes) for (const b of l.blocks) {
    const k = t < CUT ? 0 : span(t, b.t - 0.15, b.t + 0.35);
    b.block.position.set(b.x, l.y, mix(-1.2, 0, k));
    b.block.fade(k);
    if (b.link) { b.link.visible = k > 0.5; b.link.castShadow = false; }
  }
}

function drawOverlay(t) {
  const inCase = t >= faultT.in ? "fault" : t >= missT.in ? "miss" : "hit";
  const lights = {
    hit: [at("hit", 1), Infinity, Infinity],
    miss: [missT.ask, missT.there - 0.4, Infinity],
    fault: [faultT.ask, faultT.there - 0.4, faultT.onDisk],
  }[inCase];
  const tint = ["#232c3b", "#2a4a8c", "#6a4fb0"];
  pills.forEach((p, i) => {
    const on = t >= lights[i];
    p.style.background = on ? tint[i] : "";
    p.style.color = on ? "#fff" : "";
    if (i) bars[i - 1].style.background = on ? "#18202e" : "";
  });
  pathEl.style.opacity = during(t, at("hit", 1), CUT - 0.7);
  const verdict = [
    [at("hit", 6), hitT.out, "TLB hit"], [at("miss", 2), missT.judge2, "TLB miss"], [missT.judge2, missT.out, "Now a TLB hit"],
    [at("fault", 1, 0.3), at("fault", 4) - 0.1, "TLB miss"], [at("fault", 4), faultT.judge2, "Page fault"], [faultT.judge2, CUT - 0.7, "Now a TLB hit"],
  ].find(([a, b]) => t >= a && t < b);
  verdictEl.textContent = verdict ? verdict[2] : "";
  verdictEl.style.opacity = verdict ? clamp((t - verdict[0]) / 0.2) : 0;
  fadeEl.style.opacity = Math.max(during(t, CUT - 0.35, CUT + 0.05, 0.3), 1 - span(t, 0, 0.3));
  const line = lines.find((l) => t >= l.start - 0.05 && t < l.end);
  captionEl.innerHTML = showCaptions && line ? line.text.replace(keywords, "<b>$1</b>") : "";
}

function seekTo(t) {
  aim(t);
  for (const a of addresses) drawAddress(a, t);
  drawTlb(t); drawTable(t); drawMemory(t); drawStrips(t); drawRecap(t); drawOverlay(t);
  for (const l of labels) {
    v.set(...l.where()).project(camera);
    const off = Math.abs(v.x) > 1.3 || v.z > 1;
    l.el.style.opacity = off ? 0 : l.opacity(t);
    if (!off) l.el.style.transform = `translate(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px) translate(-50%, -50%)`;
  }
  renderer.render(scene, camera);
}

const gl = renderer.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info");
window.lesson = {
  duration: timing.duration, seekTo,
  gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown",
  runs: Object.fromEntries(Object.entries(runs).map(([k, r]) => [k, hex(r.physical, 4)])),
};
seekTo(0);
