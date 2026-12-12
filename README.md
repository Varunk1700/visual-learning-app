# Visual Learning App

Short animated lessons with narration, captions, keyword boxes and a quiz, for Class 11, Class 12 and university students. Give it a topic and it writes, checks and voices a lesson in a few minutes. Made entirely on a Windows PC, for $0.

Lessons so far:

- **CPU scheduling: First-Come First-Served versus Round-Robin**, written by the generator. It plays live: the phone draws it while the narration plays.
- **A TLB miss is not a page fault**, the first lesson, made by hand. It ships as a video.

## How it works

```
topic ──► Gemini, at most 5 calls ──► lesson.json (script, keywords, quiz) + storyboard.json (the example's numbers)
                                          │
                      Kokoro voice ◄──────┘──► audio + timing.json (when each sentence is heard)
                                          │
          src/pro.mjs draws any moment t from these, on one canvas
             ├─► live: a self-contained page + the audio (src/live.mjs), for the app
             └─► video: Edge encodes the frames with WebCodecs (scripts/render.mjs), for sharing
```

- **A lesson is data, not code.** Each visual module (so far `cpu-scheduling`) is written by hand once. A storyboard only names the module and fills in a few numbers, so a model has very little to get wrong, and nothing it writes is ever run as code.
- **The picture can't disagree with the narration.** `src/scheduling.mjs` computes every schedule and average. The generator gives the model those numbers as a facts sheet, and `src/procheck.mjs` checks that the narration says the same ones.
- **Every keyword gets a box** with its meaning when it is first said, and every lesson starts from the basics of its topic.
- **Animation follows the voice.** The voice is recorded first; `scripts/narrate.mjs` measures when each sentence is heard, and every movement is cued to those times.

## Run it (Windows, macOS or Linux)

Needs Node.js 22+ and Microsoft Edge.

```
npm install
npm test                                  # rules, numbers, speech and app data checks
npm run generate -- --topic "CPU scheduling: FCFS versus Round-Robin"
npm run narrate -- --lesson <id>          # record the voice (downloads the free Kokoro model, about 310 MB, once)
npm run render -- --lesson <id>           # optional: out/<id>.mp4, and --clean for one without captions
npm run app                               # copies the lessons into ios/Lesson/Resources
```

## The web app (on your own computer)

```
npm run web        # then open http://127.0.0.1:4321
```

Type a topic, watch each step tick off, then watch the lesson: the animation plays live with captions, chapters, keywords, a transcript and the quiz. Progress is saved in your browser only. The server listens on this computer only and keeps the Gemini key to itself; one lesson is made at a time, and a topic no visual module can teach yet is refused before any Gemini call.

## The generator

`scripts/generate.mjs` uses Google's Gemini on the free tier, with no billing. Store your key as the environment variable `GEMINI_API_KEY` on your own machine; never put it in a file in this repo. Free-tier requests may be used by Google to improve its products, so send topics only.

1. Study the topic, pick the worked example's numbers, and invent six openings.
2. A judge model scores the openings; the best one is kept.
3. Plan the story and write the script, using the facts sheet computed by code.
4. Check the facts and review the story.
5. Apply the fixes (skipped when there are none).

The rules in `src/lessoncheck.mjs` and `src/procheck.mjs` run locally and cost nothing. Answers are saved in `out/cache`, so rerunning the same requests is free. Each run saves `generation-log.json`, and a lesson stays marked `humanReview: "not yet"` until a person has read it.

## The iPhone app without a Mac

1. Pushing to `main` runs `.github/workflows/ios.yml` on GitHub's free macOS machines. XcodeGen makes the Xcode project from `ios/project.yml`, and the app is built unsigned.
2. Download `VisualLearning-ipa` from the workflow run.
3. On Windows, install it with [Sideloadly](https://sideloadly.io) and a free Apple ID. It must be reinstalled every 7 days.

The app opens on a lesson list, saves progress on the phone only, and has captions, chapters, keywords, a transcript and a quiz. Needs iOS 17 or later.

## Credits and honesty

- Facts: *Operating System Concepts* by Silberschatz, Galvin and Gagne (CPU scheduling); *Operating Systems: Three Easy Pieces* by Remzi and Andrea Arpaci-Dusseau (TLB lesson).
- Voice: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0), voice `af_heart`, run with [kokoro-js](https://github.com/hexgrad/kokoro) (Apache 2.0). The narration is synthetic.
- Rendering: [playwright-core](https://playwright.dev) (Apache 2.0). Encoding: [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static) (GPL 3.0 or later; used as a tool, not shipped in the app). App build: [XcodeGen](https://github.com/yonaskolb/XcodeGen) (MIT).
- Generated lessons: script and fact check by Google Gemini (free tier), checked by the rules in this repo; each lesson records its generation in `generation-log.json`.
- **AI assistance:** the code, the visual module and the app were written with help from Claude (Anthropic).
- The older 3D looks (classic, vivid, studio) were removed on 13 Dec 2026; the git tag `before-cleanup` has them.
