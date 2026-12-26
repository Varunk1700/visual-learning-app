// Rules for "pro" storyboards. A pro storyboard does not place objects
// itself: it names a visual module that is written by hand once, and fills in
// that module's data and timing. So a model writes a few numbers and sentence
// references, which are much harder to get wrong than a list of beats.
import { fcfs, roundRobin, stats, usefulFraction } from "./scheduling.mjs";

export const MODULES = ["cpu-scheduling"];
export const ACTS = ["hook", "problem", "idea", "demonstration", "compare", "twist", "payoff", "recap"];
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen",
  "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
/** How a number is said in the narration: 5 -> "five", 5.3 -> "five point three". */
export const spoken = (x) => { const [a, b] = x.toFixed(1).split("."); return b === "0" ? WORDS[+a] : `${WORDS[+a]} point ${WORDS[+b]}`; };

/** The worked example's numbers: the rules the module's layout and story need. */
export function checkData(d = {}) {
  const errors = [], bad = (where, msg) => errors.push(`${where}: ${msg}`), P = d?.processes;
  if (!Array.isArray(P) || P.length < 2 || P.length > 3) bad("data.processes", "2-3 processes (the layout holds three)");
  else P.forEach((p, i) => {
    if (!/^P[1-9]$/.test(p?.id ?? "") || P.findIndex((x) => x.id === p.id) !== i) bad(`data.processes[${i}]`, 'a unique id like "P1"');
    if (!Number.isInteger(p?.burst) || p.burst < 1 || p.burst > 9) bad(`data.processes[${i}]`, "burst: a whole number of milliseconds, 1-9");
  });
  if (!Number.isInteger(d.quantum) || d.quantum < 1 || d.quantum > 6) bad("data.quantum", "a whole number of milliseconds, 1-6");
  if (!(d.switchCost > 0 && d.switchCost <= 2)) bad("data.switchCost", "milliseconds, more than 0 and at most 2");
  if (!(d.tinyQuantum > 0 && d.tinyQuantum < d.switchCost)) bad("data.tinyQuantum", "milliseconds, smaller than switchCost");
  if (errors.length) return errors;
  if (d.quantum >= Math.max(...P.map((p) => p.burst))) bad("data.quantum", "smaller than the longest burst, or Round-Robin never preempts");
  const total = P.reduce((s, p) => s + p.burst, 0);
  if (total > 16) bad("data.processes", `the bursts add up to ${total} ms; keep the total to 16 so the chart stays readable`);

  return errors;
}

/** lines: { sceneId: [sentence, ...] } from the lesson. */
export function checkPro(board, lesson, lines) {
  const errors = [], bad = (where, msg) => errors.push(`${where}: ${msg}`);
  if (!MODULES.includes(board.module)) bad("module", `use one of: ${MODULES.join(", ")}`);
  const order = new Map(lesson.scenes.map((s, i) => [s.id, i]));
  const acts = board.acts ?? {};
  for (const act of ACTS) if (!order.has(acts[act] ?? act)) bad("acts", `the "${act}" part needs a scene; name it in acts, e.g. "acts": { "${act}": "<scene id>" }`);

  const d = board.data ?? {}, P = d.processes;
  errors.push(...checkData(d));
  if (errors.length) return errors;

  const ref = (r, where) => {
    const [id, line, frac = 0] = Array.isArray(r) ? r : [];
    const n = lines[id]?.length;
    if (!n) return bad(where, `no scene "${id}"`), false;
    if (!Number.isInteger(line) || line < 0 || line >= n) return bad(where, `scene "${id}" has sentences 0-${n - 1}`), false;
    if (!(frac >= 0 && frac <= 1)) return bad(where, "the fraction through the sentence is 0-1"), false;
    return true;
  };
  const key = ([id, line, frac = 0]) => order.get(id) * 1000 + line + frac * 0.999;
  const ends = { fcfs: fcfs(P).at(-1).end, rr: roundRobin(P, d.quantum).at(-1).end };
  for (const name of ["fcfs", "rr"]) {
    if (!board.clocks?.[name]) continue; // optional: the renderer spreads the clock over the scene
    const list = board.clocks?.[name];
    if (!Array.isArray(list) || list.length < 2) { bad(`clocks.${name}`, "a list of [scene, sentence, fraction, milliseconds], at least two"); continue; }
    list.forEach((k, i) => {
      if (!ref(k, `clocks.${name}[${i}]`)) return;
      if (typeof k[3] !== "number") bad(`clocks.${name}[${i}]`, "the fourth value is the simulated time in milliseconds");
      if (i && key(k) <= key(list[i - 1])) bad(`clocks.${name}[${i}]`, "comes before the previous key; keep them in spoken order");
      if (i && k[3] < list[i - 1][3]) bad(`clocks.${name}[${i}]`, "the clock can't run backwards");
    });
    if (list[0][3] !== 0) bad(`clocks.${name}`, "start at 0 ms");
    if (list.at(-1)[3] !== ends[name]) bad(`clocks.${name}`, `end at ${ends[name]} ms, when the last process finishes`);
  }
  if ("terms" in board) bad("terms", "not used any more: every keyword in the lesson gets its own box when it is first said");

  // The numbers on screen are computed, so the narration must say the same ones. Checked here, for free.
  const say = (...ids) => ids.flatMap((id) => lines[acts[id] ?? id] ?? []).map((x) => x.toLowerCase());
  const has = (list, n, ...also) => list.some((x) => (x.includes(spoken(n)) || new RegExp(`\\b${n}\\b`).test(x)) && also.every((w) => x.includes(w.toLowerCase())));
  for (const p of P) if (!has(say("basics", "problem"), p.burst, p.id)) bad("narration", `say ${p.id}'s burst in one sentence of the problem (or basics) scene, e.g. "${p.id} needs ${spoken(p.burst)} milliseconds"`);
  if (!has(say("idea", "demonstration"), d.quantum)) bad("narration", `say the quantum, "${spoken(d.quantum)} milliseconds", in the idea or demonstration scene`);
  const rr = roundRobin(P, d.quantum), f = stats(fcfs(P)), r = stats(rr);
  for (const run of rr.filter((x) => x.done)) if (!has(say("demonstration"), run.end)) bad("narration", `the demonstration should say that ${run.id} finishes at ${spoken(run.end)}`);
  for (const [label, v] of [["First-Come First-Served average response", f.avgResponse], ["Round-Robin average response", r.avgResponse], ["First-Come First-Served average completion", f.avgCompletion], ["Round-Robin average completion", r.avgCompletion]])
    if (!say("compare").some((x) => x.includes(spoken(v)))) bad("narration", `the compare scene should say the ${label} time, "${spoken(v)}" milliseconds`);
  errors.push(...wrongNumbers(d, lines, acts));
  return errors;
}

