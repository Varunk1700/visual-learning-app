// Rules for "pro" storyboards. A pro storyboard does not place objects
// itself: it names a visual module that is written by hand once, and fills in
// that module's data and timing. So a model writes a few numbers and sentence
// references, which are much harder to get wrong than a list of beats.
import { fcfs, roundRobin } from "./scheduling.mjs";

export const MODULES = ["cpu-scheduling"];
export const ACTS = ["hook", "problem", "idea", "demonstration", "compare", "twist", "payoff", "recap"];

/** lines: { sceneId: [sentence, ...] } from the lesson. */
export function checkPro(board, lesson, lines) {
  const errors = [], bad = (where, msg) => errors.push(`${where}: ${msg}`);
  if (!MODULES.includes(board.module)) bad("module", `use one of: ${MODULES.join(", ")}`);
  const order = new Map(lesson.scenes.map((s, i) => [s.id, i]));
  const acts = board.acts ?? {};
  for (const act of ACTS) if (!order.has(acts[act] ?? act)) bad("acts", `the "${act}" part needs a scene; name it in acts, e.g. "acts": { "${act}": "<scene id>" }`);

  const d = board.data ?? {}, P = d.processes;
  if (!Array.isArray(P) || P.length < 2 || P.length > 3) bad("data.processes", "2-3 processes (the layout holds three)");
  else P.forEach((p, i) => {
    if (!/^P[1-9]$/.test(p?.id ?? "") || P.findIndex((x) => x.id === p.id) !== i) bad(`data.processes[${i}]`, 'a unique id like "P1"');
    if (!Number.isInteger(p?.burst) || p.burst < 1 || p.burst > 9) bad(`data.processes[${i}]`, "burst: a whole number of milliseconds, 1-9");
  });
  if (!Number.isInteger(d.quantum) || d.quantum < 1 || d.quantum > 6) bad("data.quantum", "a whole number of milliseconds, 1-6");
  if (!(d.switchCost > 0 && d.switchCost <= 2)) bad("data.switchCost", "milliseconds, more than 0 and at most 2");
  if (!(d.tinyQuantum > 0 && d.tinyQuantum < d.switchCost)) bad("data.tinyQuantum", "milliseconds, smaller than switchCost");
  if (errors.length) return errors;
  const total = P.reduce((s, p) => s + p.burst, 0);
  if (total > 16) bad("data.processes", `the bursts add up to ${total} ms; keep the total to 16 so the chart stays readable`);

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
  const terms = board.terms ?? [];
  if (!Array.isArray(terms) || terms.length > 4) bad("terms", "up to 4 key terms");
  else terms.forEach((t, i) => {
    if (typeof t?.text !== "string" || !t.text || t.text.length > 24) bad(`terms[${i}]`, "text: up to 24 characters");
    if (typeof t?.def !== "string" || !t.def || t.def.length > 48) bad(`terms[${i}]`, "def: up to 48 characters");
    ref(t?.at, `terms[${i}].at`);
  });
  return errors;
}
