/* bibley-tenwidgets.js - Bibley 10.0 (2026-12-05): data for the Android app's home-screen widgets (window.BibleyWidgetData).
   How the widgets get their data (found in the installed app, com.olivercraftboy.bibley 2.2): the app's WebView adds a
   JS bridge, window.BibleyDeviceNative, and the page calls BibleyDeviceNative.setWidgetData(json). The native widgets
   (Verse, Quick, Streak, Wisdom, Focus) read "cont" (where you are reading), "streak", "plan", "planDay", "planTotal" and
   "planPct" from it; Verse and Wisdom fetch their own text. Before 10.0 two places sent that JSON (Settings with the plan,
   the device module with only cont + streak), so the last one to run could drop the plan. Now both send the one full
   payload made here, plus the new 10.0 data (existing native code ignores keys it doesn't know):
     season: church season today {name, color, feast, next, nextDay, nextIn}
     journal: {count, today, last}       fast: running fast {kind, start, goal, hours} or null
     memDue / mem: memory verses due today {due, total}
     planCount (10.3): how many reading plans you follow; "plan", "planDay"... stay the main plan (the first one you follow)
   plus flat copies (seasonName, seasonColor, journalCount, fastRunning, fastHours, memDue) for a simple native reader.
   A future app build can show them as widgets; until then the four Today cards show the same things in the app.
   Sent when Bibley goes to the background (the usual moment), when a journal entry, fast, calendar event or memory
   verse changes, and every 15 minutes while open. Only in the Android app; on the website this does nothing. ASCII only. */
(() => {
  "use strict";
  if (window.BibleyWidgetData) return;
  const NAT = () => { const n = window.BibleyDeviceNative; return n && typeof n.setWidgetData === "function" ? n : null; };
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };

  function base() {
    const FX = window.BibleyFX, C = window.BibleyCore, o = { cont: "", streak: 0, plan: "", planDay: 0, planTotal: 0, planPct: 0, planCount: 0 };
    try { const p = load("bible_last_pos_v1", null); if (p && C && C.BOOKS[p.bookIdx]) o.cont = FX.ui.refOf(p.bookIdx, p.chapter); } catch (e) {}
    try { o.streak = FX._test.streak().n || 0; } catch (e) {}
    try { const pl = FX.plan(); if (pl) { o.plan = pl.name; o.planDay = pl.day; o.planTotal = pl.total; o.planPct = pl.pct; o.planCount = pl.count || 1; } } catch (e) {}   // 10.3: the main plan (first one you follow) + how many plans you follow
    return o;
  }
  function extras() {
    const T = window.BibleyTen, o = { ten: 1 };
    if (T) {
      try {
        const today = T.dates.dayStr(), se = T.church.seasonOn(today), fe = T.church.feastsOn(today) || [], nf = T.church.nextFeast(today, {});
        if (se) o.season = { name: se.name, color: se.color, feast: fe[0] || "", next: nf ? nf.name : "", nextDay: nf ? nf.day : "", nextIn: nf ? T.dates.diffDays(today, nf.day) : 0 };
      } catch (e) {}
    }
    try { const J = window.BibleyJournal; if (J) { const l = J.store.list(), d = T ? T.dates.dayStr() : ""; o.journal = { count: l.length, today: l.filter(e => e.date === d).length, last: l.reduce((m, e) => e.date > m ? e.date : m, "") }; } } catch (e) {}
    try { const F = window.BibleyFasting; const a = F && F.active(); o.fast = a ? { kind: a.kind || "", start: a.start, goal: a.goal || 0, hours: Math.floor((Date.now() - a.start) / 3600e3) } : null; } catch (e) {}
    try { const M = window.BibleyMemVerse; if (M && (!M.enabled || M.enabled())) { const s = M.stats(); o.mem = { due: s.due | 0, total: s.total | 0 }; o.memDue = s.due | 0; } } catch (e) {}
    o.seasonName = o.season ? o.season.name : ""; o.seasonColor = o.season ? o.season.color : "";
    o.journalCount = o.journal ? o.journal.count : 0; o.fastRunning = o.fast ? 1 : 0; o.fastHours = o.fast ? o.fast.hours : 0;
    if (o.memDue == null) o.memDue = 0;
    o.updated = Date.now();
    return o;
  }
  const payload = () => Object.assign(base(), extras());
  let t = 0, last = "";
  function send(now) {
    const n = NAT(); if (!n) return false;
    clearTimeout(t);
    const go = () => { try { const p = payload(), sig = JSON.stringify(Object.assign({}, p, { updated: 0, fastHours: p.fastHours })); if (sig === last && !now) return; last = sig; n.setWidgetData(JSON.stringify(p)); } catch (e) { console.warn("widget data", e && e.message); } };
    if (now) go(); else t = setTimeout(go, 800);
    return true;
  }
  if (NAT()) {
    const hook = () => {
      try { ["BibleyJournal", "BibleyFasting", "BibleyCalendar"].forEach(k => { const m = window[k]; if (m && m.store && m.store.on) m.store.on(() => send()); }); } catch (e) {}
      window.addEventListener("bibley-memverses", () => send());
      window.addEventListener("bibley:plans", () => send());   // 10.3: a plan started, paused, stopped or a day done
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send(true); });
      setInterval(() => send(), 15 * 60e3);
      send();
    };
    setTimeout(hook, 1200);
  }
  window.BibleyWidgetData = { payload, extras, send, _test: { base } };
})();
