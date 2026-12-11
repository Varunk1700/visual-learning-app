// Quality gates. A separate model (JUDGE in gemini.mjs) scores the writer's
// work against these rubrics; the CODE, not the judge, decides whether it
// passes, using the bars below. Scores and reasons are kept in the lesson's log.

export const ANCHORS = `Score every criterion from 1 to 10 against these anchors, and be strict:
3-4 = a typical AI-generated classroom video ("Today we will learn about X").
5-6 = competent but forgettable; a student would drift off.
7 = good; a student would keep watching.
8-9 = as strong as a well-produced educational YouTube channel.
10 = exceptional.
Most first drafts deserve 5-6. Never give 8 or more unless you can name what makes it that good.
Grammar and correctness of sentences earn no points by themselves.`;

export const RUBRICS = {
  hook: {
    bar: { min: 6, mean: 7.5 },
    criteria: {
      curiosity: "Would a distracted student want to know the answer after these 5-15 seconds?",
      specificity: "Is it about THIS topic? Low if the same opening could start a different lesson.",
      originality: "Free of stock AI narration and predictable framing? Low for any 'Have you ever wondered' style opener.",
      educationalValue: "Does the question lead straight into the core idea, so answering it teaches the topic?",
      visualStrength: "Does the picture act something out from the first second, so it raises the question even with the sound off?",
      honesty: "Is every claim true, or clearly a simplification? Low for drama that misleads.",
    },
  },
  script: {
    bar: { min: 7, mean: 7.5 },
    criteria: {
      hookCuriosity: "After the hook scene, would a distracted student keep watching?",
      hookSpecificity: "Is the hook unmistakably about this topic, not a generic opener?",
      visualHook: "Does the hook's visual description show something happening from the first second, matching the words?",
      progression: "Does each scene build on the one before, like one explanation rather than a set of slides?",
      everySceneNeeded: "Would cutting any scene lose understanding? Name any scene that should be cut or merged.",
      payoff: "Does the ending explicitly answer the question the hook planted?",
      noFiller: "No repetition, restating what was just shown, empty transitions, or talk about the video itself.",
      clarity: "Simple words for a first-year student; every term explained when first used; one worked example followed all the way through.",
      takeaway: "Does it end with one meaningful idea the student can carry to other problems, rather than a list of definitions?",
    },
  },
  storyboard: {
    bar: { min: 6, mean: 7.5 },
    criteria: {
      visualHook: "In the first scene, does something visibly happen that raises the question even with the sound off?",
      explains: "Do the animations show the mechanism as cause and effect, rather than just labelling things?",
      meaningfulMotion: "Is every movement tied to an idea in the narration, with nothing random or decorative?",
      clarity: "One focus at a time; no clutter; old labels cleared; the eye knows where to look.",
      maturity: "Tasteful for university students: Bit, headlines and confetti used sparingly and only where they mean something.",
      continuity: "Same character and colour for the same idea all lesson; the ending calls back to the hook's picture.",
    },
  },
  video: {
    bar: { min: 6, mean: 7.5 },
    criteria: {
      hookCuriosity: "Within the first 15 seconds, does the video make you want the answer?",
      visualHook: "Does the opening picture move and act out the situation in step with the words?",
      progression: "Does it feel like one explanation building up, not a sequence of slides?",
      payoff: "Does the ending clearly answer the opening question?",
      visualsExplain: "Could you follow the idea from the animation, with the narration only filling in?",
      design: "Does it look polished, consistent and mature enough for university students?",
      readability: "Is all text legible, with nothing overlapping, cut off, or too small?",
      audio: "Is the voice clear and natural, with music and sound effects balanced and not distracting?",
      pacing: "No dead air, no rushing; time spent matches how hard each idea is.",
    },
  },
};

/** JSON schema for a judge's answer to one rubric. */
export function judgeSchema(name, { issues = false } = {}) {
  const criteria = Object.keys(RUBRICS[name].criteria);
  const scored = { type: "object", required: ["score", "why"], properties: { score: { type: "integer" }, why: { type: "string" } } };
  return {
    type: "object",
    required: ["scores", "strengths", "mustFix", ...(issues ? ["issues"] : [])],
    properties: {
      scores: { type: "object", required: criteria, properties: Object.fromEntries(criteria.map((c) => [c, scored])) },
      strengths: { type: "array", items: { type: "string" } },
      mustFix: { type: "array", items: { type: "string" } },
      ...(issues && { issues: { type: "array", items: { type: "object", required: ["at", "problem", "fix"],
        properties: { at: { type: "string" }, problem: { type: "string" }, fix: { type: "string" } } } } }),
    },
  };
}

export const rubricText = (name) => Object.entries(RUBRICS[name].criteria).map(([k, v]) => `- ${k}: ${v}`).join("\n");

/** The code's verdict on a judge's scores. */
export function verdict(name, scores) {
  const { min, mean: bar } = RUBRICS[name].bar;
  const list = Object.keys(RUBRICS[name].criteria).map((k) => [k, Math.max(1, Math.min(10, Number(scores?.[k]?.score) || 1))]);
  const mean = list.reduce((n, [, s]) => n + s, 0) / list.length;
  const low = list.filter(([, s]) => s < min).map(([k]) => k);
  return { pass: mean >= bar && !low.length, mean: Math.round(mean * 10) / 10, low, bar: `mean ${bar}+, nothing under ${min}` };
}

/** Feedback for the writer: what the judge says must change, and why weak criteria scored low. */
export function feedback(name, judged) {
  const { min, mean } = RUBRICS[name].bar;
  const weak = Object.entries(judged.scores ?? {}).filter(([, v]) => v.score < Math.max(min + 1, mean)).map(([k, v]) => `${k} (${v.score}/10): ${v.why}`);
  return [...(judged.mustFix ?? []), ...weak];
}
