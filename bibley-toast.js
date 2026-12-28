// 2026-12-28 Bibley Toast: the ONE in-app notification. Every older toast helper (pwa.js bibleyToast, BibleyFX.ui.toast, the
// reading-position toast, Fellowship's toast and success flashes, toastMsg, ...) routes here.
// A calm pill that slides up from the bottom, above any bottom bar (nav, Fellowship composer, call bar) and the safe area:
// a small icon (success / info / error) tinted in the accent, the message, an optional action button. One at a time (a new one
// replaces the current one), ~2.6 s (errors ~4.5 s), tap or swipe down to dismiss, fade only under prefers-reduced-motion.
//   BibleyToast.show("Role created")                      type guessed from the words
//   BibleyToast.show("Couldn't save", { type: "error" })  "success" | "info" | "error"
//   BibleyToast.show("Moved to KJV", { action: "Undo", onAction: fn, ms: 6500 })
(() => {
  "use strict";
  if (window.BibleyToast) return;
  const sv = d => '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const ICON = {
    success: sv('<circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.7 2.7L16.2 9.5"/>'),
    info: sv('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.2M12 7.8v.01"/>'),
    error: sv('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.4M12 16.3v.01"/>')
  };
  const ERR = /\b(couldn'?t|could not|can'?t|cannot|unable|failed|failure|error|went wrong|not (allowed|available|found|supported|signed|connected|saved)|denied|blocked by|offline|too (many|long|large|big)|invalid|expired|try again|isn'?t|wasn'?t|no (internet|connection|access|space))\b/i;
  const OK = /(\u2713|\b(saved|added|created|copied|sent|done|deleted|removed|joined|accepted|declined|cancelled|canceled|now friends|updated|ready|downloaded|shared|restored|imported|exported|renamed|moved|turned (on|off)|enabled|disabled|cleared|reset|revoked|unblocked|blocked|marked|pinned|unpinned|bookmarked|highlighted|welcome)\b)/i;
  function guess(m) { return ERR.test(m) ? "error" : OK.test(m) ? "success" : "info"; }
  const reduce = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  let el = null, txt = null, ic = null, act = null, hideT = 0, goneT = 0, cur = null;
  function build() {
    el = document.createElement("div"); el.className = "bt-toast"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); el.setAttribute("aria-atomic", "true");
    el.innerHTML = '<span class="bt-ic"></span><span class="bt-msg"></span><button type="button" class="bt-act" hidden></button>';
    ic = el.firstChild; txt = ic.nextSibling; act = txt.nextSibling;
    act.addEventListener("click", e => { e.stopPropagation(); const fn = cur && cur.onAction; hide(); if (fn) try { fn(); } catch (err) {} });
    el.addEventListener("click", () => hide());
    // swipe down to dismiss
    let y0 = null, dy = 0;
    el.addEventListener("pointerdown", e => { if (e.target === act) return; y0 = e.clientY; dy = 0; try { el.setPointerCapture(e.pointerId); } catch (err) {} });
    el.addEventListener("pointermove", e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); if (dy > 2) { el.classList.add("bt-drag"); el.style.setProperty("--bt-dy", dy + "px"); } });
    const end = () => { if (y0 == null) return; y0 = null; el.classList.remove("bt-drag"); el.style.removeProperty("--bt-dy"); if (dy > 28) hide(); dy = 0; };
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    (document.body || document.documentElement).appendChild(el);
  }
  // Keep clear of whatever sits on the bottom edge: fixed / sticky / absolute bars under the bottom centre, and the Fellowship composer
  function floorGap() {
    const H = window.innerHeight, W = window.innerWidth; let top = H;
    const seen = new Set();
    const consider = n => {
      if (!n || seen.has(n) || n === el || (el && el.contains(n))) return; seen.add(n);
      const r = n.getBoundingClientRect(); if (r.height <= 0 || r.width <= 0 || r.height > H * 0.45 || r.bottom < H - 140 || r.top < H * 0.45) return;
      top = Math.min(top, r.top);
    };
    for (const y of [H - 4, H - 30, H - 64]) {
      let list = []; try { list = document.elementsFromPoint(W / 2, y); } catch (e) {}
      for (const n0 of list.slice(0, 12)) {
        let bar = null;
        for (let n = n0; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
          const p = getComputedStyle(n).position;
          if (p === "fixed" || p === "sticky") { consider(n); bar = null; break; }
          // a bar laid out on the bottom edge (the reader's dock, a player): short, wide, touching the bottom
          const r = n.getBoundingClientRect(); if (r.bottom >= H - 2 && r.height <= H * 0.3 && r.width >= W * 0.6) bar = n;
        }
        if (bar) consider(bar);
      }
    }
    document.querySelectorAll(".bf-composer, .bf-callbar, .bf-pillbar, .fx-selbar, .fx-dock, .bd-bar, [data-toast-floor]").forEach(n => { if (n.offsetParent || getComputedStyle(n).position === "fixed") consider(n); });
    return top < H ? Math.round(H - top + 10) : 0;
  }
  function show(msg, opts) {
    if (msg == null) return; msg = String(msg).replace(/\s*\u2713\s*$/, "").trim(); if (!msg) { hide(); return; }
    if (typeof opts === "number") opts = { ms: opts };
    opts = opts || {};
    if (!document.body) { document.addEventListener("DOMContentLoaded", () => show(msg, opts), { once: true }); return; }
    if (!el) build();
    const type = ICON[opts.type] ? opts.type : guess(msg);
    cur = opts;
    clearTimeout(hideT); clearTimeout(goneT);
    const wasOn = el.classList.contains("bt-on");
    el.classList.remove("bt-success", "bt-info", "bt-error"); el.classList.add("bt-" + type);
    el.setAttribute("role", type === "error" ? "alert" : "status");
    ic.innerHTML = ICON[type]; txt.textContent = msg;
    if (opts.action) { act.hidden = false; act.textContent = opts.action; } else { act.hidden = true; act.textContent = ""; }
    el.style.setProperty("--bt-floor", floorGap() + "px");
    if (wasOn && !reduce()) { el.classList.remove("bt-bump"); void el.offsetWidth; el.classList.add("bt-bump"); }
    el.hidden = false; void el.offsetWidth; el.classList.add("bt-on");
    const ms = opts.ms > 0 ? Math.max(opts.ms, 1500) : type === "error" ? 4500 : opts.action ? 6000 : 2600;
    if (opts.ms !== Infinity) hideT = setTimeout(hide, ms);
  }
  function hide() {
    if (!el) return; clearTimeout(hideT); cur = null;
    el.classList.remove("bt-on", "bt-bump");
    goneT = setTimeout(() => { if (!el.classList.contains("bt-on")) el.hidden = true; }, 320);
  }
  window.BibleyToast = { show, hide, success: (m, o) => show(m, Object.assign({}, o, { type: "success" })), info: (m, o) => show(m, Object.assign({}, o, { type: "info" })), error: (m, o) => show(m, Object.assign({}, o, { type: "error" })), _guess: guess };
  // the old global every module already falls back to
  window.bibleyToast = (m, ms) => show(m, typeof ms === "number" ? { ms } : ms);
})();
