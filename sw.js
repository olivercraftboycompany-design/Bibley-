const VERSION = 'bibley-v181';
const SHELL_CACHE = 'bibley-shell-' + VERSION;
// Big files that rarely change (Bibley Voice's Kokoro engine, the theology corpus, map data, voice clean-up) live in
// their own cache that survives app updates. Each is kept by its content hash, so a release re-downloads only a file
// that really changed instead of all 7.5 MB. They are still fetched in the background after install (as before), so
// every feature works offline. The hashes are written by tools/build.mjs (`node tools/build.mjs --check` fails if stale).
const ASSET_CACHE = 'bibley-assets-v1';
const ASSETS = {"./kokoro.web.js":"6067712fe4c4", "./theology/corpus.json":"a0f205a4fc93", "./bibley-maps-data.json":"f73c2f7222aa", "./vendor/voiceclean/voiceclean.js":"8f422fdbcac6", "./vendor/voiceclean/voiceclean_bg.wasm":"217eb46a8a17"};
const TEXT_CACHE = 'bibley-chapters-v1';
const FONT_CACHE = 'bibley-fonts-v1';
const WORDS_CACHE = 'bibley-words-v1';
// 2026-12-29 Offline AI (Gemma): the llama.cpp/wllama engine (about 11 MB) is cached only after someone downloads a Gemma model,
// in its own cache that survives app updates, so on-device AI keeps working offline. Models themselves live in OPFS, not here.
const GEMMA_ENGINE_CACHE = 'bibley-gemma-engine-v1';
const TEXT_LIMIT = 1500;

const SHELL = [
  './', './index.html', './manifest.json',
  './bundle-styles.css', './bundle-panels.css', './bundle-core.js', './bundle-app.js', './bundle-features.js', './bundle-panels.js', './bundle-idle.js', './bible-languages.js',
  './bibley-ai-worker.js', './bibley-gemma-worker.js', './bibley-theology-worker.js', './bibley-verse-search-worker.js', './bibley-voice-worker.js', './bibley-tools-worker.js',
  './theology/theology-bridge.mjs', './theology/retrieval.mjs', './theology/source-connector-v1.mjs', './theology/bibley-source-v1.contract.json',
  './sections.json', './bibley-prophecies.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-192.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png',
  // 2026-12-26 premade profile pictures (tools/avatars-build.py)
  './avatars/dove.svg', './avatars/lamb.svg', './avatars/lion.svg', './avatars/fish.svg', './avatars/cross.svg', './avatars/crown-of-thorns.svg', './avatars/olive-branch.svg', './avatars/ark.svg', './avatars/burning-bush.svg', './avatars/scroll.svg', './avatars/lamp.svg', './avatars/shepherds-staff.svg', './avatars/wheat.svg', './avatars/grapevine.svg', './avatars/star.svg', './avatars/anchor.svg', './avatars/tablets.svg', './avatars/harp.svg', './avatars/loaves-and-fish.svg', './avatars/mustard-tree.svg', './avatars/empty-tomb.svg', './avatars/alpha-omega.svg', './avatars/praying-hands.svg', './avatars/sunrise.svg'
];
const TEXT_HOSTS = ['bible-api.com', 'bolls.life', 'bible.helloao.org'];
const NO_KEEP_HOSTS = ['labs.bible.org', 'api.esv.org'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

const COI = !/; wv\)|OliverApp\//.test((self.navigator && self.navigator.userAgent) || '');
const COI_CACHE = 'bibley-coi-v1';
let coiOff = null;
async function coiDisabled() {
  if (!COI) return true;
  if (coiOff === null) { try { coiOff = !!(await (await caches.open(COI_CACHE)).match('coi-off')); } catch { coiOff = false; } }
  return coiOff;
}
async function isolate(req, res) {
  if (!res || res.type === 'opaque' || res.type === 'opaqueredirect' || !res.status || await coiDisabled()) return res;
  if (req.mode !== 'navigate' && req.destination !== 'document' && req.destination !== 'worker' && req.destination !== 'iframe') return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'credentialless');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL_CACHE);
    await c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keep = [SHELL_CACHE, TEXT_CACHE, FONT_CACHE, COI_CACHE, WORDS_CACHE, GEMMA_ENGINE_CACHE, ASSET_CACHE];
    for (const k of await caches.keys()) if (k.startsWith('bibley-') && !keep.includes(k)) await caches.delete(k);
    try { const tc = await caches.open(TEXT_CACHE); for (const k of await tc.keys()) { try { if (NO_KEEP_HOSTS.includes(new URL(k.url).hostname)) await tc.delete(k); } catch {} } } catch {}
    if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.enable(); } catch {} }
    await self.clients.claim();
    warm();
  })());
});

