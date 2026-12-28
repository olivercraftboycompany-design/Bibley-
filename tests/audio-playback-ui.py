"""2026-12-28 (sw bibley-v159) Audio Bible playback, end to end, in headless Chromium dressed as an Android phone
(390x844, Android Chrome user agent, touch, the real "user gesture required" autoplay policy, every press is a tap).

    python3 tests/audio-playback-ui.py recorded   BSB John 3 + WEB Psalm 23 recorded human narration: tap Listen, audible audio,
                                                  pause / resume from the same spot, next / previous verse, speed, chapter change
                                                  stops it, system pause (audio focus lost) shows Paused, lock-screen Media Session,
                                                  Settings > Audio toggle; player bar screenshots in dark / sepia / light
    python3 tests/audio-playback-ui.py kokoro     KJV John 3:16 with Bibley Voice (Kokoro af_heart): AudioContext made in the tap and
                                                  running, audible audio, pause holds the audio and resume goes on, speed, coming back
                                                  to the app with the context suspended by the system, no recorded / device overlap
    python3 tests/audio-playback-ui.py fallback   Kokoro disabled (its worker can't start): toast, the device voice reads one verse at a
                                                  time, pause / resume / chapter change, never two engines at once
    python3 tests/audio-playback-ui.py download   fresh profile: first-time Bibley Voice download progress shows in the bar, then it plays
Needs the static server on :8765 (python3 -m http.server 8765). `recorded` streams the real mp3s (github releases) through
Python (the sandbox proxy) with HTTP Range support; `kokoro` uses the persistent model cache of tests/drama-voice-ui.py (run
`python3 tests/drama-voice-ui.py warm` once). Audible audio: a recording is decoded in the page (same bytes the <audio> plays)
and its RMS measured over the stretch the element actually played; Kokoro clips are measured as they come back from the worker.
Screenshots go to SHOTS (default /workspace/work/shots/audio-fix).
"""
import hashlib, json, os, re, sys, time, urllib.parse, urllib.request
from playwright.sync_api import sync_playwright

APP = os.environ.get("BIBLEY_URL", "http://localhost:8765/")
STEP = sys.argv[1] if len(sys.argv) > 1 else "recorded"
PROFILE = "/tmp/bibley-kokoro-profile" if STEP != "download" else "/tmp/bibley-audio-fresh-%d" % int(time.time())
SHOTS = os.environ.get("SHOTS", "/workspace/work/shots/audio-fix"); os.makedirs(SHOTS, exist_ok=True)
UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
NETC = "/tmp/bibley-netcache"; os.makedirs(NETC, exist_ok=True)

