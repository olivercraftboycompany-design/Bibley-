/* Bibley service worker.
   Bump VERSION whenever index.html / pwa.js / bibley-features.* / icons change so phones pick up the update.
   - App shell: precached, served network-first (so a new version always wins when online).
   - Bible chapters from the text APIs: cache-first + refresh in the background
     (stale-while-revalidate), kept across versions in their own cache, so every
     chapter you've opened works offline.
   - Accounts & Cloud Sync (/api/...) is never cached: always straight to the network.
   - AI requests (POST) are never touched, and neither are the On-Device AI downloads
     (jsDelivr, Hugging Face, GitHub): other sites are only handled for Bible text and fonts.
   - Daily verse push: shows the verse sent by bibley-push.sites.tab.bot; tapping opens Bibley at that verse.
   - v8.8 cross-origin isolation (the coi-serviceworker technique, folded in here instead of a second service worker):
     GitHub Pages can't send headers, so Bibley's own pages and worker scripts get
       Cross-Origin-Opener-Policy: same-origin  and  Cross-Origin-Embedder-Policy: credentialless
     added on the way out. That makes the page crossOriginIsolated (SharedArrayBuffer), so Bibley 3.0's llama.cpp engine can use
     several threads. "credentialless" (not "require-corp") keeps cross-origin fonts, Bible text APIs, sync / friends / share
     backends, jsDelivr and Hugging Face working (they are CORS requests, or no-cors requests sent without cookies).
     Browsers without credentialless (Safari) simply ignore it and the engine runs single-threaded. Skipped inside the Android
     app's WebView, which then also runs single-threaded: pwa.js tells this worker when the page runs in the app (window.AndroidApp,
     UA "; wv)" or "OliverApp/") and the choice is kept in the "bibley-coi-v1" cache; the worker's own UA is checked too.
     Takes effect from the next page load that this worker controls. v8.9.1: the page (the boot script at the top of
     index.html) asks this worker {type:'coi-status'} whether it adds the headers, and if so reloads itself once, so
     multi-threading turns on during the first visit / right after an update instead of on the next launch.
   - v8.9.1: install caches the app itself; the large data files (theology corpus, map data) are cached right after the
     worker takes over (LATE), so a first visit gets its worker - and multi-threading - a few seconds sooner. */
