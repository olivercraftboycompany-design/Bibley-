// Audio Bible player (the bar under the reader, "Listen" on each chapter).
// 2026-12-28: ONE voice for everything, made on this device. Narrator and every character are read by the same Kokoro voice
// (Bibley Voice, af_heart by default) at the reader's speed, with no per-character voices, pitch or pace and no cloud voices.
// If Kokoro can't load here (no WebAssembly / worker / memory), the single best English device voice reads instead.
// Who is speaking is still shown in the bar, worked out on the device from quotation marks (no network).
(function () {
  "use strict";
  if (window.BibleyDrama) return;
  var C = window.BibleyCore; if (!C) return;
  var K = "bibley_drama_v1", DEFAULT_VOICE = "af_heart";

  function load() { try { var v = JSON.parse(localStorage.getItem(K) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  function prefs() { var p = load(); return { cont: p.cont !== false }; }
  function setPrefs(patch) { var p = Object.assign(load(), patch); try { localStorage.setItem(K, JSON.stringify(p)); } catch (e) {} paintBar(); }

  // one-time move to the single voice: everyone starts on af_heart, the old per-character casting and the saved AI speaker parts go
  (function migrate() {
    var p = load(); if (p.single === 1) return;
    try { var BV = window.BibleyVoice; if (BV && BV.setPrefs) BV.setPrefs({ voice: DEFAULT_VOICE }); } catch (e) {}
    delete p.cast; delete p.cloud; delete p.narr; delete p.devNarr; delete p.on; p.single = 1;
    try { localStorage.setItem(K, JSON.stringify(p)); Object.keys(localStorage).forEach(function (k) { if (k.indexOf("bibley_drama_parts_") === 0) localStorage.removeItem(k); }); } catch (e) {}
    try { if (window.indexedDB) indexedDB.deleteDatabase("bibley-drama"); } catch (e) {}
  })();
  function voiceId() { var BV = window.BibleyVoice; return (BV && BV.prefs && BV.prefs().voice) || DEFAULT_VOICE; }
  function voiceName() { var BV = window.BibleyVoice, id = voiceId(), v = BV && BV.VOICES && BV.VOICES.filter(function (x) { return x[0] === id; })[0]; return v ? v[1] : "Heart"; }

  // ---- who is speaking (label only): quotation marks + "X said" on the device ----
  var CAST = ["God", "Jesus", "Angel of the LORD", "Angel", "Gabriel", "Satan", "Serpent", "Moses", "Aaron", "Abraham", "Isaac", "Jacob", "Joseph", "Pharaoh", "David", "Solomon", "Saul",
    "Elijah", "Isaiah", "Jeremiah", "Job", "John the Baptist", "Peter", "John", "Thomas", "Judas", "Paul", "Pilate", "Nicodemus", "Eve", "Sarah", "Rebekah", "Rachel", "Miriam", "Deborah",
    "Ruth", "Naomi", "Hannah", "Esther", "Elizabeth", "Mary", "Mary Magdalene", "Martha", "Crowd", "Disciples", "Pharisees", "Israelites"];
  var ALIAS = { "lord": "God", "the lord": "God", "yahweh": "God", "jehovah": "God", "lord god": "God", "the lord god": "God", "the father": "God", "jesus christ": "Jesus", "christ": "Jesus",
    "simon peter": "Peter", "cephas": "Peter", "the serpent": "Serpent", "the devil": "Satan", "devil": "Satan", "the angel": "Angel", "an angel": "Angel", "the crowd": "Crowd", "the people": "Crowd",
    "the multitude": "Crowd", "the disciples": "Disciples", "the pharisees": "Pharisees", "abram": "Abraham", "sarai": "Sarah", "pontius pilate": "Pilate" };
  var NT = 39;
  function canon(name, bookIdx) {
    var n = String(name || "").replace(/\s+/g, " ").trim(); if (!n) return "";
    var l = n.toLowerCase().replace(/[.:]+$/, "");
    if ((l === "lord" || l === "the lord") && bookIdx >= NT && bookIdx <= 42) return "Jesus";
    if (Object.prototype.hasOwnProperty.call(ALIAS, l)) return ALIAS[l];
    for (var i = 0; i < CAST.length; i++) if (CAST[i].toLowerCase() === l) return CAST[i];
    return n.length > 40 ? n.slice(0, 40) : n;
  }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  var COLORS = ["#c97b63", "#6f9fcf", "#7fb58a", "#b38fcf", "#d0a24f", "#5fb3ad", "#cf7f9f", "#8fa0c9", "#a8b765", "#c98f5f"];
  function colorOf(name) { if (!name || name === "Narrator") return "var(--ink-faint)"; if (name === "God") return "#d4b36a"; if (name === "Jesus") return "#d9675f"; return COLORS[hash(name) % COLORS.length]; }

  var SAYS = "said|says|answered|asked|replied|cried|called|spoke|told|commanded|prayed|shouted|declared|saying|answering";
  var STOP = /^(And|Then|But|When|So|Now|He|She|They|It|The|This|That|There|Behold|Therefore|Truly|Verily|Again|Also|After|Yet|For|Jews|Some|Many|One|Others|All|His|Her|Their|Lord)$/;
  function guessSpeaker(before, bookIdx) {
    var b = before.slice(-160), m;
    if (/\b(the LORD|LORD God|the Lord GOD|God|Yahweh|Jehovah)\b[^"\u201c]{0,40}\b(said|says|spoke|called|answered|commanded)\b/.test(b)) return "God";
    if ((m = b.match(new RegExp("\\b([A-Z][a-z]+(?: [A-Z][a-z]+)?)[^.\"\\u201c]{0,24}\\b(" + SAYS + ")\\b[^\"\\u201c]{0,40}$")))) {
      var n = m[1].split(" ").filter(function (w) { return !STOP.test(w); }).join(" ");
      if (/^(Some|Many|Others|All|They|People|Multitude)$/.test(m[1].split(" ").pop())) return "Crowd";
      if (n && !STOP.test(n)) return canon(n, bookIdx);
    }
    if ((m = b.match(new RegExp("\\b(" + SAYS + ") ([A-Z][a-z]+)\\b")))) return canon(m[2], bookIdx);
    return "";
  }
  // a verse becomes lines; each line keeps its speaker for the label, all lines share the one voice
  function linesOf(verses, bookIdx) {
    var out = [], last = "";
    verses.forEach(function (v) {
      var t = String(v.text || ""), re = /[\u201c"]([^\u201d"]{2,})[\u201d"]?/g, m, pos = 0, add = function (sp, s) { s = s.replace(/\s+/g, " ").trim(); if (s && /[A-Za-z0-9\u00c0-\u024f]/.test(s)) out.push({ verse: v.verse, sp: sp, text: s }); };
      while ((m = re.exec(t))) {
        var sp = guessSpeaker(t.slice(0, m.index), bookIdx) || (pos === 0 && m.index < 3 ? last : "");
        add("", t.slice(pos, m.index)); add(sp, m[0]); if (sp) last = sp; pos = re.lastIndex;
      }
      add("", t.slice(pos));
    });
    // merge neighbours with the same speaker in the same verse so Kokoro gets whole sentences
    var merged = [];
    out.forEach(function (l) { var p = merged[merged.length - 1]; if (p && p.verse === l.verse && p.sp === l.sp) p.text += " " + l.text; else merged.push(l); });
    return merged;
  }

  // ---- playback: Kokoro (one voice) or, if it can't load, the best device voice (one voice) ----
  var current = null, run = null, ui = { status: "", speaker: "", engine: "" }, toldErr = false;
  function kokoroOk() { var BV = window.BibleyVoice; return !!(BV && BV.supported() && BV.useNatural && BV.useNatural() && BV.state().state !== "error"); }
  function engineNow() { return kokoroOk() ? "kokoro" : "device"; }
  function setUi(p) { Object.assign(ui, p); paintBar(); }
  function stop() { if (run) { run.alive = false; run = null; } var BV = window.BibleyVoice; if (BV) BV.hidePill(); setUi({ status: "", speaker: "" }); }
  function read(paneKey, info, all, from, cb) {
    stop(); cb = cb || {};
    var r = run = { alive: true };
    var ok = function () { return r.alive && run === r && (!cb.alive || cb.alive()); };
    from = Math.max(0, Math.min(all.length - 1, from | 0));
    var lines = linesOf(all.slice(from), info.bookIdx);
    current = { info: info, lines: lines, speakers: lines.reduce(function (a, l) { if (l.sp && a.indexOf(l.sp) < 0) a.push(l.sp); return a; }, []) };
    play(lines, { onVerse: cb.onVerse, onEnd: cb.onEnd, onFail: cb.onFail }, r, ok);
    return r;
  }
  function play(lines, cb, r, ok) {
    if (!lines.length) { if (cb.onEnd) cb.onEnd(); return; }
    var BV = window.BibleyVoice, mark = function (line) { if (!ok()) return; setUi({ speaker: line.sp || "Narrator" }); if (cb.onVerse) cb.onVerse(line.verse); };
    if (engineNow() !== "kokoro") {
      // Bibley Voice is wanted but already failed on this device: say so once, then the device voice reads
      try { if (!toldErr && BV && BV.supported() && BV.prefs().mode === "natural" && BV.state().state === "error") { toldErr = true; toast("Bibley Voice couldn't start on this device, so your device's voice is reading", { type: "error" }); } } catch (e) {}
      return playDevice(lines, cb, ok, mark);
    }
    setUi({ engine: "kokoro" });
    var voice = voiceId();
    var fallback = function (i) { if (!ok()) return; BV.stop(); BV.hidePill(); setUi({ status: "" }); playDevice(lines.slice(i || 0), cb, ok, mark); };
    if (BV.state().state !== "ready") {
      setUi({ status: BV.state().cached ? "Getting the voice ready\u2026" : "Downloading voice\u2026" });
      BV.showPill(BV.state().cached ? "Getting Bibley Voice ready\u2026" : "Downloading Bibley Voice 0% \u00b7 one time, then it works offline", function () { fallback(0); });
    }
    BV.read(lines.map(function (l) { return { text: l.text, verse: l.verse, voice: voice }; }), {
      onItem: function (it, i) { BV.hidePill(); if (ui.status) setUi({ status: "" }); mark(lines[i]); },
      onEnd: function () { if (ok() && cb.onEnd) cb.onEnd(); },
      onFail: function (e, i) { if (!ok()) return; console.warn("Bibley Voice:", e && e.message); if (window.speechSynthesis) toast("Bibley Voice couldn't play here, so your device's voice is reading", { type: "error" }); fallback(i); }
    });
  }
  function deviceVoice() { var BV = window.BibleyVoice; if (BV && BV.bestDeviceVoice) return BV.bestDeviceVoice(); try { return (speechSynthesis.getVoices() || []).filter(function (v) { return /^en/i.test(v.lang || ""); })[0] || null; } catch (e) { return null; } }
  function playDevice(lines, cb, ok, mark) {
    if (!window.speechSynthesis) { if (cb.onFail) cb.onFail(new Error("no speech")); return; }
    try { speechSynthesis.cancel(); } catch (e) {}
    setUi({ engine: "device" });
    var rate = (window.BibleySettings && window.BibleySettings.ttsRate && window.BibleySettings.ttsRate()) || 0.95, tok = {}, v = deviceVoice();
    if (run) run.dev = tok;
    var k = 0, dog = 0;
    var next = function () {
      clearTimeout(dog);
      if (!ok() || (run && run.dev !== tok)) return;
      if (k >= lines.length) { if (cb.onEnd) cb.onEnd(); return; }
      var line = lines[k++], u = new SpeechSynthesisUtterance(line.text);
      if (v) { try { u.voice = v; u.lang = v.lang || "en-US"; } catch (e) {} }
      u.pitch = 1; u.rate = rate;
      var done = false, fin = function () { if (done) return; done = true; next(); };
      u.onstart = function () { mark(line); }; u.onend = fin; u.onerror = function (e) { if (e && (e.error === "interrupted" || e.error === "canceled")) return; fin(); };
      dog = setTimeout(function () { if (!done && ok()) { try { speechSynthesis.cancel(); } catch (e) {} fin(); } }, (line.text.length / (14 * rate)) * 1000 * 2 + 4000);
      if (k === 1) mark(line);
      speechSynthesis.speak(u);
    };
    next();
  }
  function nextTarget(info) {
    try {
      var FX = window.BibleyFX, st = FX && FX.plans && FX.plans.state();
      if (st && st.today && st.today.length) {
        var i = -1; st.today.forEach(function (x, j) { if (x[0] === info.bookIdx && x[1] === info.chapter) i = j; });
        if (i >= 0 && i < st.today.length - 1) return { bookIdx: st.today[i + 1][0], chapter: st.today[i + 1][1], plan: true };
      }
    } catch (e) {}
    var B = C.BOOKS; if (info.chapter < B[info.bookIdx][2]) return { bookIdx: info.bookIdx, chapter: info.chapter + 1 };
    if (info.bookIdx < B.length - 1) return { bookIdx: info.bookIdx + 1, chapter: 1 };
    return null;
  }

  // ---- the player bar ----
  var SV = function (d) { return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>"; };
  var IC = { play: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>',
    prev: SV('<path d="M6.5 5.5v13"/><path d="M18 6l-8.5 6 8.5 6z" fill="currentColor"/>'), next: SV('<path d="M17.5 5.5v13"/><path d="M6 6l8.5 6L6 18z" fill="currentColor"/>'),
    voice: SV('<circle cx="10" cy="8.5" r="3.5"/><path d="M3.5 20c.6-3.6 3.2-5.6 6.5-5.6s5.9 2 6.5 5.6"/><path d="M17.5 6.5a4 4 0 0 1 0 5M19.8 4.5a7 7 0 0 1 0 9"/>'),
    close: SV('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
    listen: SV('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>') };
  var SPEEDS = [[0.75, "0.75\u00d7"], [0.95, "1\u00d7"], [1.15, "1.25\u00d7"], [1.35, "1.5\u00d7"]];
  var bar = null, tts = { state: "stopped", pane: "a", idx: 0, n: 0, book: "", chapter: 0 };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function speedNow() { var r = (window.BibleySettings && window.BibleySettings.ttsRate && window.BibleySettings.ttsRate()) || 0.95, best = SPEEDS[1]; SPEEDS.forEach(function (s) { if (Math.abs(s[0] - r) < Math.abs(best[0] - r)) best = s; }); return best; }
  function setSpeed(v) {
    try { var s = JSON.parse(localStorage.getItem("bibley_settings_v2") || "{}"); s.tts = v; localStorage.setItem("bibley_settings_v2", JSON.stringify(s)); } catch (e) {}
    try { if (window.BibleySettings && window.BibleySettings.apply) window.BibleySettings.apply(); } catch (e) {}
  }
  function ensureBar() {
    if (bar && bar.isConnected) return bar;
    var pane = document.querySelector('.pane[data-pane="a"]'), pager = pane && pane.querySelector(".pager"); if (!pane) return null;
    bar = document.createElement("div"); bar.className = "bd-bar"; bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Audio Bible player"); bar.hidden = true;
    bar.innerHTML = '<div class="bd-prog"><i></i></div><div class="bd-row1"><span class="bd-who"><i class="bd-dot"></i><b class="bd-name">Narrator</b></span><span class="bd-ref"></span><span class="bd-eng"></span></div>' +
      '<div class="bd-row2"><button type="button" class="bd-b" data-bd="voices" aria-label="Voice">' + IC.voice + '</button><button type="button" class="bd-b" data-bd="prev" aria-label="Previous verse">' + IC.prev + '</button>' +
      '<button type="button" class="bd-b bd-play" data-bd="play" aria-label="Play">' + IC.play + '</button><button type="button" class="bd-b" data-bd="next" aria-label="Next verse">' + IC.next + '</button>' +
      '<button type="button" class="bd-b bd-speed" data-bd="speed" aria-label="Speed">1\u00d7</button>' +
      '<button type="button" class="bd-b" data-bd="close" aria-label="Stop reading">' + IC.close + "</button></div>";
    pane.insertBefore(bar, pager || null);
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("[data-bd]"); if (!b) return; var a = b.dataset.bd, T = C.tts; if (!T) return;
      if (a === "play") { if (tts.state === "playing") T.pause(); else if (tts.state === "paused") { if (!T.resume()) T.speak("a", tts.idx); } else T.speak("a", 0); }
      if (a === "prev") T.seek(Math.max(0, tts.idx - 1));
      if (a === "next") T.seek(tts.idx + 1);
      if (a === "speed") { var cur = speedNow(), i = SPEEDS.indexOf(cur), nx = SPEEDS[(i + 1) % SPEEDS.length]; setSpeed(nx[0]); if (!(T.rate && T.rate()) && tts.state === "playing") T.seek(tts.idx); paintBar(); }
      if (a === "voices") openVoices();
      if (a === "close") { T.stop(); hideBar(); }
    });
    return bar;
  }
  function hideBar() { if (bar) bar.hidden = true; document.documentElement.classList.remove("bd-on"); }
  function engLabel() { if (tts.rec) return "Recorded \u00b7 " + (tts.reader || "human narration"); return (ui.engine || engineNow()) === "kokoro" ? "Bibley Voice \u00b7 " + voiceName() : "Device voice"; }
  function paintBar() {
    if (!bar || bar.hidden) return;
    var playing = tts.state === "playing", pb = bar.querySelector(".bd-play");
    pb.innerHTML = playing ? IC.pause : IC.play; pb.setAttribute("aria-label", playing ? "Pause" : "Play");
    var name = tts.rec ? (tts.state === "playing" && !tts.started ? "Starting the recording\u2026" : "Narrator") : (ui.status || ui.speaker || "Narrator");
    bar.querySelector(".bd-name").textContent = name;
    bar.querySelector(".bd-dot").style.background = ui.status ? "var(--gold)" : colorOf(name);
    bar.querySelector(".bd-dot").classList.toggle("bd-wait", !!ui.status);
    bar.querySelector(".bd-ref").textContent = tts.book ? tts.book + " " + tts.chapter + ":" + (tts.verse || tts.idx + 1) : "";
    bar.querySelector(".bd-eng").textContent = engLabel();
    bar.querySelector(".bd-speed").textContent = speedNow()[1];
    bar.querySelector(".bd-prog i").style.width = (tts.n ? Math.round(100 * (tts.idx + 1) / tts.n) : 0) + "%";
    barTop();
  }
  // the Bibley Voice download pill floats just above the player bar instead of over its buttons
  function barTop() { try { if (!bar || bar.hidden) return; var r = bar.getBoundingClientRect(); if (r.height) document.documentElement.style.setProperty("--bd-top", Math.max(0, Math.round(window.innerHeight - r.top)) + "px"); } catch (e) {} }
  window.addEventListener("resize", barTop);
  // download progress in the bar while the model loads the first time
  try { var BV0 = window.BibleyVoice; if (BV0 && BV0.on) BV0.on(function (s) { if (!run) return; if (s.state === "downloading") setUi({ status: "Downloading voice " + (s.pct || 0) + "%" }); else if (s.state === "loading") setUi({ status: "Getting the voice ready\u2026" }); else if (ui.status && (s.state === "ready" || s.state === "error")) setUi({ status: "" }); }); } catch (e) {}
  document.addEventListener("bibley:tts", function (e) {
    var d = e.detail || {}; if (d.pane && d.pane !== "a") return;
    tts.state = d.state; tts.idx = d.idx || 0; tts.n = (d.verses || []).length; tts.book = d.book; tts.chapter = d.chapter;
    tts.rec = !!d.rec; tts.reader = d.reader || ""; tts.started = d.state !== "playing" || !!(d.rpos && d.rpos.started);
    try { var vs = C.paneVerses("a"); tts.verse = vs && vs[tts.idx] ? vs[tts.idx].verse : tts.idx + 1; } catch (x) {}
    if (d.state === "playing" || d.state === "paused") { var b = ensureBar(); if (b) { b.hidden = false; document.documentElement.classList.add("bd-on"); } }
    if (d.state === "stopped" && !autoNext) { setUi({ speaker: "", status: "" }); }
    paintBar();
  });
  var autoNext = false;
  function continueAfter(info, go) {
    if (!prefs().cont) return false;
    var t = nextTarget(info); if (!t) return false;
    autoNext = true; setTimeout(function () { autoNext = false; }, 4000);
    go(t); return true;
  }
  function ensureListenButton() {
    var head = document.querySelector('.pane[data-pane="a"] .chapter-heading .right'); if (!head) return false;
    if (head.querySelector(".bd-listen")) return true;
    var b = document.createElement("button"); b.type = "button"; b.className = "bd-listen"; b.innerHTML = IC.listen + "<span>Listen</span>"; b.setAttribute("aria-label", "Listen to this chapter");
    b.onclick = function () { if (C.tts) C.tts.speak("a", 0); };
    head.insertBefore(b, head.firstChild);
    if (tts.state === "stopped" && !autoNext) hideBar();
    return true;
  }
  document.addEventListener("bibley:chapter", function (e) {
    var d = e.detail || {}; if (d.pane !== "a") return;
    ensureListenButton();
  });
  // The saved chapter can render before this deferred bundle loads. If its header is not in the DOM yet, watch the reader pane until the first header is built.
  if (!ensureListenButton() && window.MutationObserver) {
    var listenPane = document.querySelector('.pane[data-pane="a"]') || document.documentElement;
    var listenObserver = new MutationObserver(function () { if (ensureListenButton()) listenObserver.disconnect(); });
    listenObserver.observe(listenPane, { childList: true, subtree: true });
  }
  function toast(t, o) { try { if (window.BibleyToast) return window.BibleyToast.show(t, o); window.BibleyFX && window.BibleyFX.ui && window.BibleyFX.ui.toast(t); } catch (e) {} }

  // ---- the Voice sheet: one voice for everyone, a sample, and the download state ----
  function openVoices() {
    var FX = window.BibleyFX; if (!FX || !FX.ui) return;
    FX.ui.openSheet("voices", "Voice", function (body) { renderVoices(body); });
  }
  function stateLine() {
    var BV = window.BibleyVoice; if (!BV || !BV.supported()) return "Bibley Voice can't run in this browser, so your device's best English voice reads everything.";
    if (!BV.useNatural()) return "Settings > Audio is set to your device voice. Choose Bibley Voice there to use it.";
    var s = BV.state();
    if (s.state === "ready") return "Ready on this device. Works offline.";
    if (s.state === "downloading") return "Downloading Bibley Voice " + (s.pct || 0) + "%\u2026";
    if (s.state === "loading") return "Getting Bibley Voice ready\u2026";
    if (s.state === "error") return "Bibley Voice couldn't load here, so your device's best English voice reads instead.";
    return s.cached ? "Downloaded. Works offline." : "Downloads once (about 92 MB) the first time you listen, then works offline.";
  }
  function renderVoices(body) {
    var BV = window.BibleyVoice, list = BV && BV.VOICES ? BV.VOICES : [[DEFAULT_VOICE, "Heart", "Warm \u00b7 American"]], sel = voiceId();
    var html = '<div class="bd-sheet"><p class="bd-note">One voice reads the narration and every character, made right here on your device.</p>' +
      '<p class="bd-note" data-bdstate>' + esc(stateLine()) + "</p>" +
      list.map(function (v) {
        return '<div class="bd-cast' + (v[0] === sel ? " on" : "") + '" data-v="' + esc(v[0]) + '"><i class="bd-dot" style="background:' + (v[0] === sel ? "var(--gold)" : "var(--ink-faint)") + '"></i><span class="bd-cn"><b>' + esc(v[1]) + (v[0] === DEFAULT_VOICE ? " \u00b7 recommended" : "") + "</b><small>" + esc(v[2]) + '</small></span><span class="bd-acts">' +
          '<button type="button" class="bd-sample" data-pick="' + esc(v[0]) + '"' + (v[0] === sel ? ' aria-pressed="true"' : "") + ">" + (v[0] === sel ? "Chosen" : "Use") + '</button><button type="button" class="bd-sample" data-try="' + esc(v[0]) + '">Play</button></span></div>';
      }).join("") + "</div>";
    body.innerHTML = html;
    body.querySelectorAll("[data-pick]").forEach(function (b) { b.onclick = function () { if (BV) BV.setPrefs({ voice: b.dataset.pick, asked: true }); renderVoices(body); var T = C.tts; if (T && T.state && T.state().playing) T.seek(tts.idx); }; });
    body.querySelectorAll("[data-try]").forEach(function (b) {
      b.onclick = function () {
        var T = C.tts; if (T && T.state && T.state().playing) T.pause();
        if (!kokoroOk()) { try { speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance("The Lord is my shepherd; I shall not want."), dv = deviceVoice(); if (dv) u.voice = dv; speechSynthesis.speak(u); } catch (e) {} return; }
        b.textContent = "\u2026"; b.classList.add("on");
        BV.preview(b.dataset.try, function () { b.textContent = "Play"; b.classList.remove("on"); });
      };
    });
    if (BV && BV.on) { var off = BV.on(function () { if (!body.isConnected) { off(); return; } var n = body.querySelector("[data-bdstate]"); if (n) n.textContent = stateLine(); }); }
  }

  function settingsHtml() {
    var p = prefs();
    return '<div class="bs-group" data-anchor="drama"><div class="bs-gl">Audio Bible</div><div class="bs-card">' +
      '<div class="bs-row bs-static"><span class="bs-t">Keep playing<small>Go on to the next chapter (or the next reading in today\'s plan) at the end of a chapter</small></span><label class="dv-sw bs-sw"><input type="checkbox" data-bdset="cont"' + (p.cont ? " checked" : "") + '><span></span></label></div>' +
      "</div></div>";
  }
  function wireSettings(el) {
    el.querySelectorAll("[data-bdset]").forEach(function (x) { if (x.tagName === "INPUT") x.onchange = function () { var o = {}; o[x.dataset.bdset] = x.checked; setPrefs(o); }; });
  }

  window.BibleyDrama = { version: "11.0", prefs: prefs, setPrefs: setPrefs, enabled: function () { return true; }, read: read, stop: stop, continueAfter: continueAfter, nextTarget: nextTarget,
    openVoices: openVoices, settingsHtml: settingsHtml, wireSettings: wireSettings, current: function () { return current; }, ui: function () { return Object.assign({}, ui); }, voice: voiceId,
    firstText: function (verses, bookIdx) { var l = linesOf((verses || []).slice(0, 1), bookIdx)[0]; return l ? l.text : ""; },
    _test: { linesOf: linesOf, canon: canon, engineNow: engineNow, voiceId: voiceId } };
})();
