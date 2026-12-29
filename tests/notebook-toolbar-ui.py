"""Notebook one-row toolbar, selection highlight bar, overflow and danger-row checks.

Start `python3 -m http.server 8765 --bind 127.0.0.1` at the repo root, then
`python tests/notebook-toolbar-ui.py`. SHOTS=/dir saves screenshots.
"""
import os, re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

HERE = Path(__file__).parent
t = {}
src = (HERE / "notebook-type-ui.py").read_text()
exec(src.split("def run():")[0].replace("HERE = Path(__file__).parent", "HERE = Path(%r)" % str(HERE)), t)
ctx_for, new_note, SELECT, MD, CARET_END = t["ctx_for"], t["new_note"], t["SELECT"], t["MD"], t["CARET_END"]
SHOTS = Path(os.environ["SHOTS"]) if "SHOTS" in os.environ else None
if SHOTS: SHOTS.mkdir(parents=True, exist_ok=True)

TOOLS = ["undo", "redo", "b", "i", "u", "strike", "color", "size", "font", "clear", "h1", "h2", "h3", "quote", "callout", "code",
         "ul", "ol", "cl", "indent", "outdent", "hr", "link", "stamp", "symbols", "table", "trow+", "trow-", "tcol+", "tcol-"]

def set_md(page, md):
    page.evaluate("""md => { const ta = document.querySelector('.snb-ta'); ta.value = md; ta.dispatchEvent(new Event('input', {bubbles: true})); }""", md)
    page.wait_for_timeout(250)
    page.evaluate("() => { const w = document.querySelector('.snb-wys'); }")

def tool(page, f):
    page.locator(f'.snbx-tools [data-f="{f}"]').click()

def no_overflow(page, where):
    r = page.evaluate("""() => ({ doc: document.documentElement.scrollWidth, vw: innerWidth,
      snbx: (() => { const s = document.querySelector('.snbx'); return s ? s.scrollWidth - s.clientWidth : 0; })(),
      tools: (() => { const e = document.querySelector('.snbx-tools'); const r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return [Math.round(r.left - p.left), Math.round(p.right - r.right)]; })() })""")
    assert r["doc"] <= r["vw"] and r["snbx"] <= 1, f"horizontal overflow at {where}: {r}"
    assert r["tools"][0] >= -1 and r["tools"][1] >= -1, f"toolbar outside its bounds at {where}: {r}"
    return r