const VERSION = 'bibley-v115';   // comment cleanup in index.html only (v114: 10.10.20 new AI voice + approved sources (v111: 10.10.19 realistic loader: leather cover, page stack, spine shading, curling leaves, light rays (v110: 10.10.18 Bibley loader: book opens, page turns, cross glows (index.html renderLoading) (v109: 10.10.17 bottom bar keeps your order, no reshuffle by taps (bibley-dockfit.js) (v108: 10.10.16 thin side lines everywhere (no thick left bars) (v107: 10.10.15 Bibley Xeon: a third Bibley Cloud pick ("bcl", Bibley's own small AI on Lightning, Cloud 3.0 backs it up) (v106: 10.10.14 The Potter's Wheel as a hub: one row per group, each group on its own screen (bibley-settings.js/.css) (v105: 10.10.13 Books search: one results card, tabs + bookmarks hidden while typing (bibley-nav.js/.css) (v104: 10.10.12 Bibley-styled time picker for every time field (bibley-timepicker.js/.css) (v103: 10.10.11 ESV back, keyless via bolls.life, + GNTD, AUV, WPNT, TS2009, LXXE, SPE, LBP, in-app translation picker (bibley-vpicker.js/.css) (v102: 10.10.10 bolls.life translations back, ESV key option removed (v101: 10.10.9 Scripture integrity: Psalm titles, speaker headings, Selah, spacing, pilcrows, T4T markup, editions, omitted verses (bibles/*.json.gz x block) (v100: 10.10.8 In this verse follows each translation's numbering (data/words/versemap.json, morph.json), TR 1894 label, Deut 6:5 + G1722 fixes (v99: 10.10.7 AI answers as JSON: Scripture text from bundled Bibles only (bibley-scripture.js) (v98: 10.10.6 privacy: Privacy page data map, memory switch (off when signed out), public AI backups get only the question, neutral audience, scoped-token switch for Supabase (off) (v97: 10.10.5 Bibley Cloud security (server persona only, off-topic replies, per-network daily cap; bibley-cloud.js ip_cap note) (v96: 10.10.4 licensing: copyrighted bolls.life translations removed, only public-domain / openly licensed Bible text is cached (bolls.life + labs.bible.org out of TEXT_HOSTS, old copies purged), ESV only via the reader's key (v95: 10.10.3 AI quotes checked against bundled Bibles: check only for exact words, neutral reference chips, made-up verses/books flagged, Unchecked AI answer label (v94: 10.10.2 chat text is plain text, saved/AI turns sanitised, quote-safe escaping, meta CSP (v93: 10.10.1 crisis response first in every AI mode (bibley-safety.js) (v92: 10.10 Phase 2 step 5: In this verse - Hebrew / Greek words of each verse (bibley-words.js/.css, data/words/*.json in WORDS_CACHE) (v91: 10.9.1 The Potter's Wheel: every customization in one Settings page (bibley-settings.js/.css, More > App, bibley-nav.js) (v90: 10.9 Phase 2 step 4: one reference box (bibley-refbox.js), each translation keeps its place + back to the verse (bibley-readpos.js), grouped More menu, reading fixes (v89: 10.8.6 chat-style answers: reply first, then Scripture / Interpretation / For your life; labels in any form, verse ranges, muted chips only in Scripture (v88: 10.8.5 Today cards spaced, faint text and Lost Books card readable on sepia / light (v87: 10.8.4 settings cards no longer touch (v86: 10.8.3 Phase 2 progress banner in What's new (v85: 10.8.2 more space between chat messages (v84: 10.8.1 flat answer parts, no thick side bar) (v83: 10.8 dependable answers: questions reach the right Bibley 3.0 handler (bibley-v3.js, bibley-local-ai.js), honest offline saves, cited answers (v82: 10.7 instant read-aloud: recorded BSB / WEB narration streamed from GitHub releases (bibley-narration.js; the mp3s are not cached here) + Bibley Voice pre-warm of the first phrase (bibley-voice.js) (v81: 10.6 read-aloud starts at once (bibley-voice.js warm-up + short first phrase, bibley-drama.js no wait on the AI) (v80: 10.5 Dramatized Audio Bible (bibley-drama.js/.css, bibley-voice.js per-line voices) + Call Bibley fix in the Android app (bibley-call.js/.css)) (v79: 10.4 Original manuscripts in Compare translations: Hebrew (WLC) + Greek (Byzantine) in the version pickers, tap a word for its full Strong's dictionary card (bibley-deepstudy.js/.css, index.html) (v78: 10.3 Deep study: compare Hebrew/Greek manuscripts with English, word by word (bibley-deepstudy.js/.css) (v77: 10.2.1 sign-in keys made on the phone (bibley-server.js, bibley-sync.js, bibley-move.js, bibley-settings.js/.css) (v76: 10.2 welcome screen for everyone (custom greeting, colours, length, music), new-user quick tour (bibley-tour.js), Tester app backgrounds (bibley-appbg.js), AI picker: Offline / Bibley Cloud 3.0 + 4.0 / Bibley API (v75: 10.1 other devices switch by themselves + welcome screen after moving (bibley-welcome.js/.css) (v74: 10.1 own server on Cloudflare: Move my account, backups, Cloud AI limits, admin (bibley-server.js, bibley-move.js/.css, bibley-cloud.js) (v73: 10.0.2 in-app dialogs instead of native confirm/alert/prompt (bibley-dialog.js/.css) (v72: 10.0.1 fit on screen (bibley-dockfit.js/.css) (v71: 10.0 (+ smarter Bibley 3.0 chat: conversation and Bible people, merged from 9.9.2 v70) (journal, calendar + church year, fasting, progress, dictionary, Hebrew & Greek, family tree, wallpapers, lock-screen media controls, widget data: bibley-ten*.js/.css, bibley-*.js below; the dictionary ed-*.json is cached when first opened, not here) (v69: 9.9.1 relabel (v68: 9.9.1, first labeled 10.0) Advent plan + Bibley Voice (bibley-voice.js/.css, bibley-voice-worker.js, kokoro.web.js) (v67: 9.9 Liquid glass look removed (v66: 9.8 Liquid glass look) (v65: 9.7 Readers can share writings (bibley-share.js/.css, bibley-writings.js) (v64: 9.6 Make your own plan (bibley-planmaker.js/.css) (v63: 9.5 Prophecy Finder (bibley-prophecy.js/.css + bibley-prophecies.json) (v62: 9.4 Qwen pick (v61: 9.3 Cloud AI default everywhere, Groq/Gemini main+backup (v60: 9.2 Cloud AI switch)))))))))))))))))))))))))))))))
// v70 (main):   // 9.9.2: 9.0 Bibley 3.0 conversation + Theographic Bible people (b3-people.json, b3-router-v9.json) merged onto 9.9.1 (v69: 9.9.1 relabel (v68: 9.9.1, first labeled 10.0) Advent plan + Bibley Voice (bibley-voice.js/.css, bibley-voice-worker.js, kokoro.web.js) (v67: 9.9 Liquid glass look removed (v66: 9.8 Liquid glass look) (v65: 9.7 Readers can share writings (bibley-share.js/.css, bibley-writings.js) (v64: 9.6 Make your own plan (bibley-planmaker.js/.css) (v63: 9.5 Prophecy Finder (bibley-prophecy.js/.css + bibley-prophecies.json) (v62: 9.4 Qwen pick (v61: 9.3 Cloud AI default everywhere, Groq/Gemini main+backup (v60: 9.2 Cloud AI switch)))
// prev:   // 9.1 Bibley 4.0 (Qwen3 1.7B, picked by the user, weights from Hugging Face cached by the engines, not here) (v57 was 9.0 Smart verse search: Bibley Search finds verses by meaning (bibley-vsearch.js + worker; its model and vs-*.bin data are cached by the worker in "vsearch-v1", not here) (v56 was 8.9.1 multi-threading turns on by itself on the first visit / after an update (one quiet reload, see index.html) (v55 was 8.9 Memory verses: flashcards with spaced repetition (bibley-memverse.js/.css) (v54 was 8.8 llama.cpp engine for Bibley 3.0 + COOP/COEP for multi-threading (v53 was 8.7.1 Bibley 3.0 only (Bibley Agents), model in a Web Worker, Lite default on small devices (v52 was 8.7 Bibley 3.0 model (v51 was 8.6.1 fits Samsung DeX / wide windows (v50 was 8.6 Recap: Year, story, share image; More menu scrolls (v49 was 8.5 reading progress (v48 was 8.4.1 share links for writings (v47 was 8.4 writing helper + proverb maker (v46 was 8.3.1 study tools as tiles in the verse sheet (v45 was 8.3 Aquinas's Catena Aurea on the Gospels)))))))))))
// 9.0 branch history: v58 9.0 build 2 Theographic people data, v57 9.0 Bibley 3.0 conversation
const SHELL_CACHE = 'bibley-shell-' + VERSION;
// v8.9.1: big data files cached after activation instead of during install (they're only read on demand)
const LATE = new Set(['./theology/corpus-000.json', './theology/corpus-001.json', './theology/corpus-002.json', './theology/corpus-003.json', './theology/corpus-004.json', './theology/corpus-005.json', './theology/corpus-006.json', './theology/corpus-007.json', './bibley-maps-data.json']);
const TEXT_CACHE = 'bibley-chapters-v1';   // NOT versioned: keeps his read chapters across app updates
const FONT_CACHE = 'bibley-fonts-v1';
const WORDS_CACHE = 'bibley-words-v1';   // 10.10: data/words/<book>.json (Hebrew / Greek words), cached when first opened, kept across updates
const TEXT_LIMIT = 1500;                    // chapters kept (oldest trimmed)

