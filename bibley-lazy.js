// Fellowship and the Study Notebook (about 490 KB of script) load in their own bundle, bundle-idle.js, right after the
// app has started instead of before it: once the page is parsed and the browser is idle (at most 1.5 s later), or at
// once when someone opens either of them first. Every feature works as before; their globals
// (window.BibleyFellowship, window.BibleyStudyNB) appear a moment later, which callers already allow for.
(function () {
  if (window.BibleyLazy) return;
  var p = null;
  function load() {
    if (window.BibleyFellowship && window.BibleyStudyNB) return Promise.resolve(true);
    if (p) return p;
    p = new Promise(function (res) {
      var s = document.createElement("script");
      s.src = "bundle-idle.js";
      s.onload = function () { res(true); };
      s.onerror = function () { p = null; res(false); };
      (document.head || document.documentElement).appendChild(s);
    });
    return p;
  }
  function kick() { if (window.requestIdleCallback) requestIdleCallback(load, { timeout: 1500 }); else setTimeout(load, 200); }
  window.BibleyLazy = { load: load };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", kick, { once: true }); else kick();
})();
