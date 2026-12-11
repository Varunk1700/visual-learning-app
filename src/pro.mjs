// The "pro" look: a precise technical explainer on one steady dark background.
// No characters or mascots. Processes are process-control-block (PCB) cards,
// the CPU is a chip package, and schedules are Gantt charts. Every number on
// screen is computed by src/scheduling.mjs from the storyboard's data, and
// every movement is tied to a spoken sentence through timing.json.
import { fcfs, roundRobin, stats, usefulFraction } from "./scheduling.mjs";

const W = 1920, H = 1080, FPS = 30;
const INK = "#e9eef5", MUTE = "#8f99ab", DIM = "#5b6576", LINE = "#2f3745", GOLD = "#ebb54f", RED = "#ff7b72", GREEN = "#41c48a";
const PCOL = ["#5aa9ff", "#41c48a", "#f4a259"];
const SANS = '"Segoe UI Variable Display", "Segoe UI", sans-serif', MONO = '"Cascadia Mono", Consolas, monospace';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; };
const lerp = (a, b, u) => a + (b - a) * u;
const loglerp = (a, b, u) => Math.exp(lerp(Math.log(a), Math.log(b), u));
const up = (t, t0, d = 0.6) => ease((t - t0) / d);
const vis = (t, a, b, d = 0.6) => Math.min(up(t, a, d), 1 - up(t, b, d)); // fades in at a, out after b
const num = (x) => (Math.abs(x - Math.round(x)) < 0.05 ? String(Math.round(x)) : x.toFixed(1));
const pct = (f) => (f >= 0.995 && f < 1 ? (f * 100).toFixed(1) : String(Math.round(f * 100))) + "%";
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const mix = (h1, h2, u) => {
  const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
  return `rgb(${[16, 8, 0].map((s) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, clamp(u)))).join(",")})`;
};