const SHELL = [
  './', './index.html', './pwa.js', './bibley-safety.js', './bibley-features.js', './bibley-ai-worker.js', './bibley-theology-worker.js', './bibley-features.css', './bibley-progress.js', './bibley-progress.css', './bibley-planmaker.js', './bibley-planmaker.css', './bibley-memverse.js', './bibley-memverse.css', './bibley-recap-story.js', './bibley-recap-story.css', './bibley-notes.js', './bibley-notes.css', './bibley-studynb.js', './bibley-studynb.css', './bibley-writehelp.js', './bibley-writehelp.css', './bibley-device.js', './bibley-device.css', './bibley-settings.js', './bibley-settings.css', './bibley-nav.js', './bibley-nav.css', './bibley-ui16.css', './bibley-ai.js', './bibley-local-ai.js', './bibley-v3.js', './bibley-sync.js', './bibley-call.js', './bibley-memory.js', './bibley-call.css', './bibley-studio.js', './bibley-studio.css', './lostbooks.js', './lostbooks.css', './bibley-study.js', './bibley-wisdom.js', './bibley-wisdom.css', './bibley-scroll.js', './bibley-scroll.css', './bibley-sections.js', './bibley-sections.css', './bibley-focus.js', './bibley-focus.css', './bibley-reading.js', './bibley-reading.css', './bibley-theology.js', './theology/theology-bridge.mjs', './theology/retrieval.mjs', './theology/source-connector-v1.mjs', './theology/bibley-source-v1.contract.json', './theology/corpus.index.json', './theology/corpus-000.json', './theology/corpus-001.json', './theology/corpus-002.json', './theology/corpus-003.json', './theology/corpus-004.json', './theology/corpus-005.json', './theology/corpus-006.json', './theology/corpus-007.json', './sections.json', './manifest.json', './bibley-recap.js', './bibley-recap.css', './bibley-versefind.js', './bibley-versefind.css', './bibley-prophecy.js', './bibley-prophecy.css', './bibley-prophecies.json', './bibley-vsearch.js', './bibley-vsearch-worker.js', './bibley-mdedit.js', './bibley-writings.js', './bibley-writings.css', './bibley-share.js', './bibley-share.css', './bibley-fathers.js', './bibley-fathers.css', './bibley-maps.js', './bibley-maps.css', './bibley-maps-data.json', './bibley-friends.js', './bibley-friends.css', './bibley-explore.js', './bibley-studytools.js', './bibley-studytools.css', './bibley-desk.js', './bibley-desk.css', './bibley-narration.js', './bibley-voice.js', './bibley-drama.js', './bibley-drama.css', './bibley-voice.css', './bibley-voice-worker.js', './kokoro.web.js',
  './bibley-ten.js', './bibley-ten.css', './bibley-ten-worker.js', './bibley-legend.js', './bibley-refbox.js', './bibley-readpos.js', './bibley-split.js', './bibley-journal.js', './bibley-dict.js', './bibley-lexicon.js', './bibley-family.js', './bibley-stats.js', './bibley-calendar.js', './bibley-fasting.js', './bibley-tenwidgets.js', './bibley-hymns.js', './bibley-media.js', './bibley-wallpaper.js', './bibley-dockfit.js', './bibley-dockfit.css', './bibley-dialog.js', './bibley-dialog.css', './bibley-server.js', './bibley-move.js', './bibley-move.css', './bibley-cloud.js', './bibley-welcome.css', './bibley-appbg.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-192.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png'
];
SHELL.push('./bibley-deepstudy.js', './bibley-deepstudy.css');
SHELL.push('./bibley-words.js', './bibley-words.css');   // 10.10 In this verse (the per-book data/words/*.json files are NOT precached: see WORDS_CACHE)
SHELL.push('./bibley-scripture.js');   // 10.10.7 structured AI answers: reference checks with real chapter / verse counts
SHELL.push('./bibley-vpicker.js', './bibley-vpicker.css');   // 10.10.11 in-app translation picker
SHELL.push('./bibley-timepicker.js', './bibley-timepicker.css');   // 10.10.12 Bibley-styled time picker
// Bible text sources whose GET responses are kept on the device.
// 10.10.10: bolls.life is back (as before 10.10.4). labs.bible.org (NET) and api.esv.org are still left out, and old
// NET / ESV copies are purged on activate. 10.10.11: the ESV and seven more English texts read from bolls.life (kept as opened).
const TEXT_HOSTS = ['bible-api.com', 'bolls.life', 'bible.helloao.org'];
const NO_KEEP_HOSTS = ['labs.bible.org', 'api.esv.org'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

// v8.8: COOP / COEP on Bibley's own documents and worker scripts (see the note at the top).
const COI = !/; wv\)|OliverApp\//.test((self.navigator && self.navigator.userAgent) || '');
const COI_CACHE = 'bibley-coi-v1';   // holds "coi-off" when the page said it runs inside the Android app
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
    // 10.10.4: drop any NET / ESV chapters an older version kept from the chapter cache (10.10.10: bolls.life copies are kept)
    try { const tc = await caches.open(TEXT_CACHE); for (const k of await tc.keys()) { try { if (NO_KEEP_HOSTS.includes(new URL(k.url).hostname)) await tc.delete(k); } catch {} } } catch {}
    if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.enable(); } catch {} }
    await self.clients.claim();
    warm();   // not awaited: activation (and the page's reload into isolation) doesn't wait for the big files
  })());
});

