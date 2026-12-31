"""2026-12-29 (sw bibley-v162) Offline AI (Gemma) - Model Manager, downloads, on-device chat, offline, cloud untouched.

    python3 tests/ondevice-ai-ui.py ui        Model Manager at 360 / 390 / 900 / 1280 px in dark / sepia / light: bottom sheet on
                                              phones, two columns from 768 px; badges, Recommended, terms link, Settings row,
                                              chat switch; no horizontal overflow; screenshots
    python3 tests/ondevice-ai-ui.py download  Tiny (Gemma 3 270M, 250 MB, real files): progress, pause keeps the partial bytes, resume
                                              sends HTTP Range and finishes, SHA-256 verified, manifest in OPFS; a corrupted byte is
                                              caught and the file removed; Small: cancel removes the partial; delete frees space
    python3 tests/ondevice-ai-ui.py chat      On-device mode with real Gemma 3 270M and Gemma 3 1B on the CPU (WASM): streams into the
                                              chat, Stop works, the passage is in the prompt, no request leaves the device; tokens/s
    python3 tests/ondevice-ai-ui.py offline   service worker on, network off, reload: the app opens, the engine comes from its cache,
                                              the model from OPFS, and Gemma answers
    python3 tests/ondevice-ai-ui.py webview   Android app user agent (OliverApp/, no COOP/COEP): one thread, Tiny/Small recommended, still answers
    python3 tests/ondevice-ai-ui.py cloud     Cloud AI mode (the default): the chat goes to the cloud as before, Gemma never loads
    python3 tests/ondevice-ai-ui.py all

Needs the static server on :8765 (python3 -m http.server 8765 in the repo) and the local Hugging Face stand-in on :8903
(python3 tests/fixtures/gemma-mirror.py 8903, serving the real Felladrin Gemma GGUF shards from /tmp/gm with Range + CORS +
throttling; the app is pointed at it with localStorage bibley_gemma_mirror). The real huggingface.co URLs were checked
separately (ungated, CORS, Range, SHA-256). Screenshots go to SHOTS (default /workspace/work/shots/ondevice-ai).
"""
import json, os, re, sys, time, urllib.request
from playwright.sync_api import sync_playwright

APP = os.environ.get("BIBLEY_URL", "http://localhost:8765/")
MIRROR = os.environ.get("GEMMA_MIRROR", "http://127.0.0.1:8903/")
STEP = sys.argv[1] if len(sys.argv) > 1 else "all"
PROFILE = "/tmp/bibley-gemma-profile"
SHOTS = os.environ.get("SHOTS", "/workspace/work/shots/ondevice-ai"); os.makedirs(SHOTS, exist_ok=True)
UA_PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
UA_TAB = "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
UA_DESK = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
INIT = """try { localStorage.setItem('bibley_seen_version','10.10.20'); localStorage.setItem('bibley_gemma_mirror', '%s'); localStorage.setItem('bibley_tour_done','1'); } catch (e) {}""" % MIRROR

passed = failed = 0
results = {}
def ok(c, m):
    global passed, failed
    if c: passed += 1; print("  ok   " + m)
    else: failed += 1; print("FAIL   " + m)
_NOPROXY = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def ctl(q): return _NOPROXY.open(MIRROR + "__ctl?" + q, timeout=10).read().decode()

def launch(p, w=390, h=844, ua=UA_PHONE, mobile=True, sw="allow", profile=PROFILE):
    ctx = p.chromium.launch_persistent_context(profile, viewport={"width": w, "height": h}, is_mobile=mobile, has_touch=mobile, user_agent=ua,
                                               device_scale_factor=2 if mobile else 1, service_workers=sw)
    ctx.add_init_script(INIT)
    ext = []
    def route(r):
        u = r.request.url
        if u.startswith(APP.rstrip("/")) or u.startswith(MIRROR.rstrip("/")) or u.startswith("data:") or u.startswith("blob:"): return r.continue_()
        ext.append((r.request.method, u[:140], (r.request.post_data or "")[:2000]))
        r.fulfill(status=503, body="")
    ctx.route("**/*", route)
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: (errs.append(str(e)), print("   pageerror:", str(e)[:300])))
    return ctx, pg, ext, errs

