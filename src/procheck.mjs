// Rules for "pro" storyboards. A pro storyboard does not place objects
// itself: it names a visual module that is written by hand once, and fills in
// that module's data and timing. So a model writes a few numbers and sentence
// references, which are much harder to get wrong than a list of beats.
import { fcfs, roundRobin, stats } from "./scheduling.mjs";

export const MODULES = ["cpu-scheduling"];
/** Which topics each visual module can teach. A topic that fits none would be forced into the wrong pictures. */
export const MODULE_TOPICS = {
  "cpu-scheduling": /cpu|schedul|round[- ]?robin|fcfs|first[- ]come|time[- ](quantum|slice)|quantum|context[- ]switch|preempt|convoy|response time|turnaround/i,
};
/** The module that can teach a topic, or null. */
export const moduleFor = (topic) => Object.keys(MODULE_TOPICS).find((m) => MODULE_TOPICS[m].test(topic)) ?? null;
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
  return errors;
}
