/* bibley-welcome.js - Bibley 10.1 (2026-12-06): the welcome screen after an account moves to Bibley's new server
   (window.BibleyWelcome). Full screen in Bibley's colours (deep navy, gold, a soft moving gradient): "hello" writes itself
   in gold, then "Welcome to Bibley", then it fades into the app. About 4.5 seconds; a tap anywhere skips it.
   Music: a short soft pad with a few chimes, made on the spot with the Web Audio API (no audio files, nothing to license).
   Browsers only allow sound after a tap, so the Move my account / Sign In tap "primes" the audio (prime()); when the
   switch happened by itself (another device, no tap) it shows without sound. The speaker button mutes it (remembered on
   this device). Reduced motion (Settings > Appearance > Animations, an Accessibility / Low data mode, or the phone's
   setting): no drawing or movement, a short fade instead.
   Shows once per account on each device. Stored (device-only, not synced): "bibley_welcome_v1" {seen:{userId:time},
   mute, pending} - pending replays it once if the page reloads in the middle (signing in can reload to apply settings).
   Public: window.BibleyWelcome = { show({user, how, force}), prime(), skip(), isShowing(), mute(on) } */
(() => {
  "use strict";
  if (window.BibleyWelcome) return;
  const K = "bibley_welcome_v1", DUR = 4500, DUR_RM = 2600;
  const HELLO = "M14.0 150.0 C18.3 146.3 30.7 138.0 40.0 128.0 C49.3 118.0 61.3 103.3 70.0 90.0 C78.7 76.7 87.0 59.3 92.0 48.0 C97.0 36.7 100.0 28.3 100.0 22.0 C100.0 15.7 95.3 10.7 92.0 10.0 C88.7 9.3 83.3 11.3 80.0 18.0 C76.7 24.7 74.3 36.3 72.0 50.0 C69.7 63.7 67.7 83.3 66.0 100.0 C64.3 116.7 61.3 146.7 62.0 150.0 C62.7 153.3 65.7 128.7 70.0 120.0 C74.3 111.3 82.0 102.0 88.0 98.0 C94.0 94.0 101.7 93.7 106.0 96.0 C110.3 98.3 112.7 104.7 114.0 112.0 C115.3 119.3 112.3 133.3 114.0 140.0 C115.7 146.7 119.7 151.0 124.0 152.0 C128.3 153.0 134.0 150.0 140.0 146.0 C146.0 142.0 152.7 133.7 160.0 128.0 C167.3 122.3 179.0 117.0 184.0 112.0 C189.0 107.0 191.0 101.3 190.0 98.0 C189.0 94.7 183.0 91.0 178.0 92.0 C173.0 93.0 163.7 98.0 160.0 104.0 C156.3 110.0 155.0 120.7 156.0 128.0 C157.0 135.3 160.7 144.3 166.0 148.0 C171.3 151.7 181.3 151.3 188.0 150.0 C194.7 148.7 199.7 146.7 206.0 140.0 C212.3 133.3 219.7 123.0 226.0 110.0 C232.3 97.0 239.7 76.0 244.0 62.0 C248.3 48.0 251.7 34.3 252.0 26.0 C252.3 17.7 249.0 13.0 246.0 12.0 C243.0 11.0 237.3 12.0 234.0 20.0 C230.7 28.0 228.0 45.0 226.0 60.0 C224.0 75.0 222.3 95.7 222.0 110.0 C221.7 124.3 221.3 139.0 224.0 146.0 C226.7 153.0 233.3 152.3 238.0 152.0 C242.7 151.7 246.3 151.0 252.0 144.0 C257.7 137.0 265.7 123.7 272.0 110.0 C278.3 96.3 285.7 76.0 290.0 62.0 C294.3 48.0 297.7 34.3 298.0 26.0 C298.3 17.7 295.0 13.0 292.0 12.0 C289.0 11.0 283.3 12.0 280.0 20.0 C276.7 28.0 274.0 45.0 272.0 60.0 C270.0 75.0 268.3 95.7 268.0 110.0 C267.7 124.3 267.3 139.0 270.0 146.0 C272.7 153.0 279.0 152.3 284.0 152.0 C289.0 151.7 294.3 149.7 300.0 144.0 C305.7 138.3 311.3 125.3 318.0 118.0 C324.7 110.7 333.3 102.3 340.0 100.0 C346.7 97.7 354.0 100.0 358.0 104.0 C362.0 108.0 364.7 117.0 364.0 124.0 C363.3 131.0 359.0 141.7 354.0 146.0 C349.0 150.3 339.3 152.0 334.0 150.0 C328.7 148.0 322.7 141.0 322.0 134.0 C321.3 127.0 326.0 113.7 330.0 108.0 C334.0 102.3 340.7 101.3 346.0 100.0 C351.3 98.7 355.3 100.7 362.0 100.0 C368.7 99.3 378.3 98.0 386.0 96.0 C393.7 94.0 404.3 89.3 408.0 88.0";
  const load = () => { try { const v = JSON.parse(localStorage.getItem(K)); return v && typeof v === "object" ? Object.assign({ seen: {} }, v) : { seen: {} }; } catch { return { seen: {} }; } };
  const save = v => { try { localStorage.setItem(K, JSON.stringify(v)); } catch {} };
  const reduced = () => { const c = document.documentElement.classList; if (c.contains("bs-motion-off") || c.contains("bs-motion-reduced")) return true; try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- sound (Web Audio, synthesized) ---------- */
  let ac = null, idleT = 0, voice = null;
  const test = { primed: false, played: false, stopped: false };
  function prime() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!ac) ac = new AC();
      if (ac.state === "suspended") ac.resume().catch(() => {});
      test.primed = true;
      clearTimeout(idleT); idleT = setTimeout(() => { if (ac && !voice) ac.suspend().catch(() => {}); }, 180e3);   // not needed after all: let the phone rest
    } catch {}
  }
  function music() {
    if (!ac || ac.state !== "running") return null;
    const g = graph(ac, ac.currentTime + 0.05), out = g.out, nodes = g.nodes;
    test.played = true;
    return { stop(fast) { try { const n = ac.currentTime; out.gain.cancelScheduledValues(n); out.gain.setValueAtTime(out.gain.value, n); out.gain.linearRampToValueAtTime(0.0001, n + (fast ? 0.25 : 0.6)); nodes.forEach(o => { try { o.stop(n + 0.7); } catch {} }); test.stopped = true; } catch {} } };
  }
  function graph(ac, t0) {   // ac: an AudioContext (or an OfflineAudioContext, to render it to a file)
    const end = t0 + 4.6;
    const out = ac.createGain(); out.gain.setValueAtTime(0, t0); out.gain.linearRampToValueAtTime(0.55, t0 + 0.7); out.gain.setValueAtTime(0.55, t0 + 3.2); out.gain.linearRampToValueAtTime(0.0001, end);
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400; lp.Q.value = 0.4;
    const dl = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain(); dl.delayTime.value = 0.27; fb.gain.value = 0.32; wet.gain.value = 0.35;
    lp.connect(out); lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(out); out.connect(ac.destination);
    const nodes = [];
    // soft pad: D major add9 (D3 A3 E4 F#4), two gently detuned voices per note
    [146.83, 220, 329.63, 369.99].forEach((f, i) => [["sine", 0], ["triangle", -7]].forEach(([type, cents]) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; o.detune.value = cents + (i % 2 ? 3 : -3);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(type === "sine" ? 0.07 : 0.025, t0 + 1.3); g.gain.setValueAtTime(type === "sine" ? 0.07 : 0.025, t0 + 3.0); g.gain.linearRampToValueAtTime(0.0001, end);
      o.connect(g); g.connect(lp); o.start(t0); o.stop(end + 0.1); nodes.push(o);
    }));
    // chimes (a bell: the note plus a quiet 2.76x partial), timed with "hello" and "Welcome to Bibley"
    [[0.35, 880, 0.11], [1.15, 1174.66, 0.09], [2.1, 739.99, 0.1], [2.85, 1108.73, 0.06]].forEach(([at, f, v]) => [[1, v], [2.76, v * 0.18]].forEach(([m, vol]) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = t0 + at; o.type = "sine"; o.frequency.value = f * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + (m > 1 ? 0.7 : 1.9));
      o.connect(g); g.connect(lp); o.start(t); o.stop(t + 2); nodes.push(o);
    }));
    return { out, nodes };
  }

  /* ---------- the screen ---------- */
  let el = null, timers = [], doneCb = null, current = null;
  const isShowing = () => !!(el && el.isConnected);
  function finish(fast) {
    if (!el) return;
    timers.forEach(clearTimeout); timers = [];
    const node = el; el = null;
    if (voice) { voice.stop(fast); voice = null; }
    node.classList.add("out"); if (fast) node.classList.add("fast");
    setTimeout(() => { node.remove(); document.documentElement.classList.remove("bwl-on"); }, fast ? 360 : 820);
    const st = load(); if (current) st.seen[current] = Date.now(); delete st.pending; save(st); current = null;
    if (doneCb) { try { doneCb(); } catch {} doneCb = null; }
  }
  function show(opts) {
    opts = opts || {};
    const u = opts.user || (window.BibleySync && window.BibleySync.account && window.BibleySync.account());
    if (!u || !u.id) return false;
    const st = load();
    if (!opts.force && st.seen[u.id]) return false;
    if (isShowing()) return true;
    st.pending = u.id; save(st); current = u.id; doneCb = opts.onDone || null;
    const rm = reduced(), muted = !!st.mute;
    el = document.createElement("div"); el.className = "bwl" + (rm ? " rm" : ""); el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Welcome to Bibley");
    el.innerHTML = '<div class="bwl-bg" aria-hidden="true"><i class="bwl-g1"></i><i class="bwl-g2"></i><i class="bwl-g3"></i></div>' +
      '<div class="bwl-c"><svg class="bwl-hello" viewBox="0 0 420 170" role="img" aria-label="Hello"><defs><linearGradient id="bwlGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3e6bf"/><stop offset=".55" stop-color="#d9bb7a"/><stop offset="1" stop-color="#b8924f"/></linearGradient></defs>' +
      '<path class="bwl-pen" pathLength="1" d="' + HELLO + '"/></svg>' +
      '<h1 class="bwl-t">Welcome to Bibley</h1><p class="bwl-s">' + (opts.how === "auto" ? "This device switched to Bibley's new server by itself" : "Your account is on Bibley's new server") + (u.username ? " \u00b7 @" + esc(u.username) : "") + "</p></div>" +
      '<button type="button" class="bwl-mute" aria-label="' + (muted ? "Turn sound on" : "Mute") + '" aria-pressed="' + muted + '">' + spk(muted) + "</button>" +
      '<div class="bwl-skip" aria-hidden="true">Tap to skip</div>';
    document.body.appendChild(el); document.documentElement.classList.add("bwl-on");
    el.addEventListener("click", e => { if (e.target.closest(".bwl-mute")) return; finish(true); });
    el.querySelector(".bwl-mute").addEventListener("click", e => {
      e.stopPropagation(); const s2 = load(); s2.mute = !s2.mute; save(s2); const b = e.currentTarget; b.innerHTML = spk(s2.mute); b.setAttribute("aria-pressed", s2.mute); b.setAttribute("aria-label", s2.mute ? "Turn sound on" : "Mute");
      if (s2.mute && voice) { voice.stop(true); voice = null; }
    });
    if (!muted && opts.how !== "auto") voice = music();
    timers.push(setTimeout(() => finish(false), rm ? DUR_RM : DUR));
    return true;
  }
  function spk(m) { return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>' + (m ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>') + "</svg>"; }

  // the Move my account and Sign In taps unlock sound for the welcome that may follow
  document.addEventListener("pointerdown", e => { const t = e.target && e.target.closest && e.target.closest(".bmv-go, .bs-acct-go"); if (t) prime(); }, true);
  // a reload in the middle (signing in can reload once to apply settings): show it again, quietly
  function boot() { const st = load(); if (!st.pending) return; const B = window.BibleySync, a = B && B.account && B.account(); if (a && a.id === st.pending && !st.seen[a.id] && B.server && B.server() === "new") show({ user: a, how: "auto" }); else { delete st.pending; save(st); } }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(boot, 1500)); else setTimeout(boot, 1500);

  window.BibleyWelcome = { show, prime, skip: () => finish(true), isShowing, mute: on => { const s = load(); s.mute = !!on; save(s); }, _test: Object.assign(test, { graph }) };
})();
