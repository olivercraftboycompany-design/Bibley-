# Bibley 10.10.12: Bibley Cloud (the Worker) as the backup for Bibley API (the Vercel proxy) in the Study Assistant chat.
# Serve the repo on :8765 first:  (nohup python3 -m http.server 8765 >/dev/null 2>&1 &)
# Run: python3 tests/worker-backup-ui.py   -> prints each case, writes tests/out/worker-backup-ui.json, exit 1 on any failure.
# Every AI host is stubbed: nothing leaves the machine. Cases: proxy down + signed in -> Bibley Cloud answers (and says why);
# proxy down + signed out -> Bibley 3.0 on this device (no Worker call); proxy hanging -> Bibley Cloud still answers inside the 20 s
# cap; proxy and Worker hanging -> on-device at about 20 s; proxy fine -> no Worker call; Bibley Cloud picked and down -> not asked twice.
import asyncio, json, os, sys, time
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = "http://localhost:8765/index.html"
PROXY_HOSTS = ("bibley-ai-proxy.vercel.app", "pollinations.ai", "api.llm7.io", "bibley-ai.sites.tab.bot")
TOKEN = "a" * 64
ACC = {"token": TOKEN, "user": {"id": "u1", "username": "tester", "display_name": "Tester"}, "srv": "cf"}
PROXY_JSON = json.dumps({"reply": "Proxy answer: God loves the world.", "scripture": ["John 3:16"], "interpretation": "God's love comes first (John 3:16).", "life": "Thank God today."})
WORKER_ANSWER = {"reply": "Worker answer: God loves the world.", "scripture": ["John 3:16"], "interpretation": "God's love comes first (John 3:16).", "life": "Thank God today."}

CASES = [
    # name, localStorage, proxy mode, worker mode, expectations
    ("api-down-signed-in", {"bibley_ai_engine_v1": {"mode": "cloud", "tier": "api", "cloud": "groq"}, "bibley_account_v1": ACC}, "502", "ok",
     {"worker": 1, "has": ["Worker answer", "so Bibley Cloud on Bibley\u2019s server answered"], "max_ms": 12000}),
    ("api-down-signed-out", {"bibley_ai_engine_v1": {"mode": "cloud", "tier": "api", "cloud": "groq"}}, "502", "ok",
     {"worker": 0, "has": ["on this device answered"], "not": ["Worker answer"], "max_ms": 20000}),
    ("api-hangs-signed-in", {"bibley_ai_engine_v1": {"mode": "cloud", "tier": "api", "cloud": "groq"}, "bibley_account_v1": ACC}, "hang", "ok",
     {"worker": 1, "has": ["Worker answer", "Bibley Cloud on Bibley\u2019s server answered"], "min_ms": 11000, "max_ms": 21500}),
    ("api-and-worker-hang", {"bibley_ai_engine_v1": {"mode": "cloud", "tier": "api", "cloud": "groq"}, "bibley_account_v1": ACC}, "hang", "hang",
     {"worker": 1, "has": ["on this device answered"], "not": ["Worker answer"], "min_ms": 18000, "max_ms": 26000}),
    ("api-ok-signed-in", {"bibley_ai_engine_v1": {"mode": "cloud", "tier": "api", "cloud": "groq"}, "bibley_account_v1": ACC}, "ok", "ok",
     {"worker": 0, "has": ["Proxy answer"], "not": ["Worker answer"], "max_ms": 12000}),
    ("bcloud-picked-both-down", {"bibley_ai_engine_v1": {"mode": "cloud", "tier": "bcloud", "bc": "bc4"}, "bibley_account_v1": ACC}, "502", "502",
     {"worker": 1, "has": ["on this device answered"], "max_ms": 22000}),
    ("api-down-worker-cap", {"bibley_ai_engine_v1": {"mode": "cloud", "tier": "api", "cloud": "groq"}, "bibley_account_v1": ACC}, "502", "cap",
     {"worker": 1, "has": ["on this device answered"], "not": ["Worker answer"], "max_ms": 20000}),
]

async def stub(ctx, st):
    async def handle(route):
        u = route.request.url
        if "bibley-api.bibley.workers.dev" in u:
            if "/api/ai/chat" in u:
                st["worker"] += 1
                if st["wmode"] == "hang": await asyncio.sleep(30)
                if st["wmode"] == "502": return await route.fulfill(status=502, content_type="application/json", body='{"ok":false,"code":"ai_error","error":"Cloud AI didn\'t answer"}')
                if st["wmode"] == "cap": return await route.fulfill(status=429, content_type="application/json", body=json.dumps({"ok": False, "code": "budget", "fallback": "local", "error": "Cloud AI has used today's free budget.", "reset_at": int(time.time() * 1000) + 3600e3}))
                try: return await route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "text": "Worker answer: God loves the world.", "answer": WORKER_ANSWER, "format": "json", "suggest": [], "used": 1, "limit": 100, "remaining": 99, "unlimited": False, "model": "Bibley Cloud 4.0", "model_id": "bc4"}))
                except Exception: return
            if "/api/auth/me" in u:
                return await route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "user": ACC["user"]}))
            if "/api/ai/quota" in u:
                return await route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "used": 0, "limit": 100, "remaining": 100, "budget_left": True, "models": []}))
            return await route.fulfill(status=200, content_type="application/json", body='{"ok":true,"items":{},"writings":[]}')
        if any(h in u for h in PROXY_HOSTS):
            if any(x in u for x in ("/tts", "/speak", "/voice", "/transcribe")): return await route.abort()
            st["proxy"] += 1
            if st["pmode"] == "hang":
                await asyncio.sleep(30)
                try: return await route.abort()
                except Exception: return
            if st["pmode"] == "502": return await route.fulfill(status=502, content_type="application/json", body='{"error":{"code":"upstream_busy"}}')
            return await route.fulfill(status=200, content_type="application/json", headers={"X-Bibley-Model": "openai/gpt-oss-120b", "X-Bibley-Fallback": "0", "X-Bibley-Small": "0"},
                body=json.dumps({"choices": [{"message": {"role": "assistant", "content": PROXY_JSON}, "finish_reason": "stop"}], "model": "openai/gpt-oss-120b", "bibley": {"model": "openai/gpt-oss-120b", "fallback": False, "small": False}}))
        if "huggingface.co" in u or "cdn.jsdelivr.net" in u or any(h in u for h in ("supabase.co", "tab.bot", "githubusercontent")):
            return await route.abort()
        return await route.continue_()
    await ctx.route("**/*", handle)

