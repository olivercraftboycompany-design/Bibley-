"""Bible translations in other languages, through the reader (offline: only localhost is reachable).

For every new offline Bible: pick it, open John 3 (verse 16 present, lang attribute, native book name in the heading, RTL for
Arabic), spot-check Genesis 1:1, Psalm 23:1-6, Malachi 4:1-6, Joel 3:1, Romans 16:25-27 in KJV numbering, a missing verse never
crashes; Compare with the KJV side by side on John 3; whole-Bible search of a word in its language; the picker groups by language.

2026-12-27: the Bibles in other languages that download when picked (bible-languages.js, files on the bibley-bibles Worker) are
served to the page from the local build folder (BIBLEY_BIBLES_SITE, default ../bibley-bibles-site) at the same URL, so the test
stays offline. A sample of 20 (5 right-to-left, 11 non-Latin scripts) gets the same checks, plus: the download progress bar, the
"Downloaded" / "Available to download" markers, the picker header in the native language with the English name beside it,
search by English language name, and removing a download from the picker.

Run:  (nohup python3 -m http.server 8765 >/dev/null 2>&1 &) ; python3 tests/languages-ui.py   (--only=heb_mod,rvr1909  --remote-only)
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
SITE = os.environ.get("BIBLEY_BIBLES_SITE", os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "bibley-bibles-site")))
REMOTE_HOST = "https://bibley-bibles.bibley.workers.dev/"
SAMPLE = ["heb_mod", "pes_pbs", "urd_oucv", "ckb_bib", "uig_ara", "jpn_kou", "tha_com", "mya_jvb", "tam_irv", "ukr_pan", "srp_dkc", "dwr_ent",
          "guj_irv", "lao_bib", "swh_bib", "nld", "pol_wp", "epo_bfb", "sin_wp", "kan_irv"]
NOSPACE = ("ja", "th", "lo", "my")


def remote_expect():
    """(lang, search word, John's name in that Bible, rtl) for the sample, read from bible-languages.js and the built files."""
    import gzip
    js = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "bible-languages.js"), encoding="utf-8").read()
    cat = {o["id"]: o for o in json.loads(js[js.index("["):js.rindex("]") + 1])}
    out = {}
    for vid in SAMPLE:
        d = json.load(gzip.open(os.path.join(SITE, vid + ".json.gz")))
        v16 = d["b"][42][2][15]
        toks = [re.sub(r"^\W+|\W+$", "", t) for t in v16.split()]
        word = max(toks, key=len)
        if cat[vid]["lang"].split("-")[0] in NOSPACE:
            word = word[:3]
        out[vid] = (cat[vid]["lang"], word, d["n"][42], cat[vid].get("dir") == "rtl")
    return out


SPOTS = [(42, 3, 16), (0, 1, 1), (18, 23, 1), (18, 23, 6), (38, 4, 1), (38, 4, 6), (28, 3, 1), (44, 16, 25), (44, 16, 27)]
res, fails = {}, []
def check(name, cond, info=""):
    res[name] = {"ok": bool(cond), "info": info}
    if not cond: fails.append(name)
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else "  " + json.dumps(info, ensure_ascii=False)[:400]))

