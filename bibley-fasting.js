/* bibley-fasting.js - Bibley 10.0 (2026-12-05): fasting tracker (window.BibleyFasting).
   More > Fasting. Start a fast (a kind, a goal and what you're praying about), watch the timer, end it with a note,
   and look back at your history (how many, the longest, total hours). While a fast is running a card on Today shows it.
   When the goal is reached Bibley says so (a notification if you allowed them, otherwise a message in the app).
   Synced with your Bibley account like the Journal (newest copy wins per fast; deletes kept as tombstones).
   Stored: "bibley_fasts_v1" {<id>: {id, start, end, goal (hours), kind, focus, notes, verse, told, updated} | tombstone}.
   ASCII only in this file. */
(() => {
  "use strict";
  const T = window.BibleyTen, FX = window.BibleyFX, C = window.BibleyCore;
  if (!T || !FX || !C) return;
  const esc = T.esc, D = T.dates, S = T.store("bibley_fasts_v1");
  const KINDS = [["meal", "Skip a meal"], ["sunset", "Sunrise to sunset"], ["daniel", "Daniel fast"], ["water", "Water only"], ["juice", "Liquids only"], ["media", "Media / screens"], ["other", "Other"]];
  const GOALS = [6, 12, 16, 24, 36, 48, 72];
  const VERSES = [["Matt 6:16-18", "When you fast, do not be somber like the hypocrites..."], ["Isa 58:6", "Is not this the fast that I have chosen: to loose the bands of wickedness..."], ["Joel 2:12", "Turn ye even to me with all your heart, and with fasting..."], ["Matt 4:4", "Man shall not live by bread alone..."], ["Ezra 8:23", "So we fasted and besought our God for this: and he was intreated of us."]];
  const active = () => S.list().filter(f => f.start && !f.end).sort((a, b) => b.start - a.start)[0] || null;
  const done = () => S.list().filter(f => f.end).sort((a, b) => b.start - a.start);
  const hms = ms => { ms = Math.max(0, ms); const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h + ":" + D.pad(m) + ":" + D.pad(x); };
  const hrs = ms => { const h = ms / 3600e3; return h >= 10 ? Math.round(h) + " h" : (Math.round(h * 10) / 10) + " h"; };
  const kindName = k => (KINDS.find(x => x[0] === k) || [0, "Fast"])[1];
  let timer = 0;

  function open() { T.screen({ id: "fasting", title: "Fasting", render: view, onClose: () => clearInterval(timer) }); }
  function view(body, scr) {
    clearInterval(timer);
    const a = active(), hist = done();
    let h = '<div class="bt-wrap">';
    if (a) {
      const goalMs = (a.goal || 0) * 3600e3;
      h += '<div class="fx-card bt-fastnow"><div class="bt-card-h"><div class="fx-eyebrow">' + T.IC.fast + esc(kindName(a.kind)) + '</div><span class="bt-pill">since ' + esc(D.fmtTime(a.start)) + (D.dayStr(new Date(a.start)) !== D.dayStr() ? ", " + esc(D.fmtDay(D.dayStr(new Date(a.start)), { short: true })) : "") + "</span></div>" +
        '<div class="bt-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="bg"/><circle cx="60" cy="60" r="52" class="fg" stroke-dasharray="326.7" stroke-dashoffset="326.7"/></svg><div><b class="bt-ftime">0:00:00</b><span class="bt-fgoal">' + (a.goal ? "goal " + a.goal + " h" : "no goal") + "</span></div></div>" +
        (a.focus ? '<p class="bt-big" style="font-size:16px;text-align:center">Praying for: ' + esc(a.focus) + "</p>" : "") +
        '<label class="bt-field"><span>Notes and prayers</span><textarea data-f="notes" style="min-height:90px" placeholder="What is God showing you?"></textarea></label>' +
        '<div class="bt-row"><button type="button" class="fx-btn primary" data-a="end">End the fast</button><button type="button" class="fx-btn" data-a="cancel">Cancel it</button></div></div>';
    } else {
      h += '<div class="fx-card"><div class="fx-eyebrow">' + T.IC.fast + 'Start a fast</div><label class="bt-field" style="margin-top:10px"><span>Kind</span><select data-f="kind">' + KINDS.map(k => '<option value="' + k[0] + '">' + k[1] + "</option>").join("") + "</select></label>" +
        '<div class="bt-field"><span>Goal</span><div class="bt-chips" style="flex-wrap:wrap" data-goal>' + GOALS.map(g => '<button type="button" class="bt-chip' + (g === 16 ? " on" : "") + '" data-g="' + g + '">' + g + " h</button>").join("") + '<button type="button" class="bt-chip" data-g="0">No goal</button></div></div>' +
        '<label class="bt-field"><span>What are you praying about? (optional)</span><input type="text" data-f="focus" maxlength="120" placeholder="Guidance, a friend, our church\u2026"></label>' +
        '<button type="button" class="fx-btn primary block" data-a="start">Start now</button><p class="bt-credit">If you are pregnant, have a medical condition or take medication, talk with your doctor before fasting from food.</p></div>';
    }
    const v = VERSES[Math.abs(D.diffDays("2026-01-01", D.dayStr())) % VERSES.length], r = T.parseRef(v[0]);
    h += '<button type="button" class="bt-item" data-a="verse" style="margin-bottom:6px"><div class="bt-it-b"><b>' + esc(v[0]) + "</b><small>" + esc(v[1]) + "</small></div></button>";
    const totalMs = hist.reduce((s, f) => s + (f.end - f.start), 0), longest = hist.reduce((m, f) => Math.max(m, f.end - f.start), 0);
    h += '<div class="bt-gl">Your fasts</div><div class="bt-tiles" style="grid-template-columns:repeat(3,1fr)"><div class="bt-tile"><b>' + hist.length + '</b><span>completed</span></div><div class="bt-tile"><b>' + (longest ? hrs(longest) : "\u2013") + '</b><span>longest</span></div><div class="bt-tile"><b>' + (totalMs ? hrs(totalMs) : "\u2013") + "</b><span>in all</span></div></div>";
    h += hist.length ? '<div class="bt-list" style="margin-top:10px">' + hist.slice(0, 60).map(f => '<button type="button" class="bt-item" data-id="' + esc(f.id) + '"><div class="bt-it-b"><b>' + esc(kindName(f.kind)) + " \u00b7 " + hrs(f.end - f.start) + (f.goal ? (f.end - f.start >= f.goal * 3600e3 ? " \u2713" : " of " + f.goal + " h") : "") + "</b><small>" + esc([f.focus, f.notes].filter(Boolean).join(" \u00b7 ") || "No notes") + '</small></div><div class="bt-it-r">' + esc(D.fmtDay(D.dayStr(new Date(f.start)), { short: true, wd: "short" })) + "</div></button>").join("") + "</div>" : '<p class="bt-muted">Fasts you finish show here.</p>';
    h += "</div>";
    body.innerHTML = h;
    body.querySelector('[data-a="verse"]').onclick = () => { if (r) T.go(r.b, r.c, r.v, r.v2); };
    body.querySelectorAll("[data-id]").forEach(b => b.onclick = () => details(S.get(b.dataset.id), scr));
    if (a) {
      const ta = body.querySelector('[data-f="notes"]'); ta.value = a.notes || ""; let t;
      ta.oninput = () => { clearTimeout(t); t = setTimeout(() => S.put(Object.assign(active() || a, { notes: ta.value })), 600); };
      const paint = () => { const ms = Date.now() - a.start, el = body.querySelector(".bt-ftime"); if (!el) { clearInterval(timer); return; } el.textContent = hms(ms);
        const fg = body.querySelector(".bt-ring .fg"); if (fg) fg.setAttribute("stroke-dashoffset", String(326.7 * (1 - (a.goal ? Math.min(1, ms / (a.goal * 3600e3)) : 0)))); };
      paint(); timer = setInterval(paint, 1000);
      body.querySelector('[data-a="end"]').onclick = () => { S.put(Object.assign(active() || a, { notes: ta.value, end: Date.now() })); T.toast("Fast ended \u00b7 " + hrs(Date.now() - a.start)); scr.rerender(); };
      body.querySelector('[data-a="cancel"]').onclick = async () => { if (!(await bConfirm("It won't be kept in your history.", { title: "Cancel this fast?", okLabel: "Cancel fast", cancelLabel: "Keep fasting", danger: true }))) return; S.del(a.id); scr.rerender(); };
    } else {
      let goal = 16;
      body.querySelectorAll("[data-g]").forEach(b => b.onclick = () => { goal = +b.dataset.g; body.querySelectorAll("[data-g]").forEach(x => x.classList.toggle("on", x === b)); });
      body.querySelector('[data-a="start"]').onclick = async () => {
        S.put({ start: Date.now(), end: null, goal, kind: body.querySelector('[data-f="kind"]').value, focus: body.querySelector('[data-f="focus"]').value.trim(), notes: "" });
        if (goal && "Notification" in window && Notification.permission === "default") { try { await Notification.requestPermission(); } catch (e) {} }
        scr.rerender();
      };
    }
  }
  function details(f, scr) {
    if (!f) return;
    FX.ui.openSheet("fast-detail", kindName(f.kind), body => {
      body.innerHTML = '<p class="bt-big" style="font-size:18px">' + hrs(f.end - f.start) + (f.goal ? " (goal " + f.goal + " h)" : "") + '</p><p class="bt-muted">' + esc(D.fmtDay(D.dayStr(new Date(f.start)), { wd: true, year: true })) + ", " + esc(D.fmtTime(f.start)) + " to " + esc(D.fmtTime(f.end)) + "</p>" +
        (f.focus ? "<p><b>Praying for:</b> " + esc(f.focus) + "</p>" : "") + (f.notes ? '<p style="white-space:pre-wrap;line-height:1.6">' + esc(f.notes) + "</p>" : "") +
        '<div class="bt-row"><button type="button" class="fx-btn" data-a="del">' + T.IC.trash + "Delete</button></div>";
      body.querySelector('[data-a="del"]').onclick = async () => { if (!(await bConfirm("Delete this fast from your history?", { title: "Delete fast?", okLabel: "Delete", danger: true }))) return; S.del(f.id); FX.ui.closeSheet(); setTimeout(() => scr.rerender(), 300); };
    });
  }
  // goal reached: tell once (a notification when allowed)
  async function check() {
    const a = active(); if (!a || !a.goal || a.told) return;
    if (Date.now() - a.start < a.goal * 3600e3) return;
    S.put(Object.assign(a, { told: 1 }));
    const title = "You reached your " + a.goal + "-hour fast", body = "Well done. End it in Bibley when you're ready.";
    if ("Notification" in window && Notification.permission === "granted") { try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) { reg.showNotification(title, { body, tag: "bibley-fast", icon: "icons/icon-192.png" }); return; } } catch (e) {} }
    T.toast(title, 6000);
  }
  setTimeout(check, 5000); setInterval(check, 60000);

  T.addMenu({ k: "fasting", ic: T.IC.fast, label: () => active() ? "Fasting (in progress)" : "Fasting", go: open });
  T.addToday({ key: "fast", name: "Fasting (while a fast is running)", show: () => !!active(), render(el) {
    const a = active(); if (!a) return;
    const ms = Date.now() - a.start;
    el.innerHTML = '<div class="fx-card"><div class="bt-card-h"><div class="fx-eyebrow">' + T.IC.fast + "Fasting \u00b7 " + esc(kindName(a.kind)) + '</div><button type="button" class="fx-btn small" data-a="o">Open</button></div><p class="bt-big">' + hrs(ms) + (a.goal ? " of " + a.goal + " h" : "") + "</p>" + (a.goal ? '<div class="bt-bar"><i style="width:' + Math.min(100, ms / (a.goal * 3600e3) * 100) + '%"></i></div>' : "") + (a.focus ? '<p class="bt-muted" style="margin:8px 0 0">Praying for: ' + esc(a.focus) + "</p>" : "") + "</div>";
    el.querySelector('[data-a="o"]').onclick = open;
  } });

  window.BibleyFasting = { open, active, history: done, store: S };
})();
