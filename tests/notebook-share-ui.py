"""10.11.7 Notebook sharing and live co-editing through the real UI, two people at once, against tests/fs-local-server.mjs:
Oliver writes a Notebook page and shares it with Ray from the page's Share button; Ray gets a chat message
("Oliver shared a note: ...") with Open in Notebook; both edit the same page at the same time and each sees the other's text,
presence ("Ray is here"), and the merged text is what the Worker holds (saved for everyone). Also the Fellowship
Shared Note view edits live with the Notebook, and a remote caret is drawn there.

    bash restart (fs-local-server on 8787, static on 8765), then: python3 tests/notebook-share-ui.py [--shots DIR]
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
    ctx = b.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1280, "height": 860}, device_scale_factor=2, service_workers="block", is_mobile=mobile, has_touch=mobile)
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
def body(pg): return pg.evaluate("(document.querySelector('.snbx .snb-ta')||{}).value||''")
def type_end(pg, text):
    ed = pg.locator(".snbx .snb-wys")
    if ed.count() and ed.is_visible(): ed.click(); pg.keyboard.press("Control+End")
    else: pg.click(".snbx .snb-ta"); pg.keyboard.press("Control+End")
    pg.keyboard.type(text, delay=15)
uniq = str(int(time.time()) % 100000)
title = "Romans 8 page " + uniq
with sync_playwright() as p:
    b = p.chromium.launch()
    for mobile in (False, True):
        tag = "phone" if mobile else "desktop"; T = title + (" p" if mobile else " d")
        co, po, eo = person(b, "oliver", mobile); cr, pr, er = person(b, "ray", mobile)
        # Oliver writes a page in the Notebook and shares it with Ray
        po.evaluate("([t])=>window.BibleyStudyNB.openWritingDraft({title:t, body:'## Notes\\nThere is therefore now no condemnation.'}, [])", [T]); po.wait_for_timeout(700)
        ok(po.locator(".snbx [data-a='share-live']").count() == 1, tag + ": the page has a Share button")
        po.click(".snbx [data-a='share-live']"); po.wait_for_selector(".snbx-share input[name=u][value=ray]")
        ok(po.locator(".snbx-share input[name=u]").count() >= 1 and po.locator(".snbx-share input[name=g]").count() == 0, tag + ": the share dialog lists friends and no group chats (retired)")
        po.check(".snbx-share input[name=u][value=ray]")
        if SHOTS and not mobile: po.wait_for_timeout(200); po.screenshot(path=SHOTS + "/collab-notebook-share.png")
        po.click(".snbx-share button[type=submit]"); po.wait_for_timeout(1500)
        ok(po.locator(".snbx-livebar").count() == 1 and po.locator(".snbx [data-a='share-live'][aria-pressed='true']").count() == 1, tag + ": after sharing the page shows the live bar")
        sid = po.evaluate("window.BibleyStudyNB.sharedId()")
        ok(bool(sid) and as_("ray", "GET", "/api/fs/notes/" + sid)["title"] == T, tag + ": Ray can read the shared page on the Worker")
        # Ray gets a message with Open in Notebook
        pr.evaluate("window.BibleyFellowship.open()"); pr.wait_for_timeout(1000)
        pr.locator(".bf-list .bf-chatrow:has(.bf-row-t:text-is('Oliver'))").first.click(); pr.wait_for_timeout(1200)
        card = pr.locator(".bf-stream .bf-notecard", has_text=T)
        ok(card.count() == 1 and pr.locator(".bf-stream .bf-msg-t", has_text="Oliver shared a note: " + T).count() == 1, tag + ": Ray's chat shows 'Oliver shared a note' with the note")
        if SHOTS and mobile: card.scroll_into_view_if_needed(); pr.wait_for_timeout(200); pr.screenshot(path=SHOTS + "/collab-note-message.png")
        card.locator("[data-act='opennb']").click(); pr.wait_for_timeout(1800)
        ok(pr.evaluate("window.BibleyStudyNB.isOpen() && window.BibleyStudyNB.sharedId()") == sid and "no condemnation" in body(pr), tag + ": Open in Notebook opens the page in Ray's Notebook")
        ok(not pr.evaluate("window.BibleyFellowship.isOpen()"), tag + ": Fellowship steps aside for the Notebook")
        # both type at once
        type_end(po, " Oliver line.")
        type_end(pr, " Ray line.")
        for i in range(40):
            if "Oliver line." in body(pr) and "Ray line." in body(po) and body(po) == body(pr): break
            po.wait_for_timeout(250)
        ok("Oliver line." in body(pr) and "Ray line." in body(po) and body(po) == body(pr), tag + ": both edits reach both people and they match: " + json.dumps(body(po)[-60:]) + " / " + json.dumps(body(pr)[-60:]))
        po.wait_for_timeout(1500)
        srv = as_("ray", "GET", "/api/fs/notes/" + sid)["body"]
        ok(srv.rstrip() == body(po).rstrip(), tag + ": the Worker holds the merged page (saved for everyone)")
        ok("Ray" in po.inner_text(".snbx-live-peers") and "Oliver" in pr.inner_text(".snbx-live-peers"), tag + ": each sees the other on the page")
        ok("Saved for everyone" in po.inner_text(".snbx-live-st"), tag + ": status says saved for everyone")
        # the page is kept on the device too
        ok(po.evaluate("(JSON.parse(localStorage.getItem('bibley_nb_v1_notes'))||[]).some(n=>n.shared&&n.shared.id===%s&&n.body.includes('Ray line.'))" % json.dumps(sid)), tag + ": Oliver's device saved the merged page")
        if SHOTS and not mobile:
            pr.click(".snbx .snb-wys") if pr.locator(".snbx .snb-wys").count() else None
            pr.keyboard.type(" typing", delay=40); po.wait_for_timeout(900)
            po.screenshot(path="/tmp/live-o.png"); pr.screenshot(path="/tmp/live-r.png")
        # Fellowship's Shared Note view edits live alongside the Notebook and draws Ray's caret
        if not mobile:
            pr.wait_for_timeout(300)
            po.evaluate("window.BibleyStudyNB.close()"); po.evaluate("window.BibleyFellowship.open('notes')"); po.wait_for_timeout(900)
            po.evaluate("id=>document.querySelector('.bf-list [data-act=note][data-id=\"'+id+'\"]').click()", sid); po.wait_for_timeout(1800)
            po.click(".bf-editor[data-lv=note] .bf-note-body"); po.keyboard.press("Control+End"); po.keyboard.type(" From Fellowship.", delay=10)
            for i in range(30):
                if "From Fellowship." in body(pr): break
                po.wait_for_timeout(250)
            ok("From Fellowship." in body(pr), tag + ": the Fellowship note view and the Notebook edit the same page live")
            type_end(pr, " back"); po.wait_for_timeout(2200)
            ok(po.locator(".bf-editor[data-lv=note] .bf-rcaret").count() == 1 and "Ray" in po.inner_text(".bf-editor[data-lv=note] .bf-note-peers"), tag + ": Ray's caret and presence show in the Fellowship editor")
            ok("back" in po.input_value(".bf-editor[data-lv=note] .bf-note-body"), tag + ": Ray's typing arrives in the Fellowship editor")
        ok(not eo and not er, tag + ": no page errors " + json.dumps(eo + er)[:300])
        co.close(); cr.close()
    b.close()
if SHOTS:
    from PIL import Image
    a, c = Image.open("/tmp/live-o.png"), Image.open("/tmp/live-r.png")
    w = Image.new("RGB", (a.width + c.width + 24, max(a.height, c.height)), (40, 30, 20)); w.paste(a, (0, 0)); w.paste(c, (a.width + 24, 0))
    w = w.resize((w.width // 2, w.height // 2)); w.save(SHOTS + "/collab-notebook-live.png")
print(("ok " if not failed else "FAILED ") + str(passed) + " passed, " + str(failed) + " failed")
sys.exit(1 if failed else 0)
