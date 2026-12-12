# Roadmap (13 Dec 2026)

Goal: a student types a topic, or pastes their notes, picks their level, and gets a professionally animated explanation they can watch, download and revisit.

## What already works and is reused

| Part | File | Reused as |
|---|---|---|
| Gemini client with answer cache, retries, model fallback | `src/gemini.mjs` | as is |
| Script rules (sentence length, hook, keywords said aloud, quiz) | `src/lessoncheck.mjs` | as is, for every lesson |
| Voice (Kokoro, local, free) + exact sentence timings | `scripts/narrate.mjs` | as is |
| Captions, keyword boxes with meanings, the black "pro" look | `src/pro.mjs` | its look, copied into the new scene kinds |
| Live playback page (no render needed to watch) | `src/live.mjs` | extended to the new scene kinds |
| MP4 export with WebCodecs in Edge, about 60 s per lesson | `scripts/render.mjs` | as is |
| Local web app: jobs, progress, player, quiz, saved progress | `scripts/web.mjs`, `web/` | extended |
| CPU-scheduling module (code-computed schedules) | `src/pro.mjs`, `src/scheduling.mjs` | kept for the CLI and the iPhone app |

## The main bottleneck, and the answer

Until now every topic family needed a hand-written animation module, so only CPU scheduling worked. The answer is a fixed set of **scene kinds** drawn by code: labelled diagram, process flow, cycle, comparison, formula with a worked example, chart, timeline, gears, forces, neural network, list. The model only chooses kinds and fills in short labels and numbers, as JSON. A checker rejects anything outside the format, so model output is never run as code. Where the physics or maths can be computed, code computes it (gear speeds from tooth counts, net force, the formula's example), so the picture can't contradict itself.

## Phase 1: core product (now)

Essential for the first release:
- Topic input, optional pasted notes, academic level (Beginner, Class 11, Class 12, University, Advanced).
- One generator for any subject (`scripts/make.mjs`): write, check, fix; at most 5 Gemini calls, usually 3.
- Validation before the voice: rule checks, scene checks (each sentence shows what it talks about), arithmetic of worked examples, then an AI examiner for facts, terms, level fit, omissions and, with notes, faithfulness to them.
- Narration, live playback as soon as the voice is ready, MP4 rendered in the background, MP4 and transcript downloads.
- Progress the student can read: the real step, and its time.
- Measured times for real topics in three different subjects. The 5-minute target is a measurement, not a promise.
- Same topic, level and notes again: the saved lesson is offered instead of a new one.

## Phase 2: better learning (after Phase 1 is reliable)

PDF and PowerPoint upload (text extraction), video length choice (2-3, 4-6, 8-12 minutes), language, subtitle file in the player and the MP4, history page, regenerating one scene (scenes are already separate in the storyboard and the timing file), stronger validation (a second examiner, source links).

## Phase 3: platform

Accounts, learning history, recommendations, many users at once (job queue, a server with a GPU or CPU workers for voice and render), hosting. Hosting needs a plan for the Gemini key and costs before anything is spent.

## Risks

- **Free-tier limits.** Gemini's free quota per day caps how many lessons can be made; each lesson uses 2-5 calls.
- **Quality of AI judgement.** The examiner is itself a model; lessons stay marked "not yet reviewed by a person".
- **Pasted notes go to Google's free tier**, which may use them to improve its products. The page says so.
- **Time.** Measured so far: about 3-4 minutes of Gemini, about 1 minute of voice, about 1 minute of MP4 rendering for a 2.5-minute lesson on this laptop.
- **Scene kinds have limits.** A topic that needs a picture no kind can draw gets the nearest kind (a diagram or a list). New kinds are added where tests show gaps.
