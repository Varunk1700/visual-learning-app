// Loads one lesson (?lesson=cpu-scheduling), checks its storyboard, and builds
// the scene. Used by scripts/render.mjs to make videos and stills.
import { check } from "./storyboard.mjs";
import { build as buildPro } from "./pro.mjs";
import { build as buildScenes } from "./scenes.mjs";

const query = new URLSearchParams(location.search);
const id = query.get("lesson") ?? "cpu-scheduling";
if (!/^[a-z0-9-]+$/.test(id)) throw new Error("Bad lesson id");
const load = (name) => fetch(`/lessons/${id}/${name}`).then((r) => {
  if (!r.ok) throw new Error(`lessons/${id}/${name} is missing`);
  return r.json();
});
const [lesson, timing, board] = await Promise.all([load("lesson.json"), load("timing.json"), load("storyboard.json")]);

const problems = check(board, lesson);
if (problems.length) throw new Error("The storyboard has problems:\n" + problems.join("\n"));

const build = board.style === "scenes" ? buildScenes : buildPro;
const scene = build(document.getElementById("stage"), board, timing, lesson, { show: query.get("captions") !== "0" });
window.lesson = { ...scene, id };
scene.seekTo(0);
