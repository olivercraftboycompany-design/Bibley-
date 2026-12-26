"""2026-12-26 premade profile pictures through the real UI against tests/fs-local-server.mjs (the real Worker on local SQLite).
Oliver opens Fellowship > My Account at 390x844 in the dark and light themes: "Choose a picture" shows Initials + 24 pictures
(every image loads), Initials checked to start; one tap on Dove saves it (check moves, "Picture saved.", the Worker has
preset:dove, the profile card and the bottom profile bar show the dove); a failed save puts the old choice back and says why;
Remove picture goes back to initials. At 360x740 the grid fits with no sideways scroll and every tile is at least 44px.
Ray picks the Lamb (through the API); Oliver sees the lamb beside Ray on the Friends list and in their chat. No page errors.
Screenshots: SHOTS (default tests/out): avatars-picker-390-dark.png, avatars-picker-390-light.png, avatars-friends.png, avatars-chat.png.

    (PORT=8787 SEED_OUT=/tmp/fs-seed.json node tests/fs-local-server.mjs &) ; (python3 -m http.server 8765 &)
    python3 tests/avatars-ui.py [app_url]        (restart fs-local-server before each run)
"""
import json, os, sys, urllib.request
from playwright.sync_api import sync_playwright

APP = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8765/")
SEED = json.load(open("/tmp/fs-seed.json")); API = SEED["base"]
op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def as_(who, method, path, body=None):
    req = urllib.request.Request(API + "/__as/" + who + "/" + method + path, data=json.dumps(body if body is not None else {}).encode() if method != "GET" else None,
                                 method="POST" if method != "GET" else "GET", headers={"Content-Type": "application/json"})
    return json.load(op.open(req))
passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1; print("ok   " + m)
    else: failed += 1; print("FAIL " + m)
SHOTS = os.environ.get("SHOTS", "tests/out")
os.makedirs(SHOTS, exist_ok=True)

def person(b, who, w=390, h=844, theme="dark"):
    ctx = b.new_context(viewport={"width": w, "height": h}, service_workers="block", is_mobile=True, has_touch=True, device_scale_factor=2)
    t = SEED["tokens"][who]
    acc = {"token": t["token"], "user": t["user"], "srv": "cf", "auto": True, "since": 1}
    ctx.add_init_script("try{localStorage.setItem('bibley_seen_version','10.10.20');localStorage.setItem('bibley_account_v1',%s);localStorage.setItem('bibley_fellowship_v1','{\"on\":1}');"
                        "localStorage.setItem('bibley_prefs_v1',JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('bibley_prefs_v1')||'{}'),{theme:%s})));"
                        "localStorage.setItem('bibley_apk_pill_dismissed','1');localStorage.setItem('bibley_install_dismissed_v1','1');}catch(e){}" % (json.dumps(json.dumps(acc)), json.dumps(theme)))
    state = {"failPatch": False}
    def route(r):
        u = r.request.url
        if u.startswith("https://bibley-api.bibley.workers.dev"):
            if "/api/sync" in u: return r.abort()  # keep each run's theme: no Cloud Sync of settings between the runs
            if state["failPatch"] and r.request.method == "PATCH" and u.endswith("/api/fs/me"):
                return r.fulfill(status=500, content_type="application/json", body=json.dumps({"ok": False, "error": "Server error 500"}))
            try: r.fulfill(response=r.fetch(url=API + u[len("https://bibley-api.bibley.workers.dev"):]))
            except Exception: r.abort()
        elif u.startswith(APP.split("?")[0].rstrip("/")) or u.startswith("data:") or u.startswith("blob:"): r.continue_()
        else: r.fulfill(status=204, body="")
    ctx.route("**/*", route)
    pg = ctx.new_page(); errs = []; pg.set_default_timeout(8000)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(APP, wait_until="load"); pg.wait_for_function("!!window.BibleyFellowship && !!window.BibleyAvatars", timeout=25000); pg.wait_for_timeout(2500)
    pg.keyboard.press("Escape")
    pg.evaluate("document.querySelectorAll('.fx-sheet.open').forEach(s=>{const x=s.querySelector('[aria-label=Close],.fx-x,.x'); if(x) x.click();})"); pg.wait_for_timeout(300)
    return ctx, pg, errs, state

def open_account(pg):
    pg.evaluate("window.BibleyFellowship.open()"); pg.wait_for_timeout(1200)
    pg.locator('.bf-me .bf-me-id').click(); pg.wait_for_timeout(900)
    if not pg.locator(".bf-avpick-g").is_visible():
        pg.locator('[data-act="settings"][data-page="account"]:visible').first.click(); pg.wait_for_timeout(1500)
    pg.wait_for_selector(".bf-avpick-g", state="visible", timeout=8000)

