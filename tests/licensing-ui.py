# Bibley translation licensing through the real UI (Playwright, Chromium, service workers blocked, hosts stubbed).
# 10.10.4 first version; 10.10.10: bolls.life translations are back and the ESV (reader's own API key) is removed.
# Serve the repo on :8765 first:  (nohup python3 -m http.server 8765 >/dev/null 2>&1 &)
# Run: python3 tests/licensing-ui.py   -> prints a summary, writes tests/out/licensing-ui.json, exit 1 on any failure.
# Checks: a saved NKJV / NABRE stays and reads from bolls.life (stubbed) with its credit line, no notice, saved position and
# search index kept; every bolls.life translation is offered and the ESV is not; a saved ESV (with a key) opens the KJV quietly,
# nothing goes to api.esv.org, no key prompt, the stored key is left alone; the NET shows "(NET)" linked to netbible.org.
import asyncio, json, os, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get("BIBLEY_URL", "http://localhost:8765/index.html")
ANSWER = "Here is a short answer.\n\nScripture:\nGod loves the world (John 3:16).\n\nInterpretation:\nLove first.\n\nFor your life:\nRest in it."
BOLLS_MARK = "ZQBOLLSWORDS"
res, fails = {}, []
def check(name, cond, info=""):
    res[name] = {"ok": bool(cond), "info": info}
    if not cond: fails.append(name)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
        seen = {"bolls": [], "esv": 0, "ai_bodies": []}
        async def handle(route):
            u = route.request.url
            if "bolls.life" in u:
                seen["bolls"].append(u)
                return await route.fulfill(status=200, content_type="application/json", body=json.dumps([{"pk": i, "verse": i, "text": "%s verse <i>%d</i> words." % (BOLLS_MARK, i)} for i in range(1, 37)]))
            if "esv.org" in u:
                seen["esv"] += 1; return await route.abort()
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
        # 1. a reader who had the NKJV (and NABRE in the second pane): kept, read from bolls.life, no notice
        await pg.evaluate("""(v) => { localStorage.clear(); localStorage.setItem('bibley_seen_version', v); localStorage.setItem('bible_version_a_v1','nkjv'); localStorage.setItem('bible_version_b_v1','nabre');
          localStorage.setItem('bible_last_pos_v1', JSON.stringify({bookIdx:42, chapter:3, version:'nkjv'})); localStorage.setItem('bible_search_index_v1', JSON.stringify({nkjv:{x:1}, kjv:{y:1}}));
          localStorage.setItem('bibley_ai_engine_v1', JSON.stringify({mode:'cloud', tier:'api', cloud:'groq'})); localStorage.setItem('bibley_planquiz_v1', JSON.stringify({seen:'2026-01-01', auto:'existing'})); }""", ver)
        await pg.reload()
        await pg.wait_for_function("!!(window.BibleyCore && document.getElementById('versionSelect').options.length > 5)", timeout=30000)
        await pg.wait_for_function("document.querySelector('.verses-text span[data-verse]')", timeout=30000)
        await pg.wait_for_timeout(2500)
        st = await pg.evaluate("""() => ({ a: document.getElementById('versionSelect').value, b: localStorage.getItem('bible_version_b_v1'),
          pos: JSON.parse(localStorage.getItem('bible_last_pos_v1')||'{}').version, si: Object.keys(JSON.parse(localStorage.getItem('bible_search_index_v1')||'{}')).sort(),
          opts: [...document.getElementById('versionSelect').options].map(o=>o.value),
          txt: (document.querySelector('.verses-text')||{}).textContent||'', page: document.querySelector('.reader-inner').textContent,
          dlg: [...document.querySelectorAll('body *')].some(e => e.children.length===0 && e.tagName!=='SCRIPT' && /Your Bible translation changed|is no longer in Bibley/.test(e.textContent||'')),
          head: (document.querySelector('.chapter-heading .eyebrow')||{}).textContent || '' })""")
        check("nkjv-kept", st["a"] == "nkjv", st["a"])
        check("nabre-kept", st["b"] == "nabre", st["b"])
        check("last-position-version-kept", st["pos"] == "nkjv", st["pos"])
        check("search-index-kept", st["si"] == ["kjv", "nkjv"], st["si"])
        check("no-removal-notice", not st["dlg"], "")
        check("nkjv-reads-from-bolls", any("bolls.life/get-text/NKJV/43/3/" in u for u in seen["bolls"]) and BOLLS_MARK in st["txt"] and "<i>" not in st["txt"], seen["bolls"][:2])
        check("bolls-credit-line", "Read online via bolls.life." in st["page"], st["head"])
        back = ["nkjv", "nlt", "csb", "nasb", "lsb", "mev", "rsv", "ceb", "amp", "msg", "gnt", "erv", "nlv", "cev", "cjb", "tlv", "nrsv", "isv", "nabre", "rsvce", "njb"]
        check("bolls-translations-offered", all(r in st["opts"] for r in back), [r for r in back if r not in st["opts"]])
        check("esv-not-offered-net-offered", "esv" not in st["opts"] and "net" in st["opts"], "")
        so = await pg.evaluate("BibleyCore.offline.status('nkjv')")
        check("nkjv-chapters-kept-as-opened", so.get("kind") == "live" and so.get("state") != "never", so)
        # 2. a reader who had the ESV with a key: KJV, quietly; nothing to api.esv.org; key left alone
        await pg.evaluate("localStorage.setItem('bible_esv_api_key_v1','test-key'); localStorage.setItem('bible_version_a_v1','esv'); localStorage.setItem('bible_version_b_v1','esv'); localStorage.setItem('bible_last_pos_v1', JSON.stringify({bookIdx:42, chapter:3, version:'esv'})); localStorage.setItem('bible_search_index_v1', JSON.stringify({esv:{x:1}, kjv:{y:1}}))")
        await pg.reload()
        await pg.wait_for_function("document.querySelector('.verses-text span[data-verse]')", timeout=30000)
        await pg.wait_for_timeout(1500)
        e = await pg.evaluate("""() => ({ a: document.getElementById('versionSelect').value, va: localStorage.getItem('bible_version_a_v1'), vb: localStorage.getItem('bible_version_b_v1'),
          pos: JSON.parse(localStorage.getItem('bible_last_pos_v1')||'{}'), si: Object.keys(JSON.parse(localStorage.getItem('bible_search_index_v1')||'{}')),
          key: localStorage.getItem('bible_esv_api_key_v1'), txt: (document.querySelector('.verses-text')||{}).textContent||'',
          prompt: [...document.querySelectorAll('body *')].some(e => e.children.length===0 && e.tagName!=='SCRIPT' && /ESV API key|Your Bible translation changed/.test(e.textContent||'')) })""")
        check("esv-moves-to-kjv", e["a"] == "kjv" and e["va"] == "kjv" and e["vb"] == "kjv", [e["a"], e["va"], e["vb"]])
        check("esv-position-kept-on-kjv", e["pos"].get("version") == "kjv" and e["pos"].get("bookIdx") == 42 and e["pos"].get("chapter") == 3, e["pos"])
        check("esv-kjv-text-shown", "born again" in e["txt"], e["txt"][:80])
        check("esv-search-index-dropped", e["si"] == ["kjv"], e["si"])
        check("esv-quiet-no-prompt", not e["prompt"], "")
        check("no-esv-requests", seen["esv"] == 0, seen["esv"])
        check("esv-key-left-alone", e["key"] == "test-key", e["key"])
        # 3. NET: "(NET)" linked to netbible.org, chapter not kept
        await pg.evaluate("localStorage.setItem('bible_version_a_v1','net')"); await pg.reload()
        await pg.wait_for_function("document.querySelector('.verses-text span[data-verse]')", timeout=30000)
        n = await pg.evaluate("""() => ({ link: !![...document.querySelectorAll('.reader-inner a')].find(a=>a.href.startsWith('https://netbible.org') && /\\(NET\\)/.test(a.textContent)), txt: document.querySelector('.reader-inner').textContent })""")
        check("net-attribution", n["link"] and "Biblical Studies Press" in n["txt"], "")
        st2 = await pg.evaluate("BibleyCore.offline.status('net')")
        check("net-not-kept-offline", st2.get("state") == "never", st2)
        check("no-page-errors", not errs, errs[:3])
        await b.close()
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    json.dump(res, open(os.path.join(HERE, "out", "licensing-ui.json"), "w"), indent=1)
    for k, v in res.items(): print(("PASS " if v["ok"] else "FAIL ") + k + ("" if v["ok"] else "  " + json.dumps(v["info"])[:300]))
    print("%d passed, %d failed" % (len(res) - len(fails), len(fails)))
    sys.exit(1 if fails else 0)

asyncio.run(main())
