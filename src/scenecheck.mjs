// The storyboard format for lessons on any subject ("style": "scenes"), and its checker.
// A storyboard picks one scene kind per scene of the script and fills it with short
// labels and numbers. src/scenes.mjs draws the kinds; nothing the model writes is run
// as code. Where something can be computed (a formula's worked example, gear speeds,
// a net force), the code computes it, so the picture can't contradict itself.
//
// { "style": "scenes", "scenes": [ { "id": "hook", "kind": "title", "data": {...},
//     "cues": [ { "show": ["id", ...], "focus": "id" }, ... one per sentence ] } ] }
// An item listed in a cue's "show" appears when that sentence starts; items never
// listed are there from the start of the scene. "focus" highlights one item while
// its sentence is spoken.

export const ENGINE_PARTS = ["spark_plug", "intake_valve", "exhaust_valve", "piston", "connecting_rod", "crankshaft", "cylinder"];
export const BIKE_PARTS = ["engine", "clutch", "gearbox", "front_sprocket", "chain", "rear_sprocket", "rear_wheel", "front_wheel", "exhaust", "fuel_tank", "frame", "front_fork", "brake"];
const STROKE_IDS = ["intake", "compression", "power", "exhaust"];
export const MOTOR_PARTS = ["magnet_n", "magnet_s", "field", "coil", "commutator", "slip_rings", "brushes", "battery", "meter", "force", "axle"];
export const HEART_PARTS = ["right_atrium", "right_ventricle", "left_atrium", "left_ventricle", "tricuspid_valve", "mitral_valve", "pulmonary_valve", "aortic_valve", "vena_cava", "aorta", "pulmonary_artery", "pulmonary_vein", "septum"];
const HEART_PHASES = ["atrial_systole", "ventricular_systole", "diastole"];
export const DNA_PARTS = ["backbone", "base_pairs", "hydrogen_bonds", "adenine", "thymine", "guanine", "cytosine", "template", "helicase", "polymerase", "leading_strand", "lagging_strand", "nucleotides", "fork"];
const DNA_REPLICATION_ONLY = ["template", "helicase", "polymerase", "leading_strand", "lagging_strand", "nucleotides", "fork"];
export const MOLECULE_PARTS = { gas: ["particles", "container", "collisions", "pressure", "temperature", "speed"], diffusion: ["particles", "container", "collisions"], reaction: ["reactants", "products", "collisions", "container"] };
export const WAVE_PARTS = { transverse: ["crest", "trough", "wavelength", "amplitude", "source", "direction", "medium"], longitudinal: ["compression", "rarefaction", "wavelength", "source", "direction", "medium"] };
export const PENDULUM_PARTS = ["pivot", "string", "bob", "amplitude", "period", "equilibrium", "potential_energy", "kinetic_energy"];
// Kinds that draw the real thing moving, and kinds that are boxes and lines.
// The looks in src/scenes.mjs THEMES; a storyboard may name one, otherwise one is picked from the title.
export const THEME_NAMES = ["ink", "graphite", "chalk", "ember", "plum", "slate"];
export const REAL_KINDS = ["gears", "forces", "engine", "motorcycle", "circuit", "motor", "heart", "orbit", "dna", "molecules", "wave", "pendulum", "network", "timeline"];
export const BOX_KINDS = ["list", "parts", "flow", "cycle", "compare"];
const NOT_FOR = { motor: ["slip_rings", "meter"], generator: ["commutator", "battery", "force"] };
export const KINDS_GUIDE = `Scene kinds (pick the one whose picture best shows what that scene's narration explains; ids: lowercase letters, digits, _):
- title: a big question or statement on screen. data {"text": up to 110 chars, "sub": optional, up to 80}. Good for the hook.
- list: points that appear one by one. data {"items": [{"id","text" up to 70}] 2-6}. Good for the recap.
- parts: a labelled diagram of parts and how they connect. data {"center": optional {"id","label"}, "nodes": [{"id","label" up to 26,"note" optional up to 60}] 2-8,
  "links": [{"from","to","label" optional up to 24}] up to 10}. links join ids of nodes or the center.
- flow: steps in order, joined by arrows. data {"steps": [{"id","label" up to 26,"note" optional up to 60}] 2-6}.
- cycle: steps that repeat in a loop, with a marker going round. data {"center": optional label up to 26, "steps": [{"id","label","note" optional}] 3-6}.
- compare: two things side by side. data {"left": {"title" up to 26, "items": [{"id","text" up to 60}] 1-5}, "right": the same}.
- equation: a formula, each symbol explained, and optionally a worked example the code calculates (cue it with the id "example").
  data {"tokens": [{"id" optional,"text" up to 12,"meaning" optional up to 36}] 1-11, "example": optional {"values": [{"symbol","value" number,"unit" optional up to 10}],
  "expression": arithmetic using the symbols, numbers, + - * / ^ and brackets, e.g. "m * a", "result": {"symbol","unit" optional}}}.
  Write symbols as plain text or Unicode (×, ², →, τ, ω, η). Write a subscript with an underscore: "w_new", "N_out", "τ_in", "v_{max}"; the
  screen draws it small and low. Use the same spelling for an example symbol (e.g. "w_new"). No other code or markup.
  Give an id only to tokens that have a meaning. A chemical equation is tokens with no example.
- chart: a bar or line chart. data {"type": "bar" or "line", "title" optional up to 40, "unit" optional up to 12, "points": [{"id","label" up to 14,"value" number}] 2-8}.
- timeline: bars on a time axis, e.g. a schedule or a history. data {"unit" up to 10, "rows": [{"id","label" up to 14}] 1-4,
  "segments": [{"id","row","label" optional up to 12,"start" number,"end" number}] 1-16}. Segments in one row must not overlap.
- gears: meshed gears; the code turns them and calculates every speed from the tooth counts. data {"gears": [{"id","label" optional up to 20,"teeth" 8-60}] 2-4,
  "inputRpm" 1-20000}. The first gear drives the next, which drives the next.
- forces: an object with force arrows; the code adds them up and moves it if they don't balance. data {"object": {"label" up to 20,"mass" optional kg},
  "forces": [{"id","label" up to 20,"direction": "left" "right" "up" or "down","size" number in newtons}] 1-6}.
- network: layers of connected nodes with signals passing through. data {"layers": [{"id","label" up to 18,"size" 1-6}] 2-5}.
- engine: a realistic cut-away four-stroke engine that runs: piston, connecting rod and crank move, valves open, the spark fires. A cue that focuses
  a stroke id shows that stroke. data {"parts": [{"id": ${ENGINE_PARTS.join(", ")},"label" optional up to 22}] 0-7,
  "strokes": [{"id": intake, compression, power or exhaust,"note" optional up to 60}] 0-4}; at least one part or stroke.
- motorcycle: a realistic motorcycle seen from the side, wheels turning, chain moving, power flowing from the engine to the rear wheel.
  data {"parts": [{"id": ${BIKE_PARTS.join(", ")},"label" optional up to 22,"note" optional up to 50}] 1-8, "gear" optional 1-6}.
- circuit: a real circuit: a battery, copper wires, glowing bulbs or colour-banded resistors, an optional switch that closes, optional meters; charges
  flow faster with more current and bulbs glow with their power. The code calculates resistance, current, voltages and powers. Fixed ids to show
  or focus: "battery", "switch" (if used), "ammeter", "voltmeter". data {"voltage" 0.5-1000, "arrangement": "series" or "parallel",
  "loads": [{"id","kind": "bulb" or "resistor","label" optional up to 14,"ohms" 0.1-1000000}] 1-4, "switch" optional true, "meters" optional ["ammeter","voltmeter"]}.
  The voltmeter reads across the first load.
- motor: a real electric motor or generator: a copper coil turning between N and S magnets, field lines, brushes, a split-ring commutator (motor)
  or slip rings and an output wave (generator). data {"mode": "motor" or "generator", "parts": [{"id": ${MOTOR_PARTS.join(", ")},
  "label" optional up to 24,"note" optional up to 40}] 1-7}. A motor has no slip_rings or meter; a generator has no commutator, battery or force.
- heart: a real cut-away human heart beating: four chambers, valves opening and shutting, red and dark blood moving, lub-dub. data {"parts": [{"id":
  ${HEART_PARTS.join(", ")},"label" optional up to 24,"note" optional up to 40}] 0-7, "phases": [{"id": atrial_systole, ventricular_systole or diastole,
  "label" optional up to 24,"note" optional up to 60}] 0-3, "bpm" optional 40-200}; at least one part or phase. Focusing a phase shows that phase.
- orbit: planets or moons on true elliptical orbits (Kepler's laws), faster near the centre; the code calculates every period. data {"center": optional
  {"id","label" up to 16,"kind": "star" or "planet"}, "unit": "AU" (around a star, a in AU, mass in Suns) or "km" (around a planet, a in km from its
  centre, mass in Earths), "mass" optional number, "bodies": [{"id","label" up to 16,"a" number,"e" optional 0-0.9,"size" optional 0.1-20}] 1-5,
  "equalAreas" optional true (shades equal areas swept in equal times on the first body's orbit; give it e of at least 0.3)}. Use real values.
- dna: a real DNA double helix turning in 3D, base pairs coloured A-T and G-C; "replication" opens it at a moving fork with helicase, polymerase and
  new strands being built. data {"mode": "structure" or "replication", "parts": [{"id": ${DNA_PARTS.join(", ")},"label" optional up to 26,
  "note" optional up to 40}] 1-7}. template, helicase, polymerase, leading_strand, lagging_strand, nucleotides and fork are for replication only.
- molecules: real particles bouncing in a glass container: "gas" (speed from temperature, a pressure gauge), "diffusion" (two kinds mixing) or
  "reaction" (A and B collide and join). data {"mode", "temperature" optional kelvin 20-3000, "molarMass" optional g/mol, "labels" optional {"a","b","product"} up to 16 each,
  "parts": [{"id","label" optional up to 20,"note" optional up to 40}] 1-5}; ids for gas: ${MOLECULE_PARTS.gas.join(", ")}; diffusion: ${MOLECULE_PARTS.diffusion.join(", ")}; reaction: ${MOLECULE_PARTS.reaction.join(", ")}.
- wave: a real wave travelling along a rope (transverse) or a long spring (longitudinal) from a vibrating source; the code calculates v = f λ.
  data {"type": "transverse" or "longitudinal", "wavelength" metres, "frequency" Hz, "parts": [{"id","label" optional up to 22,"note" optional up to 40}] 1-6};
  ids for transverse: ${WAVE_PARTS.transverse.join(", ")}; longitudinal: ${WAVE_PARTS.longitudinal.join(", ")}.
- pendulum: a real brass pendulum swinging from a stand, with energy bars; the code calculates T = 2π√(L/g). data {"length" metres 0.05-100,
  "amplitude" degrees 2-60, "parts": [{"id": ${PENDULUM_PARTS.join(", ")},"label" optional up to 22,"note" optional up to 40}] 1-6}.
Real kinds (gears, forces, engine, motorcycle, circuit, motor, heart, orbit, dna, molecules, wave, pendulum, network, timeline) draw the real thing
moving. Every lesson needs at least one real-kind scene, and should use one for every scene whose narration is about that thing; a real kind can be
used for several scenes, each focusing a different part. Boxes and lines (list, parts, flow, cycle, compare) look cheap: at most 3 scenes.
Every scene also has "cues": one per sentence of its narration, in order: {"show": [ids that appear as this sentence starts], "focus": an id to highlight, or ""}.
Make the picture follow the words: show or focus the thing each sentence talks about.`;

