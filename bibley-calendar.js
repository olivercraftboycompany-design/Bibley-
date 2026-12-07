/* bibley-calendar.js - Bibley 10.0 (2026-12-05): Calendar (window.BibleyCalendar).
   A month calendar with three layers:
   - the church year, worked out for any year: Advent, Christmas, Epiphany, the season after Epiphany, Lent, Holy Week,
     Easter, Pentecost and the season after Pentecost (each day carries its season's colour), plus Ash Wednesday, Palm
     Sunday, Good Friday, Easter, Ascension, Pentecost, Trinity Sunday, All Saints, Christ the King and the Sundays of
     Advent; Orthodox Easter can be shown too;
   - your reading plan's reading on each date;
   - your own events and reminders (a time, a note, a verse, weekly or yearly repeats).
   Reminders: while Bibley is open (or in the background, where the browser keeps it running) a reminder shows as a
   notification when you allowed notifications, otherwise as a message in the app; one missed while Bibley was closed
   shows the next time you open it. A web app can't wake itself at an exact time, so Settings > Tips says how to get
   the most reliable reminders. Events sync with your Bibley account (newest copy wins per event).
   Stored: "bibley_calendar_v1" {<id>: {id, date, time, title, note, ref, remind, repeat, updated} | tombstone} (synced),
   "bibley_cal_prefs_v1" {orthodox} (synced), "bibley_cal_fired_v1" (reminders already shown; this device only).
   ASCII only in this file. */
