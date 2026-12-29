/* Bibley Android shell shim. Runs at document start on the Bibley site only.
 * - Media Session -> native media notification / lock-screen controls
 * - getUserMedia audio -> keeps a microphone foreground notification during calls/dictation
 * - SpeechRecognition polyfill backed by Android's SpeechRecognizer (WebView has none)
 * - <a download> for blob:/data: URLs -> saved to Downloads natively
 * - theme-color -> system bar colour
 * Web content never needs to know about this file; it only fills gaps WebView has. */
(function () {
  "use strict";
  if (window.__bibleyShim) return;
  window.__bibleyShim = 1;
  window.__isAndroidApp = true;
  var W = window;

  /* ---------- Media Session ---------- */
  try {
    var MB = W.BibleyNativeMedia;
    if (MB) {
      if (!W.MediaMetadata) {
        W.MediaMetadata = function MediaMetadata(o) { o = o || {}; this.title = o.title || ""; this.artist = o.artist || ""; this.album = o.album || ""; this.artwork = o.artwork || []; };
      }
      var real = navigator.mediaSession || null;
      var handlers = {}, meta = null, state = "none", pos = null, t = 0;
      var report = function () {
        clearTimeout(t);
        t = setTimeout(function () {
          try {
            MB.update(JSON.stringify({
              title: meta ? String(meta.title || "") : "", artist: meta ? String(meta.artist || "") : "", album: meta ? String(meta.album || "") : "",
              state: state, actions: Object.keys(handlers).filter(function (k) { return !!handlers[k]; }),
              duration: pos && pos.duration ? pos.duration : 0, position: pos && pos.position ? pos.position : 0, rate: pos && pos.playbackRate ? pos.playbackRate : 1
            }));
          } catch (e) {}
        }, 60);
      };
      var shim = {
        get metadata() { return meta; },
        set metadata(m) { meta = m || null; try { if (real) real.metadata = m; } catch (e) {} report(); },
        get playbackState() { return state; },
        set playbackState(s) { state = s || "none"; try { if (real) real.playbackState = s; } catch (e) {} report(); },
        setActionHandler: function (a, fn) { handlers[a] = fn || null; try { if (real) real.setActionHandler(a, fn); } catch (e) {} report(); },
        setPositionState: function (p) { pos = p || null; try { if (real && real.setPositionState) real.setPositionState(p); } catch (e) {} report(); },
        setMicrophoneActive: function () {}, setCameraActive: function () {}
      };
      Object.defineProperty(navigator, "mediaSession", { configurable: true, get: function () { return shim; } });
      W.__bibleyMS = {
        fire: function (a, arg) {
          var fn = handlers[a];
          if (!fn) return false;
          try { fn(a === "seekto" ? { action: a, seekTime: arg } : { action: a }); } catch (e) {}
          return true;
        }
      };
      // plain <audio>/<video> playing without Media Session still gets a notification
      var playing = 0;
      document.addEventListener("play", function (e) { if (e.target && !e.target.muted && state === "none") { playing++; if (!meta) meta = { title: document.title || "Bibley", artist: "", album: "Bibley" }; state = "playing"; report(); } }, true);
      ["pause", "ended"].forEach(function (ev) { document.addEventListener(ev, function () { if (playing > 0) { playing--; if (!playing && state === "playing" && !Object.keys(handlers).some(function (k) { return handlers[k]; })) { state = "none"; meta = null; report(); } } }, true); });
    }
  } catch (e) {}

  /* ---------- Microphone use (calls, dictation) ---------- */
  try {
    var md = navigator.mediaDevices;
    if (md && md.getUserMedia && W.BibleyNativeMedia) {
      var live = new Set(), cap = false;
      var sync = function () { var on = false; live.forEach(function (tr) { if (tr.readyState === "live") on = true; else live.delete(tr); }); if (on !== cap) { cap = on; try { W.BibleyNativeMedia.capture(on); } catch (e) {} } };
      var gum = md.getUserMedia.bind(md);
      md.getUserMedia = function (c) {
        return gum(c).then(function (s) {
          s.getAudioTracks().forEach(function (tr) {
            live.add(tr);
            var st = tr.stop.bind(tr);
            tr.stop = function () { st(); setTimeout(sync, 0); };
            tr.addEventListener("ended", sync);
          });
          sync();
          return s;
        });
      };
      setInterval(sync, 4000);
    }
  } catch (e) {}

  /* ---------- SpeechRecognition polyfill ---------- */
  try {
    var SN = W.BibleyNativeSpeech;
    if (SN && !W.SpeechRecognition && !W.webkitSpeechRecognition) {
      var seq = 0, reg = {};
      var mkList = function (arr) { var l = arr.slice(); l.item = function (i) { return l[i]; }; return l; };
      var mkResult = function (text, conf, fin) { var alt = { transcript: text, confidence: conf }; var r = [alt]; r.isFinal = !!fin; r.item = function (i) { return r[i]; }; return r; };
      var SR = function SpeechRecognition() {
        this.lang = ""; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; this.grammars = null;
        this._id = null; this._ls = {}; this._finals = [];
        var self = this;
        ["start", "end", "result", "error", "audiostart", "audioend", "speechstart", "speechend", "soundstart", "soundend", "nomatch"].forEach(function (k) { self["on" + k] = null; });
      };
      SR.prototype.addEventListener = function (type, fn) { (this._ls[type] = this._ls[type] || []).push(fn); };
      SR.prototype.removeEventListener = function (type, fn) { var a = this._ls[type] || []; var i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); };
      SR.prototype.dispatchEvent = function (e) {
        var self = this; try { Object.defineProperty(e, "target", { value: self }); Object.defineProperty(e, "currentTarget", { value: self }); } catch (x) {}
        (this._ls[e.type] || []).slice().forEach(function (fn) { try { fn.call(self, e); } catch (x) { setTimeout(function () { throw x; }); } });
        var h = this["on" + e.type]; if (typeof h === "function") { try { h.call(self, e); } catch (x) { setTimeout(function () { throw x; }); } }
        return true;
      };
      SR.prototype._emit = function (type, props) { var e; try { e = new Event(type); } catch (x) { e = document.createEvent("Event"); e.initEvent(type, false, false); } for (var k in (props || {})) { try { Object.defineProperty(e, k, { value: props[k] }); } catch (x) {} } this.dispatchEvent(e); };
      SR.prototype.start = function () {
        if (this._id) throw new DOMException("recognition has already started", "InvalidStateError");
        this._id = "sr" + (++seq); reg[this._id] = this; this._finals = [];
        SN.start(this._id, this.lang || navigator.language || "en-US", !!this.continuous, !!this.interimResults);
      };
      SR.prototype.stop = function () { if (this._id) SN.stop(this._id); };
      SR.prototype.abort = function () { if (this._id) SN.abort(this._id); };
      W.__bibleySR = {
        on: function (id, type, data) {
          var r = reg[id]; if (!r) return;
          var d = {}; try { d = data ? JSON.parse(data) : {}; } catch (x) {}
          if (type === "result") {
            var startIdx = r._finals.length, list = r._finals.slice();
            (d.finals || []).forEach(function (f) { var res = mkResult(f.t, f.c || 0.9, true); r._finals.push(res); list.push(res); });
            if (d.partial && r.interimResults) list.push(mkResult(d.partial, 0.5, false));
            if (list.length > startIdx) r._emit("result", { results: mkList(list), resultIndex: startIdx });
          } else if (type === "error") {
            r._emit("error", { error: d.error || "aborted", message: d.message || "" });
          } else if (type === "end") {
            delete reg[id]; r._id = null; r._emit("end");
          } else {
            r._emit(type);
          }
        }
      };
      W.SpeechRecognition = SR; W.webkitSpeechRecognition = SR;
      if (!W.SpeechGrammarList) { W.SpeechGrammarList = function () { this.length = 0; }; W.SpeechGrammarList.prototype.addFromString = function () {}; W.webkitSpeechGrammarList = W.SpeechGrammarList; }
    }
  } catch (e) {}

  /* ---------- downloads of blob:/data: links ---------- */
  try {
    var NF = W.BibleyNativeFiles;
    if (NF) {
      var blobs = new Map();
      var cou = URL.createObjectURL, rou = URL.revokeObjectURL;
      URL.createObjectURL = function (o) { var u = cou.call(URL, o); try { if (o instanceof Blob) blobs.set(u, o); } catch (e) {} return u; };
      URL.revokeObjectURL = function (u) { setTimeout(function () { blobs.delete(u); try { rou.call(URL, u); } catch (e) {} }, 60000); };
      var save = function (blob, name) {
        var r = new FileReader();
        r.onload = function () { var s = String(r.result), i = s.indexOf(","); try { NF.save(name || "download", blob.type || "application/octet-stream", s.slice(i + 1)); } catch (e) {} };
        r.readAsDataURL(blob);
      };
      var nameOf = function (a, blob) {
        var n = a.getAttribute("download");
        if (n) return n;
        var ext = blob && blob.type ? (blob.type.split("/")[1] || "bin").split(/[+;]/)[0] : "bin";
        return "bibley-" + Date.now() + "." + ext;
      };
      var handle = function (a) {
        if (!a || !a.hasAttribute || !a.hasAttribute("download")) return false;
        var href = a.href || "";
        if (href.indexOf("blob:") === 0) {
          var b = blobs.get(href);
          if (b) save(b, nameOf(a, b));
          else fetch(href).then(function (r) { return r.blob(); }).then(function (bb) { save(bb, nameOf(a, bb)); }).catch(function () {});
          return true;
        }
        if (href.indexOf("data:") === 0) {
          fetch(href).then(function (r) { return r.blob(); }).then(function (bb) { save(bb, nameOf(a, bb)); }).catch(function () {});
          return true;
        }
        return false;
      };
      document.addEventListener("click", function (e) {
        var a = e.target && e.target.closest ? e.target.closest("a[download]") : null;
        if (a && !e.defaultPrevented && handle(a)) { e.preventDefault(); }
      }, true);
      var oc = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { if (!this.isConnected && handle(this)) return; return oc.call(this); };
    }
  } catch (e) {}

  /* ---------- theme-color -> system bars ---------- */
  try {
    var UI = W.BibleyNativeUi;
    if (UI) {
      var last = "";
      var push = function () {
        var m = document.querySelector('meta[name="theme-color"]');
        var c = m && m.getAttribute("content");
        if (!c) { try { c = getComputedStyle(document.body || document.documentElement).backgroundColor; } catch (e) {} }
        if (c && c !== last) { last = c; try { UI.themeColor(c); } catch (e) {} }
      };
      var start = function () {
        push();
        var q = 0, soon = function () { if (!q) q = setTimeout(function () { q = 0; push(); }, 120); };
        try {
          var mo = new MutationObserver(soon);
          if (document.head) mo.observe(document.head, { subtree: true, childList: true, attributes: true, attributeFilter: ["content"] });
          mo.observe(document.documentElement, { attributes: true });
          if (document.body) mo.observe(document.body, { attributes: true, attributeFilter: ["class", "style"] });
        } catch (e) {}
      };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
    }
  } catch (e) {}
})();