async def main():
    os.makedirs(SHOTS, exist_ok=True)
    only = [a.split("=", 1)[1] for a in sys.argv if a.startswith("--only=")]
    REM = remote_expect()
    NEW.update(REM)
    ids = only[0].split(",") if only else ([] if "--remote-only" in sys.argv else [k for k in NEW if k not in REM]) + SAMPLE
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}, service_workers="block")
        served = []
        async def handle(route):
            u = route.request.url
            if u.startswith("http://localhost"): return await route.continue_()
            if u.startswith(REMOTE_HOST):
                f = os.path.join(SITE, u[len(REMOTE_HOST):].split("?")[0])
                if os.path.isfile(f):
                    served.append(u)
                    return await route.fulfill(status=200, body=open(f, "rb").read(), headers={"content-type": "application/octet-stream", "access-control-allow-origin": "*"})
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
        check("picker lists the downloadable language Bibles too (%d)" % nvers, nvers >= 72 + 79, nvers)
        for g in ["Espa\u00f1ol", "Portugu\u00eas", "Fran\u00e7ais", "Deutsch", "\u4e2d\u6587", "\ud55c\uad6d\uc5b4"]:
            check("picker has a %s group" % g, any(x.startswith(g) for x in groups), groups)
        check("picker lists every version (%d)" % nvers, nvers >= 72, nvers)
        await pg.click("#versionBtn"); await pg.wait_for_selector(".vp-wrap.open .vp-sheet", timeout=5000); await pg.wait_for_timeout(300)
        ghs = await pg.evaluate("[...document.querySelectorAll('.vp-gh-n')].map(g => g.textContent)")
        check("picker headers are native language names", "Espa\u00f1ol" in ghs and "\u4e2d\u6587" in ghs and "\u0627\u0644\u0639\u0631\u0628\u064a\u0629" in ghs and "\u05e2\u05d1\u05e8\u05d9\u05ea" in ghs and "Kiswahili" in ghs, ghs)
        ghe = await pg.evaluate("[...document.querySelectorAll('.vp-gh')].filter(g => g.querySelector('.vp-gh-n').textContent === 'Kiswahili').map(g => (g.querySelector('.vp-gh-e') || {}).textContent)")
        check("language header shows the English name beside the native one (Kiswahili / Swahili)", ghe == ["Swahili"], ghe)
        nlang = await pg.evaluate("[...document.querySelectorAll('#versionSelect optgroup')].filter(g => /\u00b7/.test(g.label) && !/^Offline JSON/.test(g.label)).length")
        check("about 100 language groups in the picker (%d)" % nlang, nlang >= 90, nlang)
        tags = await pg.evaluate("(() => { const r = document.querySelector('.vp-row[data-id=swh_bib]'); return { dl: !!r.querySelector('.vp-tag.vp-dl'), t: r.querySelector('.vp-tag').title }; })()")
        check("a language not downloaded yet is marked Available to download with its size", tags["dl"] and tags["t"].startswith("Available to download") and "MB" in tags["t"], tags)
        await pg.fill(".vp-in", "swahili"); await pg.wait_for_timeout(250)
        vis = await pg.evaluate("[...document.querySelectorAll('.vp-row')].filter(r => !r.hidden && !r.closest('.vp-group').hidden).map(r => r.dataset.id)")
        check("picker search 'swahili' finds the Swahili Bible", vis == ["swh_bib"], vis)
        await pg.fill(".vp-in", "\u05e2\u05d1\u05e8"); await pg.wait_for_timeout(250)
        vis = await pg.evaluate("[...document.querySelectorAll('.vp-row')].filter(r => !r.hidden && !r.closest('.vp-group').hidden).map(r => r.dataset.id)")
        check("picker search in the native script finds Hebrew", "heb_mod" in vis, vis)
        await pg.fill(".vp-in", "")
        await pg.fill(".vp-in", "spanish"); await pg.wait_for_timeout(250)
        vis = await pg.evaluate("[...document.querySelectorAll('.vp-row')].filter(r => !r.hidden && !r.closest('.vp-group').hidden).map(r => r.dataset.id)")
        check("picker search 'spanish' finds RVR1909", "rvr1909" in vis, vis)
        await pg.screenshot(path=os.path.join(SHOTS, "lang-picker.png"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)

        await pg.evaluate("() => { window.__prog = []; addEventListener('bibley-bible-progress', e => window.__prog.push(e.detail)); }")
        for vid in ids:
            lang, word, john, rtl = NEW[vid]
            await pg.evaluate("""(v) => { const s = document.getElementById('versionSelect'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); BibleyCore.goTo(42, 3); }""", vid)
            try:
                await pg.wait_for_function("""(v) => BibleyCore.panes.a.version === v && BibleyCore.paneVerses('a') && document.querySelector('#readerA .verses-text, [data-pane=a] .verses-text, .verses-text') && document.querySelector('.chapter-heading .eyebrow') && document.querySelector('.chapter-heading .eyebrow').textContent.indexOf('offline JSON') >= 0""", arg=vid, timeout=45000)
            except Exception as e:
                check(vid + ": John 3 loads from the offline file", False, str(e)[:200]); continue
            await pg.wait_for_timeout(300)
            info = await pg.evaluate("""() => { const p = document.querySelector('.pane[data-pane=a]') || document; const vt = p.querySelector('.verses-text'), h = p.querySelector('.chapter-heading h1');
              const v16 = vt.querySelector('span[data-verse="16"]'); return { lang: vt.lang, dir: vt.dir, h1: h.textContent, h1lang: h.getAttribute('lang'), v16: v16 ? v16.textContent : '', n: (BibleyCore.paneVerses('a') || []).reduce((a, v) => a + (v.range ? v.range[1] - v.range[0] + 1 : 1), 0), spans: vt.querySelectorAll('span[data-verse]').length, eyebrow: p.querySelector('.chapter-heading .eyebrow').textContent }; }""")
            check(vid + ": John 3 has 36 verses incl. 3:16", info["n"] == 36 and len(info["v16"]) > 10, info)
            check(vid + ": verse text tagged lang=" + lang, info["lang"] == lang, info)
            check(vid + ": heading shows the native book name (" + john + ")", info["h1"] != info["h1"].upper() or info["h1"] == info["h1"].lower(), info["h1"])
            check(vid + ": heading book name is " + john, re.sub("[\u064b-\u0652]", "", john).lower() in re.sub("[\u064b-\u0652]", "", info["h1"]).lower(), info["h1"])
            check(vid + ": " + ("right-to-left" if rtl else "left-to-right"), (info["dir"] == "rtl") == rtl, info["dir"])
            if vid in REM:
                await pg.wait_for_timeout(500)
                pr = await pg.evaluate("(v) => { const p = window.__prog.filter(d => d.id === v); const bar = document.querySelector('.vp-dlbar'); return { n: p.length, done: p.some(d => d.done && !d.error), mid: p.some(d => !d.done), bar: bar ? bar.textContent : '', saved: BibleyCore.isJsonBibleSaved(v) }; }", vid)
                check(vid + ": download progress shown, then saved for offline", pr["done"] and pr["mid"] and ("downloaded" in pr["bar"] or "Downloading" in pr["bar"]) and pr["saved"], pr)
            spots = await pg.evaluate("""async ([v, spots]) => { const out = []; for (const [b, c, n] of spots) { try { const vs = await BibleyCore.getChapter(v, b, c); const x = vs.find(y => y.verse === n || (y.range && y.range[0] <= n && n <= y.range[1])); out.push([b, c, n, x ? x.text.slice(0, 70) : null]); } catch (e) { out.push([b, c, n, 'ERR ' + e.message]); } } return out; }""", [vid, SPOTS])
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
                await pg.wait_for_function("""() => { const a = document.querySelector('.pane[data-pane=a] .verses-text'), b = document.querySelector('.pane[data-pane=b] .verses-text'); return a && b && b.querySelectorAll('span[data-verse]').length === 36 && a.querySelectorAll('span[data-verse]').length === (BibleyCore.paneVerses('a') || []).length && (BibleyCore.paneVerses('a') || []).reduce((s, v) => s + (v.range ? v.range[1] - v.range[0] + 1 : 1), 0) === 36; }""", timeout=20000)
                cmp_ok = True
            except Exception:
                cmp_ok = False
            cm = await pg.evaluate("() => { const a = document.querySelector('.pane[data-pane=a] .verses-text'), b = document.querySelector('.pane[data-pane=b] .verses-text'); return { a: a && a.lang, b: b && b.lang, na: a && a.querySelectorAll('span[data-verse]').length, nb: b && b.querySelectorAll('span[data-verse]').length }; }")
            check(vid + ": compare view shows it beside the KJV (John 3, 36 + 36 verses)", cmp_ok and cm["a"] == lang, cm)
            await pg.wait_for_timeout(300)
            dm = await pg.evaluate("() => ({ marks: document.querySelectorAll('.pane .verses-text mark.bx-dw').length, chip: ((document.querySelector('.bx-dchip-t') || {}).textContent || '') })")
            check(vid + ": no word-difference marks across languages", dm["marks"] == 0 and "different" not in dm["chip"], dm)
            if vid in ("cuvs", "vandyck", "kor1910", "synodal", "heb_mod", "jpn_kou", "tha_com", "urd_oucv", "dwr_ent"):
                await pg.screenshot(path=os.path.join(SHOTS, "lang-%s.png" % vid))
            await pg.evaluate("() => { if (BibleyCore.isCompare()) document.getElementById('compareBtn').click(); }")
        rs = [v for v in ids if v in REM]
        if rs:
            v0 = rs[0]
            await pg.click("#versionBtn"); await pg.wait_for_selector(".vp-wrap.open .vp-sheet", timeout=5000); await pg.wait_for_timeout(300)
            await pg.click(".vp-chip[data-show=saved]"); await pg.wait_for_timeout(250)
            vis = await pg.evaluate("[...document.querySelectorAll('.vp-row')].filter(r => !r.hidden && !r.closest('.vp-group').hidden).map(r => r.dataset.id)")
            check("Downloaded filter lists the downloaded languages", all(v in vis for v in rs) and "swh_bib" in vis, vis)
            tg = await pg.evaluate("(v) => { const r = document.querySelector('.vp-row[data-id=\"' + v + '\"]'); return { t: (r.querySelector('.vp-tag') || {}).textContent, rm: !!r.querySelector('.vp-rm') }; }", v0)
            check(v0 + ": marked Downloaded with a remove button", tg["t"] == "Downloaded" and tg["rm"], tg)
            await pg.screenshot(path=os.path.join(SHOTS, "lang-picker-downloaded.png"))
            v1 = [v for v in rs if v != await pg.evaluate("BibleyCore.panes.a.version")][0] if len(rs) > 1 else v0
            await pg.click('.vp-row[data-id="%s"] .vp-rm' % v1)
            await pg.wait_for_selector(".bdlg-actions button", timeout=5000)
            await pg.evaluate("() => { const b = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /^Remove$/.test(b.textContent.trim())); if (b.length) b[b.length - 1].click(); }")
            await pg.wait_for_timeout(800)
            gone = await pg.evaluate("async (v) => ({ saved: BibleyCore.isJsonBibleSaved(v), st: (await BibleyCore.offline.status(v)).state, tag: (document.querySelector('.vp-row[data-id=\"' + v + '\"] .vp-tag') || {}).textContent || '' })", v1)
            check(v1 + ": remove download from the picker (not saved any more, marked Available to download again)", not gone["saved"] and gone["st"] == "not" and "MB" in gone["tag"], gone)
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
            check("downloadable Bibles came from the bibley-bibles host (%d files)" % len(served), len(served) >= len(rs), served[:3])
        check("no page errors", not errs, errs[:5])
        await b.close()
    print("\n%d passed, %d failed" % (len(res) - len(fails), len(fails)))
    sys.exit(1 if fails else 0)

asyncio.run(main())
