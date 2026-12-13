# Bibley 10.10.11: the in-app translation picker (bibley-vpicker.js) through the real app (Playwright, Chromium, service workers
# blocked, every outside host stubbed or blocked; bolls.life answers with a stub chapter).
# Serve the repo on :8765 first:  (nohup python3 -m http.server 8765 >/dev/null 2>&1 &)   (BIBLEY_URL= to point elsewhere)
# Run: python3 tests/version-picker-ui.py   -> prints a summary, writes tests/out/version-picker-ui.json, exit 1 on any failure.
# At 360x740 and 1920x1080, in the dark, Night and light themes: the version button opens a dialog (bottom sheet on the phone,
# centred panel on the wide screen) with the current translation checked; search filters by code or name; Esc, the backdrop
# and Back close it; picking a row sets the hidden <select> (change event) and the choice survives a reload; arrow keys + Enter
# pick on the wide screen; the compare pane's picker sets the second translation; text contrast is readable in each theme.
# Screenshots of the open picker: shots/picker-<theme>-<w>.png (SHOTS= to change the folder).
import asyncio, json, os, re, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get("BIBLEY_URL", "http://localhost:8765/index.html")
SHOTS = os.environ.get("SHOTS", os.path.join(HERE, "..", "shots"))
res, fails = {}, []
def check(name, cond, info=""):
    res[name] = {"ok": bool(cond), "info": info}
    if not cond: fails.append(name)

THEMES = {
    "dark": {"prefs": {"theme": "dark"}, "settings": {}},
    "night": {"prefs": {"theme": "dark"}, "settings": {"mode": "night"}},
    "light": {"prefs": {"theme": "light"}, "settings": {}},
}
SIZES = [(360, 740), (1920, 1080)]

CONTRAST = """() => { const lum = c => { const m = c.match(/[\\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); const bi = s.backgroundImage; if (bi && bi !== 'none') { const m = bi.match(/rgba?\\([^)]+\\)/); if (m) return m[0]; } if (s.backgroundColor && !/rgba\\(0, 0, 0, 0\\)|transparent/.test(s.backgroundColor)) return s.backgroundColor; } return 'rgb(255,255,255)'; };
  const r = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const row = document.querySelector('.vp-row:not(.cur)'), c = row.querySelector('.vp-c'), n = row.querySelector('.vp-n'), gh = document.querySelector('.vp-gh');
  const bg = bgOf(document.querySelector('.vp-gh'));
  return { code: r(getComputedStyle(c).color, bg), name: r(getComputedStyle(n).color, bg), head: r(getComputedStyle(gh).color, bg), bg }; }"""

