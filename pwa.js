(() => {
  const $ = id => document.getElementById(id);
  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches || navigator.standalone === true;
  const DISMISS_KEY = 'bibley_install_dismissed_v1';
  let deferredPrompt = null;

  function toast(msg, ms) {
    if (window.BibleyToast) return window.BibleyToast.show(msg, ms); // 2026-12-28 the shared toast (bibley-toast.js)
    const t = $('pwaToast'); if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.classList.remove('show'); t.textContent = ''; }, ms || 3200);
  }
  window.bibleyToast = toast;

  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    let regd = false;
    const register = () => { if (regd) return; regd = true;
      navigator.serviceWorker.register('sw.js', { scope: './' }).then(reg => {
        const inApp = !!(window.AndroidApp || window.__isAndroidApp || /; wv\)|OliverApp\//.test(navigator.userAgent || ''));
        navigator.serviceWorker.ready.then(r => { if (r.active) { r.active.postMessage({ type: 'coi', off: inApp }); r.active.postMessage({ type: 'warm' }); } }).catch(() => {});
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && reg && reg.update) reg.update().catch(() => {}); });
      }).catch(err => console.warn('Service worker not registered', err));
    };
    if (document.readyState === 'complete') register(); else { window.addEventListener('load', register); setTimeout(register, 2000); }
    let refreshed = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshed) return;
      refreshed = true;
      toast('Bibley updated ✓');
    });
  }

  const pill = $('installPill'), pillBtn = $('installPillBtn'), pillClose = $('installPillClose'), drawerBtn = $('installDrawerBtn');
  function dismissedRecently() { try { return Date.now() - Number(localStorage.getItem(DISMISS_KEY) || 0) < 3 * 864e5; } catch { return false; } }
  function showInstall(show) {
    const on = show && !isStandalone();
    if (drawerBtn) drawerBtn.hidden = !on;
    if (pill) pill.hidden = !(on && !dismissedRecently());
  }
  async function doInstall() {
    if (!deferredPrompt) { toast('Tap ⋮ in Chrome → "Add to Home screen" or "Install app"', 5000); return; }
    deferredPrompt.prompt();
    let outcome = 'dismissed';
    try { ({ outcome } = await deferredPrompt.userChoice); } catch {}
    deferredPrompt = null;
    if (outcome === 'accepted') showInstall(false);
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; showInstall(true); });
  window.addEventListener('appinstalled', () => { deferredPrompt = null; showInstall(false); toast('Installed! Bibley is on your home screen 📖', 4000); });
  if (pillBtn) pillBtn.addEventListener('click', doInstall);
  if (drawerBtn) drawerBtn.addEventListener('click', doInstall);
  if (pillClose) pillClose.addEventListener('click', () => { try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch {} if (pill) pill.hidden = true; });
  const mq = matchMedia('(display-mode: standalone)');
  if (mq.addEventListener) mq.addEventListener('change', () => { if (isStandalone()) showInstall(false); });
  showInstall(false);

  const bar = $('offlineBar');
  function updOnline() {
    if (!bar) return;
    bar.hidden = navigator.onLine;
    document.body.classList.toggle('is-offline', !navigator.onLine);
  }
  window.addEventListener('online', () => { updOnline(); toast('Back online'); });
  window.addEventListener('offline', updOnline);
  updOnline();
})();

// 2026-12-29 Android visitors and the old app (never the new app): one dismissible popup to get the new app and remove the old one.
;(function () {
  var KEY = 'bibley_apk_popup_dismissed_v2';
  var RELEASES = 'https://github.com/olivercraftboycompany-design/Bibley-/releases';
  try {
    var ua = navigator.userAgent || '';
    // Only the new app (com.bibley.app) names itself in the UA; the old app and browsers both see this.
    if (!/Android/i.test(ua) || /OliverApp\/|BibleyAndroid\//.test(ua)) return;
    if (localStorage.getItem(KEY) === '1') return;
  } catch (e) { return; }

  // version.json at the site root names the current APK; the releases page is the fallback.
  function apkLink() {
    var fallback = RELEASES + '/latest';
    var read = fetch('version.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (v) {
      var u = v && v.apkUrl;
      return typeof u === 'string' && u.indexOf(RELEASES + '/download/') === 0 ? u : fallback;
    }).catch(function () { return fallback; });
    return Promise.race([read, new Promise(function (res) { setTimeout(function () { res(fallback); }, 4000); })]);
  }

  // Wait for the welcome screen, tour, other dialogs and any typing to finish.
  function inTheWay() {
    var W = window.BibleyWelcome, a = document.activeElement, ai = document.getElementById('aiPanel');
    return !!((W && W.busy && W.busy()) || visibleModal() ||
      (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) || (ai && ai.classList.contains('open')));
  }
  function visibleModal() {
    return Array.prototype.some.call(document.querySelectorAll('.bwl,.btr,.bdlg-scrim,[aria-modal="true"]'), function (el) {
      var cs = getComputedStyle(el), r = el.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0 && r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
    });
  }

  function show(href) {
    if (document.getElementById('apk-pill')) return;
    var w = document.createElement('div');
    w.id = 'apk-pill';
    w.innerHTML = '<div class="apk-card" role="dialog" aria-modal="true" aria-labelledby="apkTitle" aria-describedby="apkText">' +
      '<img src="icons/icon-192.png" alt="" width="56" height="56">' +
      '<h2 id="apkTitle">Download the new Bibley app</h2>' +
      '<p id="apkText">Bibley has a new Android app. Tap Download, then remove the old Bibley app (press and hold its icon, then Uninstall), then open the download to install the new one. If you use a Bibley account, sign in again in the new app.</p>' +
      '<a class="apk-get" rel="noopener">Download the new app</a>' +
      '<button type="button" class="apk-no">Not now</button></div>';
    var get = w.querySelector('.apk-get'), no = w.querySelector('.apk-no');
    get.href = href;
    var before = document.activeElement;
    function close() {
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
      document.removeEventListener('keydown', onKey, true);
      if (w.parentNode) w.parentNode.removeChild(w);
      try { if (before && before.focus) before.focus({ preventScroll: true }); } catch (e) {}
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === get ? no : get).focus(); }
    }
    no.onclick = close;
    get.addEventListener('click', function () { setTimeout(close, 0); });
    w.addEventListener('click', function (e) { if (e.target === w) close(); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(w);
    try { get.focus({ preventScroll: true }); } catch (e) {}
  }

  function start() {
    apkLink().then(function (href) {
      var clear = 0;
      var t = setInterval(function () {
        clear = inTheWay() ? 0 : clear + 1;
        if (clear >= 2) { clearInterval(t); show(href); }
      }, 700);
    });
  }
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
})();
