// Realistic machines for "scenes" lessons: machined gears, a cut-away four-stroke
// engine and a motorcycle with its drivetrain. Drawn with canvas paths and gradients
// (no images, nothing generated at run time), as pure functions of time like the
// other kinds in src/scenes.mjs, so any frame can be drawn exactly.
//
// Everything lives inside machineKinds(), because src/live.mjs pastes this file
// and scenes.mjs into one script: top-level names would clash.

/** The drawing functions for the "gears", "engine" and "motorcycle" kinds. `h` holds scenes.mjs's helpers. */
export function machineKinds(ctx, h) {
  const { INK, MUTE, DIM, ACCENT, PAL, SANS, SERIF, text, layer, up, lerp, clamp, hexA, mixHex, line, head, wrap, measure, rr, formatNumber } = h;
  const TAU = Math.PI * 2;
  const rand = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const P = (cx, cy, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];

  // ---- Materials ----
  // Machined metal: a conic sheen fixed to the light (so it stays put while the part turns).
  function metal(cx, cy, { tint = null, f = 0, dark = 0 } = {}) {
    const g = ctx.createConicGradient(-0.7, cx, cy);
    const stops = ["#5b6067", "#c7cbd0", "#787d85", "#e1e4e8", "#646970", "#adb2b8", "#5b6067"];
    stops.forEach((c, i) => {
      let col = tint ? mixHex(c, tint, 0.42) : c;
      if (dark) col = mixHex(col.startsWith("#") ? col : toHex(col), "#000000", dark);
      if (f > 0) col = mixHex(col.startsWith("#") ? col : toHex(col), ACCENT, 0.3 * f);
      g.addColorStop(i / (stops.length - 1), col);
    });
    return g;
  }
  const toHex = (rgb) => "#" + rgb.match(/\d+/g).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
  // Light from the top left, shade to the bottom right, laid over a filled shape.
  function shade(x0, y0, x1, y1, light = 0.22, darkness = 0.4) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(255,255,255,${light})`); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(1, `rgba(0,0,0,${darkness})`);
    return g;
  }
  function vgrad(y0, y1, stops) { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; }
  function hgrad(x0, x1, stops) { const g = ctx.createLinearGradient(x0, 0, x1, 0); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; }
  function withShadow(blur, dx, dy, draw, alpha = 0.8) {
    ctx.save(); ctx.shadowColor = `rgba(0,0,0,${alpha})`; ctx.shadowBlur = blur; ctx.shadowOffsetX = dx; ctx.shadowOffsetY = dy; draw(); ctx.restore();
  }
  function disc(x, y, r, fill, stroke, w = 1.5) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke(); } }
  function bolt(x, y, r = 7) { disc(x, y, r, metal(x, y), "#1b1d20", 1.2); ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, TAU); ctx.fillStyle = "#2a2d31"; ctx.fill(); }
  // A curved arrow around (cx, cy), for which way something turns.
  function turnArrow(cx, cy, r, a0, a1, color, w = 3) {
    ctx.beginPath(); ctx.arc(cx, cy, r, Math.min(a0, a1), Math.max(a0, a1)); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
    const [x, y] = P(cx, cy, r, a1), tang = a1 + (a1 > a0 ? Math.PI / 2 : -Math.PI / 2);
    head(x, y, tang, 13, color);
  }

  // ---- A real gear: involute-like teeth, rim, web with lightening holes, hub, bore and keyway ----
  function gearPath(cx, cy, n, R, th) {
    const m = (2 * R) / n, ra = R + m, rf = R - 1.25 * m, s = TAU / n, mid = (R + rf) / 2;
    ctx.beginPath();
    for (let j = 0; j < n; j++) {
      const c = th + j * s;
      ctx.arc(cx, cy, rf, c - 0.5 * s, c - 0.29 * s);
      ctx.lineTo(...P(cx, cy, mid, c - 0.255 * s));
      ctx.lineTo(...P(cx, cy, R, c - 0.215 * s));
      ctx.lineTo(...P(cx, cy, R + 0.62 * m, c - 0.165 * s));
      ctx.arc(cx, cy, ra, c - 0.125 * s, c + 0.125 * s);
      ctx.lineTo(...P(cx, cy, R + 0.62 * m, c + 0.165 * s));
      ctx.lineTo(...P(cx, cy, R, c + 0.215 * s));
      ctx.lineTo(...P(cx, cy, mid, c + 0.255 * s));
      ctx.arc(cx, cy, rf, c + 0.29 * s, c + 0.5 * s);
    }
    ctx.closePath();
    return { m, ra, rf };
  }
  function drawGear(cx, cy, n, R, th, { f = 0, tint = null, web = true, small = false } = {}) {
    let geo;
    withShadow(small ? 8 : 26, small ? 3 : 10, small ? 5 : 16, () => { geo = gearPath(cx, cy, n, R, th); ctx.fillStyle = metal(cx, cy, { tint, f }); ctx.fill(); });
    gearPath(cx, cy, n, R, th);
    ctx.fillStyle = shade(cx - R, cy - R, cx + R, cy + R); ctx.fill();
    ctx.strokeStyle = f > 0.01 ? mixHex("#24272b", ACCENT, f) : "#22252a"; ctx.lineWidth = small ? 1 : 1.5 + 3 * f; ctx.stroke();
    const rim = geo.rf - Math.max(5, R * 0.1), hub = Math.max(R * 0.3, 9);
    if (web && R > 50) {
      // The recessed web between rim and hub, with round lightening holes that turn with the gear.
      const g = ctx.createRadialGradient(cx, cy, hub, cx, cy, rim);
      g.addColorStop(0, tint ? mixHex("#3a3f45", tint, 0.35) : "#3a3f45"); g.addColorStop(1, "#24272b");
      disc(cx, cy, rim, g, "rgba(0,0,0,0.6)", 2);
      ctx.beginPath(); ctx.arc(cx, cy, rim - 1.5, Math.PI * 0.9, Math.PI * 1.6); ctx.strokeStyle = "rgba(255,255,255,0.10)"; ctx.lineWidth = 2; ctx.stroke();
      const k = n >= 36 ? 6 : n >= 20 ? 5 : 4, rh = Math.min((rim - hub) * 0.25, (TAU * (rim + hub)) / 2 / k * 0.3);
      for (let i = 0; i < k; i++) {
        const [hx, hy] = P(cx, cy, (rim + hub) / 2, th + (i * TAU) / k + 0.3);
        disc(hx, hy, rh, "#070707", "rgba(0,0,0,0.9)", 2);
        ctx.beginPath(); ctx.arc(hx, hy, rh, Math.PI * 0.1, Math.PI * 0.8); ctx.strokeStyle = "rgba(255,255,255,0.13)"; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
    // Hub, bore and keyway.
    const hg = ctx.createRadialGradient(cx - hub * 0.35, cy - hub * 0.35, hub * 0.1, cx, cy, hub);
    hg.addColorStop(0, "#eef0f2"); hg.addColorStop(0.6, tint ? mixHex("#9ca1a7", tint, 0.3) : "#9ca1a7"); hg.addColorStop(1, "#4d5157");
    disc(cx, cy, hub, hg, "#1d1f22", 1.5);
    const bore = hub * 0.48;
    disc(cx, cy, bore, "#050505", "#000", 1);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(th); ctx.fillStyle = "#050505"; ctx.fillRect(bore * 0.6, -bore * 0.22, bore * 0.6, bore * 0.44); ctx.restore();
    if (!small && hub > 26) for (let i = 0; i < 4; i++) { const [bx, by] = P(cx, cy, (hub + bore) / 2 + 2, th + (i * TAU) / 4 + Math.PI / 4); bolt(bx, by, Math.max(3, hub * 0.09)); }
    return geo;
  }
  // A brushed, bolted plate: the inside of a gearbox casing, behind the gears.
  function plate(x, y, w, hh) {
    withShadow(30, 0, 14, () => { rr(x, y, w, hh, 22); ctx.fillStyle = vgrad(y, y + hh, ["#1c1e21", "#141517", "#0f1011"]); ctx.fill(); });
    rr(x, y, w, hh, 22); ctx.strokeStyle = "#2c2e31"; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); rr(x, y, w, hh, 22); ctx.clip();
    for (let i = 0; i < 70; i++) { const yy = y + rand(i) * hh; line(x, yy, x + w, yy, `rgba(255,255,255,${0.012 + rand(i + 9) * 0.02})`, 1); }
    ctx.restore();
    for (const [bx, by] of [[x + 26, y + 26], [x + w - 26, y + 26], [x + 26, y + hh - 26], [x + w - 26, y + hh - 26]]) bolt(bx, by, 9);
  }

  const K = {};

  // ---- gears ----
  K.gears = (p, t) => {
    const d = p.sc.data, G = d.gears, T = G.map((g) => g.teeth);
    const k = Math.min(1300 / (2 * T.reduce((a, b) => a + b, 0)), 205 / Math.max(...T));
    const r = T.map((n) => n * k);
    let x = 960 - r.reduce((a, b) => a + 2 * b, 0) / 2;
    const cx = r.map((ri) => { const c = x + ri; x += 2 * ri; return c; }), cy = 530;
    const phase = [0];
    for (let i = 0; i < G.length - 1; i++) {
      const s = TAU / T[i], u = ((-phase[i] / s) % 1 + 1) % 1, s2 = TAU / T[i + 1];
      phase.push(Math.PI - (u + 0.5) * s2);
    }
    const spin = TAU * 0.14, run = Math.max(0, t - p.tm.start);
    const maxR = Math.max(...r), left = cx[0] - r[0], right = cx.at(-1) + r.at(-1);
    layer(up(t, p.tm.start + 0.05, 0.6), () => plate(left - 70, cy - maxR - 70, right - left + 140, 2 * maxR + 140));
    G.forEach((g, i) => {
      const a = up(t, p.appear(g.id), 0.6), f = p.focus(g.id, t), col = PAL[i % PAL.length];
      const dir = i % 2 ? -1 : 1, th = phase[i] + dir * ((spin * T[0]) / T[i]) * run;
      layer(a, () => {
        ctx.save(); ctx.translate(cx[i], cy); ctx.scale(lerp(0.94, 1, a), lerp(0.94, 1, a)); ctx.translate(-cx[i], -cy);
        const geo = drawGear(cx[i], cy, T[i], r[i], th, { f, tint: i % 2 ? "#b08d57" : null });
        ctx.restore();
        const ra = geo.ra + 24;
        turnArrow(cx[i], cy, ra, -Math.PI / 2 - 0.5 * dir, -Math.PI / 2 + 0.5 * dir, hexA(col, 0.9), 3);
        const by = cy + maxR + 120;
        ctx.fillStyle = mixHex(col, ACCENT, f); ctx.fillRect(cx[i] - measure(g.label ?? "", 26) / 2 - 22, by - 22, 12, 12);
        if (g.label) text(g.label, cx[i] + 8, by - 4, { size: 26, color: mixHex(INK, ACCENT, f) });
        text(`${T[i]} teeth  ·  ${formatNumber(p.facts.rpm[i])} rpm`, cx[i], by + 32, { size: 24, weight: 400, color: MUTE });
      });
    });
    const all = Math.max(...G.map((g) => p.appear(g.id)));
    layer(up(t, all + 0.8, 0.6), () => {
      const ratio = p.facts.ratio;
      text(`Ratio ${T.at(-1)} : ${T[0]} = ${formatNumber(ratio)} : 1   ·   the last gear turns ${formatNumber(ratio >= 1 ? ratio : 1 / ratio)}× ${ratio >= 1 ? "slower, with more turning force" : "faster, with less turning force"}`,
        960, 200, { size: 28, weight: 400, color: MUTE });
    });
  };

  // ---- engine: a cut-away single-cylinder four-stroke ----
  const ENGINE_NAMES = { spark_plug: "Spark plug", intake_valve: "Intake valve", exhaust_valve: "Exhaust valve", piston: "Piston", connecting_rod: "Connecting rod", crankshaft: "Crankshaft", cylinder: "Cylinder" };
  const STROKE_NAMES = { intake: "Intake", compression: "Compression", power: "Power", exhaust: "Exhaust" };
  const STROKE_HOW = { intake: "Piston moves down; fuel and air are drawn in", compression: "Piston moves up and squeezes the mixture", power: "The spark ignites it; the gas pushes the piston down", exhaust: "Piston moves up and pushes the burnt gas out" };
  const STROKES = ["intake", "compression", "power", "exhaust"];
  K.engine = (p, t) => {
    const d = p.sc.data, parts = d.parts ?? [], strokes = d.strokes ?? [];
    const X = 760, CY = 800, CR = 70, CL = 260, BORE = 92, DECK = 395;
    // Crank angle φ over one cycle (0-720°). A sentence that focuses a stroke shows that stroke, looping.
    const li = p.tm.lines.findLastIndex((l) => l.start <= t), cue = p.sc.cues?.[li];
    let phi;
    if (cue && STROKES.includes(cue.focus)) {
      const k = STROKES.indexOf(cue.focus), since = t - p.tm.lines[li].start;
      phi = k * 180 + ((since / 2.6) % 1) * 180;
    } else phi = ((Math.max(0, t - p.tm.start) * 150) % 720);
    const stroke = STROKES[Math.floor(phi / 180) % 4], th = ((phi % 360) * Math.PI) / 180;
    const pinY = CY - (CR * Math.cos(th) + Math.sqrt(CL * CL - (CR * Math.sin(th)) ** 2));
    const crankX = X + CR * Math.sin(th), crankY = CY - CR * Math.cos(th), top = pinY - 50;
    const lift = (a, b) => (phi >= a && phi <= b ? Math.sin((Math.PI * (phi - a)) / (b - a)) : 0);
    const inLift = lift(0, 180), exLift = lift(540, 720);
    const fo = (id) => p.focus(id, t), shown = (id) => up(t, p.appear(id), 0.6);

    layer(up(t, p.tm.start + 0.05, 0.6), () => {
      // Crankcase, cut open.
      withShadow(30, 0, 14, () => { rr(X - 175, 690, 350, 240, 60); ctx.fillStyle = vgrad(690, 930, ["#3b3e43", "#26282c", "#1a1b1e"]); ctx.fill(); });
      rr(X - 175, 690, 350, 240, 60); ctx.fillStyle = shade(X - 175, 690, X + 175, 930, 0.12, 0.3); ctx.fill(); ctx.strokeStyle = "#141516"; ctx.lineWidth = 2; ctx.stroke();
      disc(X, CY, 128, vgrad(672, 928, ["#0b0b0c", "#060606"]), "#2b2d31", 3);
      for (const [bx, by] of [[X - 150, 722], [X + 150, 722], [X - 150, 900], [X + 150, 900]]) bolt(bx, by, 8);
      // Cylinder walls with cooling fins.
      for (let y = 405; y <= 680; y += 24) for (const s of [-1, 1]) {
        const fx0 = s < 0 ? X - 168 : X + 118;
        rr(fx0, y, 50, 10, 5); ctx.fillStyle = hgrad(fx0, fx0 + 50, s < 0 ? ["#5c6167", "#b4b9be"] : ["#b4b9be", "#5c6167"]); ctx.fill();
        line(fx0 + 4, y + 2, fx0 + 46, y + 2, "rgba(255,255,255,0.18)", 1.5);
      }
      for (const s of [-1, 1]) {
        const x0 = s < 0 ? X - BORE - 26 : X + BORE;
        ctx.fillStyle = hgrad(x0, x0 + 26, s < 0 ? ["#555a60", "#a7acb2", "#6c7177"] : ["#6c7177", "#a7acb2", "#555a60"]);
        ctx.fillRect(x0, DECK, 26, 300);
      }
      ctx.fillStyle = "#080808"; ctx.fillRect(X - BORE, DECK, 2 * BORE, 300); // the bore, seen in cut-away
      ctx.fillStyle = hgrad(X - BORE, X + BORE, ["rgba(255,255,255,0.05)", "rgba(255,255,255,0)", "rgba(255,255,255,0.04)"]); ctx.fillRect(X - BORE, DECK, 2 * BORE, 300);
    });

    // The gas in the chamber: fresh mixture, squeezed mixture, flame, burnt gas.
    const chamber = () => { ctx.beginPath(); ctx.moveTo(X - BORE, DECK); ctx.quadraticCurveTo(X, DECK - 34, X + BORE, DECK); ctx.lineTo(X + BORE, top); ctx.lineTo(X - BORE, top); ctx.closePath(); };
    layer(up(t, p.tm.start + 0.05, 0.6), () => {
      ctx.save(); chamber(); ctx.clip();
      const u = (phi % 180) / 180;
      let fill = null, dots = 0, dotCol = PAL[0];
      if (stroke === "intake") { fill = hexA("#E69F00", 0.1 + 0.1 * u); dots = Math.round(14 + 26 * u); }
      if (stroke === "compression") { fill = hexA("#E69F00", 0.2 + 0.25 * u); dots = 40; }
      if (stroke === "exhaust") { fill = hexA("#6b6560", 0.45 * (1 - u)); dots = Math.round(36 * (1 - u)); dotCol = "#8a837c"; }
      if (fill) { ctx.fillStyle = fill; ctx.fillRect(X - BORE, DECK - 40, 2 * BORE, top - DECK + 40); }
      for (let i = 0; i < dots; i++) {
        const jx = rand(i) , jy = rand(i + 50), wob = Math.sin(t * 3 + i) * 3;
        disc(X - BORE + 10 + jx * (2 * BORE - 20) + wob, DECK - 10 + jy * (top - DECK + 4), 3.2, hexA(dotCol, 0.85));
      }
      if (stroke === "power") {
        const k = (phi - 360) / 180, grow = clamp(k / 0.18), heat = 1 - clamp((k - 0.15) / 0.85);
        const reach = Math.hypot(BORE, top - DECK + 18), g = ctx.createRadialGradient(X, DECK - 18, 2, X, DECK - 18, 20 + reach * grow * 1.05);
        const burnt = "#3d342c";
        [[0, "#fff6d6"], [0.2, "#F0E442"], [0.45, "#E69F00"], [0.75, "#E8692A"], [0.97, "#8a2e12"]].forEach(([o, c]) => g.addColorStop(o, mixHex(burnt, c, heat)));
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g; ctx.fillRect(X - BORE, DECK - 40, 2 * BORE, top - DECK + 40);
        // A ragged flame front while it spreads.
        if (grow < 1) for (let k = 0; k < 26; k++) {
          const a = Math.PI * (k / 25), rad = (20 + reach * grow) * (0.92 + 0.12 * rand(k + Math.floor(phi)));
          disc(X + rad * Math.cos(a), DECK - 18 + rad * Math.sin(a), 9, hexA("#F0E442", 0.55 * heat));
        }
      }
      ctx.restore();
      // Pressure pushing the piston down in the power stroke.
      if (stroke === "power") {
        const push = 1 - clamp(((phi - 360) / 180 - 0.1) / 0.9);
        for (const dx of [-50, 0, 50]) h.arrow(X + dx, top - 46, X + dx, top - 8, hexA("#E8692A", 0.9 * push), 1, 4, 13);
      }
    });

    // Crank web with counterweight, connecting rod, piston.
    layer(up(t, p.tm.start + 0.05, 0.6), () => {
      const fc = fo("crankshaft"), fr = fo("connecting_rod"), fp = fo("piston");
      // The counterweight sits opposite the crankpin (the pin points at th - 90°).
      const cw = th + Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(X, CY); ctx.arc(X, CY, 98, cw - 1.25, cw + 1.25); ctx.closePath();
      ctx.fillStyle = metal(X, CY, { f: fc, dark: 0.15 }); ctx.fill();
      ctx.strokeStyle = mixHex("#1b1d20", ACCENT, fc); ctx.lineWidth = 2 + 3 * fc; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X, CY); ctx.lineTo(crankX, crankY); ctx.strokeStyle = metal(X, CY, { f: fc }); ctx.lineWidth = 46; ctx.lineCap = "round"; ctx.stroke(); ctx.lineCap = "butt";
      disc(X, CY, 30, metal(X, CY, { f: fc }), "#1b1d20", 2); disc(X, CY, 11, "#111");
      // Rod: tapered from the big end on the crankpin to the small end in the piston.
      const ang = Math.atan2(pinY - crankY, X - crankX), nx = -Math.sin(ang), ny = Math.cos(ang);
      ctx.beginPath(); ctx.moveTo(crankX + nx * 20, crankY + ny * 20); ctx.lineTo(X + nx * 11, pinY + ny * 11); ctx.lineTo(X - nx * 11, pinY - ny * 11); ctx.lineTo(crankX - nx * 20, crankY - ny * 20); ctx.closePath();
      ctx.fillStyle = metal((X + crankX) / 2, (pinY + crankY) / 2, { f: fr }); ctx.fill(); ctx.strokeStyle = mixHex("#1b1d20", ACCENT, fr); ctx.lineWidth = 1.5 + 3 * fr; ctx.stroke();
      disc(crankX, crankY, 33, metal(crankX, crankY, { f: fr }), mixHex("#1b1d20", ACCENT, fr), 2 + 3 * fr); disc(crankX, crankY, 16, metal(crankX, crankY, { dark: 0.3 }), "#1b1d20");
      // Piston with rings and pin.
      withShadow(10, 0, 6, () => { rr(X - 88, top, 176, 125, 6); ctx.fillStyle = hgrad(X - 88, X + 88, ["#7a7f86", "#d9dce0", "#a3a8ae", "#6a6f76"]); ctx.fill(); });
      rr(X - 88, top, 176, 125, 6); ctx.strokeStyle = mixHex("#1b1d20", ACCENT, fp); ctx.lineWidth = 1.5 + 3 * fp; ctx.stroke();
      if (fp > 0) { ctx.fillStyle = hexA(ACCENT, 0.1 * fp); ctx.fill(); }
      for (const dy of [12, 24, 36]) line(X - 88, top + dy, X + 88, top + dy, "#3a3d42", 3);
      disc(X, pinY, 17, metal(X, pinY), "#1b1d20", 2); disc(X, pinY, 7, "#222");
    });

    // Cylinder head: ports, valves, springs and the spark plug.
    layer(up(t, p.tm.start + 0.05, 0.6), () => {
      withShadow(24, 0, 10, () => {
        ctx.beginPath(); ctx.moveTo(X - 150, DECK); ctx.lineTo(X - 150, 300); ctx.quadraticCurveTo(X - 150, 262, X - 110, 262); ctx.lineTo(X + 110, 262); ctx.quadraticCurveTo(X + 150, 262, X + 150, 300); ctx.lineTo(X + 150, DECK); ctx.closePath();
        ctx.fillStyle = vgrad(262, DECK, ["#b5bac0", "#80858c", "#5a5f65"]); ctx.fill();
      });
      for (let y = 280; y < DECK - 8; y += 20) { line(X - 150, y, X - 128, y, "rgba(0,0,0,0.35)", 2); line(X + 128, y, X + 150, y, "rgba(0,0,0,0.35)", 2); }
      ctx.beginPath(); ctx.moveTo(X - BORE, DECK); ctx.quadraticCurveTo(X, DECK - 34, X + BORE, DECK); ctx.closePath(); ctx.fillStyle = "#080808"; ctx.fill();
            // Ports: intake on the left, exhaust on the right.
      const port = (pts, col) => {
        ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]);
        ctx.strokeStyle = "#3d4146"; ctx.lineWidth = 46; ctx.stroke(); ctx.strokeStyle = "#0a0a0a"; ctx.lineWidth = 34; ctx.stroke();
        if (col) { ctx.strokeStyle = col; ctx.lineWidth = 34; ctx.stroke(); }
      };
      port([[X - 230, 320], [X - 120, 320], [X - 60, 330], [X - 48, DECK - 22]], inLift > 0.05 ? hexA("#E69F00", 0.35 * inLift) : null);
      port([[X + 230, 320], [X + 120, 320], [X + 60, 330], [X + 48, DECK - 22]], exLift > 0.05 ? hexA("#6b6560", 0.6 * exLift) : null);
      // Flow arrows in the open port.
      if (inLift > 0.2) h.arrow(X - 215, 320, X - 150, 322, hexA("#E69F00", inLift), 1, 3, 11);
      if (exLift > 0.2) h.arrow(X + 150, 322, X + 215, 320, hexA("#9a928a", exLift), 1, 3, 11);
      const valve = (vx, open, id) => {
        const f = fo(id), y = DECK - 16 + open * 26;
        line(vx, y, vx, 278, metal(vx, 300, { f }), 8);
        ctx.beginPath();
        for (let k = 0; k <= 8; k++) { const yy = lerp(282, 330 + open * 10, k / 8); ctx.lineTo(vx + (k % 2 ? 13 : -13), yy); }
        ctx.strokeStyle = mixHex("#9da2a8", ACCENT, f); ctx.lineWidth = 3; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(vx - 30, y + 8); ctx.lineTo(vx + 30, y + 8); ctx.lineTo(vx + 8, y - 6); ctx.lineTo(vx - 8, y - 6); ctx.closePath();
        ctx.fillStyle = metal(vx, y, { f }); ctx.fill(); ctx.strokeStyle = mixHex("#1b1d20", ACCENT, f); ctx.lineWidth = 1.5 + 3 * f; ctx.stroke();
      };
      valve(X - 48, inLift, "intake_valve"); valve(X + 48, exLift, "exhaust_valve");
      // Spark plug, and its spark at the start of the power stroke.
      const fs = fo("spark_plug");
      ctx.fillStyle = vgrad(210, 250, ["#f2f2f2", "#c9c9c9"]); rr(X - 11, 212, 22, 40, 6); ctx.fill();
      ctx.fillStyle = metal(X, 262, { f: fs }); ctx.beginPath(); for (let k = 0; k < 6; k++) ctx.lineTo(...P(X, 266, 20, (k * TAU) / 6)); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = mixHex("#1b1d20", ACCENT, fs); ctx.lineWidth = 1.5 + 3 * fs; ctx.stroke();
      line(X, 285, X, DECK - 20, "#d9d9d9", 6); line(X, DECK - 20, X + 6, DECK - 16, "#d9d9d9", 3);
      const spark = phi >= 356 && phi < 384 ? 1 - Math.abs(phi - 370) / 14 : 0;
      if (spark > 0) for (let k = 0; k < 7; k++) {
        const a = (k * TAU) / 7 + phi, [sx, sy] = P(X + 3, DECK - 16, 10 + 16 * spark, a);
        line(X + 3, DECK - 16, sx, sy, hexA("#fff7c8", spark), 2.5);
      }
    });

    // Callouts on the left, in the order of the parts from top to bottom.
    const ANCHOR = { spark_plug: [X - 12, 232], intake_valve: [X - 48, 300], exhaust_valve: [X + 48, 300], piston: [X - 88, () => top + 60], connecting_rod: [() => (X + crankX) / 2, () => (pinY + crankY) / 2], crankshaft: [X - 98, CY], cylinder: [X - BORE - 26, 560] };
    const val = (v) => (typeof v === "function" ? v() : v);
    const placed = parts.map((q) => ({ q, x: val(ANCHOR[q.id][0]), y: val(ANCHOR[q.id][1]) })).sort((a, b) => a.y - b.y);
    let lastY = 150;
    for (const c of placed) {
      const ly = Math.max(c.y, lastY + 64); lastY = ly;
      const a = shown(c.q.id), f = fo(c.q.id), name = c.q.label ?? ENGINE_NAMES[c.q.id];
      layer(a, () => {
        line(470, ly, 500, ly, mixHex("#6a6a6a", ACCENT, f), 2);
        line(500, ly, lerp(500, c.x, a), lerp(ly, c.y, a), mixHex("#6a6a6a", ACCENT, f), 2);
        disc(c.x, c.y, 5, mixHex(INK, ACCENT, f));
        text(name, 456, ly + 9, { size: 28, align: "right", color: mixHex(INK, ACCENT, f) });
      });
    }

    // The four strokes, with the one happening now marked.
    const PX = 1140, PY = 300;
    layer(up(t, p.tm.start + 0.2, 0.6), () => {
      text("Four-stroke cycle", PX, PY, { size: 36, font: SERIF, weight: 400, align: "left" });
      text(`Crank ${Math.round(phi % 360)}°  ·  cycle ${Math.round(phi)}° of 720°`, PX, PY + 38, { size: 22, weight: 400, color: DIM, align: "left" });
    });
    STROKES.forEach((id, i) => {
      const own = strokes.find((s) => s.id === id), y = PY + 100 + i * 132, now = id === stroke, f = own ? fo(id) : 0;
      const a = own ? shown(id) : up(t, p.tm.start + 0.4 + i * 0.15, 0.6);
      layer(a, () => {
        rr(PX, y - 40, 600, 112, 10); ctx.fillStyle = now ? "#141414" : "#000"; ctx.fill();
        ctx.strokeStyle = now ? mixHex("#5a5a5a", ACCENT, f) : "#232323"; ctx.lineWidth = now ? 2 : 1.5; ctx.stroke();
        if (now) { ctx.fillStyle = mixHex(PAL[i % PAL.length], ACCENT, f); ctx.fillRect(PX, y - 40, 7, 112); }
        text(String(i + 1), PX + 34, y + 2, { size: 30, color: now ? INK : DIM });
        text(own?.label ?? STROKE_NAMES[id], PX + 70, y + 2, { size: 30, align: "left", color: now ? mixHex(INK, ACCENT, f) : MUTE });
        wrap(own?.note ?? STROKE_HOW[id], 500, 21).slice(0, 2).forEach((l, k) => text(l, PX + 70, y + 34 + k * 26, { size: 21, weight: 400, align: "left", color: now ? MUTE : DIM }));
        const arrowUp = id === "compression" || id === "exhaust";
        h.arrow(PX + 568, arrowUp ? y + 24 : y - 16, PX + 568, arrowUp ? y - 16 : y + 24, now ? INK : "#3a3a3a", 1, 3, 10);
      });
    });
  };

  // ---- motorcycle: side view with the drivetrain ----
  const BIKE_NAMES = { engine: "Engine", clutch: "Clutch", gearbox: "Gearbox", front_sprocket: "Front sprocket", chain: "Chain", rear_sprocket: "Rear sprocket", rear_wheel: "Rear wheel", front_wheel: "Front wheel", exhaust: "Exhaust", fuel_tank: "Fuel tank", frame: "Frame", front_fork: "Front fork", brake: "Disc brake" };
  K.motorcycle = (p, t) => {
    const d = p.sc.data, parts = d.parts ?? [], moving = d.moving !== false;
    const RA = [520, 725], FA = [1380, 725], GROUND = 925, PIV = [790, 640], FS = [800, 700], TYRE = 175;
    const run = Math.max(0, t - p.tm.start), w = moving ? 1.6 : 0, wheelA = w * run, dist = wheelA * (TYRE + 22);
    const fo = (id) => p.focus(id, t), shown = (id) => up(t, p.appear(id), 0.6);
    const has = (id) => parts.some((q) => q.id === id);

    const wheel = (cx, cy, f, front) => {
      // Brake disc (front) behind the spokes.
      if (front) {
        const fb = fo("brake");
        disc(cx, cy, 98, metal(cx, cy, { f: fb, dark: 0.05 }), mixHex("#2a2d31", ACCENT, fb), 2 + 3 * fb);
        for (let i = 0; i < 18; i++) { const [hx, hy] = P(cx, cy, 80, wheelA + (i * TAU) / 18); disc(hx, hy, 4, "#2a2d31"); }
        disc(cx, cy, 58, "#0b0b0b");
      }
      // Tyre with tread, rim, five split spokes, hub.
      ctx.beginPath(); ctx.arc(cx, cy, TYRE, 0, TAU); ctx.strokeStyle = "#141414"; ctx.lineWidth = 48; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, TYRE - 14, Math.PI * 1.05, Math.PI * 1.7); ctx.strokeStyle = "rgba(255,255,255,0.07)"; ctx.lineWidth = 6; ctx.stroke();
      for (let i = 0; i < 40; i++) {
        const a = wheelA + (i * TAU) / 40;
        ctx.beginPath(); ctx.arc(cx, cy, TYRE + 21, a, a + 0.07); ctx.strokeStyle = "#262626"; ctx.lineWidth = 7; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(cx, cy, TYRE - 26, 0, TAU); ctx.strokeStyle = metal(cx, cy, { f }); ctx.lineWidth = 12; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, TYRE - 34, 0, TAU); ctx.strokeStyle = "#1a1c1f"; ctx.lineWidth = 4; ctx.stroke();
      for (let i = 0; i < 5; i++) for (const off of [-0.12, 0.12]) {
        const a = wheelA + (i * TAU) / 5, [x0, y0] = P(cx, cy, 30, a + off * 1.8), [x1, y1] = P(cx, cy, TYRE - 34, a + off);
        line(x0, y0, x1, y1, "#1d1f22", 11); line(x0, y0, x1, y1, mixHex("#b9bec4", ACCENT, 0.4 * f), 7);
      }
      disc(cx, cy, 36, metal(cx, cy, { f }), "#1b1d20", 2); disc(cx, cy, 12, "#222", "#000");
      if (f > 0) { ctx.beginPath(); ctx.arc(cx, cy, TYRE + 26, 0, TAU); ctx.strokeStyle = hexA(ACCENT, f); ctx.lineWidth = 3; ctx.stroke(); }
    };

    layer(up(t, p.tm.start + 0.05, 0.7), () => {
      // Road that slides by while the bike rides.
      line(120, GROUND, 1800, GROUND, "#2a2a2a", 2);
      for (let i = -1; i < 12; i++) { const x = 120 + ((((i * 160 - dist) % 1760) + 1760) % 1760); if (x < 1760) line(x, GROUND + 22, x + 70, GROUND + 22, "#202020", 4); }
      ctx.beginPath(); ctx.ellipse(950, GROUND - 2, 620, 16, 0, 0, TAU); ctx.fillStyle = "rgba(255,255,255,0.035)"; ctx.fill();

      // Exhaust: header under the engine to a muffler behind the rear wheel.
      const fx = fo("exhaust");
      ctx.beginPath(); ctx.moveTo(1095, 560); ctx.bezierCurveTo(1150, 640, 1120, 800, 960, 812); ctx.bezierCurveTo(820, 820, 760, 700, 720, 650);
      ctx.strokeStyle = vgrad(560, 820, ["#d6d9dc", "#8b9096", "#55595f"]); ctx.lineWidth = 24; ctx.stroke();
      ctx.save(); ctx.translate(560, 610); ctx.rotate(-0.22);
      rr(-190, -28, 380, 56, 26); ctx.fillStyle = vgrad(-28, 28, ["#eceef0", "#a9aeb4", "#5d6268", "#3a3d42"]); ctx.fill();
      ctx.strokeStyle = mixHex("#1b1d20", ACCENT, fx); ctx.lineWidth = 2 + 3 * fx; ctx.stroke();
      disc(-190, 0, 16, "#111", "#555", 3); ctx.restore();

      wheel(RA[0], RA[1], fo("rear_wheel"), false);

      // Rear sprocket, chain and front sprocket.
      const RS = 70, FSR = 26, fch = fo("chain");
      const rsA = wheelA, fsA = wheelA * (RS / FSR);
      // The chain: the two outer tangent lines between the sprockets, and the arcs round them.
      const r1 = RS + 4, r2 = FSR + 4, beta = Math.atan2(FS[1] - RA[1], FS[0] - RA[0]), gam = Math.acos((r1 - r2) / Math.hypot(FS[0] - RA[0], FS[1] - RA[1]));
      const au = beta - gam, al = beta + gam;
      const chainPath = () => {
        ctx.beginPath();
        ctx.moveTo(...P(RA[0], RA[1], r1, au)); ctx.lineTo(...P(FS[0], FS[1], r2, au));
        ctx.arc(FS[0], FS[1], r2, au, al);
        ctx.lineTo(...P(RA[0], RA[1], r1, al));
        ctx.arc(RA[0], RA[1], r1, al, au + TAU);
      };
      drawGear(RA[0], RA[1], 42, RS, rsA, { f: fo("rear_sprocket"), tint: "#b08d57", web: true });
      chainPath(); ctx.strokeStyle = "#1c1d1f"; ctx.lineWidth = 12; ctx.stroke();
      chainPath(); ctx.setLineDash([9, 6]); ctx.lineDashOffset = -dist * (RS / (TYRE + 22)); ctx.strokeStyle = mixHex("#8d9298", ACCENT, fch); ctx.lineWidth = 6; ctx.stroke(); ctx.setLineDash([]);
      // Swingarm.
      ctx.beginPath(); ctx.moveTo(PIV[0], PIV[1] - 16); ctx.lineTo(RA[0], RA[1] - 13); ctx.lineTo(RA[0], RA[1] + 13); ctx.lineTo(PIV[0], PIV[1] + 18); ctx.closePath();
      ctx.fillStyle = vgrad(PIV[1] - 20, RA[1] + 15, ["#4a4e54", "#2a2d31", "#1a1c1f"]); ctx.fill(); ctx.strokeStyle = "#111"; ctx.lineWidth = 1.5; ctx.stroke();
      disc(RA[0], RA[1], 16, metal(RA[0], RA[1]), "#111"); disc(PIV[0], PIV[1], 15, metal(PIV[0], PIV[1]), "#111");

      // Engine: crankcase, inclined finned cylinder, head.
      const fe = fo("engine");
      withShadow(26, 0, 12, () => {
        ctx.beginPath(); ctx.moveTo(800, 610); ctx.lineTo(1060, 600); ctx.quadraticCurveTo(1125, 620, 1110, 700); ctx.quadraticCurveTo(1095, 790, 1000, 795); ctx.lineTo(850, 795); ctx.quadraticCurveTo(790, 790, 785, 730); ctx.closePath();
        ctx.fillStyle = vgrad(600, 795, ["#4b4f55", "#2e3135", "#1d1f22"]); ctx.fill();
      });
      ctx.strokeStyle = mixHex("#141516", ACCENT, fe); ctx.lineWidth = 2 + 3 * fe; ctx.stroke();
      ctx.save(); ctx.translate(1035, 520); ctx.rotate(0.3);
      for (let k = 0; k < 7; k++) { rr(-82, -78 + k * 22, 164, 11, 5); ctx.fillStyle = hgrad(-82, 82, ["#5f646a", "#c8ccd1", "#7c8187", "#4b4f55"]); ctx.fill(); }
      rr(-58, -82, 116, 162, 8); ctx.fillStyle = hgrad(-58, 58, ["#3e4247", "#8d9298", "#4a4e54"]); ctx.fill();
      rr(-88, -128, 176, 50, 14); ctx.fillStyle = hgrad(-88, 88, ["#6a6f76", "#d4d8dc", "#7d8288", "#555a60"]); ctx.fill();
      ctx.strokeStyle = mixHex("#1b1d20", ACCENT, fe); ctx.lineWidth = 2 + 3 * fe; ctx.stroke();
      ctx.restore();
      // Gearbox: a cut-away window in the case, with two gears turning inside.
      const fg = fo("gearbox"), gx = 888, gy = 700, gOpen = has("gearbox") ? shown("gearbox") : 0;
      disc(gx, gy, 56, "#090909", mixHex("#3a3d42", ACCENT, fg), 3 + 3 * fg);
      if (gOpen > 0) layer(gOpen, () => {
        ctx.save(); ctx.beginPath(); ctx.arc(gx, gy, 54, 0, TAU); ctx.clip();
        // Two meshed gears on one line: teeth of the first meet gaps of the second.
        const r1g = 20, r2g = (20 * 22) / 14, spin1 = wheelA * 4.2;
        drawGear(gx - 24, gy, 14, r1g, spin1, { small: true, web: false, f: fg });
        drawGear(gx - 24 + r1g + r2g, gy, 22, r2g, Math.PI - 0.5 * (TAU / 22) - spin1 * (14 / 22), { small: true, web: false, f: fg, tint: "#b08d57" });
        ctx.restore();
      }); else for (let i = 0; i < 6; i++) { const [bx, by] = P(gx, gy, 46, (i * TAU) / 6); bolt(bx, by, 5); }
      // Clutch cover.
      const fcl = fo("clutch");
      const cg = ctx.createRadialGradient(990, 680, 8, 1005, 700, 70); cg.addColorStop(0, "#f2f3f5"); cg.addColorStop(0.5, "#a7acb2"); cg.addColorStop(1, "#4d5157");
      disc(1005, 700, 66, cg, mixHex("#1b1d20", ACCENT, fcl), 2 + 3 * fcl);
      for (let i = 0; i < 8; i++) { const [bx, by] = P(1005, 700, 54, (i * TAU) / 8 + 0.2); bolt(bx, by, 4.5); }
      disc(1005, 700, 22, metal(1005, 700, { dark: 0.2 }), "#1b1d20");
      drawGear(FS[0], FS[1], 15, FSR, fsA, { small: true, web: false, f: fo("front_sprocket") });

      // Frame tubes, seat rail and seat, fuel tank.
      const ff = fo("frame"), tube = (pts, wd = 15) => {
        ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.strokeStyle = mixHex("#25272b", ACCENT, ff); ctx.lineWidth = wd + 2 * ff; ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.13)"; ctx.lineWidth = 3; ctx.stroke(); ctx.lineCap = "butt"; ctx.lineJoin = "miter";
      };
      tube([[1238, 405], [1130, 620], [1110, 640]]);
      tube([[1238, 410], [900, 470], [PIV[0], PIV[1] - 10]]);
      tube([[900, 470], [440, 470]], 11);
      // Rear shock absorber: body, gold spring, from the swingarm to the seat rail.
      { const sx0 = 640, sy0 = 668, sx1 = 610, sy1 = 478, ang = Math.atan2(sy1 - sy0, sx1 - sx0), len = Math.hypot(sx1 - sx0, sy1 - sy0);
        ctx.save(); ctx.translate(sx0, sy0); ctx.rotate(ang);
        rr(0, -9, len, 18, 8); ctx.fillStyle = vgrad(-9, 9, ["#d9dce0", "#7d8288", "#3a3d42"]); ctx.fill();
        ctx.beginPath(); for (let k = 0; k <= 14; k++) ctx.lineTo(30 + (k / 14) * (len - 60), k % 2 ? -17 : 17);
        ctx.strokeStyle = "#c9a227"; ctx.lineWidth = 5; ctx.stroke(); ctx.restore();
        disc(sx0, sy0, 9, metal(sx0, sy0), "#111"); disc(sx1, sy1, 9, metal(sx1, sy1), "#111"); }
      ctx.beginPath(); ctx.moveTo(560, 470); ctx.quadraticCurveTo(700, 420, 930, 440); ctx.lineTo(925, 478); ctx.lineTo(560, 486); ctx.closePath();
      ctx.fillStyle = vgrad(420, 486, ["#2b2b2b", "#151515", "#0c0c0c"]); ctx.fill();
      ctx.beginPath(); ctx.moveTo(440, 480); ctx.quadraticCurveTo(470, 440, 570, 455); ctx.lineTo(560, 490); ctx.lineTo(440, 495); ctx.closePath();
      ctx.fillStyle = vgrad(440, 495, ["#c04a24", "#7a2a12"]); ctx.fill();
      rr(428, 470, 18, 14, 3); ctx.fillStyle = "#c0281e"; ctx.fill();
      const ft = fo("fuel_tank");
      withShadow(20, 0, 10, () => {
        ctx.beginPath(); ctx.moveTo(915, 455); ctx.bezierCurveTo(930, 380, 1020, 345, 1120, 350); ctx.bezierCurveTo(1190, 352, 1232, 380, 1236, 420); ctx.bezierCurveTo(1180, 450, 1040, 462, 915, 455); ctx.closePath();
        ctx.fillStyle = vgrad(345, 462, ["#e0622f", "#b8401f", "#6e2210"]); ctx.fill();
      });
      ctx.strokeStyle = mixHex("#3a1206", ACCENT, ft); ctx.lineWidth = 2 + 3 * ft; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(1080, 372, 110, 12, -0.08, 0, TAU); ctx.fillStyle = "rgba(255,255,255,0.32)"; ctx.fill();
      disc(1120, 352, 13, metal(1120, 352), "#1b1d20");

      // Front fork, front wheel, fender, headlight, handlebar.
      const fk = fo("front_fork");
      for (const [dx, col] of [[-10, "#5c6167"], [8, null]]) {
        line(1236 + dx, 400, 1305 + dx, 560, "#151618", 20);
        line(1305 + dx, 560, FA[0] + dx * 0.3, FA[1], col ?? mixHex("#c9cdd2", ACCENT, fk), 24);
        if (!col) line(1309 + dx, 562, FA[0] + 4, FA[1], "rgba(255,255,255,0.35)", 4);
      }
      wheel(FA[0], FA[1], fo("front_wheel"), true);
      ctx.save(); ctx.translate(...P(FA[0], FA[1], 92, -2.2)); ctx.rotate(-2.2 + Math.PI / 2); rr(-26, -14, 52, 28, 7); ctx.fillStyle = vgrad(-14, 14, ["#e0bb45", "#9c7c18"]); ctx.fill(); ctx.restore(); // brake caliper
      ctx.beginPath(); ctx.arc(FA[0], FA[1], TYRE + 34, Math.PI * 1.12, Math.PI * 1.62); ctx.strokeStyle = "#7a2a12"; ctx.lineWidth = 14; ctx.stroke();
      line(1200, 335, 1262, 372, "#1b1b1b", 10); line(1186, 328, 1206, 338, "#333", 14);
      const lg = ctx.createRadialGradient(1318, 425, 4, 1312, 430, 40); lg.addColorStop(0, "#fffbe8"); lg.addColorStop(0.6, "#d9d3bd"); lg.addColorStop(1, "#5d5a52");
      disc(1312, 430, 38, lg, "#1b1b1b", 6);
    });

    // Power path: from the crank through the clutch and gearbox to the chain and the rear wheel.
    const drive = ["engine", "clutch", "gearbox", "front_sprocket", "chain", "rear_sprocket", "rear_wheel"].filter(has);
    if (drive.length >= 3 && moving) {
      const go = Math.max(...drive.map((id) => p.appear(id))) + 0.8;
      layer(up(t, go, 0.6), () => {
        const path = [[1035, 560], [1005, 700], [888, 700], [FS[0], FS[1] - 30], [RA[0], RA[1] - 74], [RA[0] - 150, RA[1] - 30]];
        const seg = path.slice(1).map((q, i) => Math.hypot(q[0] - path[i][0], q[1] - path[i][1])), total = seg.reduce((a, b) => a + b, 0);
        for (let k = 0; k < 9; k++) {
          let s = ((t - go) * 220 + (k * total) / 9) % total, i = 0;
          while (s > seg[i]) s -= seg[i++];
          const u = s / seg[i], x = lerp(path[i][0], path[i + 1][0], u), y = lerp(path[i][1], path[i + 1][1], u);
          disc(x, y, 7, hexA(ACCENT, 0.95), "#000", 2);
        }
      });
    }

    // Callouts above the bike, one per part named in the data.
    const ANCHOR = { engine: [1070, 462], clutch: [962, 668], gearbox: [872, 652], front_sprocket: [FS[0], FS[1] - 28], chain: [660, 668], rear_sprocket: [RA[0] + 20, RA[1] - 70],
      rear_wheel: [RA[0] - 120, RA[1] - 130], front_wheel: [FA[0] + 120, FA[1] - 130], exhaust: [520, 758], fuel_tank: [1080, 355], frame: [1180, 425], front_fork: [1300, 540], brake: [FA[0] - 50, 620] };
    const items = parts.map((q) => ({ q, ax: ANCHOR[q.id][0], ay: ANCHOR[q.id][1], name: q.label ?? BIKE_NAMES[q.id] })).sort((a, b) => a.ax - b.ax);
    items.forEach((c) => (c.w = Math.max(measure(c.name, 26), c.q.note ? measure(c.q.note, 19, 400) : 0) + 34));
    const fit = (list, y) => {
      // Each label as close above its part as it can be, pushed right past the one before, then back left if it runs off.
      let x = 150;
      for (const c of list) { c.x = Math.max(c.ax, x + c.w / 2); x = c.x + c.w / 2; c.y = y; }
      let limit = 1770;
      for (const c of [...list].reverse()) { c.x = Math.min(c.x, limit - c.w / 2); limit = c.x - c.w / 2; }
      return list[0] ? list[0].x - list[0].w / 2 >= 150 : true;
    };
    if (!fit(items, 255)) { fit(items.filter((_, i) => i % 2 === 0), 255); fit(items.filter((_, i) => i % 2 === 1), 200); }
    for (const c of items) {
      const a = shown(c.q.id), f = fo(c.q.id), col = mixHex("#7a7a7a", ACCENT, f);
      layer(a, () => {
        const ly = c.y + (c.q.note ? 34 : 12);
        line(c.x, ly, lerp(c.x, c.ax, a), lerp(ly, c.ay, a), col, 2);
        disc(c.ax, c.ay, 6, mixHex(INK, ACCENT, f), "#000", 2);
        text(c.name, c.x, c.y, { size: 26, color: mixHex(INK, ACCENT, f) });
        if (c.q.note) text(c.q.note, c.x, c.y + 26, { size: 19, weight: 400, color: MUTE });
      });
    }
    if (d.gear) layer(up(t, p.tm.start + 0.3, 0.6), () => {
      text("Gear", 1580, 330, { size: 22, color: DIM });
      ["N", 1, 2, 3, 4, 5, 6].forEach((g, i) => text(String(g), 1500 + i * 28, 368, { size: 26, color: g === d.gear ? ACCENT : "#444" }));
    });
  };

  return K;
}