export const KINDS = ["title", "list", "parts", "flow", "cycle", "compare", "equation", "chart", "timeline", "gears", "forces", "network", "engine", "motorcycle", "circuit", "motor", "heart", "orbit", "dna", "molecules", "wave", "pendulum"];
export const ID = /^[a-z0-9_]{1,24}$/;
const DIRS = ["left", "right", "up", "down"];
// The word a sentence may use for any item of a kind ("the big gear", "this layer").
const NOUN = { gears: "gear teeth", forces: "force push pull", network: "layer neurons nodes", timeline: "time", chart: "value", flow: "step", cycle: "step stage", engine: "engine stroke part", motorcycle: "motorcycle bike part", circuit: "circuit bulb resistor resistance load lamp", motor: "motor generator part", heart: "heart blood phase", orbit: "orbit planet moon body", dna: "dna strand helix", molecules: "particle particles molecule molecules", wave: "wave", pendulum: "pendulum swing" };

// ---- Arithmetic for worked examples: a small parser, never eval ----
/** Evaluates `expr` (numbers, symbols, + - * / ^, brackets) with `values` { symbol: number }. Throws on anything else. */
export function evaluate(expr, values) {
  const src = String(expr).replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
  const tokens = src.match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|[A-Za-zα-ωΑ-Ω_][A-Za-z0-9α-ωΑ-Ω_₀-₉']*|[-+*/^()]|\S/g) ?? [];
  let i = 0;
  const peek = () => tokens[i], next = () => tokens[i++];
  function primary() {
    const t = next();
    if (t === undefined) throw new Error("the expression ends too early");
    if (t === "(") { const v = sum(); if (next() !== ")") throw new Error("a bracket is not closed"); return v; }
    if (t === "-") return -power();
    if (/^\d/.test(t)) return Number(t);
    if (Object.hasOwn(values, t)) return values[t];
    throw new Error(`"${t}" is not a number or a symbol from the example's values`);
  }
  function power() { const b = primary(); if (peek() === "^") { next(); return b ** power(); } return b; }
  function product() {
    let v = power();
    while (peek() === "*" || peek() === "/") v = next() === "*" ? v * power() : v / power();
    return v;
  }
  function sum() {
    let v = product();
    while (peek() === "+" || peek() === "-") v = next() === "+" ? v + product() : v - product();
    return v;
  }
  const v = sum();
  if (i < tokens.length) throw new Error(`unexpected "${tokens[i]}"`);
  if (!Number.isFinite(v)) throw new Error("the result is not a finite number");
  return v;
}

/** A number as people write it: at most 3 significant figures, no trailing zeros. */
export function formatNumber(x) {
  if (x === 0) return "0";
  const r = Number(x.toPrecision(3));
  return Math.abs(r) >= 1e6 || Math.abs(r) < 1e-3 ? r.toExponential(2).replace(/\.?0+e/, "e") : String(r);
}

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function under1000(n) {
  const h = Math.floor(n / 100), r = n % 100, out = [];
  if (h) out.push(`${ONES[h]} hundred`);
  if (r) out.push(r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? `-${ONES[r % 10]}` : ""));
  return out.join(" and ") || "zero";
}
/** Ways a voice script may say a number ("forty-five", "forty five", "45"), for checking the narration. */
export function sayings(x) {
  const out = new Set([formatNumber(x)]);
  const abs = Math.abs(Number(formatNumber(x)));
  const whole = Math.floor(abs), frac = Math.round((abs - whole) * 100);
  if (whole < 1e6) {
    const th = Math.floor(whole / 1000), rest = whole % 1000;
    let w = (th ? `${under1000(th)} thousand` : "") + (rest || !th ? `${th ? " " : ""}${under1000(rest)}` : "");
    if (frac) w += " point " + String(frac).padStart(2, "0").replace(/0$/, "").split("").map((d) => ONES[+d]).join(" ");
    const forms = [w];
    // "eight-tenths" for 0.8, "one-tenth" for 0.1.
    if (!whole && frac && frac % 10 === 0) forms.push(frac === 10 ? "one-tenth" : `${ONES[frac / 10]}-tenths`);
    // "five thousand and forty": a narrator may join the thousands and a number under a hundred with "and".
    if (th && rest && rest < 100) forms.push(w.replace(` thousand `, " thousand and "));
    for (const f of forms) { out.add(f); out.add(f.replace(/-/g, " ")); out.add(f.replace(/ and /g, " ")); out.add(f.replace(/ and /g, " ").replace(/-/g, " ")); }
  }
  return [...out];
}