def run():
    log = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = ctx_for(b, 1280, 832); page = ctx.new_page()
        errors = []; page.on("pageerror", lambda e: errors.append(str(e)))
        new_note(page, "Toolbar")
        bar = page.locator(".snbx-tools")
        # every tool is in the bar exactly once; the Format sheet button and Highlight text are gone
        for f in TOOLS:
            assert bar.locator(f'[data-f="{f}"]').count() == 1, f"missing or duplicated {f}"
            lab = bar.locator(f'[data-f="{f}"]').get_attribute("aria-label"); assert lab and bar.locator(f'[data-f="{f}"] svg').count() == 1, f
        assert bar.locator('[data-a="format"]').count() == 0 and bar.locator('[data-f="mark"]').count() == 0
        assert bar.locator('[data-a="verse"]').count() == 1
        labels = bar.locator("button").evaluate_all("bs => bs.map(b => b.getAttribute('aria-label'))")
        assert len(labels) == len(set(labels)), f"duplicate buttons: {labels}"
        # table tools appear only inside a table
        assert not bar.locator(".snbx-table-ops").is_visible()
        # --- inline tools on a selection ---
        page.keyboard.type("alpha beta gamma delta")
        for f, word, want in [("b", "alpha", "**alpha**"), ("i", "beta", "*beta*"), ("u", "gamma", "<u>gamma</u>"), ("strike", "delta", "~~delta~~")]:
            assert page.evaluate(SELECT, [word, 0]); tool(page, f); page.wait_for_timeout(250)
            assert want in page.evaluate(MD), (f, page.evaluate(MD))
        assert page.evaluate(SELECT, ["gamma", 0]); tool(page, "color"); page.locator(".snbx-modal [data-pick=blue]").click(); page.wait_for_timeout(250)
        assert "<color:blue>" in page.evaluate(MD), page.evaluate(MD)
        assert page.evaluate(SELECT, ["beta", 0]); tool(page, "size"); page.locator(".snbx-modal [data-size=large]").click()
        assert "<size:large>" in page.evaluate(MD)
        assert page.evaluate(SELECT, ["delta", 0]); tool(page, "font"); page.locator(".snbx-modal [data-font=lora]").click()
        assert "<font:lora>" in page.evaluate(MD)
        set_md(page, "<color:blue>plain words</color>"); page.locator(".snb-wys").click(); page.evaluate(CARET_END)
        tool(page, "clear"); page.wait_for_timeout(250); assert page.evaluate(MD).strip() == "plain words", page.evaluate(MD)
        # --- block tools on the caret line ---
        for f, pre in [("h1", "# "), ("h2", "## "), ("h3", "### "), ("quote", "> "), ("callout", "> [!NOTE] "), ("ul", "- "), ("ol", "1. "), ("cl", "- [ ] ")]:
            set_md(page, "line"); page.locator(".snb-wys").click(); page.evaluate(CARET_END); tool(page, f); page.wait_for_timeout(250)
            assert page.evaluate(MD).startswith(pre), (f, page.evaluate(MD))
        set_md(page, "line"); page.locator(".snb-wys").click(); page.evaluate(CARET_END); tool(page, "code"); page.wait_for_timeout(250)
        assert "```" in page.evaluate(MD)
        set_md(page, "- item"); page.locator(".snb-wys").click(); page.evaluate(CARET_END); tool(page, "indent"); page.wait_for_timeout(250)
        assert page.evaluate(MD).startswith("  - item"), page.evaluate(MD)
        page.locator(".snb-wys").click(); page.evaluate(CARET_END); tool(page, "outdent"); page.wait_for_timeout(250)
        assert page.evaluate(MD).startswith("- item"), page.evaluate(MD)
        set_md(page, "above"); page.locator(".snb-wys").click(); page.evaluate(CARET_END); tool(page, "hr"); page.wait_for_timeout(250)
        assert "---" in page.evaluate(MD)
        # --- insert tools ---
        set_md(page, "x"); page.locator(".snb-wys").click(); page.evaluate(CARET_END); tool(page, "stamp"); page.wait_for_timeout(250)
        assert re.search(r"\d", page.evaluate(MD)), page.evaluate(MD)
        page.evaluate(CARET_END); tool(page, "symbols"); page.locator(".snbx-modal [data-pick='\u2192']").click(); page.wait_for_timeout(250)
        assert "\u2192" in page.evaluate(MD)
        set_md(page, "Bible site"); assert page.evaluate(SELECT, ["Bible site", 0]); tool(page, "link")
        page.locator(".snbx-modal input[name=url]").fill("https://example.com/"); page.locator(".snbx-modal form button").click(); page.wait_for_timeout(250)
        assert "[Bible site](https://example.com/)" in page.evaluate(MD), page.evaluate(MD)
        set_md(page, "intro"); page.locator(".snb-wys").click(); page.evaluate(CARET_END); tool(page, "table")
        page.locator(".snbx-modal input[name=cols]").fill("2"); page.locator(".snbx-modal input[name=rows]").fill("1"); page.locator(".snbx-modal form button").click(); page.wait_for_timeout(400)
        assert "| Column 1 | Column 2 |" in page.evaluate(MD)
        page.locator(".snb-wys td").first.click(); page.wait_for_timeout(300)
        expect(bar.locator(".snbx-table-ops")).to_be_visible()
        if SHOTS: page.screenshot(path=str(SHOTS / "toolbar-table-1280-dark.png"))
        def rows(): return len([l for l in page.evaluate(MD).splitlines() if l.startswith("|")])
        def cols(): return page.evaluate(MD).splitlines()[[i for i, l in enumerate(page.evaluate(MD).splitlines()) if l.startswith("|")][0]].count("|") - 1
        r0, c0 = rows(), cols()
        page.locator(".snb-wys td").first.click(); tool(page, "trow+"); page.wait_for_timeout(300); assert rows() == r0 + 1
        page.locator(".snb-wys td").first.click(); tool(page, "trow-"); page.wait_for_timeout(300); assert rows() == r0
        page.locator(".snb-wys td").first.click(); tool(page, "tcol+"); page.wait_for_timeout(300); assert cols() == c0 + 1
        page.locator(".snb-wys td").first.click(); tool(page, "tcol-"); page.wait_for_timeout(300); assert cols() == c0
        page.locator(".snb-wys p").first.click(); page.wait_for_timeout(300)
        expect(bar.locator(".snbx-table-ops")).to_be_hidden()
        # undo / redo
        set_md(page, "one"); page.wait_for_timeout(500); page.locator(".snb-wys").click(); page.evaluate(CARET_END); page.keyboard.type(" two"); page.wait_for_timeout(600)
        tool(page, "undo"); page.wait_for_timeout(300); assert "two" not in page.evaluate(MD), page.evaluate(MD)
        tool(page, "redo"); page.wait_for_timeout(300); assert "two" in page.evaluate(MD), page.evaluate(MD)
        log.append(("tools", f"{len(TOOLS)} tools present once and working"))
        # --- selection highlight bar ---
        set_md(page, "For God so loved the world that he gave his only Son")
        assert page.evaluate(SELECT, ["loved the world", 0]); page.wait_for_timeout(400)
        pop = page.locator(".snbx-hlpop"); expect(pop).to_be_visible()
        assert [x.get_attribute("aria-label") for x in pop.locator("button").all()] == ["Highlight gold", "Highlight green", "Highlight blue", "Highlight pink", "Highlight purple", "Remove highlight"]
        if SHOTS: page.screenshot(path=str(SHOTS / "highlight-popover-1280-dark.png"))
        pop.locator("[data-hl=gold]").click(); page.wait_for_timeout(300)
        assert "<hl:gold>loved the world</hl>" in page.evaluate(MD), page.evaluate(MD)
        assert page.evaluate(SELECT, ["only Son", 0]); page.wait_for_timeout(400)
        pop.locator("[data-hl=purple]").click(); page.wait_for_timeout(300)
        assert "<hl:purple>only Son</hl>" in page.evaluate(MD)
        # keyboard: Tab from the editor reaches the swatches, arrows move, Enter applies
        assert page.evaluate(SELECT, ["gave", 0]); page.wait_for_timeout(400); page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.closest('.snbx-hlpop') !== null")
        page.keyboard.press("ArrowRight"); page.keyboard.press("Enter"); page.wait_for_timeout(300)
        assert "<hl:green>gave</hl>" in page.evaluate(MD), page.evaluate(MD)
        # remove
        assert page.evaluate(SELECT, ["gave", 0]); page.wait_for_timeout(400); pop.locator("[data-hl='']").click(); page.wait_for_timeout(300)
        assert "<hl:green>" not in page.evaluate(MD)
        # it stays on screen at the right edge
        set_md(page, "x " * 60 + "edgeword"); assert page.evaluate(SELECT, ["edgeword", 0]); page.wait_for_timeout(400)
        bb = pop.bounding_box(); assert bb["x"] >= 0 and bb["x"] + bb["width"] <= 1280, bb
        set_md(page, "For God so loved the world <hl:gold>loved</hl> and <hl:purple>Son</hl>")
        md_hl = page.evaluate(MD); page.wait_for_timeout(1500)
        # persists after reload and renders in Preview
        page.reload(); t["g"]["open_nb"](page)
        page.locator(".snb-card").filter(has_text="Toolbar").first.click()
        expect(page.locator(".snb-tin")).to_have_value("Toolbar")
        assert page.evaluate(MD) == md_hl
        assert page.locator(".snb-wys mark[data-md-hl=gold]").count() == 1
        page.get_by_role("button", name="Preview", exact=True).click(); page.wait_for_timeout(300)
        mk = page.locator(".snbx-pv mark[data-md-hl=gold]"); assert mk.inner_text() == "loved"
        assert mk.evaluate("e => getComputedStyle(e).backgroundColor") == "rgb(240, 212, 138)"
        assert page.locator(".snbx-pv mark[data-md-hl=purple]").count() == 1
        expect(pop).to_be_hidden()
        log.append(("highlight", "popover applies gold/purple/green, removes, keyboard works, persists after reload, renders in Preview"))
        # --- danger row hover / press ---
        page.get_by_role("button", name="Write", exact=True).click()
        page.get_by_role("button", name="More actions", exact=True).click()
        row = page.locator(".snbx-modal .snbx-mi[data-m=del]"); row.scroll_into_view_if_needed(); expect(row).to_be_visible()
        r0 = row.bounding_box(); before = row.evaluate("e => getComputedStyle(e).backgroundColor")
        row.hover(); page.wait_for_timeout(250)
        st = row.evaluate("e => { const c = getComputedStyle(e); return { bg: c.backgroundColor, radius: c.borderRadius, color: c.color, shadow: c.boxShadow, outline: c.outlineStyle, tr: c.transform } }")
        r1 = row.bounding_box()
        assert st["bg"] != before and st["bg"] != "rgba(0, 0, 0, 0)", st
        assert st["shadow"] == "none" and st["tr"] == "none" and r0 == r1, (st, r0, r1)
        assert len(set(st["radius"].split())) == 1 and float(st["radius"].replace("px", "")) >= 8, st
        if SHOTS: row.evaluate("e => e.closest('.snbx-mb').scrollTop = e.closest('.snbx-mb').scrollHeight"); page.wait_for_timeout(150); page.screenshot(path=str(SHOTS / "trash-hover-1280-dark.png"))
        # panels keep their scrollbar inside: the box clips, the body scrolls
        box = page.locator(".snbx-modal .snbx-mbox").evaluate("e => [getComputedStyle(e).overflowY, getComputedStyle(e.querySelector('.snbx-mb')).overflowY]")
        assert box == ["hidden", "auto"], box
        close = page.locator(".snbx-modal [data-a=mx]").bounding_box(); mb = page.locator(".snbx-modal .snbx-mbox").bounding_box()
        assert close["x"] + close["width"] <= mb["x"] + mb["width"] - 4 and close["y"] >= mb["y"], (close, mb)
        log.append(("danger row", st))
        page.keyboard.press("Escape")
        ctx.close()
        # --- widths: no horizontal overflow; one scrollable row on phones ---
        for w, h in ((360, 780), (390, 844), (900, 900), (1280, 832)):
            for theme in ("dark", "light", "sepia"):
                ctx = ctx_for(b, w, h, theme); page = ctx.new_page(); new_note(page, "W")
                page.keyboard.type("Selected words for the popover check")
                bar = page.locator(".snbx-tools")
                assert bar.evaluate("e => getComputedStyle(e).flexWrap") == "nowrap"
                hgt = bar.evaluate("e => e.getBoundingClientRect().height"); assert hgt < 56, (w, hgt)
                no_overflow(page, f"{w} {theme}")
                assert bar.evaluate("e => e.scrollWidth > e.clientWidth ? e.classList.contains('fade-r') : true")
                bar.evaluate("e => e.scrollLeft = e.scrollWidth"); page.wait_for_timeout(250)
                assert bar.evaluate("e => e.scrollWidth <= e.clientWidth || e.classList.contains('fade-l')")
                bar.locator('[data-f="table"]').click(); page.wait_for_timeout(200)
                no_overflow(page, f"{w} {theme} with sheet")
                page.keyboard.press("Escape"); page.wait_for_timeout(150)
                page.evaluate(SELECT, ["words for", 0]); page.wait_for_timeout(400)
                bb = page.locator(".snbx-hlpop").bounding_box(); assert bb and bb["x"] >= 0 and bb["x"] + bb["width"] <= w, (w, bb)
                no_overflow(page, f"{w} {theme} with popover")
                if SHOTS and theme == "dark" and w in (390, 1280):
                    bar.evaluate("e => e.scrollLeft = 0"); page.wait_for_timeout(250)
                    page.screenshot(path=str(SHOTS / f"toolbar-{w}-dark.png"))
                ctx.close()
        log.append(("overflow", "none at 360/390/900/1280 in dark/light/sepia; toolbar is one scrolling row"))
        assert not errors, errors
        b.close()
    for l in log: print(" -", *l)
    print("PASS")

if __name__ == "__main__":
    run()
