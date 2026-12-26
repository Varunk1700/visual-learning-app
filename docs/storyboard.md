# The storyboard format

Every lesson's `storyboard.json` uses the pro look. The older 3D looks (classic, vivid, studio) and their beat-by-beat format were removed on 13 Dec 2026; the last version that had them is the git tag `before-cleanup`.

A pro storyboard has no objects or beats. It names a hand-written visual module and fills in its data, so a model only chooses a few numbers:

```json
{ "style": "pro", "module": "cpu-scheduling",
  "data": { "processes": [{ "id": "P1", "burst": 7 }, { "id": "P2", "burst": 2 }, { "id": "P3", "burst": 4 }],
            "quantum": 3, "switchCost": 1, "tinyQuantum": 0.5, "realQuantum": [10, 100], "realSwitchUs": 10 } }
```

- `module`: `"cpu-scheduling"` (the only one so far). Its scenes, in order: `hook`, optional `basics`, `problem`, `idea`, `demonstration`, `compare`, `twist`, `payoff`, `recap`. Use `acts` to map them when scene ids differ.
- Every keyword in `lesson.json` gets a small box with its meaning when it is first said. There is no `terms` list.
- `clocks` (optional): `[scene, sentence, fraction, milliseconds]` keys that tie the simulated clock to the words. Without them, the clock is spread over the scene that tells it.
- `src/procheck.mjs` checks the data, and checks that the narration says the numbers the simulation computes (each burst, the quantum, each finishing time, the four averages). It also rejects numbers that don't belong: each scene has a set of allowed values, "P2 finishes at five" must be true of P2, and a sentence about one method can't quote the other's averages.
- Look: pitch black, white type, Okabe-Ito colour-blind-safe colours (no blue), Georgia titles and Bahnschrift labels, flat shapes with no glows.