/** The computed facts of a scene (worked example result, gear speeds, net force), shared by the checker and the drawing. */
export function computed(scene) {
  const d = scene.data ?? {};
  if (scene.kind === "equation" && d.example) {
    const values = Object.fromEntries(d.example.values.map((v) => [v.symbol, v.value]));
    return { result: evaluate(d.example.expression, values) };
  }
  if (scene.kind === "gears") {
    const t0 = d.gears[0].teeth;
    return { rpm: d.gears.map((g) => (d.inputRpm * t0) / g.teeth), ratio: d.gears.at(-1).teeth / t0 };
  }
  if (scene.kind === "circuit") {
    const V = d.voltage, par = d.arrangement === "parallel", rs = d.loads.map((l) => l.ohms);
    const R = par ? 1 / rs.reduce((n, r) => n + 1 / r, 0) : rs.reduce((n, r) => n + r, 0), I = V / R;
    const loads = rs.map((r) => (par ? { I: V / r, V, P: (V * V) / r } : { I, V: I * r, P: I * I * r }));
    const nice = (x) => { const e = 10 ** Math.floor(Math.log10(x)); return [1, 2, 5, 10].map((k) => k * e).find((k) => k >= x); };
    return { R, I, loads, Imax: Math.max(I, ...loads.map((l) => l.I)), scaleA: nice(I * 1.25), scaleV: nice(Math.max(...loads.map((l) => l.V)) * 1.25) };
  }
  if (scene.kind === "orbit") {
    const km = d.unit === "km", M = d.mass ?? 1;
    const periods = d.bodies.map((b) => (km ? 2 * Math.PI * Math.sqrt(b.a ** 3 / (398600.4418 * M)) : Math.sqrt(b.a ** 3 / M)));
    const say = (T) => (!km ? `${formatNumber(T)} ${formatNumber(T) === "1" ? "year" : "years"}` : T < 7200 ? `${formatNumber(T / 60)} minutes` : T < 172800 ? `${formatNumber(T / 3600)} hours` : `${formatNumber(T / 86400)} days`);
    return { periods, periodText: periods.map(say), unit: km ? "km" : "AU" };
  }
  if (scene.kind === "molecules") {
    const T = d.temperature ?? 300, M = (d.molarMass ?? 28) / 1000;
    return { T, vrms: Math.sqrt((3 * 8.314 * T) / M) };
  }
  if (scene.kind === "wave") return { speed: d.frequency * d.wavelength, period: 1 / d.frequency };
  if (scene.kind === "pendulum") return { period: 2 * Math.PI * Math.sqrt(d.length / 9.81) };
  if (scene.kind === "forces") {
    const sum = (dir) => d.forces.filter((f) => f.direction === dir).reduce((n, f) => n + f.size, 0);
    const x = sum("right") - sum("left"), y = sum("up") - sum("down");
    return { x, y, accel: d.object.mass ? Math.hypot(x, y) / d.object.mass : null };
  }
  return {};
}

