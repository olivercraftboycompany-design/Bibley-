/* bibley-memverse.js - Bibley 8.9 Memory verses (2026-12-02).
   Flashcards with spaced repetition: each verse comes back right before you'd forget it.
   - Add: tap a verse (or several) in the reader, then Memorize in the verse bar.
   - Open: More (three dots) > Memory verses, the "due today" card on Today and in Reading plans,
     or Settings > Study & notes > Memory verses.
   - Review: the reference is shown, you recall the verse, tap to check, then grade Again / Hard / Good / Easy.
     Each button shows when the verse comes back. Practice modes: Flashcard, First letters,
     Fill in (more words hidden as you learn it) and Type it (forgiving check: case, punctuation and
     small typos are ignored).
   - Scheduling: SM-2 style (the scheduler is window.BibleyMemSched, pure functions, unit-tested):
     new cards go through 1 min and 10 min learning steps, then 1 day (Good) or 4 days (Easy);
     reviewed cards grow by their ease (start 2.5, min 1.3); a lapse relearns in 10 min and keeps 20% of
     the interval. Day intervals fall due at local midnight, so "due today" means any time today.
   - Text: shown in the reader's current translation through BibleyCore.getChapter, with KJV as the
     fallback and the text saved when the verse was added as the last resort (offline).
   Stored (localStorage, synced by bibley-sync.js like every bibley_ key, and in backups):
     "bibley_memverses_v1" = { v:1, cards:{ id:{ id, ref, b, c, vs:[..], ver, text, added, due, state, step,
        ivl, ease, reps, lapses, last, del } }, log:{ "YYYY-MM-DD": reviews }, imported }
       (a removed card keeps a tombstone {del: time} so a sync merge can't bring it back)
     "bibley_memverses_prefs_v1" = { on (default true), goal (0 = off), mode, tr ("reader" | "added") }
   The v4 Memorize list ("bibley_memorize_v1") is read once and copied in as new cards; that key is
   never changed. With the switch off, the verse bar's Memorize opens the v4 Memorize sheet as before.
   ASCII only in this file (symbols are written as escapes). */
