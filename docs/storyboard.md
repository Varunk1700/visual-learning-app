# The storyboard format

A storyboard says **what the animation shows and when**, as JSON. It never says where things are drawn or how. The engine (`src/engine.mjs`) lays everything out and moves the camera. The checker (`src/storyboard.mjs`, `check()`) rejects anything outside this format, so a storyboard can never run code.

Example: [`lessons/tlb-miss/storyboard.json`](../lessons/tlb-miss/storyboard.json).

```json
{ "style": "vivid", "objects": [ ... ], "beats": [ ... ] }
```

`"style": "vivid"` is the look for every new lesson: a dark studio stage, characters, Bit the host, counters and timelines that move, word-by-word captions and sound. Leave `style` out only for the classic look of the first lesson.

`"style": "studio"` is the grown-up variant of vivid, and the default for new lessons for Class 11-12 and university students: the same stage, counters, timelines, captions and sound, but characters are plain labelled blocks with no face, and there is no host, no confetti and no cartoon effects. In studio, `mood` may only be `calm`, `impatient` (the block fidgets) or `frozen` (it goes still and icy); `host` and `burst` are not allowed; `emit` is for signs that carry meaning (`?`, `!`, a number), never music notes or `zz`. Everything else below works the same.

## Objects

Every object has an `id` (letters, digits, `_`; starts with a letter) and a `type`. Objects start hidden.

| type | What it is | Fields |
|---|---|---|
| `blocks` | A row of big tiles at the front, such as an address. At most 6. | `cells` (1–4 characters each), optional `colors` (one per cell), optional `split` (index the gap comes after) |
| `strip` | A floating row of small tiles, such as numbered pages. At most 2 strips. | `cells` (up to 10), `color`, optional `title`, `subtitle` |
| `table` | A standing board with two columns. At most 8 rows. | `title`, optional `subtitle`, `columns` (2 names), `rows` (pairs of up to 5 characters, `""` for empty), optional `emptyRows` (blank rows at the bottom) |
| `stack` | A pile of discs, such as a disk. | `title` |
| `token` | A single big tile that can fly anywhere, such as an answer. | `text` (1–4 characters), `color` |
| `diagram` | A summary chart, shown alone at the end. | `rows`: up to 4 of `{ "label", "steps": [up to 4 names] }` |
| `character` | A little block creature with a face, a name and a mood. Use them for anything that acts or waits: processes, threads, packets, requests. At most 6. | `name` (1–10 characters), `color`, optional `mood`, optional `tag` (up to 5 characters, shown on its tummy, such as "3 ms") |
| `spot` | A glowing pad a character can stand on, such as the CPU, a printer or a server. | `title`, optional `color` |
| `line` | A queue characters stand in. The front is the right-hand end. | `title`, optional `members` (character ids, front first), optional `size` (2–6), optional `color` |
| `counter` | A glowing number on a stand that can tick up or down: a clock, a count, a total. | `title`, optional `value` (start), optional `unit` (up to 6 characters), optional `color` |
| `timeline` | A track that fills from left to right with coloured segments: who ran when (a Gantt chart). | `title`, `span` (total units, 2–24), optional `unit` |

Tables, stacks, spots, lines, counters and timelines stand in a row behind the front, in the order you list them. At most 6 in all. **List a line just before the spot it feeds**, so its front faces that spot. Characters that start in no line stand side by side at the front.

Colours: `white`, `orange`, `blue`, `green`, `purple`, `dark`, `grey`, `yellow`, `pink`, `teal`. Use one colour per idea and keep it for the whole lesson. In the TLB lesson, orange is the page number, blue the offset, green the frame and purple the disk.

## References

| Write | Means |
|---|---|
| `tlb` | the whole object |
| `addr[0]`, `addr[1-3]` | one cell, or a range of cells, of `blocks` or a `strip` |
| `tlb.row[2]`, `tlb.row[2].left`, `tlb.row[2].right` | a table row, or one of its two cells (rows count from 0) |
| `tlb.beside[2]` | a place just left of row 2 (to bring something to a row) |
| `disk.top` | the top of a stack or table |
| `recap.row[1].step[0]` | one step of a diagram |
| `wait` | a place in mid-air between the front and the back |
| `ava` | a character (by its id) |

## Beats

A beat is a moment tied to a spoken sentence:

```json
{ "line": "hit.4", "at": 0.5, "shift": 0.3, "do": [ ...1 to 8 actions... ] }
```

