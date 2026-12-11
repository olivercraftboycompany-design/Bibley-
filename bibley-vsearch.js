/* bibley-vsearch.js - Bibley 9.0 (2026-12-03): Smart verse search ("Bibley Search").
   Find verses by what they mean, not only by their words: "verse about not worrying" finds Matthew 6, "David kills the giant"
   finds 1 Samuel 17. A switch in Settings > AI Engine, OFF by default. Nothing downloads until it is turned on; then about
   38 MB (a small open embedding model, credited only in Settings > About, plus the precomputed meaning of all 31,102 KJV verses
   and 3,083 section headings) is saved in Cache Storage "vsearch-v1" and works offline. All the work runs in a Web Worker
   (bibley-vsearch-worker.js); this page only runs the app's normal keyword search and passes its top 50 verses along, so the
   results blend meaning and keywords. When it is off, still downloading, or can't start, every search works exactly as before.
   Used by: the verse finder (Books > Search books AI row, notebook "Ask AI: find verses", the writing helper's proverb maker)
   through BibleyVerseFind.find(), and Bibley 3.0's "find a verse" answers (bibley-v3.js).
   Stored: localStorage "bibley_vsearch_v1" = { on: bool, saved: bool (the download finished once) }.
   Public: window.BibleySmartSearch = { isOn, setOn, status, on(fn), download, search(q, {k}), remove, sizeMB, name }.
   ASCII only in this file. */
