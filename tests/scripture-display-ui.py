# Bibley Phase 3: Scripture display through the real reader (Playwright, Chromium, service workers blocked, outside hosts stubbed).
# Serve the repo on :8765 first:  (nohup python3 -m http.server 8765 >/dev/null 2>&1 &)
# Run: python3 tests/scripture-display-ui.py   -> prints a summary, writes tests/out/scripture-display-ui.json (+ screenshots), exit 1 on failure.
# Checks that a reader can tell verse text, headings, notes and omitted verses apart: KJV Psalm 51 title above verse 1,
# no pilcrows, Matthew 3:15 spacing; WEB Song of Songs speaker lines outside the verse text; Selah set apart; BSB Matthew
# 17:21 shown as omitted with its footnote; T4T combined verse number and notation; tapping a verse still copies only the
# verse words; the edition line in Settings > Offline Bibles data.
import asyncio, json, os, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out"); os.makedirs(OUT, exist_ok=True)
URL = os.environ.get("BIBLEY_URL", "http://localhost:8765/index.html")
res, fails = {}, []
def check(name, cond, info=""):
    res[name] = {"ok": bool(cond), "info": info}
    if not cond: fails.append(name)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
        async def handle(route):
            u = route.request.url
            if any(h in u for h in ("supabase.co", "tab.bot", "workers.dev", "githubusercontent", "huggingface.co", "cdn.jsdelivr.net", "pollinations.ai", "api.llm7.io", "vercel.app", "bible-api.com", "helloao.org", "fonts.g")):
                return await route.abort()
            return await route.continue_()
        await ctx.route("**/*", handle)
        pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.goto(URL)
        await pg.wait_for_function("!!(window.BibleyStudio && BibleyStudio.APP_VERSION)", timeout=30000)
        ver = await pg.evaluate("BibleyStudio.APP_VERSION")
        await pg.evaluate("(v) => { localStorage.clear(); localStorage.setItem('bibley_seen_version', v); localStorage.setItem('bibley_planquiz_v1', JSON.stringify({seen:'2026-01-01', auto:'existing'})); }", ver)
        await pg.reload()
        await pg.wait_for_function("!!(window.BibleyCore && BibleyCore.panes)", timeout=30000)
        await pg.wait_for_timeout(1500)

        async def open_(version, b, c):
            await pg.evaluate("([v,b,c]) => { document.querySelectorAll('.bdlg-wrap,.bd-wrap,.st-wn-wrap,.pm-quiz-wrap').forEach(e=>e.remove()); BibleyCore.panes.a.version=v; BibleyCore.goTo(b,c); }", [version, b, c])
            await pg.wait_for_function("([b,c]) => { const s=document.querySelector('.pane[data-pane=\"a\"] .verses-text span[data-verse]'); const p=BibleyCore.panes.a; return s && p.bookIdx===b && p.chapter===c; }", arg=[b, c], timeout=60000)
            await pg.wait_for_timeout(600)
            await pg.evaluate("document.querySelectorAll('.open').forEach(e=>{ if(/sheet|scrim/.test(e.className)) e.classList.remove('open'); })")

        # KJV Psalm 51: title above verse 1, outside the verse span
        await open_("kjv", 18, 51)
        r = await pg.evaluate("""() => { const vt=document.querySelector('.pane[data-pane="a"] .verses-text'); const t=vt.querySelector('.bx-ptitle'); const v1=vt.querySelector('span[data-verse="1"]');
          return { title: t ? t.textContent : null, before: !!(t && v1 && (t.compareDocumentPosition(v1) & Node.DOCUMENT_POSITION_FOLLOWING)), inSpan: !!(t && t.closest('span[data-verse]')),
                   v1: v1 ? v1.textContent : '', pil: vt.textContent.indexOf('\\u00b6')>=0, selah: [...vt.querySelectorAll('em.bx-selah')].map(e=>e.closest('span[data-verse]') && e.closest('span[data-verse]').dataset.verse) } }""")
        check("kjv-ps51-title-shown", r["title"] and r["title"].startswith("To the chief Musician, A Psalm of David, when Nathan"), r["title"])
        check("kjv-ps51-title-apart", r["before"] and not r["inSpan"] and "chief Musician" not in r["v1"], r)
        await pg.screenshot(path=os.path.join(OUT, "scripture-kjv-ps51.png"))
        # KJV Psalm 3: Selah set apart but still part of verse 2's text; verse tap gives the verse words
        await open_("kjv", 18, 3)
        r = await pg.evaluate("""() => { const s=document.querySelector('.pane[data-pane="a"] .verses-text span[data-verse="2"]'); const e=s && s.querySelector('em.bx-selah');
          return { em: e ? e.textContent : null, text: s ? s.textContent : '', cache: (BibleyCore.paneVerses('a')||[])[1] } }""")
        check("selah-set-apart", r["em"] == "Selah." and "God. Selah." in r["text"].replace("  ", " "), r)
        check("selah-kept-in-verse-text", r["cache"] and r["cache"]["text"].endswith("in God. Selah."), r["cache"])
        # KJV Genesis 1 / Matthew 3: pilcrows gone, spaces restored
        await open_("kjv", 0, 1)
        g = await pg.evaluate("document.querySelector('.pane[data-pane=\"a\"] .verses-text').textContent")
        check("kjv-no-pilcrow", "\u00b6" not in g and "And God said, Let there be a firmament" in g, "")
        await open_("kjv", 39, 3)
        m = await pg.evaluate("document.querySelector('.pane[data-pane=\"a\"] .verses-text span[data-verse=\"15\"]').textContent")
        check("kjv-mt3-15-spacing", "unto him, Suffer it" in m and "righteousness. Then he" in m, m)
        # WEB Song of Songs 1: speaker lines outside / set apart from verse text
        await open_("web", 21, 1)
        r = await pg.evaluate("""() => { const vt=document.querySelector('.pane[data-pane="a"] .verses-text'); const s4=vt.querySelector('span[data-verse="4"]');
          return { heads: [...vt.querySelectorAll('.bx-vh-sp')].map(e=>[e.textContent, !!e.closest('span[data-verse]')]), v4data: (BibleyCore.paneVerses('a')||[])[3].text, marked: s4 && s4.dataset.bx } }""")
        check("web-song-speakers-shown", any(h[0] == "Beloved" for h in r["heads"]) and any(h[0] == "Friends" for h in r["heads"]), r["heads"][:6])
        check("web-song-verse-text-clean", "Friends" not in r["v4data"] and "Beloved" not in r["v4data"], r["v4data"])
        await pg.screenshot(path=os.path.join(OUT, "scripture-web-song1.png"))
        # tapping verse 4 hands the verse sheet only the verse words
        await pg.evaluate("document.querySelector('.pane[data-pane=\"a\"] .verses-text span[data-verse=\"4\"]').click()")
        await pg.wait_for_timeout(400)
        sv = await pg.evaluate("(BibleyCore.selectedVerse()||{}).text || ''")
        check("verse-tap-copies-verse-only", sv and "Friends" not in sv and "Beloved" not in sv, sv[:120])
        await pg.keyboard.press("Escape")
        # BSB Matthew 17: verse 21 omitted, with its note
        await open_("bsb", 39, 17)
        r = await pg.evaluate("""() => { const o=document.querySelector('.pane[data-pane="a"] .verses-text .bx-omit[data-omit="21"]'); if(!o) return null;
          const btn=o.querySelector('.bx-omit-why'); if(btn) btn.click(); const n=o.querySelector('.bx-omit-n');
          return { text:o.textContent, note: n && !n.hidden ? n.textContent : '', span: !!o.closest('span[data-verse]'), tag:o.tagName } }""")
        check("bsb-mt17-21-marked-omitted", r and "Not in the main text of the BSB" in r["text"] and not r["span"] and r["tag"] == "SMALL", r)
        check("bsb-mt17-21-note", r and "BYZ and TR include 21" in r["note"], r and r["note"])
        await pg.screenshot(path=os.path.join(OUT, "scripture-bsb-mt17.png"))
        # T4T Genesis 2: combined verse number, notation rendered (no raw markup)
        await open_("t4t", 0, 2)
        r = await pg.evaluate("""() => { const s=document.querySelector('.pane[data-pane="a"] .verses-text span[data-verse="16"]'); return { sup: s && s.querySelector('sup').textContent, has17: !!document.querySelector('.pane[data-pane="a"] .verses-text span[data-verse="17"]') } }""")
        check("t4t-combined-verse-number", r["sup"] == "16\u201317" and not r["has17"], r)
        await open_("t4t", 3, 23)
        r = await pg.evaluate("""() => { const s=document.querySelector('.pane[data-pane="a"] .verses-text span[data-verse="10"]'); return { txt: s.textContent, figs: [...s.querySelectorAll('abbr.bx-t4t-fig')].map(a=>[a.textContent,a.title]), alts: s.querySelectorAll('.bx-t4t-alt').length,
          data: (BibleyCore.paneVerses('a')||[])[9].text } }""")
        check("t4t-markup-rendered", "\u25c4" not in r["txt"] and "<" not in r["txt"] and "[RHQ]" not in r["txt"] and r["figs"] and r["figs"][0][1] == "Figure of speech: rhetorical question" and r["alts"] >= 2, r)
        check("t4t-data-unchanged", "[RHQ]" in r["data"], r["data"][:80])
        await pg.screenshot(path=os.path.join(OUT, "scripture-t4t-num23.png"))
        # edition line (Settings > Offline Bibles reads offline.status)
        st = await pg.evaluate("BibleyCore.offline.status('kjv')")
        check("edition-in-offline-status", "Edition: King James Version, 1769 standard text" in (st.get("edition") or "") and "copied 16 Oct 2026" in st.get("edition", ""), st.get("edition"))
        eb = await pg.evaluate("(document.querySelector('.pane[data-pane=\"a\"] .chapter-heading .eyebrow')||{}).title || ''")
        check("edition-on-chapter-eyebrow", eb.startswith("Edition: Translation for Translators"), eb)
        check("no-page-errors", not errs, errs[:3])
        await b.close()
    with open(os.path.join(OUT, "scripture-display-ui.json"), "w") as f: json.dump(res, f, indent=1)
    for k, v in res.items(): print(("PASS " if v["ok"] else "FAIL ") + k + ("" if v["ok"] else "  " + json.dumps(v["info"])[:300]))
    print("%d passed, %d failed" % (len(res) - len(fails), len(fails)))
    sys.exit(1 if fails else 0)

asyncio.run(main())
