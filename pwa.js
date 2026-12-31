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

// 2026-12-29 Android APK popup: replaced 2026-12-31 by bibley-getapp.js (every device, non-blocking, Settings entry).

