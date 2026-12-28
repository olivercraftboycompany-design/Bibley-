"""10.11 Fellowship through the real UI against tests/fs-local-server.mjs (the real Worker on local SQLite), at 390x844 and 1440x900:
Discord-style rail / Messages list / profile bar, a direct message sent and a reply arriving by poll, a new invite-only server
created from the "+" rail button, its invite link joined by another person, ?invite= links opening the join card, the public
directory, friend search, Privacy switches saving, verse sharing, the incoming-call card on the reader with Accept / Decline,
the floating in-call bar, a signed-out device showing the username form, and no page errors.

    PORT=8787 SEED_OUT=/tmp/fs-seed.json node tests/fs-local-server.mjs &
    (python3 -m http.server 8765 &)
    python3 tests/fellowship-ui.py [app_url]      (ONLY=phone or ONLY=desktop runs one half)
(restart fs-local-server between runs: it keeps its data in memory and the Worker allows 5 new servers a day per person)
"""
import json, sys, time, urllib.request
from playwright.sync_api import sync_playwright

APP = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8765/")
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

def page(p, mobile, signed=True, url=None):
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900}, service_workers="block", is_mobile=mobile, has_touch=mobile)
    acc = {"token": SEED["tokens"]["oliver"]["token"], "user": SEED["tokens"]["oliver"]["user"], "srv": "cf", "auto": True, "since": 1}
    js = "try{localStorage.setItem('bibley_seen_version','10.10.20');"
    if signed: js += "localStorage.setItem('bibley_account_v1',%s);localStorage.setItem('bibley_fellowship_v1','{\"on\":1}');" % json.dumps(json.dumps(acc))
    ctx.add_init_script(js + "}catch(e){}")
    def route(r):
        u = r.request.url
        if u.startswith("https://bibley-api.bibley.workers.dev"):
            try: r.fulfill(response=r.fetch(url=API + u[len("https://bibley-api.bibley.workers.dev"):]))
            except Exception: r.abort()
        elif u.startswith(APP.split("?")[0].rstrip("/")) or u.startswith("data:") or u.startswith("blob:"): r.continue_()
        else: r.fulfill(status=204, body="")
    ctx.route_web_socket("wss://bibley-api.bibley.workers.dev/**", lambda ws: ws.close())
    ctx.route("**/*", route)
    pg = ctx.new_page(); errs = []
    pg.set_default_timeout(6000)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "getUserMedia" not in m.text and "Permission" not in m.text else None)
    pg.goto(url or APP, wait_until="load"); pg.wait_for_function("!!window.BibleyFellowship", timeout=20000); pg.wait_for_timeout(2600)
    pg.keyboard.press("Escape")
    pg.evaluate("document.querySelectorAll('.fx-sheet.open').forEach(s=>{const x=s.querySelector('[aria-label=Close],.fx-x,.x'); if(x) x.click();})"); pg.wait_for_timeout(300)
    return b, pg, errs
def back(pg, mobile):
    if mobile and pg.locator(".bf-main .bf-back").first.is_visible(): pg.click(".bf-main .bf-back"); pg.wait_for_timeout(250)