// the cache key of an asset: its path plus content hash, so a changed file is a new entry
function assetKey(path) { return new URL(path, self.location).href + '?h=' + ASSETS[path]; }
function assetPath(url) { const root = new URL('./', self.location).pathname; if (!url.pathname.startsWith(root)) return null; const p = './' + url.pathname.slice(root.length); return Object.prototype.hasOwnProperty.call(ASSETS, p) ? p : null; }
async function assetPut(cache, path, res) {
  await cache.put(assetKey(path), res);
  const want = assetKey(path), base = want.slice(0, want.indexOf('?h='));
  for (const k of await cache.keys()) if (k.url !== want && k.url.slice(0, k.url.indexOf('?h=') >>> 0) === base) await cache.delete(k);
}
let warmP = null;
function warm() {
  if (warmP) return warmP;
  warmP = (async () => {
    const c = await caches.open(ASSET_CACHE);
    for (const u of Object.keys(ASSETS)) {
      try { if (!(await c.match(assetKey(u)))) { const r = await fetch(new Request(u, { cache: 'reload' })); if (r.ok) await assetPut(c, u, r); } } catch {}
    }
  })().finally(() => { warmP = null; });
  return warmP;
}
async function asset(e, path) {
  const req = e.request, cache = await caches.open(ASSET_CACHE);
  const hit = await cache.match(assetKey(path));
  if (hit) return await isolate(req, hit);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'basic' && !req.headers.has('range')) e.waitUntil(assetPut(cache, path, res.clone()).catch(() => {}));
    return await isolate(req, res);
  } catch {
    const any = await cache.match(new URL(path, self.location).href, { ignoreSearch: true });
    if (any) return await isolate(req, any);
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
  if (e.data && e.data.type === 'version' && e.ports[0]) e.ports[0].postMessage(VERSION);
  if (e.data && e.data.type === 'warm') e.waitUntil(warm());
  if (e.data && e.data.type === 'coi-status' && e.ports[0]) {
    const port = e.ports[0];
    e.waitUntil(coiDisabled().then(off => port.postMessage({ v: VERSION, inject: !off }), () => port.postMessage({ v: VERSION, inject: false })));
  }
  if (e.data && e.data.type === 'coi') {
    const off = !!e.data.off; if (off === coiOff) return; coiOff = off;
    e.waitUntil(caches.open(COI_CACHE).then(c => off ? c.put('coi-off', new Response('1')) : c.delete('coi-off')).catch(() => {}));
  }
});

const json = (body, extra) => new Response(JSON.stringify(body), {
  status: 200, headers: { 'Content-Type': 'application/json', ...extra }
});

async function trim(cache) {
  const keys = await cache.keys();
  if (keys.length > TEXT_LIMIT) for (const k of keys.slice(0, keys.length - TEXT_LIMIT)) await cache.delete(k);
}

async function bibleText(e) {
  const req = e.request;
  const cache = await caches.open(TEXT_CACHE);
  const hit = await cache.match(req.url, { ignoreVary: true });
  const net = fetch(req.url, { mode: 'cors', credentials: 'omit' }).then(async res => {
    if (res.ok) { await cache.put(req.url, res.clone()); trim(cache); return res; }
    if (res.status === 404) return json({}, { 'X-Bibley-Missing': '1' });
    return res;
  });
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  try { return await net; }
  catch { return json({ offline: true }, { 'X-Bibley-Offline': '1' }); }
}

async function words(e) {
  const req = e.request;
  const cache = await caches.open(WORDS_CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  const net = fetch(req).then(res => { if (res.ok && res.type === 'basic') cache.put(req, res.clone()); return res; });
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  try { return await net; }
  catch { return new Response('', { status: 504, statusText: 'Offline' }); }
}

async function fonts(req) {
  const cache = await caches.open(FONT_CACHE);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
    return res;
  } catch { return new Response('', { status: 200, headers: { 'Content-Type': 'text/css' } }); }
}

