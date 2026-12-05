/* bibley-ten.js - Bibley 10.0 (2026-12-05): shared parts for the 10.0 screens (window.BibleyTen).
   - Full-screen screens (same look as Settings: back arrow, title, actions), one history entry each, so the phone's
     Back button and Esc close them.
   - A synced record store: every record keeps an `updated` time and a deleted record stays as a small tombstone
     ({id, deleted:true, updated}). The keys start with "bibley_", so the existing account sync (bibley-sync.js) carries
     them; its merge keeps the newest copy of each record (last write wins per entry), and the tombstone stops a deleted
     entry coming back from another device. Works offline; nothing here talks to the network.
   - The church year (computed for any year): Advent, Christmas, Epiphany, Lent, Holy Week, Easter, Pentecost and the
     seasons after Epiphany and Pentecost, plus the main feasts (Orthodox Easter on request).
   - A shared worker (bibley-ten-worker.js) for searching the big data files off the main thread.
   - Registries for More menu items and Today cards (bibley-nav.js / bibley-features.js / bibley-settings.js ask here).
   ASCII only in this file. */
(() => {
  "use strict";
  if (window.BibleyTen) return;
  const FX = window.BibleyFX, C = window.BibleyCore;
  if (!FX || !C || !FX.ui) { console.warn("Bibley 10: features missing"); return; }
  const ui = FX.ui, esc = ui.esc;
  const toast = (m, ms) => { try { ui.toast(m, ms); } catch (e) {} };
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast("Couldn't save: storage is full"); return false; } };
  const BOOKS = C.BOOKS;

  /* ---------- icons (line, 24 grid) ---------- */
  const sv = (d, s) => '<svg class="ui-ic" viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const IC = {
    back: sv('<path d="M14.5 6l-6 6 6 6"/>'), close: sv('<path d="M6 6l12 12M18 6L6 18"/>'), chev: sv('<path d="M9.5 6l6 6-6 6"/>', 18),
    left: sv('<path d="M14.5 6l-6 6 6 6"/>', 18), right: sv('<path d="M9.5 6l6 6-6 6"/>', 18), plus: sv('<path d="M12 5v14M5 12h14"/>'),
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'), trash: sv('<path d="M5 7h14M10 7V5h4v2M7 7l.8 12h8.4L17 7"/>'),
    edit: sv('<path d="M15 4.5l4.5 4.5L9 19.5H4.5V15z"/>'), book: sv('<path d="M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z"/><path d="M12 6.5v14"/>'),
    journal: sv('<path d="M6 3.5h11.5a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6z"/><path d="M6 3.5v17M9.5 8h6M9.5 11.5h6M9.5 15h3.5"/>'),
    cal: sv('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M7.5 13h2M11 13h2M14.5 13h2M7.5 16.5h2M11 16.5h2"/>'),
    fast: sv('<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5M10 2.5h4M12 2.5v3"/>'),
    dict: sv('<path d="M5 4.5h10.5a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z"/><path d="M5 16.5a3 3 0 0 1 3-3h10.5M9 8h6"/>'),
    lang: sv('<path d="M4 5.5h9M8.5 3.5v2M6 5.5c.5 3 2.5 5.5 5 6.5M11 5.5c-.5 3.5-3 6.5-6.5 8"/><path d="M12.5 20.5l4-9 4 9M14 17.5h5"/>'),
    tree: sv('<circle cx="12" cy="4.8" r="2"/><circle cx="6" cy="12" r="2"/><circle cx="18" cy="12" r="2"/><circle cx="6" cy="19.2" r="2"/><circle cx="18" cy="19.2" r="2"/><path d="M12 6.8v2.4M6 10V9.2h12V10M6 14v3.2M18 14v3.2"/>'),
    stats: sv('<path d="M4 20.5h16"/><rect x="5.5" y="12" width="3" height="6" rx=".8"/><rect x="10.5" y="7" width="3" height="11" rx=".8"/><rect x="15.5" y="3.5" width="3" height="14.5" rx=".8"/>'),
    phone: sv('<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/><path d="M9 8.5h6M9 11.5h6"/>'),
    music: sv('<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
    play: sv('<path d="M7.5 5v14l11-7z"/>'), pause: sv('<path d="M8 5v14M16 5v14"/>'), next: sv('<path d="M6 5.5v13l9-6.5zM18 5.5v13"/>'), prev: sv('<path d="M18 5.5v13l-9-6.5zM6 5.5v13"/>'),
    split: sv('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 4.5v15M14.5 9h3.5M14.5 12h3.5M14.5 15h2"/>'),
    flame: sv('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>'),
    star: sv('<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>'), bell: sv('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), tag: sv('<path d="M3.5 12.5V4.5h8l9 9-8 8z"/><circle cx="8" cy="8.5" r="1.3"/>'), link: sv('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
    share: sv('<path d="M12 15V3.5M8 7.5l4-4 4 4"/><path d="M5 12v7.5h14V12"/>'), download: sv('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19.5h14"/>'),
    sparkle: sv('<path d="M12 3.5l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8z"/>'), info: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.1"/>')
  };

  /* ---------- dates ---------- */
  const pad = n => String(n).padStart(2, "0");
  const dayStr = (d = new Date()) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const toDate = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const addDays = (s, n) => { const t = toDate(s); t.setDate(t.getDate() + n); return dayStr(t); };
  const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const fmtDay = (s, o) => { const d = toDate(s); o = o || {}; return (o.wd ? WD[d.getDay()].slice(0, o.wd === "short" ? 3 : 9) + ", " : "") + MONTHS[d.getMonth()].slice(0, o.short ? 3 : 9) + " " + d.getDate() + (o.year ? ", " + d.getFullYear() : ""); };
  const fmtTime = ms => { const d = new Date(ms); const h = d.getHours(); return (h % 12 || 12) + ":" + pad(d.getMinutes()) + (h < 12 ? " AM" : " PM"); };
  const dur = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? h + " h " + (m ? m + " min" : "") : m ? m + " min" : s + " s"; };

  /* ---------- the church year (Western; Orthodox Easter as an extra) ---------- */
  function easter(y) {   // Anonymous Gregorian algorithm (Meeus/Jones/Butcher)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return y + "-" + pad(mo) + "-" + pad(da);
  }
  function orthodoxEaster(y) {   // Julian computus (Meeus), shown on the Gregorian calendar (+13 days, 1900-2099)
    const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7, mo = Math.floor((d + e + 114) / 31), da = ((d + e + 114) % 31) + 1;
    return addDays(y + "-" + pad(mo) + "-" + pad(da), 13);
  }
  function adventSunday(y) { const d = toDate(y + "-11-27"); return addDays(dayStr(d), (7 - d.getDay()) % 7); }   // the Sunday on or after Nov 27
  const SEASON_COLOR = { advent: "#7b6cc2", christmas: "#e2c46b", epiphany: "#e2c46b", ordinary: "#6fa577", lent: "#8a5fa8", holy: "#b5524a", easter: "#efd98c", pentecost: "#d0573f" };
  const yearCache = {};
  function churchYear(y) {   // everything that touches calendar year y
    if (yearCache[y]) return yearCache[y];
    const E = easter(y), ash = addDays(E, -46), palm = addDays(E, -7), pent = addDays(E, 49), adv = adventSunday(y), advPrev = adventSunday(y - 1);
    const seasons = [
      { id: "christmas", name: "Christmas", from: (y - 1) + "-12-25", to: y + "-01-05", about: "The twelve days of Christmas, celebrating the birth of Jesus.", read: [42, 2] },
      { id: "epiphany", name: "Epiphany", from: y + "-01-06", to: y + "-01-06", about: "The wise men visit the Child: Christ shown to the nations.", read: [39, 2] },
      { id: "ordinary", name: "Season after Epiphany", from: y + "-01-07", to: addDays(ash, -1), about: "Ordinary time: Jesus' baptism, first signs and teaching.", read: [42, 4] },
      { id: "lent", name: "Lent", from: ash, to: addDays(palm, -1), about: "Forty days of prayer, fasting and repentance before Easter.", read: [39, 4] },
      { id: "holy", name: "Holy Week", from: palm, to: addDays(E, -1), about: "Palm Sunday to Holy Saturday: the last week of Jesus' life.", read: [42, 19] },
      { id: "easter", name: "Easter", from: E, to: addDays(pent, -1), about: "Fifty days celebrating the resurrection.", read: [42, 24] },
      { id: "pentecost", name: "Pentecost", from: pent, to: pent, about: "The Holy Spirit comes on the church.", read: [43, 2] },
      { id: "ordinary", name: "Season after Pentecost", from: addDays(pent, 1), to: addDays(adv, -1), about: "Ordinary time: growing in faith and discipleship.", read: [39, 13] },
      { id: "advent", name: "Advent", from: adv, to: y + "-12-24", about: "Four weeks of waiting and preparing for Christmas.", read: [22, 9] },
      { id: "christmas", name: "Christmas", from: y + "-12-25", to: (y + 1) + "-01-05", about: "The twelve days of Christmas, celebrating the birth of Jesus.", read: [41, 2] }
    ];
    const feasts = [
      [y + "-01-06", "Epiphany"], [addDays(ash, 0), "Ash Wednesday"], [palm, "Palm Sunday"], [addDays(E, -3), "Maundy Thursday"], [addDays(E, -2), "Good Friday"],
      [E, "Easter Sunday"], [addDays(E, 39), "Ascension Day"], [pent, "Pentecost"], [addDays(pent, 7), "Trinity Sunday"], [y + "-11-01", "All Saints' Day"],
      [addDays(adv, -7), "Christ the King"], [adv, "First Sunday of Advent"], [addDays(adv, 7), "Second Sunday of Advent"], [addDays(adv, 14), "Third Sunday of Advent"],
      [addDays(adv, 21), "Fourth Sunday of Advent"], [y + "-12-24", "Christmas Eve"], [y + "-12-25", "Christmas Day"]
    ].map(([day, name]) => ({ day, name }));
    void advPrev;
    return (yearCache[y] = { easter: E, orthodox: orthodoxEaster(y), seasons, feasts });
  }
  function seasonOn(day) {
    const y = +day.slice(0, 4);
    for (const yy of [y, y + 1]) { const s = churchYear(yy).seasons.find(x => day >= x.from && day <= x.to); if (s) return Object.assign({ color: SEASON_COLOR[s.id] }, s); }
    return null;
  }
  function feastsOn(day, o) {
    const y = +day.slice(0, 4), cy = churchYear(y), out = cy.feasts.filter(f => f.day === day).map(f => f.name);
    if (o && o.orthodox && cy.orthodox === day && cy.orthodox !== cy.easter) out.push("Orthodox Easter");
    return out;
  }
  function nextFeast(day, o) {   // the next feast or season start after `day` (looks up to 400 days ahead)
    const y = +day.slice(0, 4); let best = null;
    [y, y + 1].forEach(yy => { const cy = churchYear(yy);
      cy.feasts.forEach(f => { if (f.day > day && (!best || f.day < best.day)) best = { day: f.day, name: f.name }; });
      if (o && o.orthodox && cy.orthodox > day && cy.orthodox !== cy.easter && (!best || cy.orthodox < best.day)) best = { day: cy.orthodox, name: "Orthodox Easter" }; });
    return best;
  }

  /* ---------- synced record store (last write wins per record, tombstones) ---------- */
  const uid = p => (p || "r") + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const TOMB_DAYS = 400;
  function store(key, evName) {
    const raw = () => { const v = load(key, {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
    const fire = () => { try { window.dispatchEvent(new CustomEvent(evName || ("bibley:" + key))); } catch (e) {} };
    const api = {
      key,
      raw,
      list: () => Object.values(raw()).filter(x => x && !x.deleted && x.id),
      get: id => { const x = raw()[id]; return x && !x.deleted ? x : null; },
      put(rec) {
        const all = raw(), now = Date.now();
        // the stamp must move forward even when two saves land in the same millisecond, so the newest edit always wins
        const prev = rec.id && all[rec.id];
        const r = Object.assign({}, rec, { id: rec.id || uid(key.slice(7, 8)), updated: Math.max(now, prev && prev.updated ? prev.updated + 1 : 0) });
        if (!r.created) r.created = (prev && prev.created) || now;
        all[r.id] = r; if (save(key, all)) fire(); return r;
      },
      del(id) {
        const all = raw(); if (!all[id]) return;
        all[id] = { id, deleted: true, updated: Math.max(Date.now(), (all[id].updated || 0) + 1) };
        // tombstones older than ~13 months are forgotten (every device has synced by then)
        const cut = Date.now() - TOMB_DAYS * 864e5; Object.keys(all).forEach(k => { const x = all[k]; if (x && x.deleted && x.updated < cut) delete all[k]; });
        if (save(key, all)) fire();
      },
      on(fn) { const h = () => fn(); window.addEventListener(evName || ("bibley:" + key), h); const s = e => { if (e.detail && e.detail.keys && e.detail.keys.includes(key)) fn(); }; window.addEventListener("bibley-sync-pulled", s); return () => { window.removeEventListener(evName || ("bibley:" + key), h); window.removeEventListener("bibley-sync-pulled", s); }; }
    };
    return api;
  }
  // small settings object (one key, merged by field; synced)
  function prefs(key, def) {
    return { get: () => Object.assign({}, def, load(key, {})), set: patch => { const v = Object.assign(load(key, {}), patch, { updated: Date.now() }); save(key, v); return v; } };
  }

  /* ---------- verse references ---------- */
  const bookName = b => BOOKS[b] ? (BOOKS[b][1] === "Psalm" ? "Psalms" : BOOKS[b][1]) : "";
  const refOf = (b, c, v, v2) => (BOOKS[b] ? (BOOKS[b][1]) : "?") + " " + c + (v ? ":" + v + (v2 && v2 !== v ? "\u2013" + v2 : "") : "");
  // "John 3:16", "1 Cor 13:4-7", "Ps 23" -> {b, c, v, v2} (null when it isn't a reference)
  function parseRef(t) {
    const m = String(t || "").trim().match(/^((?:[1-3]\s?)?[A-Za-z][A-Za-z .]*?)\s*(\d{1,3})(?:\s*[:.]\s*(\d{1,3})(?:\s*[-\u2013]\s*(\d{1,3}))?)?$/);
    if (!m) return null;
    let b = -1; try { b = C.findBookIndex(m[1].replace(/\.$/, "").trim()); } catch (e) {}
    if (b < 0 || !BOOKS[b]) return null;
    const c = +m[2]; if (c < 1 || c > BOOKS[b][2]) return null;
    return { b, c, v: m[3] ? +m[3] : 0, v2: m[4] ? +m[4] : (m[3] ? +m[3] : 0) };
  }
  // references inside free text -> escaped HTML with tappable references
  const REF_RX = /\b((?:[1-3]\s?)?(?:Genesis|Gen|Exodus|Exod?|Leviticus|Lev|Numbers|Num|Deuteronomy|Deut|Joshua|Josh|Judges|Judg|Ruth|Samuel|Sam|Kings|Kgs|Chronicles|Chron|Chr|Ezra|Nehemiah|Neh|Esther|Esth|Job|Psalms?|Ps|Proverbs|Prov|Ecclesiastes|Eccl|Song of Solomon|Song|Isaiah|Isa|Jeremiah|Jer|Lamentations|Lam|Ezekiel|Ezek|Daniel|Dan|Hosea|Hos|Joel|Amos|Obadiah|Obad|Jonah|Micah|Mic|Nahum|Nah|Habakkuk|Hab|Zephaniah|Zeph|Haggai|Hag|Zechariah|Zech|Malachi|Mal|Matthew|Matt|Mt|Mark|Mk|Luke|Lk|John|Jn|Acts|Romans|Rom|Corinthians|Cor|Galatians|Gal|Ephesians|Eph|Philippians|Phil|Colossians|Col|Thessalonians|Thess|Timothy|Tim|Titus|Philemon|Phlm|Hebrews|Heb|James|Jas|Peter|Pet|Jude|Revelation|Rev)\.?\s\d{1,3}(?::\d{1,3}(?:[-\u2013]\d{1,3})?)?)/g;
  function linkRefs(text) {
    const s = String(text == null ? "" : text); let out = "", i = 0; REF_RX.lastIndex = 0; let m;
    while ((m = REF_RX.exec(s))) { const r = parseRef(m[1]); out += esc(s.slice(i, m.index)); out += r ? '<a href="#" class="bt-ref" data-ref="' + r.b + "," + r.c + "," + r.v + "," + r.v2 + '">' + esc(m[1]) + "</a>" : esc(m[1]); i = m.index + m[1].length; }
    return out + esc(s.slice(i));
  }
  function wireRefs(el) {
    el.querySelectorAll("a.bt-ref").forEach(a => a.onclick = e => { e.preventDefault(); const [b, c, v, v2] = a.dataset.ref.split(",").map(Number); go(b, c, v, v2); });
  }
  function go(b, c, v, v2) {
    const vs = v && v2 && v2 > v ? Array.from({ length: Math.min(v2 - v + 1, 60) }, (_, i) => v + i) : null;
    closeAll(() => { try { FX.jumpToVerse(b, c, v || null, vs); } catch (e) { C.goTo(b, c); } });
  }

  /* ---------- lazy JSON + the shared worker ---------- */
  const jsonCache = {};
  function getJSON(url) {
    if (!jsonCache[url]) jsonCache[url] = fetch(url).then(r => r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))).catch(e => { delete jsonCache[url]; throw e; });
    return jsonCache[url];
  }
  let wk = null, wkId = 0; const wkWait = {};
  function work(type, args) {
    if (!wk) {
      try { wk = new Worker("bibley-ten-worker.js"); } catch (e) { return Promise.reject(e); }
      wk.onmessage = e => { const m = e.data || {}, p = wkWait[m.id]; if (!p) return; delete wkWait[m.id]; if (m.error) p.rej(new Error(m.error)); else p.res(m.result); };
      wk.onerror = e => { Object.keys(wkWait).forEach(k => { wkWait[k].rej(new Error(e.message || "worker error")); delete wkWait[k]; }); };
    }
    const id = ++wkId;
    return new Promise((res, rej) => { wkWait[id] = { res, rej }; wk.postMessage({ id, type, args: args || {} }); });
  }

  /* ---------- full-screen screens ---------- */
  const stack = [];
  function closeOverlays(then, keepSearch) {
    // a bottom sheet or Settings may hold a history entry: let it go first
    const sh = document.querySelector(".fx-sheet.open");
    if (sh) { let done = false; const fin = () => { if (done) return; done = true; window.removeEventListener("popstate", fin); setTimeout(then, 20); }; window.addEventListener("popstate", fin); setTimeout(fin, 420); try { ui.closeSheet(); } catch (e) { fin(); } return; }
    if (!keepSearch && document.querySelector(".bn-search.open")) { let done = false; const fin = () => { if (done) return; done = true; window.removeEventListener("popstate", fin); const x = document.querySelector(".bn-search.open"); if (x) x.classList.remove("open"); setTimeout(() => closeOverlays(then), 20); }; window.addEventListener("popstate", fin); setTimeout(fin, 420); try { history.back(); } catch (e) { fin(); } return; }
    const st = document.querySelector(".bs-root.open");
    if (st && window.BibleySettings && window.BibleySettings.close) { window.BibleySettings.close(then); return; }
    try { C.closeDrawer(); C.closeAi(); } catch (e) {}
    then();
  }
  function screen(o) {
    // o: {id, title, render(body, scr), actions:[{ic,label,act}], onClose, wide}
    const open = () => {
      const el = document.createElement("section");
      el.className = "bt-root" + (o.cls ? " " + o.cls : ""); el.dataset.screen = o.id; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", o.title);
      el.innerHTML = '<div class="bt-head"><button type="button" class="bt-hb bt-back" aria-label="Back">' + IC.back + '</button><div class="bt-title"></div><div class="bt-acts"></div></div><div class="bt-body"></div>';
      document.body.appendChild(el);
      const scr = { el, id: o.id, body: el.querySelector(".bt-body"), head: el.querySelector(".bt-head"), onClose: o.onClose || null,
        title(t) { el.querySelector(".bt-title").textContent = t; },
        actions(list) { const a = el.querySelector(".bt-acts"); a.innerHTML = ""; (list || []).forEach(x => { const b = document.createElement("button"); b.type = "button"; b.className = "bt-hb"; b.setAttribute("aria-label", x.label); b.title = x.label; b.innerHTML = x.ic; b.onclick = x.act; a.appendChild(b); }); },
        rerender() { const y = scr.body.scrollTop; scr.body.innerHTML = ""; o.render(scr.body, scr); scr.body.scrollTop = y; },
        close: () => back() };
      scr.title(o.title); scr.actions(o.actions);
      el.querySelector(".bt-back").onclick = () => back();
      stack.push(scr);
      try { history.pushState({ bibleyTen: stack.length }, ""); } catch (e) {}
      o.render(scr.body, scr);
      requestAnimationFrame(() => el.classList.add("open"));
      if (o.after) o.after(scr);
      return scr;
    };
    if (!stack.length) { let s = null; closeOverlays(() => { s = open(); }, true); return s; }
    return open();
  }
  function dropTop() {
    const s = stack.pop(); if (!s) return;
    try { s.onClose && s.onClose(); } catch (e) {}
    s.el.classList.remove("open"); setTimeout(() => s.el.remove(), 260);
  }
  function back() { if (!stack.length) return; try { history.back(); } catch (e) { dropTop(); } }
  window.addEventListener("popstate", e => {
    const n = e.state && e.state.bibleyTen ? e.state.bibleyTen : 0;
    while (stack.length > n) dropTop();
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && stack.length && !document.querySelector(".fx-sheet.open")) back(); });
  function closeAll(then) {
    const n = stack.length;
    if (!n) { closeOverlays(then || (() => {})); return; }
    let done = false; const fin = () => { if (done) return; done = true; window.removeEventListener("popstate", onp); if (then) setTimeout(then, 30); };
    const onp = () => { if (!stack.length) fin(); }; window.addEventListener("popstate", onp); setTimeout(() => { while (stack.length) dropTop(); fin(); }, 500);
    try { history.go(-n); } catch (e) { while (stack.length) dropTop(); fin(); }
  }
  const isOpen = id => stack.some(s => s.id === id);
  const top = () => stack[stack.length - 1] || null;

  /* ---------- small UI builders ---------- */
  const h = html => { const t = document.createElement("template"); t.innerHTML = String(html).trim(); return t.content.firstElementChild; };
  const seg = (name, val, opts) => '<div class="fx-seg bt-seg" data-seg="' + name + '">' + opts.map(([v, l]) => '<button type="button" data-v="' + esc(v) + '" class="' + (String(v) === String(val) ? "on" : "") + '">' + l + "</button>").join("") + "</div>";
  function wireSeg(el, fn) { el.querySelectorAll("[data-seg]").forEach(sg => sg.querySelectorAll("button").forEach(b => b.onclick = () => { sg.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); fn(sg.dataset.seg, b.dataset.v); })); }
  const empty = (ic, t, s) => '<div class="bt-empty">' + (ic || "") + "<b>" + esc(t) + "</b>" + (s ? "<span>" + esc(s) + "</span>" : "") + "</div>";
  // a long task broken into slices so no main-thread task runs 100 ms or more
  function chunked(items, fn, size) {
    size = size || 400; let i = 0;
    return new Promise(res => { const step = () => { const end = Math.min(items.length, i + size); for (; i < end; i++) fn(items[i], i); if (i < items.length) setTimeout(step, 0); else res(); }; step(); });
  }

  /* ---------- registries: More menu items and Today cards ---------- */
  const MENU = [], TODAY = [];
  const menu = () => MENU.filter(m => !m.show || m.show()).map(m => [m.k, m.ic, typeof m.label === "function" ? m.label() : m.label]);
  function menuGo(k) { const m = MENU.find(x => x.k === k); if (m) { m.go(); return true; } return false; }
  function addMenu(item) { if (!MENU.some(m => m.k === item.k)) MENU.push(item); }
  function addToday(card) { if (!TODAY.some(c => c.key === card.key)) TODAY.push(card); }
  function renderToday(body) {
    TODAY.forEach(c => { try { if (c.show && !c.show()) return; const el = document.createElement("div"); el.className = "bt-tcard"; el.dataset.tcard = c.key; body.appendChild(el); c.render(el); } catch (e) { console.warn("Today card " + c.key, e); } });
  }
  const todayNames = () => { const o = {}; TODAY.forEach(c => o[c.key] = c.name); return o; };

  /* ---------- the native app bridge (Android app), feature-detected ---------- */
  const NAT = () => { const n = window.BibleyDeviceNative; return n && typeof n.state === "function" ? n : null; };
  const nativeHas = fn => { const n = NAT(); return !!(n && typeof n[fn] === "function"); };

  window.BibleyTen = {
    version: "10.0", IC, sv, esc, h, toast, load, save, uid,
    dates: { pad, dayStr, toDate, addDays, diffDays, fmtDay, fmtTime, dur, MONTHS, WD },
    church: { easter, orthodoxEaster, churchYear, seasonOn, feastsOn, nextFeast, adventSunday, COLORS: SEASON_COLOR },
    store, prefs, refOf, bookName, parseRef, linkRefs, wireRefs, go, getJSON, work, chunked,
    screen, back, closeAll, isOpen, top, seg, wireSeg, empty,
    addMenu, menu, menuGo, addToday, renderToday, todayNames, NAT, nativeHas,
    _test: { stack: () => stack.length }
  };
})();