- `line`: scene id and sentence number (from 0), exactly as split from the narration.
- `at` (optional, 0–1): how far through that sentence. `0` is when it starts.
- `shift` (optional, −2 to 3 seconds): fine adjustment. Use it to clear the stage just before a sentence.
- The **first beat must contain a `focus`**. Every object except tokens must be shown or focused at some point.

## Actions

Each action is an object with exactly one of these words:

| Action | Example | Effect |
|---|---|---|
| `show` / `hide` | `{ "show": "tlb" }`, `{ "show": "f5", "at": "tlb.row[2].right", "scale": 0.42 }` | Fade in or out. A token can appear `at` a place. |
| `focus` | `{ "focus": ["addr", "tlb"] }` | The camera frames these 1–4 objects (and shows them). Moving to a diagram is a cut. |
| `label` | `{ "label": "addr[0]", "text": "Page number" }` | A caption above a thing. `"text": null` removes it. Optional `sub`. |
| `paint` | `{ "paint": "addr[1-3]", "color": "blue" }` | Change colour. On a spot, changes the pad's glow (red for overloaded, green for free). |
| `highlight` | `{ "highlight": "pt.row[3]", "colors": ["orange", "green"], "seconds": 4 }` | Light up and lift a row or cell for a while. |
| `move` | `{ "move": "addr[0]", "to": "wait", "scale": 0.8, "arc": 0.4, "seconds": 1 }` | Fly a token or a cell to a place. |
| `put` | `{ "put": "f5", "into": "addr[0]", "arc": 2.4 }` | Fly a token into a blocks cell, replacing what was there. |
| `split` / `join` | `{ "split": "addr", "after": 0 }`, `{ "join": "addr" }` | Open or close a gap in blocks. |
| `scan` | `{ "scan": "tlb", "value": "8", "match": 4, "judge": 1, "seconds": 3.5 }` | Copies of `value` fly beside every filled row at once. After `judge` seconds, the rows that don't match fade, and the `match` row (or `null` for none) lights up. |
| `copy` | `{ "copy": "pt.row[3]", "to": "tlb.row[4]" }` | A row (or cell) flies from one table into another. Use it to fill `emptyRows`. |
| `change` | `{ "change": "pt.row[5].right", "value": "D", "color": "green" }` | Replace a cell's text, flashing a colour. |
| `verdict` | `{ "verdict": "TLB miss" }`, `{ "verdict": null }` | Big words at the top of the screen. |
| `path` | `{ "path": ["TLB", "Page table", "Disk"], "lit": 2 }` | A row of steps at the top, with the first `lit` lit. `null` hides it. |
| `mood` | `{ "mood": "ava", "is": "worried" }` | A character's face changes. Moods: `calm`, `happy`, `proud`, `worried`, `surprised`, `sleepy`, `sad`, `determined`, `impatient` (fidgets), `frozen` (goes still and icy: a stuck program). Happy, proud and surprised also make it jump. |
| `count` | `{ "count": "clock", "to": 12, "seconds": 3 }` | A counter rolls to a number. |
| `segment` | `{ "segment": "gantt", "length": 2, "text": "A", "color": "orange" }` | The next segment grows along a timeline. |
| `emit` | `{ "emit": "bo", "text": "♪", "times": 4, "seconds": 3 }` | Little symbols float up from a character or thing: notes from a music player, `?` from someone confused, `zz` from someone waiting. |
| `tag` | `{ "tag": "ava", "text": "1 ms", "color": "yellow" }` | Change the text on a character's tummy, flashing a colour. `"text": null` removes it. |
| `enqueue` | `{ "enqueue": "ready", "who": "ava" }`, `{ "enqueue": "jobs", "row": ["A", "1 ms"] }` | A character walks to the back of a line, or a new row slides into the first empty row of a table. |
| `dequeue` | `{ "dequeue": "ready", "to": "cpu" }`, `{ "dequeue": "jobs" }` | The front character leaves (to a spot, `wait`, or off stage) and everyone behind steps forward. For a table, the top row leaves and the rows below move up. |
| `move` (characters) | `{ "move": "bo", "to": "cpu" }` | A character hops to a spot, `wait`, or a place like `tlb.beside[0]`. |
| `headline` | `{ "headline": "Who gets the CPU?", "color": "pink", "seconds": 2.5 }` | Giant words that slam onto the screen. Use one in the hook, and at most two more in the lesson. |
| `burst` | `{ "burst": "ava" }` | Confetti from a thing: a job done, a right answer. |
| `host` | `{ "host": "wave", "say": "Hi! I'm Bit." }` | Bit, the host robot in the corner, reacts. Acts: `wave`, `point`, `think`, `cheer`, `wow`, `nod`, `away`. Optional `say`: a speech bubble of up to 40 characters. |

