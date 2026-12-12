// The web app. Three pages, chosen by the address after #:
//   #/                 Create: the topic, your notes, your level, then Generate; the lesson being made
//   #/library          Every lesson, with search and a level filter
//   #/lesson/<id>      One lesson: player, chapters, transcript, keywords, quiz, downloads
// Everything comes from the local server (scripts/web.mjs). Progress and settings are
// kept in this browser only (localStorage), like the iPhone app keeps them on the phone.
const view = document.getElementById("view");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const api = async (url, options) => {
  const r = await fetch(url, options);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? `${r.status}`);
  return data;
};
const clock = (s) => { const n = Math.max(0, Math.floor(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`; };
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };

const LEVELS = {
  beginner: ["Beginner", "No background needed. Everyday words and analogies."],
  class11: ["Class 11", "School textbook terms, simple algebra, one easy worked example."],
  class12: ["Class 12", "Board-exam definitions and formulas, with a worked example."],
  university: ["University", "Formal notation, why it works, and where the simple model stops."],
  advanced: ["Advanced", "Compact: mechanisms, assumptions, edge cases, real numbers."],
};
const levelName = (id) => LEVELS[id]?.[0] ?? id;
// Lessons store the level's name ("Class 12"); older ones a free description. One of the five ids, or null.
const levelId = (v) => (LEVELS[v] ? v : Object.keys(LEVELS).find((k) => LEVELS[k][0] === v) ?? null);
const levelTag = (v) => (levelId(v) ? `<span class="tag">${esc(levelName(levelId(v)))}</span>` : "");
const EXAMPLES = ["Explain how gears work in a motorcycle", "How does a transistor switch?", "Why is the sky blue?", "How does the heart pump blood?", "What is a derivative?"];
const NOTES_MAX = 30000;

const ICON = {
  play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor"/></svg>`,
  down: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/></svg>`,
  up: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V9m-5 5 5-5 5 5M5 4h14"/></svg>`,
  full: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>`,
};

// ---- Progress and settings, saved in this browser ----
const progress = {
  get: () => JSON.parse(localStorage.getItem("progress") ?? '{"watched":[],"passed":[]}'),
  mark(kind, id) { const p = this.get(); if (!p[kind].includes(id)) { p[kind].push(id); localStorage.setItem("progress", JSON.stringify(p)); } },
  stage(id) { const p = this.get(); return p.passed.includes(id) ? "passed" : p.watched.includes(id) ? "watched" : "new"; },
};
const setting = (key, fallback) => localStorage.getItem(key) ?? fallback;

let stop = () => {}; // clean-up for the page being left (timers, listeners)
window.addEventListener("hashchange", route);
route();

function route() {
  stop(); stop = () => {};
  const m = location.hash.match(/^#\/lesson\/([a-z0-9-]+)$/);
  const page = m ? "lesson" : location.hash === "#/library" ? "library" : "create";
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === page));
  if (m) showLesson(m[1]); else if (page === "library") showLibrary(); else showCreate();
  window.scrollTo(0, 0);
}

// ---- Lesson cards, used on Create and in the Library ----
function card(l) {
  const stage = progress.stage(l.id), still = Math.round(l.duration * 0.35); // a third in, past the title, usually a diagram
  const thumb = l.mp4
    ? `<video src="/lesson/${esc(l.id)}/video.mp4#t=${still}" data-still="${still}" preload="metadata" muted playsinline tabindex="-1" aria-hidden="true"></video>`
    : `<span class="name">${esc(l.title)}</span>`;
  return `<a class="card lcard" href="#/lesson/${esc(l.id)}">
    <div class="thumb">${thumb}<span class="dur">${clock(l.duration)}</span>
      ${stage !== "new" ? `<span class="state ${stage}">${stage === "passed" ? "✓ Quiz passed" : "Watched"}</span>` : ""}</div>
    <div class="meta"><div class="t">${esc(l.title)}</div>
      <div class="sub">${levelTag(l.level)}<span>${l.generated ? "Made from a topic" : "Hand-checked lesson"}</span></div>
      <p>${esc(l.objective)}</p></div>
  </a>`;
}
// Thumbnails play silently while the pointer is on the card.
function liven(root) {
  root.querySelectorAll(".lcard").forEach((a) => {
    const v = a.querySelector("video");
    if (!v) return;
    a.addEventListener("mouseenter", () => v.play().catch(() => {}));
    a.addEventListener("mouseleave", () => { v.pause(); v.currentTime = Number(v.dataset.still); });
  });
}

// ---- Create ----
async function showCreate() {
  document.title = "Create a lesson";
  const state = { source: "topic", level: setting("level", "university") };
  view.innerHTML = `
    <section class="hero">
      <span class="eyebrow">Animated lessons · beginner to advanced</span>
      <h1>Learn any topic in a few minutes.</h1>
      <p>Type a topic or bring your notes. The app writes a short lesson at your level, has it checked, records the voice and animates every scene.</p>
    </section>
    <form class="card composer" id="make" novalidate>
      <label class="field-label" for="topic">Topic</label>
      <input class="topic" id="topic" maxlength="200" autocomplete="off" placeholder="e.g. Explain how gears work in a motorcycle">
      <div class="examples"><span>Try</span>${EXAMPLES.map((e) => `<button type="button" data-example="${esc(e)}">${esc(e)}</button>`).join("")}</div>

      <div class="block">
        <span class="field-label">Source</span>
        <div class="choice" role="radiogroup" aria-label="Source">
          <button type="button" role="radio" data-source="topic"><strong>Topic only</strong><span>Written from general knowledge, then checked.</span></button>
          <button type="button" role="radio" data-source="notes"><strong>Follow my notes</strong><span>Paste or upload them; the lesson keeps their terms and formulas.</span></button>
        </div>
        <div class="notes-box" id="notesBox" hidden>
          <textarea id="notes" maxlength="${NOTES_MAX}" rows="8" placeholder="Paste lecture notes or a textbook section."></textarea>
          <div class="notes-bar">
            <button type="button" id="upload">${ICON.up} Upload .txt or .md</button>
            <input type="file" id="file" accept=".txt,.md,text/plain,text/markdown" hidden>
            <span>PDF and slides are not supported yet.</span>
            <span class="count" id="count">0 / ${NOTES_MAX.toLocaleString()}</span>
          </div>
          <p class="mute small">Notes are sent to Google's free Gemini service, which may use them to improve its products. Don't paste anything private.</p>
        </div>
      </div>

      <div class="block">
        <span class="field-label">Your level</span>
        <div class="levels" role="radiogroup" aria-label="Your level">${Object.entries(LEVELS).map(([id, [name]]) => `<button type="button" role="radio" data-level="${id}">${name}</button>`).join("")}</div>
        <p class="level-note" id="levelNote"></p>
      </div>

      <div class="ready">
        <span class="field-label">Ready to create</span>
        <dl class="summary" id="summary"></dl>
        <button class="primary generate" id="go">Generate lesson</button>
        <p class="error" id="error" hidden></p>
      </div>
    </form>
    <div id="job"></div>
    <div class="section-head"><h2>Recent lessons</h2><a href="#/library" id="all">Library →</a></div>
    <div class="grid" id="recent"><p class="mute small">Loading…</p></div>`;

  const $ = (id) => document.getElementById(id);
  const topic = $("topic"), notes = $("notes"), error = $("error");
  let lessons = [];

  const render = () => {
    view.querySelectorAll("[data-source]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.source === state.source)));
    view.querySelectorAll("[data-level]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.level === state.level)));
    $("notesBox").hidden = state.source !== "notes";
    $("levelNote").textContent = LEVELS[state.level][1];
    const chars = notes.value.length;
    $("count").textContent = `${chars.toLocaleString()} / ${NOTES_MAX.toLocaleString()}`;
    // The time is measured on the lessons this computer has made, not promised.
    const timed = lessons.filter((l) => l.madeIn);
    const watch = median(timed.map((l) => l.madeIn.watchableAfter)), total = median(timed.map((l) => l.madeIn.total));
    const time = watch ? `about ${Math.round(watch / 60)} min` : "about 5–7 min";
    const timeNote = watch ? `MP4 at about ${Math.round(total / 60)} min · median of ${timed.length} made here` : "not measured on this computer yet";
    $("summary").innerHTML = `
      <div><dt>Source</dt><dd>${state.source === "notes" ? "Your notes" : "Topic only"}<small>${state.source === "notes" ? `${chars.toLocaleString()} characters` : "general knowledge"}</small></dd></div>
      <div><dt>Level</dt><dd>${esc(levelName(state.level))}<small>about 2 minutes long</small></dd></div>
      <div><dt>Ready to watch</dt><dd>${time}<small>${timeNote}</small></dd></div>
      <div><dt>Cost</dt><dd>$0<small>2 to 5 free Gemini calls</small></dd></div>`;
  };

  view.querySelectorAll("[data-example]").forEach((b) => b.addEventListener("click", () => { topic.value = b.dataset.example; topic.focus(); }));
  view.querySelectorAll("[data-source]").forEach((b) => b.addEventListener("click", () => { state.source = b.dataset.source; render(); if (state.source === "notes") notes.focus(); }));
  view.querySelectorAll("[data-level]").forEach((b) => b.addEventListener("click", () => { state.level = b.dataset.level; localStorage.setItem("level", state.level); render(); }));
  notes.addEventListener("input", render);
  $("upload").addEventListener("click", () => $("file").click());
  $("file").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    error.hidden = true;
    if (!/\.(txt|md|markdown)$/i.test(f.name) && !/^text\//.test(f.type)) { error.textContent = "Only .txt and .md files can be read for now."; error.hidden = false; return; }
    const text = await f.text();
    notes.value = text.slice(0, NOTES_MAX);
    if (text.length > NOTES_MAX) { error.textContent = `That file has ${text.length.toLocaleString()} characters; only the first ${NOTES_MAX.toLocaleString()} were kept.`; error.hidden = false; }
    e.target.value = "";
    render();
  });

  $("make").addEventListener("submit", async (e) => {
    e.preventDefault();
    error.hidden = true;
    const t = topic.value.trim();
    if (!t) { error.textContent = "Type a topic first."; error.hidden = false; topic.focus(); return; }
    if (state.source === "notes" && !notes.value.trim()) { error.textContent = "Paste or upload your notes, or choose Topic only."; error.hidden = false; return; }
    const request = { topic: t, level: state.level, notes: state.source === "notes" ? notes.value : "" };
    const send = (again) => api("/api/make", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...request, again }) });
    try {
      const r = await send(false);
      if (r.existing) {
        // Don't spend free calls on a lesson that already exists.
        error.innerHTML = `You already have this lesson. <a href="#/lesson/${esc(r.existing)}">Watch it</a> or <button type="button" id="again">make a new one</button>`;
        error.hidden = false;
        $("again").addEventListener("click", async () => {
          error.hidden = true;
          try { await send(true); poll(); } catch (err) { error.textContent = err.message; error.hidden = false; }
        });
        return;
      }
      poll();
    } catch (err) { error.textContent = err.message; error.hidden = false; }
  });

  async function loadLessons() {
    lessons = await api("/api/lessons").catch(() => []);
    const recent = $("recent");
    if (!recent) return;
    recent.innerHTML = lessons.length ? lessons.slice(0, 6).map(card).join("") : `<div class="card empty">Your lessons will appear here.</div>`;
    liven(recent);
    $("all").textContent = `Library (${lessons.length}) →`;
    render();
  }

  let timer = null, lastState = null;
  async function poll() {
    clearTimeout(timer);
    const job = await api("/api/job").catch(() => null);
    showJob(job, lessons);
    if (job?.state === "running") timer = setTimeout(poll, 1000);
    const now = `${job?.state}/${job?.watchable}`;
    if (lastState && now !== lastState) loadLessons();
    lastState = now;
  }
  stop = () => clearTimeout(timer);
  render();
  poll();
  loadLessons();
}

function showJob(job, lessons) {
  const box = document.getElementById("job");
  if (!box) return;
  if (!job || job.state === "cancelled") { box.innerHTML = ""; return; }
  const running = job.state === "running", done = job.state === "done";
  document.getElementById("go").disabled = running;
  const took = Object.fromEntries(job.stages.map((s) => [s.name, s.seconds]));
  const steps = job.steps.map((name, i) => {
    const cls = done || i < job.step ? "done" : running && i === job.step ? "now" : "";
    const skipped = (done || i < job.step) && took[name] === undefined;
    return `<li class="${cls}">${esc(name)}<span class="t">${took[name] !== undefined ? clock(took[name]) : skipped ? "not needed" : ""}</span></li>`;
  }).join("");
  const fraction = done ? 1 : Math.min(0.97, (job.step + (running ? 0.5 : 0)) / job.steps.length);
  const typical = median((lessons ?? []).filter((l) => l.madeIn).map((l) => l.madeIn.watchableAfter));
  const status = running ? (job.watchable ? "Ready to watch · rendering the MP4" : `Step ${Math.min(job.step + 1, job.steps.length)} of ${job.steps.length}${typical ? ` · usually watchable after ${clock(typical)}` : ""}`)
    : done ? "Done" : "Stopped";
  box.innerHTML = `
    <div class="card job">
      <div class="job-head">
        <div><span class="eyebrow">${running ? "Making your lesson" : done ? "Lesson made" : "Not finished"}</span>
          <strong>${esc(job.topic)}</strong>${job.level ? ` <span class="tag">${esc(levelName(job.level))}</span>` : ""}</div>
        <span class="job-time">${clock(job.seconds)}</span>
      </div>
      <div class="bar ${done ? "done" : job.state === "failed" ? "failed" : ""}"><i style="width:${Math.round(fraction * 100)}%"></i></div>
      <div class="mute small">${esc(status)}</div>
      <ol class="steps">${steps}</ol>
      ${job.error ? `<p class="error" style="white-space:pre-line">${esc(job.error)}</p>` : ""}
      <div class="job-actions">
        ${done || job.watchable ? `<a class="btn primary" href="#/lesson/${esc(job.id)}">${ICON.play} Watch the lesson</a>` : ""}
        ${running ? `<button type="button" id="cancel">Cancel</button>` : ""}
      </div>
      <details><summary>Details</summary><pre>${esc(job.log.join("\n"))}</pre></details>
    </div>`;
  document.getElementById("cancel")?.addEventListener("click", async () => { showJob(await api("/api/cancel", { method: "POST" }), lessons); });
}

// ---- Library ----
async function showLibrary() {
  document.title = "Library";
  view.innerHTML = `
    <section class="hero" style="padding-bottom:0"><h1>Library</h1></section>
    <div class="lib-tools">
      <input class="search" id="search" type="search" placeholder="Search lessons" aria-label="Search lessons">
      <div class="filters" id="filters"></div>
    </div>
    <div class="grid" id="grid"><p class="mute small">Loading…</p></div>`;
  const lessons = await api("/api/lessons").catch(() => []);
  let level = "all";
  const levels = Object.keys(LEVELS).filter((id) => lessons.some((l) => levelId(l.level) === id));
  const filters = document.getElementById("filters"), grid = document.getElementById("grid"), search = document.getElementById("search");
  if (!filters) return;
  filters.innerHTML = [["all", "All"], ...levels.map((id) => [id, levelName(id)])].map(([id, name]) => `<button type="button" data-f="${id}">${esc(name)}</button>`).join("");
  const show = () => {
    const q = search.value.trim().toLowerCase();
    const shown = lessons.filter((l) => (level === "all" || levelId(l.level) === level) && (!q || `${l.title} ${l.objective}`.toLowerCase().includes(q)));
    filters.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === level)));
    grid.innerHTML = shown.length ? shown.map(card).join("")
      : `<div class="card empty">${lessons.length ? "No lessons match." : `No lessons yet. <a href="#/">Make your first one</a>.`}</div>`;
    liven(grid);
  };
  filters.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { level = b.dataset.f; show(); } });
  search.addEventListener("input", show);
  show();
}

// ---- One lesson ----
async function showLesson(id) {
  let l;
  try { l = await api(`/api/lessons/${id}`); } catch (e) { view.innerHTML = `<a class="back" href="#/library">← Library</a><p class="error">${esc(e.message)}</p>`; return; }
  document.title = l.title;
  const terms = l.keywords.map((k) => k.term).filter(Boolean).sort((a, b) => b.length - a.length);
  const bold = (text) => {
    let out = esc(text);
    for (const t of terms) out = out.replace(new RegExp(`\\b(${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?)\\b(?![^<]*>)`, "gi"), "<b>$1</b>");
    return out;
  };
  const lines = l.scenes.flatMap((s) => s.lines);
  const live = l.media === "live";
  const examiner = l.generated?.examiner;
  view.innerHTML = `
    <a class="back" href="#/library">← Library</a>
    <div class="lesson-head">
      <h1>${esc(l.title)}</h1>
      <div class="sub">${levelTag(l.level) || (l.level ? `<span>${esc(l.level)}</span>` : "")}<span>${clock(l.duration)}</span><span>${l.scenes.length} chapters</span></div>
      <p class="mute" style="margin:10px 0 0;max-width:760px">${esc(l.objective)}</p>
    </div>
    <div class="watch">
      <div class="player" id="player">
        <div class="screen">${live
          ? `<iframe id="live" src="/lesson/${esc(id)}/live.html" title="Lesson animation"></iframe>
             <button class="big-play" id="bigPlay">${ICON.play} Play lesson · ${clock(l.duration)}</button>`
          : `<video id="video" src="/lesson/${esc(id)}/video.mp4" playsinline controls preload="metadata"></video>`}</div>
        ${live ? `<div class="controls">
          <button id="play" aria-label="Play">${ICON.play}</button>
          <input id="seek" type="range" min="0" max="${l.duration}" step="0.1" value="0" aria-label="Position">
          <span class="clock" id="clock">0:00 / ${clock(l.duration)}</span>
          <button id="speed" class="speed" title="Speed">1×</button>
          <button id="cc" class="cc" aria-pressed="true" title="Captions (C)">CC</button>
          <button id="full" class="full" aria-label="Full screen" title="Full screen (F)">${ICON.full}</button></div>` : ""}
        <div class="caption" id="caption" aria-live="polite"><span class="mute">Press play to start.</span></div>
        <div class="actions">
          ${l.mp4 ? `<a class="btn" href="/lesson/${esc(id)}/video.mp4?download" download>${ICON.down} MP4</a>` : `<span class="wait">The MP4 is still being rendered; come back in a minute.</span>`}
          <a class="btn" href="/lesson/${esc(id)}/transcript.txt?download" download>${ICON.down} Transcript</a>
          <a class="btn" href="/lesson/${esc(id)}/captions.vtt?download" download>${ICON.down} Subtitles (.vtt)</a>
        </div>
        ${live ? `<p class="keys"><kbd>Space</kbd> play or pause · <kbd>←</kbd> <kbd>→</kbd> 5 seconds · <kbd>C</kbd> captions · <kbd>F</kbd> full screen</p>` : ""}
      </div>
      <aside class="card side">
        <div class="tabs" role="tablist">
          <button role="tab" data-tab="chapters" aria-selected="true">Chapters</button>
          <button role="tab" data-tab="transcript" aria-selected="false">Transcript</button>
          <button role="tab" data-tab="keywords" aria-selected="false">Keywords</button>
        </div>
        <div class="panel" data-panel="chapters">${l.scenes.map((s) => `<button class="chap" data-t="${s.start}" data-scene="${esc(s.id)}"><span class="clock">${clock(s.start)}</span><span>${esc(s.title)}</span></button>`).join("")}</div>
        <div class="panel" data-panel="transcript" hidden>${l.scenes.map((s) => `<h3>${esc(s.title)}</h3>${s.lines.map((x) => `<p class="line" data-t="${x.start}"><span class="clock">${clock(x.start)}</span><span>${esc(x.text)}</span></p>`).join("")}`).join("")}</div>
        <div class="panel" data-panel="keywords" hidden>${l.keywords.map((k) => `<div class="kw"><div class="term">${esc(k.term)}</div><div class="meaning">${esc(k.meaning)}</div></div>`).join("")}</div>
      </aside>
    </div>
    <div class="below">
      <section class="card quiz">
        <span class="eyebrow">Check yourself</span>
        <p class="q">${esc(l.quiz.question)}</p>
        <div class="options">${l.quiz.options.map((o, i) => `<button data-i="${i}"><span class="letter">${"ABCDEF"[i]}</span><span>${esc(o.text)}</span></button>`).join("")}</div>
        <p class="feedback" id="feedback" aria-live="polite"></p>
      </section>
      <section class="card about">
        <span class="eyebrow">About this lesson</span>
        <dl>
          <div><dt>Facts from</dt><dd>${esc(l.source)}</dd></div>
          ${examiner ? `<div><dt>Checked</dt><dd>An AI examiner read it before recording: ${examiner.problems.filter((p) => p.severity === "error").length} error(s) found and sent back to be fixed; level fit ${esc(examiner.levelFit)}/10.</dd></div>` : ""}
          ${l.made ? `<div><dt>Made in</dt><dd>${clock(l.made.total)} (ready to watch after ${clock(l.made.watchableAfter)})</dd></div>` : ""}
          ${l.beyondNotes?.length ? `<div><dt>Not in your notes</dt><dd><ul>${l.beyondNotes.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></dd></div>` : ""}
          ${l.simplifications.length ? `<div><dt>To keep it short, it assumes</dt><dd><ul>${l.simplifications.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></dd></div>` : ""}
          <div><dt>Made with</dt><dd>Voice: Kokoro-82M (synthetic). ${l.generated ? `Script by Google Gemini, checked by this app's rules${l.generated.humanReview === "not yet" ? "; not yet reviewed by a person" : ""}.` : "Written with help from an AI assistant and checked against the source."}</dd></div>
        </dl>
      </section>
    </div>`;

  // Side panel tabs.
  view.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
    view.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    view.querySelectorAll("[data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== b.dataset.tab; });
    const now = view.querySelector(`[data-panel="${b.dataset.tab}"] .now`);
    if (now) now.parentElement.scrollTop = now.offsetTop - 80;
  }));

  // A player with one interface for both kinds: { play, pause, seek(t) }, reporting time to update().
  let player, time = 0, playing = false, lastLine = null;
  const update = (t, isPlaying) => {
    time = t; playing = isPlaying;
    const line = lines.find((x) => t >= x.start - 0.05 && t < x.end);
    const caption = document.getElementById("caption");
    if (caption) caption.innerHTML = t > 0 ? (line ? bold(line.text) : "") : `<span class="mute">Press play to start.</span>`;
    const scene = l.scenes.findLast((s) => t >= s.start)?.id;
    view.querySelectorAll(".chap").forEach((b) => b.classList.toggle("now", t > 0 && b.dataset.scene === scene));
    if (line !== lastLine) {
      lastLine = line;
      view.querySelectorAll(".line").forEach((p) => {
        const now = line != null && Number(p.dataset.t) === line.start;
        p.classList.toggle("now", now);
        // Keep the spoken line in view inside the panel, without moving the page.
        if (now && playing && !p.parentElement.hidden) p.parentElement.scrollTo({ top: p.offsetTop - 80, behavior: "smooth" });
      });
    }
    if (isPlaying) document.getElementById("bigPlay")?.remove();
    const play = document.getElementById("play"), seek = document.getElementById("seek"), clk = document.getElementById("clock");
    if (play) { play.innerHTML = playing ? ICON.pause : ICON.play; play.setAttribute("aria-label", playing ? "Pause" : "Play"); }
    if (seek && document.activeElement !== seek) seek.value = t;
    if (clk) clk.textContent = `${clock(t)} / ${clock(l.duration)}`;
    if (t >= l.duration - 3) progress.mark("watched", id);
  };

  const toggle = () => (playing ? player.pause() : player.play());
  const fullScreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.getElementById("player").requestFullscreen?.());
  if (live) {
    const frame = document.getElementById("live");
    const liveApi = () => frame.contentWindow?.live;
    player = { play: () => liveApi()?.play(), pause: () => liveApi()?.pause(), seek: (t) => liveApi()?.seek(t) };
    const onMessage = (e) => { if (e.source === frame.contentWindow && e.data?.live) update(e.data.live.t, e.data.live.playing); };
    window.addEventListener("message", onMessage);
    document.getElementById("play").addEventListener("click", toggle);
    document.getElementById("bigPlay").addEventListener("click", () => player.play());
    document.getElementById("full").addEventListener("click", fullScreen);
    // Speed and captions, remembered in this browser.
    const speeds = [1, 1.25, 1.5, 0.75], speedBtn = document.getElementById("speed");
    let speed = Number(setting("speed", "1"));
    const setSpeed = (s) => { speed = s; speedBtn.textContent = `${s}×`; localStorage.setItem("speed", String(s)); if (liveApi()) liveApi().rate = s; };
    frame.addEventListener("load", () => setSpeed(speed));
    setSpeed(speeds.includes(speed) ? speed : 1);
    speedBtn.addEventListener("click", () => setSpeed(speeds[(speeds.indexOf(speed) + 1) % speeds.length]));
    const cc = document.getElementById("cc"), capBox = document.getElementById("caption");
    const setCaptions = (on) => { cc.setAttribute("aria-pressed", String(on)); capBox.style.visibility = on ? "" : "hidden"; localStorage.setItem("captions", on ? "1" : "0"); };
    setCaptions(setting("captions", "1") !== "0");
    cc.addEventListener("click", () => setCaptions(cc.getAttribute("aria-pressed") !== "true"));
    document.getElementById("seek").addEventListener("input", (e) => player.seek(Number(e.target.value)));
    // Keyboard: space, arrows, C, F (not while typing or on a button, where space already clicks).
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(e.target.tagName)) return;
      if (e.key === " " || e.key === "k") { e.preventDefault(); toggle(); }
      else if (e.key === "ArrowLeft") player.seek(Math.max(0, time - 5));
      else if (e.key === "ArrowRight") player.seek(Math.min(l.duration, time + 5));
      else if (e.key === "c") cc.click();
      else if (e.key === "f") fullScreen();
    };
    document.addEventListener("keydown", onKey);
    stop = () => { window.removeEventListener("message", onMessage); document.removeEventListener("keydown", onKey); liveApi()?.pause(); };
  } else {
    const video = document.getElementById("video");
    player = { play: () => video.play(), pause: () => video.pause(), seek: (t) => { video.currentTime = t; } };
    const tick = () => update(video.currentTime, !video.paused);
    ["timeupdate", "play", "pause", "seeked"].forEach((e) => video.addEventListener(e, tick));
    stop = () => video.pause();
  }

  // Chapters and transcript lines jump there and play.
  view.querySelectorAll("[data-t]").forEach((el) => el.addEventListener("click", () => { player.seek(Number(el.dataset.t)); player.play(); }));

  // Quiz: wrong answers explain why and can be tried again; the right one is saved.
  const feedback = document.getElementById("feedback");
  view.querySelectorAll(".quiz button").forEach((b) => b.addEventListener("click", () => {
    const o = l.quiz.options[Number(b.dataset.i)];
    view.querySelectorAll(".quiz button").forEach((x) => x.classList.remove("right", "wrong"));
    b.classList.add(o.correct ? "right" : "wrong");
    feedback.textContent = o.feedback;
    feedback.style.color = o.correct ? "var(--good)" : "";
    if (o.correct) { progress.mark("passed", id); view.querySelectorAll(".quiz button").forEach((x) => (x.disabled = true)); }
  }));
}
