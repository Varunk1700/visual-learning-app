# How a lesson earns attention

The writer and the judges in the generator both read this guide (`scripts/generate.mjs` sends it with every request). It comes from studying the openings of seven well-made educational videos. Gemini watched the first 75 seconds of each through the API's YouTube-link input, and its notes, in its own words, are in [`research/openings.json`](research/openings.json). The videos studied were three by 3Blue1Brown and one each by Veritasium, Primer, TED-Ed and Kurzgesagt. We study technique only: no lesson copies a video's idea, wording or look.

## What the best openings do

- **They start inside a situation, not with a topic.** The formal term often arrives late: about 70 seconds in for 3Blue1Brown's neural-network video, 35 for Veritasium, 22 for TED-Ed. By then the viewer already feels the problem the term names.
- **The picture asks the question before the words do.** In Primer, blobs act out the rules. 3Blue1Brown shows a sliding-block collision counter, with a click for every hit. If you watched with the sound off, you would still wonder what happens next.
- **They show the end, or the failure, first.** 3Blue1Brown shows the finished machine and promises to explain it. Kurzgesagt shows the naive idea and takes it apart.
- **They contrast easy and hard.** One example: you read a scrawled 3 instantly, yet a program can't. Something everyone does without thinking is shown to be secretly hard.
- **They start trivially, then escalate.** First the boring case (equal masses), then the case that breaks your intuition.
- **They name the wrong answer.** Veritasium lets the viewer's intuition fail out loud, so the right idea feels earned.
- **They jump scales.** TED-Ed compares a hard drive's read head to a jet skimming the ground at absurd speed, then shrinks that picture into a palm.

## Hook styles

Pick the one that fits the topic. Do not force a question into every lesson.

| Style | Shape | Works when |
|---|---|---|
| Failure demo | Show the obvious approach going wrong on screen | The topic exists because a simpler idea fails (scheduling, caching, locks) |
| Contradiction | Two true things that can't both be true | The mechanism resolves a paradox ("one CPU, yet everything runs at once") |
| Counterintuitive fact | A number or result that sounds wrong | There is a striking, *checkable* fact |
| Visual mystery | Something strange happens; explain it later | The animation can show an effect before its cause |
| Thought experiment | "Suppose you had to..." with a concrete task | The viewer can try to solve it themselves |
| Real-world problem | A familiar annoyance with stakes | Everyone has felt it (lag, a frozen app, a full disk) |
| Scenario | Characters in a situation with a goal and an obstacle | Agents compete for something (processes, packets, threads) |

## Rules for the hook

1. **5–15 seconds, 1–4 sentences.** The first sentence lands something concrete in under 4 seconds.
2. **Specific to this topic.** If the same opening would work for a different lesson, it is too generic.
3. **It plants one question this lesson answers**, and the ending answers it explicitly.
4. **The picture moves from the first second**, acting out the situation the words describe.
5. **No stock phrases:** "Have you ever wondered", "In this video", "Today we'll learn", "Let's dive in", "Imagine a world", "fascinating".
6. **Honest.** Simplify, but never claim something false for drama. If real systems are more complicated, the lesson says so.

## The shape of the whole lesson

Each scene has one job, answers one question, and leaves a small question that pulls into the next scene.

1. **Hook:** the situation and the question.
2. **Problem:** why it is hard. Show the naive way failing if possible.
3. **Key idea:** the one idea that fixes it, named only now.
4. **Demonstration:** one worked example, step by step, with real numbers, where each step changes something on screen.
5. **Twist or trade-off:** what this costs, or when it breaks. It is optional, but it deepens understanding.
6. **Payoff:** answer the opening question in plain words, pointing back to the hook's picture.
7. **Takeaway:** one transferable idea, not a list of definitions.

Avoid these:
- re-explaining what was just shown;
- scenes that only define terms;
- a recap that lists keywords;
- "as we saw";
- a narrator talking about the video instead of the idea.

## How good is good enough

The judges score 1–10 against these anchors, and the generator does not accept a hook or a script below the bar:

- **3–4:** a typical AI classroom video ("Today we will learn about X").
- **5–6:** competent but forgettable.
- **7:** good; a student would keep watching.
- **8–9:** comparable to a strong educational YouTube channel.
- **10:** exceptional.
