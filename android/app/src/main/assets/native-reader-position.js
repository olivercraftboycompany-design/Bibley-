/* Android-only reader handoff. Web navigation is authoritative once the WebView is visible. */
(function () {
  "use strict";
  if (window.BibleyNativeReader) return;
  var key = "bible_last_pos_v1", restoring = false, target = null;
  function nativeOwns(k, store) {
    if (store !== window.localStorage || String(k) !== key || window.__bibleyNativeWriting) return false;
    var shell = window.BibleyNativeShell;
    return restoring || !!(shell && shell.ownsReadingPosition && shell.ownsReadingPosition());
  }
  var set = Storage.prototype.setItem, remove = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k, v) { if (!nativeOwns(k, this)) return set.apply(this, arguments); };
  Storage.prototype.removeItem = function (k) { if (!nativeOwns(k, this)) return remove.apply(this, arguments); };

  function prepare(raw) {
    try {
      var C = window.BibleyCore, a = C && C.panes && C.panes.a;
      if (!a || typeof C.goTo !== "function") return false;
      var p = raw == null ? a : JSON.parse(raw), b = p && C.BOOKS[p.bookIdx];
      if (!b || !Number.isInteger(p.bookIdx) || !Number.isInteger(p.chapter) || p.chapter < 1 || p.chapter > b[2]) return false;
      var version = C.VERSIONS.some(function (v) { return v[0] === p.version; }) ? p.version : a.version;
      target = {bookIdx: p.bookIdx, chapter: p.chapter, version: version};
      if (a.bookIdx !== p.bookIdx || a.chapter !== p.chapter || a.version !== version) {
        restoring = true;
        a.version = version;
        var selector = document.getElementById("versionSelect");
        if (selector) selector.value = version; // No change event: it would jump to a different translation's old place.
        C.goTo(p.bookIdx, p.chapter);
      }
      return true;
    } catch (_) { target = null; return false; }
    finally { restoring = false; }
  }

  function afterChapterReady(action) {
    var here = target;
    if (!here) return;
    var deadline = Date.now() + 8000;
    (function wait() {
      var C = window.BibleyCore, a = C && C.panes && C.panes.a;
      if (target !== here || !a || a.bookIdx !== here.bookIdx || a.chapter !== here.chapter || a.version !== here.version) return;
      // The print and listen handlers need chapter text, not just updated book/chapter numbers.
      var verses = C.paneVerses && C.paneVerses("a");
      if (verses && verses.length) action();
      else if (Date.now() < deadline) setTimeout(wait, 80);
      else if (window.BibleyToast && window.BibleyToast.show) window.BibleyToast.show("This chapter hasn't loaded in the web reader yet.");
    })();
  }
  window.BibleyNativeReader = {prepare: prepare, afterChapterReady: afterChapterReady};
})();