export function build(stage, board, timing, lesson, { show = true } = {}) {
  stage.classList.add("pro");
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  stage.prepend(canvas);
  const ctx = canvas.getContext("2d");

  // ---- Time: everything is placed by sentence ----
  const acts = board.acts ?? {};
  const sceneOf = (act) => timing.scenes.find((s) => s.id === (acts[act] ?? act));
  const at = (act, line = 0, frac = 0) => {
    const s = sceneOf(act);
    if (!s) return Infinity;
    const l = s.lines[Math.min(line, s.lines.length - 1)];
    return l.start + frac * (l.end - l.start);
  };
  const begin = (act) => sceneOf(act)?.start ?? Infinity;
  const len = (act, line) => at(act, line, 1) - at(act, line, 0);

  // ---- The simulation, from the storyboard's data ----
  const { processes: P, quantum: Q, switchCost: S, tinyQuantum: TQ } = board.data;
  const [REAL_Q] = board.data.realQuantum ?? [10, 100];
  const REAL_S = (board.data.realSwitchUs ?? 10) / 1000;
  const col = Object.fromEntries(P.map((p, i) => [p.id, PCOL[i % PCOL.length]]));
  const burst = Object.fromEntries(P.map((p) => [p.id, p.burst]));
  const runs = { fcfs: fcfs(P), rr: roundRobin(P, Q) };
  const sums = { fcfs: stats(runs.fcfs), rr: stats(runs.rr) };
  const SPAN = runs.rr.at(-1).end;
  const keys = Object.fromEntries(Object.entries(board.clocks).map(([k, list]) => [k, list.map(([a, l, f, ms]) => [at(a, l, f), ms])]));
  function sim(name, t) {
    const k = keys[name];
    if (t < k[0][0]) return null;
    for (let i = 1; i < k.length; i++) if (t < k[i][0]) return lerp(k[i - 1][1], k[i][1], (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
    return k.at(-1)[1];
  }
  function timeOf(name, ms) { // the first moment the clock reaches ms
    const k = keys[name];
    for (let i = 0; i < k.length; i++) if (k[i][1] >= ms - 1e-9) return i === 0 ? k[0][0] : lerp(k[i - 1][0], k[i][0], (ms - k[i - 1][1]) / (k[i][1] - k[i - 1][1] || 1));
    return Infinity;
  }
  function state(name, s) {
    const queue = P.map((p) => p.id), done = [], left = { ...burst };
    let cpu = null, run = null;
    if (s === null) return { queue, done, left, cpu, run };
    for (const r of runs[name]) {
      if (r.start < s) left[r.id] -= Math.min(r.end, s) - r.start;
      if (r.start > s + 1e-9) break;
      queue.splice(queue.indexOf(r.id), 1);
      cpu = r.id; run = r;
      if (r.end <= s + 1e-9) { cpu = run = null; (r.done ? done : queue).push(r.id); }
    }
    return { queue, done, left, cpu, run };
  }
  const events = Object.fromEntries(Object.keys(keys).map((name) => [name, runs[name].map((r) => ({ t: timeOf(name, r.end), r }))]));
  const phase = (t) => (t < begin("idea") ? "fcfs" : "rr");

  // ---- Where each PCB card sits, worked out frame by frame so moves can chain ----
  const L = { qy: 400, head: 850, gap: 232, cx: 1250, cy: 400, chip: 190, ring: 152, doneX: 1655, doneY: [305, 425, 545] };
  const slotX = (i) => L.head - i * L.gap;
  function targets(t) {
    const name = phase(t), s = sim(name, t), st = state(name, s), out = {};
    st.queue.forEach((id, i) => (out[id] = { x: slotX(i), y: L.qy, k: 1, where: "queue" }));
    if (st.cpu) out[st.cpu] = { x: L.cx, y: L.cy, k: 0.84, where: "cpu" };
    st.done.forEach((id, i) => (out[id] = { x: L.doneX, y: L.doneY[i], k: 0.74, where: "done" }));
    return { out, st, s, name };
  }
  const FRAMES = Math.ceil(timing.duration * FPS) + 2;
  const track = Object.fromEntries(P.map((p) => [p.id, []]));
  {
    const mv = {};
    const pos = (m, t) => {
      const u = ease((t - m.t0) / 0.8);
      return { x: lerp(m.from.x, m.to.x, u), y: lerp(m.from.y, m.to.y, u) + m.arc * Math.sin(Math.PI * u), k: lerp(m.from.k, m.to.k, u) };
    };
    for (let f = 0; f < FRAMES; f++) {
      const t = f / FPS, { out } = targets(t);
      for (const p of P) {
        const g = out[p.id], m = (mv[p.id] ??= { from: g, to: g, t0: -99, arc: 0 });
        if (g.x !== m.to.x || g.y !== m.to.y || g.k !== m.to.k) {
          const from = pos(m, t);
          // Preempted: down and round under the queue to the tail. Reset: over the top.
          m.arc = m.to.where === "cpu" && g.where === "queue" ? 175 : m.to.where === "done" && g.where === "queue" ? -200 : 0;
          m.from = from; m.to = g; m.t0 = t;
        }
        track[p.id].push(pos(m, t));
      }
    }
  }
  const placeOf = (id, t) => track[id][clamp(Math.round(t * FPS), 0, FRAMES - 1)];

  // ---- Drawing helpers ----
  const rr = (x, y, w, h, r) => { w = Math.max(0, w); ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); };
  function text(s, x, y, o = {}) {
    const { size = 28, weight = 500, color = INK, align = "center", font = SANS, spacing = 0 } = o;
    ctx.font = `${weight} ${size}px ${font}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic";
    ctx.letterSpacing = `${spacing}px`; ctx.fillText(s, x, y); ctx.letterSpacing = "0px";
  }
  const measure = (s, size, weight = 500, font = SANS) => { ctx.font = `${weight} ${size}px ${font}`; ctx.letterSpacing = "0px"; return ctx.measureText(s).width; };
  function layer(alpha, draw) { if (alpha <= 0.003) return; ctx.save(); ctx.globalAlpha *= alpha; draw(); ctx.restore(); }
  function line(x1, y1, x2, y2, color, w = 2, dash = []) {
    ctx.beginPath(); ctx.setLineDash(dash); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); ctx.setLineDash([]);
  }
  function head(x, y, ang, size, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.beginPath();
    ctx.moveTo(2, 0); ctx.lineTo(-size, -size * 0.55); ctx.lineTo(-size, size * 0.55); ctx.closePath();
    ctx.fillStyle = color; ctx.fill(); ctx.restore();
  }
  function arrow(x1, y1, x2, y2, color, p = 1, w = 3) {
    if (p <= 0.001) return;
    const x = lerp(x1, x2, p), y = lerp(y1, y2, p);
    line(x1, y1, x, y, color, w); head(x, y, Math.atan2(y2 - y1, x2 - x1), 14, color);
  }
  const bez = (a, b, c, d, u) => [0, 1].map((i) => (1 - u) ** 3 * a[i] + 3 * (1 - u) ** 2 * u * b[i] + 3 * (1 - u) * u * u * c[i] + u ** 3 * d[i]);
  function curve(pts, color, p, w = 3, dash = [12, 9]) {
    if (p <= 0.001) return;
    ctx.beginPath(); ctx.setLineDash(dash);
    for (let i = 0; i <= 60; i++) { const [x, y] = bez(...pts, (p * i) / 60); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); ctx.setLineDash([]);
    const [x, y] = bez(...pts, p), [px, py] = bez(...pts, Math.max(0, p - 0.02));
    head(x, y, Math.atan2(y - py, x - px), 16, color);
  }
  const hatch = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 14;
    const g = c.getContext("2d");
    g.fillStyle = "#252c38"; g.fillRect(0, 0, 14, 14);
    g.strokeStyle = "#5f687a"; g.lineWidth = 2.2; g.beginPath();
    for (const o of [-14, 0, 14]) { g.moveTo(o, 14); g.lineTo(o + 14, 0); }
    g.stroke();
    return ctx.createPattern(c, "repeat");
  })();

  // One steady background: a soft vignette and a faint engineering grid.
  const bg = document.createElement("canvas"); bg.width = W; bg.height = H;
  {
    const g = bg.getContext("2d"), grad = g.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.5, W * 0.72);
    grad.addColorStop(0, "#161c27"); grad.addColorStop(1, "#090c11");
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.strokeStyle = "rgba(255,255,255,0.022)"; g.lineWidth = 1; g.beginPath();
    for (let x = 0; x <= W; x += 64) { g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); }
    for (let y = 28; y <= H; y += 64) { g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); }
    g.stroke();
  }

  // ---- Parts ----
  function chip(x, y, size, glowColor, glow) {
    const h = size / 2, n = 9, pitch = (size * 0.78) / n, pin = 15, pw = pitch * 0.46;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = "#a8945f";
    for (let i = 0; i < n; i++) {
      const o = -size * 0.39 + (i + 0.5) * pitch - pw / 2;
      ctx.fillRect(o, -h - pin, pw, pin); ctx.fillRect(o, h, pw, pin);
      ctx.fillRect(-h - pin, o, pin, pw); ctx.fillRect(h, o, pin, pw);
    }
    ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
    rr(-h, -h, size, size, 14);
    const pg = ctx.createLinearGradient(-h, -h, h, h); pg.addColorStop(0, "#353d4b"); pg.addColorStop(1, "#191e26");
    ctx.fillStyle = pg; ctx.fill(); ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#4b5567"; ctx.lineWidth = 1.5; ctx.stroke();
    rr(-h + 7, -h + 7, size - 14, size - 14, 10); ctx.strokeStyle = "rgba(255,255,255,0.05)"; ctx.stroke();
    ctx.beginPath(); ctx.arc(-h + 18, -h + 18, 4.5, 0, Math.PI * 2); ctx.fillStyle = "#5b6576"; ctx.fill();
    const d = size * 0.54;
    rr(-d / 2, -d / 2, d, d, 8);
    const dg = ctx.createLinearGradient(-d / 2, -d / 2, d / 2, d / 2); dg.addColorStop(0, "#3d4656"); dg.addColorStop(1, "#222831");
    ctx.fillStyle = dg; ctx.fill(); ctx.strokeStyle = "#5d687c"; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.06)"; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 1; i < 6; i++) { const o = -d / 2 + (i * d) / 6; ctx.moveTo(o, -d / 2 + 4); ctx.lineTo(o, d / 2 - 4); ctx.moveTo(-d / 2 + 4, o); ctx.lineTo(d / 2 - 4, o); }
    ctx.stroke();
    if (glow > 0.01) {
      ctx.globalAlpha *= glow; ctx.shadowColor = glowColor; ctx.shadowBlur = 46;
      rr(-d / 2, -d / 2, d, d, 8); ctx.fillStyle = rgba(glowColor, 0.3); ctx.fill();
    }
    ctx.restore();
  }

  function card(id, x, y, k, alpha, note, noteColor, left, reveal) {
    const w = 216, h = 124;
    layer(alpha, () => {
      ctx.translate(x, y); ctx.scale(k, k);
      ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
      rr(-w / 2, -h / 2, w, h, 14); ctx.fillStyle = "#1a202a"; ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.lineWidth = 2; ctx.strokeStyle = rgba(col[id], 0.9); ctx.stroke();
      ctx.save(); ctx.clip(); ctx.fillStyle = col[id]; ctx.fillRect(-w / 2, -h / 2, 8, h); ctx.restore();
      text(id, -w / 2 + 26, -h / 2 + 40, { size: 34, weight: 700, color: col[id], align: "left" });
      text("PCB", w / 2 - 18, -h / 2 + 34, { size: 17, weight: 600, color: DIM, align: "right", font: MONO, spacing: 1 });
      const n = burst[id], gap = 5, cw = Math.min(24, (w - 52 - (n - 1) * gap) / n), y0 = -h / 2 + 58;
      for (let i = 0; i < n; i++) {
        const a = clamp(reveal * n - i);
        if (a <= 0) continue;
        ctx.save(); ctx.globalAlpha *= a;
        const x0 = -w / 2 + 26 + i * (cw + gap);
        rr(x0, y0, cw, 18, 3); ctx.strokeStyle = rgba(col[id], 0.5); ctx.lineWidth = 1.5; ctx.stroke();
        const fill = clamp(left - i);
        if (fill > 0) { rr(x0, y0, cw * fill, 18, 3); ctx.fillStyle = col[id]; ctx.fill(); }
        ctx.restore();
      }
      if (note) text(note, -w / 2 + 26, h / 2 - 18, { size: 20, color: noteColor, align: "left", font: MONO });
    });
  }

  function pattern(x0, x1, y, h, ms, q, s, shift, reveal = Infinity) {
    const px = (x1 - x0) / ms, period = q + s, end = Math.min(ms, reveal);
    ctx.save(); rr(x0, y - h / 2, x1 - x0, h, 10);
    ctx.fillStyle = "rgba(255,255,255,0.03)"; ctx.fill(); ctx.clip();
    for (let k = Math.floor(shift / period) - 1; k * period - shift < end; k++) {
      const a = k * period - shift;
      for (const [m0, m1, c] of [[a, a + q, PCOL[((k % P.length) + P.length) % P.length]], [a + q, a + period, null]]) {
        const e = Math.min(m1, end);
        if (e <= m0 || e <= 0) continue;
        const xa = x0 + Math.max(0, m0) * px, xb = x0 + e * px;
        ctx.fillStyle = c ?? hatch; ctx.fillRect(xa + 1, y - h / 2 + 4, Math.max(0, xb - xa - 2), h - 8);
      }
    }
    ctx.restore();
    rr(x0, y - h / 2, x1 - x0, h, 10); ctx.strokeStyle = LINE; ctx.lineWidth = 1.5; ctx.stroke();
  }

  function readout(label, value, x, y, color = INK, align = "center") {
    text(label, x, y, { size: 20, weight: 600, color: MUTE, align, spacing: 3 });
    text(value, x, y + 78, { size: 70, weight: 600, color, align, font: MONO });
  }

  function legend(items, y) {
    const widths = items.map(([label]) => 40 + measure(label, 22, 500));
    let x = W / 2 - (widths.reduce((a, b) => a + b, 0) + 48 * (items.length - 1)) / 2;
    items.forEach(([label, fill], i) => {
      rr(x, y - 17, 26, 20, 4); ctx.fillStyle = fill; ctx.fill();
      text(label, x + 38, y, { size: 22, color: MUTE, align: "left" });
      x += widths[i] + 48;
    });
  }

  // ---- Scene 1: the hook. Slices shrink while switches take over the CPU ----
  function hook(t) {
    const a = vis(t, 0.1, at("hook", 2, 1) + 0.1, 0.5);
    layer(a, () => {
      const q = t < at("hook", 1, 0)
        ? loglerp(8, 2, up(t, at("hook", 0, 0.1), 0.85 * len("hook", 0)))
        : loglerp(2, 0.1, up(t, at("hook", 1, 0.05), 0.85 * len("hook", 1)));
      const f = usefulFraction(q, S), wait = (P.length - 1) * q + P.length * S;
      readout("TIME SLICE  q", `${q < 1 ? q.toFixed(2) : q.toFixed(1)} ms`, 360, 330);
      readout("WAIT BETWEEN TURNS", `${wait.toFixed(1)} ms`, 960, 330);
      readout("USEFUL CPU WORK", pct(f), 1560, 330, f > 0.6 ? mix(GOLD, GREEN, (f - 0.6) / 0.3) : mix(RED, GOLD, (f - 0.2) / 0.4));
      text("CPU time", 210, 488, { size: 22, weight: 600, color: MUTE, align: "left", spacing: 2 });
      pattern(210, 1710, 560, 100, 24, q, S, t * 2.4);
      legend([[`processes ${P.map((p) => p.id).join(", ")}`, PCOL[0]], [`context switch (${num(S)} ms each)`, hatch]], 680);
    });
    // Title card after the question.
    layer(vis(t, at("hook", 2, 1) + 0.45, begin("problem") + 1.0, 0.55), () => {
      text("OPERATING SYSTEMS  ·  CPU SCHEDULING", W / 2, 420, { size: 22, weight: 600, color: GOLD, spacing: 4 });
      text(lesson.title, W / 2, 520, { size: 88, weight: 700 });
      line(W / 2 - 70, 560, W / 2 + 70, 560, GOLD, 3);
      text("How an operating system shares one CPU core between many processes", W / 2, 625, { size: 30, color: MUTE });
    });
  }

  // ---- Scenes 2-4: ready queue, CPU and PCB cards ----
  const burstAt = Object.fromEntries(P.map((p, i) => [p.id, at("problem", 1, 0.03 + i * 0.36)]));
  const arrowPts = [[L.cx - 70, L.cy + 125], [L.cx - 160, 610], [slotX(P.length - 1) + 160, 610], [slotX(P.length - 1), L.qy + 92]];
  function machine(t) {
    const a = vis(t, at("problem", 0, 0.38), begin("compare"), 0.6);
    if (a <= 0.003) return;
    const { st, s, name } = targets(t);
    layer(a, () => {
      // Ready queue
      const x0 = slotX(P.length - 1) - 132, x1 = L.head + 132, y0 = L.qy - 84;
      rr(x0, y0, x1 - x0, 168, 18); ctx.fillStyle = "rgba(255,255,255,0.025)"; ctx.fill();
      ctx.setLineDash([8, 8]); ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
      text("Ready queue", x0 + 4, y0 - 22, { size: 28, weight: 600, align: "left" });
      text("FIFO", x0 + 22 + measure("Ready queue", 28, 600), y0 - 22, { size: 19, weight: 600, color: MUTE, align: "left", font: MONO, spacing: 2 });
      text("tail", x0 + 18, y0 + 198, { size: 20, color: DIM, align: "left", font: MONO });
      text("head", x1 - 18, y0 + 198, { size: 20, color: DIM, align: "right", font: MONO });
      arrow(x1 + 14, L.qy, L.cx - L.ring - 14, L.qy, MUTE, 1, 2.5);
      text("dispatch", (x1 + L.cx - L.ring) / 2, L.qy - 16, { size: 18, color: DIM, font: MONO });
      // CPU, with the quantum timer once Round-Robin arrives
      chip(L.cx, L.cy, L.chip, st.cpu ? col[st.cpu] : GOLD, st.cpu ? 1 : 0);
      text("CPU core", L.cx, L.cy + L.ring + 42, { size: 24, weight: 600, color: MUTE });
      const ringA = vis(t, at("idea", 0, 0.25), begin("compare"), 0.6);
      let p = 0;
      if (t < at("demonstration", 0, 0)) p = clamp((t - at("idea", 0, 0.55)) / 2.2) * (1 - up(t, at("idea", 2, 0.85), 0.5));
      else if (st.run && name === "rr") p = (s - st.run.start) / Q;
      layer(ringA, () => {
        ctx.lineWidth = 6; ctx.strokeStyle = LINE; ctx.beginPath(); ctx.arc(L.cx, L.cy, L.ring, 0, Math.PI * 2); ctx.stroke();
        if (p > 0.002) {
          ctx.save(); ctx.strokeStyle = GOLD; ctx.lineCap = "round"; ctx.shadowColor = GOLD; ctx.shadowBlur = 14;
          ctx.beginPath(); ctx.arc(L.cx, L.cy, L.ring, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(p)); ctx.stroke(); ctx.restore();
        }
        for (let i = 0; i < Q; i++) {
          const ang = -Math.PI / 2 + (i * 2 * Math.PI) / Q;
          line(L.cx + Math.cos(ang) * (L.ring - 11), L.cy + Math.sin(ang) * (L.ring - 11), L.cx + Math.cos(ang) * (L.ring + 11), L.cy + Math.sin(ang) * (L.ring + 11), MUTE, 2);
        }
        layer(up(t, at("idea", 1, 0.55)), () => {
          const px = L.cx + L.ring * 0.72 + 44, py = L.cy - L.ring * 0.72 - 6, w = measure(`q = ${Q} ms`, 22, 600, MONO) + 28;
          rr(px - w / 2, py - 20, w, 38, 19); ctx.fillStyle = "#2a2416"; ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5; ctx.stroke();
          text(`q = ${Q} ms`, px, py + 7, { size: 22, weight: 600, color: GOLD, font: MONO });
        });
      });
      // The rule, drawn once before the worked example: time's up -> tail of the queue
      layer(up(t, at("idea", 2, 0.3)) * (1 - 0.7 * up(t, at("demonstration", 0, 0))), () => {
        curve(arrowPts, GOLD, up(t, at("idea", 2, 0.3), 1.4), 3);
        const [mx, my] = bez(...arrowPts, 0.5);
        layer(up(t, at("idea", 2, 0.55)), () => text("time's up: preempt, back to the tail", mx, my + 40, { size: 22, weight: 600, color: GOLD }));
      });
      // Completed column
      layer(up(t, at("problem", 2, 0.3)), () => text("Completed", L.doneX, 228, { size: 24, weight: 600, color: MUTE }));
      // PCB cards: waiting ones first, the one on the CPU on top
      const order = [...P.map((p) => p.id)].sort((x, y) => (x === st.cpu) - (y === st.cpu));
      for (const id of order) {
        const i = P.findIndex((p) => p.id === id), g = placeOf(id, t);
        const ca = up(t, at("problem", 0, 0.5) + i * 0.25, 0.5);
        let note = "", nc = MUTE;
        if (t >= burstAt[id]) {
          const last = runs[name].find((r) => r.id === id && r.done);
          if (st.done.includes(id)) [note, nc] = [`done at ${last.end} ms`, GREEN];
          else if (st.cpu === id) [note, nc] = [`${num(st.left[id])} ms left`, INK];
          else if (s === null || s <= 0) note = `burst ${burst[id]} ms`;
          else if (name === "fcfs") [note, nc] = [`waiting ${num(s)} ms`, RED];
          else note = `${num(st.left[id])} ms left`;
        }
        card(id, g.x, g.y, g.k, ca, note, nc, st.left[id], up(t, burstAt[id], 0.7));
      }
      // A one-line scheduler log above the CPU
      if (s !== null || (t > at("idea", 2, 0.1) && t < at("demonstration", 0, 0))) {
        let msg = "", c = INK;
        if (s === null) [msg, c] = ["quantum expired  →  preempt  →  tail of queue", GOLD];
        else {
          const e = [...events[name]].reverse().find((x) => x.t <= t && t - x.t < 1.6);
          if (e && !e.r.done) [msg, c] = [`t = ${e.r.end} ms   quantum expired: ${e.r.id} → tail`, GOLD];
          else if (e) [msg, c] = [`t = ${e.r.end} ms   ${e.r.id} finished`, GREEN];
          else if (st.cpu) msg = `t = ${s.toFixed(1)} ms   ${st.cpu} running`;
        }
        if (msg) text(msg, L.cx, 214, { size: 23, weight: 600, color: c, font: MONO });
      }
    });
  }

  // ---- Gantt charts (scenes 2-5), opening up to show switches in scene 6 ----
  const G = { x0: 330, x1: 1650, h: 52 };
  function row(name, y, s, alpha, o = {}) {
    const list = runs[name], open = o.open ?? 0, px = (G.x1 - G.x0) / (SPAN + open * (list.length - 1));
    const X = (ms, k) => G.x0 + (ms + k * open) * px;
    layer(alpha, () => {
      rr(G.x0, y - G.h / 2, G.x1 - G.x0, G.h, 8); ctx.fillStyle = "rgba(255,255,255,0.03)"; ctx.fill();
      ctx.strokeStyle = LINE; ctx.lineWidth = 1.5; ctx.stroke();
      text(o.label, G.x0 - 28, y + (o.sub ? -2 : 9), { size: 27, weight: 600, align: "right" });
      if (o.sub) text(o.sub, G.x0 - 28, y + 24, { size: 19, color: MUTE, align: "right", font: MONO });
      list.forEach((r, k) => {
        if (s === null || r.start >= s) return;
        const xa = X(r.start, k), xb = X(Math.min(r.end, s), k);
        rr(xa + 1.5, y - G.h / 2 + 3, xb - xa - 3, G.h - 6, 6);
        const g = ctx.createLinearGradient(0, y - G.h / 2, 0, y + G.h / 2);
        g.addColorStop(0, col[r.id]); g.addColorStop(1, rgba(col[r.id], 0.7));
        ctx.fillStyle = g; ctx.fill();
        if (xb - xa > 46) text(r.id, (xa + xb) / 2, y + 8, { size: 22, weight: 700, color: "#0d1117" });
        if (o.done !== false && r.done && s >= r.end - 1e-9) {
          line(xb, y - G.h / 2 - 2, xb, y - G.h / 2 - 9, col[r.id], 2);
          text(String(r.end), xb, y - G.h / 2 - 14, { size: 20, weight: 600, color: col[r.id], font: MONO });
        }
      });
      if (open > 0.001) for (let k = 1; k < list.length; k++) {
        const xa = X(list[k - 1].end, k - 1);
        rr(xa + 1.5, y - G.h / 2 + 3, open * px - 3, G.h - 6, 5); ctx.fillStyle = hatch; ctx.fill();
      }
      if (o.firsts > 0) layer(o.firsts, () => {
        for (const p of P) {
          const ms = sums[name].by[p.id].first, k = list.findIndex((r) => r.id === p.id), x = X(ms, k);
          ctx.beginPath(); ctx.moveTo(x, y + G.h / 2 + 5); ctx.lineTo(x - 8, y + G.h / 2 + 18); ctx.lineTo(x + 8, y + G.h / 2 + 18); ctx.closePath();
          ctx.fillStyle = col[p.id]; ctx.fill();
          text(String(ms), x, y + G.h / 2 + 42, { size: 20, weight: 600, color: col[p.id], font: MONO });
        }
      });
      if (o.outline > 0) layer(o.outline, () => {
        const r = list[0];
        rr(X(r.start, 0) - 4, y - G.h / 2 - 4, X(r.end, 0) - X(r.start, 0) + 8, G.h + 8, 9);
        ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.shadowColor = GOLD; ctx.shadowBlur = 16; ctx.stroke();
      });
      if (o.label2 > 0) layer(o.label2, () => {
        const xa = X(list[0].end, 0), w = open * px;
        line(xa + w / 2, y - G.h / 2 - 6, xa + w / 2, y - G.h / 2 - 44, MUTE, 2);
        text("context switch", xa + w / 2, y - G.h / 2 - 56, { size: 24, weight: 600 });
      });
    });
  }
  function axis(y, alpha) {
    layer(alpha, () => {
      line(G.x0, y, G.x1, y, MUTE, 1.5);
      for (let i = 0; i <= SPAN; i++) {
        const x = G.x0 + (i * (G.x1 - G.x0)) / SPAN;
        line(x, y, x, y + 8, MUTE, 1.5);
        text(String(i), x, y + 32, { size: 19, color: MUTE, font: MONO });
      }
      text("ms", G.x1 + 34, y + 6, { size: 19, color: MUTE, font: MONO, align: "left" });
    });
  }
  function gantt(t) {
    const dy = -390 * up(t, begin("compare") + 0.2, 1.0);
    const fy = 660 + dy, ry = 770 + dy + 80 * up(t, begin("twist") + 0.1, 0.9);
    const sf = phase(t) === "fcfs" ? sim("fcfs", t) : SPAN, srr = t < at("demonstration", 0, 0) ? null : sim("rr", t) ?? null;
    const firsts = vis(t, at("compare", 0, 0.35), begin("twist") - 0.3);
    const open = S * up(t, at("twist", 0, 0.25), 1.4);
    row("fcfs", fy, sf, vis(t, at("problem", 2, 0.1), begin("twist") - 0.2), { label: "FCFS", firsts, outline: vis(t, at("problem", 4, 0.05), begin("idea") - 0.4) });
    row("rr", ry, srr, vis(t, begin("demonstration") + 0.1, at("twist", 1, 0.05)), { label: "Round-Robin", sub: `q = ${Q} ms`, firsts, open, done: open < 0.01, label2: up(t, at("twist", 0, 0.75)) });
    axis(860 + dy, vis(t, at("problem", 2, 0.1), at("twist", 0, 0.2), 0.5));
    // Playhead while a schedule is being played
    for (const name of ["fcfs", "rr"]) {
      const k = keys[name], s = sim(name, t), pa = vis(t, k[0][0] - 0.3, k.at(-1)[0] + 0.6, 0.3);
      if (s === null || pa <= 0.003 || phase(t) !== (name === "fcfs" ? "fcfs" : "rr")) continue;
      const x = G.x0 + (s * (G.x1 - G.x0)) / SPAN, top = (name === "fcfs" ? fy : ry) - G.h / 2 - 6;
      layer(pa, () => { line(x, top, x, 860 + dy, GOLD, 2); head(x, 860 + dy - 1, Math.PI / 2, 10, GOLD); });
    }
    // FCFS: how long the short jobs waited behind P1
    layer(vis(t, at("problem", 3, 0.3), begin("idea") - 0.3), () => {
      runs.fcfs.filter((r) => r.start > 0).forEach((r, i) => {
        if (sf < r.start - 1e-9) return;
        const yy = fy + G.h / 2 + 22 + i * 26, xb = G.x0 + (r.start * (G.x1 - G.x0)) / SPAN;
        line(G.x0, yy, xb, yy, col[r.id], 2.5, [7, 6]); line(xb, yy - 7, xb, yy + 7, col[r.id], 2.5);
        text(`${r.id} waited ${r.start} ms`, xb + 14, yy + 7, { size: 20, weight: 600, color: col[r.id], align: "left", font: MONO });
      });
    });
    layer(firsts, () => text("▲ first run", G.x1 + 34, fy + G.h / 2 + 42, { size: 18, color: MUTE, align: "left" }));
  }

  // ---- Scene 5: averages ----
  function bars(x, y, title, sub, items, scale, alpha) {
    layer(alpha, () => {
      text(title, x, y, { size: 28, weight: 600, align: "left" });
      text(sub, x, y + 30, { size: 20, color: MUTE, align: "left" });
      items.forEach(({ label, value, grow, note, color }, i) => {
        const yy = y + 74 + i * 62;
        text(label, x, yy + 9, { size: 22, weight: 600, color: MUTE, align: "left", font: MONO });
        rr(x + 88, yy - 19, value * scale * grow, 38, 6); ctx.fillStyle = color; ctx.fill();
        layer(clamp(grow * 1.4 - 0.4), () => {
          const ex = x + 88 + value * scale + 14;
          text(`${value.toFixed(1)} ms`, ex, yy + 9, { size: 26, weight: 600, font: MONO, align: "left" });
          if (note) text(note, ex + 112, yy + 8, { size: 19, color: MUTE, font: MONO, align: "left" });
        });
      });
    });
  }
  const formula = (name, key) => `(${P.map((p) => sums[name].by[p.id][key]).join(" + ")}) / ${P.length}`;
  function compare(t) {
    const a = 1 - up(t, begin("twist"), 0.5);
    if (t < begin("compare") || a <= 0.003) return;
    layer(a, () => {
      const r1 = up(t, at("compare", 1, 0.15), 0.9), r2 = up(t, at("compare", 2, 0.1), 0.9), c = up(t, at("compare", 3, 0.1), 0.9);
      bars(330, 590, "Average response time", "time from arrival to first run", [
        { label: "FCFS", value: sums.fcfs.avgResponse, grow: r1, note: formula("fcfs", "first"), color: "#7d8799" },
        { label: "RR", value: sums.rr.avgResponse, grow: r2, note: formula("rr", "first"), color: GOLD },
      ], 62, up(t, at("compare", 1, 0)));
      bars(1080, 590, "Average completion time", "time from arrival to finishing", [
        { label: "FCFS", value: sums.fcfs.avgCompletion, grow: c, color: "#7d8799" },
        { label: "RR", value: sums.rr.avgCompletion, grow: c, color: GOLD },
      ], 30, up(t, at("compare", 3, 0)));
    });
  }

  // ---- Scene 6: what a context switch is, and what it costs ----
  function pcb(x, y, id, rows, a) {
    layer(a, () => {
      const w = 340, h = 222;
      rr(x - w / 2, y - h / 2, w, h, 14); ctx.fillStyle = "#171c25"; ctx.fill(); ctx.strokeStyle = rgba(col[id], 0.75); ctx.lineWidth = 2; ctx.stroke();
      text(`PCB  ·  ${id}`, x - w / 2 + 22, y - h / 2 + 40, { size: 26, weight: 700, color: col[id], align: "left" });
      line(x - w / 2 + 22, y - h / 2 + 56, x + w / 2 - 22, y - h / 2 + 56, LINE, 1.5);
      rows.forEach(([k, v], i) => {
        text(k, x - w / 2 + 22, y - h / 2 + 92 + i * 34, { size: 19, color: MUTE, align: "left", font: MONO });
        text(v, x + w / 2 - 22, y - h / 2 + 92 + i * 34, { size: 19, color: INK, align: "right", font: MONO, weight: 600 });
      });
    });
  }
  const [run0, run1] = runs.rr;
  function twist(t) {
    const d = vis(t, at("twist", 1, 0) + 0.2, at("twist", 2, 0) - 0.4);
    layer(d, () => {
      const loaded = up(t, at("twist", 1, 0.55), 0.6);
      chip(960, 430, 170, col[run1.id], loaded);
      text("CPU registers", 960, 430 + 130, { size: 22, weight: 600, color: MUTE });
      pcb(470, 430, run0.id, [["state", "ready"], ["program counter", "0x00401A2C"], ["registers", "r0 – r15"], ["burst left", `${num(burst[run0.id] - (run0.end - run0.start))} ms`]], 1);
      pcb(1450, 430, run1.id, [["state", "running"], ["program counter", "0x00402F10"], ["registers", "r0 – r15"], ["burst left", `${num(burst[run1.id])} ms`]], 1);
      const sv = up(t, at("twist", 1, 0.12), 1.1), ld = up(t, at("twist", 1, 0.45), 1.1);
      arrow(960 - 112, 400, 470 + 186, 400, GOLD, sv, 3);
      layer(sv, () => text("1  save state", (960 - 112 + 470 + 186) / 2, 382, { size: 22, weight: 600, color: GOLD }));
      arrow(1450 - 186, 462, 960 + 112, 462, GOLD, ld, 3);
      layer(ld, () => text("2  load state", (1450 - 186 + 960 + 112) / 2, 500, { size: 22, weight: 600, color: GOLD }));
      layer(up(t, at("twist", 1, 0.72)), () => text("While this happens, no process makes progress.", 960, 650, { size: 28, color: MUTE }));
    });
    // The overhead strip: a half-millisecond slice, then a one-millisecond switch, over and over
    const sa = vis(t, at("twist", 2, 0) + 0.1, at("payoff", 1, 0) - 0.2);
    layer(sa, () => {
      const x0 = 260, x1 = 1660, y = 430, ms = 12, px = (x1 - x0) / ms;
      const reveal = ((t - at("twist", 3, 0.12)) / (0.8 * len("twist", 3))) * ms;
      text("CPU time", x0, y - 96, { size: 22, weight: 600, color: MUTE, align: "left", spacing: 2 });
      pattern(x0, x1, y, 80, ms, TQ, S, 0, Math.max(0, reveal));
      for (let i = 0; i <= ms; i++) { line(x0 + i * px, y + 48, x0 + i * px, y + 56, MUTE, 1.5); if (i % 2 === 0) text(String(i), x0 + i * px, y + 80, { size: 19, color: MUTE, font: MONO }); }
      text("ms", x1 + 18, y + 80, { size: 19, color: MUTE, font: MONO, align: "left" });
      layer(vis(t, at("twist", 2, 0.25), at("twist", 3, 0.1), 0.4), () => {
        const xa = x0 + 5.5 * px;
        rr(xa, y - 36, S * px, 72, 5); ctx.fillStyle = hatch; ctx.fill();
        line(xa, y - 54, xa + S * px, y - 54, INK, 2); line(xa, y - 60, xa, y - 48, INK, 2); line(xa + S * px, y - 60, xa + S * px, y - 48, INK, 2);
        text(`s = ${num(S)} ms`, xa + (S * px) / 2, y - 70, { size: 24, weight: 600, font: MONO });
      });
      layer(up(t, at("twist", 3, 0.3)), () => {
        text("q", x0 + (TQ * px) / 2, y - 52, { size: 26, weight: 700, color: GOLD, font: MONO });
        text("s", x0 + (TQ + S / 2) * px, y - 52, { size: 26, weight: 700, color: MUTE, font: MONO });
      });
      layer(up(t, at("twist", 3, 0.3)), () => legend([[`process work  q = ${num(TQ)} ms`, PCOL[0]], [`context switch  s = ${num(S)} ms`, hatch]], 580));
      // Payoff, first sentence: the share of time that is useful
      const f = usefulFraction(TQ, S), g = up(t, at("payoff", 0, 0.05), 1.0), bx = x0, bw = x1 - x0, by = 680;
      layer(up(t, at("payoff", 0, 0)), () => {
        rr(bx, by - 25, bw * f * g, 50, 6); ctx.fillStyle = PCOL[0]; ctx.fill();
        rr(bx + bw * f * g, by - 25, bw * (1 - f) * g, 50, 6); ctx.fillStyle = hatch; ctx.fill();
        layer(clamp(g * 2 - 1), () => {
          text(`useful work  ${pct(f)}`, bx + 20, by + 9, { size: 24, weight: 700, color: "#0d1117", align: "left" });
          const lx = bx + bw * f + 20, lw = measure(`overhead  ${pct(1 - f)}`, 24, 700) + 24;
          rr(lx - 12, by - 19, lw, 38, 8); ctx.fillStyle = "rgba(9,12,17,0.85)"; ctx.fill();
          text(`overhead  ${pct(1 - f)}`, lx, by + 9, { size: 24, weight: 700, align: "left" });
        });
      });
      layer(up(t, at("payoff", 0, 0.45)), () => text(`useful fraction = q / (q + s) = ${num(TQ)} / (${num(TQ)} + ${num(S)}) ≈ ${pct(f)}`, W / 2, 790, { size: 32, weight: 600, font: MONO }));
    });
  }

  // ---- Scene 7: the trade-off as a curve, with a live readout ----
  const PL = { x0: 470, x1: 1530, y0: 790, y1: 250, qmax: 10 };
  const fmtS = (s) => (s >= 0.995 ? `${num(s)} ms` : `${Math.round(s * 1000)} µs`);
  function plot(t) {
    const a = vis(t, at("payoff", 1, 0) + 0.3, begin("recap") + 0.1);
    if (a <= 0.003) return;
    const l1 = len("payoff", 1), l3 = len("payoff", 3);
    const q = t < at("payoff", 3, 0)
      ? loglerp(TQ, TQ / 10, up(t, at("payoff", 1, 0.1), 0.75 * l1))
      : loglerp(TQ / 10, REAL_Q, up(t, at("payoff", 3, 0.02), 0.4 * l3));
    const s = loglerp(S, REAL_S, up(t, at("payoff", 3, 0.48), 0.42 * l3));
    const X = (v) => PL.x0 + (v / PL.qmax) * (PL.x1 - PL.x0), Y = (f) => PL.y0 - f * (PL.y0 - PL.y1);
    layer(a, () => {
      for (let i = 0; i <= 4; i++) {
        const y = Y(i / 4);
        line(PL.x0, y, PL.x1, y, i ? "rgba(255,255,255,0.06)" : MUTE, i ? 1 : 1.5);
        text(`${i * 25}%`, PL.x0 - 16, y + 7, { size: 19, color: MUTE, font: MONO, align: "right" });
      }
      for (let v = 0; v <= PL.qmax; v += 2) { line(X(v), PL.y0, X(v), PL.y0 + 8, MUTE, 1.5); text(String(v), X(v), PL.y0 + 32, { size: 19, color: MUTE, font: MONO }); }
      line(PL.x0, PL.y0, PL.x0, PL.y1 - 10, MUTE, 1.5);
      text("time quantum q (ms)", (PL.x0 + PL.x1) / 2, PL.y0 + 72, { size: 24, weight: 600, color: MUTE });
      ctx.save(); ctx.translate(PL.x0 - 92, (PL.y0 + PL.y1) / 2); ctx.rotate(-Math.PI / 2);
      text("useful CPU time", 0, 0, { size: 24, weight: 600, color: MUTE }); ctx.restore();
      layer(vis(t, at("payoff", 2, 0), at("payoff", 3, 0.45)), () => {
        ctx.fillStyle = "rgba(255,107,107,0.10)"; ctx.fillRect(PL.x0, PL.y1, X(S) - PL.x0, PL.y0 - PL.y1);
        text("q < s: mostly switching", X(S) + 14, PL.y1 + 30, { size: 22, weight: 600, color: RED, align: "left" });
      });
      ctx.save(); ctx.beginPath();
      for (let i = 0; i <= 400; i++) { const v = (i / 400) * PL.qmax, x = X(v), y = Y(usefulFraction(v, s)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.strokeStyle = PCOL[0]; ctx.lineWidth = 4; ctx.shadowColor = PCOL[0]; ctx.shadowBlur = 12; ctx.stroke(); ctx.restore();
      text(`switch cost  s = ${fmtS(s)}`, PL.x1, PL.y1 - 24, { size: 24, weight: 600, color: s < S * 0.98 ? GOLD : MUTE, align: "right", font: MONO });
      const f = usefulFraction(q, s), px = X(q), py = Y(f);
      line(px, py, px, PL.y0, rgba(GOLD, 0.5), 1.5, [5, 5]); line(PL.x0, py, px, py, rgba(GOLD, 0.5), 1.5, [5, 5]);
      ctx.save(); ctx.shadowColor = GOLD; ctx.shadowBlur = 18; ctx.beginPath(); ctx.arc(px, py, 10, 0, Math.PI * 2); ctx.fillStyle = GOLD; ctx.fill(); ctx.restore();
      const bx = Math.min(px + 24, PL.x1 - 250), byy = Math.max(py - 96, PL.y1 - 4) + (py - 96 < PL.y1 - 4 ? 120 : 0);
      rr(bx, byy, 236, 78, 10); ctx.fillStyle = "rgba(9,12,17,0.88)"; ctx.fill(); ctx.strokeStyle = rgba(GOLD, 0.6); ctx.lineWidth = 1.5; ctx.stroke();
      text(`q = ${q < 1 ? q.toFixed(2) : q.toFixed(1)} ms`, bx + 18, byy + 32, { size: 22, weight: 600, font: MONO, align: "left" });
      text(`${pct(f)} useful`, bx + 18, byy + 62, { size: 22, weight: 600, font: MONO, align: "left", color: GOLD });
      layer(up(t, at("payoff", 3, 0.6)), () => {
        const x = 1010, y = 540;
        rr(x, y, 500, 168, 14); ctx.fillStyle = "rgba(20,25,34,0.95)"; ctx.fill(); ctx.strokeStyle = LINE; ctx.lineWidth = 1.5; ctx.stroke();
        text("Real systems", x + 24, y + 40, { size: 24, weight: 700, color: GOLD, align: "left" });
        const [q0, q1] = board.data.realQuantum ?? [10, 100];
        text(`quantum  q = ${q0}–${q1} ms`, x + 24, y + 80, { size: 22, font: MONO, align: "left" });
        text(`switch   s < ${board.data.realSwitchUs ?? 10} µs`, x + 24, y + 114, { size: 22, font: MONO, align: "left" });
        text(`useful   ≈ ${pct(usefulFraction(q0, REAL_S))}`, x + 24, y + 148, { size: 22, font: MONO, align: "left", color: GREEN });
      });
    });
  }

  // ---- Scene 8: summary ----
  function recap(t) {
    layer(vis(t, begin("recap") + 0.3, timing.duration + 5), () => {
      const item = (n, title, sub, y, a) => layer(a, () => {
        ctx.beginPath(); ctx.arc(440, y - 12, 26, 0, Math.PI * 2); ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; ctx.stroke();
        text(String(n), 440, y - 2, { size: 26, weight: 700, color: GOLD, font: MONO });
        text(title, 500, y, { size: 40, weight: 600, align: "left" });
        text(sub, 500, y + 44, { size: 26, color: MUTE, align: "left" });
      });
      item(1, "Round-Robin preempts each process after one quantum q", `Average response in our example: ${sums.fcfs.avgResponse.toFixed(1)} ms with FCFS, ${sums.rr.avgResponse.toFixed(1)} ms with Round-Robin`, 330, up(t, at("recap", 0, 0.05)));
      item(2, "Choose q far larger than the switch time s", "but small enough that every process stays responsive", 500, up(t, at("recap", 1, 0.05)));
      layer(up(t, at("recap", 1, 0.5)), () => {
        const w = 760;
        rr(W / 2 - w / 2, 630, w, 96, 14); ctx.fillStyle = "rgba(20,25,34,0.95)"; ctx.fill(); ctx.strokeStyle = rgba(GOLD, 0.5); ctx.lineWidth = 1.5; ctx.stroke();
        text("useful CPU fraction  =  q / (q + s)", W / 2, 690, { size: 36, weight: 600, font: MONO });
        text(`Source: ${lesson.source}`, W / 2, 790, { size: 20, color: DIM });
      });
    });
  }

  // ---- Section titles, key terms and captions ----
  function chrome(t) {
    lesson.scenes.forEach((sc, i) => {
      const tm = timing.scenes.find((x) => x.id === sc.id);
      if (!i || !tm) return;
      const from = i === 1 ? begin("problem") + 1.4 : tm.start + 0.15;
      layer(vis(t, from, tm.end - 0.35, 0.45), () => {
        text(String(i).padStart(2, "0"), 96, 92, { size: 22, weight: 600, color: GOLD, font: MONO, align: "left" });
        text(sc.title, 140, 93, { size: 30, weight: 600, align: "left" });
        line(96, 112, 140 + measure(sc.title, 30, 600), 112, LINE, 1.5);
      });
    });
    for (const term of board.terms ?? []) {
      const t0 = at(...term.at);
      layer(vis(t, t0, t0 + 5.5, 0.5), () => {
        const w = Math.max(measure(term.text, 30, 600), measure(term.def, 22)) + 56, x = 1824 - w, y = 56;
        rr(x, y, w, 120, 12); ctx.fillStyle = "rgba(20,25,34,0.92)"; ctx.fill(); ctx.strokeStyle = LINE; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = GOLD; ctx.fillRect(x, y + 14, 3, 92);
        text("KEY TERM", x + 28, y + 32, { size: 16, weight: 700, color: GOLD, align: "left", spacing: 3 });
        text(term.text, x + 28, y + 70, { size: 30, weight: 600, align: "left" });
        text(term.def, x + 28, y + 102, { size: 22, color: MUTE, align: "left" });
      });
    }
  }
  const lines = timing.scenes.flatMap((s) => s.lines);
  function captions(t) {
    const i = lines.findLastIndex((l) => l.start <= t + 0.05);
    if (i < 0) return;
    const l = lines[i], until = lines[i + 1]?.start ?? l.end + 0.8;
    if (t > Math.max(l.end + 0.6, until) || (lines[i + 1] && t > until)) return;
    ctx.font = `500 38px ${SANS}`;
    const out = [""];
    for (const word of l.text.split(" ")) {
      const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width > 1440 && out.at(-1)) out.push(word); else out[out.length - 1] = next;
    }
    const w = Math.max(...out.map((s) => ctx.measureText(s).width)) + 56, h = out.length * 50 + 26;
    rr(W / 2 - w / 2, 1044 - h, w, h, 12); ctx.fillStyle = "rgba(6,8,12,0.72)"; ctx.fill();
    out.forEach((s, k) => text(s, W / 2, 1044 - h + 50 + k * 50, { size: 38, weight: 500, color: "#f3f6fa" }));
  }

  function seekTo(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    ctx.drawImage(bg, 0, 0);
    hook(t); machine(t); gantt(t); compare(t); twist(t); plot(t); recap(t); chrome(t);
    if (show) captions(t);
  }
  return { seekTo, canvas, duration: timing.duration, style: "pro", sfx: [], gpu: "2D canvas" };
}