const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const PARTS = { half: 2, halves: 2, third: 3, thirds: 3, quarter: 4, quarters: 4, fifth: 5, fifths: 5 };
const UNIT = /^(milli|micro)?seconds?$|^(ms|us|percent|%)$/;
const COUNTED = /^(process(es)?|programs?|tasks?|jobs?|others?|short|shorter|waiting|remaining|of)$/;

/** The words of a sentence, with each number (in words or digits) turned into { n }. "P1" stays a word. */
export function readNumbers(sentence) {
  const w = sentence.toLowerCase().replace(/(\d)%/g, "$1 percent").replace(/(\d)(ms|us)\b/g, "$1 $2").match(/p[1-9]\b|\d+(?:\.\d+)?|[a-z]+(?:'[a-z]+)?/g) ?? [], out = [];
  const small = (x) => { const i = WORDS.indexOf(x); return i < 0 ? null : i; };
  for (let i = 0; i < w.length; i++) {
    const from = i;
    let n = /^\d/.test(w[i]) ? +w[i] : w[i] in TENS ? TENS[w[i]] : small(w[i]);
    if (n === null && w[i] === "a" && w[i + 1] === "hundred") n = 1;
    if (n === null) { // "half a millisecond", "a half-millisecond"
      if (w[i] === "half" && (UNIT.test(w[i + 1] ?? "") || (w[i + 1] === "a" && UNIT.test(w[i + 2] ?? "")))) out.push({ n: 0.5, text: "half", exact: true });
      else out.push(w[i]);
      continue;
    }
    if (w[i] in TENS && small(w[i + 1]) > 0 && small(w[i + 1]) < 10) n += small(w[++i]);
    if (w[i + 1] === "hundred") {
      n *= 100; i++;
      const j = w[i + 1] === "and" ? i + 2 : i + 1, rest = w[j] in TENS ? TENS[w[j]] : small(w[j]);
      if (rest) { n += rest; i = j; if (w[j] in TENS && small(w[i + 1]) > 0 && small(w[i + 1]) < 10) n += small(w[++i]); }
    }
    if (w[i + 1] === "point" && small(w[i + 2]) !== null) {
      let digits = "";
      for (i++; small(w[i + 1]) !== null && small(w[i + 1]) < 10; ) digits += small(w[++i]);
      n = +`${n}.${digits}`;
    }
    let part = false;
    if (w[i + 1] in PARTS) { n /= PARTS[w[++i]]; part = true; }
    out.push({ n, text: w.slice(from, i + 1).join(" "), part, exact: part || UNIT.test(w[i + 1] ?? ""), one: from === i && w[i] === "one" });
  }
  return out;
}

/**
 * Numbers the narration says that the simulation doesn't back. Two checks: each scene may only
 * say numbers that belong to it, and "P2 finishes at five" must be true of P2, not just of someone.
 * It reads fixed patterns, not meaning, so a wrong claim in unusual wording can still get through.
 */
export function wrongNumbers(d, lines, acts = {}) {
  const P = d.processes, f = fcfs(P), rr = roundRobin(P, d.quantum), fs = stats(f), rs = stats(rr), errors = [];
  const total = f.at(-1).end, useful = usefulFraction(d.tinyQuantum, d.switchCost), [lo, hi] = d.realQuantum ?? [10, 100];
  const left = Object.fromEntries(P.map((p) => [p.id, p.burst])), after = rr.map((x) => (left[x.id] -= x.end - x.start));
  const bursts = P.map((p) => p.burst), per = (s) => P.flatMap((p) => [s.by[p.id].first, s.by[p.id].completion]), avg = (s) => [s.avgResponse, s.avgCompletion];
  const F = [...per(fs), ...avg(fs)], R = [...per(rs), ...avg(rs)], q = d.quantum;
  const cost = [q, d.switchCost, d.tinyQuantum, d.tinyQuantum + d.switchCost, lo, hi, d.realSwitchUs ?? 10, 99.9, 100, useful, 1 - useful, Math.round(useful * 100), Math.round((1 - useful) * 100)];
  const walk = [q, ...bursts, ...rr.flatMap((x) => [x.start, x.end, x.end - x.start]), ...after];
  const ALLOWED = {
    basics: bursts, problem: [...bursts, ...F, total], idea: [q, ...bursts], demonstration: [...walk, total],
    compare: [q, ...F, ...R, fs.avgResponse - rs.avgResponse, Math.abs(fs.avgCompletion - rs.avgCompletion)], twist: cost, payoff: cost,
  };
  const ANY = [...new Set(Object.values(ALLOWED).flat())];
  const same = (a, b) => (Number.isInteger(a) || !Number.isInteger(a * 10) ? Math.abs(a - b) < 0.05 : a.toFixed(1) === b.toFixed(1));
  const close = (t, list) => list.some((v) => (t.part ? Math.abs(t.n - v) < 0.01 || t.n === 0.5 : same(t.n, v)));

  for (const act of ["hook", "basics", ...ACTS.slice(1)]) (lines[acts[act] ?? act] ?? []).forEach((sentence, i) => {
    const bad = (msg) => errors.push(`narration: ${act}, sentence ${i}: ${msg}`), words = readNumbers(sentence);
    const isNumber = (x) => typeof x === "object";
    let who = null, claim = null;
    words.forEach((t, k) => {
      const prev = words[k - 1], next = words[k + 1];
      if (!isNumber(t)) {
        if (/^p[1-9]$/.test(t)) who = t.toUpperCase();
        else if (t === "needs") claim = act === "problem" || act === "basics" ? "burst" : null;
        else if (/^(finishes|completes|ends)$/.test(t)) claim = "end";
        else if (t === "waits") claim = act === "problem" ? "wait" : null;
        else if (/^(runs?|goes|moves|starts?|gets|returns|joins|leaves|leaving|waiting|frozen|behind)$/.test(t)) claim = null;
        return;
      }
      // "one CPU core", "each one", "the other two", "three processes": words for a count, not a measurement.
      if (t.one && !t.exact && !(claim && who && (claim !== "end" || prev === "at"))) return;
      if (!t.exact && t.n >= 2 && t.n <= P.length && Number.isInteger(t.n) && (COUNTED.test(isNumber(next) ? "" : next ?? "") || /^(other|all|these|those|both|first|last)$/.test(isNumber(prev) ? "" : prev ?? ""))) return;
      const p = P.find((x) => x.id === who);
      if (claim && p && (claim !== "end" || prev === "at")) {
        const s = act === "problem" ? fs : rs;
        const [right, what] = claim === "burst" ? [p.burst, "needs"] : claim === "wait" ? [fs.by[who].first, "waits"] : [s.by[who].completion, "finishes at"];
        if (!same(t.n, right)) bad(`${who} ${what} ${spoken(right)} milliseconds, not "${t.text}"`);
        who = null;
        return;
      }
      if (t.n !== 0 && !close(t, ALLOWED[act] ?? ANY)) bad(`"${t.text}" is not one of this scene's computed numbers; use the facts sheet's, or leave it out`);
    });
    // One method named, one set of results: its averages can't be the other method's.
    const low = sentence.toLowerCase(), first = /first-come/.test(low), robin = /round-robin/.test(low);
    if (act === "compare" && first !== robin && !/\b(from|than|versus|instead|compared|against)\b/.test(low))
      for (const t of words) if (isNumber(t) && !t.one && !t.part && !close(t, [...(first ? F : R), q, P.length]) && close(t, ALLOWED.compare))
        bad(`"${t.text}" is ${first ? "Round-Robin" : "First-Come First-Served"}'s number, not ${first ? "First-Come First-Served" : "Round-Robin"}'s`);
  });
  return errors;
}
