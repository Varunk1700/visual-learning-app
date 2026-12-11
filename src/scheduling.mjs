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

/** The worked example's numbers in plain text, computed here so the model only has to say them. */
export function factSheet({ processes: P, quantum: q, switchCost: s, tinyQuantum: tq, realQuantum = [10, 100], realSwitchUs = 10 }) {
  const f = fcfs(P), r = roundRobin(P, q), fs = stats(f), rs = stats(r), left = Object.fromEntries(P.map((p) => [p.id, p.burst]));
  const ms = (x) => `${Number.isInteger(x) ? x : x.toFixed(1)} ms`;
  const list = (k) => P.map((p) => `${p.id} ${ms(k(p.id))}`).join(", ");
  const rrRuns = r.map((x) => { left[x.id] -= x.end - x.start; return `${x.id} runs ${x.start}-${x.end} ms (${x.done ? "finishes" : `preempted with ${left[x.id]} ms left, back of the queue`})`; });
  const u = usefulFraction(tq, s);
  return [
    `All processes arrive at time 0 in the order ${P.map((p) => p.id).join(", ")}. Bursts: ${list((id) => P.find((p) => p.id === id).burst)}.`,
    `First-Come First-Served: ${f.map((x) => `${x.id} runs ${x.start}-${x.end} ms`).join("; ")}.`,
    `  Wait before first run (response time): ${list((id) => fs.by[id].first)}; average ${fs.avgResponse.toFixed(1)} ms.`,
    `  Completion times: ${list((id) => fs.by[id].completion)}; average ${fs.avgCompletion.toFixed(1)} ms.`,
    `Round-Robin with a ${q} ms quantum: ${rrRuns.join("; ")}.`,
    `  Wait before first run: ${list((id) => rs.by[id].first)}; average ${rs.avgResponse.toFixed(1)} ms.`,
    `  Completion times: ${list((id) => rs.by[id].completion)}; average ${rs.avgCompletion.toFixed(1)} ms.`,
    `A context switch costs ${s} ms. With a tiny ${tq} ms quantum, useful fraction = q / (q + s) = ${tq} / ${tq + s} = ${Math.round(u * 100)}% useful, ${Math.round((1 - u) * 100)}% overhead.`,
    `Real systems (Silberschatz, 10th ed., section 5.3.3): quanta of ${realQuantum[0]}-${realQuantum[1]} ms; a context switch takes under ${realSwitchUs} microseconds; so over 99.9% of CPU time is useful.`,
    "Say every number in words (5.3 is said \"five point three\"); only P1, P2 and P3 keep their digits.",
  ].join("\n");
}