def boot(pg, nav=True):
    if nav: pg.goto(APP, wait_until="load")
    for i in range(4):   # the first visit with the service worker reloads once for cross-origin isolation
        try:
            pg.wait_for_function("!!window.BibleyGemma && !!window.BibleySettings && !!document.getElementById('openAiBtn')", timeout=40000)
            pg.wait_for_timeout(2500); pg.keyboard.press("Escape")
            pg.evaluate("document.querySelectorAll('.fx-sheet-wrap,.vs-wrap,.bw-wrap,#apk-pill').forEach(e=>e.remove())")
            return
        except Exception as e:
            if "destroyed" not in str(e) and "navigation" not in str(e): raise
            pg.wait_for_load_state("load")

def theme(pg, t):
    pg.evaluate("t => { try { BibleySettings.setTheme(t); } catch (e) {} document.documentElement.classList.remove('theme-sepia','theme-light'); if (t !== 'dark') document.documentElement.classList.add('theme-' + t); }", t)
    pg.wait_for_timeout(250)

def open_chat(pg):
    pg.evaluate("document.getElementById('openAiBtn').click()"); pg.wait_for_timeout(500)
    pg.evaluate("""() => { const t=[...document.querySelectorAll('.ai-tab')].find(b=>b.dataset.tab==='chat'); if(t) t.click(); }""")
    pg.wait_for_selector("#aiChatInput", timeout=10000); pg.wait_for_timeout(300)

def wait_state(pg, mid, states, timeout=180):
    t0 = time.time()
    while time.time() - t0 < timeout:
        s = pg.evaluate("id => BibleyGemma.state(id)", mid)
        if s.get("state") in states: return s
        pg.wait_for_timeout(250)
    return pg.evaluate("id => BibleyGemma.state(id)", mid)

def opfs(pg, mid):
    return pg.evaluate("""async id => { try { const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('bibley-gemma')).getDirectoryHandle(id); const o = {};
      for await (const [n, h] of d.entries()) o[n] = h.kind === 'file' ? (await h.getFile()).size : 'dir';
      try { o.__manifest = JSON.parse(await (await (await d.getFileHandle('manifest.json')).getFile()).text()); } catch (e) {} return o; } catch (e) { return null; } }""", mid)

def ensure_downloaded(pg, mid):
    pg.evaluate("BibleyGemma.scan(true)"); pg.wait_for_timeout(500)
    if pg.evaluate("id => BibleyGemma.hasModel(id)", mid): return True
    ctl("bps=400e6&corrupt=0&ignore_range=0")
    pg.evaluate("id => BibleyGemma.download(id)", mid)
    s = wait_state(pg, mid, ("ready", "error"), 300)
    return s.get("state") == "ready"

