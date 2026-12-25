"""Bible translations in other languages, through the reader (offline: only localhost is reachable).

For every new offline Bible: pick it, open John 3 (verse 16 present, lang attribute, native book name in the heading, RTL for
Arabic), spot-check Genesis 1:1, Psalm 23:1-6, Malachi 4:1-6, Joel 3:1, Romans 16:25-27 in KJV numbering, a missing verse never
crashes; Compare with the KJV side by side on John 3; whole-Bible search of a word in its language; the picker groups by language.

Run:  (nohup python3 -m http.server 8765 >/dev/null 2>&1 &) ; python3 tests/languages-ui.py
"""
import asyncio, json, os, re, sys
from playwright.async_api import async_playwright

URL = os.environ.get("BIBLEY_URL", "http://localhost:8765/index.html")
SHOTS = os.environ.get("SHOTS", os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"))
# id: (lang, word to search, expected native name of John, rtl)
NEW = {
    "rvr1909": ("es", "pastor", "Juan", False),
    "almeida": ("pt", "pastor", "João", False),
    "lsg": ("fr", "berger", "Jean", False),
    "lut1912": ("de", "Hirte", "Johannes", False),
    "riveduta": ("it", "pastore", "Giovanni", False),
    "diodati": ("it", "pastore", "Giovanni", False),
    "synodal": ("ru", "Пастырь", "Иоанна", False),
    "cuvs": ("zh-Hans", "牧者", "约翰", False),
    "cuv": ("zh-Hant", "牧者", "約翰", False),
    "kor1910": ("ko", "목자", "요한", False),
    "vandyck": ("ar", "راعي", "يوحنا", True),
    "clementine": ("la", "pastor", "Iohannem", False),
    "tglulb": ("tl", "pastol", "Juan", False),
    "vie1934": ("vi", "chăn", "Giăng", False),
    "hinirv": ("hi", "चरवाहा", "यूहन्ना", False),
}
SPOTS = [(42, 3, 16), (0, 1, 1), (18, 23, 1), (18, 23, 6), (38, 4, 1), (38, 4, 6), (28, 3, 1), (44, 16, 25), (44, 16, 27)]
res, fails = {}, []
def check(name, cond, info=""):
    res[name] = {"ok": bool(cond), "info": info}
    if not cond: fails.append(name)
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else "  " + json.dumps(info, ensure_ascii=False)[:400]))

