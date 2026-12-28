"""2026-12-28 Fellowship v2 through the real UI against tests/fs-local-server.mjs (the real Worker on local SQLite), two people:
Oliver in the browser (owner of "Through the Bible", an admin) and Ray acting through the API. At 390x844 (touch: long-press) and
1440x900 (mouse: hover toolbar): a red mention badge on the server icon, the channel row and the Fellowship tab that clears when the
channel opens (server-side count back to 0), the gold "mentioned you" row, @ autocomplete, reply with quoted preview and jump,
reply ping on / off, reactions (quick bar, chip toggle, who reacted), edit with (edited), delete with tombstone, roles (built-in +
custom with colour and permissions), members grouped by role, kick, ban with reason + ban list + unban, report a message to the
admin dashboard and resolve it there, the Bibley Discord link (rail, Discover, Settings). Screenshots in SHOTS (default
/workspace/work/shots/fellowship-v2/local-*), also at 360 and 900 wide and in the dark, sepia and light themes.

    ADMIN_USERS=oliver /workspace/work/with-servers.sh python3 tests/fellowship-v2-ui.py   (ONLY=phone / desktop / widths)
"""
import json, os, sys, time, urllib.request
from playwright.sync_api import sync_playwright

APP = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8765/")
SEED = json.load(open("/tmp/fs-seed.json")); API = SEED["base"]
SHOTS = os.environ.get("SHOTS", "/workspace/work/shots/fellowship-v2"); os.makedirs(SHOTS, exist_ok=True)
op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def as_(who, method, path, body=None):
    req = urllib.request.Request(API + "/__as/" + who + "/" + method + path, data=json.dumps(body if body is not None else {}).encode() if method != "GET" else None, method="POST" if method != "GET" else "GET", headers={"Content-Type": "application/json"})
    try: return json.load(op.open(req))
    except urllib.error.HTTPError as e: return json.loads(e.read() or b"{}")
passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print("FAIL " + m)

K = SEED["servers"]["open"]
CH = as_("oliver", "GET", "/api/fs/communities/" + K)["channels"][0]["id"]

def page(p, w, h, mobile):
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": w, "height": h}, service_workers="block", is_mobile=mobile, has_touch=mobile)
    acc = {"token": SEED["tokens"]["oliver"]["token"], "user": SEED["tokens"]["oliver"]["user"], "srv": "cf", "auto": True, "since": 1}
    ctx.add_init_script("try{localStorage.setItem('bibley_seen_version','10.10.20');localStorage.setItem('bibley_account_v1',%s);localStorage.setItem('bibley_fellowship_v1','{\"on\":1}');}catch(e){}" % json.dumps(json.dumps(acc)))
    def route(r):
        u = r.request.url
        if u.startswith("https://bibley-api.bibley.workers.dev"):
            try: r.fulfill(response=r.fetch(url=API + u[len("https://bibley-api.bibley.workers.dev"):]))
            except Exception: r.abort()
        elif u.startswith(APP.split("?")[0].rstrip("/")) or u.startswith("data:") or u.startswith("blob:"): r.continue_()
        else: r.fulfill(status=204, body="")
    ctx.route("**/*", route)
    pg = ctx.new_page(); errs = []
    pg.set_default_timeout(6000)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "WebSocket" not in m.text and "getUserMedia" not in m.text else None)
    pg.goto(APP, wait_until="load"); pg.wait_for_function("!!window.BibleyFellowship", timeout=20000); pg.wait_for_timeout(2400)
    pg.keyboard.press("Escape")
    pg.evaluate("document.querySelectorAll('.fx-sheet.open').forEach(s=>{const x=s.querySelector('.fx-close'); if(x) x.click();})"); pg.wait_for_timeout(300)
    return b, pg, errs
