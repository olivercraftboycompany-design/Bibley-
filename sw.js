const VERSION = 'bibley-v115';
const SHELL_CACHE = 'bibley-shell-' + VERSION;
const LATE = new Set(['./theology/corpus-000.json', './theology/corpus-001.json', './theology/corpus-002.json', './theology/corpus-003.json', './theology/corpus-004.json', './theology/corpus-005.json', './theology/corpus-006.json', './theology/corpus-007.json', './bibley-maps-data.json']);
const TEXT_CACHE = 'bibley-chapters-v1';
const FONT_CACHE = 'bibley-fonts-v1';
const WORDS_CACHE = 'bibley-words-v1';
const TEXT_LIMIT = 1500;

const SHELL = [
  './', './index.html', './pwa.js', './bibley-safety.js', './bibley-features.js', './bibley-ai-worker.js', './bibley-theology-worker.js', './bibley-features.css', './bibley-progress.js', './bibley-progress.css', './bibley-planmaker.js', './bibley-planmaker.css', './bibley-memverse.js', './bibley-memverse.css', './bibley-recap-story.js', './bibley-recap-story.css', './bibley-notes.js', './bibley-notes.css', './bibley-studynb.js', './bibley-studynb.css', './bibley-writehelp.js', './bibley-writehelp.css', './bibley-device.js', './bibley-device.css', './bibley-settings.js', './bibley-settings.css', './bibley-nav.js', './bibley-nav.css', './bibley-ui16.css', './bibley-ai.js', './bibley-local-ai.js', './bibley-v3.js', './bibley-sync.js', './bibley-call.js', './bibley-memory.js', './bibley-call.css', './bibley-studio.js', './bibley-studio.css', './lostbooks.js', './lostbooks.css', './bibley-study.js', './bibley-wisdom.js', './bibley-wisdom.css', './bibley-scroll.js', './bibley-scroll.css', './bibley-sections.js', './bibley-sections.css', './bibley-focus.js', './bibley-focus.css', './bibley-reading.js', './bibley-reading.css', './bibley-theology.js', './theology/theology-bridge.mjs', './theology/retrieval.mjs', './theology/source-connector-v1.mjs', './theology/bibley-source-v1.contract.json', './theology/corpus.index.json', './theology/corpus-000.json', './theology/corpus-001.json', './theology/corpus-002.json', './theology/corpus-003.json', './theology/corpus-004.json', './theology/corpus-005.json', './theology/corpus-006.json', './theology/corpus-007.json', './sections.json', './manifest.json', './bibley-recap.js', './bibley-recap.css', './bibley-versefind.js', './bibley-versefind.css', './bibley-prophecy.js', './bibley-prophecy.css', './bibley-prophecies.json', './bibley-vsearch.js', './bibley-vsearch-worker.js', './bibley-mdedit.js', './bibley-writings.js', './bibley-writings.css', './bibley-share.js', './bibley-share.css', './bibley-fathers.js', './bibley-fathers.css', './bibley-maps.js', './bibley-maps.css', './bibley-maps-data.json', './bibley-friends.js', './bibley-friends.css', './bibley-explore.js', './bibley-studytools.js', './bibley-studytools.css', './bibley-desk.js', './bibley-desk.css', './bibley-narration.js', './bibley-voice.js', './bibley-drama.js', './bibley-drama.css', './bibley-voice.css', './bibley-voice-worker.js', './kokoro.web.js',
  './bibley-ten.js', './bibley-ten.css', './bibley-ten-worker.js', './bibley-legend.js', './bibley-refbox.js', './bibley-readpos.js', './bibley-split.js', './bibley-journal.js', './bibley-dict.js', './bibley-lexicon.js', './bibley-family.js', './bibley-stats.js', './bibley-calendar.js', './bibley-fasting.js', './bibley-tenwidgets.js', './bibley-hymns.js', './bibley-media.js', './bibley-wallpaper.js', './bibley-dockfit.js', './bibley-dockfit.css', './bibley-dialog.js', './bibley-dialog.css', './bibley-server.js', './bibley-move.js', './bibley-move.css', './bibley-cloud.js', './bibley-welcome.css', './bibley-appbg.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-192.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png'
];
SHELL.push('./bibley-deepstudy.js', './bibley-deepstudy.css');
SHELL.push('./bibley-words.js', './bibley-words.css');
SHELL.push('./bibley-scripture.js');
SHELL.push('./bibley-vpicker.js', './bibley-vpicker.css');
SHELL.push('./bibley-timepicker.js', './bibley-timepicker.css');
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
    await c.addAll(SHELL.filter(u => !LATE.has(u)).map(u => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keep = [SHELL_CACHE, TEXT_CACHE, FONT_CACHE, COI_CACHE, WORDS_CACHE];
    for (const k of await caches.keys()) if (k.startsWith('bibley-') && !keep.includes(k)) await caches.delete(k);
    try { const tc = await caches.open(TEXT_CACHE); for (const k of await tc.keys()) { try { if (NO_KEEP_HOSTS.includes(new URL(k.url).hostname)) await tc.delete(k); } catch {} } } catch {}
    if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.enable(); } catch {} }
    await self.clients.claim();
    warm();
  })());
});

let warmP = null;
function warm() {
  if (warmP) return warmP;
  warmP = (async () => {
    const c = await caches.open(SHELL_CACHE);
    for (const u of LATE) {
      try { if (!(await c.match(u))) { const r = await fetch(new Request(u, { cache: 'reload' })); if (r.ok) await c.put(u, r); } } catch {}
    }
  })().finally(() => { warmP = null; });
  return warmP;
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

async function shell(e) {
  const req = e.request;
  const cache = await caches.open(SHELL_CACHE);
  try {
    const pre = e.preloadResponse ? await e.preloadResponse : null;
    const res = pre || await fetch(req);
    if (res.ok && res.type === 'basic') cache.put(req.mode === 'navigate' ? './index.html' : req, res.clone());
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
  if (/\/data\/words\/[a-z0-9]+\.json$/.test(url.pathname)) { e.respondWith(words(e)); return; }
  if (/\/vs-(?:\d\d|sec)\.bin$|\/vs-meta\.json$/.test(url.pathname)) return;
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

