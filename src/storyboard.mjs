// Checks a lesson's storyboard. A storyboard names a hand-written visual module
// (src/pro.mjs) and fills in its data; src/procheck.mjs holds the rules. The older
// 3D looks and their beat-by-beat storyboards were removed (git tag before-cleanup).
import { sentences } from "./speech.mjs";
import { checkPro } from "./procheck.mjs";
import { checkScenes } from "./scenecheck.mjs";

/** { sceneId: [sentence, ...] } for a lesson. */
export const linesOf = (lesson) => Object.fromEntries(lesson.scenes.map((s) => [s.id, sentences(s.narration)]));

/** A list of problems; empty when the storyboard is fine. */
export function check(board, lesson) {
  if (!board || typeof board !== "object" || Array.isArray(board)) return ["storyboard: must be a JSON object"];
  if (board.style === "scenes") return checkScenes(board, lesson, linesOf(lesson));
  if (board.style !== "pro") return ['style: must be "pro" or "scenes"'];
  return checkPro(board, lesson, linesOf(lesson));
}
