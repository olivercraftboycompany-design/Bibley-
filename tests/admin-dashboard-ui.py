"""2026-12-25 admin dashboard (10.13), through the real UI against tests/fs-local-server.mjs (the real Worker on local SQLite).
Oliver is the admin. Ray and Anna ask Cloud AI questions first. Oliver opens Settings > Admin dashboard at 1440x900 and 390x844:
summary tiles (online now, DAU, WAU, MAU, total), everyone listed by last seen with online dot / last seen / days active / joined,
AI by person with the model used, and a per-person limits form. Oliver sets Ray to 1 request a day: Ray's next question is refused
(cap). Oliver blocks Anna: Anna is refused on every model. Reset to default lifts both. Bad input shows an error, saves nothing.
Ray (not an admin) gets "Admins only" and no dashboard; the Worker answers 403. No page errors, no sideways scrolling on the phone.

    (ADMIN_USERS=oliver FAKE_AI=1 PORT=8787 SEED_OUT=/tmp/fs-seed.json node tests/fs-local-server.mjs &) ; (python3 -m http.server 8765 &)
    python3 tests/admin-dashboard-ui.py [app_url]        (restart fs-local-server before each run)
"""
import json, os, sys, time, urllib.request
from playwright.sync_api import sync_playwright

APP = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8765/")
SEED = json.load(open("/tmp/fs-seed.json")); API = SEED["base"]
op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def as_(who, method, path, body=None):
    req = urllib.request.Request(API + "/__as/" + who + "/" + method + path, data=json.dumps(body if body is not None else {}).encode() if method != "GET" else None,
                                 method="POST" if method != "GET" else "GET", headers={"Content-Type": "application/json"})
    return json.load(op.open(req))
def raw(tok, method, path, body=None):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, method=method,
                                 headers={"Content-Type": "application/json", "Authorization": "Bearer " + tok})
    try: r = op.open(req); return r.status, json.load(r)
    except urllib.error.HTTPError as e: return e.code, json.load(e)
passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1; print("ok   " + m)
    else: failed += 1; print("FAIL " + m)
SHOTS = os.environ.get("SHOTS", "tests/out")
os.makedirs(SHOTS, exist_ok=True)
Q = lambda m: {"model": m, "context": "", "messages": [{"role": "user", "content": "What does Psalm 23 mean?"}], "chips": False}
ID = {k: v["user"]["id"] for k, v in SEED["tokens"].items()}

def person(b, who, mobile=False):
    ctx = b.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900}, service_workers="block", is_mobile=mobile, has_touch=mobile)
    t = SEED["tokens"][who]
    acc = {"token": t["token"], "user": t["user"], "srv": "cf", "auto": True, "since": 1}
    ctx.add_init_script("try{localStorage.setItem('bibley_seen_version','10.10.20');localStorage.setItem('bibley_account_v1',%s);}catch(e){}" % json.dumps(json.dumps(acc)))
    def route(r):
        u = r.request.url
        if u.startswith("https://bibley-api.bibley.workers.dev"):
            try: r.fulfill(response=r.fetch(url=API + u[len("https://bibley-api.bibley.workers.dev"):]))
            except Exception: r.abort()
        elif u.startswith(APP.split("?")[0].rstrip("/")) or u.startswith("data:") or u.startswith("blob:"): r.continue_()
        else: r.fulfill(status=204, body="")
    ctx.route("**/*", route)
    pg = ctx.new_page(); errs = []; pg.set_default_timeout(10000)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(APP, wait_until="load"); pg.wait_for_function("!!window.BibleyCloudAI && !!window.BibleyAPI && !!window.BibleyAPI.adminUsers", timeout=25000); pg.wait_for_timeout(2000)
    pg.keyboard.press("Escape")
    pg.evaluate("document.querySelectorAll('.fx-sheet.open').forEach(s=>{const x=s.querySelector('[aria-label=Close],.fx-x,.x'); if(x) x.click();})"); pg.wait_for_timeout(300)
    return ctx, pg, errs

def open_admin(pg):
    pg.evaluate("window.BibleyCloudAI.openAdmin()")
    pg.wait_for_selector(".bcl-adm .bad-u", timeout=15000); pg.wait_for_timeout(500)

def card(pg, who): return pg.locator('.bcl-adm .bad-u[data-id="%s"]' % ID[who])

# AI use first, so there is something to show
for who, m in [("ray", "bc4"), ("ray", "bc3"), ("ray", "bc4"), ("anna", "bc4")]:
    j = as_(who, "POST", "/api/ai/chat", Q(m)); ok(j.get("ok"), who + " asks " + m)

