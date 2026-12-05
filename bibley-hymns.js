/* bibley-hymns.js - Bibley 10.0 (2026-12-05): music to play on Recap (window.BibleyHymns).
   Calm instrumental hymns, played by Bibley itself with the Web Audio API (a soft organ-like tone with a little room
   reverb), so there are no audio files to download and it works offline.
   Tracks (each tune is public domain; the arrangement and sound are Bibley's own, released CC0):
     - Old Hundredth (Genevan Psalter, Louis Bourgeois, 1551) - "Praise God, from whom all blessings flow"
     - New Britain (American folk tune, 1829) - "Amazing Grace"
     - Hymn to Joy (Ludwig van Beethoven, 1824) - "Joyful, Joyful, We Adore Thee"
   Play / pause and next on the Recap sheet (and on the lock screen, 10.0: bibley-media.js); the music stops when Recap closes. Nothing is stored. ASCII only. */
(() => {
  "use strict";
  const T = window.BibleyTen;
  if (!T) return;
  const esc = T.esc;
  const AC = window.AudioContext || window.webkitAudioContext;
  // notes: "G4:1" = G in octave 4 for 1 beat; "-:1" = rest
  const TRACKS = [
    { id: "oldhundredth", title: "Old Hundredth", sub: "Praise God, from whom all blessings flow", composer: "Louis Bourgeois, 1551", license: "Tune public domain; arrangement CC0", bpm: 66, key: 0,
      seq: "G4:2 G4:1 F#4:1 E4:1 D4:1 G4:1 A4:1 B4:2 -:1 B4:1 B4:1 B4:1 A4:1 G4:1 C5:1 B4:1 A4:2 -:1 G4:1 A4:1 B4:1 A4:1 G4:1 E4:1 F#4:1 G4:2 -:1 D5:1 B4:1 G4:1 A4:1 C5:1 B4:1 A4:1 G4:3 -:2",
      bass: "G2:4 D3:4 G2:4 D3:4 C3:4 G2:4 E3:4 D3:4 G2:4 C3:4 D3:4 G2:5" },
    { id: "newbritain", title: "New Britain", sub: "Amazing Grace", composer: "American folk tune, 1829", license: "Tune public domain; arrangement CC0", bpm: 76, key: 0,
      seq: "D4:1 G4:2 B4:0.5 G4:0.5 B4:2 A4:1 G4:2 E4:1 D4:2 D4:1 G4:2 B4:0.5 G4:0.5 B4:2 A4:1 D5:3 -:2 B4:1 D5:1.5 B4:0.5 G4:0.5 B4:0.5 B4:2 A4:1 G4:2 E4:1 D4:2 D4:1 G4:2 B4:0.5 G4:0.5 B4:2 A4:1 G4:3 -:3",
      bass: "G2:3 G2:3 C3:3 G2:3 G2:3 G2:3 D3:3 D3:3 G2:3 G2:3 C3:3 G2:3 G2:3 D3:3 G2:6" },
    { id: "hymntojoy", title: "Hymn to Joy", sub: "Joyful, Joyful, We Adore Thee", composer: "Ludwig van Beethoven, 1824", license: "Tune public domain; arrangement CC0", bpm: 84, key: 0,
      seq: "E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 E4:1.5 D4:0.5 D4:2 E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 D4:1.5 C4:0.5 C4:2 D4:1 D4:1 E4:1 C4:1 D4:1 E4:0.5 F4:0.5 E4:1 C4:1 D4:1 E4:0.5 F4:0.5 E4:1 D4:1 C4:1 D4:1 G3:2 E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 D4:1.5 C4:0.5 C4:2 -:2",
      bass: "C3:4 G2:4 C3:4 G2:4 C3:4 G2:4 C3:4 G2:2 C3:2 G2:4 G2:4 G2:4 G2:4 C3:4 G2:4 C3:4 G2:2 C3:4" }
  ];
  const NOTE = { C: -9, "C#": -8, D: -7, "D#": -6, E: -5, F: -4, "F#": -3, G: -2, "G#": -1, A: 0, "A#": 1, B: 2 };
  const freq = n => { const m = n.match(/^([A-G]#?)(\d)$/); if (!m) return 0; return 440 * Math.pow(2, (NOTE[m[1]] + (+m[2] - 4) * 12) / 12); };
  const parse = s => s.trim().split(/\s+/).map(t => { const [n, b] = t.split(":"); return { f: n === "-" ? 0 : freq(n), b: +b || 1 }; });

  let ac = null, master = null, verb = null, playing = false, idx = 0, timers = [], ui = new Set(), endAt = 0;
  function ctx() {
    if (ac) { if (ac.state === "suspended") ac.resume(); return ac; }
    if (!AC) return null;
    ac = new AC(); master = ac.createGain(); master.gain.value = 0.0001;
    // a small room: decaying noise as the impulse response
    verb = ac.createConvolver(); const len = ac.sampleRate * 2.2, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    verb.buffer = ir; const wet = ac.createGain(); wet.gain.value = 0.35; const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400;
    master.connect(lp); lp.connect(ac.destination); lp.connect(verb); verb.connect(wet); wet.connect(ac.destination);
    return ac;
  }
  function voice(f, t0, dur, vol, soft) {
    if (!f) return;
    const g = ac.createGain(), o1 = ac.createOscillator(), o2 = ac.createOscillator(), o3 = ac.createOscillator();
    o1.type = "sine"; o2.type = "triangle"; o3.type = "sine"; o1.frequency.value = f; o2.frequency.value = f * 1.002; o3.frequency.value = f * 2;
    const g3 = ac.createGain(); g3.gain.value = soft ? 0.05 : 0.18;
    o1.connect(g); o2.connect(g); o3.connect(g3); g3.connect(g); g.connect(master);
    const a = 0.06, r = Math.min(0.5, dur * 0.4);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + a); g.gain.setValueAtTime(vol, t0 + Math.max(a, dur - r)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.25);
    [o1, o2, o3].forEach(o => { o.start(t0); o.stop(t0 + dur + 0.35); });
  }
  function schedule(tr) {
    const beat = 60 / tr.bpm, start = ac.currentTime + 0.15;
    let t = start; parse(tr.seq).forEach(n => { voice(n.f, t, n.b * beat * 0.98, 0.16); t += n.b * beat; });
    let tb = start; parse(tr.bass).forEach(n => { voice(n.f, tb, n.b * beat, 0.07, true); voice(n.f * 1.5, tb, n.b * beat, 0.035, true); tb += n.b * beat; });
    endAt = t;
    return (t - start + 1.2) * 1000;
  }
  function play() {
    if (!ctx()) { T.toast("Music isn't supported in this browser"); return; }
    playing = true; master.gain.cancelScheduledValues(ac.currentTime); master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), ac.currentTime); master.gain.exponentialRampToValueAtTime(0.9, ac.currentTime + 0.6);
    const run = () => { if (!playing) return; const ms = schedule(TRACKS[idx]); paint(); timers.push(setTimeout(() => { if (!playing) return; idx = (idx + 1) % TRACKS.length; run(); }, ms)); };
    run();
  }
  function stop(fade) {
    playing = false; timers.forEach(clearTimeout); timers = [];
    if (ac) { const t = ac.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t); master.gain.exponentialRampToValueAtTime(0.0001, t + (fade ? 0.8 : 0.15));
      setTimeout(() => { if (!playing && ac) { ac.close().catch(() => {}); ac = null; } }, fade ? 1000 : 300); }
    paint();
  }
  function next() { const was = playing; stop(false); idx = (idx + 1) % TRACKS.length; if (was) setTimeout(play, 320); else paint(); }
  function prev() { const was = playing; stop(false); idx = (idx + TRACKS.length - 1) % TRACKS.length; if (was) setTimeout(play, 320); else paint(); }
  // 10.0: lock-screen controls (bibley-media.js) follow the music
  let lastSig = "";
  function emit() {
    const tr = TRACKS[idx], open = [...ui].some(el => el.isConnected && el.closest(".fx-sheet.open")), sig = playing + "|" + idx + "|" + open;
    if (sig === lastSig) return; lastSig = sig;
    try { document.dispatchEvent(new CustomEvent("bibley:hymn", { detail: { playing, open, title: tr.title, sub: tr.sub + " \u00b7 " + tr.composer, idx } })); } catch (e) {}
  }
  function paint() {
    emit();
    ui.forEach(el => { if (!el.isConnected) { ui.delete(el); return; } const tr = TRACKS[idx];
      el.querySelector(".bt-mu-t b").textContent = tr.title; el.querySelector(".bt-mu-t small").textContent = tr.sub;
      const p = el.querySelector('[data-a="pp"]'); p.innerHTML = playing ? T.IC.pause : T.IC.play; p.setAttribute("aria-label", playing ? "Pause music" : "Play music"); el.classList.toggle("on", playing); });
  }
  function mount(el) {
    if (!el) return;
    el.className = "rc-music bt-music";
    el.innerHTML = '<span class="bt-mu-ic">' + T.IC.music + '</span><div class="bt-mu-t"><b></b><small></small></div><button type="button" class="bt-hb" data-a="pp" aria-label="Play music"></button><button type="button" class="bt-hb" data-a="nx" aria-label="Next hymn">' + T.IC.next + "</button>";
    el.querySelector('[data-a="pp"]').onclick = () => { if (playing) stop(true); else play(); };
    el.querySelector('[data-a="nx"]').onclick = next;
    ui.add(el); paint();
  }
  // stop when the Recap sheet closes (or its music bar leaves the page)
  setInterval(() => { if (!playing) return; const live = [...ui].some(el => el.isConnected && el.closest(".fx-sheet.open")); if (!live) stop(true); }, 800);
  // 10.0: the music keeps playing with the screen locked where the browser has lock-screen controls (Media Session);
  // elsewhere it stops when Bibley goes to the background, as before
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && playing && !("mediaSession" in navigator)) stop(false); });

  window.BibleyHymns = { TRACKS: TRACKS.map(t => ({ id: t.id, title: t.title, sub: t.sub, composer: t.composer, license: t.license })), mount, play, stop, next, prev, isPlaying: () => playing, _test: { parse, freq } };
})();
