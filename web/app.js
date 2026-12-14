// KRWAL, the web app. Pages, chosen by the address after #:
//   #/                 signed out: what KRWAL is, with a lesson to play; signed in: make a new lesson
//   #/signin #/signup  the account forms
//   #/lessons          the lessons this account made (and nothing else)
//   #/lesson/<id>      one lesson: player, chapters, transcript, keywords, quiz, downloads
// Everything comes from the local server (scripts/web.mjs); accounts live there too.
const view = document.getElementById("view");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const clock = (s) => { const n = Math.max(0, Math.floor(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`; };
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
const DEMO = "krwal-demo";
let me = null; // the signed-in account, or null

async function api(url, options) {
  const r = await fetch(url, options);
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && !/\/api\/sign(in|up)$/.test(url)) { me = null; drawNav(); location.hash = "#/signin"; }
  if (!r.ok) { const e = new Error(data.error ?? `${r.status}`); e.field = data.field; throw e; }
  return data;
}
const post = (url, body) => api(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });

const LEVELS = {
  beginner: ["Beginner", "No background needed. Everyday words and analogies."],
  class11: ["Class 11", "School textbook terms, simple algebra, one easy worked example."],
  class12: ["Class 12", "Board-exam definitions and formulas, with a worked example."],
  university: ["University", "Formal notation, why it works, and where the simple model stops."],
  advanced: ["Advanced", "Compact: mechanisms, assumptions, edge cases, real numbers."],
};
const levelName = (id) => LEVELS[id]?.[0] ?? id;
const levelId = (v) => (LEVELS[v] ? v : Object.keys(LEVELS).find((k) => LEVELS[k][0] === v) ?? null);
const levelTag = (v) => (levelId(v) ? `<span class="tag">${esc(levelName(levelId(v)))}</span>` : "");
const NOTES_MAX = 30000, PDF_MAX = 10 * 1024 * 1024;

const ICON = {
  play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor"/></svg>`,
  down: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/></svg>`,
  full: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>`,
  file: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></svg>`,
  text: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 6h16M4 10h16M4 14h10M4 18h12"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-5-5 5 5-5 5"/></svg>`,
};

// ---- Progress and settings, saved in this browser ----
const progress = {
  get: () => JSON.parse(localStorage.getItem("progress") ?? '{"watched":[],"passed":[]}'),
  mark(kind, id) { const p = this.get(); if (!p[kind].includes(id)) { p[kind].push(id); localStorage.setItem("progress", JSON.stringify(p)); } },
  stage(id) { const p = this.get(); return p.passed.includes(id) ? "passed" : p.watched.includes(id) ? "watched" : "new"; },
};
const setting = (key, fallback) => localStorage.getItem(key) ?? fallback;

// ---- Navigation bar ----
function drawNav(page) {
  const links = document.getElementById("navLinks");
  const cur = (p) => (p === page ? ' aria-current="page"' : "");
  links.innerHTML = me
    ? `<a href="#/"${cur("create")}>New lesson</a><a href="#/lessons"${cur("lessons")}>My lessons</a>
       <span class="who" title="${esc(me.email)}">${esc(me.email)}</span><button type="button" class="btn btn--secondary" id="signOut">Sign out</button>`
    : `<a href="#/signin"${cur("signin")}>Sign in</a><a class="btn btn--primary" href="#/signup">Create an account</a>`;
  document.getElementById("signOut")?.addEventListener("click", async () => { await post("/api/signout").catch(() => {}); me = null; location.hash = "#/"; route(); });
}

let stop = () => {}; // clean-up for the page being left (timers, listeners)
window.addEventListener("hashchange", route);
start();
async function start() {
  me = (await api("/api/me").catch(() => ({ user: null }))).user;
  route();
}

function route() {
  stop(); stop = () => {};
  const h = location.hash || "#/";
  const m = h.match(/^#\/lesson\/([a-z0-9-]+)$/);
  const page = m ? "lesson" : h === "#/lessons" ? "lessons" : h === "#/signin" ? "signin" : h === "#/signup" ? "signup" : "create";
  if (!me && (page === "lessons" || (page === "lesson" && m[1] !== DEMO))) { location.hash = "#/signin"; return; }
  if (me && (page === "signin" || page === "signup")) { location.hash = "#/"; return; }
  drawNav(page);
  if (page === "lesson") showLesson(m[1]);
  else if (page === "lessons") showLessons();
  else if (page === "signin" || page === "signup") showAuth(page);
  else if (me) showCreate();
  else showWelcome();
  window.scrollTo(0, 0);
}

// ---- A lesson player, used on the welcome page and the lesson page ----
// Live lessons play in a frame that draws the animation and speaks; MP4 lessons in a <video>.
function playerHtml(l, { controls = "full" } = {}) {
  const live = l.media === "live";
  return `<div class="player" data-player>
    <div class="screen">${live
      ? `<iframe src="/lesson/${esc(l.id)}/live.html" title="Lesson animation: ${esc(l.title)}"></iframe>
         <button type="button" class="big-play" data-big>${ICON.play} Play · ${clock(l.duration)}</button>`
      : `<video src="/lesson/${esc(l.id)}/video.mp4" playsinline controls preload="metadata"></video>`}</div>
    ${live ? `<div class="controls">
      <button type="button" data-play aria-label="Play">${ICON.play}</button>
      <input data-seek type="range" min="0" max="${l.duration}" step="0.1" value="0" aria-label="Position">
      <span class="clock" data-clock>0:00 / ${clock(l.duration)}</span>
      ${controls === "full" ? `<button type="button" data-speed title="Speed">1×</button>
      <button type="button" data-cc aria-pressed="true" title="Captions (C)">CC</button>` : ""}
      <button type="button" data-full aria-label="Full screen" title="Full screen (F)">${ICON.full}</button></div>` : ""}
    <div class="caption" data-caption aria-live="polite"><span class="muted">Press play to start.</span></div>
  </div>`;
}
/** Wires a player made by playerHtml. onTime(t, playing, line) runs on every update. Returns { player, stop }. */
function wirePlayer(root, l, onTime = () => {}, { keys = false } = {}) {
  const $ = (s) => root.querySelector(s);
  const terms = (l.keywords ?? []).map((k) => k.term).filter(Boolean).sort((a, b) => b.length - a.length);
  const bold = (text) => {
    let out = esc(text);
    for (const t of terms) out = out.replace(new RegExp(`\\b(${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?)\\b(?![^<]*>)`, "gi"), "<b>$1</b>");
    return out;
  };
  const lines = l.scenes.flatMap((s) => s.lines);
  let player, time = 0, playing = false, started = l.media !== "live";
  const update = (t, isPlaying) => {
    if (!started) return; // before the first play the frame shows a still from the middle
    time = t; playing = isPlaying;
    const line = lines.find((x) => t >= x.start - 0.05 && t < x.end);
    $("[data-caption]").innerHTML = t > 0 ? (line ? bold(line.text) : "") : `<span class="muted">Press play to start.</span>`;
    if (isPlaying) $("[data-big]")?.remove();
    const play = $("[data-play]"), seek = $("[data-seek]"), clk = $("[data-clock]");
    if (play) { play.innerHTML = playing ? ICON.pause : ICON.play; play.setAttribute("aria-label", playing ? "Pause" : "Play"); }
    if (seek && document.activeElement !== seek) seek.value = t;
    if (clk) clk.textContent = `${clock(t)} / ${clock(l.duration)}`;
    if (t >= l.duration - 3) progress.mark("watched", l.id);
    onTime(t, isPlaying, line);
  };
  const toggle = () => (playing ? player.pause() : player.play());
  // The first play starts from the beginning, wherever the still was taken.
  const first = (go) => () => { if (!started) { started = true; player.seek(0); player.play(); } else go(); };
  const fullScreen = () => (document.fullscreenElement ? document.exitFullscreen() : $("[data-player]").requestFullscreen?.());
  const cleanup = [];
  if (l.media === "live") {
    const frame = $("iframe");
    const liveApi = () => frame.contentWindow?.live;
    const raw = { play: () => liveApi()?.play(), pause: () => liveApi()?.pause(), seek: (t) => liveApi()?.seek(t) };
    player = { ...raw, play: () => { if (!started) { started = true; raw.seek(0); } raw.play(); } };
    // A still behind the Play button: a moment from the second chapter, not the dark first frame.
    const poster = Math.min(l.duration * 0.2, (l.scenes[1]?.start ?? 0) + 4);
    frame.addEventListener("load", () => { if (!started) raw.seek(poster); });
    const onMessage = (e) => { if (e.source === frame.contentWindow && e.data?.live) update(e.data.live.t, e.data.live.playing); };
    window.addEventListener("message", onMessage);
    cleanup.push(() => { window.removeEventListener("message", onMessage); liveApi()?.pause(); });
    $("[data-play]").addEventListener("click", first(toggle));
    $("[data-big]").addEventListener("click", () => player.play());
    $("[data-full]").addEventListener("click", fullScreen);
    $("[data-seek]").addEventListener("input", (e) => { started = true; player.seek(Number(e.target.value)); });
    const speedBtn = $("[data-speed]");
    if (speedBtn) {
      const speeds = [1, 1.25, 1.5, 0.75];
      let speed = Number(setting("speed", "1"));
      const setSpeed = (s) => { speed = s; speedBtn.textContent = `${s}×`; localStorage.setItem("speed", String(s)); if (liveApi()) liveApi().rate = s; };
      frame.addEventListener("load", () => setSpeed(speed));
      setSpeed(speeds.includes(speed) ? speed : 1);
      speedBtn.addEventListener("click", () => setSpeed(speeds[(speeds.indexOf(speed) + 1) % speeds.length]));
    }
    const cc = $("[data-cc]"), capBox = $("[data-caption]");
    if (cc) {
      const setCaptions = (on) => { cc.setAttribute("aria-pressed", String(on)); capBox.style.visibility = on ? "" : "hidden"; localStorage.setItem("captions", on ? "1" : "0"); };
      setCaptions(setting("captions", "1") !== "0");
      cc.addEventListener("click", () => setCaptions(cc.getAttribute("aria-pressed") !== "true"));
    }
    if (keys) {
      // Space, arrows, C, F (not while typing or on a button, where space already clicks).
      const onKey = (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(e.target.tagName)) return;
        if (e.key === " " || e.key === "k") { e.preventDefault(); toggle(); }
        else if (e.key === "ArrowLeft") player.seek(Math.max(0, time - 5));
        else if (e.key === "ArrowRight") player.seek(Math.min(l.duration, time + 5));
        else if (e.key === "c") cc?.click();
        else if (e.key === "f") fullScreen();
      };
      document.addEventListener("keydown", onKey);
      cleanup.push(() => document.removeEventListener("keydown", onKey));
    }
  } else {
    const video = $("video");
    player = { play: () => video.play(), pause: () => video.pause(), seek: (t) => { video.currentTime = t; } };
    const tick = () => update(video.currentTime, !video.paused);
    ["timeupdate", "play", "pause", "seeked"].forEach((e) => video.addEventListener(e, tick));
    cleanup.push(() => video.pause());
  }
  return { player, stop: () => cleanup.forEach((f) => f()) };
}

// ---- Welcome (signed out) ----
async function showWelcome() {
  document.title = "KRWAL: animated video lessons from a topic or your notes";
  view.innerHTML = `
    <section class="hero wrap">
      <div class="hero__text">
        <p class="pill">Free · Class 11, Class 12 and university</p>
        <h1>Animated video lessons from a topic or your notes</h1>
        <p class="lead">Type a topic heading and KRWAL explains it from the bare basics. Or upload a PDF, paste your notes or a ChatGPT answer, and get a narrated, animated lesson of about two minutes.</p>
        <div class="btn-row">
          <a class="btn btn--primary" href="#/signup">Create a free account ${ICON.arrow}</a>
          <a class="btn btn--secondary" href="#/signin">Sign in</a>
        </div>
      </div>
      <div class="hero__demo" id="demo"><div class="screen"></div></div>
    </section>

    <section class="band">
      <div class="wrap">
        <h2>Two ways to start a lesson</h2>
        <div class="ways">
          <article class="card way">
            <div class="way__mock" aria-hidden="true">
              <span class="mock-label">Topic heading</span>
              <div class="mock-input">How does an electric motor work?</div>
              <div class="mock-chips"><span>Class 12</span><span class="on">Generate lesson</span></div>
            </div>
            <h3>Start from a topic heading</h3>
            <p>Write only the heading. The lesson begins with what the thing is and what it is for, in everyday words, then shows how it works.</p>
          </article>
          <article class="card way">
            <div class="way__mock" aria-hidden="true">
              <span class="mock-label">Notes or PDF</span>
              <div class="mock-file">${ICON.file}<span>physics-ch4-moving-charges.pdf</span><small>2.1 MB</small></div>
              <div class="mock-paste">${ICON.text}<span>Or paste notes, or an answer from ChatGPT</span></div>
            </div>
            <h3>Start from your own notes</h3>
            <p>Upload a PDF, or paste class notes or a ChatGPT answer. The lesson keeps their terms and formulas and says what it adds.</p>
          </article>
        </div>
      </div>
    </section>

    <section class="wrap features">
      <h2>What every lesson includes</h2>
      <ul class="rows">
        <li><strong>Narrated animation</strong><span>Real-looking moving parts: gears, engines, circuits, a beating heart, orbits.</span></li>
        <li><strong>Chapters and transcript</strong><span>Jump to any part, or read along line by line.</span></li>
        <li><strong>Key terms and a quiz</strong><span>Each new word explained, and one question to check yourself.</span></li>
        <li><strong>MP4 and subtitles</strong><span>Download the video, the transcript and a .vtt subtitle file.</span></li>
      </ul>
    </section>`;

  // The lesson in the hero: one made by KRWAL, playable without an account.
  const box = document.getElementById("demo");
  const l = await api(`/api/lessons/${DEMO}`).catch(() => null);
  if (!box?.isConnected) return;
  if (!l) { box.innerHTML = `<div class="screen screen--empty"><p>The demo lesson is not on this computer yet.</p></div>`; return; }
  box.innerHTML = `${playerHtml(l, { controls: "small" })}
    <p class="demo-title"><strong>${esc(l.title)}</strong> <span class="muted">${esc(levelName(levelId(l.level) ?? ""))} · ${clock(l.duration)} · made by KRWAL</span></p>`;
  stop = wirePlayer(box, l).stop;
}

// ---- Sign in and sign up ----
function showAuth(page) {
  const up = page === "signup";
  document.title = up ? "Create your KRWAL account" : "Sign in to KRWAL";
  view.innerHTML = `
    <section class="auth wrap">
      <form class="card auth__card" novalidate>
        <h1>${up ? "Create your KRWAL account" : "Sign in to KRWAL"}</h1>
        <p class="muted">${up ? "Your lessons are kept in your account. Nobody else sees them." : "Your lessons are waiting in your account."}</p>
        <div class="field">
          <label for="email">Email</label>
          <input id="email" type="email" autocomplete="email" required aria-describedby="emailErr">
          <p class="field__error" id="emailErr" hidden></p>
        </div>
        <div class="field">
          <label for="password">Password</label>
          <input id="password" type="password" autocomplete="${up ? "new-password" : "current-password"}" required aria-describedby="passwordErr${up ? " passwordHint" : ""}">
          ${up ? `<p class="hint" id="passwordHint">At least 8 characters.</p>` : ""}
          <p class="field__error" id="passwordErr" hidden></p>
        </div>
        <button class="btn btn--primary btn--wide" type="submit">${up ? "Create account" : "Sign in"}</button>
        <p class="form__status" role="status" id="status"></p>
        <p class="switch">${up ? `Already have an account? <a href="#/signin">Sign in</a>` : `New to KRWAL? <a href="#/signup">Create an account</a>`}</p>
      </form>
      <p class="auth__note">Accounts and lessons are stored on this computer only.</p>
    </section>`;
  const form = view.querySelector("form"), email = document.getElementById("email"), password = document.getElementById("password");
  const show = (field, message) => {
    for (const f of ["email", "password"]) {
      const err = document.getElementById(`${f}Err`), input = document.getElementById(f), mine = f === field;
      err.hidden = !mine; err.textContent = mine ? message : "";
      if (mine) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
    }
    if (field) document.getElementById(field).focus();
  };
  email.focus();
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    show(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) return show("email", "Write an email address with an @, like name@school.edu.");
    if (up && password.value.length < 8) return show("password", "Use a password of at least 8 characters.");
    if (!password.value) return show("password", "Write your password.");
    const button = form.querySelector("button[type=submit]"), status = document.getElementById("status");
    button.disabled = true;
    const slow = setTimeout(() => { status.textContent = up ? "Creating your account…" : "Signing in…"; }, 300);
    try {
      me = (await post(up ? "/api/signup" : "/api/signin", { email: email.value, password: password.value })).user;
      location.hash = "#/";
    } catch (err) {
      show(err.field === "email" ? "email" : "password", err.message);
    } finally { clearTimeout(slow); status.textContent = ""; button.disabled = false; }
  });
}

