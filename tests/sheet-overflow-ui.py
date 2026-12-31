"""2026-12-31 sideways-overflow audit: every menu, sheet, dialog and Settings page (73 surfaces) as an Android phone
(touch, mobile UA, sepia). For each surface: no container scrolls sideways or is wider than its sheet, nothing partly on
screen sticks out of the screen or is clipped by its box, a sideways thumb drag moves nothing, and tapping a button in
it shifts nothing sideways. "Large text" emulates Android's system font size (the app's WebView scales text with it).
    python3 tests/sheet-overflow-ui.py <label> <width> <zoom> [top|sheets|sheets2|settings ...]
    e.g. python3 tests/sheet-overflow-ui.py run 412 1.25 top      (each group fits in a 2-minute shell call)
Needs the static server on :8765. Results to tests/out/sheet-overflow/<label>-<width>-z<zoom>-<groups>.json,
screenshots to tests/out/sheet-overflow/shots/<label>/. Exit code 1 when any surface fails.
"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

URL = os.environ.get("BIBLEY_URL", "http://127.0.0.1:8765/index.html")
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out", "sheet-overflow")
label, width, zoom = sys.argv[1], int(sys.argv[2]), float(sys.argv[3])
groups = sys.argv[4:] or ["all"]
OUT = os.path.join(HERE, "results"); SHOTS = os.path.join(HERE, "shots", label)
os.makedirs(OUT, exist_ok=True); os.makedirs(SHOTS, exist_ok=True)

def proxy():
    px = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    if not px: return None
    from urllib.parse import urlparse, unquote
    u = urlparse(px)
    return {"server": f"{u.scheme}://{u.hostname}:{u.port}", "username": unquote(u.username or ""), "password": unquote(u.password or ""), "bypass": "127.0.0.1,localhost"}

# Android WebView follows the phone's font size (textZoom). Emulate it by scaling every px font size in the CSSOM.
ZOOM_JS = r"""(f) => { if (f === 1) return 0; let n = 0;
  const scale = (st) => { const fs = st.getPropertyValue('font-size'); const m = /^([\d.]+)px$/.exec(fs.trim());
    if (m) { st.setProperty('font-size', (parseFloat(m[1]) * f).toFixed(2) + 'px', st.getPropertyPriority('font-size')); n++; } };
  const walk = (rules) => { for (const r of rules) { if (r.style) scale(r.style); if (r.cssRules) walk(r.cssRules); } };
  for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (e) {} }
  const st = document.createElement('style'); st.textContent = 'html{font-size:' + (16 * f) + 'px}'; document.head.prepend(st); return n; }"""

# Find layout problems inside the top-most surface.
DETECT = r"""() => {
  const W = innerWidth, H = innerHeight, out = { root: '', overflow: [], cut: [], hscroll: [], doc: 0 };
  const vis = e => { const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity !== 0; };
  const name = e => (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 3).join('.') : '') || e.tagName.toLowerCase();
  const path = e => { const p = []; for (let x = e; x && x !== document.body && p.length < 4; x = x.parentElement) p.unshift(name(x)); return p.join(' > '); };
  // the surface: the fixed-position ancestor of what is on screen in the lower middle
  let root = null;
  for (const y of [0.72, 0.55, 0.4]) { let e = document.elementFromPoint(W / 2, H * y);
    for (let x = e; x && x !== document.documentElement; x = x.parentElement) { const p = getComputedStyle(x).position; if (p === 'fixed') { root = x; } }
    if (root) break; }
  root = root || document.body; out.root = path(root);
  out.doc = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - W;
  const isH = e => { const cs = getComputedStyle(e); return /(auto|scroll)/.test(cs.overflowX) && e.scrollHeight <= e.clientHeight + 1 && e.clientHeight < 260; };
  const all = [root, ...root.querySelectorAll('*')];
  for (const e of all) {
    if (!(e instanceof HTMLElement) && !(e instanceof SVGSVGElement)) continue;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    if (r.bottom < 0 || r.top > H) continue;
    if (!vis(e)) continue;
    if (e instanceof HTMLElement) {
      const cs = getComputedStyle(e);
      if (/(auto|scroll|hidden|clip)/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) {
        if (isH(e)) out.hscroll.push(path(e) + ' ' + e.scrollWidth + '>' + e.clientWidth);
        else if (/(auto|scroll)/.test(cs.overflowX)) out.overflow.push(path(e) + ' scrollWidth ' + e.scrollWidth + ' > clientWidth ' + e.clientWidth);
        else if (e.clientHeight > 120 && /(hidden|clip)/.test(cs.overflowX) && /(auto|scroll)/.test(cs.overflowY)) out.cut.push(path(e) + ' content wider than the sheet (hidden) ' + e.scrollWidth + ' > ' + e.clientWidth);
      }
    }
    // partly on screen but sticking out of the viewport
    if (r.right > 0 && r.left < W && (r.right > W + 1 || r.left < -1)) {
      let inH = false; for (let x = e.parentElement; x; x = x.parentElement) { if (isH(x)) { inH = true; break; } }
      if (!inH && !e.closest('.bt-fcanvas, .bmap-map, .bmap-svg')) out.cut.push(path(e) + ' [' + Math.round(r.left) + ',' + Math.round(r.right) + ']');
    }
  }
  // cut by a clipping ancestor (not an intentional sideways scroller)
  for (const e of all) {
    if (!(e instanceof HTMLElement)) continue; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > H) continue;
    if (!vis(e)) continue; const cs = getComputedStyle(e); if (cs.position === 'fixed') continue;
    if (e.closest('.bt-fcanvas, .bmap-map, .bmap-svg, canvas')) continue; if (cs.textOverflow === 'ellipsis' || cs.clip !== 'auto' || (r.width <= 2)) continue; if (r.right <= 0 || r.left >= W) continue;
    for (let x = e.parentElement; x && x !== root.parentElement; x = x.parentElement) {
      const xs = getComputedStyle(x); if (!/(auto|scroll|hidden|clip)/.test(xs.overflowX)) continue;
      if (isH(x)) break;
      const xr = x.getBoundingClientRect(); const bl = parseFloat(xs.borderLeftWidth) || 0, br = parseFloat(xs.borderRightWidth) || 0;
      const inner = { l: xr.left + bl, r: xr.right - br };
      if ((r.right > inner.r + 1.5 || r.left < inner.l - 1.5) && r.right > inner.l && r.left < inner.r) out.cut.push(path(e) + ' clipped by ' + name(x) + ' [' + Math.round(r.left) + ',' + Math.round(r.right) + '] vs [' + Math.round(inner.l) + ',' + Math.round(inner.r) + ']');
      break;
    }
  }
  out.overflow = [...new Set(out.overflow)].slice(0, 8); out.cut = [...new Set(out.cut)].slice(0, 8); out.hscroll = [...new Set(out.hscroll)].slice(0, 6);
  return out;
}"""

SCROLLED = r"""() => { const r = []; if (scrollX || (visualViewport && visualViewport.pageLeft > 0.5)) r.push('window ' + scrollX);
  for (const e of document.querySelectorAll('*')) { if (e.scrollLeft > 0.5) { const rr = e.getBoundingClientRect(); if (rr.bottom <= 0 || rr.top >= innerHeight || rr.right <= 0 || rr.left >= innerWidth || getComputedStyle(e).visibility === 'hidden') continue; const cs = getComputedStyle(e); const h = e.scrollHeight <= e.clientHeight + 1 && e.clientHeight < 260;
    if (!h) r.push((e.id ? '#' + e.id : '') + '.' + String(e.className).trim().split(/\s+/).slice(0,2).join('.') + ' scrollLeft ' + Math.round(e.scrollLeft)); } }
  return r; }"""

PICK_BTN = r"""(sel) => { let root = null; const W = innerWidth, H = innerHeight;
  let e = document.elementFromPoint(W / 2, H * 0.72); for (let x = e; x && x !== document.documentElement; x = x.parentElement) if (getComputedStyle(x).position === 'fixed') root = x;
  root = root || document.body; const bad = /delete|remove|sign|reset|clear|download|install|call|share|copy|export|print|close|back|leave|stop|hang|got it|done|cancel|start over|log ?out|empty|ban|kick|report|send|save|import|restore|move|unlock|mark|not now|later|skip|open|read|go|search|find|ask|dismiss/i;
  const cands = sel ? [...root.querySelectorAll(sel)] : [...root.querySelectorAll('button, [role=button], [role=radio], [role=tab], summary')];
  for (const b of cands) { const r = b.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.top < 60 || r.bottom > H - 10) continue;
    const t = (b.textContent || '') + ' ' + (b.getAttribute('aria-label') || ''); if (!sel && bad.test(t)) continue;
    if (b.closest('a[href]') || b.disabled) continue; return { x: r.left + r.width / 2, y: r.top + r.height / 2, t: t.trim().slice(0, 30) }; }
  return null; }"""

CLOSE_ALL = r"""() => { try { BibleyLocalAI && BibleyLocalAI.closeSwitcher && BibleyLocalAI.closeSwitcher(); } catch (e) {}
  try { BibleyFX.ui.closeSheet(); } catch (e) {}
  try { BibleyTen && BibleyTen.closeAll && BibleyTen.closeAll(); } catch (e) {}
  try { BibleyNav.closeMenu(); } catch (e) {}
  try { BibleyGemma.close(); } catch (e) {}
  try { BibleyGetApp.close(); } catch (e) {}
  document.querySelectorAll('.ga-card').forEach(e => e.remove());
  document.querySelectorAll('.bs-root.open').forEach(e => e.classList.remove('open'));
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}"""

S = []  # (group, name, js, tapSel)
def add(g, n, js, tap=None): S.append((g, n, js, tap))
# reader / top bar
add("top", "Voice (reader)", "BibleyDrama.openVoices()", "[data-try],[data-pick]")
add("top", "Three-dot menu", "BibleyNav.openMenu()")
add("top", "Search", "BibleyNav.openSearch()")
add("top", "Books drawer", "document.getElementById('openNavBtn').click()")
add("top", "Books > chapters", "(document.getElementById('openNavBtn').click(), setTimeout(() => document.querySelectorAll('.bn-book')[20].click(), 300))", ".bn-ch")
add("top", "Version picker", "document.getElementById('versionBtn').click()")
add("top", "Chat AI (Study Assistant)", "BibleyCore.openAi && BibleyCore.openAi()")
add("top", "Pill menu (Chat AI switch)", "(BibleyCore.openAi && BibleyCore.openAi(), setTimeout(() => BibleyLocalAI.openSwitcher(), 300))")
add("top", "AI models (On-device / Phone)", "BibleyGemma.open()")
add("top", "Get the app card", "BibleyGetApp.show()")
add("top", "Dialog (confirm)", "BibleyDialog.confirm('Remove this highlight from John 3:16 and every note attached to it?', {ok:'Remove', cancel:'Keep'})")
add("top", "What's new", "BibleyStudio.whatsNew()")
add("top", "Dock More", "document.querySelector('.dkf-more').click()")
# fx sheets
add("sheets", "Today", "BibleyFX.open.today()")
add("sheets", "My Bible", "BibleyFX.open.myBible()")
add("sheets", "Reading plans", "BibleyFX.open.plans()")
add("sheets", "Reading settings", "BibleyFX.open.settings()")
add("sheets", "Share verse", "BibleyFX.open.share({text:'For God so loved the world, that he gave his one and only Son, that whoever believes in him should not perish, but have eternal life.', ref:'John 3:16', version:'WEB'})")
add("sheets", "Highlights legend", "BibleyLegend.open()")
add("sheets", "Bible Notes", "BibleyNotes.open()")
add("sheets", "Memory verses", "BibleyMemVerse.open()")
add("sheets", "Progress", "BibleyProgress.open()")
add("sheets", "Recap", "BibleyRecap.open()")
add("sheets", "Plan maker", "BibleyPlanMaker.open()")
add("sheets", "Plan manage", "BibleyPlanMaker.manage()")
add("sheets", "Calendar", "BibleyCalendar.open()")
add("sheets", "Family tree", "BibleyFamily.open()")
add("sheets", "Fasting", "BibleyFasting.open()")
add("sheets", "Stats", "BibleyStats.open()")
add("sheets2", "Dictionary", "BibleyDict.open()")
add("sheets2", "Lexicon", "BibleyLexicon.open()")
add("sheets2", "Maps", "BibleyMaps.open()")
add("sheets2", "Prophecy", "BibleyProphecy.open()")
add("sheets2", "Verse finder", "BibleyVerseFind.open()")
add("sheets2", "Scroll", "BibleyScroll.open()")
add("sheets2", "Church Fathers", "BibleyFathers.open()")
add("sheets2", "Lost Books", "BibleyLostBooks.open()")
add("sheets2", "Writings", "BibleyWritings.open()")
add("sheets2", "Friends", "BibleyFriends.open()")
add("sheets2", "Move account", "BibleyMove.open()")
add("sheets2", "Study Notebook", "BibleyStudyNB.open()")
add("sheets2", "Device / widgets", "BibleyDevice.deviceSheet && BibleyDevice.deviceSheet()")
add("sheets2", "Wisdom past", "BibleyWisdom.pastSheet && BibleyWisdom.pastSheet()")
add("sheets2", "Cloud unlimited", "BibleyCloudAI.openUnlimited()")
add("sheets2", "Fellowship", "BibleyFellowship.open()")
add("sheets2", "Call Bibley", "BibleyCall.open()")
# settings pages
for p in ["home", "account", "tips", "getapp", "potter", "potter:look", "potter:text", "potter:home", "potter:open", "reading", "widgets", "device", "study", "audio",
          "aiengine", "history", "memory", "explore", "data", "privacy", "about", "modes", "offline", "keys", "playground", "chatview", "tester"]:
    add("settings", "Settings > " + p, "BibleySettings.open(%r)" % p)

async def main():
    res = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": width, "height": 860}, device_scale_factor=2.6, is_mobile=True, has_touch=True,
            user_agent="Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
            service_workers="block", proxy=proxy())
        async def handle(route):
            u = route.request.url
            if u.startswith("http://127.0.0.1") or "fonts.googleapis.com" in u or "fonts.gstatic.com" in u: return await route.continue_()
            return await route.abort()
        await ctx.route("**/*", handle)
        # Phone AI only shows in the Android app: stub its bridge so the Phone switch and rows render
        await ctx.add_init_script("""window.BibleyNativeLLM = { isAvailable: () => true, listModels: () => JSON.stringify([{id:'qwen3-4b',name:'Bibley Big \u2014 Qwen3 4B',state:'installed',recommended:true},{id:'g3',name:'Bibley Large \u2014 Gemma 3 4B',state:'available'}]), openManager(){}, generate(){}, stop(){} };""")
        pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
        cdp = await ctx.new_cdp_session(pg)
        async def boot():
            await pg.goto(URL)
            await pg.wait_for_function("!!(window.BibleyStudio && BibleyStudio.APP_VERSION)", timeout=40000)
            ver = await pg.evaluate("BibleyStudio.APP_VERSION")
            await pg.evaluate("""(v) => { localStorage.clear(); localStorage.setItem('bibley_seen_version', v); localStorage.setItem('bibley_prefs_v1', JSON.stringify({theme:'sepia'}));
              localStorage.setItem('bibley_planquiz_v1', JSON.stringify({seen:'2026-01-01', auto:'existing'})); localStorage.setItem('bibley_welcome_seen_v1', '1');
              localStorage.setItem('bibley_settings_v2', JSON.stringify({welcome:false})); }""", ver)
            await pg.reload()
            await pg.wait_for_function("!!(window.BibleySettings && window.BibleySettings.open && window.BibleyDrama)", timeout=40000)
            await pg.wait_for_timeout(1800)
            await pg.evaluate("(() => { try { BibleyFX.ui.closeSheet(); } catch (e) {} document.querySelectorAll('.st-wn-wrap,.pm-quiz-wrap,.bdlg-wrap,.bdlg-scrim,.btour-wrap,.bwl-wrap,.bwl,.ga-card').forEach(e=>e.remove()); try { BibleyGetApp.close(true); } catch (e) {} })()")
            n = await pg.evaluate(ZOOM_JS, zoom)
            await pg.wait_for_timeout(300)
        await boot()
        for (g, name, js, tap) in S:
            if "all" not in groups and g not in groups: continue
            r = {"name": name, "group": g}
            try:
                await pg.evaluate("(js) => { (0, eval)(js); }", js)
                await pg.wait_for_timeout(900)
                d = await pg.evaluate(DETECT)
                r["before_tap"] = d
                slug = "".join(c if c.isalnum() else "-" for c in name.lower()).strip("-")
                await pg.screenshot(path=os.path.join(SHOTS, f"{width}-z{zoom}-{slug}.png"))
                # swipe sideways on the surface (touch), then read every scroll position
                # a slightly diagonal thumb drag on the surface, the way a person scrolls a list
                await cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": width * 0.72, "y": 650}]})
                for i in range(1, 11):
                    await cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": width * 0.72 - i * 8, "y": 650 - i * 3}]}); await pg.wait_for_timeout(16)
                await cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
                await pg.wait_for_timeout(400)
                r["after_swipe"] = await pg.evaluate(SCROLLED)
                # tap a harmless button and check for a sideways shift
                bt = await pg.evaluate(PICK_BTN, tap)
                if bt:
                    await pg.touchscreen.tap(bt["x"], bt["y"]); await pg.wait_for_timeout(500)
                    r["tapped"] = bt["t"]
                    r["after_tap"] = await pg.evaluate(SCROLLED)
                    r["after_tap_detect"] = await pg.evaluate(DETECT)
                    if r["after_tap"] or r["after_tap_detect"]["overflow"]:
                        await pg.screenshot(path=os.path.join(SHOTS, f"{width}-z{zoom}-{slug}-aftertap.png"))
                fails = []
                if d["overflow"]: fails.append("scrolls sideways")
                if d["cut"]: fails.append("cut off")
                if r["after_swipe"]: fails.append("moved on sideways swipe")
                if r.get("after_tap"): fails.append("shifted after tap")
                if d["doc"] > 1: fails.append("page wider than screen")
                r["fail"] = fails
            except Exception as e:
                r["error"] = str(e)[:200]
            res.append(r)
            print(("FAIL " if r.get("fail") else ("ERR  " if r.get("error") else "ok   ")) + name, r.get("fail") or r.get("error") or "", flush=True)
            try:
                await pg.evaluate(CLOSE_ALL); await pg.wait_for_timeout(450)
                clear = await pg.evaluate("""() => { if (!(window.BibleyNav && window.BibleyFX)) return false; for (const y of [0.3, 0.5, 0.7]) { const e = document.elementFromPoint(innerWidth / 2, innerHeight * y); if (!e || !e.closest('.pane, .reader-main')) return false; } return true; }""")
                still = (not clear) or await pg.evaluate("!!document.querySelector('.fx-sheet.open, .bs-root.open, .bt-root, .vp-sheet.open, #laiMenu:not([hidden]), .vp-wrap, .bdlg-wrap, .gm-sheet, .bf-root.open')")
                if still: await boot()
            except Exception:
                await boot()
        await b.close()
    fn = os.path.join(OUT, f"{label}-{width}-z{zoom}-{'+'.join(groups)}.json")
    json.dump({"errors": errs[:20], "results": res}, open(fn, "w"), indent=1)
    print("wrote", fn)
    return sum(1 for r in res if r.get("fail") or r.get("error"))

sys.exit(1 if asyncio.run(main()) else 0)
