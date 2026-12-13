# Bibley 10.10.7: structured AI answers through the real app (Playwright, Chromium, service workers blocked, every outside host stubbed).
# Serve the repo on :8765 first:  (nohup python3 -m http.server 8765 >/dev/null 2>&1 &)
# Run: python3 tests/structured-ui.py   -> prints a summary, writes tests/out/structured-ui.json, exit 1 on any failure.
# Checks (fixtures in tests/fixtures/ai-answers.json "structured" / "labels", no live AI):
#  - a valid JSON answer renders the reply, then Scripture with the verse text looked up from bibles/kjv.json.gz (compared word for word
#    with the file), then Interpretation and For your life; verse words the AI typed are never shown;
#  - made-up references (John 22:1, Hezekiah 3:16, John 3:37, Psalm 151:1) are refused, show no text, and label the answer;
#  - malformed / incomplete JSON gets the "Unchecked AI answer" label; quotes in the text are replaced by the verse's own words or tagged;
#  - label variants ("Your Life", "For my life", "FOR YOUR LIFE —", glued ...) are found by the checked formatter;
#  - a reader with the ESV saved (10.10.11: the ESV is back, keyless from bolls.life, stubbed) opens the ESV, nothing is asked of
#    api.esv.org, and no ESV words reach any AI request: Bibley Pro (proxy) and Bibley Cloud (stubbed BibleyCloudAI), first questions and follow-ups,
#    and the checked Scripture is never ESV text.
import asyncio, gzip, json, os, re, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get("BIBLEY_URL", "http://localhost:8765/index.html")
FX = json.load(open(os.path.join(HERE, "fixtures", "ai-answers.json"), encoding="utf-8"))
KJV = json.load(gzip.open(os.path.join(HERE, "..", "bibles", "kjv.json.gz"), "rt", encoding="utf-8"))
ESV_MARK = "ZQESVWORDS"
res, fails = {}, []
def check(name, cond, info=""):
    res[name] = {"ok": bool(cond), "info": info}
    if not cond: fails.append(name)
def norm(t): return re.sub(r"\s+", " ", str(t).replace("\u00b6", " ")).strip()
NAMES = []
def kjv_text(ref):
    m = re.match(r"^(.+?) (\d+):(\d+)(?:-(\d+))?$", ref)
    b = NAMES.index(m.group(1)); c = int(m.group(2)); a = int(m.group(3)); z = int(m.group(4) or a)
    return norm(" ".join(KJV["b"][b][c - 1][v - 1] for v in range(a, z + 1) if KJV["b"][b][c - 1][v - 1]))

RENDER = """([raw, id]) => { let host=document.getElementById('__s'); if(!host){ host=document.createElement('div'); host.id='__s'; host.style.cssText='position:fixed;inset:0;z-index:99999;overflow:auto;background:#111;padding:10px'; document.body.appendChild(host); }
  host.innerHTML=''; const d=document.createElement('div'); d.className='msg ai'; d.id=id; d.innerHTML=BibleyCore.sanitizeHtml(BibleyCore.ai.renderAnswer(raw)); host.appendChild(d); BibleyCore.ai.verify(d); }"""
READ = """(id) => { const d=document.getElementById(id);
  return { rows: [...d.querySelectorAll('.ai-scr-row')].map(r=>{ const b=r.querySelector('.vref'), t=r.querySelector('.ai-bible-text'); return { ref: b.dataset.ref, label: b.textContent, cls: [...b.classList], text: t ? t.textContent : null, rej: !!r.querySelector('.ai-scr-rej') }; }),
    parts: [...d.querySelectorAll(':scope > .ai-reply, :scope > .ai-part')].map(p=> p.classList.contains('ai-reply') ? 'reply' : p.classList.contains('ai-scr') ? 'scr' : p.classList.contains('ai-int') ? 'int' : 'life'),
    jsonBad: [...d.querySelectorAll('.ai-json-bad')].map(x=>x.dataset.why), unchecked: !!d.querySelector('.ai-unchecked'), uncheckedText: (d.querySelector('.ai-unchecked')||{}).textContent||'',
    chips: [...d.querySelectorAll('.vref')].map(b=>({ ref: b.dataset.ref, cls: [...b.classList] })),
    quotes: [...d.querySelectorAll('.ai-quote')].map(q=>({ text: q.textContent, cls: [...q.classList], src: q.dataset.src||'' })),
    tags: [...d.querySelectorAll('.ai-quote-tag')].map(t=>t.className.replace('ai-quote-tag','').trim()+':'+t.textContent),
    all: d.textContent, pending: [...d.querySelectorAll('.ai-bible-text')].some(t=> t.textContent==='\\u2026'), done: d.dataset.grounding||'' }; }"""

