/* bibley-welcome.js - Bibley 10.2 (2026-12-06): the welcome screen (window.BibleyWelcome).
   Was 10.1: shown once per account after moving to Bibley's new server. 10.2 makes it everyone's:
   - The Potter's Wheel > Welcome screen (Settings) (on by default, for everyone): shows each time Bibley opens (once per app session, so
     the one silent reload Bibley may do right after starting never shows it twice). Turn it off there.
   - Customize: the greeting ("hello" is written by hand in gold; any other word fades in, up to 24 letters), the colours
     (Navy & gold, Sunrise, Ocean, Forest, Royal purple, Rose, Midnight) with a live preview in Settings, and how long it
     shows (Short about 2.8 s, Normal about 4.5 s, Long about 7 s).
   - Music: a soft looping pad with chimes, made on the spot with the Web Audio API (no audio files, nothing to license).
     It tries to start the moment the screen opens (installed apps and sites you use a lot are often allowed to play
     sound straight away) and otherwise starts on the first tap or key press: tapping the background while it is silent
     turns the music on instead of skipping (the Skip button always skips). The speaker button mutes it (remembered).
   - New users (the first time Bibley opens on a device with no account, or the first account made on a device that never
     saw it): "Hello, new user." + "Welcome to Bibley" with Take a quick tour / Skip (bibley-tour.js). It waits for a choice.
     The reading-plan welcome (bibley-planmaker.js) and What's new (bibley-studio.js) wait until it and the tour are done.
   - The 10.1 welcome after moving to the new server still shows (once per account), in the chosen colours.
   Reduced motion (The Potter's Wheel > Look & colour > Animations, an Accessibility / Low data mode, or the phone's setting): no drawing
   or drifting, a short fade instead.
   Stored (device-only, not synced): "bibley_welcome_v1" {seen:{userId:time}, mute, pending, newUser, pendingNew} (10.1 key,
   new fields added) and "bibley_welcome_prefs_v1" {on, text, grad, dur}; sessionStorage "bibley_welcome_session".
   Public: window.BibleyWelcome = { show({user, how, force, newUser, preview}), prime(), skip(), isShowing(), mute(on), muted(),
     prefs(), setPrefs(patch), GRADS, DURS, previewHtml(prefs), busy(), after(fn), signedUp(user) } */