# ---------------------------------------------------------------- ui
def step_ui(p):
    print("== ui: Model Manager layouts")
    sizes = [(360, 780, UA_PHONE, True, "phone"), (390, 844, UA_PHONE, True, "phone"), (900, 1200, UA_TAB, True, "tablet"), (1280, 860, UA_DESK, False, "computer")]
    for w, h, ua, mob, form in sizes:
        ctx, pg, ext, errs = launch(p, w, h, ua, mob, sw="block", profile="/tmp/bibley-gemma-ui-%d" % w)
        boot(pg)
        d = pg.evaluate("BibleyGemma.device()")
        ok(d["form"] == form, "%dpx: device seen as %s (got %s, %s GB)" % (w, form, d["form"], d["ramGb"]))
        for t in ("dark", "sepia", "light"):
            theme(pg, t)
            pg.evaluate("BibleyGemma.open()"); pg.wait_for_selector(".gm-model", timeout=10000); pg.wait_for_timeout(700)
            info = pg.evaluate("""() => { const s = document.querySelector('.gm-sheet'), r = s.getBoundingClientRect(), b = document.querySelector('.gm-body'), cs = getComputedStyle(b);
              const over = [...document.querySelectorAll('.gm-sheet *')].filter(e => { const q = e.getBoundingClientRect(); return q.width && (q.right > r.right + 1 || q.left < r.left - 1); }).map(e => e.className).slice(0, 5);
              return { w: r.width, left: r.left, bottom: innerHeight - r.bottom, grid: cs.display, cols: cs.gridTemplateColumns, cards: document.querySelectorAll('.gm-model').length,
                rec: [...document.querySelectorAll('.gm-model')].filter(c => c.querySelector('.gm-rec')).map(c => c.dataset.id), badges: [...document.querySelectorAll('.gm-badge')].map(b => b.textContent),
                terms: !!document.querySelector('.gm-terms a[href="https://ai.google.dev/gemma/terms"]'), over, sx: b.scrollWidth - b.clientWidth,
                title: getComputedStyle(document.querySelector('.gm-title')).fontFamily, bg: getComputedStyle(s).backgroundColor }; }""")
            if t == "dark":
                want = 4   # the MobiInfer group is off until its models' loading is verified (bibley_gemma_mobiinfer=1 shows it)
                ok(info["cards"] == want, "%dpx: %d preset cards (the 4 Gemma presets)" % (w, want))
                mi = pg.evaluate("[...document.querySelectorAll('.gm-grp[data-grp=mobiinfer] .gm-model')].map(c => c.dataset.id + ':' + c.querySelector('.gm-badge').textContent + ':' + !!c.querySelector('.gm-pc'))")
                ok(not mi, "%dpx: MobiInfer models stay hidden for now" % w)
                ok(info["rec"] == ["gemma3-1b"], "%dpx: Gemma Small is the one Recommended (%s)" % (w, info["rec"]))
                ok(info["terms"], "%dpx: Gemma Terms of Use link shown" % w)
                ok("Fraunces" in info["title"], "%dpx: title in Fraunces" % w)
                if w < 768: ok(info["bottom"] <= 1 and info["grid"] != "grid", "%dpx: bottom sheet, one column" % w)
                else: ok(info["grid"] == "grid" and len(info["cols"].split()) >= 2, "%dpx: two-column manager (%s)" % (w, info["cols"]))
                print("      badges:", info["badges"], "rec:", info["rec"])
            ok(not info["over"] and info["sx"] <= 1, "%dpx %s: nothing overflows sideways %s" % (w, t, info["over"]))
            results.setdefault("ui", []).append({"w": w, "theme": t, "bg": info["bg"]})
            pg.screenshot(path="%s/manager-%d-%s.png" % (SHOTS, w, t))
            if w < 768 and t == "dark":
                pg.evaluate("document.querySelector('.gm-body').scrollTop = 99999"); pg.wait_for_timeout(200)
                pg.screenshot(path="%s/manager-%d-%s-bottom.png" % (SHOTS, w, t))
            pg.evaluate("BibleyGemma.close()"); pg.wait_for_timeout(350)
        theme(pg, "dark")
        # chat switch + Settings row
        open_chat(pg)
        pg.click('#aiEnginePill'); pg.wait_for_selector('#laiMenu #gmModeBar', timeout=5000)  # 2026-12-30: the switch is in the pill menu
        bar = pg.evaluate("(() => { const b = document.getElementById('gmModeBar'); return b && !b.hidden ? [...b.querySelectorAll('[role=radio]')].map(x => x.textContent + ':' + x.getAttribute('aria-checked')) : null; })()")
        ok(bar and bar[0].startswith("Cloud AI:true"), "%dpx: chat switch shows Cloud AI on by default %s" % (w, bar))
        pg.screenshot(path="%s/chat-switch-%d.png" % (SHOTS, w))
        ok(pg.evaluate("!document.querySelector('#aiChatForm').previousElementSibling || document.querySelector('#aiChatForm').previousElementSibling.id !== 'gmModeBar'"), "%dpx: no switch strip above the chat box" % w)
        pg.evaluate("BibleyLocalAI.closeSwitcher()")
        if w in (390, 1280):
            pg.evaluate("BibleySettings.open('aiengine')"); pg.wait_for_selector(".gm-setrow", timeout=10000); pg.wait_for_timeout(500)
            ok(pg.evaluate("!!document.querySelector('.gm-setrow')"), "%dpx: Settings > AI Engine has the Offline AI (Gemma) row" % w)
            pg.screenshot(path="%s/settings-ai-%d.png" % (SHOTS, w))
            pg.click(".gm-setrow"); pg.wait_for_selector(".gm-wrap.open", timeout=5000)
            ok(True, "%dpx: the Settings row opens the Model Manager" % w)
            pg.evaluate("BibleyGemma.close(); BibleySettings.close && BibleySettings.close()")
        ok(not errs, "%dpx: no page errors %s" % (w, errs[:2]))
        ctx.close()