/** Problems with a "scenes" storyboard, written so they can go back to the model. `lines`: sentences of each scene, by id.
 *  `seen` (optional): a Map that receives each scene's items (id -> the words that name it), for src/cuerepair.mjs. */
export function checkScenes(board, lesson, lines, seen) {
  const out = [];
  const bad = (where, msg) => out.push(`${where}: ${msg}`);
  const str = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
  const num = (v, lo = -Infinity, hi = Infinity) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
  if (!board || typeof board !== "object" || board.style !== "scenes") return ['storyboard: must be an object with "style": "scenes"'];
  if (board.theme !== undefined && !THEME_NAMES.includes(board.theme)) return [`storyboard.theme: one of ${THEME_NAMES.join(", ")}, or leave it out`];
  const scenes = Array.isArray(board.scenes) ? board.scenes : [];
  const ids = lesson.scenes.map((s) => s.id);
  if (scenes.map((s) => s?.id).join() !== ids.join()) return [`storyboard.scenes: one per scene of the script, same ids, same order (${ids.join(", ")})`];

  scenes.forEach((sc) => {
    const at = `storyboard ${sc.id} (${sc.kind})`, d = sc.data;
    if (!KINDS.includes(sc.kind)) return bad(`storyboard ${sc.id}`, `kind must be one of ${KINDS.join(", ")}`);
    if (!d || typeof d !== "object" || Array.isArray(d)) return bad(at, "data must be an object");
    const items = new Map(); // id -> words that name it, for matching the narration
    const item = (where, x, maxLabel, labelKey = "label", optional = false) => {
      if (!x || typeof x !== "object") return bad(at, `${where}: must be an object`);
      if (!ID.test(x.id ?? "")) return bad(at, `${where}: id is lowercase letters, digits or _`);
      if (items.has(x.id)) bad(at, `${where}: id "${x.id}" is used twice`);
      if (!(optional && x[labelKey] === undefined) && !str(x[labelKey], maxLabel)) bad(at, `${where}: ${labelKey} up to ${maxLabel} characters`);
      if (x.note !== undefined && !str(x.note, 60)) bad(at, `${where}: note up to 60 characters`);
      items.set(x.id, [x.id.replace(/_/g, " "), NOUN[sc.kind] ?? "", x[labelKey], x.note, x.meaning, x.text].filter(Boolean).join(" "));
    };
    const list = (v, lo, hi, where) => (Array.isArray(v) && v.length >= lo && v.length <= hi ? v : (bad(at, `${where}: ${lo}-${hi} entries`), []));

    switch (sc.kind) {
      case "title":
        if (!str(d.text, 110)) bad(at, "text up to 110 characters");
        if (d.sub !== undefined && !str(d.sub, 80)) bad(at, "sub up to 80 characters");
        break;
      case "list":
        list(d.items, 2, 6, "items").forEach((x, i) => item(`items[${i}]`, x, 70, "text"));
        break;
      case "parts": {
        if (d.center !== undefined) item("center", d.center, 26);
        list(d.nodes, 2, 8, "nodes").forEach((x, i) => item(`nodes[${i}]`, x, 26));
        (Array.isArray(d.links) ? d.links : []).slice(0, 12).forEach((l, i) => {
          if (!items.has(l?.from) || !items.has(l?.to) || l.from === l.to) bad(at, `links[${i}]: from and to must be two different node ids`);
          if (l?.label !== undefined && !str(l.label, 24)) bad(at, `links[${i}]: label up to 24 characters`);
        });
        if ((d.links?.length ?? 0) > 10) bad(at, "at most 10 links");
        break;
      }
      case "flow":
        list(d.steps, 2, 6, "steps").forEach((x, i) => item(`steps[${i}]`, x, 26));
        break;
      case "cycle":
        if (d.center !== undefined && !str(d.center, 26)) bad(at, "center up to 26 characters");
        list(d.steps, 3, 6, "steps").forEach((x, i) => item(`steps[${i}]`, x, 26));
        break;
      case "compare":
        for (const side of ["left", "right"]) {
          if (!str(d[side]?.title, 26)) bad(at, `${side}.title up to 26 characters`);
          list(d[side]?.items, 1, 5, `${side}.items`).forEach((x, i) => {
            item(`${side}.items[${i}]`, x, 60, "text");
            // A sentence naming the side ("round robin ...") talks about that side's items too.
            if (items.has(x?.id) && typeof d[side]?.title === "string") items.set(x.id, `${items.get(x.id)} ${d[side].title}`);
          });
        }
        break;
      case "equation": {
        list(d.tokens, 1, 11, "tokens").forEach((x, i) => {
          if (!str(x?.text, 12)) bad(at, `tokens[${i}]: text up to 12 characters`);
          if (x?.meaning !== undefined && !str(x.meaning, 36)) bad(at, `tokens[${i}]: meaning up to 36 characters`);
          if (x?.id !== undefined) item(`tokens[${i}]`, x, 12, "text");
        });
        if (d.example !== undefined) {
          const e = d.example;
          const vals = list(e?.values, 1, 6, "example.values");
          vals.forEach((v, i) => {
            if (!str(v?.symbol, 8) || !num(v?.value)) bad(at, `example.values[${i}]: needs a symbol (up to 8 characters) and a number value`);
            if (v?.unit !== undefined && typeof v.unit !== "string") bad(at, `example.values[${i}]: unit is text`);
          });
          if (!str(e?.result?.symbol, 8)) bad(at, "example.result.symbol is needed");
          try {
            const r = computed(sc).result;
            const said = sayings(r), spoken = (lines[sc.id] ?? []).join(" ").toLowerCase();
            if (!said.some((s) => spoken.includes(s.toLowerCase())))
              bad(at, `the worked example works out to ${formatNumber(r)}${e.result?.unit ? " " + e.result.unit : ""}; the narration of this scene must say that result (as words, e.g. "${said.at(-1)}")`);
          } catch (err) { bad(at, `example.expression: ${err.message}`); }
          items.set("example", `worked example ${e?.result?.symbol ?? ""} ${(e?.values ?? []).map((v) => v?.symbol).join(" ")}`);
        }
        break;
      }
      case "chart":
        if (!["bar", "line"].includes(d.type)) bad(at, 'type is "bar" or "line"');
        if (d.title !== undefined && !str(d.title, 40)) bad(at, "title up to 40 characters");
        list(d.points, 2, 8, "points").forEach((x, i) => { item(`points[${i}]`, x, 14); if (!num(x?.value, -1e12, 1e12)) bad(at, `points[${i}]: value must be a number`); });
        if ((d.points ?? []).some((p) => p?.value < 0)) bad(at, "values must be zero or more");
        break;
      case "timeline": {
        if (!str(d.unit, 10)) bad(at, "unit up to 10 characters (e.g. ms, years)");
        const rows = list(d.rows, 1, 4, "rows");
        rows.forEach((x, i) => item(`rows[${i}]`, x, 14));
        const segs = list(d.segments, 1, 16, "segments");
        segs.forEach((x, i) => {
          item(`segments[${i}]`, x, 12, "label", true);
          if (!rows.some((r) => r?.id === x?.row)) bad(at, `segments[${i}]: row must be one of the rows' ids`);
          if (!num(x?.start) || !num(x?.end) || x.end <= x.start) bad(at, `segments[${i}]: start and end are numbers, end after start`);
        });
        for (const r of rows) {
          const s = segs.filter((x) => x?.row === r?.id).sort((a, b) => a.start - b.start);
          for (let i = 1; i < s.length; i++) if (s[i].start < s[i - 1].end - 1e-9) bad(at, `segments ${s[i - 1].id} and ${s[i].id} overlap in row ${r.id}`);
        }
        break;
      }
      case "gears":
        list(d.gears, 2, 4, "gears").forEach((x, i) => {
          item(`gears[${i}]`, x, 20, "label", true);
          if (!Number.isInteger(x?.teeth) || x.teeth < 8 || x.teeth > 60) bad(at, `gears[${i}]: teeth is a whole number from 8 to 60`);
        });
        if (!num(d.inputRpm, 1, 20000)) bad(at, "inputRpm is a number from 1 to 20000");
        break;
      case "forces":
        if (!str(d.object?.label, 20)) bad(at, "object.label up to 20 characters");
        if (d.object?.mass !== undefined && !num(d.object.mass, 1e-6, 1e9)) bad(at, "object.mass is a positive number of kilograms");
        list(d.forces, 1, 6, "forces").forEach((x, i) => {
          item(`forces[${i}]`, x, 20);
          if (!DIRS.includes(x?.direction)) bad(at, `forces[${i}]: direction is left, right, up or down`);
          if (!num(x?.size, 0.001, 1e9)) bad(at, `forces[${i}]: size is a positive number of newtons`);
        });
        break;
      case "engine": {
        const parts = Array.isArray(d.parts) ? d.parts : [], strokes = Array.isArray(d.strokes) ? d.strokes : [];
        if (parts.length > 7) bad(at, "parts: at most 7");
        if (strokes.length > 4) bad(at, "strokes: at most 4");
        if (!parts.length && !strokes.length) bad(at, "give at least one part or stroke");
        parts.forEach((x, i) => { if (!ENGINE_PARTS.includes(x?.id)) bad(at, `parts[${i}]: id is one of ${ENGINE_PARTS.join(", ")}`); else item(`parts[${i}]`, x, 22, "label", true); });
        strokes.forEach((x, i) => { if (!STROKE_IDS.includes(x?.id)) bad(at, `strokes[${i}]: id is one of ${STROKE_IDS.join(", ")}`); else item(`strokes[${i}]`, x, 22, "label", true); });
        break;
      }
      case "motorcycle":
        list(d.parts, 1, 8, "parts").forEach((x, i) => {
          if (!BIKE_PARTS.includes(x?.id)) return bad(at, `parts[${i}]: id is one of ${BIKE_PARTS.join(", ")}`);
          item(`parts[${i}]`, x, 22, "label", true);
          if (x.note !== undefined && !str(x.note, 50)) bad(at, `parts[${i}]: note up to 50 characters`);
        });
        if (d.gear !== undefined && !(Number.isInteger(d.gear) && d.gear >= 1 && d.gear <= 6)) bad(at, "gear is a whole number from 1 to 6");
        break;
      case "circuit": {
        if (!num(d.voltage, 0.5, 1000)) bad(at, "voltage is a number of volts from 0.5 to 1000");
        if (!["series", "parallel"].includes(d.arrangement)) bad(at, 'arrangement is "series" or "parallel"');
        list(d.loads, 1, 4, "loads").forEach((x, i) => {
          item(`loads[${i}]`, x, 14, "label", true);
          if (!["bulb", "resistor"].includes(x?.kind)) bad(at, `loads[${i}]: kind is "bulb" or "resistor"`);
          if (!num(x?.ohms, 0.1, 1e6)) bad(at, `loads[${i}]: ohms is a number from 0.1 to 1000000`);
        });
        if (d.switch !== undefined && typeof d.switch !== "boolean") bad(at, "switch is true or left out");
        const meters = Array.isArray(d.meters) ? d.meters : [];
        if ((d.meters !== undefined && !Array.isArray(d.meters)) || meters.some((m) => !["ammeter", "voltmeter"].includes(m))) bad(at, 'meters: a list of "ammeter" and/or "voltmeter"');
        for (const [id, words, on] of [["battery", "battery cell voltage source", true], ["switch", "switch", d.switch === true], ["ammeter", "ammeter current meter", meters.includes("ammeter")], ["voltmeter", "voltmeter voltage meter", meters.includes("voltmeter")]])
          if (on && !items.has(id)) items.set(id, words);
        break;
      }
      case "motor": {
        if (!["motor", "generator"].includes(d.mode)) bad(at, 'mode is "motor" or "generator"');
        list(d.parts, 1, 7, "parts").forEach((x, i) => {
          if (!MOTOR_PARTS.includes(x?.id)) return bad(at, `parts[${i}]: id is one of ${MOTOR_PARTS.join(", ")}`);
          if (NOT_FOR[d.mode]?.includes(x.id)) return bad(at, `parts[${i}]: a ${d.mode} has no ${x.id}`);
          item(`parts[${i}]`, x, 24, "label", true);
          if (x.note !== undefined && !str(x.note, 40)) bad(at, `parts[${i}]: note up to 40 characters`);
        });
        break;
      }
      case "heart": {
        const parts = Array.isArray(d.parts) ? d.parts : [], phases = Array.isArray(d.phases) ? d.phases : [];
        if (parts.length > 7) bad(at, "parts: at most 7");
        if (phases.length > 3) bad(at, "phases: at most 3");
        if (!parts.length && !phases.length) bad(at, "give at least one part or phase");
        parts.forEach((x, i) => {
          if (!HEART_PARTS.includes(x?.id)) return bad(at, `parts[${i}]: id is one of ${HEART_PARTS.join(", ")}`);
          item(`parts[${i}]`, x, 24, "label", true);
          if (x.note !== undefined && !str(x.note, 40)) bad(at, `parts[${i}]: note up to 40 characters`);
        });
        phases.forEach((x, i) => { if (!HEART_PHASES.includes(x?.id)) bad(at, `phases[${i}]: id is one of ${HEART_PHASES.join(", ")}`); else item(`phases[${i}]`, x, 24, "label", true); });
        if (d.bpm !== undefined && !num(d.bpm, 40, 200)) bad(at, "bpm is a number from 40 to 200");
        break;
      }
      case "orbit": {
        if (!["AU", "km"].includes(d.unit)) bad(at, 'unit is "AU" or "km"');
        if (d.mass !== undefined && !num(d.mass, 1e-6, 1e6)) bad(at, "mass is a positive number");
        if (d.center !== undefined) { item("center", d.center, 16); if (!["star", "planet"].includes(d.center?.kind)) bad(at, 'center.kind is "star" or "planet"'); }
        list(d.bodies, 1, 5, "bodies").forEach((x, i) => {
          item(`bodies[${i}]`, x, 16);
          if (!num(x?.a, 1e-6, 1e12)) bad(at, `bodies[${i}]: a is a positive number`);
          if (x?.e !== undefined && !num(x.e, 0, 0.9)) bad(at, `bodies[${i}]: e is a number from 0 to 0.9`);
          if (x?.size !== undefined && !num(x.size, 0.1, 20)) bad(at, `bodies[${i}]: size is a number from 0.1 to 20`);
        });
        if (d.equalAreas !== undefined && typeof d.equalAreas !== "boolean") bad(at, "equalAreas is true or left out");
        break;
      }
      case "dna": {
        if (!["structure", "replication"].includes(d.mode)) bad(at, 'mode is "structure" or "replication"');
        list(d.parts, 1, 7, "parts").forEach((x, i) => {
          if (!DNA_PARTS.includes(x?.id)) return bad(at, `parts[${i}]: id is one of ${DNA_PARTS.join(", ")}`);
          if (d.mode !== "replication" && DNA_REPLICATION_ONLY.includes(x.id)) return bad(at, `parts[${i}]: ${x.id} is shown only in "replication" mode`);
          item(`parts[${i}]`, x, 26, "label", true);
          if (x.note !== undefined && !str(x.note, 40)) bad(at, `parts[${i}]: note up to 40 characters`);
        });
        break;
      }
      case "molecules": {
        const ok = MOLECULE_PARTS[d.mode];
        if (!ok) { bad(at, 'mode is "gas", "diffusion" or "reaction"'); break; }
        if (d.temperature !== undefined && !num(d.temperature, 20, 3000)) bad(at, "temperature is kelvin from 20 to 3000");
        if (d.molarMass !== undefined && !num(d.molarMass, 1, 1000)) bad(at, "molarMass is g/mol from 1 to 1000");
        if (d.labels !== undefined) for (const k of ["a", "b", "product"]) if (d.labels?.[k] !== undefined && !str(d.labels[k], 16)) bad(at, `labels.${k} up to 16 characters`);
        list(d.parts, 1, 5, "parts").forEach((x, i) => {
          if (!ok.includes(x?.id)) return bad(at, `parts[${i}]: id is one of ${ok.join(", ")}`);
          item(`parts[${i}]`, x, 20, "label", true);
          if (x.note !== undefined && !str(x.note, 40)) bad(at, `parts[${i}]: note up to 40 characters`);
        });
        break;
      }
      case "wave": {
        const ok = WAVE_PARTS[d.type];
        if (!ok) { bad(at, 'type is "transverse" or "longitudinal"'); break; }
        if (!num(d.wavelength, 1e-12, 1e7)) bad(at, "wavelength is a positive number of metres");
        if (!num(d.frequency, 1e-3, 1e20)) bad(at, "frequency is a positive number of hertz");
        list(d.parts, 1, 6, "parts").forEach((x, i) => {
          if (!ok.includes(x?.id)) return bad(at, `parts[${i}]: id is one of ${ok.join(", ")}`);
          item(`parts[${i}]`, x, 22, "label", true);
          if (x.note !== undefined && !str(x.note, 40)) bad(at, `parts[${i}]: note up to 40 characters`);
        });
        break;
      }
      case "pendulum": {
        if (!num(d.length, 0.05, 100)) bad(at, "length is metres from 0.05 to 100");
        if (!num(d.amplitude, 2, 60)) bad(at, "amplitude is degrees from 2 to 60");
        list(d.parts, 1, 6, "parts").forEach((x, i) => {
          if (!PENDULUM_PARTS.includes(x?.id)) return bad(at, `parts[${i}]: id is one of ${PENDULUM_PARTS.join(", ")}`);
          item(`parts[${i}]`, x, 22, "label", true);
          if (x.note !== undefined && !str(x.note, 40)) bad(at, `parts[${i}]: note up to 40 characters`);
        });
        break;
      }
      case "network":
        list(d.layers, 2, 5, "layers").forEach((x, i) => {
          item(`layers[${i}]`, x, 18);
          if (!Number.isInteger(x?.size) || x.size < 1 || x.size > 6) bad(at, `layers[${i}]: size is a whole number from 1 to 6`);
        });
        break;
    }

    seen?.set(sc.id, items);
    // Cues: one per sentence, naming real items. The picture must follow the words.
    const said = lines[sc.id] ?? [];
    if (sc.kind === "title") return; // nothing to reveal or highlight: its cues don't matter
    const cues = Array.isArray(sc.cues) ? sc.cues : [];
    if (cues.length !== said.length) return bad(at, `cues: exactly one per sentence (${said.length} sentences, ${cues.length} cues)`);
    let moving = 0;
    cues.forEach((c, i) => {
      const show = Array.isArray(c?.show) ? c.show : [];
      for (const id of show) if (!items.has(id)) bad(at, `cues[${i}].show: "${id}" is not an id in this scene`);
      if (c?.focus && !items.has(c.focus)) bad(at, `cues[${i}].focus: "${c.focus}" is not an id in this scene`);
      if (show.length || c?.focus) moving++;
      // The highlighted thing should be what the sentence is about.
      if (c?.focus && c.focus !== "example" && items.has(c.focus) && !shares(items.get(c.focus), [said[i - 1], said[i], said[i + 1]].join(" ")))
        bad(at, `cues[${i}].focus: "${c.focus}" is highlighted, but sentence ${i + 1} ("${said[i]}") doesn't talk about it; focus what the sentence explains`);
    });
    if (sc.kind !== "title" && items.size > 1 && said.length > 1 && moving < Math.ceil(said.length / 2))
      bad(at, "the picture barely changes: cue a show or focus on at least half of the sentences");
  });
  return out;
}

