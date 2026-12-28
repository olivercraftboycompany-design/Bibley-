(function () {
  "use strict";
  var C = window.BibleyCore, FX = window.BibleyFX;
  if (!C || !C.panes) return;
  var K_POS = "bible_last_pos_v1", K_BYVER = "bibley_pos_by_version_v1";
  var BOOKS = C.BOOKS || [];
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function sc() { return document.querySelector('.pane[data-pane="a"] .reader-main'); }
  function vt() { return document.querySelector('.pane[data-pane="a"] .verses-text'); }
  function spans() { var v = vt(); return v ? v.querySelectorAll("span[data-verse]") : []; }
  function topVerse() {
    var s = sc(), list = spans(); if (!s || !list.length) return null;
    var top = s.getBoundingClientRect().top + 64;
    for (var i = 0; i < list.length; i++) { if (list[i].getBoundingClientRect().bottom > top) return +list[i].dataset.verse || null; }
    return null;
  }
  function scrollToVerse(v) {
    var s = sc(); if (!s) return;
    if (!v || v <= 1) { s.scrollTop = 0; return; }
    var el = document.querySelector('.pane[data-pane="a"] .verses-text span[data-verse="' + v + '"]'); if (!el) return;
    s.scrollTop += el.getBoundingClientRect().top - s.getBoundingClientRect().top - 72;
  }
  function rendered(b, c) { var l = spans(); if (!l.length || !BOOKS[b]) return false; return String(l[0].dataset.key || "").indexOf(BOOKS[b][0] + "-" + c + "-") === 0; }
  function whenDrawn(b, c, oldEl, fn) {
    var t0 = Date.now();
    (function poll() {
      var a = C.panes.a, el = vt();
      if (a.bookIdx === b && a.chapter === c && el && el !== oldEl && rendered(b, c)) { setTimeout(fn, 30); return; }
      if (Date.now() - t0 < 8000) setTimeout(poll, 90);
    })();
  }
  function byVer() { return load(K_BYVER, {}) || {}; }
  function remember(verse) {
    var a = C.panes.a, all = byVer(), cur = all[a.version] || {};
    var v = verse != null ? verse : (cur.bookIdx === a.bookIdx && cur.chapter === a.chapter ? cur.verse : null);
    all[a.version] = { bookIdx: a.bookIdx, chapter: a.chapter, verse: v || null, t: Date.now() }; save(K_BYVER, all);
    if (verse != null) { var p = load(K_POS, null); if (p && p.bookIdx === a.bookIdx && p.chapter === a.chapter) { p.verse = verse; save(K_POS, p); } }
  }
  var ignoreNav = false;
  document.addEventListener("bibley:navigate", function (e) {
    var d = e.detail || {}; if (d.pane !== "a" || ignoreNav) return;
    var all = byVer(), cur = all[d.version] || {};
    if (cur.bookIdx === d.bookIdx && cur.chapter === d.chapter) return;
    all[d.version] = { bookIdx: d.bookIdx, chapter: d.chapter, verse: null, t: Date.now() }; save(K_BYVER, all);
  });
  var st = 0;
  function onScroll() { clearTimeout(st); st = setTimeout(function () { if (switching) return; var v = topVerse(); if (v) remember(v); }, 450); }
  function hookScroll() { var s = sc(); if (s && !s.dataset.brp) { s.dataset.brp = "1"; s.addEventListener("scroll", onScroll, { passive: true }); } }
  hookScroll(); new MutationObserver(hookScroll).observe(document.body, { childList: true });

  var sel = document.getElementById("versionSelect"), switching = false, snap = null, opening = false;
  function toast(msg, act, fn) {
    if (window.BibleyToast) { window.BibleyToast.show(msg, act ? { action: act, onAction: fn, ms: 6500, type: "info" } : { type: "info", ms: 4000 }); return; } // 2026-12-28 the shared toast
    var old = document.querySelector(".brp-toast"); if (old) old.remove();
    var t = document.createElement("div"); t.className = "brp-toast"; t.setAttribute("role", "status");
    var s = document.createElement("span"); s.textContent = msg; t.appendChild(s);
    if (act) { var b = document.createElement("button"); b.type = "button"; b.textContent = act; b.onclick = function () { t.remove(); fn(); }; t.appendChild(b); }
    document.body.appendChild(t); requestAnimationFrame(function () { t.classList.add("show"); });
    setTimeout(function () { t.classList.remove("show"); setTimeout(function () { t.remove(); }, 300); }, 6500);
  }
  function vname(id) { var o = sel && sel.querySelector('option[value="' + id + '"]'); return o ? o.textContent.split(" \u2014 ")[0].split(" (")[0] : String(id).toUpperCase(); }
  if (sel) {
    sel.addEventListener("change", function () {
      if (opening) return;
      var a = C.panes.a, v = topVerse();
      var all = byVer(); var target = all[sel.value] ? Object.assign({}, all[sel.value]) : null;
      all[a.version] = { bookIdx: a.bookIdx, chapter: a.chapter, verse: v, t: Date.now() }; save(K_BYVER, all);
      snap = { from: a.version, to: sel.value, bookIdx: a.bookIdx, chapter: a.chapter, verse: v, el: vt(), target: target };
      switching = true; ignoreNav = true;
    }, true);
    sel.addEventListener("change", function () {
      if (opening) return;
      var s = snap; ignoreNav = false; if (!s) { switching = false; return; }
      var t = s.target, done = function () { switching = false; var vv = topVerse(); if (vv) remember(vv); };
      if (t && BOOKS[t.bookIdx] && (t.bookIdx !== s.bookIdx || t.chapter !== s.chapter)) {
        var oldEl = vt();
        C.goTo(t.bookIdx, t.chapter);
        whenDrawn(t.bookIdx, t.chapter, oldEl, function () { scrollToVerse(t.verse); done(); });
        toast("Back to your place in " + vname(s.to) + ": " + BOOKS[t.bookIdx][1] + " " + t.chapter, "Stay on " + BOOKS[s.bookIdx][1] + " " + s.chapter, function () {
          var el2 = vt(); switching = true; C.goTo(s.bookIdx, s.chapter);
          whenDrawn(s.bookIdx, s.chapter, el2, function () { scrollToVerse(s.verse); done(); });
        });
      } else {
        whenDrawn(s.bookIdx, s.chapter, s.el, function () { scrollToVerse(s.verse); done(); });
      }
      snap = null;
    });
  }

  (function restore() {
    var p = load(K_POS, null); if (!p || !p.verse || p.verse <= 1) return;
    if (/^#(search|ask)$/.test(location.hash) || /[?&](w|ref|v)=/.test(location.search)) return;
    var t0 = Date.now();
    (function poll() {
      var a = C.panes.a, s = sc();
      if (a.bookIdx !== p.bookIdx || a.chapter !== p.chapter) return;
      if (s && rendered(p.bookIdx, p.chapter)) { if (s.scrollTop < 20) scrollToVerse(p.verse); return; }
      if (Date.now() - t0 < 8000) setTimeout(poll, 120);
    })();
  })();

  // ---- 2026-12-25 "Currently on": report where this person is reading to Fellowship (friends and fellow server members see it
  // under their name). The verse they last tapped in this chapter, else the top verse on screen. At most once every 15 s, only
  // when it changed, never while "Share what I'm reading" is off (the Worker also ignores it then).
  var USFM = ["GEN","EXO","LEV","NUM","DEU","JOS","JDG","RUT","1SA","2SA","1KI","2KI","1CH","2CH","EZR","NEH","EST","JOB","PSA","PRO","ECC","SNG","ISA","JER","LAM","EZK","DAN",
    "HOS","JOL","AMO","OBA","JON","MIC","NAM","HAB","ZEP","HAG","ZEC","MAL","MAT","MRK","LUK","JHN","ACT","ROM","1CO","2CO","GAL","EPH","PHP","COL","1TH","2TH","1TI","2TI","TIT","PHM",
    "HEB","JAS","1PE","2PE","1JN","2JN","3JN","JUD","REV"];
  var RP_GAP = 15000, rpSent = "", rpAt = 0, rpT = 0, tapped = null;
  function fsApi() { var A = window.BibleyAPI && window.BibleyAPI.fellowship; return A && A.hasAccount && A.hasAccount() && A.setReading ? A : null; }
  function sharing() { try { return localStorage.getItem("bibley_share_reading_v1") !== "0"; } catch (e) { return true; } }
  function curPos() {
    var a = C.panes.a; if (!a || !BOOKS[a.bookIdx] || !USFM[a.bookIdx]) return null;
    var v = tapped && tapped.b === a.bookIdx && tapped.c === a.chapter ? tapped.v : (rendered(a.bookIdx, a.chapter) ? topVerse() : null);
    return { version: String(a.version || "").toLowerCase(), book: USFM[a.bookIdx], chapter: a.chapter, verse: v || 1 };
  }
  function report(now) {
    clearTimeout(rpT); rpT = 0;
    var A = fsApi(); if (!A || !sharing()) return;
    var p = curPos(); if (!p || !/^[a-z0-9][a-z0-9_-]{0,23}$/.test(p.version)) return;
    var key = p.version + "|" + p.book + "|" + p.chapter + "|" + p.verse; if (key === rpSent) return;
    var wait = RP_GAP - (Date.now() - rpAt);
    if (wait > 0 && now !== "flush") { rpT = setTimeout(report, wait); return; }
    rpSent = key; rpAt = Date.now();
    A.setReading(p, now === "flush").catch(function () { rpSent = ""; });
  }
  function soon(ms) { clearTimeout(rpT); rpT = setTimeout(report, ms == null ? 1500 : ms); }
  document.addEventListener("bibley:navigate", function (e) { var d = e.detail || {}; if (d.pane === "a") soon(2500); });
  document.addEventListener("click", function (e) {
    var sp = e.target && e.target.closest && e.target.closest('.pane[data-pane="a"] .verses-text span[data-verse]'); if (!sp) return;
    var a = C.panes.a; tapped = { b: a.bookIdx, c: a.chapter, v: +sp.dataset.verse || 1 }; soon(600);
  }, true);
  function onScrollRp() { if (!tapped || tapped.b !== C.panes.a.bookIdx || tapped.c !== C.panes.a.chapter) soon(4000); }
  function hookScroll2() { var s = sc(); if (s && !s.dataset.brpr) { s.dataset.brpr = "1"; s.addEventListener("scroll", onScrollRp, { passive: true }); } }
  hookScroll2(); new MutationObserver(hookScroll2).observe(document.body, { childList: true });
  document.addEventListener("visibilitychange", function () { if (document.hidden && rpT) report("flush"); });
  setTimeout(function () { soon(0); }, 4000);

  // open a passage from someone's "Currently on" line: this reader's own version when it has the book (else theirs, else the KJV),
  // the chapter, scrolled to the verse with a short pulse (not a saved highlight)
  function pulse(v) {
    var el = document.querySelector('.pane[data-pane="a"] .verses-text span[data-verse="' + v + '"]'); if (!el) return;
    document.querySelectorAll(".brp-pulse").forEach(function (x) { x.classList.remove("brp-pulse"); });
    void el.offsetWidth; el.classList.add("brp-pulse"); el.setAttribute("data-brp-pulse", "1");
    setTimeout(function () { el.classList.remove("brp-pulse"); el.removeAttribute("data-brp-pulse"); }, 4200);
  }
  function hasVersion(id) { return !!(id && sel && sel.querySelector('option[value="' + id + '"]')); }
  async function bookIn(version, b, c) {
    try { var v = await C.getChapter(version, b, c); return !!(v && v.length && v.some(function (x) { return x && String(x.text || "").trim(); })); } catch (e) { return false; }
  }
  async function openAt(o) {
    var b = +o.bookIdx, c = Math.max(1, Math.min(+o.chapter || 1, BOOKS[b] ? BOOKS[b][2] : 1)), v = Math.max(1, +o.verse || 1);
    if (!BOOKS[b]) return false;
    var mine = C.panes.a.version, use = mine;
    if (!(await bookIn(mine, b, c))) {
      var theirs = String(o.version || "").toLowerCase();
      use = hasVersion(theirs) && theirs !== mine && (await bookIn(theirs, b, c)) ? theirs : "kjv";
    }
    var oldEl = vt(), done = function () { scrollToVerse(v); pulse(v); tapped = { b: b, c: c, v: v }; };
    if (use !== mine && sel) {
      switching = true; opening = true; // skip the "back to your place in <version>" jump: this switch lands on the shared verse
      try { sel.value = use; sel.dispatchEvent(new Event("change", { bubbles: true })); } finally { opening = false; }
      C.goTo(b, c);
    } else if (C.panes.a.bookIdx !== b || C.panes.a.chapter !== c || !rendered(b, c)) C.goTo(b, c);
    else { done(); return true; }
    whenDrawn(b, c, rendered(b, c) && C.panes.a.version === use ? null : oldEl, function () { switching = false; done(); });
    if (use !== mine) toast(BOOKS[b][1] + " is not in " + vname(mine) + ", so it opened in " + vname(use) + ".");
    return true;
  }

  window.BibleyReadPos = { topVerse: topVerse, scrollToVerse: scrollToVerse, byVersion: byVer, KEY: K_BYVER, openAt: openAt, reportNow: function () { rpAt = 0; report(); } };
})();