def checked(pg):
    return pg.evaluate("[...document.querySelectorAll('.bf-avpick-t[aria-checked=\"true\"]')].map(t=>t.dataset.av)")

def no_overflow(pg):
    return pg.evaluate("""(()=>{const W=innerWidth, g=document.querySelector('.bf-avpick-g').getBoundingClientRect();
      const ts=[...document.querySelectorAll('.bf-avpick-t')].map(t=>t.getBoundingClientRect());
      return {doc: document.scrollingElement.scrollWidth <= W + 1, main: (()=>{const m=document.querySelector('.bf-main .bf-dbody')||document.querySelector('.bf-main'); return m.scrollWidth <= m.clientWidth + 1})(),
        inGrid: ts.every(r=>r.left >= g.left - 6 && r.right <= g.right + 6), inView: ts.every(r=>r.left >= 0 && r.right <= W), minTile: Math.min(...ts.map(r=>Math.min(r.width,r.height))),
        overlap: ts.some((a,i)=>ts.some((b,j)=>j>i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1))}})()""")

with sync_playwright() as p:
    br = p.chromium.launch()
    for theme in ["dark", "light"]:
        ctx, pg, errs, state = person(br, "oliver", theme=theme)
        open_account(pg)
        tiles = pg.locator(".bf-avpick-t")
        ok(tiles.count() == 25, theme + ": Initials + 24 pictures (" + str(tiles.count()) + ")")
        ok(pg.evaluate("[...document.querySelectorAll('.bf-avpick-t img')].every(i=>i.complete && i.naturalWidth>0)"), theme + ": every picture loads")
        ok(pg.get_attribute(".bf-avpick-g", "role") == "radiogroup" and pg.evaluate("[...document.querySelectorAll('.bf-avpick-t')].every(t=>t.getAttribute('role')==='radio' && t.getAttribute('aria-label'))"), theme + ": radiogroup with named radios")
        if theme == "dark":
            ok(checked(pg) == [""], "starts on Initials " + json.dumps(checked(pg)))
            ok(pg.locator(".bf-avpick-rm").is_hidden(), "Remove picture hidden while on initials")
            # one tap saves
            pg.locator('.bf-avpick-t[data-av="preset:dove"]').click(); pg.wait_for_timeout(1500)
            ok(checked(pg) == ["preset:dove"], "tap Dove: check moves to Dove")
            ok("Picture saved" in pg.inner_text(".bf-avpick-st"), "tap Dove: 'Picture saved.' (" + pg.inner_text(".bf-avpick-st") + ")")
            ok(as_("oliver", "GET", "/api/fs/me")["profile"]["avatar"] == "preset:dove", "tap Dove: Worker stored preset:dove")
            ok(pg.locator('.bf-profile-id .bf-av img[src="avatars/dove.svg"]').count() == 1, "profile card shows the dove")
            ok(pg.locator('.bf-me .bf-av img[src="avatars/dove.svg"]').count() >= 1 or pg.locator('.bf-set-id .bf-av img[src="avatars/dove.svg"]').count() >= 1 or pg.locator('.bf-side .bf-av img[src="avatars/dove.svg"]').count() >= 1, "my picture in the profile bar")
            ok(pg.locator(".bf-avpick-rm").is_visible(), "Remove picture shown once a picture is chosen")
            # failed save reverts
            state["failPatch"] = True
            pg.locator('.bf-avpick-t[data-av="preset:harp"]').click(); pg.wait_for_timeout(1500)
            ok(checked(pg) == ["preset:dove"], "failed save: back to Dove " + json.dumps(checked(pg)))
            ok("error" in pg.inner_text(".bf-avpick-st").lower() or "500" in pg.inner_text(".bf-avpick-st"), "failed save: says why (" + pg.inner_text(".bf-avpick-st") + ")")
            ok(pg.evaluate("BibleyAvatars.get('oliver')") == "preset:dove", "failed save: local cache back to Dove")
            state["failPatch"] = False
            pg.locator('.bf-avpick-t[data-av="preset:lion"]').click(); pg.wait_for_timeout(1500)
            ok(as_("oliver", "GET", "/api/fs/me")["profile"]["avatar"] == "preset:lion", "second tap: Lion saved")
            # remove
            pg.locator(".bf-avpick-rm").click(); pg.wait_for_timeout(1500)
            ok(checked(pg) == [""] and as_("oliver", "GET", "/api/fs/me")["profile"]["avatar"] == "", "Remove picture: back to initials")
            ok(pg.locator(".bf-profile-id .bf-av img").count() == 0 and pg.inner_text(".bf-profile-id .bf-av").strip() == "O", "profile card shows the initial again")
            pg.locator('.bf-avpick-t[data-av="preset:dove"]').click(); pg.wait_for_timeout(1500)
            # Initials tile also clears
            pg.locator('.bf-avpick-t[data-av=""]').click(); pg.wait_for_timeout(1500)
            ok(as_("oliver", "GET", "/api/fs/me")["profile"]["avatar"] == "", "Initials tile clears the picture")
        pg.locator('.bf-avpick-t[data-av="preset:dove"]').click(); pg.wait_for_timeout(1500)
        o = no_overflow(pg)
        ok(o["doc"] and o["main"] and o["inGrid"] and o["inView"] and not o["overlap"] and o["minTile"] >= 44, theme + " 390: grid fits, no overlap, tiles >= 44px " + json.dumps(o))
        pg.evaluate("document.querySelector('.bf-avpick').scrollIntoView({block:'start'})"); pg.wait_for_timeout(400)
        ok(pg.evaluate("document.documentElement.classList.contains('theme-light')") == (theme == "light"), theme + ": theme applied")
        pg.screenshot(path=SHOTS + "/avatars-picker-390-" + theme + ".png")
        ok(not errs, theme + ": no page errors " + json.dumps(errs[:3]))
        ctx.close()

    # 360px phone
    ctx, pg, errs, state = person(br, "oliver", 360, 740)
    open_account(pg)
    o = no_overflow(pg)
    ok(o["doc"] and o["main"] and o["inGrid"] and o["inView"] and not o["overlap"] and o["minTile"] >= 44, "360: grid fits, no overlap, tiles >= 44px " + json.dumps(o))
    pg.evaluate("document.querySelector('.bf-avpick').scrollIntoView({block:'start'})"); pg.wait_for_timeout(300)
    pg.screenshot(path=SHOTS + "/avatars-picker-360-dark.png")
    ok(not errs, "360: no page errors " + json.dumps(errs[:3]))
    ctx.close()

    # Ray picks the lamb; Oliver sees it on the Friends list and in their chat
    j = as_("ray", "PATCH", "/api/fs/me", {"avatar": "preset:lamb"}); ok(j["profile"]["avatar"] == "preset:lamb", "Ray picks the lamb")
    ctx, pg, errs, state = person(br, "oliver")
    pg.evaluate("window.BibleyFellowship.open()"); pg.wait_for_timeout(1500)
    pg.evaluate("window.BibleyFellowship._state && (window.BibleyFellowship._state.friendsFilter='all')")
    pg.locator('.bf-rail [data-sec="friends"]').first.click(); pg.wait_for_timeout(1800)
    ray_row = pg.locator('.bf-list .bf-friend:has(.bf-row-t:text-is("Ray"))')
    ok(ray_row.locator('img[src="avatars/lamb.svg"]').count() >= 1, "Friends list: Ray shows the lamb")
    other = pg.locator('.bf-list .bf-friend:has(.bf-row-t:text-is("Boris")) .bf-av')
    ok(other.count() >= 1 and other.first.locator("img").count() == 0 and other.first.inner_text().strip() == "B", "Friends list: Boris (no picture) keeps his initial")
    pg.screenshot(path=SHOTS + "/avatars-friends.png")
    pg.locator('.bf-rail [data-sec="home"]').first.click(); pg.wait_for_timeout(1500)
    row = pg.locator('.bf-list [data-act="chat"]:has-text("Ray"), .bf-list .bf-chatrow:has-text("Ray")').first
    ok(row.locator('img[src="avatars/lamb.svg"]').count() >= 1, "Messages list: Ray's chat shows the lamb")
    row.click(); pg.wait_for_timeout(2000)
    ok(pg.locator('.bf-main .bf-msg:not(.bf-me) img[src="avatars/lamb.svg"]').count() >= 1, "chat: Ray's messages show the lamb")
    pg.screenshot(path=SHOTS + "/avatars-chat.png")
    ok(not errs, "lists: no page errors " + json.dumps(errs[:3]))
    ctx.close()
    br.close()
print(("FAILED " if failed else "ok ") + str(passed) + " passed, " + str(failed) + " failed")
sys.exit(1 if failed else 0)