async def run_case(p, name, ls, pmode, wmode, exp):
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
    st = {"worker": 0, "proxy": 0, "pmode": pmode, "wmode": wmode}
    await stub(ctx, st)
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    await pg.goto(URL)
    await pg.wait_for_function("!!(window.BibleyStudio && BibleyStudio.APP_VERSION && window.BibleySafety)", timeout=30000)
    ver = await pg.evaluate("BibleyStudio.APP_VERSION")
    base = {"bibley_seen_version": ver, "bibley_planquiz_v1": {"seen": "2026-01-01", "auto": "existing"}, "bibley_v3_v1": {"lite": True}}
    base.update(ls)
    await pg.evaluate("""(o) => { for (const k in o) localStorage.setItem(k, typeof o[k] === 'string' ? o[k] : JSON.stringify(o[k]));
      try { localStorage.setItem('bibley_today_seen_v1', BibleyFX.plans.dayStr()); } catch (e) {} }""", base)
    await pg.reload()
    await pg.wait_for_function("!!(window.BibleyStudio && window.BibleyLocalAI && document.getElementById('openAiBtn'))", timeout=30000)
    await pg.wait_for_timeout(1500)
    await pg.evaluate("try{if(window.BibleyWelcome&&BibleyWelcome.isShowing())BibleyWelcome.skip()}catch(e){}; document.querySelectorAll('.st-wn-wrap,.pm-quiz-wrap').forEach(e=>e.remove())")
    await pg.evaluate("document.getElementById('openAiBtn').click()"); await pg.wait_for_timeout(500)
    await pg.evaluate("""() => { const t=[...document.querySelectorAll('button,[role=tab]')].find(b=>/^\\s*chat(bot)?\\s*$/i.test(b.textContent||'')); if(t) t.click(); }""")
    await pg.wait_for_selector("#aiChatInput", timeout=10000)
    st["worker"] = 0; st["proxy"] = 0
    n0 = await pg.evaluate("document.querySelectorAll('#aiChatLog .msg').length")
    await pg.fill("#aiChatInput", "What does God's love for the world mean?")
    await pg.press("#aiChatInput", "Enter"); t0 = time.time()
    await pg.wait_for_timeout(300)
    try: await pg.wait_for_function("!document.getElementById('aiChatInput').disabled && !document.querySelector('#aiChatLog .thinking-dots')", timeout=60000)
    except Exception: pass
    ms = int((time.time() - t0) * 1000)
    text = await pg.evaluate("""(n0) => { const ai=[...document.querySelectorAll('#aiChatLog .msg.ai')].slice(-1)[0]; return ai ? ai.textContent.slice(0, 1500) : ''; }""", n0)
    await b.close()
    bad = []
    if st["worker"] != exp["worker"]: bad.append("worker chat calls %d, expected %d" % (st["worker"], exp["worker"]))
    for h in exp.get("has", []):
        if h not in text: bad.append("missing %r" % h)
    for h in exp.get("not", []):
        if h in text: bad.append("unexpected %r" % h)
    if ms > exp.get("max_ms", 1e9): bad.append("took %d ms > %d" % (ms, exp["max_ms"]))
    if ms < exp.get("min_ms", 0): bad.append("took %d ms < %d" % (ms, exp["min_ms"]))
    if errs: bad.append("page errors: %s" % errs[:2])
    return {"case": name, "ok": not bad, "problems": bad, "ms": ms, "proxy_calls": st["proxy"], "worker_calls": st["worker"], "text": text[:300]}

async def main():
    only = next((a.split("=", 1)[1].split(",") for a in sys.argv if a.startswith("--only=")), None)
    out = []
    async with async_playwright() as p:
        for c in CASES:
            if only and c[0] not in only: continue
            r = await run_case(p, *c); out.append(r)
            print(("ok   " if r["ok"] else "FAIL ") + r["case"] + " (%d ms, proxy %d, worker %d)" % (r["ms"], r["proxy_calls"], r["worker_calls"]) + ("" if r["ok"] else " -> " + "; ".join(r["problems"]) + " | " + r["text"][:200]))
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    json.dump(out, open(os.path.join(HERE, "out", "worker-backup-ui.json"), "w"), indent=1)
    n = sum(1 for r in out if r["ok"]); print("%d passed, %d failed" % (n, len(out) - n)); sys.exit(0 if n == len(out) else 1)

asyncio.run(main())
