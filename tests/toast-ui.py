"""2026-12-28 the shared in-app toast (bibley-toast.js) through the real app against tests/fs-local-server.mjs.
Every old helper routes to it; it sits above the Fellowship composer and the safe area; one at a time; swipe / tap dismiss;
reduced motion = fade only. Screenshots: SHOTS/toast-*.png (390 dark + light, 900).
    /workspace/work/with-servers.sh python3 tests/toast-ui.py
"""
import json, os, sys
from playwright.sync_api import sync_playwright
APP = "http://localhost:8765/"
SEED = json.load(open("/tmp/fs-seed.json")); API = SEED["base"]
SHOTS = os.environ.get("SHOTS", "/workspace/work/shots/server-settings-fix"); os.makedirs(SHOTS, exist_ok=True)
K = SEED["servers"]["open"]
passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print("FAIL " + m)
def ctxpage(p, w, h, mob, reduced=False):
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": w, "height": h}, service_workers="block", is_mobile=mob, has_touch=mob, device_scale_factor=2, reduced_motion="reduce" if reduced else "no-preference")
    acc = {"token": SEED["tokens"]["oliver"]["token"], "user": SEED["tokens"]["oliver"]["user"], "srv": "cf", "auto": True, "since": 1}
    ctx.add_init_script("try{localStorage.setItem('bibley_seen_version','10.10.20');localStorage.setItem('bibley_account_v1',%s);localStorage.setItem('bibley_fellowship_v1','{\"on\":1}');}catch(e){}" % json.dumps(json.dumps(acc)))
    def route(r):
        u = r.request.url
        if u.startswith("https://bibley-api.bibley.workers.dev"):
            try: r.fulfill(response=r.fetch(url=API + u[len("https://bibley-api.bibley.workers.dev"):]))
            except Exception: r.abort()
        elif u.startswith(APP.rstrip("/")) or u.startswith("data:") or u.startswith("blob:"): r.continue_()
        else: r.fulfill(status=204, body="")
    ctx.route("**/*", route)
    pg = ctx.new_page(); errs = []; pg.set_default_timeout(8000)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(APP, wait_until="load"); pg.wait_for_function("!!window.BibleyFellowship && !!window.BibleyToast", timeout=20000); pg.wait_for_timeout(2400)
    pg.keyboard.press("Escape")
    pg.evaluate("document.querySelectorAll('.fx-sheet.open').forEach(s=>{const x=s.querySelector('.fx-close'); if(x) x.click();})"); pg.wait_for_timeout(300)
    return b, pg, errs
