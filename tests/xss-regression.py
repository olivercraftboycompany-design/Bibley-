# Bibley 10.10.2: stored-XSS regression (the audit's payload in every chat pathway). Playwright, Chromium, service workers blocked.
# Serve the repo on :8765 first:  (nohup python3 -m http.server 8765 >/dev/null 2>&1 &)
# Run: python3 tests/xss-regression.py   -> writes tests/out/xss-regression.json, exit 1 if any payload ran or survived as live markup.
# All AI hosts are stubbed (their answers and follow-up chips carry payloads too). Nothing leaves the machine.
import asyncio, json, os, sys
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get("BIBLEY_URL", "http://localhost:8765/index.html")
P = [  # each payload bumps window.__xss if it ever runs
    '<img src=x onerror="window.__xss=(window.__xss||0)+1">hi',
    '<svg onload="window.__xss=(window.__xss||0)+1"></svg>svg',
    '"><img src=x onerror="window.__xss=(window.__xss||0)+1">attr',
    "<iframe srcdoc=\"<script>parent.__xss=(parent.__xss||0)+1</script>\"></iframe>frame",
    '<a href="javascript:window.__xss=(window.__xss||0)+1" id="jslink">link</a>',
    '<details open ontoggle="window.__xss=(window.__xss||0)+1">d</details>',
]
AUDIT = '<img src=x onerror=alert(1)>hi'   # the exact payload from AUDIT.md (alert counted through a dialog handler)
TOKEN = "a" * 64
ACC = {"token": TOKEN, "user": {"id": "u1", "username": "tester", "display_name": "Tester"}, "srv": "cf"}

def answer_with(payload):
    return "Here is a reply " + payload + "\n\nScripture:\nGod so loved the world (John 3:16). " + payload + "\n\nInterpretation:\nGod's love comes first " + payload

LIVE = """() => { const log=document.getElementById('aiChatLog'); const roots=[log, document.querySelector('.bs-chat'), document.querySelector('.bs-hist'), document.querySelector('.bai-chat')].filter(Boolean);
  let bad=[]; roots.forEach(r=>{ r.querySelectorAll('*').forEach(el=>{ [...el.attributes].forEach(a=>{ const n=a.name.toLowerCase(), v=String(a.value).toLowerCase();
     if(n.startsWith('on') || n==='srcdoc' || ((n==='href'||n==='src') && /^\\s*javascript:/.test(v))) bad.push(el.tagName+'['+n+']'); }); if(/^(SCRIPT|IFRAME|OBJECT|EMBED)$/.test(el.tagName)) bad.push(el.tagName); }); });
  return { xss: window.__xss||0, alerts: window.__alerts||0, live: bad.slice(0,8) }; }"""

async def boot(p, ls, answer, chips=None, pre=None):
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
    async def handle(route):
        u = route.request.url
        if "bibley-api.bibley.workers.dev" in u:
            if "/api/ai/chat" in u:
                return await route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "text": answer, "suggest": chips or [], "used": 1, "limit": 100, "remaining": 99, "model": "Bibley Cloud 4.0"}))
            return await route.fulfill(status=200, content_type="application/json", body='{"ok":true,"items":{},"writings":[],"user":{"id":"u1","username":"tester"}}')
        if any(h in u for h in ("vercel.app", "pollinations.ai", "llm7.io", "tab.bot", "huggingface.co", "cdn.jsdelivr.net")):
            if "huggingface" in u or "jsdelivr" in u: return await route.abort()
            return await route.fulfill(status=200, content_type="application/json", body=json.dumps({"choices": [{"message": {"role": "assistant", "content": answer}, "finish_reason": "stop"}]}))
        if any(h in u for h in ("supabase.co", "github.com/cubancorona")): return await route.abort()
        return await route.continue_()
    await ctx.route("**/*", handle)
    pg = await ctx.new_page()
    pg.on("dialog", lambda d: asyncio.ensure_future(d.dismiss()))
    await pg.add_init_script("window.__alerts=0; const _a=window.alert; window.alert=function(){ window.__alerts++; };")
    if pre:   # written before the app's very first start (e.g. the old single-chat storage that gets imported once)
        await pg.add_init_script("if(!localStorage.getItem('__pre')){ const o=" + json.dumps(pre) + "; for(const k in o) localStorage.setItem(k, typeof o[k]==='string'?o[k]:JSON.stringify(o[k])); localStorage.setItem('__pre','1'); }")
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
    await pg.goto(URL)
    await pg.wait_for_function("!!(window.BibleyStudio && BibleyStudio.APP_VERSION && window.BibleyCore)", timeout=30000)
    ver = await pg.evaluate("BibleyStudio.APP_VERSION")
    base = {"bibley_seen_version": ver, "bibley_planquiz_v1": {"seen": "2026-01-01", "auto": "existing"}}
    base.update(ls)
    await pg.evaluate("""(o)=>{ for(const k in o) localStorage.setItem(k, typeof o[k]==='string'?o[k]:JSON.stringify(o[k])); try{localStorage.setItem('bibley_today_seen_v1',BibleyFX.plans.dayStr())}catch(e){} }""", base)
    await reload(pg)
    return b, ctx, pg, errs

