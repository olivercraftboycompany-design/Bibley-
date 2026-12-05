/* bibley-stats.js - Bibley 10.0 (2026-12-05): the Progress tab, a full-screen view of your reading (window.BibleyStats).
   Week | Month | Year | All time: time in Bibley, chapters and verses read, active days, the current and best streak,
   books finished, a year heatmap (tap a day for its recap), reading by weekday, by testament and by kind of book
   (Law, History, Poetry, Prophets, Gospels, Letters, Prophecy), books completed out of 66 and the top books.
   Honest by design, like Recap: it only counts what Bibley recorded (bibley-recap.js data: chapters marked read,
   activity days, time in Bibley) and Reading progress (bibley-progress.js: verses and chapters you marked).
   Reads only; stores nothing. The heavy counting is split into slices so the screen never blocks. ASCII only. */
(() => {
  "use strict";
  const T = window.BibleyTen, FX = window.BibleyFX, C = window.BibleyCore;
  if (!T || !FX || !C) return;
  const esc = T.esc, D = T.dates, BOOKS = C.BOOKS;
  const GROUPS = [["law", "Law"], ["history", "History"], ["poetry", "Poetry & Wisdom"], ["prophets", "Prophets"], ["gospels", "Gospels"], ["history-nt", "Acts"], ["letters", "Letters"], ["prophecy", "Prophecy"]];
  let period = "month";
  const R = () => window.BibleyRecap && window.BibleyRecap.data;
  const PG = () => window.BibleyProgress;

  function range(p) {
    const today = D.dayStr();
    if (p === "week") return [D.addDays(today, -6), today, "the last 7 days"];
    if (p === "month") return [D.addDays(today, -29), today, "the last 30 days"];
    if (p === "year") return [D.addDays(today, -364), today, "the last 12 months"];
    return [null, today, "all time"];
  }
  function open() { T.screen({ id: "stats", title: "Progress", render: view }); }
  function view(body, scr) {
    const r = R();
    if (!r) { body.innerHTML = '<div class="bt-wrap">' + T.empty(T.IC.stats, "Progress is still loading", "Try again in a moment.") + "</div>"; return; }
    body.innerHTML = '<div class="bt-wrap">' + T.seg("p", period, [["week", "Week"], ["month", "Month"], ["year", "Year"], ["all", "All time"]]) + '<div class="bt-stbody"><p class="bt-muted">Counting\u2026</p></div></div>';
    T.wireSeg(body, (k, v) => { period = v; draw(body.querySelector(".bt-stbody")); });
    draw(body.querySelector(".bt-stbody"));
  }
  function draw(box) {
    // yield first so the screen slides in, then count
    setTimeout(() => {
      const r = R(), idx = r.buildIndex(), [from0, to, label] = range(period);
      const first = [...idx.days.keys()].filter(d => /^\d{4}-\d\d-\d\d$/.test(d)).sort()[0] || to;
      const from = from0 || first;
      const a = r.aggregate(idx, from, to), st = r.currentStreak(idx), P = PG(), ps = P ? P.stats() : null;
      const h0 = D.addDays(to, -364), heatFrom = D.addDays(h0, -D.toDate(h0).getDay()), heat = r.aggregate(idx, heatFrom, to);
      const doneBooks = ps ? ps.books.filter(b => b.pct >= 100).length : 0;
      const tile = (v, l) => '<div class="bt-tile"><b>' + v + "</b><span>" + l + "</span></div>";
      let h = '<p class="bt-muted" style="margin:0 2px 10px">Your reading in ' + esc(label) + ".</p>" +
        '<div class="bt-tiles">' + tile(D.dur(a.secs), "time in Bibley") + tile(a.read.length, "chapter" + (a.read.length === 1 ? "" : "s") + " read") + tile(a.active, "active day" + (a.active === 1 ? "" : "s")) +
        tile(st.n, "day streak now") + tile(a.best, "best streak") + tile(a.finished.length, "book" + (a.finished.length === 1 ? "" : "s") + " finished") +
        tile(a.verses == null ? "\u2013" : a.verses.toLocaleString(), "verses read") + tile(a.active ? D.dur(a.secs / a.active) : "\u2013", "a day when active") + "</div>";
      // overall progress
      if (ps) h += '<div class="bt-gl">The whole Bible</div><div class="fx-card"><div class="bt-card-h"><b class="bt-big" style="margin:0">' + fmtPct(ps.pct) + ' read</b><span class="bt-pill">' + doneBooks + " of 66 books complete</span></div>" +
        bar("Old Testament", ps.ot.pct, ps.ot.ch + " of " + ps.ot.chOf + " chapters") + bar("New Testament", ps.nt.pct, ps.nt.ch + " of " + ps.nt.chOf + " chapters") + "</div>";
      // heatmap
      h += '<div class="bt-gl">The last 12 months</div><div class="fx-card bt-heatcard"><div class="bt-heat" role="grid" aria-label="Chapters read each day">' + heatHtml(heat.list) + '</div><div class="bt-heatkey"><span>Less</span><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>More</span></div></div>';
      // genre
      if (ps) { h += '<div class="bt-gl">By kind of book</div><div class="fx-card">';
        GROUPS.forEach(([g, name]) => { const bs = ps.books.filter(b => BOOKS[b.b][3] === g); if (!bs.length) return; const v = bs.reduce((s, b) => s + b.v, 0), of = bs.reduce((s, b) => s + b.of, 0); h += bar(name, of ? Math.round(v / of * 1000) / 10 : 0, bs.filter(b => b.pct >= 100).length + " of " + bs.length + " books"); });
        h += "</div>"; }
      // weekday
      const wmax = Math.max(1, ...a.wdays);
      h += '<div class="bt-gl">Chapters by weekday (' + esc(label) + ')</div><div class="fx-card bt-wdays">' + a.wdays.map((n, i) => '<div class="bt-wd"><div class="bt-wdbar"><i style="height:' + Math.round(n / wmax * 100) + '%"></i></div><b>' + n + "</b><span>" + D.WD[i].slice(0, 3) + "</span></div>").join("") + "</div>";
      // top books
      if (a.top.length) h += '<div class="bt-gl">Most read (' + esc(label) + ')</div><div class="bt-list">' + a.top.slice(0, 5).map(([b, n]) => '<button type="button" class="bt-item" data-b="' + b + '"><div class="bt-it-b"><b>' + esc(T.bookName(b)) + "</b>" + (ps ? "<small>" + fmtPct(ps.books[b].pct) + " of the book read</small>" : "") + '</div><div class="bt-it-r">' + n + " ch.</div></button>").join("") + "</div>";
      h += '<div class="bt-row" style="margin-top:14px">' + (window.BibleyRecap ? '<button type="button" class="fx-btn small" data-a="recap">Open Recap</button>' : "") + (P ? '<button type="button" class="fx-btn small" data-a="pg">Reading progress by book</button><button type="button" class="fx-btn small" data-a="mark">' + esc(P.MARK_T || "Mark what I've read") + "</button>" : "") + "</div>" +
        '<p class="bt-credit">Counts what Bibley recorded on your devices: chapters marked read, active days and time in Bibley (recorded from version 7.4).</p>';
      box.innerHTML = h;
      box.querySelectorAll("[data-day]").forEach(c => c.onclick = () => { if (window.BibleyRecap) { T.closeAll(() => window.BibleyRecap.open({ tab: "day", day: c.dataset.day })); } });
      box.querySelectorAll("[data-b]").forEach(b => b.onclick = () => T.go(+b.dataset.b, 1));
      const on = (k, f) => { const b = box.querySelector('[data-a="' + k + '"]'); if (b) b.onclick = f; };
      on("recap", () => T.closeAll(() => window.BibleyRecap.open({ tab: period === "week" ? "week" : period === "month" ? "month" : "year" })));
      on("pg", () => T.closeAll(() => P.open())); on("mark", () => T.closeAll(() => P.openMark()));
    }, 30);
  }
  const fmtPct = p => (p === 0 || p === 100 ? p : p < 1 ? "<1" : Math.min(99, Math.round(p))) + "%";
  const bar = (name, pct, sub) => '<div class="bt-pbar"><div class="bt-card-h"><span>' + esc(name) + '</span><span class="bt-muted">' + fmtPct(pct) + (sub ? " \u00b7 " + esc(sub) : "") + '</span></div><div class="bt-bar"><i style="width:' + Math.max(pct > 0 ? 1.5 : 0, Math.min(100, pct)) + '%"></i></div></div>';
  function heatHtml(list) {
    // columns are weeks (Sunday at the top), newest on the right
    const max = Math.max(1, ...list.map(x => x.n)), lvl = n => n <= 0 ? 0 : n >= max * 0.75 ? 4 : n >= max * 0.5 ? 3 : n >= max * 0.25 ? 2 : 1;
    const pad = D.toDate(list[0].day).getDay(); let h = "";
    for (let i = 0; i < pad; i++) h += '<span class="bt-hc empty"></span>';
    list.forEach(x => { const l = x.future ? -1 : x.active && !x.n ? 1 : lvl(x.n);
      h += x.future ? '<span class="bt-hc empty"></span>' : '<button type="button" class="bt-hc l' + l + '" data-day="' + x.day + '" title="' + esc(D.fmtDay(x.day, { wd: "short", year: true })) + ": " + x.n + " chapter" + (x.n === 1 ? "" : "s") + '" aria-label="' + esc(D.fmtDay(x.day, { year: true })) + ", " + x.n + ' chapters"></button>'; });
    return h;
  }

  T.addToday({ key: "progress", name: "Progress this week", render(el) {
    const r = R(); if (!r) { el.remove(); return; }
    const idx = r.buildIndex(), to = D.dayStr(), a = r.aggregate(idx, D.addDays(to, -6), to), st = r.currentStreak(idx);
    el.innerHTML = '<div class="fx-card"><div class="bt-card-h"><div class="fx-eyebrow">' + T.IC.stats + 'This week</div><button type="button" class="fx-btn small" data-a="o">Progress</button></div><div class="bt-tiles" style="margin-top:10px;grid-template-columns:repeat(3,1fr)"><div class="bt-tile"><b>' + a.read.length + '</b><span>chapters</span></div><div class="bt-tile"><b>' + D.dur(a.secs) + '</b><span>in Bibley</span></div><div class="bt-tile"><b>' + st.n + "</b><span>day streak</span></div></div></div>";
    el.querySelector('[data-a="o"]').onclick = open;
  } });

  /* ---------- 10.0: more in Recap (bibley-recap.js calls window.BibleyRecapMore(a) under each period) ---------- */
  const THEMES = [["Love", /\b(love[sd]?|loving|beloved|charity)\b/g], ["Faith", /\b(faith|believ\w*|trust\w*)\b/g], ["Hope", /\bhope\w*\b/g], ["Prayer", /\b(pray\w*|supplication)\b/g],
    ["Grace and mercy", /\b(grace|merc\w*|compassion)\b/g], ["Peace", /\bpeace\w*\b/g], ["Salvation", /\b(sav(e|ed|es|iour|ior)|salvation|redeem\w*|redemption)\b/g], ["Praise", /\b(prais\w*|worship\w*|glor\w*)\b/g],
    ["Wisdom", /\b(wis(e|dom)|understanding|knowledge)\b/g], ["Strength", /\b(strength\w*|strong|courage\w*|fear not)\b/g], ["Forgiveness", /\b(forgiv\w*|pardon\w*)\b/g], ["Holy Spirit", /\bspirit\b/g], ["The kingdom", /\bkingdom\b/g], ["Joy", /\b(joy\w*|rejoic\w*|glad\w*)\b/g]];
  function recapMore(a, tab) {
    if (!a || !a.any) return null;
    const el = document.createElement("div"); el.className = "bt-rcmore";
    // top verses: the verses you came back to most (highlights, notes, saves, likes, memory)
    const score = new Map();
    const add = (x, w) => { if (!x || x.b == null || !x.ref) return; const k = x.ref; const o = score.get(k) || { x, n: 0 }; o.n += w; if (!o.x.q && x.q) o.x = x; score.set(k, o); };
    a.hls.forEach(x => add(x, 2)); a.notes.forEach(x => { if (x.kind === "verse") add(x, 3); }); a.saved.forEach(x => add(x, 2)); a.likes.forEach(x => add(x, 1)); a.memAdded.forEach(x => add(x, 3)); a.memPr.forEach(x => add(x, 1));
    const top = [...score.values()].sort((p, q) => q.n - p.n).slice(0, 5);
    // themes in the words you marked and wrote
    const text = [].concat(a.hls, a.notes, a.saved, a.likes, a.memAdded).map(x => (x.q || "") + " " + (x.body || "")).join(" ").toLowerCase();
    const themes = THEMES.map(([n, rx]) => [n, (text.match(rx) || []).length]).filter(t => t[1] > 0).sort((p, q) => q[1] - p[1]).slice(0, 4);
    const gcount = {}; a.read.forEach(([b]) => { const g = (GROUPS.find(x => x[0] === BOOKS[b][3]) || [0, "Other"])[1]; gcount[g] = (gcount[g] || 0) + 1; });
    const genres = Object.keys(gcount).sort((p, q) => gcount[q] - gcount[p]).slice(0, 3);
    // highlights by colour, with your colour names
    const L = window.BibleyLegend, byC = {}; a.hls.forEach(x => { if (x.color) byC[x.color] = (byC[x.color] || 0) + 1; });
    // 10.0 records in the period
    const inP = d => d >= a.from && d <= a.to;
    const jn = window.BibleyJournal ? window.BibleyJournal.list().filter(e => inP(e.date || "")).length : 0;
    const fasts = window.BibleyFasting ? window.BibleyFasting.history().filter(f => inP(D.dayStr(new Date(f.start)))) : [];
    let h = '<div class="bt-gl">More from this ' + ({ day: "day", week: "week", month: "month", year: "year" }[tab] || "period") + "</div>" + '<div class="bt-tiles">' +
      '<div class="bt-tile"><b>' + D.dur(a.secs) + "</b><span>time in Bibley" + (a.active ? " \u00b7 " + D.dur(a.secs / a.active) + " a day" : "") + "</span></div>" +
      '<div class="bt-tile"><b>' + a.notes.length + "</b><span>note" + (a.notes.length === 1 ? "" : "s") + " written</span></div>" +
      '<div class="bt-tile"><b>' + a.hls.length + "</b><span>highlight" + (a.hls.length === 1 ? "" : "s") + "</span></div>" +
      '<div class="bt-tile"><b>' + (jn + fasts.length) + "</b><span>" + jn + " journal entr" + (jn === 1 ? "y" : "ies") + " \u00b7 " + fasts.length + " fast" + (fasts.length === 1 ? "" : "s") + "</span></div></div>";
    if (Object.keys(byC).length && L) h += '<div class="bt-legend" style="margin-top:10px">' + Object.keys(byC).map(c => '<button type="button" tabindex="-1" style="cursor:default"><span class="bt-dot" style="background:' + L.HEX[c] + '"></span>' + esc(L.label(c)) + " <small>" + byC[c] + "</small></button>").join("") + "</div>";
    if (top.length) h += '<div class="bt-gl">Top verses</div><div class="bt-list">' + top.map(({ x }) => '<button type="button" class="bt-item" data-b="' + x.b + '" data-c="' + x.c + '"' + (x.v ? ' data-v="' + x.v + '"' : "") + '><div class="bt-it-b"><b>' + esc(x.ref) + "</b>" + (x.q ? "<small>" + esc(x.q) + "</small>" : "") + "</div></button>").join("") + "</div>";
    if (themes.length || genres.length) h += '<div class="bt-gl">Themes</div><div class="bt-chips" style="flex-wrap:wrap">' + themes.map(t => '<span class="bt-chip" style="cursor:default">' + esc(t[0]) + "</span>").join("") + genres.map(g => '<span class="bt-chip" style="cursor:default">Read most: ' + esc(g) + "</span>").join("") + "</div>";
    el.innerHTML = h;
    return el;
  }
  window.BibleyRecapMore = recapMore;

  window.BibleyStats = { open, recapMore };
})();
