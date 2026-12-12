/* bibley-tour.js - Bibley 10.2 (2026-12-06): the quick tour (window.BibleyTour).
   Offered to new users on the welcome screen ("Take a quick tour"), and any time from Settings > Welcome screen.
   Six short steps, each lighting up the real control on screen: Read (Books), Study Assistant, Today, Writings,
   Friends (in More), Settings. A tab the bottom bar has moved under "More tabs" (bibley-dockfit.js) lights up More tabs
   instead and says so. Next / Back / Done, Skip tour, Esc, and the phone's Back button all work; nothing is tapped for you.
   Styled like Bibley's sheets (bibley-welcome.css, .btr-*). Stored: nothing.
   Public: window.BibleyTour = { start({onEnd}), stop(), isOpen(), STEPS } */
(() => {
  "use strict";
  if (window.BibleyTour) return;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const vis = el => { if (!el || el.hidden) return false; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight && getComputedStyle(el).visibility !== "hidden"; };
  const dockTab = a => { const d = document.querySelector('.pane[data-pane="a"] .pager .fx-dock') || document.querySelector(".fx-dock"); return d && d.querySelector('button[data-a="' + a + '"]'); };
  const moreTabs = () => document.querySelector(".fx-dock .dkf-more");
  // [title, text, find the control (returns {el, under})]
  const STEPS = [
    ["Read", "Tap Books to open any book and chapter. Swipe or use the arrows to turn the page, and tap a verse to highlight it, take a note or compare translations.", () => ({ el: document.getElementById("openNavBtn") })],
    ["Study Assistant", "Ask Bibley anything about what you\u2019re reading. The button at the top of the Study Assistant picks your AI: Offline on this phone, Bibley Cloud or Bibley API.", () => ({ el: document.getElementById("openAiBtn") })],
    ["Today", "Your verse of the day, your reading plan and streak, memory verses and journal, all in one place.", () => tabStep("today")],
    ["Writings", "Write reflections and studies, keep them private or share them, and read what others wrote. Friends can comment.", () => tabStep("writings")],
    ["Friends", "Friends & groups live in More: add friends, cheer each other on and read a plan together.", () => ({ el: document.getElementById("bnMoreBtn") })],
    ["Settings", "Make Bibley yours in The Potter\u2019s Wheel (themes, fonts, the bottom bar, this welcome screen), plus the AI engine and your account and Cloud Sync.", () => tabStep("aa")]
  ];
  function tabStep(a) { const t = dockTab(a); if (vis(t)) return { el: t }; const m = moreTabs(); if (vis(m)) return { el: m, under: true }; return { el: null }; }
  let root = null, i = 0, onEnd = null, raf = 0;
  const isOpen = () => !!(root && root.isConnected);
  function stop(fromPop) {
    if (!root) return; const r = root; root = null;
    document.removeEventListener("keydown", onKey, true); window.removeEventListener("resize", place); window.removeEventListener("popstate", onPop);
    r.style.transition = "opacity .25s"; r.style.opacity = "0"; setTimeout(() => r.remove(), 260);
    if (!fromPop) { try { if (history.state && history.state.btr) history.back(); } catch {} }
    const cb = onEnd; onEnd = null; if (cb) setTimeout(() => { try { cb(); } catch {} }, 280);
  }
  function onPop() { stop(true); }
  function onKey(e) {
    if (!root) return;
    if (e.key === "Escape") { e.preventDefault(); stop(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); go(i + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(i - 1); }
  }
  function place() {
    if (!root) return; cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (!root) return;
      const s = STEPS[i], f = s[2](), hole = root.querySelector(".btr-hole"), card = root.querySelector(".btr-card");
      const el = f.el && vis(f.el) ? f.el : null;
      if (el) { const r = el.getBoundingClientRect(), pad = 6; hole.classList.remove("none");
        Object.assign(hole.style, { left: (r.left - pad) + "px", top: (r.top - pad) + "px", width: (r.width + pad * 2) + "px", height: (r.height + pad * 2) + "px" });
        const ch = card.offsetHeight || 220, below = r.bottom + 16, above = r.top - 16 - ch;
        card.style.top = (below + ch < innerHeight - 8 ? below : Math.max(8, above)) + "px"; }
      else { hole.classList.add("none"); card.style.top = Math.max(16, (innerHeight - (card.offsetHeight || 220)) / 2) + "px"; }
      root.dataset.target = el ? (el.id || el.dataset.a || el.className) : "";
    });
  }
  function draw() {
    const s = STEPS[i], f = s[2](), last = i === STEPS.length - 1;
    const card = root.querySelector(".btr-card");
    card.innerHTML = '<div class="btr-step">Step ' + (i + 1) + " of " + STEPS.length + "</div><h2 id=\"btrT\">" + esc(s[0]) + "</h2><p>" + esc(s[1]) + (f.under ? " (It\u2019s under More tabs at the bottom.)" : "") + "</p>" +
      '<div class="btr-dots" aria-hidden="true">' + STEPS.map((_, j) => '<i class="' + (j === i ? "on" : "") + '"></i>').join("") + "</div>" +
      '<div class="btr-row"><button type="button" class="btr-skip" data-a="skip">Skip tour</button>' + (i ? '<button type="button" class="fx-btn" data-a="back">Back</button>' : "") +
      '<button type="button" class="fx-btn primary" data-a="next">' + (last ? "Done" : "Next") + "</button></div>";
    place();
    try { card.querySelector('[data-a="next"]').focus({ preventScroll: true }); } catch {}
  }
  function go(n) { if (!root) return; if (n < 0) return; if (n >= STEPS.length) { stop(); try { const T = window.BibleyFX && window.BibleyFX.ui && window.BibleyFX.ui.toast; if (T) T("You\u2019re all set. The Potter\u2019s Wheel > Welcome screen has the tour again any time."); } catch {} return; } i = n; draw(); }
  function start(opts) {
    opts = opts || {}; if (isOpen()) return;
    i = 0; onEnd = opts.onEnd || null;
    root = document.createElement("div"); root.className = "btr"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-labelledby", "btrT");
    root.innerHTML = '<div class="btr-hole none"></div><div class="btr-card"></div>';
    document.body.appendChild(root);
    root.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (!b) return; e.stopPropagation(); const a = b.dataset.a; if (a === "skip") stop(); else if (a === "back") go(i - 1); else go(i + 1); });
    document.addEventListener("keydown", onKey, true); window.addEventListener("resize", place);
    try { history.pushState({ btr: 1 }, ""); } catch {} window.addEventListener("popstate", onPop);
    draw();
  }
  window.BibleyTour = { start, stop: () => stop(), isOpen, STEPS: STEPS.map(s => s[0]), step: () => i };
})();
