/* bibley-narration.js - Bibley 10.7 (2026-12-10): recorded human narration for read-aloud.
   Berean Standard Bible: read by Barry Hays (CC0, from openbible.com). World English Bible: read by David Williams (public
   domain, from audiotreasure.com). Chapter mp3s are streamed from the public GitHub releases of cubancorona/bibletext-audio
   (nothing is downloaded until a BSB or WEB chapter is opened, nothing is stored by Bibley).
   Instant start: when a BSB / WEB chapter opens, an <audio preload="auto"> for it is made at once, so Play only has to call
   audio.play(). Once playback begins, the next chapter's recording is fetched too. If a recording can't load (offline, network
   error, the browser can't play it) index.html falls back to Bibley Voice / the device voice from the verse it was at.
   Setting (Settings > Audio): "Recorded narration when available", key "bibley_narration_v1" {on}, on by default.
   No verse timings ship with these recordings, so there is no per-verse highlight while a recording plays. */
(function () {
  "use strict";
  var K = "bibley_narration_v1";
  var REL = "https://github.com/cubancorona/bibletext-audio/releases/download/";
  // openbible.com book codes, copied from the asset names of the bsb-hays-ot-v1 / bsb-hays-nt-v1 releases (2026-12-10):
  // all 1,189 chapters are there, and the WEB releases have the same 1,189 chapters
  var ABBR = ["Gen","Exo","Lev","Num","Deu","Jos","Jdg","Rut","1Sa","2Sa","1Ki","2Ki","1Ch","2Ch","Ezr","Neh","Est","Job","Psa","Pro","Ecc","Sng","Isa","Jer","Lam","Ezk","Dan","Hos","Jol","Amo","Oba","Jon","Mic","Nam","Hab","Zep","Hag","Zec","Mal",
    "Mat","Mrk","Luk","Jhn","Act","Rom","1Co","2Co","Gal","Eph","Php","Col","1Th","2Th","1Ti","2Ti","Tts","Phm","Heb","Jas","1Pe","2Pe","1Jn","2Jn","3Jn","Jud","Rev"];
  var CHAPTERS = [50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22];
  var READERS = { bsb: "Barry Hays", web: "David Williams" };
  function pad(n, w) { n = String(n); while (n.length < w) n = "0" + n; return n; }
  /* url("bsb" | "web", bookIdx 0-65, chapter) -> the mp3, or null when there is no recording */
  function url(version, bookIdx, chapter) {
    var b = (bookIdx | 0) + 1, c = chapter | 0;
    if (b < 1 || b > 66 || c < 1 || c > CHAPTERS[b - 1]) return null;
    var nt = b >= 40;
    if (version === "bsb") return REL + (nt ? "bsb-hays-nt-v1/" : "bsb-hays-ot-v1/") + "BSB_" + pad(b, 2) + "_" + ABBR[b - 1] + "_" + pad(c, 3) + "_H.mp3";
    if (version === "web") return REL + (nt ? "web-williams-nt-v1/" : "web-williams-ot-v1/") + "WEB_" + pad(b, 2) + "_" + pad(c, 3) + ".mp3";
    return null;
  }
  function load() { try { var v = JSON.parse(localStorage.getItem(K) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  function enabled() { return load().on !== false; }
  function setEnabled(on) { var p = load(); p.on = !!on; try { localStorage.setItem(K, JSON.stringify(p)); } catch (e) {} if (!on) drop(); }
  var canMp3 = (function () { try { var a = document.createElement("audio"); return !!(a.canPlayType && a.canPlayType("audio/mpeg")); } catch (e) { return false; } })();
  function online() { return typeof navigator === "undefined" || navigator.onLine !== false; }
  /* available(version, bookIdx, chapter): would Play use a recording for this chapter right now? */
  function available(version, bookIdx, chapter) {
    if (!canMp3 || !enabled() || !online() || !url(version, bookIdx, chapter)) return false;
    var e = pool[key(version, bookIdx, chapter)]; return !(e && e.failed);
  }

  /* ---------- a few <audio> elements: this chapter, the next one, maybe the Compare pane's ---------- */
  var pool = {}, order = [], MAX = 3, cur = null;   // cur = {e, run} while a recording plays
  function key(v, b, c) { return v + "/" + b + "/" + c; }
  function rate() { var r = (window.BibleySettings && window.BibleySettings.ttsRate && window.BibleySettings.ttsRate()) || 0.95; return Math.max(0.5, Math.min(2, r / 0.95)); }
  function setRate(a) { var r = rate(); if (Math.abs(a.playbackRate - r) > 0.001) { try { a.preservesPitch = true; a.webkitPreservesPitch = true; a.playbackRate = r; a.defaultPlaybackRate = r; } catch (e) {} } }
  function kill(k) { var e = pool[k]; if (!e) return; delete pool[k]; order = order.filter(function (x) { return x !== k; }); try { e.a.pause(); e.a.removeAttribute("src"); e.a.load(); } catch (x) {} }
  function get(v, b, c) {
    var k = key(v, b, c), e = pool[k], u = url(v, b, c);
    if (!u) return null;
    if (e && !e.failed) { order = order.filter(function (x) { return x !== k; }); order.push(k); return e; }
    if (e) kill(k);
    var a = new Audio(); a.preload = "auto";
    e = { k: k, a: a, failed: false, v: v, b: b, c: c };
    a.addEventListener("error", function () { e.failed = true; });
    a.src = u; try { a.load(); } catch (x) {}
    pool[k] = e; order.push(k);
    while (order.length > MAX) { var old = order.find(function (x) { return !(cur && cur.e.k === x); }); if (!old) break; kill(old); }
    return e;
  }
  /* prepare(version, bookIdx, chapter): a chapter opened. Start loading its recording so Play is instant. */
  function prepare(v, b, c) { if (!available(v, b, c)) return null; return get(v, b, c); }
  function next(b, c) { if (c < CHAPTERS[b]) return [b, c + 1]; if (b < 65) return [b + 1, 1]; return null; }
  function drop() { stop(); Object.keys(pool).forEach(kill); }

  /* play(version, bookIdx, chapter, {at: seconds | null, frac: 0-1 (where to start when at is null), onStart(), onTime(frac), onEnd(), onFail(err)})
     Must be called straight from the tap (no await before it) so browsers allow the audio to start. */
  function play(v, b, c, o) {
    o = o || {}; stop();
    var e = get(v, b, c); if (!e) { if (o.onFail) setTimeout(function () { o.onFail(new Error("no recording")); }, 0); return null; }
    var a = e.a, run = { alive: true }, started = false, ended = false; cur = { e: e, run: run };
    var fail = function (err) { if (!run.alive || ended) return; run.alive = false; clearTimeout(dog); unbind(); e.failed = true; if (cur && cur.run === run) cur = null; try { a.pause(); } catch (x) {} if (o.onFail) o.onFail(err || new Error("recording failed"), started ? lastFrac : (o.frac || 0)); };
    var lastFrac = o.frac || 0;
    var onErr = function () { fail(new Error("recording could not load")); };
    var onPlaying = function () { if (!run.alive) return; clearTimeout(dog); if (!started) { started = true; if (o.onStart) o.onStart(); prefetchNext(); } };
    var onTime = function () { if (!run.alive) return; setRate(a); if (a.duration > 0 && isFinite(a.duration)) { lastFrac = a.currentTime / a.duration; if (o.onTime) o.onTime(lastFrac); } };
    var onEnded = function () { if (!run.alive) return; ended = true; run.alive = false; unbind(); clearTimeout(dog); if (cur && cur.run === run) cur = null; try { a.currentTime = 0; } catch (x) {} if (o.onEnd) o.onEnd(); };
    var onWait = function () { if (!run.alive) return; clearTimeout(dog); dog = setTimeout(function () { if (run.alive && a.readyState < 3 && !online()) fail(new Error("offline")); }, 4000); };
    var unbind = function () { a.removeEventListener("error", onErr); a.removeEventListener("playing", onPlaying); a.removeEventListener("timeupdate", onTime); a.removeEventListener("ended", onEnded); a.removeEventListener("waiting", onWait); };
    a.addEventListener("error", onErr); a.addEventListener("playing", onPlaying); a.addEventListener("timeupdate", onTime); a.addEventListener("ended", onEnded); a.addEventListener("waiting", onWait);
    run.unbind = unbind;
    // where to start: an exact time (resume after pause), or a share of the chapter (start from verse N, no timings: by text length)
    var seekTo = function () { try { if (o.at != null) a.currentTime = o.at; else if (o.frac > 0 && a.duration > 0 && isFinite(a.duration)) a.currentTime = Math.max(0, o.frac * a.duration - 1.5); else if (!o.frac && a.currentTime > 0) a.currentTime = 0; } catch (x) {} };
    if (a.readyState >= 1) seekTo(); else a.addEventListener("loadedmetadata", function once() { a.removeEventListener("loadedmetadata", once); if (run.alive) seekTo(); });
    setRate(a);
    // no sound within 12 s (very slow or broken network): give up and let the synthetic voice read instead
    var dog = setTimeout(function () { if (run.alive && !started) fail(new Error("recording too slow to load")); }, 12000);
    var p; try { p = a.play(); } catch (x) { fail(x); return run; }
    if (p && p.catch) p.catch(function (err) { if (run.alive && !(err && err.name === "AbortError")) fail(err); });
    return run;

    function prefetchNext() {   // once playback begins, start fetching the next chapter's recording
      var n = next(b, c); if (!n || !enabled() || !online()) return;
      var ne = get(v, n[0], n[1]);
      // let this element play later without a fresh tap (iOS): start it muted inside this playback and pause it at once
      if (ne && !ne.blessed) { ne.blessed = true; try { var na = ne.a; na.muted = true; var q = na.play(); var un = function () { try { na.pause(); na.currentTime = 0; } catch (x) {} na.muted = false; }; if (q && q.then) q.then(un, function () { na.muted = false; }); else un(); } catch (x) { ne.a.muted = false; } }
    }
  }
  /* pause(): stop where we are; returns the time (seconds) to resume from, or null */
  function pause() { if (!cur) return null; var a = cur.e.a, t = a.currentTime; cur.run.alive = false; if (cur.run.unbind) cur.run.unbind(); try { a.pause(); } catch (x) {} cur = null; return t; }
  function stop() { if (!cur) return; var a = cur.e.a; cur.run.alive = false; if (cur.run.unbind) cur.run.unbind(); try { a.pause(); a.currentTime = 0; } catch (x) {} cur = null; }
  function playing() { return !!cur; }
  // a chapter left behind: keep only the open chapter and its next one in the pool
  function keepOnly(v, b, c) { var n = next(b, c), keep = [key(v, b, c)]; if (n) keep.push(key(v, n[0], n[1])); Object.keys(pool).forEach(function (k) { if (keep.indexOf(k) < 0 && !(cur && cur.e.k === k)) kill(k); }); }
  window.addEventListener("online", function () { Object.keys(pool).forEach(function (k) { if (pool[k].failed && !(cur && cur.e.k === k)) kill(k); }); });

  window.BibleyNarration = { url: url, enabled: enabled, setEnabled: setEnabled, available: available, prepare: prepare, play: play, pause: pause, stop: stop, playing: playing, keepOnly: keepOnly,
    reader: function (v) { return READERS[v] || ""; }, _test: { ABBR: ABBR, CHAPTERS: CHAPTERS, next: next } };
  // the first chapter opened before this file loaded: get it ready now
  try { var C = window.BibleyCore; if (C && C.tts && C.tts.prepare) C.tts.prepare("a"); } catch (e) {}
})();
