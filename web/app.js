// The web app: a topic box and the lesson list (#/), and one lesson (#/lesson/<id>).
// Everything comes from the local server (scripts/web.mjs). Progress is kept in
// this browser only (localStorage), like the iPhone app keeps it on the phone.
const view = document.getElementById("view");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const api = async (url, options) => {
  const r = await fetch(url, options);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? `${r.status}`);
  return data;
};
const clock = (s) => { const n = Math.max(0, Math.floor(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`; };
const length = (s) => { const n = Math.round(s); return n < 60 ? `${n} s` : `${Math.floor(n / 60)} min ${n % 60} s`; };

// ---- Progress, saved in this browser ----
const progress = {
  get: () => JSON.parse(localStorage.getItem("progress") ?? '{"watched":[],"passed":[]}'),
  mark(kind, id) { const p = this.get(); if (!p[kind].includes(id)) { p[kind].push(id); localStorage.setItem("progress", JSON.stringify(p)); } },
  stage(id) { const p = this.get(); return p.passed.includes(id) ? "passed" : p.watched.includes(id) ? "watched" : "new"; },
};

let stop = () => {}; // clean-up for the page being left (timers, listeners)
window.addEventListener("hashchange", route);
route();

function route() {
  stop(); stop = () => {};
  const m = location.hash.match(/^#\/lesson\/([a-z0-9-]+)$/);
  if (m) showLesson(m[1]); else showHome();
  window.scrollTo(0, 0);
}

// ---- Home: make a lesson, and the list ----
async function showHome() {
  document.title = "Lessons";
  view.innerHTML = `
    <h1>Learn any topic in a few minutes</h1>
    <p class="mute">Type a topic, or paste your notes. The app writes a short animated lesson at your level, checks it, records the voice, and plays it here.</p>
    <form class="make" id="make">
      <label for="topic">What do you want to learn?</label>
      <div class="row">
        <input id="topic" name="topic" maxlength="200" autocomplete="off" placeholder="e.g. Explain how gears work in a motorcycle">
        <select id="level" aria-label="Your level">
          <option value="beginner">Beginner</option><option value="class11">Class 11</option><option value="class12">Class 12</option>
          <option value="university" selected>University</option><option value="advanced">Advanced</option>
        </select>
        <button class="primary" id="go">Generate</button>
      </div>
      <details class="notes" id="notesBox"><summary>Add your notes (optional)</summary>
        <textarea id="notes" maxlength="30000" rows="7" placeholder="Paste lecture notes or a textbook section. The lesson will follow them and keep their terms and formulas."></textarea>
        <p class="mute small">Notes are sent to Google's free Gemini service, which may use them to improve its products. Don't paste anything private.</p>
      </details>
      <p class="mute small">A short lesson (about 2 minutes) is ready to watch in about 4 to 5 minutes, and the MP4 about a minute later. It uses 2 to 5 free Gemini calls.</p>
      <p class="error" id="error" hidden></p>
    </form>
    <div id="job"></div>
    <h2>Your lessons</h2>
    <ul class="list" id="list"><li class="mute small" style="padding:14px 4px">Loading…</li></ul>`;

  const form = document.getElementById("make"), error = document.getElementById("error");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    error.hidden = true;
    const topic = document.getElementById("topic").value.trim();
    if (!topic) return;
    const request = { topic, level: document.getElementById("level").value, notes: document.getElementById("notes").value };
    const send = (again) => api("/api/make", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...request, again }) });
    try {
      const r = await send(false);
      if (r.existing) {
        // Don't spend free calls on a lesson that already exists.
        error.innerHTML = `You already have this lesson. <a href="#/lesson/${esc(r.existing)}">Watch it</a> or <button type="button" id="again">make a new one</button>.`;
        error.hidden = false;
        document.getElementById("again").addEventListener("click", async () => {
          error.hidden = true;
          try { await send(true); poll(); } catch (err) { error.textContent = err.message; error.hidden = false; }
        });
        return;
      }
      poll();
    } catch (err) { error.textContent = err.message; error.hidden = false; }
  });

  let timer = null, lastState = null;
  async function poll() {
    clearTimeout(timer);
    const job = await api("/api/job").catch(() => null);
    showJob(job);
    if (job?.state === "running") timer = setTimeout(poll, 1000);
    const now = `${job?.state}/${job?.watchable}`;
    if (lastState && now !== lastState) loadList();
    lastState = now;
  }
  stop = () => clearTimeout(timer);
  poll();
  loadList();
}

function showJob(job) {
  const box = document.getElementById("job");
  if (!box) return;
  if (!job || job.state === "cancelled") { box.innerHTML = ""; return; }
  const running = job.state === "running", done = job.state === "done";
  document.getElementById("go").disabled = running;
  const took = Object.fromEntries(job.stages.map((s) => [s.name, s.seconds]));
  const steps = job.steps.map((name, i) => {
    const cls = done || i < job.step ? "done" : running && i === job.step ? "now" : "";
    const skipped = (done || i < job.step) && took[name] === undefined;
    return `<li class="${cls}">${esc(name)}${took[name] !== undefined ? ` <span class="clock">${clock(took[name])}</span>` : skipped ? ` <span class="clock">not needed</span>` : ""}</li>`;
  }).join("");
  box.innerHTML = `
    <div class="job">
      <div class="top">
        <strong>${esc(job.topic)}</strong>
        <span class="clock">${running ? (job.watchable ? "Ready to watch · rendering the MP4" : "Working") : done ? "Done" : "Stopped"} · ${clock(job.seconds)}</span>
      </div>
      <ol class="steps">${steps}</ol>
      ${job.error ? `<p class="error" style="white-space:pre-line">${esc(job.error)}</p>` : ""}
      ${done || job.watchable ? `<p><a href="#/lesson/${esc(job.id)}"><button class="primary" type="button">Watch the lesson</button></a></p>` : ""}
      ${running ? `<button type="button" id="cancel">Cancel</button>` : ""}
      <details><summary>Details</summary><pre>${esc(job.log.join("\n"))}</pre></details>
    </div>`;
  document.getElementById("cancel")?.addEventListener("click", async () => { showJob(await api("/api/cancel", { method: "POST" })); });
}

async function loadList() {
  const list = document.getElementById("list");
  if (!list) return;
  const lessons = await api("/api/lessons").catch(() => []);
  list.innerHTML = lessons.length ? lessons.map((l) => `
    <li><a href="#/lesson/${esc(l.id)}">
      <span class="badge ${progress.stage(l.id)}" title="${{ new: "Not started", watched: "Watched", passed: "Quiz passed" }[progress.stage(l.id)]}"></span>
      <span><span class="t">${esc(l.title)}</span>${l.level ? ` <span class="tag">${esc(l.level)}</span>` : ""}<br><span class="mute small">${esc(l.objective)}</span></span>
      <span class="clock">${length(l.duration)}</span>
    </a></li>`).join("") : `<li class="mute small" style="padding:14px 4px">No lessons yet.</li>`;
}

// ---- One lesson ----
async function showLesson(id) {
  let l;
  try { l = await api(`/api/lessons/${id}`); } catch (e) { view.innerHTML = `<a class="back" href="#/">← All lessons</a><p class="error">${esc(e.message)}</p>`; return; }
  document.title = l.title;
  const terms = l.keywords.map((k) => k.term).filter(Boolean).sort((a, b) => b.length - a.length);
  const bold = (text) => {
    let out = esc(text);
    for (const t of terms) out = out.replace(new RegExp(`\\b(${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?)\\b(?![^<]*>)`, "gi"), "<b>$1</b>");
    return out;
  };
  const lines = l.scenes.flatMap((s) => s.lines);
  view.innerHTML = `
    <a class="back" href="#/">← All lessons</a>
    <h1>${esc(l.title)}</h1>
    <p class="mute">${l.level ? `<span class="tag">${esc(l.level)}</span> ` : ""}${esc(l.objective)}</p>
    <div class="screen">${l.media === "live"
      ? `<iframe id="live" src="/lesson/${esc(id)}/live.html" title="Lesson animation"></iframe>`
      : `<video id="video" src="/lesson/${esc(id)}/video.mp4" playsinline controls preload="metadata"></video>`}</div>
    ${l.media === "live" ? `<div class="controls">
      <button id="play" aria-label="Play">▶</button>
      <input id="seek" type="range" min="0" max="${l.duration}" step="0.1" value="0" aria-label="Position">
      <span class="clock" id="clock">0:00 / ${clock(l.duration)}</span>
      <button id="cc" class="cc" aria-pressed="true" title="Captions">CC</button></div>` : ""}
    <div class="caption" id="caption" aria-live="polite"><span class="mute">Press play to start.</span></div>
    <div class="downloads">
      ${l.mp4 ? `<a href="/lesson/${esc(id)}/video.mp4?download" download><button type="button">Download MP4</button></a>` : `<span class="mute small">The MP4 is still being rendered; come back in a minute to download it.</span>`}
      <a href="/lesson/${esc(id)}/transcript.txt?download" download><button type="button">Transcript (.txt)</button></a>
      <a href="/lesson/${esc(id)}/captions.vtt?download" download><button type="button">Subtitles (.vtt)</button></a>
    </div>
    <h2>Chapters</h2>
    <div class="chapters">${l.scenes.map((s) => `<button data-t="${s.start}" data-scene="${esc(s.id)}">${esc(s.title)}</button>`).join("")}</div>
    <h2>Keywords</h2>
    <div class="keywords">${l.keywords.map((k) => `<div class="keyword"><div class="term">${esc(k.term)}</div><div class="meaning">${esc(k.meaning)}</div></div>`).join("")}</div>
    <h2>Check yourself</h2>
    <div class="quiz"><p>${esc(l.quiz.question)}</p><div class="options">${l.quiz.options.map((o, i) => `<button data-i="${i}">${esc(o.text)}</button>`).join("")}</div><p class="feedback" id="feedback" aria-live="polite"></p></div>
    <details class="transcript"><summary><h2 style="display:inline">Transcript</h2></summary>
      ${l.scenes.map((s) => `<h3>${esc(s.title)}</h3>${s.lines.map((x) => `<p data-t="${x.start}">${esc(x.text)}</p>`).join("")}`).join("")}
    </details>
    <h2>About this lesson</h2>
    <div class="about">
      <p>Facts from ${esc(l.source)}.</p>
      ${l.beyondNotes?.length ? `<p>Not in your notes, added by the app:</p><ul>${l.beyondNotes.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
      ${l.generated?.examiner ? `<p>Checked by an AI examiner before recording: ${l.generated.examiner.problems.filter((p) => p.severity === "error").length} error(s) found and sent back to be fixed; level fit ${esc(l.generated.examiner.levelFit)}/10.</p>` : ""}
      ${l.made ? `<p>Made in ${clock(l.made.total)} (ready to watch after ${clock(l.made.watchableAfter)}).</p>` : ""}
      ${l.simplifications.length ? `<p>To keep it short, this lesson assumes:</p><ul>${l.simplifications.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
      <p>Voice: Kokoro-82M (synthetic). ${l.generated ? `Script written by Google Gemini and checked by this app's rules${l.generated.humanReview === "not yet" ? "; not yet reviewed by a person" : ""}.` : "Written with help from an AI assistant and checked against the source."}</p>
    </div>`;

  // A player with one interface for both kinds: { play, pause, seek(t) }, reporting time to update().
  let player, time = 0, playing = false;
  const update = (t, isPlaying) => {
    time = t; playing = isPlaying;
    const line = lines.find((x) => t >= x.start - 0.05 && t < x.end);
    const caption = document.getElementById("caption");
    if (caption) caption.innerHTML = t > 0 ? (line ? bold(line.text) : "") : `<span class="mute">Press play to start.</span>`;
    const scene = l.scenes.findLast((s) => t >= s.start)?.id;
    document.querySelectorAll(".chapters button").forEach((b) => b.classList.toggle("now", t > 0 && b.dataset.scene === scene));
    document.querySelectorAll(".transcript p").forEach((p) => p.classList.toggle("now", line != null && Number(p.dataset.t) === line.start));
    const play = document.getElementById("play"), seek = document.getElementById("seek"), clk = document.getElementById("clock");
    if (play) { play.textContent = playing ? "❚❚" : "▶"; play.setAttribute("aria-label", playing ? "Pause" : "Play"); }
    if (seek && document.activeElement !== seek) seek.value = t;
    if (clk) clk.textContent = `${clock(t)} / ${clock(l.duration)}`;
    if (t >= l.duration - 3) progress.mark("watched", id);
  };

  if (l.media === "live") {
    const frame = document.getElementById("live");
    const live = () => frame.contentWindow?.live;
    player = { play: () => live()?.play(), pause: () => live()?.pause(), seek: (t) => live()?.seek(t) };
    const onMessage = (e) => { if (e.source === frame.contentWindow && e.data?.live) update(e.data.live.t, e.data.live.playing); };
    window.addEventListener("message", onMessage);
    stop = () => { window.removeEventListener("message", onMessage); live()?.pause(); };
    document.getElementById("play").addEventListener("click", () => (playing ? player.pause() : player.play()));
    // Captions on or off, remembered in this browser.
    const cc = document.getElementById("cc"), capBox = document.getElementById("caption");
    const setCaptions = (on) => { cc.setAttribute("aria-pressed", String(on)); capBox.style.visibility = on ? "" : "hidden"; localStorage.setItem("captions", on ? "1" : "0"); };
    setCaptions(localStorage.getItem("captions") !== "0");
    cc.addEventListener("click", () => setCaptions(cc.getAttribute("aria-pressed") !== "true"));
    document.getElementById("seek").addEventListener("input", (e) => player.seek(Number(e.target.value)));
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
