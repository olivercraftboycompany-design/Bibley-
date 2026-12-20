(function () {
  "use strict";
  if (window.BibleySelect) return;
  const CHECK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let st = null, seq = 0, swallowPop = 0, lastOpen = 0, touch = null;

  function eligible(sel) {
    return sel instanceof HTMLSelectElement && !sel.multiple && !(sel.size > 1) && !sel.classList.contains("vp-native") &&
      !sel.hasAttribute("data-native") && !sel.closest("[data-native-select]");
  }
  function selFrom(t) { const s = t && t.closest ? t.closest("select") : null; return s && eligible(s) ? s : null; }
  function mark(root) {
    const list = root instanceof HTMLSelectElement ? [root] : root.querySelectorAll ? root.querySelectorAll("select") : [];
    for (const s of list) if (eligible(s) && !s.hasAttribute("data-bsel")) { s.setAttribute("data-bsel", ""); s.setAttribute("aria-haspopup", "listbox"); s.setAttribute("aria-expanded", "false"); }
  }

  function titleOf(sel) {
    const a = sel.getAttribute("aria-label"); if (a) return a;
    const lb = sel.getAttribute("aria-labelledby"); if (lb) { const t = lb.split(/\s+/).map(id => { const e = document.getElementById(id); return e ? e.textContent : ""; }).join(" ").trim(); if (t) return t; }
    const l = sel.labels && sel.labels[0];
    if (l) { const c = l.cloneNode(true); c.querySelectorAll("select, option, optgroup, button, svg").forEach(e => e.remove()); const t = c.textContent.replace(/\s+/g, " ").trim(); if (t) return t; }
    return sel.title || "Choose";
  }
  function model(sel) {
    const out = [];
    for (const ch of sel.children) {
      if (ch.tagName === "OPTGROUP") {
        const items = [...ch.children].filter(o => o.tagName === "OPTION").map(o => ({ o, i: [...sel.options].indexOf(o), dis: o.disabled || ch.disabled })).filter(x => !x.o.hidden);
        if (items.length) out.push({ label: ch.label, items });
      } else if (ch.tagName === "OPTION" && !ch.hidden) out.push({ items: [{ o: ch, i: [...sel.options].indexOf(ch), dis: ch.disabled }] });
    }
    return out;
  }
  function rowHtml(x, cur, id) {
    const on = x.i === cur;
    return '<div class="bsel-row' + (on ? " cur" : "") + (x.dis ? " dis" : "") + '" role="option" id="' + id + "-" + x.i + '" data-i="' + x.i + '" aria-selected="' + on + '"' + (x.dis ? ' aria-disabled="true"' : "") + ">" +
      '<span class="bsel-t">' + esc(x.o.label || x.o.textContent) + '</span><span class="bsel-ck">' + (on ? CHECK : "") + "</span></div>";
  }
  function phone() { try { return matchMedia("(max-width: 640px), (pointer: coarse) and (max-width: 959px)").matches; } catch (e) { return innerWidth < 641; } }
  function rows() { return st ? [...st.list.querySelectorAll(".bsel-row:not(.dis)")] : []; }
  function setActive(r, scroll) {
    if (!st) return;
    st.list.querySelectorAll(".bsel-row.act").forEach(x => x.classList.remove("act"));
    if (!r) { st.list.removeAttribute("aria-activedescendant"); return; }
    r.classList.add("act"); st.list.setAttribute("aria-activedescendant", r.id);
    if (scroll) r.scrollIntoView({ block: "nearest" });
  }

  function place() {
    if (!st || st.sheet) return;
    const r = st.sel.getBoundingClientRect(), box = st.box, vw = innerWidth, vh = innerHeight, m = 8;
    box.style.minWidth = Math.max(180, Math.round(r.width)) + "px";
    box.style.maxWidth = Math.min(420, vw - 2 * m) + "px";
    const below = vh - r.bottom - m, above = r.top - m, want = Math.min(st.list.scrollHeight + 12, 360);
    const up = below < Math.min(want, 220) && above > below;
    const room = Math.max(120, Math.min(360, (up ? above : below) - 6));
    box.style.maxHeight = room + "px";
    const w = box.offsetWidth;
    box.style.left = Math.round(Math.max(m, Math.min(r.left, vw - w - m))) + "px";
    if (up) { box.style.top = ""; box.style.bottom = Math.round(vh - r.top + 6) + "px"; box.classList.add("up"); }
    else { box.style.bottom = ""; box.style.top = Math.round(r.bottom + 6) + "px"; box.classList.remove("up"); }
  }

  function open(sel) {
    if (!eligible(sel) || sel.disabled) return;
    if (st) close(true);
    mark(sel);
    lastOpen = Date.now();
    const id = "bsel" + (++seq), sheet = phone(), title = titleOf(sel), groups = model(sel), cur = sel.selectedIndex;
    const wrap = document.createElement("div");
    wrap.className = "bsel-wrap " + (sheet ? "bsel-sheet-mode" : "bsel-pop-mode");
    wrap.innerHTML = '<div class="bsel-scrim"></div><div class="bsel-box" role="dialog" aria-modal="true" aria-labelledby="' + id + 't">' +
      '<div class="bsel-head"><div class="bsel-title" id="' + id + 't">' + esc(title) + "</div></div>" +
      '<div class="bsel-list" role="listbox" tabindex="0" aria-labelledby="' + id + 't">' +
      groups.map((g, gi) => g.label != null
        ? '<div class="bsel-group" role="group" aria-labelledby="' + id + "g" + gi + '"><div class="bsel-gh" id="' + id + "g" + gi + '" role="presentation">' + esc(g.label) + "</div>" + g.items.map(x => rowHtml(x, cur, id)).join("") + "</div>"
        : g.items.map(x => rowHtml(x, cur, id)).join("")).join("") +
      "</div></div>";
    document.body.appendChild(wrap);
    st = { sel, wrap, sheet, box: wrap.querySelector(".bsel-box"), list: wrap.querySelector(".bsel-list"), pushed: false, typed: "", typedAt: 0, prevFocus: document.activeElement };
    if (!title || title === "Choose") wrap.querySelector(".bsel-head").classList.add("bare");
    sel.setAttribute("aria-expanded", "true");
    wrap.querySelector(".bsel-scrim").addEventListener("click", () => close());
    wrap.querySelector(".bsel-scrim").addEventListener("touchmove", e => e.preventDefault(), { passive: false });
    st.list.addEventListener("click", e => { const r = e.target.closest(".bsel-row"); if (r && !r.classList.contains("dis")) pick(+r.dataset.i); });
    st.list.addEventListener("mousemove", e => { const r = e.target.closest(".bsel-row:not(.dis)"); if (r && !r.classList.contains("act")) setActive(r, false); });
    if (sheet) {
      let sy = null; const head = wrap.querySelector(".bsel-head");
      head.addEventListener("touchstart", e => { sy = e.touches[0].clientY; }, { passive: true });
      head.addEventListener("touchend", e => { if (sy != null && e.changedTouches[0].clientY - sy > 60) close(); sy = null; }, { passive: true });
    } else {
      place();
      st.onWin = e => { if (!st) return; if (e.type === "scroll" && st.wrap.contains(e.target)) return; if (e.type === "scroll") place(); else close(); };
      addEventListener("resize", st.onWin); addEventListener("scroll", st.onWin, true);
    }
    try { history.pushState(Object.assign({}, history.state, { bibleySel: id }), ""); st.pushed = true; } catch (e) {}
    const curRow = st.list.querySelector(".bsel-row.cur:not(.dis)") || rows()[0];
    setActive(curRow, false);
    requestAnimationFrame(() => {
      if (!st || st.wrap !== wrap) return;
      wrap.classList.add("open");
      if (curRow) { const lr = st.list.getBoundingClientRect(), rr = curRow.getBoundingClientRect(); if (rr.bottom > lr.bottom || rr.top < lr.top) st.list.scrollTop += rr.top - lr.top - (lr.height - rr.height) / 2; }
      try { st.list.focus({ preventScroll: true }); } catch (e) {}
    });
  }

  function close(fromPop, after) {
    if (!st) { if (after) after(); return; }
    const s = st; st = null;
    s.sel.setAttribute("aria-expanded", "false");
    if (s.onWin) { removeEventListener("resize", s.onWin); removeEventListener("scroll", s.onWin, true); }
    s.wrap.classList.remove("open"); s.wrap.classList.add("closing");
    setTimeout(() => s.wrap.remove(), 220);
    try { if (document.contains(s.sel)) s.sel.focus({ preventScroll: true }); else if (s.prevFocus && s.prevFocus.focus) s.prevFocus.focus({ preventScroll: true }); } catch (e) {}
    if (!fromPop && s.pushed) {
      let done = false;
      const fin = () => { if (done) return; done = true; if (after) after(); };
      swallowPop++; pending.push(fin);
      try { history.back(); } catch (e) { swallowPop--; pending.pop(); fin(); }
      setTimeout(fin, 400);
    } else if (after) after();
  }
  const pending = [];
  addEventListener("popstate", e => {
    if (swallowPop > 0) { swallowPop--; e.stopImmediatePropagation(); const f = pending.shift(); if (f) f(); return; }
    if (st && st.pushed) { st.pushed = false; e.stopImmediatePropagation(); close(true); }
  }, true);

  function pick(i) {
    if (!st) return;
    const sel = st.sel, o = sel.options[i];
    if (!o || o.disabled) return;
    const changed = sel.selectedIndex !== i;
    if (changed) sel.selectedIndex = i;
    close(false, () => {
      if (!changed) return;
      sel.dispatchEvent(new Event("input", { bubbles: true }));
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  function onKey(e) {
    if (!st) return;
    const k = e.key;
    if (k === "Escape") { e.preventDefault(); close(); return; }
    if (k === "Tab") { e.preventDefault(); close(); return; }
    const rs = rows(), act = st.list.querySelector(".bsel-row.act"), i = rs.indexOf(act);
    if (k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); e.stopPropagation(); if (!rs.length) return; setActive(rs[i < 0 ? 0 : Math.max(0, Math.min(rs.length - 1, i + (k === "ArrowDown" ? 1 : -1)))], true); return; }
    if (k === "Home" || k === "End") { e.preventDefault(); setActive(rs[k === "Home" ? 0 : rs.length - 1], true); return; }
    if (k === "PageDown" || k === "PageUp") { e.preventDefault(); setActive(rs[Math.max(0, Math.min(rs.length - 1, (i < 0 ? 0 : i) + (k === "PageDown" ? 8 : -8)))], true); return; }
    if (k === "Enter" || k === " ") { e.preventDefault(); e.stopPropagation(); if (act) pick(+act.dataset.i); return; }
    if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now(); st.typed = (now - st.typedAt > 700 ? "" : st.typed) + k.toLowerCase(); st.typedAt = now;
      const start = Math.max(0, i), order = rs.slice(start + (st.typed.length === 1 ? 1 : 0)).concat(rs.slice(0, start + (st.typed.length === 1 ? 1 : 0)));
      const hit = order.find(r => r.textContent.trim().toLowerCase().indexOf(st.typed) === 0);
      if (hit) setActive(hit, true);
    }
  }

  function guard(e) { const s = selFrom(e.target); return s && !s.disabled ? s : null; }
  document.addEventListener("touchstart", e => {
    const s = guard(e); touch = s && e.touches.length === 1 ? { s, x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { capture: true, passive: true });
  document.addEventListener("touchend", e => {
    const t = touch; touch = null;
    if (!t) return;
    const c = e.changedTouches[0];
    if (!c || Math.abs(c.clientX - t.x) > 10 || Math.abs(c.clientY - t.y) > 10 || guard(e) !== t.s) return;
    if (e.cancelable) e.preventDefault();
    open(t.s);
  }, { capture: true, passive: false });
  document.addEventListener("mousedown", e => {
    const s = guard(e); if (!s) return;
    e.preventDefault();
    if (e.button === 0 && Date.now() - lastOpen > 500) open(s);
  }, true);
  document.addEventListener("click", e => { const s = guard(e); if (s) e.preventDefault(); }, true);
  addEventListener("keydown", e => {
    if (st) { e.stopImmediatePropagation(); onKey(e); return; }
    const s = e.target instanceof HTMLSelectElement && eligible(e.target) && !e.target.disabled ? e.target : null; if (!s || st) return;
    const k = e.key;
    if (k === "Enter" || k === " " || k === "F4" || k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); e.stopPropagation(); open(s); }
  }, true);
  document.addEventListener("focusin", e => { if (st && !st.wrap.contains(e.target) && e.target !== st.sel) { e.stopPropagation(); try { st.list.focus({ preventScroll: true }); } catch (x) {} } }, true);

  function boot() {
    mark(document);
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) mark(n); }).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.BibleySelect = { open: s => open(typeof s === "string" ? document.querySelector(s) : s), close: () => close(), isOpen: () => !!st, current: () => st && st.sel };
})();
