(() => {
  "use strict";
  const T = window.BibleyTen, C = window.BibleyCore;
  if (!T || !C) return;
  const S = T.store("bibley_journal_v1"), esc = T.esc, D = T.dates;
  const PROMPTS = ["What did God show you in today's reading?", "What are you thankful for today?", "Where do you need God's help right now?", "Who can you pray for today, and what will you ask?",
    "What promise of God do you want to hold on to this week?", "What is one thing you want to obey or change?", "Where did you see God at work this week?", "What question would you ask Jesus today?",
    "Write a prayer in your own words.", "What verse is staying with you, and why?", "What worry can you hand over to God today?", "How can you love someone well tomorrow?"];
  const prompt = (d = D.dayStr()) => PROMPTS[Math.abs(D.diffDays("2026-01-01", d)) % PROMPTS.length];
  const sorted = () => S.list().sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.created - a.created);
  const vref = x => T.refOf(x.b, x.c, x.v, x.v2);

  function syncLine() {
    const BS = window.BibleySync, st = BS ? BS.status() : null;
    if (!st || !st.signedIn) return "Saved on this device. Sign in to your Bibley account to sync it to your other devices.";
    if (st.state === "offline") return "Saved on this device. It will sync when you're back online.";
    return "Syncing with your Bibley account" + (st.lastSync ? " \u00b7 last synced " + D.fmtTime(st.lastSync) : "") + ".";
  }

  function open(opts) { window.BibleyStudyNB?.open({ section: "journal", journal: opts }); }
  function mount(host, api, opts) {
    let q = "", entry = null, active = true;
    const bar = T.h('<div class="snbx-jhead"></div>');
    const body = T.h('<div class="snbx-jbody"></div>');
    host.replaceChildren(bar, body);
    const list = () => {
      if (entry) entry.flush();
      entry = null;
      bar.innerHTML = '<h2>Journal</h2><button type="button" class="fx-btn small primary">' + T.IC.plus + 'New entry</button>';
      bar.querySelector('button').onclick = () => showEntry(null);
      listView(body, { q, search: value => { q = value; list(); const n = body.querySelector('input[type=search]'); n.focus(); }, edit: showEntry });
    };
    function showEntry(item, opts) {
      if (!active) return;
      if (entry) entry.flush();
      bar.innerHTML = '<button type="button" class="snb-ib" data-a="list" aria-label="Back to journal entries">' + T.IC.back + '</button><h2>' + (item ? 'Journal entry' : 'New entry') + '</h2><button type="button" class="snb-ib" data-a="delete" aria-label="Delete entry">' + T.IC.trash + '</button>';
      entry = editEntry(body, api, item, opts);
      bar.querySelector('[data-a="list"]').onclick = list;
      bar.querySelector('[data-a="delete"]').onclick = async () => { const current = entry; if (await current.remove(() => active && entry === current) && active && entry === current) list(); };
      body.scrollTop = 0;
    }
    const unsubscribe = S.on(() => { if (active && !entry) list(); });
    if (opts?.prompt) showEntry(null, opts); else list();
    return { flush() { if (entry) entry.flush(); }, close() { active = false; unsubscribe(); if (entry) entry.flush(); host.replaceChildren(); }, back() { if (!entry) return false; list(); return true; } };
  }
  function listView(body, view) {
    const q = view.q, all = sorted(), ql = q.trim().toLowerCase();
    const items = ql ? all.filter(e => ((e.title || "") + " " + (e.body || "") + " " + (e.verses || []).map(vref).join(" ")).toLowerCase().includes(ql)) : all;
    let html = '<div class="bt-wrap"><div class="fx-card bt-jprompt"><div class="fx-eyebrow">Today\'s prompt</div><p class="u-fs-17px bt-big">' + esc(prompt()) + '</p><button type="button" class="fx-btn small primary" data-a="new">' + T.IC.edit + "Write today's entry</button></div>" +
      '<div class="bt-search">' + T.IC.search + '<input type="search" placeholder="Search your journal" aria-label="Search your journal" value="' + esc(q) + '"></div><div class="bt-jlist">';
    if (!all.length) html += T.empty(T.IC.journal, "Your journal is empty", "Write a prayer, a reflection or what a verse means to you. Link verses to come back to them.");
    else if (!items.length) html += T.empty(T.IC.search, "Nothing matches", "Try another word.");
    let month = "";
    items.forEach(e => { const m = (e.date || "").slice(0, 7); if (m !== month) { month = m; html += '<div class="bt-gl">' + esc(D.MONTHS[+m.slice(5, 7) - 1] + " " + m.slice(0, 4)) + "</div>"; }
      html += '<button type="button" class="bt-item" data-id="' + esc(e.id) + '"><div class="bt-it-b"><b>' + esc(e.title || firstLine(e.body) || "Untitled") + "</b><small>" + esc((e.body || "").replace(/\s+/g, " ").slice(0, 160)) + "</small>" +
        ((e.verses || []).length ? '<small class="u-c-gold">' + esc(e.verses.map(vref).slice(0, 3).join(" \u00b7 ")) + (e.verses.length > 3 ? " +" + (e.verses.length - 3) : "") + "</small>" : "") + '</div><div class="bt-it-r">' + esc(D.fmtDay(e.date, { short: true, wd: "short" })) + "</div></button>"; });
    html += '</div><p class="bt-credit bt-jsync">' + esc(syncLine()) + "</p></div>";
    body.innerHTML = html;
    body.querySelector('[data-a="new"]').onclick = () => view.edit(null, { prompt: prompt() });
    const inp = body.querySelector("input[type=search]"); inp.oninput = () => view.search(inp.value);
    body.querySelectorAll("[data-id]").forEach(b => b.onclick = () => { const item = S.get(b.dataset.id); if (item) view.edit(item); });
  }
  const firstLine = t => String(t || "").split("\n").find(l => l.trim()) || "";

  function editEntry(body, api, entry, o) {
    o = o || {};
    let e = entry ? Object.assign({}, entry, { verses: (entry.verses || []).slice() }) : { date: D.dayStr(), title: "", body: "", verses: (o.verses || []).slice() };
    let saveT = 0, dirty = false;
    const persist = () => { clearTimeout(saveT); if (!dirty) return; dirty = false;
      if (!e.title.trim() && !e.body.trim() && !e.verses.length) { if (e.id) { S.del(e.id); e.id = null; } return; }
      e = S.put(e); const s = body.querySelector(".bt-jsaved"); if (s) s.textContent = "Saved \u2713"; };
    body.innerHTML = '<div class="bt-wrap">' + (o.prompt && !entry ? '<p class="u-m-0-2px-10px bt-muted">' + esc(o.prompt) + "</p>" : "") +
      '<div class="snbx-jfields bt-row"><label class="u-flex-1 bt-field"><span>Title</span><input type="text" data-f="title" maxlength="120" placeholder="' + esc(D.fmtDay(e.date, { wd: true })) + '"></label><label class="u-flex-0-0-150px bt-field"><span>Date</span><input type="date" data-f="date"></label></div>' +
      '<label class="bt-field"><span>Your words</span><textarea data-f="body" placeholder="Write freely. It saves as you type." class="u-minh-220px"></textarea></label>' +
      '<div class="bt-gl">Linked verses</div><div class="u-fw-wrap bt-chips bt-jverses"></div>' +
      '<div class="u-mt-4px bt-search">' + T.IC.link + '<input type="text" data-a="ref" placeholder="Add a verse: John 3:16, Ps 23" aria-label="Add a verse by reference" enterkeyhint="done"><button type="button" class="fx-btn small" data-a="addref">Add</button></div>' +
      '<div class="bt-row"><button type="button" class="fx-btn small" data-a="here">' + T.IC.book + "Link the chapter I'm reading</button></div>" +
      '<p class="bt-credit"><span class="bt-jsaved"></span> ' + esc(syncLine()) + "</p></div>";
    const f = n => body.querySelector('[data-f="' + n + '"]');
    f("title").value = e.title || ""; f("date").value = e.date; f("body").value = e.body || "";
    const touch = () => { dirty = true; clearTimeout(saveT); saveT = setTimeout(persist, 600); const s = body.querySelector(".bt-jsaved"); if (s) s.textContent = ""; };
    f("title").oninput = () => { e.title = f("title").value; touch(); };
    f("body").oninput = () => { e.body = f("body").value; touch(); };
    f("date").onchange = () => { if (f("date").value) { e.date = f("date").value; touch(); } };
    const chips = () => { const box = body.querySelector(".bt-jverses");
      box.innerHTML = e.verses.length ? e.verses.map((x, i) => '<span class="u-cur-default bt-chip"><a href="#" data-go="' + i + '" class="u-c-inherit u-td-none">' + esc(vref(x)) + '</a><button type="button" data-rm="' + i + '" aria-label="Remove ' + esc(vref(x)) + '" class="u-bd-0 u-bg-none u-c-inherit u-cur-pointer u-p-0-0-0-4px">\u00d7</button></span>').join("") : '<span class="bt-muted">No verses linked yet.</span>';
      box.querySelectorAll("[data-go]").forEach(a => a.onclick = ev => { ev.preventDefault(); const x = e.verses[+a.dataset.go]; api.read(x); });
      box.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { e.verses.splice(+b.dataset.rm, 1); touch(); chips(); }); };
    chips();
    const addRef = () => { const inp = body.querySelector('[data-a="ref"]'), r = T.parseRef(inp.value); if (!r) { T.toast("Type a reference like John 3:16"); return; } e.verses.push(r); inp.value = ""; touch(); chips(); };
    body.querySelector('[data-a="addref"]').onclick = addRef;
    body.querySelector('[data-a="ref"]').onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); addRef(); } };
    body.querySelector('[data-a="here"]').onclick = () => { const p = api.chapter(); e.verses.push({ b: p.b, c: p.c, v: 0, v2: 0 }); touch(); chips(); };
    if (!entry) { const input = f("body"); setTimeout(() => { if (input.isConnected) input.focus(); }, 100); }
    return { flush: persist, async remove(stillCurrent) {
      if (!e.id && !dirty) return true;
      if (!(await bConfirm("This removes it from all your devices.", { title: "Delete journal entry?", okLabel: "Delete", danger: true })) || !stillCurrent()) return false;
      clearTimeout(saveT); dirty = false; if (e.id) S.del(e.id); e.id = null;
      T.toast("Entry deleted"); return true;
    } };
  }

  T.addToday({ key: "journal", name: "Journal", render(el) {
    const n = S.list().length, today = S.list().filter(e => e.date === D.dayStr()).length;
    el.innerHTML = '<div class="fx-card"><div class="bt-card-h"><div class="fx-eyebrow">' + T.IC.journal + 'Journal</div><span class="bt-pill">' + n + " entr" + (n === 1 ? "y" : "ies") + '</span></div><p class="u-fs-16d5px bt-big">' + esc(prompt()) + '</p><div class="bt-row"><button type="button" class="fx-btn small primary" data-a="w">' + (today ? "Write another" : "Write today's entry") + '</button><button type="button" class="fx-btn small" data-a="o">Open journal</button></div></div>';
    el.querySelector('[data-a="w"]').onclick = () => open({ prompt: prompt() });
    el.querySelector('[data-a="o"]').onclick = () => open();
  } });

  window.BibleyJournal = { open, mount, list: sorted, store: S, prompt };
})();
