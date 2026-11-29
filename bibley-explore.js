/* bibley-explore.js - Bibley 8.1 (2026-11-29): the switches and entry points for Maps & timelines, Verse images and
   Friends & groups, so the feature files stay separate from the reader.
   Stored: localStorage "bibley_explore_v1" {maps, images, friends, share} - maps/images/friends default ON, share (Share my
   reading with friends) default OFF; syncs with the account like every bibley_ setting. Every change fires the window event
   "bibley:explore-prefs".
   - More menu (bibley-nav.js builds it each time it opens): adds Bible maps, Timelines, Places in this chapter (only when the
     chapter names mapped places) and Friends & groups, just above Settings.
   - Verse selection bar: adds "Friends" (share the verse to your friends' feed or send it to a friend) when Friends is on;
     Verse images off hides the bar's Image button and the verse-of-the-day Make image button.
   - Share my reading: while it's on and you're signed in, a chapter you stay on for 30 seconds is posted as "read <chapter>"
     to your friends (bibley-friends.js; the server keeps one per chapter per 12 hours).
   API: window.BibleyExplore = { prefs(), setPrefs(patch), on(fn) } */
(function () {
  "use strict";
  if (window.BibleyExplore) return;
  var K = "bibley_explore_v1", DEF = { maps: true, images: true, friends: true, share: false };
  function prefs() { var p = {}; try { p = JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch (e) {} var o = {}; Object.keys(DEF).forEach(function (k) { o[k] = typeof p[k] === "boolean" ? p[k] : DEF[k]; }); return o; }
  function setPrefs(patch) {
    var before = prefs(), p = Object.assign(before, patch || {});
    try { localStorage.setItem(K, JSON.stringify(p)); } catch (e) {}
    apply(); fire();
    if (patch && typeof patch.share === "boolean" && window.BibleyFriends) window.BibleyFriends.pushShare(patch.share);
    return p;
  }
  function fire() { try { window.dispatchEvent(new CustomEvent("bibley:explore-prefs", { detail: prefs() })); } catch (e) {} }
  function on(fn) { var h = function (e) { fn(e.detail || prefs()); }; window.addEventListener("bibley:explore-prefs", h); return function () { window.removeEventListener("bibley:explore-prefs", h); }; }
  function apply() { var p = prefs(); document.documentElement.classList.toggle("bx-noimg", !p.images); }
  window.addEventListener("storage", function (e) { if (e.key === K) { apply(); fire(); } });
  var css = document.createElement("style");
  css.textContent = "html.bx-noimg .fx-selbar [data-a=img], html.bx-noimg .st-ib[data-a=share] { display:none !important; }" +
    ".fx-selbar-acts .fx-act[data-a=bxfr] .e { color:var(--gold, #c9a867); }";
  document.head.appendChild(css);
  apply();

  var sv = function (d) { return '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>"; };
  var FR_IC = sv('<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6"/><circle cx="16.5" cy="8" r="2.6"/><path d="M16 13c2.4 0 4 1.3 4.5 3.8"/>');
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  function cur() { try { return window.BibleyCore.panes.a; } catch (e) { return null; } }

  /* ---------- More menu ---------- */
  function addMenu(menu) {
    var p = prefs(), set = menu.querySelector('[data-k="set"]');
    var mk = function (k, ic, t) { var b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "menuitem"); b.dataset.k = k; b.innerHTML = ic + "<span>" + esc(t) + "</span>"; menu.insertBefore(b, set || null); return b; };
    var close = function () { try { if (window.BibleyNav) window.BibleyNav.closeMenu(); else menu.remove(); } catch (e) {} };
    if (p.maps && window.BibleyMaps) {
      var a = cur();
      var chap = mk("bxplaces", window.BibleyMaps.pinIcon, "Places in this chapter"); chap.hidden = true;
      if (a) window.BibleyMaps.placesIn(a.bookIdx, a.chapter).then(function (list) { if (list.length && chap.isConnected) { chap.hidden = false; chap.querySelector("span").textContent = "Places in this chapter (" + list.length + ")"; } }).catch(function () {});
      chap.onclick = function () { close(); var c2 = cur(); window.BibleyMaps.openChapter(c2 ? c2.bookIdx : 0, c2 ? c2.chapter : 1); };
      mk("bxmaps", window.BibleyMaps.icon, "Bible maps").onclick = function () { close(); window.BibleyMaps.open(); };
      mk("bxtime", window.BibleyMaps.timeIcon, "Timelines").onclick = function () { close(); window.BibleyMaps.openTimeline(); };
    }
    if (p.friends && window.BibleyFriends) {
      var n = window.BibleyFriends.badge();
      var fb = mk("bxfriends", FR_IC, "Friends & groups" + (n ? " (" + n + ")" : ""));
      fb.onclick = function () { close(); window.BibleyFriends.open(); };
    }
  }
  /* ---------- verse selection bar: Friends ---------- */
  function addSelbar(bar) {
    var acts = bar.querySelector(".fx-selbar-acts"); if (!acts || acts.querySelector('[data-a="bxfr"]')) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "fx-act"; b.dataset.a = "bxfr"; b.title = "Share with friends";
    b.innerHTML = '<span class="e">' + FR_IC + "</span><i>Friends</i>";
    acts.appendChild(b);
    b.onclick = function () { var t = selection(); if (t && window.BibleyFriends) window.BibleyFriends.shareVerse(t); };
    syncSelbar();
  }
  function syncSelbar() { var b = document.querySelector('.fx-selbar [data-a="bxfr"]'); if (b) b.hidden = !(prefs().friends && window.BibleyFriends); }
  // read the current selection from the page (the selection bar's reference + the selected verse spans)
  function selection() {
    var bar = document.querySelector(".fx-selbar"); if (!bar) return null;
    var head = (bar.querySelector(".t span") || {}).textContent || "", ref = head.split(" \u00b7 ")[0].trim();
    var spans = Array.prototype.slice.call(document.querySelectorAll(".verses-text span.fx-sel"));
    if (!spans.length) return null;
    var pane = spans[0].closest(".pane"), pk = pane ? pane.getAttribute("data-pane") : "a", P = window.BibleyCore && window.BibleyCore.panes ? window.BibleyCore.panes[pk] || window.BibleyCore.panes.a : null;
    var text = spans.map(function (s) { var c = s.cloneNode(true); var sup = c.querySelector("sup"); if (sup) sup.remove(); return c.textContent.trim(); }).join(" ");
    var nums = spans.map(function (s) { return +s.dataset.verse; }).filter(Boolean);
    return { ref: ref || "", text: text, b: P ? P.bookIdx : null, c: P ? P.chapter : null, v: nums[0] || null, version: P ? P.version : "" };
  }
  new MutationObserver(function (ms) {
    ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType !== 1) return; if (n.classList.contains("bn-menu")) addMenu(n); if (n.classList.contains("fx-selbar")) addSelbar(n); }); });
  }).observe(document.body, { childList: true });
  on(syncSelbar);
  var sb = document.querySelector(".fx-selbar"); if (sb) addSelbar(sb);

  /* ---------- Share my reading: post "read <chapter>" after 30 s on a chapter ---------- */
  var readT = 0;
  document.addEventListener("bibley:chapter", function (e) {
    clearTimeout(readT);
    var d = e.detail || {}; if (d.pane !== "a") return;
    var p = prefs(); if (!p.share || !p.friends) return;
    var b = d.bookIdx, c = d.chapter, t0 = Date.now(), seen = 0, last = Date.now();
    // count only time on screen (a hidden tab doesn't count)
    var tick = function () {
      var a = cur(); if (!a || a.bookIdx !== b || a.chapter !== c) return;
      var now = Date.now(); if (document.visibilityState === "visible") seen += now - last; last = now;
      if (seen >= 30000) { if (window.BibleyFriends) window.BibleyFriends.postRead(b, c); return; }
      readT = setTimeout(tick, 5000);
    };
    readT = setTimeout(tick, 5000);
  });
  document.addEventListener("bibley:navigate", function () { clearTimeout(readT); });

  window.BibleyExplore = { prefs: prefs, setPrefs: setPrefs, on: on, selection: selection, friendsIcon: FR_IC };
  // warm the map data in the background so "Places in this chapter" is ready when the menu opens
  setTimeout(function () { if (prefs().maps && window.BibleyMaps) { var go = function () { window.BibleyMaps.load().catch(function () {}); }; if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 8000 }); else go(); } }, 4000);
})();
