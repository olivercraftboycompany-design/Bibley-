/* bibley-planmaker.js - Bibley 9.6 (2026-12-04): Make your own plan.
   A reading-plan builder that saves plans which behave exactly like the built-in ones in bibley-features.js
   (same plans list, Today card, "Mark today's reading done", streak, chapters marked read, resume, sync and backup).
   - Builder (Reading plans > "+ Make your own plan"): name; what to read (whole Bible, OT, NT, Gospels, Psalms & Proverbs,
     a mix such as one OT + one NT + one psalm a day, chosen books, a list of passages like "John 1-5, Romans 8, Psalm 23",
     or a day-by-day list); pace (number of days, chapters a day or an end date); start date; which weekdays you read
     (rest days are skipped and don't break the streak); a live preview with the finish date and the first days.
   - Ask AI to build it: a short request ("30 days on prayer") goes to window.BibleyAI.raw, which must answer in a strict
     "DAY n: title | ref; ref" format; every reference is checked against the KJV book/chapter/verse counts, bad ones are
     dropped, and the result opens in the builder (Day by day) to edit before saving.
   - Help me build a plan: a short questionnaire (goal, experience, minutes a day, days a week, how long, topic) that builds a
     plan with offline rules (or the AI for a topic), shows the preview, and offers Start / Edit in the plan maker / Skip.
     Shown once on a fresh install's first launch (localStorage "bibley_planquiz_v1"), skippable; any time from Reading plans.
   - Each plan you made: Start/Resume, Edit, Rename, Restart, Share as text, Delete (Reading plans > Edit).
   Stored: "bibley_myplans_v1" [{ id, name, days: [[[book, chapter(, 1 = only part of the chapter)], ...], ...], labels, titles,
   weekdays, start, blurb, cfg (builder settings, to edit again), created, updated }]. Syncs and backs up like every bibley_ key.
   Works offline except the AI. No reminders: Bibley has no per-plan reminder mechanism (only the daily-verse notification).
   API: window.BibleyPlanMaker = { open(cfg|id), manage(id), quiz(opts), parsePassages(text), parseDayList(text), build(cfg), parseAI(text), aiBuild(request), save(plan), remove(id), list(), exportText(id) } */