(function () {
  "use strict";
  var KEY = "bibley_vsearch_v1", CACHE = "vsearch-v1", NAME = "Bibley Search", SIZE_MB = 38, MODEL_BYTES = 23700000;
  var WEAK_COS = 0.62;   // best verse less similar than this (e.g. "best pizza in town") = only loosely related
  var W = null, seq = 0, pend = {}, ready = false, readyP = null, st = { state: "off", percent: 0, loaded: 0, total: 0, error: "" }, subs = [], memo = {};
  function prefs() { try { var p = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; return { on: p.on === true, saved: p.saved === true }; } catch (e) { return { on: false, saved: false }; } }
  function setPrefs(p) { var c = prefs(); for (var k in p) c[k] = p[k]; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} return c; }
  function emit(patch) { for (var k in patch) st[k] = patch[k]; subs.slice().forEach(function (f) { try { f(status()); } catch (e) {} }); }
  function status() { var p = prefs(); return { on: p.on, saved: p.saved, state: p.on ? st.state : "off", percent: st.percent, loaded: st.loaded, total: st.total, error: st.error, ready: ready }; }
  function L() { return window.BibleyLocalAI; }
  function tjsUrl() { var l = L(); return (l && l.models && l.models.transformersUrl) || "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/+esm"; }
  function base() { return location.hostname === "appassets.androidplatform.net" ? "https://olivercraftboycompany-design.github.io/Bibley-/" : new URL("./", location.href).href; }
  function online() { return typeof navigator === "undefined" || navigator.onLine !== false; }

  function worker() {
    if (W) return W;
    W = new Worker("bibley-vsearch-worker.js", { type: "module" });
    W.onmessage = function (e) {
      var m = e.data || {}, p = pend[m.id];
      if (m.t === "prog") { emit({ state: "downloading", loaded: m.loaded, total: m.total, percent: m.total ? Math.min(99, Math.round(m.loaded / m.total * 100)) : 0 }); return; }
      if (!p) return; delete pend[m.id];
      if (m.t === "err") p.no(new Error(m.error)); else p.ok(m);
    };
    W.onerror = function (e) { var err = new Error((e && e.message) || "worker-error"); Object.keys(pend).forEach(function (k) { pend[k].no(err); delete pend[k]; }); W = null; ready = false; readyP = null; };
    return W;
  }
  function call(msg) { return new Promise(function (ok, no) { var id = ++seq; pend[id] = { ok: ok, no: no }; msg.id = id; worker().postMessage(msg); }); }

  // Start (and, the first time, download). Resolves when the model and the verse data are loaded in the worker.
  function start() {
    if (ready) return Promise.resolve(true);
    if (readyP) return readyP;
    if (!prefs().on) return Promise.reject(new Error("off"));
    if (!prefs().saved && !online()) return Promise.reject(new Error("offline"));
    emit({ state: prefs().saved ? "loading" : "downloading", error: "", percent: prefs().saved ? st.percent : 0 });
    readyP = call({ t: "init", tjsUrl: tjsUrl(), base: base(), modelBytes: MODEL_BYTES }).then(function () {
      ready = true; setPrefs({ saved: true }); emit({ state: "ready", percent: 100 }); return true;
    }, function (e) {
      readyP = null; emit({ state: "error", error: String(e && e.message || e) });
      try { console.warn("[" + NAME + "] couldn't start:", e && e.message || e); } catch (x) {}
      throw e;
    });
    return readyP;
  }
  function download() { return start(); }

  function setOn(on) {
    setPrefs({ on: !!on }); memo = {};
    if (on) { emit({ state: prefs().saved ? "idle" : "downloading" }); return start().catch(function () { return false; }); }
    // Off: stop the worker and free the space; keyword search carries on exactly as before.
    if (W) { try { W.terminate(); } catch (e) {} W = null; }
    Object.keys(pend).forEach(function (k) { pend[k].no(new Error("off")); delete pend[k]; });
    ready = false; readyP = null; setPrefs({ saved: false });
    emit({ state: "off", percent: 0, loaded: 0, total: 0, error: "" });
    return (typeof caches !== "undefined" ? caches.delete(CACHE) : Promise.resolve()).catch(function () {}).then(function () { return false; });
  }
  function remove() { return setOn(false); }
  // 10.8: are Bibley Search's files really in Cache Storage? The "saved" flag only says a download finished once; the browser can
  // clear the files later. -> { ok, have, total }. Missing verse data also clears the flag, so it downloads again when online.
  async function verify() {
    if (typeof caches === "undefined") return { ok: false, have: 0, total: 0 };
    var c = await caches.open(CACHE), b = base(), need = ["vs-meta.json", "vs-sec.bin", "bibles/kjv.json.gz"], have = 0;
    for (var i = 1; i <= 12; i++) need.push("vs-" + (i < 10 ? "0" : "") + i + ".bin");
    var urls = need.map(function (f) { return b + f; }), ks = await c.keys(), got = {};
    ks.forEach(function (k) { got[k.url] = 1; });
    urls.forEach(function (u) { if (got[u]) have++; });
    var model = ks.some(function (k) { return urls.indexOf(k.url) < 0; });   // everything else in this cache is the embedding model
    if (have < urls.length && prefs().saved && !ready) setPrefs({ saved: false });
    return { ok: have === urls.length && model, have: have + (model ? 1 : 0), total: urls.length + 1 };
  }

  // Keyword search (the app's own, unchanged) -> [[book, chapter, verse, score]] for the blend.
  function keywordList(q) {
    var l = L(); if (!l || !l.searchKJV || !l.kjvReady || !l.kjvReady()) return [];
    try {
      return (l.searchKJV(q, { k: 50 }) || []).map(function (h) { var v = l.findByReference(h.ref)[0]; return v ? [v.b, v.c, v.v, h.score] : null; }).filter(Boolean);
    } catch (e) { return []; }
  }
  // search(q, { k }) -> [{ b, c, v, ref, text, score }] (best first, .weak = only loosely related, .ms) or null when Bibley Search
  // isn't available (off, not downloaded and offline, couldn't start). Callers then use their old path.
  // "find me the verse about ..." -> "... " (the request words say nothing about the verse itself)
  function clean(q) {
    var t = String(q || "").replace(/\s+/g, " ").trim().replace(/[?.!]+$/, "");
    if (!/^(?:please|can you|could you|help me|find|show|give|search|look|where is|which is|what is the verse|i(?:'m| am) looking|i need|the (?:verse|story|passage)|a (?:verse|story|passage))\b/i.test(t)) return t;
    var c = t.replace(/^(?:(?:please|can you|could you|help me)\s+)*(?:find|show|give|search(?: for)?|look(?:ing)? for|where is|what is|which is|i(?:'m| am) looking for|i need)?\s*(?:me\s+)?(?:the|a|an|some)?\s*(?:bible\s+)?(?:verses?|scriptures?|passages?|story|part)?\s*(?:about|on|where|that says|saying|of|in the bible where)?\s+/i, "");
    return c.length >= 3 ? c : t;
  }
  async function search(q, opts) {
    opts = opts || {}; q = clean(q); var k = Math.max(1, Math.min(12, opts.k || 5));
    if (!q || !prefs().on) return null;
    var mk = k + "|" + q.toLowerCase(); if (memo[mk]) return memo[mk];
    // Not downloaded yet: start (or keep) the download in the background and let this search use the old path right away.
    if (!ready && !prefs().saved) { start().catch(function () {}); return null; }
    try { await start(); } catch (e) { return null; }
    // The keyword half of the blend uses the app's keyword index only when the Bible is already open on this page: opening it
    // here would parse the whole KJV on the page's thread (a long pause on phones). Until then the ranking is meaning + headings.
    var l = L(), kwOn = !!(l && l.kjvReady && l.kjvReady());
    if (kwOn) { try { await l.ensureKJV(); } catch (e) { kwOn = false; } }   // already open: resolves at once (or after its sliced index build)
    var t0 = performance.now(), kw = kwOn ? keywordList(q) : [], t1 = performance.now();
    var r; try { r = await call({ t: "query", q: q, k: k, kw: kw }); } catch (e) { return null; }
    var B = window.BibleyCore && window.BibleyCore.BOOKS, out = r.hits.map(function (h) { return { b: h[0], c: h[1], v: h[2], ref: (B && B[h[0]] ? B[h[0]][0] : "") + " " + h[1] + ":" + h[2], text: h[5], score: h[3], cos: h[4] }; }).filter(function (x) { return x.text; });
    out.keywords = kwOn;
    out.weak = !(r.topCos >= WEAK_COS); out.ms = Math.round(performance.now() - t0); out.workerMs = r.ms; out.embedMs = r.embedMs; out.keywordMs = Math.round(t1 - t0);
    memo[mk] = out;
    return out;
  }

  window.BibleySmartSearch = {
    version: "9.0", name: NAME, sizeMB: SIZE_MB, cache: CACHE,
    isOn: function () { return prefs().on; }, isReady: function () { return ready; }, prefs: prefs,
    setOn: setOn, status: status, download: download, start: start, search: search, remove: remove, verify: verify,
    on: function (f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; }
  };
  // A finished download that was interrupted (app closed mid-way) carries on the next time Bibley opens, quietly.
  if (prefs().on && !prefs().saved && online()) setTimeout(function () { start().catch(function () {}); }, 4000);
  window.addEventListener("online", function () { if (prefs().on && !prefs().saved && !readyP) start().catch(function () {}); });
})();