// v8.9.1: cache the LATE files that aren't cached yet (also asked for by pwa.js with {type:'warm'}, which keeps the worker alive).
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
  if (e.data && e.data.type === 'warm') e.waitUntil(warm());   // v8.9.1
  // v8.9.1: does this worker add the isolation headers to the page's next load? (index.html's boot script asks before reloading)
  if (e.data && e.data.type === 'coi-status' && e.ports[0]) {
    const port = e.ports[0];
    e.waitUntil(coiDisabled().then(off => port.postMessage({ v: VERSION, inject: !off }), () => port.postMessage({ v: VERSION, inject: false })));
  }
  if (e.data && e.data.type === 'coi') {   // v8.8: { type: 'coi', off: true } from pwa.js inside the Android app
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

// Bible text: answer from the device if we have it, refresh it quietly in the background.
async function bibleText(e) {
  const req = e.request;
  const cache = await caches.open(TEXT_CACHE);
  const hit = await cache.match(req.url, { ignoreVary: true });
  const net = fetch(req.url, { mode: 'cors', credentials: 'omit' }).then(async res => {
    if (res.ok) { await cache.put(req.url, res.clone()); trim(cache); return res; }
    // A chapter this translation doesn't have (OEB, Cherokee NT-only, Hebrew OT-only...).
    // Hand the page a quiet marker instead of a red 404 in the console; the page turns
    // it back into its normal "isn't included in this version" message.
    if (res.status === 404) return json({}, { 'X-Bibley-Missing': '1' });
    return res;
  });
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  try { return await net; }
  catch { return json({ offline: true }, { 'X-Bibley-Offline': '1' }); }
}

// 10.10: a book's Hebrew / Greek words. Answer from the device when we have them (so a book opened once works offline) and
// refresh quietly in the background; a missing book is a 404 the page explains, never cached.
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
  if (req.method !== 'GET') return;                       // AI calls etc. go straight to the network
  const url = new URL(req.url);
  if (TEXT_HOSTS.includes(url.hostname)) { e.respondWith(bibleText(e)); return; }
  if (FONT_HOSTS.includes(url.hostname)) { e.respondWith(fonts(req)); return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/api') return;   // v6.8 Accounts & Cloud Sync: network only, never cached
  if (!url.pathname.startsWith(new URL('./', self.location).pathname)) return;
  if (url.pathname.indexOf('/bibles/') >= 0) return;    // offline JSON Bibles: the page keeps them in IndexedDB itself
  if (/\/data\/words\/[a-z0-9]+\.json$/.test(url.pathname)) { e.respondWith(words(e)); return; }   // 10.10 In this verse
  if (/\/vs-(?:\d\d|sec)\.bin$|\/vs-meta\.json$/.test(url.pathname)) return;   // 9.0 Bibley Search data: its worker keeps it in "vsearch-v1" itself (never doubled into the app cache)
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
  // The push service links to the GitHub Pages copy; keep the tap inside this copy of Bibley.
  if (url.origin !== self.location.origin) url = new URL('./' + url.search + url.hash, self.registration.scope);
  url = url.href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(w => w.url.startsWith(self.registration.scope));
    if (c) { if (data.ref) c.postMessage({ type: 'bibley-open-verse', ref: data.ref }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

