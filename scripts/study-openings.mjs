// Research tool: asks Gemini to watch only the opening of well-made public
// educational videos and describe HOW they hook the viewer, in its own words.
// Uses the Gemini API's official YouTube-link input (nothing is downloaded).
//   node scripts/study-openings.mjs > docs/research/openings.json
import { MODEL } from "../src/gemini.mjs";

const VIDEOS = [
  ["3Blue1Brown", "aircAruvnKk"], ["3Blue1Brown", "spUNpyF58BY"], ["3Blue1Brown", "HEfHFsfGXjs"],
  ["Veritasium", "iSNsgj1OCLA"], ["Primer", "0ZGbIKd0XrM"], ["TED-Ed", "wteUW2sL7bc"], ["Kurzgesagt", "QW_jlUn4gA8"],
];
const SECONDS = 75;
const schema = {
  type: "object",
  required: ["hookStyle", "firstTenSecondsVisual", "openingIdea", "knowledgeGap", "pictureAndWords", "topicNamedAtSecond", "techniques", "lessonsForShortLessons"],
  properties: {
    hookStyle: { type: "string" }, firstTenSecondsVisual: { type: "string" }, openingIdea: { type: "string" },
    knowledgeGap: { type: "string" }, pictureAndWords: { type: "string" }, topicNamedAtSecond: { type: "number" },
    techniques: { type: "array", items: { type: "string" } }, lessonsForShortLessons: { type: "array", items: { type: "string" } },
  },
};
const PROMPT = `Watch only the first ${SECONDS} seconds of this educational video, picture and sound.
Describe how the opening earns attention, as a teacher studying technique. Paraphrase everything in your own words; never quote more than 8 words.
- hookStyle: e.g. visual mystery, counterintuitive fact, real-world problem, thought experiment, demonstration, contradiction, story.
- firstTenSecondsVisual: what is on screen and what moves in the first 10 seconds.
- openingIdea: the opening move in one or two sentences.
- knowledgeGap: the question the viewer now wants answered.
- pictureAndWords: how the visuals and narration work together (or don't).
- topicNamedAtSecond: when the formal topic or term is first named.
- techniques: specific, reusable techniques.
- lessonsForShortLessons: how a 2-minute animated computer-science lesson could use these techniques.`;

const out = [];
for (const [channel, id] of VIDEOS) {
  const body = {
    contents: [{ role: "user", parts: [
      { fileData: { fileUri: `https://www.youtube.com/watch?v=${id}`, mimeType: "video/*" }, videoMetadata: { startOffset: "0s", endOffset: `${SECONDS}s` } },
      { text: PROMPT },
    ] }],
    generationConfig: { temperature: 0.3, responseMimeType: "application/json", responseJsonSchema: schema, mediaResolution: "MEDIA_RESOLUTION_LOW" },
  };
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST", headers: { "x-goog-api-key": process.env.GEMINI_API_KEY, "content-type": "application/json" }, body: JSON.stringify(body),
    });
    const j = await r.json();
    if (r.ok) {
      const text = j.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text).join("") ?? "{}";
      out.push({ channel, id, ...JSON.parse(text) });
      console.error(`${channel} ${id}: ok (${j.usageMetadata?.promptTokenCount} tokens in)`);
      break;
    }
    console.error(`${channel} ${id}: ${r.status} ${j.error?.message?.slice(0, 200)}`);
    if (![429, 500, 503].includes(r.status)) break;
    await new Promise((ok) => setTimeout(ok, 20000 * attempt));
  }
}
console.log(JSON.stringify(out, null, 1));
