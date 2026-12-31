// 2026-12-31 (Oliver): "Get the Bibley app". Detects the visitor's device and recommends the right Bibley app:
// Android browser -> Bibley for Android (the newest android-v* GitHub Release APK), Windows / macOS / Linux -> Bibley
// Desktop (the newest desktop-v* GitHub Release installer), iPhone / iPad -> Add to Home Screen steps.
// A small dismissible card (no native popups, never blocks the page); never shown inside the Android app, inside Bibley
// Desktop (Tauri) or when Bibley already runs as an installed app. Dismissal is remembered; Settings > Help >
// "Get the Bibley app" shows the same options any time. Replaces the 2026-12-29 Android APK popup in pwa.js.
(function () {
  "use strict";
  var OWNER_REPO = "olivercraftboycompany-design/Bibley-";
  var RELEASES = "https://github.com/" + OWNER_REPO + "/releases";
  var API = "https://api.github.com/repos/" + OWNER_REPO + "/releases?per_page=30";
  var KEY_DISMISS = "bibley_getapp_dismissed";
  var KEY_CACHE = "bibley_getapp_releases_v1";
  var CACHE_MS = 6 * 3600e3;
  // Android releases are the repo's "latest" release (desktop releases are published with make_latest=false), so this
  // link always reaches the newest APK even when the GitHub API can't be reached.
  var APK_FALLBACK = RELEASES + "/latest/download/Bibley.apk";

  function ua() { return navigator.userAgent || ""; }
  function inAndroidApp() {
    return !!(window.AndroidApp || window.__isAndroidApp || window.BibleyNativeUi) || /OliverApp\/|BibleyAndroid/.test(ua()) ||
      location.hostname === "appassets.androidplatform.net";
  }
  function inDesktopApp() {
    return !!(window.__TAURI_INTERNALS__ || window.__TAURI__ || window.isTauri) || location.protocol === "tauri:" ||
      location.hostname === "tauri.localhost" || /\bTauri\b|BibleyDesktop/.test(ua());
  }
  function installedPwa() {
    try {
      return matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: minimal-ui)").matches ||
        matchMedia("(display-mode: window-controls-overlay)").matches || matchMedia("(display-mode: fullscreen)").matches || navigator.standalone === true;
    } catch (e) { return false; }
  }
  /** "android" | "ios" | "windows" | "mac" | "linux" | "" (anything else, e.g. ChromeOS). */
  function platform() {
    var u = ua(), touchMac = /Macintosh/.test(u) && (navigator.maxTouchPoints || 0) > 1;
    if (/iPhone|iPad|iPod/.test(u) || touchMac) return "ios";
    if (/Android/i.test(u)) return "android";
    if (/CrOS/.test(u)) return "";
    if (/Windows NT|Win64|Win32/.test(u)) return "windows";
    if (/Macintosh|Mac OS X/.test(u)) return "mac";
    if (/Linux|X11/.test(u)) return "linux";
    return "";
  }
  function inApp() { return inAndroidApp() || inDesktopApp(); }

  // ---- newest release per platform (GitHub API, cached; falls back to the cache, then to safe links) ----
  function readCache() { try { return JSON.parse(localStorage.getItem(KEY_CACHE) || "null"); } catch (e) { return null; } }
  function pick(list) {
    var out = { android: null, desktop: null };
    (list || []).forEach(function (r) {
      if (!r || r.draft || !r.tag_name) return;
      var assets = (r.assets || []).map(function (a) { return { name: a.name, url: a.browser_download_url, size: a.size }; });
      if (!out.android && /^android-v/.test(r.tag_name) && assets.some(function (a) { return /\.apk$/i.test(a.name); }))
        out.android = { tag: r.tag_name, name: r.name || "", url: r.html_url, assets: assets };
      if (!out.desktop && /^desktop-v/.test(r.tag_name) && assets.length)
        out.desktop = { tag: r.tag_name, name: r.name || "", url: r.html_url, assets: assets };
    });
    return out;
  }
  var relP = null;
  function releases() {
    if (relP) return relP;
    var c = readCache();
    if (c && Date.now() - c.t < CACHE_MS) return (relP = Promise.resolve(c.r));
    var net = fetch(API, { headers: { Accept: "application/vnd.github+json" }, credentials: "omit", cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (list) {
        var r = pick(list), old = c && c.r;
        if (old) { r.android = r.android || old.android; r.desktop = r.desktop || old.desktop; }
        try { localStorage.setItem(KEY_CACHE, JSON.stringify({ t: Date.now(), r: r })); } catch (e) {}
        return r;
      })
      .catch(function () { return (c && c.r) || { android: null, desktop: null }; });
    var slow = new Promise(function (res) { setTimeout(function () { res((c && c.r) || { android: null, desktop: null }); }, 5000); });
    relP = Promise.race([net, slow]);
    relP.then(function () { setTimeout(function () { relP = null; }, 60000); });
    return relP;
  }
  function asset(rel, re) { return rel && rel.assets.filter(function (a) { return re.test(a.name); })[0] || null; }
  function mb(n) { return n ? " \u00b7 " + Math.round(n / 1048576) + " MB" : ""; }

  /** What to offer on this device: { platform, title, text, links: [{label, href, primary}], steps, note }. */
  function offer(rel) {
    var p = platform(), d = rel && rel.desktop, all = d ? d.url : RELEASES;
    if (p === "android") {
      var apk = asset(rel && rel.android, /\.apk$/i);
      return { platform: p, title: "Get Bibley for Android", text: "The Bibley app opens straight from your home screen, works offline, and adds widgets, reminders and Phone AI.",
        links: [{ label: "Download the app" + mb(apk && apk.size), href: apk ? apk.url : APK_FALLBACK, primary: true }],
        note: "Bibley isn\u2019t in the Play Store yet. When you open the download, Android may ask you to allow installs from your browser: allow it, then tap Install." };
    }
    if (p === "ios") {
      return { platform: p, title: "Add Bibley to your Home Screen", text: "There\u2019s no Bibley app for iPhone or iPad yet, but Bibley works like one from your Home Screen, offline too.",
        steps: ["Open this page in Safari.", "Tap the Share button (the square with an arrow).", "Choose \u201cAdd to Home Screen\u201d, then tap Add."], links: [] };
    }
    if (p === "windows") {
      var exe = asset(d, /\.exe$/i), msi = asset(d, /\.msi$/i);
      return { platform: p, title: "Get Bibley Desktop for Windows", text: "Bibley in its own window, with every Bible and feature working offline.",
        links: [exe ? { label: "Download for Windows (.exe)" + mb(exe.size), href: exe.url, primary: true } : { label: "Get Bibley Desktop", href: all, primary: true }]
          .concat(msi ? [{ label: ".msi installer", href: msi.url }] : []),
        note: "The app isn\u2019t signed yet, so Windows may say \u201cWindows protected your PC\u201d. Choose More info, then Run anyway." };
    }
    if (p === "mac") {
      var dmg = asset(d, /\.dmg$/i);
      return { platform: p, title: "Get Bibley Desktop for Mac", text: "Bibley in its own window, with every Bible and feature working offline. Works on Apple silicon and Intel Macs.",
        links: [dmg ? { label: "Download for Mac (.dmg)" + mb(dmg.size), href: dmg.url, primary: true } : { label: "Get Bibley Desktop", href: all, primary: true }],
        note: "The app isn\u2019t notarized yet. If macOS won\u2019t open it, go to System Settings \u203a Privacy & Security and choose Open Anyway." };
    }
    if (p === "linux") {
      var img = asset(d, /\.AppImage$/i), deb = asset(d, /\.deb$/i);
      return { platform: p, title: "Get Bibley Desktop for Linux", text: "Bibley in its own window, with every Bible and feature working offline.",
        links: [img ? { label: "Download AppImage" + mb(img.size), href: img.url, primary: true } : { label: "Get Bibley Desktop", href: all, primary: true }]
          .concat(deb ? [{ label: ".deb package", href: deb.url }] : []),
        note: "Make the AppImage executable (chmod +x) before you open it. The packages aren\u2019t signed yet." };
    }
    return null;
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var SVG = function (p) { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; };
  var IC = {
    dl: SVG('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
    x: SVG('<path d="M6 6l12 12M18 6L6 18"/>'),
    share: SVG('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/>')
  };

  /** The options as HTML (used by the card and by Settings > Get the Bibley app). */
  function optionsHtml(o, opts) {
    opts = opts || {};
    if (!o) return '<p class="ga-text">Bibley works right here in your browser. The Bibley app is available for Android, Windows, Mac and Linux.</p>' +
      '<div class="ga-links"><a class="ga-btn" href="' + RELEASES + '" target="_blank" rel="noopener">' + IC.dl + "<span>See all downloads</span></a></div>";
    var h = '<p class="ga-text">' + esc(o.text) + "</p>";
    if (o.steps) h += '<ol class="ga-steps">' + o.steps.map(function (s, i) { return "<li>" + (i === 1 ? '<span class="ga-share">' + IC.share + "</span>" : "") + esc(s) + "</li>"; }).join("") + "</ol>";
    if (o.links.length) h += '<div class="ga-links">' + o.links.map(function (l) {
      return '<a class="ga-btn' + (l.primary ? " ga-primary" : "") + '" href="' + esc(l.href) + '" rel="noopener" data-ga="dl">' + (l.primary ? IC.dl : "") + "<span>" + esc(l.label) + "</span></a>";
    }).join("") + "</div>";
    if (o.note) h += '<p class="ga-note">' + esc(o.note) + "</p>";
    if (opts.others && o.platform !== "ios") h += '<p class="ga-note"><a href="' + RELEASES + '" target="_blank" rel="noopener">Other devices and older versions</a></p>';
    return h;
  }

  /** Settings page body. */
  function renderInto(el) {
    if (!el) return;
    if (inApp()) { el.innerHTML = '<div class="ga-card ga-inline"><p class="ga-text">You\u2019re using the Bibley app already. It updates itself when a new version is out.</p></div>'; return; }
    var draw = function (rel) {
      var o = offer(rel);
      el.innerHTML = '<div class="ga-card ga-inline"><div class="ga-head"><img src="icons/icon-192.png" alt="" width="44" height="44"><h3 class="ga-title">' +
        esc(o ? o.title : "Get the Bibley app") + "</h3></div>" + optionsHtml(o, { others: true }) +
        (installedPwa() ? '<p class="ga-note">Bibley is already on your home screen on this device.</p>' : "") + "</div>";
    };
    draw(readCache() && readCache().r);
    releases().then(function (r) { if (el.isConnected) draw(r); });
  }
  function subtitle() {
    var p = platform();
    return p === "android" ? "Bibley for Android" : p === "ios" ? "Add Bibley to your Home Screen" : p === "windows" || p === "mac" || p === "linux" ? "Bibley Desktop for " + { windows: "Windows", mac: "Mac", linux: "Linux" }[p] : "Android, Windows, Mac and Linux";
  }

  // ---- the card ----
  function dismissed() { try { return !!localStorage.getItem(KEY_DISMISS); } catch (e) { return true; } }
  function inTheWay() {
    var W = window.BibleyWelcome, a = document.activeElement, ai = document.getElementById("aiPanel");
    if ((W && W.busy && W.busy()) || (ai && ai.classList.contains("open"))) return true;
    if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable)) return true;
    return Array.prototype.some.call(document.querySelectorAll('.bwl,.btr,.bdlg-scrim,[aria-modal="true"]'), function (el) {
      var cs = getComputedStyle(el), r = el.getBoundingClientRect();
      return cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0 && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
    });
  }
  var card = null;
  function closeCard(remember) {
    if (remember) { try { localStorage.setItem(KEY_DISMISS, String(Date.now())); } catch (e) {} }
    if (!card) return; var c = card; card = null;
    c.classList.remove("show"); setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); }, 250);
  }
  function showCard(rel) {
    var o = offer(rel); if (!o || card || dismissed()) return;
    card = document.createElement("aside");
    card.className = "ga-card ga-float"; card.setAttribute("role", "region"); card.setAttribute("aria-label", "Get the Bibley app");
    card.innerHTML = '<button type="button" class="ga-x" aria-label="Dismiss" data-ga="close">' + IC.x + '</button><div class="ga-head"><img src="icons/icon-192.png" alt="" width="44" height="44"><h3 class="ga-title">' +
      esc(o.title) + "</h3></div>" + optionsHtml(o) + '<button type="button" class="ga-later" data-ga="close">Not now</button><p class="ga-hint">You can get the app any time in Settings \u203a Get the Bibley app.</p>';
    card.addEventListener("click", function (e) {
      var b = e.target.closest("[data-ga]"); if (!b) return;
      if (b.getAttribute("data-ga") === "close") closeCard(true);
      else if (b.getAttribute("data-ga") === "dl") setTimeout(function () { closeCard(true); }, 0);
    });
    card.addEventListener("keydown", function (e) { if (e.key === "Escape") closeCard(true); });
    document.body.appendChild(card);
    requestAnimationFrame(function () { if (card) card.classList.add("show"); });
  }
  function start() {
    if (inApp() || installedPwa() || dismissed() || !platform()) return;
    if (/[?&]nogetapp\b/.test(location.search)) return;
    releases().then(function (rel) {
      var clear = 0, tries = 0;
      var t = setInterval(function () {
        tries++;
        clear = inTheWay() ? 0 : clear + 1;
        if (clear >= 3) { clearInterval(t); showCard(rel); }
        else if (tries > 600) clearInterval(t);
      }, 800);
    });
  }

  window.BibleyGetApp = {
    platform: platform, inApp: inApp, inAndroidApp: inAndroidApp, inDesktopApp: inDesktopApp, installedPwa: installedPwa,
    releases: releases, offer: offer, renderInto: renderInto, subtitle: subtitle, show: function () { releases().then(showCard); }, close: closeCard,
    _test: { pick: pick, offer: offer }
  };
  if (document.readyState === "complete") setTimeout(start, 1500); else window.addEventListener("load", function () { setTimeout(start, 1500); });
})();