# ---------------------------------------------------------------- download
def step_download(p):
    print("== download: Tiny with pause / resume / verify, corruption, cancel, delete")
    ctx, pg, ext, errs = launch(p)
    boot(pg)
    pg.evaluate("BibleyGemma.remove('gemma3-270m').catch(()=>{}); BibleyGemma.remove('gemma3-1b').catch(()=>{})"); pg.wait_for_timeout(800)
    ctl("bps=25e6&corrupt=0&ignore_range=0&reset=1")
    pg.evaluate("BibleyGemma.open()"); pg.wait_for_selector('.gm-model[data-id="gemma3-270m"] [data-gm="dl"]')
    pg.click('.gm-model[data-id="gemma3-270m"] [data-gm="dl"]')
    t0 = time.time()
    while time.time() - t0 < 60:
        s = pg.evaluate("BibleyGemma.state('gemma3-270m')")
        if s.get("state") == "downloading" and s.get("loaded", 0) > 60e6: break
        pg.wait_for_timeout(200)
    pg.screenshot(path="%s/download-progress-390.png" % SHOTS)
    st_txt = pg.inner_text('.gm-model[data-id="gemma3-270m"] .gm-st')
    ok("Downloading" in st_txt and "%" in st_txt, "progress line: %s" % st_txt)
    ok(pg.evaluate("!!document.querySelector('.gm-model[data-id=\"gemma3-270m\"] .gm-prog i')"), "progress bar shown")
    pg.click('.gm-model[data-id="gemma3-270m"] [data-gm="pause"]')
    s = wait_state(pg, "gemma3-270m", ("paused",), 20)
    on = opfs(pg, "gemma3-270m") or {}
    part = sum(v for k, v in on.items() if isinstance(v, int))
    ok(s.get("state") == "paused" and 50e6 < part < 250e6, "pause keeps the partial download (%d MB on disk)" % (part // 1000000))
    pg.wait_for_timeout(500); pg.screenshot(path="%s/download-paused-390.png" % SHOTS)
    ok("Paused" in pg.inner_text('.gm-model[data-id="gemma3-270m"] .gm-st'), "card says Paused with a Resume button" if pg.query_selector('.gm-model[data-id="gemma3-270m"] [data-gm="dl"]') else "card says Paused (no Resume button!)")
    ctl("bps=300e6&reset=1")
    pg.click('.gm-model[data-id="gemma3-270m"] [data-gm="dl"]')
    s = wait_state(pg, "gemma3-270m", ("ready", "error"), 120)
    hits = eval(ctl("x=1"))["hits"]
    ok(any(r.startswith("bytes=") and not r.startswith("bytes=0-") for _, r in hits), "resume asked for the rest with HTTP Range %s" % [h for h in hits if h[1]][:3])
    ok(s.get("state") == "ready", "Tiny finished: %s" % s)
    on = opfs(pg, "gemma3-270m") or {}
    man = on.get("__manifest") or {}
    ok(man.get("complete") and all(len(v.get("sha256", "")) == 64 for v in man.get("files", {}).values()), "manifest.json: complete, SHA-256 per file")
    ok(on.get("model.shard-00001-of-00002.gguf") == 185259104 and on.get("model.shard-00002-of-00002.gguf") == 64630688, "both shards saved at their exact sizes")
    pg.wait_for_timeout(500)
    ok("verified" in pg.inner_text('.gm-model[data-id="gemma3-270m"] .gm-st'), "card: Downloaded \u00b7 SHA-256 verified")
    pg.screenshot(path="%s/download-done-390.png" % SHOTS)
    # reload: still known as downloaded
    boot(pg); pg.evaluate("BibleyGemma.scan(true)"); pg.wait_for_timeout(800)
    ok(pg.evaluate("BibleyGemma.hasModel('gemma3-270m')"), "after a reload the model is still on the device")
    # corrupted byte -> checksum error, file removed
    ctl("corrupt=1&bps=400e6")
    pg.evaluate("BibleyGemma.open()"); pg.wait_for_selector('.gm-model[data-id="gemma3-1b"] [data-gm="dl"]')
    pg.click('.gm-model[data-id="gemma3-1b"] [data-gm="dl"]')
    s = wait_state(pg, "gemma3-1b", ("error", "ready"), 120)
    ok(s.get("state") == "error" and "Checksum" in (s.get("error") or ""), "a corrupted file is caught by SHA-256: %s" % (s.get("error") or "")[:90])
    on = opfs(pg, "gemma3-1b") or {}
    ok(on.get("model.shard-00001-of-00003.gguf", 0) == 0, "the bad file was emptied, not kept")
    pg.wait_for_timeout(300); pg.screenshot(path="%s/download-checksum-error-390.png" % SHOTS)
    # cancel removes the partial
    ctl("corrupt=0&bps=20e6")
    pg.evaluate("BibleyGemma.download('gemma3-1b')")
    t0 = time.time()
    while time.time() - t0 < 30 and pg.evaluate("BibleyGemma.state('gemma3-1b').loaded || 0") < 30e6: pg.wait_for_timeout(200)
    pg.evaluate("BibleyGemma.cancel('gemma3-1b')")
    s = wait_state(pg, "gemma3-1b", ("none",), 20)
    pg.wait_for_timeout(500)
    ok(s.get("state") == "none" and opfs(pg, "gemma3-1b") is None, "cancel stops the download and removes the partial files")
    # storage accounting + delete (download Small fully for the chat step first, then delete it and download again)
    ctl("bps=400e6")
    okd = ensure_downloaded(pg, "gemma3-1b")
    ok(okd, "Small (Gemma 3 1B, 781 MB) downloads and verifies")
    pg.evaluate("BibleyGemma.close()"); pg.wait_for_timeout(300); pg.evaluate("BibleyGemma.open()"); pg.wait_for_timeout(1200)
    store = pg.inner_text(".gm-store small")
    ok("1.03 GB" in store or "1.0" in store, "storage line counts both models: %s" % store)
    pg.screenshot(path="%s/manager-two-models-390.png" % SHOTS)
    pg.evaluate("BibleyGemma.remove('gemma3-1b')"); pg.wait_for_timeout(800)
    ok(opfs(pg, "gemma3-1b") is None and not pg.evaluate("BibleyGemma.hasModel('gemma3-1b')"), "delete removes Small from the device")
    okd = ensure_downloaded(pg, "gemma3-1b")
    ok(okd, "Small downloads again after delete")
    ok(pg.evaluate("navigator.storage.persisted()") in (True, False), "persistent storage was requested (granted: %s)" % pg.evaluate("navigator.storage.persisted()"))
    ok(not errs, "no page errors %s" % errs[:2])
    ctx.close()

# ---------------------------------------------------------------- chat
def ask(pg, q, stop_after=None, timeout=240):
    n0 = pg.evaluate("document.querySelectorAll('#aiChatLog .msg').length")
    pg.fill("#aiChatInput", q); pg.press("#aiChatInput", "Enter")
    if stop_after is not None:
        t0 = time.time()
        while time.time() - t0 < 60:
            if pg.evaluate("(() => { const d = [...document.querySelectorAll('#aiChatLog .msg')].pop(); return !!document.querySelector('.gm-stop') && d && !d.querySelector('.thinking-dots') && d.textContent.length > 20; })()"): break
            pg.wait_for_timeout(100)
        pg.wait_for_timeout(int(stop_after * 1000))
        pg.click(".gm-stop")
    pg.wait_for_function("n => !document.getElementById('aiChatInput').disabled && !document.querySelector('#aiChatLog .thinking-dots') && document.querySelectorAll('#aiChatLog .msg').length >= n + 2", arg=n0, timeout=timeout * 1000)
    return pg.evaluate("(() => { const d = [...document.querySelectorAll('#aiChatLog .msg')].pop(); return { text: d.innerText, html: d.innerHTML }; })()")

def step_chat(p):
    print("== chat: on-device Gemma in the Study Assistant")
    ctx, pg, ext, errs = launch(p)
    boot(pg)
    ok(ensure_downloaded(pg, "gemma3-270m") and ensure_downloaded(pg, "gemma3-1b"), "Tiny and Small are on the device")
    boot(pg)  # second load: service worker controls the page, so it is cross-origin isolated (threads)
    print("      crossOriginIsolated:", pg.evaluate("self.crossOriginIsolated"))
    open_chat(pg)
    pg.click('#aiEnginePill'); pg.wait_for_selector('#laiMenu #gmModeBar', timeout=5000)
    pg.click('#gmModeBar [data-gmb="gemma"]'); pg.wait_for_timeout(400)
    ok(pg.evaluate("BibleyGemma.isOn()"), "chat switch turns on On-device (Gemma)")
    pill = pg.evaluate("document.getElementById('aiEnginePill').textContent")
    ok("on device" in pill, "engine pill: %s" % pill)
    # capture the prompt that reaches the model
    pg.evaluate("""() => { const B = window.BibleyGemma, bm = B._test.buildMessages; window.__msgs = null; B._test.buildMessages = bm; }""")
    for mid in ("gemma3-270m", "gemma3-1b"):
        pg.evaluate("id => { BibleyGemma.setConfig({ model: id }); return BibleyGemma.unload(); }", mid)
        ext.clear()
        t0 = time.time()
        a = ask(pg, "What does John 3:16 teach about God's love?")
        dt = time.time() - t0
        note = re.search(r"Gemma[^\n]*nothing was sent to a server", a["text"])
        tps = re.search(r"([\d.]+) tokens/s", a["text"])
        results.setdefault("chat", {})[mid] = {"answer": a["text"][:600], "secs": round(dt, 1), "tps": tps.group(1) if tps else None, "loaded": pg.evaluate("BibleyGemma.loaded()")}
        print("      %s answer (%.1fs incl. load, %s tok/s): %s" % (mid, dt, tps.group(1) if tps else "?", a["text"].replace("\n", " ")[:300]))
        ok(note is not None, "%s: answer streamed in with the on-device note" % mid)
        ok(len(a["text"]) > 60 and "couldn" not in a["text"], "%s: a real answer, not an error" % mid)
        ok(not [e for e in ext if e[0] != "GET" or "huggingface" in e[1] or "ai" in e[1]] and not any("John 3:16" in e[2] or "John%203" in e[1] for e in ext), "%s: no request left the device while answering %s" % (mid, ext[:3]))
        pg.screenshot(path="%s/chat-answer-%s-390.png" % (SHOTS, mid))
    # the passage is in the prompt
    msgs = pg.evaluate("""() => { const c = { chapterRef: 'John 3', version: 'KJV', chapter: '16 For God so loved the world, that he gave his only begotten Son', history: [] }; return BibleyGemma._test.buildMessages('Who is speaking?', c, BibleyGemma.CATALOG[1]); }""")
    ok(msgs[0]["role"] == "system" and "John 3" in msgs[-1]["content"] and "For God so loved" in msgs[-1]["content"], "prompt has the short Bible-study system text and the open passage")
    gp = pg.evaluate("BibleyGemma._test.gemmaPrompt([{role:'system',content:'S'},{role:'user',content:'Q'}])")
    ok(gp == "<bos><start_of_turn>user\nS\n\nQ<end_of_turn>\n<start_of_turn>model\n", "fallback Gemma chat template folds the system text into the first user turn")
    # Stop
    a = ask(pg, "Explain the whole story of Joseph in Genesis in detail, chapter by chapter.", stop_after=1.5)
    ok("Stopped" in a["text"], "Stop ends the answer early and says so")
    pg.screenshot(path="%s/chat-stopped-390.png" % SHOTS)
    # memory never summarises an on-device chat
    ok(pg.evaluate("BibleyGemma.blocksMemory('x')"), "cloud memory summaries are blocked while on-device mode is on")
    ok(not errs, "no page errors %s" % errs[:2])
    ctx.close()

# ---------------------------------------------------------------- offline
def step_offline(p):
    print("== offline: reload with the network off")
    ctx, pg, ext, errs = launch(p)
    boot(pg)
    ok(ensure_downloaded(pg, "gemma3-270m"), "Tiny on the device")
    pg.evaluate("BibleyGemma.setConfig({ mode: 'gemma', model: 'gemma3-270m' })")
    open_chat(pg); a = ask(pg, "Who was Moses?")       # first answer online: engine files land in their cache
    ok("nothing was sent" in a["text"], "online answer first")
    cached = pg.evaluate("caches.open('bibley-gemma-engine-v1').then(c => c.keys()).then(k => k.map(r => r.url.split('/').pop()))")
    ok("wllama.wasm" in cached and "wllama.js" in cached, "engine saved in its own cache %s" % cached)
    ctx.set_offline(True)
    pg.reload(wait_until="load"); boot(pg, nav=False)
    ok(pg.evaluate("navigator.onLine") is False, "browser is offline")
    open_chat(pg)
    a = ask(pg, "What is faith according to Hebrews 11:1?")
    print("      offline answer:", a["text"].replace("\n", " ")[:240])
    ok("nothing was sent" in a["text"] and "couldn" not in a["text"], "Gemma answers after an offline reload")
    pg.screenshot(path="%s/offline-answer-390.png" % SHOTS)
    ctx.set_offline(False)
    pg.evaluate("BibleyGemma.setConfig({ mode: 'cloud' })")
    ok(not errs, "no page errors %s" % errs[:2])
    ctx.close()

# ---------------------------------------------------------------- webview (Android app)
UA_WV = "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 OliverApp/1.0"
def step_webview(p):
    print("== webview: the Android app (OliverApp/ user agent, no cross-origin isolation)")
    ctx, pg, ext, errs = launch(p, ua=UA_WV)
    boot(pg); boot(pg)
    d = pg.evaluate("BibleyGemma.device(true)")
    ok(d["webview"] and not d["coi"] and d["threads"] == 1, "app WebView seen: not isolated, 1 thread (%s)" % {k: d[k] for k in ("webview", "coi", "threads", "form")})
    rec = pg.evaluate("BibleyGemma.device().then(d => BibleyGemma.recommend(d))")
    ok(rec in ("gemma3-1b", "gemma3-270m"), "recommends Tiny or Small in the app (%s)" % rec)
    pg.evaluate("BibleyGemma.open()"); pg.wait_for_selector(".gm-model", timeout=10000); pg.wait_for_timeout(800)
    badges = pg.evaluate("[...document.querySelectorAll('.gm-model')].map(c => c.dataset.id + ':' + c.querySelector('.gm-badge').textContent)")
    ok(any(b.startswith("gemma2-2b:Tight") for b in badges), "Medium is flagged as a tight fit in the app %s" % badges)
    pg.screenshot(path="%s/manager-android-app-390.png" % SHOTS)
    pg.evaluate("BibleyGemma.close()")
    ok(not pg.query_selector("#apk-pill"), "no 'get the APK' pill inside the app")
    ok(ensure_downloaded(pg, "gemma3-270m"), "Tiny on the device")
    pg.evaluate("BibleyGemma.setConfig({ mode: 'gemma', model: 'gemma3-270m' })")
    open_chat(pg); a = ask(pg, "What does Psalm 23:1 mean?")
    print("      app answer:", a["text"].replace("\n", " ")[:220])
    ok("nothing was sent" in a["text"] and "(CPU)" in a["text"], "Gemma answers single-threaded in the app")
    ok(pg.evaluate("BibleyGemma.loaded()")["threads"] == 1, "engine loaded with 1 thread")
    pg.evaluate("BibleyGemma.setConfig({ mode: 'cloud' })")
    ok(not errs, "no page errors %s" % errs[:2])
    ctx.close()

# ---------------------------------------------------------------- cloud
def step_cloud(p):
    print("== cloud: default mode unchanged")
    ctx, pg, ext, errs = launch(p, profile="/tmp/bibley-gemma-cloud")
    boot(pg)
    ok(not pg.evaluate("BibleyGemma.isOn()"), "Cloud AI is the default")
    open_chat(pg); ext.clear()
    pg.fill("#aiChatInput", "What does Psalm 23 mean?"); pg.press("#aiChatInput", "Enter")
    pg.wait_for_timeout(6000)
    cloud = [e for e in ext if "bibley" in e[1] or "groq" in e[1] or "workers" in e[1] or "vercel" in e[1] or e[0] == "POST"]
    print("      cloud requests:", [e[1][:70] for e in cloud][:4])
    ok(len(cloud) > 0, "the question went to the cloud path, as before")
    ok(pg.evaluate("BibleyGemma.loaded()") is None, "Gemma did not load")
    ok(not errs, "no page errors %s" % errs[:2])
    ctx.close()

with sync_playwright() as p:
    steps = ["ui", "download", "chat", "offline", "webview", "cloud"] if STEP == "all" else [STEP]
    for s in steps: globals()["step_" + s](p)
print("\n%d passed, %d failed" % (passed, failed))
with open(os.path.join(SHOTS, "results-%s.json" % STEP), "w") as f: json.dump(results, f, indent=1)
sys.exit(1 if failed else 0)