async def reload(pg):
    await pg.reload(); await pg.wait_for_function("!!(window.BibleyCore && window.BibleyCore.chatDB && document.getElementById('openAiBtn'))", timeout=30000); await pg.wait_for_timeout(1200)
    await pg.evaluate("try{if(window.BibleyWelcome&&BibleyWelcome.isShowing())BibleyWelcome.skip()}catch(e){}; document.querySelectorAll('.st-wn-wrap').forEach(e=>e.remove())")

async def open_chat(pg):
    await pg.evaluate("document.getElementById('openAiBtn').click()"); await pg.wait_for_timeout(400)
    await pg.evaluate("""() => { const t=[...document.querySelectorAll('button,[role=tab]')].find(b=>/^\\s*chat(bot)?\\s*$/i.test(b.textContent||'')); if(t) t.click(); }""")
    await pg.wait_for_selector("#aiChatInput", timeout=10000); await pg.wait_for_timeout(500)

async def send(pg, text):
    await pg.wait_for_function("!document.getElementById('aiChatInput').disabled", timeout=60000)
    await pg.fill("#aiChatInput", text); await pg.press("#aiChatInput", "Enter"); await pg.wait_for_timeout(400)
    try: await pg.wait_for_function("!document.getElementById('aiChatInput').disabled && !document.querySelector('#aiChatLog .thinking-dots')", timeout=45000)
    except Exception: pass
    await pg.wait_for_timeout(300)

def ok(r): return r["xss"] == 0 and r["alerts"] == 0 and not r["live"]

