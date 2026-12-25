"""2026-12-25 "Currently on" + group chats retired, through the real UI against tests/fs-local-server.mjs (the real Worker on local SQLite).
Ray (A) reads Romans 8 and taps verse 28 in his browser; the reader reports it (POST /api/fs/reading). Oliver (B) sees "Romans 8:28"
under Ray on the Friends list and on the member list of a server they share ("Through the Bible"), at 1440x900 and 390x844; tapping
it closes Fellowship, opens Romans 8 in Oliver's own version (WEB) with verse 28 scrolled into view and pulsing (no saved highlight).
If Oliver's version can't give the chapter it opens in Ray's (KJV) instead. Ray turns "Share what I'm reading" off in Privacy and the
line disappears for Oliver. Group chats: an old group chat ("Lounge", seeded straight into the database) is not listed, New Message
has no group form, Share to Fellowship has no Group Chat section. No page errors.

    (PORT=8787 SEED_OUT=/tmp/fs-seed.json node tests/fs-local-server.mjs &) ; (python3 -m http.server 8765 &)
    python3 tests/currently-on-ui.py [app_url]        (restart fs-local-server before each run)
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
passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1; print("ok   " + m)
    else: failed += 1; print("FAIL " + m)
SHOTS = os.environ.get("SHOTS", "tests/out")
os.makedirs(SHOTS, exist_ok=True)

def person(b, who, mobile=False):
    ctx = b.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900}, service_workers="block", is_mobile=mobile, has_touch=mobile)
    t = SEED["tokens"][who]
    acc = {"token": t["token"], "user": t["user"], "srv": "cf", "auto": True, "since": 1}
    ctx.add_init_script("try{localStorage.setItem('bibley_seen_version','10.10.20');localStorage.setItem('bibley_account_v1',%s);localStorage.setItem('bibley_fellowship_v1','{\"on\":1}');}catch(e){}" % json.dumps(json.dumps(acc)))
    def route(r):
        u = r.request.url
        if u.startswith("https://bibley-api.bibley.workers.dev"):
            try: r.fulfill(response=r.fetch(url=API + u[len("https://bibley-api.bibley.workers.dev"):]))
            except Exception: r.abort()
        elif u.startswith(APP.split("?")[0].rstrip("/")) or u.startswith("data:") or u.startswith("blob:"): r.continue_()
        else: r.fulfill(status=204, body="")
    ctx.route("**/*", route)
    pg = ctx.new_page(); errs = []; pg.set_default_timeout(8000)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(APP, wait_until="load"); pg.wait_for_function("!!window.BibleyFellowship && !!window.BibleyReadPos && !!window.BibleyReadPos.openAt", timeout=25000); pg.wait_for_timeout(2500)
    pg.keyboard.press("Escape")
    pg.evaluate("document.querySelectorAll('.fx-sheet.open').forEach(s=>{const x=s.querySelector('[aria-label=Close],.fx-x,.x'); if(x) x.click();})"); pg.wait_for_timeout(300)
    return ctx, pg, errs

def drawn(pg, b, c):
    pg.wait_for_function("([b,c])=>{const a=window.BibleyCore.panes.a; const s=document.querySelector('.pane[data-pane=\"a\"] .verses-text span[data-verse]'); return a.bookIdx===b && a.chapter===c && s && String(s.dataset.key||'').indexOf(window.BibleyCore.BOOKS[b][0]+'-'+c+'-')===0}", arg=[b, c], timeout=15000)

def ray_reading():
    fr = as_("oliver", "GET", "/api/fs/friends")
    u = [f for f in fr["friends"] if f["username"] == "ray"]
    return u[0].get("reading") if u else None

def open_fs(pg):
    pg.evaluate("window.BibleyFellowship.open()"); pg.wait_for_timeout(1200)

def friends_line(pg, mobile):
    open_fs(pg)
    pg.evaluate("window.BibleyFellowship._state.friendsFilter='all'")
    pg.locator('.bf-rail [data-sec="friends"]').first.click(); pg.wait_for_timeout(1500)
    return pg.locator('.bf-list .bf-friend:has(.bf-row-t:text-is("Ray")) .bf-reading')

def server_line(pg, mobile):
    open_fs(pg)
    sid = SEED["servers"]["open"]
    pg.locator('.bf-rail [data-act="server"][data-id="' + sid + '"]').first.click(); pg.wait_for_timeout(1500)
    if mobile:
        ch = pg.locator(".bf-list .bf-chan").first
        if ch.count(): ch.click(); pg.wait_for_timeout(1200)
    if pg.locator(".bf-main .bf-members").count() == 0:
        pg.locator('.bf-main [data-act="members"]').first.click(); pg.wait_for_timeout(1500)
    return pg.locator('.bf-main .bf-members .bf-mem[data-u="ray"] .bf-reading')

with sync_playwright() as p:
    br = p.chromium.launch()
    # --- A (Ray) reads Romans 8:28 in his own browser
    ca, pa, ea = person(br, "ray")
    T0 = time.time(); sent = []
    pa.on("request", lambda q: sent.append((round(time.time() - T0, 1), q.post_data)) if q.url.endswith("/api/fs/reading") else None)
    pa.evaluate("()=>{ const s=document.getElementById('versionSelect'); s.value='kjv'; s.dispatchEvent(new Event('change',{bubbles:true})); }"); pa.wait_for_timeout(1500)
    pa.evaluate("window.BibleyCore.goTo(44, 8)"); drawn(pa, 44, 8); pa.wait_for_timeout(600)
    pa.evaluate("document.querySelector('.pane[data-pane=\"a\"] .verses-text span[data-verse=\"28\"]').scrollIntoView({block:'center'})"); pa.wait_for_timeout(300)
    pa.locator('.pane[data-pane="a"] .verses-text span[data-verse="28"]').click(); pa.wait_for_timeout(400)
    pa.keyboard.press("Escape")
    aver = pa.evaluate("window.BibleyCore.panes.a.version")
    r = None
    for _ in range(50):
        r = ray_reading()
        if r and r.get("book") == "ROM" and r.get("chapter") == 8 and r.get("verse") == 28: break
        pa.wait_for_timeout(500)  # not time.sleep: the page's requests go through this script's route handler
    ok(bool(r) and r["book"] == "ROM" and r["chapter"] == 8 and r["verse"] == 28 and r["version"] == aver, "A's reader reported Romans 8:28 (" + aver + ") to the Worker within the 15 s throttle: " + json.dumps(r) + " sent " + json.dumps(sent))

    for mobile in (False, True):
        tag = "phone" if mobile else "desktop"
        cb, pb, eb = person(br, "oliver", mobile)
        pb.evaluate("()=>{ const s=document.getElementById('versionSelect'); s.value='web'; s.dispatchEvent(new Event('change',{bubbles:true})); }"); pb.wait_for_timeout(1500)
        pb.evaluate("window.BibleyCore.goTo(0, 1)"); drawn(pb, 0, 1)
        hl0 = pb.evaluate("Object.keys(window.BibleyCore.getHighlights()).length")
        # friends list
        fl = friends_line(pb, mobile)
        ok(fl.count() == 1 and "Romans 8:28" in fl.inner_text(), tag + ": B sees 'Romans 8:28' under A on the Friends list (" + (fl.inner_text() if fl.count() else "none") + ")")
        if not mobile: pb.screenshot(path=SHOTS + "/currently-on-friends.png")
        # community member list
        sl = server_line(pb, mobile)
        ok(sl.count() == 1 and "Romans 8:28" in sl.inner_text(), tag + ": B sees 'Romans 8:28' under A on the server's member list")
        ok(pb.locator('.bf-main .bf-members .bf-mem[data-u="anna"] .bf-reading').count() == 0, tag + ": members who never read show no line")
        pb.screenshot(path=SHOTS + "/currently-on-members-" + tag + ".png")
        # tap it
        sl.first.click(); pb.wait_for_timeout(500)
        drawn(pb, 44, 8); pb.wait_for_timeout(700)
        st = pb.evaluate("""()=>{ const a=window.BibleyCore.panes.a, el=document.querySelector('.pane[data-pane="a"] .verses-text span[data-verse="28"]'), sc=document.querySelector('.pane[data-pane="a"] .reader-main');
          const r=el.getBoundingClientRect(), s=sc.getBoundingClientRect(); return { b:a.bookIdx, c:a.chapter, ver:a.version, pulse: el.classList.contains('brp-pulse'), inView: r.top >= s.top - 2 && r.bottom <= s.bottom + 2,
          fsHidden: !!document.querySelector('.bf-root') && document.querySelector('.bf-root').hidden, open: window.BibleyFellowship.isOpen() } }""")
        ok(st["b"] == 44 and st["c"] == 8, tag + ": tapping it opens Romans 8 in the Bible " + json.dumps(st))
        ok(not st["open"] and st["fsHidden"], tag + ": Fellowship closes so the Bible is the main screen")
        ok(st["ver"] == "web", tag + ": it opens in B's own version (WEB), not A's")
        ok(st["inView"] and st["pulse"], tag + ": verse 28 is scrolled into view and pulsing")
        if not mobile: pb.screenshot(path=SHOTS + "/currently-on-opened.png")
        pb.wait_for_timeout(4600)
        ok(not pb.evaluate("document.querySelector('.pane[data-pane=\"a\"] .verses-text span[data-verse=\"28\"]').classList.contains('brp-pulse')"), tag + ": the pulse goes away by itself")
        ok(pb.evaluate("Object.keys(window.BibleyCore.getHighlights()).length") == hl0, tag + ": no saved highlight was added")
        if not mobile:
            # fallback: B's version can't give the chapter -> A's version
            pb.evaluate("window.BibleyCore.goTo(0, 1)"); drawn(pb, 0, 1)
            pb.evaluate("""()=>{ const C=window.BibleyCore, g=C.getChapter; C.__g=g; C.getChapter=(v,b,c)=> v==='web' && b===44 ? Promise.reject(new Error('not-in-this-translation')) : g(v,b,c); }""")
            pb.evaluate("window.BibleyReadPos.openAt({version:'kjv', bookIdx:44, chapter:8, verse:28}).then(()=>0)")
            drawn(pb, 44, 8); pb.wait_for_timeout(800)
            ok(pb.evaluate("window.BibleyCore.panes.a.version") == "kjv" and pb.evaluate("document.querySelector('.pane[data-pane=\"a\"] .verses-text span[data-verse=\"28\"]').classList.contains('brp-pulse')"),
               "fallback: when B's version lacks the book it opens in A's version, verse 28 pulsing")
            ok(pb.locator(".brp-toast", has_text="opened in").count() == 1, "fallback: a short note says which version it opened in")
            pb.evaluate("()=>{ window.BibleyCore.getChapter=window.BibleyCore.__g; }")
            # group chats retired
            open_fs(pb)
            pb.locator('.bf-rail [data-sec="home"]').first.click(); pb.wait_for_timeout(1200)
            ok(pb.locator('.bf-list .bf-chatrow:has(.bf-row-t:text-is("Lounge"))').count() == 0 and pb.locator(".bf-list .bf-chatrow").count() >= 2, "groups: the old group chat is not listed; DMs are")
            pb.locator('.bf-sidehead [data-act="newchat"]').first.click(); pb.wait_for_timeout(1000)
            ok(pb.locator('.bf-main form[data-form="creategroup"]').count() == 0 and pb.locator(".bf-main", has_text="New Group Chat").count() == 0 and pb.locator('.bf-main [data-act="fmsg"]').count() >= 1, "groups: New Message has DMs and no group form")
            pb.evaluate("window.BibleyFellowship.shareVerse({ref:'John 3:16', text:'For God so loved the world', b:42, c:3, v:16, version:'kjv'})"); pb.wait_for_timeout(1500)
            ok(pb.locator(".bf-main .bf-label", has_text="Group Chat").count() == 0 and pb.locator(".bf-main .bf-label", has_text="Friend").count() >= 1, "groups: Share to Fellowship lists no Group Chat section")
            pb.locator('.bf-main [data-act="back"]').last.click(); pb.wait_for_timeout(400)
        ok(not eb, tag + ": no page errors on B " + json.dumps(eb[:3]))
        cb.close()

    # --- A turns Share what I'm reading off in Privacy
    open_fs(pa)
    pa.locator('.bf-me .bf-me-id').click(); pa.wait_for_timeout(1000)
    pa.locator('[data-act="settings"][data-page="privacy"]').first.click(); pa.wait_for_timeout(1200)
    box = pa.locator('form[data-form="privacy"] input[name="shareReading"]')
    ok(box.count() == 1 and box.is_checked(), "privacy: 'Share what I'm reading' is in Privacy & Safety and on by default")
    if box.count():
        pa.locator('form[data-form="privacy"] label:has(input[name="shareReading"])').click(); pa.wait_for_timeout(1500)
        pa.screenshot(path=SHOTS + "/currently-on-privacy.png")
    ok(pa.evaluate("localStorage.getItem('bibley_share_reading_v1')") == "0", "privacy: the switch is off on A's device")
    ok(ray_reading() is None, "privacy: switching off clears it, B's friends list no longer has it")
    m = as_("oliver", "GET", "/api/fs/communities/" + SEED["servers"]["open"] + "/members")
    ok(not [x for x in m["members"] if x["username"] == "ray" and x.get("reading")], "privacy: nor the member list")
    # while off, reading on sends nothing
    n0 = len(sent)
    pa.evaluate("window.BibleyFellowship.close()"); pa.evaluate("window.BibleyCore.goTo(42, 3)"); drawn(pa, 42, 3)
    pa.locator('.pane[data-pane="a"] .verses-text span[data-verse="16"]').click(); pa.wait_for_timeout(3500)
    ok(ray_reading() is None and len(sent) == n0, "privacy: while off, reading John 3:16 sends nothing (%d reports before, %d after)" % (n0, len(sent)))
    ok(not ea, "no page errors on A " + json.dumps(ea[:3]))
    br.close()
print(("FAILED " if failed else "ok ") + str(passed) + " passed, " + str(failed) + " failed")
sys.exit(1 if failed else 0)
