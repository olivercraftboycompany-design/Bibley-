/* bibley-desk.js - Bibley 8.6.1: Samsung DeX, tablets in landscape and desktop windows (with bibley-desk.css).
   - html.bd-dock at >= 960px wide: the Books drawer stays open as a sidebar. The Books button (and nothing else) shows/hides it;
     the choice is kept in localStorage "bibley_desk_v1" {side:false}. Below 960px the drawer works exactly as before.
     Re-checked live on every window resize (matchMedia change + resize).
   - keyboard: Left/Right arrow = previous/next chapter, Up/Down/PageUp/PageDown/Space/Home/End scroll the reader,
     Esc closes the More menu, Settings, Search and Scroll (the other sheets and screens already close on Esc).
     Never while typing, never with Ctrl/Alt/Meta, never while a sheet or screen is open on top.
   - mouse wheel: rows that only scroll sideways (chip rows, tabs, tool bars) scroll with the normal wheel too.
   Touch is untouched: nothing here listens to touch events. */
(() => {
  "use strict";
  const C = window.BibleyCore;
  if (!C) return;
  const $ = id => document.getElementById(id);
  const html = document.documentElement;
  const K = "bibley_desk_v1";
  const DOCK_MIN = 960;
  const prefs = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  const setPrefs = p => { try { localStorage.setItem(K, JSON.stringify(Object.assign(prefs(), p))); } catch {} };
  const drawer = $("drawer"), header = document.querySelector("header"), body = $("body");

  /* ---------- layers: is anything open on top of the reader? ---------- */
  const LAYERS = ".fx-sheet.open, .bn-menu, .bn-search.open, .bs-root.open, .bsc.open, .cfa-root.open, .lb-root.open, .bmap, .bfr.open, .bwr.open, .snbx, .rcs, " +
    ".st-wn-wrap, .dv-modal-wrap, .dv-focus, .bsh-modal, .bwh, .bwr-modal.bwr-post, .bc-wrap, .bsh-pv-root, #aiPanel.open, .snbx-pop";
  const shown = el => { if (!el || !el.isConnected || el.hidden) return false; const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0 && !el.classList.contains("open")) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const openLayers = () => [...document.querySelectorAll(LAYERS)].filter(shown);
  const drawerOverlay = () => drawer && drawer.classList.contains("open") && !html.classList.contains("bd-dock");
  const busy = () => drawerOverlay() || openLayers().length > 0;
  const typing = t => !!(t && t.closest && t.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"));

  /* ---------- Books sidebar ---------- */
  const mq = window.matchMedia ? matchMedia("(min-width: " + DOCK_MIN + "px)") : null;
  const wide = () => mq ? mq.matches : window.innerWidth >= DOCK_MIN;
  function placeSide() {
    if (!body) return;
    html.style.setProperty("--bd-top", Math.round(body.getBoundingClientRect().top) + "px");
    const w = window.innerWidth; html.style.setProperty("--bd-side", (w >= 1500 ? 340 : w >= 1200 ? 320 : 290) + "px");
  }
  let lastDock = null;
  function applyDock() {
    const on = wide() && prefs().side !== false;
    html.classList.toggle("bd-wide", wide());
    if (on === lastDock) { if (on) placeSide(); return; }
    lastDock = on;
    if (on) {
      placeSide();
      if (drawer && drawer.classList.contains("open")) { try { C.closeDrawer(); } catch {} }
      html.classList.add("bd-dock");
      syncSide(true);
    } else html.classList.remove("bd-dock");
  }
  // the sidebar follows the chapter you're reading
  let lastBook = null;
  function syncSide(force) {
    if (!html.classList.contains("bd-dock") || !drawer || !C.panes) return;
    const p = C.panes.a, B = C.BOOKS[p.bookIdx]; if (!B) return;
    const cur = drawer.querySelector(".bn-cur"); if (cur) cur.textContent = "Reading " + B[1] + " " + p.chapter;
    const tabOn = drawer.querySelector(".bn-tabs button.on"), t = tabOn && tabOn.dataset.t;
    const bs = $("bookSearch"), searching = bs && bs.value;
    if (force || p.bookIdx !== lastBook) {
      const want = p.bookIdx < 39 ? "ot" : "nt";
      if (!searching && t !== "cf" && t !== want) { const b = drawer.querySelector('.bn-tabs [data-t="' + want + '"]'); if (b) b.click(); }
      else if (window.BibleyNav && window.BibleyNav.drawList) window.BibleyNav.drawList();
      lastBook = p.bookIdx;
      setTimeout(() => { const on = drawer.querySelector(".bn-book.on"), list = drawer.querySelector(".bn-list"); if (on && list) list.scrollTop = Math.max(0, on.offsetTop - list.clientHeight / 2); }, 30);
    } else if (window.BibleyNav && window.BibleyNav.drawList) window.BibleyNav.drawList();
  }
  if (drawer) {
    // something opened the drawer while it is a sidebar: it is already on screen, so drop the overlay state again
    new MutationObserver(() => {
      if (html.classList.contains("bd-dock") && drawer.classList.contains("open")) setTimeout(() => { try { C.closeDrawer(); } catch {} const s = $("bookSearch"); if (s && document.activeElement !== s && window.matchMedia && matchMedia("(pointer: fine)").matches) s.focus({ preventScroll: true }); }, 0);
    }).observe(drawer, { attributes: true, attributeFilter: ["class"] });
  }
  // Books button / drawer close: show or hide the sidebar on wide windows
  const toggleSide = e => {
    if (!wide()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const nowOn = !html.classList.contains("bd-dock");
    setPrefs({ side: nowOn }); applyDock();
  };
  const nb = $("openNavBtn"); if (nb) nb.addEventListener("click", toggleSide, true);
  const cb = $("closeNavBtn"); if (cb) cb.addEventListener("click", e => { if (html.classList.contains("bd-dock")) toggleSide(e); }, true);
  const title = $("headerTitle");
  if (title) new MutationObserver(() => syncSide(false)).observe(title, { childList: true, characterData: true, subtree: true });
  if (mq) { if (mq.addEventListener) mq.addEventListener("change", applyDock); else if (mq.addListener) mq.addListener(applyDock); }
  let rt = 0; window.addEventListener("resize", () => { cancelAnimationFrame(rt); rt = requestAnimationFrame(applyDock); });
  if (header && window.ResizeObserver) new ResizeObserver(() => { if (html.classList.contains("bd-dock")) placeSide(); }).observe(header);
  const off = $("offlineBar"); if (off) new MutationObserver(() => { if (html.classList.contains("bd-dock")) placeSide(); }).observe(off, { attributes: true });

  /* ---------- keyboard ---------- */
  function escFallback() {
    const menu = document.querySelector(".bn-menu");
    if (menu) { if (window.BibleyNav && window.BibleyNav.closeMenu) window.BibleyNav.closeMenu(); else menu.remove(); return true; }
    // these close themselves on Esc
    if (document.querySelector(".fx-sheet.open, .rcs, .st-wn-wrap, .cfa-root.open, .lb-root.open, .bsh-modal:not([hidden]), .bwh, .bc-wrap")) return false;
    if ([...document.querySelectorAll(".bmap, .dv-modal-wrap")].some(shown)) return false;
    const st = document.querySelector(".bs-root.open");
    if (st) { const b = st.querySelector(".bs-back"); if (b) b.click(); else if (window.BibleySettings) window.BibleySettings.close(); return true; }
    if (document.querySelector(".bfr.open, .bwr.open, .snbx")) return false;
    const sp = document.querySelector(".bn-search.open");
    if (sp) { const b = sp.querySelector(".bn-sback"); if (b) b.click(); else sp.classList.remove("open"); return true; }
    if (document.querySelector(".bsc.open") && window.BibleyScroll) { window.BibleyScroll.close(); return true; }
    return false;
  }
  function scrollReader(key, shift) {
    const m = $("main-a"); if (!m) return false;
    const page = m.clientHeight * 0.85, line = 64;
    const d = { ArrowDown: line, ArrowUp: -line, PageDown: page, PageUp: -page, " ": shift ? -page : page }[key];
    if (key === "Home") m.scrollTo({ top: 0, behavior: "smooth" });
    else if (key === "End") m.scrollTo({ top: m.scrollHeight, behavior: "smooth" });
    else if (d) m.scrollBy({ top: d, behavior: "smooth" });
    else return false;
    return true;
  }
  document.addEventListener("keydown", e => {
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === "Escape") { if (typing(e.target) && !document.querySelector(".bn-search.open")) return; if (escFallback()) e.preventDefault(); return; }
    if (typing(e.target)) return;
    if (busy()) return;
    const tg = e.target;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      if (tg && tg.closest && tg.closest(".bn-list, .bn-grid, [role='tablist'], [role='slider'], #drawer")) return;
      e.preventDefault();
      try { e.key === "ArrowLeft" ? C.goPrev("a") : C.goNext("a"); } catch {}
      return;
    }
    if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", " ", "Home", "End"].includes(e.key)) {
      // only when the keyboard isn't on a control that uses these keys itself
      if (tg && tg !== document.body && tg.closest && (tg.closest("button, a, #drawer, .pager") && e.key === " " || tg.closest("#drawer, .bn-list"))) return;
      const m = $("main-a"); if (tg && m && tg !== document.body && !m.contains(tg) && !tg.closest(".pane")) return;
      if (scrollReader(e.key, e.shiftKey)) e.preventDefault();
    }
  });

  /* ---------- mouse wheel on sideways-only rows ---------- */
  const scrollsY = el => { const cs = getComputedStyle(el); return /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1; };
  const scrollsX = el => { const cs = getComputedStyle(el); return /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1; };
  window.addEventListener("wheel", e => {
    if (e.defaultPrevented || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return;
    for (let el = e.target; el && el !== document.body && el.nodeType === 1; el = el.parentElement) {
      if (scrollsY(el)) return;                         // a normal vertical scroller handles it
      if (scrollsX(el)) {
        const max = el.scrollWidth - el.clientWidth;
        if ((e.deltaY > 0 && el.scrollLeft >= max - 1) || (e.deltaY < 0 && el.scrollLeft <= 0)) return;
        e.preventDefault(); el.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 32 : 1); return;
      }
    }
  }, { passive: false });

  applyDock();
  // other modules finish building the drawer and restore the last chapter after this file runs: sync once more then
  const late = () => setTimeout(() => syncSide(true), 250);
  if (document.readyState === "complete") late(); else window.addEventListener("load", late);
  window.BibleyDesk = { version: "8.6.1", dock: () => html.classList.contains("bd-dock"), setSide: on => { setPrefs({ side: !!on }); applyDock(); }, _test: { busy, openLayers, escFallback, syncSide } };
})();
