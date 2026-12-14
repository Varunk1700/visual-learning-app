// Real-looking scenes for biology, chemistry and waves: a turning DNA double helix (and its
// replication fork), molecules in a glass container (a gas, diffusion, a reaction), a wave on a
// rope or a spring, and a swinging pendulum. Like src/science.mjs, each is a pure function of
// time drawn with canvas paths and gradients; every number on screen comes from the code.
//
// Everything lives inside natureKinds(): src/live.mjs pastes this file into one script.

/** The drawing functions for "dna", "molecules", "wave" and "pendulum". `h` holds scenes.mjs's helpers. */
export function natureKinds(ctx, h) {
  const { INK, MUTE, DIM, ACCENT, PAL, SERIF, text, layer, up, lerp, clamp, hexA, mixHex, line, arrow, formatNumber } = h;
  const TAU = Math.PI * 2;
  const rand = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  // A shaded sphere lit from the top left.
  function ball(x, y, r, col, f = 0) {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, mixHex(col, "#ffffff", 0.55)); g.addColorStop(0.45, col); g.addColorStop(1, mixHex(col, "#000000", 0.65));
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
    if (f > 0.02) { ctx.strokeStyle = hexA(ACCENT, f); ctx.lineWidth = 2 + 2 * f; ctx.stroke(); }
  }
  // A label with a leader line to (x, y), shown when its id appears and lit when focused.
  function tag(p, t, id, name, note, x, y, lx, ly, align = "left") {
    const a = up(t, p.appear(id), 0.6), f = p.focus(id, t), col = mixHex("#7a7a7a", ACCENT, f);
    layer(a, () => {
      line(lx, ly, lerp(lx, x, a), lerp(ly, y, a), col, 2);
      ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fillStyle = mixHex(INK, ACCENT, f); ctx.fill();
      const dx = align === "left" ? 10 : align === "right" ? -10 : 0;
      text(name, lx + dx, ly - 8, { size: 27, align, color: mixHex(INK, ACCENT, f) });
      if (note) text(note, lx + dx, ly + 22, { size: 19, weight: 400, align, color: MUTE });
    });
  }
  const named = (p, NAMES) => Object.fromEntries((p.sc.data.parts ?? []).map((q) => [q.id, { name: q.label ?? NAMES[q.id], note: q.note }]));

  const K = {};

  // ---- dna: a double helix turning in 3D; "replication" opens it at a moving fork ----
  const BASE = { A: "#E69F00", T: "#009E73", G: "#CC79A7", C: "#e8d44d" };
  const DNA_NAMES = { backbone: "Sugar-phosphate backbone", base_pairs: "Base pairs", hydrogen_bonds: "Hydrogen bonds", adenine: "Adenine (A)", thymine: "Thymine (T)", guanine: "Guanine (G)", cytosine: "Cytosine (C)", helicase: "Helicase", polymerase: "DNA polymerase", leading_strand: "Leading strand", lagging_strand: "Lagging strand", nucleotides: "Free nucleotides", fork: "Replication fork", template: "Template strand" };
  K.dna = (p, t) => {
    const d = p.sc.data, rep = d.mode === "replication", run = Math.max(0, t - p.tm.start), N = named(p, DNA_NAMES), fo = (id) => p.focus(id, t);
    const X0 = 230, X1 = 1690, CY = 560, R = 120, pitch = 420, spin = run * 0.9;
    const seq = "ATGCGTACCGATTGCAAGCTTAGGCATCGATCCGTA";
    const pairOf = { A: "T", T: "A", G: "C", C: "G" };
    const fork = rep ? lerp(X1 - 260, 820, clamp(run / Math.max(8, p.tm.end - p.tm.start))) : X0 - 1;
    const rungs = Math.floor((X1 - X0) / 34);
    const strandY = (x, s) => { const a = ((x - X0) / pitch) * TAU + spin + (s ? Math.PI : 0); return [CY - R * Math.cos(a), Math.sin(a)]; };
    layer(up(t, p.tm.start + 0.05, 0.7), () => {
      // Behind first (depth < 0), then in front: rungs and backbone beads sorted by depth.
      const items = [];
      for (let i = 0; i <= rungs; i++) {
        const x = X0 + i * 34, b = seq[i % seq.length];
        if (rep && x < fork) continue;
        const [y0, z0] = strandY(x, 0), [y1] = strandY(x, 1);
        items.push({ z: z0 * 0.2, draw: () => {
          const mid = (y0 + y1) / 2, fb = fo("base_pairs") || fo("hydrogen_bonds");
          const w = 9 + 3 * Math.abs(z0), lit = 0.55 + 0.45 * (1 - Math.abs(z0));
          line(x, y0, x, mid - 3, mixHex(BASE[b], "#000000", 1 - lit), w);
          line(x, mid + 3, x, y1, mixHex(BASE[pairOf[b]], "#000000", 1 - lit), w);
          if (fb > 0) line(x, mid - 3, x, mid + 3, hexA(ACCENT, fb), 3);
        } });
        for (const s of [0, 1]) { const [y, z] = strandY(x, s); items.push({ z: z + 0.01, draw: () => ball(x, y, 8 + 3 * z, s ? "#e3d6bd" : "#efe6d2", fo("backbone") * (z > 0 ? 1 : 0)) }); }
      }
      // The two backbones as continuous ribbons, darker where they turn away.
      for (const s of [0, 1]) for (let x = X0; x < X1; x += 8) {
        if (rep && x < fork) continue;
        const [y0, z0] = strandY(x, s), [y1] = strandY(x + 8, s), col = s ? "#a8946e" : "#c2ae86";
        items.push({ z: z0, draw: () => { ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + 8.5, y1); ctx.strokeStyle = fo("backbone") > 0.05 && z0 > 0 ? mixHex(col, ACCENT, 0.6 * fo("backbone")) : mixHex(col, "#000000", 0.55 * (1 - (z0 + 1) / 2)); ctx.lineWidth = 16 + 8 * z0; ctx.lineCap = "round"; ctx.stroke(); ctx.lineCap = "butt"; } });
      }
      items.sort((a, b) => a.z - b.z).forEach((it) => it.draw());
      if (rep) {
        // Left of the fork: two template strands pulled apart, each paired with a new strand being built.
        const open = (x) => clamp((fork - x) / 260) ** 0.8;
        const topY = (x) => CY - R * 0.4 - 230 * open(x), botY = (x) => CY + R * 0.4 + 230 * open(x);
        for (let x = X0; x < fork; x += 17) {
          const i = Math.round((x - X0) / 34), b = seq[i % seq.length];
          ball(x, topY(x), 10, "#d8d0c0", fo("template") * 0.8); ball(x, botY(x), 10, "#c9c2b4", fo("template") * 0.8);
          if ((x - X0) % 34 === 0) {
            // Leading strand (top) is built right up to the fork; the lagging strand (bottom) in short pieces.
            const lead = x < fork - 70, lagPiece = Math.floor((fork - x) / 150), lag = (x < fork - 120) && ((fork - x) % 150) > 22;
            if (lead) { line(x, topY(x) + 10, x, topY(x) + 52, BASE[b], 9); ball(x, topY(x) + 62, 10, PAL[1], fo("leading_strand")); }
            if (lag) { line(x, botY(x) - 10, x, botY(x) - 52, BASE[pairOf[b]], 9); ball(x, botY(x) - 62, 10, PAL[0], fo("lagging_strand")); }
            void lagPiece;
          }
        }
        // Helicase: a ring clamped at the fork; polymerase: a rounded enzyme on each new strand.
        const fh = fo("helicase");
        ctx.beginPath(); ctx.ellipse(fork - 10, CY, 46, 70, 0, 0, TAU);
        const hg = ctx.createRadialGradient(fork - 25, CY - 25, 5, fork - 10, CY, 80); hg.addColorStop(0, "#9fd3b6"); hg.addColorStop(1, "#2f6b4c");
        ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = hexA(ACCENT, fh); ctx.lineWidth = 2 + 3 * fh; ctx.stroke();
        for (const [px, py] of [[fork - 110, CY - R * 0.4 - 230 * open(fork - 110) + 40], [fork - 260 - ((run * 40) % 150), CY + R * 0.4 + 230 * open(fork - 260) - 40]]) {
          const fp = fo("polymerase");
          ctx.beginPath(); ctx.ellipse(px, py, 58, 40, 0, 0, TAU);
          const pg = ctx.createRadialGradient(px - 20, py - 15, 4, px, py, 70); pg.addColorStop(0, "#f0c48a"); pg.addColorStop(1, "#8a5a24");
          ctx.fillStyle = pg; ctx.fill(); ctx.strokeStyle = hexA(ACCENT, fp); ctx.lineWidth = 2 + 3 * fp; ctx.stroke();
        }
        // Free nucleotides drifting in.
        for (let k = 0; k < 26; k++) {
          const x = X0 + 80 + rand(k) * (fork - X0 - 60), y = CY + (rand(k + 50) - 0.5) * 170 + 12 * Math.sin(run * 1.3 + k);
          ball(x, y, 7, BASE["ATGC"[k % 4]], fo("nucleotides"));
        }
      }
    });
    // Labels.
    const L = [];
    const say = (id, x, y, lx, ly, al) => N[id] && L.push([id, x, y, lx, ly, al]);
    const [by] = strandY(X1 - 300, 0);
    say("backbone", X1 - 300, by, X1 - 300, 230, "center");
    say("base_pairs", X1 - 470, CY, X1 - 470, 880, "center");
    say("hydrogen_bonds", X1 - 640, CY, X1 - 640, 930, "center");
    for (const [id, b, k] of [["adenine", "A", 0], ["thymine", "T", 1], ["guanine", "G", 2], ["cytosine", "C", 3]]) if (N[id]) { const i = [...seq].findIndex((c, j) => c === b && X0 + j * 34 > (rep ? fork + 40 : X0 + 200 + k * 160)); const x = X0 + i * 34; const [y0, z] = strandY(x, 0); void z; L.push([id, x, (y0 + CY) / 2, 360 + k * 380, 250, "center"]); }
    if (rep) {
      say("helicase", fork - 10, CY - 70, fork + 120, 250, "left"); say("fork", fork - 60, CY, fork + 160, 880, "left");
      say("polymerase", fork - 110, CY - 220, fork - 110, 200, "center"); say("leading_strand", X0 + 220, CY - 190, X0 + 180, 230, "center");
      say("lagging_strand", X0 + 260, CY + 190, X0 + 220, 900, "center"); say("nucleotides", X0 + 420, CY, X0 + 420, 960, "center"); say("template", X0 + 520, CY - 260, X0 + 600, 180, "center");
    }
    for (const [id, x, y, lx, ly, al] of L) tag(p, t, id, N[id].name, N[id].note, x, y, lx, ly, al);
  };

  // ---- molecules: particles in a glass container ----
  const MOL_NAMES = { particles: "Particles", container: "Container", collisions: "Collisions", pressure: "Pressure", temperature: "Temperature", reactants: "Reactants", products: "Products", speed: "Speed" };
  K.molecules = (p, t) => {
    const d = p.sc.data, mode = d.mode, F = p.facts, N = named(p, MOL_NAMES), run = Math.max(0, t - p.tm.start), fo = (id) => p.focus(id, t);
    const BX = 360, BY = 250, BW = 1000, BH = 600, r = 15, n = mode === "reaction" ? 28 : 46;
    const speed = 70 * Math.sqrt((d.temperature ?? 300) / 300);
    const tri = (v, lo, hi) => { const span = hi - lo, m = ((v - lo) % (2 * span) + 2 * span) % (2 * span); return lo + (m < span ? m : 2 * span - m); };
    const labels = d.labels ?? {};
    const cA = PAL[0], cB = PAL[1];
    layer(up(t, p.tm.start + 0.05, 0.6), () => {
      // Glass: a thick rounded wall with a highlight, a metal lid with a pressure gauge.
      ctx.beginPath(); ctx.roundRect(BX - 18, BY - 18, BW + 36, BH + 36, 26);
      ctx.fillStyle = "rgba(200,220,215,0.05)"; ctx.fill(); ctx.strokeStyle = mixHex("#8a9a98", ACCENT, fo("container")); ctx.lineWidth = 6; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(BX + 20, BY + 30); ctx.lineTo(BX + 20, BY + BH - 30); ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 8; ctx.stroke();
      const lid = ctx.createLinearGradient(0, BY - 60, 0, BY - 18); lid.addColorStop(0, "#c9ced3"); lid.addColorStop(1, "#5c6167");
      ctx.fillStyle = lid; ctx.fillRect(BX - 30, BY - 58, BW + 60, 40);
      if (mode === "gas") {
        const gx = BX + BW - 110, gy = BY - 110, fp = fo("pressure");
        ctx.beginPath(); ctx.arc(gx, gy, 56, 0, TAU); ctx.fillStyle = "#ecebe6"; ctx.fill(); ctx.strokeStyle = mixHex("#5d6268", ACCENT, fp); ctx.lineWidth = 6 + 2 * fp; ctx.stroke();
        line(gx, gy + 56, gx, BY - 58, "#8a8f95", 10);
        const a = lerp(-Math.PI * 0.85, -Math.PI * 0.15, clamp((d.temperature ?? 300) / 1200)) + 0.04 * Math.sin(run * 9);
        line(gx, gy, gx + 44 * Math.cos(a), gy + 44 * Math.sin(a), "#b3261e", 3);
        text("P", gx, gy + 34, { size: 22, color: "#222" });
      }
    });
    const mix = mode === "diffusion" ? clamp(run / 14) : 1;
    let made = 0;
    layer(up(t, p.appear("particles") || p.tm.start + 0.3, 0.6), () => {
      for (let i = 0; i < n; i++) {
        const ang = rand(i) * TAU, v = speed * (0.5 + rand(i + 99));
        const kind = mode === "gas" ? 0 : i % 2;
        let lo = BX + r, hi = BX + BW - r;
        if (mode === "diffusion") { const half = BX + BW / 2; if (kind === 0) hi = lerp(half - r, BX + BW - r, mix); else lo = lerp(half + r, BX + r, mix); }
        const x = tri(lo + rand(i + 7) * (hi - lo) + Math.cos(ang) * v * run, lo, hi), y = tri(BY + r + rand(i + 13) * (BH - 2 * r) + Math.sin(ang) * v * run, BY + r, BY + BH - r);
        if (mode === "reaction") {
          // Each A meets a B and they join; joined pairs move together, slower.
          const pair = Math.floor(i / 2), joinAt = 1.5 + pair * 0.9;
          if (run > joinAt) {
            if (kind === 1) continue;
            made++;
            const q = run - joinAt, flash = clamp(1 - q * 2);
            const px = tri(x, BX + 2 * r, BX + BW - 2 * r);
            ball(px - r * 0.8, y, r, cA, fo("products")); ball(px + r * 0.8, y, r, cB, fo("products"));
            if (flash > 0) { ctx.beginPath(); ctx.arc(px, y, 30 + 30 * (1 - flash), 0, TAU); ctx.strokeStyle = hexA(ACCENT, flash * (0.4 + fo("collisions"))); ctx.lineWidth = 2; ctx.stroke(); }
            continue;
          }
          ball(x, y, r, kind ? cB : cA, fo("reactants"));
          continue;
        }
        ball(x, y, r, kind ? cB : cA, fo("particles"));
        // A short trail shows the speed.
        if (mode === "gas" && i % 2 === 0) { const ex = x - Math.cos(ang) * 26, ey = y - Math.sin(ang) * 26; line(ex, ey, x - Math.cos(ang) * r, y - Math.sin(ang) * r, hexA(INK, 0.18 + 0.4 * fo("speed")), 3); }
      }
    });
    // Panel on the right: what the code worked out.
    layer(up(t, p.tm.start + 0.8, 0.6), () => {
      const X = 1440; let y = 330;
      const title = { gas: "A gas", diffusion: "Diffusion", reaction: "A reaction" }[mode];
      text(title, X, y, { size: 34, font: SERIF, weight: 400, align: "left" }); y += 50;
      if (mode === "gas") {
        text(`${labels.a ?? "Nitrogen (N₂)"} at ${formatNumber(F.T)} K`, X, y, { size: 22, weight: 400, color: MUTE, align: "left" }); y += 36;
        text(`Typical speed ≈ ${formatNumber(F.vrms)} m/s`, X, y, { size: 24, align: "left", color: mixHex(INK, ACCENT, fo("speed") || fo("temperature")) }); y += 34;
        text("v = √(3RT / M)", X, y, { size: 22, weight: 400, color: DIM, align: "left" });
      } else if (mode === "diffusion") {
        text(`${labels.a ?? "Particles A"} and ${labels.b ?? "particles B"}`, X, y, { size: 22, weight: 400, color: MUTE, align: "left" }); y += 36;
        text(`Mixed: ${Math.round(mix * 100)}%`, X, y, { size: 26, align: "left", color: INK });
      } else {
        text(`${labels.a ?? "A"} + ${labels.b ?? "B"} → ${labels.product ?? "AB"}`, X, y, { size: 26, align: "left", color: INK }); y += 40;
        text(`Formed so far: ${made} of ${n / 2}`, X, y, { size: 22, weight: 400, color: mixHex(MUTE, ACCENT, fo("products")), align: "left" });
      }
    });
    const tags = { particles: [BX + BW * 0.3, BY + BH * 0.4], container: [BX + BW, BY + BH * 0.7], pressure: [BX + BW - 110, BY - 166], temperature: [BX + BW * 0.5, BY + BH], collisions: [BX + BW * 0.5, BY + BH * 0.5], reactants: [BX + BW * 0.25, BY + BH * 0.6], products: [BX + BW * 0.7, BY + BH * 0.3], speed: [BX + BW * 0.6, BY + BH * 0.7] };
    let k = 0;
    for (const id of Object.keys(N)) { const at = tags[id]; if (!at) continue; tag(p, t, id, N[id].name, N[id].note, at[0], at[1], 120 + (k % 2) * 0, 330 + k * 120, "left"); k++; }
  };

  // ---- wave: a rope shaken at one end, or a long spring pushed and pulled ----
  const WAVE_NAMES = { crest: "Crest", trough: "Trough", wavelength: "Wavelength λ", amplitude: "Amplitude", compression: "Compression", rarefaction: "Rarefaction", source: "Source", direction: "Direction of travel", medium: "Medium" };
  K.wave = (p, t) => {
    const d = p.sc.data, F = p.facts, N = named(p, WAVE_NAMES), run = Math.max(0, t - p.tm.start), fo = (id) => p.focus(id, t);
    const X0 = 260, X1 = 1640, CY = 520, LAM = 380, A = 110, w = TAU * 0.55, k = TAU / LAM;
    const grow = (x) => clamp((run * 0.55 * LAM - (x - X0)) / 60); // the wave travels out from the source
    layer(up(t, p.tm.start + 0.05, 0.6), () => {
      // Source: an oscillator block on a rail.
      const sy = d.type === "longitudinal" ? CY : CY - A * Math.sin(-w * run);
      const sx = d.type === "longitudinal" ? X0 - 40 + 22 * Math.sin(w * run) : X0 - 40;
      const g = ctx.createLinearGradient(sx - 40, 0, sx + 40, 0); g.addColorStop(0, "#5d6268"); g.addColorStop(0.5, "#c9ced3"); g.addColorStop(1, "#5d6268");
      line(X0 - 40, CY - 200, X0 - 40, CY + 200, "#3a3d41", 10);
      ctx.fillStyle = g; ctx.fillRect(sx - 34, sy - 40, 68, 80); ctx.strokeStyle = mixHex("#1b1d20", ACCENT, fo("source")); ctx.lineWidth = 3; ctx.strokeRect(sx - 34, sy - 40, 68, 80);
      // Fixed end: a wall bracket.
      ctx.fillStyle = "#2a2c2f"; ctx.fillRect(X1 + 10, CY - 220, 40, 440);
      if (d.type === "longitudinal") {
        for (let i = 0; i < 70; i++) {
          const x0 = X0 + (i * (X1 - X0)) / 70, x = x0 + 26 * Math.sin(k * (x0 - X0) - w * run) * grow(x0);
          const dense = Math.cos(k * (x0 - X0) - w * run) * grow(x0);
          ctx.beginPath(); ctx.ellipse(x, CY, 9, 72, 0, 0, TAU);
          ctx.strokeStyle = mixHex("#8f959b", "#e6e9ec", 0.5 + 0.5 * dense); ctx.lineWidth = 4; ctx.stroke();
        }
      } else {
        const ys = (x) => CY - A * Math.sin(k * (x - X0) - w * run) * grow(x);
        for (const [col, wd] of [["#4a3a28", 16], ["#b08d57", 11], ["rgba(255,240,210,0.35)", 3]]) {
          ctx.beginPath(); for (let x = X0; x <= X1; x += 6) { const y = ys(x) - (wd === 3 ? 3 : 0); x === X0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
          ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.lineCap = "round"; ctx.stroke(); ctx.lineCap = "butt";
        }
        // A painted marker on the rope moves up and down only.
        const mx = X0 + LAM * 1.6; ball(mx, ys(mx), 12, PAL[0]);
      }
    });
    // Markers that travel with the wave.
    const phase = (w * run) / k, crestX = X0 + LAM * 1.25 + (phase % LAM), troughX = crestX + LAM / 2 > X1 - 40 ? crestX - LAM / 2 : crestX + LAM / 2;
    const ok = grow(Math.max(crestX, troughX)) > 0.9;
    if (ok && d.type !== "longitudinal") {
      if (N.crest) tag(p, t, "crest", N.crest.name, N.crest.note, crestX, CY - A, crestX, CY - A - 120, "center");
      if (N.trough) tag(p, t, "trough", N.trough.name, N.trough.note, troughX, CY + A, troughX, CY + A + 150, "center");
      if (N.amplitude) layer(up(t, p.appear("amplitude"), 0.6), () => { const c = mixHex(MUTE, ACCENT, fo("amplitude")); arrow(X0 + 60, CY, X0 + 60, CY - A, c, 1, 3, 12); line(X0 + 30, CY, X1, CY, "rgba(255,255,255,0.12)", 1, [8, 8]); text(N.amplitude.name, X0 + 76, CY - A / 2, { size: 24, align: "left", color: c }); });
    }
    if (ok && d.type === "longitudinal") {
      const cx = X0 + LAM + (phase % LAM);
      if (N.compression) tag(p, t, "compression", N.compression.name, N.compression.note, cx, CY - 74, cx, CY - 220, "center");
      if (N.rarefaction) tag(p, t, "rarefaction", N.rarefaction.name, N.rarefaction.note, cx + LAM / 2, CY + 74, cx + LAM / 2, CY + 220, "center");
    }
    if (N.wavelength && ok) layer(up(t, p.appear("wavelength"), 0.6), () => {
      const c = mixHex(MUTE, ACCENT, fo("wavelength")), y = CY + (d.type === "longitudinal" ? 120 : A + 40), a = crestX - LAM > X0 + 20 ? crestX - LAM : crestX;
      line(a, y, a + LAM, y, c, 2); line(a, y - 12, a, y + 12, c, 2); line(a + LAM, y - 12, a + LAM, y + 12, c, 2);
      text(N.wavelength.name, a + LAM / 2, y + 36, { size: 24, color: c });
    });
    if (N.direction) layer(up(t, p.appear("direction"), 0.6), () => { const c = mixHex(MUTE, ACCENT, fo("direction")); arrow(X0 + 400, 250, X0 + 700, 250, c, 1, 4, 16); text(N.direction.name, X0 + 720, 258, { size: 24, align: "left", color: c }); });
    layer(up(t, p.tm.start + 0.8, 0.6), () => {
      const y = 870;
      text(`f = ${formatNumber(d.frequency)} Hz    λ = ${formatNumber(d.wavelength)} m    v = f λ = ${formatNumber(F.speed)} m/s    T = 1/f = ${formatNumber(F.period)} s`, 960, y + 90, { size: 26, weight: 400, color: MUTE });
      text("Slowed down to watch", 960, y + 126, { size: 19, weight: 400, color: DIM });
    });
  };

  // ---- pendulum: a brass bob on a thread, swinging from a stand ----
  const PEN_NAMES = { pivot: "Pivot", string: "String", bob: "Bob", amplitude: "Amplitude", period: "Period", equilibrium: "Rest position", potential_energy: "Potential energy", kinetic_energy: "Kinetic energy" };
  K.pendulum = (p, t) => {
    const d = p.sc.data, F = p.facts, N = named(p, PEN_NAMES), run = Math.max(0, t - p.tm.start), fo = (id) => p.focus(id, t);
    const PX = 760, PY = 200, Lpx = 560, th0 = (d.amplitude * Math.PI) / 180, Ts = clamp(F.period, 1.4, 4.5);
    const th = th0 * Math.cos((TAU * run) / Ts), bx = PX + Lpx * Math.sin(th), by = PY + Lpx * Math.cos(th);
    layer(up(t, p.tm.start + 0.05, 0.6), () => {
      // Stand: a heavy base and a steel rod with a crossbar.
      const base = ctx.createLinearGradient(0, 900, 0, 950); base.addColorStop(0, "#5a5f65"); base.addColorStop(1, "#24272b");
      ctx.fillStyle = base; ctx.fillRect(PX - 420, 900, 360, 46);
      const rod = ctx.createLinearGradient(PX - 270, 0, PX - 250, 0); rod.addColorStop(0, "#6c7177"); rod.addColorStop(0.5, "#e1e4e8"); rod.addColorStop(1, "#5b6067");
      ctx.fillStyle = rod; ctx.fillRect(PX - 270, 170, 20, 732); ctx.fillRect(PX - 270, 170, 300, 18);
      // The swing's path and the rest line.
      ctx.beginPath(); ctx.arc(PX, PY, Lpx, Math.PI / 2 - th0, Math.PI / 2 + th0); ctx.strokeStyle = mixHex("#333333", ACCENT, fo("amplitude")); ctx.lineWidth = 2; ctx.setLineDash([6, 10]); ctx.stroke(); ctx.setLineDash([]);
      line(PX, PY, PX, PY + Lpx + 60, mixHex("#2e2e2e", ACCENT, fo("equilibrium")), 2, [6, 8]);
      line(PX, PY, bx, by, mixHex("#d8d3c8", ACCENT, fo("string")), 2.5);
      ctx.beginPath(); ctx.arc(PX, PY, 10, 0, TAU); ctx.fillStyle = mixHex("#9aa0a6", ACCENT, fo("pivot")); ctx.fill();
      const g = ctx.createRadialGradient(bx - 16, by - 18, 4, bx, by, 46); g.addColorStop(0, "#fff1c4"); g.addColorStop(0.4, "#d4a340"); g.addColorStop(1, "#6a4a12");
      ctx.beginPath(); ctx.arc(bx, by, 42, 0, TAU); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = hexA(ACCENT, fo("bob")); ctx.lineWidth = 4; ctx.stroke();
    });
    // Energy: two bars that trade, KE = most at the bottom, PE = most at the ends.
    const pe = (1 - Math.cos(th)) / (1 - Math.cos(th0) || 1), ke = 1 - pe;
    if (N.potential_energy || N.kinetic_energy) layer(up(t, Math.min(p.appear("potential_energy"), p.appear("kinetic_energy")), 0.6), () => {
      [["potential_energy", pe, PAL[0]], ["kinetic_energy", ke, PAL[1]]].forEach(([id, v, col], i) => {
        const x = 1260 + i * 130, f = fo(id);
        ctx.fillStyle = "rgba(255,255,255,0.06)"; ctx.fillRect(x, 520, 70, 300);
        ctx.fillStyle = mixHex(col, ACCENT, f); ctx.fillRect(x, 820 - 300 * v, 70, 300 * v);
        text(i ? "KE" : "PE", x + 35, 860, { size: 26, color: mixHex(INK, ACCENT, f) });
      });
    });
    layer(up(t, p.tm.start + 0.8, 0.6), () => {
      let y = 300; const X = 1260;
      text("The pendulum", X, y, { size: 34, font: SERIF, weight: 400, align: "left" }); y += 48;
      text(`Length ${formatNumber(d.length)} m, swing ${formatNumber(d.amplitude)}°`, X, y, { size: 22, weight: 400, color: MUTE, align: "left" }); y += 40;
      text(`T = 2π √(L / g) = ${formatNumber(F.period)} s`, X, y, { size: 26, align: "left", color: mixHex(INK, ACCENT, fo("period")) }); y += 34;
      if (Math.abs(Ts - F.period) > 0.05) text(Ts > F.period ? "Slowed down to watch" : "Sped up to watch", X, y, { size: 19, weight: 400, color: DIM, align: "left" });
    });
    const at = { pivot: [PX, PY, PX + 200, 150], string: [lerp(PX, bx, 0.5), lerp(PY, by, 0.5), 300, 420], bob: [bx, by - 42, 300, 640], amplitude: [PX + Lpx * Math.sin(th0), PY + Lpx * Math.cos(th0), 1000, 940], equilibrium: [PX, PY + Lpx + 40, PX - 40, 990], period: [PX, PY + Lpx, 300, 860] };
    for (const id of Object.keys(N)) if (at[id]) tag(p, t, id, N[id].name, N[id].note, at[id][0], at[id][1], at[id][2], at[id][3], at[id][2] < at[id][0] ? "right" : "left");
  };

  return K;
}
