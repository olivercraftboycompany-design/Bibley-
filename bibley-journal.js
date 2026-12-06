/* bibley-journal.js - Bibley 10.0 (2026-12-05): Journal (window.BibleyJournal).
   A private journal for prayers and reflections. Entries have a date, a title, your words and any verses you link
   (type a reference, add the chapter you're reading, or tap verses and choose Journal in the verse bar).
   Open it from More > Journal, the Journal card on Today, or the Journal tab (add it in Settings > Home & navigation).
   Saved on this device as you type, so it works offline. Signed in to your Bibley account, it syncs to your other
   devices through the existing account sync: each entry carries an `updated` time and the newest copy of an entry
   wins (last write wins per entry); a deleted entry leaves a small tombstone so it stays deleted everywhere.
   Stored: "bibley_journal_v1" {<id>: {id, date, title, body, verses:[{b,c,v,v2}], created, updated} | {id, deleted, updated}}.
   ASCII only in this file. */
(() => {
  "use strict";
  const T = window.BibleyTen, FX = window.BibleyFX, C = window.BibleyCore;
  if (!T || !FX || !C) return;
  const S = T.store("bibley_journal_v1"), esc = T.esc, D = T.dates;
  const PROMPTS = ["What did God show you in today's reading?", "What are you thankful for today?", "Where do you need God's help right now?", "Who can you pray for today, and what will you ask?",
    "What promise of God do you want to hold on to this week?", "What is one thing you want to obey or change?", "Where did you see God at work this week?", "What question would you ask Jesus today?",
    "Write a prayer in your own words.", "What verse is staying with you, and why?", "What worry can you hand over to God today?", "How can you love someone well tomorrow?"];
  const prompt = (d = D.dayStr()) => PROMPTS[Math.abs(D.diffDays("2026-01-01", d)) % PROMPTS.length];
  const sorted = () => S.list().sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.created - a.created);
  const vref = x => T.refOf(x.b, x.c, x.v, x.v2);
  let q = "";

  function syncLine() {
    const BS = window.BibleySync, st = BS ? BS.status() : null;
    if (!st || !st.signedIn) return "Saved on this device. Sign in to your Bibley account to sync it to your other devices.";
    if (st.state === "offline") return "Saved on this device. It will sync when you're back online.";
    return "Syncing with your Bibley account" + (st.lastSync ? " \u00b7 last synced " + D.fmtTime(st.lastSync) : "") + ".";
  }

  function open() {
    T.screen({ id: "journal", title: "Journal", actions: [{ ic: T.IC.plus, label: "New entry", act: () => edit(null) }], render: listView, onClose: () => { if (unsub) unsub(); } });
  }
  let unsub = null;
  function listView(body, scr) {
    const all = sorted(), ql = q.trim().toLowerCase();
    const items = ql ? all.filter(e => ((e.title || "") + " " + (e.body || "") + " " + (e.verses || []).map(vref).join(" ")).toLowerCase().includes(ql)) : all;
    let html = '<div class="bt-wrap"><div class="fx-card bt-jprompt"><div class="fx-eyebrow">Today\'s prompt</div><p class="bt-big" style="font-size:17px">' + esc(prompt()) + '</p><button type="button" class="fx-btn small primary" data-a="new">' + T.IC.edit + "Write today's entry</button></div>" +
      '<div class="bt-search">' + T.IC.search + '<input type="search" placeholder="Search your journal" aria-label="Search your journal" value="' + esc(q) + '"></div><div class="bt-jlist">';
    if (!all.length) html += T.empty(T.IC.journal, "Your journal is empty", "Write a prayer, a reflection or what a verse means to you. Link verses to come back to them.");
    else if (!items.length) html += T.empty(T.IC.search, "Nothing matches", "Try another word.");
    let month = "";
    items.forEach(e => { const m = (e.date || "").slice(0, 7); if (m !== month) { month = m; html += '<div class="bt-gl">' + esc(D.MONTHS[+m.slice(5, 7) - 1] + " " + m.slice(0, 4)) + "</div>"; }
      html += '<button type="button" class="bt-item" data-id="' + esc(e.id) + '"><div class="bt-it-b"><b>' + esc(e.title || firstLine(e.body) || "Untitled") + "</b><small>" + esc((e.body || "").replace(/\s+/g, " ").slice(0, 160)) + "</small>" +
        ((e.verses || []).length ? '<small style="color:var(--gold)">' + esc(e.verses.map(vref).slice(0, 3).join(" \u00b7 ")) + (e.verses.length > 3 ? " +" + (e.verses.length - 3) : "") + "</small>" : "") + '</div><div class="bt-it-r">' + esc(D.fmtDay(e.date, { short: true, wd: "short" })) + "</div></button>"; });
    html += '</div><p class="bt-credit bt-jsync">' + esc(syncLine()) + "</p></div>";
    body.innerHTML = html;
    body.querySelector('[data-a="new"]').onclick = () => edit(null, { prompt: prompt() });
    const inp = body.querySelector("input[type=search]"); inp.oninput = () => { q = inp.value; const y = inp.selectionStart; scr.rerender(); const n = scr.body.querySelector("input[type=search]"); n.focus(); try { n.setSelectionRange(y, y); } catch (e) {} };
    body.querySelectorAll("[data-id]").forEach(b => b.onclick = () => edit(S.get(b.dataset.id)));
    if (!unsub) unsub = S.on(() => { if (T.top() === scr) scr.rerender(); });
  }
  const firstLine = t => String(t || "").split("\n").find(l => l.trim()) || "";

  function edit(entry, o) {
    o = o || {};
    let e = entry ? Object.assign({}, entry) : { date: D.dayStr(), title: "", body: o.prompt ? "" : "", verses: (o.verses || []).slice() };
    let saveT = 0, dirty = false;
    const persist = () => { clearTimeout(saveT); if (!dirty) return; dirty = false;
      if (!e.title.trim() && !e.body.trim() && !e.verses.length) { if (e.id) { S.del(e.id); e.id = null; } return; }
      e = S.put(e); const s = document.querySelector(".bt-jsaved"); if (s) s.textContent = "Saved \u2713"; };
    T.screen({ id: "journal-entry", title: entry ? "Journal entry" : "New entry", cls: "bt-jed",
      actions: [{ ic: T.IC.trash, label: "Delete entry", act: async () => { if (!e.id) { T.back(); return; } if (!(await bConfirm("This removes it from all your devices.", { title: "Delete journal entry?", okLabel: "Delete", danger: true }))) return; S.del(e.id); e.id = null; dirty = false; T.back(); T.toast("Entry deleted"); } }],
      onClose: () => persist(),
      render(body) {
        body.innerHTML = '<div class="bt-wrap">' + (o.prompt && !entry ? '<p class="bt-muted" style="margin:0 2px 10px">' + esc(o.prompt) + "</p>" : "") +
          '<div class="bt-row" style="flex-wrap:nowrap"><label class="bt-field" style="flex:1"><span>Title</span><input type="text" data-f="title" maxlength="120" placeholder="' + esc(D.fmtDay(e.date, { wd: true })) + '"></label><label class="bt-field" style="flex:0 0 150px"><span>Date</span><input type="date" data-f="date"></label></div>' +
          '<label class="bt-field"><span>Your words</span><textarea data-f="body" placeholder="Write freely. It saves as you type." style="min-height:220px"></textarea></label>' +
          '<div class="bt-gl">Linked verses</div><div class="bt-chips bt-jverses" style="flex-wrap:wrap"></div>' +
          '<div class="bt-search" style="margin-top:4px">' + T.IC.link + '<input type="text" data-a="ref" placeholder="Add a verse: John 3:16, Ps 23" aria-label="Add a verse by reference" enterkeyhint="done"><button type="button" class="fx-btn small" data-a="addref">Add</button></div>' +
          '<div class="bt-row"><button type="button" class="fx-btn small" data-a="here">' + T.IC.book + "Add the chapter I'm reading</button></div>" +
          '<p class="bt-credit"><span class="bt-jsaved"></span> ' + esc(syncLine()) + "</p></div>";
        const f = n => body.querySelector('[data-f="' + n + '"]');
        f("title").value = e.title || ""; f("date").value = e.date; f("body").value = e.body || "";
        const touch = () => { dirty = true; clearTimeout(saveT); saveT = setTimeout(persist, 600); const s = body.querySelector(".bt-jsaved"); if (s) s.textContent = ""; };
        f("title").oninput = () => { e.title = f("title").value; touch(); };
        f("body").oninput = () => { e.body = f("body").value; touch(); };
        f("date").onchange = () => { if (f("date").value) { e.date = f("date").value; touch(); } };
        const chips = () => { const box = body.querySelector(".bt-jverses");
          box.innerHTML = e.verses.length ? e.verses.map((x, i) => '<span class="bt-chip" style="cursor:default"><a href="#" data-go="' + i + '" style="color:inherit;text-decoration:none">' + esc(vref(x)) + '</a><button type="button" data-rm="' + i + '" aria-label="Remove ' + esc(vref(x)) + '" style="border:0;background:none;color:inherit;cursor:pointer;padding:0 0 0 4px">\u00d7</button></span>').join("") : '<span class="bt-muted">No verses linked yet.</span>';
          box.querySelectorAll("[data-go]").forEach(a => a.onclick = ev => { ev.preventDefault(); persist(); const x = e.verses[+a.dataset.go]; T.go(x.b, x.c, x.v, x.v2); });
          box.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { e.verses.splice(+b.dataset.rm, 1); touch(); chips(); }); };
        chips();
        const addRef = () => { const inp = body.querySelector('[data-a="ref"]'), r = T.parseRef(inp.value); if (!r) { T.toast("Type a reference like John 3:16"); return; } e.verses.push(r); inp.value = ""; touch(); chips(); };
        body.querySelector('[data-a="addref"]').onclick = addRef;
        body.querySelector('[data-a="ref"]').onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); addRef(); } };
        body.querySelector('[data-a="here"]').onclick = () => { const p = C.panes.a; e.verses.push({ b: p.bookIdx, c: p.chapter, v: 0, v2: 0 }); touch(); chips(); };
        if (!entry) setTimeout(() => f("body").focus(), 260);
        if (o.verses && o.verses.length && !entry) { dirty = true; }
      } });
  }

  // the verse bar: Journal (link the selected verses to a new entry)
  function addSelbarAction() {
    const acts = document.querySelector(".fx-selbar .fx-selbar-acts"); if (!acts || acts.querySelector('[data-a="journal"]')) return;
    const b = T.h('<button type="button" class="fx-act" data-a="journal"><span class="e">' + T.IC.journal + "</span><i>Journal</i></button>");
    const nb = acts.querySelector('[data-a="snb"]'); if (nb) nb.after(b); else acts.appendChild(b);
    b.onclick = () => { const t = FX.selection && FX.selection(); if (!t) return;
      const vs = (t.verses && t.verses.length ? t.verses : [t.verseNum]).map(Number).sort((a, b) => a - b);
      const verses = [{ b: t.bookIdx, c: t.chapter, v: vs[0], v2: vs[vs.length - 1] }];
      try { FX.clearSelection(); } catch (e) {}
      edit(null, { verses }); };
  }
  new MutationObserver(addSelbarAction).observe(document.body, { childList: true });
  setTimeout(addSelbarAction, 1500);

  T.addMenu({ k: "journal", ic: T.IC.journal, label: "Journal", go: open });
  T.addToday({ key: "journal", name: "Journal", render(el) {
    const n = S.list().length, today = S.list().filter(e => e.date === D.dayStr()).length;
    el.innerHTML = '<div class="fx-card"><div class="bt-card-h"><div class="fx-eyebrow">' + T.IC.journal + 'Journal</div><span class="bt-pill">' + n + " entr" + (n === 1 ? "y" : "ies") + '</span></div><p class="bt-big" style="font-size:16.5px">' + esc(prompt()) + '</p><div class="bt-row"><button type="button" class="fx-btn small primary" data-a="w">' + (today ? "Write another" : "Write today's entry") + '</button><button type="button" class="fx-btn small" data-a="o">Open journal</button></div></div>';
    el.querySelector('[data-a="w"]').onclick = () => edit(null, { prompt: prompt() });
    el.querySelector('[data-a="o"]').onclick = open;
  } });

  window.BibleyJournal = { open, edit, newWith: verses => edit(null, { verses }), list: sorted, store: S, prompt };
})();
