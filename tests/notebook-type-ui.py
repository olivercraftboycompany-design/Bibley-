"""Notebook text size + fonts, and the focus-box fix, on a disposable local Bibley copy.

Start `python3 -m http.server 8765 --bind 127.0.0.1` at the repo root, then
`python tests/notebook-type-ui.py` with Playwright and Chromium installed.
Set SHOTS=/some/dir for screenshots. Google Fonts are allowed through so the
fonts really load; every other outside request is blocked.
"""
import json, os, re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

HERE = Path(__file__).parent
g = {}
exec((HERE / "notebook-ui.py").read_text().split("if __name__")[0], g)
URL = g["URL"]
SHOTS = Path(os.environ["SHOTS"]) if "SHOTS" in os.environ else None
if SHOTS: SHOTS.mkdir(parents=True, exist_ok=True)
FONT_HOSTS = {"fonts.googleapis.com", "fonts.gstatic.com"}

_font_cache = {}
def _font(route):
    # Fetch Google Fonts through Python (it honours the machine's proxy settings), then hand the bytes to the page.
    import urllib.request
    url = route.request.url
    if url not in _font_cache:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": route.request.headers.get("user-agent", "Mozilla/5.0 Chrome/120")})
            with urllib.request.urlopen(req, timeout=15) as r: _font_cache[url] = (r.status, r.headers.get("content-type", ""), r.read())
        except Exception:
            return route.abort()
    st, ct, body = _font_cache[url]
    route.fulfill(status=st, body=body, headers={"content-type": ct, "access-control-allow-origin": "*"})

def ctx_for(b, w, h, theme="dark"):
    ctx = g["create_context"](b, w, h, "light" if theme in ("light", "sepia") else "dark", reduce=True)
    ctx.unroute("**/*")
    ctx.route("**/*", lambda r: r.continue_() if urlsplit(r.request.url).netloc == urlsplit(URL).netloc else _font(r) if urlsplit(r.request.url).netloc in FONT_HOSTS else r.abort())
    ctx.add_init_script("try{localStorage.setItem('bibley_prefs_v1',JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('bibley_prefs_v1')||'{}'),{theme:%s})));localStorage.setItem('bibley_apk_pill_dismissed','1');localStorage.setItem('bibley_install_dismissed_v1','1')}catch(e){}" % json.dumps(theme))
    return ctx

SELECT = """([word, nth]) => { const el = document.querySelector('.snb-wys'); const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const map = []; let n, text = '';
  while ((n = w.nextNode())) { map.push([n, text.length]); text += n.data; }
  let i = -1; for (let k = 0; k <= (nth || 0); k++) { i = text.indexOf(word, i + 1); if (i < 0) return false; }
  const at = pos => { for (let j = map.length - 1; j >= 0; j--) if (map[j][1] <= pos) return [map[j][0], pos - map[j][1]]; };
  const [sn, so] = at(i), [en, eo] = at(i + word.length);
  el.focus(); const r = document.createRange(); r.setStart(sn, so); r.setEnd(en, eo); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true; }"""
CARET_END = """() => { const el = document.querySelector('.snb-wys'); el.focus(); const r = document.createRange(); const p = el.lastElementChild || el; r.selectNodeContents(p); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }"""
MD = "() => document.querySelector('.snb-ta').value"

def new_note(page, title):
    g["open_nb"](page)
    page.locator(".snb-new:visible").first.click()
    page.locator(".snb-tpl").filter(has_text="Blank").first.click()
    page.locator(".snb-tin").fill(title)
    page.locator(".snb-wys").click()

def pick(page, menu_button, choice_sel):
    page.locator(menu_button).click()
    expect(page.locator(".snbx-modal .snbx-type-menu")).to_be_visible()
    page.locator(".snbx-modal " + choice_sel).click()
    expect(page.locator(".snbx-modal .snbx-type-menu")).to_have_count(0)

