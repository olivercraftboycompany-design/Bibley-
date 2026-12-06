/* bibley-progress.js - Bibley 8.5 (2026-12-02): Reading progress.
   How much of the Bible you have read, counted by verses (31,102 in the 66-book Protestant canon, KJV verse counts;
   the Lost Books are not counted), with chapters out of 1,189, Old and New Testament and every book.
   8.5 (Oliver: "in a menu to mark books you have read outside of the app"): ticking lives in its own menu, Mark what I've read
   ("Add books, chapters or verses you read elsewhere"), reached from More and from the Reading progress screen.
   You can tick off what you have read: a whole book (the circle on its row), a chapter (tap it in the book's grid) or single
   verses (hold a chapter, or switch the grid to Verses). A chapter with some verses ticked counts as part read.
   What counts as read: everything Bibley already marked read, plus your own ticks on top.
     - "bibley_read_v1" {"<Book>-<chapter>": "YYYY-MM-DD"}: chapters marked read in the reader (Mark chapter read) and every
       chapter of a finished reading-plan day (bibley-features.js writes both there).
     - Reading-group days you marked done (Friends & groups, bibley-friends.js calls syncGroup when a group opens or a day is
       marked), for plans made of whole chapters. Kept here under g, since the server holds the marks.
     - Chapters you only opened (the recap's "chapters opened", bibley_daylog_v1) are not counted, but the screen offers to
       mark them read.
   Un-marking a chapter here also clears its reader mark (as the reader's own button does). Reset clears both.
   Stored: localStorage "bibley_progress_v1" {v:1, c:{"<Book>-<ch>": 1 | "<base64 verse bitset>"}, x:{"<Book>-<ch>": 1}
   (group chapters you un-marked), g:{"<group id>:<day>": ["<Book>-<ch>", ...]}, t} and "bibley_progress_prefs_v1" {on}
   (Settings > Study & notes > Reading progress, default on). Both sync with the account like every bibley_ key.
   Events: window "bibley:progress" after every change.
   API: window.BibleyProgress = { open(opts), close(), visible(), prefs(), setPrefs(p), stats(), chapter(b,c), setChapter(b,c,on),
   setBook(b,on), setVerses(b,c,bits), toggleVerse(b,c,v), reset(), syncGroup(id, plan, doneDays), renderCard(el), drawerRow(),
   icon, KEY } . ASCII only in this file. */