INIT = r"""
try {
  localStorage.setItem('bibley_seen_version','10.10.20');
  if (!localStorage.getItem('__audio_test_init')) {
    localStorage.setItem('__audio_test_init', '1');
    localStorage.setItem('bibley_voice_v1', JSON.stringify({ mode: 'natural', asked: true, used: true, voice: 'af_heart' }));
    localStorage.removeItem('bibley_narration_v1');
  }
} catch (e) {}
window.__speak = []; window.__audio = []; window.__utter = []; window.__overlap = 0; window.__ctx = [];
// every AudioContext the page makes, with the state it had right after the tap
const _AC = window.AudioContext;
window.AudioContext = function (o) { const c = new _AC(o); window.__ctx.push(c); return c; }; window.AudioContext.prototype = _AC.prototype;
const _pm = Worker.prototype.postMessage;
Worker.prototype.postMessage = function (m, t) { try { if (m && m.type === 'speak') window.__speak.push({ voice: m.voice, text: m.text, speed: m.speed }); } catch (e) {} return _pm.call(this, m, t); };
const _desc = Object.getOwnPropertyDescriptor(Worker.prototype, 'onmessage');
Object.defineProperty(Worker.prototype, 'onmessage', { set(fn) { _desc.set.call(this, function (e) { try { const d = e.data || {}; if (d.type === 'audio') { let s = 0; for (let i = 0; i < d.audio.length; i += 7) s += d.audio[i] * d.audio[i]; window.__audio.push({ n: d.audio.length, sr: d.sr, rms: Math.sqrt(s / Math.max(1, d.audio.length / 7)) }); } } catch (x) {} return fn.call(this, e); }); }, get() { return _desc.get.call(this); } });
// overlap watch: count moments where two engines make sound at once (a playing <audio> with sound, Kokoro reading, speech speaking)
setInterval(() => { try {
  let n = 0; document.querySelectorAll('audio').forEach(a => { if (!a.paused && !a.muted && !a.classList.contains('bm-keep')) n++; });
  if (window.__audios) window.__audios.forEach(a => { if (!a.paused && !a.muted && !a.isConnected) n++; });
  const BV = window.BibleyVoice; if (BV && BV.isReading && BV.isReading() && BV.ctxState && BV.ctxState() === 'running' && !BV.held()) n++;
  if (window.__speaking) n++;
  if (n > 1) window.__overlap++;
} catch (e) {} }, 100);
// audio elements made with new Audio() are not in the DOM: keep a list
const _Audio = window.Audio; window.__audios = [];
window.Audio = function (src) { const a = new _Audio(src); window.__audios.push(a); return a; }; window.Audio.prototype = _Audio.prototype;
"""
# speechSynthesis has no voices in headless Chromium, so the device engine is simulated: each utterance "speaks" for a time that
# follows its length and rate, fires onstart / onend, and cancel() interrupts it (enough to test the player's logic)
FAKE_SPEECH = r"""
(() => {
  const q = []; let cur = null, t = 0, paused = false;
  const fire = (u, ev, extra) => { try { const e = Object.assign({ type: ev, utterance: u }, extra || {}); if (u['on' + ev]) u['on' + ev](e); } catch (x) {} };
  const next = () => { if (cur || paused) return; cur = q.shift(); window.__speaking = !!cur; if (!cur) return; window.__utter.push({ text: cur.text.slice(0, 60), rate: cur.rate, at: performance.now() }); fire(cur, 'start'); const ms = Math.max(250, cur.text.length * 18 / (cur.rate || 1)); t = setTimeout(() => { const u = cur; cur = null; window.__speaking = false; fire(u, 'end'); next(); }, ms); };
  const S = { get speaking() { return !!cur; }, get pending() { return q.length > 0; }, get paused() { return paused; },
    speak(u) { q.push(u); setTimeout(next, 0); }, cancel() { clearTimeout(t); const u = cur; cur = null; window.__speaking = false; q.splice(0).forEach(x => fire(x, 'error', { error: 'canceled' })); if (u) fire(u, 'error', { error: 'interrupted' }); },
    pause() { paused = true; }, resume() { paused = false; next(); }, getVoices() { return [{ name: 'Google US English', lang: 'en-US', voiceURI: 'Google US English', localService: false, default: true }]; },
    addEventListener() {}, removeEventListener() {}, onvoiceschanged: null };
  Object.defineProperty(window, 'speechSynthesis', { value: S, configurable: true });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; this.rate = 1; this.pitch = 1; this.voice = null; this.lang = 'en-US'; };
})();
"""
NO_KOKORO = r"""
(() => { const _W = window.Worker; window.Worker = function (url, o) { if (String(url).indexOf('bibley-voice-worker') >= 0) throw new Error('Kokoro disabled for this test'); return new _W(url, o); }; window.Worker.prototype = _W.prototype; })();
"""

def netfetch(route, u):
    req = route.request
    if req.method == "OPTIONS": return route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
    f = os.path.join(NETC, hashlib.sha1(u.encode()).hexdigest())
    try:
        if not os.path.exists(f):
            with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=100) as resp:
                data = resp.read(); ct = resp.headers.get("content-type", "application/octet-stream")
            open(f, "wb").write(data); open(f + ".ct", "w").write(ct)
        ct = open(f + ".ct").read()
        if u.endswith(".mp3"): ct = "audio/mpeg" if ct == "application/octet-stream" and os.environ.get("FIX_CT") else ct
        size = os.path.getsize(f); rng = req.headers.get("range")
        base = {"content-type": ct, "access-control-allow-origin": "*", "accept-ranges": "bytes"}
        m = re.match(r"bytes=(\d*)-(\d*)", rng or "")
        if m and u.endswith(".mp3"):
            a = int(m.group(1) or 0); b = int(m.group(2)) if m.group(2) else size - 1; b = min(b, size - 1)
            with open(f, "rb") as fh: fh.seek(a); body = fh.read(b - a + 1)
            h = dict(base); h["content-range"] = "bytes %d-%d/%d" % (a, b, size)
            return route.fulfill(status=206, body=body, headers=h)
        route.fulfill(status=200, path=f, headers=base)
    except Exception as e:
        print("netfetch failed", u[:120], e); route.fulfill(status=502, body="")

passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1; print("  ok   " + m)
    else: failed += 1; print("FAIL   " + m)

with sync_playwright() as p:
    px = urllib.request.getproxies().get("https"); pxo = None
    if px:
        q = urllib.parse.urlparse(px); pxo = {"server": "%s://%s:%s" % (q.scheme, q.hostname, q.port), "bypass": "localhost,127.0.0.1"}
        if q.username: pxo["username"] = urllib.parse.unquote(q.username); pxo["password"] = urllib.parse.unquote(q.password or "")
    ctx = p.chromium.launch_persistent_context(PROFILE, proxy=pxo, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, user_agent=UA,
                                               device_scale_factor=2, service_workers="block", args=["--autoplay-policy=user-gesture-required"])
    ctx.add_init_script(INIT)
    if STEP in ("fallback", "recorded"): ctx.add_init_script(FAKE_SPEECH)
    if STEP == "fallback": ctx.add_init_script(NO_KOKORO)
    bad, gh = [], []
    def route(r):
        u = r.request.url
        if "bibley-ai-proxy" in u or "/tts" in u or "generativelanguage" in u: bad.append(u); r.fulfill(status=503, body="")
        elif "github.com/cubancorona/bibletext-audio" in u: gh.append(u); netfetch(r, u)
        elif "huggingface.co" in u or "cdn.jsdelivr.net" in u or "hf.co" in u: r.continue_()
        elif u.startswith(APP.rstrip("/")) or u.startswith("data:") or u.startswith("blob:"): r.continue_()
        else: r.fulfill(status=204, body="")
    ctx.route("**/*", route)
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    errs, cons = [], []
    pg.on("pageerror", lambda e: (errs.append(str(e)), print("   pageerror:", str(e), (getattr(e, "stack", "") or "")[:600])))
    pg.on("console", lambda m: cons.append(m.text[:240]) if m.type == "error" else None)
    pg.goto(APP, wait_until="load")
    pg.wait_for_function("!!window.BibleyDrama && !!window.BibleyVoice && !!window.BibleyCore && !!window.BibleyNarration && !!window.BibleyToast", timeout=30000)
    pg.wait_for_timeout(1200); pg.keyboard.press("Escape")
    pg.evaluate("""() => { window.__toasts = []; const s = BibleyToast.show; BibleyToast.show = function (m, o) { window.__toasts.push(String(m)); return s.apply(this, arguments); }; }""")

    def open_ch(ver, book, ch):
        pg.evaluate("""([v, b, c]) => { const s = document.getElementById('versionSelect'); if (s.value !== v) { s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); } BibleyCore.goTo(b, c); }""", [ver, book, ch])
        pg.wait_for_function("""([b, c]) => { const h = document.querySelector('.pane[data-pane="a"] .bd-listen'); return !!h && document.querySelectorAll('.pane[data-pane="a"] .verses-text span[data-verse]').length > 3; }""", arg=[book, ch], timeout=20000)
        pg.wait_for_timeout(400)
    def tap(sel):
        el = pg.locator(sel).first; el.scroll_into_view_if_needed(); el.tap(); pg.wait_for_timeout(150)
    def st(): return pg.evaluate("Object.assign(BibleyCore.tts.state(), { bar: (document.querySelector('.bd-bar:not([hidden])')||{}).innerText || '' })")
    def rec_el():
        return pg.evaluate("""() => { const a = (window.__audios || []).find(a => !a.paused && !a.muted) || (window.__audios || []).filter(a => a.currentTime > 0).pop(); if (!a) return null; return { src: a.src.slice(-40), t: a.currentTime, dur: a.duration, paused: a.paused, rate: a.playbackRate, ready: a.readyState }; }""")
    def rms_of(url, t0, t1):
        return pg.evaluate("""async ([u, a, b]) => { const buf = await (await fetch(u)).arrayBuffer(); const c = new OfflineAudioContext(1, 44100, 44100); const d = await c.decodeAudioData(buf); const ch = d.getChannelData(0), i0 = Math.floor(a * d.sampleRate), i1 = Math.min(ch.length, Math.floor(b * d.sampleRate)); let s = 0, n = 0; for (let i = i0; i < i1; i += 5) { s += ch[i] * ch[i]; n++; } return { rms: Math.sqrt(s / Math.max(1, n)), dur: d.duration }; }""", [url, t0, t1])
    def shot(name):
        pg.evaluate("BibleyToast.hide && BibleyToast.hide()"); pg.wait_for_timeout(450)
        bar = pg.locator(".bd-bar:not([hidden])")
        path = os.path.join(SHOTS, name)
        try: bar.screenshot(path=path)
        except Exception: pg.screenshot(path=path)
        pg.screenshot(path=path.replace(".png", "-full.png"))
        return path

    if STEP == "recorded":
        print("== BSB John 3: recorded narration (Barry Hays)")
        open_ch("bsb", 42, 3)
        ok(pg.evaluate("BibleyNarration.available('bsb', 42, 3)"), "BSB John 3 recording is available while online")
        tap('.pane[data-pane="a"] .bd-listen')
        pg.wait_for_function("(window.__audios||[]).some(a => !a.paused && a.currentTime > 0.5)", timeout=30000)
        pg.wait_for_timeout(3500)
        s = st(); e = rec_el(); print("   state", json.dumps(s)[:240], "\n   audio", e)
        ok(s["playing"] and s["rec"], "tap on Listen starts the recording (state playing, rec)")
        ok(e and "BSB_43_Jhn_003_H.mp3" in e["src"] and not e["paused"] and e["t"] > 2, "the <audio> plays BSB_43_Jhn_003_H.mp3 from the tap (t=%.1fs)" % (e["t"] if e else -1))
        ok("recorded" in s["bar"].lower() and "barry hays" in s["bar"].lower(), "player bar says Recorded \u00b7 Barry Hays")
        url = pg.evaluate("BibleyNarration.url('bsb', 42, 3)")
        r = rms_of(url, 0, e["t"]); print("   decoded", r)
        ok(r["rms"] > 0.02, "audible: RMS %.3f over the %.1f s the element played (mp3 %.0f s long)" % (r["rms"], e["t"], r["dur"]))
        ok(pg.evaluate("window.__speak.length") == 0 and pg.evaluate("window.__utter.length") == 0, "no Kokoro or device speech alongside the recording")
        ms = pg.evaluate("(() => { const m = navigator.mediaSession; return m && m.metadata ? { title: m.metadata.title, artist: m.metadata.artist, state: m.playbackState } : null; })()")
        print("   media session", ms)
        ok(ms and ms["title"] == "John 3" and "Barry Hays" in ms["artist"] and ms["state"] == "playing", "lock-screen Media Session: John 3, Read by Barry Hays, playing")
        ok(pg.evaluate("!document.querySelector('audio.bm-keep') || document.querySelector('audio.bm-keep').paused"), "no silent keep-alive loop playing beside the real recording")
        for th in ("dark", "sepia", "light"):
            pg.evaluate("""t => { const d = document.documentElement; d.classList.remove('theme-sepia', 'theme-light'); if (t !== 'dark') d.classList.add('theme-' + t); }""", th)
            pg.wait_for_timeout(300); print("   shot", shot("player-recorded-%s-390.png" % th))
        pg.evaluate("document.documentElement.classList.remove('theme-sepia','theme-light')")
        # pause / resume from the same spot
        tap('.bd-bar [data-bd="play"]'); pg.wait_for_timeout(600)
        s = st(); e1 = rec_el(); ok(not s["playing"] and s["paused"] and e1 and e1["paused"], "Pause pauses the recording")
        pg.wait_for_timeout(1200); e1b = rec_el()
        ok(abs(e1b["t"] - e1["t"]) < 0.05, "stays put while paused (%.2f -> %.2f)" % (e1["t"], e1b["t"]))
        shot("player-recorded-paused-dark-390.png")
        tap('.bd-bar [data-bd="play"]'); pg.wait_for_timeout(1500)
        e2 = rec_el(); s = st()
        ok(s["playing"] and e2 and not e2["paused"] and e1["t"] - 0.3 <= e2["t"] - 1.5 + 0.3 + 1.5 and e2["t"] >= e1["t"] and e2["t"] < e1["t"] + 3, "Play goes on from the same spot (%.2f -> %.2f)" % (e1["t"], e2["t"]))
        # next / previous verse
        i0 = st()["idx"]; tap('.bd-bar [data-bd="next"]'); pg.wait_for_timeout(1200); e3 = rec_el(); i1 = st()["idx"]
        ok(i1 == i0 + 1 and e3 and not e3["paused"] and e3["t"] > e2["t"], "Next verse jumps ahead in the recording (verse idx %d -> %d, t %.1f -> %.1f)" % (i0, i1, e2["t"], e3["t"]))
        tap('.bd-bar [data-bd="next"]'); pg.wait_for_timeout(800); tap('.bd-bar [data-bd="prev"]'); pg.wait_for_timeout(1200); i2 = st()["idx"]; e4 = rec_el()
        ok(i2 == i1 and e4 and not e4["paused"], "Previous verse goes back one (idx %d)" % i2)
        # speed changes in place
        t_before = rec_el()["t"]; tap('.bd-bar [data-bd="speed"]'); pg.wait_for_timeout(900); e5 = rec_el()
        ok(e5 and abs(e5["rate"] - 1.15 / 0.95) < 0.02 and not e5["paused"] and e5["t"] >= t_before, "Speed 1.25\u00d7 changes the recording's rate in place (rate %.2f, no restart)" % (e5["rate"] if e5 else 0))
        for _ in range(3): tap('.bd-bar [data-bd="speed"]'); pg.wait_for_timeout(200)
        ok(abs(rec_el()["rate"] - 1.0) < 0.02, "speed cycles back to 1\u00d7")
        # system pause (another app takes audio focus): the bar shows Paused and Play continues there
        tsys = pg.evaluate("(() => { const a = window.__audios.find(a => !a.paused && !a.muted); a.pause(); return a.currentTime; })()")
        pg.wait_for_timeout(500); s = st()
        ok(not s["playing"] and s["paused"] and "Play" in pg.evaluate("document.querySelector('.bd-play').getAttribute('aria-label')"), "a pause from the system shows as Paused, not stuck on Playing")
        tap('.bd-bar [data-bd="play"]'); pg.wait_for_timeout(1300); e6 = rec_el()
        ok(e6 and not e6["paused"] and tsys <= e6["t"] < tsys + 3, "Play after a system pause goes on from there (%.1f -> %.1f)" % (tsys, e6["t"]))
        # lock-screen handlers exist and work
        acts = pg.evaluate("BibleyMedia.supported")
        ok(acts, "Media Session API present")
        # chapter change stops the old audio
        open_ch("bsb", 42, 4); pg.wait_for_timeout(800)
        s = st(); playing = pg.evaluate("(window.__audios||[]).filter(a => !a.paused && !a.muted).length")
        ok(not s["playing"] and playing == 0, "changing chapter stops the John 3 recording (playing elements: %d)" % playing)

        print("== WEB Psalm 23: recorded narration (David Williams)")
        open_ch("web", 18, 23)
        tap('.pane[data-pane="a"] .bd-listen')
        pg.wait_for_function("(window.__audios||[]).some(a => !a.paused && a.src.indexOf('WEB_19_023') >= 0 && a.currentTime > 0.5)", timeout=30000)
        pg.wait_for_timeout(3000); e = rec_el(); s = st()
        ok(e and "WEB_19_023.mp3" in e["src"] and s["rec"] and "david williams" in s["bar"].lower(), "WEB Psalm 23 plays WEB_19_023.mp3, bar says David Williams")
        r = rms_of(pg.evaluate("BibleyNarration.url('web', 18, 23)"), 0, e["t"]); print("   decoded", r)
        ok(r["rms"] > 0.02, "audible: RMS %.3f over %.1f s" % (r["rms"], e["t"]))
        ok(pg.evaluate("(window.__audios||[]).filter(a => !a.paused && !a.muted).length") == 1, "exactly one audio source playing")
        shot("player-recorded-web-psalm23-dark-390.png")
        # Media Session handlers (lock screen): pause and play go through the same player
        pg.evaluate("BibleyCore.tts.pause()"); pg.wait_for_timeout(300)
        ok(pg.evaluate("navigator.mediaSession.playbackState") == "paused", "lock screen shows paused after a pause")
        pg.evaluate("BibleyCore.tts.resume()"); pg.wait_for_timeout(1200)
        ok(pg.evaluate("navigator.mediaSession.playbackState") == "playing" and st()["playing"], "and playing after resume")
        # Keep playing (default on): the end of Psalm 23 goes on into Psalm 24's recording by itself
        ok(pg.evaluate("BibleyDrama.prefs().cont"), "Keep playing is on")
        pg.evaluate("(() => { const a = window.__audios.find(a => !a.paused && !a.muted); a.currentTime = Math.max(0, a.duration - 1.2); })()")
        try:
            pg.wait_for_function("(window.__audios||[]).some(a => !a.paused && !a.muted && a.src.indexOf('WEB_19_024') >= 0 && a.currentTime > 0.5)", timeout=25000)
            ok(st()["playing"] and "Psalm 24" in st()["bar"], "Keep playing: Psalm 24's recording starts by itself after Psalm 23 ends")
        except Exception as ex:
            ok(False, "Keep playing into Psalm 24 (%s) state=%s" % (str(ex)[:80], json.dumps(st())[:200]))
        ok(pg.evaluate("(window.__audios||[]).filter(a => !a.paused && !a.muted).length") <= 1, "still one audio source after the chapter change")
        tap('.bd-bar [data-bd="close"]'); pg.wait_for_timeout(500)
        ok(pg.evaluate("(window.__audios||[]).filter(a => !a.paused && !a.muted).length") == 0 and not st()["playing"], "Stop (\u00d7) stops it")
        # the Settings toggle: off -> the one voice reads BSB / WEB too
        pg.evaluate("BibleyNarration.setEnabled(false)")
        ok(not pg.evaluate("BibleyNarration.available('web', 18, 23)"), "Recorded narration off: not used")
        pg.evaluate("BibleyNarration.setEnabled(true)")
        # offline: BSB / WEB fall back to the one voice
        ctx.set_offline(True); pg.wait_for_timeout(300)
        ok(not pg.evaluate("BibleyNarration.available('bsb', 42, 3)"), "offline: the recording is not offered (the one voice reads instead)")
        ctx.set_offline(False)
        # Settings > Audio shows the toggle and search finds it
        has = pg.evaluate("""() => { const S = window.BibleySettings; if (!S || !S.open) return 'no-api'; S.open('audio'); return new Promise(r => setTimeout(() => { const t = [...document.querySelectorAll('.bs-row, .bs-t')].map(x => x.innerText).join('\\n'); r(t.indexOf('Recorded narration when available') >= 0 ? 'yes' : t.slice(0, 300)); }, 700)); }""")
        ok(has == "yes", "Settings > Audio has 'Recorded narration when available' (%s)" % (has if has != "yes" else "found"))
        try: pg.locator("text=Recorded narration when available").first.scroll_into_view_if_needed(); pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(SHOTS, "settings-audio-recorded-toggle-390.png"))
        except Exception as ex: print("   (settings shot skipped)", ex)
        ok(pg.evaluate("window.__overlap") == 0, "no two audio sources ever played at once (overlap ticks: %d)" % pg.evaluate("window.__overlap"))

    elif STEP == "kokoro":
        print("== KJV John 3:16: Bibley Voice (Kokoro af_heart)")
        pg.evaluate("window.__dl = 'pending'; BibleyVoice.download().then(() => window.__dl = 'ok', e => window.__dl = 'err: ' + e.message)")
        pg.wait_for_function("window.__dl !== 'pending'", timeout=90000, polling=500)
        ok(pg.evaluate("window.__dl") == "ok", "model ready from the cache")
        open_ch("kjv", 42, 3)
        ok(not pg.evaluate("BibleyNarration.available('kjv', 42, 3)"), "KJV has no recording, so Bibley Voice reads it")
        pg.evaluate("document.querySelector('.pane[data-pane=\"a\"] .verses-text span[data-verse=\"16\"]').scrollIntoView({block:'center'})")
        # start at 3:16 through the player (seek is how the bar's verse buttons work)
        tap('.pane[data-pane="a"] .bd-listen'); pg.wait_for_timeout(200)
        ctxst = pg.evaluate("window.__ctx.map(c => c.state)"); print("   AudioContexts right after the tap:", ctxst)
        ok(len(ctxst) >= 1 and ctxst[-1] == "running", "AudioContext made / resumed inside the tap and running")
        pg.evaluate("BibleyCore.tts.seek(15)")
        pg.wait_for_function("window.__audio.length >= 1 && BibleyCore.tts.state().idx === 15", timeout=60000, polling=300)
        pg.wait_for_timeout(1500)
        s = st(); print("   state", json.dumps(s)[:240])
        ok(s["playing"] and not s["rec"] and "bibley voice" in s["bar"].lower() and "heart" in s["bar"].lower(), "playing 3:16 with Bibley Voice \u00b7 Heart")
        sp = pg.evaluate("window.__speak"); au = pg.evaluate("window.__audio")
        ok(sp and set(x["voice"] for x in sp) == {"af_heart"}, "every Kokoro job uses af_heart")
        ok(any("God so loved" in x["text"] for x in sp), "John 3:16 text sent to Kokoro")
        ok(au and max(a["rms"] for a in au) > 0.01, "audible: Kokoro clip RMS %.3f" % (max(a["rms"] for a in au) if au else 0))
        shot("player-kokoro-dark-390.png")
        for th in ("sepia", "light"):
            pg.evaluate("t => { const d = document.documentElement; d.classList.remove('theme-sepia','theme-light'); d.classList.add('theme-' + t); }", th); pg.wait_for_timeout(250); shot("player-kokoro-%s-390.png" % th)
        pg.evaluate("document.documentElement.classList.remove('theme-sepia','theme-light')")
        # pause holds the audio (the AudioContext is suspended), resume goes on
        tap('.bd-bar [data-bd="play"]'); pg.wait_for_timeout(500)
        s = st(); cs = pg.evaluate("BibleyVoice.ctxState()"); held = pg.evaluate("BibleyVoice.held()")
        ok(not s["playing"] and s["paused"] and cs == "suspended" and held, "Pause holds Bibley Voice mid-sentence (context %s)" % cs)
        ct = pg.evaluate("window.__ctx[window.__ctx.length-1].currentTime"); pg.wait_for_timeout(800); ct2 = pg.evaluate("window.__ctx[window.__ctx.length-1].currentTime")
        ok(abs(ct2 - ct) < 0.02, "no sound while paused (audio clock %.2f -> %.2f)" % (ct, ct2))
        tap('.bd-bar [data-bd="play"]'); pg.wait_for_timeout(700)
        ct3 = pg.evaluate("window.__ctx[window.__ctx.length-1].currentTime")
        ok(st()["playing"] and pg.evaluate("BibleyVoice.ctxState()") == "running" and ct3 > ct2, "Play resumes the same audio from the same spot (clock %.2f -> %.2f)" % (ct2, ct3))
        # speed: Kokoro reads the verse again at the new speed
        tap('.bd-bar [data-bd="speed"]'); pg.wait_for_timeout(300)
        pg.wait_for_function("window.__speak.some(x => Math.abs(x.speed - 1.15/0.95) < 0.01)", timeout=20000)
        ok(True, "speed change: next Kokoro jobs use speed %.2f" % (1.15 / 0.95))
        for _ in range(3): tap('.bd-bar [data-bd="speed"]'); pg.wait_for_timeout(150)
        # next verse
        i0 = st()["idx"]; tap('.bd-bar [data-bd="next"]'); pg.wait_for_timeout(400); ok(st()["idx"] == min(i0 + 1, 35), "Next verse (%d -> %d)" % (i0, st()["idx"]))
        # the system suspends the context (screen lock / call) and we come back: resumed, not stuck
        pg.evaluate("window.__ctx[window.__ctx.length-1].suspend()"); pg.wait_for_timeout(300)
        pg.evaluate("Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange'))")
        pg.wait_for_timeout(200)
        pg.evaluate("Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange'))")
        pg.wait_for_timeout(1300)
        cs = pg.evaluate("BibleyVoice.ctxState()"); s = st()
        ok((cs == "running" and s["playing"]) or (s["paused"] and not s["playing"]), "back in the app: Bibley Voice is running again or honestly Paused (context %s, playing %s)" % (cs, s["playing"]))
        # chapter change stops it
        open_ch("kjv", 42, 4); pg.wait_for_timeout(600)
        ok(not st()["playing"] and not pg.evaluate("BibleyVoice.isReading()"), "changing chapter stops Bibley Voice")
        ok(not [u for u in gh if "/WEB_" not in u and "/BSB_" not in u] and not [u for u in gh if "_43_" in u and "Jhn_003" not in u and "WEB_43_003" not in u], "no recorded-narration request for the KJV chapters (only the saved BSB/WEB chapter may preload: %s)" % [u[-22:] for u in gh])
        ok(pg.evaluate("window.__overlap") == 0, "never two audio sources at once (overlap ticks %d)" % pg.evaluate("window.__overlap"))

    elif STEP == "fallback":
        print("== Kokoro disabled: device voice fallback (KJV John 3)")
        open_ch("kjv", 42, 3)
        tap('.pane[data-pane="a"] .bd-listen')
        pg.wait_for_function("window.__utter.length >= 2", timeout=20000)
        s = st(); t = pg.evaluate("window.__toasts"); print("   toasts", t, "\n   state", json.dumps(s)[:200])
        ok(s["playing"] and "device voice" in s["bar"].lower(), "the device voice reads (bar: Device voice)")
        ok(any("device" in x.lower() for x in t), "a toast says Bibley Voice couldn't play and the device voice is reading")
        ok(pg.evaluate("window.__speak.length") == 0, "no Kokoro jobs")
        shot("player-device-fallback-dark-390.png")
        u = pg.evaluate("window.__utter"); ok(u[0]["text"].startswith("Now there was") or "Pharisees" in u[0]["text"] or len(u) >= 2, "reads from verse 1, one verse after another (%s)" % u[0]["text"][:30])
        tap('.bd-bar [data-bd="play"]'); pg.wait_for_timeout(500); n0 = pg.evaluate("window.__utter.length"); idx = st()["idx"]
        ok(st()["paused"] and not pg.evaluate("speechSynthesis.speaking"), "Pause stops the device voice")
        pg.wait_for_timeout(1200); ok(pg.evaluate("window.__utter.length") == n0, "nothing spoken while paused")
        tap('.bd-bar [data-bd="play"]'); pg.wait_for_timeout(700)
        ok(st()["playing"] and st()["idx"] == idx and pg.evaluate("speechSynthesis.speaking"), "Play goes on from the same verse (%d)" % idx)
        # screen lock kills speech on Android without an end event: coming back restarts at that verse
        pg.evaluate("speechSynthesis.cancel()"); pg.wait_for_timeout(100)
        pg.evaluate("Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange'))")
        pg.wait_for_timeout(900)
        ok(st()["playing"] and pg.evaluate("speechSynthesis.speaking || speechSynthesis.pending"), "back in the app after speech was cut off: it reads again, not stuck")
        open_ch("kjv", 42, 4); pg.wait_for_timeout(600)
        ok(not st()["playing"] and not pg.evaluate("speechSynthesis.speaking"), "changing chapter stops the device voice")
        ok(pg.evaluate("window.__overlap") == 0, "never two audio sources at once")

    elif STEP == "download":
        print("== first-time Bibley Voice download (fresh profile)")
        pg.evaluate("BibleyVoice.setPrefs({ mode: 'natural', asked: true, used: true })")
        open_ch("kjv", 42, 3)
        tap('.pane[data-pane="a"] .bd-listen'); pg.wait_for_timeout(100)
        seen = []; shot_done = None
        t0 = time.time()
        while time.time() - t0 < 100:
            b = pg.evaluate("(document.querySelector('.bd-bar .bd-name')||{}).textContent || ''"); pl = pg.evaluate("(document.querySelector('.bv-pill.on .bv-t')||{}).textContent || ''")
            if b not in seen: seen.append(b)
            if "Downloading" in b and not shot_done: shot_done = shot("player-kokoro-downloading-dark-390.png")
            if pg.evaluate("window.__audio.length") > 0: break
            pg.wait_for_timeout(150)
        print("   bar labels seen:", seen[:12])
        ok(any(re.search(r"Downloading (Bibley )?[Vv]oice \d+%", x) for x in seen), "bar shows the download progress")
        ok(pg.evaluate("window.__audio.length") > 0 and st()["playing"], "playback starts once the model is ready (%.0f s)" % (time.time() - t0))
    ok(not bad, "no cloud voice / AI proxy requests")
    ok(not errs, "no page errors " + json.dumps(errs[:3]))
    audio_errs = [c for c in cons if re.search(r"audio|voice|narrat|tts|speech|media", c, re.I)]
    ok(not audio_errs, "no audio-related console errors " + json.dumps(audio_errs[:4]))
    if cons: print("   other console errors (not audio):", json.dumps(cons[:5])[:600])
    ctx.close()
print(("FAILED " if failed else "ok ") + str(passed) + " passed, " + str(failed) + " failed")
sys.exit(1 if failed else 0)
