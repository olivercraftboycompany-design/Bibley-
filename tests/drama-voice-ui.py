"""2026-12-28 Audio Bible = ONE on-device Kokoro voice (af_heart) for narrator and every character, no cloud.
Real Chromium, real kokoro.web.js + bibley-voice-worker.js (model from huggingface, onnx wasm from jsdelivr), cached in a
persistent profile so later runs start at once. Steps (each fits in a 2-minute shell call):
    python3 tests/drama-voice-ui.py warm      download + load the model (first time ~92 MB)
    python3 tests/drama-voice-ui.py verse     John 3:16 through BibleyDrama.read
    python3 tests/drama-voice-ui.py passage   John 3:1-8 (Nicodemus and Jesus talking) through BibleyDrama.read
                                    (passage1 = 3:1-4, passage2 = 3:5-8 when the CPU is slow)
Needs the static server on :8765 (python3 -m http.server 8765). Checks: every speak job sent to the worker uses af_heart,
audio comes back non-silent, no request goes to the AI proxy / Gemini TTS, the bar says Bibley Voice.
"""
import json, os, sys, time
from playwright.sync_api import sync_playwright
APP = "http://localhost:8765/"
STEP = sys.argv[1] if len(sys.argv) > 1 else "verse"
PROFILE = "/tmp/bibley-kokoro-profile"
SHOTS = "/workspace/work/shots/server-settings-fix"
INIT = r"""
try { localStorage.removeItem('bibley_drama_v1'); localStorage.setItem('bibley_seen_version','10.10.20'); localStorage.setItem('bibley_voice_v1', JSON.stringify({ mode: 'natural', asked: true, used: true, voice: 'am_michael' })); } catch (e) {}
window.__speak = []; window.__audio = [];
const _pm = Worker.prototype.postMessage;
Worker.prototype.postMessage = function (m, t) { try { if (m && m.type === 'speak') window.__speak.push({ voice: m.voice, text: m.text, speed: m.speed }); } catch (e) {} return _pm.call(this, m, t); };
const _ael = Worker.prototype.addEventListener;
const _desc = Object.getOwnPropertyDescriptor(Worker.prototype, 'onmessage');
Object.defineProperty(Worker.prototype, 'onmessage', { set(fn) { _desc.set.call(this, function (e) { try { const d = e.data || {}; if (d.type === 'audio') { let s = 0; for (let i = 0; i < d.audio.length; i += 7) s += d.audio[i] * d.audio[i]; window.__audio.push({ n: d.audio.length, sr: d.sr, rms: Math.sqrt(s / Math.max(1, d.audio.length / 7)) }); } } catch (x) {} return fn.call(this, e); }); }, get() { return _desc.get.call(this); } });
"""
# the sandbox reaches the internet through a proxy that headless Chromium doesn't use, so model files are fetched here
# (urllib follows the proxy settings) and handed to the page, with a disk copy so reruns don't download again
import hashlib, urllib.request
NETC = "/tmp/bibley-netcache"; os.makedirs(NETC, exist_ok=True)
def netfetch(r, u):
    if r.request.method == "OPTIONS": return r.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
    f = os.path.join(NETC, hashlib.sha1(u.encode()).hexdigest())
    try:
        if not os.path.exists(f):
            with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=100) as resp:
                data = resp.read(); ct = resp.headers.get("content-type", "application/octet-stream")
            open(f, "wb").write(data); open(f + ".ct", "w").write(ct)
        ct = open(f + ".ct").read()
        if os.environ.get("DBG"): print("serving", u[-60:], os.path.getsize(f))
        r.fulfill(status=200, path=f, headers={"content-type": ct, "access-control-allow-origin": "*"})
    except Exception as e:
        print("netfetch failed", u[:120], e); r.fulfill(status=502, body="")
passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print("FAIL " + m)
with sync_playwright() as p:
    import urllib.parse
    px = urllib.request.getproxies().get("https"); pxo = None
    if px:
        q = urllib.parse.urlparse(px); pxo = {"server": "%s://%s:%s" % (q.scheme, q.hostname, q.port), "bypass": "localhost,127.0.0.1"}
        if q.username: pxo["username"] = urllib.parse.unquote(q.username); pxo["password"] = urllib.parse.unquote(q.password or "")
    ctx = p.chromium.launch_persistent_context(PROFILE, proxy=pxo, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, service_workers="block", args=["--autoplay-policy=no-user-gesture-required"])
    ctx.add_init_script(INIT)
    bad = []
    def route(r):
        u = r.request.url
        if "bibley-ai-proxy" in u or "/tts" in u or "generativelanguage" in u or "bibley-ai.sites" in u: bad.append(u); r.fulfill(status=503, body="")
        elif "huggingface.co" in u or "cdn.jsdelivr.net" in u or "hf.co" in u: r.continue_()
        elif u.startswith(APP.rstrip("/")) or u.startswith("data:") or u.startswith("blob:"): r.continue_()
        else:
            if os.environ.get("DBG"): print("blocked:", u[:150])
            r.fulfill(status=204, body="")
    ctx.route("**/*", route)
    if os.environ.get("DBG"): ctx.on("requestfailed", lambda q: print("failed:", q.url[:150], q.failure))
    pg = ctx.pages[0] if ctx.pages else ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: print("console:", m.text[:200]) if m.type in ("error", "warning") and ("Bibley" in m.text or "Kokoro" in m.text or "voice" in m.text.lower()) else None)
    pg.goto(APP, wait_until="load"); pg.wait_for_function("!!window.BibleyDrama && !!window.BibleyVoice && !!window.BibleyCore", timeout=30000); pg.wait_for_timeout(1500)
    pg.keyboard.press("Escape")
    ok(pg.evaluate("BibleyVoice.prefs().voice") == "af_heart", "one-time move put the voice on af_heart (was am_michael)")
    if STEP == "warm":
        t0 = time.time()
        pg.evaluate("window.__dl = 'pending'; BibleyVoice.download().then(() => window.__dl = 'ok', e => window.__dl = 'err: ' + e.message)")
        pg.wait_for_function("window.__dl !== 'pending'", timeout=110000, polling=1000)
        st = pg.evaluate("window.__dl"); print("download:", st, "in %.1fs" % (time.time() - t0), pg.evaluate("JSON.stringify(BibleyVoice.state())"))
        ok(st == "ok", "Kokoro model loaded")
    else:
        t0 = time.time()
        pg.evaluate("window.__dl = 'pending'; BibleyVoice.download().then(() => window.__dl = 'ok', e => window.__dl = 'err: ' + e.message)")
        pg.wait_for_function("window.__dl !== 'pending'", timeout=60000, polling=500)
        print("model ready from cache in %.1fs" % (time.time() - t0), pg.evaluate("window.__dl"))
        ok(pg.evaluate("window.__dl") == "ok" and pg.evaluate("BibleyVoice.state().cached") is True, "model comes from the cache")
        rng = {"verse": (15, 16), "passage": (0, 8), "passage1": (0, 4), "passage2": (4, 8)}[STEP]
        res = pg.evaluate("""async ([a, b]) => {
          const C = window.BibleyCore, ver = (C.panes && C.panes.a && C.panes.a.version) || 'web';
          const all = await C.getChapter(ver, 42, 3);
          const vs = all.slice(a, b);
          const t0 = performance.now(), seen = [], speakers = [];
          return await new Promise(res => {
            const dog = setTimeout(() => res({ timeout: true, seen, speakers, ver }), 105000);
            BibleyDrama.read('a', { bookIdx: 42, chapter: 3, version: ver, book: 'John' }, vs, 0, {
              onVerse: v => { seen.push(v); const s = BibleyDrama.ui().speaker; if (speakers.indexOf(s) < 0) speakers.push(s); },
              onEnd: () => { clearTimeout(dog); res({ ok: true, ms: performance.now() - t0, seen, speakers, ver, engine: BibleyDrama.ui().engine, lines: BibleyDrama.current().lines.map(l => [l.verse, l.sp || 'Narrator', l.text.slice(0, 50)]) }); },
              onFail: e => { clearTimeout(dog); res({ fail: String(e && e.message || e), seen }); } });
          });
        }""", list(rng))
        sp = pg.evaluate("window.__speak"); au = pg.evaluate("window.__audio")
        print(json.dumps(res, indent=1)[:2500])
        print("speak jobs:", len(sp), "voices:", sorted(set(s["voice"] for s in sp)), "speeds:", sorted(set(s["speed"] for s in sp)))
        print("audio clips:", len(au), "seconds: %.1f" % (sum(a["n"] / a["sr"] for a in au) if au else 0), "min rms: %.4f" % (min(a["rms"] for a in au) if au else 0))
        ok(res.get("ok"), STEP + ": played to the end")
        ok(res.get("engine") == "kokoro", STEP + ": engine is Kokoro on the device (" + str(res.get("engine")) + ")")
        ok(len(sp) >= 1 and set(s["voice"] for s in sp) == {"af_heart"}, STEP + ": every line sent to Kokoro uses af_heart")
        ok(len(set(s["speed"] for s in sp)) == 1, STEP + ": one speed for everyone")
        ok(len(au) >= 1 and min(a["rms"] for a in au) > 0.005, STEP + ": Kokoro made audible audio")
        want = [str(i) for i in range(rng[0] + 1, rng[1] + 1)]
        ok([str(v) for v in res.get("seen", [])][:len(want)] == want or set(map(str, res.get("seen", []))) >= set(want), STEP + ": every verse marked " + str(res.get("seen")))
        if STEP.startswith("passage"): ok(len(res.get("speakers", [])) >= 2, "passage: the bar names who speaks (" + str(res.get("speakers")) + ") while the voice stays the same")
    ok(not bad, "no cloud voice / AI proxy requests " + json.dumps(bad[:3]))
    ok(not errs, "no page errors " + json.dumps(errs[:3]))
    ctx.close()
print(("FAILED " if failed else "ok ") + str(passed) + " passed, " + str(failed) + " failed")
sys.exit(1 if failed else 0)