(function () {
  "use strict";

  /* =====================================================================
     1. SCHEDULER (no DOM; window.BibleyMemSched)
     ===================================================================== */
  var SCHED = (function () {
    var MIN = 60000, DAY = 86400000;
    var LEARN = [1, 10], RELEARN = 10, EASE0 = 2.5, EASE_MIN = 1.3, MAX_IVL = 3650, MASTERED = 21;
    function dayStart(t) { var d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
    function addDays(t, n) { var d = new Date(dayStart(t)); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); }
    function endOfDay(t) { return addDays(t, 1) - 1; }
    function daysBetween(a, b) { return Math.round((dayStart(b) - dayStart(a)) / DAY); }
    function dayKey(t) { var d = new Date(t); return d.getFullYear() + "-" + (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate(); }
    function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    // +-5% (at least 1 day once the interval is 7+ days), the same for the same card and repetition
    function fuzz(ivl, seed) {
      if (ivl < 3) return ivl;
      var span = Math.max(ivl >= 7 ? 1 : 0, Math.round(ivl * 0.05));
      if (!span) return ivl;
      return ivl + (hash(seed) % (2 * span + 1)) - span;
    }
    function fresh(now, id) { return { id: id || "", state: "new", step: 0, ivl: 0, ease: EASE0, reps: 0, lapses: 0, due: now, last: 0 }; }
    function clampIvl(n) { return Math.max(1, Math.min(MAX_IVL, Math.round(n))); }
    function copy(c) { var o = {}; for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) o[k] = Array.isArray(c[k]) ? c[k].slice() : c[k]; return o; }
    function graduate(c, now, ivl) { c.state = "review"; c.step = 0; c.ivl = ivl; c.due = addDays(now, ivl); return c; }
    // the four outcomes for a card graded now: [again, hard, good, easy]
    function options(card, now) {
      var c0 = copy(card); if (!c0.state) c0.state = "new"; if (!(c0.ease > 0)) c0.ease = EASE0;
      var out = [1, 2, 3, 4].map(function () { var c = copy(c0); c.reps = (c0.reps || 0) + 1; c.last = now; return c; });
      var st = c0.state, step = c0.step || 0;
      if (st === "new" || st === "learn") {
        var a = out[0], h = out[1], g = out[2], e = out[3];
        a.state = "learn"; a.step = 0; a.due = now + LEARN[0] * MIN;
        h.state = "learn"; h.step = step; h.due = now + (step === 0 ? Math.round((LEARN[0] + LEARN[1]) / 2) : LEARN[Math.min(step, LEARN.length - 1)] * 1.5) * MIN;
        if (step + 1 < LEARN.length) { g.state = "learn"; g.step = step + 1; g.due = now + LEARN[step + 1] * MIN; }
        else graduate(g, now, 1);
        e.ease = c0.ease + 0.15; graduate(e, now, 4);
      } else if (st === "relearn") {
        var ivl0 = clampIvl(c0.ivl || 1);
        out[0].due = now + RELEARN * MIN; out[0].step = 0;
        out[1].due = now + Math.round(RELEARN * 1.5) * MIN;
        graduate(out[2], now, ivl0);
        graduate(out[3], now, clampIvl(ivl0 + 1));
      } else { // review
        var ivl = Math.max(1, c0.ivl || 1), el = c0.last ? Math.max(0, daysBetween(c0.last, now)) : ivl;
        var late = Math.max(0, el - ivl), early = el < ivl;
        var ag = out[0]; ag.lapses = (c0.lapses || 0) + 1; ag.ease = Math.max(EASE_MIN, c0.ease - 0.2); ag.state = "relearn"; ag.step = 0;
        ag.ivl = clampIvl(ivl * 0.2); ag.due = now + RELEARN * MIN;
        var hd = out[1]; hd.ease = Math.max(EASE_MIN, c0.ease - 0.15);
        var gd = out[2], ez = out[3]; ez.ease = c0.ease + 0.15;
        var nh, ng, ne;
        if (early) { // reviewed before it was due: grow only by the part of the interval that has passed
          var f = Math.max(el, 1) / ivl;
          nh = ivl; ng = Math.max(ivl, ivl + (ivl * c0.ease - ivl) * f); ne = Math.max(ng + 1, ivl + (ivl * c0.ease * 1.3 - ivl) * f);
        } else {
          nh = Math.max(ivl + 1, ivl * 1.2 + late / 4);
          ng = Math.max(ivl + 1, (ivl + late / 2) * c0.ease);
          ne = Math.max(ng + 1, (ivl + late) * c0.ease * 1.3);
        }
        nh = clampIvl(fuzz(clampIvl(nh), card.id + "h" + c0.reps));
        ng = clampIvl(fuzz(clampIvl(ng), card.id + "g" + c0.reps)); if (ng <= nh && ng < MAX_IVL) ng = nh + 1;
        ne = clampIvl(fuzz(clampIvl(ne), card.id + "e" + c0.reps)); if (ne <= ng && ne < MAX_IVL) ne = ng + 1;
        graduate(hd, now, Math.min(nh, MAX_IVL)); graduate(gd, now, Math.min(ng, MAX_IVL)); graduate(ez, now, Math.min(ne, MAX_IVL));
      }
      return out;
    }
    function grade(card, g, now) { return options(card, now)[Math.max(1, Math.min(4, g | 0)) - 1]; }
    // "1m", "10m", "1d", "4d", "3.2mo", "1.4y"
    function label(card, now) {
      var ms = card.due - now;
      if (card.state === "review") {
        var d = card.ivl;
        if (d < 30) return d + "d";
        if (d < 365) return (Math.round(d / 30 * 10) / 10).toString().replace(/\.0$/, "") + "mo";
        return (Math.round(d / 365 * 10) / 10).toString().replace(/\.0$/, "") + "y";
      }
      if (ms < 3600000) return Math.max(1, Math.round(ms / MIN)) + "m";
      if (ms < DAY) return Math.round(ms / 3600000) + "h";
      return Math.round(ms / DAY) + "d";
    }
    function labels(card, now) { return options(card, now).map(function (c) { return label(c, now); }); }
    // due today = any time before the end of today (new cards are due from the moment they're added)
    function isDueToday(card, now) { return !card.del && card.due <= endOfDay(now); }
    function kind(card) { return card.state === "review" ? (card.ivl >= MASTERED ? "mastered" : "learned") : (card.state === "new" ? "new" : "learning"); }
    return { options: options, grade: grade, label: label, labels: labels, isDueToday: isDueToday, kind: kind, fresh: fresh,
      dayStart: dayStart, addDays: addDays, endOfDay: endOfDay, daysBetween: daysBetween, dayKey: dayKey,
      MIN: MIN, DAY: DAY, LEARN: LEARN, RELEARN: RELEARN, EASE0: EASE0, EASE_MIN: EASE_MIN, MAX_IVL: MAX_IVL, MASTERED: MASTERED };
  })();

  /* =====================================================================
     2. TEXT HELPERS (no DOM; exposed for tests)
     ===================================================================== */
  var TXT = (function () {
    function words(t) { return String(t || "").trim().split(/\s+/).filter(Boolean); }
    function norm(w) {
      var s = String(w || "").toLowerCase();
      try { s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
      return s.replace(/[\u2019\u2018'`]/g, "").replace(/[^a-z0-9\u00c0-\u024f]+/g, "");
    }
    // words of a text for comparing: lower case, no punctuation; "&" counts as "and"
    function toks(t) { return words(String(t || "").replace(/&/g, " and ").replace(/[\u2014\u2013-]+/g, " ")).map(norm).filter(Boolean); }
    function close1(a, b) { // edit distance <= 1 (one typo) for longer words
      if (a === b) return true;
      if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
      var i = 0, j = 0, e = 0;
      while (i < a.length && j < b.length) {
        if (a[i] === b[j]) { i++; j++; continue; }
        if (++e > 1) return false;
        if (a.length > b.length) i++; else if (b.length > a.length) j++; else { if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; continue; } i++; j++; }
      }
      return e + (a.length - i) + (b.length - j) <= 1;
    }
    // forgiving comparison: words in order (longest common subsequence), case / punctuation ignored, one typo allowed per long word
    function compare(target, typed) {
      var T = toks(target), Y = toks(typed), m = T.length, n = Y.length;
      var dp = []; for (var i = 0; i <= m; i++) dp.push(new Uint16Array(n + 1));
      for (i = m - 1; i >= 0; i--) for (var j = n - 1; j >= 0; j--) dp[i][j] = close1(T[i], Y[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      var ok = []; for (i = 0; i < m; i++) ok.push(false);
      i = 0; j = 0;
      while (i < m && j < n) { if (close1(T[i], Y[j])) { ok[i] = true; i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
      var hit = ok.filter(Boolean).length, extra = Math.max(0, n - hit);
      var pct = m ? Math.max(0, Math.round(100 * (hit - extra * 0.5) / m)) : 0;
      return { pct: Math.min(100, pct), ok: ok, hit: hit, total: m, extra: extra };
    }
    // the grade a typed score suggests: 1 again, 2 hard, 3 good, 4 easy
    function suggest(pct) { return pct >= 100 ? 4 : pct >= 90 ? 3 : pct >= 70 ? 2 : 1; }
    // "For God so loved" -> "F G s l"
    function firstLetters(t) {
      return words(t).map(function (w) {
        var m = w.match(/^([^A-Za-z0-9\u00c0-\u024f]*)([A-Za-z0-9\u00c0-\u024f])[A-Za-z0-9\u00c0-\u024f'\u2019-]*([\s\S]*)$/);
        return m ? m[1] + m[2] + m[3].replace(/[A-Za-z0-9\u00c0-\u024f]/g, "") : w;
      }).join(" ");
    }
    // the order words disappear in Fill in: the same for the same verse, each step hides more
    function hideOrder(n, seed) {
      var s = 0, k; seed = String(seed || "x"); for (k = 0; k < seed.length; k++) s = (s * 31 + seed.charCodeAt(k)) >>> 0;
      s = s || 1; var r = function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
      var idx = []; for (k = 0; k < n; k++) idx.push(k);
      for (k = n - 1; k > 0; k--) { var j = Math.floor(r() * (k + 1)), x = idx[k]; idx[k] = idx[j]; idx[j] = x; }
      return idx;
    }
    function hiddenSet(text, frac, seed) {
      var ws = words(text), n = ws.filter(function (w) { return norm(w); }).length, ord = hideOrder(ws.length, seed), out = {}, want = Math.round(n * frac), c = 0;
      for (var i = 0; i < ord.length && c < want; i++) if (norm(ws[ord[i]])) { out[ord[i]] = 1; c++; }
      return out;
    }
    return { words: words, norm: norm, toks: toks, compare: compare, suggest: suggest, firstLetters: firstLetters, hideOrder: hideOrder, hiddenSet: hiddenSet, close1: close1 };
  })();

  if (typeof window === "undefined") { if (typeof module !== "undefined") module.exports = { SCHED: SCHED, TXT: TXT }; return; }
  window.BibleyMemSched = SCHED;
  window.BibleyMemText = TXT;

  /* =====================================================================
     3. STORAGE
     ===================================================================== */
  var K = "bibley_memverses_v1", KP = "bibley_memverses_prefs_v1", K_OLD = "bibley_memorize_v1";
  var DOT = "\u00b7", LQ = "\u201c", RQ = "\u201d";
  function loadJ(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function saveJ(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast("Couldn't save: storage is full"); return false; } }
  function deck() {
    var d = loadJ(K, null);
    if (!d || typeof d !== "object" || !d.cards || typeof d.cards !== "object" || Array.isArray(d.cards)) d = { v: 1, cards: {}, log: {} };
    if (!d.log || typeof d.log !== "object") d.log = {};
    return d;
  }
  function saveDeck(d) { d.v = 1; var ok = saveJ(K, d); fire(); return ok; }
  var PDEF = { on: true, goal: 0, mode: "flash", tr: "reader" };
  function prefs() { var p = loadJ(KP, {}) || {}; var o = {}; for (var k in PDEF) o[k] = p[k] === undefined ? PDEF[k] : p[k]; return o; }
  function setPrefs(patch) { var p = loadJ(KP, {}) || {}; for (var k in patch) p[k] = patch[k]; saveJ(KP, p); fire(); }
  function enabled() { return prefs().on !== false; }
  function live(d) { var out = []; for (var id in d.cards) { var c = d.cards[id]; if (c && !c.del && c.ref) out.push(c); } return out; }
  var fireT = 0;
  function fire() { clearTimeout(fireT); fireT = setTimeout(function () { try { window.dispatchEvent(new CustomEvent("bibley-memverses")); } catch (e) {} refreshSlots(); }, 30); }

  /* =====================================================================
     4. READER BRIDGE
     ===================================================================== */
  var C = window.BibleyCore, FX = window.BibleyFX;
  function ui() { FX = window.BibleyFX || FX; return FX && FX.ui; }
  function toast(m, ms) { var u = ui(); if (u && u.toast) u.toast(m, ms); else if (window.bibleyToast) window.bibleyToast(m, ms); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function h(html) { var t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function BOOKS() { C = window.BibleyCore || C; return C ? C.BOOKS : []; }
  function vname(id) { try { return C.versionName(id); } catch (e) { return String(id || "").toUpperCase(); } }
  function verseLabel(nums) {
    var out = [], i = 0;
    while (i < nums.length) { var j = i; while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++; out.push(j > i ? nums[i] + "-" + nums[j] : String(nums[i])); i = j + 1; }
    return out.join(", ");
  }
  function cardId(b, c, vs) { var B = BOOKS()[b]; return (B ? B[0] : "B" + b) + "-" + c + "-" + vs.join("."); }
  function refOf(b, c, vs) { var B = BOOKS()[b]; return (B ? B[1] : "?") + " " + c + ":" + verseLabel(vs); }
  function strip(t) { return String(t || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\u00b6\s*/g, "").replace(/\s+/g, " ").trim(); }

  var IC = (function () {
    var sv = function (d, w) { return '<svg class="ui-ic" viewBox="0 0 24 24" width="' + (w || 20) + '" height="' + (w || 20) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>"; };
    return {
      brain: sv('<path d="M12 5a3 3 0 0 0-5.6-1.5A3 3 0 0 0 4 8a3 3 0 0 0 0 5 3 3 0 0 0 3 4.5A3 3 0 0 0 12 19z"/><path d="M12 5a3 3 0 0 1 5.6-1.5A3 3 0 0 1 20 8a3 3 0 0 1 0 5 3 3 0 0 1-3 4.5A3 3 0 0 1 12 19z"/><path d="M12 5v14"/>'),
      chev: sv('<path d="M9 6l6 6-6 6"/>', 16),
      play: sv('<path d="M8 5.5v13l10.5-6.5z"/>', 18),
      eye: sv('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', 18),
      undo: sv('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', 18),
      book: sv('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>', 18),
      trash: sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', 18),
      flame: sv('<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.4 1.2-3.8 2.3-5 .3 1.6 1 2.6 2 3-.6-2.7-.2-5.6.7-8z"/>', 16),
      check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16),
      plus: sv('<path d="M12 5v14M5 12h14"/>', 18)
    };
  })();

  /* ---------- verse text in the reader's translation (KJV fallback, then the saved text) ---------- */
  var textCache = {};
  function trFor(card) { var p = prefs(); if (p.tr === "added" && card.ver) return card.ver; try { return C.panes.a.version || card.ver || "kjv"; } catch (e) { return card.ver || "kjv"; } }
  function withTimeout(p, ms) { return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error("timeout")); }, ms); })]); }
  function fromChapter(ver, card) {
    C = window.BibleyCore || C;
    if (!C || !C.getChapter) return Promise.reject(new Error("no-core"));
    return withTimeout(C.getChapter(ver, card.b, card.c), 9000).then(function (verses) {
      if (!Array.isArray(verses)) throw new Error("no-verses");
      var want = {}, i; card.vs.forEach(function (n) { want[n] = 1; });
      var sel = verses.filter(function (v) { return want[+v.verse]; }).sort(function (a, b) { return a.verse - b.verse; });
      if (!sel.length) throw new Error("not-found");
      var t = "";
      for (i = 0; i < sel.length; i++) t += (i ? (+sel[i].verse !== +sel[i - 1].verse + 1 ? " ... " : " ") : "") + strip(sel[i].text);
      if (!t.trim()) throw new Error("empty");
      return t.trim();
    });
  }
  function getText(card) {
    var ver = trFor(card), key = ver + "|" + card.id;
    if (textCache[key]) return textCache[key];
    var p = fromChapter(ver, card).then(function (t) { return { text: t, ver: ver, fb: "" }; })
      .catch(function () { if (ver === "kjv") throw new Error("x"); return fromChapter("kjv", card).then(function (t) { return { text: t, ver: "kjv", fb: "kjv" }; }); })
      .catch(function () { return { text: card.text || "", ver: card.ver || ver, fb: "saved" }; });
    textCache[key] = p;
    p.then(function (r) { if (r.fb) delete textCache[key]; });
    return p;
  }

  /* =====================================================================
     5. DECK OPERATIONS
     ===================================================================== */
  function has(id) { var c = deck().cards[id]; return !!(c && !c.del); }
  function get(id) { var c = deck().cards[id]; return c && !c.del ? c : null; }
  // from the verse bar's selection (BibleyFX.selection()) or {bookIdx, chapter, verses|verseNum, text, version}
  function fromTarget(t) {
    if (!t || t.bookIdx == null || !t.chapter) return null;
    var vs = (t.verses && t.verses.length ? t.verses : [t.verseNum]).map(Number).filter(function (n) { return n > 0; }).sort(function (a, b) { return a - b; });
    if (!vs.length) return null;
    vs = vs.filter(function (n, i) { return vs.indexOf(n) === i; });
    return { b: +t.bookIdx, c: +t.chapter, vs: vs, text: strip(t.text || ""), ver: t.version || "" };
  }
  function add(t, opts) {
    var x = fromTarget(t); if (!x) return null;
    var id = cardId(x.b, x.c, x.vs), d = deck(), now = Date.now();
    if (d.cards[id] && !d.cards[id].del) return { card: d.cards[id], existed: true };
    var c = SCHED.fresh(now, id);
    c.ref = refOf(x.b, x.c, x.vs); c.b = x.b; c.c = x.c; c.vs = x.vs; c.ver = x.ver; c.text = x.text.slice(0, 4000); c.added = now; c.del = 0;   // a re-added verse beats an old tombstone when sync merges field by field
    if (opts && opts.from) c.from = opts.from;
    d.cards[id] = c; saveDeck(d);
    return { card: c, existed: false };
  }
  function remove(id) { var d = deck(); if (!d.cards[id]) return; d.cards[id] = { id: id, del: Date.now() }; saveDeck(d); }
  function restore(card) { var d = deck(); d.cards[card.id] = card; saveDeck(d); }
  function reset(id) { var d = deck(), c = d.cards[id]; if (!c || c.del) return; var f = SCHED.fresh(Date.now(), id); ["state", "step", "ivl", "ease", "reps", "lapses", "due", "last"].forEach(function (k) { c[k] = f[k]; }); saveDeck(d); }
  function logReview(d, now) { var k = SCHED.dayKey(now); d.log[k] = (d.log[k] || 0) + 1; var ks = Object.keys(d.log).sort(); if (ks.length > 400) ks.slice(0, ks.length - 400).forEach(function (x) { delete d.log[x]; }); }
  function applyGrade(id, g, now) {
    var d = deck(), c = d.cards[id]; if (!c || c.del) return null;
    var prev = JSON.parse(JSON.stringify(c)), nc = SCHED.grade(c, g, now || Date.now());
    nc.grade = g; d.cards[id] = nc; logReview(d, now || Date.now()); saveDeck(d);
    return { prev: prev, card: nc };
  }
  function undoGrade(prev, now) {
    var d = deck(); d.cards[prev.id] = prev;
    var k = SCHED.dayKey(now || Date.now()); if (d.log[k]) d.log[k] = Math.max(0, d.log[k] - 1);
    saveDeck(d);
  }
  // copy the v4 Memorize list in once (as new cards). The old key is never changed.
  function importOld() {
    var d = deck(); if (d.imported) return 0;
    var old = loadJ(K_OLD, null), vs = old && old.verses && typeof old.verses === "object" ? old.verses : {}, n = 0, now = Date.now();
    Object.keys(vs).forEach(function (k) {
      var r = vs[k]; if (!r) return;
      var b = r.bookIdx, c = r.chapter, nums = null;
      var m = /^(.+)-(\d+)-(\d+(?:\.\d+)*)$/.exec(k);
      if (m) { var bi = BOOKS().findIndex(function (x) { return x[0] === m[1]; }); if (bi >= 0) { b = bi; c = +m[2]; nums = m[3].split(".").map(Number); } }
      if (!nums && b != null && c && r.verseNum) nums = [+r.verseNum];
      if (!nums || b == null || !BOOKS()[b]) return;
      var id = cardId(b, c, nums); if (d.cards[id]) return;
      var cd = SCHED.fresh(now, id); cd.ref = refOf(b, c, nums); cd.b = b; cd.c = c; cd.vs = nums; cd.ver = r.version || ""; cd.text = strip(r.text || "").slice(0, 4000);
      cd.added = r.added || now; cd.from = "v4"; d.cards[id] = cd; n++;
    });
    d.imported = now; saveDeck(d);
    return n;
  }
  // a backup's deck merged in: new verses are added; for a verse on both sides the one reviewed last wins; day counts keep the larger
  function importData(dk, pr) {
    if (!dk || typeof dk !== "object" || !dk.cards || typeof dk.cards !== "object") return 0;
    var d = deck(), n = 0;
    Object.keys(dk.cards).forEach(function (id) {
      var x = dk.cards[id], cur = d.cards[id]; if (!x || typeof x !== "object" || (!x.ref && !x.del)) return;
      if (!cur) { d.cards[id] = x; n++; return; }
      if (cur.del || x.del) { if (cur.del && x.del) return; var liveOne = cur.del ? x : cur, delT = cur.del || x.del; if ((liveOne.last || liveOne.added || 0) > delT) d.cards[id] = liveOne; else d.cards[id] = cur.del ? cur : x; return; }
      if ((x.last || 0) > (cur.last || 0)) d.cards[id] = x;
    });
    if (dk.log && typeof dk.log === "object") Object.keys(dk.log).forEach(function (k) { d.log[k] = Math.max(d.log[k] || 0, +dk.log[k] || 0); });
    if (dk.imported && !d.imported) d.imported = dk.imported;
    saveDeck(d);
    if (pr && typeof pr === "object" && !localStorage.getItem(KP)) saveJ(KP, pr);
    return n;
  }
  function stats(now) {
    now = now || Date.now();
    var d = deck(), cs = live(d), s = { total: cs.length, due: 0, newDue: 0, learning: 0, learned: 0, mastered: 0, fresh: 0, today: 0, goal: prefs().goal | 0, streak: 0, next: 0 };
    cs.forEach(function (c) {
      var k = SCHED.kind(c);
      if (k === "new") s.fresh++; else if (k === "learning") s.learning++; else if (k === "learned") s.learned++; else s.mastered++;
      if (SCHED.isDueToday(c, now)) { s.due++; if (k === "new") s.newDue++; }
      else if (!s.next || c.due < s.next) s.next = c.due;
    });
    s.today = d.log[SCHED.dayKey(now)] || 0;
    var day = now; if (!d.log[SCHED.dayKey(day)]) day = SCHED.addDays(now, -1);
    while (d.log[SCHED.dayKey(day)] > 0) { s.streak++; day = SCHED.addDays(day, -1); }
    return s;
  }
  // today's review queue: learning cards first (by due), then reviews (by due), then new cards (oldest first)
  function queue(now) {
    var cs = live(deck()).filter(function (c) { return SCHED.isDueToday(c, now); });
    var rank = function (c) { return c.state === "new" ? 2 : c.state === "review" ? 1 : 0; };
    return cs.sort(function (a, b) { return rank(a) - rank(b) || (rank(a) === 2 ? (a.added || 0) - (b.added || 0) : a.due - b.due); }).map(function (c) { return c.id; });
  }
  function whenText(t, now) {
    if (!t) return "";
    var dd = SCHED.daysBetween(now, t);
    if (t <= now) return "now";
    if (dd <= 0) { var m = Math.round((t - now) / 60000); return m < 60 ? "in " + Math.max(1, m) + " min" : "later today"; }
    if (dd === 1) return "tomorrow";
    if (dd < 7) return "in " + dd + " days";
    try { return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(t).getFullYear() !== new Date(now).getFullYear() ? "numeric" : undefined }); } catch (e) { return "in " + dd + " days"; }
  }
  var plural = function (n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); };

  /* =====================================================================
     6. VERSE BAR: Memorize
     ===================================================================== */
  function memorizeTarget(t) {
    if (!t) return;
    if (!enabled()) { if (window.BibleyStudio) window.BibleyStudio.memorize(t); return; }
    var x = fromTarget(t); if (!x) { toast("Pick a verse first"); return; }
    var id = cardId(x.b, x.c, x.vs);
    if (has(id)) { try { FX.clearSelection(); } catch (e) {} openCard(id); return; }
    var r = add(t); if (!r) return;
    toast("Added " + r.card.ref + " to Memory verses " + DOT + " due today", 2600);
    syncSelbar();
  }
  // the verse bar's Memorize button shows "Memorizing" when the selection is already in the deck
  function syncSelbar() {
    var bar = document.querySelector(".fx-selbar"); if (!bar) return;
    var b = bar.querySelector('[data-a="mem"]'); if (!b) return;
    var on = false;
    if (enabled()) { try { var t = FX && FX.selection && FX.selection(); var x = t && fromTarget(t); on = !!(x && has(cardId(x.b, x.c, x.vs))); } catch (e) {} }
    b.classList.toggle("on", on);
    var i = b.querySelector("i"); if (i) i.textContent = on ? "Memorizing" : "Memorize";
  }

  /* =====================================================================
     7. SHEETS: Memory verses (list + stats), one verse, review session
     ===================================================================== */
  function openSheet(view, title, render) { var u = ui(); if (!u) { toast("Still loading"); return false; } u.openSheet(view, title, render); return true; }
  function isOpen(view) { var u = ui(); return !!(u && u.isOpen && u.isOpen(view)); }

  function statTiles(s) {
    var tile = function (n, l, cls) { return '<div class="mv-tile ' + (cls || "") + '"><b>' + n + "</b><span>" + l + "</span></div>"; };
    return '<div class="mv-tiles">' + tile(s.due, "Due today", s.due ? "hot" : "") + tile(s.fresh + s.learning, "Learning") + tile(s.learned, "Learned") + tile(s.mastered, "Mastered") + "</div>";
  }
  function goalLine(s) {
    var bits = [];
    if (s.goal) bits.push('<span class="mv-goal"><span class="mv-bar"><i style="width:' + Math.min(100, Math.round(s.today / s.goal * 100)) + '%"></i></span>' + Math.min(s.today, 999) + " of " + s.goal + " today" + (s.today >= s.goal ? " " + IC.check : "") + "</span>");
    else if (s.today) bits.push("<span>" + plural(s.today, "review") + " today</span>");
    if (s.streak) bits.push('<span class="mv-streak">' + IC.flame + plural(s.streak, "day") + " in a row</span>");
    return bits.length ? '<div class="mv-meta">' + bits.join("") + "</div>" : "";
  }

  function openList() {
    if (!enabled()) { if (window.BibleyStudio) window.BibleyStudio.memoryList(); return; }
    importOld();
    openSheet("memverses", "Memory verses", function (body) { renderList(body); });
  }
  function renderList(body) {
    var now = Date.now(), s = stats(now), d = deck(), cs = live(d);
    body.innerHTML = "";
    var wrap = h('<div class="mv"></div>'); body.append(wrap);
    if (!cs.length) {
      wrap.append(h('<div class="mv-empty"><span class="mv-empty-ic">' + IC.brain + "</span><b>Hide God's word in your heart</b>" +
        "<p>Tap a verse in the reader (or several), then tap <b>Memorize</b>. Each verse comes back for review right before you'd forget it.</p></div>"));
      wrap.append(addForm());
      return;
    }
    wrap.append(h("<div>" + statTiles(s) + goalLine(s) + "</div>"));
    var go = h('<button type="button" class="fx-btn primary block mv-go" data-a="review">' + IC.play + (s.due ? "Review " + plural(s.due, "verse") : "All done for today") + "</button>");
    if (!s.due) { go.disabled = true; }
    wrap.append(go);
    go.onclick = function () { startReview(); };
    if (!s.due) wrap.append(h('<p class="fx-muted mv-next">' + (s.next ? "Next review " + whenText(s.next, now) + "." : "") + " You can still practise any verse below.</p>"));
    var order = cs.slice().sort(function (a, b) { var da = SCHED.isDueToday(a, now), db = SCHED.isDueToday(b, now); return (db - da) || a.due - b.due || (b.added || 0) - (a.added || 0); });
    var list = h('<div class="mv-list" role="list"></div>'); wrap.append(list);
    order.forEach(function (c) {
      var k = SCHED.kind(c), due = SCHED.isDueToday(c, now);
      var tag = k === "new" ? "New" : k === "learning" ? "Learning" : k === "mastered" ? "Mastered" : "Learned";
      var row = h('<button type="button" class="mv-row" role="listitem"><span class="mv-row-t"><b></b><small></small></span><span class="mv-pill ' + k + '">' + tag + "</span>" + IC.chev + "</button>");
      row.querySelector("b").textContent = c.ref;
      row.querySelector("small").textContent = due ? "Due today" : "Next " + whenText(c.due, now);
      row.onclick = function () { openCard(c.id); };
      list.append(row);
    });
    wrap.append(addForm());
  }
  // add a verse by typing its reference ("Psalm 119:11", "John 3:16-18")
  function addForm() {
    var f = h('<form class="mv-add" autocomplete="off"><input class="fx-input" type="text" inputmode="text" placeholder="Add by reference, like Psalm 119:11" aria-label="Add a verse by reference" enterkeyhint="done"><button type="submit" class="fx-btn small">' + IC.plus + "Add</button></form>");
    f.onsubmit = function (e) {
      e.preventDefault();
      var inp = f.querySelector("input"), v = inp.value.trim(); if (!v) return;
      var r = null; try { r = C.parseRef(v.replace(/\s*[\u2013\u2014]\s*/g, "-")); } catch (er) {}
      if (!r || !BOOKS()[r.bookIdx]) { toast("Type a reference like John 3:16 or Psalm 23:1-3"); return; }
      var to = Math.min(r.to, r.from + 29), vs = []; for (var n = r.from; n <= to; n++) vs.push(n);
      var ver = "kjv"; try { ver = C.panes.a.version || "kjv"; } catch (er) {}
      var tmp = { id: cardId(r.bookIdx, r.chapter, vs), b: r.bookIdx, c: r.chapter, vs: vs, ver: ver };
      f.querySelector("button").disabled = true;
      getText(tmp).then(function (res) {
        f.querySelector("button").disabled = false;
        if (!res.text) { toast("Couldn't find " + refOf(r.bookIdx, r.chapter, vs) + ". Check the reference, or add it from the reader."); return; }
        var out = add({ bookIdx: r.bookIdx, chapter: r.chapter, verses: vs, text: res.text, version: res.ver });
        if (!out) return;
        toast(out.existed ? out.card.ref + " is already in Memory verses" : "Added " + out.card.ref, 2200);
        inp.value = "";
        if (isOpen("memverses")) openList();
      });
    };
    return f;
  }

  function openCard(id) {
    var c = get(id); if (!c) { openList(); return; }
    openSheet("memverse", c.ref, function (body) {
      var now = Date.now(), k = SCHED.kind(c), due = SCHED.isDueToday(c, now);
      var el = h('<div class="mv mv-card-view"><div class="mv-verse"><div class="mv-vt mv-loading" aria-live="polite">Loading\u2026</div><div class="mv-vsrc fx-muted"></div></div>' +
        '<div class="mv-facts"></div>' +
        '<button type="button" class="fx-btn primary block" data-a="rev">' + IC.play + (due ? "Review now" : "Practise now") + "</button>" +
        '<div class="fx-row mv-actrow"><button type="button" class="fx-btn small" data-a="open">' + IC.book + "Open in reader</button>" +
        '<button type="button" class="fx-btn small" data-a="all">' + IC.brain + "All memory verses</button></div>" +
        '<div class="fx-row mv-actrow"><button type="button" class="fx-btn small" data-a="reset">Start over</button><button type="button" class="fx-btn small danger" data-a="del">' + IC.trash + "Remove</button></div></div>");
      body.append(el);
      var facts = [["Status", k === "new" ? "New" : k === "learning" ? "Learning" : k === "mastered" ? "Mastered" : "Learned"],
        ["Next review", due ? "Today" : whenText(c.due, now)],
        ["Interval", c.state === "review" ? plural(c.ivl, "day") : "\u2014"],
        ["Reviews", String(c.reps || 0) + (c.lapses ? " " + DOT + " forgot " + plural(c.lapses, "time") : "")],
        ["Added", (function () { try { return new Date(c.added).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); } catch (e) { return ""; } })()]];
      el.querySelector(".mv-facts").innerHTML = facts.map(function (f) { return '<div class="mv-fact"><span>' + f[0] + "</span><b>" + esc(f[1]) + "</b></div>"; }).join("");
      getText(c).then(function (r) {
        var vt = el.querySelector(".mv-vt"); if (!vt.isConnected) return;
        vt.classList.remove("mv-loading"); vt.textContent = r.text || "Couldn't load this verse right now.";
        el.querySelector(".mv-vsrc").textContent = vname(r.ver) + (r.fb === "kjv" ? " (your translation didn't load, so this is the KJV)" : r.fb === "saved" ? " (saved copy, you're offline)" : "");
      });
      el.querySelector('[data-a="rev"]').onclick = function () { startReview({ ids: [c.id], practice: !due }); };
      el.querySelector('[data-a="open"]').onclick = function () { var u = ui(); if (u && u.jumpTo) u.jumpTo(c.b, c.c, c.vs[0], c.vs); };
      el.querySelector('[data-a="all"]').onclick = openList;
      el.querySelector('[data-a="reset"]').onclick = async function () { if (await bConfirm("Start " + c.ref + " over as a new verse? Its review history is cleared.", { title: "Start over?", okLabel: "Start over" })) { reset(c.id); toast("Starting " + c.ref + " over"); openCard(c.id); } };
      el.querySelector('[data-a="del"]').onclick = async function () { if (await bConfirm("Remove " + c.ref + " from your memory verses?", { title: "Remove verse?", okLabel: "Remove", danger: true })) { remove(c.id); toast("Removed " + c.ref); syncSelbar(); openList(); } };
    });
  }

  /* ---------- the review session ---------- */
  var MODES = [["flash", "Flashcard"], ["letters", "First letters"], ["blanks", "Fill in"], ["type", "Type it"]];
  var GRADES = [[1, "Again"], [2, "Hard"], [3, "Good"], [4, "Easy"]];
  var sess = null;
  // Fill in: how much is hidden to start with grows as the verse is learned
  function blankFrac(c) {
    if (c.state === "new") return 0.25;
    if (c.state === "learn" || c.state === "relearn") return 0.5;
    return c.ivl >= 7 ? 1 : 0.75;
  }
  function startReview(opts) {
    opts = opts || {};
    var now = Date.now(), ids = opts.ids ? opts.ids.filter(has) : queue(now);
    if (!ids.length) { toast("Nothing due right now"); openList(); return; }
    sess = { ids: ids, done: 0, total: ids.length, practice: !!opts.practice, again: 0, hist: [], cur: null, revealed: false, frac: 0, startedAt: now };
    var ok = openSheet("memreview", "Review", function (body) {
      body.append(h('<div class="mv mv-review"><div class="mv-prog"><span class="mv-bar"><i></i></span><small></small></div>' +
        '<div class="fx-seg mv-modes" role="tablist" aria-label="Practice mode">' + MODES.map(function (m) { return '<button type="button" role="tab" data-m="' + m[0] + '">' + m[1] + "</button>"; }).join("") + "</div>" +
        '<div class="mv-stage"></div></div>'));
      var mb = body.querySelectorAll(".mv-modes button");
      Array.prototype.forEach.call(mb, function (b) { b.onclick = function () { setPrefs({ mode: b.dataset.m }); drawCard(); }; });
      drawCard();
    });
    if (ok) { var u = ui(); if (u && u.onClose) u.onClose(function () { sess = null; }); }
  }
  function stage() { var s = document.querySelector('.fx-sheet[data-view="memreview"] .mv-stage'); return s; }
  function drawProgress() {
    var root = document.querySelector('.fx-sheet[data-view="memreview"]'); if (!root || !sess) return;
    var left = sess.ids.length;
    root.querySelector(".mv-prog i").style.width = Math.round(sess.done / Math.max(1, sess.done + left) * 100) + "%";
    root.querySelector(".mv-prog small").textContent = left ? left + " left" + (sess.done ? " " + DOT + " " + sess.done + " done" : "") : sess.done + " done";
    var m = prefs().mode;
    Array.prototype.forEach.call(root.querySelectorAll(".mv-modes button"), function (b) { var on = b.dataset.m === m; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
  }
  function nextId(now) {
    if (!sess || !sess.ids.length) return null;
    // learning cards that aren't due yet wait while anything else is due; then they're shown early (learn ahead)
    var pick = 0;
    for (var i = 0; i < sess.ids.length; i++) { var c = get(sess.ids[i]); if (!c) continue; if (c.state === "new" || c.due <= now) { pick = i; break; } pick = -1; }
    if (pick < 0) { var best = 0, bd = Infinity; sess.ids.forEach(function (id, j) { var c = get(id); if (c && c.due < bd) { bd = c.due; best = j; } }); pick = best; }
    return sess.ids[pick];
  }
  function drawCard() {
    var st = stage(); if (!st || !sess) return;
    sess.ids = sess.ids.filter(has);
    drawProgress();
    var now = Date.now(), id = nextId(now);
    if (!id) { drawDone(st); return; }
    var c = get(id); sess.cur = id; sess.revealed = false; sess.typed = null; sess.frac = blankFrac(c);
    var mode = prefs().mode;
    st.innerHTML = "";
    var card = h('<div class="mv-flash" data-mode="' + mode + '"><div class="mv-ref"></div><div class="mv-trn fx-muted"></div><div class="mv-face"></div><div class="mv-under"></div></div>');
    card.querySelector(".mv-ref").textContent = c.ref;
    st.append(card);
    var gradeBox = h('<div class="mv-grades" role="group" aria-label="How well did you remember it?" hidden></div>');
    st.append(gradeBox);
    var foot = h('<div class="mv-foot"><button type="button" class="mv-link" data-a="undo"' + (sess.hist.length ? "" : " hidden") + ">" + IC.undo + "Undo</button><span></span></div>");
    st.append(foot);
    foot.querySelector('[data-a="undo"]').onclick = undo;
    var face = card.querySelector(".mv-face"), under = card.querySelector(".mv-under");
    face.innerHTML = '<div class="mv-vt mv-loading">Loading\u2026</div>';
    getText(c).then(function (r) {
      if (!sess || sess.cur !== id || !face.isConnected) return;
      sess.text = r.text || "";
      card.querySelector(".mv-trn").textContent = vname(r.ver) + (r.fb === "kjv" ? " (KJV: your translation didn't load)" : r.fb === "saved" ? " (saved copy)" : "");
      drawFace(c, face, under, gradeBox);
      // fetch the next verse's text early so it shows straight away
      var nx = sess.ids.filter(function (x) { return x !== id; })[0]; if (nx && get(nx)) getText(get(nx));
    });
  }
  function revealHtml(text) { return '<div class="mv-vt mv-revealed">' + esc(text) + "</div>"; }
  function drawFace(c, face, under, gradeBox) {
    var mode = prefs().mode, text = sess.text;
    if (!text) { face.innerHTML = '<div class="mv-vt">Couldn\u2019t load this verse. Check your connection and try again.</div>'; under.innerHTML = ""; showGrades(c, gradeBox, 0); return; }
    under.innerHTML = "";
    if (mode === "flash") {
      face.innerHTML = '<button type="button" class="mv-tap" data-a="reveal"><span class="mv-tap-ic">' + IC.eye + "</span><b>Say it from memory</b><small>Tap to check</small></button>";
      face.querySelector("button").onclick = function () { reveal(c, face, gradeBox); };
    } else if (mode === "letters") {
      face.innerHTML = '<div class="mv-vt mv-letters" aria-label="First letter of each word"></div>';
      face.firstChild.textContent = TXT.firstLetters(text);
      under.innerHTML = '<button type="button" class="fx-btn block" data-a="reveal">' + IC.eye + "Show the verse</button>";
      under.querySelector("button").onclick = function () { reveal(c, face, gradeBox); under.innerHTML = ""; };
    } else if (mode === "blanks") {
      var draw = function () {
        var ws = TXT.words(text), hid = TXT.hiddenSet(text, sess.frac, c.id);
        face.innerHTML = '<div class="mv-vt mv-blanks">' + ws.map(function (w, i) {
          if (!hid[i]) return "<span>" + esc(w) + "</span>";
          var m = w.match(/^([^A-Za-z0-9\u00c0-\u024f]*)([\s\S]*?)([^A-Za-z0-9\u00c0-\u024f]*)$/) || ["", "", w, ""];
          var core = m[2] || w;
          return "<span>" + esc(m[1]) + '<button type="button" class="mv-blank" data-w="' + esc(core) + '" aria-label="Hidden word, tap to peek">' + "_".repeat(Math.max(2, Math.min(10, core.length))) + "</button>" + esc(m[3]) + "</span>";
        }).join(" ") + "</div>";
        Array.prototype.forEach.call(face.querySelectorAll(".mv-blank"), function (b) {
          b.onclick = function () { b.classList.add("peek"); b.textContent = b.dataset.w; sess.peeked = true; };
        });
        var pct = Math.round(sess.frac * 100);
        under.querySelector(".mv-lvl").textContent = pct >= 100 ? "Every word hidden" : pct + "% hidden";
        under.querySelector('[data-a="less"]').disabled = sess.frac <= 0.25;
        under.querySelector('[data-a="more"]').disabled = sess.frac >= 1;
      };
      under.innerHTML = '<div class="mv-blank-ctl"><button type="button" class="fx-btn small" data-a="less">Show more</button><span class="mv-lvl fx-muted"></span><button type="button" class="fx-btn small" data-a="more">Hide more</button></div>' +
        '<button type="button" class="fx-btn block" data-a="reveal">' + IC.eye + "Show the verse</button>";
      under.querySelector('[data-a="less"]').onclick = function () { sess.frac = Math.max(0.25, Math.round((sess.frac - 0.25) * 4) / 4); draw(); };
      under.querySelector('[data-a="more"]').onclick = function () { sess.frac = Math.min(1, Math.round((sess.frac + 0.25) * 4) / 4); draw(); };
      under.querySelector('[data-a="reveal"]').onclick = function () { reveal(c, face, gradeBox); under.innerHTML = ""; };
      draw();
    } else { // type
      face.innerHTML = '<textarea class="fx-textarea mv-type" rows="4" placeholder="Type the verse from memory\u2026" aria-label="Type the verse from memory" autocapitalize="sentences" spellcheck="false"></textarea>';
      under.innerHTML = '<div class="fx-row"><button type="button" class="fx-btn primary" data-a="check" style="flex:1">' + IC.check + 'Check</button><button type="button" class="fx-btn" data-a="giveup">Show it</button></div>';
      var ta = face.querySelector("textarea");
      setTimeout(function () { try { if (matchMedia("(pointer:fine)").matches) ta.focus(); } catch (e) {} }, 120);
      under.querySelector('[data-a="check"]').onclick = function () {
        if (!ta.value.trim()) { toast("Type what you remember first"); return; }
        var r = TXT.compare(text, ta.value);
        var k = 0, marked = TXT.words(text).map(function (w) { var isW = !!TXT.norm(w); var good = isW ? r.ok[k++] : true; return '<span class="' + (good ? "mv-ok" : "mv-miss") + '">' + esc(w) + "</span>"; }).join(" ");
        var msg = r.pct >= 100 ? "Word perfect!" : r.pct >= 90 ? "Nearly perfect." : r.pct >= 70 ? "Close. The missed words are marked." : "Keep at it. The missed words are marked.";
        face.innerHTML = '<div class="mv-score' + (r.pct >= 90 ? " great" : "") + '"><b>' + r.pct + "%</b><span>" + r.hit + " of " + r.total + " words " + DOT + " " + msg + '</span></div><div class="mv-vt mv-diff">' + marked + "</div>";
        under.innerHTML = "";
        sess.revealed = true; showGrades(c, gradeBox, TXT.suggest(r.pct));
      };
      under.querySelector('[data-a="giveup"]').onclick = function () { reveal(c, face, gradeBox, 1); under.innerHTML = ""; };
    }
  }
  function reveal(c, face, gradeBox, suggest) {
    if (!sess) return;
    sess.revealed = true;
    face.innerHTML = revealHtml(sess.text);
    showGrades(c, gradeBox, suggest || 0);
  }
  function showGrades(c, box, suggest) {
    var now = Date.now(), lb = SCHED.labels(c, now);
    box.innerHTML = GRADES.map(function (g, i) {
      return '<button type="button" class="mv-g g' + g[0] + (suggest === g[0] ? " sug" : "") + '" data-g="' + g[0] + '"><b>' + g[1] + "</b><small>" + lb[i] + "</small></button>";
    }).join("");
    box.hidden = false;
    Array.prototype.forEach.call(box.querySelectorAll(".mv-g"), function (b) { b.onclick = function () { doGrade(+b.dataset.g); }; });
    var f = box.querySelector(".sug") || box.querySelector(".g3"); try { if (matchMedia("(pointer:fine)").matches) f.focus({ preventScroll: true }); } catch (e) {}
  }
  function doGrade(g) {
    if (!sess || !sess.cur || !sess.revealed) return;
    var id = sess.cur, now = Date.now(), r = applyGrade(id, g, now); if (!r) return;
    sess.hist.push({ id: id, prev: r.prev, pos: sess.ids.indexOf(id), doneBefore: sess.done });
    sess.ids = sess.ids.filter(function (x) { return x !== id; });
    // learning steps due within 20 minutes come back in this session
    if (r.card.state !== "review" && r.card.due - now <= 20 * SCHED.MIN) sess.ids.push(id); else sess.done++;
    if (g === 1) sess.again++;
    sess.cur = null;
    drawCard();
  }
  function undo() {
    if (!sess || !sess.hist.length) return;
    var u = sess.hist.pop(); undoGrade(u.prev, Date.now());
    sess.ids = sess.ids.filter(function (x) { return x !== u.id; }); sess.ids.unshift(u.id);
    sess.done = u.doneBefore;
    drawCard();
  }
  function drawDone(st) {
    var now = Date.now(), s = stats(now);
    st.innerHTML = "";
    var el = h('<div class="mv-done"><span class="mv-empty-ic">' + IC.check + "</span><b>" + (sess && sess.practice ? "Practice done" : "All caught up") + "</b>" +
      "<p>" + (sess ? plural(sess.done, "verse") + " reviewed" : "") + (s.next ? " " + DOT + " next review " + whenText(s.next, now) : "") + ".</p>" + goalLine(s) +
      '<div class="fx-row" style="justify-content:center;margin-top:12px"><button type="button" class="fx-btn" data-a="list">' + IC.brain + "Memory verses</button>" +
      (s.due ? '<button type="button" class="fx-btn primary" data-a="more">' + IC.play + "Review " + s.due + " more</button>" : "") + "</div></div>");
    st.append(el);
    var root = document.querySelector('.fx-sheet[data-view="memreview"]'); if (root) { root.querySelector(".mv-prog i").style.width = "100%"; root.querySelector(".mv-prog small").textContent = (sess ? sess.done : 0) + " done"; }
    el.querySelector('[data-a="list"]').onclick = openList;
    var m = el.querySelector('[data-a="more"]'); if (m) m.onclick = function () { startReview(); };
    if (sess && sess.done && s.goal && s.today >= s.goal && s.today - sess.done < s.goal) toast("Daily goal reached " + DOT + " " + s.goal + " reviews", 2600);
  }
  // keyboard (Samsung DeX, computers): Space or Enter reveals, 1-4 grade, U undoes
  document.addEventListener("keydown", function (e) {
    if (!sess || !isOpen("memreview") || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target; if (t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT")) return;
    if (sess.revealed && /^[1-4]$/.test(e.key)) { e.preventDefault(); doGrade(+e.key); return; }
    if (!sess.revealed && (e.key === " " || e.key === "Enter")) { var b = document.querySelector('.fx-sheet[data-view="memreview"] [data-a="reveal"]'); if (b) { e.preventDefault(); b.click(); } return; }
    if ((e.key === "u" || e.key === "U") && sess.hist.length) { e.preventDefault(); undo(); }
  });

  /* =====================================================================
     8. CARDS ON TODAY AND READING PLANS
     ===================================================================== */
  // Today: <div class="mv-today" data-a="memlist"> (Settings > Home & navigation > Today cards calls it "Memory verses")
  function renderToday(el, opts) {
    if (!el) return;
    opts = opts || {};
    if (!enabled()) { if (opts.plans) { el.remove(); return; } el.innerHTML = ""; el.hidden = true; return; }
    importOld();
    var s = stats(), mk;
    el.hidden = false; el.classList.add("mv-slot");
    if (!s.total) {
      if (opts.plans) { el.innerHTML = ""; el.hidden = true; return; }
      mk = '<button type="button" class="mv-tcard quiet"><span class="mv-tcard-ic">' + IC.brain + '</span><span class="mv-tcard-t"><b>Memory verses</b><small>Tap a verse, then Memorize, to start</small></span>' + IC.chev + "</button>";
    } else {
      var rv = s.due - s.newDue, parts = [];
      if (s.newDue) parts.push(s.newDue + " new"); if (rv) parts.push(rv + " to review");
      var sub = s.due ? parts.join(", ") + (s.goal ? " " + DOT + " " + Math.min(s.today, s.goal) + "/" + s.goal + " today" : s.streak ? " " + DOT + " " + plural(s.streak, "day") + " in a row" : "")
        : (s.next ? "Next review " + whenText(s.next, Date.now()) : "All caught up") + " " + DOT + " " + s.mastered + " mastered";
      mk = '<button type="button" class="mv-tcard' + (s.due ? " due" : "") + '"><span class="mv-tcard-n">' + (s.due ? "<b>" + s.due + "</b><small>due</small>" : IC.check) + '</span><span class="mv-tcard-t"><b>' + (s.due ? s.due + " due today" : "Memory verses") + "</b><small>" + sub + "</small></span>" + IC.chev + "</button>";
    }
    el.innerHTML = mk;
    el.querySelector("button").onclick = function () { if (s.due) startReview(); else openList(); };
  }
  function refreshSlots() {
    Array.prototype.forEach.call(document.querySelectorAll(".mv-slot"), function (el) { renderToday(el, { plans: el.classList.contains("mv-plans") }); });
    syncSelbar();
  }

  /* =====================================================================
     9. MENU, SETTINGS AND API
     ===================================================================== */
  function menuLabel() { var s = stats(); return "Memory verses" + (s.due ? " (" + s.due + " due)" : ""); }
  window.addEventListener("storage", function (e) { if (e.key === K || e.key === KP) { textCache = {}; refreshSlots(); } });

  window.BibleyMemVerse = {
    KEY: K, PREFS_KEY: KP, icon: IC.brain,
    enabled: enabled, prefs: prefs, setPrefs: function (p) { setPrefs(p); refreshSlots(); },
    open: openList, openCard: openCard, syncSelbar: syncSelbar, review: startReview, memorize: memorizeTarget, add: add, remove: remove, has: has, get: get,
    stats: stats, renderToday: renderToday, importData: importData, menuLabel: menuLabel, importOld: importOld,
    _test: { deck: deck, queue: queue, applyGrade: applyGrade, getText: getText, sess: function () { return sess; }, cardId: cardId, whenText: whenText, restore: restore }
  };
  if (enabled()) setTimeout(importOld, 1500);
})();
