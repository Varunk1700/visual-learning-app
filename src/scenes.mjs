// Draws a "scenes" lesson (any subject) in the pro look: pitch black, white type,
// Georgia titles, the Okabe-Ito colours without blue, flat lines, no glows.
// Each scene is one kind from src/scenecheck.mjs, filled with the storyboard's data.
// Everything is a pure function of time, so seekTo(t) draws any moment exactly:
// items appear on the sentence that names them, and the focused item is lit while
// its sentence is spoken (timing.json says when each sentence is heard).
import { computed, formatNumber } from "./scenecheck.mjs";
import { machineKinds } from "./machines.mjs";
import { scienceKinds } from "./science.mjs";
import { natureKinds } from "./nature.mjs";

const W = 1920, H = 1080;
const INK = "#f2f2f2", MUTE = "#9b9b9b", DIM = "#5e5e5e", LINE = "#2e2e2e", ACCENT = "#F0E442";
const BASE_PAL = ["#E69F00", "#009E73", "#CC79A7", "#E8692A", "#F0E442"];
const SANS = 'Bahnschrift, "Segoe UI", system-ui, sans-serif', SERIF = "Georgia, Cambria, serif";

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; };
const lerp = (a, b, u) => a + (b - a) * u;
const up = (t, t0, d = 0.6) => ease((t - t0) / d);
const vis = (t, a, b, d = 0.6) => Math.min(up(t, a, d), 1 - up(t, b, d));
const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const mixHex = (h1, h2, u) => {
  const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
  const c = [16, 8, 0].map((s) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, clamp(u))));
  return `rgb(${c.join(",")})`;
};

