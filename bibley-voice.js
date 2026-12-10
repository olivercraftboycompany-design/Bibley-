/* bibley-voice.js - Bibley 9.9.1 (2026-12-05): Bibley Voice. 10.7: prewarm() - when a chapter opens (and the voice is already
   downloaded) the model is loaded and the first short phrase is made ahead, kept in memory for that chapter + voice + speed, so
   read() starts playing it at once. 10.6: starts within about a second (warm-up while idle,
   a short first phrase). 10.4: per-line voices / makers for the Dramatized Audio Bible (bibley-drama.js).
   A natural, human-sounding voice for "Read this chapter aloud", made on the phone (no account, no server):
   Kokoro-82M in bibley-voice-worker.js. The next verse is made while the current one plays, so reading flows.
   Settings > Audio > Voice: "Bibley Voice" (natural, ~92 MB one-time download) or "Device voice" (the phone's own
   text-to-speech, now picking the most natural voice it has). Key "bibley_voice_v1" {mode, voice, asked}.
   If Bibley Voice can't run (old browser, download fails), reading carries on with the device voice. */
(function () {
  "use strict";
  var K = "bibley_voice_v1";
  var MODEL_URL = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/onnx/model_quantized.onnx";
  var VOICES = [
    ["af_heart", "Grace", "Warm · American"], ["am_michael", "Michael", "Calm · American"], ["bf_emma", "Emma", "Gentle · British"],
    ["bm_george", "George", "Deep · British"], ["af_bella", "Bella", "Bright · American"], ["am_fenrir", "Caleb", "Strong · American"]
  ];
  // 10.4: every Kokoro v1.0 English voice (kokoro-js 1.2.1), for the Dramatized Audio Bible cast: [id, gender, accent, quality grade from the model card]
  var KOKORO = [["af_heart","f","US","A"],["af_bella","f","US","A-"],["af_nicole","f","US","B-"],["af_aoede","f","US","C+"],["af_kore","f","US","C+"],["af_sarah","f","US","C+"],
    ["af_alloy","f","US","C"],["af_nova","f","US","C"],["af_sky","f","US","C-"],["af_jessica","f","US","D"],["af_river","f","US","D"],
    ["am_fenrir","m","US","C+"],["am_michael","m","US","C+"],["am_puck","m","US","C+"],["am_echo","m","US","D"],["am_eric","m","US","D"],["am_liam","m","US","D"],["am_onyx","m","US","D"],["am_santa","m","US","D-"],["am_adam","m","US","F+"],
    ["bf_emma","f","GB","B-"],["bf_isabella","f","GB","C"],["bf_alice","f","GB","D"],["bf_lily","f","GB","D"],
    ["bm_george","m","GB","C"],["bm_fable","m","GB","C"],["bm_lewis","m","GB","D+"],["bm_daniel","m","GB","D"]];
  function load() { try { var v = JSON.parse(localStorage.getItem(K) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  function prefs() { var p = load(); return { mode: p.mode === "device" ? "device" : "natural", voice: VOICES.some(function (v) { return v[0] === p.voice; }) ? p.voice : "af_heart", asked: !!p.asked }; }
  function setPrefs(patch) { var p = Object.assign(load(), patch); try { localStorage.setItem(K, JSON.stringify(p)); } catch (e) {} emit(); }
  var supported = typeof Worker !== "undefined" && typeof WebAssembly !== "undefined" && !!(window.AudioContext || window.webkitAudioContext);

  /* ---------- state ---------- */
  var st = { state: "idle", pct: 0, error: "" }, subs = [];
  function emit() { subs.slice().forEach(function (f) { try { f(st); } catch (e) {} }); }
  function setSt(patch) { Object.assign(st, patch); emit(); }
  function on(f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; }

  var cached = null;
  function isCached() {
    if (st.state === "ready") return Promise.resolve(true);
    if (!window.caches) return Promise.resolve(false);
    return caches.open("transformers-cache").then(function (c) { return c.match(MODEL_URL); }).then(function (r) { cached = !!r; return cached; }, function () { return false; });
  }

  /* ---------- worker ---------- */
  var worker = null, jobs = {}, nextId = 1, gen = 1, readyWaiters = [];
  function getWorker() {
    if (worker) return worker;
    worker = new Worker("bibley-voice-worker.js", { type: "module" });
    worker.onmessage = function (e) {
      var m = e.data || {};
      if (m.type === "progress") { if (st.state !== "ready") setSt({ state: "downloading", pct: m.pct }); }
      else if (m.type === "ready") { cached = true; setSt({ state: "ready", pct: 100, error: "" }); readyWaiters.splice(0).forEach(function (w) { w[0](); }); }
      else if (m.type === "audio" || m.type === "skipped" || m.type === "error") {
        var j = m.id != null && jobs[m.id];
        if (m.type === "error" && m.id == null) { setSt({ state: "error", error: m.error }); readyWaiters.splice(0).forEach(function (w) { w[1](new Error(m.error)); }); }
        if (!j) return; delete jobs[m.id];
        if (m.type === "audio") j[0]({ audio: m.audio, sr: m.sr });
        else if (m.type === "skipped") j[1](Object.assign(new Error("stopped"), { stopped: true }));
        else { if (st.state !== "ready") setSt({ state: "error", error: m.error }); j[1](new Error(m.error)); }
      }
    };
    worker.onerror = function (e) { setSt({ state: "error", error: (e && e.message) || "Bibley Voice failed to start" }); readyWaiters.splice(0).forEach(function (w) { w[1](new Error(st.error)); }); Object.keys(jobs).forEach(function (k) { jobs[k][1](new Error(st.error)); delete jobs[k]; }); worker = null; };
    return worker;
  }
  function ensure() {
    if (!supported) return Promise.reject(new Error("Bibley Voice needs a newer browser"));
    if (st.state === "ready") return Promise.resolve();
    return new Promise(function (res, rej) {
      readyWaiters.push([res, rej]);
      if (st.state !== "downloading" && st.state !== "loading") setSt({ state: cached === true ? "loading" : "downloading", pct: 0, error: "" });
      getWorker().postMessage({ type: "load" });
    });
  }
  function speed() { var r = (window.BibleySettings && window.BibleySettings.ttsRate && window.BibleySettings.ttsRate()) || 0.95; return Math.max(0.7, Math.min(1.5, r / 0.95)); }
  function make(text, voice, keep) {   // keep: a prewarm job that stop() must not cancel (10.7)
    var id = nextId++, j;
    return new Promise(function (res, rej) { j = jobs[id] = [res, rej]; if (keep) j.keep = true; getWorker().postMessage({ type: "speak", id: id, gen: keep ? Number.MAX_SAFE_INTEGER : gen, text: text, voice: voice || prefs().voice, speed: speed() }); });
  }
  // 10.4 Dramatized Audio Bible: make one line in a given Kokoro voice once the model is ready (bibley-drama.js)
  function makeReady(text, voice) { return ensure().then(function () { return make(clean(text), voice); }); }

  /* ---------- text ---------- */
  function clean(t) {
    return String(t || "").replace(/<[^>]+>/g, " ").replace(/[\u00b6\u2020\u2021*#_\[\]{}|<>]/g, " ").replace(/\u2014|\u2013/g, ", ")
      .replace(/\b(\d?\s?[A-Z][a-z]+)\s(\d+):(\d+)(?:[-\u2013](\d+))?/g, function (m, b, c, v, v2) { return b + " chapter " + c + " verse " + v + (v2 ? " to " + v2 : ""); })
      .replace(/\s+/g, " ").trim();
  }
  function chunks(t) {   // Kokoro reads up to ~500 phonemes per pass; split long verses at sentence, then clause breaks
    t = clean(t); if (!t) return [];
    var out = [], parts = t.match(/[^.!?;:]+[.!?;:]*["'\u201d\u2019)]*\s*/g) || [t], cur = "";
    parts.forEach(function (s) { if ((cur + s).length > 260 && cur) { out.push(cur.trim()); cur = ""; } cur += s; });
    if (cur.trim()) out.push(cur.trim());
    var fin = []; out.forEach(function (c) { while (c.length > 360) { var k = c.lastIndexOf(", ", 300); if (k < 120) k = c.lastIndexOf(" ", 300); if (k < 60) k = 300; fin.push(c.slice(0, k + 1).trim()); c = c.slice(k + 1).trim(); } if (c) fin.push(c); });
    return fin;
  }

  function headSplit(t) {   // 10.6: "In the beginning God created the heaven and the earth." -> a short head (<= ~70 chars) + the rest
    t = String(t || ""); if (t.length <= 80) return null;
    var best = -1, re = /[,;:]\s/g, m; while ((m = re.exec(t)) && m.index <= 70) if (m.index >= 18) best = m.index + 1;
    if (best < 0) { best = t.lastIndexOf(" ", 55); if (best < 20) return null; }
    var a = t.slice(0, best).trim(), b = t.slice(best).trim(); return a && b ? [a, b] : null;
  }

  /* ---------- playback ---------- */
  var ac = null, src = null, reading = null;
  function audioCtx() { if (!ac) { var A = window.AudioContext || window.webkitAudioContext; ac = new A(); } if (ac.state === "suspended") ac.resume().catch(function () {}); return ac; }
  function play(a, r) {
    return new Promise(function (res) {
      if (!r.alive) return res();
      var c = audioCtx(), b = c.createBuffer(1, a.audio.length, a.sr); b.getChannelData(0).set(a.audio);
      var s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); src = s;
      s.onended = function () { if (src === s) src = null; res(); };
      s.start();
    });
  }
  function stop() {
    if (reading) { reading.alive = false; reading = null; }
    gen++; if (worker) worker.postMessage({ type: "cancel", gen: gen - 1 });
    Object.keys(jobs).forEach(function (k) { if (jobs[k].keep) return; jobs[k][1](Object.assign(new Error("stopped"), { stopped: true })); delete jobs[k]; });
    if (src) { try { src.stop(); } catch (e) {} src = null; }
  }
  /* read([{text, ...}], {onItem(item, i), onEnd(), onFail(err, i)}): items play in order; the next is made while one plays
     10.4: an item may carry its own Kokoro voice (item.voice) or its own maker (item.make() -> Promise<{audio: Float32Array, sr}>,
     e.g. a studio voice from the cloud); o.ahead = how many items to make ahead (default 2); o.kokoro === false skips loading
     the Kokoro model up front (when every item brings its own maker). */
  function read(items, o) {
    stop(); o = o || {}; audioCtx();
    var r = { alive: true }; reading = r;
    var q = []; items.forEach(function (it, i) { if (typeof it.make === "function") q.push({ text: it.text, i: i, first: true, mk: it.make }); else chunks(it.text).forEach(function (c, k) { q.push({ text: c, i: i, first: k === 0, voice: it.voice }); }); });
    // 10.6: speak within about a second - the very first piece is only a short phrase, the rest follows while it plays
    if (q.length && !q[0].mk) { var hs = headSplit(q[0].text); if (hs) q.splice(0, 1, { text: hs[0], i: q[0].i, first: true, voice: q[0].voice }, { text: hs[1], i: q[0].i, first: false, voice: q[0].voice }); }
    if (o.kokoro !== false && !load().used) setPrefs({ used: true });
    var made = {}, AHEAD = o.ahead > 0 ? o.ahead : 2;
    // 10.7: the first phrase was made when the chapter opened (prewarm) - play it at once
    if (q.length && !q[0].mk && pre && pre.text === q[0].text && pre.voice === (q[0].voice || prefs().voice) && pre.speed === speed()) { made[0] = pre.p; pre.used = true; }
    var want = function (k) { if (k < q.length && !made[k]) { made[k] = q[k].mk ? Promise.resolve().then(q[k].mk) : make(q[k].text, q[k].voice); made[k].catch(function () {}); } return made[k]; };
    (o.kokoro === false ? Promise.resolve() : ensure()).then(function () {
      var step = function (k) {
        if (!r.alive) return;
        if (k >= q.length) { reading = null; if (o.onEnd) o.onEnd(); return; }
        for (var n = 0; n <= AHEAD; n++) want(k + n);
        made[k].then(function (a) {
          if (!r.alive) return;
          if (q[k].first && o.onItem) o.onItem(items[q[k].i], q[k].i);
          delete made[k];
          return play(a, r).then(function () { step(k + 1); });
        }, function (e) { if (!r.alive || e.stopped) return; r.alive = false; reading = null; if (o.onFail) o.onFail(e, q[k].i); });
      };
      step(0);
    }, function (e) { if (!r.alive) return; r.alive = false; reading = null; if (o.onFail) o.onFail(e, 0); });
    return r;
  }
  /* ---------- 10.7: pre-made first phrase for the open chapter ---------- */
  /* prewarm(chapterKey, firstVerseText): only when Bibley Voice is the chosen voice and its model is already on the phone
     (never starts the 92 MB download); one short phrase, made once per chapter + voice + speed. A new chapter drops the old one. */
  var pre = null, preWant = null;
  function firstPiece(t) { var c = chunks(t)[0]; if (!c) return ""; var hs = headSplit(c); return hs ? hs[0] : c; }
  function prewarm(chapterKey, text) {
    var p = prefs();
    if (!supported || p.mode !== "natural") { pre = null; return Promise.resolve(false); }
    var t = firstPiece(text); if (!t) { pre = null; return Promise.resolve(false); }
    var k = chapterKey + "|" + p.voice + "|" + speed();
    if (pre && pre.key === k && pre.text === t) return pre.p.then(function () { return true; }, function () { return false; });
    pre = null; preWant = k;
    return isCached().then(function (c) {
      if (!c || preWant !== k) return false;
      return ensure().then(function () {
        if (preWant !== k) return false;   // the reader moved on to another chapter meanwhile
        if (pre && pre.key === k) return pre.p;
        var cur = { key: k, text: t, voice: p.voice, speed: speed(), p: null }; pre = cur;
        cur.p = make(t, p.voice, true); cur.p.catch(function () { if (pre === cur) pre = null; });
        return cur.p;
      }).then(function () { return true; }, function () { return false; });
    });
  }
  function dropPrewarm() { pre = null; preWant = null; }
  var SAMPLE = "The Lord is my shepherd; I shall not want. He maketh me to lie down in green pastures.";
  function preview(voice, done) {
    stop(); audioCtx(); var r = { alive: true }; reading = r;
    var fin = function () { if (reading === r) reading = null; if (done) done(); };
    ensure().then(function () { return make(SAMPLE, voice || prefs().voice); }).then(function (a) { return play(a, r); }).then(fin, fin);
    return r;
  }

  /* ---------- the device's own voice, the most natural one it has ---------- */
  var devVoice = null;
  function scoreVoice(v) {
    var n = (v.name || "") + " " + (v.voiceURI || ""), s = 0;
    if (!/^en/i.test(v.lang || "")) return -1;
    if (/natural|neural|online|enhanced|premium|wavenet|studio/i.test(n)) s += 50;
    if (/google/i.test(n)) s += 25; if (/samantha|aria|jenny|guy|ava|allison|daniel/i.test(n)) s += 15;
    if (/en[-_]US/i.test(v.lang)) s += 6; else if (/en[-_]GB/i.test(v.lang)) s += 4;
    if (/x-[a-z]{2,4}-network/i.test(n)) s += 30; if (/-local/i.test(n)) s += 5;
    if (/compact|espeak|robot/i.test(n)) s -= 40; if (v.localService === false) s += 3;
    return s;
  }
  function bestDeviceVoice() {
    try { var vs = window.speechSynthesis ? speechSynthesis.getVoices() : [], best = null, bs = -1; vs.forEach(function (v) { var s = scoreVoice(v); if (s > bs) { bs = s; best = v; } }); if (best) devVoice = best; } catch (e) {}
    return devVoice;
  }
  try { if (window.speechSynthesis) { bestDeviceVoice(); speechSynthesis.addEventListener ? speechSynthesis.addEventListener("voiceschanged", bestDeviceVoice) : (speechSynthesis.onvoiceschanged = bestDeviceVoice); } } catch (e) {}

  /* ---------- small progress pill while the voice downloads ---------- */
  var pill = null;
  function showPill(text, onCancel) {
    if (!pill) { pill = document.createElement("div"); pill.className = "bv-pill"; pill.setAttribute("role", "status"); document.body.appendChild(pill); }
    pill.innerHTML = '<span class="bv-dot"></span><span class="bv-t"></span>' + (onCancel ? '<button type="button" class="bv-x" aria-label="Use device voice">Use device voice</button>' : "");
    pill.querySelector(".bv-t").textContent = text; pill.classList.add("on");
    var x = pill.querySelector(".bv-x"); if (x) x.onclick = onCancel;
  }
  function hidePill() { if (pill) pill.classList.remove("on"); }
  on(function (s) {
    if (!pill || !pill.classList.contains("on")) return;
    if (s.state === "downloading") { var t = pill.querySelector(".bv-t"); if (t) t.textContent = "Downloading Bibley Voice " + (s.pct || 0) + "%"; }
    else if (s.state === "loading") { var t2 = pill.querySelector(".bv-t"); if (t2) t2.textContent = "Getting Bibley Voice ready…"; }
    else if (s.state === "ready" || s.state === "error") hidePill();
  });

  /* useNatural(): should read-aloud use Bibley Voice? The first time, ask before the ~92 MB download. */
  /* 10.0.2: the first-time question is an in-app dialog now, so it can't block: needsAsk() says whether to ask,
     askNatural() asks (Promise<boolean>) and saves the answer; useNatural() then answers straight away. */
  function needsAsk() {
    var p = prefs(); if (!supported || p.mode !== "natural") return false;
    return !(st.state === "ready" || cached === true || p.asked);
  }
  function askNatural() {
    if (!needsAsk()) return Promise.resolve(useNatural());
    return window.bConfirm("It reads in a natural, human-sounding voice and runs on your phone.\n\nIt's a one-time download of about 92 MB. \"Use device voice\" keeps your phone's own voice (you can switch in Settings > Audio).", { title: "Use Bibley Voice?", okLabel: "Download Bibley Voice", cancelLabel: "Use device voice" }).then(function (ok) {
      setPrefs(ok ? { asked: true } : { asked: true, mode: "device" });
      return ok;
    });
  }
  function useNatural() {
    var p = prefs(); if (!supported || p.mode !== "natural") return false;
    if (st.state === "ready" || cached === true || p.asked) return true;
    return false;   // not asked yet: callers ask first with askNatural()
  }
  // 10.6: someone who has used Bibley Voice gets it loaded quietly while the app is idle, so Play starts at once
  function warm() {
    var p = prefs(); if (!supported || p.mode !== "natural" || st.state === "ready" || st.state === "loading" || st.state === "downloading") return Promise.resolve(false);
    return isCached().then(function (c) { if (!c) return false; return ensure().then(function () { return true; }, function () { return false; }); });
  }
  isCached().then(function (c) {
    if (!c || !load().used || prefs().mode !== "natural") return;
    var go = function () { warm(); };
    if (window.requestIdleCallback) setTimeout(function () { requestIdleCallback(go, { timeout: 8000 }); }, 2500); else setTimeout(go, 4000);
  });
  window.BibleyVoice = { VOICES: VOICES, prefs: prefs, setPrefs: setPrefs, supported: function () { return supported; }, state: function () { return Object.assign({ cached: cached }, st); }, on: on,
    isCached: isCached, download: ensure, warm: warm, prewarm: prewarm, dropPrewarm: dropPrewarm, read: read, make: makeReady, KOKORO: KOKORO, stop: stop, preview: preview, isReading: function () { return !!reading; }, useNatural: useNatural, needsAsk: needsAsk, askNatural: askNatural,
    bestDeviceVoice: bestDeviceVoice, showPill: showPill, hidePill: hidePill, _test: { chunks: chunks, clean: clean, scoreVoice: scoreVoice, headSplit: headSplit } };
})();