// Do a label and a sentence share a meaningful word (first five letters, so "gears" matches "gear")?
const STOP = new Set(["the", "and", "for", "with", "from", "into", "that", "this", "than", "then", "each", "your", "their", "what", "when", "where", "which"]);
// Words of 3+ letters, and short names with digits such as "p1" or "co2".
// Powers written as signs are said as words: "T²" is "T squared", "a³" is "a cubed".
const powers = (s) => String(s ?? "").replace(/²/g, " squared ").replace(/³/g, " cubed ");
const words = (s) => powers(s).toLowerCase().normalize("NFKD").match(/[a-z0-9]+/g)?.filter((w) => !STOP.has(w) && (w.length >= 3 || /\d/.test(w) && /[a-z]/.test(w))) ?? [];
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function shares(label, sentence) {
  // A number in the label is talked about when the sentence says it, in figures or in words ("0.2", "zero point two").
  const said = String(sentence ?? "").toLowerCase().replace(/-/g, " ");
  for (const n of String(label ?? "").match(/\d+(?:\.\d+)?/g) ?? [])
    if (sayings(Number(n)).some((s) => new RegExp(`(^|[^a-z0-9.])${escapeRe(s.replace(/-/g, " "))}($|[^a-z0-9])`).test(said))) return true;
  const a = words(label);
  if (!a.length) return true; // a pure symbol such as "F": nothing to compare
  const b = words(sentence);
  // Same stem ("gears"/"gear"), or one word inside the other ("sunlight"/"light").
  return a.some((x) => b.some((y) => x.slice(0, 5) === y.slice(0, 5) || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x)))));
}