def shot(pg, name): pg.screenshot(path=os.path.join(SHOTS, "local-" + name + ".png"))
def poll(pg): pg.evaluate("window.BibleyFellowship._poll()"); pg.wait_for_timeout(700)
def open_sheet(pg, mobile, text):
    sel = ".bf-main .bf-msg:has(.bf-msg-t:has-text('" + text + "'))"
    if mobile:
        pg.evaluate("""(t) => { const el = [...document.querySelectorAll('.bf-main .bf-msg')].reverse().find(m => ((m.querySelector('.bf-msg-t') || {}).textContent || '').includes(t)); const c = el.querySelector('.bf-msg-t') || el; const r = c.getBoundingClientRect();
          c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: r.left + 5, clientY: r.top + 5 })); }""", text)
        pg.wait_for_timeout(650)
        pg.evaluate("document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }))")
    else:
        pg.locator(sel).last.hover(); pg.wait_for_timeout(150)
        pg.locator(sel).last.locator(".bf-mt[data-act='mmore']").click()
    pg.wait_for_selector(".bf-xsheet.open"); pg.wait_for_timeout(250)
def to_chan(pg, mobile, ch):
    if mobile:
        for _ in range(3):
            if pg.locator(".bf-list .bf-chan[data-ch='" + ch + "']").is_visible(): break
            if pg.locator(".bf-main .bf-back").first.is_visible(): pg.locator(".bf-main .bf-back").first.click(); pg.wait_for_timeout(350)
    pg.click(".bf-list .bf-chan[data-ch='" + ch + "']"); pg.wait_for_timeout(1000)
def xclose(pg): pg.keyboard.press("Escape"); pg.wait_for_timeout(350)
def dialog_ok(pg, text=None):
    pg.wait_for_selector(".bdlg-ok, .bdlg button.primary, [class*='bdlg'] button", timeout=4000)
    if text is not None:
        inp = pg.locator(".bdlg-input")
        if inp.count(): inp.fill(text)
    pg.evaluate("(() => { const b = [...document.querySelectorAll('[class*=bdlg] button')].reverse().find(x => !/cancel/i.test(x.textContent)); b && b.click(); })()")
    pg.wait_for_timeout(700)