## Vivid lessons

A viewer decides in the first seconds whether to keep watching, so the checker insists:

1. **The hook is something happening, not words.** The first scene needs at least 3 actions that visibly change things (`move`, `put`, `enqueue`, `dequeue`, `count`, `segment`, `emit`, `mood`, `burst`, ...). Act out the situation the narration describes, so the picture makes the viewer curious before the explanation starts.
2. **Something changes on every sentence.** Every sentence needs at least one beat.
3. **Bit appears 2–7 times**: reactions at the surprising moments and the end, never repeating the narration. At most 3 headlines in all; a headline is optional, and best kept for the one question the lesson answers.

Make the characters feel things that teach: a process waiting too long looks `impatient`, a stuck one goes `frozen`, one that finishes looks `proud` and gets a `burst`. Keep the same colour for the same character all lesson.

A short example on a different topic (a printer queue). The hook acts out the problem before naming it:

```json
{ "style": "vivid",
  "objects": [
    { "id": "kai", "type": "character", "name": "Kai", "color": "orange", "tag": "5 pg" },
    { "id": "mo", "type": "character", "name": "Mo", "color": "teal", "tag": "1 pg" },
    { "id": "queue", "type": "line", "title": "Print queue", "members": ["kai", "mo"], "size": 3 },
    { "id": "printer", "type": "spot", "title": "Printer", "color": "yellow" } ],
  "beats": [
    { "line": "hook.0", "do": [ { "focus": ["queue", "printer"] }, { "dequeue": "queue", "to": "printer" }, { "mood": "mo", "is": "impatient" } ] },
    { "line": "hook.1", "do": [ { "emit": "mo", "text": "?", "times": 3 }, { "headline": "Why is Mo still waiting?", "color": "pink" } ] },
    { "line": "first.0", "do": [ { "mood": "kai", "is": "determined" }, { "host": "think", "say": "Five pages first..." } ] },
    { "line": "first.1", "at": 0.5, "do": [ { "tag": "kai", "text": "0 pg", "color": "green" }, { "mood": "kai", "is": "proud" }, { "burst": "kai" } ] },
    { "line": "first.2", "do": [ { "move": "kai", "to": "wait" }, { "dequeue": "queue", "to": "printer" }, { "host": "point", "say": "Finally, Mo's turn!" } ] }
  ] }
```

## Good storyboards

- **Show, then say.** Start a movement as its sentence starts (`at` 0–0.3), so the eye arrives as the word does.
- **One new thing at a time.** Focus on what the sentence is about, and hide what's finished.
- **Numbers come from the lesson.** Every value on screen must match the script and the facts it was checked against.
- **End with a diagram** that sums up the lesson in 2–4 rows.

## The pro look (`"style": "pro"`)

A pro storyboard has no objects or beats. It names a hand-written visual module and fills in its data, so a model only chooses a few numbers:

```json
{ "style": "pro", "module": "cpu-scheduling",
  "data": { "processes": [{ "id": "P1", "burst": 7 }, { "id": "P2", "burst": 2 }, { "id": "P3", "burst": 4 }],
            "quantum": 3, "switchCost": 1, "tinyQuantum": 0.5, "realQuantum": [10, 100], "realSwitchUs": 10 } }
```

- `module`: `"cpu-scheduling"` (the only one so far). Its scenes, in order: `hook`, optional `basics`, `problem`, `idea`, `demonstration`, `compare`, `twist`, `payoff`, `recap`. Use `acts` to map them when scene ids differ.
- Every keyword in `lesson.json` gets a small box with its meaning when it is first said. There is no `terms` list.
- `clocks` (optional): `[scene, sentence, fraction, milliseconds]` keys that tie the simulated clock to the words. Without them, the clock is spread over the scene that tells it.
- `src/procheck.mjs` checks the data, and checks that the narration says the numbers the simulation computes (each burst, the quantum, each finishing time, the four averages).
- Look: pitch black, white type, Okabe-Ito colour-blind-safe colours (no blue), Georgia titles and Bahnschrift labels, flat shapes with no glows.
