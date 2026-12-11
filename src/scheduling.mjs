// CPU scheduling, computed rather than drawn by hand: every bar, completion
// time and average in the round-robin video comes from these functions, and
// the tests check them against the narration.

/** First-Come First-Served: each process runs to completion, in order. */
export function fcfs(procs) {
  let t = 0;
  return procs.map((p) => ({ id: p.id, start: t, end: (t += p.burst), done: true }));
}

/** Round-Robin with quantum q (no switch cost). Returns run segments in order. */
export function roundRobin(procs, q) {
  const left = Object.fromEntries(procs.map((p) => [p.id, p.burst]));
  const queue = procs.map((p) => p.id), runs = [];
  let t = 0;
  while (queue.length) {
    const id = queue.shift(), run = Math.min(q, left[id]);
    left[id] -= run;
    runs.push({ id, start: t, end: (t += run), done: left[id] === 0 });
    if (left[id] > 0) queue.push(id);
  }
  return runs;
}

/** Per process: first run (response time, all arrive at 0) and completion. */
export function stats(runs) {
  const by = {};
  for (const r of runs) {
    by[r.id] ??= { first: r.start };
    if (r.done) by[r.id].completion = r.end;
  }
  const ids = Object.keys(by), avg = (k) => ids.reduce((s, id) => s + by[id][k], 0) / ids.length;
  return { by, avgResponse: avg("first"), avgCompletion: avg("completion") };
}

/** Fraction of CPU time doing useful work when every quantum q is followed by a switch s. */
export const usefulFraction = (q, s) => q / (q + s);
