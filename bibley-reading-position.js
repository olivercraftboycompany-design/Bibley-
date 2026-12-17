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

  var sel = document.getElementById("versionSelect"), switching = false, snap = null;
  function toast(msg, act, fn) {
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
      var a = C.panes.a, v = topVerse();
      var all = byVer(); var target = all[sel.value] ? Object.assign({}, all[sel.value]) : null;
      all[a.version] = { bookIdx: a.bookIdx, chapter: a.chapter, verse: v, t: Date.now() }; save(K_BYVER, all);
      snap = { from: a.version, to: sel.value, bookIdx: a.bookIdx, chapter: a.chapter, verse: v, el: vt(), target: target };
      switching = true; ignoreNav = true;
    }, true);
    sel.addEventListener("change", function () {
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

  window.BibleyReadPos = { topVerse: topVerse, scrollToVerse: scrollToVerse, byVersion: byVer, KEY: K_BYVER };
})();