def run():
    out = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        # ---------- desktop 1280 dark ----------
        ctx = ctx_for(b, 1280, 832); page = ctx.new_page()
        new_note(page, "Two fonts, two sizes")
        page.keyboard.type("Grace and peace to you from God our Father")
        assert page.locator(".snbx-tools [data-f=size]").is_visible() and page.locator(".snbx-tools [data-f=font]").is_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "no page overflow at 1280"
        # font on a selection
        page.evaluate(SELECT, ["Grace", 0])
        page.locator(".snbx-tools [data-f=font]").click()
        menu = page.locator(".snbx-modal .snbx-font-menu"); expect(menu).to_be_visible()
        assert menu.locator("[data-font]").count() == 12, "12 font choices"
        fams = menu.evaluate("m => [...m.querySelectorAll('[data-font] .snbx-type-sample')].map(s => getComputedStyle(s).fontFamily)")
        assert len(set(fams)) == 12, f"each option previews in its own font: {fams}"
        page.wait_for_timeout(1200)
        if SHOTS: page.screenshot(path=str(SHOTS / "type-picker-font-1280-dark.png"))
        menu.locator("[data-font=cinzel]").click()
        assert "<font:cinzel>Grace</font>" in page.evaluate(MD), page.evaluate(MD)
        # size menu on a selection
        page.evaluate(SELECT, ["peace", 0])
        page.locator(".snbx-tools [data-f=size]").click()
        sm = page.locator(".snbx-modal .snbx-type-menu"); expect(sm).to_be_visible()
        assert [x.strip() for x in sm.locator("[data-size]").all_inner_texts()] == ["Small", "Normal", "Large", "Huge"]
        if SHOTS: page.screenshot(path=str(SHOTS / "type-picker-size-1280-dark.png"))
        sm.locator("[data-size=huge]").click()
        assert "<size:huge>peace</size>" in page.evaluate(MD)
        # keyboard: Ctrl+Shift+< shrinks, Ctrl+Shift+> grows
        page.evaluate(SELECT, ["Father", 0]); page.keyboard.press("Control+Shift+Comma")
        assert "<size:small>Father</size>" in page.evaluate(MD), page.evaluate(MD)
        page.evaluate(SELECT, ["Father", 0]); page.keyboard.press("Control+Shift+Period")
        assert "Father" in page.evaluate(MD) and "<size:small>Father" not in page.evaluate(MD), "> back to Normal"
        page.evaluate(SELECT, ["God", 0]); page.keyboard.press("Control+Shift+Period")
        assert "<size:large>God</size>" in page.evaluate(MD)
        # nested: a size inside a font span keeps both, and resizing part of a span splits it cleanly
        assert page.evaluate(SELECT, ["from God our", 0]); assert page.evaluate("getSelection().toString()") == "from God our"
        pick(page, ".snbx-tools [data-f=font]", "[data-font=caveat]")
        md = page.evaluate(MD); assert "<font:caveat>from </font><size:large><font:caveat>God</font></size><font:caveat> our</font>" in md, md
        # resizing part of a font span splits it and keeps the font on both sides
        assert page.evaluate(SELECT, ["ro", 0]); page.keyboard.press("Control+Shift+Comma")
        md = page.evaluate(MD); assert "<font:caveat>f</font><size:small><font:caveat>ro</font></size><font:caveat>m </font>" in md or "<font:caveat>f<size:small>ro</size>m </font>" in md, md
        assert page.evaluate(SELECT, ["ro", 0]); page.keyboard.press("Control+Shift+Period")
        md = page.evaluate(MD); assert "<size:small>" not in md, md
        # no selection: applies to what is typed next
        page.evaluate(CARET_END); pick(page, ".snbx-tools [data-f=font]", "[data-font=vibes]")
        page.keyboard.type(" Amen")
        md = page.evaluate(MD); assert re.search(r"<font:vibes>\s?Amen</font>", md), md
        page.evaluate(CARET_END); pick(page, ".snbx-tools [data-f=font]", "[data-font=default]"); page.keyboard.type(" end")
        md = page.evaluate(MD); assert md.rstrip().endswith("</font> end") or md.rstrip().endswith("end"), md
        assert not re.search(r"<font:vibes>[^<]*end", md), md
        # Default removes the font
        page.evaluate(SELECT, ["Grace", 0]); pick(page, ".snbx-tools [data-f=font]", "[data-font=default]")
        assert "<font:cinzel>" not in page.evaluate(MD)
        page.evaluate(SELECT, ["Grace", 0]); pick(page, ".snbx-tools [data-f=font]", "[data-font=cinzel]")
        md_saved = page.evaluate(MD)
        out.append(("desktop apply", md_saved))
        # rendering: editor, Split and Preview
        page.wait_for_timeout(700)
        for mode in ("Split", "Preview"):
            page.get_by_role("button", name=mode, exact=True).click(); page.wait_for_timeout(300)
            pv = page.locator(".snbx-pv")
            assert pv.locator("[data-md-font=cinzel]").first.inner_text() == "Grace"
            assert "Cinzel" in pv.locator("[data-md-font=cinzel]").first.evaluate("e => getComputedStyle(e).fontFamily")
            base = float(pv.evaluate("e => parseFloat(getComputedStyle(e).fontSize)"))
            huge = float(pv.locator("[data-md-size=huge]").first.evaluate("e => parseFloat(getComputedStyle(e).fontSize)"))
            assert huge > base * 1.6, (base, huge)
            assert pv.locator("[data-md-font=vibes]").count() == 1
        page.evaluate("document.fonts.ready"); page.wait_for_timeout(800)
        if SHOTS: page.screenshot(path=str(SHOTS / "type-note-preview-1280-dark.png"))
        page.get_by_role("button", name="Write", exact=True).click(); page.wait_for_timeout(300)
        ok = page.evaluate("async () => { await document.fonts.ready; return ['Cinzel','Great Vibes','Caveat'].map(f => [...document.fonts].some(x => x.family.replace(/\"/g,'') === f && x.status === 'loaded')); }")
        assert all(ok), ok
        out.append(("fonts loaded (Cinzel, Great Vibes, Caveat)", ok))
        if SHOTS: page.screenshot(path=str(SHOTS / "type-note-write-1280-dark.png"))
        # whitelist: unknown keys stay plain text
        h = page.evaluate("() => BibleyMdEditor.mdToHtml('<font:evil>x</font> <size:giant>y</size> <font:caveat onload=alert(1)>z</font>')")
        assert "data-md-font" not in h and "data-md-size" not in h and "&lt;font:evil&gt;" in h, h
        # persists after reload
        page.wait_for_timeout(1500)
        page.reload(); g["open_nb"](page)
        page.locator(".snb-card").filter(has_text="Two fonts, two sizes").first.locator(".snbx-card-open, .snb-card-t, h3, b").first.click()
        expect(page.locator(".snb-tin")).to_have_value("Two fonts, two sizes")
        wy = page.locator(".snb-wys")
        assert wy.locator("[data-md-font=cinzel]").first.inner_text() == "Grace"
        assert wy.locator("[data-md-size=huge]").first.inner_text() == "peace"
        assert page.evaluate(MD) == md_saved, (page.evaluate(MD), md_saved)
        # opening the picker (subset previews) must not change how the note's own fonts draw
        page.evaluate("document.fonts.ready"); page.wait_for_timeout(800)
        w0 = wy.locator("[data-md-font=cinzel]").first.evaluate("e => e.getBoundingClientRect().width")
        page.evaluate(SELECT, ["and", 0]); page.locator(".snbx-tools [data-f=font]").click(); page.wait_for_timeout(1500)
        page.keyboard.press("Escape"); page.wait_for_timeout(200)
        w1 = wy.locator("[data-md-font=cinzel]").first.evaluate("e => e.getBoundingClientRect().width")
        assert abs(w0 - w1) < 0.5, (w0, w1)
        out.append(("reload", "same markdown, spans re-rendered; picker previews leave note fonts alone"))
        ctx.close()
        # ---------- 390 dark: tidy toolbar, choices in the Format bottom sheet ----------
        for w, h in ((390, 844), (360, 780)):
            ctx = ctx_for(b, w, h); page = ctx.new_page()
            new_note(page, "Narrow")
            page.keyboard.type("Lamp unto my feet")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"no page overflow at {w}"
            page.evaluate(SELECT, ["Lamp", 0])
            page.locator(".snbx-tools [data-f=font]").click()
            expect(page.locator(".snbx-modal .snbx-font-menu")).to_be_visible()
            box = page.locator(".snbx-modal .snbx-mbox").bounding_box()
            assert abs((box["y"] + box["height"]) - h) < 4, f"bottom sheet at {w}: {box}"
            page.wait_for_timeout(1000)
            if SHOTS and w == 390: page.screenshot(path=str(SHOTS / "type-picker-font-390-dark.png"))
            page.locator(".snbx-modal [data-font=dancing]").click()
            assert "<font:dancing>Lamp</font>" in page.evaluate(MD)
            page.evaluate(SELECT, ["feet", 0])
            page.locator(".snbx-tools [data-f=size]").click()
            page.locator(".snbx-modal [data-size=large]").click()
            assert "<size:large>feet</size>" in page.evaluate(MD)
            page.evaluate(SELECT, ["my", 0]); page.keyboard.press("Control+Shift+Comma")
            page.evaluate("document.activeElement.blur()"); page.wait_for_timeout(900)
            if SHOTS and w == 390: page.screenshot(path=str(SHOTS / "type-note-write-390-dark.png"))
            out.append((f"{w} format sheet", page.evaluate(MD)))
            ctx.close()
        b.close()
    for o in out: print(" -", *o)
    print("PASS")

if __name__ == "__main__":
    run()