// ---- Lesson cards ----
function card(l) {
  const stage = progress.stage(l.id), still = Math.round(l.duration * 0.35);
  const thumb = l.mp4
    ? `<video src="/lesson/${esc(l.id)}/video.mp4#t=${still}" data-still="${still}" preload="metadata" muted playsinline tabindex="-1" aria-hidden="true"></video>`
    : `<span class="name">${esc(l.title)}</span>`;
  return `<a class="card lcard" href="#/lesson/${esc(l.id)}">
    <div class="thumb">${thumb}<span class="dur">${clock(l.duration)}</span>
      ${stage !== "new" ? `<span class="state ${stage}">${stage === "passed" ? "Quiz passed" : "Watched"}</span>` : ""}</div>
    <div class="meta"><div class="t">${esc(l.title)}</div>
      <div class="sub">${levelTag(l.level)}<span>${new Date(l.made).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span></div></div>
  </a>`;
}
function liven(root) {
  root.querySelectorAll(".lcard").forEach((a) => {
    const v = a.querySelector("video");
    if (!v) return;
    a.addEventListener("mouseenter", () => v.play().catch(() => {}));
    a.addEventListener("mouseleave", () => { v.pause(); v.currentTime = Number(v.dataset.still); });
  });
}
const emptyLessons = `<div class="empty"><p><strong>No lessons yet.</strong></p><p class="muted">Lessons you make appear here, and only in your account.</p></div>`;

