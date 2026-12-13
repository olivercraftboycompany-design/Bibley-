/* bibley-vpicker.js - 10.10.11 translation picker.
   Replaces the native <select> dropdown (grey Android list) for #versionSelect (pane A) and #versionSelectB (compare pane)
   with an in-app sheet: search, short group headers, one row per translation (code + name), a check on the current one.
   The <select> elements stay in the page (hidden) and remain the source of truth: picking sets .value and dispatches
   "change", so index.html, bibley-readpos.js, bibley-call.js, bibley-studytools.js and saved settings work unchanged.
   Bottom sheet on phones, centred panel at >= 960px. Esc / back / backdrop close; focus stays inside; arrow keys move. */
(function () {
  "use strict";
  if (window.BibleyVPicker) return;
  const SELS = [["versionSelect", "versionBtn", "Translation"], ["versionSelectB", "versionBtnB", "Second translation"]];
  const VDESC = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CHECK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const CARET = '<svg viewBox="0 0 24 24" width="10" height="10" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  const SEARCH = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';

  // short group headers ("Offline JSON \u00b7 modern" -> "Modern", "Popular modern (live)" -> "Popular modern")
  function groupName(label) {
    let g = String(label || "");
    const off = /^Offline JSON\s*\u00b7\s*(.+)$/i.exec(g); if (off) g = off[1];
    g = g.replace(/\s*\(live\)\s*$/i, "").replace(/\s*\u00b7.*$/, "");
    return g.charAt(0).toUpperCase() + g.slice(1);
  }
  // "BSB \u2014 Berean Standard Bible (modern)" -> code "BSB", name "Berean Standard Bible"
  function splitLabel(t) {
    const i = t.indexOf(" \u2014 ");
    const code = i > 0 ? t.slice(0, i) : t, name = i > 0 ? t.slice(i + 3) : "";
    return { code, name: name.replace(/\s*\((?:modern|classic|literal|easy)\)\s*$/i, "") };
  }
  function model(sel) {
    // "offline" only on the whole Bibles really saved on this device (Settings > Reading > Offline Bibles)
    const C = window.BibleyCore || {}, saved = id => { try { return !!(C.jsonBibles && C.jsonBibles[id] && C.isJsonBibleSaved && C.isJsonBibleSaved(id)); } catch (e) { return false; } };
    return [...sel.querySelectorAll("optgroup")].map(og => ({
      name: groupName(og.label),
      items: [...og.querySelectorAll("option")].map(o => Object.assign({ id: o.value, label: o.textContent, offline: saved(o.value) }, splitLabel(o.textContent)))
    })).filter(g => g.items.length);
  }

  /* ---------- the trigger buttons (the selects are hidden but stay the source of truth) ---------- */
  const triggers = {};
  function codeOf(sel) { const o = sel.options[sel.selectedIndex]; return o ? splitLabel(o.textContent).code : ""; }
  function refresh(sel) {
    const b = triggers[sel.id]; if (!b) return;
    const o = sel.options[sel.selectedIndex];
    b.querySelector(".vp-code").textContent = codeOf(sel) || "\u2026";
    b.setAttribute("aria-label", (b.dataset.what || "Translation") + ": " + (o ? o.textContent : "none") + ". Change translation");
    b.title = o ? o.textContent : "";
  }
  function attach(selId, btnId, what) {
    const sel = document.getElementById(selId); if (!sel || triggers[selId]) return;
    const b = document.createElement("button");
    b.type = "button"; b.id = btnId; b.className = "vp-trigger" + (selId === "versionSelectB" ? " vp-trigger-b" : "");
    b.dataset.what = what; b.setAttribute("aria-haspopup", "dialog"); b.setAttribute("aria-expanded", "false");
    b.innerHTML = '<span class="vp-code"></span>' + CARET;
    sel.insertAdjacentElement("afterend", b);
    sel.classList.add("vp-native"); sel.setAttribute("aria-hidden", "true"); sel.tabIndex = -1;
    triggers[selId] = b;
    // every way the value changes (our picker, other files setting .value, a rebuilt option list) updates the button
    try { Object.defineProperty(sel, "value", { configurable: true, get() { return VDESC.get.call(this); }, set(v) { VDESC.set.call(this, v); refresh(this); } }); } catch (e) {}
    sel.addEventListener("change", () => refresh(sel));
    new MutationObserver(() => refresh(sel)).observe(sel, { childList: true, subtree: true });
    b.addEventListener("click", () => open(sel, b));
    refresh(sel);
  }

  /* ---------- the sheet ---------- */
  let st = null;          // { sel, btn, wrap, list, input, prevFocus, pushed }
  let swallowPop = 0;
  window.addEventListener("popstate", e => {
    if (swallowPop > 0) { swallowPop--; e.stopImmediatePropagation(); return; }
    if (st && st.pushed) { st.pushed = false; e.stopImmediatePropagation(); close(true); }
  }, true);

  function rowsHtml(groups, cur) {
    return groups.map((g, gi) =>
      '<div class="vp-group" role="group" aria-labelledby="vpg' + gi + '"><div class="vp-gh" id="vpg' + gi + '">' + esc(g.name) + "</div>" +
      g.items.map(it =>
        '<div class="vp-row' + (it.id === cur ? " cur" : "") + '" role="option" tabindex="-1" id="vpo-' + esc(it.id) + '" data-id="' + esc(it.id) + '" aria-selected="' + (it.id === cur) + '"' +
        ' data-q="' + esc((it.code + " " + it.name + " " + it.id).toLowerCase()) + '">' +
        '<span class="vp-c">' + esc(it.code) + '</span><span class="vp-n">' + esc(it.name) + "</span>" +
        (it.offline ? '<span class="vp-tag">offline</span>' : "") +
        '<span class="vp-ck">' + (it.id === cur ? CHECK : "") + "</span></div>").join("") + "</div>").join("") +
      '<div class="vp-none" hidden>No translation matches.</div>';
  }
  function visibleRows() { return st ? [...st.list.querySelectorAll(".vp-row")].filter(r => !r.hidden && !r.closest(".vp-group").hidden) : []; }
  function setActive(row, scroll) {
    if (!st) return;
    st.list.querySelectorAll(".vp-row.act").forEach(r => r.classList.remove("act"));
    if (!row) { st.input.removeAttribute("aria-activedescendant"); st.list.removeAttribute("aria-activedescendant"); return; }
    row.classList.add("act"); st.input.setAttribute("aria-activedescendant", row.id); st.list.setAttribute("aria-activedescendant", row.id);
    if (scroll) row.scrollIntoView({ block: "nearest" });
  }
  function filter(q) {
    q = String(q || "").toLowerCase().trim();
    let n = 0;
    st.list.querySelectorAll(".vp-group").forEach(g => {
      let any = false;
      g.querySelectorAll(".vp-row").forEach(r => { const hit = !q || r.dataset.q.indexOf(q) >= 0 || r.dataset.q.split(" ").some(w => w.indexOf(q) === 0); r.hidden = !hit; if (hit) { any = true; n++; } });
      g.hidden = !any;
    });
    st.list.querySelector(".vp-none").hidden = n > 0;
    const vr = visibleRows();
    setActive(q ? vr[0] : (st.list.querySelector(".vp-row.cur:not([hidden])") || vr[0]), !!q);
  }
  function pick(id) {
    if (!st) return;
    const sel = st.sel, changed = id && id !== sel.value;
    close();
    if (changed) { sel.value = id; sel.dispatchEvent(new Event("change", { bubbles: true })); }
  }
  function open(sel, btn) {
    if (st) close();
    const wrap = document.createElement("div");
    wrap.className = "vp-wrap";
    const tid = "vpTitle";
    wrap.innerHTML =
      '<div class="vp-scrim"></div>' +
      '<div class="vp-sheet" role="dialog" aria-modal="true" aria-labelledby="' + tid + '">' +
        '<div class="vp-head"><h2 class="vp-title" id="' + tid + '">' + esc(btn.dataset.what || "Translation") + '</h2>' +
          '<button type="button" class="vp-x" aria-label="Close">\u00d7</button></div>' +
        '<label class="vp-search">' + SEARCH + '<input type="search" class="vp-in" placeholder="Search translations" autocomplete="off" spellcheck="false" ' +
          'role="combobox" aria-expanded="true" aria-controls="vpList" aria-autocomplete="list" aria-label="Search translations"></label>' +
        '<div class="vp-list" id="vpList" role="listbox" aria-label="Translations" tabindex="-1">' + rowsHtml(model(sel), sel.value) + "</div>" +
      "</div>";
    document.body.appendChild(wrap);
    st = { sel, btn, wrap, list: wrap.querySelector(".vp-list"), input: wrap.querySelector(".vp-in"), prevFocus: document.activeElement, pushed: false };
    btn.setAttribute("aria-expanded", "true");
    wrap.querySelector(".vp-scrim").addEventListener("click", () => close());
    wrap.querySelector(".vp-x").addEventListener("click", () => close());
    st.list.addEventListener("click", e => { const r = e.target.closest(".vp-row"); if (r) pick(r.dataset.id); });
    st.list.addEventListener("mousemove", e => { const r = e.target.closest(".vp-row"); if (r && !r.classList.contains("act")) setActive(r, false); });
    st.input.addEventListener("input", () => filter(st.input.value));
    wrap.addEventListener("keydown", onKey);
    // swipe the sheet head down to close (phones)
    let sy = null; const head = wrap.querySelector(".vp-head");
    head.addEventListener("touchstart", e => { sy = e.touches[0].clientY; }, { passive: true });
    head.addEventListener("touchend", e => { if (sy != null && e.changedTouches[0].clientY - sy > 60) close(); sy = null; }, { passive: true });
    try { history.pushState({ bibleyVp: 1 }, ""); st.pushed = true; } catch (e) {}
    document.documentElement.classList.add("vp-open");
    filter("");
    requestAnimationFrame(() => {
      if (!st) return; wrap.classList.add("open");
      const cur = st.list.querySelector(".vp-row.cur"); if (cur) cur.scrollIntoView({ block: "center" });
      // phones: don't pop the keyboard over the list; desktop / DeX: type straight away
      const fine = window.matchMedia && matchMedia("(pointer: fine)").matches;
      (fine ? st.input : st.list).focus({ preventScroll: true });
    });
  }
  function close(fromPop) {
    if (!st) return;
    const s = st; st = null;
    s.btn.setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("vp-open");
    s.wrap.classList.remove("open");
    setTimeout(() => s.wrap.remove(), 220);
    if (!fromPop && s.pushed) { swallowPop++; try { history.back(); } catch (e) { swallowPop--; } }
    try { (document.contains(s.btn) ? s.btn : s.prevFocus).focus({ preventScroll: true }); } catch (e) {}
  }
  function onKey(e) {
    if (!st) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    const vr = visibleRows(), act = st.list.querySelector(".vp-row.act:not([hidden])"), i = vr.indexOf(act);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); if (!vr.length) return;
      const n = i < 0 ? 0 : Math.max(0, Math.min(vr.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
      setActive(vr[n], true); return;
    }
    if ((e.key === "Home" || e.key === "End") && e.target !== st.input) { e.preventDefault(); setActive(vr[e.key === "Home" ? 0 : vr.length - 1], true); return; }
    if (e.key === "Enter" || (e.key === " " && e.target !== st.input)) { if (act) { e.preventDefault(); pick(act.dataset.id); } return; }
    if (e.key === "Tab") {   // focus trap: search box, close button, list
      const f = [st.input, st.wrap.querySelector(".vp-x"), st.list];
      const k = f.indexOf(document.activeElement);
      e.preventDefault(); f[(k + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
      return;
    }
    // typing while the list has focus goes to the search box
    if (e.target !== st.input && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { st.input.focus(); }
  }
  // keep focus inside while open (a click elsewhere in the page can't reach it: the scrim covers it)
  document.addEventListener("focusin", e => { if (st && !st.wrap.contains(e.target)) { e.stopPropagation(); st.input.focus({ preventScroll: true }); } }, true);

  function init() { SELS.forEach(s => attach(s[0], s[1], s[2])); }
  init();
  window.BibleyVPicker = { open: id => { const s = document.getElementById(id || "versionSelect"); if (s && triggers[s.id]) open(s, triggers[s.id]); }, close: () => close(), isOpen: () => !!st, refresh: () => SELS.forEach(s => { const e = document.getElementById(s[0]); if (e) refresh(e); }) };
})();
