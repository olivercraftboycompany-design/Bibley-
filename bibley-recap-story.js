/* bibley-recap-story.js - Bibley 8.6 (2026-12-02): the Recap as a story, plus a Share image and the Recap cards on Today.
   Oliver: "Add a yearly recap" and "Monthly and daily recap". This is not a second feature: it plays the period the Recap sheet
   (bibley-recap.js, Day | Week | Month | Year) is showing, as full-screen cards you swipe or tap through, like a year-in-review.
   Every number comes from what bibley-recap.js already reads (window.BibleyRecap.data), so the story and the sheet always agree:
     chapters read      - "bibley_read_v1" (the day a chapter was marked read in the reader or by a plan day)
     verses / % Bible   - those chapters' KJV verse counts (bibley-progress.js), out of 31,102
     streaks, days      - "bibley_activity_v1" (streak days) and every dated record (the sheet's "active days")
     time, opened       - "bibley_daylog_v1" (7.4 on); Fathers/Summa time, sections, verse images, finished plans (8.6 on)
     notes, highlights  - the time stamps on verse notes, notebook pages, highlights, saved, liked and memory verses
     writings           - "bibley_writings_posts_v1" (when a note was first posted)
     questions to AI    - the chat history on this device (IndexedDB, BibleyCore.chatDB), user messages with a time stamp
   Reading marked in Mark what I've read (8.5) has no dates, so it never counts toward a period; the reading card adds one line
   labelled "Overall" with the whole-Bible percent from Reading progress, which does include it.
   Cards only appear when they have something to show. The last card has a verse, Share image and Done.
   Share image: a 1080 x 1350 PNG drawn on a canvas in the current theme's colours (dark, Night or light), shared with the Web
   Share API when the device can share files, otherwise downloaded.
   Today: one small card ("Recap") with up to three rows: your year (Dec 1 - Jan 15), last month (the first 7 days of a month)
   and Today so far, or Yesterday when today has nothing yet. Settings > Study & notes > Recap > "Recap cards on Today"
   (stored as "today" in "bibley_recap_v1", default on).
   API: window.BibleyRecapStory = { play(period), shareImage(period), makeImage(period), renderToday(el), prefs(), setPrefs(p), isOpen(), close() }
   ASCII only in this file. */