async def render(pg, raw):
    await pg.evaluate(RENDER, [raw, "s"])
    try: await pg.wait_for_function("(() => { const d=document.getElementById('s'); return d && (d.dataset.grounding==='done' || !d.querySelector('.vref,.ai-quote,.ai-scr,.ai-json-bad')) && ![...d.querySelectorAll('.ai-bible-text')].some(t=> t.textContent==='\\u2026'); })()", timeout=30000)
    except Exception: pass
    await pg.wait_for_timeout(250)
    return await pg.evaluate(READ, "s")

async def main():
    global NAMES
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 390, "height": 1200}, service_workers="block")
        seen = {"ai_bodies": [], "pro_answer": None, "esv": 0, "bolls_esv": 0}
        PRO = json.dumps({"reply": "New birth is God's work in you, giving you new life.", "scripture": ["John 3:3 - Except a man be born again he cannot see the kingdom (" + ESV_MARK + ")", "John 3:16"],
                          "interpretation": "Jesus tells Nicodemus that new life comes from God (John 3:3).", "life": "Thank God for new life today."})
        async def handle(route):
            u = route.request.url
            if u.startswith("http://localhost"): return await route.continue_()
            if "api.esv.org" in u:
                seen["esv"] += 1
                body = " ".join("[%d] %s verse %d words." % (i, ESV_MARK, i) for i in range(1, 37))
                return await route.fulfill(status=200, content_type="application/json", body=json.dumps({"passages": [body]}))
            if "bolls.life/get-text/ESV/" in u:   # 10.10.11: the ESV reads from bolls.life (stubbed, never live)
                seen["bolls_esv"] += 1
                return await route.fulfill(status=200, content_type="application/json", body=json.dumps([{"pk": i, "verse": i, "text": "%s verse %d words." % (ESV_MARK, i)} for i in range(1, 37)]))
            if any(h in u for h in ("bibley-ai-proxy.vercel.app", "pollinations.ai", "api.llm7.io")):
                seen["ai_bodies"].append(route.request.post_data or "")
                return await route.fulfill(status=200, content_type="application/json", body=json.dumps({"choices": [{"message": {"role": "assistant", "content": PRO}, "finish_reason": "stop"}], "model": "stub", "text": PRO}))
            return await route.abort()
        await ctx.route("**/*", handle)
        pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.goto(URL)
        await pg.wait_for_function("!!(window.BibleyCore && BibleyCore.ai && BibleyCore.ai.renderAnswer && window.BibleyStudy && window.BibleyScripture)", timeout=40000)
        await pg.wait_for_timeout(800)
        NAMES = await pg.evaluate("BibleyCore.BOOKS.map(b=>b[1])")
        await pg.evaluate("BibleyCore.panes.a.version='kjv'")
        # 1. structured fixtures
        for name, c in FX["structured"].items():
            e = c["expect"]; r = await render(pg, c["raw"]); bad = []
            structured = not any(re.search(r"checked format|incomplete|couldn", w or "") for w in r["jsonBad"])
            if structured != e["structured"]: bad.append("structured=%s" % structured)
            shown = [x for x in r["rows"] if not x["rej"]]
            if [x["ref"] if x["label"] != x["ref"] and re.match(r"^.+ \d+$", x["label"]) else x["label"] for x in shown] != e.get("shown", []): bad.append("shown %s" % [x["label"] for x in shown])
            for x in shown:
                want = kjv_text(x["ref"]); got = norm(re.sub(r"^\u201c|\u201d(?: \(.*\))?$", "", x["text"] or ""))
                if (want.split(" ")[:160] and got.replace(" \u2026", "") != " ".join(want.split(" ")[:160])) and got != want: bad.append("text of %s is not the KJV file's: %r" % (x["ref"], got[:80]))
            if e.get("rejected") is not None:
                rej = [x["label"] for x in r["rows"] if x["rej"]]
                if rej != e["rejected"]: bad.append("rejected %s" % rej)
                if any(x["text"] for x in r["rows"] if x["rej"]): bad.append("text shown for a rejected reference")
                if any("bad" not in x["cls"] for x in r["rows"] if x["rej"]): bad.append("rejected chip not red")
            if e.get("unchecked") is not None and r["unchecked"] != e["unchecked"]: bad.append("unchecked=%s %s" % (r["unchecked"], r["uncheckedText"][:120]))
            for w in e.get("absent", []):
                if w in r["all"]: bad.append("AI words shown: " + w)
            for ref in e.get("quote_ok", []):
                if not any(ch["ref"] == ref and "quote-ok" in ch["cls"] for ch in r["chips"]): bad.append("no check on quote for " + ref)
                vt = kjv_text(ref).lower()
                for q in r["quotes"]:
                    if "q-ok" in q["cls"] and norm(q["text"].strip("\u201c\u201d\"")).lower() not in vt: bad.append("checked quote isn't the verse's own words: " + q["text"][:60])
            if e.get("tag") and e["tag"] not in r["tags"]: bad.append("no tag %s in %s" % (e["tag"], r["tags"]))
            if e["structured"] and r["parts"] and r["parts"][0] != "reply": bad.append("reply not first: %s" % r["parts"])
            order = [x for x in r["parts"] if x != "reply"]
            if order != sorted(order, key=["scr", "int", "life"].index): bad.append("part order %s" % r["parts"])
            check("structured " + name, not bad, bad)
            if name in ("s:valid", "s:fake_refs", "s:malformed_truncated", "s:quotes_in_text"):
                os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
                el = await pg.query_selector("#s"); await el.screenshot(path=os.path.join(HERE, "out", "structured-" + name.replace(":", "-") + ".png"))
        # 2. label variants in the checked formatter
        for name, c in FX["labels"].items():
            parts = await pg.evaluate("(t) => { const d=document.createElement('div'); d.innerHTML=BibleyCore.ai.formatCited(t); return { kinds: [...d.querySelectorAll('.ai-part')].map(p=> p.classList.contains('ai-scr') ? 'scr' : p.classList.contains('ai-int') ? 'int' : 'life'), reply: (d.querySelector('.ai-reply')||{}).textContent||'' }; }", c["text"])
            ok = parts["kinds"] == c["kinds"] and (not c.get("reply_has") or c["reply_has"] in parts["reply"])
            check("label " + name, ok, parts)
        # 2b. Explore tab answers (plain text, no JSON): a quote that matches its verse shows the verse's own words; an attributed one with no verse is tagged
        ex = await pg.evaluate("""async () => { let host=document.getElementById('__s'); host.innerHTML=''; const u=document.createElement('div'); u.className='ai-card bst-unit'; u.id='ex';
          u.innerHTML="<div class='bst-body'>"+BibleyCore.ai.formatQuoted('Jesus said, "I am the way the truth and the life, no man comes unto the Father but by me" (John 14:6). Paul said, "Always be cheerful and rich in every single thing" to the church.')+"</div>"; host.appendChild(u); BibleyCore.ai.verify(u);
          for(let i=0;i<100 && u.dataset.grounding!=='done';i++) await new Promise(r=>setTimeout(r,100));
          return { quotes: [...u.querySelectorAll('.ai-quote')].map(q=>({ t:q.textContent, c:[...q.classList] })), tags: [...u.querySelectorAll('.ai-quote-tag')].map(t=>t.textContent) }; }""")
        q0 = ex["quotes"][0] if ex["quotes"] else {"t": "", "c": []}
        check("explore: checked quote replaced by the verse's own words", "q-ok" in q0["c"] and norm(q0["t"].strip("\u201c\u201d")).lower() in kjv_text("John 14:6").lower() and "comes unto" not in q0["t"], ex)
        q1 = ex["quotes"][1] if len(ex["quotes"]) > 1 else {"t": "", "c": ["q-ok"]}
        check("explore: a made-up quote is never shown as checked Scripture (tagged)", "q-ok" not in q1["c"] and len(ex["tags"]) >= 1, ex)
        await pg.evaluate("document.getElementById('__s') && document.getElementById('__s').remove()")
        # 3. ESV saved (10.10.11: opens the ESV, read from bolls.life): nothing of it reaches an AI (Bibley Pro, then Bibley Cloud), first questions and follow-ups
        await pg.evaluate("""() => { localStorage.setItem('bibley_seen_version', BibleyStudio.APP_VERSION); localStorage.setItem('bible_esv_api_key_v1','test-key'); localStorage.setItem('bible_version_a_v1','esv');
          localStorage.setItem('bible_last_pos_v1', JSON.stringify({bookIdx:42, chapter:3, version:'esv'})); localStorage.setItem('bibley_ai_engine_v1', JSON.stringify({mode:'cloud', tier:'api', cloud:'groq'})); }""")
        await pg.reload()
        await pg.wait_for_function("document.querySelector('.verses-text span[data-verse]')", timeout=30000)
        await pg.wait_for_timeout(800)
        txt = await pg.evaluate("(document.querySelector('.verses-text')||{}).textContent||''")
        check("saved ESV opens the ESV from bolls.life, no api.esv.org request", ESV_MARK in txt and seen["bolls_esv"] >= 1 and seen["esv"] == 0 and await pg.evaluate("document.getElementById('versionSelect').value") == "esv", txt[:80])
        await pg.evaluate("document.querySelectorAll('.st-wn-wrap,.pm-quiz-wrap,.bdlg-wrap,.bd-wrap').forEach(e=>e.remove()); document.querySelector('.verses-text span[data-verse=\"16\"]').click()")
        await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelectorAll('.fx-sheet-wrap,.vs-wrap').forEach(e=>e.remove()); document.getElementById('openAiBtn').click()")
        await pg.wait_for_timeout(500)
        await pg.evaluate("""() => { const t=[...document.querySelectorAll('button,[role=tab]')].find(b=>/^\\s*chat(bot)?\\s*$/i.test(b.textContent||'')); if(t) t.click(); }""")
        await pg.wait_for_selector("#aiChatInput", timeout=10000)
        async def ask(q):
            n = await pg.evaluate("document.querySelectorAll('#aiChatLog .msg.ai').length")
            await pg.fill("#aiChatInput", q); await pg.press("#aiChatInput", "Enter")
            await pg.wait_for_timeout(600)
            try: await pg.wait_for_function("!document.getElementById('aiChatInput').disabled", timeout=45000)
            except Exception: pass
            try: await pg.wait_for_function("(n) => { const m=[...document.querySelectorAll('#aiChatLog .msg.ai')].pop(); return m && document.querySelectorAll('#aiChatLog .msg.ai').length>n && (m.dataset.grounding==='done' || !m.querySelector('.vref,.ai-quote,.ai-scr,.ai-json-bad')) && ![...m.querySelectorAll('.ai-bible-text')].some(t=>t.textContent==='\\u2026'); }", arg=n, timeout=30000)
            except Exception: pass
            await pg.wait_for_timeout(1200)
            return await pg.evaluate("(() => { document.querySelectorAll('#lastAi').forEach(x=>x.removeAttribute('id')); const m=[...document.querySelectorAll('#aiChatLog .msg.ai')].pop(); m.id='lastAi'; return m.id; })()")
        await ask("What does this chapter teach about new birth?")
        r1 = await pg.evaluate(READ, "lastAi")
        await ask("And what does verse 16 add?")
        bodies = seen["ai_bodies"]
        check("pro: asked for JSON", bodies and all("Reply with only a JSON object" in x for x in bodies), len(bodies))
        check("pro: two questions reached the AI", len(bodies) >= 2, len(bodies))
        check("pro: no ESV words in any AI request (incl. follow-up)", bodies and not any(ESV_MARK in x for x in bodies), [x[:160] for x in bodies if ESV_MARK in x][:1])
        shown = [x for x in r1["rows"] if not x["rej"]]
        check("pro: checked Scripture shown from the KJV file, not ESV", [x["ref"] for x in shown] == ["John 3:3", "John 3:16"] and all(norm(x["text"].strip("\u201c\u201d")) == kjv_text(x["ref"]) for x in shown) and ESV_MARK not in "".join(x["text"] or "" for x in shown), [(x["ref"], (x["text"] or "")[:50]) for x in shown])
        check("pro: AI-typed verse words not shown", "Except a man be born again he cannot see the kingdom (" not in r1["all"], "")
        check("pro: layout reply, Scripture, Interpretation, For your life", r1["parts"] == ["reply", "scr", "int", "life"], r1["parts"])
        # Bibley Cloud (stubbed client; the Worker's reply shapes from the fixtures)
        await pg.evaluate("""(fx) => { window.__ca = []; let i = 0;
          const replies = [ { ok:true, format:'json', answer:{ reply:'God gives new life.', scripture:['John 3:5','Hezekiah 3:16'], interpretation:'Born of water and the Spirit (John 3:5).', life:'Pray today.' }, text:'God gives new life.\\n\\nScripture:\\nJohn 3:5\\nHezekiah 3:16', suggest:[] },
            { ok:true, format:'text', text: fx, suggest:[] },
            { ok:true, text:'Here is a short answer.\\n\\nScripture:\\nGod loves the world (John 3:16).\\n\\nInterpretation:\\nLove first.\\n\\nFor your life:\\nRest in it.', suggest:[] } ];
          localStorage.setItem('bibley_ai_engine_v1', JSON.stringify({mode:'cloud', tier:'bcloud', bc:'bc4'}));
          window.BibleyCloudAI = { available: ()=>true, status: ()=>'ok', MODELS: [{id:'bc4', name:'Bibley Cloud 4.0'}], modelName: ()=>'Bibley Cloud 4.0', quota: async ()=>({}),
            ask: async (sys, msgs, opts) => { window.__ca.push(JSON.stringify({ sys, msgs, opts })); return replies[Math.min(i++, replies.length-1)]; },
            note: ()=> 'Bibley Cloud 4.0', capNote: ()=> '', openUnlimited(){}, isAdmin: ()=>false, resetText: ()=>'' }; }""", FX["structured"]["s:malformed_truncated"]["raw"])
        await ask("What does born of water mean?"); c1 = await pg.evaluate(READ, "lastAi")
        await ask("Tell me more about that"); c2 = await pg.evaluate(READ, "lastAi")
        await ask("One more follow-up please"); c3 = await pg.evaluate(READ, "lastAi")
        calls = await pg.evaluate("window.__ca")
        check("cloud: three questions reached Bibley Cloud", len(calls) == 3, len(calls))
        check("cloud: no ESV words in any request (system, messages, context)", calls and not any(ESV_MARK in x for x in calls), [x[:160] for x in calls if ESV_MARK in x][:1])
        check("cloud json: verse from the KJV file, made-up book refused + labelled", [x["ref"] for x in c1["rows"] if not x["rej"]] == ["John 3:5"] and norm((c1["rows"][0]["text"] or "").strip("\u201c\u201d")) == kjv_text("John 3:5") and [x["label"] for x in c1["rows"] if x["rej"]] == ["Hezekiah 3:16"] and c1["unchecked"], c1["rows"])
        check("cloud format text (broken JSON): Unchecked AI answer", c2["unchecked"] and not c2["rows"], c2["uncheckedText"][:120])
        check("cloud from an older Worker (no format): checked formatter, no forced label", not c3["jsonBad"] and not c3["unchecked"] and "scr" in c3["parts"], [c3["jsonBad"], c3["unchecked"], c3["parts"]])
        check("no page errors", not errs, errs[:3])
        await b.close()
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    json.dump(res, open(os.path.join(HERE, "out", "structured-ui.json"), "w"), indent=1, ensure_ascii=False)
    for k, v in res.items(): print(("PASS " if v["ok"] else "FAIL ") + k + ("" if v["ok"] else "  " + json.dumps(v["info"], ensure_ascii=False)[:400]))
    print("structured-ui: %d passed, %d failed" % (len(res) - len(fails), len(fails)))
    sys.exit(1 if fails else 0)

asyncio.run(main())
