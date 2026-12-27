(function () {
  "use strict";
  if (window.BibleyVPicker) return;
  const SELS = [["versionSelect", "versionBtn", "Translation"], ["versionSelectB", "versionBtnB", "Second translation"]];
  const VDESC = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CHECK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const CARET = '<svg viewBox="0 0 24 24" width="10" height="10" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  const TRASH = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/></svg>';
  const DOWN = '<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>';
  const SEARCH = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';

  function groupName(label) {
    let g = String(label || "");
    const off = /^Offline JSON\s*\u00b7\s*(.+)$/i.exec(g); if (off) g = off[1];
    g = g.replace(/\s*\(live\)\s*$/i, "").replace(/\s*\u00b7.*$/, "");
    return g.charAt(0).toUpperCase() + g.slice(1);
  }
  // "Kiswahili \u00b7 Swahili" -> English name shown beside the native one (language groups only)
  function groupEnglish(label) {
    const g = String(label || "");
    if (/^Offline JSON/i.test(g)) return "";
    const m = /\u00b7\s*(.+)$/.exec(g); if (!m) return "";
    const en = m[1].trim(), nat = groupName(g);
    return en.toLowerCase() === nat.toLowerCase() ? "" : en;
  }
  const C0 = () => window.BibleyCore || {};
  const isRemote = id => { try { return !!(C0().isRemoteBible && C0().isRemoteBible(id)); } catch (e) { return false; } };
  const mb = n => n ? (n / 1048576 >= 9.95 ? Math.round(n / 1048576) : (n / 1048576).toFixed(1)) + " MB" : "";
  function tagHtml(it) {
    const C = C0(), dl = C.downloading ? C.downloading(it.id) : null;
    if (dl) return '<span class="vp-tag vp-dling" title="Downloading">' + (dl.total ? Math.min(99, Math.round(100 * dl.loaded / dl.total)) + "%" : "\u2026") + "</span>";
    if (it.offline) return '<span class="vp-tag vp-saved" title="Saved on this device \u00b7 works offline">Downloaded</span>' +
      (isRemote(it.id) ? '<button type="button" class="vp-rm" data-rm="' + esc(it.id) + '" aria-label="Remove ' + esc(it.code) + ' download" title="Remove download">' + TRASH + "</button>" : "");
    if (isRemote(it.id)) { const sz = C.offline && C.offline.size ? mb(C.offline.size(it.id)) : ""; return '<span class="vp-tag vp-dl" title="Available to download' + (sz ? " (" + sz + ")" : "") + '">' + DOWN + (sz ? " " + sz : "") + "</span>"; }
    return "";
  }
  function splitLabel(t) {
    const i = t.indexOf(" \u2014 ");
    const code = i > 0 ? t.slice(0, i) : t, name = i > 0 ? t.slice(i + 3) : "";
    return { code, name: name.replace(/\s*\((?:modern|classic|literal|easy)\)\s*$/i, "") };
  }
  function model(sel) {
    const C = window.BibleyCore || {}, saved = id => { try { return !!(C.jsonBibles && C.jsonBibles[id] && C.isJsonBibleSaved && C.isJsonBibleSaved(id)); } catch (e) { return false; } };
    return [...sel.querySelectorAll("optgroup")].map(og => ({
      name: groupName(og.label), en: groupEnglish(og.label), label: og.label,
      items: [...og.querySelectorAll("option")].map(o => Object.assign({ id: o.value, label: o.textContent, offline: saved(o.value) }, splitLabel(o.textContent)))
    })).filter(g => g.items.length);
  }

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
    try { Object.defineProperty(sel, "value", { configurable: true, get() { return VDESC.get.call(this); }, set(v) { VDESC.set.call(this, v); refresh(this); } }); } catch (e) {}
    sel.addEventListener("change", () => refresh(sel));
    new MutationObserver(() => refresh(sel)).observe(sel, { childList: true, subtree: true });
    b.addEventListener("click", () => open(sel, b));
    refresh(sel);
  }

  let st = null;
  let swallowPop = 0;
  window.addEventListener("popstate", e => {
    if (swallowPop > 0) { swallowPop--; e.stopImmediatePropagation(); return; }
    if (st && st.pushed) { st.pushed = false; e.stopImmediatePropagation(); close(true); }
  }, true);

  function rowsHtml(groups, cur) {
    return groups.map((g, gi) =>
      '<div class="vp-group" role="group" aria-labelledby="vpg' + gi + '"><div class="vp-gh" id="vpg' + gi + '"><span class="vp-gh-n' + (/[^\u0000-\u024f\u1e00-\u1eff]/.test(g.name) ? " vp-gh-ns" : "") + '">' + esc(g.name) + "</span>" + (g.en ? '<span class="vp-gh-e">' + esc(g.en) + "</span>" : "") + "</div>" +
      g.items.map(it =>
        '<div class="vp-row' + (it.id === cur ? " cur" : "") + '" role="option" tabindex="-1" id="vpo-' + esc(it.id) + '" data-id="' + esc(it.id) + '" aria-selected="' + (it.id === cur) + '"' +
        ' data-q="' + esc((it.code + " " + it.name + " " + it.id + (g.en ? " " + g.name + " " + g.en : "")).toLowerCase()) + '"' + (it.offline ? ' data-saved="1"' : "") + (isRemote(it.id) ? ' data-remote="1"' : "") + '>' +
        '<span class="vp-c">' + esc(it.code) + '</span><span class="vp-n">' + esc(it.name) + "</span>" +
        '<span class="vp-tg">' + tagHtml(it) + "</span>" +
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
    const show = st.show || "all";
    st.list.querySelectorAll(".vp-group").forEach(g => {
      let any = false;
      g.querySelectorAll(".vp-row").forEach(r => {
        let hit = !q || r.dataset.q.indexOf(q) >= 0 || r.dataset.q.split(" ").some(w => w.indexOf(q) === 0);
        if (hit && show === "saved") hit = r.dataset.saved === "1";
        if (hit && show === "get") hit = r.dataset.remote === "1" && r.dataset.saved !== "1";
        r.hidden = !hit; if (hit) { any = true; n++; } });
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
        '<label class="vp-search">' + SEARCH + '<input type="search" class="vp-in" placeholder="Search translations or languages" autocomplete="off" spellcheck="false" ' +
          'role="combobox" aria-expanded="true" aria-controls="vpList" aria-autocomplete="list" aria-label="Search translations or languages"></label>' +
        '<div class="vp-chips" role="radiogroup" aria-label="Show">' + [["all", "All"], ["saved", "Downloaded"], ["get", "Available to download"]].map((c, i) =>
          '<button type="button" class="vp-chip' + (i ? "" : " on") + '" role="radio" aria-checked="' + (!i) + '" data-show="' + c[0] + '">' + c[1] + "</button>").join("") + "</div>" +
        '<div class="vp-list" id="vpList" role="listbox" aria-label="Translations" tabindex="-1">' + rowsHtml(model(sel), sel.value) + "</div>" +
      "</div>";
    document.body.appendChild(wrap);
    st = { sel, btn, wrap, list: wrap.querySelector(".vp-list"), input: wrap.querySelector(".vp-in"), prevFocus: document.activeElement, pushed: false };
    btn.setAttribute("aria-expanded", "true");
    wrap.querySelector(".vp-scrim").addEventListener("click", () => close());
    wrap.querySelector(".vp-x").addEventListener("click", () => close());
    st.list.addEventListener("click", e => {
      const rm = e.target.closest(".vp-rm");
      if (rm) { e.preventDefault(); e.stopPropagation(); removeDl(rm.dataset.rm); return; }
      const r = e.target.closest(".vp-row"); if (r) pick(r.dataset.id);
    });
    wrap.querySelectorAll(".vp-chip").forEach(c => c.addEventListener("click", () => {
      if (!st) return; st.show = c.dataset.show;
      wrap.querySelectorAll(".vp-chip").forEach(x => { const on = x === c; x.classList.toggle("on", on); x.setAttribute("aria-checked", String(on)); });
      filter(st.input.value);
    }));
    st.list.addEventListener("mousemove", e => { const r = e.target.closest(".vp-row"); if (r && !r.classList.contains("act")) setActive(r, false); });
    st.input.addEventListener("input", () => filter(st.input.value));
    wrap.addEventListener("keydown", onKey);
    let sy = null; const head = wrap.querySelector(".vp-head");
    head.addEventListener("touchstart", e => { sy = e.touches[0].clientY; }, { passive: true });
    head.addEventListener("touchend", e => { if (sy != null && e.changedTouches[0].clientY - sy > 60) close(); sy = null; }, { passive: true });
    try { history.pushState({ bibleyVp: 1 }, ""); st.pushed = true; } catch (e) {}
    document.documentElement.classList.add("vp-open");
    filter("");
    requestAnimationFrame(() => {
      if (!st) return; wrap.classList.add("open");
      const cur = st.list.querySelector(".vp-row.cur"); if (cur) cur.scrollIntoView({ block: "center" });
      const fine = window.matchMedia && matchMedia("(pointer: fine)").matches;
      (fine ? st.input : st.list).focus({ preventScroll: true });
    });
  }
  async function removeDl(id) {
    const C = C0(); if (!C.offline || !C.offline.remove) return;
    const name = (C.versionName ? C.versionName(id) : id), what = rowLang(id);
    const ask = window.bConfirm || (window.BibleyDialog && window.BibleyDialog.confirm);
    const msg = "Remove the " + (what || name) + " Bible from this device? It downloads again the next time you pick it.";
    let ok = true;
    try { ok = ask ? await ask(msg, { title: "Remove download?", okLabel: "Remove" }) : window.confirm(msg); } catch (e) { ok = false; }
    if (!ok) return;
    try { await C.offline.remove(id); } catch (e) {}
    repaintRow(id);
    toastMsg((what || name) + " Bible removed from this device");
  }
  function rowLang(id) {
    const L = (C0().langBibles || []).find(o => o.id === id);
    return L ? L.english : "";
  }
  function toastMsg(t, ms) { const f = (window.BibleyFX && BibleyFX.ui && BibleyFX.ui.toast) || window.bibleyToast; if (f) try { f(t, ms || 3500); } catch (e) {} }
  function repaintRow(id) {
    if (!st) return;
    const r = st.list.querySelector('.vp-row[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); if (!r) return;
    const C = C0(), saved = !!(C.isJsonBibleSaved && C.isJsonBibleSaved(id));
    if (saved) r.dataset.saved = "1"; else delete r.dataset.saved;
    const code = r.querySelector(".vp-c") ? r.querySelector(".vp-c").textContent : id;
    r.querySelector(".vp-tg").innerHTML = tagHtml({ id, code, offline: saved });
  }
  // Download progress: a bar at the bottom of the screen, and the row's tag while the picker is open
  let bar = null, barT = 0;
  function showBar(d) {
    const C = C0(); if (!C.isRemoteBible || !C.isRemoteBible(d.id)) return;
    const what = rowLang(d.id) || (C.versionName ? C.versionName(d.id) : d.id);
    if (!bar) { bar = document.createElement("div"); bar.className = "vp-dlbar"; bar.setAttribute("role", "status"); bar.setAttribute("aria-live", "polite"); bar.innerHTML = '<span class="vp-dlbar-t"></span><span class="vp-dlbar-p"><i></i></span>'; document.body.appendChild(bar); }
    clearTimeout(barT);
    const pct = d.total ? Math.min(100, Math.round(100 * d.loaded / d.total)) : 0;
    bar.classList.toggle("err", !!d.error);
    bar.querySelector(".vp-dlbar-t").textContent = d.error ? "Couldn't download the " + what + " Bible (" + d.error + "). Reading it online for now." :
      d.done ? what + " Bible downloaded \u00b7 works offline" : "Downloading the " + what + " Bible\u2026 " + pct + "%" + (d.total ? " of " + mb(d.total) : "");
    bar.querySelector(".vp-dlbar-p i").style.width = (d.done && !d.error ? 100 : pct) + "%";
    bar.classList.add("on");
    if (d.done) barT = setTimeout(() => { if (bar) bar.classList.remove("on"); }, d.error ? 6000 : 2600);
  }
  window.addEventListener("bibley-bible-progress", e => {
    const d = e.detail || {}; if (!d.id) return;
    showBar(d);
    if (d.done) setTimeout(() => repaintRow(d.id), 400); else repaintRow(d.id);
  });
  window.addEventListener("bibley-bible-removed", e => { const d = e.detail || {}; if (d.id) repaintRow(d.id); });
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
    if (e.key === "Tab") {
      const f = [st.input, st.wrap.querySelector(".vp-x"), st.list];
      const k = f.indexOf(document.activeElement);
      e.preventDefault(); f[(k + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
      return;
    }
    if (e.target !== st.input && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { st.input.focus(); }
  }
  document.addEventListener("focusin", e => { if (st && !st.wrap.contains(e.target)) { e.stopPropagation(); st.input.focus({ preventScroll: true }); } }, true);

  function init() { SELS.forEach(s => attach(s[0], s[1], s[2])); }
  init();
  window.BibleyVPicker = { open: id => { const s = document.getElementById(id || "versionSelect"); if (s && triggers[s.id]) open(s, triggers[s.id]); }, close: () => close(), isOpen: () => !!st, refresh: () => SELS.forEach(s => { const e = document.getElementById(s[0]); if (e) refresh(e); }) };
})();