with sync_playwright() as p:
    b = p.chromium.launch()
    for mobile in (False, True):
        tag = "phone" if mobile else "desktop"
        ctx, pg, errs = person(b, "oliver", mobile)
        open_admin(pg)
        tiles = pg.eval_on_selector_all(".bcl-adm .bad-sum .bcl-tile", "e=>e.map(x=>x.querySelector('span').textContent+'='+x.querySelector('b').textContent)")
        ok(len(tiles) == 5 and any(t.startswith("Total users=6") for t in tiles) and any(t.startswith("Online now=") for t in tiles), tag + " summary tiles " + str(tiles))
        ok(any(t.startswith("Active today=") and int(t.split("=")[1]) >= 3 for t in tiles), tag + " DAU counts people who used the app today")
        rows = pg.eval_on_selector_all(".bcl-adm .bad-u", "e=>e.map(x=>x.querySelector('.bad-un small').textContent)")
        ok(len(rows) == 6, tag + " everyone listed: " + str(rows))
        order = ["@" + u["username"] for u in sorted(as_("oliver", "GET", "/api/admin/users")["users"], key=lambda u: -(u["last_seen_at"] or 0))]
        ok(rows == order, tag + " sorted by last seen: " + str(order))
        r = card(pg, "ray")
        ok(r.locator(".bad-on").count() == 1 and "Active today" in r.inner_text() and "Joined" in r.inner_text(), tag + " Ray online, active today, joined date")
        ok(("AI today: 4" if mobile else "AI today: 3") in r.inner_text().replace("\n", " "), tag + " Ray 3 AI requests today: " + r.locator(".bad-meta.ai").inner_text())
        ai_tbl = pg.locator(".bcl-adm .bad-ai").inner_text()
        ok("Bibley Cloud 4.0" in ai_tbl and "neurons today" in ai_tbl and "Ray" in ai_tbl and "Anna" in ai_tbl, tag + " AI by person shows Ray and the model")
        r.locator(".bad-uh").click(); pg.wait_for_timeout(300)
        x = r.locator(".bad-x")
        ok(x.is_visible() and "Bibley Cloud 4.0" in x.inner_text() and "Workers AI" in x.inner_text() and "Bibley Cloud 3.0" in x.inner_text(), tag + " Ray's models: Workers AI, 4.0 and 3.0")
        sw = pg.evaluate("(()=>{const s=document.querySelector('.bcl-adm .bmv-scroll'); return [s.scrollWidth, s.clientWidth]})()")
        ok(sw[0] <= sw[1] + 1, tag + " no sideways scroll " + str(sw))
        pg.screenshot(path=os.path.join(SHOTS, "admin-%s-ray.png" % tag), full_page=False)
        if not mobile:
            # bad input
            x.locator("input[name=daily_requests]").fill("-3"); x.locator("button[type=submit]").click(); pg.wait_for_timeout(300)
            ok(x.locator(".bmv-ferr").is_visible() and "whole number" in x.locator(".bmv-ferr").inner_text(), "bad input shows an error")
            ok(not as_("ray", "GET", "/api/ai/quota").get("custom_limit"), "bad input saved nothing")
            # 1 a day for Ray
            x.locator("input[name=daily_requests]").fill("3"); x.locator("button[type=submit]").click()
            pg.wait_for_function("(id)=>{const c=document.querySelector('.bcl-adm .bad-u[data-id=\"'+id+'\"]'); return c && c.querySelector('.bad-b.cus')}", arg=ID["ray"], timeout=8000)
            ok(card(pg, "ray").locator(".bad-x").is_visible(), "card stays open after saving")
            q = as_("ray", "GET", "/api/ai/quota"); ok(q["limit"] == 3 and q["remaining"] == 0, "Ray's limit is 3 now: " + str(q.get("limit")))
            st, j = raw(SEED["tokens"]["ray"]["token"], "POST", "/api/ai/chat", Q("bc4")); ok(st == 429 and j.get("code") == "cap", "Ray refused at once: %s %s" % (st, j.get("code")))
            st, j = raw(SEED["tokens"]["ray"]["token"], "POST", "/api/ai/chat", Q("bcl")); ok(st == 429 and j.get("code") == "cap", "Ray refused on Xeon too")
            # block Anna
            a = card(pg, "anna"); a.locator(".bad-uh").click(); a.locator("input[name=blocked]").check(); a.locator("button[type=submit]").click()
            pg.wait_for_function("(id)=>{const c=document.querySelector('.bcl-adm .bad-u[data-id=\"'+id+'\"]'); return c && c.querySelector('.bad-b.blk')}", arg=ID["anna"], timeout=8000)
            for m in ("bc4", "bc3", "bcl"):
                st, j = raw(SEED["tokens"]["anna"]["token"], "POST", "/api/ai/chat", Q(m)); ok(st == 403 and j.get("code") == "blocked", "Anna blocked on " + m)
            pg.screenshot(path=os.path.join(SHOTS, "admin-desktop-limits.png"), full_page=False)
            # reset both
            for who in ("anna", "ray"):
                c = card(pg, who)
                if not c.locator(".bad-x").is_visible(): c.locator(".bad-uh").click()
                c.locator("[data-reset]").click()
                pg.wait_for_function("(id)=>{const c=document.querySelector('.bcl-adm .bad-u[data-id=\"'+id+'\"]'); return c && !c.querySelector('.bad-b.blk,.bad-b.cus')}", arg=ID[who], timeout=8000)
            st, j = raw(SEED["tokens"]["anna"]["token"], "POST", "/api/ai/chat", Q("bc4")); ok(st == 200, "Anna back after reset")
            st, j = raw(SEED["tokens"]["ray"]["token"], "POST", "/api/ai/chat", Q("bc4")); ok(st == 200, "Ray back after reset")
        else:
            pg.screenshot(path=os.path.join(SHOTS, "admin-phone-top.png"), full_page=False)
        ok(not errs, tag + " no page errors " + str(errs[:3]))
        ctx.close()
    # not an admin
    ctx, pg, errs = person(b, "ray", True)
    pg.evaluate("void window.BibleyCloudAI.openAdmin()"); pg.wait_for_timeout(1500)
    ok(pg.locator(".bcl-adm").count() == 0 and "Admins only" in pg.inner_text("body"), "Ray gets 'Admins only', no dashboard")
    st, _ = raw(SEED["tokens"]["ray"]["token"], "GET", "/api/admin/users"); ok(st == 403, "Worker answers 403 to Ray")
    st, _ = raw(SEED["tokens"]["ray"]["token"], "POST", "/api/admin/users/" + ID["ray"] + "/limits", {"unlimited": True}); ok(st == 403, "Ray can't give himself unlimited")
    ok(not errs, "ray no page errors")
    ctx.close(); b.close()
print("admin-dashboard-ui: %d passed, %d failed" % (passed, failed))
sys.exit(1 if failed else 0)
