// Turns a script into text a voice model reads well, and joins the results.

// A code spelled out, such as "2 A 7 C", is read one character at a time. The
// commas matter: without them the letter A is read as the word "a", as in
// "a dog". TLB is already read letter by letter. Captions keep normal spelling.
// A capital A in mid-sentence ("Process A runs") is the letter too: the word
// "a" would be lowercase there. "Eigh" is read as the letter, with no pause.
export const spoken = (text) => text
  .replace(/\b[0-9A-Z](?: [0-9A-Z]\b)+/g, (code) => code.split(" ").join(", "))
  .replace(/(?<=[a-z] )A\b(?!')/g, "Eigh");

// Groups sentences into chunks of about 100 to 200 characters: very short or
// very long pieces are where the model sounds least natural.
export function chunks(text, target = 110) {
  const result = [];
  let current = "";
  for (const sentence of text.match(/[^.?!]+[.?!]+/g).map((s) => s.trim())) {
    current = current ? `${current} ${sentence}` : sentence;
    if (current.length >= target) { result.push(current); current = ""; }
  }
  if (current) result.push(current);
  return result.map(spoken);
}

// Trims the silence around each piece, then leaves an even pause between them.
export function joinWav(pieces, rate, pause = 0.38, trim = true) {
  const pad = Math.round(rate * 0.04);
  const trimmed = pieces.map((a) => {
    if (!trim) return a;
    let i = 0, j = a.length - 1;
    while (i < j && Math.abs(a[i]) < 0.01) i++;
    while (j > i && Math.abs(a[j]) < 0.01) j--;
    return a.subarray(Math.max(0, i - pad), Math.min(a.length, j + pad));
  });
  const gap = Math.round(rate * pause);
  const total = trimmed.reduce((n, a) => n + a.length, 0) + gap * (trimmed.length - 1);
  const wav = Buffer.alloc(44 + total * 2);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + total * 2, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write("data", 36); wav.writeUInt32LE(total * 2, 40);
  let at = 44;
  for (const a of trimmed) {
    for (const x of a) { wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), at); at += 2; }
    at += gap * 2;
  }
  return { wav, seconds: total / rate };
}

export const sentences = (text) => text.match(/[^.?!]+[.?!]+/g).map((s) => s.trim());

// Finds where each sentence starts inside one recorded chunk. The real pauses
// in the audio are matched against where each sentence should roughly end.
export function sentenceStarts(audio, rate, lines) {
  const step = Math.round(rate * 0.01), pauses = [];
  let quietFrom = null;
  for (let i = 0; i + step <= audio.length; i += step) {
    let peak = 0;
    for (let j = i; j < i + step; j++) peak = Math.max(peak, Math.abs(audio[j]));
    if (peak < 0.015) quietFrom ??= i;
    else if (quietFrom !== null) {
      if (i - quietFrom >= rate * 0.1) pauses.push({ from: quietFrom / rate, to: i / rate });
      quietFrom = null;
    }
  }
  const seconds = audio.length / rate;
  const letters = lines.map((l) => l.length), all = letters.reduce((a, b) => a + b, 0);
  const starts = [0];
  let sum = 0;
  for (let k = 0; k < lines.length - 1; k++) {
    sum += letters[k];
    const guess = (sum / all) * seconds;
    const best = pauses
      .filter((p) => p.from > starts[k] + 0.25)
      .map((p) => ({ ...p, score: (p.to - p.from) * 2 - Math.abs((p.from + p.to) / 2 - guess) }))
      .sort((a, b) => b.score - a.score)[0];
    starts.push(best ? best.to : guess);
  }
  return starts;
}
