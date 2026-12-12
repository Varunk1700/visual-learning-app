// Real-looking science scenes for "scenes" lessons: an electric circuit, an electric
// motor or generator, a beating heart and planets in orbit. Like src/machines.mjs,
// each is a pure function of time drawn with canvas paths and gradients, and the
// numbers on screen (current, power, periods) come from the code, never the model.
//
// Everything lives inside scienceKinds(): src/live.mjs pastes this file and
// scenes.mjs into one script, so top-level names would clash.

/** The drawing functions for the "circuit", "motor", "heart" and "orbit" kinds. `h` holds scenes.mjs's helpers. */
export function scienceKinds(ctx, h) {
  const { INK, MUTE, DIM, ACCENT, PAL, SERIF, text, layer, up, lerp, clamp, hexA, mixHex, line, head, arrow, wrap, measure, rr, formatNumber } = h;
  const TAU = Math.PI * 2;
  const rand = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const vgrad = (y0, y1, stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
  const hgrad = (x0, x1, stops) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
  const disc = (x, y, r, fill, stroke, w = 1.5) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke(); } };
  const edge = (f, base = "#1b1d20") => mixHex(base, ACCENT, f);
  const mixA = (h1, h2, u, a) => mixHex(h1, h2, u).replace("rgb(", "rgba(").replace(")", `,${a})`);
  // A position along a polyline, for charges and blood moving along a path.
  function along(pts, s) {
    const seg = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])), total = seg.reduce((a, b) => a + b, 0);
    let d = (((s % 1) + 1) % 1) * total, i = 0;
    while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
    const u = seg[i] ? d / seg[i] : 0;
    return [lerp(pts[i][0], pts[i + 1][0], u), lerp(pts[i][1], pts[i + 1][1], u), total];
  }
  const pathLength = (pts) => pts.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]), 0);
  // Labels on the left with leader lines to their parts, spaced so they never overlap.
  function callouts(list, p, t, x = 456, right = false, startY = 170) {
    let lastY = startY - 62;
    const s = right ? -1 : 1;
    for (const c of [...list].sort((a, b) => a.y - b.y)) {
      const ly = Math.max(c.y, lastY + 62); lastY = ly;
      const a = up(t, p.appear(c.id), 0.6), f = p.focus(c.id, t), col = mixHex("#6a6a6a", ACCENT, f);
      layer(a, () => {
        line(x + s * 14, ly, x + s * 44, ly, col, 2);
        line(x + s * 44, ly, lerp(x + s * 44, c.x, a), lerp(ly, c.y, a), col, 2);
        disc(c.x, c.y, 5, mixHex(INK, ACCENT, f), "#000", 2);
        text(c.name, x, ly + 9, { size: 27, align: right ? "left" : "right", color: mixHex(INK, ACCENT, f) });
        if (c.note) text(c.note, x, ly + 36, { size: 19, weight: 400, align: right ? "left" : "right", color: MUTE });
      });
    }
  }
  // A panel of steps on the right (strokes, phases); the one happening now is marked.
  function stepsPanel(p, t, title, sub, steps, now, x = 1180, y = 300, w = 560) {
    layer(up(t, p.tm.start + 0.2, 0.6), () => {
      text(title, x, y, { size: 34, font: SERIF, weight: 400, align: "left" });
      if (sub) text(sub, x, y + 36, { size: 21, weight: 400, color: DIM, align: "left" });
    });
    steps.forEach((s, i) => {
      const yy = y + 92 + i * 118, isNow = s.id === now, f = s.own ? p.focus(s.id, t) : 0;
      layer(s.own ? up(t, p.appear(s.id), 0.6) : up(t, p.tm.start + 0.4 + i * 0.15, 0.6), () => {
        rr(x, yy - 38, w, 100, 10); ctx.fillStyle = isNow ? "#141414" : "#000"; ctx.fill();
        ctx.strokeStyle = isNow ? mixHex("#5a5a5a", ACCENT, f) : "#232323"; ctx.lineWidth = isNow ? 2 : 1.5; ctx.stroke();
        if (isNow) { ctx.fillStyle = mixHex(PAL[i % PAL.length], ACCENT, f); ctx.fillRect(x, yy - 38, 7, 100); }
        text(String(i + 1), x + 32, yy + 2, { size: 28, color: isNow ? INK : DIM });
        text(s.label, x + 64, yy + 2, { size: 28, align: "left", color: isNow ? mixHex(INK, ACCENT, f) : MUTE });
        wrap(s.note, w - 90, 20).slice(0, 2).forEach((l, k) => text(l, x + 64, yy + 32 + k * 24, { size: 20, weight: 400, align: "left", color: isNow ? MUTE : DIM }));
      });
    });
  }
  // When the sentence now being said focuses one of `ids`, that id; otherwise null.
  function focusedOf(p, t, ids) {
    const li = p.tm.lines.findLastIndex((l) => l.start <= t), cue = p.sc.cues?.[li];
    return cue && ids.includes(cue.focus) ? { id: cue.focus, since: t - p.tm.lines[li].start } : null;
  }
  // A dial meter (ammeter, voltmeter, galvanometer): white face, scale, needle.
  function meter(x, y, r, letter, value, full, f, signed = false) {
    disc(x, y, r + 6, vgrad(y - r, y + r, ["#5d6268", "#2a2d31"]), edge(f), 2 + 3 * f);
    disc(x, y, r, "#ecebe6", "#1b1d20", 1.5);
    const a0 = signed ? -Math.PI * 0.8 : -Math.PI * 0.85, a1 = signed ? -Math.PI * 0.2 : -Math.PI * 0.15;
    for (let k = 0; k <= 10; k++) { const a = lerp(a0, a1, k / 10), r0 = r * (k % 5 ? 0.74 : 0.66); line(x + r0 * Math.cos(a), y + 6 + r0 * Math.sin(a), x + r * 0.82 * Math.cos(a), y + 6 + r * 0.82 * Math.sin(a), "#333", k % 5 ? 1.5 : 2.5); }
    const u = signed ? 0.5 + 0.5 * clamp(value / full, -1, 1) : clamp(value / full), a = lerp(a0, a1, u);
    line(x, y + 6, x + r * 0.8 * Math.cos(a), y + 6 + r * 0.8 * Math.sin(a), "#b3261e", 3);
    disc(x, y + 6, 5, "#222");
    text(letter, x, y + r * 0.55, { size: r * 0.42, color: "#222" });
  }

  const K = {};

  // ---- circuit: battery, switch, bulbs or resistors in series or parallel, meters ----
  const BANDS = ["#111111", "#7a4a1e", "#c62828", "#e8692a", "#f0c419", "#2e8b3a", "#3b5bdb", "#7b3fa0", "#8a8a8a", "#f2f2f2"];
  function bandsOf(ohms) {
    const exp = Math.max(-2, Math.floor(Math.log10(ohms)) - 1), sig = Math.min(99, Math.max(10, Math.round(ohms / 10 ** exp)));
    const [d1, d2] = String(sig).split("").map(Number);
    return [BANDS[d1], BANDS[d2], exp === -1 ? "#c9a227" : exp === -2 ? "#bfc3c7" : BANDS[Math.min(9, exp)], "#c9a227"];
  }
  K.circuit = (p, t) => {
    const d = p.sc.data, loads = d.loads, par = d.arrangement === "parallel", F = p.facts;
    const L = 470, R = 1210, T = 330, B = 830, BX = L, BY = 580;
    const hasSwitch = d.switch === true, meters = d.meters ?? [];
    const closedAt = hasSwitch ? p.appear("switch") + 0.9 : p.tm.start + 1.2;
    const on = clamp((t - closedAt) / 0.25), run = Math.max(0, t - closedAt);
    const fo = (id) => p.focus(id, t);
    // Where each load sits: on the top wire (series), or on rungs between the rails (parallel).
    const xs = loads.map((_, i) => (par ? lerp(780, R, loads.length === 1 ? 1 : i / (loads.length - 1)) : lerp(L + 260, R - 160, loads.length === 1 ? 0.5 : i / (loads.length - 1))));
    const SW = [860, B], AM = [640, B];
    const copper = (pts, w = 9) => {
      ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.strokeStyle = "#4a2c14"; ctx.lineWidth = w + 4; ctx.stroke();
      ctx.strokeStyle = "#b8743a"; ctx.lineWidth = w; ctx.stroke();
      ctx.strokeStyle = "rgba(255,226,190,0.45)"; ctx.lineWidth = 2; ctx.stroke();
      ctx.lineJoin = "miter"; ctx.lineCap = "butt";
    };
    // The paths charge follows (conventional current, out of the + terminal at the top of the cell).
    const branch = (i) => (par
      ? [[BX, BY - 90], [L, T], [xs[i], T], [xs[i], B], [L, B], [BX, BY + 90]]
      : [[BX, BY - 90], [L, T], [R, T], [R, B], [L, B], [BX, BY + 90]]);
    layer(up(t, p.tm.start + 0.05, 0.6), () => {
      if (par) { copper([[L, BY - 90], [L, T], [R, T], [R, B], [L, B], [L, BY + 90]]); }
      else copper([[L, BY - 90], [L, T], [R, T], [R, B], [L, B], [L, BY + 90]]);
      if (par) loads.slice(0, -1).forEach((_, i) => copper([[xs[i], T], [xs[i], B]]));
      // Moving charges, faster when more current flows.
      if (on > 0) {
        const paths = [[branch(loads.length - 1), F.I], ...(par ? loads.slice(0, -1).map((_, i) => [[[xs[i], T], [xs[i], B]], F.loads[i].I]) : [])];
        paths.forEach(([pts, I]) => {
          const len = pathLength(pts), n = Math.floor(len / 46), speed = 60 + 260 * Math.min(1, I / Math.max(F.Imax, 1e-9));
          for (let k = 0; k < n; k++) {
            const [x, y] = along(pts, k / n + (run * speed) / len);
            if (Math.abs(x - BX) < 6 && Math.abs(y - BY) < 100) continue;
            disc(x, y, 4.5, hexA(ACCENT, 0.95 * on), "#000", 1);
          }
        });
      }
    });
    // The cell: a cylinder with a copper cap and a button on the + end.
    layer(up(t, p.appear("battery"), 0.6), () => {
      const f = fo("battery");
      rr(BX - 42, BY - 100, 84, 200, 14); ctx.fillStyle = hgrad(BX - 42, BX + 42, ["#1d1e20", "#4a4c50", "#2a2b2e", "#141516"]); ctx.fill();
      ctx.strokeStyle = edge(f, "#000000"); ctx.lineWidth = 2 + 3 * f; ctx.stroke();
      ctx.beginPath(); ctx.roundRect(BX - 42, BY - 100, 84, 52, [14, 14, 0, 0]); ctx.fillStyle = hgrad(BX - 42, BX + 42, ["#7a4a1e", "#e0a35c", "#9a6128", "#5a3410"]); ctx.fill();
      rr(BX - 14, BY - 112, 28, 14, 4); ctx.fillStyle = hgrad(BX - 14, BX + 14, ["#8a8f96", "#e4e7ea", "#7d8288"]); ctx.fill();
      text("+", BX + 70, BY - 70, { size: 34, color: INK }); text("−", BX + 70, BY + 92, { size: 34, color: INK });
      text(`${formatNumber(d.voltage)} V`, BX, BY + 22, { size: 26, color: "#e8e8e8" });
    });
    // Each load: a bulb (glass, filament, light that grows with power) or a resistor (colour bands).
    loads.forEach((ld, i) => {
      const x = xs[i], y = par ? (T + B) / 2 : T, f = fo(ld.id), Pw = F.loads[i].P * on, vertical = par;
      layer(up(t, p.appear(ld.id), 0.6), () => {
        ctx.save(); ctx.translate(x, y); if (vertical) ctx.rotate(-Math.PI / 2);
        if (ld.kind === "bulb") {
          ctx.fillStyle = "#000"; ctx.fillRect(-46, -14, 92, 28);
          const glow = 1 - Math.exp(-Pw / 1.5);
          if (glow > 0.01) { const g = ctx.createRadialGradient(0, -80, 4, 0, -80, 115); g.addColorStop(0, `rgba(255,214,120,${0.3 * glow})`); g.addColorStop(1, "rgba(255,180,80,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -80, 115, 0, TAU); ctx.fill(); }
          rr(-22, -30, 44, 34, 4); ctx.fillStyle = hgrad(-22, 22, ["#6d7177", "#d0d3d7", "#7d8288"]); ctx.fill(); // screw base
          for (let k = 0; k < 3; k++) line(-22, -24 + k * 9, 22, -20 + k * 9, "rgba(0,0,0,0.35)", 2);
          ctx.beginPath(); ctx.moveTo(-18, -30); ctx.bezierCurveTo(-60, -60, -52, -128, 0, -128); ctx.bezierCurveTo(52, -128, 60, -60, 18, -30); ctx.closePath();
          ctx.fillStyle = `rgba(255,236,190,${0.08 + 0.5 * glow})`; ctx.fill(); ctx.strokeStyle = edge(f, "#9a9a9a"); ctx.lineWidth = 2 + 3 * f; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-10, -32); ctx.lineTo(-12, -70); ctx.moveTo(10, -32); ctx.lineTo(12, -70); ctx.strokeStyle = "#8d8d8d"; ctx.lineWidth = 2; ctx.stroke();
          ctx.beginPath(); for (let k = 0; k <= 8; k++) ctx.lineTo(-12 + k * 3, -70 - (k % 2 ? 7 : 0)); ctx.strokeStyle = glow > 0.05 ? mixHex("#8d6a4a", "#fff3c4", glow) : "#7a6a5a"; ctx.lineWidth = 2.5; ctx.stroke();
          ctx.beginPath(); ctx.ellipse(-24, -92, 7, 20, 0.3, 0, TAU); ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fill();
        } else {
          ctx.fillStyle = "#000"; ctx.fillRect(-70, -14, 140, 28);
          line(-70, 0, -46, 0, "#9aa0a6", 4); line(46, 0, 70, 0, "#9aa0a6", 4);
          rr(-48, -17, 96, 34, 15); ctx.fillStyle = vgrad(-17, 17, ["#e7d3a8", "#c9ad78", "#9c8050"]); ctx.fill();
          ctx.strokeStyle = edge(f, "#5a4a30"); ctx.lineWidth = 1.5 + 3 * f; ctx.stroke();
          bandsOf(ld.ohms).forEach((c, k) => { ctx.fillStyle = c; ctx.fillRect(-30 + k * 16 + (k === 3 ? 10 : 0), -16, 7, 32); });
        }
        ctx.restore();
        const lx = par ? x + 20 : x, ly = par ? y + 96 : T + 62;
        text(ld.label ?? (ld.kind === "bulb" ? `Bulb ${i + 1}` : `R${i + 1}`), lx, ly, { size: 24, align: par ? "left" : "center", color: mixHex(INK, ACCENT, f) });
        text(`${formatNumber(ld.ohms)} Ω`, lx, ly + 28, { size: 21, weight: 400, align: par ? "left" : "center", color: MUTE });
      });
    });
    // Knife switch on the bottom wire: open until the switch is shown, then it swings shut.
    if (hasSwitch) layer(up(t, p.appear("switch"), 0.6), () => {
      const f = fo("switch"), ang = lerp(-0.7, 0, clamp((t - p.appear("switch") - 0.4) / 0.5));
      ctx.fillStyle = "#000"; ctx.fillRect(SW[0] - 70, B - 14, 140, 28);
      rr(SW[0] - 80, B + 10, 160, 22, 4); ctx.fillStyle = vgrad(B + 10, B + 32, ["#3a3a3a", "#1a1a1a"]); ctx.fill();
      disc(SW[0] - 56, B, 9, "#c9a227", "#5a4a10"); disc(SW[0] + 56, B, 9, "#c9a227", "#5a4a10");
      ctx.save(); ctx.translate(SW[0] - 56, B); ctx.rotate(ang); rr(0, -6, 118, 12, 5); ctx.fillStyle = hgrad(0, 118, ["#e0b860", "#a07a20"]); ctx.fill();
      ctx.strokeStyle = edge(f, "#4a3a10"); ctx.lineWidth = 1.5 + 3 * f; ctx.stroke(); rr(104, -16, 22, 32, 6); ctx.fillStyle = "#1a1a1a"; ctx.fill(); ctx.restore();
      text(on > 0.5 ? "closed" : "open", SW[0], B + 62, { size: 21, weight: 400, color: MUTE });
    });
    if (meters.includes("ammeter")) layer(up(t, p.appear("ammeter"), 0.6), () => {
      ctx.fillStyle = "#000"; ctx.fillRect(AM[0] - 50, B - 14, 100, 28);
      meter(AM[0], B, 46, "A", F.I * on, F.scaleA, fo("ammeter"));
      text(`${formatNumber(F.I * on)} A`, AM[0], B + 84, { size: 23, color: mixHex(INK, ACCENT, fo("ammeter")) });
    });
    if (meters.includes("voltmeter")) layer(up(t, p.appear("voltmeter"), 0.6), () => {
      const x0 = xs[0], V1 = F.loads[0].V * on;
      const [mx, my] = par ? [x0 - 150, (T + B) / 2] : [x0, T + 175];
      const [a, b] = par ? [[x0, T + 70], [x0, B - 70]] : [[x0 - 80, T], [x0 + 80, T]];
      ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(par ? mx : a[0], par ? a[1] : my, mx, my); ctx.moveTo(...b); ctx.quadraticCurveTo(par ? mx : b[0], par ? b[1] : my, mx, my);
      ctx.strokeStyle = "#7a2a2a"; ctx.lineWidth = 3; ctx.stroke();
      meter(mx, my, 44, "V", V1, F.scaleV, fo("voltmeter"));
      text(`${formatNumber(V1)} V`, mx + (par ? -70 : 74), my + 8, { size: 23, align: par ? "right" : "left", color: mixHex(INK, ACCENT, fo("voltmeter")) });
    });
    // The arithmetic, done by the code: total resistance, current, and each load's share.
    const showAt = Math.max(closedAt, ...loads.map((ld) => p.appear(ld.id))) + 0.6;
    layer(up(t, showAt, 0.6), () => {
      const X = 1350; let y = 300;
      text(par ? "Parallel" : "Series", X, y, { size: 34, font: SERIF, weight: 400, align: "left" }); y += 58;
      const rs = loads.map((l) => formatNumber(l.ohms)).join(par ? " + 1/" : " + ");
      text(par ? `1/R = 1/${rs}` : `R = ${rs}`, X, y, { size: 25, weight: 400, align: "left", color: MUTE }); y += 36;
      text(`R = ${formatNumber(F.R)} Ω`, X, y, { size: 27, align: "left" }); y += 50;
      text(`I = V / R = ${formatNumber(d.voltage)} / ${formatNumber(F.R)} = ${formatNumber(F.I)} A`, X, y, { size: 25, align: "left", color: INK }); y += 56;
      loads.forEach((ld, i) => {
        const s = F.loads[i];
        text(`${ld.label ?? (ld.kind === "bulb" ? `Bulb ${i + 1}` : `R${i + 1}`)}:  ${formatNumber(s.I)} A,  ${formatNumber(s.V)} V,  ${formatNumber(s.P)} W`, X, y, { size: 23, weight: 400, align: "left", color: mixHex(MUTE, ACCENT, fo(ld.id)) });
        y += 34;
      });
    });
  };

  // ---- motor / generator: a coil turning between magnets ----
  const MOTOR_NAMES = { magnet_n: "North pole", magnet_s: "South pole", field: "Magnetic field", coil: "Coil", commutator: "Split-ring commutator", slip_rings: "Slip rings", brushes: "Brushes", battery: "Battery", meter: "Meter", force: "Force on the wire", axle: "Axle" };
  K.motor = (p, t) => {
    const d = p.sc.data, gen = d.mode === "generator", parts = d.parts ?? [], fo = (id) => p.focus(id, t);
    const CX = 860, CY = 500, RAD = 120, LEN = 300, ZC = LEN / 2 + 250, run = Math.max(0, t - p.tm.start - 0.8);
    const th = (run * TAU * 0.22) % TAU; // turned slowly, so the eye can follow
    // Oblique view: x right, y up, z along the axle (toward the viewer).
    const P3 = (x, y, z) => [CX + x - 0.42 * z, CY - y + 0.3 * z];
    const flow = gen ? Math.cos(th) : Math.cos(th) >= 0 ? 1 : -1; // generator: the induced current follows sin(angle)
    layer(up(t, p.tm.start + 0.05, 0.6), () => {
      // Field lines from N to S, drifting slowly to show their direction.
      const ff = fo("field"), fa = up(t, p.appear("field"), 0.6);
      layer(parts.some((q) => q.id === "field") ? fa : 1, () => {
        for (let k = 0; k < 7; k++) {
          const y = CY - 150 + k * 50;
          ctx.setLineDash([16, 12]); ctx.lineDashOffset = -run * 40;
          ctx.beginPath(); ctx.moveTo(560, y); ctx.lineTo(1080, y); ctx.strokeStyle = mixA("#8a8a8a", ACCENT, ff, 0.6); ctx.lineWidth = 2; ctx.stroke();
          ctx.setLineDash([]); ctx.lineDashOffset = 0; head(850 + (k % 2) * 60, y, 0, 11, mixA("#9a9a9a", ACCENT, ff, 0.85));
        }
      });
      // Magnets: curved pole pieces, N red and S dark steel.
      const magnet = (side, f) => {
        const x0 = side < 0 ? 380 : 1080, w = 180, col = side < 0 ? ["#7a1414", "#d0402f", "#8e1d17"] : ["#2a2c30", "#7e848b", "#34373b"];
        ctx.beginPath();
        if (side < 0) { ctx.moveTo(x0, CY - 220); ctx.lineTo(x0 + w, CY - 220); ctx.lineTo(x0 + w, CY - 170); ctx.quadraticCurveTo(x0 + w - 70, CY, x0 + w, CY + 170); ctx.lineTo(x0 + w, CY + 220); ctx.lineTo(x0, CY + 220); }
        else { ctx.moveTo(x0 + w, CY - 220); ctx.lineTo(x0, CY - 220); ctx.lineTo(x0, CY - 170); ctx.quadraticCurveTo(x0 + 70, CY, x0, CY + 170); ctx.lineTo(x0, CY + 220); ctx.lineTo(x0 + w, CY + 220); }
        ctx.closePath(); ctx.fillStyle = hgrad(x0, x0 + w, col); ctx.fill(); ctx.strokeStyle = edge(f, "#000000"); ctx.lineWidth = 2 + 4 * f; ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(x0 + 10, CY - 212, w - 20, 10);
        text(side < 0 ? "N" : "S", x0 + w / 2 - side * 10, CY + 18, { size: 64, color: "rgba(255,255,255,0.9)", font: SERIF });
      };
      magnet(-1, fo("magnet_n")); magnet(1, fo("magnet_s"));
      for (const [id, x] of [["magnet_n", 470], ["magnet_s", 1170]]) { const q = parts.find((r) => r.id === id); if (q) layer(up(t, p.appear(id), 0.6), () => text(q.label ?? MOTOR_NAMES[id], x, CY - 240, { size: 27, color: mixHex(INK, ACCENT, fo(id)) })); }
    });
    // Axle, coil (three turns of copper), commutator or slip rings, brushes.
    layer(up(t, p.appear("coil") || p.tm.start, 0.6), () => {
      const fc = fo("coil"), fax = fo("axle");
      const [ax0, ay0] = P3(0, 0, -LEN / 2 - 40), [ax1, ay1] = P3(0, 0, ZC + 40);
      line(ax0, ay0, ax1, ay1, mixHex("#8d9298", ACCENT, fax), 12); line(ax0, ay0 - 3, ax1, ay1 - 3, "rgba(255,255,255,0.3)", 2);
      const sideA = [RAD * Math.cos(th), RAD * Math.sin(th)], sideB = [-sideA[0], -sideA[1]];
      const nearFirst = Math.sin(th) > 0; // draw the far side first
      const turns = [-6, 0, 6];
      const drawSide = (s, tag) => {
        turns.forEach((o) => {
          const pts = [P3(s[0], s[1] + o, -LEN / 2), P3(s[0], s[1] + o, LEN / 2)];
          line(pts[0][0], pts[0][1], pts[1][0], pts[1][1], "#4a2c14", 9); line(pts[0][0], pts[0][1], pts[1][0], pts[1][1], mixHex("#c47a3a", ACCENT, fc), 6);
        });
        // The force on this side: straight up or down, at right angles to the field and the wire.
        if (!gen && parts.some((q) => q.id === "force")) layer(up(t, p.appear("force"), 0.6), () => {
          const [mx, my] = P3(s[0], s[1], 0), dir = s[0] >= 0 ? -1 : 1, ff = fo("force");
          arrow(mx, my, mx, my + dir * 110, mixHex("#E8692A", ACCENT, ff), 1, 5, 16);
          text("F", mx + 20, my + dir * 90, { size: 28, color: mixHex("#E8692A", ACCENT, ff), align: "left" });
        });
      };
      const ends = (z) => { turns.forEach((o) => { const a = P3(sideA[0], sideA[1] + o, z), b = P3(sideB[0], sideB[1] + o, z); line(a[0], a[1], b[0], b[1], "#4a2c14", 9); line(a[0], a[1], b[0], b[1], mixHex("#c47a3a", ACCENT, fc), 6); }); };
      ends(-LEN / 2);
      if (nearFirst) { drawSide(sideB, "B"); drawSide(sideA, "A"); } else { drawSide(sideA, "A"); drawSide(sideB, "B"); }
      // Current along the coil (charges), only while current flows.
      const I = flow;
      if (Math.abs(I) > 0.05) {
        const loop = [P3(sideA[0], sideA[1], LEN / 2), P3(sideA[0], sideA[1], -LEN / 2), P3(sideB[0], sideB[1], -LEN / 2), P3(sideB[0], sideB[1], LEN / 2)];
        for (let k = 0; k < 10; k++) { const [x, y] = along(loop, k / 10 + Math.sign(I) * run * 0.35); disc(x, y, 4.5, hexA(ACCENT, Math.min(1, Math.abs(I) * 1.4)), "#000", 1); }
      }
      // Commutator (two half rings with gaps) or two whole slip rings, near the viewer.
      const zc = ZC, [cx, cy] = P3(0, 0, zc);
      const fr = fo(gen ? "slip_rings" : "commutator");
      if (gen) { for (const dz of [-22, 22]) { const [rx, ry] = P3(0, 0, zc + dz); ctx.beginPath(); ctx.arc(rx, ry, 34, 0, TAU); ctx.strokeStyle = "#3a2410"; ctx.lineWidth = 16; ctx.stroke(); ctx.strokeStyle = mixHex("#d08a48", ACCENT, fr); ctx.lineWidth = 11; ctx.stroke(); } }
      else for (const half of [0, Math.PI]) {
        ctx.beginPath(); ctx.arc(cx, cy, 34, th + half + 0.22, th + half + Math.PI - 0.22); ctx.strokeStyle = "#3a2410"; ctx.lineWidth = 18; ctx.stroke(); ctx.strokeStyle = mixHex("#d08a48", ACCENT, fr); ctx.lineWidth = 13; ctx.stroke();
      }
      ends(LEN / 2);
      // Leads from the coil to the rings.
      line(...P3(sideA[0], sideA[1], LEN / 2), cx, cy, "#b8743a", 4); line(...P3(sideB[0], sideB[1], LEN / 2), cx, cy, "#b8743a", 4);
      // Carbon brushes pressing on the rings from above and below.
      const fb = fo("brushes");
      for (const s of [-1, 1]) { rr(s < 0 ? cx - 84 : cx + 44, cy - 14, 40, 28, 4); ctx.fillStyle = vgrad(cy - 60, cy + 60, ["#3a3a3a", "#1c1c1c"]); ctx.fill(); ctx.strokeStyle = edge(fb, "#555555"); ctx.lineWidth = 1.5 + 3 * fb; ctx.stroke(); }
    });
    // External circuit: a battery for a motor, a meter for a generator.
    const [cx, cy] = P3(0, 0, ZC), BXY = [cx, 880];
    layer(up(t, p.appear(gen ? "meter" : "battery") || p.tm.start + 0.4, 0.6), () => {
      ctx.beginPath(); ctx.moveTo(cx - 84, cy); ctx.lineTo(cx - 110, cy); ctx.lineTo(cx - 110, BXY[1]); ctx.lineTo(BXY[0] - 60, BXY[1]);
      ctx.moveTo(cx + 84, cy); ctx.lineTo(cx + 110, cy); ctx.lineTo(cx + 110, BXY[1]); ctx.lineTo(BXY[0] + 60, BXY[1]);
      ctx.strokeStyle = "#b8743a"; ctx.lineWidth = 5; ctx.stroke();
      if (gen) meter(BXY[0], BXY[1] - 8, 50, "G", Math.cos(th), 1, fo("meter"), true);
      else { rr(BXY[0] - 60, BXY[1] - 26, 120, 52, 10); ctx.fillStyle = hgrad(BXY[0] - 60, BXY[0] + 60, ["#1d1e20", "#4a4c50", "#141516"]); ctx.fill(); ctx.strokeStyle = edge(fo("battery"), "#000"); ctx.lineWidth = 2 + 3 * fo("battery"); ctx.stroke(); ctx.fillStyle = "#b8743a"; ctx.fillRect(BXY[0] + 60, BXY[1] - 12, 10, 24); text("+   −", BXY[0], BXY[1] + 9, { size: 24, color: "#ddd" }); }
    });
    // Generator: the output, drawn as it is made (a sine wave for slip rings).
    if (gen) layer(up(t, p.tm.start + 1.2, 0.6), () => {
      const X0 = 1290, Y0 = 560, W = 470, A = 110;
      text("Output voltage", X0, Y0 - 150, { size: 26, align: "left" });
      line(X0, Y0, X0 + W, Y0, "#3a3a3a", 2); line(X0, Y0 - A - 20, X0, Y0 + A + 20, "#3a3a3a", 2);
      const shown = Math.min(run * TAU * 0.22, TAU * 2), k = W / (TAU * 2);
      ctx.beginPath(); for (let a = 0; a <= shown; a += 0.04) ctx.lineTo(X0 + a * k, Y0 - A * Math.cos(a)); ctx.strokeStyle = ACCENT; ctx.lineWidth = 3; ctx.stroke();
      text("one turn", X0 + W / 4, Y0 + A + 50, { size: 20, weight: 400, color: DIM });
      text("Alternating: it reverses every half turn", X0, Y0 + A + 90, { size: 22, weight: 400, color: MUTE, align: "left" });
    });
    else layer(up(t, p.tm.start + 1.2, 0.6), () => {
      text("Turning effect", 1290, 380, { size: 26, align: "left" });
      wrap("Current in a wire across a magnetic field feels a force (F = B I L). The two sides of the coil are pushed opposite ways, so it turns; the commutator reverses the current every half turn to keep it turning the same way.", 470, 22)
        .forEach((l, i) => text(l, 1290, 420 + i * 30, { size: 22, weight: 400, color: MUTE, align: "left" }));
      text("shown slowed down", 1290, 720, { size: 19, weight: 400, color: DIM, align: "left" });
    });
    const ANCHOR = { magnet_n: [470, CY - 200], magnet_s: [1170, CY - 200], field: [700, CY - 100], coil: P3(RAD * Math.cos(th), RAD * Math.sin(th), -40), commutator: [cx - 30, cy - 18], slip_rings: [cx - 30, cy - 18], brushes: [cx - 84, cy], battery: [BXY[0] - 60, BXY[1]], meter: [BXY[0] - 50, BXY[1]], force: P3(RAD * Math.cos(th), RAD * Math.sin(th), 0), axle: P3(0, 0, -LEN / 2 - 30) };
    callouts(parts.filter((q) => ANCHOR[q.id] && !q.id.startsWith("magnet")).map((q) => ({ id: q.id, name: q.label ?? MOTOR_NAMES[q.id], note: q.note, x: ANCHOR[q.id][0], y: ANCHOR[q.id][1] })), p, t, 300);
  };

  // ---- heart: four chambers, valves and blood flow through one beat ----
  const HEART_NAMES = { right_atrium: "Right atrium", right_ventricle: "Right ventricle", left_atrium: "Left atrium", left_ventricle: "Left ventricle", tricuspid_valve: "Tricuspid valve", mitral_valve: "Mitral valve", pulmonary_valve: "Pulmonary valve", aortic_valve: "Aortic valve", vena_cava: "Vena cava", aorta: "Aorta", pulmonary_artery: "Pulmonary artery", pulmonary_vein: "Pulmonary veins", septum: "Septum" };
  const PHASES = ["atrial_systole", "ventricular_systole", "diastole"];
  const PHASE_NAMES = { atrial_systole: "Atria contract", ventricular_systole: "Ventricles contract", diastole: "Heart relaxes and fills" };
  const PHASE_HOW = { atrial_systole: "The atria squeeze the last blood down into the ventricles", ventricular_systole: "The ventricles squeeze; AV valves shut (lub), blood leaves by the arteries", diastole: "Arterial valves shut (dub); all four chambers fill with blood" };
  const OXY = "#d62a2a", DEOXY = "#6e1f3a";
  K.heart = (p, t) => {
    const d = p.sc.data, parts = d.parts ?? [], phases = d.phases ?? [], fo = (id) => p.focus(id, t), has = (id) => parts.some((q) => q.id === id);
    const X = 760, Y = 600;
    // One beat lasts 2.4 s on screen (slowed), split 15% / 35% / 50% like the real cycle.
    const pick = focusedOf(p, t, PHASES);
    let u;
    if (pick) { const k = PHASES.indexOf(pick.id), span = [[0, 0.15], [0.15, 0.5], [0.5, 1]][k]; u = lerp(span[0], span[1], (pick.since / 2.2) % 1); }
    else u = ((Math.max(0, t - p.tm.start) / 2.4) % 1);
    const phase = u < 0.15 ? "atrial_systole" : u < 0.5 ? "ventricular_systole" : "diastole";
    const aSq = phase === "atrial_systole" ? Math.sin((Math.PI * u) / 0.15) : 0;
    const vSq = phase === "ventricular_systole" ? Math.sin((Math.PI * (u - 0.15)) / 0.35) : 0;
    const avOpen = phase === "ventricular_systole" ? 0 : 1, slOpen = phase === "ventricular_systole" ? clamp((u - 0.18) / 0.05) * clamp((0.5 - u) / 0.04) : 0;
    // Chamber shapes (cut-away, front view: the heart's right side is on the viewer's left).
    const ch = {
      ra: { cx: X - 150, cy: Y - 120, rx: 105 - 14 * aSq, ry: 95 - 12 * aSq },
      la: { cx: X + 150, cy: Y - 140, rx: 100 - 14 * aSq, ry: 85 - 12 * aSq },
    };
    const vs = 1 - 0.16 * vSq;
    layer(up(t, p.tm.start + 0.05, 0.6), () => {
      // Great vessels behind: vena cava, aorta arch, pulmonary artery.
      const tube = (pts, w, col, f) => { ctx.beginPath(); ctx.moveTo(...pts[0]); for (let i = 1; i < pts.length; i += 3) ctx.bezierCurveTo(...pts[i], ...pts[i + 1], ...pts[i + 2]); ctx.lineCap = "round"; ctx.strokeStyle = edge(f, "#2a0a0a"); ctx.lineWidth = w + 8; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); ctx.strokeStyle = "rgba(255,255,255,0.12)"; ctx.lineWidth = w * 0.25; ctx.stroke(); ctx.lineCap = "butt"; };
      tube([[X - 190, 230], [X - 190, 300], [X - 190, 360], [X - 175, Y - 170]], 58, mixHex(DEOXY, "#9a5a6a", 0.3), fo("vena_cava")); // superior vena cava
      tube([[X - 175, Y + 260], [X - 185, Y + 160], [X - 190, Y + 40], [X - 190, Y - 40]], 58, mixHex(DEOXY, "#9a5a6a", 0.3), fo("vena_cava")); // inferior vena cava
      tube([[X + 20, Y - 120], [X + 10, 250], [X + 260, 220], [X + 300, 330]], 66, "#c44a3a", fo("aorta")); // aortic arch
      tube([[X - 30, Y - 90], [X - 50, 300], [X - 330, 300], [X - 360, 360]], 54, mixHex(DEOXY, "#8a4a6a", 0.25), fo("pulmonary_artery")); // pulmonary artery to the lungs
      tube([[X + 420, Y - 210], [X + 360, Y - 200], [X + 300, Y - 170], [X + 230, Y - 150]], 40, "#b8423a", fo("pulmonary_vein")); // pulmonary veins from the lungs
      tube([[X + 420, Y - 110], [X + 360, Y - 115], [X + 300, Y - 120], [X + 240, Y - 125]], 40, "#b8423a", fo("pulmonary_vein"));
      // The muscle: a heart-shaped wall, apex down and to the left of the viewer's right.
      ctx.save(); ctx.translate(X, Y + 40); ctx.scale(1, lerp(1, 0.94, vSq)); ctx.translate(-X, -(Y + 40));
      ctx.beginPath();
      ctx.moveTo(X - 280, Y - 150); ctx.bezierCurveTo(X - 300, Y - 260, X - 60, Y - 270, X, Y - 200);
      ctx.bezierCurveTo(X + 80, Y - 270, X + 320, Y - 260, X + 290, Y - 120);
      ctx.bezierCurveTo(X + 270, Y + 40, X + 160, Y + 230, X + 40, Y + 330);
      ctx.bezierCurveTo(X - 60, Y + 260, X - 270, Y + 80, X - 280, Y - 150); ctx.closePath();
      const mg = ctx.createRadialGradient(X - 80, Y - 120, 30, X, Y, 420); mg.addColorStop(0, "#b8463a"); mg.addColorStop(0.55, "#8a2a24"); mg.addColorStop(1, "#4a1210");
      ctx.fillStyle = mg; ctx.fill(); ctx.strokeStyle = "#2a0806"; ctx.lineWidth = 3; ctx.stroke();
      // Muscle fibres, faint.
      ctx.save(); ctx.clip();
      for (let i = 0; i < 26; i++) { ctx.beginPath(); const y0 = Y - 240 + i * 22; ctx.moveTo(X - 300, y0); ctx.bezierCurveTo(X - 100, y0 + 60, X + 100, y0 - 20, X + 320, y0 + 50); ctx.strokeStyle = "rgba(0,0,0,0.12)"; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.restore();
      // Chambers, cut open, full of blood: deoxygenated on the right side, oxygenated on the left.
      const blob = (c, col, f) => { ctx.beginPath(); ctx.ellipse(c.cx, c.cy, c.rx, c.ry, 0, 0, TAU); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = edge(f, "#2a0806"); ctx.lineWidth = 2 + 4 * f; ctx.stroke(); };
      blob(ch.ra, DEOXY, fo("right_atrium")); blob(ch.la, OXY, fo("left_atrium"));
      const vent = (side, f) => {
        const s = side, cx = X + s * 120, top = Y - 20, thick = s > 0 ? 34 : 18; // the left ventricle's wall is thicker
        ctx.beginPath();
        ctx.moveTo(cx - 95 * vs, top); ctx.lineTo(cx + 95 * vs, top);
        ctx.bezierCurveTo(cx + (100 - thick) * vs, top + 140 * vs, cx + s * 20, top + 260 * vs, X + 30 - s * 4, top + 300 * vs);
        ctx.bezierCurveTo(cx - s * 30, top + 240 * vs, cx - (100 - thick) * vs, top + 120 * vs, cx - 95 * vs, top); ctx.closePath();
        ctx.fillStyle = s > 0 ? OXY : DEOXY; ctx.fill(); ctx.strokeStyle = edge(f, "#2a0806"); ctx.lineWidth = 2 + 4 * f; ctx.stroke();
      };
      vent(-1, fo("right_ventricle")); vent(1, fo("left_ventricle"));
      // Septum: the wall between the two sides.
      const fs = fo("septum"); ctx.beginPath(); ctx.moveTo(X, Y - 200); ctx.lineTo(X + 4, Y + 70); ctx.lineTo(X + 30, Y + 270 * vs);
      ctx.strokeStyle = mixHex("#5a1814", ACCENT, fs); ctx.lineWidth = 26; ctx.stroke();
      ctx.restore();
    });
    // Valves: two leaflets each. AV valves (tricuspid, mitral) open into the ventricles; arterial valves open outward.
    const valve = (x, y, w, open, dir, f, id) => layer(has(id) ? Math.max(0.55, up(t, p.appear(id), 0.6)) : 0.75, () => {
      const col = mixHex("#f2d6c4", ACCENT, f), a = lerp(0, 1.1, open);
      for (const s of [-1, 1]) { const bx = x + s * w, ang = s < 0 ? dir * a : Math.PI - dir * a; line(bx, y, bx + Math.cos(ang) * w, y + Math.sin(ang) * w, col, 6); }
    });
    layer(up(t, p.tm.start + 0.05, 0.6), () => {
      valve(X - 130, Y - 22, 46, avOpen, 1, fo("tricuspid_valve"), "tricuspid_valve");
      valve(X + 130, Y - 22, 42, avOpen, 1, fo("mitral_valve"), "mitral_valve");
      valve(X - 40, Y - 110, 22, slOpen, -1, fo("pulmonary_valve"), "pulmonary_valve");
      valve(X + 40, Y - 130, 24, slOpen, -1, fo("aortic_valve"), "aortic_valve");
    });
    // Blood: cells along the two routes, moving faster through whichever valves are open.
    const right = [[X - 190, 240], [X - 188, Y - 210], [X - 150, Y - 120], [X - 130, Y - 22], [X - 120, Y + 100], [X - 60, Y + 140], [X - 30, Y + 10], [X - 40, Y - 110], [X - 55, Y - 230], [X - 190, Y - 266], [X - 330, Y - 255]];
    const left = [[X + 420, Y - 210], [X + 230, Y - 150], [X + 150, Y - 120], [X + 130, Y - 22], [X + 120, Y + 100], [X + 60, Y + 140], [X + 40, Y + 10], [X + 40, Y - 130], [X + 40, Y - 270], [X + 141, Y - 322], [X + 250, Y - 350], [X + 300, Y - 270]];
    const advance = (Math.max(0, t - p.tm.start) * 0.08) + 0.06 * Math.floor(Math.max(0, t - p.tm.start) / 2.4) + (phase === "atrial_systole" ? 0.02 * aSq : 0) + 0.05 * vSq;
    layer(up(t, p.tm.start + 0.6, 0.6), () => {
      for (const [route, col] of [[right, "#9a3a5a"], [left, "#ff5a4a"]]) for (let k = 0; k < 22; k++) {
        const [x, y] = along(route, k / 22 + advance);
        ctx.beginPath(); ctx.ellipse(x, y, 7, 4.5, k, 0, TAU); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 1; ctx.stroke();
      }
    });
    if (vSq > 0.3) layer(vSq, () => text("lub", X - 330, Y + 240, { size: 30, color: MUTE, font: SERIF }));
    if (phase === "diastole" && u < 0.58) layer(1, () => text("dub", X - 330, Y + 240, { size: 30, color: MUTE, font: SERIF }));
    const ANCHOR = { right_atrium: [ch.ra.cx - 60, ch.ra.cy], left_atrium: [ch.la.cx + 40, ch.la.cy - 20], right_ventricle: [X - 150, Y + 80], left_ventricle: [X + 150, Y + 80], tricuspid_valve: [X - 176, Y - 22], mitral_valve: [X + 88, Y - 22], pulmonary_valve: [X - 62, Y - 110], aortic_valve: [X + 16, Y - 130], vena_cava: [X - 190, 280], aorta: [X + 160, 222], pulmonary_artery: [X - 250, 300], pulmonary_vein: [X + 380, Y - 205], septum: [X + 6, Y + 40] };
    const C = parts.filter((q) => ANCHOR[q.id] && q.id !== "aorta").map((q) => ({ id: q.id, name: q.label ?? HEART_NAMES[q.id], note: q.note, x: ANCHOR[q.id][0], y: ANCHOR[q.id][1] }));
    callouts(C.filter((c) => c.x < X), p, t, 330);
    callouts(C.filter((c) => c.x >= X), p, t, 1110, true, 640);
    const ao = parts.find((q) => q.id === "aorta");
    if (ao) layer(up(t, p.appear("aorta"), 0.6), () => { text(ao.label ?? HEART_NAMES.aorta, X + 150, 200, { size: 27, color: mixHex(INK, ACCENT, fo("aorta")) }); if (ao.note) text(ao.note, X + 150, 172, { size: 19, weight: 400, color: MUTE }); });
    stepsPanel(p, t, "One heartbeat", `${d.bpm ?? 72} beats a minute · shown slowed down`, PHASES.map((id) => { const own = phases.find((s) => s.id === id); return { id, own: Boolean(own), label: own?.label ?? PHASE_NAMES[id], note: own?.note ?? PHASE_HOW[id] }; }), phase, 1220);
  };

  // ---- orbit: bodies on Kepler ellipses around a star or planet ----
  const LOOK = { mercury: ["#9a9592", "#5a5552"], venus: ["#e8d3a0", "#a88a50"], earth: ["#4f9a82", "#1f4a40"], mars: ["#c8643a", "#6a2a14"], jupiter: ["#d8b48a", "#8a6a4a"], saturn: ["#e2cc8e", "#9a8350"], uranus: ["#9fd1c8", "#4a7a72"], neptune: ["#6f9a9a", "#2f4a4a"], moon: ["#c9c9c9", "#5a5a5a"], comet: ["#e8e8e8", "#7a7a7a"], halley: ["#e8e8e8", "#7a7a7a"] };
  const lookOf = (b, i) => LOOK[(b.label ?? b.id).toLowerCase().split(/\W/)[0]] ?? LOOK[b.kind] ?? [PAL[i % PAL.length], mixHex(PAL[i % PAL.length], "#000000", 0.6)];
  K.orbit = (p, t) => {
    const d = p.sc.data, bodies = d.bodies, F = p.facts, fo = (id) => p.focus(id, t);
    const CX = 860, CY = 590, run = Math.max(0, t - p.tm.start);
    const as = bodies.map((b) => b.a), spread = Math.max(...as) / Math.min(...as), compress = spread > 6;
    const scaleA = (a) => (compress ? Math.sqrt(a) : a);
    const s = Math.min(...bodies.map((b) => Math.min(560 / (scaleA(b.a) * (1 + (b.e ?? 0))), 330 / (scaleA(b.a) * Math.sqrt(1 - (b.e ?? 0) ** 2)))));
    // Faint stars, fixed.
    layer(up(t, p.tm.start + 0.05, 0.8), () => { for (let i = 0; i < 140; i++) disc(200 + rand(i) * 1600, 200 + rand(i + 300) * 760, rand(i + 600) < 0.85 ? 1 : 1.8, `rgba(255,255,255,${0.15 + 0.35 * rand(i + 900)})`); });
    // The central body: a star with a hot core and a darker rim, or a planet.
    const c = d.center ?? { id: "sun", label: "Sun", kind: "star" }, star = c.kind !== "planet";
    layer(up(t, p.appear(c.id) || p.tm.start, 0.6), () => {
      const R = star ? 46 : 40, f = fo(c.id);
      if (star) { const g = ctx.createRadialGradient(CX, CY, 6, CX, CY, R * 2.4); g.addColorStop(0, "rgba(255,200,90,0.35)"); g.addColorStop(1, "rgba(255,160,60,0)"); disc(CX, CY, R * 2.4, g); }
      const g2 = ctx.createRadialGradient(CX - R * 0.3, CY - R * 0.3, 2, CX, CY, R);
      if (star) { g2.addColorStop(0, "#fff8dc"); g2.addColorStop(0.5, "#ffd25a"); g2.addColorStop(1, "#e0761e"); } else { const [a, b] = lookOf(c, 0); g2.addColorStop(0, mixHex(a, "#ffffff", 0.3)); g2.addColorStop(0.6, a); g2.addColorStop(1, b); }
      disc(CX, CY, R, g2, f > 0 ? hexA(ACCENT, f) : null, 3);
      text(c.label ?? (star ? "Sun" : "Planet"), CX, CY + R + 34, { size: 24, color: mixHex(MUTE, ACCENT, f) });
    });
    bodies.forEach((b, i) => {
      const e = b.e ?? 0, A = scaleA(b.a) * s, Bm = A * Math.sqrt(1 - e * e), cxe = CX - A * e, f = fo(b.id), [c1, c2] = lookOf(b, i);
      const T = F.periods[i], Tscreen = 7 * (T / Math.min(...F.periods)) ** (compress ? 0.5 : 1);
      layer(up(t, p.appear(b.id), 0.6), () => {
        ctx.beginPath(); ctx.ellipse(cxe, CY, A, Bm, 0, 0, TAU); ctx.strokeStyle = mixHex("#3a3a3a", ACCENT, f); ctx.lineWidth = 1.5 + 2 * f; ctx.stroke();
        // Kepler's equation, solved by Newton's method: mean anomaly -> eccentric anomaly -> position.
        const M = (TAU * run) / Tscreen + i * 1.7; let E = M;
        for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
        const x = cxe + A * Math.cos(E), y = CY - Bm * Math.sin(E);
        // Equal areas in equal times: sectors swept in equal slices of the period.
        if (d.equalAreas && i === 0 && e >= 0.1) {
          for (let k = 0; k < 6; k++) {
            ctx.beginPath(); ctx.moveTo(CX, CY);
            for (let q = 0; q <= 20; q++) { const Mq = (TAU * (k * 2)) / 12 + ((TAU / 12) * q) / 20; let Eq = Mq; for (let n = 0; n < 8; n++) Eq -= (Eq - e * Math.sin(Eq) - Mq) / (1 - e * Math.cos(Eq)); ctx.lineTo(cxe + A * Math.cos(Eq), CY - Bm * Math.sin(Eq)); }
            ctx.closePath(); ctx.fillStyle = hexA(ACCENT, 0.12); ctx.fill(); ctx.strokeStyle = hexA(ACCENT, 0.35); ctx.lineWidth = 1; ctx.stroke();
          }
        }
        const r = clamp(10 + 4 * Math.log2(1 + (b.size ?? 1)), 9, 26);
        const toSun = Math.atan2(CY - y, CX - x), g = ctx.createRadialGradient(x + Math.cos(toSun) * r * 0.45, y + Math.sin(toSun) * r * 0.45, 1, x, y, r);
        g.addColorStop(0, mixHex(c1, "#ffffff", 0.25)); g.addColorStop(0.55, c1); g.addColorStop(1, c2);
        if ((b.label ?? b.id).toLowerCase().startsWith("saturn")) { ctx.beginPath(); ctx.ellipse(x, y, r * 2, r * 0.6, -0.35, 0, TAU); ctx.strokeStyle = "rgba(226,204,142,0.8)"; ctx.lineWidth = 3; ctx.stroke(); }
        disc(x, y, r, g, f > 0 ? hexA(ACCENT, f) : "#000", f > 0 ? 3 : 1);
        text(b.label ?? b.id, x, y - r - 12, { size: 22, color: mixHex(INK, ACCENT, f) });
      });
    });
    layer(up(t, Math.max(...bodies.map((b) => p.appear(b.id))) + 0.6, 0.6), () => {
      const X = 1440; let y = 300;
      text("Orbital periods", X, y, { size: 30, font: SERIF, weight: 400, align: "left" }); y += 46;
      text(F.unit === "AU" ? "T² = a³ / M   (Kepler's third law)" : "T = 2π √(a³ / GM)", X, y, { size: 22, weight: 400, color: MUTE, align: "left" }); y += 50;
      bodies.forEach((b, i) => { text(`${b.label ?? b.id}:  a = ${formatNumber(b.a)} ${F.unit},  T = ${F.periodText[i]}`, X, y, { size: 22, weight: 400, align: "left", color: mixHex(MUTE, ACCENT, fo(b.id)) }); y += 34; });
      y += 16;
      if (compress) text("Distances and periods squeezed to fit the screen", X, y, { size: 19, weight: 400, color: DIM, align: "left" });
      if (d.equalAreas) text("Shaded: equal areas swept in equal times", X, y + 28, { size: 19, weight: 400, color: DIM, align: "left" });
    });
  };

  return K;
}
