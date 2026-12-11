// Sound effects and a background music loop, synthesised from scratch in code:
// no samples, so nothing to license, and every render sounds the same.
export const RATE = 48000;
const TAU = Math.PI * 2;

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// A tone gliding from f0 to f1, with a quick attack and an exponential decay.
function tone(dur, f0, f1, decay, { wave = "sine", attack = 0.004, wobble = 0 } = {}) {
  const n = Math.round(dur * RATE), out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    ph += (f0 * Math.pow(f1 / f0, t / dur) + wobble * Math.sin(TAU * 18 * t)) / RATE;
    const s = wave === "tri" ? 4 * Math.abs((ph % 1) - 0.5) - 1 : Math.sin(TAU * ph);
    out[i] = s * Math.min(1, t / attack) * Math.exp(-t / decay);
  }
  return out;
}
// Filtered noise; `shape(t)` gives the loudness, `bright(t)` the filter (0-1).
function noise(dur, shape, bright, seed = 1) {
  const n = Math.round(dur * RATE), out = new Float32Array(n), rand = seeded(seed);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    y += bright(t) * (rand() * 2 - 1 - y);
    out[i] = y * shape(t);
  }
  return out;
}
function add(dst, src, at, gain = 1) {
  const o = Math.round(at * RATE);
  for (let i = 0; i < src.length && o + i < dst.length; i++) if (o + i >= 0) dst[o + i] += src[i] * gain;
}
function mixOf(dur, parts) {
  const out = new Float32Array(Math.round(dur * RATE));
  for (const [src, at, gain] of parts) add(out, src, at, gain);
  return out;
}

const SOUNDS = {
  pop: () => mixOf(0.12, [[tone(0.1, 1100, 380, 0.03), 0, 0.5], [tone(0.03, 2600, 2100, 0.008), 0, 0.12]]),
  hop: () => tone(0.08, 560, 320, 0.03, { attack: 0.002 }).map((x) => x * 0.22),
  tick: () => tone(0.04, 2300, 1900, 0.007).map((x) => x * 0.28),
  whoosh: () => noise(0.42, (t) => Math.sin((Math.PI * t) / 0.42) ** 2 * 0.9, (t) => 0.03 + 0.22 * Math.sin((Math.PI * t) / 0.42), 3),
  ding: () => mixOf(1.3, [[tone(1.3, 1318.5, 1318.5, 0.35), 0, 0.3], [tone(1.3, 1975.5, 1975.5, 0.22), 0, 0.17], [tone(1.3, 2637, 2637, 0.1), 0, 0.08]]),
  buzz: () => mixOf(0.5, [[tone(0.22, 220, 200, 0.12, { wave: "tri" }), 0, 0.28], [tone(0.22, 185, 170, 0.12, { wave: "tri" }), 0.18, 0.28]]),
  hit: () => mixOf(0.8, [
    [noise(0.35, (t) => (t / 0.35) ** 3 * 0.5, (t) => 0.02 + 0.4 * (t / 0.35), 5), 0, 1],
    [tone(0.6, 150, 45, 0.16), 0.33, 0.6],
    [noise(0.25, (t) => Math.exp(-t / 0.05), () => 0.5, 6), 0.33, 0.35],
  ]),
  sparkle: () => { const r = seeded(9); return mixOf(0.7, Array.from({ length: 8 }, (_, i) => { const f = 1900 + r() * 2600; return [tone(0.14, f, f * 1.06, 0.04), i * 0.055, 0.14]; })); },
  boing: () => tone(0.32, 240, 620, 0.16, { wave: "tri", wobble: 35 }).map((x) => x * 0.3),
  blip: () => mixOf(0.2, [[tone(0.07, 880, 1320, 0.03), 0, 0.22], [tone(0.08, 1320, 1760, 0.03), 0.065, 0.22]]),
};
const cache = new Map();
const soundOf = (kind) => { if (!cache.has(kind)) cache.set(kind, SOUNDS[kind]?.() ?? new Float32Array(0)); return cache.get(kind); };

/** All cues mixed into one track of `seconds`. */
export function effects(cues, seconds) {
  const out = new Float32Array(Math.ceil(seconds * RATE));
  for (const c of cues) add(out, soundOf(c.kind), c.t);
  return out;
}

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
// A plucked string (Karplus-Strong): a burst of noise in a short, fading loop.
function pluck(freq, dur, rand) {
  const n = Math.round(dur * RATE), out = new Float32Array(n), N = Math.max(2, Math.round(RATE / freq));
  const buf = Float32Array.from({ length: N }, () => rand() * 2 - 1);
  for (let i = 0; i < n; i++) {
    const j = i % N, next = buf[(j + 1) % N];
    out[i] = buf[j];
    buf[j] = 0.5 * (buf[j] + next) * 0.996;
  }
  return out;
}

/** A light, bouncy loop (C, A minor, F, G at 100 bpm) for under the voice. */
export function music(seconds) {
  const out = new Float32Array(Math.ceil(seconds * RATE)), rand = seeded(7);
  const beat = 60 / 100, bar = beat * 4;
  const chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
  const arp = [0, 1, 2, 1, 2, 1, 0, 2];
  for (let b = 0; b * bar < seconds; b++) {
    const t0 = b * bar, ch = chords[b % 4];
    for (const m of ch) {
      const pad = new Float32Array(Math.round((bar + 0.6) * RATE));
      for (let i = 0; i < pad.length; i++) {
        const t = i / RATE, env = Math.min(1, t / 0.5) * Math.min(1, (bar + 0.6 - t) / 0.6);
        pad[i] = (Math.sin(TAU * hz(m - 12) * t) + 0.25 * Math.sin(TAU * hz(m) * t)) * env;
      }
      add(out, pad, t0, 0.028);
    }
    arp.forEach((k, i) => add(out, pluck(hz(ch[k] + 12), 0.5, rand), t0 + (i * beat) / 2, 0.09));
    add(out, tone(0.45, hz(ch[0] - 24), hz(ch[0] - 24), 0.25, { wave: "tri", attack: 0.01 }), t0, 0.2);
    add(out, tone(0.45, hz(ch[0] - 24), hz(ch[0] - 24), 0.2, { wave: "tri", attack: 0.01 }), t0 + beat * 2.5, 0.16);
    for (const k of [0, 2]) add(out, tone(0.3, 120, 45, 0.09), t0 + k * beat, 0.32);
    for (let k = 0; k < 4; k++) add(out, noise(0.05, (t) => Math.exp(-t / 0.012), () => 0.9, 11 + b * 4 + k).map((x, i, a) => x - (a[i - 1] ?? 0)), t0 + (k + 0.5) * beat, 0.05);
  }
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    out[i] *= Math.min(1, t / 1.5) * Math.min(1, (seconds - t) / 2.5);
  }
  return out;
}

/** 16-bit mono WAV bytes. */
export function wav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + samples.length * 2, 4); buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return buf;
}
