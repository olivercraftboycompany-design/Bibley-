# Bibley 10.10.14: The Potter's Wheel as a hub (bibley-settings.js PAGES.potter + PAGES["potter:<group>"]).
# Serve the repo on :8765 first:  (nohup python3 -m http.server 8765 >/dev/null 2>&1 &)   (BIBLEY_URL= to point elsewhere)
# Run: python3 tests/potter-ui.py  -> prints a summary, exit 1 on any failure. Screenshots: SHOTS= (default ../bib-potter-shots).
# Dark and light themes at 390x844: the hub lists the groups with a summary line; each group opens on its own screen and Back
# returns to the hub; Settings search "font" / "welcome" opens the right group with the setting in view; open("appearance"),
# open("welcome"), open("layout"), open("potter","dock"), the Reading page's "How the page looks" row and the Tester row land in
# the right group; search labels read "The Potter's Wheel · <group>"; no page errors; nothing wider than the screen.
import asyncio, json, os, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get("BIBLEY_URL", "http://localhost:8765/index.html")
SHOTS = os.environ.get("SHOTS", os.path.join(HERE, "..", "..", "bib-potter-shots"))
res, fails = {}, []
def check(name, cond, info=""):
    res[name] = {"ok": bool(cond), "info": info}
    if not cond: fails.append(name)

THEMES = {"dark": {"theme": "dark"}, "light": {"theme": "light"}}
STATE = """() => { const r = document.querySelector('.bs-root'); return { open: r && r.classList.contains('open'), page: r && r.dataset.page,
  title: r && r.querySelector('.bs-title').textContent, back: r && r.querySelector('.bs-back').style.visibility }; }"""
INVIEW = """a => { const e = document.querySelector('.bs-root .bs-body [data-anchor="' + a + '"]'); if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= 40 && r.top < innerHeight - 40; }"""
OVERFLOW = """() => { const b = document.querySelector('.bs-root .bs-body'); const w = b.clientWidth; return [...b.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.bs-themes,.bs-fonts,.bwl-grads,.bs-tchips,.bs-dockpv,.bs-wlpv'); }).slice(0, 5).map(e => e.className + ' ' + Math.round(e.getBoundingClientRect().right)); }"""

