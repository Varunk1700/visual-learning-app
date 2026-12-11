// Building blocks shared by every scene: tiles, racks, timing helpers.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const COLOR = { bg: 0xdbe2ea, ink: 0x18202e, plain: 0xf1f4f8, white: 0xffffff, page: 0xe04a28, offset: 0x2a4a8c, frame: 0x0a8560, disk: 0x6a4fb0, rack: 0x232c3b, slot: 0x364357, dim: 0x56647a };
export const c = Object.fromEntries(Object.entries(COLOR).map(([k, v]) => [k, new THREE.Color(v)]));

export const clamp = (x) => Math.min(1, Math.max(0, x));
export const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
export const span = (t, a, b) => ease(clamp((t - a) / (b - a)));
export const mix = (a, b, k) => a + (b - a) * k;
// 1 between a and b, with soft edges.
export const during = (t, a, b, soft = 0.4) => span(t, a, a + soft) * (1 - span(t, b, b + soft));

// Position and size at time t along a list of stops { t, p, s, arc }.
export function follow(object, t, stops) {
  let i = stops.findLastIndex((s) => t >= s.t);
  if (i < 0) i = 0;
  const a = stops[i], b = stops[i + 1] ?? a;
  const k = a === b ? 0 : span(t, a.t, b.t);
  object.position.set(...a.p.map((v, j) => mix(v, b.p[j], k)));
  object.position.y += Math.sin(k * Math.PI) * (b.arc ?? 0);
  object.scale.setScalar(mix(a.s ?? 1, b.s ?? 1, k));
}

const textures = new Map();
function lettering(text, w, h) {
  const key = `${text}|${w}|${h}`;
  if (textures.has(key)) return textures.get(key);
  const px = 200, cv = document.createElement("canvas");
  cv.width = Math.round(w * px); cv.height = Math.round(h * px);
  const g = cv.getContext("2d", { willReadFrequently: true }); // CPU drawing: the GPU path leaves specks in this font
  let size = Math.min(w, h) * px * 0.72;
  const font = (s) => { g.font = `700 ${s}px Bahnschrift, "Segoe UI", sans-serif`; };
  font(size);
  const fit = (cv.width * 0.84) / g.measureText(text).width;
  if (fit < 1) font((size *= fit));
  g.textAlign = "center"; g.fillStyle = "#fff";
  // Centre on capital height so short and long words sit on the same line.
  g.fillText(text, cv.width / 2, cv.height / 2 + g.measureText("H").actualBoundingBoxAscent / 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  textures.set(key, tex);
  return tex;
}

export function tile(scene, text, color = c.plain, w = 1.3, h = 1.6, d = 0.5) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, 0.09), new THREE.MeshStandardMaterial({ roughness: 0.5, transparent: true, color }));
  body.castShadow = body.receiveShadow = true;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: lettering(text, w, h), transparent: true, toneMapped: false, depthWrite: false }));
  face.position.z = d / 2 + 0.006;
  group.add(body, face);
  group.paint = (from, to, k) => body.material.color.lerpColors(from, to, k);
  group.ink = (from, to, k) => face.material.color.lerpColors(from, to, k);
  group.fade = (o) => {
    body.material.opacity = face.material.opacity = o;
    body.castShadow = o > 0.5 && !group.noShadow;
    group.visible = o > 0.01;
  };
  scene.add(group);
  return group;
}

export function box(scene, w, h, d, color, x, y, z, r = 0.1) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  return m;
}

// A standing board with rows of two tiles. The board moves with `shift`;
// tiles are placed by the caller using left(), right() and beside().
export const ROW = { w: 1.15, h: 0.62, d: 0.3, gap: 0.82 };
export class Rack {
  constructor(scene, x, count) {
    this.scene = scene; this.x = x; this.count = count; this.shift = 0;
    this.height = count * ROW.gap + 1.3;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.group.add(box(scene, 5.5, this.height, 0.7, c.rack, 0, this.height / 2, 0, 0.16));
    this.slots = Array.from({ length: count }, (_, i) => {
      const s = box(scene, 4.9, 0.74, 0.16, c.slot, 0, this.y(i), 0.38, 0.07);
      this.group.add(s);
      return s;
    });
  }
  y(i) { return 0.72 + (this.count - 1 - i) * ROW.gap; }
  left(i) { return [this.x - 1.55, this.y(i), 0.6]; }
  right(i) { return [this.x + 1.55, this.y(i), 0.6]; }
  beside(i) { return [this.x - 3.17, this.y(i), 0.95]; }
  small(text, color = c.dim) { return tile(this.scene, text, color, ROW.w, ROW.h, ROW.d); }
  place(shift, shown) { this.shift = shift; this.group.position.x = this.x + shift; this.group.visible = shown; }
}

// Overshoots a little, then settles: for things that pop into place.
export const backOut = (x) => { const k = 1.70158; return 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2; };