def theme(pg, t): pg.evaluate("(t) => { const h = document.documentElement; h.classList.remove('theme-light','theme-sepia'); if (t !== 'dark') h.classList.add('theme-' + t); }", t); pg.wait_for_timeout(200)
R = "(() => { const t = document.querySelector('.bt-toast'); if (!t || t.hidden) return null; const r = t.getBoundingClientRect(), cs = getComputedStyle(t); return { top: r.top, bottom: r.bottom, l: r.left, r: r.right, w: r.width, op: +cs.opacity, txt: t.textContent, cls: t.className, gap: innerHeight - r.bottom, vw: innerWidth }; })()"
with sync_playwright() as p:
    # ---- 390 phone ----
    b, pg, errs = ctxpage(p, 390, 844, True)
    # routes: every old entry point lands in the one component
    for js, want in (("window.bibleyToast('Saved')", "Saved"), ("window.BibleyFX.ui.toast('Copied \u2713')", "Copied"), ("document.getElementById('pwaToast') && window.bibleyToast('Friend added')", "Friend added")):
        pg.evaluate(js); pg.wait_for_timeout(420); r = pg.evaluate(R)
        ok(r and r["txt"] == want and r["op"] > 0.95, "routes to the shared toast: %s -> %s" % (js, r and r["txt"]))
    ok(pg.locator(".bt-toast").count() == 1, "only one toast element")
    ok(pg.evaluate("getComputedStyle(document.getElementById('pwaToast')).display") == "none", "old pwa toast never shows")
    ok(pg.evaluate("BibleyToast._guess('Couldn\\'t save your note')") == "error" and pg.evaluate("BibleyToast._guess('Role created')") == "success" and pg.evaluate("BibleyToast._guess('Bibley is reading')") == "info", "type guess")
    for th in ("dark", "light", "sepia"):
        theme(pg, th)
        pg.evaluate("BibleyToast.show('You and Ray are now friends', { type: 'success', ms: 60000 })"); pg.wait_for_timeout(450)
        r = pg.evaluate(R)
        dock = pg.evaluate("(() => { const d = [...document.querySelectorAll('.fx-dock')].find(x => x.offsetParent); return d ? d.getBoundingClientRect().top : null; })()")
        ok(dock is None or r["bottom"] <= dock - 4, th + ": above the reader dock (toast %s, dock %s)" % (r["bottom"], dock))
        ok(r["gap"] >= 15 and abs((r["l"] + r["r"]) / 2 - r["vw"] / 2) < 2, th + ": centered, clear of the bottom " + str(r))
        pg.screenshot(path=os.path.join(SHOTS, "toast-w390-%s-success.png" % th))
        if th in ("dark", "light"):
            pg.evaluate("BibleyToast.show('Couldn\\'t send. Check your connection.', { ms: 60000 })"); pg.wait_for_timeout(450)
            ok("bt-error" in pg.evaluate(R)["cls"], th + ": error style"); pg.screenshot(path=os.path.join(SHOTS, "toast-w390-%s-error.png" % th))
            pg.evaluate("BibleyToast.show('Moved to the KJV at John 3:16', { action: 'Undo', onAction: () => { window.__undo = 1 }, ms: 60000 })"); pg.wait_for_timeout(450)
            pg.screenshot(path=os.path.join(SHOTS, "toast-w390-%s-action.png" % th))
    theme(pg, "dark")
    pg.evaluate("BibleyToast.show('Moved to the KJV at John 3:16', { action: 'Undo', onAction: () => { window.__undo = 1 }, ms: 60000 })"); pg.wait_for_timeout(450)
    pg.click(".bt-act"); pg.wait_for_timeout(400)
    ok(pg.evaluate("window.__undo") == 1 and pg.evaluate(R) is None, "action button runs and dismisses")
    # auto hide ~2.6s
    pg.evaluate("BibleyToast.show('Saved')"); pg.wait_for_timeout(1800); a = pg.evaluate(R); pg.wait_for_timeout(1400); z = pg.evaluate(R)
    ok(a is not None and z is None, "stays ~2.5 s then goes")
    # tap to dismiss
    pg.evaluate("BibleyToast.show('Tap me', { ms: 60000 })"); pg.wait_for_timeout(400); pg.click(".bt-toast"); pg.wait_for_timeout(420)
    ok(pg.evaluate(R) is None, "tap dismisses")
    # swipe down to dismiss
    pg.evaluate("BibleyToast.show('Swipe me', { ms: 60000 })"); pg.wait_for_timeout(400); r = pg.evaluate(R)
    x, y = (r["l"] + r["r"]) / 2, (r["top"] + r["bottom"]) / 2
    pg.evaluate("""([x, y]) => { const t = document.querySelector('.bt-toast'); const ev = (n, yy) => t.dispatchEvent(new PointerEvent(n, { bubbles: true, pointerId: 5, pointerType: 'touch', clientX: x, clientY: yy }));
      ev('pointerdown', y); ev('pointermove', y + 20); ev('pointermove', y + 45); ev('pointerup', y + 45); }""", [x, y]); pg.wait_for_timeout(420)
    ok(pg.evaluate(R) is None, "swipe down dismisses")
    # Fellowship: above the composer
    pg.evaluate("window.BibleyFellowship.open()"); pg.wait_for_timeout(800)
    pg.click(".bf-rail [data-act='server'][data-id='" + K + "']"); pg.wait_for_timeout(900)
    ch = pg.locator(".bf-list .bf-chan").first
    if ch.is_visible(): ch.click(); pg.wait_for_timeout(1300)
    comp = pg.evaluate("(() => { const c = [...document.querySelectorAll('.bf-composer')].find(x => x.offsetParent); return c ? c.getBoundingClientRect().top : null; })()")
    pg.evaluate("BibleyToast.show('Role created', { ms: 60000 })"); pg.wait_for_timeout(450); r = pg.evaluate(R)
    ok(comp is not None and r["bottom"] <= comp - 4, "Fellowship: toast sits above the composer (toast bottom %s, composer top %s)" % (r and r["bottom"], comp))
    pg.screenshot(path=os.path.join(SHOTS, "toast-w390-dark-fellowship-composer.png"))
    theme(pg, "light"); pg.evaluate("BibleyToast.show('You and Ray are now friends', { type: 'success', ms: 60000 })"); pg.wait_for_timeout(450)
    pg.screenshot(path=os.path.join(SHOTS, "toast-w390-light-fellowship-composer.png")); theme(pg, "dark")
    ok(not errs, "390: no page errors " + json.dumps(errs[:3]))
    b.close()
    # ---- reduced motion: fade only (no transform travel) ----
    b, pg, errs = ctxpage(p, 390, 844, True, reduced=True)
    tf = pg.evaluate("(() => { BibleyToast.show('Saved', { ms: 60000 }); const t = document.querySelector('.bt-toast'); return getComputedStyle(t).transform; })()")
    ok(tf in ("matrix(1, 0, 0, 1, -%s, 0)" % "", ) or tf.endswith(", 0)"), "reduced motion: no vertical travel (%s)" % tf)
    b.close()
    # ---- 900 desktop ----
    b, pg, errs = ctxpage(p, 900, 820, False)
    pg.evaluate("BibleyToast.show('A much longer message to check the width stays calm on a wide screen and wraps instead of stretching right across it', { ms: 60000 })"); pg.wait_for_timeout(450)
    r = pg.evaluate(R); ok(r["w"] <= 421, "900: max width ~420 (%s)" % r["w"])
    pg.screenshot(path=os.path.join(SHOTS, "toast-w900-dark.png"))
    b.close()
print(("FAILED " if failed else "ok ") + str(passed) + " passed, " + str(failed) + " failed")
sys.exit(1 if failed else 0)