(() => {
  "use strict";
  if (window.BibleyWelcome) return;
  const K = "bibley_welcome_v1", KP = "bibley_welcome_prefs_v1", KS = "bibley_welcome_session";
  const HELLO = "M14.0 150.0 C18.3 146.3 30.7 138.0 40.0 128.0 C49.3 118.0 61.3 103.3 70.0 90.0 C78.7 76.7 87.0 59.3 92.0 48.0 C97.0 36.7 100.0 28.3 100.0 22.0 C100.0 15.7 95.3 10.7 92.0 10.0 C88.7 9.3 83.3 11.3 80.0 18.0 C76.7 24.7 74.3 36.3 72.0 50.0 C69.7 63.7 67.7 83.3 66.0 100.0 C64.3 116.7 61.3 146.7 62.0 150.0 C62.7 153.3 65.7 128.7 70.0 120.0 C74.3 111.3 82.0 102.0 88.0 98.0 C94.0 94.0 101.7 93.7 106.0 96.0 C110.3 98.3 112.7 104.7 114.0 112.0 C115.3 119.3 112.3 133.3 114.0 140.0 C115.7 146.7 119.7 151.0 124.0 152.0 C128.3 153.0 134.0 150.0 140.0 146.0 C146.0 142.0 152.7 133.7 160.0 128.0 C167.3 122.3 179.0 117.0 184.0 112.0 C189.0 107.0 191.0 101.3 190.0 98.0 C189.0 94.7 183.0 91.0 178.0 92.0 C173.0 93.0 163.7 98.0 160.0 104.0 C156.3 110.0 155.0 120.7 156.0 128.0 C157.0 135.3 160.7 144.3 166.0 148.0 C171.3 151.7 181.3 151.3 188.0 150.0 C194.7 148.7 199.7 146.7 206.0 140.0 C212.3 133.3 219.7 123.0 226.0 110.0 C232.3 97.0 239.7 76.0 244.0 62.0 C248.3 48.0 251.7 34.3 252.0 26.0 C252.3 17.7 249.0 13.0 246.0 12.0 C243.0 11.0 237.3 12.0 234.0 20.0 C230.7 28.0 228.0 45.0 226.0 60.0 C224.0 75.0 222.3 95.7 222.0 110.0 C221.7 124.3 221.3 139.0 224.0 146.0 C226.7 153.0 233.3 152.3 238.0 152.0 C242.7 151.7 246.3 151.0 252.0 144.0 C257.7 137.0 265.7 123.7 272.0 110.0 C278.3 96.3 285.7 76.0 290.0 62.0 C294.3 48.0 297.7 34.3 298.0 26.0 C298.3 17.7 295.0 13.0 292.0 12.0 C289.0 11.0 283.3 12.0 280.0 20.0 C276.7 28.0 274.0 45.0 272.0 60.0 C270.0 75.0 268.3 95.7 268.0 110.0 C267.7 124.3 267.3 139.0 270.0 146.0 C272.7 153.0 279.0 152.3 284.0 152.0 C289.0 151.7 294.3 149.7 300.0 144.0 C305.7 138.3 311.3 125.3 318.0 118.0 C324.7 110.7 333.3 102.3 340.0 100.0 C346.7 97.7 354.0 100.0 358.0 104.0 C362.0 108.0 364.7 117.0 364.0 124.0 C363.3 131.0 359.0 141.7 354.0 146.0 C349.0 150.3 339.3 152.0 334.0 150.0 C328.7 148.0 322.7 141.0 322.0 134.0 C321.3 127.0 326.0 113.7 330.0 108.0 C334.0 102.3 340.7 101.3 346.0 100.0 C351.3 98.7 355.3 100.7 362.0 100.0 C368.7 99.3 378.3 98.0 386.0 96.0 C393.7 94.0 404.3 89.3 408.0 88.0";
  // The colour presets: background glows (b = deep base, mid, edge; g1-g3 = drifting glows), title / subtitle ink, and the pen (3 stops)
  const GRADS = [
    { id: "navy", name: "Navy & gold", b: ["#1d2a4d", "#121a31", "#0a0f1d"], g: ["#2b3d70", "#c9a86770", "#e8d9a833"], ink: "#f6eedb", sub: "#cdbf9c", pen: ["#f3e6bf", "#d9bb7a", "#b8924f"], acc: "#c9a867" },
    { id: "sunrise", name: "Sunrise", b: ["#6b2a3a", "#3a1830", "#1a0d1f"], g: ["#e0784a88", "#f2b25c77", "#ffd9a044"], ink: "#fff3e4", sub: "#f4c9a8", pen: ["#fff1d6", "#ffc27a", "#f08a4b"], acc: "#f2b25c" },
    { id: "ocean", name: "Ocean", b: ["#0f4a63", "#0a2b45", "#06162a"], g: ["#1f7fa088", "#4fc3c977", "#a8e6ef33"], ink: "#effbff", sub: "#a9d9e4", pen: ["#e6fbff", "#8fe0ea", "#3fa9c2"], acc: "#6fd0dc" },
    { id: "forest", name: "Forest", b: ["#1f4a33", "#132e22", "#0a1a13"], g: ["#2f6e4a88", "#c9b86766", "#dfe8b033"], ink: "#f2f5e6", sub: "#c8d2a8", pen: ["#f4f0cf", "#d6c47c", "#9c8a45"], acc: "#cdbb72" },
    { id: "royal", name: "Royal purple", b: ["#3f2470", "#25164a", "#120b28"], g: ["#6a42b088", "#c9a86766", "#e6d2ff33"], ink: "#f8f1ff", sub: "#d4c3ec", pen: ["#f7ecc4", "#dcbc78", "#b48b45"], acc: "#d8b56f" },
    { id: "rose", name: "Rose", b: ["#6e2d4a", "#43192f", "#220c19"], g: ["#b0507a88", "#f0a3b866", "#ffe0e833"], ink: "#fff1f5", sub: "#f0c1cf", pen: ["#fff0f3", "#f5b3c4", "#d06e8d"], acc: "#f09ab2" },
    { id: "midnight", name: "Midnight", b: ["#1b1f2e", "#0e1018", "#050609"], g: ["#2a3350aa", "#7d8bb355", "#c8d0e833"], ink: "#eef1f8", sub: "#aab3c8", pen: ["#ffffff", "#cfd6e6", "#8e99b3"], acc: "#b8c2da" }
  ];
  const DURS = { short: { ms: 2800, k: 0.6, name: "Short" }, normal: { ms: 4500, k: 1, name: "Normal" }, long: { ms: 7000, k: 1.35, name: "Long" } };
  const DEF = { on: true, text: "hello", grad: "navy", dur: "normal" };
  const load = () => { try { const v = JSON.parse(localStorage.getItem(K)); return v && typeof v === "object" ? Object.assign({ seen: {} }, v) : { seen: {} }; } catch { return { seen: {} }; } };
  const save = v => { try { localStorage.setItem(K, JSON.stringify(v)); } catch {} };
  function prefs() { let p = {}; try { p = JSON.parse(localStorage.getItem(KP)) || {}; } catch {} const o = Object.assign({}, DEF, p);
    o.on = o.on !== false; o.text = cleanText(o.text) || DEF.text; if (!GRADS.some(g => g.id === o.grad)) o.grad = DEF.grad; if (!DURS[o.dur]) o.dur = DEF.dur; return o; }
  function setPrefs(patch) { const o = Object.assign(prefs(), patch || {}); if ("text" in (patch || {})) o.text = cleanText(o.text) || DEF.text; try { localStorage.setItem(KP, JSON.stringify(o)); } catch {} return prefs(); }
  function cleanText(t) { return String(t == null ? "" : t).replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 24); }
  const grad = id => GRADS.find(g => g.id === id) || GRADS[0];
  const reduced = () => { const c = document.documentElement.classList; if (c.contains("bs-motion-off") || c.contains("bs-motion-reduced")) return true; try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function vars(g, dur) {
    const d = DURS[dur] || DURS.normal;
    return "--bwl-b1:" + g.b[0] + ";--bwl-b2:" + g.b[1] + ";--bwl-b3:" + g.b[2] + ";--bwl-g1:" + g.g[0] + ";--bwl-g2:" + g.g[1] + ";--bwl-g3:" + g.g[2] +
      ";--bwl-ink:" + g.ink + ";--bwl-sub:" + g.sub + ";--bwl-p1:" + g.pen[0] + ";--bwl-p2:" + g.pen[1] + ";--bwl-p3:" + g.pen[2] + ";--bwl-acc:" + g.acc + ";--bwl-k:" + d.k;
  }
  let gid = 0;
  // the greeting: "hello" (any case) is drawn by hand along its path; any other word is set in Fraunces italic and wiped in
  function greetHtml(text, g) {
    if (/^hello$/i.test(text)) { const id = "bwlPen" + (++gid);
      return '<svg class="bwl-hello" viewBox="0 0 420 170" role="img" aria-label="' + esc(text) + '"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + g.pen[0] + '"/><stop offset=".55" stop-color="' + g.pen[1] + '"/><stop offset="1" stop-color="' + g.pen[2] + '"/></linearGradient></defs>' +
        '<path class="bwl-pen" pathLength="1" stroke="url(#' + id + ')" d="' + HELLO + '"/></svg>'; }
    return '<div class="bwl-word" role="img" aria-label="' + esc(text) + '"><span>' + esc(text) + "</span></div>";
  }
  // the small static preview Settings shows (same parts, no sound, scaled down)
  function previewHtml(p) {
    p = Object.assign(prefs(), p || {}); const g = grad(p.grad);
    return '<div class="bwl bwl-pv" style="' + vars(g, p.dur) + '"><div class="bwl-bg" aria-hidden="true"><i class="bwl-g1"></i><i class="bwl-g2"></i><i class="bwl-g3"></i></div><div class="bwl-c">' + greetHtml(cleanText(p.text) || DEF.text, g) + '<h1 class="bwl-t">Welcome to Bibley</h1></div></div>';
  }

  /* ---------- music (Web Audio, synthesized: a slow D major pad loop with chimes) ---------- */
  let ac = null, idleT = 0, voice = null, unlockOn = false, soundAt = 0;
  const test = { primed: false, played: false, stopped: false, startedBy: "", loops: 0, chimes: 0 };
  function ensureAC() { try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; if (!ac) ac = new AC(); return ac; } catch { return null; } }
  function prime() {
    const c = ensureAC(); if (!c) return;
    if (c.state === "suspended") c.resume().catch(() => {});
    test.primed = true;
    clearTimeout(idleT); idleT = setTimeout(() => { if (ac && !voice) ac.suspend().catch(() => {}); }, 180e3);   // not needed after all: let the phone rest
  }
  const PROG = [[146.83, 220, 329.63, 369.99], [123.47, 185, 293.66, 369.99], [98, 196, 293.66, 369.99], [110, 220, 277.18, 329.63]];   // Dadd9, Bm7, Gmaj7, A
  const CHIME = [587.33, 659.25, 739.99, 880, 987.77, 1174.66];   // D major pentatonic, high
  function music(by) {
    if (!ac || ac.state !== "running" || voice) return voice;
    const t0 = ac.currentTime + 0.05, out = ac.createGain(), lp = ac.createBiquadFilter(), dl = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain();
    out.gain.setValueAtTime(0, t0); out.gain.linearRampToValueAtTime(0.5, t0 + 1.2);
    lp.type = "lowpass"; lp.frequency.value = 2300; lp.Q.value = 0.4; dl.delayTime.value = 0.31; fb.gain.value = 0.33; wet.gain.value = 0.32;
    lp.connect(out); lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(out); out.connect(ac.destination);
    const nodes = new Set(), BAR = 4;
    const osc = (f, type, at, len, vol, det) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det || 0;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + Math.min(1.4, len / 3)); g.gain.setValueAtTime(vol, at + len - 1.6); g.gain.linearRampToValueAtTime(0.0001, at + len);
      o.connect(g); g.connect(lp); o.start(at); o.stop(at + len + 0.05); nodes.add(o); o.onended = () => nodes.delete(o); };
    const bell = (f, at, v) => { [[1, v, 1.9], [2.76, v * 0.18, 0.7]].forEach(([m, vol, len]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; o.frequency.value = f * m;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(g); g.connect(lp); o.start(at); o.stop(at + len + 0.05); nodes.add(o); o.onended = () => nodes.delete(o); }); test.chimes++; };
    let bar = 0, next = t0;
    const sched = () => {   // keeps about two bars scheduled ahead; one bar = 4 s, the 4-chord loop repeats every 16 s
      while (next < ac.currentTime + 2 * BAR) {
        PROG[bar % PROG.length].forEach((f, i) => { osc(f, "sine", next, BAR + 1.4, i ? 0.055 : 0.07, i % 2 ? 3 : -3); osc(f, "triangle", next, BAR + 1.4, 0.02, -7); });
        if (bar === 0) { bell(880, next + 0.35, 0.11); bell(1174.66, next + 1.15, 0.09); }
        else { const n = 1 + (bar % 2); for (let k = 0; k < n; k++) bell(CHIME[(bar * 3 + k * 2) % CHIME.length], next + 0.6 + k * 1.3, 0.06); }
        if (bar % PROG.length === PROG.length - 1) test.loops++;
        bar++; next += BAR;
      }
    };
    sched(); const iv = setInterval(sched, 500);
    test.played = true; test.startedBy = by || "load";
    return { stop(fast) { try { clearInterval(iv); const n = ac.currentTime; out.gain.cancelScheduledValues(n); out.gain.setValueAtTime(out.gain.value, n); out.gain.linearRampToValueAtTime(0.0001, n + (fast ? 0.3 : 0.9));
      nodes.forEach(o => { try { o.stop(n + 1); } catch {} }); setTimeout(() => { try { out.disconnect(); } catch {} }, 1300); test.stopped = true; } catch {} } };
  }
  // start the music now if the browser allows it, else on the first tap or key press while the welcome is showing
  function trySound(by) {
    if (!isShowing() || load().mute || voice) return;
    const c = ensureAC(); if (!c) return;
    const go = () => { if (isShowing() && !load().mute && c.state === "running" && !voice) { voice = music(by); soundAt = by === "load" ? 0 : Date.now(); paintSound(); if (by !== "load") linger(3500); } };
    if (c.state === "running") go(); else c.resume().then(go, () => {});
    setTimeout(go, 60);
  }
  function onGesture(e) { if (!isShowing()) return offGesture(); if (e && e.target && e.target.closest && e.target.closest(".bwl-mute, .bwl-skipb, .bwl-btns")) return; trySound("gesture"); }
  function onGestureEv(e) { onGesture(e); }
  function onGestureKey() { if (isShowing()) trySound("gesture"); }
  function offGesture() { if (!unlockOn) return; unlockOn = false; ["pointerdown", "touchend", "mousedown"].forEach(t => document.removeEventListener(t, onGestureEv, true)); document.removeEventListener("keydown", onGestureKey, true); }
  function onGestureSetup() { if (unlockOn) return; unlockOn = true; ["pointerdown", "touchend", "mousedown"].forEach(t => document.addEventListener(t, onGestureEv, true)); document.addEventListener("keydown", onGestureKey, true); }
  const soundOn = () => !!(voice && ac && ac.state === "running");
  // music that starts with a tap gets a few seconds to be heard: the screen stays at least this long from now
  function linger(ms) { if (!isShowing() || kind === "new" || !endAt) return; const left = endAt - Date.now(); if (left >= ms) return; timers.forEach(clearTimeout); timers = [setTimeout(() => finish(false), ms)]; endAt = Date.now() + ms; }

  /* ---------- the screen ---------- */
  let el = null, timers = [], doneCb = null, current = null, kind = "", afterQ = [], busyFlag = false, endAt = 0;
  const isShowing = () => !!(el && el.isConnected);
  function busy() { return busyFlag || isShowing() || !!(window.BibleyTour && window.BibleyTour.isOpen && window.BibleyTour.isOpen()); }
  function after(fn) { if (!busy()) { try { fn(); } catch {} return; } afterQ.push(fn); }
  function release() { if (busy()) return; const q = afterQ; afterQ = []; q.forEach(f => { try { f(); } catch {} }); }
  function paintSound() {
    if (!el) return; const m = load().mute, on = soundOn(), hint = el.querySelector(".bwl-hint");
    if (hint) hint.hidden = m || on;
  }
  function finish(fast) {
    if (!el) return;
    timers.forEach(clearTimeout); timers = [];
    const node = el; el = null; offGesture();
    if (voice) { voice.stop(fast); voice = null; }
    node.classList.add("out"); if (fast) node.classList.add("fast");
    setTimeout(() => { node.remove(); document.documentElement.classList.remove("bwl-on"); }, fast ? 360 : 820);
    const st = load(); if (current) st.seen[current] = Date.now(); delete st.pending; if (kind === "new") delete st.pendingNew; save(st); current = null;
    const cb = doneCb; doneCb = null; if (cb) { try { cb(); } catch {} }
    busyFlag = false;   // the Tour button sets it again right after this, until the tour ends
    setTimeout(release, fast ? 380 : 840);
  }
  function greetLine() { const h = new Date().getHours(); return h < 5 ? "Peace to you tonight" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 22 ? "Good evening" : "Peace to you tonight"; }
  // opts: {user, how: "signin"|"auto"|"open"|"signup", force, newUser, preview, onDone}
  function show(opts) {
    opts = opts || {};
    if (isShowing()) return true;
    const B = window.BibleySync, u = opts.user || (B && B.account && B.account()) || null, st = load(), P = prefs();
    const moving = opts.how === "signin" || opts.how === "auto";
    if (moving) { if (!u || !u.id) return false; if (!opts.force && st.seen[u.id]) return false; if (!P.on && !opts.force) { st.seen[u.id] = Date.now(); save(st); return false; } }
    kind = opts.newUser ? "new" : opts.preview ? "preview" : moving ? "move" : "open";
    if (moving) { st.pending = u.id; current = u.id; } else current = null;
    if (kind === "new") { st.newUser = st.newUser || Date.now(); st.pendingNew = 1; }
    save(st); doneCb = opts.onDone || null;
    try { sessionStorage.setItem(KS, "1"); } catch {}
    const rm = reduced(), muted = !!st.mute, g = grad(P.grad), d = DURS[P.dur] || DURS.normal;
    el = document.createElement("div"); el.className = "bwl" + (rm ? " rm" : "") + (kind === "new" ? " nu" : ""); el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Welcome to Bibley");
    el.setAttribute("style", vars(g, P.dur)); el.dataset.grad = g.id;
    const name = u && (u.display_name || u.username);
    const sub = kind === "move" ? (opts.how === "auto" ? "This device switched to Bibley's new server by itself" : "Your account is on Bibley's new server") + (u && u.username ? " \u00b7 @" + esc(u.username) : "")
      : kind === "new" ? "Read, study and pray, all in one place." : esc(greetLine() + (name ? ", " + name : ""));
    const greet = kind === "new" ? '<div class="bwl-word bwl-nuw" role="img" aria-label="Hello, new user."><span>Hello, new user.</span></div>' : greetHtml(P.text, g);
    el.innerHTML = '<div class="bwl-bg" aria-hidden="true"><i class="bwl-g1"></i><i class="bwl-g2"></i><i class="bwl-g3"></i></div>' +
      '<div class="bwl-c">' + greet + '<h1 class="bwl-t">Welcome to Bibley</h1><p class="bwl-s">' + sub + "</p>" +
      (kind === "new" ? '<div class="bwl-btns"><button type="button" class="bwl-btn primary" data-a="tour">Take a quick tour</button><button type="button" class="bwl-btn" data-a="skip">Skip</button></div>' : "") + "</div>" +
      '<button type="button" class="bwl-mute" aria-label="' + (muted ? "Turn sound on" : "Mute") + '" aria-pressed="' + muted + '">' + spk(muted) + "</button>" +
      '<div class="bwl-foot"><span class="bwl-hint" hidden>' + spk(false, 14) + "Tap anywhere for music</span>" + (kind === "new" ? "" : '<button type="button" class="bwl-skipb">Skip</button>') + "</div>";
    document.body.appendChild(el); document.documentElement.classList.add("bwl-on");
    el.addEventListener("click", e => {
      if (e.target.closest(".bwl-mute")) return;
      const a = e.target.closest("[data-a]");
      if (a) { e.stopPropagation(); if (a.dataset.a === "tour") { finish(true); busyFlag = true; setTimeout(() => { if (window.BibleyTour) window.BibleyTour.start({ fromWelcome: true, onEnd: () => { busyFlag = false; release(); } }); else { busyFlag = false; release(); } }, 380); } else finish(true); return; }
      if (e.target.closest(".bwl-skipb")) { finish(true); return; }
      if (kind === "new") return;                                        // the new-user screen waits for Tour or Skip
      if (!load().mute && (!soundOn() || Date.now() - soundAt < 900)) { trySound("tap"); return; }   // silent: this tap turns the music on (not off)
      finish(true);
    });
    el.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); finish(true); } });
    el.querySelector(".bwl-mute").addEventListener("click", e => {
      e.stopPropagation(); const s2 = load(); s2.mute = !s2.mute; save(s2); const b = e.currentTarget; b.innerHTML = spk(s2.mute); b.setAttribute("aria-pressed", s2.mute); b.setAttribute("aria-label", s2.mute ? "Turn sound on" : "Mute");
      if (s2.mute && voice) { voice.stop(true); voice = null; } else if (!s2.mute) trySound("unmute");
      paintSound();
    });
    if (!muted) { trySound("load"); onGestureSetup(); setTimeout(paintSound, 250); }
    if (kind !== "new") { const ms = rm ? Math.min(2600, d.ms) : d.ms; endAt = Date.now() + ms; timers.push(setTimeout(() => finish(false), ms)); } else endAt = 0;
    el.tabIndex = -1; try { el.focus({ preventScroll: true }); } catch {}   // Esc works; no focus ring on a button nobody chose yet
    return true;
  }
  function spk(m, s) { s = s || 20; return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>' + (m ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>') + "</svg>"; }

  // the first account made on a device that never saw the new-user welcome gets it (with the tour) right after signing up
  function signedUp(user) {
    const st = load(); if (st.newUser) return false;
    st.pendingNew = 1; save(st);
    return show({ user, newUser: true, how: "signup" });
  }

  // the Move my account and Sign In taps unlock sound for the welcome that may follow
  document.addEventListener("pointerdown", e => { const t = e.target && e.target.closest && e.target.closest(".bmv-go, .bs-acct-go"); if (t) prime(); }, true);

  // who is new: nothing on this device says Bibley was used before (no account, no reading, no What's new seen)
  function freshDevice() {
    try {
      const has = k => { const v = localStorage.getItem(k); return v && v !== "[]" && v !== "{}" && v !== "null"; };
      return !has("bibley_seen_version") && !has("bibley_account_v1") && !has("bibley_read_v1") && !has("bibley_activity_v1") && !has("bibley_progress_v1") && !has("bibley_plans_v1");
    } catch { return false; }
  }
  const st0 = load();
  const deepLink = /^#(search|ask)$/.test(location.hash) || /[?&]src=shortcut/.test(location.search);
  let inSession = false; try { inSession = sessionStorage.getItem(KS) === "1"; } catch {}
  const plan = st0.pendingNew || (!st0.newUser && freshDevice() && !deepLink) ? "new" : st0.pending ? "pending" : (prefs().on && !inSession && !deepLink) ? "open" : "";
  if (plan) busyFlag = true;   // the plan welcome and What's new wait for us (they ask busy() / after())
  function boot() {
    const st = load();
    if (plan === "new") { show({ newUser: true, how: "open" }); return; }
    if (plan === "pending") { const B = window.BibleySync, a = B && B.account && B.account();
      if (a && a.id === st.pending && !st.seen[a.id] && B.server && B.server() === "new") { show({ user: a, how: "auto" }); return; }
      delete st.pending; save(st); }
    if (plan === "open" || (plan === "pending" && prefs().on && !inSession && !deepLink)) { if (show({ how: "open" })) return; }
    busyFlag = false; release();
  }
  // as soon as the page is drawn (the script is deferred, so the body exists): the welcome covers the app while it starts
  if (plan === "new" || plan === "open") { if (document.body) boot(); else document.addEventListener("DOMContentLoaded", boot); }
  else if (plan === "pending") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(boot, 1500)); else setTimeout(boot, 1500); }

  window.BibleyWelcome = { show, prime, skip: () => finish(true), isShowing, mute: on => { const s = load(); s.mute = !!on; save(s); if (s.mute && voice) { voice.stop(true); voice = null; } }, muted: () => !!load().mute,
    prefs, setPrefs, GRADS, DURS, previewHtml, busy, after, signedUp, release: () => { busyFlag = false; release(); }, _test: Object.assign(test, { plan, state: () => ac ? ac.state : "none", kind: () => kind, sound: soundOn }) };
})();