// Looks, so lessons don't all look the same. All dark (the videos stay dark), none blue, no glows:
// a background tone and texture, a highlight colour, the order of the item colours and the title face.
export const THEMES = {
  ink: { bg: "#000000", tex: "none", accent: "#F0E442", pal: [0, 1, 2, 3, 4], serif: "Georgia, Cambria, serif" },
  graphite: { bg: "#0e0f10", tex: "grid", accent: "#E69F00", pal: [1, 2, 0, 3, 4], serif: "Cambria, Georgia, serif" },
  chalk: { bg: "#0a130f", tex: "vignette", accent: "#f1dc9a", pal: [1, 0, 2, 3, 4], serif: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif' },
  ember: { bg: "#120c09", tex: "slope", accent: "#E8692A", pal: [0, 4, 1, 2, 3], serif: "Constantia, Georgia, serif" },
  plum: { bg: "#110a10", tex: "dots", accent: "#e59ac4", pal: [2, 4, 1, 0, 3], serif: '"Book Antiqua", "Palatino Linotype", Georgia, serif' },
  slate: { bg: "#0c0d0c", tex: "lines", accent: "#7fd1a6", pal: [1, 4, 0, 2, 3], serif: '"Sitka Heading", "Sitka Text", Georgia, serif' },
};
/** The look of a lesson: the storyboard's "theme" if it names one, otherwise one picked from the title. */
export function themeOf(board, lesson) {
  if (THEMES[board?.theme]) return { name: board.theme, ...THEMES[board.theme] };
  const names = Object.keys(THEMES), s = String(lesson?.title ?? "");
  let h = 7;
  for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0;
  const name = names[h % names.length];
  return { name, ...THEMES[name] };
}

export function build(stage, board, timing, lesson, { show = true } = {}) {
  const TH = themeOf(board, lesson);
  const BG = TH.bg, ACCENT = TH.accent, SERIF = TH.serif;
  const PAL = TH.pal.map((i) => BASE_PAL[i]).map((c) => (c === ACCENT ? BASE_PAL[3] : c));
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  stage.prepend(canvas);
  const ctx = canvas.getContext("2d");

  // ---- Drawing helpers ----
  function text(s, x, y, o = {}) {
    const { size = 28, weight = 500, color = INK, align = "center", font = SANS, base = "alphabetic" } = o;
    ctx.font = `${weight} ${size}px ${font}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
    ctx.fillText(s, x, y);
  }
  const measure = (s, size, weight = 500, font = SANS) => { ctx.font = `${weight} ${size}px ${font}`; return ctx.measureText(s).width; };
  // Maths text: "w_new" or "τ_{in}" draws "new" / "in" as a smaller, lowered subscript.
  const pieces = (s) => String(s).split(/_\{([^}]*)\}|_([A-Za-z0-9α-ωΑ-Ω]+)/).map((x, i) => ({ s: x, sub: i % 3 !== 0 })).filter((x) => x.s);
  const measureMath = (s, size, weight = 400, font = SERIF) => pieces(s).reduce((n, x) => n + measure(x.s, x.sub ? size * 0.6 : size, weight, font), 0);
  function math(s, x, y, o = {}) {
    const { size = 28, weight = 400, color = INK, font = SERIF } = o;
    let at = x - measureMath(s, size, weight, font) / 2;
    for (const p of pieces(s)) {
      const sz = p.sub ? size * 0.6 : size;
      text(p.s, at, y + (p.sub ? size * 0.22 : 0), { size: sz, weight, color, font, align: "left" });
      at += measure(p.s, sz, weight, font);
    }
  }
  function wrap(str, width, size, font = SANS, weight = 400) {
    ctx.font = `${weight} ${size}px ${font}`;
    const out = [""];
    for (const word of String(str).split(/\s+/)) {
      const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width > width && out.at(-1)) out.push(word); else out[out.length - 1] = next;
    }
    return out;
  }
  function layer(alpha, draw) { if (alpha <= 0.003) return; ctx.save(); ctx.globalAlpha *= alpha; draw(); ctx.restore(); }
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.min(r, w / 2, h / 2)); };
  function line(x1, y1, x2, y2, color, w = 2, dash = []) {
    ctx.beginPath(); ctx.setLineDash(dash); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); ctx.setLineDash([]);
  }
  function head(x, y, ang, size, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.beginPath();
    ctx.moveTo(2, 0); ctx.lineTo(-size, -size * 0.55); ctx.lineTo(-size, size * 0.55); ctx.closePath();
    ctx.fillStyle = color; ctx.fill(); ctx.restore();
  }
  function arrow(x1, y1, x2, y2, color, p = 1, w = 3, size = 14) {
    if (p <= 0.001) return;
    const x = lerp(x1, x2, p), y = lerp(y1, y2, p);
    line(x1, y1, x, y, color, w); head(x, y, Math.atan2(y2 - y1, x2 - x1), size, color);
  }
  // A labelled box centred on (x, y); returns its size. `f` is the focus amount (0-1).
  function box(x, y, w, label, note, { f = 0, color = LINE, size = 28, noteLines } = {}) {
    const notes = note ? (noteLines ?? wrap(note, w - 32, 20)).slice(0, 3) : [];
    const h = 64 + notes.length * 25 + (notes.length ? 6 : 0);
    rr(x - w / 2, y - h / 2, w, h, 6);
    ctx.fillStyle = f > 0 ? hexA(ACCENT, 0.07 * f) : BG; ctx.fill();
    ctx.strokeStyle = mixHex(color === LINE ? "#4a4a4a" : color, ACCENT, f); ctx.lineWidth = 2 + f; ctx.stroke();
    const labelLines = wrap(label, w - 28, size, SANS, 500).slice(0, 2);
    const top = y - h / 2 + 40 - (labelLines.length - 1) * 14;
    labelLines.forEach((l, i) => text(l, x, top + i * (size + 2), { size: labelLines.length > 1 ? size - 4 : size, color: mixHex(INK, ACCENT, f) }));
    notes.forEach((l, i) => text(l, x, y - h / 2 + 72 + (labelLines.length - 1) * 14 + i * 25, { size: 20, weight: 400, color: MUTE }));
    return { w, h };
  }
  // Where the line from a box's centre towards (dx, dy) leaves the box.
  function edge(cx, cy, w, h, dx, dy) {
    const sx = Math.abs(dx) > 1e-6 ? w / 2 / Math.abs(dx) : Infinity, sy = Math.abs(dy) > 1e-6 ? h / 2 / Math.abs(dy) : Infinity;
    const s = Math.min(sx, sy);
    return [cx + dx * s, cy + dy * s];
  }

  // ---- Time ----
  const timeOf = Object.fromEntries(timing.scenes.map((s) => [s.id, s]));
  const lines = timing.scenes.flatMap((s) => s.lines);

  // Per scene: when each item appears, and which item is lit during which sentence.
  const plans = board.scenes.map((sc, n) => {
    const tm = timeOf[sc.id];
    const first = {};
    (sc.cues ?? []).forEach((c, i) => (c.show ?? []).forEach((id) => (first[id] ??= i)));
    const lineStart = (i) => tm.lines[Math.min(i, tm.lines.length - 1)]?.start ?? tm.start;
    const appear = (id, fallback = tm.start) => (first[id] === undefined ? fallback : lineStart(first[id]) + 0.1);
    const focus = (id, t) => {
      let f = 0;
      tm.lines.forEach((l, i) => {
        if (sc.cues?.[i]?.focus !== id) return;
        const until = tm.lines[i + 1]?.start ?? tm.end;
        f = Math.max(f, vis(t, l.start, until - 0.15, 0.3));
      });
      return f;
    };
    const from = n === 0 ? -1 : tm.start, to = n === board.scenes.length - 1 ? Infinity : tm.end - 0.2;
    return { sc, tm, appear, focus, alpha: (t) => vis(t, from, to, 0.45), lineStart, facts: computed(sc) };
  });

  // ---- The kinds ----
  const KIND = {};

  KIND.title = ({ sc, tm }, t) => {
    const d = sc.data, out = wrap(d.text, 1360, 68, SERIF, 400);
    const y0 = 520 - ((out.length - 1) * 82) / 2 - (d.sub ? 30 : 0);
    out.forEach((l, i) => layer(up(t, tm.start + 0.15 + i * 0.25, 0.7), () => text(l, W / 2, y0 + i * 82, { size: 68, font: SERIF, weight: 400 })));
    const lastW = Math.min(1360, Math.max(...out.map((l) => measure(l, 68, 400, SERIF))));
    const u = up(t, tm.start + 0.6, 1.2);
    line(W / 2 - (lastW / 2) * u, y0 + (out.length - 1) * 82 + 34, W / 2 + (lastW / 2) * u, y0 + (out.length - 1) * 82 + 34, ACCENT, 3);
    if (d.sub) layer(up(t, tm.start + 1, 0.7), () => text(d.sub, W / 2, y0 + (out.length - 1) * 82 + 100, { size: 32, weight: 400, color: MUTE }));
  };

  KIND.list = (p, t) => {
    const items = p.sc.data.items, blocks = items.map((x) => wrap(x.text, 1060, 38));
    const total = blocks.reduce((n, b) => n + b.length * 48 + 40, -40);
    let y = 560 - total / 2 + 30;
    items.forEach((x, i) => {
      const a = up(t, p.appear(x.id), 0.6), f = p.focus(x.id, t), b = blocks[i];
      layer(a, () => {
        const dx = (1 - a) * -40;
        ctx.fillStyle = mixHex(PAL[i % PAL.length], ACCENT, f); ctx.fillRect(400 + dx, y - 26, 14, 14);
        b.forEach((l, k) => text(l, 440 + dx, y + k * 48, { size: 38, weight: 400, align: "left", color: mixHex(INK, ACCENT, f) }));
      });
      y += b.length * 48 + 40;
    });
  };

  KIND.parts = (p, t) => {
    const d = p.sc.data, nodes = d.nodes, n = nodes.length, cx = 960, cy = 560;
    const rx = d.center ? 600 : 560, ry = d.center ? 255 : 235, start = n === 2 ? Math.PI : -Math.PI / 2;
    const place = {};
    if (d.center) {
      const w = Math.min(360, Math.max(220, measure(d.center.label, 34, 400, SERIF) + 60));
      place[d.center.id] = { x: cx, y: cy, w, h: 90, label: d.center.label, center: true };
    }
    nodes.forEach((x, i) => {
      const a = start + (2 * Math.PI * i) / n, w = Math.min(330, Math.max(190, measure(x.label, 28) + 48));
      const notes = x.note ? wrap(x.note, w - 32, 20).slice(0, 3) : [];
      place[x.id] = { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), w, h: 64 + notes.length * 25 + (notes.length ? 6 : 0), notes, x0: x };
    });
    const links = d.links ?? [];
    const drawLink = (a, b, label, color = "#6a6a6a", dash = []) => {
      const A = place[a], B = place[b];
      const al = Math.min(up(t, p.appear(a), 0.6), up(t, p.appear(b), 0.6));
      if (al <= 0.003) return;
      const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1;
      const [x1, y1] = edge(A.x, A.y, A.w + 16, A.h + 16, dx / len, dy / len), [x2, y2] = edge(B.x, B.y, B.w + 16, B.h + 16, -dx / len, -dy / len);
      const pr = up(t, Math.max(p.appear(a), p.appear(b)) + 0.25, 0.7);
      layer(al, () => {
        if (dash.length) line(x1, y1, lerp(x1, x2, pr), lerp(y1, y2, pr), color, 2, dash); else arrow(x1, y1, x2, y2, color, pr, 2.5, 12);
        if (label && pr > 0.6) {
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, lw = measure(label, 20, 400) + 16;
          layer(up(pr, 0.6, 0.4), () => { ctx.fillStyle = BG; ctx.fillRect(mx - lw / 2, my - 16, lw, 28); text(label, mx, my + 5, { size: 20, weight: 400, color: MUTE }); });
        }
      });
    };
    if (d.center && !links.length) for (const x of nodes) drawLink(d.center.id, x.id, null, "#4a4a4a", [6, 8]);
    for (const l of links) drawLink(l.from, l.to, l.label);
    for (const [id, q] of Object.entries(place)) {
      const a = up(t, p.appear(id), 0.6), f = p.focus(id, t);
      layer(a, () => {
        ctx.save(); ctx.translate(q.x, q.y); ctx.scale(lerp(0.92, 1, a), lerp(0.92, 1, a)); ctx.translate(-q.x, -q.y);
        if (q.center) {
          rr(q.x - q.w / 2, q.y - q.h / 2, q.w, q.h, 45); ctx.fillStyle = BG; ctx.fill();
          ctx.strokeStyle = mixHex(INK, ACCENT, f); ctx.lineWidth = 2.5; ctx.stroke();
          text(q.label, q.x, q.y + 12, { size: 34, font: SERIF, weight: 400, color: mixHex(INK, ACCENT, f) });
        } else box(q.x, q.y, q.w, q.x0.label, q.x0.note, { f, noteLines: q.notes });
        ctx.restore();
      });
    }
  };

  KIND.flow = (p, t) => {
    const steps = p.sc.data.steps, n = steps.length, gap = 74, w = Math.min(340, (1640 - gap * (n - 1)) / n);
    const x0 = 960 - (n * w + (n - 1) * gap) / 2 + w / 2, y = 540;
    const notes = steps.map((s) => (s.note ? wrap(s.note, w - 32, 20).slice(0, 3) : []));
    steps.forEach((s, i) => {
      const x = x0 + i * (w + gap), a = up(t, p.appear(s.id), 0.6), f = p.focus(s.id, t);
      if (i > 0) {
        const ap = up(t, p.appear(s.id) - 0.05, 0.5);
        layer(Math.min(1, ap * 2), () => arrow(x - w / 2 - gap + 10, y, x - w / 2 - 10, y, "#8a8a8a", ap, 3, 14));
      }
      layer(a, () => {
        text(String(i + 1).padStart(2, "0"), x, y - 70 - notes[i].length * 12, { size: 22, color: DIM });
        box(x, y + (1 - a) * 20, w, s.label, s.note, { f, color: PAL[i % PAL.length], noteLines: notes[i] });
      });
    });
  };

  KIND.cycle = (p, t) => {
    const d = p.sc.data, steps = d.steps, n = steps.length, cx = 960, cy = 565, rx = 470, ry = 255;
    const ang = (i) => -Math.PI / 2 + (2 * Math.PI * i) / n;
    const pt = (a) => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
    const all = Math.max(...steps.map((s) => p.appear(s.id)));
    steps.forEach((s, i) => {
      const j = (i + 1) % n, when = j === 0 ? all : p.appear(steps[j].id);
      const pr = up(t, when, 0.8), a0 = ang(i) + 0.42, a1 = ang(i) + (2 * Math.PI) / n - 0.42;
      if (pr <= 0.003) return;
      ctx.beginPath();
      for (let k = 0; k <= 40; k++) { const [x, y] = pt(lerp(a0, a1, (k / 40) * pr)); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.strokeStyle = "#7a7a7a"; ctx.lineWidth = 2.5; ctx.stroke();
      const ae = lerp(a0, a1, pr), [hx, hy] = pt(ae), [bx, by] = pt(ae - 0.02);
      head(hx, hy, Math.atan2(hy - by, hx - bx), 13, "#7a7a7a");
    });
    // A marker goes round once the loop is complete.
    const go = up(t, all + 0.9, 0.6);
    if (go > 0) {
      const a = -Math.PI / 2 + ((t - all - 0.9) / 7) * 2 * Math.PI, [mx, my] = pt(a);
      layer(go, () => { ctx.beginPath(); ctx.arc(mx, my, 9, 0, 2 * Math.PI); ctx.fillStyle = ACCENT; ctx.fill(); });
    }
    if (d.center) layer(up(t, p.tm.start + 0.2, 0.7), () => text(d.center, cx, cy + 12, { size: 36, font: SERIF, weight: 400, color: MUTE }));
    steps.forEach((s, i) => {
      const [x, y] = pt(ang(i)), w = Math.min(310, Math.max(190, measure(s.label, 28) + 48));
      const a = up(t, p.appear(s.id), 0.6);
      layer(a, () => box(x, y, w, s.label, s.note, { f: p.focus(s.id, t), color: PAL[i % PAL.length] }));
    });
  };

  KIND.compare = (p, t) => {
    const d = p.sc.data;
    [["left", 160, PAL[0]], ["right", 1000, PAL[1]]].forEach(([side, x0, col]) => {
      const s = d[side], w = 760;
      layer(up(t, p.tm.start + (side === "left" ? 0.1 : 0.4), 0.6), () => {
        rr(x0, 250, w, 620, 8); ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.stroke();
        text(s.title, x0 + 40, 320, { size: 42, font: SERIF, weight: 400, align: "left", color: col });
        line(x0 + 40, 342, x0 + 40 + Math.min(w - 80, measure(s.title, 42, 400, SERIF)), 342, col, 2);
      });
      let y = 410;
      s.items.forEach((it) => {
        const ls = wrap(it.text, w - 110, 30), a = up(t, p.appear(it.id), 0.6), f = p.focus(it.id, t);
        layer(a, () => {
          ctx.fillStyle = mixHex(col, ACCENT, f); ctx.fillRect(x0 + 42, y - 20, 10, 10);
          ls.forEach((l, k) => text(l, x0 + 70, y + k * 40, { size: 30, weight: 400, align: "left", color: mixHex(INK, ACCENT, f) }));
        });
        y += ls.length * 40 + 30;
      });
    });
    layer(up(t, p.tm.start + 0.5, 0.6), () => text("vs", 960, 575, { size: 28, color: DIM, font: SERIF }));
  };

  KIND.equation = (p, t) => {
    const d = p.sc.data, toks = d.tokens;
    let size = 104;
    const widthOf = () => toks.reduce((n, k) => n + measureMath(k.text, size), 0) + (toks.length - 1) * size * 0.28;
    while (widthOf() > 1600 && size > 48) size -= 4;
    let x = 960 - widthOf() / 2;
    const y = d.example ? 430 : 500, meanings = [];
    let colour = 0;
    // A sign or bracket without an id appears with the next symbol that has one (or the last one before it).
    const when = toks.map((k, i) => {
      const owner = toks.slice(i).find((x) => x.id) ?? toks.slice(0, i).reverse().find((x) => x.id);
      return owner ? p.appear(owner.id) : p.tm.start + 0.1;
    });
    toks.forEach((k, i) => {
      const w = measureMath(k.text, size), id = k.id, col = id ? PAL[colour++ % PAL.length] : INK;
      const a = up(t, when[i], 0.6), f = id ? p.focus(id, t) : 0;
      layer(a, () => {
        const cx = x + w / 2, s = 1 + 0.1 * f;
        ctx.save(); ctx.translate(cx, y); ctx.scale(s, s);
        math(k.text, 0, 0, { size, color: id ? mixHex(col, ACCENT, f) : INK });
        ctx.restore();
      });
      if (k.meaning) meanings.push({ x: x + w / 2, k, col, a: up(t, id ? p.appear(id) + 0.3 : p.tm.start + 0.5, 0.6), f: id ? p.focus(id, t) : 0 });
      x += w + size * 0.28;
    });
    meanings.forEach((m, i) => {
      const row = i % 2, ly = y + 70 + row * 62, mw = measure(m.k.meaning, 24, 400);
      const lx = clamp(m.x, mw / 2 + 40, W - mw / 2 - 40);
      layer(m.a, () => {
        line(m.x, y + 22, m.x, ly - 24, hexA(m.col, 0.7), 1.5);
        text(m.k.meaning, lx, ly, { size: 24, weight: 400, color: mixHex(MUTE, ACCENT, m.f) });
      });
    });
    if (d.example) {
      const e = d.example, when = p.appear("example", p.lineStart(Math.floor(p.tm.lines.length / 2)));
      const given = e.values.map((v) => `${v.symbol} = ${formatNumber(v.value)}${v.unit ? " " + v.unit : ""}`).join(",   ");
      const sub = String(e.expression).replace(/[A-Za-zα-ωΑ-Ω_][A-Za-z0-9α-ωΑ-Ω_₀-₉']*/g, (s) => {
        const v = e.values.find((x) => x.symbol === s);
        return v ? formatNumber(v.value) : s;
      }).replace(/\*/g, " × ").replace(/\//g, " ÷ ").replace(/\s+/g, " ").trim();
      const res = `${e.result.symbol} = ${sub} = ${formatNumber(p.facts.result)}${e.result.unit ? " " + e.result.unit : ""}`;
      const f = p.focus("example", t);
      layer(up(t, when, 0.6), () => {
        rr(360, 690, 1200, 170, 8); ctx.strokeStyle = mixHex("#4a4a4a", ACCENT, f); ctx.lineWidth = 2; ctx.stroke();
        text("Worked example", 400, 734, { size: 22, color: DIM, align: "left" });
        math(given, 960, 776, { size: 30, font: SANS, color: MUTE });
      });
      layer(up(t, when + 0.9, 0.6), () => math(res, 960, 834, { size: 44, color: mixHex(INK, ACCENT, Math.max(f, 0.6)) }));
    }
  };

  const nice = (max) => { const m = 10 ** Math.floor(Math.log10(max || 1)), s = [1, 2, 2.5, 5, 10].find((k) => k * m >= max) ?? 10; return s * m; };
  KIND.chart = (p, t) => {
    const d = p.sc.data, pts = d.points, top = nice(Math.max(...pts.map((x) => x.value)) * 1.08);
    const x0 = 330, x1 = 1640, y0 = 790, y1 = d.title ? 330 : 280, n = pts.length;
    layer(up(t, p.tm.start + 0.1, 0.6), () => {
      if (d.title) text(d.title, 960, 268, { size: 32, font: SERIF, weight: 400 });
      for (let k = 0; k <= 4; k++) {
        const y = lerp(y0, y1, k / 4);
        line(x0, y, x1, y, k ? "#1e1e1e" : "#5a5a5a", k ? 1 : 2);
        text(formatNumber((top * k) / 4), x0 - 18, y + 8, { size: 22, weight: 400, color: DIM, align: "right" });
      }
      if (d.unit) text(d.unit, x0 - 18, y1 - 30, { size: 22, color: DIM, align: "right" });
    });
    const slot = (x1 - x0) / n, yOf = (v) => lerp(y0, y1, v / top);
    let prev = null;
    pts.forEach((q, i) => {
      const cx = x0 + slot * (i + 0.5), a = up(t, p.appear(q.id), 0.8), f = p.focus(q.id, t), col = mixHex(PAL[0], ACCENT, f);
      layer(Math.min(1, a * 3), () => {
        if (d.type === "bar") {
          const bw = Math.min(150, slot * 0.6), h = (y0 - yOf(q.value)) * a;
          ctx.fillStyle = col; ctx.fillRect(cx - bw / 2, y0 - h, bw, h);
        } else {
          if (prev) line(prev[0], prev[1], lerp(prev[0], cx, a), lerp(prev[1], yOf(q.value), a), PAL[1], 3);
          if (a > 0.95) { ctx.beginPath(); ctx.arc(cx, yOf(q.value), 9, 0, 2 * Math.PI); ctx.fillStyle = col; ctx.fill(); }
        }
        layer(up(a, 0.7, 0.3), () => text(`${formatNumber(q.value)}${d.unit && d.unit.length <= 3 ? " " + d.unit : ""}`, cx, yOf(q.value) - 18, { size: 26, color: mixHex(INK, ACCENT, f) }));
        wrap(q.label, slot - 16, 22).slice(0, 2).forEach((l, k) => text(l, cx, y0 + 36 + k * 26, { size: 22, weight: 400, color: MUTE }));
      });
      prev = [cx, yOf(q.value)];
    });
  };

  KIND.timeline = (p, t) => {
    const d = p.sc.data, rows = d.rows, segs = d.segments;
    const lo = Math.min(...segs.map((s) => s.start)), hi = Math.max(...segs.map((s) => s.end));
    const step = nice((hi - lo) / 8) || 1, from = Math.floor(lo / step) * step, to = Math.ceil(hi / step) * step;
    const x0 = 360, x1 = 1700, rowH = Math.min(120, 430 / rows.length), y0 = 560 - (rows.length * rowH) / 2;
    const X = (v) => lerp(x0, x1, (v - from) / (to - from || 1));
    layer(up(t, p.tm.start + 0.1, 0.6), () => {
      const yb = y0 + rows.length * rowH + 20;
      line(x0, yb, x1, yb, "#5a5a5a", 2);
      for (let v = from; v <= to + 1e-9; v += step) { line(X(v), yb, X(v), yb + 10, "#5a5a5a", 2); text(formatNumber(v), X(v), yb + 42, { size: 22, weight: 400, color: DIM }); }
      text(d.unit, x1 + 20, yb + 42, { size: 22, color: DIM, align: "left" });
      rows.forEach((r, i) => text(r.label, x0 - 24, y0 + i * rowH + rowH / 2 + 9, { size: 26, color: MUTE, align: "right" }));
    });
    const names = [...new Set(segs.map((s) => s.label ?? s.row))]; // the same name keeps its colour
    segs.forEach((s) => {
      const r = rows.findIndex((x) => x.id === s.row), a = up(t, p.appear(s.id), 0.8), f = p.focus(s.id, t);
      const col = mixHex(PAL[names.indexOf(s.label ?? s.row) % 4], ACCENT, f), y = y0 + r * rowH + rowH * 0.18, h = rowH * 0.64;
      const w = (X(s.end) - X(s.start)) * a;
      if (w <= 0.5) return;
      ctx.fillStyle = col; ctx.fillRect(X(s.start) + 1, y, Math.max(0, w - 2), h);
      if (s.label && a > 0.9) {
        const fits = measure(s.label, 22) < w - 12;
        text(s.label, fits ? X(s.start) + w / 2 : X(s.start) + w / 2, fits ? y + h / 2 + 8 : y - 10, { size: 22, color: fits ? "#000" : INK });
      }
    });
  };

  // Gears, the engine and the motorcycle are drawn as real machines (src/machines.mjs).
  const MACHINE = machineKinds(ctx, { INK, MUTE, DIM, ACCENT, PAL, SANS, SERIF, text, layer, up, lerp, clamp, hexA, mixHex, line, head, arrow, wrap, measure, rr, formatNumber });
  KIND.gears = MACHINE.gears;
  KIND.engine = MACHINE.engine;
  KIND.motorcycle = MACHINE.motorcycle;
  const SCIENCE = scienceKinds(ctx, { INK, MUTE, DIM, ACCENT, PAL, SANS, SERIF, text, layer, up, lerp, clamp, hexA, mixHex, line, head, arrow, wrap, measure, rr, formatNumber });
  for (const k of ["circuit", "motor", "heart", "orbit"]) KIND[k] = SCIENCE[k];
  const NATURE = natureKinds(ctx, { INK, MUTE, DIM, ACCENT, PAL, SANS, SERIF, text, layer, up, lerp, clamp, hexA, mixHex, line, head, arrow, wrap, measure, rr, formatNumber });
  for (const k of ["dna", "molecules", "wave", "pendulum"]) KIND[k] = NATURE[k];

  KIND.forces = (p, t) => {
    const d = p.sc.data, F = d.forces, maxF = Math.max(...F.map((f) => f.size));
    const all = Math.max(...F.map((f) => p.appear(f.id))), go = all + 1.2, fx = p.facts.x, fy = p.facts.y;
    const moving = Math.hypot(fx, fy) > 1e-9, dt = Math.max(0, t - go);
    const shift = moving ? Math.min(230, 14 * dt * dt) : 0, ang = Math.atan2(-fy, fx);
    const ox = 960 + shift * Math.cos(ang), oy = 540 + shift * Math.sin(ang), bw = 270, bh = 170;
    layer(up(t, p.tm.start + 0.1, 0.6), () => {
      // A real floor (polished concrete) and a wooden crate with planks, grain and steel corners.
      const fy0 = 540 + bh / 2 + 2;
      const fl = ctx.createLinearGradient(0, fy0, 0, fy0 + 120); fl.addColorStop(0, "#3a3835"); fl.addColorStop(0.08, "#2a2826"); fl.addColorStop(1, "rgba(20,19,18,0)");
      ctx.fillStyle = fl; ctx.fillRect(330, fy0, 1260, 120);
      for (let k = 0; k < 9; k++) line(330 + k * 160, fy0, 300 + k * 160 - 60, fy0 + 120, "rgba(0,0,0,0.25)", 2);
      line(330, fy0, 1590, fy0, "#55514c", 2);
      const sh = ctx.createRadialGradient(ox, fy0 + 4, 10, ox, fy0 + 4, bw * 0.75); sh.addColorStop(0, "rgba(0,0,0,0.6)"); sh.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sh; ctx.beginPath(); ctx.ellipse(ox, fy0 + 4, bw * 0.75, 18, 0, 0, Math.PI * 2); ctx.fill();
      const x0 = ox - bw / 2, y0 = oy - bh / 2;
      const wood = ctx.createLinearGradient(x0, y0, x0 + bw, y0 + bh); wood.addColorStop(0, "#b07a45"); wood.addColorStop(0.5, "#8c5a2e"); wood.addColorStop(1, "#5e3a1c");
      ctx.fillStyle = wood; ctx.fillRect(x0, y0, bw, bh);
      for (let k = 1; k < 4; k++) line(x0, y0 + (bh * k) / 4, x0 + bw, y0 + (bh * k) / 4, "rgba(40,22,8,0.7)", 2);
      for (let k = 0; k < 14; k++) { const gy = y0 + 6 + ((k * 37) % (bh - 12)); ctx.beginPath(); ctx.moveTo(x0 + 8, gy); ctx.bezierCurveTo(x0 + bw * 0.3, gy - 4, x0 + bw * 0.6, gy + 5, x0 + bw - 8, gy); ctx.strokeStyle = "rgba(60,32,12,0.35)"; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, bw, bh); ctx.clip();
      for (const dir of [1, -1]) { ctx.beginPath(); ctx.moveTo(dir > 0 ? x0 : x0 + bw, y0); ctx.lineTo(dir > 0 ? x0 + bw : x0, y0 + bh); ctx.strokeStyle = "#6b4322"; ctx.lineWidth = 22; ctx.stroke(); ctx.strokeStyle = "rgba(255,220,170,0.12)"; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.restore();
      ctx.strokeStyle = "#3a2410"; ctx.lineWidth = 16; ctx.strokeRect(x0 + 8, y0 + 8, bw - 16, bh - 16);
      for (const [cx, cy] of [[x0, y0], [x0 + bw, y0], [x0, y0 + bh], [x0 + bw, y0 + bh]]) { ctx.fillStyle = "#8f959b"; ctx.fillRect(cx - 14, cy - 14, 28, 28); ctx.fillStyle = "#3d4146"; ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill(); }
      // Its name on a stencilled tag.
      const tw = measure(d.object.label, 26, 600) + 36;
      ctx.fillStyle = "rgba(236,224,200,0.92)"; ctx.fillRect(ox - tw / 2, oy - 26, tw, d.object.mass ? 66 : 44);
      text(d.object.label, ox, oy + 4, { size: 26, weight: 600, color: "#2a1a0c" });
      if (d.object.mass) text(`${formatNumber(d.object.mass)} kg`, ox, oy + 32, { size: 20, weight: 500, color: "#5a3c20" });
    });
    const used = { left: 0, right: 0, up: 0, down: 0 };
    F.forEach((f, i) => {
      const a = up(t, p.appear(f.id), 0.6), fo = p.focus(f.id, t), col = mixHex(PAL[i % PAL.length], ACCENT, fo);
      const n = used[f.direction]++, len = 70 + 240 * (f.size / maxF), off = (n - 0.5 * (F.filter((g) => g.direction === f.direction).length - 1)) * 46;
      const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[f.direction];
      const sx = ox + dx * (bw / 2 + 6) + (dy ? off : 0), sy = oy + dy * (bh / 2 + 6) + (dx ? off : 0);
      layer(Math.min(1, a * 2), () => {
        arrow(sx, sy, sx + dx * len, sy + dy * len, col, a, 6 + fo * 2, 22);
        const lx = sx + dx * (len + 20), ly = sy + dy * (len + 34) + (dx ? 8 : 0);
        text(`${f.label}  ${formatNumber(f.size)} N`, lx, ly, { size: 24, color: col, align: dx > 0 ? "left" : dx < 0 ? "right" : "center" });
      });
    });
    layer(up(t, all + 0.6, 0.6), () => {
      const net = Math.hypot(fx, fy), dir = [fx > 0 ? "right" : fx < 0 ? "left" : "", fy > 0 ? "up" : fy < 0 ? "down" : ""].filter(Boolean).join(" and ");
      const msg = net < 1e-9 ? "Balanced: net force 0 N, so the motion does not change" : `Net force ${formatNumber(net)} N ${dir}${p.facts.accel !== null ? `   ·   a = F ÷ m = ${formatNumber(p.facts.accel)} m/s²` : ""}`;
      text(msg, 960, 250, { size: 32, weight: 400, color: net < 1e-9 ? MUTE : ACCENT });
    });
  };

  KIND.network = (p, t) => {
    const L = p.sc.data.layers, n = L.length, xs = L.map((_, i) => lerp(480, 1440, n === 1 ? 0.5 : i / (n - 1)));
    const ys = L.map((l) => Array.from({ length: l.size }, (_, j) => 540 + (j - (l.size - 1) / 2) * 104));
    const shown = L.map((l) => up(t, p.appear(l.id), 0.6));
    for (let i = 0; i < n - 1; i++) {
      const a = Math.min(shown[i], shown[i + 1]);
      layer(a * 0.9, () => { for (const y1 of ys[i]) for (const y2 of ys[i + 1]) line(xs[i] + 30, y1, xs[i + 1] - 30, y2, "#2f2f2f", 1.5); });
    }
    // Signals flow forward once every layer is on screen.
    const all = Math.max(...L.map((l) => p.appear(l.id))), go = t - all - 0.8, per = 1.1;
    const wave = go > 0 ? (go / per) % (n + 0.6) : -1, at = Math.floor(wave), fr = wave - at;
    if (go > 0 && at < n - 1) {
      for (const y1 of ys[at]) for (const y2 of ys[at + 1]) {
        const x = lerp(xs[at] + 30, xs[at + 1] - 30, fr), y = lerp(y1, y2, fr);
        ctx.beginPath(); ctx.arc(x, y, 4, 0, 2 * Math.PI); ctx.fillStyle = hexA(ACCENT, 0.85); ctx.fill();
      }
    }
    L.forEach((l, i) => {
      const f = p.focus(l.id, t), lit = go > 0 && at === i ? 1 - fr : go > 0 && at + 1 === i ? fr : 0, col = PAL[Math.min(i, 2) === i ? i : 2];
      layer(shown[i], () => {
        for (const y of ys[i]) {
          ctx.beginPath(); ctx.arc(xs[i], y, 30, 0, 2 * Math.PI);
          ctx.fillStyle = hexA(ACCENT, 0.25 * lit); ctx.fill();
          ctx.strokeStyle = mixHex(i === 0 ? PAL[0] : i === n - 1 ? PAL[1] : PAL[2], ACCENT, f); ctx.lineWidth = 2.5 + f; ctx.stroke();
        }
        wrap(l.label, 220, 24).slice(0, 2).forEach((s, k) => text(s, xs[i], 540 + 3.2 * 104 + k * 28, { size: 24, color: mixHex(MUTE, ACCENT, f) }));
      });
      void col;
    });
  };

  // ---- Section titles, key terms and captions ----
  const HOLD = 5.5;
  const boxes = (() => {
    const found = [];
    for (const k of lesson.keywords ?? []) {
      const term = k.term.toLowerCase(), l = lines.find((x) => x.text.toLowerCase().includes(term));
      if (l) found.push({ ...k, t: l.start + (l.text.toLowerCase().indexOf(term) / l.text.length) * (l.end - l.start) });
    }
    found.sort((a, b) => a.t - b.t);
    const free = [0, 0];
    for (const b of found) {
      const slot = free[0] <= b.t ? 0 : free[1] <= b.t ? 1 : free[0] <= free[1] ? 0 : 1;
      b.t = Math.max(b.t, free[slot]); b.slot = slot; free[slot] = b.t + HOLD + 0.5;
    }
    return found;
  })();
  function chrome(t) {
    lesson.scenes.forEach((sc, i) => {
      const tm = timeOf[sc.id];
      if (!i || !tm) return;
      layer(vis(t, tm.start + 0.15, tm.end - 0.35, 0.45), () => {
        text(String(i).padStart(2, "0"), 96, 92, { size: 24, color: DIM, align: "left" });
        text(sc.title, 136, 93, { size: 34, font: SERIF, weight: 400, align: "left" });
      });
    });
    for (const b of boxes) {
      const a = vis(t, b.t, b.t + HOLD, 0.4);
      if (a <= 0.003) continue;
      const title = b.term[0].toUpperCase() + b.term.slice(1), body = wrap(b.meaning, 500, 22);
      const w = Math.max(measure(title, 30, 400, SERIF), ...body.map((x) => measure(x, 22, 400))) + 48, h = 64 + body.length * 29 + 10;
      const x = 1824 - w - b.slot * 600, y = 40;
      layer(a, () => {
        rr(x, y, w, h, 4); ctx.fillStyle = BG; ctx.fill(); ctx.strokeStyle = mixHex("#4a4a4a", ACCENT, 0.35); ctx.lineWidth = 1.5; ctx.stroke();
        text(title, x + 24, y + 44, { size: 30, font: SERIF, weight: 400, align: "left" });
        body.forEach((ln, k) => text(ln, x + 24, y + 80 + k * 29, { size: 22, weight: 400, color: MUTE, align: "left" }));
      });
    }
  }
  function captions(t) {
    const i = lines.findLastIndex((l) => l.start <= t + 0.05);
    if (i < 0) return;
    const l = lines[i], until = lines[i + 1]?.start ?? l.end + 0.8;
    if (t > Math.max(l.end + 0.6, until) || (lines[i + 1] && t > until)) return;
    const out = wrap(l.text, 1440, 38);
    ctx.save(); ctx.fillStyle = hexA(BG, 0.78);
    const w = Math.max(...out.map((s) => measure(s, 38, 400))) + 40;
    ctx.fillRect(W / 2 - w / 2, 1030 - out.length * 50 + 2, w, out.length * 50 + 18); ctx.restore();
    out.forEach((s, k) => text(s, W / 2, 1030 - (out.length - 1 - k) * 50, { size: 38, weight: 400 }));
  }

  // The background: the theme's tone and a quiet texture, drawn once and reused.
  const groundCanvas = (() => {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.fillStyle = BG; g.fillRect(0, 0, W, H);
    const lighter = mixHex(BG, "#ffffff", 0.05), darker = mixHex(BG, "#000000", 0.7);
    if (TH.tex === "grid") { g.strokeStyle = lighter; g.lineWidth = 1; for (let x = 0; x <= W; x += 60) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); g.stroke(); } for (let y = 0; y <= H; y += 60) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke(); } }
    if (TH.tex === "dots") { g.fillStyle = mixHex(BG, "#ffffff", 0.09); for (let x = 30; x < W; x += 48) for (let y = 30; y < H; y += 48) g.fillRect(x, y, 2, 2); }
    if (TH.tex === "lines") { g.strokeStyle = lighter; g.lineWidth = 1; for (let y = 0; y < H; y += 36) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke(); } }
    if (TH.tex === "slope") { const s = g.createLinearGradient(0, 0, W, H); s.addColorStop(0, mixHex(BG, "#ffffff", 0.04)); s.addColorStop(1, darker); g.fillStyle = s; g.fillRect(0, 0, W, H); }
    if (TH.tex === "vignette" || TH.tex === "slope" || TH.tex === "dots") {
      const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 1.05); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.6)");
      g.fillStyle = v; g.fillRect(0, 0, W, H);
    }
    return c;
  })();
  function ground() { ctx.drawImage(groundCanvas, 0, 0); }

  function seekTo(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    ground();
    for (const p of plans) {
      const a = p.alpha(t);
      if (a > 0.003 && KIND[p.sc.kind]) layer(a, () => KIND[p.sc.kind](p, t));
    }
    chrome(t);
    if (show) captions(t);
  }
  return { seekTo, canvas, duration: timing.duration, style: "scenes", theme: TH.name, sfx: [], gpu: "2D canvas" };
}