(() => {
  "use strict";
  if (window.BibleyProgress) return;
  const C = window.BibleyCore;
  if (!C) { console.warn("Bibley progress: reader bridge missing"); return; }
  const { BOOKS } = C;
  const K = "bibley_progress_v1", KP = "bibley_progress_prefs_v1", K_READ = "bibley_read_v1", K_LOG = "bibley_daylog_v1";
  // verses per chapter for the 66 books, from the bundled KJV (bibles/kjv.json.gz)
  const VC = "31,25,24,26,32,22,24,22,29,32,32,20,18,24,21,16,27,33,38,18,34,24,20,67,34,35,46,22,35,43,55,32,20,31,29,43,36,30,23,23,57,38,34,34,28,34,31,22,33,26|22,25,22,31,23,30,25,32,35,29,10,51,22,31,27,36,16,27,25,26,36,31,33,18,40,37,21,43,46,38,18,35,23,35,35,38,29,31,43,38|17,16,17,35,19,30,38,36,24,20,47,8,59,57,33,34,16,30,37,27,24,33,44,23,55,46,34|54,34,51,49,31,27,89,26,23,36,35,16,33,45,41,50,13,32,22,29,35,41,30,25,18,65,23,31,40,16,54,42,56,29,34,13|46,37,29,49,33,25,26,20,29,22,32,32,18,29,23,22,20,22,21,20,23,30,25,22,19,19,26,68,29,20,30,52,29,12|18,24,17,24,15,27,26,35,27,43,23,24,33,15,63,10,18,28,51,9,45,34,16,33|36,23,31,24,31,40,25,35,57,18,40,15,25,20,20,31,13,31,30,48,25|22,23,18,22|28,36,21,22,12,21,17,22,27,27,15,25,23,52,35,23,58,30,24,42,15,23,29,22,44,25,12,25,11,31,13|27,32,39,12,25,23,29,18,13,19,27,31,39,33,37,23,29,33,43,26,22,51,39,25|53,46,28,34,18,38,51,66,28,29,43,33,34,31,34,34,24,46,21,43,29,53|18,25,27,44,27,33,20,29,37,36,21,21,25,29,38,20,41,37,37,21,26,20,37,20,30|54,55,24,43,26,81,40,40,44,14,47,40,14,17,29,43,27,17,19,8,30,19,32,31,31,32,34,21,30|17,18,17,22,14,42,22,18,31,19,23,16,22,15,19,14,19,34,11,37,20,12,21,27,28,23,9,27,36,27,21,33,25,33,27,23|11,70,13,24,17,22,28,36,15,44|11,20,32,23,19,19,73,18,38,39,36,47,31|22,23,15,17,14,14,10,17,32,3|22,13,26,21,27,30,21,22,35,22,20,25,28,22,35,22,16,21,29,29,34,30,17,25,6,14,23,28,25,31,40,22,33,37,16,33,24,41,30,24,34,17|6,12,8,8,12,10,17,9,20,18,7,8,6,7,5,11,15,50,14,9,13,31,6,10,22,12,14,9,11,12,24,11,22,22,28,12,40,22,13,17,13,11,5,26,17,11,9,14,20,23,19,9,6,7,23,13,11,11,17,12,8,12,11,10,13,20,7,35,36,5,24,20,28,23,10,12,20,72,13,19,16,8,18,12,13,17,7,18,52,17,16,15,5,23,11,13,12,9,9,5,8,28,22,35,45,48,43,13,31,7,10,10,9,8,18,19,2,29,176,7,8,9,4,8,5,6,5,6,8,8,3,18,3,3,21,26,9,8,24,13,10,7,12,15,21,10,20,14,9,6|33,22,35,27,23,35,27,36,18,32,31,28,25,35,33,33,28,24,29,30,31,29,35,34,28,28,27,28,27,33,31|18,26,22,16,20,12,29,17,18,20,10,14|17,17,11,16,16,13,13,14|31,22,26,6,30,13,25,22,21,34,16,6,22,32,9,14,14,7,25,6,17,25,18,23,12,21,13,29,24,33,9,20,24,17,10,22,38,22,8,31,29,25,28,28,25,13,15,22,26,11,23,15,12,17,13,12,21,14,21,22,11,12,19,12,25,24|19,37,25,31,31,30,34,22,26,25,23,17,27,22,21,21,27,23,15,18,14,30,40,10,38,24,22,17,32,24,40,44,26,22,19,32,21,28,18,16,18,22,13,30,5,28,7,47,39,46,64,34|22,22,66,22,22|28,10,27,17,17,14,27,18,11,22,25,28,23,23,8,63,24,32,14,49,32,31,49,27,17,21,36,26,21,26,18,32,33,31,15,38,28,23,29,49,26,20,27,31,25,24,23,35|21,49,30,37,31,28,28,27,27,21,45,13|11,23,5,19,15,11,16,14,17,15,12,14,16,9|20,32,21|15,16,15,13,27,14,17,14,15|21|17,10,10,11|16,13,12,13,15,16,20|15,13,19|17,20,19|18,15,20|15,23|21,13,10,14,11,15,14,23,17,12,17,14,9,21|14,17,18,6|25,23,17,25,48,34,29,34,38,42,30,50,58,36,39,28,27,35,30,34,46,46,39,51,46,75,66,20|45,28,35,41,43,56,37,38,50,52,33,44,37,72,47,20|80,52,38,44,39,49,50,56,62,42,54,59,35,35,32,31,37,43,48,47,38,71,56,53|51,25,36,54,47,71,53,59,41,42,57,50,38,31,27,33,26,40,42,31,25|26,47,26,37,42,15,60,40,43,48,30,25,52,28,41,40,34,28,41,38,40,30,35,27,27,32,44,31|32,29,31,25,21,23,25,39,33,21,36,21,14,23,33,27|31,16,23,21,13,20,40,13,27,33,34,31,13,40,58,24|24,17,18,18,21,18,16,24,15,18,33,21,14|24,21,29,31,26,18|23,22,21,32,33,24|30,30,21,23|29,23,25,18|10,20,13,18,28|12,17,18|20,15,16,16,25,21|18,26,17,22|16,15,15|25|14,18,19,16,14,20,28,13,28,39,40,29,25|27,26,18,17,20|25,25,22,19,14|21,22,18|10,29,24,21,21|13|14|25|20,29,22,11,14,17,17,13,21,11,19,17,18,20,8,21,18,24,21,15,27,21".split("|").map(s => s.split(",").map(Number));
  const NB = 66, OT_N = 39;
  const BV = VC.map(a => a.reduce((x, y) => x + y, 0));
  const TOTAL_V = BV.reduce((x, y) => x + y, 0), TOTAL_C = VC.reduce((x, a) => x + a.length, 0);
  const OT_V = BV.slice(0, OT_N).reduce((x, y) => x + y, 0), NT_V = TOTAL_V - OT_V;
  const OT_C = VC.slice(0, OT_N).reduce((x, a) => x + a.length, 0), NT_C = TOTAL_C - OT_C;
  const chKey = (b, c) => BOOKS[b][0] + "-" + c;
  const KEYS = new Map(); for (let b = 0; b < NB; b++) for (let c = 1; c <= VC[b].length; c++) KEYS.set(chKey(b, c), [b, c]);

  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast("Couldn't save: storage is full"); return false; } };
  const obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const toast = (m, ms) => { if (typeof window.bibleyToast === "function") window.bibleyToast(m, ms); else { const F = window.BibleyFX; if (F && F.ui) F.ui.toast(m, ms); } };
  const pad = n => String(n).padStart(2, "0");
  const dayStr = (d = new Date()) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const bname = b => BOOKS[b][1] === "Psalm" ? "Psalms" : BOOKS[b][1];
  const chName = (b, c) => BOOKS[b][1] + " " + c;
  const fmt = n => n.toLocaleString("en-US");

  /* ---------- settings ---------- */
  const prefs = () => { const p = obj(load(KP, {})); return { on: p.on !== false }; };
  const visible = () => prefs().on;
  function setPrefs(patch) { const p = Object.assign(prefs(), patch || {}); save(KP, p); fire(); return p; }

  /* ---------- verse bitsets ---------- */
  function enc(bits) { const n = bits.length, by = new Uint8Array(Math.ceil(n / 8)); for (let i = 0; i < n; i++) if (bits[i]) by[i >> 3] |= 1 << (i & 7); let s = ""; by.forEach(x => { s += String.fromCharCode(x); }); return btoa(s); }
  function dec(str, n) { const bits = new Array(n).fill(0); try { const s = atob(str); for (let i = 0; i < n; i++) { const x = s.charCodeAt(i >> 3) || 0; if (x & (1 << (i & 7))) bits[i] = 1; } } catch (e) {} return bits; }

  /* ---------- data ---------- */
  function data() { const d = obj(load(K, {})); return { v: 1, c: obj(d.c), x: obj(d.x), g: obj(d.g) }; }
  function put(d) { d.v = 1; d.t = Date.now(); const ok = save(K, d); fire(); return ok; }
  let fireT = 0;
  function fire() { clearTimeout(fireT); fireT = setTimeout(() => { try { window.dispatchEvent(new CustomEvent("bibley:progress")); } catch (e) {} }, 0); }
  function snap() {
    const d = data(), read = obj(load(K_READ, {})), gs = new Set();
    Object.keys(d.g).forEach(id => { const a = d.g[id]; if (Array.isArray(a)) a.forEach(k => { if (KEYS.has(k)) gs.add(k); }); });
    return { d, read, gs };
  }
  // one chapter: {n: verses read, of: verses, full, part, bits?, src: "you" | "reader" | "group" | ""}
  function chState(s, b, c) {
    const k = chKey(b, c), of = VC[b][c - 1], m = s.d.c[k];
    if (m === 1) return { n: of, of, full: true, part: false, src: "you" };
    if (s.read[k]) return { n: of, of, full: true, part: false, src: "reader" };
    if (s.gs.has(k) && !s.d.x[k]) return { n: of, of, full: true, part: false, src: "group" };
    if (typeof m === "string") { const bits = dec(m, of); const n = bits.reduce((x, y) => x + y, 0); return { n, of, full: n >= of, part: n > 0 && n < of, bits, src: "you" }; }
    return { n: 0, of, full: false, part: false, src: "" };
  }
  function stats() {
    const s = snap(), books = [];
    let v = 0, ch = 0, part = 0, otV = 0, ntV = 0, otC = 0, ntC = 0;
    for (let b = 0; b < NB; b++) {
      let bv = 0, bc = 0, bp = 0;
      for (let c = 1; c <= VC[b].length; c++) { const x = chState(s, b, c); bv += x.n; if (x.full) bc++; else if (x.part) bp++; }
      books.push({ b, v: bv, of: BV[b], ch: bc, part: bp, chs: VC[b].length, pct: pct(bv, BV[b]) });
      v += bv; ch += bc; part += bp; if (b < OT_N) { otV += bv; otC += bc; } else { ntV += bv; ntC += bc; }
    }
    return { v, of: TOTAL_V, ch, chOf: TOTAL_C, part, pct: pct(v, TOTAL_V), ot: { v: otV, of: OT_V, ch: otC, chOf: OT_C, pct: pct(otV, OT_V) }, nt: { v: ntV, of: NT_V, ch: ntC, chOf: NT_C, pct: pct(ntV, NT_V) }, books };
  }
  // a percent that only says 100 when every verse is read, and never says 0 when something is
  function pct(n, of) { if (!of || n <= 0) return 0; if (n >= of) return 100; const p = n / of * 100; return p < 0.1 ? 0.1 : p > 99.9 ? 99.9 : Math.round(p * 10) / 10; }
  const pctText = p => (p === 0 || p === 100 ? String(p) : p >= 10 ? String(Math.min(99, Math.floor(p))) : String(p)) + "%";
  const pctWhole = p => (p === 0 || p === 100 ? p : p < 1 ? "<1" : Math.min(99, Math.round(p))) + "%";
  function chapter(b, c) { if (!VC[b] || !VC[b][c - 1]) return null; return chState(snap(), b, c); }

  /* ---------- changes ---------- */
  function clearReader(keys) { const rm = obj(load(K_READ, {})); let ch = false; keys.forEach(k => { if (rm[k]) { delete rm[k]; ch = true; } }); if (ch) save(K_READ, rm); }
  function applyChapter(s, b, c, on) {
    const k = chKey(b, c);
    if (on) { s.d.c[k] = 1; delete s.d.x[k]; }
    else { delete s.d.c[k]; if (s.gs.has(k)) s.d.x[k] = 1; else delete s.d.x[k]; }
    return k;
  }
  function setChapter(b, c, on) {
    if (!VC[b] || !VC[b][c - 1]) return false;
    const s = snap(), k = applyChapter(s, b, c, !!on); if (!on) clearReader([k]);
    return put(s.d);
  }
  function setBook(b, on) {
    if (!VC[b]) return false;
    const s = snap(), ks = [];
    for (let c = 1; c <= VC[b].length; c++) ks.push(applyChapter(s, b, c, !!on));
    if (!on) clearReader(ks);
    return put(s.d);
  }
  function setVerses(b, c, bits) {
    const of = VC[b] && VC[b][c - 1]; if (!of) return false;
    const arr = Array.from({ length: of }, (_, i) => bits[i] ? 1 : 0), n = arr.reduce((x, y) => x + y, 0);
    if (n >= of) return setChapter(b, c, true);
    if (n === 0) return setChapter(b, c, false);
    const s = snap(), k = chKey(b, c);
    s.d.c[k] = enc(arr); if (s.gs.has(k)) s.d.x[k] = 1; clearReader([k]);
    return put(s.d);
  }
  function toggleVerse(b, c, v) {
    const x = chapter(b, c); if (!x || v < 1 || v > x.of) return false;
    const bits = x.full ? new Array(x.of).fill(1) : (x.bits || new Array(x.of).fill(0));
    bits[v - 1] = bits[v - 1] ? 0 : 1; setVerses(b, c, bits); return !!bits[v - 1];
  }
  function reset() { clearReader(Object.keys(obj(load(K_READ, {})))); try { localStorage.removeItem(K); } catch (e) {} fire(); }

  /* ---------- reading groups (bibley-friends.js) ---------- */
  // a group day's reading as chapter keys: "Genesis 4", "Genesis 4-6" / "Genesis 4\u20136", "Genesis 50 \u2013 Exodus 2"; verse ranges are skipped
  function labelChapters(label, b0, c0) {
    const t = String(label || "").replace(/\s+/g, " ").trim(); if (!t || /:/.test(t)) return [];
    const book = s => { const n = s.trim(); let i = -1; try { i = C.findBookIndex ? C.findBookIndex(n) : -1; } catch (e) {} if (!(i >= 0 && i < NB)) i = BOOKS.findIndex(x => x[0].toLowerCase() === n.toLowerCase() || x[1].toLowerCase() === n.toLowerCase() || (x[1] === "Psalm" && /^psalms?$/i.test(n))); return i; };
    const out = [], add = (b, c) => { if (VC[b] && c >= 1 && c <= VC[b].length) out.push(chKey(b, c)); };
    let m = t.match(/^(.+?) (\d+) ?[\u2013\u2014-] ?(.+?) (\d+)$/);
    if (m && isNaN(+m[3])) { const a = book(m[1]), z = book(m[3]); if (a < 0 || z < a) return []; for (let b = a; b <= z; b++) { const from = b === a ? +m[2] : 1, to = b === z ? +m[4] : VC[b].length; for (let c = from; c <= to; c++) add(b, c); } return out; }
    m = t.match(/^(.+?) (\d+)(?: ?[\u2013\u2014-] ?(\d+))?$/);
    if (m) { const b = book(m[1]); if (b < 0) return []; const from = +m[2], to = m[3] ? +m[3] : from; if (to < from || to - from > 160) return []; for (let c = from; c <= to; c++) add(b, c); return out; }
    if (BOOKS[b0] && c0) { add(b0, c0); return out; }
    return [];
  }
  function syncGroup(id, plan, doneDays) {
    if (!id || !Array.isArray(plan)) return;
    const done = new Set((doneDays || []).map(Number)), d = data(), pre = String(id) + ":";
    let changed = false;
    plan.forEach(p => {
      const key = pre + p.day, have = Array.isArray(d.g[key]);
      if (done.has(+p.day)) { if (!have) { const ks = labelChapters(p.label, p.b, p.c); if (ks.length) { d.g[key] = ks; changed = true; } } }
      else if (have) { delete d.g[key]; changed = true; }
    });
    if (changed) put(d);
  }

  /* ---------- chapters only opened (recap's day log) ---------- */
  function openedNotRead() {
    const s = snap(), l = obj(load(K_LOG, {})), days = obj(l.d), set = new Set();
    Object.keys(days).forEach(day => { const dd = obj(days[day]); Object.keys(dd).forEach(dev => { const r = obj(dd[dev]); (Array.isArray(r.o) ? r.o : []).forEach(k => { if (KEYS.has(k)) set.add(k); }); }); });
    return [...set].filter(k => { const [b, c] = KEYS.get(k); const x = chState(s, b, c); return !x.full; }).sort((a, b) => { const A = KEYS.get(a), B = KEYS.get(b); return A[0] - B[0] || A[1] - B[1]; });
  }

  /* ---------- icons ---------- */
  const sv = d => '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const IC = {
    prog: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5H12z"/>'),
    back: sv('<path d="M14.5 6l-6 6 6 6"/>'), chev: sv('<path d="M9.5 6l6 6-6 6"/>'),
    check: sv('<path d="M5 12.5l4.2 4.2L19 7"/>'), book: sv('<path d="M4 5.5A2 2 0 0 1 6 3.5h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20.5V5.5"/>'),
    all: sv('<path d="M4 12.5l4 4L16.5 8"/><path d="M11.5 16.5L20 8"/>'), clear: sv('<path d="M6 6l12 12M18 6L6 18"/>')
  };
  const ring = (p, size, sw) => { const r = (size - sw) / 2, cx = size / 2, L = 2 * Math.PI * r, off = L * (1 - Math.min(100, p) / 100);
    return '<svg class="bpg-ring" viewBox="0 0 ' + size + " " + size + '" width="' + size + '" height="' + size + '" aria-hidden="true"><circle cx="' + cx + '" cy="' + cx + '" r="' + r + '" class="bpg-ring-bg" stroke-width="' + sw + '"/><circle cx="' + cx + '" cy="' + cx + '" r="' + r + '" class="bpg-ring-fg" stroke-width="' + sw + '" stroke-dasharray="' + L.toFixed(2) + '" stroke-dashoffset="' + off.toFixed(2) + '" transform="rotate(-90 ' + cx + " " + cx + ')"/></svg>'; };
  const bar = p => '<span class="bpg-bar"><i style="width:' + Math.min(100, p) + '%"></i></span>';
  const GROUPS = { law: "Law", history: "History", "history-nt": "History", poetry: "Poetry & Wisdom", prophets: "Prophets", gospels: "Gospels", letters: "Letters", prophecy: "Prophecy" };

  /* ---------- the screen ---------- */
  const FX = () => window.BibleyFX;
  const TITLE = "Reading progress", MARK_T = "Mark what I've read", MARK_S = "Add books, chapters or verses you read elsewhere";
  const view = { name: "home", tab: "ot", b: 0, c: 1, mode: "mark" };
  let root = null;
  const isOpen = () => { const f = FX(); return !!(root && root.isConnected && f && f.ui && f.ui.isOpen && f.ui.isOpen("progress")); };
  function open(opts) {
    const f = FX(); if (!f || !f.ui) return false;
    if (!visible()) { toast("Reading progress is off in Settings"); return false; }
    opts = opts || {};
    const a = C.panes && C.panes.a;
    view.name = "home"; view.tab = a && a.bookIdx >= OT_N ? "nt" : "ot";
    view.from = "mark"; if (opts.mark) view.name = "mark";
    if (opts.book != null && VC[opts.book]) { view.name = "book"; view.b = opts.book; view.tab = opts.book >= OT_N ? "nt" : "ot"; }
    if (opts.chapter && view.name === "book" && VC[view.b][opts.chapter - 1]) { view.name = "chapter"; view.c = opts.chapter; }
    f.ui.openSheet("progress", view.name === "home" ? TITLE : MARK_T, body => {
      root = document.createElement("div"); root.className = "bpg"; body.append(root); draw();
    });
    return true;
  }
  function close() { const f = FX(); if (isOpen() && f && f.ui) f.ui.closeSheet(); }
  function go(name, patch) { Object.assign(view, patch || {}, { name }); draw(); const sb = root && root.closest(".fx-sheet-body"); if (sb) sb.scrollTop = 0; }
  function draw() {
    if (!root || !root.isConnected) return;
    const tt = root.closest(".fx-sheet") && root.closest(".fx-sheet").querySelector(".fx-sheet-title"); if (tt) tt.textContent = view.name === "home" ? TITLE : MARK_T;
    if (view.name === "book") drawBook(); else if (view.name === "chapter") drawChapter(); else if (view.name === "mark") drawMark(); else drawHome();
  }
  function subhead(title, sub, backTo) {
    return '<div class="bpg-sub"><button type="button" class="bpg-back" data-back="' + backTo + '" aria-label="Back">' + IC.back + '</button><div class="bpg-sub-t"><b>' + esc(title) + "</b><small>" + esc(sub) + "</small></div></div>";
  }
  function wireBack() { const b = root.querySelector("[data-back]"); if (b) b.onclick = () => { const t = b.dataset.back; if (t === "book") go("book"); else if (t === "mark") go("mark"); else go("home"); }; }
  function stateClass(bv, of) { return bv >= of ? " st-full" : bv > 0 ? " st-part" : ""; }

  // the book list: on Reading progress it only shows (tap a book to mark it); in Mark what I've read each row has a circle
  function bookList(st, withChk) {
    let h = '<div class="fx-seg bpg-tabs" role="tablist"><button type="button" role="tab" data-tab="ot"' + (view.tab === "ot" ? ' class="on" aria-selected="true"' : "") + '>Old Testament</button><button type="button" role="tab" data-tab="nt"' + (view.tab === "nt" ? ' class="on" aria-selected="true"' : "") + ">New Testament</button></div>";
    h += '<div class="bpg-list' + (withChk ? "" : " bpg-ro") + '">';
    let last = "";
    st.books.forEach(x => {
      if ((view.tab === "ot") !== (x.b < OT_N)) return;
      const g = GROUPS[BOOKS[x.b][3]] || ""; if (g !== last) { last = g; h += '<div class="bpg-sec">' + esc(g) + "</div>"; }
      const full = x.v >= x.of;
      h += '<div class="bpg-book' + stateClass(x.v, x.of) + '">' +
        (withChk ? '<button type="button" class="bpg-chk" data-chk="' + x.b + '" role="checkbox" aria-checked="' + (full ? "true" : x.v ? "mixed" : "false") + '" aria-label="' + esc(bname(x.b)) + (full ? " read" : " not read") + '">' + IC.check + "</button>" : "") +
        '<button type="button" class="bpg-open" data-open="' + x.b + '"><span class="bpg-bn">' + esc(bname(x.b)) + "<small>" + (x.ch ? x.ch + " of " : "") + x.chs + (x.chs === 1 ? " chapter" : " chapters") + (x.part ? " \u00b7 " + x.part + " part" : "") + "</small></span>" +
        bar(x.pct) + '<span class="bpg-pct">' + pctWhole(x.pct) + "</span>" + IC.chev + "</button></div>";
    });
    return h + "</div>";
  }
  function wireList(st, redraw) {
    root.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { view.tab = b.dataset.tab; redraw(); });
    root.querySelectorAll("[data-open]").forEach(b => b.onclick = () => go("book", { b: +b.dataset.open, from: view.name === "home" ? "home" : "mark" }));
    root.querySelectorAll("[data-chk]").forEach(b => b.onclick = async () => {
      const bi = +b.dataset.chk, x = st.books[bi];
      if (x.v >= x.of) { if (x.chs > 1 && !(await bConfirm("Mark " + bname(bi) + " as not read?", { title: "Mark as not read?", okLabel: "Mark not read" }))) return; setBook(bi, false); toast(bname(bi) + " marked not read"); }
      else { setBook(bi, true); toast(bname(bi) + " marked read \u2713"); }
      const sb = root.closest(".fx-sheet-body"), y = sb ? sb.scrollTop : 0; redraw(); if (sb) sb.scrollTop = y;
    });
  }
  function drawHome() {
    const st = stats(), opened = openedNotRead();
    let h = '<div class="bpg-hero">' + '<div class="bpg-ring-box">' + ring(st.pct, 132, 11) + '<div class="bpg-ring-t"><b>' + pctText(st.pct) + "</b><small>read</small></div></div>" +
      '<div class="bpg-hero-t"><b>' + (st.pct >= 100 ? "You've read the whole Bible" : "of the Bible read") + "</b>" +
      "<span>" + fmt(st.ch) + " of " + fmt(st.chOf) + " chapters" + (st.part ? " \u00b7 " + st.part + " part read" : "") + "</span>" +
      "<span>" + fmt(st.v) + " of " + fmt(st.of) + " verses</span></div></div>";
    h += '<div class="bpg-tiles">' + [["ot", "Old Testament", st.ot], ["nt", "New Testament", st.nt]].map(([k, t, x]) =>
      '<button type="button" class="bpg-tile' + (view.tab === k ? " on" : "") + '" data-tab="' + k + '"><span class="bpg-tile-t">' + t + "</span><b>" + pctText(x.pct) + "</b>" + bar(x.pct) + "<small>" + fmt(x.ch) + " of " + fmt(x.chOf) + " chapters</small></button>").join("") + "</div>";
    h += '<button type="button" class="bpg-markbtn" data-a="mark"><span class="bpg-markbtn-ic">' + IC.check + '</span><span class="bpg-markbtn-t"><b>' + MARK_T + "</b><small>" + MARK_S + "</small></span>" + IC.chev + "</button>";
    if (opened.length) h += '<div class="bpg-opened"><span>You opened ' + opened.length + (opened.length === 1 ? " chapter" : " chapters") + " you haven't marked read.</span>" +
      '<button type="button" class="fx-btn small" data-a="opened">' + IC.check + "Mark read</button></div>";
    h += '<div class="bpg-sec bpg-sec-top">Books</div>' + bookList(st, false);
    h += '<button type="button" class="fx-muted bpg-foot" data-a="howpg" style="border:0;background:none;cursor:pointer;text-decoration:underline;font:inherit;padding:0">How progress is counted</button>';   // 10.0: explanation moved to Settings > Tips
    root.innerHTML = h;
    { const hb = root.querySelector('[data-a="howpg"]'); if (hb) hb.onclick = () => { if (window.BibleySettings && window.BibleySettings.openTip) window.BibleySettings.openTip("progress is counted"); }; }
    wireList(st, drawHome);
    root.querySelector('[data-a="mark"]').onclick = () => go("mark");
    const ob = root.querySelector('[data-a="opened"]');
    if (ob) ob.onclick = async () => {
      const list = openedNotRead(); if (!list.length) return;
      const names = list.slice(0, 8).map(k => { const [b, c] = KEYS.get(k); return chName(b, c); }).join(", ") + (list.length > 8 ? " and " + (list.length - 8) + " more" : "");
      if (!(await bConfirm(names, { title: "Mark these as read?", okLabel: "Mark read" }))) return;
      const s = snap(); list.forEach(k => { const [b, c] = KEYS.get(k); applyChapter(s, b, c, true); }); put(s.d);
      toast(list.length + (list.length === 1 ? " chapter" : " chapters") + " marked read \u2713"); drawHome();
    };
  }
  // Mark what I've read: reading done outside Bibley, a whole book, chapters or verses
  function drawMark() {
    const st = stats();
    let h = subhead("Read outside the app", MARK_S, "home");
    h += '<div class="bpg-mini">' + bar(st.pct) + "<span>" + pctText(st.pct) + " of the Bible read</span></div>";
    h += '<p class="bpg-hint">Tap the circle to mark a whole book. Tap a book to pick chapters or verses.</p>';
    h += bookList(st, true);
    root.innerHTML = h; wireBack();
    wireList(st, drawMark);
  }

  let pressT = 0, pressed = false;
  function drawBook() {
    const b = view.b, s = snap(), n = VC[b].length;
    let bv = 0, bc = 0, cells = "";
    for (let c = 1; c <= n; c++) {
      const x = chState(s, b, c); bv += x.n; if (x.full) bc++;
      const cls = x.full ? " st-full" : x.part ? " st-part" : "";
      cells += '<button type="button" class="bpg-cell' + cls + '" data-c="' + c + '"' + (x.part ? ' style="--pp:' + Math.round(x.n / x.of * 100) + '%"' : "") +
        ' aria-label="' + esc(chName(b, c)) + (x.full ? ", read" : x.part ? ", " + x.n + " of " + x.of + " verses" : ", not read") + '">' + c + "</button>";
    }
    const p = pct(bv, BV[b]);
    let h = subhead(bname(b), pctWhole(p) + " \u00b7 " + bc + " of " + n + (n === 1 ? " chapter" : " chapters"), view.from || "mark");
    h += '<div class="bpg-acts"><button type="button" class="fx-btn small" data-a="all">' + IC.all + "Mark all</button><button type=\"button\" class=\"fx-btn small\" data-a=\"clear\">" + IC.clear + "Clear</button></div>";
    h += '<div class="fx-seg bpg-mode" role="tablist" aria-label="What a tap does"><button type="button" data-mode="mark"' + (view.mode === "mark" ? ' class="on"' : "") + '>Chapters</button><button type="button" data-mode="verses"' + (view.mode === "verses" ? ' class="on"' : "") + ">Verses</button></div>";
    h += '<p class="bpg-hint">' + (view.mode === "verses" ? "Tap a chapter to pick the verses you've read." : "Tap a chapter to mark it read. Hold it to pick verses.") + "</p>";
    h += '<div class="bpg-grid">' + cells + "</div>";
    h += '<div class="bpg-legend"><span><i class="st-full"></i>Read</span><span><i class="st-part"></i>Part read</span><span><i></i>Not yet</span></div>';
    root.innerHTML = h; wireBack();
    root.querySelector('[data-a="all"]').onclick = () => { setBook(b, true); toast(bname(b) + " marked read \u2713"); drawBook(); };
    root.querySelector('[data-a="clear"]').onclick = async () => { if (bv && !(await bConfirm("Clear every mark in " + bname(b) + "?", { title: "Clear marks?", okLabel: "Clear", danger: true }))) return; setBook(b, false); drawBook(); };
    root.querySelectorAll("[data-mode]").forEach(x => x.onclick = () => { view.mode = x.dataset.mode; drawBook(); });
    root.querySelectorAll("[data-c]").forEach(el => {
      const c = +el.dataset.c;
      el.addEventListener("pointerdown", () => { pressed = false; clearTimeout(pressT); pressT = setTimeout(() => { pressed = true; try { navigator.vibrate && navigator.vibrate(12); } catch (e) {} go("chapter", { c }); }, 480); });
      ["pointerup", "pointerleave", "pointercancel"].forEach(ev => el.addEventListener(ev, () => clearTimeout(pressT)));
      el.addEventListener("contextmenu", e => e.preventDefault());
      el.onclick = () => {
        if (pressed) { pressed = false; return; }
        if (view.mode === "verses") { go("chapter", { c }); return; }
        const x = chapter(b, c); setChapter(b, c, !x.full);
        const sb = root.closest(".fx-sheet-body"), y = sb ? sb.scrollTop : 0; drawBook(); if (sb) sb.scrollTop = y;
      };
    });
  }
  function drawChapter() {
    const b = view.b, c = view.c, x = chapter(b, c);
    const bits = x.full ? new Array(x.of).fill(1) : (x.bits || new Array(x.of).fill(0));
    let cells = ""; for (let v = 1; v <= x.of; v++) cells += '<button type="button" class="bpg-cell bpg-v' + (bits[v - 1] ? " st-full" : "") + '" data-v="' + v + '" aria-pressed="' + (bits[v - 1] ? "true" : "false") + '" aria-label="Verse ' + v + '">' + v + "</button>";
    let h = subhead(chName(b, c), (x.full ? "Read \u00b7 " : x.n ? "Part read \u00b7 " : "") + x.n + " of " + x.of + " verses", "book");
    h += '<div class="bpg-acts"><button type="button" class="fx-btn small" data-a="all">' + IC.all + "Mark all</button><button type=\"button\" class=\"fx-btn small\" data-a=\"clear\">" + IC.clear + "Clear</button>" +
      '<button type="button" class="fx-btn small" data-a="read">' + IC.book + "Open</button></div>";
    h += '<p class="bpg-hint">Tap the verses you\'ve read.' + (x.src === "reader" ? " This chapter is marked read in the reader." : x.src === "group" ? " Marked done in a reading group." : "") + "</p>";
    h += '<div class="bpg-grid bpg-vgrid">' + cells + "</div>";
    root.innerHTML = h; wireBack();
    root.querySelector('[data-a="all"]').onclick = () => { setChapter(b, c, true); drawChapter(); };
    root.querySelector('[data-a="clear"]').onclick = () => { setChapter(b, c, false); drawChapter(); };
    root.querySelector('[data-a="read"]').onclick = () => { const f = FX(); if (f && f.ui && f.ui.jumpTo) f.ui.jumpTo(b, c); else { close(); C.goTo(b, c); } };
    root.querySelectorAll("[data-v]").forEach(el => el.onclick = () => {
      toggleVerse(b, c, +el.dataset.v);
      const sb = root.closest(".fx-sheet-body"), y = sb ? sb.scrollTop : 0; drawChapter(); if (sb) sb.scrollTop = y;
    });
  }

  /* ---------- small entry points ---------- */
  // a card for Today and Reading plans (bibley-features.js gives it a .pg-slot)
  function renderCard(el) {
    if (!el) return;
    if (!visible()) { el.remove(); return; }
    const st = stats();
    el.innerHTML = '<button type="button" class="bpg-card"><span class="bpg-card-ring">' + ring(st.pct, 44, 5) + "</span>" +
      '<span class="bpg-card-t"><b>' + pctText(st.pct) + " of the Bible read</b><small>" + fmt(st.ch) + " of " + fmt(st.chOf) + " chapters \u00b7 OT " + pctWhole(st.ot.pct) + " \u00b7 NT " + pctWhole(st.nt.pct) + "</small></span>" + IC.chev + "</button>";
    el.querySelector("button").onclick = () => open();
  }
  // a row at the top of the Books drawer's Old / New lists (bibley-nav.js)
  function drawerRow() {
    if (!visible()) return "";
    const st = stats();
    return '<button type="button" class="bpg-drow" data-a="bpg">' + '<span class="bpg-drow-ring">' + ring(st.pct, 30, 4) + "</span><span class=\"bpg-drow-t\"><b>Reading progress</b><small>" + pctText(st.pct) + " of the Bible \u00b7 " + fmt(st.ch) + " chapters</small></span>" + IC.chev + "</button>";
  }
  // which chapters of a book to show as read / part read in the Books drawer's chapter grid
  function bookMarks(b) { if (!visible() || !VC[b]) return null; const s = snap(), out = []; for (let c = 1; c <= VC[b].length; c++) { const x = chState(s, b, c); out.push(x.full ? 2 : x.part ? 1 : 0); } return out; }

  window.addEventListener("storage", e => { if (e.key === K || e.key === K_READ || e.key === KP) { fire(); if (isOpen()) draw(); } });

  const openMark = opts => open(Object.assign({ mark: true }, opts || {}));
  window.BibleyProgress = { open, openMark, MARK_T, MARK_S, close, isOpen, visible, prefs, setPrefs, stats, chapter, setChapter, setBook, setVerses, toggleVerse, reset, syncGroup, renderCard, drawerRow, bookMarks,
    icon: IC.prog, markIcon: IC.check, KEY: K, PREFS_KEY: KP, TOTAL_V, TOTAL_C, _test: { enc, dec, labelChapters, openedNotRead, VC } };
})();