(() => {
  "use strict";
  const T = window.BibleyTen, FX = window.BibleyFX, C = window.BibleyCore;
  if (!T || !FX || !C) return;
  const esc = T.esc, D = T.dates, CH = T.church;
  const S = T.store("bibley_calendar_v1"), PR = T.prefs("bibley_cal_prefs_v1", { orthodox: false });
  const K_FIRED = "bibley_cal_fired_v1";
  let month = D.dayStr().slice(0, 7), sel = D.dayStr();

  /* ---------- events on a date (with repeats) ---------- */
  function eventsOn(day) {
    return S.list().filter(e => { if (!e.date) return false; if (e.date === day) return true; if (day < e.date) return false;
      if (e.repeat === "weekly") return D.diffDays(e.date, day) % 7 === 0;
      if (e.repeat === "yearly") return e.date.slice(5) === day.slice(5);
      return false; }).sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
  }
  /* ---------- the reading plans' readings for a date (10.3: every plan you follow, main plan first) ---------- */
  function plansOn(day) {
    const P = FX.plans; if (!P || !P.state) return [];
    const sts = P.states ? P.states() : [P.state()].filter(Boolean);
    return sts.map(st => planOnFor(st, day)).filter(Boolean);
  }
  function planOn(day) { return plansOn(day)[0] || null; }
  function planOnFor(st, day) {
    const P = FX.plans; if (!st || !st.p || !st.p.started) return null;
    const start = st.p.started; if (day < start) return null;
    const wd = st.def && st.def.weekdays && st.def.weekdays.length && st.def.weekdays.length < 7 ? st.def.weekdays : null;
    let idx;
    if (!wd) idx = D.diffDays(start, day);
    else { if (!wd.includes(D.toDate(day).getDay())) return { rest: true, name: st.def.name }; idx = 0; for (let d = start; d < day; d = D.addDays(d, 1)) if (wd.includes(D.toDate(d).getDay())) idx++; }
    if (idx >= st.days.length) return null;
    const chs = st.days[idx] || [];
    return { id: st.p.id, name: st.def.name, day: idx + 1, total: st.days.length, chs, label: (st.def.labels && st.def.labels[idx]) || P.summarize(chs), done: !!(st.p.done && st.p.done[idx]) };
  }

  function open(day) {
    if (day) { sel = day; month = day.slice(0, 7); }
    T.screen({ id: "calendar", title: "Calendar", actions: [{ ic: T.IC.plus, label: "Add an event", act: () => editEvent(null, sel) }], render: view, onClose: () => { if (un) { un(); un = null; } } });
  }
  let un = null;
  function view(body, scr) {
    const [y, m] = month.split("-").map(Number), first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate(), lead = first.getDay(), today = D.dayStr(), orth = PR.get().orthodox;
    let cells = ""; for (let i = 0; i < lead; i++) cells += '<span class="bt-cd empty"></span>';
    for (let d = 1; d <= days; d++) {
      const ds = month + "-" + D.pad(d), se = CH.seasonOn(ds), fe = CH.feastsOn(ds, { orthodox: orth }), ev = eventsOn(ds), pls = plansOn(ds), pr = pls.filter(x => !x.rest), pl = pr.length ? { done: pr.every(x => x.done) } : null;
      cells += '<button type="button" class="bt-cd' + (ds === today ? " today" : "") + (ds === sel ? " sel" : "") + (fe.length ? " feast" : "") + '" data-d="' + ds + '" style="--sc:' + (se ? se.color : "transparent") + '" aria-label="' + esc(D.fmtDay(ds, { wd: true }) + (fe.length ? ", " + fe.join(", ") : "") + (ev.length ? ", " + ev.length + " event" + (ev.length > 1 ? "s" : "") : "")) + '"><b>' + d + "</b><span class=\"bt-cdots\">" + (fe.length ? '<i class="f"></i>' : "") + (pl && !pl.rest ? '<i class="p' + (pl.done ? " done" : "") + '"></i>' : "") + (ev.length ? '<i class="e"></i>' : "") + "</span></button>";
    }
    const seNow = CH.seasonOn(sel);
    body.innerHTML = '<div class="bt-wrap"><div class="bt-calh"><button type="button" class="bt-hb" data-m="-1" aria-label="Previous month">' + T.IC.left + '</button><div class="bt-calt"><b>' + D.MONTHS[m - 1] + " " + y + "</b>" + (seNow ? '<span><i class="bt-dot" style="background:' + seNow.color + '"></i>' + esc(seNow.name) + "</span>" : "") + '</div><button type="button" class="bt-hb" data-m="1" aria-label="Next month">' + T.IC.right + "</button></div>" +
      '<div class="bt-calg">' + D.WD.map(w => '<span class="bt-cw">' + w.slice(0, 1) + "</span>").join("") + cells + "</div>" +
      '<div class="bt-calkey"><span><i class="f"></i>Feast</span><span><i class="p"></i>Plan reading</span><span><i class="e"></i>Your events</span>' + (month !== today.slice(0, 7) ? '<button type="button" class="fx-btn small" data-a="today">Today</button>' : "") + "</div>" +
      '<div class="bt-calday"></div>' +
      '<label class="bt-muted" style="display:flex;gap:8px;align-items:center;margin:14px 2px 0"><input type="checkbox" data-a="orth"' + (orth ? " checked" : "") + "> Also show Orthodox Easter</label>" +
      '<p class="bt-credit">Church seasons follow the Western calendar, worked out for each year (Easter by the Gregorian computus). Traditions differ in some dates and colours.</p></div>';
    body.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { const d = new Date(y, m - 1 + (+b.dataset.m), 1); month = d.getFullYear() + "-" + D.pad(d.getMonth() + 1); scr.rerender(); });
    body.querySelectorAll("[data-d]").forEach(b => b.onclick = () => { sel = b.dataset.d; body.querySelectorAll(".bt-cd.sel").forEach(x => x.classList.remove("sel")); b.classList.add("sel"); dayPanel(body.querySelector(".bt-calday")); });
    const tb = body.querySelector('[data-a="today"]'); if (tb) tb.onclick = () => { sel = today; month = today.slice(0, 7); scr.rerender(); };
    body.querySelector('[data-a="orth"]').onchange = e => { PR.set({ orthodox: e.target.checked }); scr.rerender(); };
    // swipe between months
    let sx = null; const g = body.querySelector(".bt-calg");
    g.addEventListener("touchstart", e => { sx = e.touches[0].clientX; }, { passive: true });
    g.addEventListener("touchend", e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) body.querySelector('[data-m="' + (dx < 0 ? 1 : -1) + '"]').click(); }, { passive: true });
    dayPanel(body.querySelector(".bt-calday"));
    if (!un) un = S.on(() => { if (T.top() === scr) scr.rerender(); });
  }
  function dayPanel(box) {
    const se = CH.seasonOn(sel), fe = CH.feastsOn(sel, { orthodox: PR.get().orthodox }), ev = eventsOn(sel), pls = plansOn(sel);
    let h = '<div class="bt-gl">' + esc(D.fmtDay(sel, { wd: true, year: true })) + "</div>";
    if (se) h += '<div class="fx-card bt-season" style="--sc:' + se.color + '"><div class="bt-card-h"><div class="fx-eyebrow">' + esc(se.name) + "</div>" + (fe.length ? '<span class="bt-pill">' + esc(fe.join(" \u00b7 ")) + "</span>" : "") + '</div><p class="bt-muted" style="margin:6px 0 8px">' + esc(se.about) + "</p>" +
      (se.read ? '<button type="button" class="fx-btn small" data-read="' + se.read[0] + "," + se.read[1] + '">' + T.IC.book + "Read " + esc(T.refOf(se.read[0], se.read[1])) + "</button>" : "") + "</div>";
    pls.forEach(pl => { h += '<div class="fx-card"><div class="fx-eyebrow">' + esc(pl.name) + "</div>" + (pl.rest ? '<p class="bt-muted">A rest day in this plan.</p>' : '<p class="bt-big" style="font-size:17px">Day ' + pl.day + ": " + esc(pl.label) + (pl.done ? " \u2713" : "") + "</p>" + (pl.chs.length ? '<button type="button" class="fx-btn small" data-read="' + pl.chs[0][0] + "," + pl.chs[0][1] + '">' + T.IC.book + "Start reading</button>" : "")) + "</div>"; });
    h += ev.length ? '<div class="bt-list">' + ev.map(e => '<button type="button" class="bt-item" data-ev="' + esc(e.id) + '"><div class="bt-it-b"><b>' + esc(e.title || "Event") + "</b><small>" + esc([e.time ? fmtHM(e.time) : "All day", e.repeat === "weekly" ? "every week" : e.repeat === "yearly" ? "every year" : "", e.remind != null && e.remind !== "" ? "reminder " + remindLabel(+e.remind) : "", e.note || ""].filter(Boolean).join(" \u00b7 ")) + "</small>" + (e.ref ? '<small style="color:var(--gold)">' + esc(e.ref) + "</small>" : "") + "</div></button>").join("") + "</div>" : "";
    h += '<div class="bt-row" style="margin-top:10px"><button type="button" class="fx-btn small" data-a="add">' + T.IC.plus + "Add an event or reminder</button></div>";
    box.innerHTML = h;
    box.querySelectorAll("[data-read]").forEach(b => b.onclick = () => { const [bk, c] = b.dataset.read.split(",").map(Number); T.go(bk, c); });
    box.querySelectorAll("[data-ev]").forEach(b => b.onclick = () => editEvent(S.get(b.dataset.ev)));
    box.querySelector('[data-a="add"]').onclick = () => editEvent(null, sel);
  }
  const fmtHM = hm => { const [h, m] = hm.split(":").map(Number); return (h % 12 || 12) + ":" + D.pad(m) + (h < 12 ? " AM" : " PM"); };
  const REMIND = [["", "No reminder"], ["0", "At the time"], ["10", "10 minutes before"], ["30", "30 minutes before"], ["60", "1 hour before"], ["1440", "1 day before"]];
  const remindLabel = m => (REMIND.find(r => r[0] === String(m)) || ["", m + " min before"])[1].toLowerCase();

  function editEvent(e, day) {
    const isNew = !e; e = e ? Object.assign({}, e) : { date: day || D.dayStr(), time: "", title: "", note: "", ref: "", remind: "", repeat: "none" };
    FX.ui.openSheet("cal-event", isNew ? "New event" : "Edit event", body => {
      body.innerHTML = '<label class="bt-field"><span>Title</span><input type="text" data-f="title" maxlength="80" placeholder="Bible study, prayer meeting, church\u2026"></label>' +
        '<div class="bt-row" style="flex-wrap:nowrap"><label class="bt-field" style="flex:1"><span>Date</span><input type="date" data-f="date"></label><label class="bt-field" style="flex:1"><span>Time (optional)</span><input type="time" data-f="time"></label></div>' +
        '<div class="bt-row" style="flex-wrap:nowrap"><label class="bt-field" style="flex:1"><span>Reminder</span><select data-f="remind">' + REMIND.map(r => '<option value="' + r[0] + '">' + r[1] + "</option>").join("") + '</select></label><label class="bt-field" style="flex:1"><span>Repeat</span><select data-f="repeat"><option value="none">Never</option><option value="weekly">Every week</option><option value="yearly">Every year</option></select></label></div>' +
        '<label class="bt-field"><span>Verse (optional)</span><input type="text" data-f="ref" placeholder="Psalm 118:24"></label><label class="bt-field"><span>Note</span><textarea data-f="note" style="min-height:80px"></textarea></label>' +
        '<p class="bt-muted bt-cnote"></p><div class="bt-row"><button type="button" class="fx-btn primary" data-a="save">Save</button>' + (isNew ? "" : '<button type="button" class="fx-btn" data-a="del">' + T.IC.trash + "Delete</button>") + "</div>";
      const f = n => body.querySelector('[data-f="' + n + '"]');
      ["title", "date", "time", "ref", "note", "repeat"].forEach(k => f(k).value = e[k] || (k === "repeat" ? "none" : ""));
      f("remind").value = e.remind == null ? "" : String(e.remind);
      const note = () => { body.querySelector(".bt-cnote").textContent = f("remind").value !== "" && !f("time").value ? "Reminders for all-day events come at 8:00 AM." : f("remind").value !== "" && !notifOk() ? "Bibley will ask to show notifications so the reminder can reach you." : ""; };
      f("remind").onchange = note; f("time").onchange = note; note();
      body.querySelector('[data-a="save"]').onclick = async () => {
        const title = f("title").value.trim(); if (!title) { T.toast("Give the event a title"); f("title").focus(); return; }
        const ref = f("ref").value.trim(); if (ref && !T.parseRef(ref)) { T.toast("That verse doesn't look like a reference"); return; }
        Object.assign(e, { title, date: f("date").value || D.dayStr(), time: f("time").value, ref, note: f("note").value.trim(), repeat: f("repeat").value, remind: f("remind").value });
        if (e.remind !== "" && !notifOk() && "Notification" in window && Notification.permission === "default") { try { await Notification.requestPermission(); } catch (x) {} }
        S.put(e); FX.ui.closeSheet(); T.toast(isNew ? "Added to your calendar" : "Saved");
        const scr = T.top(); if (scr && scr.id === "calendar") { sel = e.date; month = e.date.slice(0, 7); scr.rerender(); }
        tick();
      };
      const del = body.querySelector('[data-a="del"]'); if (del) del.onclick = async () => { if (!(await bConfirm("Delete this event from all your devices?", { title: "Delete event?", okLabel: "Delete", danger: true }))) return; S.del(e.id); FX.ui.closeSheet(); };
    });
  }

  /* ---------- reminders ---------- */
  const notifOk = () => "Notification" in window && Notification.permission === "granted";
  function fireAt(e, day) { const [h, m] = (e.time || "08:00").split(":").map(Number); const t = D.toDate(day); t.setHours(h || 0, m || 0, 0, 0); return t.getTime() - (+e.remind || 0) * 60000; }
  async function notify(title, body, tag) {
    if (notifOk()) {
      try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg && reg.showNotification) { await reg.showNotification(title, { body, tag, icon: "icons/icon-192.png", badge: "icons/favicon-32.png" }); return; } } catch (x) {}
      try { new Notification(title, { body, tag, icon: "icons/icon-192.png" }); return; } catch (x) {}
    }
    T.toast(title + (body ? " \u00b7 " + body : ""), 6000);
  }
  function tick() {
    const now = Date.now(), fired = T.load(K_FIRED, {}), today = D.dayStr(); let changed = false;
    [D.addDays(today, -1), today, D.addDays(today, 1)].forEach(day => eventsOn(day).forEach(e => {
      if (e.remind === "" || e.remind == null) return;
      const at = fireAt(e, day), key = e.id + "@" + day;
      if (fired[key] || at > now || now - at > 12 * 3600e3) return;
      fired[key] = now; changed = true;
      notify(e.title, (e.time ? fmtHM(e.time) : "Today") + (e.ref ? " \u00b7 " + e.ref : "") + (e.note ? " \u00b7 " + e.note : ""), "bibley-cal-" + key);
    }));
    if (changed) { const cut = now - 3 * 864e5; Object.keys(fired).forEach(k => { if (fired[k] < cut) delete fired[k]; }); T.save(K_FIRED, fired); }
  }
  setTimeout(tick, 4000); setInterval(tick, 30000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tick(); });

  T.addMenu({ k: "calendar", ic: T.IC.cal, label: "Calendar", go: () => open() });
  T.addToday({ key: "season", name: "Church season", render(el) {
    const today = D.dayStr(), se = CH.seasonOn(today), nf = CH.nextFeast(today, { orthodox: PR.get().orthodox }), fe = CH.feastsOn(today), ev = eventsOn(today);
    if (!se) { el.remove(); return; }
    const n = nf ? D.diffDays(today, nf.day) : 0;
    el.innerHTML = '<div class="fx-card bt-season" style="--sc:' + se.color + '"><div class="bt-card-h"><div class="fx-eyebrow">' + T.IC.cal + esc(fe[0] || se.name) + '</div><button type="button" class="fx-btn small" data-a="o">Calendar</button></div>' +
      '<p class="bt-muted" style="margin:6px 0 4px">' + esc(se.about) + "</p>" + (nf ? '<p style="margin:4px 0 0;font-size:14px">' + esc(nf.name) + " in " + n + " day" + (n === 1 ? "" : "s") + " \u00b7 " + esc(D.fmtDay(nf.day, { wd: "short", short: true })) + "</p>" : "") +
      (ev.length ? '<p style="margin:6px 0 0;font-size:14px;color:var(--gold-soft)">Today: ' + esc(ev.map(e => (e.time ? fmtHM(e.time) + " " : "") + e.title).join(", ")) + "</p>" : "") + "</div>";
    el.querySelector('[data-a="o"]').onclick = () => open();
  } });

  window.BibleyCalendar = { open, eventsOn, planOn, plansOn, store: S, editEvent, _test: { tick, fireAt } };
})();
