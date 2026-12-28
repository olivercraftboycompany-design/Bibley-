(() => {
  "use strict";
  if (window.BibleyMedia) return;
  const MS = "mediaSession" in navigator ? navigator.mediaSession : null;
  const C = window.BibleyCore;
  const ART = [
    { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" }
  ];
  const CPS = 14.5;

  let el = null, url = "", stopT = 0, owner = "";
  function silentWav() {
    const sr = 8000, n = sr * 4, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
    let seed = 7; for (let i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; v.setInt16(44 + i * 2, (seed % 3) - 1, true); }
    return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  }
  function keepAlive(on) {
    clearTimeout(stopT);
    if (on) {
      if (!el) { el = document.createElement("audio"); el.loop = true; el.preload = "auto"; el.setAttribute("aria-hidden", "true"); el.className = "bm-keep"; el.volume = 1; }
      if (!url) url = silentWav();
      if (el.src !== url) el.src = url;
      if (el.paused) { const p = el.play(); if (p && p.catch) p.catch(() => {}); }
    } else if (el && !el.paused) {
      stopT = setTimeout(() => { try { el.pause(); } catch (e) {} }, 1500);
    }
  }

  const ACTIONS = ["play", "pause", "stop", "previoustrack", "nexttrack", "seekbackward", "seekforward", "seekto"];
  function handlers(map) {
    if (!MS) return;
    ACTIONS.forEach(a => { try { MS.setActionHandler(a, map[a] || null); } catch (e) {} });
  }
  function meta(m) {
    if (!MS) return;
    try { MS.metadata = m ? new window.MediaMetadata({ title: m.title, artist: m.artist || "", album: m.album || "Bibley", artwork: ART }) : null; } catch (e) {}
  }
  function playState(s) { if (MS) { try { MS.playbackState = s; } catch (e) {} } }
  function position(dur, pos) {
    if (!MS || !MS.setPositionState) return;
    try { if (dur > 0) MS.setPositionState({ duration: dur, playbackRate: 1, position: Math.max(0, Math.min(dur, pos)) }); else MS.setPositionState(); } catch (e) {}
  }
  function clear() { meta(null); playState("none"); position(0); handlers({}); owner = ""; }

  let tts = null;
  const T = () => C && C.tts;
  const rate = () => { try { return (window.BibleySettings && window.BibleySettings.ttsRate && window.BibleySettings.ttsRate()) || 0.95; } catch (e) { return 0.95; } };
  function timeline(d) {
    const sp = CPS * rate() / 0.95, lens = d.verses || [];
    let pos = 0; for (let i = 0; i < Math.min(d.idx, lens.length); i++) pos += lens[i];
    const tot = lens.reduce((a, b) => a + b, 0);
    return { dur: Math.max(1, tot / sp), pos: pos / sp, at: s => { let acc = 0; for (let i = 0; i < lens.length; i++) { acc += lens[i]; if (acc / sp > s) return i; } return Math.max(0, lens.length - 1); } };
  }
  const voiceLabel = () => { try { const BV = window.BibleyVoice; if (BV && BV.isReading && BV.isReading()) { const id = BV.prefs().voice, v = (BV.VOICES || []).filter(x => x[0] === id)[0]; return "Bibley Voice \u00b7 " + (v ? v[1] : "Heart"); } } catch (e) {} return "Read aloud"; };
  const vname = v => { try { return C.versionName(v); } catch (e) { return String(v || "").toUpperCase(); } };
  function ttsHandlers() {
    const t = T(); if (!t) return;
    handlers({
      play: () => { if (!t.resume()) t.speak((tts && tts.pane) || "a", 0); },
      pause: () => t.pause(),
      stop: () => t.stop(),
      previoustrack: () => t.chapter(-1),
      nexttrack: () => t.chapter(1),
      seekbackward: () => t.seek(((tts && tts.idx) || 0) - 1),
      seekforward: () => t.seek(((tts && tts.idx) || 0) + 1),
      seekto: e => { if (!tts || !e || e.seekTime == null) return; if (tts.rec && tts.rpos && tts.rpos.dur > 0) { const lens = tts.verses || [], tot = lens.reduce((a, b) => a + b + 10, 0) || 1, f = e.seekTime / tts.rpos.dur; let acc = 0, i = 0; for (; i < lens.length; i++) { acc += lens[i] + 10; if (acc / tot > f) break; } t.seek(Math.min(i, lens.length - 1)); } else t.seek(timeline(tts).at(e.seekTime)); }
    });
  }
  document.addEventListener("bibley:tts", e => {
    const d = e.detail || {}; tts = d;
    if (d.state === "stopped") { keepAlive(false); if (owner === "tts") setTimeout(() => { if (owner === "tts" && !(T() && (T().state().playing || T().state().paused))) clear(); }, 1600); return; }
    if (window.BibleyHymns && window.BibleyHymns.isPlaying()) window.BibleyHymns.stop(true);
    if (owner !== "tts") { owner = "tts"; ttsHandlers(); }
    // 2026-12-28 (v159) a recording is a real <audio>, so it drives the lock screen itself (no silent keep-alive beside it) and
    // reports its real length and position; Bibley Voice / the device voice keep the silent loop so Android shows the controls
    const who = d.rec ? "Read by " + (d.reader || "a narrator") : voiceLabel();
    meta({ title: d.book + " " + d.chapter, artist: who + " \u00b7 " + vname(d.version), album: "Bibley Audio Bible" });
    if (d.rec && d.rpos && d.rpos.dur > 0) position(d.rpos.dur, d.rpos.pos); else { const tl = timeline(d); position(tl.dur, tl.pos); }
    if (d.state === "playing") { playState("playing"); keepAlive(!d.rec); }
    else { playState("paused"); keepAlive(false); }
  });

  function hymnHandlers() {
    const H = window.BibleyHymns; if (!H) return;
    handlers({ play: () => H.play(), pause: () => H.stop(true), stop: () => H.stop(true), previoustrack: () => H.prev(), nexttrack: () => H.next() });
  }
  document.addEventListener("bibley:hymn", e => {
    const d = e.detail || {};
    if (!d.playing) {
      if (owner !== "hymn") return;
      playState("paused"); keepAlive(false);
      if (!d.open) { keepAlive(false); clear(); }
      return;
    }
    const t = T(); if (t && t.state().playing) t.stop();
    if (owner !== "hymn") { owner = "hymn"; hymnHandlers(); }
    meta({ title: d.title, artist: d.sub, album: "Bibley \u00b7 Recap music" });
    position(0); playState("playing"); keepAlive(true);
  });

  window.BibleyMedia = { supported: !!MS, owner: () => owner, _test: { silentWav, timeline, el: () => el, ms: MS } };
})();
