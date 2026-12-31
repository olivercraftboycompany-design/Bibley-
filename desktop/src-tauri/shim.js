// Bibley Desktop: runs in the app window before Bibley's own scripts, on every page load.
// It keeps the web app unchanged and only adjusts what differs inside the desktop app:
//  1. no service worker (the app's files are already on disk, and COOP/COEP come from the app itself),
//  2. links to other sites open in the system browser,
//  3. no native alert/confirm/prompt boxes (Bibley's own dialogs are used).
(function () {
  "use strict";
  if (window.__BIBLEY_DESKTOP__) return;
  try { Object.defineProperty(window, "__BIBLEY_DESKTOP__", { value: true }); } catch (e) { window.__BIBLEY_DESKTOP__ = true; }
  try { document.documentElement.classList.add("bibley-desktop-app"); } catch (e) {}

  // 1. Service worker: remove any registration left from an earlier run, then hide the API so Bibley skips it.
  try {
    var sw = navigator.serviceWorker;
    if (sw && typeof sw.getRegistrations === "function") {
      sw.getRegistrations().then(function (rs) { rs.forEach(function (r) { try { r.unregister(); } catch (e) {} }); }).catch(function () {});
    }
  } catch (e) {}
  try { delete Navigator.prototype.serviceWorker; } catch (e) {}
  try { if ("serviceWorker" in navigator) Object.defineProperty(navigator, "serviceWorker", { value: undefined, configurable: true }); } catch (e) {}

  // 2. External links.
  function invoke(cmd, args) {
    var t = window.__TAURI_INTERNALS__;
    if (t && typeof t.invoke === "function") return t.invoke(cmd, args);
    return Promise.reject(new Error("no bridge"));
  }
  function external(href) {
    var u;
    try { u = new URL(href, location.href); } catch (e) { return null; }
    if (u.protocol === "mailto:" || u.protocol === "tel:") return u;
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (u.origin === location.origin) return null;
    return u;
  }
  function openOutside(u) {
    invoke("open_external", { url: u.href }).catch(function (err) { try { console.warn("Bibley: could not open link", err); } catch (e) {} });
  }
  document.addEventListener("click", function (ev) {
    if (ev.defaultPrevented || ev.button > 1) return;
    var t = ev.target, a = t && t.closest ? t.closest("a[href]") : null;
    if (!a || a.hasAttribute("download")) return;
    var u = external(a.getAttribute("href"));
    if (!u) return;
    ev.preventDefault();
    openOutside(u);
  }, true);
  document.addEventListener("auxclick", function (ev) {
    var t = ev.target, a = t && t.closest ? t.closest("a[href]") : null;
    if (!a) return;
    var u = external(a.getAttribute("href"));
    if (u) { ev.preventDefault(); openOutside(u); }
  }, true);
  var nativeOpen = window.open;
  window.open = function (url, target, features) {
    var u = url ? external(String(url)) : null;
    if (u) { openOutside(u); return null; }
    return nativeOpen ? nativeOpen.call(window, url, target, features) : null;
  };

  // 3. Native dialogs: Bibley already prefers its own dialogs (bAlert / bConfirm / bPrompt); these only catch stragglers.
  window.alert = function (msg) {
    if (typeof window.bAlert === "function") { window.bAlert(msg == null ? "" : String(msg)); return; }
    try { console.warn("Bibley:", msg); } catch (e) {}
  };
  window.confirm = function (msg) { try { console.warn("Bibley: confirm() is not available in the desktop app:", msg); } catch (e) {} return false; };
  window.prompt = function (msg) { try { console.warn("Bibley: prompt() is not available in the desktop app:", msg); } catch (e) {} return null; };
})();
