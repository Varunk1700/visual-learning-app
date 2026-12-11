# Visual Learning App

Short 3D animated lessons with narration, captions and a quiz, played offline in a native iPhone app.

The first lesson is **"A TLB miss is not a page fault"**, from a first operating systems course. It follows one memory address through the three cases a student must tell apart:

| Case | What happens | Example in the video |
|---|---|---|
| TLB hit | The answer is already in the TLB | 2A7C → 5A7C |
| TLB miss | Check the page table, save the answer in the TLB, try again | 8A7C → 6A7C |
| Page fault | The page is on disk: the operating system loads it, updates the page table, tries again | EA7C → DA7C |

Length: 1:40. Made entirely on a Windows PC, for $0.

## How it works

```
lessons/<id>/lesson.json ──► Kokoro voice ──► audio + timing.json (when each sentence starts)
lessons/<id>/storyboard.json ──► checker ──► engine: Three.js scene, seekTo(t) ──► Edge, frame by frame ──► ffmpeg ──► MP4
                                                                                                              │
                                                                   iPhone app (SwiftUI, offline) ◄────────────┘
```

- **A lesson is data, not code.** `lesson.json` holds the script, keywords, simplifications and quiz. `storyboard.json` says what the animation shows on each sentence, in a [small fixed vocabulary](docs/storyboard.md): show, focus, move, scan, highlight and so on. The engine decides layout, motion and camera. This is what lets an AI write new lessons safely: the checker rejects anything outside the format, and nothing it writes is ever run as code.
- **The picture can't disagree with the maths.** For the TLB lesson, `src/memory.mjs` implements address translation (following OSTEP figures 21.2 and 21.3). Tests check that the script and the storyboard show exactly the numbers it computes.
- **Animation follows the voice.** The voice is recorded first. `scripts/narrate.mjs` measures when each sentence starts, and every movement is cued to those times. Change a line, re-record, and the animation retimes itself.
- **Deterministic rendering.** The scene is a pure function of time, so each frame is drawn exactly, in a hidden Edge window, then encoded to H.264.
- **Built to hold attention, without getting in the way of learning.** New lessons use the vivid style: a hook in the first five seconds, characters with names and moods (a process waiting too long looks worried, one that finishes celebrates), Bit the host robot reacting in the corner, word-by-word captions, and sound cues with a soft music bed that ducks under the voice. Every effect marks a teaching moment, because decoration that competes with the content makes people learn less (Mayer's coherence principle). The checker enforces the hook and that something changes on every sentence.
- **The app is plain SwiftUI.** It has a video player, a caption under the video with keywords in bold, chapters, a tap-to-replay transcript, keywords and a quiz. Everything ships inside the app, so it works offline.

## Run it (Windows, macOS or Linux)

Needs Node.js 22+ and Microsoft Edge.

```
npm install
npm test           # rules, script, speech and app data checks
npm run narrate    # record the voice (downloads the free Kokoro model, about 310 MB, once)
npm run render     # out/tlb-miss.mp4 with captions, out/tlb-miss-clean.mp4 without
npm run app        # copies the clean video and lesson data into ios/Lesson/Resources
npm run stills -- 12,40,80   # contact sheet of chosen moments, for checking
```

Every script takes `--lesson <id>` for a lesson in `lessons/` other than `tlb-miss`. Open `src/index.html?lesson=tlb-miss` through any local web server to scrub a lesson in the browser.

## Writing a new lesson with AI

```
npm run generate -- --topic "Round-robin CPU scheduling"
```

This uses Google's Gemini on the free tier, with no billing, so it costs nothing. Get a key at Google AI Studio and store it as the environment variable `GEMINI_API_KEY` on your own machine. Never put it in a file in this repo. Free-tier requests may be used by Google to improve its products, so send topics only, never private notes.

The generator works in three checked steps, and nothing the model writes is ever run as code:

1. **Script.** Gemini writes `lesson.json`. `src/lessoncheck.mjs` enforces the house rules: short sentences, every keyword actually spoken, one correct quiz answer, a recap at the end, and no symbols the voice can't read. Any problems go back to Gemini to fix.
2. **Fact check.** A second Gemini call reviews the lesson as a strict examiner. Errors go back to fix, and anything it still flags is saved in the lesson for a person to judge.
3. **Storyboard.** Gemini writes `storyboard.json` from [the format guide](docs/storyboard.md). The storyboard checker rejects anything outside the format, with messages that go straight back to Gemini.

Each run saves `generation-log.json`, recording the model, time and tokens. A generated lesson is marked `humanReview: "not yet"` until a person has read it.

## The iPhone app without a Mac

1. Pushing to `main` runs `.github/workflows/ios.yml` on GitHub's free macOS machines. XcodeGen makes the Xcode project from `ios/project.yml`, and the app is built unsigned.
2. Download `VisualLearning-ipa` from the workflow run.
3. On Windows, install it with [Sideloadly](https://sideloadly.io) and a free Apple ID. It is signed for your phone and must be reinstalled every 7 days.

Needs iOS 17 or later.

## Simplifications

To keep the lesson short, it assumes:

- 16-bit addresses and 4 KB pages
- the processor, not the operating system, handles TLB misses
- there is always a free memory frame and a free TLB slot
- every address is one the program may use
- while handling the page fault, the operating system also puts the new translation in the TLB, so the retry is a hit. OSTEP (section 21.3) mentions this as an option; otherwise the retry first takes one more TLB miss.

## Credits and honesty

- Facts: *Operating Systems: Three Easy Pieces* by Remzi and Andrea Arpaci-Dusseau, chapters 18, 19 and 21.
- Voice: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0), voice `af_heart`, run with [kokoro-js](https://github.com/hexgrad/kokoro) (Apache 2.0). The narration is synthetic.
- 3D: [three.js](https://threejs.org) (MIT). Frame capture: [playwright-core](https://playwright.dev) (Apache 2.0). Encoding: [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static) (GPL 3.0 or later; used as a tool, not shipped in the app).
- App build: [XcodeGen](https://github.com/yonaskolb/XcodeGen) (MIT). The unsigned-build-on-GitHub approach was learned from [hoangnd107/ios-swiftui-app-template](https://github.com/hoangnd107/ios-swiftui-app-template) (MIT). The workflow here is written fresh.
- Characters, Bit, sound effects and music are original, made in code for this project: the faces are drawn on a canvas and every sound is synthesised, so there are no samples to license.
- Generated lessons: script, fact check and storyboard by Google Gemini (free tier), checked by the rules in this repo; each lesson records its generation in `generation-log.json`.
- **AI assistance:** the lesson script, renderer, scene and app were written with help from Claude (Anthropic). Every fact was checked against the book, and the address rules are covered by tests.