(() => {
  "use strict";
  if (window.BibleyPlanMaker) return;
  const FX = window.BibleyFX, C = window.BibleyCore;
  if (!FX || !FX.plans || !C) { console.warn("Bibley plan maker: features bridge missing"); return; }
  const { BOOKS } = C;
  const P = FX.plans, ui = FX.ui, esc = ui.esc, h = ui.h, toast = ui.toast;
  const KQ = "bibley_planquiz_v1";
  // verses per chapter for the 66 books (KJV), the same table as bibley-progress.js
  const VC = "31,25,24,26,32,22,24,22,29,32,32,20,18,24,21,16,27,33,38,18,34,24,20,67,34,35,46,22,35,43,55,32,20,31,29,43,36,30,23,23,57,38,34,34,28,34,31,22,33,26|22,25,22,31,23,30,25,32,35,29,10,51,22,31,27,36,16,27,25,26,36,31,33,18,40,37,21,43,46,38,18,35,23,35,35,38,29,31,43,38|17,16,17,35,19,30,38,36,24,20,47,8,59,57,33,34,16,30,37,27,24,33,44,23,55,46,34|54,34,51,49,31,27,89,26,23,36,35,16,33,45,41,50,13,32,22,29,35,41,30,25,18,65,23,31,40,16,54,42,56,29,34,13|46,37,29,49,33,25,26,20,29,22,32,32,18,29,23,22,20,22,21,20,23,30,25,22,19,19,26,68,29,20,30,52,29,12|18,24,17,24,15,27,26,35,27,43,23,24,33,15,63,10,18,28,51,9,45,34,16,33|36,23,31,24,31,40,25,35,57,18,40,15,25,20,20,31,13,31,30,48,25|22,23,18,22|28,36,21,22,12,21,17,22,27,27,15,25,23,52,35,23,58,30,24,42,15,23,29,22,44,25,12,25,11,31,13|27,32,39,12,25,23,29,18,13,19,27,31,39,33,37,23,29,33,43,26,22,51,39,25|53,46,28,34,18,38,51,66,28,29,43,33,34,31,34,34,24,46,21,43,29,53|18,25,27,44,27,33,20,29,37,36,21,21,25,29,38,20,41,37,37,21,26,20,37,20,30|54,55,24,43,26,81,40,40,44,14,47,40,14,17,29,43,27,17,19,8,30,19,32,31,31,32,34,21,30|17,18,17,22,14,42,22,18,31,19,23,16,22,15,19,14,19,34,11,37,20,12,21,27,28,23,9,27,36,27,21,33,25,33,27,23|11,70,13,24,17,22,28,36,15,44|11,20,32,23,19,19,73,18,38,39,36,47,31|22,23,15,17,14,14,10,17,32,3|22,13,26,21,27,30,21,22,35,22,20,25,28,22,35,22,16,21,29,29,34,30,17,25,6,14,23,28,25,31,40,22,33,37,16,33,24,41,30,24,34,17|6,12,8,8,12,10,17,9,20,18,7,8,6,7,5,11,15,50,14,9,13,31,6,10,22,12,14,9,11,12,24,11,22,22,28,12,40,22,13,17,13,11,5,26,17,11,9,14,20,23,19,9,6,7,23,13,11,11,17,12,8,12,11,10,13,20,7,35,36,5,24,20,28,23,10,12,20,72,13,19,16,8,18,12,13,17,7,18,52,17,16,15,5,23,11,13,12,9,9,5,8,28,22,35,45,48,43,13,31,7,10,10,9,8,18,19,2,29,176,7,8,9,4,8,5,6,5,6,8,8,3,18,3,3,21,26,9,8,24,13,10,7,12,15,21,10,20,14,9,6|33,22,35,27,23,35,27,36,18,32,31,28,25,35,33,33,28,24,29,30,31,29,35,34,28,28,27,28,27,33,31|18,26,22,16,20,12,29,17,18,20,10,14|17,17,11,16,16,13,13,14|31,22,26,6,30,13,25,22,21,34,16,6,22,32,9,14,14,7,25,6,17,25,18,23,12,21,13,29,24,33,9,20,24,17,10,22,38,22,8,31,29,25,28,28,25,13,15,22,26,11,23,15,12,17,13,12,21,14,21,22,11,12,19,12,25,24|19,37,25,31,31,30,34,22,26,25,23,17,27,22,21,21,27,23,15,18,14,30,40,10,38,24,22,17,32,24,40,44,26,22,19,32,21,28,18,16,18,22,13,30,5,28,7,47,39,46,64,34|22,22,66,22,22|28,10,27,17,17,14,27,18,11,22,25,28,23,23,8,63,24,32,14,49,32,31,49,27,17,21,36,26,21,26,18,32,33,31,15,38,28,23,29,49,26,20,27,31,25,24,23,35|21,49,30,37,31,28,28,27,27,21,45,13|11,23,5,19,15,11,16,14,17,15,12,14,16,9|20,32,21|15,16,15,13,27,14,17,14,15|21|17,10,10,11|16,13,12,13,15,16,20|15,13,19|17,20,19|18,15,20|15,23|21,13,10,14,11,15,14,23,17,12,17,14,9,21|14,17,18,6|25,23,17,25,48,34,29,34,38,42,30,50,58,36,39,28,27,35,30,34,46,46,39,51,46,75,66,20|45,28,35,41,43,56,37,38,50,52,33,44,37,72,47,20|80,52,38,44,39,49,50,56,62,42,54,59,35,35,32,31,37,43,48,47,38,71,56,53|51,25,36,54,47,71,53,59,41,42,57,50,38,31,27,33,26,40,42,31,25|26,47,26,37,42,15,60,40,43,48,30,25,52,28,41,40,34,28,41,38,40,30,35,27,27,32,44,31|32,29,31,25,21,23,25,39,33,21,36,21,14,23,33,27|31,16,23,21,13,20,40,13,27,33,34,31,13,40,58,24|24,17,18,18,21,18,16,24,15,18,33,21,14|24,21,29,31,26,18|23,22,21,32,33,24|30,30,21,23|29,23,25,18|10,20,13,18,28|12,17,18|20,15,16,16,25,21|18,26,17,22|16,15,15|25|14,18,19,16,14,20,28,13,28,39,40,29,25|27,26,18,17,20|25,25,22,19,14|21,22,18|10,29,24,21,21|13|14|25|20,29,22,11,14,17,17,13,21,11,19,17,18,20,8,21,18,24,21,15,27,21".split("|").map(b => b.split(",").map(Number));
  const NB = 66, OT_N = 39;
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast("Couldn't save: storage is full"); return false; } };
  const pad = n => String(n).padStart(2, "0");
  const dayStr = (d = new Date()) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const toDate = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const t = toDate(s); t.setDate(t.getDate() + n); return dayStr(t); };
  const fmtDay = (s, long) => toDate(s).toLocaleDateString(undefined, long ? { weekday: "short", month: "short", day: "numeric", year: "numeric" } : { weekday: "short", month: "short", day: "numeric" });
  const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !isNaN(toDate(s));
  const bname = b => BOOKS[b][1] === "Psalm" ? "Psalms" : BOOKS[b][1];
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], WD1 = ["S", "M", "T", "W", "T", "F", "S"];
  const ALLWD = [0, 1, 2, 3, 4, 5, 6];
  const MIN_PER_CH = 4;   // about four minutes to read an average chapter

  /* ================= references (validated against the KJV counts) ================= */
  const chs = (b0, b1) => { const out = []; for (let b = b0; b <= b1; b++) for (let c = 1; c <= VC[b].length; c++) out.push([b, c]); return out; };
  const books = list => { const out = []; list.forEach(b => { for (let c = 1; c <= VC[b].length; c++) out.push([b, c]); }); return out; };
  const findBook = n => { try { const i = C.findBookIndex(n); return i >= 0 && i < NB ? i : -1; } catch (e) { return -1; } };
  const norm = t => String(t || "").replace(/[\u2012-\u2015\u2212]/g, "-").replace(/\s+/g, " ").trim();
  // one passage -> { items: [[b,c(,1)]], label, w } or { error }
  function parseOne(tok, ctx) {
    tok = norm(tok).replace(/^[*\-\u2022]+\s*/, "").replace(/[.;,]+$/, "");
    if (!tok) return null;
    let b, rest;
    if (/^\d+(?:\s*[:.]\s*\d+)?(?:\s*-\s*\d+(?:\s*[:.]\s*\d+)?)?$/.test(tok) && ctx && ctx.b != null) { b = ctx.b; rest = tok;
      if (ctx.c != null && !/[:.]/.test(tok)) rest = ctx.c + ":" + tok;   // "Romans 8:1-11, 28" -> verse 28 of chapter 8
    } else {
      const m = tok.match(/^(.+?)\s*(\d+(?:\s*[:.]\s*\d+)?(?:\s*-\s*\d+(?:\s*[:.]\s*\d+)?)?)?$/);
      if (!m) return { error: tok };
      b = findBook(m[1]); rest = m[2] || "";
      if (b < 0) { const m2 = tok.match(/^(.+?)\s*$/); b = m2 ? findBook(m2[1]) : -1; rest = b >= 0 ? "" : rest; }
      if (b < 0) return { error: tok };
    }
    rest = rest.replace(/\s+/g, "").replace(/\./g, ":");
    const nc = VC[b].length, nv = c => VC[b][c - 1];
    if (ctx) { ctx.b = b; ctx.c = null; }
    if (!rest) return { items: chs(b, b), label: null, w: nc, whole: true };
    let m;
    if (nc === 1 && /^\d+(?:-\d+)?$/.test(rest) && rest !== "1") rest = "1:" + rest;   // Jude 3, Obadiah 1-4: verses of the only chapter
    if ((m = rest.match(/^(\d+)(?:-(\d+))?$/))) {
      let c1 = +m[1], c2 = m[2] ? +m[2] : c1;
      if (c1 < 1 || c2 > nc || c2 < c1) return { error: tok + " (" + bname(b) + " has " + nc + " chapter" + (nc === 1 ? "" : "s") + ")" };
      const items = []; for (let c = c1; c <= c2; c++) items.push([b, c]);
      return { items, label: null, w: items.length };
    }
    if ((m = rest.match(/^(\d+):(\d+)(?:-(\d+))?$/))) {
      const c = +m[1], v1 = +m[2], v2 = m[3] ? +m[3] : v1;
      if (c < 1 || c > nc) return { error: tok + " (" + bname(b) + " has " + nc + " chapters)" };
      if (v1 < 1 || v2 < v1 || v2 > nv(c)) return { error: tok + " (" + bname(b) + " " + c + " has " + nv(c) + " verses)" };
      if (ctx) ctx.c = c;
      const full = v1 === 1 && v2 === nv(c);
      return { items: [full ? [b, c] : [b, c, 1]], label: full ? null : BOOKS[b][1] + " " + c + ":" + v1 + (v2 > v1 ? "\u2013" + v2 : ""), w: full ? 1 : Math.max(0.2, (v2 - v1 + 1) / 25) };
    }
    if ((m = rest.match(/^(\d+):(\d+)-(\d+):(\d+)$/))) {
      const c1 = +m[1], v1 = +m[2], c2 = +m[3], v2 = +m[4];
      if (c1 < 1 || c2 > nc || c2 < c1 || v1 < 1 || v1 > nv(c1) || v2 < 1 || v2 > nv(c2) || (c1 === c2 && v2 < v1)) return { error: tok };
      const items = []; let verses = 0;
      for (let c = c1; c <= c2; c++) { const a = c === c1 ? v1 : 1, z = c === c2 ? v2 : nv(c); verses += z - a + 1; items.push(a === 1 && z === nv(c) ? [b, c] : [b, c, 1]); }
      if (ctx) ctx.c = c2;
      return { items, label: BOOKS[b][1] + " " + c1 + ":" + v1 + "\u2013" + c2 + ":" + v2, w: Math.max(0.2, verses / 25) };
    }
    return { error: tok };
  }
  // "John 1-5, Romans 8, Psalm 23" -> { units: [{items,label,w}], errors: [text] }; a chapter range becomes one unit per chapter
  function parsePassages(text) {
    const units = [], errors = [], ctx = {};
    norm(String(text || "").replace(/\n/g, ";")).split(/[;,]/).forEach(t => {
      if (!t.trim()) return;
      const r = parseOne(t, ctx); if (!r) return;
      if (r.error) { errors.push(r.error); return; }
      if (!r.label) r.items.forEach(it => units.push({ items: [it], label: null, w: 1 }));
      else units.push(r);
    });
    return { units, errors };
  }
  // Day-by-day text (what the AI writes, what Share exports, what you type):
  //   DAY 1: Title | John 1; Psalm 23        (title optional; "Day 1 - John 1, 2" works too)
  // -> { days: [{ items, label, title }], errors, dropped }
  function parseDayList(text) {
    const lines = String(text || "").replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/\r/g, "").split("\n");
    const days = [], errors = []; let dropped = 0;
    lines.forEach(l => {
      l = l.replace(/\*\*/g, "").trim();
      const m = l.match(/^(?:[-*\u2022]\s*)?day\s*(\d+)\s*[:.)\-\u2013\u2014]\s*(.*)$/i); if (!m) return;
      let body = m[2], title = "";
      const bar = body.split("|").map(x => x.trim());
      if (bar.length >= 2) { title = bar[0]; body = bar.slice(1).join(";"); }
      const r = parsePassages(body.replace(/\band\b/gi, ";"));
      dropped += r.errors.length; r.errors.forEach(e => errors.push("Day " + m[1] + ": " + e));
      if (!r.units.length) { if (body.trim() || title) errors.push("Day " + m[1] + ": no valid reading, skipped"); return; }
      days.push(mergeUnits(r.units, clip(title, 80)));
    });
    return { days, errors, dropped };
  }
  const clip = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trim() + "\u2026" : s; };
  // several units -> one day {items (chapters, de-duplicated), label (null if all whole chapters), title}
  function mergeUnits(units, title) {
    const items = [], seen = {};
    units.forEach(u => u.items.forEach(it => { const k = it[0] + ":" + it[1]; if (seen[k]) { if (!it[2]) seen[k].length = 2; return; } const x = it.slice(); seen[k] = x; items.push(x); }));
    const anyLabel = units.some(u => u.label);
    const label = anyLabel ? units.map(u => u.label || P.summarize(u.items)).join(" \u00b7 ") : null;
    return { items, label, title: title || "", w: units.reduce((a, u) => a + u.w, 0) };
  }

  /* ================= sources and the schedule ================= */
  const GOSPELS = [39, 40, 41, 42];
  const SOURCES = [
    ["bible", "Whole Bible"], ["ot", "Old Testament"], ["nt", "New Testament"], ["gospels", "Gospels"], ["pp", "Psalms & Proverbs"],
    ["mix", "Mix it up"], ["books", "Choose books"], ["passages", "Passages"], ["daylist", "Day by day"]
  ];
  const SRC_NAME = Object.fromEntries(SOURCES);
  const TRACKS = [["ot", "Old Testament"], ["nt", "New Testament"], ["ps", "Psalms"], ["pr", "Proverbs"], ["gos", "Gospels"]];
  function trackList(t, sel) {
    const has = k => sel.includes(k);
    if (t === "ot") { const ex = new Set([has("ps") ? 18 : -1, has("pr") ? 19 : -1]); return books(Array.from({ length: OT_N }, (_, i) => i).filter(b => !ex.has(b))); }
    if (t === "nt") return books(Array.from({ length: NB - OT_N }, (_, i) => i + OT_N).filter(b => !(has("gos") && GOSPELS.includes(b))));
    if (t === "ps") return chs(18, 18);
    if (t === "pr") return chs(19, 19);
    if (t === "gos") return books(GOSPELS);
    return [];
  }
  function unitsFor(cfg) {
    const one = list => ({ units: list.map(it => ({ items: [it], label: null, w: 1 })), errors: [] });
    switch (cfg.src) {
      case "bible": return one(chs(0, 65));
      case "ot": return one(chs(0, OT_N - 1));
      case "nt": return one(chs(OT_N, 65));
      case "gospels": return one(books(GOSPELS));
      case "pp": return one(books([18, 19]));
      case "books": return one(books((cfg.books || []).filter(b => b >= 0 && b < NB).sort((a, b) => a - b)));
      case "passages": return parsePassages(cfg.passages);
      default: return { units: [], errors: [] };
    }
  }
  const DEF_CFG = () => ({ name: "", src: "nt", books: [], passages: "", daylist: "", tracks: ["ot", "nt", "ps"], pace: "days", days: 30, cpd: 3, end: "", start: dayStr(), weekdays: ALLWD.slice() });
  function wdays(cfg) { const w = (cfg.weekdays || []).filter(x => x >= 0 && x <= 6); return w.length ? w : ALLWD.slice(); }
  // reading dates for n reading days from start, skipping rest days
  function datesFor(start, n, wd) { const out = []; let d = validDate(start) ? start : dayStr(), guard = 0; while (out.length < n && guard++ < 40000) { if (wd.includes(toDate(d).getDay())) out.push(d); d = addDays(d, 1); } return out; }
  function readingDaysUntil(start, end, wd) { if (!validDate(end)) return 0; let n = 0, d = validDate(start) ? start : dayStr(), guard = 0; while (d <= end && guard++ < 40000) { if (wd.includes(toDate(d).getDay())) n++; d = addDays(d, 1); } return n; }
  const splitN = (list, n) => Array.from({ length: n }, (_, d) => list.slice(Math.floor(d * list.length / n), Math.floor((d + 1) * list.length / n)));
  // balance units across n days by weight (chapters; a few verses weigh less)
  function splitUnits(units, n) {
    const W = units.reduce((a, u) => a + u.w, 0), out = Array.from({ length: n }, () => []); let acc = 0;
    units.forEach((u, i) => { const mid = acc + u.w / 2; acc += u.w; let d = Math.min(n - 1, Math.floor(mid / W * n)); out[d].push(u); });
    // no empty days: pull a unit forward/back when the weights left a gap (units >= n)
    for (let d = 0; d < n; d++) if (!out[d].length) { const src = out.findIndex((x, j) => x.length > 1 && j !== d); if (src < 0) break; if (src < d) out[d].unshift(out[src].pop()); else out[d].push(out[src].shift()); }
    return out;
  }
  // build(cfg) -> { days: [{items,label,title}], dates, total (chapters), perDay, minutes, end, errors, warn }
  function build(cfg) {
    cfg = Object.assign(DEF_CFG(), cfg || {});
    const wd = wdays(cfg), start = validDate(cfg.start) ? cfg.start : dayStr();
    let days = [], errors = [], warn = "";
    const paceN = W => {
      if (cfg.pace === "cpd") return Math.ceil(W / Math.max(0.5, +cfg.cpd || 1));
      if (cfg.pace === "end") return readingDaysUntil(start, cfg.end, wd);
      return Math.round(+cfg.days || 0);
    };
    if (cfg.src === "daylist") {
      const r = parseDayList(cfg.daylist); days = r.days; errors = r.errors;
    } else if (cfg.src === "mix") {
      const sel = (cfg.tracks || []).filter(t => TRACKS.some(x => x[0] === t));
      if (!sel.length) errors.push("Pick at least one part to mix");
      const lists = sel.map(t => trackList(t, sel)), longest = Math.max(0, ...lists.map(l => l.length));
      let n = cfg.pace === "cpd" ? Math.ceil(longest / Math.max(1, Math.round(+cfg.cpd || 1))) : paceN(longest);
      if (cfg.pace === "end" && !validDate(cfg.end)) errors.push("Pick an end date");
      n = Math.max(0, Math.min(n, 3650));
      if (n && longest) {
        const parts = lists.map((l, i) => {
          // Psalms / Proverbs repeat when the plan is longer than they are (one a day, from the start again)
          if ((sel[i] === "ps" || sel[i] === "pr") && l.length < n) return Array.from({ length: n }, (_, d) => [l[d % l.length]]);
          return splitN(l, n);
        });
        for (let d = 0; d < n; d++) { const items = [].concat(...parts.map(p => p[d])); if (items.length) days.push({ items, label: null, title: "", w: items.length }); }
        if (lists.some((l, i) => (sel[i] === "ps" || sel[i] === "pr") && l.length < n)) warn = "Psalms and Proverbs start over when they run out.";
      }
    } else {
      const r = unitsFor(cfg); errors = r.errors.map(e => "Not found: " + e);
      const units = r.units, W = units.reduce((a, u) => a + u.w, 0);
      if (cfg.src === "books" && !units.length) errors.push("Pick at least one book");
      if (cfg.src === "passages" && !units.length && !errors.length) errors.push("Type the passages to read, like John 1-5, Romans 8, Psalm 23");
      if (cfg.pace === "end" && !validDate(cfg.end)) errors.push("Pick an end date");
      else if (cfg.pace === "end" && cfg.end < start) errors.push("The end date is before the start");
      let n = paceN(W);
      if (units.length && n > units.length) { warn = "Only " + units.length + " reading" + (units.length === 1 ? "" : "s") + " to share out, so the plan is " + units.length + " day" + (units.length === 1 ? "" : "s") + "."; n = units.length; }
      n = Math.max(0, Math.min(n, 3650));
      if (n && units.length) days = splitUnits(units, n).map(us => mergeUnits(us, ""));
    }
    days = days.filter(d => d.items.length);
    const dates = datesFor(start, days.length, wd);
    const total = days.reduce((a, d) => a + d.w, 0), perDay = days.length ? total / days.length : 0;
    return { days, dates, total, perDay, minutes: Math.round(perDay * MIN_PER_CH), end: dates[dates.length - 1] || "", start, weekdays: wd, errors, warn };
  }
  const perDayText = x => { const r = x < 1 ? Math.round(x * 10) / 10 : Math.round(x); return "~" + (x < 1 ? (x <= 0.6 ? "a short passage" : "1 chapter") : r + " chapter" + (r === 1 ? "" : "s")) + " a day"; };
  function summaryLine(b) {
    if (!b.days.length) return "";
    return b.days.length + " day" + (b.days.length === 1 ? "" : "s") + ", " + perDayText(b.perDay) + (b.minutes ? " (about " + b.minutes + " min)" : "") + ", finishes " + fmtDay(b.end);
  }
  const dayText = d => d.label || P.summarize(d.items);
  function blurbOf(cfg, b) {
    const what = cfg.src === "mix" ? (cfg.tracks || []).map(t => (TRACKS.find(x => x[0] === t) || [, t])[1]).join(" + ") : cfg.src === "books" ? ((cfg.books || []).length === 1 ? bname(cfg.books[0]) : (cfg.books || []).length + " books") : cfg.src === "ai" || (cfg.src === "daylist" && cfg.ai) ? "Made with AI" : SRC_NAME[cfg.src] || "";
    const wd = wdays(cfg); const wdT = wd.length === 7 ? "" : " \u00b7 " + (wd.length === 5 && !wd.includes(0) && !wd.includes(6) ? "weekdays" : wd.map(x => WD[x]).join(" "));
    return (what ? what + " \u00b7 " : "") + b.days.length + " days \u00b7 " + perDayText(b.perDay) + wdT;
  }

  /* ================= storage ================= */
  const list = () => { const a = load(P.key, []); return Array.isArray(a) ? a.filter(x => x && x.id) : []; };
  const get = id => list().find(x => x.id === id) || null;
  const newId = () => "my-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function toRecord(cfg, b, prev) {
    const days = b.days.map(d => d.items.map(it => it.slice()));
    const labels = b.days.map(d => d.label || null), titles = b.days.map(d => d.title || "");
    const wd = wdays(cfg);
    const c = Object.assign({}, cfg); delete c.id;
    return {
      id: prev ? prev.id : newId(), v: 1, name: clip(cfg.name || "My reading plan", 60) || "My reading plan", days,
      labels: labels.some(Boolean) ? labels : null, titles: titles.some(Boolean) ? titles : null,
      weekdays: wd.length === 7 ? null : wd, start: validDate(cfg.start) && cfg.start > dayStr() ? cfg.start : null,
      blurb: blurbOf(cfg, b), cfg: c, created: prev ? prev.created : Date.now(), updated: Date.now()
    };
  }
  // 10.3: "on" | "paused" | "off" | null (older bridge: the one active plan)
  const status = id => { if (P.status) return P.status(id); const s = P.state(); return s && s.p.id === id ? "on" : P.stash()[id] ? "paused" : null; };
  function savePlan(rec) { const all = list(), i = all.findIndex(x => x.id === rec.id); if (i >= 0) all[i] = rec; else all.unshift(rec); save(P.key, all); P.refresh(); return rec; }
  function remove(id) {
    if (P.remove) P.remove(id);   // 10.3: stop following it (the plans you follow live in P.multiKey)
    save(P.key, list().filter(x => x.id !== id));
    const act = load(P.activeKey, null); if (act && act.id === id) { try { localStorage.removeItem(P.activeKey); } catch (e) {} }
    const s = P.stash(); if (s[id]) { delete s[id]; save(P.stashKey, s); }
    P.refresh();
  }
  function exportText(id) {
    const r = get(id); if (!r) return "";
    const wd = r.weekdays && r.weekdays.length < 7 ? r.weekdays.map(x => WD[x]).join(", ") : "every day";
    const lines = ["Bibley reading plan: " + r.name, r.days.length + " days \u00b7 reading " + wd, ""];
    r.days.forEach((d, i) => {
      const t = r.titles && r.titles[i]; const refs = r.labels && r.labels[i] ? r.labels[i].replace(/ \u00b7 /g, "; ").replace(/\u2013/g, "-") : P.summarize(d).replace(/ \u00b7 /g, "; ").replace(/\u2013/g, "-");
      lines.push("DAY " + (i + 1) + ": " + (t ? t + " | " : "") + refs);
    });
    return lines.join("\n");
  }
  // a saved plan as day-by-day text, for editing plans that have no builder settings
  function toDayList(r) { return exportText(r.id).split("\n").filter(l => /^DAY /.test(l)).join("\n"); }

  /* ================= AI ================= */
  const AI_SYSTEM = "You design Bible reading plans as a careful, denominationally neutral Bible teacher.\n" +
    "The user describes the plan they want (a topic, a part of the Bible, a length). Make a day-by-day plan that fits it. If no length is given, make 30 days. Never more than 120 days.\n" +
    "Use the 66-book Protestant canon, standard English book names (Genesis, Psalms, Song of Solomon, 1 Corinthians, Revelation) and King James Version chapter and verse numbering. Only give references you are completely sure exist.\n" +
    "Each day has 1 to 4 readings: whole chapters (John 15), chapter ranges (Romans 1-3) or verse ranges (Matthew 6:5-15). Keep each day to about 5-20 minutes of reading unless asked otherwise.\n" +
    "For a topic, pick the passages that teach it best, in a sensible order. For a book or section, read it in order.\n\n" +
    "Reply with ONLY lines in this exact format and nothing else (no numbering, headings, notes or explanation):\n" +
    "NAME: <a short plan name>\n" +
    "DAY <n>: <a short title for the day> | <reference>; <reference>\n\n" +
    "If the request has nothing to do with the Bible or reading plans, reply with exactly: NONE";
  function parseAI(text) {
    const t = String(text || "").replace(/<think>[\s\S]*?(<\/think>|$)/g, "");
    if (/^\s*NONE\b/i.test(t)) return { none: true, days: [], errors: [], name: "" };
    const nm = t.match(/^\s*\**\s*NAME\s*\**\s*:\s*(.+)$/im);
    const r = parseDayList(t);
    r.name = nm ? clip(nm[1].replace(/\*\*/g, ""), 60) : "";
    return r;
  }
  // -> { name, daylist (validated text for the builder), days, dropped, errors } ; throws on no AI / offline / nothing usable
  async function aiBuild(request) {
    const AI = window.BibleyAI;
    if (!AI || !AI.raw) throw Object.assign(new Error("no-ai"), { code: "no-ai" });
    if (navigator.onLine === false) throw Object.assign(new Error("offline"), { code: "offline" });
    const q = clip(request, 400), m = q.match(/(\d{1,3})\s*days?/i), want = m ? Math.min(120, +m[1]) : /\bmonth\b/i.test(q) ? 30 : /\bweek\b/i.test(q) ? 7 : 30;
    const text = await AI.raw(AI_SYSTEM, "Make a Bible reading plan: " + q, { maxTokens: Math.min(4000, 260 + want * 34), accept: t => /\bNONE\b/.test(t) || parseAI(t).days.length > 0 });
    const r = parseAI(text);
    if (r.none) throw Object.assign(new Error("none"), { code: "none" });
    if (!r.days.length) throw Object.assign(new Error("empty"), { code: "empty" });
    const daylist = r.days.map((d, i) => "DAY " + (i + 1) + ": " + (d.title ? d.title + " | " : "") + (d.label || P.summarize(d.items)).replace(/ \u00b7 /g, "; ").replace(/\u2013/g, "-")).join("\n");
    try { console.info("[Bibley Plan maker] AI gave " + (r.days.length) + " valid day(s), dropped " + r.dropped + " bad reference(s)"); } catch (e) {}
    return { name: r.name, daylist, days: r.days, dropped: r.dropped, errors: r.errors, provider: AI.last && AI.last.provider };
  }
  const aiErr = e => { const c = e && (e.code || e.message); return c === "offline" || navigator.onLine === false ? "You're offline, so the AI can't be reached. The rest of the plan maker works offline." : c === "no-ai" ? "The AI isn't available here." : c === "none" ? "The AI couldn't make a reading plan from that. Try a topic or part of the Bible." : c === "empty" ? "The AI's answer had no references Bibley could check. Try again or rephrase." : "Couldn't reach the AI right now. Try again in a moment."; };

  /* ================= builder sheet ================= */
  let cfg = null, editing = null;
  function open(arg) {
    editing = null;
    if (typeof arg === "string") { const r = get(arg); if (r) { editing = r; cfg = Object.assign(DEF_CFG(), r.cfg || { src: "daylist", daylist: toDayList(r) }, { name: r.name }); if (cfg.src === "ai") cfg.src = "daylist"; if (!cfg.daylist && cfg.src === "daylist") cfg.daylist = toDayList(r); } }
    else cfg = Object.assign(DEF_CFG(), arg || {});
    if (!validDate(cfg.start) || (cfg.start < dayStr() && !editing)) cfg.start = dayStr();
    ui.openSheet("planmaker", editing ? "Edit plan" : "Make your own plan", body => drawBuilder(body));
  }
  function drawBuilder(body) {
    const wd = wdays(cfg);
    const root = h(`<div class="pm">
      <div class="fx-card pm-ai">
        <div class="fx-eyebrow">Ask AI to build it</div>
        <div class="pm-airow"><input class="fx-input" data-k="aiq" maxlength="400" placeholder="30 days on prayer \u00b7 Paul's letters in a month" aria-label="Describe the plan for the AI"><button class="fx-btn primary" data-a="ai">Build</button></div>
        <div class="fx-muted pm-aimsg" aria-live="polite">Every reference is checked against the KJV. You can edit the plan before saving.</div>
        <button class="fx-btn small pm-quizbtn" data-a="quiz">Help me build a plan</button>
      </div>
      <label class="pm-lab">Plan name<input class="fx-input" data-k="name" maxlength="60" placeholder="My reading plan" value="${esc(cfg.name)}"></label>
      <div class="pm-lab">What to read</div>
      <div class="pm-src" role="tablist">${SOURCES.map(([k, t]) => `<button type="button" class="fx-tab${cfg.src === k ? " on" : ""}" data-src="${k}" role="tab" aria-selected="${cfg.src === k}">${esc(t)}</button>`).join("")}</div>
      <div class="pm-srcpanel"></div>
      <div class="pm-pace">
        <div class="pm-lab">Pace</div>
        <div class="fx-seg" role="radiogroup"><button type="button" data-pace="days">Days</button><button type="button" data-pace="cpd">Chapters a day</button><button type="button" data-pace="end">End date</button></div>
        <div class="pm-paceval"></div>
      </div>
      <div class="pm-two">
        <label class="pm-lab">Start<input type="date" class="fx-input" data-k="start" value="${esc(cfg.start)}"></label>
      </div>
      <div class="pm-lab">Read on</div>
      <div class="pm-wd">${ALLWD.map(i => `<button type="button" class="pm-wdb${wd.includes(i) ? " on" : ""}" data-wd="${i}" aria-pressed="${wd.includes(i)}" aria-label="${WD[i]}">${WD1[i]}</button>`).join("")}</div>
      <div class="fx-muted pm-wdnote"></div>
      <div class="fx-card gold pm-preview" aria-live="polite"></div>
      <div class="pm-save">${editing ? "" : '<button class="fx-btn" data-a="save">Save</button>'}<button class="fx-btn primary" data-a="savestart">${editing ? "Save changes" : "Save & start"}</button></div>
    </div>`);
    body.append(root);
    const $ = s => root.querySelector(s);
    let tmr = 0; const later = () => { clearTimeout(tmr); tmr = setTimeout(preview, 140); };
    $('[data-k="name"]').oninput = e => { cfg.name = e.target.value; };
    $('[data-k="start"]').onchange = e => { cfg.start = validDate(e.target.value) ? e.target.value : dayStr(); preview(); };
    root.querySelectorAll("[data-src]").forEach(b => b.onclick = () => { cfg.src = b.dataset.src; root.querySelectorAll("[data-src]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b); }); drawSrc(); preview(); });
    root.querySelectorAll("[data-pace]").forEach(b => b.onclick = () => { cfg.pace = b.dataset.pace; drawPace(); preview(); });
    root.querySelectorAll("[data-wd]").forEach(b => b.onclick = () => {
      const i = +b.dataset.wd, w = wdays(cfg).slice(), on = w.includes(i);
      if (on && w.length === 1) { toast("Keep at least one reading day"); return; }
      cfg.weekdays = on ? w.filter(x => x !== i) : w.concat(i).sort();
      b.classList.toggle("on", !on); b.setAttribute("aria-pressed", !on); preview();
    });
    $('[data-a="quiz"]').onclick = () => quiz();
    const aiq = $('[data-k="aiq"]'), aib = $('[data-a="ai"]'), aimsg = $(".pm-aimsg");
    const runAI = async () => {
      const q = aiq.value.trim(); if (!q) { aiq.focus(); return; }
      aib.disabled = true; aib.textContent = "Building\u2026"; aimsg.textContent = "Asking the AI and checking every reference\u2026"; aimsg.classList.remove("pm-err");
      try {
        const r = await aiBuild(q);
        if (!ui.isOpen("planmaker")) return;
        cfg.src = "daylist"; cfg.daylist = r.daylist; if (!cfg.name || !editing) cfg.name = r.name || clip(q, 60); cfg.ai = q;
        const keepQ = q; ui.openSheet("planmaker", editing ? "Edit plan" : "Make your own plan", b => drawBuilder(b));
        const m = document.querySelector(".pm-aimsg"); if (m) m.textContent = "Built " + r.days.length + " days" + (r.dropped ? ", dropped " + r.dropped + " reference" + (r.dropped === 1 ? "" : "s") + " that aren't in the KJV" : "") + ". Edit below, then save.";
        const qi = document.querySelector('.pm [data-k="aiq"]'); if (qi) qi.value = keepQ;
      } catch (e) {
        aimsg.textContent = aiErr(e); aimsg.classList.add("pm-err");
      } finally { if (aib.isConnected) { aib.disabled = false; aib.textContent = "Build"; } }
    };
    aib.onclick = runAI; aiq.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); runAI(); } };
    function drawSrc() {
      const p = $(".pm-srcpanel"); p.innerHTML = "";
      $(".pm-pace").hidden = cfg.src === "daylist";
      if (cfg.src === "books") {
        const sel = new Set(cfg.books || []);
        const grp = (t, a, z) => `<div class="pm-bgrp"><div class="pm-bhead"><b>${t}</b><button type="button" class="fx-btn small" data-all="${a}-${z}">All</button><button type="button" class="fx-btn small" data-none="${a}-${z}">None</button></div><div class="pm-books">${Array.from({ length: z - a + 1 }, (_, i) => a + i).map(b => `<label class="pm-book"><input type="checkbox" value="${b}"${sel.has(b) ? " checked" : ""}><span>${esc(bname(b))}</span><small>${VC[b].length}</small></label>`).join("")}</div></div>`;
        p.innerHTML = grp("Old Testament", 0, OT_N - 1) + grp("New Testament", OT_N, NB - 1);
        const sync = () => { cfg.books = [...p.querySelectorAll("input:checked")].map(x => +x.value).sort((a, b) => a - b); preview(); };
        p.querySelectorAll("input").forEach(x => x.onchange = sync);
        p.querySelectorAll("[data-all],[data-none]").forEach(b => b.onclick = () => { const [a, z] = (b.dataset.all || b.dataset.none).split("-").map(Number); p.querySelectorAll("input").forEach(x => { if (+x.value >= a && +x.value <= z) x.checked = !!b.dataset.all; }); sync(); });
      } else if (cfg.src === "passages") {
        p.innerHTML = '<textarea class="fx-textarea pm-ta" data-k="passages" placeholder="John 1-5, Romans 8, Psalm 23, Matthew 5:1-12" aria-label="Passages to read"></textarea><div class="fx-muted">Books, chapters (John 1-5) or verses (Matthew 5:1-12), separated by commas. They are shared out over the days in this order.</div>';
        const ta = p.querySelector("textarea"); ta.value = cfg.passages || ""; ta.oninput = () => { cfg.passages = ta.value; later(); };
      } else if (cfg.src === "daylist") {
        p.innerHTML = '<textarea class="fx-textarea pm-ta pm-tall" data-k="daylist" spellcheck="false" placeholder="DAY 1: Ask | Matthew 6:5-15\nDAY 2: Keep asking | Luke 11:1-13; Psalm 5" aria-label="Day by day readings"></textarea><div class="fx-muted">One line per day: <code>DAY 1: title | John 1; Psalm 23</code> (the title is optional). Paste a plan someone shared here too.</div>';
        const ta = p.querySelector("textarea"); ta.value = cfg.daylist || ""; ta.oninput = () => { cfg.daylist = ta.value; later(); };
      } else if (cfg.src === "mix") {
        const t = cfg.tracks || [];
        p.innerHTML = '<div class="fx-muted" style="margin-bottom:6px">Each day gets some of every part you pick, like one Old Testament + one New Testament chapter + one psalm.</div><div class="pm-tracks">' + TRACKS.map(([k, n]) => `<button type="button" class="fx-chip pm-track${t.includes(k) ? " on" : ""}" data-t="${k}" aria-pressed="${t.includes(k)}">${esc(n)}</button>`).join("") + "</div>";
        p.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { const k = b.dataset.t, on = (cfg.tracks || []).includes(k); cfg.tracks = on ? cfg.tracks.filter(x => x !== k) : (cfg.tracks || []).concat(k); b.classList.toggle("on", !on); b.setAttribute("aria-pressed", !on); preview(); });
      }
    }
    function drawPace() {
      root.querySelectorAll("[data-pace]").forEach(b => b.classList.toggle("on", b.dataset.pace === cfg.pace));
      const v = $(".pm-paceval");
      if (cfg.pace === "days") v.innerHTML = `<label class="pm-inline"><input type="number" class="fx-input" data-k="days" min="1" max="3650" inputmode="numeric" value="${+cfg.days || 30}"> reading days</label><div class="pm-quick">${[7, 30, 90, 180, 365].map(n => `<button type="button" class="fx-chip" data-n="${n}">${n}</button>`).join("")}</div>`;
      else if (cfg.pace === "cpd") v.innerHTML = `<label class="pm-inline"><input type="number" class="fx-input" data-k="cpd" min="1" max="150" step="1" inputmode="numeric" value="${+cfg.cpd || 3}"> ${cfg.src === "mix" ? "of each part" : "chapters"} a day</label><div class="pm-quick">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="fx-chip" data-n="${n}">${n}</button>`).join("")}</div>`;
      else v.innerHTML = `<label class="pm-inline">Finish by <input type="date" class="fx-input" data-k="end" value="${esc(cfg.end || addDays(cfg.start || dayStr(), 29))}"></label>`;
      if (cfg.pace === "end" && !validDate(cfg.end)) cfg.end = addDays(cfg.start || dayStr(), 29);
      const inp = v.querySelector("input"), k = inp.dataset.k;
      inp.oninput = () => { cfg[k] = k === "end" ? inp.value : +inp.value; later(); };
      v.querySelectorAll("[data-n]").forEach(b => b.onclick = () => { inp.value = b.dataset.n; cfg[k] = +b.dataset.n; preview(); });
    }
    function preview() {
      const b = build(cfg), pv = $(".pm-preview"), wdn = $(".pm-wdnote");
      const w = wdays(cfg); wdn.textContent = w.length === 7 ? "Every day" : (7 - w.length) + " rest day" + (7 - w.length === 1 ? "" : "s") + " a week (" + ALLWD.filter(x => !w.includes(x)).map(x => WD[x]).join(", ") + "): skipped, and they don't break your streak.";
      let html = '<div class="fx-eyebrow">Preview</div>';
      if (b.days.length) {
        html += `<div class="pm-sum">${esc(summaryLine(b))}</div>`;
        html += '<ol class="pm-days">' + b.days.slice(0, 5).map((d, i) => `<li><span class="pm-dn">Day ${i + 1} \u00b7 ${esc(fmtDay(b.dates[i]))}</span>${d.title ? `<span class="pm-dt">${esc(d.title)}</span>` : ""}<span class="pm-dr">${esc(dayText(d))}</span></li>`).join("") + "</ol>";
        if (b.days.length > 5) html += `<div class="fx-muted">\u2026 and ${b.days.length - 5} more day${b.days.length - 5 === 1 ? "" : "s"}, ending with ${esc(dayText(b.days[b.days.length - 1]))}</div>`;
      } else html += '<p class="fx-muted" style="margin:8px 0 0">Pick what to read and a pace to see your plan.</p>';
      if (b.warn) html += `<div class="fx-muted pm-warn">${esc(b.warn)}</div>`;
      if (b.minutes > 90) html += `<div class="fx-muted pm-warn">That's a lot each day. More days or fewer chapters makes it easier to keep going.</div>`;
      if (b.errors.length) html += `<div class="pm-errs">${b.errors.slice(0, 6).map(e => `<div>\u26a0 ${esc(e)}${cfg.src === "daylist" || cfg.src === "passages" ? " (left out)" : ""}</div>`).join("")}${b.errors.length > 6 ? `<div>\u2026 ${b.errors.length - 6} more</div>` : ""}</div>`;
      pv.innerHTML = html;
      root.querySelectorAll('[data-a="save"],[data-a="savestart"]').forEach(x => x.disabled = !b.days.length);
      return b;
    }
    const doSave = async startIt => {
      const b = build(cfg); if (!b.days.length) { toast("Nothing to read yet"); return; }
      if (!cfg.name.trim()) cfg.name = defaultName(cfg, b);
      const rec = savePlan(toRecord(cfg, b, editing));
      const stNow = status(rec.id), isActive = stNow === "on" || stNow === "paused";
      if (editing) { toast(isActive ? "Plan saved. Your progress is kept." : "Plan saved"); editing = rec; if (!isActive && startIt && await bConfirm("Start this plan now? It runs alongside the plans you already follow.", { title: "Start plan?", okLabel: "Start", cancelLabel: "Not now" })) P.start(rec.id); P.open(); return; }
      if (startIt) P.start(rec.id);   // 10.3: it joins the plans you follow (nothing is switched off)
      else toast("Saved to My plans");
      P.open();
    };
    $('[data-a="savestart"]').onclick = () => doSave(true);
    const sb = $('[data-a="save"]'); if (sb) sb.onclick = () => doSave(false);
    drawSrc(); drawPace(); preview();
  }
  function defaultName(c, b) {
    if (c.src === "books" && (c.books || []).length === 1) return bname(c.books[0]) + " in " + b.days.length + " days";
    if (c.src === "mix") return "Mixed plan \u00b7 " + b.days.length + " days";
    if (SRC_NAME[c.src] && !/passages|daylist/.test(c.src)) return SRC_NAME[c.src] + " in " + b.days.length + " days";
    return "My reading plan";
  }

  /* ================= manage one plan ================= */
  function manage(id) {
    const r = get(id); if (!r) { P.open(); return; }
    // 10.3: "on" = you follow it, "paused" = progress kept (Resume)
    const stt = status(id), active = stt === "on", paused = stt === "paused", st = active || paused ? (P.stateOf ? P.stateOf(id) : P.state()) : null, saved = paused ? { done: st ? st.p.done : (P.stash()[id] || {}).done } : null;
    ui.openSheet("planmanage", r.name, body => {
      const done = st ? st.doneCount : 0;
      const wd = r.weekdays && r.weekdays.length < 7 ? r.weekdays.map(x => WD[x]).join(" ") : "Every day";
      const el = h(`<div class="pm pm-manage">
        <div class="fx-card"><label class="pm-lab">Name<div class="pm-airow"><input class="fx-input" data-k="name" maxlength="60" value="${esc(r.name)}"><button class="fx-btn" data-a="rename">Rename</button></div></label>
          <div class="fx-muted" style="margin-top:8px">${esc(r.blurb || r.days.length + " days")}<br>${r.days.length} days \u00b7 ${esc(wd)}${active ? " \u00b7 following" + (done ? ", " + done + " done" : "") : paused ? " \u00b7 paused" + (done ? ", " + done + " done" : "") : ""}${r.start && r.start > dayStr() ? " \u00b7 starts " + esc(fmtDay(r.start)) : ""}</div></div>
        <div class="pm-acts2">
          ${active ? '<button class="fx-btn" data-a="pause">Pause</button>' : paused ? '<button class="fx-btn primary" data-a="resume">Resume</button>' : '<button class="fx-btn primary" data-a="start">Start</button>'}
          <button class="fx-btn" data-a="edit">Edit readings</button>
          ${active || paused ? '<button class="fx-btn" data-a="restart">Restart from Day 1</button><button class="fx-btn" data-a="stop">Stop this plan</button>' : ""}
          <button class="fx-btn" data-a="share">Share as text</button>
          <button class="fx-btn danger" data-a="del">Delete</button>
        </div>
        <div class="fx-card pm-alldays"><div class="fx-eyebrow">All days</div><ol class="pm-days">${r.days.map((d, i) => `<li class="${st && st.p.done && st.p.done[i] ? "done" : ""}"><span class="pm-dn">Day ${i + 1}</span>${r.titles && r.titles[i] ? `<span class="pm-dt">${esc(r.titles[i])}</span>` : ""}<span class="pm-dr">${esc((r.labels && r.labels[i]) || P.summarize(d))}</span></li>`).join("")}</ol></div>
      </div>`);
      body.append(el);
      const q = s => el.querySelector(s);
      q('[data-a="rename"]').onclick = () => { const v = clip(q('[data-k="name"]').value, 60); if (!v) return; const x = get(id); x.name = v; x.updated = Date.now(); savePlan(x); toast("Renamed"); manage(id); };
      const sb = q('[data-a="start"]'); if (sb) sb.onclick = () => { if (P.start(id) !== false) P.open(); };   // 10.3: runs alongside your other plans
      const rb = q('[data-a="resume"]'); if (rb) rb.onclick = () => { if (P.start(id, { resume: true }) !== false) P.open(); };
      const pb = q('[data-a="pause"]'); if (pb) pb.onclick = () => { P.pause(id); manage(id); };
      const xb = q('[data-a="stop"]'); if (xb) xb.onclick = async () => { if (!(await bConfirm('Stop following "' + r.name + '"? It leaves Today and its progress is cleared. Chapters you read, your streak and your other plans stay.', { title: "Stop this plan?", okLabel: "Stop plan", danger: true }))) return; P.stop(id); manage(id); };
      const rs = q('[data-a="restart"]'); if (rs) rs.onclick = async () => { if (!(await bConfirm("Restart this plan from Day 1? Your streak and your other plans stay.", { title: "Restart plan?", okLabel: "Restart" }))) return; P.start(id); P.open(); };
      q('[data-a="edit"]').onclick = () => open(id);
      q('[data-a="share"]').onclick = async () => {
        const t = exportText(id);
        if (navigator.share) { try { await navigator.share({ title: r.name, text: t }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
        toast(await ui.copyText(t) ? "Plan copied. Paste it anywhere; paste it into Day by day to import it." : "Couldn't copy");
      };
      q('[data-a="del"]').onclick = async () => { if (!(await bConfirm('Delete "' + r.name + '"?' + (active ? " You follow it now; its progress goes too (your streak stays)." : ""), { title: "Delete plan?", okLabel: "Delete", danger: true }))) return; remove(id); toast("Plan deleted"); P.open(); };
    });
  }

  /* ================= Help me build a plan (questionnaire) ================= */
  const GOALS = [["bible", "Read the whole Bible"], ["start", "Just get started"], ["nt", "The New Testament"], ["gospels", "Know Jesus (the Gospels)"], ["pp", "Psalms & Proverbs"], ["topic", "Grow in a topic"]];
  const TOPICS = ["Prayer", "Anxiety & peace", "Faith", "Forgiveness", "Hope", "Love", "Wisdom", "Grief"];
  const EXP = [["new", "New to the Bible"], ["some", "I've read some"], ["lots", "I read it often"]];
  const MINS = [5, 10, 15, 20, 30];
  const DPW = [[7, "Every day"], [6, "6 days"], [5, "Weekdays"], [3, "3 days"]];
  const LEN = [[30, "30 days"], [90, "90 days"], [365, "A year"], [0, "Custom"]];
  const WD_FOR = { 7: ALLWD.slice(), 6: [1, 2, 3, 4, 5, 6], 5: [1, 2, 3, 4, 5], 3: [1, 3, 5] };
  // Starter path for "Just get started": the life of Jesus, the early church, then letters, psalms and Genesis
  const STARTER = [40, 42, 43, 49, 58, 44, 61, 47, 0, 39, 41, 19, 50, 52, 59, 48];
  // offline rules: answers -> builder cfg (topic plans go to the AI)
  function quizCfg(a) {
    const wd = WD_FOR[a.dpw] || ALLWD.slice(), start = dayStr();
    const len = Math.max(1, Math.min(3650, +a.len || 30)), end = addDays(start, len - 1);
    const readingDays = readingDaysUntil(start, end, wd), cpd = Math.max(1, Math.round((+a.mins || 10) / MIN_PER_CH));
    const base = { start, weekdays: wd, pace: "end", end };
    if (a.goal === "bible") {
      if (a.exp === "lots") return Object.assign(base, { src: "bible", name: "Bible in " + lenName(len) });
      return Object.assign(base, { src: "mix", tracks: (a.mins || 10) >= 15 ? ["ot", "nt", "ps"] : ["ot", "nt"], name: "Bible in " + lenName(len) });
    }
    if (a.goal === "nt") return Object.assign(base, { src: a.exp === "new" && (a.mins || 10) >= 10 ? "mix" : "nt", tracks: ["nt", "ps"], name: "New Testament in " + lenName(len) });
    if (a.goal === "gospels") return Object.assign(base, { src: "gospels", name: "The Gospels in " + lenName(len) });
    if (a.goal === "pp") return Object.assign(base, { src: "pp", name: "Psalms & Proverbs in " + lenName(len) });
    // just get started: as many chapters as minutes x days allow, along the starter path
    const want = Math.max(readingDays, Math.min(cpd * readingDays, 1189)), pick = []; let n = 0;
    const rest = Array.from({ length: NB - OT_N }, (_, k) => k + OT_N).concat([18], Array.from({ length: OT_N }, (_, k) => k));
    for (const b of (a.exp === "lots" ? [44, 45, 46, 47, 48, 49, 50, 51, 22, 18] : []).concat(STARTER, rest)) { if (n >= want) break; if (!pick.includes(b)) { pick.push(b); n += VC[b].length; } }
    return Object.assign(base, { src: "passages", passages: pick.map(bname).join(", "), name: "Getting started" });
  }
  const lenName = n => n === 365 ? "a year" : n === 30 ? "30 days" : n === 90 ? "90 days" : n + " days";
  function quiz(opts) {
    opts = opts || {};
    const a = { goal: "", topic: "", exp: "", mins: 10, dpw: 7, len: 30 };
    const steps = ["goal", "topic", "exp", "mins", "dpw", "len"];
    let i = opts.firstRun ? -1 : 0, result = null;
    const title = "Help me build a plan";
    const go = () => ui.openSheet("planquiz", title, draw);
    function next() { i++; while (steps[i] === "topic" && a.goal !== "topic") i++; if (i >= steps.length) finish(); else go(); }
    function back() { i--; while (steps[i] === "topic" && a.goal !== "topic") i--; if (i < 0 && !opts.firstRun) i = 0; go(); }
    const chips = (list, cur, key) => `<div class="pm-qopts">${list.map(([v, t]) => `<button type="button" class="pm-qopt${String(cur) === String(v) ? " on" : ""}" data-v="${esc(v)}" data-key="${key}">${esc(t)}</button>`).join("")}</div>`;
    function draw(body) {
        const s = steps[i], dots = steps.filter(x => x !== "topic" || a.goal === "topic"), pos = dots.indexOf(s);
      let inner = "";
      if (i < 0) inner = `<div class="pm-qhi"><div class="pm-qic">\u2728</div><h3>Welcome to Bibley</h3><p class="fx-muted">Want a reading plan made just for you? A few quick taps and it's ready. You can change it any time.</p></div><button class="fx-btn primary block" data-a="begin">Let's build my plan</button><button class="fx-btn block pm-skip" data-a="skip">Skip for now</button>`;
      else if (s === "goal") inner = `<h3 class="pm-q">What would you like to do?</h3>${chips(GOALS, a.goal, "goal")}`;
      else if (s === "topic") inner = `<h3 class="pm-q">Which topic?</h3><div class="pm-qopts">${TOPICS.map(t => `<button type="button" class="pm-qopt${a.topic === t ? " on" : ""}" data-topic="${esc(t)}">${esc(t)}</button>`).join("")}</div><input class="fx-input" data-k="topic" maxlength="120" placeholder="Or type your own: patience, marriage, purpose\u2026" value="${TOPICS.includes(a.topic) ? "" : esc(a.topic)}"><button class="fx-btn primary block" data-a="topicnext" style="margin-top:10px">Next</button><p class="fx-muted">Topic plans are made by the AI (needs a connection), and every reference is checked against the KJV.</p>`;
      else if (s === "exp") inner = `<h3 class="pm-q">How well do you know the Bible?</h3>${chips(EXP, a.exp, "exp")}`;
      else if (s === "mins") inner = `<h3 class="pm-q">How many minutes a day?</h3>${chips(MINS.map(m => [m, m === 30 ? "30+ min" : m + " min"]), a.mins, "mins")}`;
      else if (s === "dpw") inner = `<h3 class="pm-q">How many days a week?</h3>${chips(DPW, a.dpw, "dpw")}<p class="fx-muted">Days off are rest days: they're skipped and don't break your streak.</p>`;
      else if (s === "len") inner = `<h3 class="pm-q">How long should it take?</h3>${chips(LEN.map(([v, t]) => [v, t]), LEN.some(x => x[0] === a.len) ? a.len : 0, "len")}<label class="pm-inline pm-custom" ${LEN.some(x => x[0] === a.len && x[0]) ? "hidden" : ""}><input type="number" class="fx-input" data-k="len" min="3" max="1500" inputmode="numeric" value="${a.len || 60}"> days <button class="fx-btn primary small" data-a="lennext">Next</button></label>${a.goal === "bible" && a.len && a.len < 180 ? '<p class="fx-muted">The whole Bible in under six months is a lot each day; a year is a gentler pace.</p>' : ""}`;
      const el = h(`<div class="pm pm-quiz">${i >= 0 ? `<div class="pm-qtop"><button type="button" class="fx-btn small" data-a="back"${i === 0 ? " hidden" : ""}>\u2190 Back</button><div class="pm-dots">${dots.map((_, j) => `<i class="${j <= pos ? "on" : ""}"></i>`).join("")}</div><button type="button" class="fx-btn small pm-skip" data-a="skip">Skip</button></div>` : ""}${inner}</div>`);
      body.append(el);
      const q = x => el.querySelector(x);
      el.querySelectorAll("[data-key]").forEach(b => b.onclick = () => {
        const k = b.dataset.key, v = b.dataset.v; a[k] = k === "goal" || k === "exp" ? v : +v;
        if (k === "goal" && v === "bible" && a.len === 30) a.len = 365;
        if (k === "len" && !+v) { el.querySelectorAll('[data-key="len"]').forEach(x => x.classList.toggle("on", x === b)); const c = q(".pm-custom"); c.hidden = false; c.querySelector("input").focus(); a.len = +c.querySelector("input").value || 60; return; }
        next();
      });
      el.querySelectorAll("[data-topic]").forEach(b => b.onclick = () => { a.topic = b.dataset.topic; next(); });
      const tn = q('[data-a="topicnext"]'); if (tn) tn.onclick = () => { const v = q('[data-k="topic"]').value.trim(); if (v) a.topic = clip(v, 120); if (!a.topic) { toast("Pick or type a topic"); return; } next(); };
      const ln = q('[data-a="lennext"]'); if (ln) ln.onclick = () => { const v = Math.round(+q('[data-k="len"]').value); if (!(v >= 3 && v <= 1500)) { toast("Choose 3 to 1500 days"); return; } a.len = v; next(); };
      const bk = q('[data-a="back"]'); if (bk) bk.onclick = back;
      const bg = q('[data-a="begin"]'); if (bg) bg.onclick = () => { i = 0; go(); };
      el.querySelectorAll('[data-a="skip"]').forEach(b => b.onclick = () => { markQuiz("skipped"); ui.closeSheet(); });
    }
    async function finish() {
      markQuiz("done");
      if (a.goal === "topic") {
        ui.openSheet("planquiz", title, body => body.append(h('<div class="pm pm-quiz"><div class="pm-qhi"><div class="pm-qic pm-spin">\u2728</div><h3>Building your plan\u2026</h3><p class="fx-muted">Choosing passages on ' + esc(a.topic.toLowerCase()) + " and checking every reference.</p></div></div>")));
        const days = Math.min(120, a.len || 30), wd = WD_FOR[a.dpw] || ALLWD.slice();
        const readDays = Math.min(days, readingDaysUntil(dayStr(), addDays(dayStr(), days - 1), wd));
        const req = readDays + " days on " + a.topic + " for someone " + ({ new: "new to the Bible", some: "who has read some of the Bible", lots: "who knows the Bible well" }[a.exp] || "") + ", about " + a.mins + " minutes of reading a day";
        try {
          const r = await aiBuild(req);
          result = { cfg: { src: "daylist", daylist: r.daylist, name: r.name || (a.topic + ": " + readDays + " days"), start: dayStr(), weekdays: wd, ai: req }, note: r.dropped ? "Dropped " + r.dropped + " reference" + (r.dropped === 1 ? "" : "s") + " that aren't in the KJV." : "" };
          if (a.len > 120) result.note = (result.note ? result.note + " " : "") + "Topic plans are up to 120 days.";
        } catch (e) {
          if (!ui.isOpen("planquiz")) return;
          ui.openSheet("planquiz", title, body => {
            const el = h(`<div class="pm pm-quiz"><div class="pm-qhi"><h3>Couldn't build a topic plan</h3><p class="fx-muted">${esc(aiErr(e))}</p></div><button class="fx-btn primary block" data-a="retry">Try again</button><button class="fx-btn block" data-a="starter">Make a "Just get started" plan instead</button><button class="fx-btn block pm-skip" data-a="skip">Skip</button></div>`);
            body.append(el);
            el.querySelector('[data-a="retry"]').onclick = () => finish();
            el.querySelector('[data-a="starter"]').onclick = () => { a.goal = "start"; finish(); };
            el.querySelector('[data-a="skip"]').onclick = () => ui.closeSheet();
          });
          return;
        }
      } else result = { cfg: quizCfg(a), note: "" };
      if (!ui.isOpen("planquiz")) return;
      showResult();
    }
    function showResult() {
      const c = Object.assign(DEF_CFG(), result.cfg), b = build(c);
      ui.openSheet("planquiz", "Your plan", body => {
            const el = h(`<div class="pm pm-quiz">
          <div class="fx-card gold pm-preview"><div class="fx-eyebrow">${esc(c.name)}</div>
            <div class="pm-sum">${esc(summaryLine(b))}</div>
            <ol class="pm-days">${b.days.slice(0, 5).map((d, j) => `<li><span class="pm-dn">Day ${j + 1} \u00b7 ${esc(fmtDay(b.dates[j]))}</span>${d.title ? `<span class="pm-dt">${esc(d.title)}</span>` : ""}<span class="pm-dr">${esc(dayText(d))}</span></li>`).join("")}</ol>
            ${b.days.length > 5 ? `<div class="fx-muted">\u2026 and ${b.days.length - 5} more days</div>` : ""}
            ${b.minutes > 60 ? `<div class="fx-muted pm-warn">That's about ${b.minutes} minutes a day. Edit it for a longer plan or fewer books.</div>` : ""}
            ${b.warn ? `<div class="fx-muted pm-warn">${esc(b.warn)}</div>` : ""}
            ${result.note ? `<div class="fx-muted pm-warn">${esc(result.note)}</div>` : ""}
          </div>
          <button class="fx-btn primary block" data-a="start">Start this plan</button>
          <button class="fx-btn block" data-a="edit">Edit in the plan maker</button>
          <button class="fx-btn block pm-skip" data-a="skip">Skip</button>
        </div>`);
        body.append(el);
        el.querySelector('[data-a="start"]').onclick = async () => {
          if (!b.days.length) { toast("Nothing to read yet"); return; }
          const rec = savePlan(toRecord(c, b, null)); P.start(rec.id); P.open();
        };
        el.querySelector('[data-a="edit"]').onclick = () => open(c);
        el.querySelector('[data-a="skip"]').onclick = () => ui.closeSheet();
      });
    }
    go();
  }
  function markQuiz(how) { const q = load(KQ, {}); q.seen = q.seen || dayStr(); q[how] = dayStr(); save(KQ, q); }

  /* ================= first launch ================= */
  // A fresh install (nothing read, no plan, never opened Today before today) gets the questionnaire once. Existing users never see it.
  let isFirstRun = false;
  (function firstRun() {
    try {
      if (load(KQ, null)) return;
      const has = k => { const v = localStorage.getItem(k); return v && v !== "[]" && v !== "{}" && v !== "null"; };
      const seenToday = localStorage.getItem("bibley_today_seen_v1");
      const fresh = !has(P.activeKey) && !has(P.key) && !has("bibley_activity_v1") && !has("bibley_read_v1") && !has("bibley_progress_v1") && !has("bibley_account_v1") && (!seenToday || seenToday.indexOf(dayStr()) >= 0);
      let kids = false; try { kids = (JSON.parse(localStorage.getItem("bibley_settings_v2") || "{}").mode === "kids"); } catch (e) {}
      if (!fresh || kids || /^#(search|ask)$/.test(location.hash) || /[?&]src=shortcut/.test(location.search)) { save(KQ, { seen: dayStr(), auto: "existing" }); return; }
      isFirstRun = true;
      const go = () => {
        if (load(KQ, null) || document.querySelector("#aiPanel.open, #drawer.open")) return;
        save(KQ, { seen: dayStr(), shown: dayStr() });
        quiz({ firstRun: true });
      };
      // 10.2: after the new-user welcome and its quick tour (bibley-welcome.js / bibley-tour.js), never on top of them
      setTimeout(() => { const W = window.BibleyWelcome; if (W && W.busy && W.busy()) W.after(() => setTimeout(go, 350)); else go(); }, 700);
    } catch (e) {}
  })();

  window.BibleyPlanMaker = { open, manage, quiz, parsePassages, parseDayList, build, parseAI, aiBuild, save: savePlan, remove, list, exportText, quizCfg, toRecord, firstRun: () => isFirstRun, version: 1 };
})();
