// The cast: lesson characters (little block creatures with faces) and Bit,
// the host robot who appears in every lesson. Faces are drawn on a canvas, so
// a mood is just a different drawing. All original designs.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const INK = "#1d1b3a";
const faces = new Map();

function canvas(w, h) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  return [cv, cv.getContext("2d", { willReadFrequently: true })];
}
function texture(cv) {
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
const line = (g, width, color = INK) => { g.lineWidth = width; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = color; };

// A character's face for a mood, with eyes open or mid-blink. 512 x 384.
export function faceTexture(mood, blink) {
  const key = `${mood}|${blink}`;
  if (faces.has(key)) return faces.get(key);
  const [cv, g] = canvas(512, 384);
  const eyes = [[150, 168], [362, 168]];
  g.fillStyle = "rgba(255, 120, 160, 0.22)";
  for (const x of [88, 424]) { g.beginPath(); g.ellipse(x, 262, 36, 18, 0, 0, Math.PI * 2); g.fill(); }

  const closedHappy = mood === "proud";
  const sleepy = mood === "sleepy";
  if (blink || closedHappy || sleepy) {
    line(g, 16);
    for (const [x, y] of eyes) {
      g.beginPath();
      if (closedHappy) g.arc(x, y + 22, 40, Math.PI * 1.15, Math.PI * 1.85);
      else if (sleepy) { g.moveTo(x - 40, y + 14); g.quadraticCurveTo(x, y + 30, x + 40, y + 14); }
      else { g.moveTo(x - 42, y + 6); g.quadraticCurveTo(x, y + 18, x + 42, y + 6); }
      g.stroke();
    }
  } else {
    const ry = mood === "surprised" || mood === "frozen" ? 66 : 56, pr = mood === "surprised" || mood === "frozen" ? 17 : mood === "worried" ? 22 : 26;
    const look = mood === "sad" ? 16 : mood === "worried" ? 4 : 8;
    for (const [x, y] of eyes) {
      g.fillStyle = "#fff"; line(g, 7);
      g.beginPath(); g.ellipse(x, y, 52, ry, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(x + 4, y + look, pr, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(x - 6, y + look - 12, pr * 0.33, 0, Math.PI * 2); g.fill();
    }
  }
  // Eyebrows carry most of the feeling.
  line(g, 14);
  const brow = { worried: [12, -14], sad: [16, -10], determined: [-16, 10], impatient: [-22, 14], surprised: [0, 0] }[mood];
  if (brow) for (const [i, [x, y]] of eyes.entries()) {
    const s = i ? -1 : 1, top = y - (mood === "surprised" ? 100 : 82);
    g.beginPath(); g.moveTo(x - 40 * s, top + brow[0]); g.lineTo(x + 40 * s, top + brow[1]); g.stroke();
  }
  // Mouth
  g.fillStyle = INK; line(g, 14);
  g.beginPath();
  if (mood === "happy" || mood === "proud") {
    g.moveTo(196, 268); g.quadraticCurveTo(256, 360, 316, 268); g.closePath(); g.fill();
    g.fillStyle = "#ff7aa8"; g.beginPath(); g.ellipse(256, 312, 26, 12, 0, 0, Math.PI * 2); g.fill();
  } else if (mood === "surprised") { g.ellipse(256, 300, 26, 34, 0, 0, Math.PI * 2); g.fill(); }
  else if (mood === "worried") { g.moveTo(214, 300); g.bezierCurveTo(234, 282, 246, 318, 256, 300); g.bezierCurveTo(266, 282, 278, 318, 298, 300); g.stroke(); }
  else if (mood === "sad") { g.moveTo(216, 312); g.quadraticCurveTo(256, 272, 296, 312); g.stroke(); }
  else if (mood === "determined" || sleepy || mood === "frozen") { g.moveTo(222, 296); g.lineTo(290, 296); g.stroke(); }
  else if (mood === "impatient") { g.moveTo(214, 304); g.lineTo(232, 292); g.lineTo(250, 304); g.lineTo(268, 292); g.lineTo(286, 304); g.lineTo(298, 296); g.stroke(); }
  else { g.moveTo(214, 286); g.quadraticCurveTo(256, 322, 298, 286); g.stroke(); } // calm
  if (sleepy) { g.font = "700 64px Bahnschrift, sans-serif"; g.fillStyle = INK; g.fillText("z", 430, 90); }
  const tex = texture(cv);
  faces.set(key, tex);
  return tex;
}

// Bit's face: glowing eyes on a dark screen. 512 x 384.
export function hostFace(act, blink) {
  const key = `host|${act}|${blink}`;
  if (faces.has(key)) return faces.get(key);
  const [cv, g] = canvas(512, 384);
  const glow = "#5ff4ff";
  g.shadowColor = glow; g.shadowBlur = 24;
  g.fillStyle = glow; line(g, 20, glow);
  const eyes = act === "think" ? [[184, 140], [348, 140]] : [[170, 168], [342, 168]];
  for (const [x, y] of eyes) {
    g.beginPath();
    if (blink) { g.moveTo(x - 34, y); g.lineTo(x + 34, y); g.stroke(); continue; }
    if (act === "cheer" || act === "wave" || act === "nod") { g.arc(x, y + 22, 36, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); continue; }
    if (act === "wow") { g.arc(x, y, 44, 0, Math.PI * 2); g.fill(); continue; }
    g.roundRect(x - 26, y - (act === "think" ? 30 : 44), 52, act === "think" ? 60 : 88, 26); g.fill();
  }
  g.beginPath();
  if (act === "wow") { g.ellipse(256, 292, 24, 30, 0, 0, Math.PI * 2); g.fill(); }
  else if (act === "think") { g.moveTo(220, 290); g.lineTo(292, 282); g.stroke(); }
  else { g.moveTo(206, 272); g.quadraticCurveTo(256, act === "cheer" ? 336 : 318, 306, 272); g.stroke(); }
  const tex = texture(cv);
  faces.set(key, tex);
  return tex;
}

function faded(group) {
  const mats = [];
  group.traverse((m) => { if (m.material) { m.material.transparent = true; mats.push(m.material); } });
  return mats;
}

// A character: a soft block body with a face, little feet, and a tag on its tummy.
// With face: false it is a plain block (the grown-up "studio" look).
export function makeCharacter(scene, color, { face: withFace = true } = {}) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.5, 1.75, 1.15, 5, 0.24), new THREE.MeshStandardMaterial({ color, roughness: 0.42 }));
  body.position.y = 1.02;
  body.castShadow = true;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.9), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
  face.position.set(0, 1.36, 0.585);
  const feetMat = new THREE.MeshStandardMaterial({ color: 0x1d1b3a, roughness: 0.6 });
  const feet = [-0.38, 0.38].map((x) => {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), feetMat);
    f.scale.set(1, 0.55, 1.3);
    f.position.set(x, 0.12, 0.12);
    f.castShadow = true;
    return f;
  });
  const inner = new THREE.Group(); // squashes and tilts without moving the feet
  inner.add(body);
  if (withFace) inner.add(face);
  group.add(inner, ...(withFace ? feet : []));
  scene.add(group);
  let mats = faded(group);
  const base = new THREE.Color(color), ice = new THREE.Color(0xbfe4ff);
  return {
    group, inner,
    tint(k) { body.material.color.lerpColors(base, ice, k); },
    addTag(tagGroup) { inner.add(tagGroup); tagGroup.position.set(0, 0.56, 0.6); mats = faded(group); },
    setFace(tex) { if (!withFace) return; if (face.material.map !== tex) { face.material.map = tex; face.material.needsUpdate = true; } },
    fade(o) {
      for (const m of mats) m.opacity = o;
      group.visible = o > 0.01;
      body.castShadow = o > 0.5;
      feet.forEach((f) => (f.castShadow = o > 0.5));
    },
  };
}

