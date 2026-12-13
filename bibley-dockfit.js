/* bibley-dockfit.js - Bibley 10.0.1 (2026-12-05): everything at the bottom of the screen fits on the phone.
   1. Bottom bar: shows only the tabs that fit at 44px or wider with their label on one line. The rest move to a
      "More" tab that opens a sheet listing them (icon + label; Plans keeps its streak badge there too).
      Which tabs stay in the bar: the first ones in your order from The Potter's Wheel > Home & navigation
      (10.10.17: no longer reshuffled by how often each tab is tapped). They are always drawn in your order. Tabs you hide in Settings stay hidden;
      Settings itself is never lost (it goes under More when it doesn't fit).
      The chapter arrows get a 44px tap area when that leaves room for as many tabs as before; otherwise they stay slim.
   2. Verse selection bar: the action tiles are laid out in as many columns as fit with every label whole
      (Commentary, Cross-refs, Bookmark...), never scrolling sideways; the reader gets bottom padding the height
      of the bar and the selected verse is scrolled up so the bar never covers it. Colour names under the swatches
      are never cut off (bibley-dockfit.css), and the top-bar version pill keeps its code whole with large text.
   Stored on this device only: "bibley_dock_use_v1" { tab: taps }. ASCII only. */
(() => {
  "use strict";
  const K_USE = "bibley_dock_use_v1";
  const MIN = 44, GAP_LABEL = 4;   // a tab is at least 44px and 4px wider than its label
  const load = () => { try { return JSON.parse(localStorage.getItem(K_USE)) || {}; } catch { return {}; } };
  const save = v => { try { localStorage.setItem(K_USE, JSON.stringify(v)); } catch {} };
  const MORE_IC = '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18.5" cy="12" r="1.2"/></svg>';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let canvas = null;
  function textW(el, text) {
    const cs = getComputedStyle(el);
    canvas = canvas || document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    ctx.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
    const ls = parseFloat(cs.letterSpacing) || 0;
    return Math.ceil(ctx.measureText(text).width + ls * text.length);
  }

  /* ================= bottom bar ================= */
  let dock = null, more = null, busy = false, raf = 0, lastKey = "", mo = null;
  const setHidden = (el, v) => { if (el.hidden !== v) el.hidden = v; };
  const setCls = (el, c, v) => { if (el.classList.contains(c) !== v) el.classList.toggle(c, v); };
  const tabs = () => [...dock.querySelectorAll(":scope > button")].filter(b => b !== more);
  const labelOf = b => { const s = b.querySelector("span"); return s ? s.textContent.trim() : (b.getAttribute("aria-label") || ""); };
  function ensureMore() {
    if (more && dock.lastElementChild === more) return;
    more = more || (() => {
      const b = document.createElement("button"); b.type = "button"; b.dataset.a = "dkmore"; b.className = "dkf-more";
      b.setAttribute("aria-label", "More tabs"); b.title = "More"; b.innerHTML = MORE_IC + "<span>More</span>";
      b.addEventListener("click", openMore); return b;
    })();
    dock.appendChild(more);
  }
  function need(b, labels) {
    if (!labels) return MIN;
    const s = b.querySelector("span"); if (!s) return MIN;
    return Math.max(MIN, textW(s, labelOf(b)) + GAP_LABEL);
  }
  function fits(list, width, labels) {
    // every tab starts at what it needs (44px, or its label + 4px) and the bar shares out what is left
    let sum = 0; list.forEach(b => { sum += need(b, labels); });
    return sum <= width + 0.01;
  }
  function setBasis(list, labels) {
    list.forEach(b => { const v = need(b, labels) + "px"; if (b.style.getPropertyValue("--dkf-w") !== v) b.style.setProperty("--dkf-w", v); });
  }
  function layout() {
    raf = 0; if (!dock || !dock.isConnected || busy) return;
    const pager = dock.closest(".pager"); if (!pager || !pager.offsetWidth) return;
    busy = true;
    try {
      ensureMore();
      // labels count when they are actually drawn (Settings can turn them off; the 1.6 look keeps them on)
      const ls = more.querySelector("span"); const labels = !ls || getComputedStyle(ls).display !== "none";
      const all = tabs();
      const shown = all.filter(b => !b.hidden && !b.classList.contains("bs-off"));
      // the bar's width does not depend on its tabs (flex: 1, tabs min-width 0), so it can be measured as is
      const order = shown.map(b => b.dataset.a);
      // 10.10.17: the bar keeps your order and never reshuffles. The first tabs that fit stay; the rest go under More.
      // (Before, tabs were ranked by how often you tapped them, so the bar changed as you used the app.)
      const rank = shown.slice();
      const tryArrows = wide => {
        setCls(pager, "dkf-wide", wide);
        const W = dock.getBoundingClientRect().width;
        if (fits(shown, W, labels)) return { keep: shown, over: [] };
        for (let n = shown.length - 1; n >= 1; n--) {
          const keepSet = new Set(rank.slice(0, n)); const keep = shown.filter(b => keepSet.has(b));
          if (fits(keep.concat([more]), W, labels)) return { keep, over: shown.filter(b => !keepSet.has(b)) };
        }
        return { keep: [], over: shown.slice() };
      };
      let res = tryArrows(true);
      const wideCount = res.keep.length + (res.over.length ? 1 : 0);
      const slim = tryArrows(false);
      const slimCount = slim.keep.length + (slim.over.length ? 1 : 0);
      if (slimCount > wideCount || (slimCount === wideCount && slim.over.length < res.over.length)) res = slim;
      else setCls(pager, "dkf-wide", true);
      all.forEach(b => setCls(b, "dkf-over", res.over.includes(b)));
      setBasis(res.keep.concat(res.over.length ? [more] : []), labels);
      setHidden(more, !res.over.length); setCls(more, "dkf-on", !!res.over.length);
      // the streak badge rides on More when Plans is under it
      const plans = dock.querySelector('[data-a="plans"]');
      const pb = plans && plans.querySelector("b");
      let mb = more.querySelector("b");
      if (pb && plans.classList.contains("dkf-over") && pb.textContent && pb.textContent !== "0") { if (!mb) { mb = document.createElement("b"); mb.className = "dkf-badge"; more.appendChild(mb); } if (mb.textContent !== pb.textContent) mb.textContent = pb.textContent; }
      else if (mb) mb.remove();
      setCls(pager, "dkf-ready", true);
      lastKey = res.keep.map(b => b.dataset.a).join(",") + "|" + res.over.map(b => b.dataset.a).join(",");
    } finally { busy = false; if (mo) mo.takeRecords(); }
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(layout); };
  function openMore() {
    const FX = window.BibleyFX; if (!FX || !FX.ui) return;
    const over = tabs().filter(b => b.classList.contains("dkf-over"));
    FX.ui.openSheet("dkmore", "More", body => {
      const list = document.createElement("div"); list.className = "dkf-list";
      over.forEach(b => {
        const svg = b.querySelector("svg"), badge = b.querySelector("b");
        const row = document.createElement("button"); row.type = "button"; row.className = "dkf-row"; row.dataset.a = b.dataset.a;
        row.innerHTML = '<span class="dkf-ic">' + (svg ? svg.outerHTML : "") + '</span><span class="dkf-t">' + esc(labelOf(b)) + "</span>" +
          (badge && badge.textContent && badge.textContent !== "0" ? '<b class="dkf-rb">' + esc(badge.textContent) + "</b>" : "");
        row.addEventListener("click", () => {
          bump(b.dataset.a);
          FX.ui.closeSheet();
          // let the sheet's history entry pop before the tab opens its own screen or sheet
          setTimeout(() => b.click(), 60);
        });
        list.appendChild(row);
      });
      body.appendChild(list);
      const hint = document.createElement("button"); hint.type = "button"; hint.className = "dkf-edit"; hint.textContent = "Choose bottom-bar tabs in The Potter\u2019s Wheel";
      hint.addEventListener("click", () => { FX.ui.closeSheet(); setTimeout(() => { const S = window.BibleySettings; if (S && S.open) S.open("potter", "dock"); }, 60); });
      body.appendChild(hint);
    });
  }
  function bump(k) { if (!k || k === "dkmore") return; const u = load(); u[k] = (u[k] || 0) + 1; save(u); }
  function attach(d) {
    if (d === dock) return;
    dock = d;
    dock.addEventListener("click", e => { const b = e.target.closest("button"); if (b && b.parentNode === dock && b !== more) bump(b.dataset.a); }, true);
    mo = new MutationObserver(schedule); mo.observe(dock, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "style"], characterData: true });
    const ro = new ResizeObserver(schedule); ro.observe(dock.closest(".pager") || dock); ro.observe(dock);   // the bar can narrow without the pager changing (arrow styles arriving later)
    schedule();
  }
  function find() { const d = document.querySelector('.pane[data-pane="a"] .pager .fx-dock'); if (d) attach(d); }
  new MutationObserver(() => { find(); schedule(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("resize", schedule);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", schedule);
  const poll = setInterval(find, 500); setTimeout(() => clearInterval(poll), 30000);
  find();

  /* ================= verse selection bar ================= */
  let bar = null, sraf = 0, smo = null, selKey = "", recheck = false;
  function fitSel() {
    sraf = 0; if (!bar || !bar.classList.contains("open")) return;
    const acts = bar.querySelector(".fx-selbar-acts"); if (!acts) return;
    const tiles = [...acts.children].filter(b => !b.hidden && getComputedStyle(b).display !== "none");
    if (!tiles.length) return;
    const gap = parseFloat(getComputedStyle(acts).columnGap) || 4;
    const W = acts.clientWidth;
    let widest = 0;
    tiles.forEach(b => { const i = b.querySelector("i"); if (i) widest = Math.max(widest, textW(i, i.textContent.trim())); });
    const tile = Math.max(MIN, widest + 6);
    let cols = Math.max(1, Math.min(7, Math.floor((W + gap) / (tile + gap))));
    const rows = Math.ceil(tiles.length / cols); cols = Math.ceil(tiles.length / rows);   // balanced rows
    if (acts.style.getPropertyValue("--dkf-cols") !== String(cols)) acts.style.setProperty("--dkf-cols", cols);
    if (!bar.classList.contains("dkf-sel")) bar.classList.add("dkf-sel");
    if (smo) smo.takeRecords();
    padReader();
  }
  function padReader() {
    if (!bar || !bar.classList.contains("open")) return;
    // where the bar ends up (it slides in with a transform; offsetTop ignores the transform)
    const r = { top: bar.offsetTop, bottom: bar.offsetTop + bar.offsetHeight };
    const pane = document.querySelector('.pane[data-pane="a"]');
    const rm = document.querySelector(".fx-sel") ? document.querySelector(".fx-sel").closest(".reader-main") : pane && pane.querySelector(".reader-main");
    if (!rm) return;
    const rr = rm.getBoundingClientRect();
    const cover = Math.max(0, Math.round(rr.bottom - r.top));   // how much of the reader the bar sits over
    const pad = (cover + 24) + "px";
    if (document.documentElement.style.getPropertyValue("--dkf-selpad") !== pad) document.documentElement.style.setProperty("--dkf-selpad", pad);
    // keep the selection above the bar (once per new selection, not on every re-measure): all of it when it fits
    // between the top of the reader and the bar, otherwise the verse tapped last
    const sels = document.querySelectorAll(".verses-text .fx-sel"); const last = sels[sels.length - 1];
    const key = last ? (last.dataset.key || "") + ":" + sels.length + ":" + Math.round(r.top) : "";
    if (last && key !== selKey) {
      selKey = key;
      const top = rr.top + 8, limit = r.top - 12;
      const first = sels[0].getBoundingClientRect(), lr = last.getBoundingClientRect();
      let d = 0;
      if (lr.bottom - first.top <= limit - top) { if (lr.bottom > limit) d = lr.bottom - limit; else if (first.top < top) d = first.top - top; }
      else if (lr.bottom > limit || lr.top < top) d = Math.min(lr.bottom - limit, lr.top - top);
      if (Math.abs(d) > 1) {
        rm.scrollBy({ top: d, behavior: "smooth" });
        // check once more when the scroll has settled (text can still be reflowing as the bar slides in)
        if (!recheck) { recheck = true; setTimeout(() => { selKey = ""; padReader(); setTimeout(() => { recheck = false; }, 50); }, 520); }
      }
    }
  }
  const schedSel = () => { if (!sraf) sraf = requestAnimationFrame(() => requestAnimationFrame(fitSel)); };
  function attachBar(b) {
    if (b === bar) return; bar = b;
    smo = new MutationObserver(schedSel); smo.observe(bar, { attributes: true, attributeFilter: ["class", "style"], childList: true, subtree: true });
    new ResizeObserver(schedSel).observe(bar);
    schedSel();
  }
  new MutationObserver(() => { const b = document.querySelector(".fx-selbar"); if (b) attachBar(b); }).observe(document.body, { childList: true });
  window.addEventListener("resize", schedSel);
  const sb = document.querySelector(".fx-selbar"); if (sb) attachBar(sb);

  window.BibleyDockFit = { layout, fitSel, state: () => lastKey, usage: load, KEY: K_USE };
})();