with sync_playwright() as p:
    for mobile in ((True,) if os.environ.get("ONLY") == "phone" else (False,) if os.environ.get("ONLY") == "desktop" else () if os.environ.get("ONLY") == "widths" else (True, False)):
        tag = "phone" if mobile else "desktop"; u = str(int(time.time() * 1000) % 1000000)
        b, pg, errs = page(p, 390 if mobile else 1440, 844 if mobile else 900, mobile)
        def go_channel():
            pg.evaluate("window.BibleyFellowship.open()"); pg.wait_for_timeout(900)
            pg.click(".bf-rail [data-act='server'][data-id='" + K + "']"); pg.wait_for_timeout(900)
            pg.click(".bf-list .bf-chan[data-ch='" + CH + "']"); pg.wait_for_timeout(1100)
        # ---- mention badge appears and clears ----
        as_("oliver", "POST", "/api/fs/communities/" + K + "/channels/" + CH + "/read", {"n": 10 ** 9})
        r1 = as_("ray", "POST", "/api/fs/communities/" + K + "/channels/" + CH + "/messages", {"text": "Hey @oliver, look at Romans 8:28 " + u})
        ok(r1.get("ok"), tag + ": ray posts a mention")
        pg.evaluate("window.BibleyFellowship.open()"); pg.wait_for_timeout(600)
        pg.click(".bf-rail [data-sec='home']"); pg.wait_for_timeout(300); poll(pg)
        rail_badge = pg.locator(".bf-rail-it:has([data-id='" + K + "']) .bf-badge")
        ok(rail_badge.count() == 1 and rail_badge.inner_text().strip() == "1", tag + ": red mention badge on the server icon")
        ok("1 mention" in (pg.get_attribute(".bf-rail [data-act='server'][data-id='" + K + "']", "aria-label") or ""), tag + ": server icon label says 1 mention")
        dockn = pg.evaluate("(() => { const x = document.querySelector('.fx-dock [data-a=\"fellow\"] .bf-dockn, .bf-hbtn .bf-dockn'); return x ? x.textContent : ''; })()")
        ok(dockn != "", tag + ": Fellowship entry point shows a count (" + dockn + ")")
        badge_color = pg.evaluate("getComputedStyle(document.querySelector('.bf-rail-it:has([data-id=\"%s\"]) .bf-badge')).backgroundColor" % K)
        ok(badge_color.replace(" ", "") in ("rgb(229,72,77)",), tag + ": the badge is red (" + badge_color + ")")
        shot(pg, tag + "-01-mention-badge")
        pg.click(".bf-rail [data-act='server'][data-id='" + K + "']"); pg.wait_for_timeout(900)
        if not mobile: pg.wait_for_timeout(600)
        chan_badge = pg.locator(".bf-list .bf-chan[data-ch='" + CH + "'] .bf-mbadge")
        if mobile: ok(chan_badge.count() == 1 and chan_badge.inner_text().strip() == "1", tag + ": mention badge on the channel row")
        shot(pg, tag + "-02-channel-row-badge")
        pg.click(".bf-list .bf-chan[data-ch='" + CH + "']"); pg.wait_for_timeout(1500)
        pinged = pg.locator(".bf-main .bf-msg.bf-pinged:has-text('" + u + "')")
        ok(pinged.count() == 1 and pinged.locator(".bf-mention.me").count() == 1, tag + ": gold 'mentioned you' row with the @mention highlighted")
        bg = pg.evaluate("getComputedStyle(document.querySelector('.bf-msg.bf-pinged .bf-msg-c')).boxShadow")
        ok("inset" in bg, tag + ": gold bar on the mentioned row")
        pg.wait_for_timeout(900)
        ok(as_("oliver", "GET", "/api/fs/mentions")["total"] == 0, tag + ": opening the channel cleared the count on the server")
        ok(pg.locator(".bf-rail-it:has([data-id='" + K + "']) .bf-badge").count() == 0, tag + ": rail badge gone")
        shot(pg, tag + "-03-mentioned-row")
        # ---- @ autocomplete ----
        inp = ".bf-main .bf-composer input[name=text]"
        pg.click(inp); pg.type(inp, "Thanks @ra", delay=30); pg.wait_for_timeout(500)
        ok(pg.locator(".bf-ac [role=option]:has-text('Ray')").count() == 1 and pg.get_attribute(inp, "aria-expanded") == "true", tag + ": @ autocomplete lists Ray")
        shot(pg, tag + "-04-autocomplete")
        pg.keyboard.press("Enter"); pg.wait_for_timeout(200)
        ok(pg.input_value(inp) == "Thanks @ray ", tag + ": Enter picks the suggestion (" + pg.input_value(inp) + ")")
        pg.fill(inp, ""); pg.wait_for_timeout(200)
        # ---- reply ----
        open_sheet(pg, mobile, u)
        ok(pg.locator(".bf-xsheet .bf-xqe").count() == 7 and pg.locator(".bf-xsheet [data-x='reply']").count() == 1 and pg.locator(".bf-xsheet [data-x='report']").count() == 1, tag + ": message sheet with quick reactions, Reply, Report")
        ok(pg.locator(".bf-xsheet [data-x='delete']").count() == 1, tag + ": owner can delete Ray's message")
        shot(pg, tag + "-05-message-sheet")
        pg.click(".bf-xsheet [data-x='reply']"); pg.wait_for_timeout(400)
        ok(pg.locator(".bf-main .bf-cbar:has-text('Replying to')").count() == 1 and pg.locator(".bf-cping.on").count() == 1, tag + ": reply bar with mention On")
        shot(pg, tag + "-06-reply-bar")
        pg.fill(inp, "Amen, reply " + u); pg.press(inp, "Enter"); pg.wait_for_timeout(1200)
        rq = pg.locator(".bf-main .bf-msg.bf-me:has-text('Amen, reply " + u + "') .bf-reply-q")
        ok(rq.count() == 1 and "@ray" in rq.inner_text(), tag + ": my reply shows the quoted preview")
        ok(as_("ray", "GET", "/api/fs/mentions")["rooms"].get("channel:" + CH, 0) >= 1, tag + ": the reply pinged Ray (server count)")
        rq.click(); pg.wait_for_timeout(300)
        ok(pg.locator(".bf-main .bf-msg.bf-flash:has-text('Hey @oliver')").count() == 1, tag + ": tapping the preview jumps to and highlights the original")
        as_("ray", "POST", "/api/fs/communities/" + K + "/channels/" + CH + "/read", {"n": 10 ** 9})
        open_sheet(pg, mobile, "Romans 8:28 " + u); pg.click(".bf-xsheet [data-x='reply']"); pg.wait_for_timeout(300)
        pg.click(".bf-cping"); pg.wait_for_timeout(150)
        ok(pg.locator(".bf-cping[aria-pressed='false']").count() == 1, tag + ": mention toggled off")
        pg.fill(inp, "quiet reply " + u); pg.press(inp, "Enter"); pg.wait_for_timeout(1000)
        ok(as_("ray", "GET", "/api/fs/mentions")["rooms"].get("channel:" + CH, 0) == 0, tag + ": reply with mention off doesn't ping")
        # ---- reactions ----
        open_sheet(pg, mobile, "Romans 8:28 " + u)
        pg.click(".bf-xsheet .bf-xqe[data-e='\U0001F64F']"); pg.wait_for_timeout(900)
        chip = pg.locator(".bf-main .bf-msg:has(.bf-msg-t:has-text('Romans 8:28 " + u + "')) .bf-rxc[data-e='\U0001F64F']")
        ok(chip.count() == 1 and chip.get_attribute("aria-pressed") == "true" and chip.inner_text().strip().endswith("1"), tag + ": quick reaction makes a chip with 1")
        as_("ray", "PUT", "/api/fs/communities/" + K + "/channels/" + CH + "/message/" + r1["message"]["id"] + "/reactions/%F0%9F%99%8F")
        poll(pg); pg.wait_for_timeout(1200)
        shot(pg, tag + "-07-reactions")
        chip.click(); pg.wait_for_timeout(900)
        ok(chip.get_attribute("aria-pressed") == "false", tag + ": tapping my chip takes my reaction back")
        if mobile:
            pg.evaluate("""() => { const c = document.querySelector('.bf-main .bf-rxc[data-e]'); const r = c.getBoundingClientRect(); c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: r.left + 3, clientY: r.top + 3 })); }""")
            pg.wait_for_timeout(700); pg.evaluate("document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }))")
        else: chip.click(button="right")
        pg.wait_for_selector(".bf-xsheet.open .bf-xwho", timeout=4000); pg.wait_for_timeout(200)
        ok(pg.locator(".bf-xsheet .bf-xwho:has-text('@ray')").count() == 1, tag + ": long-press / right-click shows who reacted")
        shot(pg, tag + "-08-who-reacted"); xclose(pg)
        # full picker
        if not mobile:
            pg.locator(".bf-main .bf-msg:has(.bf-msg-t:has-text('Romans 8:28 " + u + "'))").last.hover(); pg.locator(".bf-main .bf-msg:has(.bf-msg-t:has-text('Romans 8:28 " + u + "')) .bf-mt[data-act='mreact']").last.click()
        else: open_sheet(pg, mobile, "Romans 8:28 " + u); pg.click(".bf-xsheet [data-x='picker']")
        pg.wait_for_timeout(400)
        ok(pg.locator(".bf-xsheet .bf-xge").count() > 60, tag + ": full emoji picker")
        shot(pg, tag + "-09-picker")
        pg.click(".bf-xsheet .bf-xge[data-e='\U0001F54A\ufe0f']"); pg.wait_for_timeout(900)
        ok(pg.locator(".bf-main .bf-msg:has(.bf-msg-t:has-text('Romans 8:28 " + u + "')) .bf-rxc.on").count() == 1, tag + ": picker reaction added")
        # ---- edit ----
        pg.fill(inp, "Typo mesage " + u); pg.press(inp, "Enter"); pg.wait_for_timeout(1000)
        open_sheet(pg, mobile, "Typo mesage " + u)
        ok(pg.locator(".bf-xsheet [data-x='edit']").count() == 1 and pg.locator(".bf-xsheet [data-x='report']").count() == 0, tag + ": my message: Edit, no Report")
        pg.click(".bf-xsheet [data-x='edit']"); pg.wait_for_timeout(300)
        ok(pg.input_value(inp) == "Typo mesage " + u and pg.locator(".bf-cbar:has-text('Editing message')").count() == 1, tag + ": edit fills the composer")
        shot(pg, tag + "-10-editing")
        pg.fill(inp, "Fixed message " + u); pg.press(inp, "Enter"); pg.wait_for_timeout(1000)
        ed = pg.locator(".bf-main .bf-msg:has-text('Fixed message " + u + "')")
        ok(ed.count() == 1 and ed.locator(".bf-edited").count() == 1, tag + ": edited text with (edited)")
        # ---- delete ----
        open_sheet(pg, mobile, "Fixed message " + u); pg.click(".bf-xsheet [data-x='delete']"); pg.wait_for_timeout(400)
        dialog_ok(pg); pg.wait_for_timeout(600)
        ok(pg.locator(".bf-main .bf-msg:has-text('Fixed message " + u + "')").count() == 0 and pg.locator(".bf-main .bf-msg.bf-deleted .bf-tomb").count() >= 1, tag + ": deleted message becomes a tombstone")
        shot(pg, tag + "-11-tombstone")
        # a reply to a deleted message says so
        rr = as_("ray", "POST", "/api/fs/communities/" + K + "/channels/" + CH + "/messages", {"text": "short-lived " + u})
        as_("ray", "POST", "/api/fs/communities/" + K + "/channels/" + CH + "/messages", {"text": "replying to it " + u, "replyTo": rr["message"]["id"]})
        as_("ray", "DELETE", "/api/fs/communities/" + K + "/channels/" + CH + "/message/" + rr["message"]["id"])
        pg.evaluate("window.BibleyFellowship._state.view && (window.BibleyFellowship._store.d['ch:%s'] = undefined)" % CH)
        to_chan(pg, mobile, CH); pg.wait_for_timeout(300)
        ok(pg.locator(".bf-main .bf-msg:has-text('replying to it " + u + "') .bf-reply-q.gone:has-text('Original message deleted')").count() == 1, tag + ": reply to a deleted message shows 'Original message deleted'")
        # ---- report a message (goes to the admin dashboard) ----
        open_sheet(pg, mobile, "replying to it " + u); pg.click(".bf-xsheet [data-x='report']"); pg.wait_for_timeout(300)
        ok(pg.locator(".bf-xsheet .bf-xradio").count() == 8, tag + ": report sheet with reasons")
        shot(pg, tag + "-12-report")
        pg.click(".bf-xsheet .bf-xradio:has-text('Spam')"); pg.fill(".bf-xsheet textarea[name=note]", "test report " + u); pg.click(".bf-xsheet button[type=submit]"); pg.wait_for_timeout(900)
        reps = as_("oliver", "GET", "/api/admin/reports")
        mine = [r for r in reps.get("reports", []) if r["note"] == "test report " + u]
        ok(len(mine) == 1 and mine[0]["reason"] == "spam" and mine[0]["target"]["username"] == "ray", tag + ": report reached the admin list")
        # ---- members, roles, kick, ban ----
        if mobile: pg.click(".bf-main .bf-dh [data-act='members']"); pg.wait_for_timeout(1000)
        else:
            if pg.locator(".bf-main .bf-members").count() == 0: pg.click(".bf-main .bf-dh [data-act='members']"); pg.wait_for_timeout(1000)
        ok(pg.locator(".bf-main .bf-memg").count() >= 2 and pg.locator(".bf-main .bf-memg").first.inner_text().upper().startswith("OWNER"), tag + ": members grouped by role, owner first")
        pg.click(".bf-main .bf-mem-b[data-u='ray']"); pg.wait_for_selector(".bf-xsheet.open"); pg.wait_for_timeout(500)
        ok(pg.locator(".bf-xsheet [data-x='kick']").count() == 1 and pg.locator(".bf-xsheet [data-x='ban']").count() == 1 and pg.locator(".bf-xsheet [data-x='setrole']").count() == 3, tag + ": member sheet with role, kick, ban")
        pg.click(".bf-xsheet [data-x='setrole'][data-r='mod']"); pg.wait_for_timeout(1200)
        ok(pg.locator(".bf-xsheet [data-x='setrole'][data-r='mod'][aria-pressed='true']").count() == 1, tag + ": Ray is now a Moderator")
        shot(pg, tag + "-13-member-sheet")
        xclose(pg); pg.wait_for_timeout(600)
        ok(pg.locator(".bf-main .bf-memg:has-text('Moderators')").count() == 1, tag + ": Moderators group in the panel")
        if mobile: pg.click(".bf-main .bf-sub [data-act='members']") if pg.locator(".bf-main .bf-sub [data-act='members']").count() else None
        # server settings -> roles
        if mobile:
            for _ in range(3):
                if pg.locator(".bf-sidehead [data-act='srvmenu']").is_visible(): break
                pg.locator(".bf-main .bf-back").first.click(); pg.wait_for_timeout(350)
        pg.click(".bf-sidehead [data-act='srvmenu']")
        pg.wait_for_timeout(250); pg.click(".bf-menu [data-act='srvsettings']"); pg.wait_for_timeout(1200)
        if os.environ.get("DBG"): shot(pg, tag + "-dbg-settings"); print(pg.evaluate("JSON.stringify(window.BibleyFellowship._state.view)"), pg.inner_text(".bf-main")[:400])
        ok(pg.locator(".bf-main .bf-fh:text-is('Roles')").count() == 1 and pg.locator(".bf-main .bf-fh:text-is('Bans')").count() == 1, tag + ": server settings has Roles and Bans")
        pg.click(".bf-main [data-act='rolenew']"); pg.wait_for_selector(".bf-xsheet.open input[name=name]"); pg.wait_for_timeout(300)
        rname = "Prayer " + tag[:1].upper() + u[-3:]
        pg.fill(".bf-xsheet input[name=name]", rname); pg.click(".bf-xsheet .bf-swatch[data-rc='plum']"); pg.click(".bf-xsheet label:has(input[value='del'])")
        pg.wait_for_timeout(350); shot(pg, tag + "-14-role-editor")
        ok(pg.is_checked(".bf-xsheet input[name=perm][value='del']"), tag + ": permission switch turns on")
        pg.click(".bf-xsheet button[type=submit]"); pg.wait_for_timeout(1300)
        ok(pg.locator(".bf-main .bf-rolerow:has-text('" + rname + "') .bf-rdot[data-rc='plum']").count() == 1, tag + ": custom role listed with its colour")
        roles = as_("oliver", "GET", "/api/fs/communities/" + K + "/roles")
        rr2 = [r for r in roles["roles"] if r["name"] == rname]
        ok(len(rr2) == 1 and rr2[0]["perms"] == ["del"] and rr2[0]["color"] == "plum", tag + ": role saved with colour and permission")
        shot(pg, tag + "-15-roles-settings")
        # give it to anna (member) and check her name colour in the members panel
        as_("anna", "POST", "/api/fs/communities/" + K + "/join")
        as_("oliver", "PUT", "/api/fs/communities/" + K + "/members/anna/roles/" + rr2[0]["id"])
        mem = as_("oliver", "GET", "/api/fs/communities/" + K + "/members")
        an = [m for m in mem["members"] if m["username"] == "anna"][0]
        ok(an["color"] == "plum" and an["top"]["name"] == rname, tag + ": member takes the role colour")
        # kick ray from the members sheet
        to_chan(pg, mobile, CH)
        if pg.locator(".bf-main .bf-members").count() == 0: pg.click(".bf-main .bf-dh [data-act='members']"); pg.wait_for_timeout(1000)
        ok(pg.locator(".bf-main .bf-mem-b[data-u='anna'] b[data-rc='plum']").count() == 1, tag + ": role colour on the username in the members panel")
        ok(pg.locator(".bf-main .bf-memg:has-text('" + rname + "')").count() == 1, tag + ": a group for the custom role")
        shot(pg, tag + "-16-members-by-role")
        pg.click(".bf-main .bf-mem-b[data-u='ray']"); pg.wait_for_selector(".bf-xsheet.open [data-x='kick']"); pg.click(".bf-xsheet [data-x='kick']"); pg.wait_for_timeout(300)
        dialog_ok(pg); pg.wait_for_timeout(800)
        ok(not any(m["username"] == "ray" for m in as_("oliver", "GET", "/api/fs/communities/" + K + "/members")["members"]), tag + ": Ray was kicked")
        ok(as_("ray", "POST", "/api/fs/communities/" + K + "/join").get("ok"), tag + ": a kicked member can rejoin")
        pg.wait_for_timeout(300); delete = pg.evaluate("delete window.BibleyFellowship._store.d['mem:%s']" % K)
        to_chan(pg, mobile, CH)
        if pg.locator(".bf-main .bf-members").count() == 0: pg.click(".bf-main .bf-dh [data-act='members']"); pg.wait_for_timeout(1000)
        pg.click(".bf-main .bf-mem-b[data-u='ray']"); pg.wait_for_selector(".bf-xsheet.open [data-x='ban']"); pg.click(".bf-xsheet [data-x='ban']"); pg.wait_for_timeout(300)
        dialog_ok(pg, "Testing the ban list " + u); pg.wait_for_timeout(800)
        bans = as_("oliver", "GET", "/api/fs/communities/" + K + "/bans")
        ok(any(x["user"]["username"] == "ray" and x["reason"] == "Testing the ban list " + u for x in bans.get("bans", [])), tag + ": Ray banned with a reason")
        ok(as_("ray", "POST", "/api/fs/communities/" + K + "/join").get("code") == "banned", tag + ": banned Ray can't rejoin")
        if mobile:
            for _ in range(3):
                if pg.locator(".bf-sidehead [data-act='srvmenu']").is_visible(): break
                pg.locator(".bf-main .bf-back").first.click(); pg.wait_for_timeout(350)
        pg.click(".bf-sidehead [data-act='srvmenu']"); pg.wait_for_timeout(250); pg.click(".bf-menu [data-act='srvsettings']"); pg.wait_for_timeout(1200)
        ok(pg.locator(".bf-main .bf-fsec:has(.bf-fh:text-is('Bans')) li:has-text('@ray')").count() == 1, tag + ": ban list shows Ray and the reason")
        shot(pg, tag + "-17-ban-list")
        pg.click(".bf-main [data-act='unban'][data-u='ray']"); pg.wait_for_timeout(300); dialog_ok(pg); pg.wait_for_timeout(800)
        ok(as_("ray", "POST", "/api/fs/communities/" + K + "/join").get("ok"), tag + ": unbanned Ray rejoins")
        as_("oliver", "PATCH", "/api/fs/communities/" + K + "/members/ray", {"role": "member"})
        as_("oliver", "DELETE", "/api/fs/communities/" + K + "/roles/" + rr2[0]["id"])
        # ---- admin dashboard: resolve the report ----
        pg.evaluate("window.BibleyFellowship.close(); window.BibleyCloudAI.openAdmin()"); pg.wait_for_timeout(2500)
        ok(pg.locator(".bad-rep:has-text('test report " + u + "')").count() == 1, tag + ": report is in the admin dashboard")
        shot(pg, tag + "-18-admin-reports")
        pg.locator(".bad-rep:has-text('test report " + u + "') [data-ra='resolve']").click(); pg.wait_for_timeout(1500)
        st = [r for r in as_("oliver", "GET", "/api/admin/reports?status=all")["reports"] if r["note"] == "test report " + u]
        ok(st and st[0]["status"] == "resolved", tag + ": resolved from the dashboard")
        pg.click(".bmv.bcl-adm .bmv-hb[data-x]"); pg.wait_for_timeout(500)
        # ---- Discord ----
        pg.evaluate("window.BibleyFellowship.open()"); pg.wait_for_timeout(700)
        a = pg.locator(".bf-rail a.bf-rail-b[href='https://discord.gg/caHK2bFAA']")
        ok(a.count() == 1 and a.get_attribute("target") == "_blank" and "noopener" in (a.get_attribute("rel") or ""), tag + ": Discord link on the server rail (new tab, noopener)")
        pg.click(".bf-rail [data-sec='discover']"); pg.wait_for_timeout(900)
        ok(pg.locator(".bf-list a.bf-discord[href='https://discord.gg/caHK2bFAA'][target=_blank]").count() == 1, tag + ": Join the Bibley Discord row in Discover")
        shot(pg, tag + "-19-discover-discord")
        pg.evaluate("window.BibleyFellowship.close(); window.BibleySettings && window.BibleySettings.open()"); pg.wait_for_timeout(1200)
        sd = pg.locator("a.bs-row[href='https://discord.gg/caHK2bFAA']")
        ok(sd.count() >= 1 and sd.first.get_attribute("rel").find("noopener") >= 0, tag + ": Join the Bibley Discord row in Settings")
        if sd.count(): sd.first.scroll_into_view_if_needed(); pg.wait_for_timeout(200)
        shot(pg, tag + "-20-settings-discord")
        ok(not errs, tag + ": no page errors " + json.dumps(errs[:5]))
        b.close()
    # ---- extra widths and themes (layout only) ----
    if os.environ.get("ONLY") in (None, "", "widths"):
        for (w, h, mob) in ((360, 760, True), (900, 820, False)):
            b, pg, errs = page(p, w, h, mob)
            pg.evaluate("window.BibleyFellowship.open()"); pg.wait_for_timeout(700)
            pg.click(".bf-rail [data-act='server'][data-id='" + K + "']"); pg.wait_for_timeout(800)
            if pg.locator(".bf-list .bf-chan[data-ch='" + CH + "']").is_visible(): pg.click(".bf-list .bf-chan[data-ch='" + CH + "']"); pg.wait_for_timeout(1200)
            for th in ("dark", "sepia", "light"):
                pg.evaluate("(t) => { const h = document.documentElement; h.classList.remove('theme-light','theme-sepia','theme-dark'); if (t !== 'dark') h.classList.add('theme-' + t); }", th); pg.wait_for_timeout(250)
                shot(pg, "w%d-%s-channel" % (w, th))
            ow = pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
            ok(ow, "w%d: no sideways scroll" % w)
            ok(not errs, "w%d: no page errors %s" % (w, json.dumps(errs[:3])))
            b.close()
print(("FAILED " if failed else "ok ") + str(passed) + " passed, " + str(failed) + " failed")
sys.exit(1 if failed else 0)