async def main():
    os.makedirs(SHOTS, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for (w, h) in SIZES:
            for theme, cfg in THEMES.items():
                tag = "%s-%d" % (theme, w)
                ctx = await b.new_context(viewport={"width": w, "height": h}, service_workers="block", has_touch=(w < 960))
                bolls = []
                async def handle(route):
                    u = route.request.url
                    if u.startswith("http://localhost"): return await route.continue_()
                    if "bolls.life/get-text/" in u:
                        bolls.append(u)
                        return await route.fulfill(status=200, content_type="application/json", body=json.dumps([{"pk": i, "verse": i, "text": "Stub verse %d." % i} for i in range(1, 32)]))
                    return await route.abort()
                await ctx.route("**/*", handle)
                pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
                await pg.goto(URL)
                await pg.wait_for_function("!!(window.BibleyStudio && BibleyStudio.APP_VERSION)", timeout=30000)
                ver = await pg.evaluate("BibleyStudio.APP_VERSION")
                await pg.evaluate("""([v, pr, st]) => { localStorage.clear(); localStorage.setItem('bibley_seen_version', v); localStorage.setItem('bible_version_a_v1', 'kjv'); localStorage.setItem('bible_version_b_v1', 'web');
                  localStorage.setItem('bibley_prefs_v1', JSON.stringify(pr)); localStorage.setItem('bibley_settings_v2', JSON.stringify(st));
                  localStorage.setItem('bibley_planquiz_v1', JSON.stringify({seen:'2026-01-01', auto:'existing'})); }""", [ver, cfg["prefs"], cfg["settings"]])
                await pg.reload()
                await pg.wait_for_function("!!(window.BibleyVPicker && document.getElementById('versionBtn')) && document.querySelector('.verses-text span[data-verse]')", timeout=30000)
                await pg.wait_for_timeout(1200)
                await pg.evaluate("(() => { try { if (window.BibleyFX && BibleyFX.ui && BibleyFX.ui.closeSheet) BibleyFX.ui.closeSheet(); } catch (e) {} document.querySelectorAll('.st-wn-wrap,.pm-quiz-wrap,.bdlg-wrap,.bdlg-scrim,.bd-wrap,.btour-wrap').forEach(e=>e.remove()); })()"); await pg.wait_for_timeout(400)
                cls = await pg.evaluate("document.documentElement.className")
                check(tag + ": theme applied", (theme == "light" and "theme-light" in cls) or (theme == "night" and "mode-night" in cls) or (theme == "dark" and "theme-light" not in cls and "mode-night" not in cls), cls)
                base = await pg.evaluate("""() => { const s = document.getElementById('versionSelect'), b = document.getElementById('versionBtn');
                  return { selHidden: getComputedStyle(s).display === 'none', btn: b.textContent.trim(), btnVisible: b.getBoundingClientRect().width > 0, popup: b.getAttribute('aria-haspopup') }; }""")
                check(tag + ": native select hidden, version button shows KJV", base["selHidden"] and base["btnVisible"] and base["btn"] == "KJV" and base["popup"] == "dialog", base)
                # open
                await pg.click("#versionBtn")
                await pg.wait_for_selector(".vp-wrap.open .vp-sheet", timeout=5000); await pg.wait_for_timeout(350)
                o = await pg.evaluate("""() => { const d = document.querySelector('.vp-sheet'), r = d.getBoundingClientRect(), cur = document.querySelector('.vp-row.cur');
                  return { role: d.getAttribute('role'), modal: d.getAttribute('aria-modal'), lb: document.querySelector('.vp-list').getAttribute('role'), opt: document.querySelectorAll('.vp-row[role=option]').length,
                    cur: cur && cur.dataset.id, ck: !!(cur && cur.querySelector('.vp-ck svg')), sel: cur && cur.getAttribute('aria-selected'), groups: [...document.querySelectorAll('.vp-gh')].map(g => g.textContent),
                    top: r.top, bottom: r.bottom, left: r.left, right: r.right, vw: innerWidth, vh: innerHeight, sticky: getComputedStyle(document.querySelector('.vp-gh')).position,
                    oneLine: [...document.querySelectorAll('.vp-row')].slice(0, 30).every(x => x.getBoundingClientRect().height < 60), focusIn: d.contains(document.activeElement),
                    longText: [...d.querySelectorAll('p')].length, liveTagged: [...document.querySelectorAll('.vp-row')].filter(x => x.querySelector('.vp-tag') && !BibleyCore.jsonBibles[x.dataset.id]).map(x => x.dataset.id), opts: document.getElementById('versionSelect').options.length }; }""")
                check(tag + ": dialog + listbox roles, every translation listed", o["role"] == "dialog" and o["modal"] == "true" and o["lb"] == "listbox" and o["opt"] == o["opts"] and o["opt"] >= 60, o)
                check(tag + ": current translation checked", o["cur"] == "kjv" and o["ck"] and o["sel"] == "true", o)
                check(tag + ": short sticky group headers", o["groups"][0] == "Original languages" and all(len(g) <= 22 for g in o["groups"]) and o["sticky"] == "sticky" and "Ancient versions" in o["groups"], o["groups"])
                check(tag + ": rows on one line, no helper paragraphs", o["oneLine"] and o["longText"] == 0, "")
                check(tag + ": focus inside the dialog", o["focusIn"], "")
                check(tag + ": 'offline' tag only on saved whole Bibles", o["liveTagged"] == [], o["liveTagged"])
                if w < 960: check(tag + ": bottom sheet, nearly full height", abs(o["bottom"] - o["vh"]) < 2 and o["top"] < o["vh"] * 0.2 and o["left"] <= 1, o)
                else: check(tag + ": centred panel", abs((o["left"] + o["right"]) / 2 - o["vw"] / 2) < 4 and o["top"] > 40 and o["bottom"] < o["vh"] - 40 and (o["right"] - o["left"]) <= 600, o)
                ct = await pg.evaluate(CONTRAST)
                check(tag + ": readable contrast (code, name, header)", ct["code"] >= 4.5 and ct["name"] >= 3.0 and ct["head"] >= 3.0, ct)
                if w == 360 or theme == "dark":
                    await pg.screenshot(path=os.path.join(SHOTS, "picker-%s-%d.png" % (theme, w)))
                # search: by code and by name
                await pg.fill(".vp-in", "esv")
                vis = await pg.evaluate("[...document.querySelectorAll('.vp-row')].filter(r => !r.hidden && !r.closest('.vp-group').hidden).map(r => r.dataset.id)")
                check(tag + ": search by code", vis == ["esv"], vis)
                await pg.fill(".vp-in", "septuagint")
                vis = await pg.evaluate("[...document.querySelectorAll('.vp-row')].filter(r => !r.hidden && !r.closest('.vp-group').hidden).map(r => r.dataset.id)")
                check(tag + ": search by name", vis == ["lxxe"], vis)
                await pg.fill(".vp-in", "zzzz")
                none = await pg.evaluate("!document.querySelector('.vp-none').hidden")
                check(tag + ": no-match message", none, "")
                if w == 360 and theme == "dark": await pg.fill(".vp-in", "good news"); await pg.screenshot(path=os.path.join(SHOTS, "picker-search-dark-360.png"))
                # Esc closes
                await pg.keyboard.press("Escape"); await pg.wait_for_timeout(350)
                closed = await pg.evaluate("!document.querySelector('.vp-wrap') && document.getElementById('versionBtn').getAttribute('aria-expanded') === 'false'")
                check(tag + ": Esc closes", closed, "")
                # backdrop closes
                await pg.click("#versionBtn"); await pg.wait_for_selector(".vp-wrap.open", timeout=5000); await pg.wait_for_timeout(300)
                await pg.mouse.click(w // 2, 8) if w < 960 else await pg.mouse.click(30, h // 2)
                await pg.wait_for_timeout(350)
                check(tag + ": backdrop closes", await pg.evaluate("!document.querySelector('.vp-wrap')"), "")
                # Back closes (and the page stays)
                url0 = pg.url
                await pg.click("#versionBtn"); await pg.wait_for_selector(".vp-wrap.open", timeout=5000); await pg.wait_for_timeout(300)
                await pg.go_back(); await pg.wait_for_timeout(500)
                check(tag + ": Back closes, page kept", await pg.evaluate("!document.querySelector('.vp-wrap') && !!document.getElementById('versionBtn')") and pg.url == url0, pg.url)
                # pick: by tap (phone) or keyboard (wide)
                await pg.click("#versionBtn"); await pg.wait_for_selector(".vp-wrap.open", timeout=5000); await pg.wait_for_timeout(300)
                await pg.evaluate("window.__chg = 0; document.getElementById('versionSelect').addEventListener('change', () => window.__chg++)")
                if w < 960:
                    await pg.fill(".vp-in", "esv"); await pg.tap('.vp-row[data-id="esv"]')
                    want = "esv"
                else:
                    await pg.fill(".vp-in", "")
                    await pg.keyboard.press("ArrowDown")
                    want = await pg.evaluate("document.querySelector('.vp-row.act').dataset.id")
                    await pg.keyboard.press("Enter")
                await pg.wait_for_timeout(600)
                pk = await pg.evaluate("({ v: document.getElementById('versionSelect').value, chg: window.__chg, open: !!document.querySelector('.vp-wrap'), btn: document.getElementById('versionBtn').textContent.trim(), saved: localStorage.getItem('bible_version_a_v1'), pane: BibleyCore.panes.a.version })")
                check(tag + ": picking sets the select (change) and closes", pk["v"] == want and pk["chg"] == 1 and not pk["open"] and pk["saved"] == want and pk["pane"] == want and want != "kjv", pk)
                if w >= 960: check(tag + ": arrow keys moved from KJV", want == "asv", want)
                await pg.reload()
                await pg.wait_for_function("!!document.getElementById('versionBtn') && document.querySelector('.verses-text span[data-verse]')", timeout=30000)
                await pg.wait_for_timeout(800)
                await pg.evaluate("(() => { try { if (window.BibleyFX && BibleyFX.ui && BibleyFX.ui.closeSheet) BibleyFX.ui.closeSheet(); } catch (e) {} document.querySelectorAll('.st-wn-wrap,.pm-quiz-wrap,.bdlg-wrap,.bdlg-scrim,.bd-wrap,.btour-wrap').forEach(e=>e.remove()); })()"); await pg.wait_for_timeout(400)
                after = await pg.evaluate("({ v: document.getElementById('versionSelect').value, btn: document.getElementById('versionBtn').textContent.trim() })")
                check(tag + ": choice persists after reload", after["v"] == want and after["btn"].lower() == want, after)
                # the compare pane's picker
                await pg.evaluate("(() => { try { if (window.BibleyFX && BibleyFX.ui && BibleyFX.ui.closeSheet) BibleyFX.ui.closeSheet(); } catch (e) {} document.querySelectorAll('.st-wn-wrap,.pm-quiz-wrap,.bdlg-wrap,.bdlg-scrim,.bd-wrap,.btour-wrap').forEach(e=>e.remove()); })()"); await pg.wait_for_timeout(400); await pg.evaluate("document.getElementById('compareBtn').click()")
                await pg.wait_for_timeout(800)
                bb = await pg.evaluate("(() => { const b = document.getElementById('versionBtnB'); return b ? { t: b.textContent.trim(), v: b.getBoundingClientRect().width > 0 } : null; })()")
                check(tag + ": compare pane has its own button", bb and bb["v"] and bb["t"] == "WEB", bb)
                if bb and bb["v"]:
                    await pg.click("#versionBtnB"); await pg.wait_for_selector(".vp-wrap.open", timeout=5000); await pg.wait_for_timeout(300)
                    cb = await pg.evaluate("({ cur: (document.querySelector('.vp-row.cur')||{}).dataset.id, title: document.querySelector('.vp-title').textContent })")
                    await pg.fill(".vp-in", "nkjv"); await pg.click('.vp-row[data-id="nkjv"]'); await pg.wait_for_timeout(600)
                    b2 = await pg.evaluate("({ v: document.getElementById('versionSelectB').value, a: document.getElementById('versionSelect').value, saved: localStorage.getItem('bible_version_b_v1'), btn: document.getElementById('versionBtnB').textContent.trim() })")
                    check(tag + ": compare picker sets the second translation", cb["cur"] == "web" and b2["v"] == "nkjv" and b2["saved"] == "nkjv" and b2["btn"] == "NKJV" and b2["a"] == want, [cb, b2])
                check(tag + ": no page errors", not errs, errs[:3])
                await ctx.close()
        await b.close()
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    json.dump(res, open(os.path.join(HERE, "out", "version-picker-ui.json"), "w"), indent=1)
    for k, v in res.items(): print(("PASS " if v["ok"] else "FAIL ") + k + ("" if v["ok"] else "  " + json.dumps(v["info"])[:300]))
    print("version-picker-ui: %d passed, %d failed" % (len(res) - len(fails), len(fails)))
    sys.exit(1 if fails else 0)

asyncio.run(main())
