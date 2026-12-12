# Visual Learning App: project knowledge (handoff, 12 Dec 2026)

This is everything learned so far while building the lesson-video generator. It is meant for the Claude working in the real project folder. Read it before changing anything.

---

## 1. The project in one paragraph

This is an iPhone app of short (about 2-minute) animated lessons for **Class 11, Class 12 and university students**, starting with computer science topics such as OS scheduling and memory. Each lesson goes through the same pipeline:

1. **Topic** goes in.
2. **Gemini** (free tier) writes the script and storyboard.
3. **Local Kokoro TTS** voices it.
4. **Three.js**, in a hidden Edge window, renders it frame by frame.
5. **ffmpeg** makes a 1080p30 H.264 MP4.
6. The **iPhone app** plays it, with a quiz.

Repo: `lesson-video/`, remote https://github.com/Varunk1700/visual-learning-app.

### Owner constraints (fixed)
- No Mac. iPhone 15 on iOS 18. The iPhone build uses a **GitHub Actions macOS runner**, and the app is installed with **Sideloadly**.
- **$0 budget.** Free tiers only. Ask before anything that could cost money, before installing software, and before enabling new permissions.
- **MVP deadline: 25 Dec 2026.** About 7–15 hours a week. No Swift experience, so keep the Swift simple and explained.
- **At most 5 Gemini calls per video** (the owner's rule, 12 Dec). Cached answers don't count.

---

## 2. Visual direction (decided)

The research brief for this project says:
- **No** cartoon characters, mascots, talking avatars, animated presenters, childish backgrounds, decorative clutter or generic slides.
- It must look grown-up and precise for Class 11, Class 12 and university students.
- Study reference videos for **technique only**. Never copy shots, scripts, narration, assets, branding, music or distinctive compositions.

There are three looks (`"style"` in `storyboard.json`):

| style | What it is | Use |
|---|---|---|
| (none) / `classic` | Light, sentence captions; the first lesson (TLB miss) | Legacy |
| `vivid` | Dark studio stage, block creatures **with faces and moods**, **Bit the host robot**, confetti | Superseded by the brief; kept as an option |
| **`pro`** | **Default from 12 Dec (owner's verdict: studio still looked childish).** One steady dark background, a CPU chip, PCB cards, Gantt charts, a quantum timer, a context-switch diagram, a useful-work plot. No characters at all. Drawn on one 2D canvas by `src/pro.mjs`; the storyboard only names a module (`cpu-scheduling`) and fills in data, sentence-timed clocks and key terms (`src/procheck.mjs`). Numbers come from `src/scheduling.mjs` and are tested against the narration. | All new lessons |
| `studio` | Previous default. The vivid stage, counters, timelines, word-by-word captions and sound, but **faceless labelled blocks**. No host, no confetti, no face moods. Steady headlines (no tilt or wobble), centred captions. | Superseded by pro |

Studio rules, enforced by `src/storyboard.mjs`:
- `host` and `burst` are not allowed.
- `mood` is only `calm`, `impatient` (the block fidgets) or `frozen` (it goes still and icy).
- `emit` is only for signs that carry meaning, such as `?`, `!` or a number. No music notes, no `zz`.

The owner originally asked for characters, colour and reels-style hooks, and then gave the no-mascot brief. **Studio is the reconciliation.** It has colour, motion and strong hooks, but no cartoon faces. Confirm with the owner if this is ever in doubt.

---

## 3. Commands

```
npm test                                                          # 44 tests; all pass
npm run web                                                       # the local web app: http://127.0.0.1:4321
node scripts/generate.mjs --topic "..." --id my-id [--calls 5]    # refuses topics no visual module can teach
node scripts/narrate.mjs --lesson my-id                           # Kokoro voice + timing.json (local, free)
node scripts/render.mjs --lesson my-id --at 2.5,10,40             # PNG stills in out/ for checking
node scripts/render.mjs --lesson my-id [--clean]                  # MP4 (WebCodecs in Edge); --clean has no captions
npm run app                                                       # copy lessons into the iOS app
```

**Always look at stills before a full render.** That is how framing bugs get caught.

**Render speed (measured 12 Dec, Intel Iris Xe).** Pro lessons are encoded to H.264 inside Edge with WebCodecs on the GPU; ffmpeg only adds the sound. The 2:19 round-robin video takes **57 s** this way. The old screenshot path (removed with the 3D looks) took about 4.8 minutes for this lesson. Use `--until 20` for timing tests. The WebCodecs stream is full-range, so it is tagged full-range; tagging it limited-range crushed the blacks.

**Speed plan for the product (owner: a student must get a lesson in a few minutes).** The biggest win is not rendering an MP4 at all: the iPhone app plays `pro.mjs` live in a web view from `lesson.json` + `storyboard.json` + the voice file, so generation is only Gemini plus Kokoro (about 2-4 minutes). MP4s stay for sharing and the portfolio.

---

## 4. The generator: 5-call design (`scripts/generate.mjs`)

| Call | Who | Does |
|---|---|---|
| 1 | Writer | Studies the topic (objective, core idea, naive approach and how it fails, misconceptions, surprising facts, a worked example) **and** invents 6 openings in at least 4 styles |
| 2 | Judge (a different model) | Scores every opening against the hook rubric; flags generic ones |
| 3 | Writer | Story plan (each scene has one job, plus a "leadsInto" question) **and** the script, in one JSON |
| 4 | Judge | Fact check (recomputes the numbers) **and** story review, in one pass |
| 5 | Writer | Applies every fix (rules, facts, story) **and** writes the storyboard |

- The local rules (`src/lessoncheck.mjs`, `src/storyboard.mjs`) cost nothing.
- A small local repair step moves beats that point past a scene's last sentence back to that sentence. It also gives any sentence with no beat a "keep the focus" beat.
- If the result still breaks a rule after call 5, the run **stops and saves drafts** to `out/drafts/<id>-*.json`, rather than spend a 6th call. Fix the drafts by hand, or rerun with `--calls 6`.
- **Expect that in practice.** On the first run, call 5's storyboard failed 10 checker rules, and I rewrote it by hand.

### Gemini facts learned the hard way
- **Free tier: about 20 requests per day, per model, per project.** The limit resets on Google's daily boundary; the reset showed as about 10 hours away at 12 Dec midday IST.
- On 12 Dec, `gemini-3.8-flash`, `gemini-4-hydrogen`, `gemini-3.7-flash`, `gemini-flash-latest` and `gemini-4-neon` ran out.
  - Still free and working: `gemini-3.6-flash`, `gemini-3.5-flash`, `gemini-3-flash-preview`, `gemini-3.1-flash-lite` and `gemini-3.5-flash-lite`.
  - `gemini-2.5-*` gives a 404 for this key.
  - `gemini-pro-latest`, `gemini-3.1-pro-preview` and `gemini-4-carbon` hit the free tier's daily input-token limit.
  - To test a model cheaply, send a one-line `generateContent` and read `error.details[].violations[].quotaId`.
- `gemini-3.5-flash` appears to be served by `gemini-3.6-flash` (`modelVersion` came back as 3.6). So the "different judge" may not really be different. Prefer a judge from another family when quota allows.
- Pick models per run with `GEMINI_MODEL=...` (writer) and `GEMINI_JUDGE_MODEL=...` (judge).
- `src/gemini.mjs` behaviour:
  - Retries 503/500 and per-minute 429s up to 4 times.
  - A **per-day** 429 (`quotaId` contains `PerDay`) now **fails at once**, or switches to the fallback model, instead of looping 90-second waits.
  - A 400 now prints its details and the request size. One unexplained `400 INVALID_ARGUMENT` happened on a "fix" call; watch for it.
  - **Answer cache:** `out/cache/gemini/<sha256 of request>.json`. The same request returns the saved answer whichever model gave it, so a rerun after a crash is free. `GEMINI_CACHE=""` turns it off.
- The free tier may use what you send to improve Google's products. Send only topics and public material.
- The key is in the `GEMINI_API_KEY` environment variable. Never print it, log it or write it to a file.

---

## 5. Lesson rules (what the checker enforces)

**Hook**
- 1–4 sentences, at most 40 words, 5–15 seconds.
- No greeting or "Today", "In this video", "Have you ever wondered", "Let's dive in", "Imagine a world", "fascinating".

**Sentences:** at most 21 words, each ending in `.`, `?` or `!`.

**Scenes**
- 3–8 scenes. The first has id `hook` and the last has id `recap`.
- Ids are short and lowercase. Titles are up to 30 characters; visuals up to 600 characters.

**Script**
- About 230–310 spoken words. Numbers are written as words the voice can read, with no symbols.
- 6–12 keywords, and **every keyword must actually be said in the narration**. A hand edit to the hook once broke this.
- Simplifications: up to 6, each up to 140 characters.
- The source must be a real textbook or official documentation.
- The quiz has 3 options and exactly one correct answer, each with feedback.

Craft guide: `docs/craft.md`. It comes from Gemini studying the openings of 7 videos (3Blue1Brown ×3, Veritasium, Primer, TED-Ed, Kurzgesagt); the notes are in `docs/research/openings.json`.
- **Hook styles:** failure demo, contradiction, counterintuitive fact, visual mystery, thought experiment, real-world problem, scenario.
- **Lesson shape:** hook → problem → key idea → demonstration → twist → payoff (answers the hook, pointing back to its picture) → takeaway.
- **Judge anchors:** 3–4 is "AI classroom video", 7 is "good", 8–9 is "strong YouTube channel".

The owner's main complaint about the first round-robin video (1:40, 9.3 s hook) was that **the hook was bad**: words over a still picture, generic. The checker now requires **at least 3 visible motion actions in the hook scene**.

---

## 6. Removed on 13 Dec: the 3D looks

The classic, vivid and studio 3D looks (`engine.mjs`, `kit.mjs`, `characters.mjs`, `sfx.mjs`, the beat-by-beat storyboard and its checker, three.js) were removed when the owner asked to cut over-built parts. Only the pro look is drawn now. The last version with them is the git tag `before-cleanup`. The TLB lesson keeps its finished video in the app; `app-assets.mjs` reuses `ios/Lesson/Resources/tlb-miss.mp4` because the lesson can no longer be rendered.

---

## 7. Reference research (pilot of 3 videos)

The full notes are in `reference_library/PILOT_SHOT_BY_SHOT.md`, in the research session's folder.
- **Method:** TwelveLabs Jockey shot lists, checked against frame contact sheets in a browser.
- **Videos:** Animagraffs, "How a Car Engine Works"; ScienceClic, "Birth of a Black Hole"; Branch Education, "How do CPUs Work?".

**Patterns to reuse (technique only):**
1. Show the whole system first, then the parts.
2. One colour per concept, kept all video.
3. Change render style to signal a new subsystem or level of abstraction.
4. Ghost and isolate the part being discussed.
5. **A parameter sweep with a live readout.** This is the most transferable technique, and it's how the round-robin quantum counter is used.
6. Annotation overlays on simulations.
7. Counters and progress bars.
8. Analogies with explicit limits.
9. Labels appear as the noun is spoken.

**Tools:** only Animagraffs → Blender is a confirmed credit. Everything else is visual inference. Don't claim which software a creator used.

**Jockey errors found by checking frames:** wrong timestamps, truncated labels, a hallucinated accretion disk, and paraphrased narration presented as a quote. **Always verify AI video analysis against frames.**

**Still to do:**
- The owner's full reference link list is still missing.
- Five reference-library documents remain to write: analysis, techniques, style bible, storytelling guide and generation architecture.

---

## 8. Current state of the round-robin lesson (12 Dec)

- **Generated in 5 calls**, with `gemini-3.6-flash` writing and `gemini-3.5-flash` judging; the judge was served by 3.6.
- **Chosen hook**, a counterintuitive fact that scored 8.0/10: "Giving every task a smaller time slice makes response time feel faster. But shrink it too far, and the total work completed drops toward zero. Why does making slices smaller eventually stop real work?"
  - I trimmed it by hand from 41 to 34 words, and changed "plummets to zero" to "drops toward zero".
- **Story score:** 7.2/10, under the bar. The weak points were "every scene needed" and "no filler". The hook is about the quantum trade-off, while the middle teaches FCFS vs RR. It works as a setup and payoff, but it's the weakest part.
- **Facts I verified by hand:**
  - Ava 7 ms, Bob 2 ms, Carl 4 ms with a 3 ms quantum: Bob finishes at 5, Carl at 12, Ava at 13.
  - Quiz: a 0.5 ms turn with a 1 ms switch means about 67% of the time is overhead.
- **The storyboard was rewritten by hand.** Gemini's draft failed 10 checks: wrong verbs, an overfilled timeline, a static hook. The hand version:
  - The hook rotates the queue, then fills a "Tiny turns" timeline that is mostly grey "swap" segments while the quantum counter drops to 0.5 ms.
  - The twist completes that same timeline, and the payoff calls back to it.
- **Narration is recorded** (117.8 s), and a contact sheet of 18 stills looks right.
- **The full MP4 render was stopped before it finished.** Run: `node scripts/render.mjs --lesson round-robin && node scripts/render.mjs --lesson round-robin --clean`. The old `out/round-robin.mp4` is the previous version.
- **Nothing is committed.** The working tree has the studio look, the 5-call generator, the Gemini cache and fail-fast handling, the craft guide, the research, `src/quality.mjs` and the new round-robin lesson, all on top of commit `92eb276`.

---

## 8b. 12 Dec, later: round-robin redone in the pro look

- The owner rejected the studio version as childish and asked for a professional explainer (Branch Education, 3Blue1Brown, ScienceClic, Animagraffs as references for technique only).
- The script was revised by hand: process IDs P1-P3 instead of names, a response-time comparison (FCFS 5.3 ms vs RR 2.7 ms average; completion 9.7 vs 10.0), and real-system values (quantum 10-100 ms, switch under 10 microseconds; Silberschatz 10th ed., 5.3.3). 8 scenes, 315 words, 2:19.
- `out/round-robin.mp4` and `out/round-robin-clean.mp4` are the pro versions. The old studio storyboard is saved as `out/round-robin-storyboard.studio.json`.
- No music in pro yet (voice only); a quiet ambient bed is an option.
- `scripts/generate.mjs` still writes studio storyboards. Next: have it write pro storyboards (module data, clocks, terms). That is far less for Gemini to get wrong, so it should also cut failed call-5 storyboards.

## 8c. 12 Dec, night: owner feedback on the pro look, and the generator switched to it

- Owner: "far better". From now on: pitch-black (or plain-white) background; no blue, glows or fonts that look AI-made; a small box explaining every keyword when it is said (e.g. "overhead"); start every lesson from the basics of the topic; easier script.
- Done: black background, Okabe-Ito palette, Georgia + Bahnschrift, flat shapes; automatic keyword boxes from `lesson.keywords`; an optional `basics` scene (one PCB card explained); automatic clocks.
- `scripts/generate.mjs` now defaults to `--style pro`. Call 1 also picks the worked example's numbers; code computes the schedules (`factSheet` in `src/scheduling.mjs`) and gives them to the writer and the judge, so the model never does the arithmetic; the storyboard is built locally; call 5 runs only if there is something to fix. The pro module fixes the story shape (9 scenes), so it only fits CPU-scheduling topics: a new topic needs a new module.

## 8d. 12-13 Dec, night: app MVP building blocks (branch `app-lesson-list`)

- Owner watched both new videos: the generated cpu-scheduling one is "far better" than the hand-written round-robin one.
- `scripts/app-assets.mjs --lessons a,b` copies lessons into `ios/Lesson/Resources/` as `<id>.json` + `<id>.mp4` + `catalog.json` (flat, because Xcode copies resources flat). Videos are re-encoded with x264 CRF 26 at about a quarter of the size, with no visible change. `npm run app` uses tlb-miss and cpu-scheduling.
- The app opens on a lesson list (`LessonListView`). "Watched" (reached the last 3 s) and "quiz passed" are saved on the phone in UserDefaults (`ProgressStore`), with a reset button. The narration pauses when you go back.
- `tests/app-assets.test.mjs` checks every field the Swift code decodes (replaces `tests/app.test.mjs`).
- Built on GitHub's Mac runner from the branch (`gh workflow run ios.yml --ref app-lesson-list`), because the workflow only builds `main` on its own. Built successfully on 13 Dec (run 48901007995, .ipa 7.4 MB, no Swift warnings). Not merged into main: the owner reviews it first.

## 8e. 13 Dec: live playback (branch `live-playback`, on top of `app-lesson-list`)

- `src/live.mjs` writes one self-contained HTML page per pro lesson: `scheduling.mjs` and `pro.mjs` are pasted in (imports and `export` removed) and the lesson, timing and storyboard are embedded, because a web view on a file:// page cannot load module files. The page draws the frame for the audio's current time on every animation frame and is driven by `window.live` (`play`, `pause`, `seek`). It reports `{ t, playing, ended }` to `webkit.messageHandlers.live`.
- `npm run app` now ships cpu-scheduling live (`<id>.html` 59 KB + `<id>.m4a` 1.7 MB) instead of a 4.7 MB video. A live lesson needs only Gemini + Kokoro: no render, no encode.
- In the app, `PlayerModel` plays either an AVPlayer video or a WKWebView live page; live lessons get a play button and a scrubber. Captions, chapters and the transcript work the same for both.
- Built on GitHub's Mac runner on 13 Dec (run 48948059053, .ipa 4.9 MB, no Swift warnings).
- Tested in Edge from file:// at 844x390: no errors, 61 frames a second, frames match the video. Audio took about 0.9 s to start in headless Edge. Not yet tried on an iPhone: fonts fall back from Bahnschrift to the system font there, and whether a web view's audio ignores the silent switch is unverified.
- The Gemini answer cache was already on by default (`out/cache/gemini`, set in `generate.mjs`); a rerun of the same topic replays saved answers for free until a prompt changes.

## 8f. 13 Dec: cleanup, then the local web app

- Owner asked to delete merged branches and over-built parts, then start a local web app first (the iPhone app later). Branches `app-lesson-list` and `live-playback` deleted after merging; 3D looks removed (section 6).
- `npm run web` (`scripts/web.mjs`, page in `web/`): type a topic, watch the six steps, then watch the lesson live in the browser with captions, chapters, keywords, transcript and quiz; progress in localStorage. Old video lessons (tlb-miss) play as video.
- Safety: listens on 127.0.0.1 only (ask the owner before opening it to the phone over Wi-Fi); the key stays in the server; one job at a time; requests from another site are refused; the topic is passed to `generate.mjs` without a shell; lesson ids are checked; a new lesson never overwrites an old one.
- `moduleFor(topic)` in `procheck.mjs` refuses topics no visual module can teach, before any Gemini call (the generator checks it too).
- The live page also reports its time to a parent page (`postMessage`), so the web page reuses `src/live.mjs` unchanged otherwise.
- First real run from the web page (13 Dec), topic "How the time quantum changes Round-Robin response time": all 5 calls used in 6.4 minutes (76, 60, 113, 18, 105 s; one 503 retry), then **stopped**: narration 367 words, over the 360 limit. Facts check found 1 error, story 5.6/10. Drafts in `out/drafts/how-the-time-quantum-changes-round-robin-*.json`. The voice step and the "Ready" screen of the web app have not run yet for a new lesson.

- Why it failed: call 4's story review asked for changes the module cannot make (cut the basics scene, merge scenes), and call 5 applied everything without knowing the length, so the script grew past the limit. Fix (13 Dec): call 4 is told the 9 scenes and the pictures are fixed (word changes only, at most 5 mustFix); call 5 is told the current word count per scene and the 260-340 limit, and that fact and rule fixes come before story fixes.
- **Second run from the web page (13 Dec), after that fix: worked end to end in 5 min 30 s** (topic "Why First-Come First-Served makes short jobs wait so long" -> `lessons/why-first-come-first-served-makes-short`, 2:37, 143 s estimated; facts: no errors; hook 4.7, story 5.9 out of 10, both under the bar; one 503 retry). The Ready screen, playback, captions, chapters and seeking were checked in the browser.
- Known limit: the cpu-scheduling module always tells the same FCFS-versus-Round-Robin story with the same three processes, whatever the CPU-scheduling topic. The second run's hook talked about switching overhead, not about short jobs waiting. Topic fit and story scores are the weak spots now.
- Lesson ids are built from whole words, at most 40 characters (the first run's id ended in a hyphen).

## 9. Next steps (in order)

1. Story quality within 5 calls: hooks score 4.7-6.5 and stories 5.6-5.9, under the 7.5 bar. Ideas: give call 1 the topic's own angle (the module's scenes say what is shown, the narration can still lead with the student's question); show the judge's critique of the chosen hook to call 3 more strongly.
2. With the owner's OK: let the phone open the web app over home Wi-Fi (listen on the LAN address, with a simple code so only the owner can start lessons).
3. Optional "Download video" button: renders the MP4 on request (about 1 minute more), for sharing.
4. Later: host the web app publicly (needs a plan for the Gemini key and costs: owner decision).

---

## 10. Claude Code setup on this PC (affects every project)

- The user's `~/.claude/settings.json` has:
  - a **PreToolUse install gate** (`~/.ai-security/scripts/install_gate.py`): CRITICAL/HIGH findings are denied; MEDIUM, LOW and incomplete scans ask first;
  - a **SessionStart async rescan** (`rescan.py`).
- SkillSpector v2.13.9 is installed at `~/.ai-security/tools/skillspector`, and its MCP server is registered in `~/.claude.json`.
- The full audit is in `~/.ai-security/audit/2026-12-11/`, and backups are in `~/.ai-security/backups/2026-12-11/`.
- 28 CRITICAL/HIGH and 24 MEDIUM findings still need triage. Nothing has been removed.
- If an install is blocked unexpectedly, the gate is why. Don't bypass it.
