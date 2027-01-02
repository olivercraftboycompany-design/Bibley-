/* Bibley Android shell shim. Runs at document start, on the Bibley site only.
 * Fills in the web APIs Android's WebView lacks, using the app's native bridges:
 * - Media Session -> media notification and lock-screen controls (BibleyNativeMedia)
 * - getUserMedia audio -> microphone notification during calls and dictation
 * - SpeechRecognition -> Android SpeechRecognizer (BibleyNativeSpeech)
 * - speechSynthesis -> Android TextToSpeech (BibleyNativeTts)
 * - Notification and registration.showNotification -> Android notifications (BibleyNativeNotify)
 * - navigator.share with files -> Android share sheet (AndroidApp.shareFiles)
 * - window.print -> Android printing / Save as PDF (AndroidApp.print)
 * - <a download> for blob:/data: URLs -> Downloads/Bibley (BibleyNativeFiles)
 * - theme-color -> system bar colour (BibleyNativeUi)
 * It never restyles the page: the web app's own layout is the source of truth.
 */
(function () {
  "use strict";
  if (window.__bibleyShim) return;
  window.__bibleyShim = 1;
  window.__isAndroidApp = true;
  var W = window;

  /* A tiny EventTarget for polyfilled objects: addEventListener plus on<type> handler properties. */
  var mkEvent = function (type, props) {
    var e;
    try { e = new Event(type); } catch (x) { e = document.createEvent("Event"); e.initEvent(type, false, false); }
    for (var k in (props || {})) { try { Object.defineProperty(e, k, { value: props[k], enumerable: true }); } catch (x) {} }
    return e;
  };
  var targetMixin = function (proto) {
    proto.addEventListener = function (type, fn) { if (!fn) return; var l = this.__ls || (this.__ls = {}); (l[type] = l[type] || []).push(fn); };
    proto.removeEventListener = function (type, fn) { var a = (this.__ls || {})[type] || []; var i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); };
    proto.dispatchEvent = function (e) {
      var self = this;
      try { Object.defineProperty(e, "target", { value: self }); Object.defineProperty(e, "currentTarget", { value: self }); } catch (x) {}
      ((this.__ls || {})[e.type] || []).slice().forEach(function (fn) { try { typeof fn === "function" ? fn.call(self, e) : fn.handleEvent(e); } catch (x) { setTimeout(function () { throw x; }); } });
      var h = this["on" + e.type];
      if (typeof h === "function") { try { h.call(self, e); } catch (x) { setTimeout(function () { throw x; }); } }
      return true;
    };
    proto._emit = function (type, props) { this.dispatchEvent(mkEvent(type, props)); };
  };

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
    // WebView may expose webkitSpeechRecognition, but it has no recognition service behind it, so always use Android's.
    if (SN) {
      var seq = 0, reg = {};
      var mkList = function (arr) { var l = arr.slice(); l.item = function (i) { return l[i]; }; return l; };
      var mkResult = function (text, conf, fin) { var alt = { transcript: text, confidence: conf }; var r = [alt]; r.isFinal = !!fin; r.item = function (i) { return r[i]; }; return r; };
      var SR = function SpeechRecognition() {
        this.lang = ""; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; this.grammars = null;
        this._id = null; this._finals = [];
        var self = this;
        ["start", "end", "result", "error", "audiostart", "audioend", "speechstart", "speechend", "soundstart", "soundend", "nomatch"].forEach(function (k) { self["on" + k] = null; });
      };
      targetMixin(SR.prototype);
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

  /* ---------- speechSynthesis (WebView has none) ---------- */
  try {
    var TT = W.BibleyNativeTts;
    if (TT) {
      var Utt = function SpeechSynthesisUtterance(text) {
        this.text = text == null ? "" : String(text);
        this.lang = ""; this.voice = null; this.rate = 1; this.pitch = 1; this.volume = 1;
        var self = this;
        ["start", "end", "error", "pause", "resume", "boundary", "mark"].forEach(function (k) { self["on" + k] = null; });
      };
      targetMixin(Utt.prototype);
      var Synth = function SpeechSynthesis() { this.onvoiceschanged = null; };
      targetMixin(Synth.prototype);
      var synth = new Synth(), queue = [], cur = null, isPaused = false, voices = [], useq = 0;
      var loadVoices = function () {
        var raw = []; try { raw = JSON.parse(TT.voices() || "[]"); } catch (x) {}
        voices = raw.map(function (v) { return { name: v.name, lang: v.lang, voiceURI: v.name, localService: !!v.local, "default": !!v["default"] }; });
      };
      var ev = function (u, type, extra) {
        var props = { utterance: u, charIndex: 0, charLength: 0, elapsedTime: u._t0 ? (Date.now() - u._t0) / 1000 : 0, name: "" };
        for (var k in (extra || {})) props[k] = extra[k];
        u._emit(type, props);
      };
      var speakCur = function () {
        var u = cur, from = u._at || 0;
        u._nid = "tts" + (++useq); u._offset = from;
        var lang = u.lang || (u.voice && u.voice.lang) || document.documentElement.lang || navigator.language || "en-US";
        TT.speak(u._nid, u.text.slice(from), lang, u.voice ? String(u.voice.name || "") : "", +u.rate || 1, +u.pitch || 1, u.volume == null ? 1 : +u.volume);
      };
      var next = function () {
        if (cur || isPaused) return;
        cur = queue.shift() || null;
        if (cur) { cur._at = 0; cur._started = false; speakCur(); }
      };
      Object.defineProperty(synth, "speaking", { get: function () { return !!cur; } });
      Object.defineProperty(synth, "pending", { get: function () { return queue.length > 0; } });
      Object.defineProperty(synth, "paused", { get: function () { return isPaused; } });
      synth.getVoices = function () { if (!voices.length) loadVoices(); return voices.slice(); };
      synth.speak = function (u) {
        if (!(u instanceof Utt)) throw new TypeError("Failed to execute 'speak': parameter 1 is not of type 'SpeechSynthesisUtterance'.");
        queue.push(u); next();
      };
      synth.cancel = function () {
        var was = cur, waiting = queue;
        queue = []; cur = null; isPaused = false;
        TT.cancel();
        if (was) ev(was, "error", { error: "interrupted" });
        waiting.forEach(function (u) { ev(u, "error", { error: "canceled" }); });
      };
      // Android's engine can't pause, so pausing stops at the last word and resuming speaks from there.
      synth.pause = function () {
        if (isPaused) return;
        isPaused = true;
        if (cur) { cur._nid = null; TT.cancel(); ev(cur, "pause", { charIndex: cur._at || 0 }); }
      };
      synth.resume = function () {
        if (!isPaused) return;
        isPaused = false;
        if (cur) { ev(cur, "resume", { charIndex: cur._at || 0 }); speakCur(); } else next();
      };
      W.__bibleyTTS = {
        voices: function () { loadVoices(); synth._emit("voiceschanged"); },
        on: function (id, type, charIndex, charLength, error) {
          var u = cur;
          if (!u || u._nid !== id) return;
          if (type === "start") {
            if (!u._started) { u._started = true; u._t0 = Date.now(); ev(u, "start"); }
          } else if (type === "boundary") {
            u._at = u._offset + charIndex;
            ev(u, "boundary", { charIndex: u._at, charLength: charLength, name: "word" });
          } else if (type === "end" || type === "error") {
            cur = null;
            if (type === "end") ev(u, "end", { charIndex: u.text.length }); else ev(u, "error", { error: error || "synthesis-failed" });
            next();
          }
        }
      };
      W.SpeechSynthesisUtterance = Utt;
      W.SpeechSynthesis = Synth;
      try { Object.defineProperty(W, "speechSynthesis", { configurable: true, get: function () { return synth; } }); } catch (x) { W.speechSynthesis = synth; }
    }
  } catch (e) {}

  /* ---------- Notification API (WebView has none) ---------- */
  try {
    var NN = W.BibleyNativeNotify;
    if (NN) {
      var live = {}, nseq = 0, permWaiters = [];
      var perm = function () { try { return NN.permission(); } catch (x) { return "denied"; } };
      var BN = function Notification(title, options) {
        if (!(this instanceof BN)) throw new TypeError("Failed to construct 'Notification': Please use the 'new' operator.");
        var o = options || {};
        this.title = String(title == null ? "" : title);
        this.body = String(o.body || ""); this.tag = String(o.tag || ""); this.data = o.data === undefined ? null : o.data;
        this.icon = o.icon || ""; this.badge = o.badge || ""; this.silent = !!o.silent; this.renotify = !!o.renotify;
        this.requireInteraction = !!o.requireInteraction; this.timestamp = o.timestamp || Date.now(); this.actions = [];
        this.onclick = null; this.onclose = null; this.onshow = null; this.onerror = null;
        this._id = "n" + (++nseq) + "-" + Date.now(); this._sw = !!o.__fromRegistration;
        var self = this, shown = false;
        if (perm() === "granted") {
          if (this.tag) Object.keys(live).forEach(function (k) { if (live[k].tag === self.tag) delete live[k]; });
          var payload = { title: this.title, body: this.body, tag: this.tag, silent: this.silent, renotify: this.renotify,
            requireInteraction: this.requireInteraction, timestamp: this.timestamp, data: { ref: this.data && this.data.ref ? String(this.data.ref) : "" } };
          try { shown = NN.show(this._id, JSON.stringify(payload)); } catch (x) {}
          if (shown) live[this._id] = this;
        }
        setTimeout(function () { self._emit(shown ? "show" : "error"); }, 0);
      };
      targetMixin(BN.prototype);
      BN.prototype.close = function () {
        if (!live[this._id]) return;
        delete live[this._id];
        try { NN.close(this.tag || this._id); } catch (x) {}
        this._emit("close");
      };
      Object.defineProperty(BN, "permission", { get: perm });
      BN.maxActions = 0;
      BN.requestPermission = function (cb) {
        return new Promise(function (resolve) {
          var p = perm();
          if (p !== "default") { if (typeof cb === "function") cb(p); resolve(p); return; }
          permWaiters.push(function (state) { if (typeof cb === "function") cb(state); resolve(state); });
          try { NN.requestPermission(); } catch (x) { W.__bibleyNotify.perm("denied"); }
        });
      };
      W.__bibleyNotify = {
        perm: function (state) { var w = permWaiters; permWaiters = []; w.forEach(function (f) { f(state || perm()); }); },
        click: function (id, ref) {
          var n = live[id];
          if (n) { delete live[id]; if (!n._sw) { n._emit("click"); return; } ref = (n.data && n.data.ref) || ref; }
          // What the service worker's notificationclick does in the browser: focus Bibley and open the verse, if any.
          if (ref && navigator.serviceWorker) {
            try { navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: { type: "bibley-open-verse", ref: ref } })); } catch (x) {}
          }
        }
      };
      W.Notification = BN;
      var SWR = W.ServiceWorkerRegistration;
      if (SWR && SWR.prototype) {
        SWR.prototype.showNotification = function (title, options) {
          if (perm() !== "granted") return Promise.reject(new TypeError("No notification permission has been granted for this origin."));
          var o = {}; for (var k in (options || {})) o[k] = options[k];
          o.__fromRegistration = true;
          new BN(title, o);
          return Promise.resolve();
        };
        SWR.prototype.getNotifications = function (filter) {
          var tag = filter && filter.tag;
          return Promise.resolve(Object.keys(live).map(function (k) { return live[k]; }).filter(function (n) { return n._sw && (!tag || n.tag === tag); }));
        };
      }
    }
  } catch (e) {}

  /* ---------- navigator.share with files (WebView has no Web Share) ---------- */
  try {
    var AA = W.AndroidApp;
    if (AA && typeof AA.shareFiles === "function") {
      var asBase64 = function (file) {
        return new Promise(function (resolve, reject) {
          var r = new FileReader();
          r.onload = function () { var s = String(r.result); resolve(s.slice(s.indexOf(",") + 1)); };
          r.onerror = function () { reject(r.error); };
          r.readAsDataURL(file);
        });
      };
      navigator.canShare = function (d) {
        d = d || {};
        var files = d.files ? Array.prototype.slice.call(d.files) : [];
        if (files.some(function (f) { return !(f instanceof Blob); })) return false;
        return !!(files.length || d.text || d.url || d.title);
      };
      navigator.share = function (d) {
        d = d || {};
        var files = d.files ? Array.prototype.slice.call(d.files) : [];
        var text = [d.text, d.url].filter(function (x) { return x; }).map(String).join("\n");
        if (!files.length) { AA.share(String(d.title || ""), String(d.text || ""), String(d.url || "")); return Promise.resolve(); }
        return Promise.all(files.map(asBase64)).then(function (b64s) {
          var list = files.map(function (f, i) { return { name: f.name || ("bibley-" + (i + 1)), type: f.type || "application/octet-stream", b64: b64s[i] }; });
          if (AA.shareFiles(String(d.title || ""), text, JSON.stringify(list)) !== "ok") throw new DOMException("Share failed", "DataError");
        });
      };
    }
  } catch (e) {}

  /* ---------- window.print (WebView ignores it) ---------- */
  try {
    var AP = W.AndroidApp;
    if (AP && typeof AP.print === "function") {
      var fire = function (type) { try { W.dispatchEvent(new Event(type)); } catch (x) {} };
      // The print layout is copied the moment printing starts, then the page is told printing is done so it can
      // tidy up; Android prints the copy (see Printer.kt).
      var snapshot = function () {
        var root = document.documentElement.cloneNode(true);
        var srcC = document.querySelectorAll("canvas"), dstC = root.querySelectorAll("canvas");
        for (var i = 0; i < srcC.length && i < dstC.length; i++) {
          try {
            var img = document.createElement("img");
            img.src = srcC[i].toDataURL("image/png");
            img.className = srcC[i].className; img.style.cssText = srcC[i].style.cssText;
            img.width = srcC[i].width; img.height = srcC[i].height;
            dstC[i].parentNode.replaceChild(img, dstC[i]);
          } catch (x) {}
        }
        var srcF = document.querySelectorAll("textarea, input"), dstF = root.querySelectorAll("textarea, input");
        for (var j = 0; j < srcF.length && j < dstF.length; j++) {
          if (srcF[j].tagName === "TEXTAREA") dstF[j].textContent = srcF[j].value;
          else if (srcF[j].type === "checkbox" || srcF[j].type === "radio") { if (srcF[j].checked) dstF[j].setAttribute("checked", ""); else dstF[j].removeAttribute("checked"); }
          else dstF[j].setAttribute("value", srcF[j].value);
        }
        Array.prototype.forEach.call(root.querySelectorAll("script, noscript, iframe, link[rel=manifest], link[rel=preload], link[rel=modulepreload]"), function (n) { n.parentNode.removeChild(n); });
        return "<!DOCTYPE html>" + root.outerHTML;
      };
      W.__bibleyPrint = {
        snapshot: function () {
          var html = "";
          try { html = snapshot(); } catch (x) {}
          setTimeout(function () { fire("afterprint"); }, 0);
          return html;
        }
      };
      W.print = function () { fire("beforeprint"); AP.print(document.title || "Bibley"); };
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
