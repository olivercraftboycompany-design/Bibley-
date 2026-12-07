/* bibley-features.js — Bibley's study features, layered on the reader through window.BibleyCore.
   Highlights + notes + verse bookmarks (tap a verse), My Bible (search, jump, backup),
   reading plans with a streak, Verse of the Day, share-as-image, reader comfort settings,
   swipe to change chapter, continue reading, chapter-done check.
   8.5: the chapter-done check also reads Reading progress (bibley-progress.js): a chapter ticked there shows as read, un-marking
   it here clears it there too, and a chapter with some verses ticked says so; Today and Reading plans show the progress card.
   Everything is stored on the device (localStorage). No notifications. */
(() => {
  "use strict";
  const C = window.BibleyCore;
  if (!C) { console.warn("Bibley features: reader bridge missing"); return; }
  const { BOOKS } = C;
  const K = {
    HL: "bible_highlights_v2", BM: "bible_bookmarks_v2", NOTES: "bibley_notes_v1", VBM: "bibley_vbm_v1",
    PLAN: "bibley_plan_v1", READ: "bibley_read_v1", ACT: "bibley_activity_v1", PREFS: "bibley_prefs_v1",
    SEEN: "bibley_today_seen_v1", VOTD: "bibley_votd_v1", POS: "bible_last_pos_v1", NB: "bibley_notebook_v1",
    MY: "bibley_myplans_v1", STASH: "bibley_plan_stash_v1",   // 9.6 Make your own plan (bibley-planmaker.js) + saved progress of plans you switched away from
    MULTI: "bibley_plans_multi_v1"                               // 10.3 several reading plans at once (see "several reading plans" below)
  };
  const COLORS = ["yellow", "green", "blue", "pink", "purple"];
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast("Couldn't save: storage is full"); return false; } };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = n => String(n).padStart(2, "0");
  const dayStr = (d = new Date()) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); const t = new Date(y, m - 1, d + n); return dayStr(t); };
  const chKey = (b, c) => BOOKS[b][0] + "-" + c;
  const vKey = (b, c, v) => BOOKS[b][0] + "-" + c + "-" + v;
  const refOf = (b, c, v) => BOOKS[b][1] + " " + c + (v ? ":" + v : "");
  const vname = id => { try { return C.versionName(id); } catch { return String(id).toUpperCase(); } };
  function toast(msg, ms) {
    if (typeof window.bibleyToast === "function") { window.bibleyToast(msg, ms); return; }
    let t = document.querySelector(".fx-toast"); if (!t) { t = document.createElement("div"); t.className = "fx-toast"; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), ms || 2600);
  }

  /* ================= reader comfort ================= */
  const PREF_DEF = { size: (window.matchMedia && matchMedia("(max-width:700px)").matches) ? 17 : 19, font: "serif", lh: 1.78, theme: "dark" };
  const prefs = () => Object.assign({}, PREF_DEF, load(K.PREFS, {}));
  const THEME_COLOR = { dark: "#0f1524", sepia: "#ebdfc3", light: "#f1ede4" };
  function applyPrefs() {
    const p = prefs(), r = document.documentElement;
    r.style.setProperty("--verse-size", p.size + "px");
    r.style.setProperty("--fx-lh", String(p.lh));
    r.style.setProperty("--fx-verse-font", p.font === "sans" ? "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif" : "'Source Serif 4', Georgia, serif");
    r.classList.toggle("theme-sepia", p.theme === "sepia");
    r.classList.toggle("theme-light", p.theme === "light");
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", THEME_COLOR[p.theme] || THEME_COLOR.dark);
    try { if (window.BibleySettings) window.BibleySettings.afterPrefs(); } catch {}
  }
  function setPref(k, v) { const p = load(K.PREFS, {}); p[k] = v; save(K.PREFS, p); applyPrefs(); }
  applyPrefs();

  /* ================= data helpers ================= */
  const notes = () => load(K.NOTES, {});
  const vbms = () => load(K.VBM, {});
  function setHighlight(v, color) {
    if (!color) C.removeHighlight(v.key);
    else C.saveHighlight(v.key, { color, text: v.text, ref: refOf(v.bookIdx, v.chapter, v.verseNum), bookIdx: v.bookIdx, chapter: v.chapter, verseNum: v.verseNum, bookName: BOOKS[v.bookIdx][1], added: Date.now() });
  }
  function setNote(v, text) {
    const all = notes(); text = String(text || "").trim();
    if (!text) delete all[v.key];
    else { all[v.key] = { text, ref: v.ref || refOf(v.bookIdx, v.chapter, v.verseNum), bookIdx: v.bookIdx, chapter: v.chapter, verseNum: v.verseNum, verseText: v.text, version: v.version, updated: Date.now(), added: (all[v.key] && all[v.key].added) || Date.now() };
      if (v.verses && v.verses.length > 1) { all[v.key].verses = v.verses.slice(); all[v.key].verseEnd = v.verses[v.verses.length - 1]; } }
    save(K.NOTES, all);
  }
  function toggleVbm(v) {
    const all = vbms(); let on;
    if (all[v.key]) { delete all[v.key]; on = false; }
    else { all[v.key] = { ref: v.ref || refOf(v.bookIdx, v.chapter, v.verseNum), bookIdx: v.bookIdx, chapter: v.chapter, verseNum: v.verseNum, text: v.text, version: v.version, added: Date.now() }; on = true;
      if (v.verses && v.verses.length > 1) { all[v.key].verses = v.verses.slice(); all[v.key].verseEnd = v.verses[v.verses.length - 1]; all[v.key].range = true; } }
    save(K.VBM, all); return on;
  }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; }
    catch { try { const ta = document.createElement("textarea"); ta.value = t; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok; } catch { return false; } }
  }
  const verseQuote = v => `"${v.text}" — ${refOf(v.bookIdx, v.chapter, v.verseNum)} (${vname(v.version)})`;

  /* ================= activity, streak, read chapters ================= */
  function markActive(day = dayStr()) { const a = load(K.ACT, []); if (!a.includes(day)) { a.push(day); a.sort(); save(K.ACT, a.slice(-800)); } }
  function streak() {
    const set = new Set(load(K.ACT, [])); const today = dayStr();
    // 9.6: a rest day (a weekday a custom plan skips, on or after its start) doesn't break the streak; 10.3: only when every plan you follow rests that day
    const rest = restTest();
    let d = set.has(today) || rest(today) ? today : addDays(today, -1), n = 0, guard = 0;
    while ((set.has(d) || rest(d)) && guard++ < 1200) { if (set.has(d)) n++; d = addDays(d, -1); }
    return { n, today: set.has(today) };
  }
  const readMap = () => load(K.READ, {});
  const PG = () => window.BibleyProgress || null;   // 8.5 Reading progress
  const isRead = (b, c) => { if (readMap()[chKey(b, c)]) return true; const P = PG(); if (!P) return false; try { const x = P.chapter(b, c); return !!(x && x.full); } catch { return false; } };

  /* ================= reading plans ================= */
  const range = (b0, b1) => { const out = []; for (let b = b0; b <= b1; b++) for (let c = 1; c <= BOOKS[b][2]; c++) out.push([b, c]); return out; };
  const split = (list, days) => Array.from({ length: days }, (_, d) => list.slice(Math.floor(d * list.length / days), Math.floor((d + 1) * list.length / days)));
  // 9.9.1 Advent: Road to Christmas. 27 days from the First Sunday of Advent to Christmas Day (the 2026 season is
  // exactly 27 days, Sun Nov 29 - Fri Dec 25). Each day: [title, label, [book, chapter, part?]...]; part=1 = only part of the chapter.
  const bix = n => BOOKS.findIndex(b => b[0] === n);
  const ADVENT = [
    ["First Sunday of Advent: Hope", "Isaiah 2:1-5 · Romans 13:11-14", [["Isaiah", 2, 1], ["Romans", 13, 1]]],
    ["The first promise", "Genesis 3:8-15", [["Genesis", 3, 1]]],
    ["The promise to Abraham", "Genesis 12:1-3 · 22:15-18", [["Genesis", 12, 1], ["Genesis", 22, 1]]],
    ["A star out of Jacob", "Numbers 24:15-19", [["Numbers", 24, 1]]],
    ["A king forever", "2 Samuel 7:1-17", [["2 Samuel", 7, 1]]],
    ["Immanuel", "Isaiah 7:10-14 · 9:1-7", [["Isaiah", 7, 1], ["Isaiah", 9, 1]]],
    ["A branch from Jesse", "Isaiah 11:1-10", [["Isaiah", 11, 1]]],
    ["Second Sunday of Advent: Peace", "Isaiah 40:1-11 · Mark 1:1-8", [["Isaiah", 40, 1], ["Mark", 1, 1]]],
    ["The desert shall rejoice", "Isaiah 35", [["Isaiah", 35]]],
    ["The Lord our righteousness", "Jeremiah 23:1-8 · 33:14-16", [["Jeremiah", 23, 1], ["Jeremiah", 33, 1]]],
    ["Out of Bethlehem", "Micah 5:2-5", [["Micah", 5, 1]]],
    ["Your king is coming", "Zechariah 9:9-10", [["Zechariah", 9, 1]]],
    ["My messenger", "Malachi 3:1-4 · 4:1-6", [["Malachi", 3, 1], ["Malachi", 4]]],
    ["The suffering servant", "Isaiah 52:7-10 · 53", [["Isaiah", 52, 1], ["Isaiah", 53]]],
    ["Third Sunday of Advent: Joy", "Isaiah 61 · John 1:6-8, 19-28", [["Isaiah", 61], ["John", 1, 1]]],
    ["Zechariah and Elizabeth", "Luke 1:5-25", [["Luke", 1, 1]]],
    ["The angel comes to Mary", "Luke 1:26-38", [["Luke", 1, 1]]],
    ["Mary's song", "Luke 1:39-56", [["Luke", 1, 1]]],
    ["John is born", "Luke 1:57-80", [["Luke", 1, 1]]],
    ["The family line of Jesus", "Matthew 1:1-17", [["Matthew", 1, 1]]],
    ["Joseph's dream", "Matthew 1:18-25", [["Matthew", 1, 1]]],
    ["Fourth Sunday of Advent: Love", "John 3:16-21 · 1 John 4:7-16", [["John", 3, 1], ["1 John", 4, 1]]],
    ["The Lord's anointed", "Psalm 2 · Psalm 98", [["Psalms", 2], ["Psalms", 98]]],
    ["The Word became flesh", "John 1:1-18", [["John", 1, 1]]],
    ["In the fullness of time", "Philippians 2:5-11 · Galatians 4:4-7", [["Philippians", 2, 1], ["Galatians", 4, 1]]],
    ["Christmas Eve: born in Bethlehem", "Luke 2:1-20", [["Luke", 2, 1]]],
    ["Christmas Day: the Light has come", "Isaiah 9:2-7 · Matthew 2:1-12 · Titus 2:11-14", [["Isaiah", 9, 1], ["Matthew", 2, 1], ["Titus", 2, 1]]]
  ];
  // First Sunday of Advent = the 4th Sunday before Christmas. Returns "YYYY-MM-DD" for the season around `d`.
  function adventStart(d) {
    d = d || dayStr(); let y = +d.slice(0, 4); if (d.slice(5) <= "01-06") y -= 1;
    const xmas = new Date(y, 11, 25), w = xmas.getDay(), sun = new Date(y, 11, 25 - (w === 0 ? 7 : w) - 21);
    return sun.getFullYear() + "-" + String(sun.getMonth() + 1).padStart(2, "0") + "-" + String(sun.getDate()).padStart(2, "0");
  }
  const adventDayIdx = (d) => { d = d || dayStr(); const st = adventStart(d); const n = Math.round((new Date(d + "T12:00") - new Date(st + "T12:00")) / 86400000); return n >= 0 && n < ADVENT.length ? n : -1; };
  const CANDLE_IC = '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5c1.4 1.5 2 2.6 2 3.6a2 2 0 0 1-4 0c0-1 .6-2.1 2-3.6z"/><path d="M12 8.5v2"/><rect x="8" y="10.5" width="8" height="10" rx="1.2"/><path d="M5.5 20.5h13"/></svg>';
  const PLANS = {
    advent: { name: "Advent: Road to Christmas", svg: CANDLE_IC, ico: "🕯️", icon: "candle", advent: true, blurb: "27 days to Christmas · the promises, the prophets, the manger",
      days: () => ADVENT.map(d => d[2].map(([n, c, part]) => part ? [bix(n), c, 1] : [bix(n), c])), titles: ADVENT.map(d => d[0]), labels: ADVENT.map(d => d[1]) },
    gospels30: { name: "Gospels in 30 days", ico: "✝️", icon: "cross", blurb: "Matthew, Mark, Luke & John · ~3 chapters a day", days: () => split(range(39, 42), 30) },
    pp31: { name: "Psalms & Proverbs in 31 days", ico: "🎵", icon: "music", blurb: "~5 psalms + 1 proverb a day", days: () => { const ps = split(range(18, 18), 31); return ps.map((d, i) => d.concat([[19, i + 1]])); } },
    nt90: { name: "New Testament in 90 days", ico: "📜", icon: "scroll", blurb: "Matthew → Revelation · ~3 chapters a day", days: () => split(range(39, 65), 90) },
    year365: { name: "Bible in a year", ico: "📖", icon: "book", blurb: "Genesis → Revelation · ~3–4 chapters a day", days: () => split(range(0, 65), 365) }
  };
  // 9.6: plans you made (bibley-planmaker.js) live in "bibley_myplans_v1" as [{ id: "my-...", name, days: [[[b,c(,1 = part of the chapter)],...],...],
  // labels?: [text per day], titles?: [text per day], weekdays?: [0-6], start?: "YYYY-MM-DD", blurb, created, updated }] and act like the built-in ones.
  const PEN_IC = '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4.5l4.5 4.5L9 19.5H4.5V15z"/><path d="M12.5 7l4.5 4.5"/></svg>';
  const myPlans = () => { const a = load(K.MY, []); return Array.isArray(a) ? a.filter(x => x && x.id && Array.isArray(x.days) && x.days.length) : []; };
  function planDef(id) {
    if (PLANS[id]) return PLANS[id];
    const m = myPlans().find(x => x.id === id); if (!m) return null;
    return { name: m.name || "My plan", icon: "pen", ico: "✍️", blurb: m.blurb || "", custom: true, days: () => m.days, labels: m.labels || null, titles: m.titles || null, weekdays: Array.isArray(m.weekdays) ? m.weekdays : null, start: m.start || null, src: m };
  }
  const planDaysCache = {};
  const planDays = id => PLANS[id] ? (planDaysCache[id] || (planDaysCache[id] = PLANS[id].days())) : ((planDef(id) || { days: () => [] }).days());
  /* ================= 10.3: several reading plans at once =================
     "bibley_plans_multi_v1" { v: 1, plans: { [id]: { id, st, started, done: { dayIdx: "YYYY-MM-DD" | "skip" }, order, updated, pausedAt?, past? } }, legacy }
       st: "on" = following (its own Today card), "paused" = progress kept (Resume), "off" = stopped. A stopped plan stays as a small
       record so a sync from another device doesn't bring it back, and so its finished days still count in Recap. Each record carries
       "updated" (ms), so Cloud Sync keeps the newest copy of each plan. "past" keeps the days finished before a restart (for Recap).
     Older Bibley versions keep working: "bibley_plan_v1" always holds the first plan you follow (the main plan, also on the widget) and
     "bibley_plan_stash_v1" the paused ones. "legacy" remembers what was last written there, so a day an older version marked done
     (or a plan it switched to) is folded back in. */
  const MAX_ON = 8;
  const isObjX = x => !!x && typeof x === "object" && !Array.isArray(x);
  const isDayS = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const doneObj = d => isObjX(d) ? d : {};
  const sortObj = o => { const r = {}; Object.keys(doneObj(o)).sort((a, b) => a - b).forEach(k => r[k] = o[k]); return r; };
  const normLegacy = p => isObjX(p) && p.id ? JSON.stringify({ id: p.id, started: p.started || "", done: sortObj(p.done) }) : "";
  const unionDone = (a, b) => { const o = Object.assign({}, doneObj(b)); Object.keys(doneObj(a)).forEach(k => { if (!o[k] || (o[k] === "skip" && a[k] !== "skip")) o[k] = a[k]; }); return o; };
  const recs = m => Object.keys(m.plans).map(k => m.plans[k]).filter(r => isObjX(r) && r.id);
  const byOrder = (a, b) => (+a.order || 0) - (+b.order || 0) || String(a.id).localeCompare(String(b.id));
  const onRecs = m => recs(m).filter(r => r.st === "on" && planDef(r.id)).sort(byOrder);
  const pausedRecs = m => recs(m).filter(r => r.st === "paused" && planDef(r.id)).sort((a, b) => String(b.pausedAt || "").localeCompare(String(a.pausedAt || "")) || byOrder(a, b));
  const nextOrder = m => recs(m).reduce((x, r) => Math.max(x, +r.order || 0), 0) + 1;
  const stash = () => { const s = load(K.STASH, {}); return isObjX(s) ? s : {}; };
  // keep the days finished before a restart, so Recap still counts them
  function keepPast(r) { const past = Array.isArray(r.past) ? r.past : []; Object.keys(doneObj(r.done)).forEach(i => { const d = r.done[i]; if (isDayS(d)) past.push([d, +i + 1]); }); r.past = past.slice(-1500); }
  function writeMulti(m) {
    const on = onRecs(m), first = on[0];
    const legacy = first ? { id: first.id, started: first.started || dayStr(), done: doneObj(first.done) } : null;
    if (legacy) { if (normLegacy(load(K.PLAN, null)) !== normLegacy(legacy)) save(K.PLAN, legacy); }
    else if (localStorage.getItem(K.PLAN) != null) { try { localStorage.removeItem(K.PLAN); } catch {} }
    const s = {}; pausedRecs(m).forEach(r => { s[r.id] = { started: r.started, done: doneObj(r.done), at: r.pausedAt || dayStr() }; });
    if (JSON.stringify(stash()) !== JSON.stringify(s)) save(K.STASH, s);
    m.legacy = legacy ? normLegacy(legacy) : ""; m.v = 1;
    save(K.MULTI, m);
  }
  // read the plans, moving a 10.2.1 single plan (and its paused plans) over the first time, and folding in what an older version changed
  function multi() {
    let m = load(K.MULTI, null), dirty = false; const now = Date.now();
    if (!isObjX(m) || !isObjX(m.plans)) { m = { v: 1, plans: {}, legacy: "" }; dirty = true; }
    const L = load(K.PLAN, null), nl = normLegacy(L);
    if (nl && nl !== m.legacy && planDef(L.id)) {
      const r = m.plans[L.id], ls = L.started || dayStr();
      // days another plan has on the same date are left out: a Cloud Sync merge of two devices' main plans can mix their days
      const foreign = new Set(); recs(m).forEach(x => { if (x.id !== L.id) Object.keys(doneObj(x.done)).forEach(i => foreign.add(i + "|" + x.done[i])); });
      const ld = {}; Object.keys(doneObj(L.done)).forEach(i => { if (!foreign.has(i + "|" + L.done[i]) || (r && r.done && r.done[i])) ld[i] = L.done[i]; });
      if (r && r.st === "on") {
        if ((r.started || "") === ls) r.done = unionDone(ld, r.done);
        else { keepPast(r); r.started = ls; r.done = doneObj(L.done); }
      } else {
        // an older version started, resumed or switched to this plan: follow it as the main plan, keep the others
        const nr = { id: L.id, st: "on", started: ls, done: r && (r.started || "") === ls ? unionDone(ld, r.done) : doneObj(L.done), order: Math.min(0, ...recs(m).map(x => +x.order || 0)) - 1, updated: now };
        if (r && (r.started || "") !== ls) { keepPast(r); nr.past = r.past; }
        m.plans[L.id] = nr;
      }
      m.plans[L.id].updated = now; dirty = true;
    }
    const s = stash(); Object.keys(s).forEach(id => { const x = s[id]; if (!m.plans[id] && isObjX(x) && planDef(id)) { m.plans[id] = { id, st: "paused", started: x.started || dayStr(), done: doneObj(x.done), pausedAt: x.at || dayStr(), order: nextOrder(m), updated: now }; dirty = true; } });
    if (dirty) writeMulti(m);
    return m;
  }
  function stateOf(r) {
    if (!r) return null; const def = planDef(r.id); if (!def) return null;
    const days = planDays(r.id), done = doneObj(r.done); if (!days.length) return null;
    r.done = done;
    let idx = days.findIndex((_, i) => !done[i]); const finished = idx < 0; if (finished) idx = days.length - 1;
    const doneCount = Object.keys(done).filter(i => +i < days.length).length;
    const today = dayStr(), doneToday = Object.keys(done).filter(i => done[i] === today).map(Number).sort((a, b) => a - b);
    return { p: r, id: r.id, def, days, idx, today: days[idx], finished, doneCount, total: days.length, pct: Math.round(doneCount / days.length * 100), doneToday, complete: finished && !!done[idx] };
  }
  const planStates = () => onRecs(multi()).map(stateOf).filter(Boolean);
  const planState = () => planStates()[0] || null;          // the main plan (first one you follow): widget, Recap ring, older callers
  const getPlan = () => { const st = planState(); return st ? st.p : null; };
  function summarize(chs) {
    const parts = []; let i = 0;
    while (i < chs.length) { const b = chs[i][0]; let j = i; while (j + 1 < chs.length && chs[j + 1][0] === b && chs[j + 1][1] === chs[j][1] + 1) j++;
      parts.push(BOOKS[b][1] + " " + chs[i][1] + (j > i ? "–" + chs[j][1] : "")); i = j + 1; }
    return parts.join(" · ");
  }
  function planChanged() { updateDock(); refreshDoneButton(); try { window.dispatchEvent(new CustomEvent("bibley:plans")); } catch {} }
  // Start a plan alongside the ones you follow (or restart it from Day 1); resume picks a paused plan up where it stopped.
  function startPlan(id, opts) {
    opts = opts || {}; const def = planDef(id); if (!def) return false;
    const m = multi(), r = m.plans[id], now = Date.now();
    if (opts.resume && r && r.st === "paused") {
      if (onRecs(m).length >= MAX_ON) { toast(`You can follow up to ${MAX_ON} plans at once. Pause or stop one first.`, 3600); return false; }
      r.st = "on"; r.order = nextOrder(m); r.updated = now; delete r.pausedAt; writeMulti(m); toast("Resumed " + def.name); planChanged(); return true;
    }
    if (!(r && r.st === "on") && onRecs(m).length >= MAX_ON) { toast(`You can follow up to ${MAX_ON} plans at once. Pause or stop one first.`, 3600); return false; }
    const nr = { id, st: "on", started: def.start && def.start > dayStr() ? def.start : dayStr(), done: {}, order: r && r.st === "on" ? r.order : nextOrder(m), updated: now };
    if (r) { keepPast(r); if (r.past && r.past.length) nr.past = r.past; }
    m.plans[id] = nr; writeMulti(m);
    toast(r && (r.st === "on" || r.st === "paused") && !opts.quiet ? def.name + " restarted from Day 1" : def.name + " started"); planChanged(); return true;
  }
  function pausePlan(id) {
    const m = multi(), r = m.plans[id]; if (!r || r.st !== "on") return false;
    r.st = "paused"; r.pausedAt = dayStr(); r.updated = Date.now(); writeMulti(m);
    const d = planDef(id); toast(`Paused ${d ? d.name : "plan"}. Resume it any time from Reading plans.`, 3200); planChanged(); return true;
  }
  function stopPlan(id, quiet) {
    const m = multi(), r = m.plans[id]; if (!r || r.st === "off") return false;
    r.st = "off"; r.updated = Date.now(); delete r.pausedAt; writeMulti(m);
    const d = planDef(id); if (!quiet) toast("Stopped " + (d ? d.name : "plan")); planChanged(); return true;
  }
  function movePlanUp(id) {
    const m = multi(), on = onRecs(m), i = on.findIndex(r => r.id === id); if (i <= 0) return false;
    const a = on[i - 1], b = on[i], t = +a.order || 0; a.order = +b.order || 0; b.order = t; if (a.order === b.order) b.order = a.order - 1;
    a.updated = b.updated = Date.now(); writeMulti(m); planChanged(); return true;
  }
  // 9.9.1: Advent is tied to the calendar. Starting it after the First Sunday offers to jump to today's reading;
  // the days skipped are kept as "skip" (not counted as chapters read).
  async function adventCatchUp() {
    const m = multi(), p = m.plans.advent; if (!p || p.st !== "on") return;
    const i = adventDayIdx(); if (i <= 0) return;
    const when = new Date(adventStart() + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
    if (!(await bConfirm(`Advent began ${when}. Start at today's reading (Day ${i + 1}) and skip the days before?\n\n"Start at Day 1" reads from the beginning.`, { title: "Catch up on Advent?", okLabel: "Start at Day " + (i + 1), cancelLabel: "Start at Day 1" }))) return;
    const m2 = multi(), q = m2.plans.advent; if (!q || q.st !== "on") return;
    q.done = doneObj(q.done); for (let k = 0; k < i; k++) if (!q.done[k]) q.done[k] = "skip"; q.updated = Date.now(); writeMulti(m2);
    planChanged();
  }
  // Mark the current day of one plan done (the first plan you follow when no id is given).
  function completeDay(id, silent) {
    const m = multi(), r = id ? m.plans[id] : onRecs(m)[0]; if (!r || r.st !== "on") return null;
    const st = stateOf(r); if (!st || st.complete) return null;
    r.done = doneObj(r.done); r.done[st.idx] = dayStr(); r.updated = Date.now(); writeMulti(m);
    const rm = readMap(); st.today.forEach(([b, c, part]) => { if (!part && !rm[chKey(b, c)]) rm[chKey(b, c)] = dayStr(); }); save(K.READ, rm);   // 9.6: a passage that is only part of a chapter doesn't mark the chapter read
    markActive();
    const after = stateOf(r), res = { name: st.def.name, day: st.idx + 1, finished: !!(after && after.complete) };
    if (!silent) { const s = streak().n; toast(res.finished ? "Plan complete: " + st.def.name : `Day ${st.idx + 1} done ✓ · ${st.def.name} · ${s}-day streak`, 3200); }
    planChanged(); return res;
  }
  // A chapter checked as read: it counts toward today's reading of every plan you follow that has it; a plan's day is done when all its chapters are read.
  function onChapterRead(b, c) {
    markActive();
    let counted = false; const finished = [];
    planStates().forEach(st => {
      if (st.complete || !st.today.some(([x, y]) => x === b && y === c)) return;
      counted = true; const rm = readMap();
      if (st.today.every(([x, y]) => rm[chKey(x, y)])) { const r = completeDay(st.id, true); if (r) finished.push(r); }
    });
    if (finished.length) { const s = streak().n; toast(finished.length === 1 ? (finished[0].finished ? "Plan complete: " + finished[0].name : `Day ${finished[0].day} done ✓ · ${finished[0].name} · ${s}-day streak`) : `${finished.length} plan days done ✓ · ${s}-day streak`, 3200); onChapterRead.toasted = Date.now(); }
    return counted;
  }
  // 9.6 rest days: a weekday a custom plan skips (on or after its start). 10.3: a day only rests the streak when every plan you follow rests.
  function planRestTest(r) {
    const def = r && planDef(r.id), wd = def && def.weekdays;
    if (!wd || !wd.length || wd.length >= 7) return () => false;
    const from = r.started || "0000";
    return s => { if (s < from) return false; const [y, m, d] = s.split("-").map(Number); return !wd.includes(new Date(y, m - 1, d).getDay()); };
  }
  function restTest() {
    let on = []; try { on = onRecs(multi()); } catch {}
    if (!on.length) return () => false;
    const tests = on.map(planRestTest);
    return s => tests.every(t => t(s));
  }

  /* ================= sheet ================= */
  let scrim, sheet, sheetTitle, sheetBody, sheetView = null, pushed = false, onSheetClose = null;
  function ensureSheet() {
    if (sheet) return;
    scrim = document.createElement("div"); scrim.className = "fx-scrim";
    sheet = document.createElement("section"); sheet.className = "fx-sheet"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true");
    sheet.innerHTML = `<div class="fx-sheet-head"><div class="fx-sheet-title"></div><button class="fx-close" type="button" aria-label="Close">×</button></div><div class="fx-sheet-body"></div>`;
    document.body.append(scrim, sheet);
    sheetTitle = sheet.querySelector(".fx-sheet-title"); sheetBody = sheet.querySelector(".fx-sheet-body");
    scrim.addEventListener("click", () => closeSheet());
    sheet.querySelector(".fx-close").addEventListener("click", () => closeSheet());
    // swipe the sheet down to close
    let sy = null;
    sheet.querySelector(".fx-sheet-head").addEventListener("touchstart", e => { sy = e.touches[0].clientY; }, { passive: true });
    sheet.querySelector(".fx-sheet-head").addEventListener("touchend", e => { if (sy != null && e.changedTouches[0].clientY - sy > 60) closeSheet(); sy = null; }, { passive: true });
    window.addEventListener("popstate", () => { if (pushed) { pushed = false; closeSheet(true); } });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && sheetView) closeSheet(); });
  }
  function openSheet(view, title, render) {
    ensureSheet();
    if (onSheetClose) { const f = onSheetClose; onSheetClose = null; try { f(); } catch {} }
    sheetView = view; sheet.dataset.view = view; sheetTitle.textContent = title;
    sheetBody.innerHTML = ""; sheetBody.scrollTop = 0; render(sheetBody);
    scrim.classList.add("open"); sheet.classList.add("open");
    if (!pushed) { try { history.pushState({ bibleyFx: 1 }, ""); pushed = true; } catch {} }
  }
  function closeSheet(fromPop) {
    if (!sheet || !sheetView) return;
    sheetView = null; scrim.classList.remove("open"); sheet.classList.remove("open");
    if (onSheetClose) { const f = onSheetClose; onSheetClose = null; try { f(); } catch {} }
    if (!fromPop && pushed) { pushed = false; try { history.back(); } catch {} }
    document.querySelectorAll(".verses-text span.selected").forEach(s => s.classList.remove("selected"));
  }
  const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };

  /* ================= jump to verse ================= */
  let pendingJump = null;
  // v5.1: jumpTo(b, c, v, verses) opens the chapter, scrolls the verse to just under the top of the
  // reader (clear of the header) and pulses it ~1.8s; with a verses array (a range bookmark) the
  // first verse is scrolled to and every verse in the range pulses. Works when the chapter is already open.
  function jumpTo(b, c, v, verses) {
    closeSheet(); C.closeAi && C.closeAi();
    pendingJump = v ? { b, c, v, verses: (verses && verses.length) ? verses.slice() : null, at: Date.now() } : null;
    C.goTo(b, c);
    // already-open chapter: the reader may not re-render, so run the jump once the verse is on screen
    if (pendingJump) setTimeout(() => { const p = C.panes.a; if (pendingJump && p.bookIdx === b && p.chapter === c && verseSpan(b, c, v)) doPendingJump("a", { bookIdx: b, chapter: c }); }, 80);
  }
  const verseSpan = (b, c, n) => BOOKS[b] ? document.querySelector(`.pane[data-pane="a"] .verses-text span[data-key="${vKey(b, c, n)}"]`) : null;
  function scrollToVerse(span) {
    const box = span.closest(".reader-main");
    if (!box) { span.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    const br = box.getBoundingClientRect(), sr = span.getBoundingClientRect();
    const room = Math.max(24, Math.min(140, box.clientHeight * 0.18));
    box.scrollTo({ top: Math.max(0, box.scrollTop + (sr.top - br.top) - room), behavior: "smooth" });
  }
  function pulseVerses(spans) {
    spans.forEach(s => { s.classList.remove("fx-flash"); void s.offsetWidth; s.classList.add("fx-flash"); });
    setTimeout(() => spans.forEach(s => s.classList.remove("fx-flash")), 2000);
  }
  function doPendingJump(k, info) {
    if (!pendingJump || k !== "a" || pendingJump.b !== info.bookIdx || pendingJump.c !== info.chapter) return;
    const j = pendingJump; pendingJump = null;
    const want = (j.verses && j.verses.length ? j.verses : [j.v]).map(Number).sort((a, b) => a - b);
    let tries = 0;
    const go = () => {
      const q = n => verseSpan(j.b, j.c, n);
      const first = q(want[0]);
      if (!first) { if (++tries < 40) setTimeout(go, 75); return; }
      requestAnimationFrame(() => {
        scrollToVerse(first);
        pulseVerses(want.map(q).filter(Boolean));
        // the reader can re-settle once fonts/notes load; correct once if the verse drifted out of place
        setTimeout(() => { const box = first.closest(".reader-main"); if (!box || !first.isConnected) return; const d = first.getBoundingClientRect().top - box.getBoundingClientRect().top; if (d < 0 || d > box.clientHeight * 0.6) scrollToVerse(first); }, 650);
      });
    };
    go();
  }

  // Study Assistant answers: "Open chapter" under a cited verse opens that chapter and jumps
  // straight to the verse (scrolls to it and pulses it). Runs before the reader's own handler.
  document.addEventListener("click", e => {
    const o = e.target.closest && e.target.closest(".vref-open"); if (!o) return;
    const m = /^(.+?)\s+(\d+):(\d+)/.exec(String(o.dataset.ref || "").trim()); if (!m) return;
    const want = m[1].toLowerCase().replace(/\s+/g, " ");
    const b = C.BOOKS.findIndex(x => String(x[1]).toLowerCase() === want || String(x[0]).toLowerCase() === want);
    if (b < 0) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const c = +m[2], v = +m[3];
    pendingJump = { b, c, v };
    if (window.innerWidth < 900 && C.closeAi) C.closeAi();
    C.goTo(b, c);
    setTimeout(() => { const p = C.panes.a; if (pendingJump && p.bookIdx === b && p.chapter === c && verseSpan(b, c, v)) doPendingJump("a", { bookIdx: b, chapter: c }); }, 60);
  }, true);

  /* ================= v4 studio hooks (bibley-studio.js: image maker, memorize, page turn) ================= */
  const SVG_IMG = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="M21 15l-5-5L5 21"/></svg>';
  const SVG_MEM = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5a3 3 0 0 0-5.6-1.5A3 3 0 0 0 4 8a3 3 0 0 0 0 5 3 3 0 0 0 3 4.5A3 3 0 0 0 12 19z"/><path d="M12 5a3 3 0 0 1 5.6-1.5A3 3 0 0 1 20 8a3 3 0 0 1 0 5 3 3 0 0 1-3 4.5A3 3 0 0 1 12 19z"/><path d="M12 5v14"/></svg>';
  /* v5.6 UI refresh: line icons (no emoji icons) */
  const IC_EXTRA = { scrollfeed: "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"6\" y=\"3.5\" width=\"12\" height=\"17\" rx=\"2.5\"/><path d=\"M10.5 9.5l3.5 2.5-3.5 2.5z\"/></svg>" };
  const IC = {"sun": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4\"/></svg>", "bookmark": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6.5 3.5h11v17l-5.5-4-5.5 4z\"/></svg>", "flame": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z\"/></svg>", "book": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z\"/><path d=\"M12 6.5v14\"/></svg>", "cross": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3v18M7 8h10\"/></svg>", "music": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M9 18V5.5l11-2V16\"/><circle cx=\"6.5\" cy=\"18\" r=\"2.5\"/><circle cx=\"17.5\" cy=\"16\" r=\"2.5\"/></svg>", "scroll": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M7 4h11a2 2 0 0 1 2 2v1h-4\"/><path d=\"M16 7v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1h10\"/><path d=\"M7 4a2 2 0 0 0-2 2v11\"/><path d=\"M9 9h4M9 12.5h4\"/></svg>", "download": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 4v11M7.5 10.5L12 15l4.5-4.5\"/><path d=\"M5 19.5h14\"/></svg>", "upload": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 15V4M7.5 8.5L12 4l4.5 4.5\"/><path d=\"M5 19.5h14\"/></svg>", "share": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 15V3.5M8 7.5l4-4 4 4\"/><path d=\"M6 11H5v9.5h14V11h-1\"/></svg>", "check": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M5 12.5l4.5 4.5L19 7.5\"/></svg>", "type": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 18l4.5-12L13 18M5.6 14h5.8\"/><path d=\"M15.5 11.2c.6-.8 1.5-1.2 2.5-1.2 1.6 0 2.5.9 2.5 2.5V18M20.5 14.2c-.7-.3-1.4-.4-2.2-.4-1.6 0-2.8.8-2.8 2.1s1 2.1 2.3 2.1c1.3 0 2.2-.8 2.7-1.7\"/></svg>", "notes": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z\"/><path d=\"M6 3v18\"/><path d=\"M10 8h6M10 12h6M10 16h4\"/></svg>", "copy": "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"8.5\" y=\"8.5\" width=\"11.5\" height=\"11.5\" rx=\"2\"/><path d=\"M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5\"/></svg>"};
  const studio = () => window.BibleyStudio || null;
  function openImageMaker(d) { const s = studio(); if (s) s.imageMaker(d); else shareSheet(d); }
  function openMemorize(d) { const s = studio(); if (s) s.memorize(d); else toast("Memorize is still loading"); }

  /* ================= verse selection (v5.1: select several verses at once) ================= */
  // Tap a verse: it is selected and the action bar appears. Tap more verses (same chapter) to add or
  // remove them. Every action works on the whole selection: highlight colours each verse; copy and share
  // give one passage in verse order with a proper reference ("John 3:16-18", "John 3:16, 18");
  // bookmark and note save ONE entry for the range (bibley_vbm_v1 / bibley_notes_v1, key "JHN-3-16.17.18",
  // with verses:[16,17,18]); Image Maker and Memorize get the combined text + reference.
  // The selection clears on chapter change and with the X.
  const ICON = {
    note: "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z\"/><path d=\"M13.5 6.5l4 4\"/></svg>", bm: "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6.5 3.5h11v17l-5.5-4-5.5 4z\"/></svg>", copy: "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"8.5\" y=\"8.5\" width=\"11.5\" height=\"11.5\" rx=\"2\"/><path d=\"M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5\"/></svg>", study: "<svg class=\"ui-ic\" viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3.5l1.9 4.6 4.6 1.9-4.6 1.9L12 16.5l-1.9-4.6L5.5 10l4.6-1.9z\"/><path d=\"M18.5 15.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z\"/></svg>",
    share: '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>'
  };
  let sel = null, selBar = null;
  // "16-18, 20, 22-23" from a sorted list of verse numbers
  function verseLabel(nums) {
    const out = []; let i = 0;
    while (i < nums.length) { let j = i; while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++; out.push(j > i ? nums[i] + "-" + nums[j] : String(nums[i])); i = j + 1; }
    return out.join(", ");
  }
  function selList() { return sel ? [...sel.verses.values()].sort((a, b) => a.verseNum - b.verseNum) : []; }
  // the selection as one passage target: single verse = the verse itself (old keys, old behaviour)
  function selTarget() {
    const vs = selList(); if (!vs.length) return null;
    if (vs.length === 1) { const v = vs[0]; return Object.assign({}, v, { ref: refOf(v.bookIdx, v.chapter, v.verseNum), verses: [v.verseNum], single: true }); }
    const nums = vs.map(v => v.verseNum), f = vs[0];
    let text = "";
    vs.forEach((v, i) => { text += (i && v.verseNum !== vs[i - 1].verseNum + 1 ? " ... " : (i ? " " : "")) + v.text; });
    return { key: chKey(f.bookIdx, f.chapter) + "-" + nums.join("."), bookIdx: f.bookIdx, chapter: f.chapter, verseNum: f.verseNum, bookName: BOOKS[f.bookIdx][1],
      version: f.version, paneKey: f.paneKey, verses: nums, label: verseLabel(nums), ref: BOOKS[f.bookIdx][1] + " " + f.chapter + ":" + verseLabel(nums), text,
      numbered: vs.map(v => v.verseNum + " " + v.text).join(" "), single: false };
  }
  const passageQuote = t => t.single ? verseQuote(t) : t.numbered + "\n\u2014 " + t.ref + " (" + vname(t.version) + ")";
  function paintSel() {
    document.querySelectorAll(".verses-text span.fx-sel").forEach(s => s.classList.remove("fx-sel"));
    document.querySelectorAll(".verses-text span.selected").forEach(s => s.classList.remove("selected"));
    if (!sel) return;
    sel.verses.forEach(v => { const s = document.querySelector(`.pane[data-pane="${sel.pane}"] .verses-text span[data-key="${v.key}"]`); if (s) s.classList.add("fx-sel"); });
  }
  function clearSel() {
    sel = null; paintSel();
    document.body.classList.remove("fx-selecting");
    if (selBar) selBar.classList.remove("open");
  }
  function onVerseTap(v, span) {
    const fresh = !sel || sel.pane !== v.paneKey || sel.bookIdx !== v.bookIdx || sel.chapter !== v.chapter || sel.version !== v.version;
    if (fresh) sel = { pane: v.paneKey, bookIdx: v.bookIdx, chapter: v.chapter, version: v.version, verses: new Map() };
    if (sel.verses.has(v.verseNum)) sel.verses.delete(v.verseNum); else sel.verses.set(v.verseNum, v);
    if (!sel.verses.size) { clearSel(); return; }
    paintSel(); renderSelBar();
  }
  function ensureSelBar() {
    if (selBar) return selBar;
    selBar = h(`<div class="fx-selbar" role="toolbar" aria-label="Selected verses">
      <div class="fx-selbar-top"><div class="t"><b></b><span></span></div><button type="button" class="fx-selbar-x" aria-label="Clear selection" title="Clear">&times;</button></div>
      <div class="fx-swatches fx-selbar-sw" role="group" aria-label="Highlight colour">${COLORS.map(c => `<button type="button" class="fx-sw ${c}" data-c="${c}" aria-label="${c} highlight" title="${c}"></button>`).join("")}<button type="button" class="fx-sw clear" data-c="" aria-label="Remove highlight" title="No highlight">&#8856;</button></div>
      <div class="fx-selbar-acts">
        <button type="button" class="fx-act" data-a="note"><span class="e">${ICON.note}</span><i>Note</i></button>
        <button type="button" class="fx-act" data-a="bm"><span class="e">${ICON.bm}</span><i>Bookmark</i></button>
        <button type="button" class="fx-act" data-a="copy"><span class="e">${ICON.copy}</span><i>Copy</i></button>
        <button type="button" class="fx-act" data-a="sharetext"><span class="e">${ICON.share}</span><i>Share</i></button>
        <button type="button" class="fx-act" data-a="img"><span class="e">${SVG_IMG}</span><i>Image</i></button>
        <button type="button" class="fx-act" data-a="mem"><span class="e">${SVG_MEM}</span><i>Memorize</i></button>
        <button type="button" class="fx-act" data-a="ai"><span class="e"><svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/></svg></span><i>Explain</i></button>
        <button type="button" class="fx-act" data-a="study"><span class="e">${ICON.study}</span><i>Study</i></button>
        <button type="button" class="fx-act" data-a="snb"><span class="e"><svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h11a2 2 0 0 1 2 2v16H8a2 2 0 0 1-2-2V3zM6 17.5A2 2 0 0 1 8 16h11M10 8h5M10 11.5h5"/></svg></span><i>Notebook</i></button>
      </div></div>`);
    document.body.appendChild(selBar);
    selBar.querySelector(".fx-selbar-x").onclick = clearSel;
    selBar.querySelectorAll(".fx-sw").forEach(b => b.onclick = () => {
      const c = b.dataset.c || null, vs = selList();
      vs.forEach(v => {
        setHighlight(v, c); v.color = c;
        document.querySelectorAll(`.verses-text span[data-key="${v.key}"]`).forEach(s => { COLORS.forEach(x => s.classList.remove("hl-" + x)); if (c) s.classList.add("hl-" + c); });
      });
      C.refreshLists(); renderSelBar();
      if (vs.length > 1) toast(c ? `Highlighted ${vs.length} verses` : `Highlight removed from ${vs.length} verses`, 1600);
    });
    const act = (a, fn) => { selBar.querySelector(`[data-a="${a}"]`).onclick = fn; };
    act("note", () => { const t = selTarget(); if (t) noteSheet(t); });
    act("bm", () => {
      const t = selTarget(); if (!t) return;
      const on = toggleVbm(t); decorateAll(); C.refreshLists(); renderSelBar();
      toast(on ? (t.single ? "Verse bookmarked" : t.ref + " bookmarked") : "Bookmark removed");
    });
    act("copy", async () => { const t = selTarget(); if (t) toast(await copyText(passageQuote(t)) ? (t.single ? "Copied" : "Copied " + t.ref) : "Couldn't copy"); });
    act("sharetext", async () => {
      const t = selTarget(); if (!t) return; const txt = passageQuote(t);
      if (navigator.share) { try { await navigator.share({ title: t.ref, text: txt }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
      toast(await copyText(txt) ? "Copied (sharing isn't available here)" : "Couldn't share");
    });
    act("img", () => { const t = selTarget(); if (t) openImageMaker({ text: t.text, ref: t.ref, version: t.version }); });
    // 8.9: Memorize adds the verse (or range) to Memory verses (bibley-memverse.js); with its switch off it opens the v4 Memorize sheet
    act("mem", () => { const t = selTarget(); if (!t) return; const M = window.BibleyMemVerse; if (M && M.enabled()) { M.memorize(t); return; } openMemorize({ key: t.key, text: t.text, ref: t.ref, version: t.version, bookIdx: t.bookIdx, chapter: t.chapter, verseNum: t.verseNum }); });
    act("snb", () => { const t = selTarget(); if (!t) return; clearSel(); if (window.BibleyStudyNB) window.BibleyStudyNB.newFromVerse(t); else toast("Notebook is still loading"); });
    act("ai", () => { const t = selTarget(); if (!t) return; if (!window.BibleyVerseAI) { toast("Still loading"); return; } clearSel(); window.BibleyVerseAI.open(t, "explain"); });
    act("study", () => {
      const t = selTarget(); if (!t) return; clearSel();
      if (t.single) C.studyVerse(t);
      else C.studyVerse({ bookName: t.bookName, chapter: t.chapter, verseNum: t.label, text: t.text, bookIdx: t.bookIdx, key: vKey(t.bookIdx, t.chapter, t.verseNum), color: null });
    });
    return selBar;
  }
  function renderSelBar() {
    const t = selTarget(); if (!t) { clearSel(); return; }
    ensureSelBar();
    const vs = selList(), n = vs.length;
    selBar.querySelector(".t b").textContent = n + " selected";
    selBar.querySelector(".t span").textContent = t.ref + " \u00b7 " + vname(t.version);
    const colors = new Set(vs.map(v => { const hl = C.getHighlights()[v.key]; return hl ? hl.color : null; }));
    const one = colors.size === 1 ? [...colors][0] : undefined;
    selBar.querySelectorAll(".fx-sw").forEach(b => b.classList.toggle("on", !!one && b.dataset.c === one));
    const note = notes()[t.key], bm = !!vbms()[t.key];
    const nb = selBar.querySelector('[data-a="note"]'); nb.classList.toggle("on", !!note); nb.querySelector("i").textContent = note ? "Edit note" : "Note";
    const bb = selBar.querySelector('[data-a="bm"]'); bb.classList.toggle("on", bm); bb.querySelector("i").textContent = bm ? "Saved" : "Bookmark";
    if (window.BibleyMemVerse) { try { window.BibleyMemVerse.syncSelbar(); } catch {} }   // 8.9: "Memorizing" when it's already a memory verse
    document.body.classList.add("fx-selecting");
    placeSelBar();
    selBar.classList.add("open");
  }
  // sit just above the chapter pager (Prev / dock / Next) when it is at the bottom of the screen
  function placeSelBar() {
    if (!selBar) return;
    const pg = document.querySelector('.pane[data-pane="' + ((sel && sel.pane) || "a") + '"] .pager');
    let off = 0;
    if (pg) { const r = pg.getBoundingClientRect(); if (r.height && r.bottom >= window.innerHeight - 4 && r.top < window.innerHeight) off = Math.max(0, Math.round(window.innerHeight - r.top)); }
    selBar.style.bottom = off ? off + "px" : "";
    selBar.classList.toggle("fx-above-pager", !!off);
  }
  window.addEventListener("resize", () => { if (sel) placeSelBar(); });
  // note on one verse (old key) or on the selected range (range key); back to the bar afterwards
  function noteSheet(t) {
    const note = notes()[t.key];
    openSheet("verse", (t.single ? refOf(t.bookIdx, t.chapter, t.verseNum) : t.ref) + " \u00b7 " + vname(t.version), body => {
      body.append(h(`<div class="fx-vtext">${esc(t.single ? t.text : t.numbered)}</div>`));
      const box = h(`<div><textarea class="fx-textarea" placeholder="What stands out to you? A prayer, a question, a thought..." aria-label="Note">${esc(note ? note.text : "")}</textarea>
        <div class="fx-row" style="margin-top:10px"><button class="fx-btn primary" data-a="save" style="flex:1">Save note</button>${note ? '<button class="fx-btn danger" data-a="del">Delete</button>' : ""}<button class="fx-btn" data-a="back">Back</button></div></div>`);
      body.append(box);
      const ta = box.querySelector("textarea"); setTimeout(() => { try { ta.focus(); } catch {} }, 280);
      const back = () => { closeSheet(); paintSel(); if (sel) renderSelBar(); };
      box.querySelector('[data-a="save"]').onclick = () => { setNote(t, ta.value); decorateAll(); C.refreshLists(); toast(ta.value.trim() ? "Note saved" : "Note removed"); back(); };
      const del = box.querySelector('[data-a="del"]'); if (del) del.onclick = () => { setNote(t, ""); decorateAll(); C.refreshLists(); toast("Note deleted"); back(); };
      box.querySelector('[data-a="back"]').onclick = back;
    });
  }
  // kept for callers that still open the old one-verse sheet: it now selects that verse
  function verseSheet(v, mode) {
    sel = { pane: v.paneKey || "a", bookIdx: v.bookIdx, chapter: v.chapter, version: v.version, verses: new Map([[v.verseNum, v]]) };
    paintSel(); renderSelBar();
    if (mode === "note") noteSheet(selTarget());
  }

  /* ================= My Bible ================= */
  let mbFilter = "all", mbQuery = "", mbColor = "";   // 10.0: mbColor = highlight colour filter (bibley-legend.js)
  function myBibleItems() {
    const out = [];
    const hls = C.getHighlights(), ns = notes(), bms = vbms();
    const keys = new Set([...Object.keys(hls), ...Object.keys(ns), ...Object.keys(bms)]);
    keys.forEach(k => {
      const a = hls[k], n = ns[k], m = bms[k], any = a || n || m;
      const b = any.bookIdx, c = any.chapter, v = any.verseNum;
      if (!BOOKS[b]) return;
      const rng = [m, n, a].find(x => x && Array.isArray(x.verses) && x.verses.length > 1);
      out.push({ type: "verse", key: k, b, c, v, verses: rng ? rng.verses : null, ref: rng && rng.ref ? rng.ref : refOf(b, c, v), text: (a && a.text) || (n && n.verseText) || (m && m.text) || "", color: a && a.color, note: n && n.text, bm: !!m,
        t: Math.max((a && a.added) || 0, (n && n.updated) || 0, (m && m.added) || 0), order: b * 1e6 + c * 1e3 + v });
    });
    (C.getBookmarks() || []).forEach(x => { if (BOOKS[x.bookIdx]) out.push({ type: "chapter", b: x.bookIdx, c: x.chapter, ref: refOf(x.bookIdx, x.chapter), text: "Bookmarked chapter", bm: true, t: x.added || 0, order: x.bookIdx * 1e6 + x.chapter * 1e3 }); });
    return out;
  }
  function myBible(o) {
    if (o && o.filter) { mbFilter = o.filter; mbColor = o.color || ""; mbQuery = ""; }
    openSheet("mybible", "My Bible", body => {
      const all = myBibleItems();
      const cnt = { all: all.length, hl: all.filter(i => i.color).length, notes: all.filter(i => i.note).length, bm: all.filter(i => i.bm).length };
      const top = h(`<div><input class="fx-input" type="search" placeholder="Search highlights, notes, bookmarks… or type a reference" aria-label="Search My Bible" value="${esc(mbQuery)}">
        <div class="fx-tabs">${[["all", "All"], ["hl", "Highlights"], ["notes", "Notes"], ["bm", "Bookmarks"]].map(([k, l]) => `<button class="fx-tab ${mbFilter === k ? "on" : ""}" data-f="${k}">${l} ${cnt[k]}</button>`).join("")}</div>
        <div class="fx-mb-legend"></div>
        <div class="fx-list"></div>
        <div class="fx-card" style="margin-top:14px"><div class="fx-eyebrow">Backup</div><p class="fx-muted" style="margin:6px 0 10px">Save or restore a backup file.</p>
          <div class="fx-row"><button class="fx-btn small" data-a="export">${IC.download}Export backup</button><button class="fx-btn small" data-a="import">${IC.upload}Import backup</button><input type="file" accept="application/json,.json" hidden></div></div></div>`);
      body.append(top);
      const input = top.querySelector("input[type=search]"), list = top.querySelector(".fx-list");
      const draw = () => {
        const q = mbQuery.trim().toLowerCase();
        let items = all.filter(i => mbFilter === "all" || (mbFilter === "hl" && i.color && (!mbColor || i.color === mbColor)) || (mbFilter === "notes" && i.note) || (mbFilter === "bm" && i.bm));
        // 10.0 highlight legend: the colour names, tap one to show only that colour
        const lg = top.querySelector(".fx-mb-legend"), LG = window.BibleyLegend;
        if (lg) { lg.innerHTML = LG && mbFilter === "hl" ? LG.legendHtml(mbColor) : "";
          lg.querySelectorAll("[data-lc]").forEach(b => b.onclick = () => { if (b.dataset.lc === "edit") { LG.open(); return; } mbColor = mbColor === b.dataset.lc ? "" : b.dataset.lc; draw(); }); }
        if (q) items = items.filter(i => (i.ref + " " + i.text + " " + (i.note || "")).toLowerCase().includes(q));
        items.sort((a, b) => b.t - a.t);
        let html = "";
        // a typed reference ("john 3:16", "ps 23") becomes a jump
        const jr = parseJump(mbQuery);
        if (jr) html += `<div class="fx-item" data-jb="${jr.b}" data-jc="${jr.c}" data-jv="${jr.v || ""}"><div class="k chap"></div><div class="b"><div class="r">↪ Go to ${esc(refOf(jr.b, jr.c, jr.v))}</div></div></div>`;
        if (!items.length) html += all.length ? `<div class="fx-empty">Nothing matches "${esc(mbQuery)}".</div>` : `<div class="fx-empty">Nothing saved yet.<br>Tap any verse while you read to highlight it, add a note, or bookmark it.</div>`;
        html += items.map((i, n) => `<div class="fx-item" data-i="${n}"><div class="k ${i.type === "chapter" ? "chap" : i.color || (i.note ? "note" : "")}"></div><div class="b">
            <div class="r">${esc(i.ref)}${i.color && window.BibleyLegend ? ` <span class="bt-pill" style="padding:1px 7px;font-size:11px">${esc(window.BibleyLegend.label(i.color))}</span>` : ""}${i.bm ? ` <span class="ui-mini">${IC.bookmark}</span>` : ""}${i.note ? " <span>✎</span>" : ""}</div>
            ${i.text ? `<div class="s">${esc(i.text)}</div>` : ""}${i.note ? `<div class="n">${esc(i.note)}</div>` : ""}</div>
            <button class="x" data-del="${n}" aria-label="Remove">×</button></div>`).join("");
        list.innerHTML = html;
        list.querySelectorAll("[data-jb]").forEach(el => el.onclick = () => jumpTo(+el.dataset.jb, +el.dataset.jc, +el.dataset.jv || null));
        list.querySelectorAll("[data-i]").forEach(el => el.onclick = e => {
          const it = items[+el.dataset.i];
          if (e.target.closest("[data-del]")) { removeItem(it).then(() => myBible()); return; }
          jumpTo(it.b, it.c, it.v || null, it.verses);
        });
      };
      input.oninput = () => { mbQuery = input.value; draw(); };
      top.querySelectorAll(".fx-tab").forEach(b => b.onclick = () => { mbFilter = b.dataset.f; mbColor = ""; top.querySelectorAll(".fx-tab").forEach(x => x.classList.toggle("on", x === b)); draw(); });
      top.querySelector('[data-a="export"]').onclick = exportBackup;
      const file = top.querySelector("input[type=file]");
      top.querySelector('[data-a="import"]').onclick = () => file.click();
      file.onchange = () => { const f = file.files && file.files[0]; if (f) f.text().then(t => { importBackup(t); myBible(); }); };
      draw();
    });
  }
  async function removeItem(it) {
    if (it.type === "chapter") {
      const arr = (C.getBookmarks() || []).filter(x => !(x.bookIdx === it.b && x.chapter === it.c)); save(K.BM, arr);
    } else {
      const label = [it.color && "highlight", it.note && "note", it.bm && "bookmark"].filter(Boolean).join(" + ");
      if (!(await bConfirm(`Remove the ${label} on ${it.ref}?`, { title: "Remove " + label + "?", okLabel: "Remove", danger: true }))) return;
      C.removeHighlight(it.key); const n = notes(); delete n[it.key]; save(K.NOTES, n); const m = vbms(); delete m[it.key]; save(K.VBM, m);
    }
    C.rerender(); C.refreshLists(); toast("Removed");
  }
  function parseJump(q) {
    const m = String(q || "").trim().match(/^((?:[123]\s*)?[a-z][a-z .]*?)\s*(\d+)(?:\s*[:.]\s*(\d+))?$/i); if (!m) return null;
    let n = m[1].toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim().replace(/^([123])([a-z])/, "$1 $2");
    if (n.length < 2) return null;
    let b = BOOKS.findIndex(x => x[0].toLowerCase() === n || x[1].toLowerCase() === n);
    if (b < 0) b = BOOKS.findIndex(x => x[0].toLowerCase().startsWith(n) || x[1].toLowerCase().startsWith(n));
    if (b < 0) return null;
    const c = +m[2]; if (c < 1 || c > BOOKS[b][2]) return null;
    return { b, c, v: m[3] ? +m[3] : null };
  }
  // 5.7: the Study Notebook keys ride along; older backups without them import exactly as before.
  const SNB_KEYS = ["bibley_nb_v1_notebooks", "bibley_nb_v1_notes", "bibley_nb_v1_meta"];
  // 7.4: the recap day log (time in Bibley, chapters opened) rides along too.
  const K_DAYLOG = "bibley_daylog_v1";
  const BACKUP_KEYS = [K.HL, K.BM, K.NOTES, K.VBM, K.PLAN, K.READ, K.ACT, K.PREFS, K.NB].concat(SNB_KEYS).concat([K_DAYLOG, "bibley_memverses_v1", "bibley_memverses_prefs_v1", K.MY, K.STASH, K.MULTI]);
  function exportBackup() {
    try { multi(); } catch {}   // 10.3: a 10.2.1 plan is moved over before the backup is made
    const data = {}; BACKUP_KEYS.forEach(k => { const v = load(k, null); if (v != null) data[k] = v; });
    const blob = new Blob([JSON.stringify({ app: "Bibley", kind: "backup", v: 1, exported: new Date().toISOString(), data }, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "bibley-backup-" + dayStr() + ".json";
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast("Backup saved to Downloads");
  }
  // 10.3: a backup's plans join the ones on this device (the newer copy of each plan wins). A backup from before 10.3 adds its plan
  // (more days done than here wins, as before) and its paused plans.
  function importPlans(d) {
    const m = multi(), now = Date.now(); let ch = false;
    const bm = d[K.MULTI];
    if (isObjX(bm) && isObjX(bm.plans)) {
      Object.keys(bm.plans).forEach(id => { const x = bm.plans[id]; if (!isObjX(x) || !x.id || x.id !== id) return; const cur = m.plans[id];
        if (!cur || (+x.updated || 0) > (+cur.updated || 0)) { m.plans[id] = Object.assign({}, x, { done: doneObj(x.done) }); ch = true; } });
    } else {
      const L = d[K.PLAN];
      if (isObjX(L) && L.id && planDef(L.id)) {
        const cur = m.plans[L.id], ls = L.started || dayStr();
        if (cur && cur.st !== "off" && (cur.started || "") === ls) { cur.done = unionDone(L.done, cur.done); cur.updated = now; ch = true; }
        else if (!cur || cur.st === "off" || Object.keys(doneObj(L.done)).length > Object.keys(doneObj(cur.done)).length) {
          const nr = { id: L.id, st: cur && cur.st === "paused" ? "paused" : "on", started: ls, done: doneObj(L.done), order: cur && cur.st !== "off" ? cur.order : nextOrder(m), updated: now };
          if (cur) { keepPast(cur); if (cur.past && cur.past.length) nr.past = cur.past; } if (nr.st === "paused") nr.pausedAt = cur.pausedAt || dayStr();
          m.plans[L.id] = nr; ch = true;
        }
      }
      const S = d[K.STASH];
      if (isObjX(S)) Object.keys(S).forEach(id => { const x = S[id]; if (!m.plans[id] && isObjX(x) && planDef(id)) { m.plans[id] = { id, st: "paused", started: x.started || dayStr(), done: doneObj(x.done), pausedAt: x.at || dayStr(), order: nextOrder(m), updated: now }; ch = true; } });
    }
    if (ch) { writeMulti(m); planChanged(); }
  }
  function importBackup(text) {
    let j; try { j = JSON.parse(text); } catch { toast("That file isn't a Bibley backup"); return false; }
    const d = j && j.data; if (!d || j.app !== "Bibley") { toast("That file isn't a Bibley backup"); return false; }
    const merge = (k, kind) => { if (d[k] == null) return; let cur = load(k, kind === "obj" ? {} : []); if (kind === "set" && !Array.isArray(cur)) cur = []; if (kind === "obj" && (typeof cur !== "object" || Array.isArray(cur) || !cur)) cur = {};
      if (kind === "obj") save(k, Object.assign({}, d[k], cur));
      else if (kind === "set") save(k, [...new Set([...cur, ...d[k]])].sort());
    };
    merge(K.HL, "obj"); merge(K.NOTES, "obj"); merge(K.VBM, "obj"); merge(K.READ, "obj"); merge(K.ACT, "set");
    if (Array.isArray(d[K.BM])) { const cur = load(K.BM, []); d[K.BM].forEach(x => { if (!cur.some(y => y.bookIdx === x.bookIdx && y.chapter === x.chapter)) cur.push(x); }); save(K.BM, cur); }
    if (Array.isArray(d[K.MY])) { const cur = myPlans(); d[K.MY].forEach(x => { if (x && x.id && !cur.some(y => y.id === x.id)) cur.push(x); }); save(K.MY, cur); }   // 9.6
    importPlans(d);   // 10.3 (the plans you follow, paused plans; backups from before 10.3 too)
    if (d[K.PREFS] && !localStorage.getItem(K.PREFS)) { save(K.PREFS, d[K.PREFS]); applyPrefs(); }
    if (d[K.NB] && window.BibleyNotes && window.BibleyNotes.importData) window.BibleyNotes.importData(d[K.NB]);
    if (d[K_DAYLOG]) { if (window.BibleyRecap) window.BibleyRecap.importLog(d[K_DAYLOG]); else if (!localStorage.getItem(K_DAYLOG)) save(K_DAYLOG, d[K_DAYLOG]); }
    if (d.bibley_memverses_v1 && window.BibleyMemVerse) window.BibleyMemVerse.importData(d.bibley_memverses_v1, d.bibley_memverses_prefs_v1);   // 8.9
    if ((d[SNB_KEYS[0]] || d[SNB_KEYS[1]]) && window.BibleyStudyNB) window.BibleyStudyNB.importData({ notebooks: d[SNB_KEYS[0]], notes: d[SNB_KEYS[1]], meta: d[SNB_KEYS[2]] });
    C.rerender(); C.refreshLists(); updateDock(); toast("Backup imported ✓");
    return true;
  }

  /* ================= plans sheet ================= */
  function streakCard() {
    const s = streak();
    return `<div class="fx-streak"><span class="fire ${s.n ? "" : "off"}">${IC.flame}</span><div><div class="n">${s.n} day${s.n === 1 ? "" : "s"}</div><div class="fx-muted">${s.n ? (s.today ? "You read today. Keep it going!" : "Read today to keep your streak") : "Read a chapter to start a streak"}</div></div></div>`;
  }
  function planIcon(pl) { return IC[pl.icon] || pl.svg || (pl.custom ? PEN_IC : pl.ico || ""); }
  // One plan's reading for today. opts.compact: the slimmer row used when you follow more than three plans.
  function todayPlanHtml(st, opts) {
    opts = opts || {};
    const rm = readMap(), def = st.def || planDef(st.p.id), id = esc(st.p.id);
    if (st.complete) return `<div class="fx-eyebrow">${esc(def.name)}</div><p style="margin:8px 0">Plan complete. You read all ${st.total} days.</p><div class="fx-bar"><i style="width:100%"></i></div>`;
    // 9.6: custom plans can carry a label (verse ranges) and a title per day, rest days and a later start date
    const label = def.labels && def.labels[st.idx], title = def.titles && def.titles[st.idx];
    let note = "";
    if (st.p.started && st.p.started > dayStr()) note = `Starts ${new Date(st.p.started + "T12:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}. You can read ahead.`;
    else if (planRestTest(st.p)(dayStr())) note = "Rest day today. Nothing scheduled; read ahead if you like.";
    const doneNote = st.doneToday.length ? `<div class="fx-mp-donetoday">${IC.check}${st.doneToday.length === 1 ? "Day " + (st.doneToday[0] + 1) : "Days " + st.doneToday.map(i => i + 1).join(", ")} done today</div>` : "";
    const chips = `<div class="fx-chips">${st.today.map(([b, c]) => `<button class="fx-chip ${rm[chKey(b, c)] ? "done" : ""}" data-b="${b}" data-c="${c}">${esc(refOf(b, c))}</button>`).join("")}</div>`;
    const btn = opts.compact ? `<div class="fx-mp-rowa"><button class="fx-btn primary small" data-a="markday" data-id="${id}">${IC.check}Mark today's reading done</button></div>`
      : `<button class="fx-btn primary block" data-a="markday" data-id="${id}" style="margin-top:12px">${IC.check}Mark today's reading done</button>`;
    if (opts.compact) return `<div class="fx-mp-rowh"><span class="fx-mp-ic">${planIcon(def)}</span><div class="fx-mp-rowt"><b>${esc(def.name)}</b><span class="fx-muted">Day ${st.idx + 1} of ${st.total} · ${st.pct}%</span></div></div>
      <div class="fx-mp-label">${esc(label || summarize(st.today))}</div>${note ? `<div class="fx-muted pm-restnote">${esc(note)}</div>` : ""}${doneNote}
      ${chips}<div class="fx-bar fx-mp-bar" aria-label="${esc(def.name)} progress"><i style="width:${st.pct}%"></i></div>${btn}`;
    return `<div class="fx-eyebrow">${esc(def.name)} · Day ${st.idx + 1} of ${st.total}</div>
      ${title ? `<div class="fx-muted" style="margin-top:4px">${esc(title)}</div>` : ""}
      <div style="font-family:Fraunces,Georgia,serif;font-size:17px;margin-top:6px;color:var(--gold-soft)">${esc(label || summarize(st.today))}</div>
      ${note ? `<div class="fx-muted pm-restnote" style="margin-top:4px">${esc(note)}</div>` : ""}${doneNote}
      ${chips}
      <div class="fx-bar" aria-label="Plan progress"><i style="width:${st.pct}%"></i></div><div class="fx-muted">${st.doneCount} of ${st.total} days · ${st.pct}%</div>
      ${btn}`;
  }
  function rerenderPlanViews() { if (sheetView === "plans") plansSheet(true); else if (sheetView === "today") todaySheet(true); }
  function wirePlanCard(el) {
    el.querySelectorAll(".fx-chip[data-b]").forEach(b => b.onclick = () => jumpTo(+b.dataset.b, +b.dataset.c));
    el.querySelectorAll('[data-a="markday"]').forEach(md => md.onclick = () => { completeDay(md.dataset.id || null); rerenderPlanViews(); });
  }
  // The plans you follow on Today: one card each (inside the streak card), or one stacked card with a row each when there are more than three.
  function todayPlansHtml(sts) {
    if (sts.length === 1) return `<div style="height:12px"></div>${todayPlanHtml(sts[0])}`;
    if (sts.length <= 3) return `<div class="fx-mp-list">${sts.map(st => `<div class="fx-mp-card" data-plan="${esc(st.p.id)}">${todayPlanHtml(st)}</div>`).join("")}</div>`;
    const left = sts.filter(st => !st.complete && !st.doneToday.length).length;
    return `<div class="fx-mp-stack"><div class="fx-mp-stackh"><span class="fx-eyebrow">Your ${sts.length} plans</span><span class="fx-muted">${left ? left + " still to read today" : "All read today ✓"}</span></div>
      ${sts.map(st => `<div class="fx-mp-row" data-plan="${esc(st.p.id)}">${todayPlanHtml(st, { compact: true })}</div>`).join("")}</div>`;
  }
  function plansSheet(keepScroll) {
    const y = keepScroll && sheetBody ? sheetBody.scrollTop : 0;
    openSheet("plans", "Reading plans", body => {
      const sc = h(`<div class="fx-card">${streakCard()}<div class="rc-slot"></div><div class="pg-slot"></div><div class="mv-slot mv-plans"></div></div>`); body.append(sc);
      if (PG()) PG().renderCard(sc.querySelector(".pg-slot")); else sc.querySelector(".pg-slot").remove();
      if (window.BibleyMemVerse) window.BibleyMemVerse.renderToday(sc.querySelector(".mv-plans"), { plans: true }); else sc.querySelector(".mv-plans").remove();   // 8.9 Memory verses due
      if (window.BibleyRecap) window.BibleyRecap.renderToday(sc.querySelector(".rc-slot")); else sc.querySelector(".rc-slot").remove();
      const m = multi(), sts = onRecs(m).map(stateOf).filter(Boolean), paused = pausedRecs(m);
      // 10.3: every plan you follow, each with today's reading, Pause and Stop
      if (sts.length) {
        body.append(h(`<div class="fx-eyebrow fx-mp-sec" style="margin:6px 0 10px">${sts.length === 1 ? "Your plan" : "Your plans · " + sts.length}</div>`));
        sts.forEach((st, i) => {
          const c = h(`<div class="fx-card gold fx-mp-active" data-plan="${esc(st.p.id)}">${todayPlanHtml(st)}
            <div class="fx-mp-acts">${i ? `<button class="fx-btn small" data-a="up" aria-label="Show ${esc(st.def.name)} first">Show first</button>` : sts.length > 1 ? `<span class="fx-mp-main" title="Shown first on Today and on the home-screen widget">Main plan</span>` : ""}<span style="flex:1"></span><button class="fx-btn small" data-a="pause">Pause</button><button class="fx-btn small" data-a="stop">Stop</button></div></div>`);
          body.append(c); wirePlanCard(c);
          c.querySelector('[data-a="pause"]').onclick = () => { pausePlan(st.p.id); plansSheet(true); };
          c.querySelector('[data-a="stop"]').onclick = () => confirmStop(st.p.id);
          const up = c.querySelector('[data-a="up"]'); if (up) up.onclick = () => { movePlanUp(st.p.id); plansSheet(true); };
        });
      }
      if (paused.length) {
        body.append(h(`<div class="fx-eyebrow fx-mp-sec" style="margin:6px 0 10px">Paused</div>`));
        paused.forEach(r => {
          const def = planDef(r.id), st = stateOf(r); if (!st) return;
          const row = h(`<div class="fx-card fx-mp-paused" data-plan="${esc(r.id)}"><div class="fx-plan pm-many"><div class="ico">${planIcon(def)}</div><div class="info"><b>${esc(def.name)}</b><div class="fx-muted">${st.complete ? "Finished" : "Paused at day " + (st.idx + 1) + " of " + st.total} · ${st.pct}%</div><div class="fx-bar fx-mp-bar"><i style="width:${st.pct}%"></i></div></div>
            <div class="pm-acts"><button class="fx-btn small primary" data-a="resume">Resume</button><button class="fx-btn small" data-a="stop">Stop</button></div></div></div>`);
          row.querySelector('[data-a="resume"]').onclick = () => { if (startPlan(r.id, { resume: true })) plansSheet(true); };
          row.querySelector('[data-a="stop"]').onclick = () => confirmStop(r.id);
          body.append(row);
        });
      }
      body.append(h(`<div class="fx-eyebrow fx-mp-sec" style="margin:6px 0 10px">${sts.length ? "Add another plan" : "Pick a plan"}</div>`));
      if (sts.length) body.append(h(`<p class="fx-muted fx-mp-hint">Plans you add run alongside the ones you follow, each with its own Today card and progress.</p>`));
      // 9.6 Make your own plan (bibley-planmaker.js): the buttons sit at the top of the list, your plans first
      const PM = window.BibleyPlanMaker;
      if (PM) { const mk = h(`<div class="fx-row pm-entry"><button class="fx-btn primary" data-a="pmnew" style="flex:1">+ Make your own plan</button><button class="fx-btn" data-a="pmhelp" style="flex:1">Help me build a plan</button></div>`); body.append(mk);
        mk.querySelector('[data-a="pmnew"]').onclick = () => PM.open(); mk.querySelector('[data-a="pmhelp"]').onclick = () => PM.quiz(); }
      const planRow = (id, pl, custom) => {
        const r = m.plans[id], on = r && r.st === "on", res = r && r.st === "paused";
        const n = custom ? pl.src.days.length : 0;
        const blurb = (custom ? (pl.blurb || n + " days") : pl.blurb) + (on ? " · following" : res ? " · paused" : "");
        const row = h(`<div class="fx-card${custom ? " pm-mine" : ""}" data-plan="${esc(id)}"><div class="fx-plan"><div class="ico">${planIcon(pl)}</div><div class="info"><b>${esc(pl.name)}</b><div class="fx-muted">${esc(blurb)}</div></div>
          <div class="pm-acts">${custom && PM ? `<button class="fx-btn small" data-a="edit" aria-label="Edit ${esc(pl.name)}">Edit</button>` : ""}${res ? `<button class="fx-btn small primary" data-a="resume">Resume</button>` : ""}<button class="fx-btn small ${on || res ? "" : "primary"}" data-a="start">${on || res ? "Restart" : "Start"}</button></div></div></div>`);
        if (row.querySelectorAll(".pm-acts .fx-btn").length > 1) row.querySelector(".fx-plan").classList.add("pm-many");
        row.querySelector('[data-a="start"]').onclick = async () => {
          if ((on || res) && !(await bConfirm(`Restart "${pl.name}" from Day 1? Your other plans and your streak stay as they are.`, { title: "Restart plan?", okLabel: "Restart" }))) return;
          if (!startPlan(id)) return;
          if (pl.advent) await adventCatchUp(); plansSheet(true);
        };
        const rb = row.querySelector('[data-a="resume"]'); if (rb) rb.onclick = () => { if (startPlan(id, { resume: true })) plansSheet(true); };
        const eb = row.querySelector('[data-a="edit"]'); if (eb) eb.onclick = () => PM.manage(id);
        body.append(row);
      };
      const mine = myPlans(); if (mine.length) { body.append(h(`<div class="fx-eyebrow" style="margin:6px 0 10px">My plans</div>`)); mine.forEach(x => planRow(x.id, planDef(x.id), true)); body.append(h(`<div class="fx-eyebrow" style="margin:6px 0 10px">Bibley plans</div>`)); }
      Object.entries(PLANS).forEach(([id, pl]) => planRow(id, pl, false));
    });
    if (y && sheetBody) sheetBody.scrollTop = y;
  }
  async function confirmStop(id) {
    const def = planDef(id); if (!def) return;
    if (!(await bConfirm(`Stop following "${def.name}"? It leaves Today and its progress is cleared. Chapters you read, your streak and your other plans stay.`, { title: "Stop this plan?", okLabel: "Stop plan", danger: true }))) return;
    stopPlan(id); rerenderPlanViews();
  }

  /* ================= verse of the day ================= */
  const VOTD = ["Jeremiah 29:11", "Philippians 4:13", "Isaiah 41:10", "Joshua 1:9", "Romans 8:28", "Proverbs 3:5", "Proverbs 3:6", "Psalm 23:1", "Matthew 11:28", "John 3:16",
    "2 Corinthians 5:17", "Psalm 46:1", "Romans 15:13", "Isaiah 40:31", "Psalm 118:24", "Lamentations 3:22", "Lamentations 3:23", "Philippians 4:6", "Philippians 4:7", "1 Peter 5:7",
    "Psalm 27:1", "Hebrews 11:1", "Romans 8:38", "Romans 8:39", "Galatians 6:9", "Psalm 119:105", "Matthew 6:33", "John 14:27", "John 16:33", "Deuteronomy 31:6",
    "Psalm 34:18", "Isaiah 26:3", "2 Timothy 1:7", "Romans 12:2", "Ephesians 2:8", "Ephesians 2:10", "Colossians 3:23", "1 Corinthians 16:14", "Micah 6:8", "Zephaniah 3:17",
    "Psalm 37:4", "Psalm 16:8", "Psalm 121:2", "Psalm 139:14", "Proverbs 16:3", "James 1:5", "1 John 4:19", "1 John 1:9", "John 15:5", "John 8:12",
    "Matthew 5:16", "Psalm 55:22", "Nahum 1:7", "Isaiah 43:2", "Psalm 91:1", "Romans 5:8", "Hebrews 13:8", "Psalm 145:18", "2 Corinthians 12:9", "Psalm 62:1",
    "Numbers 6:24", "Psalm 32:8", "Isaiah 12:2", "Mark 10:27", "Luke 1:37", "Psalm 103:2", "Psalm 4:8", "1 Thessalonians 5:16", "1 Thessalonians 5:17", "1 Thessalonians 5:18",
    "Proverbs 18:10", "Psalm 28:7", "Matthew 28:20", "Romans 10:9", "Psalm 51:10", "Colossians 3:15", "Psalm 19:14", "James 1:17", "Hebrews 4:16", "Psalm 147:3"];
  function votdRef(date = dayStr()) {
    const [y, m, d] = date.split("-").map(Number); const n = Math.floor(Date.UTC(y, m - 1, d) / 864e5);
    return VOTD[((n * 7) % VOTD.length + VOTD.length) % VOTD.length];
  }
  async function getVotd(version) {
    const date = dayStr(), ref = votdRef(date), store = load(K.VOTD, {}), key = date + "|" + version;
    if (store[key]) return store[key];
    let out = null;
    for (const ver of [version, "web", "kjv"]) {
      try { const text = String(await C.fetchVerseText(ref, ver) || "").replace(/\s+/g, " ").trim(); if (text) { out = { ref, text, version: ver, date }; break; } } catch {}
    }
    if (!out) throw new Error(navigator.onLine ? "fetch-failed" : "offline");
    const keep = {}; Object.keys(store).filter(k => k.startsWith(date)).forEach(k => keep[k] = store[k]); keep[key] = out; save(K.VOTD, keep);
    return out;
  }
  function votdCard(el) {
    const ver = C.panes.a.version; const ref = votdRef();
    el.innerHTML = `<div class="fx-eyebrow fx-eb-ic">${IC.sun}Verse of the day</div><div class="fx-votd-text"><div class="fx-skel"></div><div class="fx-skel" style="width:70%"></div></div><div class="fx-votd-ref">${esc(ref)}</div>`;
    getVotd(ver).then(v => {
      el.innerHTML = `<div class="fx-eyebrow fx-eb-ic">${IC.sun}Verse of the day</div><div class="fx-votd-text">“${esc(v.text)}”</div>
        <div class="fx-row" style="justify-content:space-between"><div class="fx-votd-ref">${esc(v.ref)} <span class="fx-muted">· ${esc(vname(v.version))}</span></div></div>
        <div class="fx-row" style="margin-top:12px"><button class="fx-btn small st-ib" data-a="share">${SVG_IMG}Make image</button><button class="fx-btn small st-ib" data-a="mem">${SVG_MEM}Memorize</button><button class="fx-btn small" data-a="copy">${IC.copy}Copy</button><button class="fx-btn small" data-a="open">${IC.book}Read chapter</button></div>`;
      el.querySelector('[data-a="share"]').onclick = () => openImageMaker({ text: v.text, ref: v.ref, version: v.version, votd: true });
      el.querySelector('[data-a="mem"]').onclick = () => openMemorize({ text: v.text, ref: v.ref, version: v.version });
      el.querySelector('[data-a="copy"]').onclick = async () => toast(await copyText(`"${v.text}" — ${v.ref} (${vname(v.version)})`) ? "Copied ✓" : "Couldn't copy");
      el.querySelector('[data-a="open"]').onclick = () => { const m = v.ref.match(/^(.+?)\s+(\d+):(\d+)/); const b = BOOKS.findIndex(x => x[0] === m[1] || x[1] === m[1]); if (b >= 0) jumpTo(b, +m[2], +m[3]); };
    }).catch(err => {
      el.innerHTML = `<div class="fx-eyebrow fx-eb-ic">${IC.sun}Verse of the day</div><div class="fx-votd-ref" style="margin-top:8px">${esc(ref)}</div><p class="fx-muted">${err.message === "offline" ? "You're offline. Today's verse loads when you're back online." : "Couldn't load today's verse right now."}</p><button class="fx-btn small" data-a="retry">Try again</button>`;
      el.querySelector('[data-a="retry"]').onclick = () => votdCard(el);
    });
  }

  /* ================= today (open screen) ================= */
  function lastPos() { const p = load(K.POS, null); const a = C.panes.a; return p && BOOKS[p.bookIdx] ? p : { bookIdx: a.bookIdx, chapter: a.chapter }; }
  function todaySheet(keepScroll) {
    const hr = new Date().getHours(); const greet = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    const y = keepScroll && sheetBody ? sheetBody.scrollTop : 0;
    openSheet("today", greet, body => {
      const v = h(`<div class="fx-card gold fx-votd"></div>`); body.append(v); votdCard(v);
      // v5.5: Daily Dose of Wisdom (bibley-wisdom.js fills this slot; if it is still loading it fills it when it arrives).
      const wz = h(`<div class="fx-wis-slot"></div>`); body.append(wz); if (window.BibleyWisdom) window.BibleyWisdom.render(wz);
      const pos = lastPos();
      const cont = h(`<button class="fx-btn primary block fx-continue" data-a="continue"><span class="fx-cont-ic">${IC.book}</span><span class="t">Continue reading<small style="color:inherit;opacity:.8">${esc(refOf(pos.bookIdx, pos.chapter))} · ${esc(vname(C.panes.a.version))}</small></span><span>→</span></button>`);
      body.append(cont);
      cont.onclick = () => { const a = C.panes.a; closeSheet(); if (a.bookIdx !== pos.bookIdx || a.chapter !== pos.chapter) C.goTo(pos.bookIdx, pos.chapter); };
      body.append(h(`<div style="height:12px"></div>`));
      // v5.8: Time with God quick toggle (bibley-device.js).
      const tw = h(`<div class="dv-today-slot"></div>`); body.append(tw); if (window.BibleyDevice) window.BibleyDevice.renderToday(tw);
      const sts = planStates();   // 10.3: every plan you follow gets its own card
      const pc = h(`<div class="fx-card fx-today-plan">${streakCard()}${sts.length ? todayPlansHtml(sts) : `<p class="fx-muted" style="margin:10px 0">Pick a reading plan to build a daily habit.</p><button class="fx-btn block" data-a="plans">${IC.flame}Start a reading plan</button>`}<div class="rc-slot"></div><div class="pg-slot"></div></div>`);
      body.append(pc); wirePlanCard(pc);
      // v7.4: this week at a glance + the way into the recap (bibley-recap.js)
      if (window.BibleyRecap) window.BibleyRecap.renderToday(pc.querySelector(".rc-slot")); else pc.querySelector(".rc-slot").remove();
      if (PG()) PG().renderCard(pc.querySelector(".pg-slot")); else pc.querySelector(".pg-slot").remove();   // 8.5 Reading progress
      // 8.6: the Recap card (Today so far / Yesterday, last month, your year; bibley-recap-story.js fills it)
      const rcs = h(`<div class="rcs-today" hidden></div>`); body.append(rcs); if (window.BibleyRecapStory) window.BibleyRecapStory.renderToday(rcs);
      const pb = pc.querySelector('[data-a="plans"]'); if (pb) pb.onclick = () => plansSheet();
      const links = h(`<div class="fx-row fx-today-links"><button class="fx-btn small" data-a="mb" style="flex:1">${IC.bookmark}My Bible</button><button class="fx-btn small" data-a="pl" style="flex:1">${IC.flame}Plans</button><button class="fx-btn small" data-a="aa" style="flex:1">${IC.type}Settings</button></div>`);
      body.append(links);
      // 8.9: the Memory verses card ("N due today"; bibley-memverse.js). Switch off: the v4 "My memory verses" button as before.
      const MV = window.BibleyMemVerse;
      if (MV && MV.enabled()) { const mv = h(`<div class="mv-slot mv-today" data-a="memlist"></div>`); body.append(mv); MV.renderToday(mv); }
      else {
        const memBtn = h(`<button class="fx-btn small block st-ib" data-a="memlist" style="margin-top:8px">${SVG_MEM}My memory verses</button>`); body.append(memBtn);
        memBtn.onclick = () => { const s = studio(); if (s) s.memoryList(); else toast("Memorize is still loading"); };
      }
      if (window.BibleyTen) window.BibleyTen.renderToday(body);   // 10.0 Today cards: church season, fasting, journal, progress
      links.querySelector('[data-a="mb"]').onclick = myBible; links.querySelector('[data-a="pl"]').onclick = () => plansSheet(); links.querySelector('[data-a="aa"]').onclick = settingsSheet;
    });
    if (y && sheetBody) sheetBody.scrollTop = y;
    try { localStorage.setItem(K.SEEN, dayStr()); } catch {}
  }

  /* ================= settings ================= */
  // v5.9: Settings opens the full Settings screen (bibley-settings.js); the classic sheet stays as the fallback.
  function settingsSheet() { if (window.BibleySettings) return window.BibleySettings.open(); return readingSheet(); }
  function readingSheet() {
    openSheet("settings", "Reading settings", body => {
      const p = prefs();
      const seg = (k, opts) => `<div class="fx-seg" data-k="${k}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(p[k]) === String(v) ? "on" : ""}">${l}</button>`).join("")}</div>`;
      const el = h(`<div>
        <div class="fx-set"><label class="h"><span>Text size</span><span class="sz">${p.size}px</span></label><input class="fx-range" type="range" min="14" max="30" step="1" value="${p.size}" aria-label="Text size"></div>
        <div class="fx-set"><label class="h">Font</label>${seg("font", [["serif", "Serif"], ["sans", "Sans"]])}</div>
        <div class="fx-set"><label class="h">Line spacing</label>${seg("lh", [[1.5, "Tight"], [1.78, "Normal"], [2.1, "Roomy"]])}</div>
        <div class="fx-set"><label class="h">Theme</label>${seg("theme", [["dark", '<span class="fx-theme-dot" style="background:#141b2e"></span>Dark'], ["sepia", '<span class="fx-theme-dot" style="background:#f4ecd8"></span>Sepia'], ["light", '<span class="fx-theme-dot" style="background:#fff"></span>Light']])}</div>
        <div class="fx-set"><label class="h">Preview</label><div class="fx-preview"><sup style="color:var(--gold);font-size:.6em">1</sup> In the beginning was the Word, and the Word was with God, and the Word was God.</div></div>
        <div class="dv-settings-slot"></div>
        <button class="fx-btn block" data-a="wn" style="margin-bottom:8px">What's new in Bibley</button>
        <button class="fx-btn block" data-a="reset">Reset to default</button></div>`);
      body.append(el);
      const r = el.querySelector(".fx-range");
      r.oninput = () => { setPref("size", +r.value); el.querySelector(".sz").textContent = r.value + "px"; };
      el.querySelectorAll(".fx-seg").forEach(s => s.querySelectorAll("button").forEach(b => b.onclick = () => {
        const k = s.dataset.k; s.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
        setPref(k, k === "lh" ? +b.dataset.v : b.dataset.v);
      }));
      el.querySelector('[data-a="reset"]').onclick = () => { save(K.PREFS, {}); applyPrefs(); readingSheet(); };
      // v5.8: Settings > Device (bibley-device.js fills this slot; if it is still loading it fills it when it arrives).
      if (window.BibleyDevice) window.BibleyDevice.mountSettings(el.querySelector(".dv-settings-slot"));
      el.querySelector('[data-a="wn"]').onclick = () => { const s = studio(); if (s) { closeSheet(); s.whatsNew(); } else toast("Still loading"); };
    });
  }

  /* ================= share as image ================= */
  const CARD_STYLES = {
    night: { name: "Night", bg: ["#1b2440", "#0b1020"], ink: "#efe7d4", gold: "#d8b673", glow: "#c9a86733" },
    dawn: { name: "Dawn", bg: ["#3a2a5e", "#e08a5b"], ink: "#fff7ec", gold: "#ffe2a8", glow: "#ffd9a044" },
    paper: { name: "Parchment", bg: ["#f7efdc", "#e9dcbc"], ink: "#3b2f22", gold: "#8a6420", glow: "#8a642022" }
  };
  let cardStyle = "night";
  function wrap(ctx, text, maxW) {
    const words = text.split(/\s+/), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines;
  }
  async function drawCard(canvas, d) {
    const W = 1080, H = 1350, s = CARD_STYLES[cardStyle]; canvas.width = W; canvas.height = H;
    try { await Promise.all(["600 60px Fraunces", "400 60px 'Source Serif 4'", "italic 400 60px 'Source Serif 4'"].map(f => document.fonts.load(f))); } catch {}
    const ctx = canvas.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, W * .4, H); g.addColorStop(0, s.bg[0]); g.addColorStop(1, s.bg[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const rg = ctx.createRadialGradient(W * .8, H * .15, 20, W * .8, H * .15, 700); rg.addColorStop(0, s.glow); rg.addColorStop(1, "transparent"); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = s.gold; ctx.globalAlpha = .55; ctx.lineWidth = 3; ctx.strokeRect(46, 46, W - 92, H - 92); ctx.globalAlpha = .25; ctx.lineWidth = 1.5; ctx.strokeRect(62, 62, W - 124, H - 124); ctx.globalAlpha = 1;
    ctx.fillStyle = s.gold; ctx.textAlign = "center"; ctx.font = "600 30px Fraunces, Georgia, serif";
    const eyebrow = (d.votd ? "VERSE OF THE DAY" : "✦  BIBLEY  ✦"); ctx.fillText(eyebrow.split("").join(String.fromCharCode(8202)), W / 2, 150);
    const text = "“" + d.text + "”"; const maxW = W - 220, top = 220, bottom = H - 300;
    let size = 72, lines, lh;
    for (; size >= 30; size -= 2) { ctx.font = `400 ${size}px 'Source Serif 4', Georgia, serif`; lines = wrap(ctx, text, maxW); lh = size * 1.42; if (lines.length * lh <= bottom - top) break; }
    ctx.fillStyle = s.ink; const blockH = lines.length * lh; let y = top + (bottom - top - blockH) / 2 + size;
    for (const l of lines) { ctx.fillText(l, W / 2, y); y += lh; }
    ctx.fillStyle = s.gold; ctx.fillRect(W / 2 - 40, H - 262, 80, 3);
    ctx.font = "600 50px Fraunces, Georgia, serif"; ctx.fillText(d.ref, W / 2, H - 190);
    ctx.font = "400 30px 'Source Serif 4', Georgia, serif"; ctx.globalAlpha = .8; ctx.fillStyle = s.ink; ctx.fillText(vname(d.version) + "  ·  Bibley", W / 2, H - 135); ctx.globalAlpha = 1;
  }
  function shareSheet(d) {
    openSheet("share", "Share verse", body => {
      const el = h(`<div><div class="fx-canvas-wrap"><canvas width="1080" height="1350" aria-label="Verse image preview"></canvas></div>
        <div class="fx-seg" style="margin-bottom:12px">${Object.entries(CARD_STYLES).map(([k, s]) => `<button data-s="${k}" class="${k === cardStyle ? "on" : ""}">${s.name}</button>`).join("")}</div>
        <div class="fx-row"><button class="fx-btn primary" data-a="share" style="flex:1">${IC.share}Share image</button><button class="fx-btn" data-a="save" style="flex:1">${IC.download}Save image</button></div></div>`);
      body.append(el);
      const cv = el.querySelector("canvas"); drawCard(cv, d);
      el.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { cardStyle = b.dataset.s; el.querySelectorAll("[data-s]").forEach(x => x.classList.toggle("on", x === b)); drawCard(cv, d); });
      const fname = d.ref.replace(/[^a-z0-9]+/gi, "-").replace(/-+$/, "") + ".png";
      const blob = () => new Promise(r => cv.toBlob(r, "image/png"));
      const download = async () => { const b = await blob(); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = fname; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); toast("Image saved"); };
      el.querySelector('[data-a="save"]').onclick = download;
      el.querySelector('[data-a="share"]').onclick = async () => {
        const b = await blob(); const file = new File([b], fname, { type: "image/png" });
        const payload = { files: [file], title: d.ref, text: `${d.ref} (${vname(d.version)})` };
        if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
          try { await navigator.share(payload); } catch (e) { if (e && e.name !== "AbortError") download(); }
        } else download();
      };
    });
  }

  /* ================= dock, chapter-done, decorations, swipe ================= */
  let dock;
  function buildDock() {
    const pager = document.querySelector('.pane[data-pane="a"] .pager'); if (!pager || pager.querySelector(".fx-dock")) return;
    dock = h(`<div class="fx-dock"><button type="button" data-a="today" aria-label="Today" title="Today">${IC.sun}<span>Today</span></button><button type="button" data-a="scroll" aria-label="Scroll verses" title="Scroll">${IC_EXTRA.scrollfeed}<span>Scroll</span></button><button type="button" data-a="mb" aria-label="My Bible" title="My Bible">${IC.bookmark}<span>My Bible</span></button><button type="button" data-a="plans" class="fx-streak-b" aria-label="Reading plans and streak" title="Reading plans">${IC.flame}<b>0</b><span>Plans</span></button><button type="button" data-a="notes" class="fx-notes-b" aria-label="Notes notebook" title="Notes">${IC.notes}<span>Notes</span></button><button type="button" data-a="writings" class="fx-wr-b" aria-label="Writings" title="Writings"><svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4.5l4.5 4.5L9 19.5H4.5V15z"/><path d="M12.5 7l4.5 4.5"/><path d="M13 19.5h6.5"/></svg><span>Writings</span></button><button type="button" data-a="progress" aria-label="Progress" title="Progress"><svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20.5h16"/><rect x="5.5" y="12" width="3" height="6" rx=".8"/><rect x="10.5" y="7" width="3" height="11" rx=".8"/><rect x="15.5" y="3.5" width="3" height="14.5" rx=".8"/></svg><span>Progress</span></button><button type="button" data-a="journal" aria-label="Journal" title="Journal" hidden><svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h11.5a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6z"/><path d="M6 3.5v17M9.5 8h6M9.5 11.5h6M9.5 15h3.5"/></svg><span>Journal</span></button><button type="button" data-a="calendar" aria-label="Calendar" title="Calendar" hidden><svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/></svg><span>Calendar</span></button><button type="button" data-a="aa" aria-label="Settings" title="Settings"><svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg><span>Settings</span></button></div>`);
    const label = pager.querySelector(".pager-label"); pager.insertBefore(dock, label.nextSibling); pager.classList.add("fx-has-dock");
    dock.querySelector('[data-a="today"]').onclick = todaySheet; dock.querySelector('[data-a="scroll"]').onclick = () => { if (window.BibleyScroll) window.BibleyScroll.open(); else toast("Scroll is still loading"); }; dock.querySelector('[data-a="mb"]').onclick = myBible;
    dock.querySelector('[data-a="plans"]').onclick = () => plansSheet(); dock.querySelector('[data-a="aa"]').onclick = settingsSheet;
    // 7.7: Writings (bibley-writings.js) - posts from the notebook, comments, friends who can edit
    dock.querySelector('[data-a="writings"]').onclick = () => { if (window.BibleyWritings) window.BibleyWritings.open(); else toast("Writings is still loading"); };
    // 10.0: Progress (full screen stats, bibley-stats.js); Journal and Calendar (shown when added in Settings > Home & navigation)
    const ten = (k, name) => () => { const M = window[name]; if (M) M.open(); else toast("Still loading"); };
    dock.querySelector('[data-a="progress"]').onclick = ten("progress", "BibleyStats");
    dock.querySelector('[data-a="journal"]').onclick = ten("journal", "BibleyJournal");
    dock.querySelector('[data-a="calendar"]').onclick = ten("calendar", "BibleyCalendar");
    dock.querySelector('[data-a="notes"]').onclick = () => { if (window.BibleyStudyNB) window.BibleyStudyNB.open(); else if (window.BibleyNotes) window.BibleyNotes.open(); else toast("Notes are still loading"); };
    updateDock();
  }
  function updateDock() { if (!dock) return; const s = streak(); const b = dock.querySelector(".fx-streak-b b"); b.textContent = s.n; dock.querySelector(".fx-streak-b").style.opacity = s.n ? 1 : .75; dock.querySelector(".fx-streak-b").classList.toggle("ui-zero", !s.n); }
  function decorate(k) {
    const ns = notes(), bm = vbms();
    // range bookmarks/notes (v5.1) mark every verse they cover
    const spread = all => { const o = {}; Object.keys(all).forEach(key => { const x = all[key]; o[key] = 1; if (x && Array.isArray(x.verses) && BOOKS[x.bookIdx]) x.verses.forEach(n => { o[vKey(x.bookIdx, x.chapter, n)] = 1; }); }); return o; };
    const nsAll = spread(ns), bmAll = spread(bm);
    document.querySelectorAll(`.pane[data-pane="${k}"] .verses-text span[data-key]`).forEach(s => { s.classList.toggle("fx-has-note", !!nsAll[s.dataset.key]); s.classList.toggle("fx-has-bm", !!bmAll[s.dataset.key]); });
  }
  function decorateAll() { decorate("a"); decorate("b"); }
  let cur = { a: null, b: null };
  function refreshDoneButton() {
    const info = cur.a; const box = document.querySelector('.pane[data-pane="a"] .fx-done'); if (!info || !box) return;
    const read = isRead(info.bookIdx, info.chapter);
    const inPlan = planStates().some(st => !st.complete && st.today.some(([b, c]) => b === info.bookIdx && c === info.chapter));   // 10.3: any plan you follow
    const btn = box.querySelector('[data-a="read"]');
    btn.classList.toggle("is-read", read); btn.innerHTML = read ? "✓ Chapter read" : "✓ Mark chapter read";
    let part = null; if (!read && PG()) { try { const x = PG().chapter(info.bookIdx, info.chapter); if (x && x.part) part = x; } catch {} }
    box.querySelector(".hint").textContent = inPlan ? (read ? "Counted toward today's plan reading" : "This chapter is part of today's plan") : (read ? "Tap again to un-mark" : part ? part.n + " of " + part.of + " verses marked read" : "Counts toward your reading streak");
  }
  function addDone(info) {
    const inner = document.querySelector('.pane[data-pane="a"] .reader-inner .fade-in'); if (!inner || inner.querySelector(".fx-done")) return;
    const last = info.bookIdx === BOOKS.length - 1 && info.chapter === BOOKS[info.bookIdx][2];
    const box = h(`<div class="fx-done"><button class="fx-btn" type="button" data-a="read">✓ Mark chapter read</button>${last ? "" : '<button class="fx-btn" type="button" data-a="next">Next chapter →</button>'}<div class="hint"></div></div>`);
    inner.appendChild(box);
    box.querySelector('[data-a="read"]').onclick = () => {
      const rm = readMap(), k = chKey(info.bookIdx, info.chapter);
      if (isRead(info.bookIdx, info.chapter)) { if (rm[k]) { delete rm[k]; save(K.READ, rm); } if (PG()) PG().setChapter(info.bookIdx, info.chapter, false); refreshDoneButton(); return; }
      rm[k] = dayStr(); save(K.READ, rm);
      const counted = onChapterRead(info.bookIdx, info.chapter);
      const s = streak().n; if (!document.querySelector(".pwa-toast.show") && !(onChapterRead.toasted && Date.now() - onChapterRead.toasted < 500)) toast(counted ? `Read ✓ · counted for today's plan · ${s}-day streak` : `Chapter read ✓ · ${s}-day streak`);
      updateDock(); refreshDoneButton();
    };
    const nx = box.querySelector('[data-a="next"]'); if (nx) nx.onclick = () => C.goNext("a");
    refreshDoneButton();
  }
  window.addEventListener("bibley:progress", () => { try { refreshDoneButton(); } catch {} });   // 8.5
  // 10.3: plans changed on another device (Cloud Sync): fold them in and refresh what shows them
  window.addEventListener("bibley-sync-pulled", e => { const ks = (e.detail && e.detail.keys) || []; if (!ks.some(k => k === K.MULTI || k === K.PLAN || k === K.STASH || k === K.MY)) return; try { multi(); updateDock(); refreshDoneButton(); if (sheetView === "plans" || sheetView === "today") rerenderPlanViews(); } catch {} });
  let swipeDir = { a: null, b: null };
  function onChapter(k, info) {
    // the selection belongs to one chapter: a different chapter (or version) clears it, a re-render keeps it
    if (sel && sel.pane === k) { if (sel.bookIdx !== info.bookIdx || sel.chapter !== info.chapter || (info.version && sel.version !== info.version)) clearSel(); else paintSel(); }
    cur[k] = info; decorate(k);
    if (k === "a") { addDone(info); doPendingJump(k, info); }
    const rm = document.querySelector(`.pane[data-pane="${k}"] .reader-main`);
    if (rm && swipeDir[k]) { rm.classList.remove("fx-swipe-next", "fx-swipe-prev"); void rm.offsetWidth; rm.classList.add("fx-swipe-" + swipeDir[k]); const d = swipeDir[k]; swipeDir[k] = null; setTimeout(() => rm.classList.remove("fx-swipe-" + d), 400); }
  }
  function wireSwipe() {
    document.querySelectorAll(".pane[data-pane] .reader-main").forEach(el => {
      const k = el.closest(".pane").dataset.pane; let sx = 0, sy = 0, st = 0, ok = false;
      el.addEventListener("touchstart", e => { if (e.touches.length !== 1) { ok = false; return; } const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); ok = !e.target.closest("button,input,textarea,select,a"); }, { passive: true });
      el.addEventListener("touchend", e => {
        if (!ok) return; ok = false; const t = e.changedTouches[0]; const dx = t.clientX - sx, dy = t.clientY - sy;
        if (Date.now() - st > 700 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
        const sel = window.getSelection && String(window.getSelection()); if (sel && sel.trim()) return;
        swipeDir[k] = dx < 0 ? "next" : "prev"; if (dx < 0) C.goNext(k); else C.goPrev(k);
      }, { passive: true });
    });
  }

  /* ================= public hooks ================= */
  window.BibleyFX = {
    onVerseTap(v, span) { onVerseTap(v, span); },
    jumpToVerse: (b, c, v, verses) => jumpTo(b, c, v, verses),
    clearSelection: () => clearSel(),
    redecorate: () => decorateAll(),
    // v6.3: used by Call Bibley voice control (bibley-call.js); same keys and functions as the verse menu
    voice: { notes: () => notes(), vbms: () => vbms(), toggleVbm: v => { const on = toggleVbm(v); decorateAll(); C.refreshLists(); return on; }, setNote: (v, t) => { setNote(v, t); decorateAll(); C.refreshLists(); }, setHighlight: (v, c) => { setHighlight(v, c); C.rerender && C.rerender(); C.refreshLists(); }, colors: COLORS.slice(), vKey: (b, c, v) => vKey(b, c, v), refOf: (b, c, v) => refOf(b, c, v), prefs: () => prefs(), setPref: (k, v) => setPref(k, v), closeSheet: () => closeSheet(), sheetOpen: () => !!sheetView },
    selection: () => selTarget(),
    onChapter,
    open: { today: () => todaySheet(), myBible, plans: () => plansSheet(), settings: settingsSheet, share: shareSheet, makePlan: o => window.BibleyPlanMaker && window.BibleyPlanMaker.open(o), planQuiz: o => window.BibleyPlanMaker && window.BibleyPlanMaker.quiz(o) },
    // used by bibley-notes.js (the paged Notes notebook)
    ui: { openSheet, closeSheet, toast, jumpTo, copyText, h, esc, refOf, vname, isOpen: view => sheetView === view, onClose: fn => { onSheetClose = fn; } },
    legacyNotes: {
      key: K.NOTES,
      all: () => notes(),
      set(key, text) { const n = notes()[key]; if (!n) return false; setNote({ key, bookIdx: n.bookIdx, chapter: n.chapter, verseNum: n.verseNum, text: n.verseText, version: n.version }, text); decorateAll(); C.refreshLists(); return true; }
    },
    // v5.9: used by bibley-settings.js (the Settings screen); same keys, same functions as the classic sheet
    prefs: { get: () => prefs(), set: (k, v) => setPref(k, v), apply: () => applyPrefs(), key: K.PREFS, defaults: PREF_DEF },
    backup: { exportFile: () => exportBackup(), importText: t => importBackup(t), keys: () => BACKUP_KEYS.slice() },
    // the main plan (the first one you follow); 10.3: count = how many plans you follow, all() = each of them
    plan: () => { const a = planStates(), s = a[0]; return s ? { id: s.p.id, name: s.def.name, day: s.idx + 1, total: s.total, pct: s.pct, done: s.doneCount, count: a.length } : null; },
    planList: () => planStates().map(s => ({ id: s.p.id, name: s.def.name, day: s.idx + 1, total: s.total, pct: s.pct, done: s.doneCount, complete: s.complete, label: (s.def.labels && s.def.labels[s.idx]) || summarize(s.today), doneToday: s.doneToday.length > 0 })),
    readingSheet: () => readingSheet(),
    votd: version => getVotd(version || C.panes.a.version),   // 10.0: verse wallpaper (bibley-wallpaper.js)
    // 9.6: used by bibley-planmaker.js (Make your own plan)
    advent: { start: d => adventStart(d), dayIdx: d => adventDayIdx(d), days: () => ADVENT.map(d => ({ title: d[0], label: d[1] })), catchUp: () => adventCatchUp() },
    plans: { key: K.MY, activeKey: K.PLAN, stashKey: K.STASH, builtIn: () => Object.keys(PLANS).map(id => ({ id, name: PLANS[id].name })), def: id => planDef(id), state: () => planState(), start: (id, o) => startPlan(id, o), open: () => plansSheet(), summarize: chs => summarize(chs), refresh: () => { updateDock(); refreshDoneButton(); }, stash: () => stash(), dayStr: () => dayStr(), isRead: (b, c) => isRead(b, c),
      // 10.3: several plans at once. states() = every plan you follow (main plan first); status(id) = "on" | "paused" | "off" | null;
      // all() = every plan with progress (followed, paused and stopped) for Recap; pause/stop/remove/resume/completeDay act on one plan.
      multiKey: K.MULTI, max: MAX_ON, states: () => planStates(), stateOf: id => { const r = multi().plans[id]; return r && r.st !== "off" ? stateOf(r) : null; },
      status: id => { const r = multi().plans[id]; return r ? r.st : null; }, all: () => recs(multi()).map(r => ({ id: r.id, st: r.st, started: r.started, done: doneObj(r.done), past: Array.isArray(r.past) ? r.past : [], name: (planDef(r.id) || {}).name || "", total: planDef(r.id) ? planDays(r.id).length : 0 })),
      pause: id => pausePlan(id), stop: id => stopPlan(id), remove: id => stopPlan(id, true), resume: id => startPlan(id, { resume: true }), completeDay: id => completeDay(id), moveUp: id => movePlanUp(id), restTest: id => { const r = multi().plans[id]; return planRestTest(r); } },
    _test: { votdRef, planDays, streak, importBackup, multi: () => multi(), onChapterRead: (b, c) => onChapterRead(b, c), exportData: () => { try { multi(); } catch {} const d = {}; BACKUP_KEYS.forEach(k => d[k] = load(k, null)); return d; }, closeSheet, summarize, drawCard }
  };
  buildDock(); wireSwipe();
  // Paged Notes notebook (bibley-notes.js) loads after the core features.
  (function loadNotes() {
    if (document.querySelector('script[data-bibley-notes]')) return;
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "bibley-notes.css"; document.head.appendChild(l);
    const s = document.createElement("script"); s.src = "bibley-notes.js"; s.defer = true; s.dataset.bibleyNotes = "1"; document.body.appendChild(s);
  })();
  // v5.8: Device settings - widgets, quiet hours, Time with God (bibley-device.js).
  (function loadDevice() {
    if (document.querySelector('script[data-bibley-device]')) return;
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "bibley-device.css"; document.head.appendChild(l);
    const s = document.createElement("script"); s.src = "bibley-device.js"; s.defer = true; s.dataset.bibleyDevice = "1"; document.body.appendChild(s);
  })();
  // v5.9: Settings screen (modes, appearance, Tester) and the Books drawer / top bar (bibley-settings.js, bibley-nav.js).
  ["settings", "nav"].forEach(n => {
    if (document.querySelector('script[data-bibley-' + n + ']')) return;
    if (!document.querySelector('link[href="bibley-' + n + '.css"]')) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "bibley-" + n + ".css"; document.head.appendChild(l); }
    const s = document.createElement("script"); s.src = "bibley-" + n + ".js"; s.defer = true; s.setAttribute("data-bibley-" + n, "1"); document.body.appendChild(s);
  });
  // v6.0: Scroll verse feed and the verse AI sheet (bibley-scroll.js).
  (function loadScroll() {
    if (document.querySelector('script[data-bibley-scroll]')) return;
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "bibley-scroll.css"; document.head.appendChild(l);
    const s = document.createElement("script"); s.src = "bibley-scroll.js"; s.defer = true; s.dataset.bibleyScroll = "1"; document.body.appendChild(s);
  })();
  // v5.7: Study Notebook (bibley-studynb.js) - notebooks, templates, linked verses, highlights in one place.
  (function loadStudyNB() {
    if (document.querySelector('script[data-bibley-snb]')) return;
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "bibley-studynb.css"; document.head.appendChild(l);
    const s = document.createElement("script"); s.src = "bibley-studynb.js"; s.defer = true; s.dataset.bibleySnb = "1"; document.body.appendChild(s);
  })();
  // v4: Verse Image Maker, Memorize mode and the page turn animation (bibley-studio.js).
  (function loadStudio() {
    if (document.querySelector('script[data-bibley-studio]')) return;
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "bibley-studio.css"; document.head.appendChild(l);
    const s = document.createElement("script"); s.src = "bibley-studio.js"; s.defer = true; s.dataset.bibleyStudio = "1"; document.body.appendChild(s);
  })();
  // v5.5: Daily Dose of Wisdom card on the Today screen (bibley-wisdom.js).
  (function loadWisdom() {
    if (document.querySelector('script[data-bibley-wisdom]')) return;
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "bibley-wisdom.css"; document.head.appendChild(l);
    const s = document.createElement("script"); s.src = "bibley-wisdom.js"; s.defer = true; s.dataset.bibleyWisdom = "1"; document.body.appendChild(s);
  })();
  ["a", "b"].forEach(k => { const p = C.panes[k]; const el = document.querySelector(`.pane[data-pane="${k}"] .verses-text`); if (el) onChapter(k, { bookIdx: p.bookIdx, chapter: p.chapter, version: p.version }); });
  // Open screen: once a day show Today (verse of the day, continue reading, plan) unless opened from a shortcut.
  const fromShortcut = /^#(search|ask)$/.test(location.hash) || /[?&]src=shortcut/.test(location.search);
  if (!fromShortcut && load(K.SEEN, "") !== dayStr() && localStorage.getItem(K.SEEN) !== dayStr()) setTimeout(() => { if (!document.querySelector("#aiPanel.open, #drawer.open")) todaySheet(); }, 450);
})();
