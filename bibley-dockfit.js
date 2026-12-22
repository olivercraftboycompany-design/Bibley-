(() => {
  "use strict";
  const K_USE = "bibley_dock_use_v1";
  const MIN = 44, TAB_MIN = 40, GAP_LABEL = 17; // 10.10.23: 6px padding each side of the label inside the pill, its 1.5px border, 2px spare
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
    if (!labels) return TAB_MIN;
    const s = b.querySelector("span"); if (!s) return TAB_MIN;
    return Math.max(TAB_MIN, textW(s, labelOf(b)) + GAP_LABEL);
  }
  function fits(list, width, labels) {
    const gap = parseFloat(getComputedStyle(dock).columnGap) || 0;
    // 10.10.23: each tab is as wide as its own label, so the check adds up each tab's own width
    let w = 0; list.forEach(b => { w += need(b, labels); });
    return gap * Math.max(0, list.length - 1) + w <= width + 0.01;
  }
  function setBasis(list, labels) {
    list.forEach(b => { const v = need(b, labels) + "px"; if (b.style.getPropertyValue("--dkf-w") !== v) b.style.setProperty("--dkf-w", v); });
  }
  // 10.10.23: system text zoom (Android font size, WebView textZoom) multiplies even px font sizes. Measure it with a
  // 100px probe and publish it as --dkf-fs so the bar's label and badge divide it back out and stay compact.
  let probe = null;
  function fontScale(pager) {
    if (!probe) { probe = document.createElement("i"); probe.setAttribute("aria-hidden", "true"); probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;font-size:100px;line-height:1;width:0;height:0;overflow:hidden"; }
    if (probe.parentNode !== pager) pager.appendChild(probe);
    const f = (parseFloat(getComputedStyle(probe).fontSize) || 100) / 100;
    const k = Math.min(2.5, Math.max(1, Math.round(f * 100) / 100));
    const v = String(k); if (document.documentElement.style.getPropertyValue("--dkf-fs") !== v) document.documentElement.style.setProperty("--dkf-fs", v);
  }
  function layout() {
    raf = 0; if (!dock || !dock.isConnected || busy) return;
    const pager = dock.closest(".pager"); if (!pager || !pager.offsetWidth) return;
    busy = true;
    try {
      ensureMore();
      fontScale(pager);
      const ls = more.querySelector("span"); const labels = !ls || getComputedStyle(ls).display !== "none";
      const all = tabs();
      const shown = all.filter(b => !b.hidden && !b.classList.contains("bs-off"));
      const order = shown.map(b => b.dataset.a);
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
    const ro = new ResizeObserver(schedule); ro.observe(dock.closest(".pager") || dock); ro.observe(dock);
    schedule();
  }
  function find() { const d = document.querySelector('.pane[data-pane="a"] .pager .fx-dock'); if (d) attach(d); }
  new MutationObserver(() => { find(); schedule(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("resize", schedule);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", schedule);
  const poll = setInterval(find, 500); setTimeout(() => clearInterval(poll), 30000);
  find();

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
    const rows = Math.ceil(tiles.length / cols); cols = Math.ceil(tiles.length / rows);
    if (acts.style.getPropertyValue("--dkf-cols") !== String(cols)) acts.style.setProperty("--dkf-cols", cols);
    if (!bar.classList.contains("dkf-sel")) bar.classList.add("dkf-sel");
    if (smo) smo.takeRecords();
    padReader();
  }
  function padReader() {
    if (!bar || !bar.classList.contains("open")) return;
    const r = { top: bar.offsetTop, bottom: bar.offsetTop + bar.offsetHeight };
    const pane = document.querySelector('.pane[data-pane="a"]');
    const rm = document.querySelector(".fx-sel") ? document.querySelector(".fx-sel").closest(".reader-main") : pane && pane.querySelector(".reader-main");
    if (!rm) return;
    const rr = rm.getBoundingClientRect();
    const cover = Math.max(0, Math.round(rr.bottom - r.top));
    const pad = (cover + 24) + "px";
    if (document.documentElement.style.getPropertyValue("--dkf-selpad") !== pad) document.documentElement.style.setProperty("--dkf-selpad", pad);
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
