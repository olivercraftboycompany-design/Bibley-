"""Fellowship load timing and a console-error check, against tests/fs-local-server.mjs (the real Worker on local SQLite,
LATENCY ms per request). Needs the app served (default http://localhost:8765) and Playwright for Python (Chromium).

    PORT=8787 LATENCY=120 SEED_OUT=/tmp/fs-seed.json node tests/fs-local-server.mjs &
    python3 tests/fellowship-bench.py [app_url] [--rows=SELECTOR] [--runs=3]

Prints: page load (DOMContentLoaded / load), console errors, time from BibleyFellowship.open() to the first conversation row,
a second open (after close), opening a conversation, and how many API requests each step made.
"""
import json, sys, time, statistics, urllib.request
from playwright.sync_api import sync_playwright

args = [a for a in sys.argv[1:] if not a.startswith("--")]
opt = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
APP = args[0] if args else "http://localhost:8765/"
ROWS = opt.get("rows", "[data-key^='chat:']")
RUNS = int(opt.get("runs", "3"))
COLD = "--cold" in sys.argv  # first visit: nothing saved on the device, Fellowship opened the moment the app is ready
SEED = json.load(open(opt.get("seed", "/tmp/fs-seed.json")))
API = SEED["base"]
_op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def stats():
    return json.load(_op.open(API + "/__stats"))["reqs"]

def run_once(p, mobile):
    b = p.chromium.launch()
    vp = {"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900}
    ctx = b.new_context(viewport=vp, service_workers="block", is_mobile=mobile, has_touch=mobile)
    acc = {"token": SEED["tokens"]["oliver"]["token"], "user": SEED["tokens"]["oliver"]["user"], "srv": "cf", "auto": True, "since": 1}
    ctx.add_init_script("try{localStorage.removeItem('bibley_fs_cache_v1');localStorage.setItem('bibley_account_v1',%s);localStorage.setItem('bibley_fellowship_v1','{\"on\":1}');localStorage.setItem('bibley_seen_version','10.10.20');}catch(e){}" % json.dumps(json.dumps(acc)))
    def route(r):
        u = r.request.url
        if u.startswith("https://bibley-api.bibley.workers.dev"):
            try:
                resp = r.fetch(url=API + u[len("https://bibley-api.bibley.workers.dev"):])
                r.fulfill(response=resp)
            except Exception:
                r.abort()
        elif u.startswith(APP) or u.startswith("data:") or u.startswith("blob:"):
            r.continue_()
        else:
            r.fulfill(status=204, body="")
    ctx.route("**/*", route)
    pg = ctx.new_page()
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    pg.goto(APP, wait_until="load")
    nav = pg.evaluate("(() => { const n = performance.getEntriesByType('navigation')[0]; const fp = performance.getEntriesByType('paint').find(x => x.name === 'first-contentful-paint'); return { dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, fcp: fp ? fp.startTime : null }; })()")
    pg.wait_for_function("!!window.BibleyFellowship", timeout=20000)
    if not COLD: pg.wait_for_timeout(1500)
    r0 = stats()
    t = pg.evaluate("""async (sel) => { const t0 = performance.now(); window.BibleyFellowship.open();
      await new Promise((res, rej) => { const st = Date.now(); (function w() { if (document.querySelector(sel)) return res(); if (Date.now() - st > 15000) return rej(new Error('timeout')); requestAnimationFrame(w); })(); });
      return performance.now() - t0; }""", ROWS)
    r1 = stats()
    pg.wait_for_timeout(1200)
    pg.evaluate("window.BibleyFellowship.close()")
    pg.wait_for_timeout(300)
    r2 = stats()
    t2 = pg.evaluate("""async (sel) => { const t0 = performance.now(); window.BibleyFellowship.open();
      await new Promise((res, rej) => { const st = Date.now(); (function w() { const e = document.querySelector('.bf-root:not([hidden]) ' + sel); if (e) return res(); if (Date.now() - st > 15000) return rej(new Error('timeout')); requestAnimationFrame(w); })(); });
      return performance.now() - t0; }""", ROWS)
    r3 = stats()
    pg.wait_for_timeout(1200)
    t3 = pg.evaluate("""async (sel) => { const row = document.querySelector(sel); const t0 = performance.now(); row.click();
      await new Promise((res, rej) => { const st = Date.now(); (function w() { if (document.querySelector('.bf-main .bf-msg')) return res(); if (Date.now() - st > 15000) return rej(new Error('timeout')); requestAnimationFrame(w); })(); });
      return performance.now() - t0; }""", ROWS)
    b.close()
    return {"dcl": nav["dcl"], "load": nav["load"], "fcp": nav["fcp"], "open": t, "open_reqs": r1 - r0, "reopen": t2, "reopen_reqs": r3 - r2, "chat": t3, "errors": errs}

with sync_playwright() as p:
    for mobile in (True, False):
        res = [run_once(p, mobile) for _ in range(RUNS)]
        med = lambda k: round(statistics.median([r[k] for r in res if r[k] is not None]), 1) if any(r[k] is not None for r in res) else None
        print(("cold " if COLD else "") + ("phone 390x844" if mobile else "desktop 1440x900") + ": " + json.dumps({k: med(k) for k in ("fcp", "dcl", "load", "open", "open_reqs", "reopen", "reopen_reqs", "chat")}))
        errs = sorted(set(e for r in res for e in r["errors"]))
        print("  console errors: " + (json.dumps(errs[:12]) if errs else "none"))
