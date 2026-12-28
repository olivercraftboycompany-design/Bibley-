"""2026-12-28 Server Settings layout (Fellowship) against tests/fs-local-server.mjs (real Worker on local SQLite, no live D1).
Oliver (owner) opens Server Settings at 360 / 390 / 900 wide in dark, sepia and light themes and checks that the section
cards never overlap, are evenly spaced, the Save Changes button is a full-width primary, and a toast keeps clear of the bottom.
    /workspace/work/with-servers.sh python3 tests/server-settings-ui.py     (TAG=before|after, SHOTS=dir)
"""
import json, os, sys
from playwright.sync_api import sync_playwright

APP = "http://localhost:8765/"
SEED = json.load(open("/tmp/fs-seed.json")); API = SEED["base"]
SHOTS = os.environ.get("SHOTS", "/workspace/work/shots/server-settings-fix"); os.makedirs(SHOTS, exist_ok=True)
TAG = os.environ.get("TAG", "after")
K = SEED["servers"]["open"]
passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print("FAIL " + m)

GEOM = """() => {
  const body = document.querySelector('.bf-main .bf-srvset'); if (!body) return null;
  const els = [...body.querySelectorAll('.bf-fsec')].filter(s => s.offsetParent && s.getBoundingClientRect().height > 0);
  const secs = els.map(s => { const r = s.getBoundingClientRect(); return { t: r.top, b: r.bottom, p: s.parentElement, h: (s.querySelector('.bf-fh') || {}).textContent || s.className }; });
  const gaps = [], cross = []; for (let i = 1; i < secs.length; i++) (secs[i].p === secs[i - 1].p ? gaps : cross).push(Math.round(secs[i].t - secs[i - 1].b));
  const f = body.querySelector('form[data-form=srvsettings]'); if (f && f.nextElementSibling) cross.push(Math.round(f.nextElementSibling.getBoundingClientRect().top - f.querySelector('.bf-saverow, .bf-session, .bf-btnrow').getBoundingClientRect().bottom));
  const save = body.querySelector('form[data-form=srvsettings] button[type=submit]'); let sv = null;
  if (save) { const r = save.getBoundingClientRect(), cs = getComputedStyle(save); sv = { w: Math.round(r.width), h: Math.round(r.height), bg: cs.backgroundColor, fg: cs.color, disabled: save.disabled, col: Math.round(save.closest('form').getBoundingClientRect().width) }; }
  return { gaps, cross, save: sv, sw: document.documentElement.scrollWidth, iw: window.innerWidth };
}"""

def run(p, w, h, mob, themes):
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": w, "height": h}, service_workers="block", is_mobile=mob, has_touch=mob, device_scale_factor=2)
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
    pg.goto(APP, wait_until="load"); pg.wait_for_function("!!window.BibleyFellowship", timeout=20000); pg.wait_for_timeout(2400)
    pg.keyboard.press("Escape")
    pg.evaluate("document.querySelectorAll('.fx-sheet.open').forEach(s=>{const x=s.querySelector('.fx-close'); if(x) x.click();})"); pg.wait_for_timeout(300)
    pg.evaluate("window.BibleyFellowship.open()"); pg.wait_for_timeout(800)
    pg.click(".bf-rail [data-act='server'][data-id='" + K + "']"); pg.wait_for_timeout(900)
    pg.click(".bf-sidehead [data-act='srvmenu']"); pg.wait_for_timeout(300)
    pg.click(".bf-menu [data-act='srvsettings']"); pg.wait_for_timeout(1500)
    pg.wait_for_selector(".bf-main .bf-srvset")
    for th in themes:
        pg.evaluate("(t) => { const h = document.documentElement; h.classList.remove('theme-light','theme-sepia','theme-dark'); if (t !== 'dark') h.classList.add('theme-' + t); }", th); pg.wait_for_timeout(300)
        pg.evaluate("document.querySelector('.bf-main .bf-srvset').scrollTop = 0"); pg.wait_for_timeout(150)
        name = "%s-w%d-%s" % (TAG, w, th)
        pg.screenshot(path=os.path.join(SHOTS, name + "-top.png"))
        g = pg.evaluate(GEOM)
        print(name, "gaps", g["gaps"], "save->next", g["cross"], "save", g["save"])
        ok(all(x >= 12 for x in g["gaps"] + g["cross"]), name + ": no overlap / gaps >= 12 " + str(g["gaps"] + g["cross"]))
        ok(len(set(g["gaps"])) <= 1, name + ": consistent gaps " + str(g["gaps"]))
        ok(g["sw"] <= g["iw"] + 1, name + ": no sideways scroll")
        if g["save"]: ok(abs(g["save"]["w"] - g["save"]["col"]) <= 2, name + ": Save full width of column")
        # scroll to roles and show a toast
        pg.evaluate("document.querySelector('.bf-main .bf-fsec .bf-roles').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
        pg.evaluate("window.bibleyToast('Role created', 60000)"); pg.wait_for_timeout(400)
        pg.screenshot(path=os.path.join(SHOTS, name + "-roles-toast.png"))
        t = pg.evaluate("(() => { const r = (document.querySelector('.bt-toast') || document.getElementById('pwaToast')).getBoundingClientRect(); return { b: Math.round(innerHeight - r.bottom), h: Math.round(r.height) }; })()")
        ok(t["b"] >= 16, name + ": toast clear of the bottom edge " + str(t))
        pg.evaluate("window.bibleyToast('', 1)"); pg.wait_for_timeout(100)
        pg.evaluate("const b = document.querySelector('.bf-main .bf-srvset'); b.scrollTop = b.scrollHeight"); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, name + "-bottom.png"))
    # dirty-state: Save enabled after an edit (only once, dark)
    if TAG == "after":
        pg.evaluate("document.querySelector('.bf-main .bf-srvset').scrollTop = 0")
        d0 = pg.evaluate("document.querySelector('form[data-form=srvsettings] button[type=submit]').disabled")
        pg.fill("form[data-form=srvsettings] input[name=about]", "Changed about " + str(w)); pg.wait_for_timeout(150)
        d1 = pg.evaluate("document.querySelector('form[data-form=srvsettings] button[type=submit]').disabled")
        ok(d0 and not d1, "w%d: Save dimmed until something changes (%s -> %s)" % (w, d0, d1))
        pg.screenshot(path=os.path.join(SHOTS, "%s-w%d-dirty.png" % (TAG, w)))
        pg.click("form[data-form=srvsettings] button[type=submit]"); pg.wait_for_timeout(1500)
        pg.screenshot(path=os.path.join(SHOTS, "%s-w%d-saved.png" % (TAG, w)))
        st = pg.locator(".bf-main .bf-srvset .bf-status").all_inner_texts()
        print("after save status:", st)
        d2 = pg.evaluate("(document.querySelector('form[data-form=srvsettings] button[type=submit]')||{}).disabled")
        ok(d2, "w%d: Save dimmed again after saving" % w)
    ok(not errs, "w%d: no page errors %s" % (w, json.dumps(errs[:3])))
    b.close()

with sync_playwright() as p:
    run(p, 390, 844, True, ("dark", "sepia", "light"))
    run(p, 360, 760, True, ("dark", "sepia", "light"))
    run(p, 900, 820, False, ("dark", "sepia", "light"))
print(("FAILED " if failed else "ok ") + str(passed) + " passed, " + str(failed) + " failed")
sys.exit(1 if failed else 0)