async function gemmaEngine(req) {
  const cache = await caches.open(GEMMA_ENGINE_CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  try { const res = await fetch(req); if (res.ok && res.type === 'basic') { const c = res.clone(); cache.put(req, c).catch(() => {}); } return res; }
  catch { return new Response('', { status: 504, statusText: 'Offline' }); }
}

// 10.11: on a very slow connection the app no longer waits for the network forever. When the page itself (navigation)
// takes longer than NAV_WAIT and a saved copy exists, the saved copy opens, and every file that page asks for
// comes from the same saved version (STALE holds its client id), so an old page never mixes with new bundles.
const NAV_WAIT = 3500;
const STALE = new Map();
function isAppPage(u) { try { const p = new URL(u).pathname, root = new URL('./', self.location).pathname; return p === root || p === root + 'index.html'; } catch { return false; } }
function staleClient(id) { const t = id && STALE.get(id); if (!t) return false; if (Date.now() - t > 120e3) { STALE.delete(id); return false; } return true; }
async function shell(e) {
  const req = e.request;
  const cache = await caches.open(SHELL_CACHE);
  if (req.mode !== 'navigate' && staleClient(e.clientId)) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return await isolate(req, hit);
  }
  if (req.mode === 'navigate' && isAppPage(req.url)) {
    const saved = await cache.match('./index.html');
    if (saved) {
      const net = (async () => {
        const pre = e.preloadResponse ? await e.preloadResponse : null;
        const res = pre || await fetch(req);
        if (res.ok && res.type === 'basic') { const c = res.clone(); e.waitUntil(cache.put('./index.html', c).catch(() => {})); }
        return res;
      })();
      const slow = new Promise(r => setTimeout(() => r(null), NAV_WAIT));
      let res = null;
      try { res = await Promise.race([net, slow]); } catch { res = null; }
      if (res) return await isolate(req, res);
      e.waitUntil(net.catch(() => {}));
      if (e.resultingClientId) { STALE.set(e.resultingClientId, Date.now()); if (STALE.size > 20) STALE.delete(STALE.keys().next().value); }
      return await isolate(req, saved);
    }
  }
  try {
    const pre = e.preloadResponse ? await e.preloadResponse : null;
    const res = pre || await fetch(req);
    // only the app page itself is kept as index.html: opening another file in the folder must not replace the offline app
    if (res.ok && res.type === 'basic') cache.put(req.mode === 'navigate' && isAppPage(req.url) ? './index.html' : req, res.clone());
    return await isolate(req, res);
  } catch {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return await isolate(req, hit);
    if (req.mode === 'navigate') return isolate(req, (await cache.match('./index.html')) || (await cache.match('./')));
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (TEXT_HOSTS.includes(url.hostname)) { e.respondWith(bibleText(e)); return; }
  if (FONT_HOSTS.includes(url.hostname)) { e.respondWith(fonts(req)); return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/api') return;
  if (!url.pathname.startsWith(new URL('./', self.location).pathname)) return;
  if (url.pathname.indexOf('/bibles/') >= 0) return;
  // 2026-12-31 videos (media/, e.g. the Settings guide) stream straight from the network: never precached or cached
  if (url.pathname.indexOf('/media/') >= 0) return;
  if (/\/data\/words\/[a-z0-9]+\.json$/.test(url.pathname)) { e.respondWith(words(e)); return; }
  if (/\/vector-(?:verses-\d\d|headings)\.bin$|\/vector-meta\.json$/.test(url.pathname)) return;
  if (url.pathname.indexOf('/vendor/wllama/') >= 0) { e.respondWith(gemmaEngine(req)); return; }
  { const ap = assetPath(url); if (ap) { e.respondWith(asset(e, ap)); return; } }
  e.respondWith(shell(e));
});

const PUSH_API = 'https://bibley-push.sites.tab.bot';
self.addEventListener('push', e => {
  let d = null;
  try { d = e.data ? e.data.json() : null; } catch (err) { d = null; }
  const show = m => self.registration.showNotification(m.title || 'Verse of the day', {
    body: m.body || 'Open Bibley for today\'s verse.', icon: './icons/icon-192.png', tag: m.tag || 'bibley-votd',
    data: { url: m.url || './', ref: m.ref || '' }
  });
  e.waitUntil(d && d.body ? show(d) : fetch(PUSH_API + '/today').then(r => r.json()).then(show).catch(() => show({})));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const data = e.notification.data || {};
  let url = new URL(data.url || './', self.registration.scope);
  if (url.origin !== self.location.origin) url = new URL('./' + url.search + url.hash, self.registration.scope);
  url = url.href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(w => w.url.startsWith(self.registration.scope));
    if (c) { if (data.ref) c.postMessage({ type: 'bibley-open-verse', ref: data.ref }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