import os
if os.environ.get("FAST"): pass
with sync_playwright() as p:
    for mobile in ((True,) if os.environ.get("ONLY") == "phone" else (False,) if os.environ.get("ONLY") == "desktop" else (True, False)):
        tag = "phone" if mobile else "desktop"
        uniq = str(int(time.time() * 1000) % 10000000)
        kc = as_("kristiyan", "POST", "/api/fs/chats/direct", {"username": "oliver"}); as_("kristiyan", "POST", "/api/fs/chats/" + kc["id"] + "/messages", {"text": "Unread for " + tag})
        pub_name = "Open Hymns " + tag + " " + str(int(time.time()) % 100000); as_("anna", "POST", "/api/fs/communities", {"name": pub_name, "about": "Sing along", "visibility": "public"})
        b, pg, errs = page(p, mobile)
        pg.evaluate("window.BibleyFellowship.open()"); pg.wait_for_timeout(1200)
        ok(pg.locator(".bf-rail [data-sec='home'] svg.bf-bubble path").count() == 1 and pg.locator(".fx-dock [data-a='fellow'] svg.bf-bubble").count() == 1, tag + ": the chat bubble on the rail and the Fellowship tab")
        ok(pg.locator(".bf-rail .bf-rail-b").count() >= 7, tag + ": rail with Messages, Friends, Notes, servers, Add, Discover, Back")
        ok(pg.inner_text(".bf-sh-t") == "Messages", tag + ": Messages header")
        acts = pg.eval_on_selector_all(".bf-sh-a .bf-ib", "e => e.map(x => [x.dataset.act, x.textContent.trim()])")
        ok([a for a, _ in acts] == ["dmsearch", "addfriend", "newchat"] and all(t == "" for _, t in acts), tag + ": search, icon-only Add Friends, + new chat " + str(acts))
        ok(pg.locator(".bf-list [data-key^='chat:']").count() >= 3 and pg.locator(".bf-list .bf-chatrow", has_text="Lounge").count() == 0, tag + ": DM list (group chats retired: the old Lounge group is hidden)")
        ok(pg.locator(".bf-me .bf-me-t b").inner_text() == "Oliver" and pg.locator(".bf-me [data-act='settings']").count() == 1 and pg.locator(".bf-me [data-act='setsheet']").count() == 1, tag + ": profile bar with profile + settings gear")
        ok(pg.locator(".bf-rail .bf-badge").count() >= 1, tag + ": unread badge on the rail")
        # DM: send + reply by poll
        pg.locator(".bf-list .bf-chatrow:has(.bf-row-t:text-is('Ray'))").first.click(); pg.wait_for_timeout(700)
        ok(pg.locator(".bf-main .bf-msg").count() >= 3, tag + ": DM thread")
        ok(pg.locator(".bf-composer .bf-cb-send[aria-label='Send'] svg").count() == 1 and pg.inner_text(".bf-composer .bf-cb-send").strip() == "", tag + ": Send is a paper-plane icon")
        pg.fill(".bf-composer input", "Hello from " + tag + " " + uniq); pg.press(".bf-composer input", "Enter"); pg.wait_for_timeout(900)
        n_me = pg.locator(".bf-main .bf-msg.bf-me", has_text="Hello from " + tag + " " + uniq).count()
        ok(n_me == 1, tag + ": my message appears once (" + str(n_me) + ") " + json.dumps(pg.evaluate("[window.BibleyFellowship._state.view, document.querySelector('.bf-main .bf-dh') && document.querySelector('.bf-main .bf-dh').innerText]")))
        cid = pg.evaluate("window.BibleyFellowship._state.view.id")
        as_("ray", "POST", "/api/fs/chats/" + cid + "/messages", {"text": "Reply to " + tag + " " + uniq})
        pg.evaluate("window.BibleyFellowship._poll()"); pg.wait_for_timeout(900)
        ok(pg.locator(".bf-main .bf-msg", has_text="Reply to " + tag + " " + uniq).count() == 1, tag + ": reply arrives by poll")
        back(pg, mobile)
        # create invite-only server from the rail +
        pg.click(".bf-rail [data-act='addserver']"); pg.wait_for_timeout(300)
        pg.click(".bf-main [data-act='newcom']"); pg.wait_for_timeout(300)
        name = "Study " + tag + " " + str(int(time.time()) % 10000)
        pg.fill(".bf-main input[name='name']", name)
        ok(pg.locator(".bf-main input[name='visibility'][value='invite']").is_checked(), tag + ": invite-only is the default")
        pg.click(".bf-main button[type='submit']"); pg.wait_for_timeout(1500)
        ok(pg.locator(".bf-rail [data-act='server'][aria-label='" + name + "']").count() == 1, tag + ": new server in the rail")
        if not mobile: pg.click(".bf-list [data-act='invite']"); pg.wait_for_timeout(1500)
        else: pg.wait_for_timeout(1200)
        url = pg.input_value(".bf-main .bf-linkbox input")
        ok("?invite=" in url, tag + ": invite link " + url)
        code = url.split("invite=")[1]
        j = as_("anna", "POST", "/api/fs/invites/" + code + "/join", {})
        ok(j.get("ok") and j.get("joined"), tag + ": another person joins with the code")
        pub = as_("boris", "GET", "/api/fs/communities/public")
        ok(not any(k["name"] == name for k in pub["communities"]), tag + ": invite-only server is not in the directory")
        pg.click(".bf-main [data-act='invitefriend'][data-u='ray']"); pg.wait_for_timeout(1000)
        ok(pg.locator(".bf-main .bf-tag", has_text="Sent").count() == 1, tag + ": invite sent to a friend by DM")
        back(pg, mobile)
        # discover
        pg.click(".bf-rail [data-sec='discover']"); pg.wait_for_timeout(1000)
        ok(pg.locator(".bf-list", has_text=pub_name).count() == 1, tag + ": directory shows a public server")
        pg.locator(".bf-list [data-act='community']", has_text=pub_name).click(); pg.wait_for_timeout(1200)
        ok(pg.locator(".bf-main [data-act='joincom']").count() >= 1, tag + ": preview with Join")
        pg.locator(".bf-main [data-act='joincom']").first.click(); pg.wait_for_timeout(1500)
        ok(pg.locator(".bf-rail [data-act='server'][aria-label='" + pub_name + "']").count() == 1, tag + ": joined server joins the rail")
        ok(pg.locator(".bf-main .bf-composer input").count() == 1, tag + ": can post after joining")
        back(pg, mobile)
        # friends
        pg.click(".bf-rail [data-sec='friends']"); pg.wait_for_timeout(600)
        pg.fill("#bf-addf-q", "aure"); pg.press("#bf-addf-q", "Enter"); pg.wait_for_timeout(900)
        ok(pg.locator(".bf-results", has_text="Aurelius").count() == 1, tag + ": user search")
        ok(pg.locator(".bf-friend-a [data-act='fmsg'] svg.bf-bubble").count() >= 1 and pg.locator(".bf-addf .bf-cb-search[aria-label='Search'] svg").count() == 1, tag + ": friend rows message with the bubble; Search is a magnifier")
        # privacy switch saves
        # 10.11.2 the gear opens the settings sheet (Profile + Calls), a toggle saves on the device
        pg.click(".bf-me .bf-ib[data-act='setsheet']"); pg.wait_for_timeout(600)
        ok(pg.locator(".bf-set-sheet .vp-gh", has_text="Calls").count() == 1 and pg.locator(".bf-set-sheet [data-sp='pick:mic']").count() == 1, tag + ": settings sheet with Profile and Calls")
        pg.click(".bf-set-sheet [data-sp='tog:muteJoin']"); pg.wait_for_timeout(200)
        ok(pg.evaluate("JSON.parse(localStorage.getItem('bibley_fs_prefs_v1')||'{}').muteJoin") is True, tag + ": Mute when I join saved")
        ok(pg.get_attribute(".bf-set-sheet [data-sp='tog:muteJoin']", "role") == "switch" and pg.get_attribute(".bf-set-sheet [data-sp='tog:muteJoin']", "aria-checked") == "true" and pg.locator(".bf-set-sheet [data-sp='tog:muteJoin'] .bf-sw input:checked").count() == 1, tag + ": on/off rows are switches (role=switch, aria-checked, the clean-voice switch)")
        ok(pg.locator(".bf-set-sheet .bf-sr-tog").count() == 6 and pg.evaluate("[...document.querySelectorAll('.bf-set-sheet .bf-sr-tog')].every(r => !/\\b(On|Off)\\b/.test(r.innerText))") and pg.locator(".bf-set-sheet [data-sp='pick:mic'] .vp-n").count() == 1, tag + ": no On / Off text; pickers keep label + value")
        pg.click(".bf-set-sheet [data-sp='tog:muteJoin'] .bf-sw"); pg.wait_for_timeout(200)
        ok(pg.evaluate("JSON.parse(localStorage.getItem('bibley_fs_prefs_v1')||'{}').muteJoin") is False and pg.get_attribute(".bf-set-sheet [data-sp='tog:muteJoin']", "aria-checked") == "false", tag + ": tapping the switch itself toggles")
        pg.focus(".bf-set-sheet [data-sp='tog:muteJoin']"); pg.keyboard.press("Space"); pg.wait_for_timeout(200)
        ok(pg.get_attribute(".bf-set-sheet [data-sp='tog:muteJoin']", "aria-checked") == "true", tag + ": Space toggles the focused switch")
        pg.click(".bf-set-sheet [data-sp='tog:muteJoin']"); pg.click(".bf-set-sheet .bf-sh-x"); pg.wait_for_timeout(400)
        pg.click(".bf-me .bf-me-id"); pg.wait_for_timeout(500)
        back(pg, mobile)
        pg.click(".bf-list [data-page='privacy']"); pg.wait_for_timeout(800)
        before = as_("oliver", "GET", "/api/fs/me")["profile"]["showOnline"]
        pg.click(".bf-main form[data-form='privacy'] label:has(input[name='showOnline'])"); pg.wait_for_timeout(1000)
        after = as_("oliver", "GET", "/api/fs/me")["profile"]["showOnline"]
        ok(before != after, tag + ": privacy switch saves at once")
        as_("oliver", "PATCH", "/api/fs/me", {"showOnline": True})
        back(pg, mobile)
        # share a verse
        pg.evaluate("window.BibleyFellowship.shareVerse({ref:'John 3:16', text:'For God so loved the world', b:42, c:3, v:16, version:'web'})"); pg.wait_for_timeout(1200)
        pg.locator(".bf-main label:has(input[name='target'][value='friend|anna'])").click()
        pg.click(".bf-main [data-act='sharesend']"); pg.wait_for_timeout(1200)
        ok(pg.locator(".bf-main .bf-status-ok", has_text="Shared John 3:16").count() == 1, tag + ": verse shared")
        # call while reading
        pg.evaluate("window.BibleyFellowship.close()"); pg.wait_for_timeout(400)
        c = as_("boris", "POST", "/api/fs/calls", {"type": "friend", "id": "oliver"})
        pg.evaluate("window.BibleyFellowship._poll()"); pg.wait_for_timeout(1200)
        ok(pg.locator(".bf-ring:not([hidden]) .bf-ring-t", has_text="Boris").count() == 1, tag + ": incoming-call card over the reader")
        pg.click(".bf-ring .bf-ring-no"); pg.wait_for_timeout(800)
        ok(pg.locator(".bf-ring:not([hidden])").count() == 0 and as_("boris", "GET", "/api/fs/calls/current").get("call") is None, tag + ": Decline ends it")
        c = as_("boris", "POST", "/api/fs/calls", {"type": "friend", "id": "oliver"})
        pg.evaluate("window.BibleyFellowship._poll()"); pg.wait_for_timeout(1200)
        pg.click(".bf-ring .bf-ring-yes"); pg.wait_for_timeout(1500)
        ok(pg.evaluate("window.BibleyFellowship.isOpen() && window.BibleyFellowship._state.view.type === 'call'"), tag + ": Accept opens the call room")
        pg.evaluate("window.BibleyFellowship.close()"); pg.wait_for_timeout(500)
        ok(pg.locator(".bf-pillbar:not([hidden])").count() == 1 and pg.locator(".bf-pillbar .bc-bar-end").count() == 1, tag + ": floating call pill after leaving Fellowship")
        ok("Boris" in pg.inner_text(".bf-pillbar .bc-bar-top b"), tag + ": the pill names the friend")
        # 10.11.7 the pill can be dragged; it snaps to a side / corner, stays on screen, is remembered, and the drag is not a tap
        r = pg.locator(".bf-pillbar").bounding_box(); x, y = r["x"] + 60, r["y"] + r["height"] / 2
        pg.mouse.move(x, y); pg.mouse.down()
        for i in range(1, 11): pg.mouse.move(x + i * 60, y - i * 80)
        pg.mouse.up(); pg.wait_for_timeout(450)
        r2 = pg.locator(".bf-pillbar").bounding_box(); vw = pg.evaluate("innerWidth"); vh = pg.evaluate("innerHeight")
        pos = json.loads(pg.evaluate("localStorage.getItem('bibley_fs_pill_v1')") or "null")
        ok(pos and pos["side"] == "r" and pos["fy"] == 0 and r2["y"] <= 12 and abs(vw - 10 - (r2["x"] + r2["width"])) < 2 and r2["x"] >= 0, tag + ": the pill drags to the top-right corner and snaps there")
        ok(not pg.evaluate("window.BibleyFellowship.isOpen()"), tag + ": dragging the pill does not open the call")
        pg.evaluate("window.BibleyFellowship._state.call && 0"); pg.evaluate("document.querySelector('.bf-pillbar') && window.dispatchEvent(new Event('resize'))"); pg.wait_for_timeout(200)
        r3 = pg.locator(".bf-pillbar").bounding_box()
        ok(abs(r3["x"] - r2["x"]) < 2 and abs(r3["y"] - r2["y"]) < 2, tag + ": the pill keeps its spot")
        pg.click(".bf-pillbar [data-act='callmute']"); pg.wait_for_timeout(300)
        ok(pg.evaluate("window.BibleyFellowship._state.call.muted") is True and pg.get_attribute(".bf-pillbar [data-act='callmute']", "aria-pressed") == "true", tag + ": the pill mutes")
        pg.click(".bf-pillbar [data-act='callmute']"); pg.wait_for_timeout(200)
        pg.click(".bf-pillbar [data-act='calldeaf']"); pg.wait_for_timeout(300)
        ok(pg.evaluate("window.BibleyFellowship._state.call.deafened && window.BibleyFellowship._state.call.muted") and pg.get_attribute(".bf-pillbar [data-act='calldeaf']", "aria-pressed") == "true" and "Deafened" in pg.inner_text(".bf-pillbar .bc-bar-st"), tag + ": the pill deafens")
        pg.click(".bf-pillbar [data-act='calldeaf']"); pg.wait_for_timeout(200)
        pg.click(".bf-pillbar .bc-bar-txt"); pg.wait_for_timeout(800)
        ok(pg.evaluate("window.BibleyFellowship._state.view.type === 'call'"), tag + ": the bar opens the call room")
        # 10.11.6 icon-only call bar and deafen
        ok(pg.evaluate("[...document.querySelectorAll('.bf-main .bf-ctrl button')].every(b => !b.textContent.trim() && b.getAttribute('aria-label') && b.title && b.querySelector('svg'))"), tag + ": call controls are icon-only with aria-label and tooltip")
        ok(pg.evaluate("[...document.querySelectorAll('.bf-main .bf-ctrl .bf-cb:not(.bf-cb-end)')].every(b => { const r = b.getBoundingClientRect(); return r.width >= 48 && r.width <= 56 && Math.abs(r.width - r.height) < 1; })"), tag + ": call buttons are 48-56 px rounded squares")
        # 10.11.7 floating Discord-style bar: one row, grab handle, floats above the room with a shadow, hang-up last
        ok(pg.evaluate("(()=>{const d=document.querySelector('.bf-main .bf-cdock'), bar=d&&d.querySelector('.bf-cbar'); if(!bar) return false; const cs=getComputedStyle(d), r=bar.getBoundingClientRect(), m=document.querySelector('.bf-main').getBoundingClientRect(); const bs=[...bar.querySelectorAll('.bf-cb')]; const tops=new Set(bs.map(b=>Math.round(b.getBoundingClientRect().top))); return cs.position==='absolute' && getComputedStyle(bar).boxShadow!=='none' && !!bar.querySelector('.bf-cbar-grab') && tops.size===1 && bs[bs.length-1].dataset.act==='callend' && Math.abs((r.left+r.right)/2-(m.left+m.right)/2)<3 && m.bottom-r.bottom<40;})()"), tag + ": one floating centred bar with a grab handle, hang-up last")
        ok(pg.locator(".bf-main .bf-microw, .bf-main .bf-meter").count() == 0, tag + ": no microphone panel in the call room")
        pg.click(".bf-main .bf-ctrl [data-act='calldeaf']"); pg.wait_for_timeout(300)
        ok(pg.evaluate("(()=>{const c=window.BibleyFellowship._state.call; return c.deafened===true && c.muted===true})()") and pg.get_attribute(".bf-main .bf-ctrl [data-act='calldeaf']", "aria-pressed") == "true" and pg.get_attribute(".bf-main .bf-ctrl [data-act='callmute']", "aria-label") == "Unmute", tag + ": deafen also mutes the mic")
        ok(pg.locator(".bf-main .bf-tile .bf-tile-deaf").count() == 1 and as_("boris", "GET", "/api/fs/calls/current")["call"]["people"] and any(x.get("muted") for x in as_("boris", "GET", "/api/fs/calls/current")["call"]["people"] if x["username"] == "oliver"), tag + ": deafened shows on the tile and the Worker hears the mute")
        pg.click(".bf-main .bf-ctrl [data-act='calldeaf']"); pg.wait_for_timeout(300)
        ok(pg.evaluate("(()=>{const c=window.BibleyFellowship._state.call; return !c.deafened && !c.muted})()"), tag + ": undeafen puts the mic back")
        pg.click(".bf-main .bf-ctrl [data-act='callmute']"); pg.click(".bf-main .bf-ctrl [data-act='calldeaf']"); pg.click(".bf-main .bf-ctrl [data-act='calldeaf']"); pg.wait_for_timeout(300)
        ok(pg.evaluate("window.BibleyFellowship._state.call.muted") is True, tag + ": muted before deafen stays muted after undeafen")
        pg.click(".bf-main .bf-ctrl [data-act='calldeaf']"); pg.click(".bf-main .bf-ctrl [data-act='callmute']"); pg.wait_for_timeout(300)
        ok(pg.evaluate("(()=>{const c=window.BibleyFellowship._state.call; return !c.deafened && !c.muted})()"), tag + ": unmuting while deafened undeafens")
        pg.click(".bf-main .bf-ctrl [data-act='callmore']"); pg.wait_for_timeout(250)
        ok(pg.locator(".bf-main .bf-cmore [data-act='callout']").count() == 1 and pg.locator(".bf-main .bf-cmore [data-act='syncopen']").count() == 1 and pg.get_attribute(".bf-main [data-act='callmore']", "aria-expanded") == "true", tag + ": More opens the sheet with speaker, sync scripture, clean voice")
        cl = pg.evaluate("window.BibleyFellowship._state.call.clean"); pg.click(".bf-main .bf-cmore [data-act='callclean']"); pg.wait_for_timeout(250)
        ok(pg.evaluate("window.BibleyFellowship._state.call.clean") != cl and pg.locator(".bf-main .bf-cmore").count() == 1, tag + ": clean voice toggles from the More sheet")
        pg.click(".bf-main .bf-cmore [data-act='callclean']"); pg.wait_for_timeout(200)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        ok(pg.locator(".bf-main .bf-cmore").count() == 0, tag + ": Escape closes the More sheet")
        # 10.11.7 the microphone meters moved into the Settings sheet (Calls)
        pg.evaluate("window.BibleyFellowship._sheet && window.BibleyFellowship._sheet()") if pg.evaluate("!!(window.BibleyFellowship._sheet)") else None
        pg.wait_for_timeout(400)
        ok(pg.locator(".bf-set-sheet .bf-sh-mic .bf-meter b[data-meter='in']").count() == 1 and pg.locator(".bf-set-sheet .bf-sh-mic .bf-micst").count() == 1, tag + ": Settings > Calls shows the live Input / Cleaned meters during the call")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        pg.click(".bf-main .bf-ctrl [data-act='callend']"); pg.wait_for_timeout(600)
        ok(pg.locator(".bf-pillbar:not([hidden])").count() == 0, tag + ": call ended")
        as_("boris", "POST", "/api/fs/calls/" + c["id"] + "/leave", {})
        # 10.11.4 one call at a time: calling Bibley hangs up the Fellowship call, a Fellowship call hangs up Bibley
        c = as_("boris", "POST", "/api/fs/calls", {"type": "friend", "id": "oliver"})
        pg.evaluate("window.BibleyFellowship._poll()"); pg.wait_for_timeout(1200)
        pg.click(".bf-ring .bf-ring-yes"); pg.wait_for_timeout(1200)
        pg.evaluate("window.BibleyFellowship.close(); window.BibleyCall.open()"); pg.wait_for_timeout(1500)
        ok(pg.evaluate("!window.BibleyFellowship.inCall() && window.BibleyCall.active") and as_("boris", "GET", "/api/fs/calls/current").get("call") is None, tag + ": calling Bibley leaves the Fellowship call")
        pg.evaluate("window.BibleyCall.minimize()")
        c = as_("boris", "POST", "/api/fs/calls", {"type": "friend", "id": "oliver"})
        pg.evaluate("window.BibleyFellowship._poll()"); pg.wait_for_timeout(1200)
        pg.click(".bf-ring .bf-ring-yes"); pg.wait_for_timeout(1200)
        ok(pg.evaluate("window.BibleyFellowship.inCall() && !window.BibleyCall.active"), tag + ": accepting a Fellowship call ends the Bibley call")
        pg.evaluate("window.BibleyFellowship.hangUp()"); pg.wait_for_timeout(500)
        as_("boris", "POST", "/api/fs/calls/" + c["id"] + "/leave", {})
        ok(not errs, tag + ": no page errors " + json.dumps(errs[:5]))
        b.close()
        # ?invite= link from another person's invite-only server
        inv = as_("ray", "POST", "/api/fs/communities/" + SEED["servers"]["youth"] + "/invites", {"fresh": True})
        b, pg, errs = page(p, mobile, url=APP + "?invite=" + inv["code"])
        pg.wait_for_timeout(800)
        ok(pg.locator(".bf-main .bf-invprev", has_text="Youth Group").count() == 1, tag + ": ?invite= opens the join card")
        ok("invite=" not in pg.url, tag + ": invite code taken out of the address")
        ok(not errs, tag + ": no page errors on invite link " + json.dumps(errs[:5]))
        b.close()
        # signed out device
        b, pg, errs = page(p, mobile, signed=False)
        pg.evaluate("window.BibleyFellowship.open()"); pg.wait_for_timeout(900)
        ok(pg.locator("form[data-form='claim']").count() == 1, tag + ": no account -> choose a username")
        ok(not errs, tag + ": no page errors signed out " + json.dumps(errs[:5]))
        b.close()
print(("FAILED " if failed else "ok ") + str(passed) + " passed, " + str(failed) + " failed")
sys.exit(1 if failed else 0)