(() => {
  "use strict";
  if (window.BibleyRecapStory) return;
  const R = window.BibleyRecap, C = window.BibleyCore;
  if (!R || !R.data || !C) { console.warn("Bibley recap story: recap missing"); return; }
  const D = R.data, { BOOKS } = C, IC = D.IC, esc = D.esc;
  const K_PREF = "bibley_recap_v1";
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const FX = () => window.BibleyFX || null;
  const toast = m => { const f = FX(); if (f && f.ui && f.ui.toast) f.ui.toast(m); };
  const sv = d => '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const IX = { x: sv('<path d="M6 6l12 12M18 6L6 18"/>'), chev: sv('<path d="M9.5 6l6 6-6 6"/>'), sun: sv('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
    cal: sv('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9.5h16M8.5 3v4M15.5 3v4"/>'), star: sv('<path d="M12 4l2.4 5 5.4.7-4 3.8 1 5.4L12 16.3 7.2 18.9l1-5.4-4-3.8 5.4-.7z"/>'),
    ai: sv('<path d="M5 5.5h14v10H10l-4 3.5v-3.5H5z"/>'), col: sv('<path d="M4 20.5h16M5.5 20.5V10M9.8 20.5V10M14.2 20.5V10M18.5 20.5V10M3.5 10h17L12 4z"/>') };
  const nf = n => Number(n || 0).toLocaleString(D.isEs() ? "es" : undefined);
  const pctStr = v => v >= 10 || v === 0 ? String(Math.round(v)) : v >= 1 ? v.toFixed(1) : v > 0 ? v.toFixed(2) : "0";
  const plural = (n, one, many) => nf(n) + " " + (n === 1 ? one : many);
  const PLAN_NAMES = D.PLAN_NAMES;
  // closing verses (KJV, public domain)
  const CLOSE = {
    year: ["Psalm 65:11", "Thou crownest the year with thy goodness; and thy paths drop fatness."],
    month: ["Psalm 90:12", "So teach us to number our days, that we may apply our hearts unto wisdom."],
    week: ["Psalm 119:105", "Thy word is a lamp unto my feet, and a light unto my path."],
    day: ["Lamentations 3:22-23", "It is of the LORD's mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness."]
  };

  /* ---------- prefs: Recap cards on Today ---------- */
  const prefs = () => { const p = load(K_PREF, {}) || {}; return { today: p.today !== false }; };
  function setPrefs(o) { const p = load(K_PREF, {}) || {}; if (o && typeof o.today === "boolean") p.today = o.today; save(K_PREF, p); document.querySelectorAll(".rcs-today").forEach(el => renderToday(el)); }

  /* ---------- the period's records ---------- */
  function periodOf(o) {   // accepts what BibleyRecap's sheet passes, or {tab, day|month|year}
    const today = D.dayStr();
    o = Object.assign({}, o || {});
    if (!o.tab) o.tab = "day";
    if (!o.from) {
      if (o.tab === "year") { o.year = String(o.year || today.slice(0, 4)); o.from = o.year + "-01-01"; o.to = o.year + "-12-31"; }
      else if (o.tab === "month") { o.month = o.month || D.monthOf(today); o.from = D.monthStart(o.month); o.to = D.monthEnd(o.month); }
      else if (o.tab === "week") { const w = D.weekOf(o.day || today); o.from = w; o.to = D.addDays(w, 6); }
      else { o.day = o.day || today; o.from = o.to = o.day; }
    }
    if (o.tab === "day") o.day = o.from;
    return o;
  }
  function titles(o) {
    const today = D.dayStr(), fmt = D.fmt, td = D.toDate;
    if (o.tab === "year") return { big: o.from.slice(0, 4), sub: "Your year in the Word", short: o.from.slice(0, 4), live: o.to >= today };
    if (o.tab === "month") { const d = td(o.from); return { big: fmt(d, { month: "long" }), sub: fmt(d, { year: "numeric" }) + " \u00b7 your month in the Word", short: fmt(d, { month: "long", year: "numeric" }), live: o.to >= today }; }
    if (o.tab === "week") return { big: o.from <= today && o.to >= today ? "This week" : "Your week", sub: fmt(td(o.from), { month: "short", day: "numeric" }) + " \u2013 " + fmt(td(o.to), { month: "short", day: "numeric", year: "numeric" }), short: "Week of " + fmt(td(o.from), { month: "short", day: "numeric" }), live: o.to >= today };
    const d = td(o.from), isT = o.from === today, isY = o.from === D.addDays(today, -1);
    return { big: isT ? "Today so far" : isY ? "Yesterday" : fmt(d, { weekday: "long" }), sub: fmt(d, { weekday: isT || isY ? "long" : undefined, month: "long", day: "numeric", year: "numeric" }), short: isT ? "Today" : isY ? "Yesterday" : fmt(d, { month: "long", day: "numeric", year: "numeric" }), live: isT };
  }
  // the verse you kept most in the period: highlighted, noted, saved, liked or memorized (each counts once per kind)
  function favorite(a) {
    const m = new Map();
    const add = (x, kind) => { if (!x || x.b == null || !BOOKS[x.b] || !x.v) return; const k = x.b + ":" + x.c + ":" + x.v; let e = m.get(k); if (!e) { e = { b: x.b, c: x.c, v: x.v, ref: x.ref, kinds: new Set(), n: 0, t: 0, q: "", color: null }; m.set(k, e); }
      e.n++; e.kinds.add(kind); e.t = Math.max(e.t, +x.t || Date.parse(x.t) || 0); const q = D.quoteOf(x); if (q && !e.q) e.q = q; if (x.color && !e.color) e.color = x.color; };
    a.hls.forEach(x => add(x, "Highlighted")); a.notes.forEach(x => { if (x.kind === "verse") add(x, "Noted"); }); a.saved.forEach(x => add(x, "Saved")); a.likes.forEach(x => add(x, "Liked")); a.memAdded.forEach(x => add(x, "Memorizing"));
    const all = [...m.values()]; if (!all.length) return null;
    all.sort((p, q) => q.kinds.size - p.kinds.size || q.n - p.n || q.t - p.t);
    const f = all[0]; f.count = all.length; return f;
  }
  // questions you asked Bibley AI on this device in the period (chat history keeps a time stamp on every message)
  async function aiQuestions(o) {
    const db = C.chatDB; if (!db || !db.listConversations || !db.getMessages) return 0;
    const lo = D.toDate(o.from).getTime(), hi = D.toDate(D.addDays(o.to, 1)).getTime();
    const run = (async () => { let n = 0; const cs = await db.listConversations(); for (const c of cs || []) { const ms = await db.getMessages(c.id); (ms || []).forEach(x => { if (x && x.role === "user" && +x.ts >= lo && +x.ts < hi) n++; }); } return n; })();
    try { return await Promise.race([run, new Promise(r => setTimeout(() => r(0), 2500))]); } catch (e) { return 0; }
  }
  function overall() {
    const P = window.BibleyProgress; if (!P || !P.visible || !P.visible()) return null;
    try { const st = P.stats(); return st && typeof st.pct === "number" ? st : null; } catch (e) { return null; }
  }
  function collect(o) {
    o = periodOf(o);
    D.notePlanDone();
    const idx = D.buildIndex(), a = D.aggregate(idx, o.from, o.to), tt = titles(o);
    const fav = favorite(a);
    const hlBooks = {}; a.hls.forEach(x => { if (x.b != null) hlBooks[x.b] = (hlBooks[x.b] || 0) + 1; });
    const topHl = Object.keys(hlBooks).map(Number).sort((p, q) => hlBooks[q] - hlBooks[p])[0];
    const s = o.from <= D.dayStr() && o.to >= D.dayStr() ? D.currentStreak(idx) : null;
    return { o, idx, a, tt, fav, topHl: topHl != null ? [topHl, hlBooks[topHl]] : null, streak: s };
  }

  /* ---------- cards ---------- */
  const card = (kind, inner) => ({ kind, html: '<section class="rcs-card rcs-k-' + kind + '"><div class="rcs-in">' + inner + "</div></section>" });
  const eb = t => '<p class="rcs-eb">' + esc(t) + "</p>";
  const big = (n, l) => '<div class="rcs-big"><b>' + n + "</b><span>" + esc(l) + "</span></div>";
  const row = (ic, t, s) => '<div class="rcs-row">' + ic + "<span><b>" + esc(t) + "</b>" + (s ? "<small>" + esc(s) + "</small>" : "") + "</span></div>";
  function verseCard(f, label) {
    const kinds = [...f.kinds].join(" \u00b7 ");
    return card("verse", eb(label) + '<blockquote class="rcs-q' + (f.color ? " hl-" + esc(String(f.color).replace(/[^a-z]/g, "")) : "") + '" data-ref="' + esc(f.ref) + '">' + (f.q ? "\u201c" + esc(f.q) + "\u201d" : '<span class="rcs-load">\u2026</span>') + "</blockquote>" +
      '<p class="rcs-ref">' + esc(f.ref) + "</p><p class=\"rcs-note\">" + esc(kinds) + (f.count > 1 ? " \u00b7 one of " + nf(f.count) + " verses you kept" : "") + "</p>");
  }
  function closing(o, title) {
    const v = CLOSE[o.tab] || CLOSE.year;
    return card("end", eb(title) + '<blockquote class="rcs-q end">\u201c' + esc(v[1]) + '\u201d</blockquote><p class="rcs-ref">' + esc(v[0]) + " (KJV)</p>" +
      '<div class="rcs-acts"><button type="button" class="fx-btn primary rcs-share" data-a="share">' + IC.img + '<span>Share image</span></button><button type="button" class="fx-btn rcs-done" data-a="done">Done</button></div>');
  }
  function buildCards(x, ai) {
    const { o, a, tt, fav, streak } = x, out = [], dur = D.dur;
    if (o.tab === "day") {
      // 1. the day in one card
      let h = eb(tt.sub) + '<h2 class="rcs-title">' + esc(tt.big) + "</h2>";
      if (a.read.length) h += big(nf(a.read.length), a.read.length === 1 ? "chapter read" : "chapters read") + '<p class="rcs-sub">' + esc(D.summarize(a.read)) + (a.verses ? " \u00b7 " + plural(a.verses, "verse", "verses") : "") + "</p>";
      else if (a.openedOnly.length) h += big(nf(a.openedOnly.length), a.openedOnly.length === 1 ? "chapter opened" : "chapters opened") + '<p class="rcs-sub">' + esc(D.summarize(a.openedOnly)) + "</p>";
      const L = [];
      if (a.secs >= 60) L.push(row(IC.clock, dur(a.secs) + " in Bibley", a.read.length && a.openedOnly.length ? plural(a.openedOnly.length, "more chapter opened", "more chapters opened") : ""));
      if (a.notes.length) L.push(row(IC.note, plural(a.notes.length, "note", "notes"), ""));
      if (a.hls.length) L.push(row(IC.hl, plural(a.hls.length, "highlight", "highlights"), ""));
      if (a.saved.length + a.likes.length + a.memAdded.length) L.push(row(IC.mark, plural(a.saved.length + a.likes.length + a.memAdded.length, "verse kept", "verses kept"), "Saved, liked or memorizing"));
      if (a.plan.length) L.push(row(IC.plan, a.plan.length === 1 ? "Plan day " + a.plan[0] + " done" : plural(a.plan.length, "plan day", "plan days") + " done", ""));
      if (a.fo || a.fs >= 60) L.push(row(IX.col, "Church Fathers & Summa", [a.fo ? plural(a.fo, "section", "sections") : "", a.fs >= 60 ? dur(a.fs) : ""].filter(Boolean).join(" \u00b7 ")));
      if (ai) L.push(row(IX.ai, plural(ai, "question", "questions") + " for Bibley AI", ""));
      if (streak && o.from === D.dayStr()) L.push(row(IC.flame, streak.n ? streak.n + "-day streak" : "No streak yet", streak.n ? (streak.today ? "You read today" : "Read today to keep it going") : "Mark a chapter read to start one"));
      else if (a.list[0] && a.list[0].x && a.list[0].x.act) L.push(row(IC.flame, "Streak day", "You kept your streak going"));
      h += '<div class="rcs-rows">' + L.join("") + "</div>";
      out.push(card("day", h));
      if (fav) out.push(verseCard(fav, "A verse you kept"));
      out.push(card("end", eb("Verse of the day") + '<blockquote class="rcs-q end rcs-votd"><span class="rcs-load">\u2026</span></blockquote><p class="rcs-ref rcs-votd-ref"></p>' +
        '<div class="rcs-acts"><button type="button" class="fx-btn primary rcs-share" data-a="share">' + IC.img + '<span>Share image</span></button><button type="button" class="fx-btn rcs-done" data-a="done">Done</button></div>'));
      return out;
    }
    const unit = o.tab === "year" ? "year" : o.tab === "month" ? "month" : "week";
    // 1. intro
    out.push(card("intro", eb("Bibley recap") + '<h2 class="rcs-hero">' + esc(tt.big) + '</h2><p class="rcs-sub">' + esc(tt.sub) + (tt.live ? " \u00b7 so far" : "") + "</p>" +
      (a.active ? '<p class="rcs-lead">You were in the Word on <b>' + esc(plural(a.active, "day", "days")) + "</b>" + (a.read.length ? " and read <b>" + esc(plural(a.read.length, "chapter", "chapters")) + "</b>" : "") + ".</p>" : "") + '<p class="rcs-hint">Tap to continue</p>'));
    // 2. reading
    const ov = overall();
    if (a.read.length) {
      out.push(card("read", eb("Reading") + big(nf(a.read.length), a.read.length === 1 ? "chapter read" : "chapters read") +
        (a.verses != null ? '<div class="rcs-pair"><div><b>' + nf(a.verses) + "</b><span>verses</span></div><div><b>" + pctStr(a.verses / D.TOTAL_VERSES * 100) + "%</b><span>of the Bible</span></div></div>" : "") +
        (a.finished.length ? '<p class="rcs-sub">Finished ' + esc(a.finished.map(D.bookName).join(", ")) + "</p>" : "") +
        (ov ? '<p class="rcs-note">Overall: ' + pctStr(ov.pct) + "% of the Bible read, counting what you marked yourself.</p>" : "")));
    } else if (a.openedOnly.length) {
      out.push(card("read", eb("Reading") + big(nf(a.openedOnly.length), a.openedOnly.length === 1 ? "chapter opened" : "chapters opened") + '<p class="rcs-sub">Chapters you stayed with for 30 seconds or more</p>' +
        (ov ? '<p class="rcs-note">Overall: ' + pctStr(ov.pct) + "% of the Bible read, counting what you marked yourself.</p>" : "")));
    }
    // 3. top books
    if (a.top.length) {
      const hi = a.top[0][1];
      out.push(card("books", eb(a.top.length === 1 ? "Your book" : "Top books") + '<ol class="rcs-books">' + a.top.slice(0, 5).map(([b, n], i) =>
        '<li><span class="rcs-bn"><em>' + (i + 1) + "</em>" + esc(D.bookName(b)) + (a.finished.includes(b) ? ' <i class="rcs-fin">' + IC.check + "</i>" : "") + '</span><span class="rcs-bar"><i style="width:' + Math.max(8, Math.round(n / hi * 100)) + '%"></i></span><span class="rcs-bc">' + nf(n) + "</span></li>").join("") + "</ol>" +
        (a.top.length > 5 ? '<p class="rcs-note">' + esc(plural(a.top.length, "book", "books")) + " in all</p>" : "")));
    }
    // 4. streak + days in the Word
    if (a.active) {
      out.push(card("streak", eb("Showing up") + big(nf(a.best || 0), (a.best === 1 ? "day" : "days") + " longest streak") +
        '<div class="rcs-pair"><div><b>' + nf(a.active) + "</b><span>days in the Word</span></div><div><b>" + Math.round(a.active / Math.max(1, a.total) * 100) + "%</b><span>of " + esc(plural(a.total, "day", "days")) + (tt.live ? " so far" : "") + "</span></div></div>" +
        (streak && streak.n ? '<p class="rcs-note">Current streak: ' + esc(plural(streak.n, "day", "days")) + (streak.today ? "" : ". Read today to keep it going.") + "</p>" : "")));
    }
    // 5. rhythm
    const wdName = i => D.fmt(new Date(2023, 0, 1 + i), { weekday: "long" });   // 2023-01-01 was a Sunday
    const wdBest = a.wdays.reduce((bi, n, i, arr) => n > arr[bi] ? i : bi, 0);
    if (o.tab === "year" && a.read.length) {
      const ms = Object.keys(a.months).filter(k => a.months[k] > 0).sort((p, q) => a.months[q] - a.months[p] || (p < q ? -1 : 1));
      if (ms.length) {
        const [y, m] = ms[0].split("-").map(Number), hiM = Math.max(1, ...Object.values(a.months));
        let bars = ""; for (let i = 1; i <= 12; i++) { const k = o.from.slice(0, 4) + "-" + String(i).padStart(2, "0"), n = a.months[k] || 0; bars += '<span class="' + (k === ms[0] ? "top" : "") + '"><i style="height:' + (n ? Math.max(6, Math.round(n / hiM * 100)) : 0) + '%"></i><em>' + esc(D.fmt(new Date(y, i - 1, 1), { month: "narrow" })) + "</em></span>"; }
        out.push(card("rhythm", eb("Most-read month") + '<h2 class="rcs-title">' + esc(D.fmt(new Date(y, m - 1, 1), { month: "long" })) + '</h2><p class="rcs-sub">' + esc(plural(a.months[ms[0]], "chapter", "chapters")) + '</p><div class="rcs-mbars">' + bars + "</div>" +
          (a.wdays[wdBest] ? '<p class="rcs-note">Your best weekday: ' + esc(wdName(wdBest)) + " (" + esc(plural(a.wdays[wdBest], "chapter", "chapters")) + ")</p>" : "")));
      }
    } else if (a.bestDay) {
      out.push(card("rhythm", eb("Best day") + '<h2 class="rcs-title">' + esc(D.fmt(D.toDate(a.bestDay[0]), { weekday: "long", month: "long", day: "numeric" })) + '</h2><p class="rcs-sub">' + esc(plural(a.bestDay[1], "chapter", "chapters")) + " read</p>" +
        (o.tab === "month" && a.wdays[wdBest] ? '<p class="rcs-note">Your best weekday: ' + esc(wdName(wdBest)) + " (" + esc(plural(a.wdays[wdBest], "chapter", "chapters")) + ")</p>" : "")));
    }
    // 6. favorite verse
    if (fav) out.push(verseCard(fav, o.tab === "year" ? "Your verse of the year" : o.tab === "month" ? "Your verse of the month" : "Your verse of the week"));
    // 7. notes and writing
    const it = [[IC.note, a.notes.length, "notes", "note"], [IC.hl, a.hls.length, "highlights", "highlight"], [IC.mark, a.saved.length, "saved verses", "saved verse"], [IC.heart, a.likes.length, "liked verses", "liked verse"],
      [IC.brain, a.memAdded.length, "memory verses", "memory verse"], [IC.note, a.wr, "writings posted", "writing posted"], [IC.img, a.im, "verse images", "verse image"]].filter(z => z[1] > 0);
    if (it.length) out.push(card("notes", eb("What you wrote and kept") + '<div class="rcs-grid">' + it.map(([ic, n, many, one]) => "<div>" + ic + "<b>" + nf(n) + "</b><span>" + esc(n === 1 ? one : many) + "</span></div>").join("") + "</div>" +
      (x.topHl && x.topHl[1] > 1 ? '<p class="rcs-note">Most highlighted book: ' + esc(D.bookName(x.topHl[0])) + " (" + nf(x.topHl[1]) + ")</p>" : "")));
    // 8. time, Fathers, AI
    if (a.secs >= 60 || a.fs >= 60 || a.fo || ai) {
      let h = eb("Time well spent");
      if (a.secs >= 60) h += big(esc(D.durShort(a.secs)), "in Bibley");
      const L = [];
      if (a.fo || a.fs >= 60) L.push(row(IX.col, "Church Fathers & Summa", [a.fo ? plural(a.fo, "section read", "sections read") : "", a.fs >= 60 ? dur(a.fs) : ""].filter(Boolean).join(" \u00b7 ")));
      if (a.openedOnly.length && a.read.length) L.push(row(IC.book, plural(a.openedOnly.length, "more chapter opened", "more chapters opened"), "Stayed 30 seconds or more"));
      if (ai) L.push(row(IX.ai, plural(ai, "question", "questions") + " for Bibley AI", "On this device"));
      out.push(card("time", h + (L.length ? '<div class="rcs-rows">' + L.join("") + "</div>" : "") + '<p class="rcs-note">Time is counted while Bibley is open and in use.</p>'));
    }
    // 9. plans
    if (a.pf.length || a.plan.length) {
      out.push(card("plans", eb(a.pf.length ? (a.pf.length === 1 ? "Plan finished" : "Plans finished") : "Reading plan") +
        (a.pf.length ? '<div class="rcs-rows">' + a.pf.map(t => row(IC.check, PLAN_NAMES[t.split("@")[0]] || t.split("@")[0], "")).join("") + "</div>" : "") +
        (a.plan.length ? big(nf(a.plan.length), a.plan.length === 1 ? "plan day completed" : "plan days completed") : "")));
    }
    out.push(closing(o, "See you next " + unit));
    return out;
  }

  /* ---------- the story player ---------- */
  let ov = null, cards = [], at = 0, cur = null, pushed = false;
  const isOpen = () => !!(ov && ov.isConnected);
  async function play(o) {
    const x = collect(o);
    if (!x.a.any) { toast("Nothing recorded for this period yet"); return; }
    const reuse = pushed; if (ov) { ov.remove(); ov = null; }   // a story already open: replace it, keep its history entry
    cur = x; cards = buildCards(x, 0); at = 0;
    ov = document.createElement("div"); ov.className = "rcs"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Recap: " + x.tt.short);
    ov.innerHTML = '<div class="rcs-bg" aria-hidden="true"><i></i><i></i><i></i></div><div class="rcs-bars" aria-hidden="true"></div><div class="rcs-top"><span class="rcs-brand">Bibley \u00b7 ' + esc(x.tt.short) + '</span><button type="button" class="rcs-x" data-a="close" aria-label="Close">' + IX.x + "</button></div>" +
      '<div class="rcs-stage" aria-live="polite"></div><button type="button" class="rcs-tap prev" aria-label="Previous card"></button><button type="button" class="rcs-tap next" aria-label="Next card"></button>';
    document.body.appendChild(ov); document.documentElement.classList.add("rcs-noscroll");
    ov.querySelector('[data-a="close"]').onclick = () => close();
    ov.querySelector(".rcs-tap.prev").onclick = () => go(-1);
    ov.querySelector(".rcs-tap.next").onclick = () => go(1);
    wireSwipe(ov);
    if (!reuse) { try { history.pushState({ bibleyStory: 1 }, ""); pushed = true; } catch (e) { pushed = false; } }
    show(0);
    requestAnimationFrame(() => ov && ov.classList.add("in"));
    // the AI count is read from the device's chat history; add it when it arrives
    const n = await aiQuestions(x.o);
    if (n && isOpen() && cur === x) { cards = buildCards(x, n); show(Math.min(at, cards.length - 1), 0, true); }
  }
  function show(i, dir, quiet) {
    if (!ov) return;
    at = Math.max(0, Math.min(cards.length - 1, i));
    ov.querySelector(".rcs-bars").innerHTML = cards.map((c, k) => '<i class="' + (k < at ? "done" : k === at ? "on" : "") + '"></i>').join("");
    const st = ov.querySelector(".rcs-stage");
    st.innerHTML = cards[at].html;
    const el = st.firstElementChild;
    if (!quiet) { el.classList.add(dir < 0 ? "from-l" : "from-r"); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("from-l", "from-r"))); }
    ov.dataset.card = cards[at].kind;
    el.querySelectorAll('[data-a="share"]').forEach(b => b.onclick = e => { e.stopPropagation(); shareImage(cur.o); });
    el.querySelectorAll('[data-a="done"]').forEach(b => b.onclick = e => { e.stopPropagation(); close(); });
    ov.querySelector(".rcs-tap.next").hidden = at === cards.length - 1;
    fillVerses(el);
  }
  function go(d) { if (!ov) return; const n = at + d; if (n < 0 || n >= cards.length) return; show(n, d); }
  function close() {
    if (!ov) return;
    const el = ov; ov = null; cur = null;
    el.remove(); document.documentElement.classList.remove("rcs-noscroll");
    if (pushed) { pushed = false; swallow = true; try { history.back(); } catch (e) { swallow = false; } }
  }
  let swallow = false;
  // Back closes the story only (capture: runs before the sheet's own popstate handler, which would close the Recap sheet too)
  window.addEventListener("popstate", e => {
    if (swallow) { swallow = false; e.stopImmediatePropagation(); return; }
    if (ov && pushed && !(history.state && history.state.bibleyStory)) { pushed = false; close(); e.stopImmediatePropagation(); }
  }, true);
  document.addEventListener("keydown", e => {
    if (!ov) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); e.stopPropagation(); go(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); go(-1); }
  }, true);
  function wireSwipe(el) {
    let sx = 0, sy = 0, ok = false;
    el.addEventListener("touchstart", e => { if (e.touches.length !== 1) { ok = false; return; } sx = e.touches[0].clientX; sy = e.touches[0].clientY; ok = true; }, { passive: true });
    el.addEventListener("touchend", e => { if (!ok) return; ok = false; const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) { e.preventDefault(); go(dx < 0 ? 1 : -1); } else if (dy > 110 && Math.abs(dy) > Math.abs(dx) * 1.6) close(); }, { passive: false });
  }
  // fill in verse text that was not stored with the highlight, and the verse of the day
  async function fillVerses(el) {
    const q = el.querySelector(".rcs-q[data-ref] .rcs-load");
    if (q) { const ref = q.parentElement.dataset.ref; try { const t = String(await C.fetchVerseText(ref, "kjv") || "").replace(/\s+/g, " ").trim(); if (q.isConnected) q.parentElement.textContent = t ? "\u201c" + t + "\u201d" : ""; } catch (e) { if (q.isConnected) q.parentElement.textContent = ""; } }
    const v = el.querySelector(".rcs-votd");
    if (v && cur) {
      const day = cur.o.from, f = FX(), ref = f && f._test && f._test.votdRef ? f._test.votdRef(day) : null;
      const r = el.querySelector(".rcs-votd-ref");
      if (!ref) { v.textContent = ""; return; }
      r.textContent = ref;
      let txt = "", ver = "kjv";
      const store = load("bibley_votd_v1", {}) || {}; Object.keys(store).forEach(k => { if (!txt && k.startsWith(day + "|") && store[k] && store[k].text) { txt = store[k].text; ver = store[k].version || ver; } });
      if (!txt) { try { txt = String(await C.fetchVerseText(ref, "kjv") || "").replace(/\s+/g, " ").trim(); } catch (e) {} }
      if (v.isConnected) { v.textContent = txt ? "\u201c" + txt + "\u201d" : ""; if (txt) r.textContent = ref + " (" + (C.versionName ? C.versionName(ver) : ver.toUpperCase()) + ")"; }
      if (cur) cur.votd = txt ? { ref, text: txt } : { ref };
    }
  }

  /* ---------- Share image ---------- */
  function themeColors() {
    const cs = getComputedStyle(document.documentElement), g = k => (cs.getPropertyValue(k) || "").trim();
    return { bg: g("--bg") || "#141b2e", panel: g("--bg-panel") || "#111a2f", ink: g("--ink") || "#e8e1d0", dim: g("--ink-dim") || "#e8e1d0a6", gold: g("--gold") || "#c9a867", soft: g("--gold-soft") || "#e8d9a8", line: g("--panel-border") || "#2a3658" };
  }
  function wrap(ctx, text, maxW, maxLines) {
    const words = String(text).split(/\s+/), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; if (lines.length === maxLines) break; } else line = t; }
    if (lines.length < maxLines && line) lines.push(line);
    else if (lines.length === maxLines) { let l = lines[maxLines - 1]; while (ctx.measureText(l + "\u2026").width > maxW && l.includes(" ")) l = l.slice(0, l.lastIndexOf(" ")); lines[maxLines - 1] = l + "\u2026"; }
    return lines;
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  async function makeImage(o) {
    const x = collect(o), { a, tt, fav } = x, col = themeColors();
    try { await Promise.all(["600 80px Fraunces", "500 40px Fraunces", "400 40px 'Source Serif 4'"].map(f => document.fonts && document.fonts.load ? document.fonts.load(f) : null)); } catch (e) {}
    const W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = col.bg; ctx.fillRect(0, 0, W, H);
    let gr = ctx.createRadialGradient(W * .85, 80, 20, W * .85, 80, 760); gr.addColorStop(0, hexA(col.gold, .34)); gr.addColorStop(1, hexA(col.gold, 0)); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    gr = ctx.createRadialGradient(80, H - 60, 10, 80, H - 60, 640); gr.addColorStop(0, hexA(col.gold, .2)); gr.addColorStop(1, hexA(col.gold, 0)); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = hexA(col.gold, .45); ctx.lineWidth = 3; rr(ctx, 40, 40, W - 80, H - 80, 44); ctx.stroke();
    const P = 96; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    ctx.fillStyle = col.gold; ctx.font = "600 30px Fraunces, Georgia, serif";
    ctx.fillText("BIBLEY RECAP".split("").join(String.fromCharCode(8202)), P, 150);
    ctx.fillStyle = col.soft; ctx.font = "600 " + (tt.big.length > 12 ? 84 : 108) + "px Fraunces, Georgia, serif";
    ctx.fillText(tt.big, P, 270);
    ctx.fillStyle = col.dim; ctx.font = "400 38px 'Source Serif 4', Georgia, serif";
    ctx.fillText(tt.sub + (tt.live && x.o.tab !== "day" ? " \u00b7 so far" : ""), P, 330);
    // four stat boxes
    const st = [];
    if (a.read.length || x.o.tab !== "day") st.push([nf(a.read.length), a.read.length === 1 ? "chapter read" : "chapters read"]);
    if (a.verses) st.push([pctStr(a.verses / D.TOTAL_VERSES * 100) + "%", "of the Bible"]);
    if (x.o.tab === "day") {
      if (a.secs >= 60) st.push([D.durShort(a.secs), "in Bibley"]);
      if (a.notes.length + a.hls.length) st.push([nf(a.notes.length + a.hls.length), "notes & highlights"]);
      if (x.streak && x.streak.n && x.o.from === D.dayStr()) st.push([nf(x.streak.n), "day streak"]);
      if (!a.read.length && a.openedOnly.length) st.push([nf(a.openedOnly.length), "chapters opened"]);
    } else {
      st.push([nf(a.active), a.active === 1 ? "day in the Word" : "days in the Word"]);
      st.push([nf(a.best), (a.best === 1 ? "day" : "days") + " longest streak"]);
      if (st.length < 4 && a.secs >= 60) st.push([D.durShort(a.secs), "in Bibley"]);
      if (st.length < 4 && a.marks) st.push([nf(a.marks), "notes, highlights & verses kept"]);
    }
    const boxes = st.slice(0, 4), bw = (W - 2 * P - 24) / 2, bh = 172;
    boxes.forEach(([n, l], i) => {
      const bx = P + (i % 2) * (bw + 24), by = 380 + Math.floor(i / 2) * (bh + 24);
      ctx.fillStyle = hexA(col.gold, .1); rr(ctx, bx, by, bw, bh, 30); ctx.fill(); ctx.strokeStyle = hexA(col.gold, .3); ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = col.soft; ctx.font = "600 76px Fraunces, Georgia, serif"; ctx.fillText(String(n), bx + 34, by + 92);
      ctx.fillStyle = col.dim; ctx.font = "400 30px 'Source Serif 4', Georgia, serif"; wrap(ctx, l, bw - 68, 2).forEach((ln, k) => ctx.fillText(ln, bx + 34, by + 134 + k * 32));
    });
    let y = 380 + Math.ceil(boxes.length / 2) * (bh + 24) + 44;
    // top books or the day's chapters
    const books = x.o.tab === "day" ? (a.read.length ? D.summarize(a.read) : "") : a.top.slice(0, 3).map(([b]) => D.bookName(b)).join(" \u00b7 ");
    if (books) {
      ctx.fillStyle = col.gold; ctx.font = "600 26px Fraunces, Georgia, serif"; ctx.fillText((x.o.tab === "day" ? "READ" : "TOP BOOKS").split("").join(String.fromCharCode(8202)), P, y);
      ctx.fillStyle = col.ink; ctx.font = "500 44px Fraunces, Georgia, serif"; wrap(ctx, books, W - 2 * P, 2).forEach((ln, k) => ctx.fillText(ln, P, y + 58 + k * 54));
      y += 58 + 54 * Math.min(2, wrap(ctx, books, W - 2 * P, 2).length) + 30;
    }
    // a verse: the one you kept most, else the closing verse
    let vref = "", vtxt = "";
    if (fav) { vref = fav.ref; vtxt = fav.q; if (!vtxt) { try { vtxt = String(await Promise.race([C.fetchVerseText(fav.ref, "kjv"), new Promise(r => setTimeout(() => r(""), 2500))]) || "").replace(/\s+/g, " ").trim(); } catch (e) {} } }
    if (!vtxt) { const c = CLOSE[x.o.tab] || CLOSE.year; vref = c[0] + " (KJV)"; vtxt = c[1]; }
    const room = H - 130 - y;
    if (room > 150) {
      ctx.fillStyle = col.gold; ctx.fillRect(P, y, 6, Math.min(room - 40, 250));
      ctx.fillStyle = col.soft; ctx.font = "italic 400 38px 'Source Serif 4', Georgia, serif";
      const lines = wrap(ctx, "\u201c" + vtxt + "\u201d", W - 2 * P - 40, Math.max(1, Math.min(4, Math.floor((room - 80) / 48))));
      lines.forEach((ln, k) => ctx.fillText(ln, P + 34, y + 40 + k * 48));
      ctx.fillStyle = col.gold; ctx.font = "600 32px Fraunces, Georgia, serif"; ctx.fillText(vref, P + 34, y + 40 + lines.length * 48 + 18);
    }
    ctx.textAlign = "center"; ctx.fillStyle = hexA(col.gold, .8); ctx.font = "600 28px Fraunces, Georgia, serif";
    ctx.fillText("B I B L E Y", W / 2, H - 82);
    return cv;
  }
  function hexA(c, al) {   // "#rrggbb" or "#rrggbbaa" -> rgba with alpha al
    const m = /^#([0-9a-f]{6})/i.exec(String(c).trim()); if (!m) return c;
    const n = parseInt(m[1], 16); return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + al + ")";
  }
  const api = {};
  async function shareImage(o) {
    o = periodOf(o);
    let cv; try { cv = await makeImage(o); } catch (e) { console.warn(e); toast("Couldn't make the image"); return; }
    const blob = await new Promise(r => cv.toBlob(r, "image/png")); if (!blob) { toast("Couldn't make the image"); return; }
    api._lastBlob = blob; api._lastCanvas = cv;
    const tt = titles(o), name = "bibley-recap-" + (o.tab === "year" ? o.from.slice(0, 4) : o.tab === "month" ? o.from.slice(0, 7) : o.from) + ".png";
    const file = new File([blob], name, { type: "image/png" });
    if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: "Bibley recap", text: "My Bibley recap: " + tt.short }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast("Recap image saved to Downloads");
  }

  /* ---------- Today: the Recap card ---------- */
  function todayRows() {
    const today = D.dayStr(), [y, m, d] = today.split("-").map(Number), idx = D.buildIndex(), rows = [];
    const one = (o, title, ic, strong) => { o = periodOf(o); const a = D.aggregate(idx, o.from, o.to); if (!a.any) return;
      const bits = []; if (a.read.length) bits.push(plural(a.read.length, "chapter", "chapters")); if (o.tab !== "day") bits.push(plural(a.active, "day", "days"));
      if (o.tab === "day") { if (a.secs >= 60) bits.push(D.dur(a.secs)); if (a.notes.length) bits.push(plural(a.notes.length, "note", "notes")); if (a.hls.length) bits.push(plural(a.hls.length, "highlight", "highlights")); if (!bits.length && a.openedOnly.length) bits.push(plural(a.openedOnly.length, "chapter opened", "chapters opened")); }
      rows.push({ o, title, ic, strong, sub: bits.join(" \u00b7 ") || "Tap to see it" }); };
    if (m === 12 || (m === 1 && d <= 15)) { const yy = String(m === 1 ? y - 1 : y); one({ tab: "year", year: yy }, "Your " + yy + " in Bibley", IX.star, true); }
    if (d <= 7) { const pm = D.shiftMonth(D.monthOf(today), -1); one({ tab: "month", month: pm }, "Your " + D.fmt(D.toDate(pm + "-01"), { month: "long" }) + " recap", IX.cal, false); }
    const n0 = rows.length; one({ tab: "day", day: today }, "Today so far", IX.sun, false);
    if (rows.length === n0) one({ tab: "day", day: D.addDays(today, -1) }, "Yesterday", IX.sun, false);
    return rows;
  }
  function renderToday(el) {
    if (!el) return;
    el.classList.add("rcs-today");
    const rows = prefs().today ? todayRows() : [];
    if (!rows.length) { el.innerHTML = ""; el.hidden = true; return; }
    el.hidden = false; el.classList.add("fx-card");
    el.innerHTML = '<div class="rcs-th"><span class="fx-eyebrow">Recap</span><button type="button" class="rcs-all" data-a="all">See all' + IX.chev + "</button></div>" +
      rows.map((r, i) => '<button type="button" class="rcs-trow' + (r.strong ? " strong" : "") + '" data-i="' + i + '"><span class="rcs-tic">' + r.ic + "</span><span class=\"rcs-tt\"><b>" + esc(r.title) + "</b><small>" + esc(r.sub) + '</small></span><span class="rcs-tplay">' + IC.play + "</span></button>").join("");
    el.querySelectorAll("[data-i]").forEach(b => b.onclick = () => play(rows[+b.dataset.i].o));
    el.querySelector('[data-a="all"]').onclick = () => R.open(Object.assign({}, rows[0].o, { from: undefined }));
  }

  window.BibleyRecapStory = { play, shareImage, makeImage, renderToday, prefs, setPrefs, isOpen, close: () => close(), api, _test: { collect, buildCards: (o, ai) => buildCards(collect(o), ai || 0), todayRows, favorite, periodOf, cards: () => cards.map(c => c.kind), at: () => at, go } };
  // Today may already be open (it opens on launch): fill its slot now
  document.querySelectorAll(".rcs-today").forEach(el => renderToday(el));
})();
