/* bibley-legend.js - Bibley 10.0 (2026-12-05): highlight colour legend (window.BibleyLegend).
   Each of the five highlight colours has a name you choose ("Promise", "Prayer"...). The names show under the colour
   dots in the verse bar, in My Bible > Highlights (tap a colour to show only that colour) and on the Highlight colours
   sheet (More > Highlight colours), where you rename them and see how many verses each colour holds.
   Stored: "bibley_hl_labels_v1" {yellow: {name, updated}, ...} (synced; newest name wins per colour). Highlights
   themselves are untouched (bible_highlights_v2). ASCII only in this file. */
(() => {
  "use strict";
  const T = window.BibleyTen, FX = window.BibleyFX, C = window.BibleyCore;
  if (!T || !FX || !C) return;
  const K = "bibley_hl_labels_v1", COLORS = ["yellow", "green", "blue", "pink", "purple"];
  const DEF = { yellow: "Favorite", green: "Promise", blue: "Teaching", pink: "Prayer", purple: "Prophecy" };
  const HEX = { yellow: "#e9cf7a", green: "#9fcfae", blue: "#9dbde6", pink: "#e3a9c3", purple: "#b9addf" };
  const esc = T.esc;
  const raw = () => { const v = T.load(K, {}); return v && typeof v === "object" ? v : {}; };
  const label = c => { const r = raw()[c]; return (r && typeof r.name === "string" && r.name.trim()) || DEF[c] || c; };
  const labels = () => { const o = {}; COLORS.forEach(c => o[c] = label(c)); return o; };
  function setLabel(c, name) { const all = raw(); all[c] = { name: String(name || "").trim().slice(0, 24), updated: Date.now() }; T.save(K, all); refresh(); }
  function counts() { const o = {}; COLORS.forEach(c => o[c] = 0); const hl = C.getHighlights() || {}; Object.keys(hl).forEach(k => { const c = hl[k] && hl[k].color; if (o[c] != null) o[c]++; }); return o; }

  // the verse bar: names under the dots, and the dots' titles
  function decorateSelbar() {
    const bar = document.querySelector(".fx-selbar"); if (!bar) return;
    const sw = bar.querySelector(".fx-selbar-sw"); if (!sw) return;
    const L = labels();
    sw.querySelectorAll(".fx-sw[data-c]").forEach(b => { const c = b.dataset.c; if (!c) return; b.title = L[c]; b.setAttribute("aria-label", L[c] + " (" + c + ") highlight"); });
    let row = bar.querySelector(".bt-sw-lab");
    if (!row) { row = document.createElement("button"); row.type = "button"; row.className = "bt-sw-lab"; row.setAttribute("aria-label", "Highlight colours: rename them"); row.style.cssText = "border:0;background:none;width:100%;cursor:pointer;font-family:inherit;padding:0"; sw.after(row); row.onclick = () => openSheet(); }
    row.innerHTML = COLORS.map(c => "<span>" + esc(L[c]) + "</span>").join("") + "<span></span>";
  }
  const mo = new MutationObserver(() => { if (document.querySelector(".fx-selbar") && !document.querySelector(".fx-selbar .bt-sw-lab")) decorateSelbar(); });
  mo.observe(document.body, { childList: true });
  setTimeout(decorateSelbar, 1500);

  // the legend row in My Bible > Highlights (bibley-features.js draws it through html() / wire())
  function legendHtml(active) {
    const n = counts(), L = labels();
    return '<div class="bt-legend" role="group" aria-label="Filter by colour">' + COLORS.map(c => '<button type="button" data-lc="' + c + '" class="' + (active === c ? "on" : "") + '" aria-pressed="' + (active === c) + '"><span class="bt-dot" style="background:' + HEX[c] + '"></span>' + esc(L[c]) + " <small>" + n[c] + "</small></button>").join("") +
      '<button type="button" data-lc="edit" aria-label="Rename colours">' + T.IC.edit.replace('width="20" height="20"', 'width="14" height="14"') + "Rename</button></div>";
  }

  function openSheet() {
    FX.ui.openSheet("hllegend", "Highlight colours", body => {
      const n = counts(), L = labels();
      body.innerHTML = '<p class="bt-muted" style="margin:0 2px 10px">Give each colour a meaning. The names show when you highlight a verse and in My Bible.</p><div class="fx-card">' +
        COLORS.map(c => '<div class="bt-lg-row"><span class="bt-swatch bt-c-' + c + '"></span><input type="text" maxlength="24" data-c="' + c + '" value="' + esc(L[c]) + '" aria-label="Name for ' + c + '" placeholder="' + esc(DEF[c]) + '"><button type="button" class="fx-btn small" data-show="' + c + '">' + n[c] + " verse" + (n[c] === 1 ? "" : "s") + "</button></div>").join("") + "</div>" +
        '<div class="bt-row"><button type="button" class="fx-btn small" data-a="reset">Use the suggested names</button></div>';
      body.querySelectorAll("input[data-c]").forEach(i => { i.onchange = () => setLabel(i.dataset.c, i.value); i.onkeydown = e => { if (e.key === "Enter") i.blur(); }; });
      body.querySelectorAll("[data-show]").forEach(b => b.onclick = () => { body.querySelectorAll("input[data-c]").forEach(i => setLabel(i.dataset.c, i.value)); showColor(b.dataset.show); });
      body.querySelector('[data-a="reset"]').onclick = () => { T.save(K, Object.fromEntries(COLORS.map(c => [c, { name: DEF[c], updated: Date.now() }]))); refresh(); openSheet(); };
    });
  }
  function showColor(c) { FX.ui.closeSheet(); setTimeout(() => { try { window.__bibleyMbColor = c; FX.open.myBible({ filter: "hl", color: c }); } catch (e) {} }, 380); }
  function refresh() { decorateSelbar(); try { window.dispatchEvent(new CustomEvent("bibley:hl-labels")); } catch (e) {} }
  window.addEventListener("bibley-sync-pulled", e => { if (e.detail && e.detail.keys && e.detail.keys.includes(K)) refresh(); });

  T.addMenu({ k: "hllegend", ic: '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5l4-1 10.5-10.5a2.1 2.1 0 0 0-3-3L5 15.5z"/><path d="M13.5 6.5l3 3M4 21h16"/></svg>', label: "Highlight colours", go: openSheet });

  window.BibleyLegend = { COLORS, HEX, label, labels, setLabel, counts, legendHtml, open: openSheet, showColor, key: K };
})();