async def main():
    os.makedirs(SHOTS, exist_ok=True)
    only = [a.split("=", 1)[1] for a in sys.argv if a.startswith("--only=")]
    ids = only[0].split(",") if only else list(NEW)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}, service_workers="block")
        async def handle(route):
            u = route.request.url
            if u.startswith("http://localhost"): return await route.continue_()
            return await route.abort()
        await ctx.route("**/*", handle)
        pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        await pg.goto(URL)
        await pg.wait_for_function("!!(window.BibleyStudio && BibleyStudio.APP_VERSION)", timeout=30000)
        ver = await pg.evaluate("BibleyStudio.APP_VERSION")
        await pg.evaluate("""(v) => { localStorage.clear(); localStorage.setItem('bibley_seen_version', v); localStorage.setItem('bible_version_a_v1', 'kjv'); localStorage.setItem('bible_version_b_v1', 'kjv');
          localStorage.setItem('bibley_planquiz_v1', JSON.stringify({seen:'2026-01-01', auto:'existing'})); }""", ver)
        await pg.reload()
        await pg.wait_for_function("!!window.BibleyCore && document.querySelector('.verses-text span[data-verse]')", timeout=30000)
        await pg.wait_for_timeout(1000)
        await pg.evaluate("(() => { try { if (window.BibleyFX && BibleyFX.ui && BibleyFX.ui.closeSheet) BibleyFX.ui.closeSheet(); } catch (e) {} document.querySelectorAll('.st-wn-wrap,.pm-quiz-wrap,.bdlg-wrap,.bdlg-scrim,.bd-wrap,.btour-wrap').forEach(e=>e.remove()); })()")
        # picker groups
        groups = await pg.evaluate("[...document.querySelectorAll('#versionSelect optgroup')].map(g => g.label)")
        nvers = await pg.evaluate("document.querySelectorAll('#versionSelect option').length")
        for g in ["Espa\u00f1ol", "Portugu\u00eas", "Fran\u00e7ais", "Deutsch", "\u4e2d\u6587", "\ud55c\uad6d\uc5b4"]:
            check("picker has a %s group" % g, any(x.startswith(g) for x in groups), groups)
        check("picker lists every version (%d)" % nvers, nvers >= 72, nvers)
        await pg.click("#versionBtn"); await pg.wait_for_selector(".vp-wrap.open .vp-sheet", timeout=5000); await pg.wait_for_timeout(300)
        ghs = await pg.evaluate("[...document.querySelectorAll('.vp-gh')].map(g => g.textContent)")
        check("picker headers are native language names", "Espa\u00f1ol" in ghs and "\u4e2d\u6587" in ghs and "\u0627\u0644\u0639\u0631\u0628\u064a\u0629" in ghs and all(len(g) <= 22 for g in ghs), ghs)
        await pg.fill(".vp-in", "spanish"); await pg.wait_for_timeout(250)
        vis = await pg.evaluate("[...document.querySelectorAll('.vp-row')].filter(r => !r.hidden && !r.closest('.vp-group').hidden).map(r => r.dataset.id)")
        check("picker search 'spanish' finds RVR1909", "rvr1909" in vis, vis)
        await pg.screenshot(path=os.path.join(SHOTS, "lang-picker.png"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)

        for vid in ids:
            lang, word, john, rtl = NEW[vid]
            await pg.evaluate("""(v) => { const s = document.getElementById('versionSelect'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); BibleyCore.goTo(42, 3); }""", vid)
            try:
                await pg.wait_for_function("""(v) => BibleyCore.panes.a.version === v && BibleyCore.paneVerses('a') && document.querySelector('#readerA .verses-text, [data-pane=a] .verses-text, .verses-text') && document.querySelector('.chapter-heading .eyebrow') && document.querySelector('.chapter-heading .eyebrow').textContent.indexOf('offline JSON') >= 0""", arg=vid, timeout=45000)
            except Exception as e:
                check(vid + ": John 3 loads from the offline file", False, str(e)[:200]); continue
            await pg.wait_for_timeout(300)
            info = await pg.evaluate("""() => { const p = document.querySelector('.pane[data-pane=a]') || document; const vt = p.querySelector('.verses-text'), h = p.querySelector('.chapter-heading h1');
              const v16 = vt.querySelector('span[data-verse="16"]'); return { lang: vt.lang, dir: vt.dir, h1: h.textContent, h1lang: h.getAttribute('lang'), v16: v16 ? v16.textContent : '', n: vt.querySelectorAll('span[data-verse]').length, eyebrow: p.querySelector('.chapter-heading .eyebrow').textContent }; }""")
            check(vid + ": John 3 has 36 verses incl. 3:16", info["n"] == 36 and len(info["v16"]) > 10, info)
            check(vid + ": verse text tagged lang=" + lang, info["lang"] == lang, info)
            check(vid + ": heading shows the native book name (" + john + ")", info["h1"] != info["h1"].upper() or info["h1"] == info["h1"].lower(), info["h1"])
            check(vid + ": heading book name is " + john, john.lower() in re.sub("[\u064b-\u0652]", "", info["h1"]).lower(), info["h1"])
            check(vid + ": " + ("right-to-left" if rtl else "left-to-right"), (info["dir"] == "rtl") == rtl, info["dir"])
            spots = await pg.evaluate("""async ([v, spots]) => { const out = []; for (const [b, c, n] of spots) { try { const vs = await BibleyCore.getChapter(v, b, c); const x = vs.find(y => y.verse === n); out.push([b, c, n, x ? x.text.slice(0, 70) : null]); } catch (e) { out.push([b, c, n, 'ERR ' + e.message]); } } return out; }""", [vid, SPOTS])
            bad = [s for s in spots if not s[3] or s[3].startswith("ERR")]
            check(vid + ": spot verses (Jn 3:16, Gn 1:1, Ps 23:1/6, Mal 4:1/6, Joel 3:1, Rom 16:25/27) present", not bad, spots)
            # missing / out-of-range verses don't crash
            miss = await pg.evaluate("""async (v) => { try { const vs = await BibleyCore.getChapter(v, 17, 38); return { ok: true, n: vs.length }; } catch (e) { return { ok: e.message === 'not-in-this-translation', err: e.message }; } }""", vid)
            check(vid + ": a chapter with gaps still loads", miss.get("ok"), miss)
            # search
            await pg.evaluate("() => { const i = document.getElementById('scriptureSearch'); i.value = ''; }")
            await pg.evaluate("() => document.getElementById('ssWholeBibleBtn').click()")
            await pg.wait_for_timeout(400)
            await pg.evaluate("(w) => { const i = document.getElementById('scriptureSearch'); i.value = w; i.dispatchEvent(new Event('input', { bubbles: true })); }", word)
            await pg.wait_for_timeout(700)
            sr = await pg.evaluate("() => { const r = document.getElementById('scriptureSearchResults'); return { note: (r.querySelector('.ss-note') || {}).textContent || '', items: r.querySelectorAll('.ss-item').length, marks: r.querySelectorAll('mark').length, first: (r.querySelector('.ss-text') || {}).textContent || '', label: document.getElementById('ssScopeLabel').textContent }; }")
            check(vid + ": whole-Bible search for '" + word + "' finds verses", sr["items"] > 0 and "whole Bible" in sr["label"], sr)
            # compare with KJV
            await pg.evaluate("() => { if (!BibleyCore.isCompare()) document.getElementById('compareBtn').click(); const s = document.getElementById('versionSelectB'); s.value = 'kjv'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
            try:
                await pg.wait_for_function("""() => { const a = document.querySelector('.pane[data-pane=a] .verses-text'), b = document.querySelector('.pane[data-pane=b] .verses-text'); return a && b && b.querySelectorAll('span[data-verse]').length === 36 && a.querySelectorAll('span[data-verse]').length === 36; }""", timeout=20000)
                cmp_ok = True
            except Exception:
                cmp_ok = False
            cm = await pg.evaluate("() => { const a = document.querySelector('.pane[data-pane=a] .verses-text'), b = document.querySelector('.pane[data-pane=b] .verses-text'); return { a: a && a.lang, b: b && b.lang, na: a && a.querySelectorAll('span[data-verse]').length, nb: b && b.querySelectorAll('span[data-verse]').length }; }")
            check(vid + ": compare view shows it beside the KJV (John 3, 36 + 36 verses)", cmp_ok and cm["a"] == lang, cm)
            await pg.wait_for_timeout(300)
            dm = await pg.evaluate("() => ({ marks: document.querySelectorAll('.pane .verses-text mark.bx-dw').length, chip: ((document.querySelector('.bx-dchip-t') || {}).textContent || '') })")
            check(vid + ": no word-difference marks across languages", dm["marks"] == 0 and "different" not in dm["chip"], dm)
            if vid in ("cuvs", "vandyck", "kor1910", "synodal"):
                await pg.screenshot(path=os.path.join(SHOTS, "lang-%s.png" % vid))
            await pg.evaluate("() => { if (BibleyCore.isCompare()) document.getElementById('compareBtn').click(); }")
        check("no page errors", not errs, errs[:5])
        await b.close()
    print("\n%d passed, %d failed" % (len(res) - len(fails), len(fails)))
    sys.exit(1 if fails else 0)

asyncio.run(main())