// ---- New lesson (signed in) ----
async function showCreate() {
  document.title = "New lesson · KRWAL";
  const state = { mode: setting("mode", "topic"), level: setting("level", "class12"), pdf: null };
  if (!LEVELS[state.level]) state.level = "class12";
  // One idea per block: what KRWAL does, the box to start a lesson, an example to watch, then the student's own lessons.
  view.innerHTML = `
    <section class="wrap home">
      <div class="home__hero">
        <span class="home__mark" aria-hidden="true">K</span>
        <h1>Any topic, as an animated video lesson</h1>
        <p class="lead">Type a topic heading or add your notes. KRWAL explains it from the basics with a voice and real moving pictures, in about two minutes.</p>
      </div>
      <form class="card composer" id="make" novalidate>
        <div class="seg" role="tablist" aria-label="Start from">
          <button type="button" role="tab" data-mode="topic">${ICON.text}Topic heading</button>
          <button type="button" role="tab" data-mode="notes">${ICON.file}Notes or PDF</button>
        </div>

        <div data-panel="topic">
          <label class="sr-only" for="topic">Topic heading</label>
          <input class="topic" id="topic" maxlength="200" autocomplete="off" placeholder="How does an electric motor work?">
        </div>

        <div data-panel="notes" hidden>
          <div class="drop" id="drop">
            ${ICON.file}
            <div><strong>Drop a PDF here, or <button type="button" class="linkish" id="pick">choose a file</button></strong>
              <small>PDF up to 10 MB, or a .txt or .md file</small></div>
            <input type="file" id="file" accept=".pdf,application/pdf,.txt,.md,text/plain,text/markdown" hidden>
          </div>
          <p class="file-status" id="fileStatus" role="status"></p>
          <label class="label" for="notes">Notes <span class="muted">· paste them, or check what was read from the PDF</span></label>
          <textarea id="notes" maxlength="${NOTES_MAX}" rows="9" placeholder="Paste your notes here."></textarea>
          <div class="notes-bar"><span>Notes are sent to Google's free Gemini service. Don't paste anything private.</span><span class="count" id="count">0 / ${NOTES_MAX.toLocaleString()}</span></div>
          <label class="label" for="title">Lesson title <span class="muted">· optional</span></label>
          <input class="topic topic--small" id="title" maxlength="200" autocomplete="off" placeholder="Moving charges and magnetism">
        </div>

        <div class="go-row">
          <label class="lvl" for="level">Level
            <select id="level">${Object.entries(LEVELS).map(([id, [name]]) => `<option value="${id}">${name}</option>`).join("")}</select></label>
          <button class="btn btn--primary" id="go" type="submit">Make lesson ${ICON.arrow}</button>
        </div>
        <p class="go-meta"><span id="levelNote"></span> <span id="goMeta"></span></p>
        <p class="error" id="error" hidden></p>
      </form>
      <div id="job"></div>
    </section>
    <section class="wrap example" id="example" hidden>
      <div class="section-head"><h2>See what you get</h2><span class="muted small">Ready-made examples, free to watch</span></div>
      <div class="example__chips" role="tablist" aria-label="Examples" id="exChips"></div>
      <div class="example__player" id="exPlayer"></div>
    </section>
    <section class="wrap mine" id="mine" hidden>
      <div class="section-head"><h2>Your lessons</h2><a class="link" href="#/lessons" id="all" hidden>See all</a></div>
      <div class="grid" id="recent"></div>
    </section>`;

  const $ = (id) => document.getElementById(id);
  const topic = $("topic"), notes = $("notes"), title = $("title"), error = $("error");
  let lessons = [];
  const fail = (msg) => { error.textContent = msg; error.hidden = false; };

  const render = () => {
    view.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.mode === state.mode)));
    view.querySelectorAll("[data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== state.mode; });
    $("level").value = state.level;
    $("levelNote").textContent = LEVELS[state.level][1];
    $("count").textContent = `${notes.value.length.toLocaleString()} / ${NOTES_MAX.toLocaleString()}`;
    // The time is measured on lessons made on this computer, not promised.
    const watch = median(lessons.filter((l) => l.madeIn).map((l) => l.madeIn.watchableAfter));
    $("goMeta").textContent = `Ready in about ${watch ? Math.max(1, Math.round(watch / 60)) : "5"} min · free.`;
  };

  // Examples play right here, from lessons already made: watching one costs no Gemini request.
  let stopExample = () => {};
  async function playExample(e, chips) {
    chips.forEach((c) => c.setAttribute("aria-selected", String(c.dataset.lesson === e.lessonId)));
    stopExample();
    const box = $("exPlayer"), l = await api(`/api/lessons/${e.lessonId}`).catch(() => null);
    if (!box?.isConnected || !l) return;
    box.innerHTML = `${playerHtml(l, { controls: "small" })}
      <p class="demo-title"><a href="#/lesson/${esc(l.id)}"><strong>${esc(l.title)}</strong></a> <span class="muted">${esc(levelName(levelId(l.level) ?? ""))} · ${clock(l.duration)}</span></p>`;
    stopExample = wirePlayer(box, l).stop;
  }
  api("/api/examples").then((list) => {
    if (!list.length || !$("exChips")) return;
    $("example").hidden = false;
    $("exChips").innerHTML = list.map((e) => `<button type="button" role="tab" data-lesson="${esc(e.lessonId)}">${esc(e.topic)}</button>`).join("");
    const chips = [...$("exChips").querySelectorAll("button")];
    chips.forEach((c, i) => c.addEventListener("click", () => playExample(list[i], chips)));
    playExample(list[0], chips);
  }).catch(() => {});
  view.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
    state.mode = b.dataset.mode; localStorage.setItem("mode", state.mode); error.hidden = true; render();
    (state.mode === "topic" ? topic : notes).focus();
  }));
  $("level").addEventListener("change", (e) => { state.level = e.target.value; localStorage.setItem("level", state.level); render(); });
  notes.addEventListener("input", render);

  // Files: a PDF is read by Gemini on the server (one free call); text files are read here.
  const fileStatus = $("fileStatus");
  async function takeFile(f) {
    error.hidden = true;
    if (!f) return;
    const isPdf = /\.pdf$/i.test(f.name) || f.type === "application/pdf";
    if (isPdf) {
      if (f.size > PDF_MAX) return fail(`That PDF is ${(f.size / 1048576).toFixed(1)} MB. Upload one of at most 10 MB, such as the chapter this lesson is about.`);
      fileStatus.innerHTML = `<span class="spin" aria-hidden="true"></span> Reading ${esc(f.name)}… this uses one free Gemini call.`;
      $("drop").classList.add("busy");
      try {
        const r = await api("/api/notes/pdf", { method: "POST", headers: { "content-type": "application/pdf" }, body: f });
        notes.value = r.text;
        if (!title.value.trim() && r.title) title.value = r.title;
        state.pdf = f.name;
        fileStatus.textContent = `Read ${r.text.length.toLocaleString()} characters from ${f.name}. Check them below, then generate.`;
      } catch (err) { fileStatus.textContent = ""; fail(err.message); }
      finally { $("drop").classList.remove("busy"); render(); }
      return;
    }
    if (!/\.(txt|md|markdown)$/i.test(f.name) && !/^text\//.test(f.type)) return fail("Upload a PDF, .txt or .md file. For Word or slides, save them as PDF first.");
    const text = await f.text();
    notes.value = text.slice(0, NOTES_MAX);
    state.pdf = null;
    fileStatus.textContent = text.length > NOTES_MAX ? `${f.name} has ${text.length.toLocaleString()} characters; the first ${NOTES_MAX.toLocaleString()} were kept.` : `Read ${f.name}.`;
    render();
  }
  $("pick").addEventListener("click", () => $("file").click());
  $("file").addEventListener("change", (e) => { takeFile(e.target.files[0]); e.target.value = ""; });
  const drop = $("drop");
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); takeFile(e.dataTransfer.files[0]); });

  $("make").addEventListener("submit", async (e) => {
    e.preventDefault();
    error.hidden = true;
    let t = "", n = "";
    if (state.mode === "topic") {
      t = topic.value.trim();
      if (t.length < 3) { topic.focus(); return fail("Write a topic heading of at least 3 characters."); }
    } else {
      n = notes.value.trim();
      if (n.length < 40) { notes.focus(); return fail("Upload a PDF or paste your notes first (at least a few sentences)."); }
      t = title.value.trim() || n.split("\n").map((s) => s.replace(/^[#*\-\s\d.]+/, "").trim()).find((s) => s.length >= 3)?.slice(0, 90) || "My notes";
    }
    const request = { topic: t, level: state.level, notes: n, fromPdf: Boolean(state.pdf && n) };
    const send = (again) => post("/api/make", { ...request, again });
    try {
      const r = await send(false);
      if (r.existing) {
        // Don't spend free calls on a lesson this account already has.
        error.innerHTML = `You already have this lesson. <a href="#/lesson/${esc(r.existing)}">Watch it</a> or <button type="button" class="linkish" id="again">make a new one</button>.`;
        error.hidden = false;
        $("again").addEventListener("click", async () => {
          error.hidden = true;
          try { await send(true); poll(); } catch (err) { fail(err.message); }
        });
        return;
      }
      if (r.example) {
        error.innerHTML = `This is one of the examples, already made: <a href="#/lesson/${esc(r.example.lessonId)}">${esc(r.example.title)}</a> <span class="muted">(${esc(levelName(r.example.level))})</span>. It uses none of your free lessons. Or <button type="button" class="linkish" id="again">make a new one</button>.`;
        error.hidden = false;
        $("again").addEventListener("click", async () => {
          error.hidden = true;
          try { await send(true); poll(); } catch (err) { fail(err.message); }
        });
        return;
      }
      if (r.library) {
        // Reviewed lessons from the library: free to watch. Nothing plays until the student picks one.
        const pick = (e) => `<a href="#/lesson/${esc(e.lessonId)}">${esc(e.title)}</a> <span class="muted">(${esc(levelName(e.level))})</span>`;
        const { exact, suggestions } = r.library;
        error.innerHTML = (exact ? `There is a reviewed lesson on this: ${pick(exact)}. It uses none of your free lessons.`
          : `These reviewed lessons may be what you need: ${suggestions.map(pick).join(", ")}.`)
          + ` Or <button type="button" class="linkish" id="again">make a new one</button>.`;
        error.hidden = false;
        $("again").addEventListener("click", async () => {
          error.hidden = true;
          try { await send(true); poll(); } catch (err) { fail(err.message); }
        });
        return;
      }
      poll();
    } catch (err) { fail(err.message); }
  });

  async function loadLessons() {
    lessons = await api("/api/lessons").catch(() => []);
    const recent = $("recent");
    if (!recent) return;
    // Shown only once there is something to show; three at most, the rest under My lessons.
    $("mine").hidden = !lessons.length;
    recent.innerHTML = lessons.slice(0, 3).map(card).join("");
    liven(recent);
    $("all").hidden = lessons.length <= 3;
    $("all").textContent = `See all ${lessons.length}`;
    render();
  }

  let timer = null, lastState = null;
  async function poll() {
    clearTimeout(timer);
    const job = await api("/api/job").catch(() => null);
    showJob(job, lessons);
    if (job?.state === "running" || job?.state === "busy") timer = setTimeout(poll, job.state === "busy" ? 5000 : 1000);
    const now = `${job?.state}/${job?.watchable}`;
    if (lastState && now !== lastState) loadLessons();
    lastState = now;
  }
  stop = () => { clearTimeout(timer); stopExample(); };
  render();
  poll();
  loadLessons();
}

function showJob(job, lessons) {
  const box = document.getElementById("job"), go = document.getElementById("go");
  if (!box) return;
  if (go) go.disabled = job?.state === "running" || job?.state === "busy";
  if (job?.state === "busy") { box.innerHTML = `<div class="card job"><p class="muted" style="margin:0">Another lesson is being made on this computer. You can start yours when it finishes.</p></div>`; return; }
  if (!job || job.state === "cancelled") { box.innerHTML = ""; return; }
  const running = job.state === "running", done = job.state === "done";
  const took = Object.fromEntries(job.stages.map((s) => [s.name, s.seconds]));
  const steps = job.steps.map((name, i) => {
    const cls = done || i < job.step ? "done" : running && i === job.step ? "now" : "";
    const skipped = (done || i < job.step) && took[name] === undefined;
    return `<li class="${cls}">${esc(name)}<span class="t">${took[name] !== undefined ? clock(took[name]) : skipped ? "not needed" : ""}</span></li>`;
  }).join("");
  const fraction = done ? 1 : Math.min(0.97, (job.step + (running ? 0.5 : 0)) / job.steps.length);
  const typical = median((lessons ?? []).filter((l) => l.madeIn).map((l) => l.madeIn.watchableAfter));
  const status = running ? (job.watchable ? "Ready to watch · the MP4 is still rendering" : `Step ${Math.min(job.step + 1, job.steps.length)} of ${job.steps.length}${typical ? ` · usually watchable after ${clock(typical)}` : ""}`)
    : done ? "Done" : "Stopped";
  box.innerHTML = `
    <div class="card job">
      <div class="job-head">
        <div><span class="muted small">${running ? "Making your lesson" : done ? "Lesson made" : "Not finished"}</span>
          <strong>${esc(job.topic)}</strong>${job.level ? ` <span class="tag">${esc(levelName(job.level))}</span>` : ""}</div>
        <span class="job-time">${clock(job.seconds)}</span>
      </div>
      <div class="bar ${done ? "done" : job.state === "failed" ? "failed" : ""}"><i style="width:${Math.round(fraction * 100)}%"></i></div>
      <div class="muted small">${esc(status)}</div>
      <ol class="steps">${steps}</ol>
      ${job.error ? `<p class="error" style="white-space:pre-line">${esc(job.error)}</p>` : ""}
      <div class="btn-row">
        ${done || job.watchable ? `<a class="btn btn--primary" href="#/lesson/${esc(job.id)}">${ICON.play} Watch the lesson</a>` : ""}
        ${running ? `<button type="button" class="btn btn--secondary" id="cancel">Cancel</button>` : ""}
      </div>
      <details><summary>Details</summary><pre>${esc(job.log.join("\n"))}</pre></details>
    </div>`;
  document.getElementById("cancel")?.addEventListener("click", async () => { showJob(await post("/api/cancel"), lessons); });
}

// ---- My lessons ----
async function showLessons() {
  document.title = "My lessons · KRWAL";
  view.innerHTML = `
    <section class="wrap page-head"><h1>My lessons</h1></section>
    <section class="wrap">
      <div class="lib-tools" id="tools" hidden><input class="search" id="search" type="search" placeholder="Search your lessons" aria-label="Search your lessons"></div>
      <div class="grid" id="grid"><p class="muted">Loading…</p></div>
    </section>`;
  const lessons = await api("/api/lessons").catch(() => []);
  const grid = document.getElementById("grid"), search = document.getElementById("search");
  if (!grid) return;
  document.getElementById("tools").hidden = lessons.length < 4;
  const show = () => {
    const q = search.value.trim().toLowerCase();
    const shown = lessons.filter((l) => !q || `${l.title} ${l.objective}`.toLowerCase().includes(q));
    grid.innerHTML = !lessons.length ? `${emptyLessons}<p class="empty-go"><a class="btn btn--primary" href="#/">Make your first lesson ${ICON.arrow}</a></p>`
      : shown.length ? shown.map(card).join("") : `<div class="empty"><p class="muted">No lessons match.</p></div>`;
    liven(grid);
  };
  search.addEventListener("input", show);
  show();
}

// ---- One lesson ----
async function showLesson(id) {
  let l;
  const back = me ? `<a class="back" href="#/lessons">← My lessons</a>` : `<a class="back" href="#/">← KRWAL</a>`;
  try { l = await api(`/api/lessons/${id}`); } catch { view.innerHTML = `<section class="wrap lesson">${back}<p class="error">That lesson is not in your account.</p></section>`; return; }
  document.title = `${l.title} · KRWAL`;
  const examiner = l.generated?.examiner;
  view.innerHTML = `
    <section class="wrap lesson">
      ${back}
      <div class="lesson-head">
        <h1>${esc(l.title)}</h1>
        <div class="sub">${levelTag(l.level) || (l.level ? `<span>${esc(l.level)}</span>` : "")}<span>${clock(l.duration)}</span><span>${l.scenes.length} chapters</span></div>
        <p class="lead">${esc(l.objective)}</p>
      </div>
      <div class="watch">
        <div>
          ${playerHtml(l)}
          <div class="actions">
            ${l.mp4 ? `<a class="btn btn--secondary" href="/lesson/${esc(id)}/video.mp4?download" download>${ICON.down} MP4</a>` : `<span class="wait">The MP4 is still being rendered; come back in a minute.</span>`}
            <a class="btn btn--secondary" href="/lesson/${esc(id)}/transcript.txt?download" download>${ICON.down} Transcript</a>
            <a class="btn btn--secondary" href="/lesson/${esc(id)}/captions.vtt?download" download>${ICON.down} Subtitles</a>
          </div>
          ${l.media === "live" ? `<p class="keys"><kbd>Space</kbd> play or pause · <kbd>←</kbd> <kbd>→</kbd> 5 seconds · <kbd>C</kbd> captions · <kbd>F</kbd> full screen</p>` : ""}
        </div>
        <aside class="card side">
          <div class="tabs" role="tablist">
            <button role="tab" data-tab="chapters" aria-selected="true">Chapters</button>
            <button role="tab" data-tab="transcript" aria-selected="false">Transcript</button>
            <button role="tab" data-tab="keywords" aria-selected="false">Key terms</button>
          </div>
          <div class="panel" data-panel="chapters">${l.scenes.map((s) => `<button class="chap" data-t="${s.start}" data-scene="${esc(s.id)}"><span class="clock">${clock(s.start)}</span><span>${esc(s.title)}</span></button>`).join("")}</div>
          <div class="panel" data-panel="transcript" hidden>${l.scenes.map((s) => `<h3>${esc(s.title)}</h3>${s.lines.map((x) => `<p class="line" data-t="${x.start}"><span class="clock">${clock(x.start)}</span><span>${esc(x.text)}</span></p>`).join("")}`).join("")}</div>
          <div class="panel" data-panel="keywords" hidden>${l.keywords.map((k) => `<div class="kw"><div class="term">${esc(k.term)}</div><div class="meaning">${esc(k.meaning)}</div></div>`).join("")}</div>
        </aside>
      </div>
      <div class="below">
        <section class="card quiz">
          <h2>Check yourself</h2>
          <p class="q">${esc(l.quiz.question)}</p>
          <div class="options">${l.quiz.options.map((o, i) => `<button data-i="${i}"><span class="letter">${"ABCDEF"[i]}</span><span>${esc(o.text)}</span></button>`).join("")}</div>
          <p class="feedback" id="feedback" aria-live="polite"></p>
        </section>
        <section class="card about">
          <h2>About this lesson</h2>
          <dl>
            <div><dt>Facts from</dt><dd>${esc(l.source)}</dd></div>
            ${examiner ? `<div><dt>Checked</dt><dd>An AI examiner read it before recording: ${examiner.problems.filter((p) => p.severity === "error").length} error(s) found and sent back to be fixed; level fit ${esc(examiner.levelFit)}/10.</dd></div>` : ""}
            ${l.made ? `<div><dt>Made in</dt><dd>${clock(l.made.total)} (ready to watch after ${clock(l.made.watchableAfter)})</dd></div>` : ""}
            ${l.beyondNotes?.length ? `<div><dt>Not in your notes</dt><dd><ul>${l.beyondNotes.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></dd></div>` : ""}
            ${l.simplifications.length ? `<div><dt>To keep it short, it assumes</dt><dd><ul>${l.simplifications.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></dd></div>` : ""}
            <div><dt>Made with</dt><dd>Voice: Kokoro-82M (synthetic). ${l.generated ? `Script by Google Gemini, checked by KRWAL's rules${l.review === "approved" ? "; reviewed and approved by a person for the KRWAL library" : "; not yet reviewed by a person"}.` : "Written with help from an AI assistant and checked against the source."}</dd></div>
          </dl>
        </section>
      </div>
    </section>`;

  view.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
    view.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    view.querySelectorAll(".side [data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== b.dataset.tab; });
  }));

  let lastLine = null;
  const { player, stop: stopPlayer } = wirePlayer(view, l, (t, playing, line) => {
    const scene = l.scenes.findLast((s) => t >= s.start)?.id;
    view.querySelectorAll(".chap").forEach((b) => b.classList.toggle("now", t > 0 && b.dataset.scene === scene));
    if (line !== lastLine) {
      lastLine = line;
      view.querySelectorAll(".line").forEach((p) => {
        const now = line != null && Number(p.dataset.t) === line.start;
        p.classList.toggle("now", now);
        if (now && playing && !p.parentElement.hidden) p.parentElement.scrollTo({ top: p.offsetTop - 80, behavior: "smooth" });
      });
    }
  }, { keys: true });
  stop = stopPlayer;
  view.querySelectorAll(".side [data-t]").forEach((el) => el.addEventListener("click", () => { player.seek(Number(el.dataset.t)); player.play(); }));

  const feedback = document.getElementById("feedback");
  view.querySelectorAll(".quiz button").forEach((b) => b.addEventListener("click", () => {
    const o = l.quiz.options[Number(b.dataset.i)];
    view.querySelectorAll(".quiz button").forEach((x) => x.classList.remove("right", "wrong"));
    b.classList.add(o.correct ? "right" : "wrong");
    feedback.textContent = o.feedback;
    feedback.classList.toggle("good", o.correct);
    if (o.correct) { progress.mark("passed", id); view.querySelectorAll(".quiz button").forEach((x) => (x.disabled = true)); }
  }));
}
