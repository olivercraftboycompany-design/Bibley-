"""10.11.7 call notebook through the real UI against tests/fs-local-server.mjs: the call bar's Notebook button makes one shared
page for the call; on a wide screen it opens as a side panel next to the call and edits live (another person's edit arrives,
ours reaches the Worker); the call's chat gets a "Call notebook" message; Settings > Calls "Call notebook opens as: Pill at the
bottom" opens it in the Notebook with the call as the pill instead; on a phone it always opens in the Notebook with the pill,
and tapping the pill returns to the call. The page stays after the call.
    python3 tests/call-notebook-ui.py [--shots DIR]
"""
import json, sys, time, urllib.request
from playwright.sync_api import sync_playwright
APP = "http://localhost:8765/"
SHOTS = sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else None
SEED = json.load(open("/tmp/fs-seed.json")); API = SEED["base"]
op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def as_(who, method, path, body=None):
    req = urllib.request.Request(API + "/__as/" + who + "/" + method + path, data=json.dumps(body if body is not None else {}).encode() if method != "GET" else None, method="POST" if method != "GET" else "GET", headers={"Content-Type": "application/json"})
    return json.load(op.open(req))
passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print("FAIL " + m)
def person(b, who, mobile, theme="sepia"):
    ctx = b.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900}, device_scale_factor=2 if mobile else 1, service_workers="block", is_mobile=mobile, has_touch=mobile, permissions=["microphone", "camera"])
    acc = {"token": SEED["tokens"][who]["token"], "user": SEED["tokens"][who]["user"], "srv": "cf", "auto": True, "since": 1}
    ctx.add_init_script("try{localStorage.setItem('bibley_seen_version','10.10.20');localStorage.setItem('bibley_welcome_prefs_v1','{\"enabled\":false}');localStorage.setItem('bibley_planquiz_v1','{\"auto\":\"existing\",\"seen\":\"2026-01-01\"}');localStorage.setItem('bibley_account_v1',%s);localStorage.setItem('bibley_fellowship_v1','{\"on\":1}');localStorage.setItem('bibley_prefs_v1',%s);}catch(e){}" % (json.dumps(json.dumps(acc)), json.dumps(json.dumps({"theme": theme}))))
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
    pg.goto(APP, wait_until="load"); pg.wait_for_function("!!window.BibleyFellowship && !!window.BibleyStudyNB", timeout=20000); pg.wait_for_timeout(2200)
    pg.evaluate("t=>{const r=document.documentElement;r.classList.toggle('theme-sepia',t==='sepia');}", theme)
    pg.keyboard.press("Escape"); pg.evaluate("document.querySelectorAll('.fx-sheet.open').forEach(s=>{const x=s.querySelector('[aria-label=Close],.fx-x,.x'); if(x) x.click();})"); pg.wait_for_timeout(300)
    return ctx, pg, errs
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
    for mobile in (False, True):
        tag = "phone" if mobile else "desktop"
        ctx, pg, errs = person(b, "oliver", mobile)
        c = as_("boris", "POST", "/api/fs/calls", {"type": "friend", "id": "oliver"})
        pg.evaluate("window.BibleyFellowship._poll()"); pg.wait_for_timeout(1400)
        pg.click(".bf-ring .bf-ring-yes"); pg.wait_for_timeout(1800)
        ok(pg.locator(".bf-main .bf-cbar [data-act='callnote']").count() == 1, tag + ": the call bar has a Notebook button")
        pg.click(".bf-main .bf-cbar [data-act='callnote']"); pg.wait_for_timeout(1800)
        cur = as_("boris", "GET", "/api/fs/calls/current")["call"]
        nid = cur and cur.get("noteId")
        ok(bool(nid), tag + ": the call has a notebook page on the Worker")
        if not mobile:
            ok(pg.locator(".bf-callnb:not([hidden]) .bf-editor[data-lv=call] .bf-note-body").count() == 1 and pg.evaluate("window.BibleyFellowship._state.view.type") == "call", tag + ": wide screen: it opens as a side panel next to the call")
            sb = pg.locator(".bf-callnb").bounding_box(); mb = pg.locator(".bf-main").bounding_box()
            ok(sb and mb and sb["x"] >= mb["x"] + mb["width"] - 2 and sb["width"] >= 300, tag + ": the panel sits beside the call view")
            pg.click(".bf-callnb .bf-note-body"); pg.keyboard.type("Prayer list: Anna's mother.", delay=10); pg.wait_for_timeout(2200)
            ok("Prayer list" in as_("boris", "GET", "/api/fs/notes/" + nid)["body"], tag + ": typing in the panel reaches everyone (Worker)")
            n = as_("boris", "GET", "/api/fs/notes/" + nid)
            as_("boris", "POST", "/api/fs/notes/" + nid + "/live", {"v": n["version"], "base": n["version"], "title": n["title"], "body": n["body"] + "\nBoris: Romans 12 next week.", "caret": [len(n["body"]) + 5, len(n["body"]) + 5], "typing": True})
            pg.wait_for_timeout(2200)
            ok("Romans 12 next week" in pg.input_value(".bf-callnb .bf-note-body") and "Prayer list" in pg.input_value(".bf-callnb .bf-note-body"), tag + ": another person's edit arrives in the panel")
            ok("Boris" in pg.inner_text(".bf-callnb .bf-note-peers"), tag + ": the panel shows Boris on the page")
            pg.mouse.move(10, 10)
            if SHOTS: pg.screenshot(path=SHOTS + "/collab-call-notebook-desktop.png")
            # the button again closes the panel
            pg.click(".bf-main .bf-cbar [data-act='callnote']"); pg.wait_for_timeout(400)
            ok(pg.locator(".bf-callnb:not([hidden])").count() == 0, tag + ": the Notebook button closes the side panel")
            # setting: pill at the bottom
            pg.evaluate("window.BibleyFellowship._sheet()"); pg.wait_for_timeout(500)
            ok(pg.locator(".bf-set-sheet [data-sp='nbmode']").count() == 1 and "Side panel" in pg.inner_text(".bf-set-sheet [data-sp='nbmode']"), tag + ": Settings > Calls has 'Call notebook opens as: Side panel'")
            pg.click(".bf-set-sheet [data-sp='nbmode']"); pg.wait_for_timeout(250); pg.click(".bf-set-sheet [data-sp='set:nbMode:pill']"); pg.wait_for_timeout(250)
            ok("Pill at the bottom" in pg.inner_text(".bf-set-sheet [data-sp='nbmode']"), tag + ": the setting changes to Pill at the bottom")
            pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
            pg.click(".bf-main .bf-cbar [data-act='callnote']"); pg.wait_for_timeout(1800)
        ok(pg.evaluate("window.BibleyStudyNB.isOpen() && window.BibleyStudyNB.sharedId()") == nid, tag + ": " + ("pill mode" if not mobile else "phone") + ": the call notebook opens in the Notebook")
        ok(pg.locator(".bf-pillbar:not([hidden])").count() == 1 and pg.evaluate("window.BibleyFellowship.inCall()"), tag + ": the call keeps going as the pill")
        pb = pg.locator(".bf-pillbar").bounding_box()
        ok(pg.evaluate("(([x,y])=>{const e=document.elementFromPoint(x,y);return !!(e&&e.closest('.bf-pillbar'))})(%s)" % json.dumps([pb["x"] + pb["width"] / 2, pb["y"] + pb["height"] / 2])), tag + ": the pill floats above the Notebook")
        if "Prayer list" in as_("boris", "GET", "/api/fs/notes/" + nid)["body"]:
            ok("Prayer list" in pg.evaluate("(document.querySelector('.snbx .snb-ta')||{}).value||''"), tag + ": the Notebook shows the call page's text")
        if SHOTS and mobile: pg.screenshot(path=SHOTS + "/collab-call-notebook-phone.png")
        pg.locator(".bf-pillbar .bc-bar-txt").click(); pg.wait_for_timeout(1200)
        ok(not pg.evaluate("window.BibleyStudyNB.isOpen()") and pg.evaluate("window.BibleyFellowship._state.view.type") == "call", tag + ": tapping the pill returns to the call")
        # the chat has the call notebook message, and the page stays after the call
        dm = as_("boris", "POST", "/api/fs/chats/direct", {"username": "oliver"})
        msgs = as_("boris", "GET", "/api/fs/chats/" + dm["id"])["messages"]
        ok(any((m.get("att") or {}).get("id") == nid and (m.get("att") or {}).get("call") for m in msgs), tag + ": the chat gets a 'Call notebook' message with the page")
        pg.evaluate("window.BibleyFellowship.hangUp()"); pg.wait_for_timeout(800)
        as_("boris", "POST", "/api/fs/calls/" + c["id"] + "/leave", {})
        ok(as_("oliver", "GET", "/api/fs/notes/" + nid).get("id") == nid, tag + ": the call notebook stays after the call")
        ok(not errs, tag + ": no page errors " + json.dumps(errs)[:300])
        ctx.close()
    b.close()
print(("ok " if not failed else "FAILED ") + str(passed) + " passed, " + str(failed) + " failed")
sys.exit(1 if failed else 0)
