# Bibley 10.10.4: translation licensing through the real UI (Playwright, Chromium, service workers blocked, hosts stubbed).
# Serve the repo on :8765 first:  (nohup python3 -m http.server 8765 >/dev/null 2>&1 &)
# Run: python3 tests/licensing-ui.py   -> prints a summary, writes tests/out/licensing-ui.json, exit 1 on any failure.
# Checks: a saved removed translation (NKJV) moves to the KJV with a one-time notice; removed translations aren't offered;
# nothing is requested from bolls.life; the ESV reads only through api.esv.org with the reader's key, shows Crossway's notice
# and esv.org link, and its words never reach an AI request (Pro chat); the NET shows "(NET)" linked to netbible.org.
import asyncio, json, os, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get("BIBLEY_URL", "http://localhost:8765/index.html")
ANSWER = "Here is a short answer.\n\nScripture:\nGod loves the world (John 3:16).\n\nInterpretation:\nLove first.\n\nFor your life:\nRest in it."
ESV_MARK = "ZQESVWORDS"
res, fails = {}, []
def check(name, cond, info=""):
    res[name] = {"ok": bool(cond), "info": info}
    if not cond: fails.append(name)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
        seen = {"bolls": 0, "esv": 0, "ai_bodies": []}
        async def handle(route):
            u = route.request.url
            if "bolls.life" in u:
                seen["bolls"] += 1; return await route.abort()
            if "api.esv.org" in u:
                seen["esv"] += 1
                body = " ".join("[%d] %s verse %d words." % (i, ESV_MARK, i) for i in range(1, 37))
                return await route.fulfill(status=200, content_type="application/json", body=json.dumps({"passages": [body]}))
            if "labs.bible.org" in u:
                return await route.fulfill(status=200, content_type="application/json", body=json.dumps([{"bookname": "John", "chapter": "3", "verse": str(i), "text": "NET verse %d." % i} for i in range(1, 37)]))
            if any(h in u for h in ("bibley-ai-proxy.vercel.app", "pollinations.ai", "api.llm7.io")):
                seen["ai_bodies"].append(route.request.post_data or "")
                return await route.fulfill(status=200, content_type="application/json", body=json.dumps({"choices": [{"message": {"role": "assistant", "content": ANSWER}, "finish_reason": "stop"}], "model": "stub", "text": ANSWER}))
            if any(h in u for h in ("supabase.co", "tab.bot", "workers.dev", "github.com/cubancorona", "githubusercontent", "huggingface.co", "cdn.jsdelivr.net")):
                return await route.abort()
            return await route.continue_()
        await ctx.route("**/*", handle)
        pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.goto(URL)
        await pg.wait_for_function("!!(window.BibleyStudio && BibleyStudio.APP_VERSION)", timeout=30000)
        ver = await pg.evaluate("BibleyStudio.APP_VERSION")
        # 1. a reader who had the NKJV
        await pg.evaluate("""(v) => { localStorage.clear(); localStorage.setItem('bibley_seen_version', v); localStorage.setItem('bible_version_a_v1','nkjv'); localStorage.setItem('bible_version_b_v1','nabre');
          localStorage.setItem('bible_last_pos_v1', JSON.stringify({bookIdx:42, chapter:3, version:'nkjv'})); localStorage.setItem('bible_search_index_v1', JSON.stringify({nkjv:{x:1}, kjv:{y:1}}));
          localStorage.setItem('bibley_ai_engine_v1', JSON.stringify({mode:'cloud', tier:'api', cloud:'groq'})); localStorage.setItem('bibley_planquiz_v1', JSON.stringify({seen:'2026-01-01', auto:'existing'})); }""", ver)
        await pg.reload()
        await pg.wait_for_function("!!(window.BibleyCore && document.getElementById('versionSelect').options.length > 5)", timeout=30000)
        await pg.wait_for_timeout(2500)
        st = await pg.evaluate("""() => ({ a: document.getElementById('versionSelect').value, b: localStorage.getItem('bible_version_b_v1'),
          pos: JSON.parse(localStorage.getItem('bible_last_pos_v1')||'{}').version, si: Object.keys(JSON.parse(localStorage.getItem('bible_search_index_v1')||'{}')),
          opts: [...document.getElementById('versionSelect').options].map(o=>o.value),
          dlg: [...document.querySelectorAll('body *')].some(e => e.children.length===0 && e.tagName!=='SCRIPT' && /Your Bible translation changed/.test(e.textContent||'')),
          head: (document.querySelector('.chapter-heading .eyebrow')||{}).textContent || '' })""")
        check("nkjv-moves-to-kjv", st["a"] == "kjv", st["a"])
        check("nabre-moves-to-dra", st["b"] == "dra", st["b"])
        check("last-position-version-fixed", st["pos"] == "kjv", st["pos"])
        check("search-index-purged", st["si"] == ["kjv"], st["si"])
        check("one-time-notice-shown", st["dlg"], "")
        removed = ["nkjv", "nlt", "csb", "nasb", "lsb", "mev", "rsv", "ceb", "amp", "msg", "gnt", "erv", "nlv", "cev", "cjb", "tlv", "nrsv", "isv", "nabre", "rsvce", "njb"]
        check("removed-not-offered", not any(r in st["opts"] for r in removed), [r for r in removed if r in st["opts"]])
        check("esv-net-still-offered", "esv" in st["opts"] and "net" in st["opts"], "")
        await pg.evaluate("document.querySelectorAll('.bdlg-wrap,.bd-wrap,[class*=dialog]').forEach(e=>{ const b=e.querySelector('button'); if(b) b.click(); })")
        await pg.reload(); await pg.wait_for_timeout(2500)
        again = await pg.evaluate("[...document.querySelectorAll('body *')].some(e => e.children.length===0 && e.tagName!=='SCRIPT' && /Your Bible translation changed/.test(e.textContent||''))")
        check("notice-only-once", not again, "")
        # 2. ESV with the reader's key: Crossway notice, esv.org link, and no ESV words to the AI
        await pg.evaluate("localStorage.setItem('bible_esv_api_key_v1','test-key'); localStorage.setItem('bible_version_a_v1','esv'); localStorage.setItem('bible_last_pos_v1', JSON.stringify({bookIdx:42, chapter:3, version:'esv'}))")
        await pg.reload()
        await pg.wait_for_function("document.querySelector('.verses-text span[data-verse]')", timeout=30000)
        await pg.wait_for_timeout(800)
        e = await pg.evaluate("""() => ({ txt: (document.querySelector('.verses-text')||{}).textContent||'', page: document.querySelector('.reader-inner').textContent,
          link: !![...document.querySelectorAll('.reader-inner a')].find(a=>a.href.startsWith('https://www.esv.org')), head: (document.querySelector('.chapter-heading .eyebrow')||{}).textContent||'' })""")
        check("esv-reads-via-api", seen["esv"] >= 1 and ESV_MARK in e["txt"], seen["esv"])
        check("esv-crossway-notice", "Users may not copy or download more than 500 verses" in e["page"] and e["link"], e["head"])
        await pg.evaluate("document.querySelectorAll('.st-wn-wrap,.pm-quiz-wrap').forEach(e=>e.remove()); document.querySelector('.verses-text span[data-verse=\"16\"]').click()")
        await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelectorAll('.fx-sheet-wrap,.vs-wrap').forEach(e=>e.remove()); document.getElementById('openAiBtn').click()")
        await pg.wait_for_timeout(500)
        await pg.evaluate("""() => { const t=[...document.querySelectorAll('button,[role=tab]')].find(b=>/^\\s*chat(bot)?\\s*$/i.test(b.textContent||'')); if(t) t.click(); }""")
        await pg.wait_for_selector("#aiChatInput", timeout=10000)
        await pg.fill("#aiChatInput", "What does this chapter teach about new birth?")
        await pg.press("#aiChatInput", "Enter")
        await pg.wait_for_timeout(600)
        try: await pg.wait_for_function("!document.getElementById('aiChatInput').disabled", timeout=45000)
        except Exception: pass
        bodies = seen["ai_bodies"]
        check("esv-chat-reached-ai", len(bodies) >= 1, len(bodies))
        check("esv-words-never-sent-to-ai", bodies and not any(ESV_MARK in x for x in bodies), [x[:200] for x in bodies if ESV_MARK in x][:1])
        # 3. NET: "(NET)" linked to netbible.org, chapter not kept
        await pg.evaluate("localStorage.setItem('bible_version_a_v1','net')"); await pg.reload()
        await pg.wait_for_function("document.querySelector('.verses-text span[data-verse]')", timeout=30000)
        n = await pg.evaluate("""() => ({ link: !![...document.querySelectorAll('.reader-inner a')].find(a=>a.href.startsWith('https://netbible.org') && /\\(NET\\)/.test(a.textContent)), txt: document.querySelector('.reader-inner').textContent })""")
        check("net-attribution", n["link"] and "Biblical Studies Press" in n["txt"], "")
        st2 = await pg.evaluate("BibleyCore.offline.status('net')")
        check("net-not-kept-offline", st2.get("state") == "never", st2)
        check("no-bolls-requests", seen["bolls"] == 0, seen["bolls"])
        check("no-page-errors", not errs, errs[:3])
        await b.close()
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    json.dump(res, open(os.path.join(HERE, "out", "licensing-ui.json"), "w"), indent=1)
    for k, v in res.items(): print(("PASS " if v["ok"] else "FAIL ") + k + ("" if v["ok"] else "  " + json.dumps(v["info"])[:300]))
    print("%d passed, %d failed" % (len(res) - len(fails), len(fails)))
    sys.exit(1 if fails else 0)

asyncio.run(main())
