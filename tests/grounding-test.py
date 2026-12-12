# Bibley 10.10.3: AI Scripture verification, offline. Each answer in tests/fixtures/ai-answers.json (10 real Bibley Cloud answers
# from the 2026-12-12 audit + written cases) goes through the app's own formatCited + verifyRefs + quote grounding, exactly what a
# chat answer gets, with every outside host blocked (texts come from the Bibles bundled in bibles/ and the on-device KJV).
# Serve the repo on :8765 first:  (nohup python3 -m http.server 8765 >/dev/null 2>&1 &)
# Run: python3 tests/grounding-test.py   -> writes tests/out/grounding.json, exit 1 on any failed expectation.
import asyncio, json, os, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get("BIBLEY_URL", "http://localhost:8765/index.html")
FIX = json.load(open(os.path.join(HERE, "fixtures", "ai-answers.json"), encoding="utf-8"))["cases"]

READ = """(id) => { const d=document.getElementById(id);
  const chips=[...d.querySelectorAll('.vref')].map(b=>({ ref: b.dataset.ref, text: b.textContent, cls: [...b.classList].filter(c=>c!=='vref') }));
  return { chips, unchecked: !!d.querySelector('.ai-unchecked'), uncheckedText: (d.querySelector('.ai-unchecked')||{}).textContent||'',
    tags: [...d.querySelectorAll('.ai-quote-tag')].map(t=>t.className.replace('ai-quote-tag','').trim()+':'+t.textContent),
    quotes: [...d.querySelectorAll('.ai-quote')].map(q=>[...q.classList].filter(c=>c!=='ai-quote').join(',')), done: d.dataset.grounding||'' }; }"""

def has(chips, ref, cls):
    return any((c["ref"] == ref or c["text"].startswith(ref)) and cls in c["cls"] for c in chips)
def present(chips, ref):
    return any(c["ref"] == ref or c["text"].startswith(ref) for c in chips)

def judge(r, e):
    bad = []
    for ref in e.get("ok", []):
        if not has(r["chips"], ref, "quote-ok"): bad.append("no check on " + ref)
    for ref in e.get("not_ok", []):
        if has(r["chips"], ref, "quote-ok"): bad.append("check shown on " + ref)
    for ref in e.get("bad", []):
        if not has(r["chips"], ref, "bad"): bad.append(ref + " not marked made-up")
    for ref in e.get("not_bad", []):
        if has(r["chips"], ref, "bad"): bad.append(ref + " wrongly marked made-up")
    for ref in e.get("neutral", []):
        if not has(r["chips"], ref, "ref-ok") or has(r["chips"], ref, "quote-ok"): bad.append(ref + " not a neutral reference chip")
    if e.get("unchecked") is True and not r["unchecked"]: bad.append("no 'Unchecked AI answer' label")
    if e.get("unchecked") is False and r["unchecked"]: bad.append("unexpected 'Unchecked AI answer' label: " + r["uncheckedText"][:120])
    if e.get("quote_tag") and not any(t.startswith(e["quote_tag"] + ":") for t in r["tags"]): bad.append("quote not tagged " + e["quote_tag"] + " " + str(r["tags"]))
    # never a green check for a reference alone: every quote-ok chip must have a matching quote in the answer
    if any("quote-ok" in c["cls"] for c in r["chips"]) and not any("q-ok" in q for q in r["quotes"]): bad.append("check without a matching quote")
    if any("ok" in c["cls"] for c in r["chips"]): bad.append("old existence-only 'ok' class still used")
    return bad

async def main():
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    res = {}; fails = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(); c = await b.new_context(viewport={"width": 390, "height": 1400}, service_workers="block")
        await c.route("**/*", lambda r: r.continue_() if r.request.url.startswith("http://localhost") else r.abort())
        pg = await c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.goto(URL); await pg.wait_for_function("!!(window.BibleyCore && BibleyCore.ai && BibleyCore.ai.formatCited && window.BibleyStudy && window.BibleyLocalAI)", timeout=40000)
        await pg.wait_for_timeout(1000)
        await pg.evaluate("BibleyCore.panes.a.version='kjv'")
        await pg.evaluate("BibleyLocalAI.ensureKJV()")
        for name, case in FIX.items():
            await pg.evaluate("""([t, id]) => { let host=document.getElementById('__g'); if(!host){ host=document.createElement('div'); host.id='__g'; host.style.cssText='position:fixed;inset:0;z-index:99999;overflow:auto;background:#111;padding:10px'; document.body.appendChild(host); }
              host.innerHTML=''; const d=document.createElement('div'); d.className='msg ai'; d.id=id; d.innerHTML=BibleyCore.sanitizeHtml(BibleyCore.ai.formatCited(BibleyCore.ai.guard(t))); host.appendChild(d); BibleyCore.ai.verify(d); }""", [case["text"], "g"])
            try: await pg.wait_for_function("(document.getElementById('g')||{dataset:{}}).dataset.grounding==='done'", timeout=30000)
            except Exception: pass
            await pg.wait_for_timeout(300)
            r = await pg.evaluate(READ, "g")
            r["bad"] = judge(r, case.get("expect", {}))
            if r["bad"]: fails += 1
            res[name] = r
            if not r["bad"] and name.startswith("live:") or name in ("case:which_says_fake", "case:wrong_verse_corrected"):
                el = await pg.query_selector("#g"); await el.screenshot(path=os.path.join(HERE, "out", "grounding-" + name.replace(":", "-") + ".png"))
        res["_errors"] = errs
        await b.close()
    json.dump(res, open(os.path.join(HERE, "out", "grounding.json"), "w"), indent=1, ensure_ascii=False)
    for k, r in res.items():
        if k.startswith("_"): continue
        print(("ok  " if not r["bad"] else "FAIL") + " %-30s chips=%s unchecked=%s %s" % (k, ["%s[%s]" % (c["text"], ",".join(c["cls"])) for c in r["chips"]][:6], r["unchecked"], ("<- " + "; ".join(r["bad"])) if r["bad"] else ""))
    if res["_errors"]: print("page errors:", res["_errors"][:3])
    print("grounding: %d answers, %d failed" % (len(FIX), fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