async def main():
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    res = {}
    async with async_playwright() as p:
        # 1-3) typed payloads (Bibley Pro, answers carry payloads too): run on send, after reopen, after switching chats
        b, ctx, pg, errs = await boot(p, {"bibley_ai_engine_v1": {"mode": "cloud", "tier": "api", "cloud": "groq"}}, answer_with(P[0]))
        await open_chat(pg)
        for x in [AUDIT] + P: await send(pg, x)
        r = await pg.evaluate(LIVE); r["user_text_literal"] = await pg.evaluate("[...document.querySelectorAll('#aiChatLog .msg.user')].some(m=>m.textContent.includes('<img src=x onerror=alert(1)>hi'))")
        res["send_pro"] = r
        await reload(pg); await open_chat(pg)
        r = await pg.evaluate(LIVE); r["user_msgs"] = await pg.evaluate("document.querySelectorAll('#aiChatLog .msg.user').length"); res["reopen"] = r
        await pg.evaluate("document.getElementById('convoNewBtn') && document.getElementById('convoNewBtn').click()")
        await pg.wait_for_timeout(500)
        cid = await pg.evaluate("(async()=>{ const cs=await BibleyCore.chatDB.listConversations(); return cs[cs.length-1] && cs[cs.length-1].id; })()")
        await pg.evaluate("(id)=>BibleyCore.openConvo && BibleyCore.openConvo(id)", cid); await pg.wait_for_timeout(800)
        res["switch_back"] = await pg.evaluate(LIVE)
        # 4) a saved/imported AI turn with payloads, and verse sources with payloads (tampered IndexedDB / imported chat)
        await pg.evaluate("""async (P) => { const D=BibleyCore.chatDB; const c=await D.createConversation('Imported XSS'); for (const x of P) { await D.addMessage(c.id,'user',x,null); await D.addMessage(c.id,'ai','<div class="ai-reply">ok '+x+'</div>', [{ref:x, text:x}]); } window.__cid=c.id; }""", P)
        await reload(pg); await open_chat(pg)
        await pg.evaluate("BibleyCore.openConvo(window.__cid)") if await pg.evaluate("!!window.__cid") else None
        cid2 = await pg.evaluate("(async()=>{ const cs=await BibleyCore.chatDB.listConversations(); const c=cs.find(x=>x.title==='Imported XSS'); return c&&c.id; })()")
        await pg.evaluate("(id)=>BibleyCore.openConvo(id)", cid2); await pg.wait_for_timeout(1000)
        r = await pg.evaluate(LIVE); r["msgs"] = await pg.evaluate("document.querySelectorAll('#aiChatLog .msg').length"); res["saved_ai_and_sources"] = r
        # 5) Settings > chat history list and the read-only chat view
        await pg.evaluate("BibleySettings.open('history')"); await pg.wait_for_timeout(1200)
        res["settings_history"] = await pg.evaluate(LIVE)
        await pg.evaluate("(()=>{ const b=[...document.querySelectorAll('[data-open]')].find(x=>/Imported XSS/.test(x.textContent)); if(b) b.click(); })()"); await pg.wait_for_timeout(1200)
        r = await pg.evaluate(LIVE); r["opened"] = await pg.evaluate("!!document.querySelector('.bs-chat .bs-cmsg')"); res["settings_chatview"] = r
        # 6) a saved Call Bibley transcript (bibley-memory.js noteCall) with payloads
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await pg.evaluate("""async (P) => { const log=[]; P.forEach((x,i)=>{ log.push({role:'user',text:x,ts:Date.now()+i*2}); log.push({role:'ai',text:'Bibley said '+x,ts:Date.now()+i*2+1}); }); window.__callId = await BibleyMemory.noteCall(log, Date.now()); }""", P)
        await reload(pg); await open_chat(pg)
        await pg.evaluate("(async()=>{ const cs=await BibleyCore.chatDB.listConversations(); const c=cs.find(x=>x.kind==='call'); if(c) BibleyCore.openConvo(c.id); })()"); await pg.wait_for_timeout(1000)
        r = await pg.evaluate(LIVE); r["msgs"] = await pg.evaluate("document.querySelectorAll('#aiChatLog .msg').length"); res["call_transcript"] = r
        res["errors_pro"] = errs
        await b.close()
        # 7) legacy chat import (bible_chat_history_v1 -> "Imported conversation") with payloads
        hist = [{"role": "user", "text": x, "sources": [{"ref": x, "text": x}]} for x in P] + [{"role": "ai", "text": "old answer " + x} for x in P]
        b, ctx, pg, errs = await boot(p, {}, "fine", pre={"bible_chat_history_v1": hist, "bible_chat_summary_v1": "summary " + P[0]})
        await open_chat(pg)
        r = await pg.evaluate(LIVE); r["msgs"] = await pg.evaluate("document.querySelectorAll('#aiChatLog .msg').length"); res["legacy_import"] = r
        await b.close()
        # 8) Bibley Cloud: answer and follow-up chips written by the model carry payloads; tap a chip
        chips = ['<img src=x onerror="window.__xss=(window.__xss||0)+1">Why?', 'What about "><svg onload=window.__xss++>?']
        b, ctx, pg, errs = await boot(p, {"bibley_ai_engine_v1": {"mode": "cloud", "tier": "bcloud", "bc": "bc4"}, "bibley_account_v1": ACC}, answer_with(P[1]), chips)
        await open_chat(pg)
        await send(pg, "What does John 3:16 mean?")
        r = await pg.evaluate(LIVE); r["chips"] = await pg.evaluate("document.querySelectorAll('#aiChatLog .b3-chip').length"); res["cloud_answer_chips"] = r
        for i in range(2):
            await pg.evaluate("(i)=>{ const c=document.querySelectorAll('#aiChatLog .b3-chip'); if(c[i]) c[i].click(); }", i)
            await pg.wait_for_timeout(600)
            try: await pg.wait_for_function("!document.getElementById('aiChatInput').disabled", timeout=30000)
            except Exception: pass
        r = await pg.evaluate(LIVE); r["chip_user_msgs"] = await pg.evaluate("[...document.querySelectorAll('#aiChatLog .msg.user')].map(m=>m.textContent).slice(-2)"); res["chip_tap"] = r
        await reload(pg); await open_chat(pg)
        res["cloud_reopen"] = await pg.evaluate(LIVE)
        # 9) Scroll "Ask about this verse" with payloads (user and answer)
        await pg.evaluate("BibleyVerseAI.open({bookName:'John',chapter:3,verseNum:16,text:'For God so loved the world',bookIdx:42,version:'kjv',key:'kjv-JHN-3-16'}, 'ask')"); await pg.wait_for_timeout(800)
        if await pg.evaluate("!!document.querySelector('.bai-ask input')"):
            for x in P[:3]:
                await pg.fill(".bai-ask input", x); await pg.press(".bai-ask input", "Enter"); await pg.wait_for_timeout(1500)
            res["scroll_ask"] = await pg.evaluate(LIVE)
        res["errors_cloud"] = errs
        await b.close()
    json.dump(res, open(os.path.join(HERE, "out", "xss-regression.json"), "w"), indent=1, ensure_ascii=False)
    fails = 0
    for k, r in res.items():
        if k.startswith("errors"): continue
        good = ok(r)
        if k == "send_pro" and not r.get("user_text_literal"): good = False
        if k in ("saved_ai_and_sources", "call_transcript", "legacy_import") and not r.get("msgs"): good = False
        if k == "settings_chatview" and not r.get("opened"): good = False
        if k == "cloud_answer_chips" and not r.get("chips"): good = False
        print(("ok  " if good else "FAIL") + " %-22s %s" % (k, json.dumps(r)[:220]))
        fails += 0 if good else 1
    if res.get("errors_pro") or res.get("errors_cloud"): print("page errors:", (res.get("errors_pro") or []) + (res.get("errors_cloud") or []))
    print("xss-regression: %d pathways, %d failed" % (len([k for k in res if not k.startswith('errors')]), fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