async def main():
    os.makedirs(SHOTS, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for theme, prefs in THEMES.items():
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, service_workers="block", has_touch=True, is_mobile=True)
            async def handle(route):
                if route.request.url.startswith("http://localhost"): return await route.continue_()
                return await route.abort()
            await ctx.route("**/*", handle)
            pg = await ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" and "net::ERR" not in m.text and "Failed to load resource" not in m.text else None)
            await pg.goto(URL)
            await pg.wait_for_function("!!(window.BibleyStudio && BibleyStudio.APP_VERSION)", timeout=30000)
            ver = await pg.evaluate("BibleyStudio.APP_VERSION")
            await pg.evaluate("""([v, pr]) => { localStorage.clear(); localStorage.setItem('bibley_seen_version', v); localStorage.setItem('bibley_prefs_v1', JSON.stringify(pr));
              localStorage.setItem('bibley_planquiz_v1', JSON.stringify({seen:'2026-01-01', auto:'existing'})); try { localStorage.setItem('bibley_welcome_seen_v1', '1'); } catch (e) {} }""", [ver, prefs])
            await pg.reload()
            await pg.wait_for_function("!!(window.BibleySettings && window.BibleySettings.open)", timeout=30000)
            await pg.wait_for_timeout(1500)
            await pg.evaluate("(() => { try { BibleyFX.ui.closeSheet(); } catch (e) {} document.querySelectorAll('.st-wn-wrap,.pm-quiz-wrap,.bdlg-wrap,.bdlg-scrim,.bd-wrap,.btour-wrap,.bwl-wrap,.bwl').forEach(e=>e.remove()); })()")
            await pg.wait_for_timeout(300)
            t = theme
            check(t + ": version 10.10.14", ver == "10.10.14", ver)
            cls = await pg.evaluate("document.documentElement.className")
            check(t + ": theme applied", ("theme-light" in cls) == (theme == "light"), cls)

            # hub
            await pg.evaluate("BibleySettings.open('potter')"); await pg.wait_for_timeout(500)
            hub = await pg.evaluate("""() => [...document.querySelectorAll('.bs-pw-hub .bs-row')].map(r => ({ go: r.dataset.go, t: r.querySelector('.bs-t').childNodes[0].textContent, s: (r.querySelector('small') || {}).textContent }))""")
            st = await pg.evaluate(STATE)
            check(t + ": hub renders 4 groups (no Tester while locked)", [h["go"] for h in hub] == ["potter:look", "potter:text", "potter:home", "potter:open"] and st["page"] == "potter", hub)
            check(t + ": each hub row has a summary", all(h["s"] for h in hub), [h["s"] for h in hub])
            check(t + ": no jump chips, no stacked sections on hub", await pg.evaluate("!document.querySelector('.bs-root .bs-pw-jump') && !document.querySelector('.bs-root .bs-pw-sec')"))
            check(t + ": Start over button on hub", await pg.evaluate("!!document.querySelector('.bs-root .bs-pw-reset [data-act=reset]')"))
            check(t + ": hub fits the screen", not await pg.evaluate(OVERFLOW), await pg.evaluate(OVERFLOW))
            if theme == "dark": await pg.screenshot(path=os.path.join(SHOTS, "hub.png"))
            else: await pg.screenshot(path=os.path.join(SHOTS, "hub-light.png"))
            expect = {"potter:look": ("Colours & theme", "theme"), "potter:text": ("Text & reading", "font"), "potter:home": ("Home screen", "dock"), "potter:open": ("Opening & wallpaper", "wlon")}
            for go, (title, anc) in expect.items():
                await pg.click('.bs-pw-hub [data-go="' + go + '"]'); await pg.wait_for_timeout(400)
                st = await pg.evaluate(STATE)
                has = await pg.evaluate("a => !!document.querySelector('.bs-root .bs-body [data-anchor=\"' + a + '\"]')", anc)
                ov = await pg.evaluate(OVERFLOW)
                check(t + ": " + go + " opens with its settings", st["page"] == go and st["title"] == title and st["back"] == "visible" and has, st)
                check(t + ": " + go + " fits the screen", not ov, ov)
                if go == "potter:text":
                    check(t + ": text group also has Reading view", await pg.evaluate("!!document.querySelector('.bs-root [data-anchor=vnum]') && !!document.querySelector('.bs-root [data-anchor=stred]')"))
                    await pg.screenshot(path=os.path.join(SHOTS, "text.png" if theme == "dark" else "text-light.png"))
                if go == "potter:look":
                    await pg.screenshot(path=os.path.join(SHOTS, "look-" + theme + ".png"))
                if go == "potter:open":
                    check(t + ": open group has wallpaper", await pg.evaluate("!!document.querySelector('.bs-root [data-anchor=wallpaper]')"))
                    await pg.screenshot(path=os.path.join(SHOTS, "open-" + theme + ".png"))
                if go == "potter:home":
                    await pg.screenshot(path=os.path.join(SHOTS, "home-" + theme + ".png"))
                await pg.click(".bs-root .bs-back"); await pg.wait_for_timeout(400)
                st = await pg.evaluate(STATE)
                check(t + ": back from " + go + " returns to hub", st["page"] == "potter" and st["title"] == "The Potter\u2019s Wheel", st)
            # a setting changed inside a group re-renders in place and the hub summary follows
            await pg.click('.bs-pw-hub [data-go="potter:look"]'); await pg.wait_for_timeout(300)
            await pg.click('.bs-root [data-accent="sage"]'); await pg.wait_for_timeout(300)
            st = await pg.evaluate(STATE)
            await pg.click(".bs-root .bs-back"); await pg.wait_for_timeout(400)
            s = await pg.evaluate("(document.querySelector('.bs-pw-hub [data-go=\"potter:look\"] small') || {}).textContent")
            check(t + ": change stays in group, summary updates", st["page"] == "potter:look" and "Sage" in (s or ""), [st, s])
            await pg.evaluate("BibleySettings.close()"); await pg.wait_for_timeout(600)

            # search
            for q, label, page, anc in [("font", "The Potter\u2019s Wheel \u00b7 Text & reading", "potter:text", "font"), ("welcome", "The Potter\u2019s Wheel \u00b7 Opening & wallpaper", "potter:open", "wlon"),
                                        ("verse numbers", "The Potter\u2019s Wheel \u00b7 Text & reading", "potter:text", "vnum"), ("bottom bar", "The Potter\u2019s Wheel \u00b7 Home screen", "potter:home", "dock")]:
                await pg.evaluate("BibleySettings.open()"); await pg.wait_for_timeout(400)
                await pg.fill(".bs-root .bs-search input", q); await pg.wait_for_timeout(250)
                hits = await pg.evaluate("[...document.querySelectorAll('.bs-root .bs-hit')].map(b => [b.querySelector('.bs-t').childNodes[0].textContent, b.querySelector('small').textContent])")
                i = next((k for k, h in enumerate(hits) if h[1] == label), -1)
                check(t + ": search '" + q + "' labelled '" + label + "'", i >= 0, hits[:6])
                if i >= 0:
                    await pg.locator(".bs-root .bs-hit").nth(i).click(); await pg.wait_for_timeout(700)
                    st = await pg.evaluate(STATE); iv = await pg.evaluate(INVIEW, anc)
                    check(t + ": search '" + q + "' opens " + page + " with " + anc + " in view", st["page"] == page and iv, [st, iv])
                    await pg.click(".bs-root .bs-back"); await pg.wait_for_timeout(400)
                    st = await pg.evaluate(STATE)
                    check(t + ": back after search '" + q + "' goes to hub", st["page"] == "potter", st)
                await pg.evaluate("BibleySettings.close()"); await pg.wait_for_timeout(600)
            lab = await pg.evaluate("""() => { BibleySettings.open(); const i = document.querySelector('.bs-root .bs-search input'); i.value = 'potter'; i.dispatchEvent(new Event('input')); return [...document.querySelectorAll('.bs-root .bs-hit small')].map(x => x.textContent)[0]; }""")
            await pg.locator(".bs-root .bs-hit").first.click(); await pg.wait_for_timeout(500)
            st = await pg.evaluate(STATE)
            check(t + ": search 'potter' opens the hub", st["page"] == "potter", [lab, st])
            await pg.evaluate("BibleySettings.close()"); await pg.wait_for_timeout(600)

            # aliases and deep links
            for args, page, anc in [(["appearance"], "potter:look", None), (["welcome"], "potter:open", None), (["layout"], "potter:home", None), (["potter", "dock"], "potter:home", "dock"),
                                    (["potter", "pw-readview"], "potter:text", "pw-readview"), (["potter", "reset"], "potter", "reset"), (["appbg"], "potter", None)]:
                await pg.evaluate("a => BibleySettings.open(...a)", args); await pg.wait_for_timeout(700)
                st = await pg.evaluate(STATE); iv = (await pg.evaluate(INVIEW, anc)) if anc else True
                check(t + ": open" + json.dumps(args) + " -> " + page, st["page"] == page and iv, [st, iv])
                if page != "potter":
                    await pg.click(".bs-root .bs-back"); await pg.wait_for_timeout(400)
                    check(t + ": open" + json.dumps(args) + " back -> hub", (await pg.evaluate(STATE))["page"] == "potter")
                await pg.evaluate("BibleySettings.close()"); await pg.wait_for_timeout(600)
            # Reading page row
            await pg.evaluate("BibleySettings.open('reading')"); await pg.wait_for_timeout(400)
            await pg.click('.bs-root [data-ga="pw-readview"]'); await pg.wait_for_timeout(700)
            st = await pg.evaluate(STATE)
            check(t + ": Reading > How the page looks -> Text & reading at Reading view", st["page"] == "potter:text" and await pg.evaluate(INVIEW, "pw-readview"), st)
            await pg.evaluate("BibleySettings.close()"); await pg.wait_for_timeout(600)
            # Settings home > Look & feel row
            await pg.evaluate("BibleySettings.open()"); await pg.wait_for_timeout(400)
            await pg.click('.bs-root .bs-groups [data-go="potter"]'); await pg.wait_for_timeout(500)
            check(t + ": Settings > Look & feel row opens the hub", (await pg.evaluate(STATE))["page"] == "potter")
            await pg.evaluate("BibleySettings.close()"); await pg.wait_for_timeout(600)
            # nav menu item
            nm = await pg.evaluate("""() => { const s = document.body.innerHTML; return /The Potter\\u2019s Wheel|The Potter’s Wheel/.test(s); }""")
            # tips: welcome tip opens its group
            await pg.evaluate("BibleySettings.open('tips')"); await pg.wait_for_timeout(500)
            tg = await pg.evaluate("[...document.querySelectorAll('.bs-root .bs-tip-go')].filter(b => b.dataset.go === 'potter').map(b => [b.textContent, b.dataset.ga || ''])")
            check(t + ": tips still link to The Potter's Wheel", len(tg) > 0, tg)
            await pg.evaluate("BibleySettings.close()"); await pg.wait_for_timeout(600)

            # Tester unlocked
            await pg.evaluate("() => { const f = JSON.parse(localStorage.getItem('bibley_flags_v1') || '{}'); f.unlocked = true; f.flags = f.flags || {}; localStorage.setItem('bibley_flags_v1', JSON.stringify(f)); }")
            await pg.evaluate("BibleySettings.open('potter')"); await pg.wait_for_timeout(500)
            gos = await pg.evaluate("[...document.querySelectorAll('.bs-pw-hub .bs-row')].map(r => r.dataset.go)")
            check(t + ": Tester row shows when unlocked", gos[-1] == "potter:tester", gos)
            await pg.evaluate("BibleySettings.close()"); await pg.wait_for_timeout(600)
            await pg.evaluate("BibleySettings.open('tester')"); await pg.wait_for_timeout(400)
            await pg.click('.bs-root [data-ga="pw-tester"]'); await pg.wait_for_timeout(600)
            check(t + ": Tester > Test UI updates -> Tester group", (await pg.evaluate(STATE))["page"] == "potter:tester" and await pg.evaluate("!!document.querySelector('.bs-root [data-anchor=flags]')"))
            await pg.evaluate("BibleySettings.close()"); await pg.wait_for_timeout(600)
            await pg.evaluate("BibleySettings.open('appbg')"); await pg.wait_for_timeout(700)
            check(t + ": open('appbg') unlocked -> Tester group", (await pg.evaluate(STATE))["page"] == "potter:tester")
            await pg.evaluate("BibleySettings.close()"); await pg.wait_for_timeout(600)
            check(t + ": no page errors", not errs, errs[:5])
            await ctx.close()
        await b.close()
    ok = len(res) - len(fails)
    print("%d/%d checks passed" % (ok, len(res)))
    for f in fails: print("FAIL", f, json.dumps(res[f]["info"])[:400])
    sys.exit(1 if fails else 0)

asyncio.run(main())
