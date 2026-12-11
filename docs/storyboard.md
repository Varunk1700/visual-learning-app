# The storyboard format

A storyboard says **what the animation shows and when**, as JSON. It never says where things are drawn or how. The engine (`src/engine.mjs`) lays everything out and moves the camera. The checker (`src/storyboard.mjs`, `check()`) rejects anything outside this format, so a storyboard can never run code.

Example: [`lessons/tlb-miss/storyboard.json`](../lessons/tlb-miss/storyboard.json).

```json
{ "objects": [ ... ], "beats": [ ... ] }
```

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

Tables and stacks stand in a row behind the front, in the order you list them. At most 4 tables and stacks in all.

Colours: `white`, `orange`, `blue`, `green`, `purple`, `dark`, `grey`. Use one colour per idea and keep it for the whole lesson. In the TLB lesson, orange is the page number, blue the offset, green the frame and purple the disk.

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
| `paint` | `{ "paint": "addr[1-3]", "color": "blue" }` | Change colour. |
| `highlight` | `{ "highlight": "pt.row[3]", "colors": ["orange", "green"], "seconds": 4 }` | Light up and lift a row or cell for a while. |
| `move` | `{ "move": "addr[0]", "to": "wait", "scale": 0.8, "arc": 0.4, "seconds": 1 }` | Fly a token or a cell to a place. |
| `put` | `{ "put": "f5", "into": "addr[0]", "arc": 2.4 }` | Fly a token into a blocks cell, replacing what was there. |
| `split` / `join` | `{ "split": "addr", "after": 0 }`, `{ "join": "addr" }` | Open or close a gap in blocks. |
| `scan` | `{ "scan": "tlb", "value": "8", "match": 4, "judge": 1, "seconds": 3.5 }` | Copies of `value` fly beside every filled row at once. After `judge` seconds, the rows that don't match fade, and the `match` row (or `null` for none) lights up. |
| `copy` | `{ "copy": "pt.row[3]", "to": "tlb.row[4]" }` | A row (or cell) flies from one table into another. Use it to fill `emptyRows`. |
| `change` | `{ "change": "pt.row[5].right", "value": "D", "color": "green" }` | Replace a cell's text, flashing a colour. |
| `verdict` | `{ "verdict": "TLB miss" }`, `{ "verdict": null }` | Big words at the top of the screen. |
| `path` | `{ "path": ["TLB", "Page table", "Disk"], "lit": 2 }` | A row of steps at the top, with the first `lit` lit. `null` hides it. |

## Good storyboards

- **Show, then say.** Start a movement as its sentence starts (`at` 0–0.3), so the eye arrives as the word does.
- **One new thing at a time.** Focus on what the sentence is about, and hide what's finished.
- **Numbers come from the lesson.** Every value on screen must match the script and the facts it was checked against.
- **End with a diagram** that sums up the lesson in 2–4 rows.
