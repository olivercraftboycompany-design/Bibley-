(function () {
  "use strict";
  var K = "bibley_narration_v1";
  var REL = "https://github.com/cubancorona/bibletext-audio/releases/download/";
  var ABBR = ["Gen","Exo","Lev","Num","Deu","Jos","Jdg","Rut","1Sa","2Sa","1Ki","2Ki","1Ch","2Ch","Ezr","Neh","Est","Job","Psa","Pro","Ecc","Sng","Isa","Jer","Lam","Ezk","Dan","Hos","Jol","Amo","Oba","Jon","Mic","Nam","Hab","Zep","Hag","Zec","Mal",
    "Mat","Mrk","Luk","Jhn","Act","Rom","1Co","2Co","Gal","Eph","Php","Col","1Th","2Th","1Ti","2Ti","Tts","Phm","Heb","Jas","1Pe","2Pe","1Jn","2Jn","3Jn","Jud","Rev"];
  var CHAPTERS = [50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22];
  var READERS = { bsb: "Barry Hays", web: "David Williams" };
  function pad(n, w) { n = String(n); while (n.length < w) n = "0" + n; return n; }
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
  function available(version, bookIdx, chapter) {
    if (!canMp3 || !enabled() || !online() || !url(version, bookIdx, chapter)) return false;
    var e = pool[key(version, bookIdx, chapter)]; return !(e && e.failed);
  }

  var pool = {}, order = [], MAX = 3, cur = null;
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
  function prepare(v, b, c) { if (!available(v, b, c)) return null; return get(v, b, c); }
  function next(b, c) { if (c < CHAPTERS[b]) return [b, c + 1]; if (b < 65) return [b + 1, 1]; return null; }
  function drop() { stop(); Object.keys(pool).forEach(kill); }

  function play(v, b, c, o) {
    o = o || {}; stop();
    var e = get(v, b, c); if (!e) { if (o.onFail) setTimeout(function () { o.onFail(new Error("no recording")); }, 0); return null; }
    var a = e.a, run = { alive: true }, started = false, ended = false; cur = { e: e, run: run };
    var fail = function (err) { if (!run.alive || ended) return; run.alive = false; clearTimeout(dog); unbind(); e.failed = true; if (cur && cur.run === run) cur = null; try { a.pause(); } catch (x) {} if (o.onFail) o.onFail(err || new Error("recording failed"), started ? lastFrac : (o.frac || 0)); };
    var lastFrac = o.frac || 0;
    var onErr = function () { fail(new Error("recording could not load")); };
    var onPlaying = function () { if (!run.alive) return; clearTimeout(dog); if (!started) { started = true; if (cur && cur.run === run) cur.started = true; bindPause(); if (o.onStart) o.onStart(); prefetchNext(); } };
    var onTime = function () { if (!run.alive) return; setRate(a); if (a.duration > 0 && isFinite(a.duration)) { lastFrac = a.currentTime / a.duration; if (o.onTime) o.onTime(lastFrac); } };
    var onEnded = function () { if (!run.alive) return; ended = true; run.alive = false; unbind(); clearTimeout(dog); if (cur && cur.run === run) cur = null; try { a.currentTime = 0; } catch (x) {} if (o.onEnd) o.onEnd(); };
    var onWait = function () { if (!run.alive) return; clearTimeout(dog); dog = setTimeout(function () { if (run.alive && a.readyState < 3 && !online()) fail(new Error("offline")); }, 4000); };
    // 2026-12-28 (v159) paused by the system (audio focus lost to a call or another app, headphones out, Android stopping the tab):
    // tell the player so it shows Paused and Play goes on from here, instead of looking like it is still playing
    var onPause = function () { if (!run.alive || ended || a.ended) return; var t = a.currentTime; run.alive = false; clearTimeout(dog); unbind(); if (cur && cur.run === run) cur = null; if (o.onPause) o.onPause(t); };
    var unbind = function () { a.removeEventListener("error", onErr); a.removeEventListener("playing", onPlaying); a.removeEventListener("timeupdate", onTime); a.removeEventListener("ended", onEnded); a.removeEventListener("waiting", onWait); a.removeEventListener("pause", onPause); };
    a.addEventListener("error", onErr); a.addEventListener("playing", onPlaying); a.addEventListener("timeupdate", onTime); a.addEventListener("ended", onEnded); a.addEventListener("waiting", onWait);
    var bindPause = function () { if (run.alive) a.addEventListener("pause", onPause); };
    run.unbind = unbind;
    var seekTo = function () { try { if (o.at != null) a.currentTime = o.at; else if (o.frac > 0 && a.duration > 0 && isFinite(a.duration)) a.currentTime = Math.max(0, o.frac * a.duration - 1.5); else if (!o.frac && a.currentTime > 0) a.currentTime = 0; } catch (x) {} };
    if (a.readyState >= 1) seekTo(); else a.addEventListener("loadedmetadata", function once() { a.removeEventListener("loadedmetadata", once); if (run.alive) seekTo(); });
    setRate(a);
    var dog = setTimeout(function () { if (run.alive && !started) fail(new Error("recording too slow to load")); }, 12000);
    var p; try { p = a.play(); } catch (x) { fail(x); return run; }
    if (p && p.catch) p.catch(function (err) { if (run.alive && !(err && err.name === "AbortError")) fail(err); });
    return run;

    function prefetchNext() {
      var n = next(b, c); if (!n || !enabled() || !online()) return;
      var ne = get(v, n[0], n[1]);
      if (ne && !ne.blessed) { ne.blessed = true; try { var na = ne.a; na.muted = true; var q = na.play(); var un = function () { try { na.pause(); na.currentTime = 0; } catch (x) {} na.muted = false; }; if (q && q.then) q.then(un, function () { na.muted = false; }); else un(); } catch (x) { ne.a.muted = false; } }
    }
  }
  function pause() { if (!cur) return null; var a = cur.e.a, t = a.currentTime; cur.run.alive = false; if (cur.run.unbind) cur.run.unbind(); try { a.pause(); } catch (x) {} cur = null; return t; }
  function stop() { if (!cur) return; var a = cur.e.a; cur.run.alive = false; if (cur.run.unbind) cur.run.unbind(); try { a.pause(); a.currentTime = 0; } catch (x) {} cur = null; }
  function playing() { return !!cur; }
  function info() { if (!cur) return null; var a = cur.e.a; return { dur: isFinite(a.duration) ? a.duration : 0, pos: a.currentTime || 0, paused: a.paused, started: !!cur.started }; }
  function applyRate() { if (cur) setRate(cur.e.a); return !!cur; }
  function stalled() { return !!(cur && cur.e.a.paused && !cur.e.a.ended); }
  function keepOnly(v, b, c) { var n = next(b, c), keep = [key(v, b, c)]; if (n) keep.push(key(v, n[0], n[1])); Object.keys(pool).forEach(function (k) { if (keep.indexOf(k) < 0 && !(cur && cur.e.k === k)) kill(k); }); }
  window.addEventListener("online", function () { Object.keys(pool).forEach(function (k) { if (pool[k].failed && !(cur && cur.e.k === k)) kill(k); }); });

  window.BibleyNarration = { url: url, enabled: enabled, setEnabled: setEnabled, available: available, prepare: prepare, play: play, pause: pause, stop: stop, playing: playing, keepOnly: keepOnly, info: info, applyRate: applyRate, stalled: stalled,
    reader: function (v) { return READERS[v] || ""; }, _test: { ABBR: ABBR, CHAPTERS: CHAPTERS, next: next } };
  try { var C = window.BibleyCore; if (C && C.tts && C.tts.prepare) C.tts.prepare("a"); } catch (e) {}
})();