// Bit, the host: a small sunny robot with a screen face, drawn in its own
// little scene in the corner of the frame.
export function makeHost() {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9d8cff, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 5, 6);
  scene.add(key);
  const yellow = new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.4 });
  const group = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.6, 1.45, 1.1, 5, 0.3), yellow);
  const screen = new THREE.Mesh(new RoundedBoxGeometry(1.25, 0.95, 0.1, 4, 0.04), new THREE.MeshStandardMaterial({ color: 0x1d1b3a, roughness: 0.25 }));
  screen.position.set(0, 0.1, 0.55);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.86), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
  face.position.set(0, 0.1, 0.61);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 12), new THREE.MeshStandardMaterial({ color: 0x1d1b3a }));
  stalk.position.y = 0.92;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 16), new THREE.MeshStandardMaterial({ color: 0xff5fa2, emissive: 0xff5fa2, emissiveIntensity: 0.5 }));
  ball.position.y = 1.18;
  const hands = [-1, 1].map((s) => {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), yellow);
    h.position.set(s * 1.02, -0.28, 0.15);
    return h;
  });
  group.add(body, screen, face, stalk, ball, ...hands);
  scene.add(group);
  const camera = new THREE.PerspectiveCamera(28, 380 / 440, 0.1, 50);
  camera.position.set(0, 0.25, 7.4);
  camera.lookAt(0, 0.15, 0);
  return {
    scene, camera, group, hands,
    setFace(tex) { if (face.material.map !== tex) { face.material.map = tex; face.material.needsUpdate = true; } },
  };
}
