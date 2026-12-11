// Loads one lesson (?lesson=tlb-miss), checks its storyboard, and builds the scene.
import { build } from "./engine.mjs";
import { check } from "./storyboard.mjs";

const query = new URLSearchParams(location.search);
const id = query.get("lesson") ?? "tlb-miss";
if (!/^[a-z0-9-]+$/.test(id)) throw new Error("Bad lesson id");
const load = (name) => fetch(`/lessons/${id}/${name}`).then((r) => {
  if (!r.ok) throw new Error(`lessons/${id}/${name} is missing`);
  return r.json();
});
const [lesson, timing, board] = await Promise.all([load("lesson.json"), load("timing.json"), load("storyboard.json")]);

const problems = check(board, lesson);
if (problems.length) throw new Error("The storyboard has problems:\n" + problems.join("\n"));

// Keywords are bold in captions. Plain "page" and "frame" come up too often to stand out.
const terms = lesson.keywords.map((k) => k.term).filter((k) => !["page", "frame"].includes(k)).concat("pages", "frames").sort((a, b) => b.length - a.length);
const scene = build(document.getElementById("stage"), board, timing, { show: query.get("captions") !== "0", terms });
window.lesson = { ...scene, id };
scene.seekTo(0);
