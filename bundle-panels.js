try {
(() => {
  "use strict";
  const FX = window.BibleyFX, C = window.BibleyCore;
  if (!FX || !FX.ui || !C) { console.warn("Bibley notes: features bridge missing"); return; }
  const { openSheet, closeSheet, toast, jumpTo, copyText, h, esc, vname } = FX.ui;
  const LEG = FX.legacyNotes;
  const BOOKS = C.BOOKS;
  const KEY = "bibley_notebook_v1";
  const MAIN = "p_main";
  const CHECK = "&#10003;";
  const ICON_NOTE = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M6 3v18"/><path d="M10 8h6M10 12h6M10 16h4"/></svg>';
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmtDate = t => { try { return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); } catch { return ""; } };

  function load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch {}
    if (!d || typeof d !== "object" || Array.isArray(d)) d = {};
    if (!Array.isArray(d.pages)) d.pages = [];
    if (!Array.isArray(d.notes)) d.notes = [];
    if (!d.legacyPage || typeof d.legacyPage !== "object") d.legacyPage = {};
    d.pages = d.pages.filter(p => p && p.id);
    if (!d.pages.length) d.pages.push({ id: MAIN, name: "My Notes", created: Date.now() });
    const ids = new Set(d.pages.map(p => p.id));
    d.notes = d.notes.filter(n => n && n.id);
    d.notes.forEach(n => { if (!ids.has(n.pageId)) n.pageId = d.pages[0].id; });
    if (!ids.has(d.lastPage)) d.lastPage = d.pages[0].id;
    if (!ids.has(d.viewPage)) d.viewPage = d.lastPage;
    d.v = 1;
    return d;
  }
  function save(d) {
    try { localStorage.setItem(KEY, JSON.stringify(d)); return true; }
    catch { toast("Couldn't save: storage is full"); return false; }
  }
  const homePage = d => (d.pages.find(p => p.id === MAIN) || d.pages[0]).id;
  const pageOf = (d, id) => d.pages.find(p => p.id === id);
  function legacyPageId(d, key) { const p = d.legacyPage[key]; return pageOf(d, p) ? p : homePage(d); }

  function pageItems(d, pageId) {
    const out = d.notes.filter(n => n.pageId === pageId).map(n => Object.assign({ legacy: false }, n));
    const leg = (LEG && LEG.all()) || {};
    Object.keys(leg).forEach(key => {
      const n = leg[key]; if (!n || !n.text) return;
      if (legacyPageId(d, key) !== pageId) return;
      out.push({ id: "legacy:" + key, legacy: true, key, kind: "verse-note", ref: n.ref || "", bookIdx: n.bookIdx, chapter: n.chapter, verseNum: n.verseNum,
        version: n.version, verseText: n.verseText || "", summary: "", thoughts: n.text, created: n.added || n.updated || 0, updated: n.updated || n.added || 0 });
    });
    out.sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
    return out;
  }

  function addPage(d, name) {
    name = String(name || "").trim().slice(0, 60); if (!name) return null;
    const p = { id: uid("p_"), name, created: Date.now() }; d.pages.push(p); return p;
  }
  async function promptNewPage(d) {
    const name = await bPrompt("Name the new page (e.g. Romans study, Youth group)", "", { title: "New page", okLabel: "Create" });
    if (name == null) return null;
    const p = addPage(d, name); if (!p) { toast("Page needs a name"); return null; }
    return p;
  }

  const aiContent = document.getElementById("aiContent");
  const txt = el => (el ? el.textContent : "").replace(/\s+/g, " ").trim();
  function bookIdxByName(name) { const i = BOOKS.findIndex(b => b[1] === name); return i; }
  function verseInfo() {
    const gold = aiContent.querySelector(".ai-card.gold .verse-ref");
    const refStr = txt(gold); const m = refStr.match(/^(.+)\s(\d+):(\d+)(?:[-,\s\d]*)$/); if (!m) return null;
    const bookIdx = bookIdxByName(m[1]);
    let vt = txt(aiContent.querySelector(".ai-card.gold .verse-text")).replace(/^["\u201c]|["\u201d]$/g, "");
    const p = id => txt(document.querySelector("#" + id + " p"));
    const parts = [p("vsSummaryCard")];
    if (p("vsContextCard")) parts.push("In context: " + p("vsContextCard"));
    if (p("vsApplicationCard")) parts.push("Application: " + p("vsApplicationCard"));
    return { kind: "verse", ref: refStr, bookIdx: bookIdx >= 0 ? bookIdx : null, chapter: +m[2], verseNum: +m[3], version: C.panes.a.version, verseText: vt, summary: parts.filter(Boolean).join("\n\n") };
  }
  function chapterInfo() {
    const pa = C.panes.a; if (!BOOKS[pa.bookIdx]) return null;
    const ov = txt(document.querySelector("#chSummaryCard p"));
    const kp = [...document.querySelectorAll("#chKeyPointsCard .bullet p")].map((e, i) => (i + 1) + ". " + txt(e));
    const st = txt(document.querySelector("#chStructureCard p"));
    let s = ov; if (kp.length) s += "\n\nKey points:\n" + kp.join("\n"); if (st) s += "\n\nStructure: " + st;
    return { kind: "chapter", ref: BOOKS[pa.bookIdx][1] + " " + pa.chapter, bookIdx: pa.bookIdx, chapter: pa.chapter, verseNum: null, version: pa.version, verseText: "", summary: s.trim() };
  }
  const sameNote = (a, b) => a.ref === b.ref && (a.summaryOrig || a.summary) === b.summary;
  function pageOptions(d, sel) {
    return d.pages.map(p => `<option value="${esc(p.id)}"${p.id === sel ? " selected" : ""}>${esc(p.name)}</option>`).join("") + '<option value="__new">+ New page...</option>';
  }
  function insertBar(kind, anchor, before) {
    const info0 = kind === "verse" ? verseInfo() : chapterInfo(); if (!info0 || !info0.summary) return;
    const d = load();
    const existing = d.notes.find(n => sameNote(n, info0));
    const bar = h(`<div class="nb-add" data-for="${kind}">
      <button class="nb-add-btn" type="button">${ICON_NOTE}<span>Add to notes</span></button>
      <label class="nb-add-to"><span>Page</span><select aria-label="Notes page">${pageOptions(d, existing ? existing.pageId : d.lastPage)}</select></label></div>`);
    if (before) anchor.parentNode.insertBefore(bar, anchor); else anchor.parentNode.insertBefore(bar, anchor.nextSibling);
    const btn = bar.querySelector(".nb-add-btn"), sel = bar.querySelector("select");
    let lastSel = sel.value, addedId = existing ? existing.id : null;
    const markAdded = () => { btn.classList.add("added"); btn.innerHTML = `<span>Added ${CHECK}</span><small>View</small>`; btn.setAttribute("aria-label", "Added to notes. Open notes"); };
    if (existing) markAdded();
    sel.addEventListener("change", async () => {
      if (sel.value !== "__new") { lastSel = sel.value; return; }
      const dd = load(); const p = await promptNewPage(dd);
      if (!p) { sel.value = lastSel; return; }
      save(dd); sel.innerHTML = pageOptions(dd, p.id); lastSel = p.id; toast("Page \u201c" + p.name + "\u201d created");
    });
    btn.addEventListener("click", () => {
      const dd = load();
      if (addedId && dd.notes.some(n => n.id === addedId)) { const n = dd.notes.find(x => x.id === addedId); C.closeAi && C.closeAi(); open(n.pageId); return; }
      const info = kind === "verse" ? verseInfo() : chapterInfo(); if (!info) return;
      const pageId = pageOf(dd, sel.value) ? sel.value : dd.lastPage;
      const now = Date.now();
      const n = Object.assign({ id: uid("n_"), pageId, thoughts: "", created: now, updated: now, summaryOrig: info.summary }, info);
      dd.notes.push(n); dd.lastPage = pageId; dd.viewPage = pageId;
      if (!save(dd)) return;
      addedId = n.id; markAdded();
      toast("Added to notes \u00b7 " + pageOf(dd, pageId).name);
    });
  }
  function scan() {
    if (!aiContent) return;
    const sc = document.getElementById("vsSummaryCard"), ac = document.getElementById("vsApplicationCard");
    if (sc && ac && !aiContent.querySelector('.nb-add[data-for="verse"]') && sc.querySelector("p") && !sc.querySelector(".skeleton, #retryVerseSummary, .ai-action-btn")) insertBar("verse", ac, false);
    const regen = document.getElementById("regenChapterSummary");
    if (regen && !aiContent.querySelector('.nb-add[data-for="chapter"]') && document.querySelector("#chSummaryCard p")) insertBar("chapter", regen, true);
  }
  if (aiContent) { new MutationObserver(() => scan()).observe(aiContent, { childList: true, subtree: true }); scan(); }

  let flipDir = 0;
  function open(pageId) {
    if (window.BibleyStudyNB) { window.BibleyStudyNB.open(pageId ? { nb: "old:" + pageId } : {}); return; }
    openClassic(pageId);
  }
  function openClassic(pageId) {
    const d = load();
    if (pageId && pageOf(d, pageId)) { d.viewPage = pageId; save(d); }
    openSheet("notes", "Notes", renderNotebook);
  }
  function go(delta) {
    const d = load(); const i = d.pages.findIndex(p => p.id === d.viewPage);
    const j = i + delta; if (j < 0 || j >= d.pages.length) { toast(delta < 0 ? "This is the first page" : "This is the last page"); return; }
    d.viewPage = d.pages[j].id; save(d); flipDir = delta; openSheet("notes", "Notes", renderNotebook);
  }
  function renderNotebook(body) {
    const d = load(); const i = Math.max(0, d.pages.findIndex(p => p.id === d.viewPage)); const page = d.pages[i];
    const items = pageItems(d, page.id);
    const wrap = h(`<div class="nb">
      <div class="nb-pagebar">
        <button class="nb-arrow" type="button" data-a="prev" aria-label="Previous page"${i === 0 ? " disabled" : ""}>&#8249;</button>
        <button class="nb-pagehead" type="button" data-a="rename" title="Rename page"><span class="nb-pagename">${esc(page.name)}</span><span class="nb-pageof">Page ${i + 1} of ${d.pages.length}</span></button>
        <button class="nb-arrow" type="button" data-a="next" aria-label="Next page"${i === d.pages.length - 1 ? " disabled" : ""}>&#8250;</button>
      </div>
      <div class="nb-dots" role="tablist" aria-label="Pages">${d.pages.map((p, k) => `<button type="button" class="nb-dot${k === i ? " on" : ""}" data-k="${k}" aria-label="${esc(p.name)}" title="${esc(p.name)}"></button>`).join("")}</div>
      <div class="nb-tools">
        <button class="fx-btn primary small" type="button" data-a="newnote">+ New note</button>
        <button class="fx-btn small" type="button" data-a="newpage">+ New page</button>
        <button class="fx-btn small" type="button" data-a="more" aria-expanded="false">Page &#8943;</button>
      </div>
      <div class="nb-menu" hidden>
        <button class="fx-btn small" type="button" data-a="rename">Rename</button>
        <button class="fx-btn small" type="button" data-a="copy">Copy page</button>
        <button class="fx-btn small" type="button" data-a="share">Share page</button>
        <button class="fx-btn small danger" type="button" data-a="delpage">Delete page</button>
      </div>
      <div class="nb-paper${flipDir ? (flipDir > 0 ? " flip-next" : " flip-prev") : ""}"></div>
      <div class="nb-hint">Swipe left or right to flip pages</div>
    </div>`);
    flipDir = 0;
    const paper = wrap.querySelector(".nb-paper");
    if (!items.length) {
      paper.append(h(`<div class="nb-empty"><div class="nb-empty-ico">${ICON_NOTE}</div><p>No notes on this page yet.</p><p class="nb-sub">Open Study on a verse, and when the summary shows up tap <b>Add to notes</b>. Or write your own with <b>+ New note</b>.</p></div>`));
    }
    items.forEach(it => {
      const first = (it.summary || "").split("\n\n")[0];
      const snippet = it.kind === "free" ? (it.thoughts || "") : (first || it.thoughts || it.verseText || "");
      const title = it.kind === "free" ? (it.title || "Note") : (it.ref || "Note");
      const tag = it.kind === "verse-note" ? "Verse note" : it.kind === "chapter" ? "Chapter summary" : it.kind === "verse" ? "Verse summary" : "My note";
      const card = h(`<button type="button" class="nb-card k-${esc(it.kind || "free")}">
        <span class="nb-card-top"><span class="nb-card-ref">${esc(title)}${it.version && it.kind !== "free" ? ` <span class="nb-ver">${esc(vname(it.version))}</span>` : ""}</span><span class="nb-card-date">${esc(fmtDate(it.created || it.updated))}</span></span>
        <span class="nb-card-sum">${esc(snippet)}</span>
        ${it.thoughts && it.kind !== "free" && it.kind !== "verse-note" ? `<span class="nb-card-mine">${esc(it.thoughts)}</span>` : ""}
        <span class="nb-card-tag">${tag}</span></button>`);
      card.addEventListener("click", () => openNote(it));
      paper.append(card);
    });
    body.append(wrap);
    const q = a => wrap.querySelectorAll(`[data-a="${a}"]`);
    q("prev").forEach(b => b.onclick = () => go(-1));
    q("next").forEach(b => b.onclick = () => go(1));
    wrap.querySelectorAll(".nb-dot").forEach(b => b.onclick = () => { const dd = load(); const k = +b.dataset.k; const cur = dd.pages.findIndex(p => p.id === dd.viewPage); if (k === cur) return; dd.viewPage = dd.pages[k].id; save(dd); flipDir = k > cur ? 1 : -1; openSheet("notes", "Notes", renderNotebook); });
    q("newnote").forEach(b => b.onclick = () => openNote({ id: null, kind: "free", pageId: page.id, title: "", thoughts: "", summary: "", created: Date.now() }));
    q("newpage").forEach(b => b.onclick = async () => { const dd = load(); const p = await promptNewPage(dd); if (!p) return; dd.viewPage = p.id; dd.lastPage = p.id; save(dd); flipDir = 1; toast("Page \u201c" + p.name + "\u201d created"); openSheet("notes", "Notes", renderNotebook); });
    q("more").forEach(b => b.onclick = () => { const m = wrap.querySelector(".nb-menu"); m.hidden = !m.hidden; b.setAttribute("aria-expanded", String(!m.hidden)); });
    q("rename").forEach(b => b.onclick = async () => {
      const name = await bPrompt("Page name", page.name, { title: "Rename page", okLabel: "Save" }); if (name == null) return;
      const nm = name.trim().slice(0, 60); if (!nm) { toast("Page needs a name"); return; }
      const dd = load(); const p = pageOf(dd, page.id); if (!p) return; p.name = nm; save(dd); toast("Page renamed"); openSheet("notes", "Notes", renderNotebook);
    });
    q("delpage").forEach(b => b.onclick = async () => {
      const dd = load();
      if (dd.pages.length <= 1) { toast("You need at least one page. Rename this one instead."); return; }
      const own = dd.notes.filter(n => n.pageId === page.id).length;
      const leg = items.filter(x => x.legacy).length;
      const msg = `Delete the page \u201c${page.name}\u201d` + (own ? ` and its ${own} note${own === 1 ? "" : "s"}` : "") + "? This can't be undone." + (leg ? `\n\n${leg} verse note${leg === 1 ? "" : "s"} from the reader will move to another page, not be deleted.` : "");
      if (!(await bConfirm(msg, { title: "Delete page?", okLabel: "Delete", danger: true }))) return;
      const idx = dd.pages.findIndex(p => p.id === page.id);
      dd.pages.splice(idx, 1); dd.notes = dd.notes.filter(n => n.pageId !== page.id);
      Object.keys(dd.legacyPage).forEach(k => { if (dd.legacyPage[k] === page.id) delete dd.legacyPage[k]; });
      dd.viewPage = dd.pages[Math.max(0, idx - 1)].id; if (dd.lastPage === page.id) dd.lastPage = dd.viewPage;
      save(dd); toast("Page deleted"); openSheet("notes", "Notes", renderNotebook);
    });
    q("copy").forEach(b => b.onclick = async () => toast(await copyText(pageText(page, items)) ? "Page copied " + "\u2713" : "Couldn't copy"));
    q("share").forEach(b => b.onclick = async () => {
      const text = pageText(page, items);
      if (navigator.share) { try { await navigator.share({ title: "Bibley Notes: " + page.name, text }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
      toast(await copyText(text) ? "Sharing isn't available here, so the page was copied" : "Couldn't share");
    });
    let sx = null, sy = null;
    wrap.addEventListener("touchstart", e => { if (e.target.closest("textarea, input, select")) return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    wrap.addEventListener("touchend", e => {
      if (sx == null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) go(dx < 0 ? 1 : -1);
    }, { passive: true });
  }
  function pageText(page, items) {
    const lines = ["Bibley Notes: " + page.name, ""];
    items.forEach(it => {
      if (it.kind === "free") lines.push((it.title || "Note") + " (" + fmtDate(it.created) + ")");
      else lines.push((it.ref || "Note") + (it.version ? " (" + vname(it.version) + ")" : "") + " - " + fmtDate(it.created));
      if (it.verseText) lines.push("\u201c" + it.verseText + "\u201d");
      if (it.summary) lines.push(it.summary);
      if (it.thoughts) lines.push(it.kind === "free" ? it.thoughts : "My thoughts: " + it.thoughts);
      lines.push("", "---", "");
    });
    if (!items.length) lines.push("(no notes on this page yet)");
    return lines.join("\n").replace(/\n---\n\n$/, "\n").trim();
  }

  function openNote(it) {
    const d0 = load();
    const pageId0 = it.legacy ? legacyPageId(d0, it.key) : it.pageId;
    const title = it.kind === "free" ? (it.id ? "Note" : "New note") : (it.ref || "Note");
    openSheet("notes-note", title, body => {
      const d = load();
      const canJump = it.bookIdx != null && BOOKS[it.bookIdx] && it.chapter;
      const box = h(`<div class="nb-note">
        ${it.kind !== "free" ? `<button type="button" class="nb-ref" ${canJump ? "" : "disabled"}>${esc(it.ref || "")}${it.version ? " \u00b7 " + esc(vname(it.version)) : ""}${canJump ? ' <span class="nb-go">Go to verse &#8250;</span>' : ""}</button>` : ""}
        ${it.verseText ? `<div class="fx-vtext nb-vtext">${esc(it.verseText)}</div>` : ""}
        ${it.kind === "free" ? `<label class="nb-lbl">Title</label><input class="fx-input nb-title" type="text" maxlength="80" placeholder="Title (optional)" value="${esc(it.title || "")}">` : ""}
        ${it.kind === "verse" || it.kind === "chapter" ? `<label class="nb-lbl">${it.kind === "chapter" ? "AI chapter summary" : "AI summary"}</label><textarea class="fx-textarea nb-sum" aria-label="Summary">${esc(it.summary || "")}</textarea>` : ""}
        <label class="nb-lbl">${it.kind === "free" ? "Note" : it.kind === "verse-note" ? "Your note" : "Your thoughts"}</label>
        <textarea class="fx-textarea nb-mine" aria-label="Your thoughts" placeholder="${it.kind === "free" ? "Write anything: sermon notes, prayers, questions..." : "What stands out to you? A prayer, a question, a thought..."}">${esc(it.thoughts || "")}</textarea>
        <label class="nb-lbl">Page</label>
        <select class="fx-input nb-move" aria-label="Move to page">${pageOptions(d, pageId0)}</select>
        ${it.id ? `<div class="nb-meta">Added ${esc(fmtDate(it.created))}${it.legacy ? " from the verse note in the reader" : ""}</div>` : ""}
        <div class="fx-row nb-btns"><button class="u-flex-1 fx-btn primary" type="button" data-a="done">Save</button>${it.id ? '<button class="fx-btn danger" type="button" data-a="del">Delete</button>' : ""}<button class="fx-btn" type="button" data-a="back">Back</button></div>
      </div>`);
      body.append(box);
      const tEl = box.querySelector(".nb-title"), sEl = box.querySelector(".nb-sum"), mEl = box.querySelector(".nb-mine"), mv = box.querySelector(".nb-move");
      if (!it.id) setTimeout(() => { try { (tEl || mEl).focus(); } catch {} }, 280);
      let lastMv = mv.value, discard = false;
      mv.addEventListener("change", async () => {
        if (mv.value !== "__new") { lastMv = mv.value; return; }
        const dd = load(); const p = await promptNewPage(dd); if (!p) { mv.value = lastMv; return; }
        save(dd); mv.innerHTML = pageOptions(dd, p.id); lastMv = p.id;
      });
      const commit = (quiet) => {
        if (discard) return null;
        const dd = load(); const pid = pageOf(dd, mv.value) ? mv.value : (pageOf(dd, pageId0) ? pageId0 : dd.pages[0].id);
        const mine = mEl.value.replace(/\s+$/, ""), ttl = tEl ? tEl.value.trim() : "", sum = sEl ? sEl.value.replace(/\s+$/, "") : null;
        if (it.legacy) {
          const cur = (LEG.all() || {})[it.key];
          if (!cur) return pid;
          if (!mine.trim()) { if (!quiet) toast("Note is empty, so it was kept as it was"); }
          else if (mine !== cur.text) LEG.set(it.key, mine);
          if (pid !== legacyPageId(dd, it.key)) { dd.legacyPage[it.key] = pid; save(dd); }
          return pid;
        }
        if (!it.id) {
          if (!mine.trim() && !ttl) return pid;
          const now = Date.now();
          const n = { id: uid("n_"), pageId: pid, kind: "free", ref: "", title: ttl, thoughts: mine, summary: "", created: now, updated: now };
          dd.notes.push(n); dd.lastPage = pid; save(dd); it.id = n.id; Object.assign(it, n);
          return pid;
        }
        const n = dd.notes.find(x => x.id === it.id); if (!n) return pid;
        const changed = n.thoughts !== mine || (tEl && n.title !== ttl) || (sum != null && n.summary !== sum) || n.pageId !== pid;
        if (changed) { n.thoughts = mine; if (tEl) n.title = ttl; if (sum != null) n.summary = sum; n.pageId = pid; n.updated = Date.now(); save(dd); }
        return pid;
      };
      FX.ui.onClose(() => commit(true));
      const backTo = pid => { const dd = load(); if (pid && pageOf(dd, pid)) { dd.viewPage = pid; save(dd); } openSheet("notes", "Notes", renderNotebook); };
      box.querySelector('[data-a="done"]').onclick = () => { FX.ui.onClose(null); const pid = commit(false); toast(pid !== pageId0 && it.id ? "Saved and moved to " + (pageOf(load(), pid) || {}).name : "Saved " + "\u2713"); backTo(pid); };
      box.querySelector('[data-a="back"]').onclick = () => { FX.ui.onClose(null); const pid = commit(true); backTo(pid); };
      const del = box.querySelector('[data-a="del"]');
      if (del) del.onclick = async () => {
        if (!(await bConfirm(it.legacy ? "It's your verse note from the reader, so it will be removed there too." : "This can't be undone.", { title: "Delete this note?", okLabel: "Delete", danger: true }))) return;
        discard = true; FX.ui.onClose(null);
        if (it.legacy) { LEG.set(it.key, ""); const dd = load(); delete dd.legacyPage[it.key]; save(dd); }
        else { const dd = load(); dd.notes = dd.notes.filter(x => x.id !== it.id); save(dd); }
        toast("Note deleted"); backTo(pageId0);
      };
      const refBtn = box.querySelector(".nb-ref");
      if (refBtn && canJump) refBtn.onclick = () => { FX.ui.onClose(null); commit(true); jumpTo(it.bookIdx, it.chapter, it.verseNum || null); };
    });
  }

  function importData(src) {
    if (!src || typeof src !== "object") return;
    const d = load(); const pids = new Set(d.pages.map(p => p.id)); const nids = new Set(d.notes.map(n => n.id));
    (src.pages || []).forEach(p => { if (p && p.id && !pids.has(p.id)) { d.pages.push(p); pids.add(p.id); } });
    (src.notes || []).forEach(n => { if (n && n.id && !nids.has(n.id)) { d.notes.push(n); nids.add(n.id); } });
    Object.keys(src.legacyPage || {}).forEach(k => { if (!d.legacyPage[k]) d.legacyPage[k] = src.legacyPage[k]; });
    save(d);
  }

  window.BibleyNotes = { open, importData, _test: { load, save, pageItems, scan, pageText, KEY } };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(() => {
  "use strict";
  const F = window.BibleyFocus;
  let native = false;
  try { native = !!(F && typeof F.isSupported === "function" && F.isSupported()); } catch (e) { native = false; }
  if (!native) return;

  const ICON = '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".9" fill="currentColor"/></svg>';
  const ASK = "Allow Do Not Disturb access for Bibley";
  const parse = s => { if (s && typeof s === "object") return s; try { return JSON.parse(s) || {}; } catch (e) { return {}; } };
  const call = (fn, dflt) => { try { return typeof F[fn] === "function" ? F[fn]() : dflt; } catch (e) { return dflt; } };

  let on = false, access = true;
  const subs = new Set();
  function emit() {
    document.documentElement.classList.toggle("bf-on", on);
    subs.forEach(fn => { try { fn(get()); } catch (e) {} });
    bar(!!(on && !access && bar.wanted));
  }
  function get() { return { on, access, needsAccess: on && !access }; }
  function read(d) {
    if (d && typeof d === "object") {
      if (typeof d.on === "boolean") on = d.on;
      if (typeof d.access === "boolean") access = d.access;
    }
  }
  function sync() { on = !!call("isOn", false); access = !!call("hasAccess", true); emit(); }

  function enable(opts) {
    access = !!call("hasAccess", true);
    read(parse(call("enable", "{}")));
    on = true;
    if (!access) bar.wanted = !(opts && opts.quiet);
    emit();
  }
  function disable() { read(parse(call("disable", "{}"))); on = false; bar.wanted = false; emit(); }
  function set(v, opts) { if (v) enable(opts); else disable(); }
  function requestAccess() { call("requestAccess", false); }

  let barEl = null;
  function bar(show) {
    if (!show) { if (barEl) { barEl.remove(); barEl = null; } return; }
    if (barEl) return;
    barEl = document.createElement("div"); barEl.className = "bf-ask"; barEl.setAttribute("role", "status");
    barEl.innerHTML = ICON + "<span>" + ASK + '</span><button type="button" class="fx-btn small primary" data-bf="allow">Allow</button><button type="button" class="bf-x" data-bf="x" aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    barEl.querySelector('[data-bf="allow"]').onclick = requestAccess;
    barEl.querySelector('[data-bf="x"]').onclick = () => { bar.wanted = false; bar(false); };
    document.body.appendChild(barEl);
  }
  bar.wanted = false;

  window.addEventListener("bibley-focus-change", e => { read(parse(e && e.detail)); emit(); });
  window.addEventListener("bibley-focus-access", e => {
    const d = parse(e && e.detail);
    access = typeof d.access === "boolean" ? d.access : !!call("hasAccess", access);
    if (typeof d.on === "boolean") on = d.on;
    if (access && on && !(d.dnd === "applied" || d.dnd === "already_on" || d.dndByBibley || d.dndActive)) read(parse(call("enable", "{}")));
    if (access) bar.wanted = false;
    emit();
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });

  window.BibleyFocusUI = { supported: true, icon: ICON, ask: ASK, get, set, enable, disable, requestAccess, sync,
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); } };
  sync();
})();

(() => {
  "use strict";
  if (window.BibleyWidgetData) return;
  const NAT = () => { const n = window.BibleyDeviceNative; return n && typeof n.setWidgetData === "function" ? n : null; };
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); if (v == null) return d; if (Array.isArray(d)) return Array.isArray(v) ? v.filter(x => x != null) : d; if (d && typeof d === "object" && (typeof v !== "object" || Array.isArray(v))) return d; return v; } catch (e) { return d; } };

  function base() {
    const FX = window.BibleyFX, C = window.BibleyCore, o = { cont: "", streak: 0, plan: "", planDay: 0, planTotal: 0, planPct: 0 };
    try { const p = load("bible_last_pos_v1", null); if (p && C && C.BOOKS[p.bookIdx]) o.cont = FX.ui.refOf(p.bookIdx, p.chapter); } catch (e) {}
    try { const s = FX._test.streak(); o.streak = s.n || 0; o.streakToday = !!s.today; } catch (e) {}
    try { const pl = FX.plan(); if (pl) { o.plan = pl.name; o.planDay = pl.day; o.planTotal = pl.total; o.planPct = pl.pct; } } catch (e) {}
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
    try { const F = window.BibleyFasting; const a = F && F.active(); o.fast = a ? { kind: a.kind || "", start: a.start, goal: a.goal || 0, hours: Math.floor((Date.now() - a.start) / 3600e3) } : null; } catch (e) {}
    try { const M = window.BibleyMemVerse; if (M && (!M.enabled || M.enabled())) { const s = M.stats(); o.mem = { due: s.due | 0, total: s.total | 0 }; o.memDue = s.due | 0; } } catch (e) {}
    o.seasonName = o.season ? o.season.name : ""; o.seasonColor = o.season ? o.season.color : "";
    o.fastRunning = o.fast ? 1 : 0; o.fastHours = o.fast ? o.fast.hours : 0;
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
      try { ["BibleyFasting", "BibleyCalendar"].forEach(k => { const m = window[k]; if (m && m.store && m.store.on) m.store.on(() => send()); }); } catch (e) {}
      window.addEventListener("bibley-memverses", () => send());
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send(true); });
      setInterval(() => send(), 15 * 60e3);
      send();
    };
    setTimeout(hook, 1200);
  }
  window.BibleyWidgetData = { payload, extras, send, _test: { base } };
})();

(() => {
  "use strict";
  if (window.BibleyDevice) return;
  const FX = window.BibleyFX, C = window.BibleyCore;
  if (!FX || !C) { console.warn("Bibley device: features missing"); return; }
  const NAT = (window.BibleyDeviceNative && typeof window.BibleyDeviceNative.state === "function") ? window.BibleyDeviceNative : null;
  const { h, esc, toast, openSheet, closeSheet } = FX.ui;
  const K_DEV = "bibley_device_v1", K_FOCUS = "bibley_focus_v1", K_POS = "bible_last_pos_v1";
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); if (v == null) return d; if (Array.isArray(d)) return Array.isArray(v) ? v.filter(x => x != null) : d; if (d && typeof d === "object" && (typeof v !== "object" || Array.isArray(v))) return d; return v; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const dev = () => Object.assign({ minutes: 20, chime: true, dnd: true, dndExplained: false }, load(K_DEV, {}));
  const setDev = (k, v) => { const d = dev(); d[k] = v; save(K_DEV, d); };
  const nstate = () => { if (!NAT) return {}; try { return JSON.parse(NAT.state()) || {}; } catch { return {}; } };
  const pad = n => String(n).padStart(2, "0");
  const toHM = m => pad(Math.floor(m / 60)) + ":" + pad(m % 60);
  const fromHM = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ""); return m ? (+m[1]) * 60 + (+m[2]) : 0; };
  const nice = m => { const d = new Date(); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
  const S = (p, w) => '<svg class="ui-ic" viewBox="0 0 24 24" width="' + (w || 20) + '" height="' + (w || 20) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + p + "</svg>";
  const IC = {
    moon: S('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
    grid: S('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
    bell: S('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    bellOff: S('<path d="M8.6 5.6A6 6 0 0 1 18 11v4M6 11v5.5L4.5 18H16"/><path d="M10 20.5a2 2 0 0 0 4 0"/><path d="M3.5 3.5l17 17"/>'),
    phone: S('<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/>'),
    chev: S('<path d="M9.5 6l6 6-6 6"/>', 18),
    sun: S('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>', 16),
    book: S('<path d="M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z"/><path d="M12 6.5v14"/>'),
    notes: S('<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M6 3v18"/><path d="M10 8h6M10 12h6M10 16h4"/>'),
    flame: S('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>', 14),
    x: S('<path d="M6 6l12 12M18 6L6 18"/>'),
    check: S('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16),
    info: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.4"/>', 16)
  };
  const BE_STILL = { t: "Be still, and know that I am God.", r: "Psalm 46:10" };
  const APP_ONLY = '<span class="dv-apponly">' + IC.phone + "Available in the Android app</span>";

  const PUSH_KEY = "BCHMTIZQJiXZFoXckXjYJzJFCqCnbM1EXEYbpon1pcf0VM-MjCX8zkrf7-o6mR29-AasFKBRO6w4izZckO4NaPc";
  const K_PUSH = "bibley_push_v1";
  const WRAPPED = !!(NAT || window.AndroidApp);
  const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = () => { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch { return false; } };
  function pushState() {
    if (WRAPPED) return "app";
    if (IOS && !standalone()) return "install";
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
    if (Notification.permission === "denied") return "denied";
    return "ok";
  }
  const PUSH_NOTE = { install: "Add Bibley to your Home Screen first", unsupported: "Not available in this browser", denied: "Notifications are blocked for Bibley in your browser settings", ok: "Today's verse once a day" };
  const pushPrefs = () => Object.assign({ on: false, time: "07:00", synced: "" }, load(K_PUSH, {}));
  const savePush = p => { try { localStorage.setItem(K_PUSH, JSON.stringify(p)); } catch {} };
  const keyBytes = s => { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
  const today = () => { const x = new Date(); return x.getFullYear() + "-" + pad(x.getMonth() + 1) + "-" + pad(x.getDate()); };
  async function pushSend(sub, time) {
    const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || "UTC";
    const r = await window.BibleyAPI.pushSubscribe({}, { subscription: sub.toJSON(), time, tz });
    if (!r.ok) throw new Error("server");
  }
  async function pushOn(time) {
    const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (perm !== "granted") throw new Error(perm === "denied" ? "denied" : "dismissed");
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUSH_KEY) });
    await pushSend(sub, time);
  }
  async function pushOff() {
    try {
      const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription();
      if (!sub) return;
      try { await window.BibleyAPI.pushUnsubscribe({}, { endpoint: sub.endpoint }); } catch {}
      await sub.unsubscribe();
    } catch {}
  }
  async function pushSync() {
    const p = pushPrefs();
    if (!p.on || pushState() !== "ok" || Notification.permission !== "granted" || p.synced === today()) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUSH_KEY) });
      await pushSend(sub, p.time); savePush(Object.assign(p, { synced: today() }));
    } catch {}
  }
  function pushSection() {
    const st = pushState(), p = pushPrefs(), on = p.on && st === "ok";
    return row(IC.bell, "Daily verse", PUSH_NOTE[st], sw("webpush", on, st !== "ok")) +
      '<div class="dv-times one' + (on ? "" : " off") + '" data-g="wp"><label>At<input type="time" class="fx-input" data-t="wpt" value="' + esc(p.time) + '"></label></div>';
  }
  async function pushToggle(inp, el) {
    const t = el.querySelector('[data-t="wpt"]'), g = el.querySelector('[data-g="wp"]'), time = (t && t.value) || "07:00";
    if (inp.checked) {
      inp.disabled = true;
      try { await pushOn(time); savePush({ on: true, time, synced: today() }); g.classList.remove("off"); toast("Daily verse at " + nice(fromHM(time))); }
      catch (e) {
        inp.checked = false; savePush(Object.assign(pushPrefs(), { on: false }));
        toast(e.message === "denied" ? "Notifications are blocked for Bibley in your browser settings" : e.message === "dismissed" ? "Notifications were not allowed" : "Couldn't turn on the daily verse. Try again.");
      }
      inp.disabled = false;
    } else { savePush({ on: false, time, synced: "" }); g.classList.add("off"); pushOff(); toast("Daily verse off"); }
  }
  async function pushTime(inp) {
    const p = pushPrefs(), time = inp.value || "07:00";
    savePush(Object.assign(p, { time }));
    if (!p.on || Notification.permission !== "granted") return;
    try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) { await pushSend(sub, time); savePush(Object.assign(pushPrefs(), { synced: today() })); toast("Daily verse at " + nice(fromHM(time))); } } catch { toast("Couldn't save the time. Try again."); }
  }

  function votdRef() { try { return FX._test.votdRef(); } catch { return "John 3:16"; } }
  async function votd() {
    const ref = votdRef();
    try {
      const st = load("bibley_votd_v1", {}); const day = new Date(); const ds = day.getFullYear() + "-" + pad(day.getMonth() + 1) + "-" + pad(day.getDate());
      const k = Object.keys(st).find(x => x.startsWith(ds)); if (k && st[k] && st[k].text) return st[k];
    } catch {}
    for (const ver of [C.panes && C.panes.a ? C.panes.a.version : "web", "web", "kjv"]) {
      try { const t = String(await C.fetchVerseText(ref, ver) || "").replace(/\s+/g, " ").trim(); if (t) return { ref, text: t, version: ver }; } catch {}
    }
    return { ref, text: "", version: "" };
  }
  function parseRef(ref) {
    const m = /^(.+?)\s+(\d+)(?::(\d+))?/.exec(ref || ""); if (!m) return null;
    const b = C.BOOKS.findIndex(x => x[0] === m[1] || x[1] === m[1] || (m[1] === "Psalm" && x[0] === "Psalms"));
    return b < 0 ? null : { b, c: +m[2], v: m[3] ? +m[3] : 0 };
  }
  function openRef(ref) {
    const p = parseRef(ref); if (!p) return;
    try { closeSheet(); } catch {}
    if (p.v) FX.jumpToVerse(p.b, p.c, p.v); else C.goTo(p.b, p.c);
  }

  const sw = (id, on, dis) => '<label class="dv-sw' + (dis ? " dis" : "") + '"><input type="checkbox" data-k="' + id + '"' + (on ? " checked" : "") + (dis ? " disabled" : "") + '><span></span></label>';
  function row(icon, title, sub, right) {
    return '<div class="dv-line"><span class="dv-ic">' + icon + '</span><span class="dv-t">' + esc(title) + (sub ? "<small>" + sub + "</small>" : "") + "</span>" + (right || "") + "</div>";
  }

  function summary() {
    if (!NAT) { const p = pushPrefs(); return { w: "Verse of the Day, Quick actions", n: !WRAPPED && p.on ? "Daily verse at " + nice(fromHM(p.time)) : "Daily verse, quiet hours and pause", f: "Do not disturb my relationship with God" }; }
    const s = nstate(); const f = s.focus || {};
    const n = s.paused ? "All paused" : s.quietOn ? "Quiet " + nice(s.quietStart) + " \u2013 " + nice(s.quietEnd) : "Quiet hours off";
    const wc = s.widgets ? (s.widgets.verse || 0) + (s.widgets.quick || 0) : 0;
    return { w: wc ? wc + " on your home screen" : "Verse of the Day, Quick actions", n, f: f.active ? "In session now" : "Do not disturb my relationship with God" };
  }
  function mountSettings(slot) {
    if (!slot) return;
    const s = summary();
    slot.innerHTML = '<div class="dv-sec"><div class="dv-sec-h">Device</div><div class="dv-list">' +
      (NAT ? '<button type="button" class="dv-row" data-a="widgets"><span class="dv-ic">' + IC.grid + '</span><span class="dv-t">Home-screen widgets<small>' + esc(s.w) + "</small></span>" + IC.chev + "</button>" : "") +
      '<button type="button" class="dv-row" data-a="notif"><span class="dv-ic">' + IC.bellOff + '</span><span class="dv-t">Notifications<small>' + esc(s.n) + "</small></span>" + IC.chev + "</button>" +
      '<button type="button" class="dv-row" data-a="focus"><span class="dv-ic">' + IC.moon + '</span><span class="dv-t">Time with God<small>' + esc(s.f) + "</small></span>" + IC.chev + "</button>" +
      "</div></div>";
    slot.querySelectorAll(".dv-row").forEach(b => b.onclick = () => deviceSheet(b.dataset.a));
  }

  function widgetMock(kind) {
    if (kind === "verse") return '<div class="dv-wmock v"><div class="dv-wm-eb">' + IC.sun + 'Verse of the day</div><div class="dv-wm-tx" data-votd>&nbsp;</div><div class="dv-wm-ref" data-votdref>' + esc(votdRef()) + " \u00b7 WEB</div></div>";
    const pos = lastPosLabel(), st = streakN();
    return '<div class="dv-wmock q"><div class="dv-wm-h"><b>Bibley</b><span>' + IC.flame + (st ? st + "-day streak" : "Today") + '</span></div><div class="dv-wm-cont">' + IC.book + '<span>Continue reading<small>' + esc(pos || "Open the reader") + '</small></span></div><div class="dv-wm-btns"><span>' + IC.sun + "Today</span><span>" + IC.notes + "Notes</span><span>" + IC.moon + "Time with God</span></div></div>";
  }
  function deviceSheet(focusOn) {
    openSheet("device", "Device", body => {
      const s = nstate(), d = dev();
      const notifOff = NAT && s.notifAllowed === false;
      const el = h('<div class="dv-sheet">' +
        '<section class="fx-card dv-card" id="dv-widgets"><div class="fx-eyebrow dv-eb">' + IC.grid + 'Home-screen widgets</div>' +
        '<div class="dv-wgrid"><div class="dv-wcol">' + widgetMock("verse") + '<div class="dv-wname">Verse of the Day</div><button type="button" class="fx-btn small block" data-pin="verse"' + (NAT ? "" : " disabled") + ">Add to home screen</button></div>" +
        '<div class="dv-wcol">' + widgetMock("quick") + '<div class="dv-wname">Bibley Quick</div><button type="button" class="fx-btn small block" data-pin="quick"' + (NAT ? "" : " disabled") + ">Add to home screen</button></div></div>" +
        (NAT ? "" : '<p class="dv-hint">' + APP_ONLY + "</p>") +
        "</section>" +
        '<section class="fx-card dv-card" id="dv-notif"><div class="fx-eyebrow dv-eb">' + IC.bellOff + "Notifications</div>" +
        (notifOff ? '<div class="dv-warn"><span>Notifications are turned off for Bibley in your phone settings.</span><button type="button" class="fx-btn small" data-a="nset">Open settings</button></div>' : "") +
        (WRAPPED ? "" : pushSection()) +
        row(IC.bellOff, "Pause all Bibley notifications", "Nothing from Bibley until you turn this off", sw("paused", s.paused, !NAT)) +
        row(IC.moon, "Quiet hours", "Bibley notifications arrive silently, no sound or pop-up", sw("quietOn", s.quietOn, !NAT)) +
        '<div class="dv-times' + (s.quietOn ? "" : " off") + '" data-g="quiet"><label>From<input type="time" class="fx-input" data-t="qs" value="' + toHM(s.quietStart != null ? s.quietStart : 1320) + '"' + (NAT ? "" : " disabled") + '></label><label>To<input type="time" class="fx-input" data-t="qe" value="' + toHM(s.quietEnd != null ? s.quietEnd : 420) + '"' + (NAT ? "" : " disabled") + "></label></div>" +
        (WRAPPED ? (row(IC.bell, "Daily verse notification", "Today's verse once a day, silent in quiet hours", sw("reminderOn", s.reminderOn, !NAT)) +
        '<div class="dv-times one' + (s.reminderOn ? "" : " off") + '" data-g="rem"><label>At<input type="time" class="fx-input" data-t="rt" value="' + toHM(s.reminderTime != null ? s.reminderTime : 420) + '"' + (NAT ? "" : " disabled") + "></label></div>") : "") +
        (NAT ? "" : '<p class="dv-hint">' + APP_ONLY + "</p>") +
        "</section>" +
        '<section class="fx-card dv-card" id="dv-focus"><div class="fx-eyebrow dv-eb">' + IC.moon + "Time with God</div>" +
        '<div class="dv-ftitle">Do not disturb my relationship with God</div>' +
        '<p class="fx-muted dv-p">Today\'s verse and a prayer timer, in a calm screen.</p>' +
        row(IC.phone, "Phone Do Not Disturb", NAT ? (s.dndAccess ? '<span class="dv-ok">' + IC.check + "Allowed</span>" : "Needs a one-time permission") : "Silences calls and other apps too", NAT ? (s.dndAccess ? sw("dnd", d.dnd, false) : '<button type="button" class="fx-btn small" data-a="grant">Allow</button>') : sw("dnd", false, true)) +
        (NAT ? "" : '<p class="dv-hint">' + APP_ONLY + "</p>") +
        '<button type="button" class="fx-btn primary block dv-start" data-a="focus">' + IC.moon + (session() ? "Return to Time with God" : "Start Time with God") + "</button>" +
        "</section></div>");
      if (!NAT) { const w = el.querySelector("#dv-widgets"); if (w) w.remove(); }
      body.append(el);
      votd().then(v => { const t = el.querySelector("[data-votd]"); if (t && v.text) t.textContent = "\u201c" + v.text + "\u201d"; });
      el.querySelectorAll("[data-pin]").forEach(b => b.onclick = () => pin(b.dataset.pin));
      const nb = el.querySelector('[data-a="nset"]'); if (nb) nb.onclick = () => { try { NAT.openNotificationSettings(); } catch {} };
      const gb = el.querySelector('[data-a="grant"]'); if (gb) gb.onclick = () => explainDnd(() => deviceSheet("focus"));
      el.querySelector('[data-a="focus"]').onclick = () => openFocus();
      const q = () => { const qs = el.querySelector('[data-t="qs"]'), qe = el.querySelector('[data-t="qe"]'); return [fromHM(qs.value), fromHM(qe.value)]; };
      el.querySelectorAll(".dv-sw input").forEach(inp => inp.onchange = () => {
        const k = inp.dataset.k, on = inp.checked;
        if (k === "dnd") { setDev("dnd", on); return; }
        if (k === "webpush") { pushToggle(inp, el); return; }
        if (!NAT) return;
        try {
          if (k === "paused") { NAT.setPaused(on); toast(on ? "Bibley notifications paused" : "Bibley notifications back on"); }
          if (k === "quietOn") { const [a, b] = q(); NAT.setQuiet(on, a, b); el.querySelector('[data-g="quiet"]').classList.toggle("off", !on); }
          if (k === "reminderOn") {
            NAT.setReminder(on, fromHM(el.querySelector('[data-t="rt"]').value)); el.querySelector('[data-g="rem"]').classList.toggle("off", !on);
            if (on) { try { if (window.AndroidApp && AndroidApp.notifPermission && AndroidApp.notifPermission() !== "granted") AndroidApp.requestNotifPermission(); } catch {} toast("Daily verse at " + nice(fromHM(el.querySelector('[data-t="rt"]').value))); }
          }
        } catch {}
      });
      el.querySelectorAll('input[type="time"]').forEach(inp => inp.onchange = () => {
        if (inp.dataset.t === "wpt") { pushTime(inp); return; }
        if (!NAT) return;
        try {
          if (inp.dataset.t === "rt") NAT.setReminder(el.querySelector('[data-k="reminderOn"]').checked, fromHM(inp.value));
          else { const [a, b] = q(); NAT.setQuiet(el.querySelector('[data-k="quietOn"]').checked, a, b); }
        } catch {}
      });
      if (focusOn) { const t = el.querySelector("#dv-" + focusOn); if (t && focusOn !== "widgets") setTimeout(() => t.scrollIntoView({ block: "start", behavior: "instant" }), 30); }
    });
  }
  function pin(kind) {
    if (!NAT) { toast("Widgets are available in the Android app"); return; }
    let r = "error"; try { r = NAT.pinWidget(kind); } catch {}
    if (r === "requested") toast("Check your home screen to place it");
    else toast("Long-press your home screen, tap Widgets, then find Bibley", 4200);
  }
  function explainDnd(after) {
    const d = dev();
    const wrap = h('<div class="dv-modal-wrap" role="dialog" aria-modal="true"><div class="dv-modal">' +
      '<div class="fx-eyebrow dv-eb">' + IC.phone + "Phone Do Not Disturb</div>" +
      "<h3>Let Bibley turn on Do Not Disturb</h3>" +
      "<p>So nothing interrupts your Time with God, Bibley can switch on your phone's Do Not Disturb when you start a session and switch it back off when it ends.</p>" +
      "<p>Android asks you to allow this once. On the next screen, find <b>Bibley</b>, turn it on, then come back.</p>" +
      '<div class="fx-row dv-mrow"><button type="button" class="fx-btn" data-a="no">Not now</button><button type="button" class="fx-btn primary" data-a="go">Open settings</button></div></div></div>');
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.onclick = e => { if (e.target === wrap) close(); };
    wrap.querySelector('[data-a="no"]').onclick = close;
    wrap.querySelector('[data-a="go"]').onclick = () => {
      setDev("dndExplained", true); close();
      try { NAT.openDndAccess(); } catch {}
      const back = () => { if (document.visibilityState === "visible") { document.removeEventListener("visibilitychange", back); if (after) setTimeout(after, 250); } };
      document.addEventListener("visibilitychange", back);
    };
    void d;
  }

  function webSession() { const s = load(K_FOCUS, null); return s && s.endAt > Date.now() ? s : null; }
  function session() {
    if (NAT) { const f = nstate().focus || {}; return f.active ? { endAt: f.endAt, startAt: f.startAt, minutes: f.minutes, chime: f.chime, dnd: !!f.dndApplied, native: true } : null; }
    return webSession();
  }
  let fv = null, tick = null, endedShown = false;
  function chime() {
    try {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      const ac = new A(); const t0 = ac.currentTime;
      [[528, 0], [660, 0.9], [792, 1.8]].forEach(([f, at]) => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.09, t0 + at + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 2.6);
        o.connect(g).connect(ac.destination); o.start(t0 + at); o.stop(t0 + at + 2.7);
      });
      setTimeout(() => { try { ac.close(); } catch {} }, 5000);
    } catch {}
  }
  let popGuard = 0;
  function openFocus() {
    if (document.querySelector(".fx-sheet.open")) { popGuard = Date.now() + 700; try { closeSheet(); } catch {} setTimeout(showFocus, 350); return; }
    showFocus();
  }
  function showFocus() {
    if (!fv) {
      fv = h('<div class="dv-focus" role="dialog" aria-modal="true" aria-label="Time with God"><div class="dv-fx-in"></div></div>');
      document.body.appendChild(fv);
    }
    fv.classList.add("open"); document.documentElement.classList.add("dv-focus-open");
    try { history.pushState({ bibleyFocus: 1 }, ""); } catch {}
    render();
  }
  function hideFocus(fromPop) {
    if (!fv) return; clearInterval(tick); tick = null;
    fv.classList.remove("open"); document.documentElement.classList.remove("dv-focus-open");
    if (!fromPop) { try { if (history.state && history.state.bibleyFocus) history.back(); } catch {} }
    refreshSlots();
  }
  window.addEventListener("popstate", () => { if (Date.now() < popGuard) return; if (fv && fv.classList.contains("open")) hideFocus(true); });
  function render() {
    const box = fv.querySelector(".dv-fx-in"); clearInterval(tick); tick = null;
    const s = session();
    if (s) return renderRunning(box, s);
    if (endedShown) return;
    const d = dev(), ns = nstate();
    const presets = [10, 20, 30, 60]; const custom = !presets.includes(d.minutes);
    box.innerHTML = '<button type="button" class="dv-fx-x" aria-label="Close">' + IC.x + "</button>" +
      '<div class="dv-fx-head"><div class="fx-eyebrow dv-eb">' + IC.moon + 'Time with God</div><h2>Do not disturb my relationship with God</h2></div>' +
      '<div class="dv-fx-verse"><div class="dv-fx-vt" data-v>&nbsp;</div><div class="dv-fx-vr"><span data-vr>' + esc(votdRef()) + '</span><button type="button" class="dv-link" data-a="read">' + IC.book + "Read in context</button></div></div>" +
      '<div class="dv-fx-lab">Prayer timer</div>' +
      '<div class="fx-seg dv-presets">' + presets.map(m => '<button type="button" data-m="' + m + '" class="' + (d.minutes === m ? "on" : "") + '">' + m + " min</button>").join("") + '<button type="button" data-m="c" class="' + (custom ? "on" : "") + '">Custom</button></div>' +
      '<div class="dv-custom' + (custom ? "" : " off") + '"><input type="number" inputmode="numeric" min="1" max="240" class="fx-input" value="' + (custom ? d.minutes : 45) + '" aria-label="Minutes"><span>minutes</span></div>' +
      '<div class="dv-fx-opts">' +
      row(IC.bell, "Gentle chime at the end", "", sw("chime", d.chime, false)) +
      row(IC.phone, "Phone Do Not Disturb", NAT ? (ns.dndAccess ? "On for the session, then back to normal" : "Needs a one-time permission") : "Available in the Android app",
        NAT ? (ns.dndAccess ? sw("dnd", d.dnd, false) : '<button type="button" class="fx-btn small" data-a="grant">Allow</button>') : sw("dnd", false, true)) +
      "</div>" +
      '<p class="dv-fx-note">' + IC.bellOff + "<span>Bibley's own notifications are muted while you pray.</span></p>" +
      '<button type="button" class="fx-btn primary block dv-fx-go" data-a="start">Begin</button>';
    votd().then(v => { const t = box.querySelector("[data-v]"); if (t) t.textContent = v.text ? "\u201c" + v.text + "\u201d" : "\u201c" + BE_STILL.t + "\u201d"; if (!v.text) box.querySelector("[data-vr]").textContent = BE_STILL.r; });
    box.querySelector(".dv-fx-x").onclick = () => hideFocus();
    box.querySelector('[data-a="read"]').onclick = () => { const r = box.querySelector("[data-vr]").textContent; hideFocus(); setTimeout(() => openRef(r), 60); };
    box.querySelectorAll(".dv-presets button").forEach(b => b.onclick = () => {
      box.querySelectorAll(".dv-presets button").forEach(x => x.classList.toggle("on", x === b));
      const c = b.dataset.m === "c"; box.querySelector(".dv-custom").classList.toggle("off", !c);
      if (!c) setDev("minutes", +b.dataset.m); else { const i = box.querySelector(".dv-custom input"); i.focus(); setDev("minutes", Math.max(1, Math.min(240, +i.value || 45))); }
    });
    box.querySelector(".dv-custom input").oninput = e => { const v = Math.max(1, Math.min(240, Math.round(+e.target.value || 0))); if (v) setDev("minutes", v); };
    box.querySelectorAll(".dv-sw input").forEach(i => i.onchange = () => setDev(i.dataset.k, i.checked));
    const g = box.querySelector('[data-a="grant"]'); if (g) g.onclick = () => explainDnd(() => { if (fv && fv.classList.contains("open")) render(); });
    box.querySelector('[data-a="start"]').onclick = start;
  }
  function start() {
    const d = dev(); const mins = Math.max(1, Math.min(240, Math.round(d.minutes || 20)));
    let s = null;
    if (NAT) {
      try { const r = JSON.parse(NAT.startFocus(mins, !!d.dnd, !!d.chime)); if (r && r.endAt) s = { endAt: r.endAt, startAt: r.startAt, minutes: r.minutes, chime: r.chime, dnd: !!r.dndApplied, native: true }; } catch {}
      if (s && d.dnd && !s.dnd && nstate().dndAccess) toast("Your phone was already in Do Not Disturb", 3000);
    }
    if (!s) s = { endAt: Date.now() + mins * 60000, startAt: Date.now(), minutes: mins, chime: !!d.chime, dnd: false };
    save(K_FOCUS, { endAt: s.endAt, startAt: s.startAt, minutes: s.minutes, chime: s.chime });
    endedShown = false;
    renderRunning(fv.querySelector(".dv-fx-in"), s);
    refreshSlots();
  }
  function stop(completed) {
    if (NAT) { try { NAT.stopFocus(!!completed); } catch {} }
    const s = load(K_FOCUS, null); save(K_FOCUS, null);
    return s;
  }
  function renderRunning(box, s) {
    const R = 104, CIRC = 2 * Math.PI * R;
    box.innerHTML = '<button type="button" class="dv-fx-x" aria-label="Hide (the session keeps going)">' + IC.x + "</button>" +
      '<div class="dv-fx-head center"><div class="fx-eyebrow dv-eb">' + IC.moon + "Time with God</div></div>" +
      '<div class="dv-ring"><svg viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="' + R + '" class="tr"/><circle cx="120" cy="120" r="' + R + '" class="pr" stroke-dasharray="' + CIRC.toFixed(1) + '" stroke-dashoffset="0" transform="rotate(-90 120 120)"/></svg>' +
      '<div class="dv-ring-c"><div class="dv-time" data-t>--:--</div><div class="dv-time-l">remaining</div></div></div>' +
      '<div class="dv-status">' + (s.dnd ? IC.phone + "<span>Phone Do Not Disturb is on</span>" : IC.bellOff + "<span>Bibley notifications are muted</span>") + "</div>" +
      '<div class="dv-fx-verse soft"><div class="dv-fx-vt" data-v>\u201c' + esc(BE_STILL.t) + '\u201d</div><div class="dv-fx-vr"><span data-vr>' + esc(BE_STILL.r) + "</span></div></div>" +
      '<button type="button" class="fx-btn block dv-fx-end" data-a="end">End session</button>';
    votd().then(v => { if (!v.text) return; const t = box.querySelector("[data-v]"), r = box.querySelector("[data-vr]"); if (t) t.textContent = "\u201c" + v.text + "\u201d"; if (r) r.textContent = v.ref; });
    box.querySelector(".dv-fx-x").onclick = () => hideFocus();
    box.querySelector('[data-a="end"]').onclick = () => { const old = stop(false); renderDone(box, old, false); };
    const tEl = box.querySelector("[data-t]"), pr = box.querySelector(".pr");
    const total = Math.max(60000, (s.endAt - (s.startAt || (s.endAt - s.minutes * 60000))));
    const step = () => {
      const left = s.endAt - Date.now();
      if (left <= 0) { clearInterval(tick); tick = null; const old = stop(true); if (s.chime) chime(); renderDone(box, old || s, true); return; }
      const sec = Math.ceil(left / 1000), m = Math.floor(sec / 60);
      tEl.textContent = (m >= 60 ? Math.floor(m / 60) + ":" + pad(m % 60) : m) + ":" + pad(sec % 60);
      pr.setAttribute("stroke-dashoffset", (CIRC * (1 - left / total)).toFixed(1));
    };
    step(); tick = setInterval(step, 1000);
  }
  function renderDone(box, s, completed) {
    endedShown = true;
    const mins = s ? Math.round((Math.min(Date.now(), s.endAt) - (s.startAt || Date.now())) / 60000) : 0;
    box.innerHTML = '<div class="dv-done"><div class="dv-done-ic">' + IC.check + "</div><h2>" + (completed ? "Amen." : "Session ended") + "</h2>" +
      "<p>" + (mins ? "You spent " + mins + " minute" + (mins === 1 ? "" : "s") + " with God." : "") + (NAT ? " Your phone is back to normal." : "") + "</p>" +
      '<p class="dv-fx-vt small">\u201cThe Lord bless you, and keep you.\u201d <span>Numbers 6:24</span></p>' +
      '<button type="button" class="fx-btn primary block" data-a="ok">Done</button></div>';
    box.querySelector('[data-a="ok"]').onclick = () => { endedShown = false; hideFocus(); };
    refreshSlots();
  }

  function renderToday(slot) {
    if (!slot) return;
    const s = session();
    const left = s ? Math.max(1, Math.ceil((s.endAt - Date.now()) / 60000)) : 0;
    slot.innerHTML = '<button type="button" class="dv-today' + (s ? " on" : "") + '"><span class="dv-ic">' + IC.moon + '</span><span class="dv-t">Time with God<small>' + (s ? left + " min left \u00b7 tap to return" : "Do not disturb my relationship with God") + '</small></span><span class="dv-today-b">' + (s ? "Open" : "Start") + "</span></button>";
    slot.querySelector("button").onclick = () => openFocus();
  }
  function refreshSlots() {
    document.querySelectorAll(".dv-today-slot").forEach(renderToday);
    document.querySelectorAll(".dv-settings-slot").forEach(mountSettings);
  }

  function lastPosLabel() { const p = load(K_POS, null); try { return p && C.BOOKS[p.bookIdx] ? FX.ui.refOf(p.bookIdx, p.chapter) : ""; } catch { return ""; } }
  function streakN() { try { return FX._test.streak().n || 0; } catch { return 0; } }
  function pushWidgetData() { if (!NAT) return; try { if (window.BibleyWidgetData && window.BibleyWidgetData.send(true)) return; NAT.setWidgetData(JSON.stringify({ cont: lastPosLabel(), streak: streakN() })); } catch {} }
  function pullAction() {
    if (!NAT) return;
    let a = ""; try { a = NAT.takeAction(); } catch {}
    if (!a) return;
    runAction(a);
  }
  function runAction(a) {
    if (a === "focus") openFocus();
    // Closing Time with God steps back in history, which would also close a sheet opened right away. Wait for it first.
    else if (fv && fv.classList.contains("open")) { hideFocus(); setTimeout(() => runAction(a), 350); }
    else if (a === "streak") { hideFocus(); FX.open.plans(); }
    else if (a === "votd") { hideFocus(); openRef(votdRef()); }
    else if (a === "today") { hideFocus(); FX.open.today(); }
    else if (a === "notes") { hideFocus(); try { closeSheet(); } catch {} if (window.BibleyStudyNB) window.BibleyStudyNB.open(); else if (window.BibleyNotes) window.BibleyNotes.open(); }
    else if (a === "continue") { hideFocus(); try { closeSheet(); } catch {} const p = load(K_POS, null); if (p && C.BOOKS[p.bookIdx]) C.goTo(p.bookIdx, p.chapter); }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") pushWidgetData();
    else { setTimeout(pullAction, 120); if (fv && fv.classList.contains("open")) render(); refreshSlots(); }
  });

  function openFromLink() {
    let ref = ""; try { ref = new URLSearchParams(location.search).get("verse") || ""; } catch {}
    if (!ref) return;
    try { const u = new URL(location.href); u.searchParams.delete("verse"); u.searchParams.delete("from"); history.replaceState(null, "", u.pathname + u.search + u.hash); } catch {}
    setTimeout(() => openRef(ref), 500);
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.type === "bibley-open-verse" && e.data.ref) openRef(e.data.ref); });
  openFromLink();
  setTimeout(pushSync, 3000);

  async function setReminderTime(hm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm || "")); if (!m || +m[1] > 23 || +m[2] > 59) return { ok: false, note: "bad_time" };
    const time = pad(+m[1]) + ":" + m[2], mins = fromHM(time);
    if (NAT) {
      try { NAT.setReminder(true, mins); try { if (window.AndroidApp && AndroidApp.notifPermission && AndroidApp.notifPermission() !== "granted") AndroidApp.requestNotifPermission(); } catch {} return { ok: true, on: true, time, nice: nice(mins) }; }
      catch { return { ok: false, note: "native_error" }; }
    }
    if (WRAPPED) return { ok: false, note: "app_update" };
    const p = pushPrefs(); savePush(Object.assign(p, { time }));
    const st = pushState();
    if (st !== "ok") return { ok: true, on: false, time, nice: nice(mins), note: st };
    try {
      if (p.on && Notification.permission === "granted") { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) await pushSend(sub, time); else await pushOn(time); }
      else await pushOn(time);
      savePush({ on: true, time, synced: today() });
      return { ok: true, on: true, time, nice: nice(mins) };
    } catch (e) { return { ok: true, on: false, time, nice: nice(mins), note: e && e.message === "denied" ? "denied" : "not_allowed" }; }
  }
  const reminderInfo = () => { if (NAT) { const s = nstate(); return { on: !!s.reminderOn, time: s.reminderTime != null ? pad(Math.floor(s.reminderTime / 60)) + ":" + pad(s.reminderTime % 60) : "07:00" }; } const p = pushPrefs(); return { on: !!p.on, time: p.time }; };
  window.BibleyDevice = { run: runAction, setReminderTime, reminderInfo, mountSettings, renderToday, openFocus, deviceSheet, pullAction, refresh: refreshSlots, hasNative: !!NAT, _test: { session, stop, votd } };
  if (!NAT) document.documentElement.classList.add("dv-web");
  refreshSlots();
  setTimeout(() => { pushWidgetData(); pullAction(); }, 900);
  if (webSession() && !NAT) refreshSlots();
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(() => {
  "use strict";
  const FX = window.BibleyFX, C = window.BibleyCore;
  if (!FX || !C) return;
  const K_SET = "bibley_settings_v2", K_FLAGS = "bibley_flags_v1";
  const APP_VER = "1.9", WEB_VER = "10.10.20";
  const ui = FX.ui, esc = ui.esc, toast = ui.toast;
  // saved data of the wrong shape (damaged or hand-edited) counts as missing, so one bad key can't stop the app opening
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); if (v == null) return d; if (Array.isArray(d)) return Array.isArray(v) ? v.filter(x => x != null) : d; if (d && typeof d === "object" && (typeof v !== "object" || Array.isArray(v))) return d; return v; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { toast("Couldn't save: storage is full"); return false; } };
  const NAT = window.BibleyDeviceNative || null;
  const de = document.documentElement;

  const LOG = [];
  const logp = (lvl, msg) => { LOG.push(new Date().toISOString().slice(11, 19) + " " + lvl + " " + String(msg).slice(0, 300)); if (LOG.length > 200) LOG.shift(); };
  window.addEventListener("error", e => logp("error", (e.message || "") + " @" + (e.filename || "").split("/").pop() + ":" + (e.lineno || "")));
  window.addEventListener("unhandledrejection", e => logp("reject", e.reason && (e.reason.message || e.reason)));
  logp("info", "Settings module loaded (" + WEB_VER + ")");

  const sv = (d, extra) => '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"' + (extra || "") + ">" + d + "</svg>";
  const BX_IC = {
    map: '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/></svg>',
    time: '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5v17"/><circle cx="12" cy="7" r="1.8"/><circle cx="12" cy="13" r="1.8"/><circle cx="12" cy="19" r="1.4"/><path d="M14 7h5.5M4.5 13H10"/></svg>',
    img: '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="M21 15l-5-5L5 21"/></svg>',
    users: '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6"/><circle cx="16.5" cy="8" r="2.6"/><path d="M16 13c2.4 0 4 1.3 4.5 3.8"/></svg>'
  };
  const IC = {
    palette: sv('<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.5 1.7-1.5H17a3.5 3.5 0 0 0 3.5-3.5c0-4.3-3.8-7.7-8.5-7.7z"/><circle cx="7.8" cy="11" r="1"/><circle cx="10.5" cy="7.3" r="1"/><circle cx="15" cy="7.6" r="1"/>'),
    book: sv('<path d="M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z"/><path d="M12 6.5v14"/>'),
    modes: sv('<circle cx="8" cy="8" r="3.5"/><circle cx="16" cy="16" r="3.5"/><path d="M14 4.5h5.5V10M4.5 14V19.5H10"/>'),
    layout: sv('<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 16h17M9 16v4.5M15 16v4.5"/>'),
    grid: sv('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
    phone: sv('<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>'),
    moon: sv('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
    notes: sv('<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M6 3v18"/><path d="M10 8h6M10 12h6M10 16h4"/>'),
    audio: sv('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    data: sv('<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v6c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6M4.5 12v6c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-6"/>'),
    lock: sv('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
    info: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.1"/>'),
    flask: sv('<path d="M9.5 3.5h5M10 3.5v6L4.8 18a1.8 1.8 0 0 0 1.6 2.5h11.2a1.8 1.8 0 0 0 1.6-2.5L14 9.5v-6"/><path d="M7.5 14.5h9"/>'),
    chev: '<svg class="bs-chev" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 6l6 6-6 6"/></svg>',
    back: sv('<path d="M14.5 6l-6 6 6 6"/>'),
    close: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
    up: sv('<path d="M6.5 14.5L12 9l5.5 5.5"/>'), down: sv('<path d="M6.5 9.5L12 15l5.5-5.5"/>'),
    eye: sv('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
    focus: sv('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="2.5"/>'),
    sunset: sv('<path d="M3 18.5h18M6.5 18.5a5.5 5.5 0 0 1 11 0M12 4.5v3M4.9 9.9l1.8 1.8M19.1 9.9l-1.8 1.8"/>'),
    child: sv('<circle cx="12" cy="6" r="2.5"/><path d="M8 21v-6.5L6 11l3-1.5h6l3 1.5-2 3.5V21M12 14.5V21"/>'),
    bulb: sv('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>'),
    study: sv('<path d="M3 8.5L12 4l9 4.5-9 4.5z"/><path d="M7 10.5v5c1.5 1.5 3 2 5 2s3.5-.5 5-2v-5M21 8.5v5.5"/>'),
    pray: sv('<path d="M12 3.5c-1 2-1.5 4-1.5 6.5L7 15.5 8.5 20h4l2.5-4.5V10c0-2.5-1-4.5-3-6.5z"/><path d="M12 3.5c1 2 1.5 4 1.5 6.5"/>'),
    cloud: sv('<path d="M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 4 4 0 0 1-.5 7.5z"/><path d="M4 4l16 16"/>'),
    access: sv('<circle cx="12" cy="4.8" r="1.8"/><path d="M5 8.5l7 1.5 7-1.5M12 10v4.5M12 14.5L9 21M12 14.5l3 6.5"/>'),
    sun: sv('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>'),
    flame: sv('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>'),
    chip: sv('<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3"/>'),
    chat: sv('<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-8.5L6 20.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"/><path d="M8 10h8M8 13.2h5"/>'),
    mem: sv('<path d="M12 4.5a7.5 7.5 0 1 0 7.5 7.5"/><path d="M12 8v4.2l2.8 1.7"/><path d="M16.5 4.8l3 .3-.3 3"/>'),
    callic: sv('<path d="M6.6 4.5h2.6l1.3 3.6-1.8 1.2a10 10 0 0 0 5.9 5.9l1.2-1.8 3.6 1.3v2.6a1.8 1.8 0 0 1-1.9 1.8C10.8 18.6 5.4 13.2 4.8 6.4a1.8 1.8 0 0 1 1.8-1.9z"/>'),
    trash: sv('<path d="M5 7h14M10 7V5h4v2M7 7l.8 12h8.4L17 7"/>'),
    shield: sv('<path d="M12 3.5l7 3v5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5v-5z"/>'),
    star: sv('<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>'),
    refresh: sv('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4"/>'),
    plus: sv('<path d="M12 5v14M5 12h14"/>'),
    user: sv('<circle cx="12" cy="8.5" r="3.8"/><path d="M4.8 20c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6"/>'),
    wheel: sv('<ellipse cx="12" cy="19" rx="8.5" ry="2"/><path d="M9 16.8c-1.6-1.4-2.5-3.3-2.5-5.3 0-1.7.9-3 2.2-3.8.5-.3.8-.8.8-1.4V4.5h5v1.8c0 .6.3 1.1.8 1.4 1.3.8 2.2 2.1 2.2 3.8 0 2-.9 3.9-2.5 5.3"/><path d="M9.5 4.5h5"/>'),
    sync: sv('<path d="M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 4 4 0 0 1-.5 7.5z"/><path d="M10 13.5l2-2 2 2M12 11.5v5"/>')
  };

  const DEF = { themeMode: "", accent: "gold", face: "", width: "normal", margin: "m", vnum: "sup", layout: "paragraph",
    labels: true, dock: ["today", "scroll", "mb", "fellow", "plans", "notes", "writings", "progress", "calendar", "aa"], dockHidden: ["calendar"], density: "comfortable", radius: "soft", motion: "on",
    today: ["votd", "widgets", "wisdom", "continue", "focus", "plan", "recap", "links", "memory"], todayHidden: [], tts: 0.95,
    mode: "", modeBackup: null, modeOpts: {}, night: { on: false, type: "time", start: "21:30", end: "06:30" }, widgetCardHidden: false };
  const S = () => { const s = Object.assign({}, DEF, load(K_SET, {})); s.night = Object.assign({}, DEF.night, s.night || {}); s.modeOpts = s.modeOpts || {}; return s; };
  function setS(patch) { const s = Object.assign(load(K_SET, {}), patch); save(K_SET, s); applyAll(); }
  const flagsState = () => Object.assign({ unlocked: false, flags: {} }, load(K_FLAGS, {}));
  const prefs = () => FX.prefs.get();

  const FACES = [["source", "Source Serif", "'Source Serif 4', Georgia, serif", "serif"], ["georgia", "Classic serif", "Georgia, 'Noto Serif', 'Times New Roman', serif", "serif"],
    ["fraunces", "Fraunces", "'Fraunces', Georgia, serif", "serif"], ["sans", "System sans", "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif", "sans"],
    ["condensed", "Condensed sans", "'Roboto Condensed', 'sans-serif-condensed', 'Arial Narrow', sans-serif", "sans"]];
  const ACCENTS = [["gold", "Gold", "#c9a867", "#8a6420"], ["sage", "Sage", "#9cb79a", "#4f7350"], ["slate", "Slate blue", "#93abd0", "#3f5f8c"], ["rose", "Clay rose", "#cf9f94", "#95544a"], ["lavender", "Lavender", "#ad9fd2", "#64568f"]];
  const THEMES = [["dark", "Dark", "#141b2e", "#e8e1d0"], ["light", "Light", "#fbfaf7", "#1d2230"], ["sepia", "Sepia", "#f4ecd8", "#3b2f22"], ["black", "True black", "#000000", "#e8e1d0"], ["system", "System", "linear", ""]];
  const PALETTES = [["sunset", "Sunset", "dark", true], ["aurora", "Aurora", "dark", true], ["ocean", "Ocean", "dark", false], ["forest", "Forest", "dark", false],
    ["rose", "Rose", "light", false], ["midnight", "Midnight", "dark", false], ["sand", "Sand", "light", false], ["crimson", "Crimson", "dark", false]];
  const CUSTOM_DEF = { accent: "#ffcf8a", bg: "#3d1768", bg2: "#c0571f", grad: true };
  const BT_KEYS = ["--bg", "--bg-header", "--bg-panel", "--ink", "--ink-dim", "--ink-faint", "--gold", "--gold-soft", "--border", "--panel-border",
    "--ui-hair", "--ui-surface", "--ui-surface-2", "--ui-press", "--st8-red", "--btm-bg1", "--btm-bg2"];
  const btHex = h => { h = String(h || "").trim().replace(/^#/, ""); if (h.length === 3) h = h.split("").map(c => c + c).join(""); if (!/^[0-9a-f]{6}$/i.test(h)) return null; return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const btStr = c => "#" + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  const btMix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const btLum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const btCon = (a, b) => { const x = btLum(a), y = btLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const btMin = (c, list) => Math.min.apply(null, list.map(b => btCon(c, b)));
  function btFix(c, toward, list, need) { let t = 0, out = c; while (btMin(out, list) < need && t < 1) { t = Math.min(1, t + 0.04); out = btMix(c, toward, t); } return out; }
  function btDerive(o) {
    const W = [255, 255, 255], K = [0, 0, 0];
    let b1 = btHex(o.bg) || [20, 27, 46], b2 = o.grad ? (btHex(o.bg2) || b1) : null;
    const acc0 = btHex(o.accent) || [201, 168, 103];
    const stops = () => b2 ? [b1, b2, btMix(b1, b2, 0.5), btMix(b1, b2, 0.35)] : [b1];
    const dark = btMin(W, stops()) >= btMin(K, stops());
    const ink = dark ? btMix(W, acc0, 0.06) : btMix([18, 18, 24], acc0, 0.12);
    const away = dark ? K : W;
    const dimOf = list => Math.min.apply(null, list.map(b => btCon(btMix(b, ink, 0.8), b)));
    for (let i = 0; i < 25 && dimOf(stops()) < 4.5; i++) { b1 = btMix(b1, away, 0.04); if (b2) b2 = btMix(b2, away, 0.04); }
    const mid = b2 ? btMix(b1, b2, 0.35) : b1;
    const header = btMix(b1, K, dark ? 0.22 : 0.05);
    const panel = btMix(mid, K, dark ? 0.12 : 0.03);
    const all = stops().concat([header, panel]);
    const gold = btFix(acc0, ink, all, 4.5);
    const red = btFix(dark ? [255, 138, 128] : [179, 38, 30], ink, all, 4.5);
    const g = btStr(gold), n = btStr(ink);
    const vars = { "--bg": btStr(mid), "--bg-header": btStr(header), "--bg-panel": btStr(panel), "--ink": n, "--ink-dim": n + "cc", "--ink-faint": n + "a3",
      "--gold": g, "--gold-soft": btStr(btMix(gold, ink, dark ? 0.45 : 0.3)), "--border": g + "45", "--panel-border": btStr(btMix(mid, ink, dark ? 0.18 : 0.15)),
      "--ui-hair": g + "2e", "--ui-surface": dark ? "#ffffff0d" : "#ffffff73", "--ui-surface-2": dark ? "#ffffff14" : "#ffffffa6", "--ui-press": g + "24",
      "--st8-red": btStr(red), "--btm-bg1": btStr(b1), "--btm-bg2": btStr(b2 || b1) };
    return { dark, grad: !!b2, vars, ratio: Math.round(btMin(ink, all) * 10) / 10 };
  }
  const customOf = s => { const c = Object.assign({}, CUSTOM_DEF, s.custom || {}); ["accent", "bg", "bg2"].forEach(k => { if (!btHex(c[k])) c[k] = CUSTOM_DEF[k]; }); c.grad = !!c.grad; return c; };
  function paletteState(id, custom) {
    if (id === "custom") { const d = btDerive(custom); return { palette: "custom", pbase: d.dark ? "dark" : "light", pcls: "btm-pal btm-custom " + (d.dark ? "btm-dk" : "btm-lt") + (d.grad ? " btm-grad" : ""), tv: d.vars, custom }; }
    const pl = PALETTES.find(x => x[0] === id); if (!pl) return null;
    return { palette: id, pbase: pl[2], pcls: "btm-pal btm-" + id + " " + (pl[2] === "dark" ? "btm-dk" : "btm-lt") + (pl[3] ? " btm-grad" : ""), tv: null };
  }
  function setPalette(id, custom) {
    const st = paletteState(id, custom || customOf(S())); if (!st) return;
    if (prefs().theme !== st.pbase) FX.prefs.set("theme", st.pbase);
    setS(Object.assign({ themeMode: "" }, st));
  }
  function clearPalette() { const cur = load(K_SET, {}); if (!cur.palette) return; ["palette", "pbase", "pcls", "tv"].forEach(k => delete cur[k]); save(K_SET, cur); applyAll(); }
  const paletteOn = (s, p) => !!(s.palette && s.pcls && s.pbase && (p.theme || "dark") === s.pbase && s.mode !== "night" && s.mode !== "prayer" && !(s.mode === "access" && modeOpts("access").contrast));
  const themeLabel = th => { const t = THEMES.find(x => x[0] === th) || PALETTES.find(x => x[0] === th); return th === "custom" ? "Custom" : (t || THEMES[0])[1]; };
  const mq = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  let applying = false;
  function currentTheme() { const s = S(); if (paletteOn(s, prefs())) return s.palette; if (s.themeMode === "black") return "black"; if (s.themeMode === "system") return "system"; return prefs().theme || "dark"; }
  function syncSystemTheme() {
    const s = S(); if (s.themeMode !== "system") return;
    const want = mq && !mq.matches ? "light" : "dark";
    if (prefs().theme !== want) FX.prefs.set("theme", want);
  }
  function afterPrefs() { if (!applying) applyAll(true); }
  function applyAll(fromPrefs) {
    applying = true;
    try {
      const s = S(), p = prefs(), fl = flagsState();
      const cls = new Set();
      if (s.themeMode === "black" && (p.theme || "dark") === "dark") cls.add("theme-black");
      const palOn = paletteOn(s, p);
      if (palOn) String(s.pcls).split(/\s+/).forEach(c => { if (/^btm-[a-z]+$/.test(c)) cls.add(c); });
      if (s.mode) cls.add("mode-" + s.mode);
      const mo = s.mode ? modeOpts(s.mode) : {};
      if (s.density === "compact") cls.add("bs-compact");
      if (s.radius && s.radius !== "soft") cls.add("bs-r-" + s.radius);
      if (s.motion && s.motion !== "on") cls.add("bs-motion-" + s.motion);
      if (s.width !== "normal") cls.add("bs-w-" + s.width);
      if (s.margin !== "m") cls.add("bs-m-" + s.margin);
      if (s.vnum !== "sup") cls.add("bs-vn-" + s.vnum);
      if (s.layout === "verse") cls.add("bs-verse-lines");
      if (!s.labels) cls.add("bs-nolabels");
      if (s.mode === "focus") { if (mo.dock) cls.add("bs-hide-dock"); if (mo.top) cls.add("bs-hide-top"); }
      if (s.mode === "night") { cls.add("bs-night-" + (mo.warmth || "med")); }
      if (s.mode === "kids") { if (mo.simple) cls.add("bs-simple-nav"); }
      if (s.mode === "study") { if (mo.lines) cls.add("bs-verse-lines"); if (mo.marks) cls.add("bs-study-marks"); }
      if (s.mode === "access") { if (mo.contrast) cls.add("bs-contrast"); if (mo.motion) cls.add("bs-motion-off"); }
      if (s.mode === "lowdata") { if (mo.fonts) cls.add("bs-sysfonts"); if (mo.motion) cls.add("bs-motion-off"); }
      Object.keys(fl.flags || {}).forEach(k => { if (fl.flags[k]) cls.add("flag-" + k); });
      [...de.classList].forEach(c => { if (/^(theme-black|mode-|bs-|flag-|btm-)/.test(c) && !cls.has(c)) de.classList.remove(c); });
      cls.forEach(c => de.classList.add(c));
      if (s.accent && s.accent !== "gold") de.setAttribute("data-accent", s.accent); else de.removeAttribute("data-accent");
      const face = FACES.find(f => f[0] === s.face);
      if (face) de.style.setProperty("--fx-verse-font", face[2]);
      if (s.mode === "night") { const dim = mo.dim == null ? 25 : mo.dim; de.style.setProperty("--bs-dim", String(dim / 100)); } else de.style.removeProperty("--bs-dim");
      ensureDim(s.mode === "night");
      const tv = palOn && s.palette === "custom" && s.tv && typeof s.tv === "object" ? s.tv : null;
      BT_KEYS.forEach(k => { if (tv && typeof tv[k] === "string") de.style.setProperty(k, tv[k]); else de.style.removeProperty(k); });
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta && cls.has("theme-black")) meta.setAttribute("content", "#000000");
      if (meta && palOn) { const hc = getComputedStyle(de).getPropertyValue("--bg-header").trim(); if (hc) meta.setAttribute("content", hc); }
      if (meta && s.mode === "night") meta.setAttribute("content", "#0f0b07");
      applyDock(s); applyTodayOrder();
    } catch (e) { logp("error", "applyAll " + e.message); }
    applying = false;
  }
  function ensureDim(on) {
    let d = document.querySelector(".bs-dim");
    if (on && !d) { d = document.createElement("div"); d.className = "bs-dim"; d.setAttribute("aria-hidden", "true"); document.body.appendChild(d); }
    if (!on && d) d.remove();
  }
  if (mq && mq.addEventListener) mq.addEventListener("change", () => { syncSystemTheme(); });

  const DOCK_NAMES = { today: "Today", scroll: "Scroll", mb: "My Bible", fellow: "Fellowship", plans: "Plans", notes: "Notes", writings: "Writings", progress: "Progress", calendar: "Calendar", aa: "Settings" };
  const NEW_HIDDEN_10 = ["calendar"];
  const addMissingTab = (order, k) => { if (k === "fellow" && order.includes("mb")) order.splice(order.indexOf("mb") + 1, 0, k); else if (k === "scroll") order.splice(Math.min(1, order.length), 0, k); else if (k !== "aa" && order.includes("aa")) order.splice(order.indexOf("aa"), 0, k); else order.push(k); };
  function applyDock(s) {
    const dock = document.querySelector(".fx-dock"); if (!dock) return;
    const order = (s.dock || DEF.dock).filter(k => DOCK_NAMES[k]); Object.keys(DOCK_NAMES).forEach(k => { if (!order.includes(k)) addMissingTab(order, k); });
    if (!s.dock10) { const cur = load(K_SET, {}); cur.dock10 = 1; cur.dockHidden = (cur.dockHidden || DEF.dockHidden).filter(k => !NEW_HIDDEN_10.includes(k)).concat(NEW_HIDDEN_10); save(K_SET, cur); s = Object.assign({}, s, cur); }
    let hidden = s.dockHidden || [];
    if (s.mode === "kids" && modeOpts("kids").simple) hidden = hidden.concat(["plans"]);
    order.forEach(k => { const b = dock.querySelector('[data-a="' + k + '"]'); if (b) { dock.appendChild(b); b.hidden = k !== "aa" && hidden.includes(k); b.classList.toggle("bs-off", b.hidden); } });
  }

  const TODAY_BASE = { votd: "Verse of the day", widgets: "Add widgets card", wisdom: "Daily dose of wisdom", continue: "Continue reading", focus: "Time with God", plan: "Streak & reading plan", recap: "Recap", links: "Shortcuts (My Bible, Plans, Settings)", memory: "Memory verses" };
  const TN = () => Object.assign({}, TODAY_BASE, window.BibleyTen ? window.BibleyTen.todayNames() : {});
  function todayParts(body) {
    const m = {};
    const kids = [...body.children];
    kids.forEach((el, i) => {
      if (el.classList.contains("fx-votd")) m.votd = [el];
      else if (el.classList.contains("fx-wis-slot") || el.classList.contains("fx-wis")) m.wisdom = [el];
      else if (el.classList.contains("fx-continue")) { m.continue = [el]; const nx = kids[i + 1]; if (nx && nx.classList.contains("fx-continue-gap")) m.continue.push(nx); }
      else if (el.classList.contains("dv-today-slot")) m.focus = [el];
      else if (el.classList.contains("fx-today-plan")) m.plan = [el];
      else if (el.classList.contains("rcs-today")) m.recap = [el];
      else if (el.classList.contains("fx-today-links")) m.links = [el];
      else if (el.matches('[data-a="memlist"]')) m.memory = [el];
      else if (el.classList.contains("bs-wcard")) m.widgets = [el];
      else if (el.dataset && el.dataset.tcard) m[el.dataset.tcard] = [el];
    });
    return m;
  }
  function applyTodayOrder() {
    const sheet = document.querySelector('.fx-sheet[data-view="today"]'); if (!sheet) return;
    const body = sheet.querySelector(".fx-sheet-body"); if (!body || !body.children.length) return;
    const s = S();
    if (!body.querySelector(".bs-wcard") && NAT && !s.widgetCardHidden && !(s.todayHidden || []).includes("widgets")) body.appendChild(widgetCard());
    const parts = todayParts(body);
    const order = (s.today || DEF.today).slice(); Object.keys(TN()).forEach(k => { if (!order.includes(k)) order.push(k); });
    const hidden = s.todayHidden || [];
    const focusFirst = s.mode === "prayer";
    const ord = focusFirst ? ["focus"].concat(order.filter(k => k !== "focus")) : order;
    ord.forEach(k => (parts[k] || []).forEach(el => { body.appendChild(el); el.classList.toggle("bs-off", hidden.includes(k)); }));
  }
  const todayObs = new MutationObserver(() => { const sh = document.querySelector('.fx-sheet[data-view="today"]'); if (sh && !sh.dataset.bsDone) {  } applyTodaySoon(); });
  let tq = 0; function applyTodaySoon() { clearTimeout(tq); tq = setTimeout(() => { todayObs.disconnect(); applyTodayOrder(); observeToday(); }, 30); }
  function observeToday() { const sh = document.querySelector(".fx-sheet"); if (sh) todayObs.observe(sh, { attributes: true, attributeFilter: ["data-view"], childList: true, subtree: false }), todayObs.observe(sh.querySelector(".fx-sheet-body"), { childList: true }); }
  const waitSheet = setInterval(() => { if (document.querySelector(".fx-sheet")) { clearInterval(waitSheet); observeToday(); applyTodayOrder(); } }, 400);
  let dockSeen = null; setInterval(() => { const d = document.querySelector(".fx-dock"); if (d && d !== dockSeen) { dockSeen = d; applyDock(S()); } }, 700);

  const WIDGETS = [["verse", "Verse of the Day", "Today's verse, opens the reader"], ["quick", "Bibley Quick", "Continue reading, streak, Today, Notes"], ["focus", "Time with God", "A 1x1 button that starts a session"], ["streak", "Streak & plan", "Your streak and plan progress"]];
  // Every preview does what its label says when tapped. Home-screen "Add" is only offered for widgets the installed
  // Android app really has: older apps turn any other kind into a Verse of the Day widget.
  const canPin = k => k === "verse" || k === "quick" || !!(NAT && NAT.widgetKinds && String(NAT.widgetKinds()).split(",").indexOf(k) >= 0);
  const RUN_LABEL = { focus: "Start", streak: "View" };
  function widgetMock(k) {
    const pl = FX.plan && FX.plan(); let st = 0; try { st = FX._test.streak().n || 0; } catch {}
    const tap = (run, cls, label, inner) => '<button type="button" class="' + cls + '" data-run="' + run + '" aria-label="' + label + '">' + inner + "</button>";
    if (k === "verse") return tap("votd", "bs-wm v", "Read today\u2019s verse", '<span class="eb">' + IC.sun + 'Verse of the day</span><span class="tx">Today\u2019s verse</span><span class="rf"></span>');
    if (k === "quick") return '<div class="bs-wm q"><div class="hd"><b>Bibley</b>' + tap("streak", "st", "Show streak", IC.flame + (st ? st + "-day" : "Streak")) + "</div>" + tap("continue", "ct", "Continue reading", IC.book + "<span>Continue reading</span>") +
      '<div class="bt">' + tap("today", "qb", "Open Today", "Today") + tap("notes", "qb", "Open Notes", "Notes") + "</div></div>";
    if (k === "focus") return tap("focus", "bs-wm f", "Start Time with God", IC.moon + "<span>Pray</span>");
    return tap("streak", "bs-wm s", "Show streak and plan progress", '<span class="n">' + st + '</span><span class="l">day streak</span><span class="bar"><i style="width:' + (pl ? pl.pct : 0) + '%"></i></span><span class="p">' + esc(pl ? "Day " + pl.day + " of " + pl.total : "No plan yet") + "</span>");
  }
  function runWidget(a) {
    const go = () => { if (window.BibleyDevice) window.BibleyDevice.run(a); else toast("Still loading, try again"); };
    if (root && root.classList.contains("open")) close(go); else go();
  }
  function wireWidgets(el) {
    el.querySelectorAll("[data-run]").forEach(b => b.onclick = () => runWidget(b.dataset.run));
    el.querySelectorAll("[data-pin]").forEach(b => b.onclick = () => pinWidget(b.dataset.pin));
    const v = el.querySelector(".bs-wm.v");
    if (v && window.BibleyDevice) window.BibleyDevice._test.votd().then(x => { if (!x) return; v.querySelector(".rf").textContent = x.ref; if (x.text) v.querySelector(".tx").textContent = "\u201c" + x.text + "\u201d"; }).catch(() => {});
  }
  const widgetNote = () => canPin("focus") && canPin("streak") ? "" : "Tap a widget to use it. Time with God and Streak & plan open inside Bibley; they don\u2019t have home-screen widgets yet.";
  function pinWidget(k) {
    if (!NAT || !NAT.pinWidget) { toast("Widgets are available in the Android app"); return; }
    if (!canPin(k)) return;
    let r = ""; try { r = NAT.pinWidget(k); } catch (e) { r = "error"; }
    if (r === "requested") toast("Choose where to put it on your home screen");
    else toast("Long-press your home screen, tap Widgets, then find Bibley", 4200);
  }
  function widgetCard() {
    const el = document.createElement("div"); el.className = "fx-card bs-wcard";
    el.innerHTML = '<div class="bs-wc-h"><div class="fx-eyebrow">' + IC.grid + 'Home-screen widgets</div><button type="button" class="bs-x" aria-label="Hide this card">' + IC.close + '</button></div>' +
      '<p class="fx-muted bs-wc-p">Keep today\'s verse and your streak one glance away.</p><div class="bs-wc-row">' +
      WIDGETS.map(w => '<div class="bs-wc-it">' + widgetMock(w[0]) + "<span>" + esc(w[1]) + "</span>" + (canPin(w[0]) ? '<button type="button" class="em" data-pin="' + w[0] + '">' + IC.plus + "Add</button>" : '<button type="button" class="em" data-run="' + w[0] + '">' + RUN_LABEL[w[0]] + "</button>") + "</div>").join("") + "</div>" + (widgetNote() ? '<p class="fx-muted bs-wc-p">' + esc(widgetNote()) + "</p>" : "");
    el.querySelector(".bs-x").onclick = () => { setS({ widgetCardHidden: true }); el.remove(); toast("Hidden. Find widgets in Settings any time"); };
    wireWidgets(el);
    return el;
  }
  function pushPlanToWidgets() {
    if (!NAT || !NAT.setWidgetData) return;
    if (window.BibleyWidgetData && window.BibleyWidgetData.send(true)) return;
    try { const pl = FX.plan(); let st = 0; try { st = FX._test.streak().n || 0; } catch {}
      const pos = load("bible_last_pos_v1", null);
      NAT.setWidgetData(JSON.stringify({ cont: pos && C.BOOKS[pos.bookIdx] ? ui.refOf(pos.bookIdx, pos.chapter) : "", streak: st, plan: pl ? pl.name : "", planDay: pl ? pl.day : 0, planTotal: pl ? pl.total : 0, planPct: pl ? pl.pct : 0 }));
    } catch (e) { logp("warn", "widget data " + e.message); }
  }

  const MODES = [
    { id: "focus", name: "Focus", sub: "Just the words. Hides the bottom bar and extra buttons.", ic: IC.focus, opts: [["dock", "Hide the bottom bar", true], ["top", "Hide extra top-bar buttons", true]] },
    { id: "night", name: "Night", sub: "Warm, dim and easy on the eyes after dark.", ic: IC.moon, opts: [["warmth", "Warmth", "med", [["low", "Low"], ["med", "Medium"], ["high", "High"]]], ["dim", "Dim the screen", 25, "range"]] },
    { id: "kids", name: "Simple", sub: "Bigger text and fewer buttons. Good for kids.", ic: IC.child, opts: [["size", "Bigger text", true], ["simple", "Simpler navigation", true]] },
    { id: "study", name: "Study", sub: "Verse numbers, one verse per line, notes marked.", ic: IC.study, opts: [["lines", "One verse per line", true], ["marks", "Mark notes and highlights clearly", true]] },
    { id: "prayer", name: "Prayer", sub: "Calm colours, Time with God first on Today.", ic: IC.pray, opts: [["start", "Open Time with God when turned on", true]] },
    { id: "lowdata", name: "Low data", sub: "System fonts and no animations. Offline Bibles work as usual.", ic: IC.cloud, opts: [["fonts", "Use system fonts", true], ["motion", "Turn off animations", true]] },
    { id: "access", name: "Accessibility", sub: "Large text, high contrast and reduced motion.", ic: IC.access, opts: [["size", "Large text", true], ["contrast", "High contrast", true], ["motion", "Reduce motion", true]] }
  ];
  function modeOpts(id) {
    const m = MODES.find(x => x.id === id); const o = {}; if (!m) return o;
    m.opts.forEach(op => o[op[0]] = op[2]);
    return Object.assign(o, (S().modeOpts || {})[id] || {});
  }
  function modePrefPatch(id, o) {
    const p = prefs();
    if (id === "kids" && o.size) return { size: Math.max(p.size, 22) };
    if (id === "access" && o.size) return { size: Math.max(p.size, 24) };
    if (id === "night" || id === "prayer") return { theme: "dark" };
    return {};
  }
  function setMode(id, opts) {
    const s = S();
    if (s.mode) {
      const b = s.modeBackup || {};
      Object.keys(b.prefs || {}).forEach(k => FX.prefs.set(k, b.prefs[k]));
      if (b.themeMode !== undefined) { const cur = load(K_SET, {}); cur.themeMode = b.themeMode; save(K_SET, cur); }
    }
    if (!id) { setS({ mode: "", modeBackup: null, modeAuto: false }); return; }
    const o = modeOpts(id), patch = modePrefPatch(id, o), p = prefs(), back = { prefs: {} };
    Object.keys(patch).forEach(k => back.prefs[k] = p[k]);
    if (id === "night" || id === "prayer") back.themeMode = S().themeMode;
    const extra = { mode: id, modeBackup: back, modeAuto: !!(opts && opts.auto) };
    if (id === "night" || id === "prayer") extra.themeMode = "";
    const cur = Object.assign(load(K_SET, {}), extra); save(K_SET, cur);
    Object.keys(patch).forEach(k => FX.prefs.set(k, patch[k]));
    applyAll();
    if (id === "prayer" && o.start && !(opts && opts.quiet) && window.BibleyDevice) setTimeout(() => close(() => window.BibleyDevice.openFocus()), 200);
  }
  function setModeOpt(id, k, v) {
    const s = load(K_SET, {}); s.modeOpts = s.modeOpts || {}; s.modeOpts[id] = Object.assign({}, s.modeOpts[id] || {}, { [k]: v }); save(K_SET, s);
    if (S().mode === id && (k === "size")) { setMode(id, { quiet: true }); return; }
    applyAll();
  }
  const toMin = hm => { const [h, m] = String(hm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
  function sunsetMin(d) {
    const lon = -d.getTimezoneOffset() / 60 * 15, lat = 38 * Math.PI / 180;
    const doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
    const decl = 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + doy) / 365);
    const ha = Math.acos(Math.max(-1, Math.min(1, (Math.sin(-0.833 * Math.PI / 180) - Math.sin(lat) * Math.sin(decl)) / (Math.cos(lat) * Math.cos(decl))))) * 180 / Math.PI;
    const tzLon = -d.getTimezoneOffset() / 60 * 15;
    return Math.round(720 + ha * 4 + (tzLon - lon) * 4);
  }
  const fmtMin = m => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + ":" + String(mm).padStart(2, "0") + (h < 12 ? " AM" : " PM"); };
  function nightWindow(now) {
    const n = S().night; const start = n.type === "sunset" ? sunsetMin(now) : toMin(n.start), end = toMin(n.end);
    const t = now.getHours() * 60 + now.getMinutes();
    return start <= end ? (t >= start && t < end) : (t >= start || t < end);
  }
  function nightTick() {
    const s = S(); if (!s.night.on) return;
    const inside = nightWindow(new Date());
    if (inside && !s.mode && s.nightSkip !== new Date().toDateString()) { setMode("night", { auto: true }); toast("Night mode is on for the evening"); }
    else if (!inside && s.mode === "night" && s.modeAuto) setMode("");
  }
  setInterval(nightTick, 60000);

  const FLAGS = [["reader", "Test new reader layout", "A centered column with a quieter chapter heading"], ["floatnav", "Test floating bottom bar", "The bottom bar floats as a rounded bar"],
    ["bigtitles", "Test large-title headers", "Bigger titles on sheets and Settings pages"], ["compactcards", "Test compact verse cards", "Tighter rows in lists, My Bible and the notebook"],
    ["newtoday", "Test new Today layout", "Shortcuts as a 2-column grid, bigger verse card"]];
  function setFlag(k, v) { const f = flagsState(); f.flags[k] = !!v; save(K_FLAGS, f); applyAll(); logp("info", "flag " + k + "=" + !!v); }

  let root = null, stack = [], depth = 0;
  function build() {
    if (root) return;
    root = document.createElement("section"); root.className = "bs-root"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Settings");
    root.innerHTML = '<div class="bs-head"><button type="button" class="bs-hb bs-back" aria-label="Back">' + IC.back + '</button><div class="bs-title">Settings</div><button type="button" class="bs-hb bs-close" aria-label="Close">' + IC.close + '</button></div><div class="bs-body"></div>';
    document.body.appendChild(root);
    root.querySelector(".bs-back").onclick = () => history.back();
    root.querySelector(".bs-close").onclick = () => close();
    window.addEventListener("popstate", e => {
      if (!root.classList.contains("open")) return;
      const st = e.state && e.state.bibleySettings;
      if (!st) { hide(); return; }
      if (st < stack.length) { stack = stack.slice(0, st); render(); }
    });
  }
  function open(page, anchor) {
    build();
    const sh = document.querySelector(".fx-sheet.open");
    if (sh && !root.classList.contains("open")) {
      let done = false; const go = () => { if (done) return; done = true; window.removeEventListener("popstate", go); setTimeout(() => open(page, anchor), 20); };
      window.addEventListener("popstate", go); setTimeout(go, 400); closeSheetSafe(); return;
    }
    if (!root.classList.contains("open")) { stack = []; root.classList.add("open"); }
    nav(page || "home", anchor);
  }
  const PAGE_ALIAS = { appearance: "pw-look", layout: "pw-homenav", welcome: "pw-welcome", appbg: "appbg" };
  function nav(page, anchor) {
    if (PAGE_ALIAS[page]) { anchor = anchor || PAGE_ALIAS[page]; page = "potter"; }
    const g = page === "potter" && anchor ? pwGroup(anchor) : null;
    if (g) {
      const top = stack[stack.length - 1];
      if (!top || !/^potter(:|$)/.test(top.page)) { stack.push({ page: "potter", anchor: null }); try { history.pushState({ bibleySettings: stack.length }, ""); } catch {} }
      page = "potter:" + g[0]; if (/^pw-(look|text|homenav|home|welcome|open|tester)$/.test(anchor)) anchor = null;
    }
    stack.push({ page, anchor }); try { history.pushState({ bibleySettings: stack.length }, ""); } catch {}
    render();
  }
  function hide() { if (!root) return; root.classList.remove("open"); stack = []; }
  function close(then) {
    if (!root || !root.classList.contains("open")) { if (typeof then === "function") then(); return; }
    const n = stack.length; hide();
    if (typeof then === "function") { let done = false; const run = () => { if (done) return; done = true; window.removeEventListener("popstate", onp); setTimeout(then, 30); }; const onp = () => run(); window.addEventListener("popstate", onp); setTimeout(run, 450); }
    if (n) try { history.go(-n); } catch {}
  }
  function closeSheetSafe() { try { ui.closeSheet(); } catch {} }
  function render() {
    const top = stack[stack.length - 1]; if (!top) return;
    const pg = PAGES[top.page] || PAGES.home;
    root.dataset.page = top.page;
    root.querySelector(".bs-title").textContent = typeof pg.title === "function" ? pg.title() : pg.title;
    root.querySelector(".bs-back").style.visibility = stack.length > 1 ? "visible" : "hidden";
    const body = root.querySelector(".bs-body"); body.innerHTML = ""; body.scrollTop = 0;
    const el = document.createElement("div"); el.className = "bs-page"; body.appendChild(el);
    pg.render(el);
    if (top.anchor) setTimeout(() => { const a = el.querySelector('[data-anchor="' + top.anchor + '"]'); if (a) { a.scrollIntoView({ block: /^pw-/.test(top.anchor) ? "start" : "center" }); a.classList.add("bs-flash"); setTimeout(() => a.classList.remove("bs-flash"), 1600); } }, 60);
  }
  const rerender = () => { const top = stack[stack.length - 1]; if (top) top.anchor = null; const b = root.querySelector(".bs-body"), y = b.scrollTop; render(); b.scrollTop = y; };

  // 2026-12-28 the official Bibley Discord: an ordinary link (new tab, rel=noopener) styled as a settings row
  const DISCORD_URL = "https://discord.gg/caHK2bFAA";
  const DISCORD_IC = '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8.6 6.9a13.5 13.5 0 0 1 6.8 0l.7-1.3a11.8 11.8 0 0 1 3.4 1.1c1.8 2.7 2.6 5.8 2.3 9.2a12.4 12.4 0 0 1-3.8 1.9l-1-1.5"/><path d="M8.6 6.9l-.7-1.3a11.8 11.8 0 0 0-3.4 1.1C2.7 9.4 1.9 12.5 2.2 15.9a12.4 12.4 0 0 0 3.8 1.9l1-1.5"/><path d="M6.6 15.3c3.4 1.6 7.4 1.6 10.8 0"/><path d="M9 11.4v1.2M15 11.4v1.2"/></svg>';
  const EXT_IC = '<svg class="ui-ic bs-ext" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4.5h5.5V10M19.5 4.5L11 13M17 14v5.5H4.5V7H10"/></svg>';
  const discordRow = () => '<a class="bs-row bs-link" href="' + DISCORD_URL + '" target="_blank" rel="noopener noreferrer" data-anchor="discord"><span class="bs-ic">' + DISCORD_IC + '</span><span class="bs-t">Join the Bibley Discord<small>Chat with the Bibley community, share ideas, get help</small></span>' + EXT_IC + "</a>";
  const row = (o) => '<button type="button" class="bs-row" data-go="' + (o.go || "") + '"' + (o.ga ? ' data-ga="' + o.ga + '"' : "") + (o.anchor ? ' data-anchor="' + o.anchor + '"' : "") + (o.act ? ' data-act="' + o.act + '"' : "") + '><span class="bs-ic">' + o.ic + '</span><span class="bs-t">' + esc(o.t) + (o.s ? "<small>" + esc(o.s) + "</small>" : "") + "</span>" + (o.right || IC.chev) + "</button>";
  const sw = (k, on, dis) => '<label class="dv-sw bs-sw"><input type="checkbox" data-sw="' + k + '"' + (on ? " checked" : "") + (dis ? " disabled" : "") + '><span></span></label>';
  const swRow = (k, t, sub, on, anchor, ic) => '<div class="bs-row bs-static"' + (anchor ? ' data-anchor="' + anchor + '"' : "") + ">" + (ic ? '<span class="bs-ic">' + ic + "</span>" : "") + '<span class="bs-t">' + esc(t) + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>" + sw(k, on) + "</div>";
  const seg = (k, val, opts) => '<div class="fx-seg bs-seg" data-seg="' + k + '">' + opts.map(([v, l]) => '<button type="button" data-v="' + v + '" class="' + (String(val) === String(v) ? "on" : "") + '">' + l + "</button>").join("") + "</div>";
  const group = (label, inner, anchor) => '<div class="bs-group"' + (anchor ? ' data-anchor="' + anchor + '"' : "") + ">" + (label ? '<div class="bs-gl">' + esc(label) + "</div>" : "") + '<div class="bs-card">' + inner + "</div></div>";
  const field = (label, inner, anchor, right) => '<div class="bs-field"' + (anchor ? ' data-anchor="' + anchor + '"' : "") + '><div class="bs-fl"><span>' + esc(label) + "</span>" + (right ? "<b>" + right + "</b>" : "") + "</div>" + inner + "</div>";
  function wire(el, handlers) {
    el.querySelectorAll("[data-go]").forEach(b => { if (b.dataset.go) b.onclick = () => nav(b.dataset.go, b.dataset.ga || undefined); });
    el.querySelectorAll("[data-act]").forEach(b => b.onclick = () => handlers.act && handlers.act(b.dataset.act, b));
    el.querySelectorAll("[data-sw]").forEach(i => i.onchange = () => handlers.sw && handlers.sw(i.dataset.sw, i.checked, i));
    el.querySelectorAll("[data-seg]").forEach(sg => sg.querySelectorAll("button").forEach(b => b.onclick = () => { sg.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); handlers.seg && handlers.seg(sg.dataset.seg, b.dataset.v, b); }));
  }

  const INDEX = [
    ["Tips", "tips help guide guides how to features shortcuts faq tutorial learn search", "tips", ""],
    ["Join the Bibley Discord", "discord community chat server join bibley discord help feedback", "about", "discord"],
    ["Offline Bibles", "offline bibles save for offline download translation saved no internet storage kjv bsb web", "offline", ""],
    ["Account & Cloud Sync", "account cloud sync database sql sqlite login log in sign in signin sign up signup register create account username backup restore devices new phone password", "account", "acct"],
    ["Download or restore a backup", "backup download restore move my account new server moving migrate migration transfer", "account", "acct"],
    ["Request unlimited Bibley Cloud", "request unlimited bibley cloud ai limit 100 replies per day quota daily ai budget", "account", "acctai"],
    ["Sync now", "sync now cloud backup database refresh", "account", "acct"], ["Auto-sync", "auto sync automatic cloud", "account", "acct"],
    ["Change password", "change password account login", "account", "acct"], ["Sign out", "sign out log out logout account", "account", "acct"], ["Delete account", "delete account remove cloud data database privacy", "account", "acct"],
    ["Theme", "dark light sepia black system colour color", "appearance", "theme"], ["Colour themes", "colour color themes palette sunset gradient purple orange aurora teal violet ocean blue forest green rose pink midnight sand crimson red custom background", "appearance", "palettes"], ["Accent colour", "accent color gold sage blue rose lavender", "appearance", "accent"],
    ["Font", "font family typeface serif sans", "appearance", "font"], ["Text size", "font size bigger smaller large", "appearance", "size"],
    ["Line spacing", "line height spacing", "appearance", "lh"], ["Text width", "width column measure", "appearance", "width"], ["Margins", "margin padding edges", "appearance", "margin"],
    ["Card density", "compact comfortable density", "appearance", "density"], ["Corner roundness", "corners round radius square", "appearance", "radius"],
    ["Animations", "motion animation reduce", "appearance", "motion"], ["Reset appearance", "reset default", "appearance", "reset"],
    ["Verse numbers", "verse number style superscript inline hidden", "reading", "vnum"], ["Paragraph or verse per line", "layout paragraph lines", "reading", "layout"],
    ["Section headings", "sections headings titles chapter split", "reading", "sections"], ["Section context", "section context background notes headings", "reading", "sectionctx"],
    ["Bible version", "translation version kjv web nkjv nlt nasb", "reading", "version"],
    ["Modes", "modes presets", "modes", ""], ["Focus mode", "focus distraction", "modes", "m-focus"], ["Night mode", "night dark warm dim", "modes", "m-night"],
    ["Simple mode", "kids simple child", "modes", "m-kids"], ["Study mode", "study cross references notes", "modes", "m-study"], ["Prayer mode", "prayer pray", "modes", "m-prayer"],
    ["Low data mode", "low data offline", "modes", "m-lowdata"], ["Accessibility mode", "accessibility large high contrast", "modes", "m-access"],
    ["Night mode schedule", "schedule sunset auto night time", "modes", "sched"],
    ["Bottom bar", "bottom bar tabs reorder dock", "home", "dock"], ["Bottom bar labels", "labels", "home", "labels"], ["Today cards", "today home cards reorder", "home", "today"],
    ["Widgets", "widget home screen add", "widgets", ""], ["Notifications", "notifications quiet hours pause dnd do not disturb", "device", ""], ["Quiet hours", "quiet hours", "device", ""],
    ["Time with God", "time with god prayer timer dnd do not disturb", "device", ""], ["Daily verse notification", "daily verse reminder notification", "device", ""],
    ["Study AI depth", "ai depth simple deep explain", "study", "depth"], ["Study Notebook", "notes notebook", "study", "nb"], ["Writing helper", "writing helper get feedback ai opinion critique review my writing clarity theology check tone grammar suggestions coach notebook writings turn off hide", "study", "whhelper"], ["Proverb maker", "proverb maker proverbs saying wisdom verses paragraph unified ai notebook turn off hide", "study", "whproverb"], ["Memory verses", "memorize memory", "study", "mem"],
    ["Reading plans", "plans streak", "study", "plans"],
    ["Memory verses", "memory verses memorize memorise memorization flashcards flash cards spaced repetition review due scripture memory learn by heart", "study", "mvon"],
    ["Memory verse daily goal", "memory verses daily goal reviews per day target", "study", "mvgoal"],
    ["Memory verse translation", "memory verses translation version kjv which bible", "study", "mvtr"], ["Read aloud speed", "audio speech voice read aloud speed tts", "audio", "tts"], ["Clean up my microphone (voiceclean)", "microphone mic noise cleanup voiceclean denoise hum voice clean", "audio", "voiceclean"], ["Recorded narration when available", "recorded narration human voice audio bible bsb web berean world english barry hays david williams mp3 listen read aloud", "audio", "narration"], ["Audio Bible", "audio bible listen player voice bibley voice kokoro heart narrator dramatized drama keep playing next chapter", "audio", "drama"], ["Read aloud voice", "bibley voice natural human voice reader read aloud audio narrator", "audio", "voice"],
    ["Export backup", "backup export save", "data", "export"], ["Import backup", "backup import restore", "data", "import"], ["Storage used", "storage space", "data", "usage"],
    ["AI Engine", "ai engine bibley agents agent bibley 3.0 on-device on device local ai offline ai webllm webgpu cpu wasm model verse lookup teachings augustine calvin", "aiengine", "aimode"], ["Bibley Agents", "bibley agents agent on-device model local offline ai", "aiengine", "aiagents"], ["Bibley 3.0 (Hebrew & Greek)", "bibley 3.0 hebrew greek strong's dictionary define word original language recommended lite mode full model download", "aiengine", "aimodel1"], ["Use full model / Lite mode", "lite mode full model look-ups only download language model lag slow phone", "aiengine", "aimodel1"], ["Teachings in on-device answers", "teachings theology doctrine augustine confessions calvin institutes historic christian writers on-device ai sources", "aiengine", "aidl"], ["Clear local model cache", "clear delete local model cache bibley 2.1 storage", "aiengine", "aidl"],
    ["Chat history", "chat history calls conversations past delete", "history", ""], ["What Bibley remembers", "memory remember forget facts ai", "memory", ""],
    ["Compare differences", "compare diff differences parallel translations highlight words percent", "reading", "cmpdiff"],
    ["Church Fathers", "church fathers library patristic early church augustine athanasius irenaeus justin tertullian origen cyprian chrysostom basil gregory ambrose jerome leo damascus confessions city of god portraits hide show turn off", "reading", "cfafathers"],
    ["Summa Theologica", "summa theologica theologiae thomas aquinas questions articles catena aurea golden chain gospels library hide show turn off", "reading", "cfasumma"],
    ["Study tools", "study tools word study strongs greek hebrew cross references fathers commentary red letters", "reading", "studytools"],
    ["Word study", "word study strongs strong's concordance greek hebrew original language lexicon definition transliteration interlinear kjv tap a word", "reading", "stwords"],
    ["Cross-references", "cross references crossrefs related verses treasury of scripture knowledge tsk openbible", "reading", "stxref"],
    ["Fathers on this verse", "fathers on this verse church fathers aquinas summa catena aurea golden chain quotes citations what the fathers said patristic", "reading", "stfathers"],
    ["Red letters", "red letters red letter words of jesus christ red text", "reading", "stred"],
    ["Commentaries", "commentaries commentary matthew henry concise jamieson fausset brown jfb notes explanation", "reading", "stcomm"],
    ["Reading progress", "reading progress percent percentage bible read chapters read verses read books read mark read tick off check off ot nt old new testament how much have i read", "study", "pgon"],
    ["Mark what I've read", "mark what i've read read outside the app elsewhere add books chapters verses i read already paper bible church", "study", "pgon"],
    ["Reset reading progress", "reset reading progress clear chapters read marks start over", "study", "pgreset"],
    ["Recap", "recap daily weekly monthly yearly summary stats statistics history progress time streak week month year review wrapped", "study", "recap"], ["Your year", "year in review yearly recap wrapped story share image", "study", "recapyear"], ["Recap cards on Today", "recap today card yesterday month year", "study", "rctoday"], ["Recap week starts on", "week start sunday monday recap calendar", "study", "recapweek"],
    ["Maps & timelines", "maps map bible lands places routes exodus abraham paul journeys missionary rome jesus ministry galilee timelines timeline kings judges prophets patriarchs early church places in this chapter hide show turn off", "explore", "bxmaps"],
    ["Verse images", "verse image picture wallpaper share background canvas png make image turn off hide", "explore", "bximages"],
    ["Friends & groups", "friends friend requests feed activity encourage encouragement reading groups group plan discussion social community turn off hide", "explore", "bxfriends"],
    ["Share my reading with friends", "share my reading friends activity privacy feed read chapters", "explore", "bxshare"],
    ["Smart verse search", "smart verse search bibley search find verses by meaning semantic search describe a verse download offline", "aiengine", "vsearch"],
    ["Privacy", "privacy data ai", "privacy", ""], ["What's new", "whats new changelog updates", "about", "wn"], ["Version", "version about build", "about", "ver"],
    ["Bibley Cloud", "bibley cloud 3.0 4.0 server ai model 100 replies per day limit online", "aiengine", "aiswitch"], ["Bibley API", "bibley api pro flash plus cloud model online", "aiengine", "aiswitch"],
    ["Offline AI", "offline ai on device bibley 3.0 4.0 no internet", "aiengine", "aiagents"],
    ["Offline AI (Gemma)", "gemma google offline ai on-device on device model manager download local private llama.cpp", "aiengine", "gemma"]
  ];
  const canCheckUpdate = () => !!(window.AndroidApp && typeof window.AndroidApp.checkForUpdate === "function");
  if (canCheckUpdate()) INDEX.push(["Check for updates", "check for updates update app new version android apk", "about", "upd"]);
  const PG_NAMES = { offline: "Offline Bibles", tips: "Tips", account: "Account & Cloud Sync", aiengine: "Bibley AI \u00b7 AI Engine", appearance: "Appearance", reading: "Reading", modes: "Modes", home: "Home & navigation", widgets: "Widgets", device: "Notifications & device", study: "Study & notes", audio: "Audio", data: "Data & backup", privacy: "Privacy", about: "About", tester: "Tester", explore: "Maps, images & friends", appbg: "Tester \u00b7 App background", potter: "The Potter\u2019s Wheel" };
  const PW_READ = ["vnum", "layout", "sections", "sectionctx", "stred"];
  INDEX.forEach(r => { if (r[2] === "appearance" || r[2] === "home" || (r[2] === "reading" && PW_READ.includes(r[3]))) r[2] = "potter"; });
  INDEX.unshift(["The Potter\u2019s Wheel", "potters wheel potter customize customise customization personalize personalise make it yours look style shape appearance colours", "potter", ""]);
  INDEX.push(["Verse wallpaper", "verse wallpaper lock screen home screen phone background picture", "potter", "wallpaper"], ["Classic reading sheet", "classic quick reading sheet old settings size font theme", "potter", "classic"]);

  const modeName = () => { const s = S(); const m = MODES.find(x => x.id === s.mode); return m ? m.name + " mode is on" : "Focus, Night, Simple, Study and more"; };
  const PAGES = {};
  PAGES.home = { title: "Settings", render(el) {
    const s = S(), fl = flagsState(), p = prefs();
    const th = themeLabel(currentTheme());
    el.innerHTML = '<div class="bs-search">' + IC.search + '<input type="search" placeholder="Search settings" aria-label="Search settings"></div><div class="bs-results" hidden></div><div class="bs-groups">' +
      (s.mode ? '<div class="bs-banner">' + (MODES.find(m => m.id === s.mode) || {}).ic + "<span>" + esc(modeName()) + '</span><button type="button" class="fx-btn small" data-act="modeoff">Turn off</button></div>' : "") +
      group("Account", row({ ic: IC.user, t: "Account & Cloud Sync", s: acctSub(), go: "account", right: acctBadge() + IC.chev })) +
      group("Help", row({ ic: IC.bulb, t: "Tips", s: "Search features, guides & shortcuts", go: "tips" })) +
      group("Look & feel", row({ ic: IC.wheel, t: "The Potter\u2019s Wheel", s: "Shape Bibley your way \u00b7 " + th + " \u00b7 " + p.size + "px \u00b7 " + ((FACES.find(f => f[0] === s.face) || (p.font === "sans" ? FACES[3] : FACES[0]))[1]), go: "potter", anchor: "potter" }) +
        row({ ic: IC.book, t: "Reading", s: "Bible version, libraries, study tools, offline", go: "reading" })) +
      group("Device", (window.BibleyFocusUI ? (() => { const f = window.BibleyFocusUI.get(); return swRow("focus", "Focus mode", "", f.on, "focus", window.BibleyFocusUI.icon) + (f.needsAccess ? '<div class="bs-bf-ask"><span>' + esc(window.BibleyFocusUI.ask) + '</span><button type="button" class="fx-btn small primary" data-act="focusallow">Allow</button></div>' : ""); })() : "") + (NAT ? row({ ic: IC.grid, t: "Widgets", s: "Add widgets to your home screen", go: "widgets" }) : "") +
        row({ ic: IC.phone, t: "Notifications & device", s: "Quiet hours, pause, Time with God", go: "device" })) +
      group("Study", row({ ic: IC.notes, t: "Study & notes", s: "Notebook, AI depth, plans, memory verses", go: "study" }) +
        row({ ic: IC.audio, t: "Audio", s: "Voice and read aloud speed", go: "audio" })) +
      group("Bibley AI", row({ ic: IC.chip, t: "AI Engine", s: window.BibleyLocalAI && window.BibleyLocalAI.label ? window.BibleyLocalAI.label() : "Bibley 3.0", go: "aiengine" }) + row({ ic: IC.chat, t: "Chat history", s: "Open or delete past chats and calls", go: "history" }) +
        row({ ic: IC.mem, t: "What Bibley remembers", s: memSub(), go: "memory" })) +
      group("Explore & share", row({ ic: BX_IC.map, t: "Maps, images & friends", s: "Bible maps, timelines, verse images, friends & groups", go: "explore" })) +
      group("Community", discordRow()) +
      group("Your data", row({ ic: IC.data, t: "Data & backup", s: "Export or import everything", go: "data" }) +
        row({ ic: IC.shield, t: "Privacy", s: "What stays on this phone", go: "privacy" })) +
      group("", row({ ic: IC.info, t: "About Bibley", s: "Version " + APP_VER + " \u00b7 What's new", go: "about" }) +
        (fl.unlocked ? row({ ic: IC.flask, t: "Tester", s: "Experimental UI and tools", go: "tester", right: '<span class="bs-tag">Labs</span>' + IC.chev }) : "")) +
      "</div>";
    const inp = el.querySelector("input"), res = el.querySelector(".bs-results"), grp = el.querySelector(".bs-groups");
    inp.oninput = () => {
      const q = inp.value.trim().toLowerCase();
      if (!q) { res.hidden = true; grp.hidden = false; return; }
      const idx = INDEX.filter(r => NAT || r[2] !== "widgets").concat(fl.unlocked ? [["Tester", "tester labs experimental playground debug log cache storage keys", "tester", ""], ["Test UI updates", "tester flags experimental test new reader layout floating bottom bar large title headers compact verse cards today layout", "potter", "flags"], ["App background", "app background wallpaper photo picture image backdrop tester overlay", "potter", "bgpick"]] : []);
      const hits = idx.filter(([t, k]) => (t + " " + k).toLowerCase().includes(q));
      const tw = q.split(/\s+/), th = TIPS.filter(t => tw.every(w => (t[1] + " " + t[2] + " " + t[3]).toLowerCase().includes(w))).slice(0, 6);
      const all = hits.concat(th.map(t => [t[1], "", "tips", "", t]));
      res.innerHTML = all.length ? '<div class="bs-card">' + all.map((h, i) => '<button type="button" class="bs-row bs-hit" data-i="' + i + '"><span class="bs-t">' + esc(h[0]) + "<small>" + esc(h[4] ? "Tips" : h[2] === "potter" ? pwName(h[3]) : PG_NAMES[h[2]]) + "</small></span>" + IC.chev + "</button>").join("") + "</div>" : '<div class="bs-empty">No settings match \u201c' + esc(inp.value) + "\u201d</div>";
      res.querySelectorAll(".bs-hit").forEach(b => b.onclick = () => { const h = all[+b.dataset.i]; if (h[4]) { tipQ = h[0]; tipCat = "all"; } nav(h[2], h[3]); });
      res.hidden = false; grp.hidden = true;
    };
    wire(el, { act: a => { if (a === "movenow" && window.BibleyMove) window.BibleyMove.open(); if (a === "modeoff") { setMode(""); rerender(); } if (a === "focusallow" && window.BibleyFocusUI) window.BibleyFocusUI.requestAccess(); },
      sw: (k, v) => { if (k === "focus" && window.BibleyFocusUI) { window.BibleyFocusUI.set(v, { quiet: true }); rerender(); } } });
    if (window.BibleySync) { const unS = window.BibleySync.on(() => { if (!el.isConnected) { unS(); return; } const r = el.querySelector('[data-go="account"]'); if (r) { const sm = r.querySelector("small"); if (sm) sm.textContent = acctSub(); const b = r.querySelector(".bs-acb"); if (b) b.outerHTML = acctBadge(); } }); }
    if (window.BibleyFocusUI) { const un = window.BibleyFocusUI.subscribe(f => { if (!el.isConnected) { un(); return; } const i = el.querySelector('[data-sw="focus"]'); if (!i || i.checked !== f.on || !!el.querySelector(".bs-bf-ask") !== f.needsAccess) rerender(); }); }
  } };

  function pwAppearance(el, part) {
    const LOOK = part === "look", TEXT = part === "text";
    const s = S(), p = prefs(), th = currentTheme(), cus = customOf(s);
    const face = s.face || (p.font === "sans" ? "sans" : "source");
    el.innerHTML = (LOOK ? field("Theme", '<div class="bs-themes">' + THEMES.map(t => '<button type="button" class="bs-th' + (th === t[0] ? " on" : "") + '" data-theme="' + t[0] + '"><span class="sw btm-sw btm-sw-' + t[0] + '"></span>' + t[1] + "</button>").join("") + "</div>", "theme") +
      field("Colour themes", '<div class="bs-themes bs-palettes">' + PALETTES.map(t => '<button type="button" class="bs-th' + (th === t[0] ? " on" : "") + '" data-palette="' + t[0] + '" aria-pressed="' + (th === t[0]) + '"><span class="sw btm-sw btm-sw-' + t[0] + (t[3] ? " btm-sw-grad" : "") + '"><i></i></span>' + t[1] + "</button>").join("") +
        '<button type="button" class="bs-th btm-th-custom' + (th === "custom" ? " on" : "") + '" data-palette="custom" aria-pressed="' + (th === "custom") + '"><span class="sw btm-sw btm-sw-custom' + (cus.grad ? " btm-sw-grad" : "") + '"><i></i></span>Custom</button></div>' +
        (th === "custom" ? '<div class="btm-cedit" data-anchor="customtheme">' +
          '<label class="btm-crow"><span>Main colour<small>Buttons, verse numbers and links</small></span><input type="color" class="btm-color" data-bt="accent" value="' + esc(cus.accent) + '" aria-label="Main colour"></label>' +
          '<label class="btm-crow"><span>Background</span><input type="color" class="btm-color" data-bt="bg" value="' + esc(cus.bg) + '" aria-label="Background colour"></label>' +
          '<div class="btm-crow btm-crow-sw"><span>Gradient<small>Blend the background into a second colour</small></span>' + sw("btgrad", cus.grad) + "</div>" +
          '<label class="btm-crow btm-crow-bg2' + (cus.grad ? "" : " is-off") + '"><span>Second colour</span><input type="color" class="btm-color" data-bt="bg2" value="' + esc(cus.bg2) + '" aria-label="Second background colour"' + (cus.grad ? "" : " disabled") + "></label>" +
          '<p class="btm-cnote">Text colour is picked for you so it stays easy to read. Contrast now <b class="btm-ratio">' + btDerive(cus).ratio + ":1</b>.</p></div>" : ""), "palettes") +
      (th === "custom" || PALETTES.some(t => t[0] === th) ? "" : field("Accent colour", '<div class="bs-accents">' + ACCENTS.map(a => '<button type="button" class="bs-ac' + (s.accent === a[0] ? " on" : "") + '" data-accent="' + a[0] + '" aria-label="' + a[1] + '" title="' + a[1] + '"><span style="background:' + (th === "light" || th === "sepia" ? a[3] : a[2]) + '"></span></button>').join("") + '<span class="bs-acname">' + esc((ACCENTS.find(a => a[0] === s.accent) || ACCENTS[0])[1]) + "</span></div>", "accent")) +
      field("Corners", seg("radius", s.radius, [["square", "Square"], ["soft", "Soft"], ["round", "Round"]]), "radius") +
      field("Card density", seg("density", s.density, [["comfortable", "Comfortable"], ["compact", "Compact"]]), "density") +
      field("Animations", seg("motion", s.motion, [["on", "On"], ["reduced", "Reduced"], ["off", "Off"]]), "motion") +
      group("", row({ ic: IC.modes, t: "Modes", s: modeName(), go: "modes", anchor: "pwmodes" })) : "") +
      (TEXT ? '<div class="bs-preview" data-anchor="preview"><div class="bs-pv-card"><div class="bs-pv-h"><span class="fx-eyebrow">Preview</span><span class="bs-pv-ref">John 1</span></div><p class="bs-pv-t"><sup>1</sup> In the beginning was the Word, and the Word was with God, and the Word was God. <sup>2</sup> The same was in the beginning with God.</p><div class="bs-pv-row"><span class="bs-pv-btn">' + IC.book + 'Continue</span><span class="bs-pv-chip">Highlight</span></div></div></div>' +
      field("Font", '<div class="bs-fonts">' + FACES.map(f => '<button type="button" class="bs-font' + (face === f[0] ? " on" : "") + '" data-face="' + f[0] + '" style="font-family:' + f[2].replace(/"/g, "'") + '"><b>Aa</b><span>' + f[1] + "</span></button>").join("") + "</div>", "font") +
      field("Text size", '<input class="fx-range bs-range" data-range="size" type="range" min="14" max="30" step="1" value="' + p.size + '" aria-label="Text size">', "size", '<span class="v-size">' + p.size + "px</span>") +
      field("Line spacing", seg("lh", p.lh, [[1.5, "Tight"], [1.78, "Normal"], [2.1, "Roomy"], [2.4, "Airy"]]), "lh") +
      field("Text width", seg("width", s.width, [["narrow", "Narrow"], ["normal", "Normal"], ["wide", "Wide"]]), "width") +
      field("Margins", seg("margin", s.margin, [["s", "Small"], ["m", "Medium"], ["l", "Large"]]), "margin") +
      group("", row({ ic: IC.book, t: "Classic reading sheet", s: "The quick size, font and theme sheet", act: "classic", anchor: "classic" })) : "") +
      (part === "reset" ? '<button type="button" class="fx-btn block bs-quiet bs-reset" data-act="reset" data-anchor="reset">' + IC.refresh + "Reset look, text and reading view</button>" : "");
    el.querySelectorAll("[data-theme]").forEach(b => b.onclick = () => {
      const t = b.dataset.theme;
      clearPalette();
      if (t === "black") { setS({ themeMode: "black" }); FX.prefs.set("theme", "dark"); }
      else if (t === "system") { setS({ themeMode: "system" }); syncSystemTheme(); }
      else { setS({ themeMode: "" }); FX.prefs.set("theme", t); }
      applyAll(); rerender();
    });
    el.querySelectorAll("[data-accent]").forEach(b => b.onclick = () => { setS({ accent: b.dataset.accent }); rerender(); });
    el.querySelectorAll("[data-palette]").forEach(b => b.onclick = () => { if (S().mode === "night" || S().mode === "prayer") setMode(""); setPalette(b.dataset.palette); rerender(); });
    const palBox = el.querySelector(".bs-palettes");
    const paintCustomSwatch = c => { if (!palBox) return; palBox.style.setProperty("--btm-cus-a", c.bg); palBox.style.setProperty("--btm-cus-b", c.grad ? c.bg2 : c.bg); palBox.style.setProperty("--btm-cus-c", c.accent);
      const swc = palBox.querySelector(".btm-sw-custom"); if (swc) swc.classList.toggle("btm-sw-grad", !!c.grad); };
    paintCustomSwatch(cus);
    let btRaf = 0;
    const btLive = patch => { const c = Object.assign(customOf(S()), patch); paintCustomSwatch(c); cancelAnimationFrame(btRaf); btRaf = requestAnimationFrame(() => { setPalette("custom", c); const r = el.querySelector(".btm-ratio"); if (r) r.textContent = btDerive(c).ratio + ":1"; }); };
    el.querySelectorAll("[data-bt]").forEach(i => { i.oninput = () => btLive({ [i.dataset.bt]: i.value }); i.onchange = i.oninput; });
    el.querySelectorAll("[data-face]").forEach(b => b.onclick = () => { const f = FACES.find(x => x[0] === b.dataset.face); setS({ face: f[0] }); FX.prefs.set("font", f[3]); rerender(); });
    const r = el.querySelector('[data-range="size"]'); if (r) r.oninput = () => { FX.prefs.set("size", +r.value); el.querySelector(".v-size").textContent = r.value + "px"; };
    wire(el, {
      seg: (k, v) => { if (k === "lh") FX.prefs.set("lh", +v); else setS({ [k]: v }); },
      sw: (k, v) => { if (k !== "btgrad") return; btLive({ grad: v }); const r = el.querySelector(".btm-crow-bg2"), ci = r && r.querySelector("input"); if (r) r.classList.toggle("is-off", !v); if (ci) ci.disabled = !v; },
      act: async a => { if (a === "classic") { close(() => FX.readingSheet()); return; }
        if (a === "reset") { if (!(await bConfirm("Reset theme, colours, fonts, size and layout to the defaults? Your notes and highlights are not touched.", { title: "Reset the look?", okLabel: "Reset" }))) return;
        if (S().mode) setMode("");
        const cur = load(K_SET, {}); ["themeMode", "accent", "face", "width", "margin", "vnum", "layout", "density", "radius", "motion", "labels", "palette", "pbase", "pcls", "tv", "custom"].forEach(k => delete cur[k]); save(K_SET, cur);
        de.style.removeProperty("--fx-verse-font");
        ["size", "font", "lh", "theme"].forEach(k => FX.prefs.set(k, FX.prefs.defaults[k]));
        applyAll(); rerender(); toast("Appearance reset"); } }
    });
  }

  const CFA = () => { if (window.BibleyFathers) return window.BibleyFathers.prefs(); const p = load("bibley_fathers_v1", {}) || {}; return { fathers: p.fathers !== false, summa: p.summa !== false }; };
  PAGES.reading = { title: "Reading", render(el) {
    const s = S(), vs = document.getElementById("versionSelect");
    el.innerHTML = group("", row({ ic: IC.wheel, t: "How the page looks", s: "Verse numbers, layout, headings and red letters are in The Potter\u2019s Wheel", go: "potter", ga: "pw-readview" })) +
      group("Libraries", swRow("cfaFathers", "Church Fathers", "18 early church fathers and their writings, with portraits", CFA().fathers, "cfafathers", window.BibleyFathers ? window.BibleyFathers.icon : IC.book) +
        swRow("cfaSumma", "Summa Theologica", "St. Thomas Aquinas, every question and article. Also turns his Catena Aurea on the Gospels on or off, in the library and in Fathers on this verse", CFA().summa, "cfasumma", IC.book) +
        (window.BibleyFathers && window.BibleyFathers.visible() ? row({ ic: IC.book, t: "Open " + window.BibleyFathers.label(), s: "Also in the Books menu and More", act: "cfaopen" }) : ""), "libraries") +
      (() => { const T = window.BibleyStudyTools, sp = T ? T.prefs() : (load("bibley_study_v1", {}) || {}), on = k => sp[k] !== false, I = T ? T.icons : {};
        return group("Study tools", swRow("stWords", "Word study", "Tap a word in a KJV verse for its Greek or Hebrew word, Strong's number and meaning", on("words"), "stwords", I.words || IC.book) +
          swRow("stXref", "Cross-references", "Related verses for any verse you tap", on("xref"), "stxref", I.xref || IC.book) +
          swRow("stFathers", "Fathers on this verse", "What the Church Fathers and Aquinas said about a verse, with the Catena Aurea first on the Gospels", on("fathers"), "stfathers", I.fathers || IC.book) +
          swRow("stComm", "Commentaries", "Matthew Henry and Jamieson-Fausset-Brown, from More or a verse", on("comm"), "stcomm", I.comm || IC.book) +
          (T ? row({ ic: IC.info, t: "Sources & credits", s: "Where the study data comes from", act: "stcredits" }) : ""), "studytools"); })() +
      (window.BibleyReading ? group("Compare", swRow("cmpDiff", "Highlight differences", "Mark the words that differ between the two translations and show how different each chapter is", window.BibleyReading.diff.get(), "cmpdiff")) : "") +
      field("Bible version", '<select class="fx-input bs-select" data-anchor="version">' + (vs ? vs.innerHTML : "") + "</select>", "version") +
      group("", row({ ic: IC.data, t: "Offline Bibles", s: "What's saved on this phone \u00b7 Save for offline", go: "offline", anchor: "offline" }));
    const sel = el.querySelector(".bs-select"); if (vs && sel) { sel.value = vs.value; sel.onchange = () => { vs.value = sel.value; vs.dispatchEvent(new Event("change", { bubbles: true })); toast("Bible version: " + sel.options[sel.selectedIndex].text); }; }
    wire(el, { sw: (k, on) => {
      if (k === "cmpDiff" && window.BibleyReading) window.BibleyReading.diff.set(on);
      const stKey = { stWords: "words", stXref: "xref", stFathers: "fathers", stComm: "comm" }[k];
      if (stKey) setStudyPref(stKey, on);
      if (k === "cfaFathers" || k === "cfaSumma") { const patch = k === "cfaFathers" ? { fathers: on } : { summa: on }; if (window.BibleyFathers) window.BibleyFathers.setPrefs(patch); else { try { localStorage.setItem("bibley_fathers_v1", JSON.stringify(Object.assign(CFA(), patch))); } catch {} } rerender(); }
    }, act: async a => {
      if (a === "cfaopen" && window.BibleyFathers) { close(() => window.BibleyFathers.open(), 120); }
      if (a === "stcredits" && window.BibleyStudyTools) { close(() => window.BibleyStudyTools.credits(), 120); }
    } });
  } };

  function setStudyPref(k, on) { if (window.BibleyStudyTools) window.BibleyStudyTools.setPrefs({ [k]: on }); else { const cur = load("bibley_study_v1", {}) || {}; cur[k] = on; save("bibley_study_v1", cur); } }
  function pwReadView(el) {
    const s = S(), T = window.BibleyStudyTools, sp = T ? T.prefs() : (load("bibley_study_v1", {}) || {}), I = T ? T.icons : {};
    el.innerHTML = field("Verse numbers", seg("vnum", s.vnum, [["sup", "Small"], ["inline", "Inline"], ["hidden", "Hidden"]]), "vnum") +
      field("Layout", seg("layout", s.layout, [["paragraph", "Paragraph"], ["verse", "Verse per line"]]), "layout") +
      group("", (window.BibleySections ? (() => { const x = window.BibleySections.prefs(); return swRow("secHead", "Section headings", "Titles like \u201cThe Word Became Flesh\u201d above each passage", x.head, "sections") + (x.head ? swRow("secCtx", "Section context", "A line of background under a heading", x.ctx, "sectionctx") : ""); })() : "") +
        swRow("stRed", "Red letters", "The words of Jesus in red", sp.red !== false, "stred", I.words ? '<span class="bs-redl" aria-hidden="true">A</span>' : IC.book));
    wire(el, { seg: (k, v) => setS({ [k]: v }), sw: (k, on) => {
      if (k === "secHead" && window.BibleySections) { window.BibleySections.setPrefs({ head: on }); rerender(); }
      if (k === "secCtx" && window.BibleySections) window.BibleySections.setPrefs({ ctx: on });
      if (k === "stRed") setStudyPref("red", on);
    } });
  }

  const OB_BUSY = {};
  PAGES.offline = { title: "Offline Bibles", render(el) {
    const O = C.offline;
    if (!O) { el.innerHTML = group("", '<div class="bs-row bs-static"><span class="bs-t">Offline Bibles aren\u2019t available here.</span></div>'); return; }
    const ids = O.jsonIds(), cur = O.current();
    const line = st => st.state === "saved" ? "\u2713 Saved on this phone \u00b7 works offline"
      : st.state === "partial" ? "Partly saved: " + st.have.toLocaleString() + " of " + st.total.toLocaleString() + " " + (st.unit || "chapters") + " on this phone"
      : st.state === "never" ? "Not saved \u00b7 needs internet"
      : "Not saved on this phone" + (st.error ? " \u00b7 last try: " + st.error : "");
    const box = (id, title) => '<div class="bs-row bs-static ob-row" data-ob="' + esc(id) + '"><span class="bs-ic">' + IC.book + '</span><span class="bs-t">' + esc(title) + '<small class="ob-st" aria-live="polite">Checking\u2026</small></span><span class="ob-btns"></span></div>';
    el.innerHTML = '<p class="u-m-4px-6px-10px bs-note">Checked on this phone just now. \u201cSaved\u201d means the whole Bible is stored here and opens without internet.</p>' +
      (ids.indexOf(cur) < 0 ? group("You\u2019re reading", box(cur, O.versionName(cur)), "obcur") : "") +
      group("Whole Bibles you can save", ids.filter(id => !(O.isRemote && O.isRemote(id))).map(id => box(id, O.versionName(id) + (id === cur ? " \u00b7 reading now" : ""))).join(""), "objson") +
      (O.isRemote && ids.some(id => O.isRemote(id)) ? group("Other languages \u00b7 download when you pick them",
        '<label class="bs-row bs-static ob-find"><input type="search" class="ob-q" placeholder="Find a language" aria-label="Find a language" autocomplete="off" spellcheck="false"></label>' +
        ids.filter(id => O.isRemote(id)).map(id => { const L = (C.langBibles || []).find(o => o.id === id) || {}; return box(id, (L.english ? L.english + (L.native && L.native !== L.english ? " \u00b7 " + L.native : "") + " \u2014 " : "") + O.versionName(id) + (id === cur ? " \u00b7 reading now" : "")); }).join(""), "oblang") : "") +
      '<p class="u-m-8px-6px bs-note">Other translations (NKJV, NLT and more) are copyrighted: Bibley can only keep the chapters you open, and the oldest are dropped after about 1,500 chapters. The NET reads online only and is never kept on this phone. The King James Version is also what Bibley 3.0 reads offline.</p>';
    const paint = (rowEl, st) => {
      if (!rowEl || !el.isConnected) return;
      const id = rowEl.dataset.ob, stEl = rowEl.querySelector(".ob-st"), bt = rowEl.querySelector(".ob-btns");
      if (OB_BUSY[id]) { stEl.textContent = "Saving\u2026 (downloading and checking)"; bt.innerHTML = ""; return; }
      stEl.textContent = line(st) + (st.note && st.state !== "saved" ? " \u00b7 " + st.note : "");
      let edEl = rowEl.querySelector(".ob-ed");
      if (st.edition) { if (!edEl) { edEl = document.createElement("small"); edEl.className = "ob-st ob-ed"; stEl.insertAdjacentElement("afterend", edEl); } edEl.textContent = st.edition; } else if (edEl) edEl.remove();
      bt.innerHTML = st.canSave ? (st.state === "saved" ? '<button type="button" class="fx-btn small" data-obrm="' + esc(id) + '">Remove</button>' : '<button type="button" class="fx-btn small primary" data-obsave="' + esc(id) + '">' + (O.isRemote && O.isRemote(id) ? "Download" + (O.size && O.size(id) ? " \u00b7 " + (O.size(id) / 1048576).toFixed(1) + " MB" : "") : "Save for offline") + '</button>') : "";
      const sb = bt.querySelector("[data-obsave]"), rb = bt.querySelector("[data-obrm]");
      if (sb) sb.onclick = async () => {
        OB_BUSY[id] = 1; paint(rowEl, st);
        try { const ns = await O.save(id); delete OB_BUSY[id]; paint(rowEl, ns); toast(O.versionName(id) + " is saved on this phone"); }
        catch (e) { delete OB_BUSY[id]; const ns = await O.status(id); ns.error = String(e && e.message || e).replace(/^Couldn't save it: /, ""); paint(rowEl, ns); toast("Couldn't save " + O.versionName(id) + ": " + ns.error, 6000); }
      };
      if (rb) rb.onclick = async () => {
        if (!(await bConfirm("Remove " + O.versionName(id) + " from this phone? It downloads again the next time you open it online." + (id === "kjv" ? " Bibley 3.0 also reads the KJV, so it will need internet until the KJV is saved again." : ""), { title: "Remove offline Bible?", okLabel: "Remove" }))) return;
        paint(rowEl, await O.remove(id)); toast(O.versionName(id) + " removed from this phone");
      };
    };
    const q = el.querySelector(".ob-q");
    if (q) q.addEventListener("input", () => { const v = q.value.trim().toLowerCase(); el.querySelectorAll('[data-anchor="oblang"] .ob-row, .ob-row').forEach(r => { if (!(O.isRemote && O.isRemote(r.dataset.ob))) return; r.hidden = !!v && r.textContent.toLowerCase().indexOf(v) < 0; }); });
    el.querySelectorAll(".ob-row").forEach(r => O.status(r.dataset.ob).then(st => paint(r, st), e => { const sm = r.querySelector(".ob-st"); if (sm) sm.textContent = "Couldn't check: " + String(e && e.message || e).slice(0, 80); }));
  } };

  const BX = () => { if (window.BibleyExplore) return window.BibleyExplore.prefs(); const p = load("bibley_explore_v1", {}) || {}; return { maps: p.maps !== false, images: p.images !== false, friends: p.friends !== false, share: p.share === true }; };
  const BX_SET = patch => { if (window.BibleyExplore) window.BibleyExplore.setPrefs(patch); else { try { localStorage.setItem("bibley_explore_v1", JSON.stringify(Object.assign(BX(), patch))); } catch {} } };
  PAGES.explore = { title: "Maps, images & friends", render(el) {
    const x = BX(), signed = !!(window.BibleySync && window.BibleySync.isSignedIn());
    el.innerHTML = group("Maps & timelines", swRow("bxMaps", "Maps & timelines", "Bible maps with routes and places, and timelines of kings, prophets and more", x.maps, "bxmaps", BX_IC.map) +
        (x.maps && window.BibleyMaps ? row({ ic: BX_IC.map, t: "Open Bible maps", s: "Also in More (⋮) with Timelines and Places in this chapter", act: "bxopenmap" }) + row({ ic: BX_IC.time, t: "Open timelines", act: "bxopentime" }) : "")) +
      group("Verse images", swRow("bxImages", "Verse images", "Make image in the verse bar: backgrounds, fonts and text colour, saved as a picture", x.images, "bximages", BX_IC.img)) +
      group("Friends & groups", swRow("bxFriends", "Friends & groups", "Friends, encouragement and reading groups (needs a Bibley account)", x.friends, "bxfriends", BX_IC.users) +
        (x.friends ? swRow("bxShare", "Share my reading with friends", x.share ? "Friends see the chapters you read in their feed" : "Off: friends only see notes you choose to share", x.share, "bxshare", IC.eye) +
          row({ ic: BX_IC.users, t: "Open Friends & groups", s: signed ? "Also in More (⋮) and the Writings tab" : "Sign in first in Account & Cloud Sync", act: "bxopenfr" }) : "")) +
      '<p class="bs-note">Map data: OpenBible.info (CC BY 4.0) and Natural Earth (public domain). Friends and groups are private to the friends you accept; nothing is public.</p>';
    wire(el, { sw: (k, on) => {
      if (k === "bxMaps") { BX_SET({ maps: on }); rerender(); }
      if (k === "bxImages") { BX_SET({ images: on }); toast(on ? "Verse images are on" : "Verse images are off"); }
      if (k === "bxFriends") { BX_SET({ friends: on }); rerender(); }
      if (k === "bxShare") { BX_SET({ share: on }); toast(on ? "Friends will see what you read" : "Your reading is no longer shared"); if (on && !signed) toast("Sign in to share your reading with friends", 3500); rerender(); }
    }, act: a => {
      if (a === "bxopenmap" && window.BibleyMaps) close(() => window.BibleyMaps.open(), 120);
      if (a === "bxopentime" && window.BibleyMaps) close(() => window.BibleyMaps.openTimeline(), 120);
      if (a === "bxopenfr" && window.BibleyFriends) { if (!signed) nav("account", "acct"); else close(() => window.BibleyFriends.open(), 120); }
    } });
  } };

  PAGES.modes = { title: "Modes", render(el) {
    const s = S(), n = s.night;
    el.innerHTML = '<div class="bs-modes">' +
      MODES.map(m => '<div class="bs-mode' + (s.mode === m.id ? " on" : "") + '" data-anchor="m-' + m.id + '"><button type="button" class="bs-mode-main" data-mode="' + m.id + '"><span class="bs-ic">' + m.ic + '</span><span class="bs-t">' + esc(m.name) + "<small>" + esc(m.sub) + "</small></span></button>" + sw("mode:" + m.id, s.mode === m.id) + '<button type="button" class="bs-mode-edit" data-edit="' + m.id + '" aria-label="Customize ' + esc(m.name) + '">Customize' + IC.chev + "</button></div>").join("") + "</div>" +
      group("Night mode schedule", swRow("sched", "Turn on Night mode automatically", n.on ? (n.type === "sunset" ? "At sunset, about " + fmtMin(sunsetMin(new Date())) + ", until " + fmtMin(toMin(n.end)) : "From " + fmtMin(toMin(n.start)) + " to " + fmtMin(toMin(n.end))) : "Off", n.on, "sched", IC.sunset) +
        '<div class="bs-sched' + (n.on ? "" : " off") + '">' + seg("stype", n.type, [["sunset", "At sunset"], ["time", "At a set time"]]) +
        '<div class="bs-times">' + (n.type === "time" ? '<label>From<input type="time" class="fx-input" data-t="start" value="' + esc(n.start) + '"></label>' : "") + '<label>Until<input type="time" class="fx-input" data-t="end" value="' + esc(n.end) + '"></label></div>' + "</div>", "sched");
    el.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => { const id = b.dataset.mode; setMode(S().mode === id ? "" : id); rerender(); });
    el.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => nav("mode-" + b.dataset.edit));
    el.querySelectorAll('[data-t]').forEach(i => i.onchange = () => { const night = Object.assign({}, S().night, { [i.dataset.t]: i.value }); setS({ night }); nightTick(); });
    wire(el, {
      sw: (k, on) => { if (k.startsWith("mode:")) { setMode(on ? k.slice(5) : ""); rerender(); } if (k === "sched") { setS({ night: Object.assign({}, S().night, { on }) }); if (on) nightTick(); rerender(); } },
      seg: (k, v) => { if (k === "stype") { setS({ night: Object.assign({}, S().night, { type: v }) }); nightTick(); rerender(); } }
    });
  } };
  MODES.forEach(m => {
    PAGES["mode-" + m.id] = { title: m.name + " mode", render(el) {
      const s = S(), o = modeOpts(m.id), on = s.mode === m.id;
      el.innerHTML = '<div class="bs-mode-hero"><span class="bs-ic big">' + m.ic + '</span><div><b>' + esc(m.name) + " mode</b><small>" + esc(m.sub) + "</small></div></div>" +
        group("", swRow("on", on ? "On" : "Off", on ? "Turn off to go back to your own settings" : "Turn on to apply these changes", on)) +
        group("What it changes", m.opts.map(op => {
          if (op[3] === "range") return '<div class="bs-row bs-static bs-col"><span class="bs-t">' + esc(op[1]) + '<small class="v-' + op[0] + '">' + o[op[0]] + '%</small></span><input class="fx-range bs-range" type="range" min="0" max="60" step="5" value="' + o[op[0]] + '" data-mrange="' + op[0] + '"></div>';
          if (Array.isArray(op[3])) return '<div class="bs-row bs-static bs-col"><span class="bs-t">' + esc(op[1]) + "</span>" + seg("m:" + op[0], o[op[0]], op[3]) + "</div>";
          return swRow("o:" + op[0], op[1], "", !!o[op[0]]);
        }).join("")) +
        (m.id === "prayer" ? '<button type="button" class="fx-btn primary block" data-act="twg">' + IC.moon + "Start Time with God now</button>" : "") +
        (m.id === "night" ? '<button type="button" class="fx-btn block" data-go="modes" data-act="sched">' + IC.sunset + "Schedule Night mode</button>" : "");
      el.querySelectorAll("[data-mrange]").forEach(r => r.oninput = () => { el.querySelector(".v-" + r.dataset.mrange).textContent = r.value + "%"; setModeOpt(m.id, r.dataset.mrange, +r.value); });
      wire(el, {
        sw: (k, v) => { if (k === "on") { setMode(v ? m.id : ""); rerender(); } else if (k.startsWith("o:")) setModeOpt(m.id, k.slice(2), v); },
        seg: (k, v) => { if (k.startsWith("m:")) setModeOpt(m.id, k.slice(2), v); },
        act: a => { if (a === "twg" && window.BibleyDevice) { close(() => window.BibleyDevice.openFocus(), 150); } if (a === "sched") { history.back(); } }
      });
    } };
  });

  function orderList(kind, names, order, hidden, locked) {
    return order.map((k, i) => '<div class="bs-row bs-static bs-ord" data-k="' + k + '"><span class="bs-t">' + esc(names[k]) + '</span><span class="bs-ordb"><button type="button" class="bs-mini" data-mv="' + kind + ':' + k + ':-1"' + (i === 0 ? " disabled" : "") + ' aria-label="Move up">' + IC.up + '</button><button type="button" class="bs-mini" data-mv="' + kind + ':' + k + ':1"' + (i === order.length - 1 ? " disabled" : "") + ' aria-label="Move down">' + IC.down + "</button></span>" + (locked === k ? '<span class="bs-lock" title="Always shown">' + IC.lock + "</span>" : sw(kind + "-show:" + k, !hidden.includes(k))) + "</div>").join("");
  }
  function pwHomeNav(el) {
    const s = S();
    const dock = s.dock.filter(k => DOCK_NAMES[k]); Object.keys(DOCK_NAMES).forEach(k => { if (!dock.includes(k)) addMissingTab(dock, k); });
    const TODAY_NAMES = TN(); const today = s.today.filter(k => TODAY_NAMES[k]); Object.keys(TODAY_NAMES).forEach(k => { if (!today.includes(k)) today.push(k); });
    if (!NAT) today.splice(0, today.length, ...today.filter(k => k !== "widgets"));
    el.innerHTML = '<div class="bs-dockpv" data-anchor="dock">' + dock.filter(k => k === "aa" || !s.dockHidden.includes(k)).map(k => "<span>" + esc(DOCK_NAMES[k]) + "</span>").join("") + "</div>" +
      group("Bottom bar", orderList("dock", DOCK_NAMES, dock, s.dockHidden, "aa")) +
      group("", swRow("labels", "Show labels under icons", "", s.labels, "labels")) +
      group("Today cards", orderList("today", TODAY_NAMES, today, s.todayHidden), "today") +
      '<button type="button" class="fx-btn block" data-act="resetlayout">' + IC.refresh + "Reset layout</button>";
    el.querySelectorAll("[data-mv]").forEach(b => b.onclick = () => {
      const [kind, k, d] = b.dataset.mv.split(":"); const arr = (kind === "dock" ? dock : today).slice(); const i = arr.indexOf(k), j = i + (+d);
      if (j < 0 || j >= arr.length) return; arr.splice(i, 1); arr.splice(j, 0, k); setS({ [kind]: arr }); rerender();
    });
    wire(el, {
      sw: (k, on) => {
        if (k === "labels") { setS({ labels: on }); rerender(); return; }
        const [kind, key] = k.split("-show:"); const field = kind === "dock" ? "dockHidden" : "todayHidden";
        let h = (S()[field] || []).filter(x => x !== key); if (!on) h.push(key);
        if (kind === "dock" && Object.keys(DOCK_NAMES).filter(x => x !== "aa" && !h.includes(x)).length === 0) { toast("Keep at least one tab next to Settings"); rerender(); return; }
        const patch = { [field]: h }; if (kind === "today" && key === "widgets" && on) patch.widgetCardHidden = false;
        setS(patch); rerender();
      },
      act: a => { if (a === "resetlayout") { setS({ dock: DEF.dock, dockHidden: DEF.dockHidden.slice(), today: DEF.today, todayHidden: [], labels: true, widgetCardHidden: false }); rerender(); toast("Layout reset"); } }
    });
  }

  PAGES.widgets = { title: "Widgets", render(el) {
    const s = S();
    el.innerHTML = (NAT ? "" : '<p class="bs-note">Widgets come with the Bibley Android app.</p>') +
      (widgetNote() ? '<p class="bs-note">' + esc(widgetNote()) + "</p>" : "") +
      '<div class="bs-wgrid">' + WIDGETS.map(w => '<div class="bs-wcell">' + widgetMock(w[0]) + "<b>" + esc(w[1]) + "</b><small>" + esc(w[2]) + "</small>" + (canPin(w[0]) ? '<button type="button" class="fx-btn small block" data-pin="' + w[0] + '"' + (NAT ? "" : " disabled") + ">" + IC.plus + "Add</button>" : '<button type="button" class="fx-btn small block" data-run="' + w[0] + '">' + RUN_LABEL[w[0]] + "</button>") + "</div>").join("") + "</div>" +
            (NAT ? group("", swRow("card", "Show the widgets card on Today", "", !s.widgetCardHidden && !s.todayHidden.includes("widgets"))) : "");
    wireWidgets(el);
    wire(el, { sw: (k, on) => { if (k === "card") setS({ widgetCardHidden: !on, todayHidden: S().todayHidden.filter(x => x !== "widgets").concat(on ? [] : ["widgets"]) }); } });
  } };

  PAGES.device = { title: "Notifications & device", render(el) {
    el.innerHTML = '<div class="dv-settings-slot bs-devslot"></div>' + (window.BibleyDevice ? "" : '<p class="bs-note">Device settings are still loading.</p>');
    if (window.BibleyDevice) window.BibleyDevice.mountSettings(el.querySelector(".dv-settings-slot"));
  } };

  PAGES.study = { title: "Study & notes", render(el) {
    let d = ""; try { d = localStorage.getItem("bibley_ai_depth_v1") || ""; } catch {}
    el.innerHTML = field("Study AI answers", seg("depth", d, [["simple", "Simple"], ["", "Normal"], ["deep", "Deep"]]), "depth") +
      group("", row({ ic: IC.notes, t: "Study Notebook", s: "Notebooks, templates, highlights", act: "nb", anchor: "nb" }) +
        row({ ic: IC.star, t: "My Bible", s: "Highlights, notes and bookmarks", act: "mb" }) +
        row({ ic: IC.flame, t: "Reading plans", s: (FX.plan() ? FX.plan().name + " \u00b7 day " + FX.plan().day : "Pick a plan"), act: "plans", anchor: "plans" }) +
        (window.BibleyRecap ? row({ ic: window.BibleyRecap.icon, t: "Recap", s: "Your day, week, month and year in Bibley", act: "recap", anchor: "recap" }) + row({ ic: window.BibleyRecap.icon, t: "Your year", s: "Your " + new Date().getFullYear() + " in Bibley", act: "recapyear", anchor: "recapyear" }) : "") +
        row({ ic: IC.study, t: "Memory verses", s: mvSub(), act: "mem", anchor: "mem" })) +
      (() => { const M = window.BibleyMemVerse, p = M ? M.prefs() : Object.assign({ on: true, goal: 0, tr: "reader" }, load("bibley_memverses_prefs_v1", {}) || {}), ic = M ? M.icon : IC.study;
        return group("Memory verses", swRow("mvOn", "Memory verses", "Flashcards with spaced repetition: each verse comes back right before you'd forget it. Memorize is in the verse bar", p.on !== false, "mvon", ic), "mvsec") +
          (p.on !== false ? field("Daily review goal", seg("mvGoal", p.goal || 0, [[0, "Off"], [5, "5"], [10, "10"], [20, "20"], [30, "30"]]), "mvgoal") +
            field("Show memory verses in", seg("mvTr", p.tr === "added" ? "added" : "reader", [["reader", "Reader\u2019s translation"], ["added", "Translation added in"]]), "mvtr") +
            '<p class="bs-note">The reader\u2019s translation follows the version you\u2019re reading; if a verse can\u2019t load in it, the KJV is shown.</p>' : ""); })() +
      (() => { const P = window.BibleyProgress, on = P ? P.visible() : (load("bibley_progress_prefs_v1", {}) || {}).on !== false, ic = P ? P.icon : IC.book;
        return group("Reading progress", swRow("pgOn", "Reading progress", "How much of the Bible you've read. Tick off books, chapters and verses", on, "pgon", ic) +
          (on && P ? row({ ic, t: "Open reading progress", s: (() => { try { const st = P.stats(); return (st.pct >= 10 || st.pct === 0 ? Math.floor(st.pct) : st.pct) + "% read \u00b7 also in Books and More"; } catch { return "Also in Books and More"; } })(), act: "pgopen" }) + row({ ic: P.markIcon, t: P.MARK_T, s: P.MARK_S, act: "pgmark" }) : "") +
          row({ ic: IC.trash || IC.book, t: "Reset reading progress", s: "Clear every chapter and verse marked read", act: "pgreset", anchor: "pgreset" }), "pgsec"); })() +
      (() => { const W = window.BibleyWriteHelp, p = W ? W.prefs() : Object.assign({ helper: true, proverb: true }, load("bibley_write_v1", {}) || {}), I = W ? W.icons : {};
        return group("Writing", swRow("whHelper", "Writing helper", "Get feedback on a note or writing: strengths, what's unclear, suggestions and Scripture that supports or challenges it", p.helper !== false, "whhelper", I.feedback || IC.notes) +
          swRow("whProverb", "Proverb maker", "Turn a notebook paragraph into a short Proverbs-style saying drawn from related verses (AI-written, not Scripture)", p.proverb !== false, "whproverb", I.proverb || IC.book), "writing"); })() +
      (window.BibleyRecap ? group("Recap", swRow("rcToday", "Recap cards on Today", "Today so far, last month in its first week, and your year from Dec 1 to Jan 15", (load("bibley_recap_v1", {}) || {}).today !== false, "rctoday", window.BibleyRecap.icon), "recapsec") : "") +
      (window.BibleyRecap ? field("Recap week starts on", seg("recapWeek", window.BibleyRecap.weekStart(), [["auto", "Automatic"], ["0", "Sunday"], ["1", "Monday"]]), "recapweek") +
        '<p class="bs-note">Automatic follows your device\u2019s region (' + (window.BibleyRecap.weekStartResolved() === 0 ? "Sunday" : "Monday") + ").</p>" : "");
    wire(el, { sw: (k, on) => { if (k === "mvOn") { const M = window.BibleyMemVerse; if (M) M.setPrefs({ on }); else { const p = load("bibley_memverses_prefs_v1", {}) || {}; p.on = on; save("bibley_memverses_prefs_v1", p); } toast(on ? "Memory verses are on" : "Memory verses are off"); rerender(); return; } if (k === "rcToday") { if (window.BibleyRecapStory) window.BibleyRecapStory.setPrefs({ today: on }); else { const p = load("bibley_recap_v1", {}) || {}; p.today = on; save("bibley_recap_v1", p); } toast(on ? "Recap cards on Today are on" : "Recap cards on Today are off"); return; } if (k === "pgOn") { if (window.BibleyProgress) window.BibleyProgress.setPrefs({ on }); else save("bibley_progress_prefs_v1", { on }); toast(on ? "Reading progress is on" : "Reading progress is off"); rerender(); return; } const key = { whHelper: "helper", whProverb: "proverb" }[k]; if (!key) return; if (window.BibleyWriteHelp) window.BibleyWriteHelp.setPrefs({ [key]: on }); else { const cur = load("bibley_write_v1", {}) || {}; cur[key] = on; save("bibley_write_v1", cur); } toast((key === "helper" ? "Writing helper " : "Proverb maker ") + (on ? "on" : "off")); },
      seg: (k, v) => { if (k === "mvGoal" || k === "mvTr") { const M = window.BibleyMemVerse, patch = k === "mvGoal" ? { goal: +v } : { tr: v }; if (M) M.setPrefs(patch); else { const p = Object.assign(load("bibley_memverses_prefs_v1", {}) || {}, patch); save("bibley_memverses_prefs_v1", p); } if (k === "mvGoal") toast(+v ? "Daily goal: " + v + " reviews" : "Daily goal off"); return; } if (k === "recapWeek") { if (window.BibleyRecap) window.BibleyRecap.setWeekStart(v); return; } try { if (v) localStorage.setItem("bibley_ai_depth_v1", v); else localStorage.removeItem("bibley_ai_depth_v1"); } catch {} toast("Study AI: " + (v || "normal")); },
      act: async a => {
        if (a === "pgreset") { if (!(await bConfirm("Every chapter and verse marked read is cleared, including chapters marked in the reader. Your streak and reading plan stay.", { title: "Reset reading progress?", okLabel: "Reset", danger: true }))) return; if (window.BibleyProgress) window.BibleyProgress.reset(); else { try { localStorage.removeItem("bibley_progress_v1"); localStorage.removeItem("bibley_read_v1"); } catch {} } toast("Reading progress reset"); rerender(); return; }
        close(() => {
        if (a === "pgopen" && window.BibleyProgress) window.BibleyProgress.open();
        if (a === "pgmark" && window.BibleyProgress) window.BibleyProgress.openMark();
        if (a === "nb") { const b = document.querySelector('.fx-dock [data-a="notes"]'); if (b) b.click(); }
        if (a === "mb") FX.open.myBible(); if (a === "plans") FX.open.plans();
        if (a === "recap" && window.BibleyRecap) window.BibleyRecap.open();
        if (a === "recapyear" && window.BibleyRecap) window.BibleyRecap.open({ tab: "year" });
        if (a === "mem") { const M = window.BibleyMemVerse; if (M && M.enabled()) M.open(); else if (window.BibleyStudio) window.BibleyStudio.memoryList(); }
      }, 150); } });
  } };

  PAGES.audio = { title: "Audio", render(el) {
    const s = S(), BV = window.BibleyVoice;
    let html = "";
    if (BV && BV.supported()) {
      const p = BV.prefs(), vs = BV.state();
      const status = vs.state === "ready" || vs.cached ? "Downloaded. Works offline." : vs.state === "downloading" ? "Downloading " + (vs.pct || 0) + "%" : vs.state === "loading" ? "Getting ready…" : vs.state === "error" ? "Couldn't load Bibley Voice. Reading uses your device voice." : "Not downloaded yet (about 92 MB, one time).";
      html += field("Voice", seg("bvmode", p.mode, [["natural", "Bibley Voice"], ["device", "Device voice"]]) +
        `<div class="bv-status" data-bv-status>${esc(p.mode === "natural" ? status : "Uses your phone's text-to-speech, picking its most natural voice.")}</div>`, "voice");
      if (p.mode === "natural") {
        html += field("Reader", `<div class="bv-voices">${BV.VOICES.map(v => `<div class="bv-voice${v[0] === p.voice ? " on" : ""}" role="button" tabindex="0" data-bv="${v[0]}"><span class="bv-vn"><b>${esc(v[1])}</b><small>${esc(v[2])}</small></span><button type="button" class="bv-play" data-bvplay="${v[0]}">Play</button></div>`).join("")}</div>` +
          (vs.state === "ready" || vs.cached ? "" : `<button type="button" class="u-mt-12px fx-btn primary block" data-bvdl>Download Bibley Voice</button>`), "reader");
      }
    }
    // 2026-12-28 (v159) recorded human narration is back for the BSB and WEB; every other version (and those two offline) uses the one Bibley Voice
    const BN = window.BibleyNarration;
    if (BN) html += group("", swRow("bnOn", "Recorded narration when available", "The Berean Standard Bible is read by Barry Hays and the World English Bible by David Williams, recorded by people. Each chapter streams; other versions, and these two offline, are read by the one voice above.", BN.enabled(), "narration"));
    const VC = window.BibleyVoiceClean;
    if (VC && VC.supported()) html += group("Microphone", swRow("vcOn", "Clean up my microphone (voiceclean)", "Removes hum, background noise and clicks from your voice before Bibley hears it, in Call Bibley, notebook dictation and Fellowship calls. Runs on this device.", VC.enabled(), "voiceclean"));
    html += field("Read aloud speed", seg("tts", s.tts, [[0.75, "Slow"], [0.95, "Normal"], [1.15, "Fast"], [1.35, "Faster"]]), "tts");
    if (window.BibleyDrama) html += window.BibleyDrama.settingsHtml();
    el.innerHTML = html;
    if (window.BibleyDrama) window.BibleyDrama.wireSettings(el, () => PAGES.audio.render(el));
    wire(el, { seg: (k, v) => { if (k === "bvmode") { BV.setPrefs({ mode: v, asked: true }); PAGES.audio.render(el); } else setS({ tts: +v }); },
      sw: (k, on) => { if (k === "vcOn" && VC) { VC.setEnabled(on); toast(on ? "Microphone cleanup is on" : "Microphone cleanup is off"); return; } if (k === "bnOn" && BN) { BN.setEnabled(on); toast(on ? "Recorded narration is on" : "Recorded narration is off"); } } });
    if (!BV || !BV.supported()) return;
    el.querySelectorAll("[data-bv]").forEach(row => { const pick = () => { BV.setPrefs({ voice: row.dataset.bv, asked: true }); el.querySelectorAll("[data-bv]").forEach(r => r.classList.toggle("on", r === row)); }; row.onclick = e => { if (!e.target.closest("[data-bvplay]")) pick(); }; row.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }; });
    el.querySelectorAll("[data-bvplay]").forEach(b => b.onclick = () => {
      if (b.dataset.playing) { BV.stop(); return; }
      el.querySelectorAll("[data-bvplay]").forEach(x => { x.textContent = "Play"; delete x.dataset.playing; });
      BV.setPrefs({ asked: true }); b.dataset.playing = "1"; b.textContent = BV.state().state === "ready" ? "Playing…" : "Loading…";
      BV.preview(b.dataset.bvplay, () => { b.textContent = "Play"; delete b.dataset.playing; });
    });
    const dl = el.querySelector("[data-bvdl]"); if (dl) dl.onclick = () => { BV.setPrefs({ asked: true }); dl.disabled = true; BV.download().then(() => PAGES.audio.render(el), () => PAGES.audio.render(el)); };
    const stEl = el.querySelector("[data-bv-status]");
    if (stEl && BV.prefs().mode === "natural") { const off = BV.on(vs => { if (!stEl.isConnected) { off(); return; }
      stEl.textContent = vs.state === "ready" ? "Downloaded. Works offline." : vs.state === "downloading" ? "Downloading " + (vs.pct || 0) + "%" : vs.state === "loading" ? "Getting ready…" : vs.state === "error" ? "Couldn't load Bibley Voice. Reading uses your device voice." : stEl.textContent;
      el.querySelectorAll("[data-bvplay][data-playing]").forEach(x => { if (vs.state === "ready") x.textContent = "Playing…"; });
      if (vs.state === "ready" && el.querySelector("[data-bvdl]")) el.querySelector("[data-bvdl]").remove(); }); }
  } };

  function storageRows() {
    const rows = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); const v = localStorage.getItem(k) || ""; rows.push([k, (k.length + v.length) * 2]); } } catch {}
    return rows.sort((a, b) => b[1] - a[1]);
  }
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : (n / 1024).toFixed(1) + " KB";
  let acctTab = "in", acctPw = false, acctBusy = false;
  const ago = t => { if (!t) return "never"; const d = Math.round((Date.now() - t) / 1000); if (d < 45) return "just now"; if (d < 3600) return Math.round(d / 60) + " min ago"; if (d < 86400) return Math.round(d / 3600) + " h ago"; return new Date(t).toLocaleDateString(); };
  const syncWord = s => s.state === "syncing" ? "Syncing\u2026" : s.state === "offline" ? "Offline" : s.state === "error" ? "Sync paused" : !s.auto ? "Auto-sync off" : s.lastSync ? "Synced" : "Signed in";
  function acctSub() {
    const B = window.BibleySync; if (!B) return "Loading\u2026";
    const s = B.status();
    return s.signedIn ? "Signed in as @" + s.user.username + " \u00b7 " + syncWord(s) : "Not signed in \u00b7 Sync notes & highlights across devices";
  }
  function acctBadge() {
    const B = window.BibleySync, s = B ? B.status() : null;
    return '<span class="bs-tag bs-acb' + (s && s.signedIn ? " on" : "") + '">' + (s && s.signedIn ? esc(syncWord(s)) : "Sign in") + "</span>";
  }
  function acctExtras(s) {
    const MV = window.BibleyMove, CA = window.BibleyCloudAI, onTab = s.signedIn && s.server === "tab";
    let h = "";
    if (MV) h += group("Backup", row({ ic: IC.data, t: "Download my backup", s: "A file with your synced data and Writings", act: "bkdown" }) + row({ ic: IC.refresh, t: "Restore from a backup", s: "Put a backup file into your account on the new server", act: "bkup" }));
    if (s.signedIn && !onTab && CA) h += group("Bibley Cloud", row({ ic: IC.chip, t: "Request unlimited", s: "100 Bibley Cloud replies a day \u00b7 checking\u2026", act: "unl", anchor: "acctai" }) + '<div class="bs-acadm" hidden>' + row({ ic: IC.shield, t: "Admin dashboard", s: "Users, sign-ups, activity, AI use, requests", act: "adm" }) + "</div>");
    return h;
  }
  function acctExtrasWire(el) {
    const CA = window.BibleyCloudAI;
    if (CA) {
      const r = el.querySelector('[data-act="unl"] small');
      if (r) CA.quota(true).then(q => { if (r.isConnected) r.textContent = q.unlimited ? "You have unlimited Bibley Cloud" : q.remaining + " of " + q.limit + " Bibley Cloud replies left today" + (q.request && q.request.status === "pending" ? " \u00b7 request sent" : ""); }).catch(() => { if (r.isConnected) r.textContent = "100 Bibley Cloud replies a day"; });
      CA.isAdmin().then(v => { const a = el.querySelector(".bs-acadm"); if (a && v) a.hidden = false; });
    }
    el.querySelectorAll('[data-act="move"],[data-act="bkdown"],[data-act="bkup"],[data-act="unl"],[data-act="adm"]').forEach(b => b.addEventListener("click", e => {
      e.stopPropagation(); const a = b.dataset.act, MV = window.BibleyMove;
      if (a === "move" && MV) MV.open(); if (a === "bkdown" && MV) MV.downloadBackup(b); if (a === "bkup" && MV) MV.pickRestore();
      if (a === "unl" && CA) CA.openUnlimited(); if (a === "adm" && CA) CA.openAdmin();
    }, true));
  }
  PAGES.account = { title: "Account & Cloud Sync", render(el) {
    const B = window.BibleySync;
    if (!B) { el.innerHTML = '<p class="bs-note">Account & Cloud Sync is still loading.</p>'; return; }
    const s = B.status();
    if (!s.signedIn) {
      const up = acctTab === "up";
      el.innerHTML = '<div data-anchor="acct"></div>' +
        seg("acctab", acctTab, [["in", "Sign In"], ["up", "Create Account"]]) +
        '<form class="bs-acct-form" autocomplete="on" novalidate>' +
          '<label class="bs-acct-l">Username<input class="fx-input" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="24" placeholder="e.g. oliver_reads" required></label>' +
          '<label class="bs-acct-l">Password<input class="fx-input" name="password" type="password" autocomplete="' + (up ? "new-password" : "current-password") + '" maxlength="200" placeholder="' + (up ? "At least 6 characters" : "Your password") + '" required></label>' +
          (up ? '<label class="bs-acct-l">Display name <i>(optional)</i><input class="fx-input" name="display_name" autocomplete="nickname" maxlength="40" placeholder="How your name shows"></label>' : "") +
          '<p class="bs-acct-err" role="alert" hidden></p>' +
          '<button type="submit" class="fx-btn primary block bs-acct-go">' + (up ? "Create Account" : "Sign In") + "</button>" +
        "</form>" +
        (s.error ? '<p class="bs-note">' + esc(s.error) + "</p>" : "") +
        (up ? "" : '<p class="bs-note">Had a Bibley account before? Sign in with the same username and password: Bibley moves it to its new server for you.</p>') + acctExtras(s);
      acctExtrasWire(el);
      const f = el.querySelector("form"), err = el.querySelector(".bs-acct-err"), go = el.querySelector(".bs-acct-go");
      f.onsubmit = e => {
        e.preventDefault(); if (acctBusy) return;
        const u = f.username.value.trim(), pw = f.password.value, dn = f.display_name ? f.display_name.value.trim() : "";
        const bad = !/^[A-Za-z0-9_-]{3,24}$/.test(u) ? "Username must be 3-24 letters, numbers, _ or -" : pw.length < 6 ? "Password must be at least 6 characters" : "";
        if (bad) { err.textContent = bad; err.hidden = false; return; }
        acctBusy = true; go.disabled = true; go.classList.add("bs-busy"); go.setAttribute("aria-busy", "true"); go.textContent = up ? "Creating account\u2026" : "Signing in\u2026"; err.hidden = true;
        (up ? B.register(u, pw, dn) : B.login(u, pw)).then(st2 => {
          acctBusy = false; acctPw = false;
          toast((up ? "Account created" : "Signed in") + " \u00b7 " + (st2.state === "ok" ? "Synced \u2713" : "will sync when online"));
          if (el.isConnected) rerender();
        }).catch(x => { acctBusy = false; if (!el.isConnected) return; go.disabled = false; go.classList.remove("bs-busy"); go.removeAttribute("aria-busy"); go.textContent = up ? "Create Account" : "Sign In"; err.textContent = String(x && x.message || x); err.hidden = false; });
      };
      wire(el, { seg: (k, v) => { if (k === "acctab") { acctTab = v; rerender(); } } });
      return;
    }
    const u = s.user;
    el.innerHTML = group("", '<div class="bs-row bs-static" data-anchor="acct"><span class="bs-ic">' + IC.user + '</span><span class="bs-t">' + esc(u.display_name || u.username) + "<small>@" + esc(u.username) + "</small></span>" + acctBadge() + "</div>" +
        '<div class="bs-row bs-static"><span class="bs-ic">' + IC.sync + '</span><span class="bs-t">Cloud Sync<small class="acct-st"></small></span></div>' +
        '<div class="ai-btns"><button type="button" class="fx-btn small primary" data-act="syncnow">Sync Now</button></div>') +
      group("", swRow("autosync", "Auto-sync", "Sync when Bibley opens and as you study", s.auto, "autosync")) + acctExtras(s) +
      group("Account", row({ ic: IC.lock, t: "Change Password", s: "Signs out your other devices", act: "pw" }) +
        (acctPw ? '<form class="bs-acct-form bs-acct-pw" novalidate><label class="bs-acct-l">Current password<input class="fx-input" name="cur" type="password" autocomplete="current-password" maxlength="200"></label><label class="bs-acct-l">New password<input class="fx-input" name="nw" type="password" autocomplete="new-password" maxlength="200" placeholder="At least 6 characters"></label><p class="bs-acct-err" role="alert" hidden></p><button type="submit" class="fx-btn small primary">Save new password</button></form>' : "") +
        row({ ic: IC.back, t: "Sign Out", s: "Your data stays on this device", act: "out" }) +
        row({ ic: IC.trash, t: "Delete Account", s: "Removes your account and its cloud data", act: "del" }));
    acctExtrasWire(el);
    const stEl = el.querySelector(".acct-st");
    const paint = x => { if (!stEl.isConnected) return; stEl.textContent = (x.state === "syncing" ? "Syncing\u2026" : x.state === "offline" ? "Offline \u00b7 will sync when you're back online" : x.state === "error" ? "Couldn't sync: " + x.error : (x.keys || 0) + " items synced \u00b7 last synced " + ago(x.lastSync)); const b = el.querySelector(".bs-acb"); if (b) b.outerHTML = acctBadge(); };
    paint(s);
    const un = B.on(x => { if (!el.isConnected) { un(); return; } if (!x.signedIn) { rerender(); return; } paint(x); });
    B.me().then(() => paint(B.status())).catch(() => {});
    const pwf = el.querySelector(".bs-acct-pw");
    if (pwf) pwf.onsubmit = e => {
      e.preventDefault(); const er = pwf.querySelector(".bs-acct-err");
      if (pwf.nw.value.length < 6) { er.textContent = "New password must be at least 6 characters"; er.hidden = false; return; }
      const sb = pwf.querySelector('button[type="submit"]'); if (sb.disabled) return;
      sb.disabled = true; sb.classList.add("bs-busy"); sb.textContent = "Saving\u2026"; er.hidden = true;
      B.changePassword(pwf.cur.value, pwf.nw.value).then(() => { acctPw = false; toast("Password changed"); rerender(); }).catch(x => { sb.disabled = false; sb.classList.remove("bs-busy"); sb.textContent = "Save new password"; er.textContent = String(x && x.message || x); er.hidden = false; });
    };
    wire(el, {
      sw: (k, v) => { if (k === "autosync") { B.setAuto(v); toast(v ? "Auto-sync is on" : "Auto-sync is off"); } },
      act: async a => {
        if (a === "syncnow") B.sync().then(x => toast(x.state === "ok" ? "Synced \u2713" : "Couldn't sync")).catch(x => toast("Couldn't sync: " + String(x && x.message || x).slice(0, 80), 4000));
        if (a === "pw") { acctPw = !acctPw; rerender(); }
        if (a === "out" && await bConfirm("Sign out of @" + u.username + "? Everything stays on this device.", { title: "Sign out?", okLabel: "Sign out" })) B.logout().then(() => { toast("Signed out"); rerender(); });
        if (a === "del") {
          if (!(await bConfirm("Delete the account @" + u.username + " and all of its cloud data? Your data on this device stays.", { title: "Delete account?", okLabel: "Delete account", danger: true }))) return;
          const pw = await bPrompt("Type your password to delete @" + u.username + ":", "", { title: "Confirm with password", okLabel: "Delete account", danger: true, type: "password" }); if (!pw) return;
          toast("Deleting\u2026"); B.deleteAccount(pw).then(() => { toast("Account deleted"); rerender(); }).catch(x => toast("Couldn't delete: " + String(x && x.message || x).slice(0, 80), 4000));
        }
      }
    });
  } };

  PAGES.aiengine = { title: "AI Engine", render(el) {
    const L = window.BibleyLocalAI;
    if (!L) { el.innerHTML = '<p class="bs-note">The AI engine switcher is still loading.</p>'; return; }
    const c = L.getConfig(), s0 = L.status(), local = c.mode === "local", MS = L.MODELS || [], noLocal = !!(L.localAllowed && !L.localAllowed());
    const be = (v, t, sub) => '<button type="button" class="bs-row bs-pick' + (c.backend === v ? " on" : "") + '" data-act="be-' + v + '"><span class="bs-t">' + esc(t) + "<small>" + esc(sub) + '</small></span><span class="bs-check">' + (c.backend === v ? "\u2713" : "") + "</span></button>";
    const card = (m, i) => { const on = local && c.modelId === m.id;
      const runs = (m.backends || []).map(b => b === "webgpu" ? "WebGPU" : "CPU").join(" or ") || "n/a";
      return '<div class="ai-model' + (on ? " on" : "") + '" data-model="' + m.id + '" data-anchor="aimodel' + (i + 1) + '"><div class="ai-mh"><span class="ai-mname">' + esc(m.name) + "</span>" + (m.tag === "Recommended" ? '<em class="ai-fam bibley">Recommended</em>' : "") + (on ? '<span class="ai-use">In use</span>' : "") + "</div>" +
        '<div class="ai-msub">' + esc(m.about) + " \u00b7 " + esc(m.params) + " parameters" + (m.tag === "Recommended" || String(m.about || "").indexOf(m.tag) === 0 ? "" : " \u00b7 " + esc(m.tag)) + " \u00b7 " + esc(m.size) + "</div>" +
        '<p class="ai-mdesc">' + esc(m.desc) + ' Full King James verse lookup and teachings built in.</p><div class="ai-mid">Runs on: ' + esc(runs) + '</div><div class="u-m-4px-0-0 ai-mav bs-note"></div>' +
        (m.id === "bibley-3.0" && window.BibleyV3 ? '<div class="ai-v3"><button type="button" class="bs-row bs-pick' + (window.BibleyV3.prefs().lite ? " on" : "") + '" data-act="v3lite"><span class="bs-t">Lite mode<small>Look-ups only: no language model download. Verses, word meanings, Hebrew and Greek still work</small></span><span class="bs-check">' + (window.BibleyV3.prefs().lite ? "\u2713" : "") + '</span></button><div class="ai-v3d"><span class="ai-v3s">Word brain: checking\u2026</span><button type="button" class="fx-btn small" data-act="v3data">Download for offline</button></div><p class="bs-note">Sources: Strong\u2019s Hebrew and Greek dictionaries (1890, public domain; JSON by Open Scriptures, CC BY-SA), Webster\u2019s 1913 dictionary (public domain), Hebrew Bible: Open Scriptures Hebrew Bible / Westminster Leningrad Codex (CC BY 4.0), Greek NT: Robinson\u2013Pierpont Byzantine Textform 2018 (public domain), KJV with Strong\u2019s numbers (public domain).</p></div>' : "") +
        '<div class="ai-mst">Checking\u2026</div><div class="ai-prog" hidden><i></i></div><div class="ai-btns">' +
        (on ? "" : '<button type="button" class="fx-btn small primary" data-act="use-' + m.id + '">Use this model</button>') +
        '<button type="button" class="fx-btn small' + (on ? " primary" : "") + '" data-act="dl-' + m.id + '">Download &amp; Load</button><button type="button" class="fx-btn small" data-act="test-' + m.id + '">Test</button><button type="button" class="fx-btn small" data-act="clear-' + m.id + '">Clear</button></div></div>'; };
    const tier = L.cloudTier ? L.cloudTier(c) : "api", pickTier = c.tier === "auto" ? tier : c.tier, bst = L.bcStatus ? L.bcStatus() : "signedout";
    const bcNote = bst === "tab" ? '<div class="u-m-8px-0-2px bs-banner bs-movebn">' + IC.sync + '<span>Bibley is moving your account to its new server by itself. Bibley Cloud works as soon as that finishes.</span></div>'
      : bst === "signedout" ? '<div class="u-m-8px-0-2px bs-banner">' + IC.user + '<span>Sign in or make a free account to use Bibley Cloud</span><button type="button" class="fx-btn small primary" data-go="account">Sign in</button></div>' : "";
    const cloudHtml = local ? "" : '<div class="u-m-10px-4px-4px bs-gl">Cloud</div>' + seg("tier", pickTier, [["bcloud", "Bibley Cloud"], ["api", "Bibley API"]]) +
      (pickTier === "bcloud" ? '<div class="u-m-10px-4px-4px bs-gl">Bibley Cloud model</div>' + seg("bc", c.bc, [["bc4", "Bibley Cloud 4.0"], ["bc3", "Bibley Cloud 3.0"], ["bcl", "Bibley Xeon"]]) + bcNote +
          '<p class="u-m-8px-4px-4px bs-note">' + (c.bc === "bc3" ? "Bibley Cloud 3.0: quick, lighter answers." : c.bc === "bcl" ? "Bibley Xeon: Bibley's own AI, built on Google's Gemma 4. Careful answers that can take up to a minute. If it's busy, Bibley Cloud 3.0 answers." : "Bibley Cloud 4.0: fuller answers with verses.") + " Runs on Bibley's own server. Everyone gets 100 Bibley Cloud replies a day (3.0, 4.0 and Xeon together); after that, or when you're offline, Bibley 3.0 on this device answers. Other AI features (writing helper, verse finder, calls) use Bibley API.</p>"
        : '<div class="u-m-10px-4px-4px bs-gl">Bibley API model</div>' + seg("cloud", c.cloud || "groq", [["groq", "Bibley Pro"], ["gemini", "Bibley Flash"], ["qwen", "Bibley Plus"]]) +
          '<p class="u-m-8px-4px-4px bs-note">' + esc(L.cloudName(c.cloud)) + " is main and " + esc(L.backupName(c.cloud)) + " backs it up. Every AI feature uses it, Study Assistant and voice calls included. If Bibley API can't be reached, or you're offline, Bibley 3.0 on this device answers.</p>");
    if (noLocal) el.innerHTML = group("Engine", cloudHtml + '<p class="bs-note bs-note-pad">On-device AI is off on phones and tablets, so Bibley uses its cloud AI here. Verse look-ups, word meanings and Hebrew and Greek still work offline.</p>', "aiswitch");
    else el.innerHTML = group("Engine", seg("mode", local ? "local" : "cloud", [["cloud", "Cloud"], ["local", "Offline"]]) + cloudHtml + (local ? '<p class="u-m-8px-4px-4px bs-note">Runs on this phone and works offline. When you pick a cloud, Bibley still answers here by itself whenever you\'re offline.</p>' : ""), "aiswitch") + (window.BibleyV3 && window.BibleyV3.prefs().lite ? '<div class="u-p-12px-14px u-m-6px-0-4px bs-card" data-anchor="aimode"><b>Lite mode is on</b><p class="u-m-4px-0-10px bs-note">Bibley 3.0 answers with look-ups (verses, word meanings, Hebrew and Greek). Turn on its language model for conversation, open questions and the writing tools.</p><button type="button" class="fx-btn primary" data-act="v3full">Use full model</button></div>' : '<span data-anchor="aimode"></span>') +
      (local ? '<div class="bs-gl ai-agents-h" data-anchor="aiagents">Offline \u00b7 Bibley Agents</div><p class="bs-note ai-agents-sub">On-device AI that runs on this phone and works offline once downloaded.</p><div class="ai-models" data-anchor="aidl">' + MS.map(card).join("") + "</div>" +
        group("Device backend", be("auto", "Auto (fast CPU engine, else WebGPU)", "Recommended") + be("webgpu", "WebGPU", "Uses the graphics chip, on devices with WebGPU") + be("cpu", "CPU (WASM)", "Uses several cores when the browser allows it"), "aibackend") +
        '<p class="bs-note ai-caps">Detected: checking this device\u2026</p>'
      : 
        group("Offline \u00b7 used when you're offline", MS.map((m, i) => row({ ic: IC.chip, t: m.name, s: m.about + " \u00b7 " + m.params + " \u00b7 " + m.size, act: "use-" + m.id })).join(""), "aiagents"));
    if (window.BibleyGemma && window.BibleyGemma.mountSettings) window.BibleyGemma.mountSettings(el);
    const VS = window.BibleySmartSearch;
    if (VS && !noLocal) el.insertAdjacentHTML("beforeend", group("Bibley Search", swRow("vsOn", "Smart verse search", "Find verses by what they mean, like \u201cverse about not worrying\u201d or \u201cDavid kills the giant\u201d. A one-time download of about " + VS.sizeMB + " MB, then it works offline", VS.isOn(), "vsearch", IC.search) +
      '<div class="bs-vs"><p class="bs-note bs-vs-st" aria-live="polite"></p><div class="ai-prog bs-vs-prog" hidden><i></i></div><div class="bs-vs-btns" hidden><button type="button" class="fx-btn small primary" data-act="vsretry">Try again</button></div></div>', "vsearchg"));
    const vsPaint = v => {
      const stEl = el.querySelector(".bs-vs-st"), bar = el.querySelector(".bs-vs-prog"), btns = el.querySelector(".bs-vs-btns"); if (!stEl) return;
      const mb = b => Math.round((b || 0) / 1e6), sz = VS.sizeMB;
      bar.hidden = !(v.on && v.state === "downloading"); btns.hidden = !(v.on && v.state === "error");
      if (!bar.hidden) bar.firstChild.style.width = (v.percent || 0) + "%";
      stEl.textContent = !v.on ? "Off. Nothing is downloaded; verse search uses keywords, as before."
        : v.state === "downloading" ? "Downloading Bibley Search\u2026 " + (v.total ? mb(v.loaded) + " of " + mb(v.total) + " MB (" + (v.percent || 0) + "%)" : "starting")
        : v.state === "loading" ? "Opening Bibley Search\u2026"
        : (v.state === "error" || (!v.saved && navigator.onLine === false)) ? (navigator.onLine === false ? "You're offline. Bibley Search downloads (about " + sz + " MB) when you're back online; until then verse search uses keywords." : "Couldn't download Bibley Search. Verse search uses keywords until it's ready.")
        : v.saved ? "\u2713 Ready \u00b7 saved on this device (about " + sz + " MB) \u00b7 works offline. Used by Books > Search, the notebook's Ask AI: find verses and Bibley 3.0."
        : "On. It downloads (about " + sz + " MB) the first time you search, or now while this page is open.";
    };
    const vsCheck = v => { if (!VS.verify || !v.on || !v.saved || v.state === "downloading" || v.state === "loading") return; VS.verify().then(x => { const stEl = el.querySelector(".bs-vs-st"); if (!stEl || !el.isConnected || x.ok) return; stEl.textContent = x.have ? "Partly saved on this phone (" + x.have + " of " + x.total + " files). The rest downloads the next time you search online." : "Not saved on this phone any more (the browser cleared it). It downloads again the next time you search online."; }).catch(() => {}); };
    if (VS) { vsPaint(VS.status()); vsCheck(VS.status()); const unVS = VS.on(v => { if (!el.isConnected) { unVS(); return; } vsPaint(v); }); }
    const capEl = el.querySelector(".ai-caps");
    const paint = s => {
      if (!el.isConnected) return;
      el.querySelectorAll(".ai-model").forEach(box => {
        const id = box.dataset.model, stEl = box.querySelector(".ai-mst"), bar = box.querySelector(".ai-prog"), mine = s.model === id;
        if (mine && s.state === "loading") { stEl.textContent = (s.text || "Downloading\u2026").slice(0, 90) + " (" + (s.percent || 0) + "%)"; bar.hidden = false; bar.firstChild.style.width = (s.percent || 0) + "%"; return; }
        bar.hidden = true;
        if (mine && s.state === "ready") { stEl.textContent = "\u2713 Loaded in memory and ready (" + (s.backend === "webgpu" ? "WebGPU" : "CPU") + ")"; return; }
        if (mine && s.state === "error") { stEl.textContent = "Couldn't load: " + String(s.error || "").slice(0, 120); return; }
        L.isCached(id).then(y => { if (el.isConnected && !(L.status().model === id && L.status().state !== "idle")) stEl.textContent = y ? "\u2713 Downloaded \u00b7 ready offline" : "Not downloaded yet"; });
      });
    };
    if (local) {
      paint(s0);
      const un = L.on(s => { if (!el.isConnected) { un(); return; } paint(s); });
      L.detectCapabilities().then(k => { if (capEl && el.isConnected) capEl.textContent = k.label + (k.mobile ? " \u00b7 phone" : "") + ""; });
      if (L.availability) el.querySelectorAll(".ai-model").forEach(box => { const av = box.querySelector(".ai-mav"); L.availability(box.dataset.model).then(a => { if (av && el.isConnected) { av.textContent = (a.ok ? "\u2713 " : "\u26a0 ") + a.note; box.classList.toggle("ai-unavail", !a.ok); } }).catch(() => {}); });
    }
    const v3s = el.querySelector(".ai-v3s"); if (v3s && window.BibleyV3) window.BibleyV3.cachedCount().then(n => { if (el.isConnected) v3s.textContent = "Word brain: " + (n >= window.BibleyV3.files.length ? "\u2713 saved for offline" : n ? "partly saved (" + n + " of " + window.BibleyV3.files.length + " files)" : "loads as you ask (about " + window.BibleyV3.sizeMB + " MB in all)"); });
    const nm = id => (L.modelInfo(id) || {}).name || "the model";
    wire(el, {
      seg: (k, v) => {
        if (k === "cloud") { L.setConfig({ mode: "cloud", tier: "api", cloud: v }); toast(L.cloudName(v) + " is main, " + L.backupName(v) + " backs it up"); rerender(); return; }
        if (k === "tier") { L.setConfig({ mode: "cloud", tier: v }); toast(v === "bcloud" ? (L.bcStatus() === "ok" || L.bcStatus() === "paused" ? L.bcName(L.getConfig().bc) + " is on" : "Bibley Cloud needs an account on Bibley's new server") : L.cloudName() + " is on"); rerender(); return; }
        if (k === "bc") { L.setConfig({ mode: "cloud", tier: "bcloud", bc: v }); toast(L.bcName(v) + " is on"); rerender(); return; }
        if (k === "mode") { L.setConfig({ mode: v }); toast(v === "local" ? L.label() + " is on" : L.label() + " is on"); rerender(); } },
      sw: (k, on) => { if (k === "vsOn" && window.BibleySmartSearch) { window.BibleySmartSearch.setOn(on).then(ok => { if (on && ok) toast("Bibley Search is ready: verse search now finds verses by meaning"); }); toast(on ? "Smart verse search is on. Downloading about " + window.BibleySmartSearch.sizeMB + " MB\u2026" : "Smart verse search is off. Its download was removed from this device"); } },
      act: async a => {
        if (a === "movenow" && window.BibleyMove) { window.BibleyMove.open(); return; }
        if (a === "vsretry" && window.BibleySmartSearch) { window.BibleySmartSearch.start().then(() => toast("Bibley Search is ready"), () => {}); return; }
        if (a.indexOf("be-") === 0) { L.setConfig({ backend: a.slice(3) }); rerender(); return; }
        if (a === "v3full" && window.BibleyV3) { window.BibleyV3.setPrefs({ lite: false }); L.setConfig({}); toast("Full model on. It downloads once, the first time a question needs it."); rerender(); return; }
        if (a === "v3lite" && window.BibleyV3) { const on = !window.BibleyV3.prefs().lite; window.BibleyV3.setPrefs({ lite: on }); L.setConfig({}); toast(on ? "Bibley 3.0 Lite mode is on: look-ups only" : "Bibley 3.0 will use its language model for conversation"); rerender(); return; }
        if (a === "v3data" && window.BibleyV3) { const sEl = el.querySelector(".ai-v3s"), V3 = window.BibleyV3, tot = V3.files.length;
          V3.downloadAll(p => { if (sEl && el.isConnected) sEl.textContent = "Word brain: downloading\u2026 " + p + "%"; }).then(() => V3.cachedCount()).then(n => { const ok = n >= tot; toast(ok ? "Bibley 3.0's word brain is saved for offline use" : "Only " + n + " of " + tot + " files were saved", ok ? 2500 : 5000); if (sEl && el.isConnected) sEl.textContent = "Word brain: " + (ok ? "\u2713 saved for offline (" + tot + " files, checked)" : "partly saved (" + n + " of " + tot + " files)"); })
            .catch(e => { const msg = String(e && e.message || e).slice(0, 120); toast("Couldn't save the word brain: " + msg, 5000); V3.cachedCount().then(n => { if (sEl && el.isConnected) sEl.textContent = "Word brain: " + (n ? "partly saved (" + n + " of " + tot + " files)" : "not saved") + " \u00b7 " + msg; }); }); return; }
        const m = a.match(/^(use|dl|test|clear)-(.+)$/); if (!m) return; const [, op, id] = m;
        if (op === "use") { if (L.pickModel) L.pickModel(id, toast); else { L.setConfig({ mode: "local", modelId: id }); toast(L.label() + " is on"); } rerender(); return; }
        if (op === "dl" || op === "test") {
          if (L.getConfig().modelId !== id || !L.isLocal()) { L.setConfig({ mode: "local", modelId: id }); const s1 = L.status(); if (s1.model && s1.model !== id) L.unload(); rerender(); }
          const run = op === "dl" ? L.loadModel(null, id).then(() => toast(nm(id) + " is ready on this device"))
            : L.generate("What does John 3:16 say?", { modelId: id }).then(r => toast(nm(id) + " test \u2713 " + r.text.replace(/\s+/g, " ").slice(0, 110) + "\u2026", 6000));
          run.catch(e => toast("Couldn't load " + nm(id) + ": " + String(e && e.message || e).slice(0, 80), 4000));
          return;
        }
        if (op === "clear" && await bConfirm("Remove " + nm(id) + " from this device? You can download it again any time.", { title: "Remove model?", okLabel: "Remove", danger: true })) L.clearCache(id).then(() => { toast(nm(id) + " removed"); rerender(); });
      }
    });
  } };

  const TIP_CATS = [["all", "All"], ["nb", "Notebook"], ["ai", "AI & Models"], ["read", "Reading & Study"], ["lb", "Lost Books"], ["acct", "Accounts & Sync"], ["look", "Appearance & Offline"], ["ten", "Calendar & more"]];
  const TIPS = [
    ["ai", "Bibley 4.0 or Bibley 3.0", "Bibley 4.0 is the smarter Bibley Agent: a bigger language model with fuller answers, about a 1 GB download, best on newer phones and computers. It only downloads when you pick it. Bibley 3.0 is lighter and runs on any phone. Both share the same look-ups. Pick either in the engine pill or Settings > AI Engine.", "bibley 4.0 smarter bigger model download 1 gb", "aiengine"],
    ["ai", "Bibley 3.0", "Bibley 3.0 is Bibley's lighter AI. It runs on your phone and knows Hebrew, Greek and English word meanings, finds verses and, with its full model on, talks with you. Every AI feature in the app uses it.", "bibley agents agent bibley 3.0 model local offline download hebrew greek", "aiengine"],
    ["ai", "Ask anything, in context", "Ask what a word means (\u201cwhat does virtue mean?\u201d), follow up with \u201cexplain that simpler\u201d, or ask a general question. Every AI uses the verse or chapter you're reading and your chat so far, and quotes real verses when they help.", "context follow up definition meaning word general question virtue explain simpler", ""],
    ["ai", "Lite mode or full model", "Lite mode answers with look-ups only (verses, word meanings, Hebrew and Greek) and downloads nothing big; it's the default on phones without WebGPU or with 4 GB of memory or less. Tap Use full model (in the engine pill's menu, under a Lite answer, or in Settings > AI Engine) for conversation, open questions and the writing tools. The model runs in the background, so Bibley stays smooth while it thinks, and closing the panel stops it.", "lite mode full model switch pill lag slow smooth stop", "aiengine"],
    ["ai", "Smart verse search", "Turn on Smart verse search in Settings > AI Engine and Bibley Search finds verses by what they mean, not only by their words: \u201cverse about not worrying\u201d finds Matthew 6, \u201cDavid kills the giant\u201d finds 1 Samuel 17. It downloads about 38 MB once and then works offline. It's used by Books > Search, the notebook's Ask AI: find verses and Bibley 3.0's verse search. Turning it off removes the download; keyword search works as before.", "smart verse search bibley search meaning semantic describe find download offline", "aiengine"],
    ["ai", "WebGPU or CPU", "Auto runs Bibley 3.0 on your phone's processor with a fast engine that uses several cores, and switches to WebGPU if that can't start. If neither can run, Bibley 3.0 answers in Lite mode.", "webgpu cpu wasm backend f16 speed cores threads", "aiengine"],
    ["ai", "Teachings in answers", "For questions about teaching and doctrine (or when a passage closely matches), on-device answers also get a short excerpt from Augustine's Confessions or Calvin's Institutes, clearly labelled as that writer's words, never Scripture. The full passages appear as cards under the answer with a link to the public-domain source. If the writings aren't downloaded yet or you're offline, the answer uses the Bible verses alone.", "teachings theology doctrine augustine calvin confessions institutes sources commentary offline", "aiengine"],
    ["ai", "Saved for offline", "Bibley 3.0's language model downloads once, the first time a question needs it, and stays saved for offline use. Clear removes it from the device.", "memory ram unload cache offline clear", "aiengine"],
    ["ai", "Real KJV verse lookup", "Bibley 3.0 looks up real King James verses for your question (references like John 3:16, keywords and 30 study topics across all 31,102 verses) and quotes them word for word.", "kjv bible verse lookup quotes topics search grounding", ""],
    ["ai", "Referenced Verses chips", "Under an AI answer, tap a Referenced Verses chip to jump straight to that verse in the reader.", "chips references tap jump", ""],
    ["ai", "Works offline", "Bibley 3.0 runs on this device, so the AI works without internet once its files are saved. In the chat, \u2713 marks a verse reference that was checked as real, \u26a0 one that doesn't exist and ? one that couldn't be checked yet. Answers keep \u201cScripture says\u201d apart from \u201cInterpretation\u201d, and a claim with no verse is marked \u201cno verse cited\u201d.", "offline internet check verify", "aiengine"],
    ["ai", "What Bibley remembers", "Bibley keeps a few short lines from your chats (like your name) to pick up where you left off. On a call, say \u201cforget that\u201d or \u201cforget everything\u201d. Edit it any time.", "memory remember forget call chat history", "memory"],
    ["nb", "Full-page Study Notebook", "Tap Notes in the bottom bar or Notebook on any verse. On a phone, switch notebooks with the pills under the header; on a computer use the sidebar.", "notebook notes open full page pills sidebar", ""],
    ["nb", "AI Grammar Fix", "In a note, tap Grammar to fix spelling, punctuation and grammar. Select text first to check just that part. Your voice, Markdown and quoted Bible verses are kept, and you review the changes before applying. Undo reverts them.", "grammar spelling punctuation ai fix correct proofread", ""],
    ["nb", "Insert Verse", "Tap Verse and type a reference (John 3:16, Ps 23:1-3, Rom 8:28) or keywords to drop the real text at your cursor. Pick KJV or ASV above the results.", "insert verse scripture reference kjv asv american standard quote", ""],
    ["nb", "Verse preview", "Any reference in a note (like John 3:16) becomes a link: tap it to read the verse, copy it or jump to the chapter.", "verse preview popover link reference tap", ""],
    ["nb", "Write, Split and Preview", "Write to type, Preview to see formatting with tappable checklists. Split shows both side by side on wider screens.", "write split preview mode markdown", ""],
    ["nb", "Formatting & checklists", "Use the toolbar for headings, bold, italic, quotes, callout boxes, lists and checklists (- [ ]). Tick boxes in Preview.", "format toolbar heading bold italic quote callout list checklist", ""],
    ["nb", "9 study templates", "New note offers SOAP, Sermon Notes, Verse Breakdown, Prayer Notes, Character Study, Chapter Summary, Devotional, Word Study or blank.", "templates soap sermon prayer character chapter devotional word", ""],
    ["nb", "Paper, focus & dictation", "From \u22ef pick Clean, Warm Parchment or Lined paper, turn on Focus mode for distraction-free writing, or dictate with your voice where the browser supports it.", "paper parchment lined focus mode dictation voice microphone", ""],
    ["nb", "Export & print", "From \u22ef export a note or a whole notebook as Markdown or text, copy it, share it, or Print / Save as PDF.", "export markdown md txt pdf print share copy", ""],
    ["nb", "Keyboard shortcuts", "Ctrl/\u2318+B bold, Ctrl/\u2318+I italic, Ctrl/\u2318+Z undo, Shift+Ctrl/\u2318+Z or Ctrl+Y redo, Esc closes popups and Focus mode. Enter continues lists.", "keyboard shortcuts ctrl cmd undo redo bold italic escape", ""],
    ["read", "Back and forward", "The arrows next to Books in the top bar retrace the chapters you opened, like a web browser. Your phone's Back button steps back through them too when nothing else is open. The list lasts until you close Bibley.", "history back forward previous chapter arrows retrace undo navigation", ""],
    ["read", "Compare differences", "In Compare, words that differ between the two translations are underlined in both panes, and the chip in the second pane's toolbar shows how different the chapter is. Tap the chip to turn it off; Settings > Reading has the same switch.", "compare diff differences percent parallel translations underline", "reading"],
    ["read", "Print a chapter", "More (\u22ee) > Print chapter prints a clean page with section headings, your highlights and notes, or saves it as a PDF. In Compare it prints both translations side by side, verse by verse. Printing works in the browser; the Android app can't print yet.", "print pdf save paper export chapter", ""],
    ["read", "Memory verses", "Tap a verse (or several), then Memorize in the verse bar. More (\u22ee) > Memory verses, or the card on Today, shows what's due: say the verse from memory, tap to check, then tap Again, Hard, Good or Easy. Each button shows when the verse comes back. Switch between Flashcard, First letters, Fill in and Type it at the top. Settings > Study & notes has the switch, a daily goal and which translation to show.", "memory verses memorize memorise flashcards spaced repetition review due first letters fill in the blank type it", "study"],
    ["read", "Your recap", "More (\u22ee) > Recap shows your day, week, month or year: chapters and verses read, time in Bibley, active days, your best streak, most-read books, notes, highlights and saved verses. Use the arrows (or swipe) to look back, tap the date to pick a day, month or year, and tap a day to open it. Play shows it as full-screen cards; Share image makes a picture of it. It only counts what Bibley recorded; time in Bibley is recorded from 7.4 on, Church Fathers time and verse images from 8.6 on. The Recap card on Today has shortcuts too.", "recap daily weekly monthly yearly summary stats history progress time streak share copy week month year wrapped story image", "study"],
    ["read", "Tap any verse", "Tap a verse to highlight it, bookmark it, ask the AI or send it to the Notebook.", "verse tap highlight bookmark note ai", ""],
    ["read", "Listen to a chapter", "Tap Listen on a chapter (or More > Read this chapter aloud) to hear it read aloud in Bibley Voice, a natural voice made on your phone (one-time download), or your device's voice. Pick the reader and speed in Audio.", "audio listen read aloud tts speaker voice speed", "audio"],
    ["read", "Audio Bible", "Tap Listen on a chapter. In the Berean Standard Bible and the World English Bible you hear a recorded human reading (Barry Hays and David Williams) while you're online; turn it off in Settings > Audio > Recorded narration when available. Every other version, and those two offline, is read by one natural voice, Bibley Voice (Heart by default), made right on your device: the first time it downloads once (about 92 MB) and then works offline. If it can't run on your device, your device's best English voice reads instead. The player under the chapter has play/pause, previous/next verse, speed and Voice, and your phone's lock screen shows the same controls.", "dramatized drama audio voice narrator player listen kokoro recorded narration barry hays david williams lock screen", "audio"],
    ["read", "Reading plans & streaks", "Pick a plan, then tap \u201cMark chapter read\u201d at the end of a chapter. When every chapter for the day is read, the day checks itself off and your streak grows.", "plans streak mark read daily", "study"],
    ["read", "Verse feed", "Scroll the verse feed for one verse at a time, like a stream. Like and save the ones that speak to you.", "scroll feed verses like", ""],
    ["read", "Compare translations", "Open two panes on the same chapter to compare Bible versions side by side. Red letters aren't offered: the texts Bibley uses don't mark the words of Jesus.", "compare translations versions parallel kjv web esv red letter", "reading"],
    ["read", "Church Fathers & Summa", "Open the Fathers tab in the Books menu (or More > Church Fathers & Summa) to read 67 complete works by 18 Church Fathers, from Justin Martyr to John of Damascus (49 of them by Augustine, grouped by subject), and all of Aquinas's Summa Theologica (Part > Question > Article) and his Catena Aurea on the four Gospels. Search by name, title, chapter, or a reference like I q2 a3.", "church fathers summa theologica catena aurea golden chain aquinas augustine confessions city of god trinity tractates john psalms expositions letters sermons pelagian grace donatist manichaean athanasius library portraits read search question article", "reading"],
    ["read", "Hebrew and Greek in the verse", "Tap a verse, then Study. Under the verse, In this verse lists its Hebrew (Old Testament) or Greek (New Testament) words in order: the English meaning, the original word, how to say it, its Strong\u2019s number and what it means here. Tap a word for its full dictionary entry; Back takes you to the verse. Each book downloads the first time you use it and then works offline. Works in any translation. Data: STEPBible.org (Tyndale House), CC BY 4.0.", "in this verse hebrew greek original words meaning strongs transliteration interlinear stepbible", "reading"],
    ["read", "Study a word in Greek or Hebrew", "Reading the KJV, tap a verse, then Words in the Study tools row, and tap any underlined word: you get the Greek or Hebrew word, its Strong's number, how to say it, what it means, and every other verse that uses it.", "word study strongs greek hebrew original language kjv", "reading"],
    ["read", "Cross-references, Fathers and commentary", "Tap a verse and use the Study tools row under the verse actions: Cross-refs lists related verses, Fathers shows what the Church Fathers and Aquinas said about it, and Commentary opens Matthew Henry at that verse. More > Commentary opens the whole chapter.", "cross references fathers commentary matthew henry jfb study tools", "reading"],
    ["read", "Turn the libraries off", "Settings > Reading > Libraries has separate switches for Church Fathers and Summa Theologica. The Summa switch also covers Aquinas's Catena Aurea (in the library and at the top of Fathers on this verse). A switched-off library disappears from the Books menu, More, library search and Fathers on this verse until you turn it back on.", "hide turn off switch church fathers summa libraries", "reading"],
    ["read", "Bible maps", "More (\u22ee) > Bible maps shows the Bible lands with 1,262 places and the routes of Abraham, the Exodus, Jesus' ministry and Paul's journeys. Pinch to zoom, drag to move, tap a pin for the verses that name it. More > Places in this chapter maps the places in the chapter you're reading.", "maps map places routes exodus paul abraham journeys pins zoom places in this chapter", "explore"],
    ["read", "Timelines", "More (\u22ee) > Timelines: patriarchs, judges, the kings of Israel and Judah (green did right, red did evil, amber mixed), prophets, Jesus' life and the early church. Tap any item to read its passage.", "timeline timelines kings judges prophets patriarchs dates history chronology", "explore"],
    ["read", "Friends & reading groups", "More (\u22ee) > Friends & groups (or Friends in the Writings tab): add friends by username, send encouragement, share a note, and read together in a group with a daily reading, Done ticks and a discussion for each day. Your reading is shared only if you turn on Share my reading with friends.", "friends friend group groups reading plan encourage share feed discussion together", "explore"],
    ["lb", "157 Lost Books", "Lost Books holds 118 full public-domain texts (Apocrypha, Pseudepigrapha, Apostolic Fathers, New Testament Apocrypha, Gnostic texts) plus 39 Lost to History reference guides.", "lost books apocrypha enoch gnostic pseudepigrapha count", ""],
    ["lb", "Lost to History entries", "Books with an orange Lost to History badge no longer survive: they are reference guides (where they're cited and what's known), not ancient text.", "lost to history reference badge cited", ""],
    ["lb", "Find a book fast", "Use the shelf filters and search inside Lost Books to find any title, group or translator.", "shelf filter search lost books", ""],
    ["acct", "Sync across devices", "Sign in with a username and password to sync highlights, notes, bookmarks, the Study Notebook, plans, streaks, memory verses and settings across the web and the Android app. Chats stay on the device.", "account sync cloud sign in login android web devices", "account"],
    ["acct", "Signing in is safe", "Notes already on your device are merged into your account, never wiped. Your password is scrambled on your device before it is sent (10.2.1), and the server keeps only a salted hash of that. Usernames are 3-24 letters, numbers, _ or -.", "merge safe password hash username", "account"],
    ["acct", "Backup files", "Data & backup exports everything to a file and imports it again, handy for moving to a new phone without an account.", "backup export import restore file json new phone", "data"],
    ["look", "Themes, fonts & text", "The Potter\u2019s Wheel (Settings > Look & feel) has every way to shape Bibley in one place: themes, accent colours, fonts, text size, spacing, corners, verse numbers, the bottom bar, Today cards, with a live preview.", "theme dark light sepia font size accent appearance potter potters wheel customize", "appearance"],
    ["look", "Modes", "One tap changes the whole app (Focus, Night, Simple, Study, Prayer, Low data, Accessibility). Turn a mode off and everything goes back. Night can start at sunset, worked out from your time zone.", "modes night focus simple study prayer accessibility sunset schedule", "modes"],
    ["look", "Offline Bibles", "Settings > Reading > Offline Bibles shows what is really saved on this phone. The 30 whole-Bible files (15 English and 15 in other languages: Spanish, Portuguese, French, German, Italian, Russian, Chinese, Korean, Arabic, Latin, Tagalog, Vietnamese and Hindi; public domain or openly licensed) save whole with Save for offline; 79 more Bibles, one in each of 79 more languages (Swahili, Japanese, Hebrew, Persian, Dutch, Polish and more), download the first time you pick them, show a progress bar, stay on the phone for offline reading and can be removed here or with the bin icon in the translation picker; copyrighted translations (NKJV, NLT and more) keep only the chapters you open, and the NET is never kept on the phone. On-device AI models work offline once downloaded too.", "offline download bible translations no internet save for offline", "offline"],
    ["look", "Widgets", "In the Android app, add Verse of the Day or Bibley Quick from Settings, or long-press your home screen, tap Widgets and drag Bibley out.", "widgets home screen android", NAT ? "widgets" : ""],
    ["read", "How Recap counts", "Recaps count what Bibley recorded on your devices: chapters marked read, your streak days, plan days and when notes, highlights and verses were saved. Time in Bibley is recorded from version 7.4 on, while Bibley is on screen and in use. Days with no records stay empty; nothing is estimated.", "recap counts recorded how honest time in bibley", "study"],
    ["read", "How progress is counted", "Reading progress counts verses in the 66 books (KJV verse numbers): chapters marked read in Bibley, finished plan days, reading-group days you marked done, and what you add in Mark what I've read.", "reading progress counted percent verses chapters", "study"],
    ["ten", "The Progress tab", "Progress in the bottom bar shows your week, month, year or all time: time in Bibley, chapters and verses read, active days, streaks, books finished, a 12-month heatmap (tap a day for its recap) and how much of each kind of book you've read.", "progress stats statistics heatmap streak time chapters books genre testament", "layout"],
    ["ten", "Name your highlight colours", "Tap a verse: the names under the colour dots are yours to change. Tap them (or More > Highlight colours) to rename the colours, like Promise or Prayer. In My Bible > Highlights tap a colour to see only those verses.", "highlight colours colors legend label name filter", ""],
    ["ten", "Read with your notes beside you", "Open a note, then tap Bible next to the editor view buttons to read a chapter beside it. On phones the Bible sits above your notes. Older split-screen chapter notes are in Chapter notes in the Notebook.", "split screen notes reader chapter side", ""],
    ["ten", "Calendar and church seasons", "More > Calendar shows the church year (Advent, Christmas, Lent, Holy Week, Easter, Pentecost and the seasons between, with their colours), your reading plan's reading for each date and your own events. Tap a day for its season, feast and readings.", "calendar church year seasons advent lent easter pentecost feast plan events", ""],
    ["ten", "Getting reminders on time", "Calendar reminders show as notifications when you allow them. A web app can't wake itself at an exact time, so reminders come while Bibley is open or running in the background; one missed while it was closed shows the next time you open Bibley. For the most reliable reminders, install Bibley to your home screen and keep notifications allowed.", "reminders notifications alarm calendar on time install", "device"],
    ["ten", "Fasting", "More > Fasting starts a timer with a goal and what you're praying about. End it with a note and it joins your history. A card on Today shows a fast while it runs, and Bibley tells you when you reach your goal.", "fasting fast timer prayer goal history", ""],
    ["ten", "Bible dictionary", "More > Bible dictionary has about 4,000 entries on the people, places and customs of the Bible. Type in Search and matching entries show above the verses. Every reference in an entry opens the verse.", "dictionary eastons people places words meaning", ""],
    ["ten", "Hebrew & Greek", "More > Hebrew & Greek finds the original word behind an English one (love, shepherd), a Hebrew or Greek word, or a Strong's number like H7462. The Alphabet tab teaches the Hebrew and Greek letters with a quiz that brings each letter back just before you'd forget it.", "hebrew greek strongs lexicon original word alphabet letters quiz", ""],
    ["ten", "Family tree", "More > Family tree goes from Adam to Jesus through Genesis, Ruth, Matthew 1 and Luke 3. Drag and pinch to explore, tap a person for their verses and dictionary entry.", "family tree genealogy adam jesus lineage", ""],
    ["ten", "Verse wallpapers", "More > Verse wallpaper (or Wallpaper in Image Maker) makes a picture sized for your screen, with room left for the clock. Choose Lock screen or Home screen, then Save or Share. To use it: Android, open the picture in Photos or Gallery, tap the menu and Set as wallpaper; iPhone, open it in Photos, tap Share, then Use as Wallpaper. A web app can't set the wallpaper itself.", "wallpaper lock screen home screen background phone verse image", ""],
    ["ten", "Read aloud on the lock screen", "While a chapter is read aloud, your phone's lock screen and notification area show it with play, pause and next or previous chapter, where your browser supports it. Some browsers pause speech when the screen locks; Bibley Voice keeps going longer than the device voice.", "lock screen media controls background audio read aloud", "audio"],
    ["ten", "Music on Recap", "Open Recap and tap play for calm hymn music while you look back. The hymn tunes are hundreds of years old (public domain) and played by Bibley itself, so nothing downloads.", "music hymns recap play", ""],
    ["ten", "More cards on Today", "Today can show Church season, This week and a running fast besides the verse of the day, plan and memory verses. Reorder or hide them in The Potter\u2019s Wheel > Home & navigation.", "today cards widgets dashboard reorder", "layout"],
    ["look", "Time with God", "A calm screen with today's verse and a prayer timer. In the Android app your phone's Do Not Disturb can switch on for the session.", "time with god prayer timer do not disturb focus", "device"]
  ];
  let tipCat = "all", tipQ = "";
  TIPS.forEach(t => { if (t[4] && PAGE_ALIAS[t[4]]) { if (t[4] !== "appearance") t[5] = PAGE_ALIAS[t[4]]; t[4] = "potter"; } });
  PAGES.tips = { title: "Tips", render(el) {
    el.innerHTML = '<div class="bs-search">' + IC.search + '<input type="search" placeholder="Search tips and features" aria-label="Search tips" value="' + esc(tipQ) + '"><button type="button" class="bs-tclr" aria-label="Clear search"' + (tipQ ? "" : " hidden") + ">" + IC.close + '</button></div><div class="bs-tchips" role="tablist">' +
      TIP_CATS.map(c => '<button type="button" class="bs-tchip' + (tipCat === c[0] ? " on" : "") + '" data-cat="' + c[0] + '">' + esc(c[1]) + "</button>").join("") + '</div><div class="bs-tcount" aria-live="polite"></div><div class="bs-tips"></div>';
    const inp = el.querySelector("input"), clr = el.querySelector(".bs-tclr"), box = el.querySelector(".bs-tips"), cnt = el.querySelector(".bs-tcount");
    const mark = (t, ws) => { let h = esc(t); ws.forEach(w => { if (w.length > 1) h = h.replace(new RegExp("(" + esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?![^<]*>)", "gi"), "<mark>$1</mark>"); }); return h; };
    const draw = () => {
      const ws = tipQ.toLowerCase().split(/\s+/).filter(Boolean), cn = c => (TIP_CATS.find(x => x[0] === c) || [])[1];
      const hits = TIPS.filter(t => (tipCat === "all" || t[0] === tipCat) && ws.every(w => (t[1] + " " + t[2] + " " + t[3] + " " + cn(t[0])).toLowerCase().includes(w)));
      cnt.textContent = hits.length + (hits.length === 1 ? " tip" : " tips");
      box.innerHTML = hits.length ? hits.map(t => '<article class="bs-tip"><div class="bs-tip-h"><b>' + mark(t[1], ws) + '</b><span class="bs-tip-c">' + esc(cn(t[0])) + "</span></div><p>" + mark(t[2], ws) + "</p>" + (t[4] ? '<button type="button" class="bs-tip-go" data-go="' + t[4] + '"' + (t[5] ? ' data-ga="' + t[5] + '"' : "") + '>Open ' + esc(t[5] ? pwName(t[5]) : PG_NAMES[t[4]] || PAGES[t[4]].title) + IC.chev + "</button>" : "") + "</article>").join("")
        : '<div class="bs-empty">No tips match \u201c' + esc(tipQ) + "\u201d</div>";
      box.querySelectorAll("[data-go]").forEach(b => b.onclick = () => nav(b.dataset.go));
    };
    inp.oninput = () => { tipQ = inp.value; clr.hidden = !tipQ; draw(); };
    clr.onclick = () => { tipQ = ""; inp.value = ""; clr.hidden = true; draw(); inp.focus(); };
    el.querySelectorAll("[data-cat]").forEach(b => b.onclick = () => { tipCat = b.dataset.cat; el.querySelectorAll("[data-cat]").forEach(x => x.classList.toggle("on", x === b)); draw(); });
    draw();
  } };
  PAGES.data = { title: "Data & backup", render(el) {
    const total = storageRows().reduce((a, r) => a + r[1], 0);
    el.innerHTML = ''+
      group("", row({ ic: IC.data, t: "Export backup", s: "Highlights, notes, notebook, plans, settings", act: "export", anchor: "export" }) +
        row({ ic: IC.refresh, t: "Import backup", s: "Restore from a Bibley backup file", act: "import", anchor: "import" }) +
        '<div class="bs-row bs-static" data-anchor="usage"><span class="bs-ic">' + IC.info + '</span><span class="bs-t">Storage used<small>' + kb(total) + " on this phone</small></span></div>") +
      '<input type="file" accept="application/json,.json" hidden>';
    const file = el.querySelector("input[type=file]");
    file.onchange = () => { const f = file.files && file.files[0]; if (f) f.text().then(t => { FX.backup.importText(t); rerender(); }); };
    wire(el, { act: a => { if (a === "export") FX.backup.exportFile(); if (a === "import") file.click(); } });
  } };


  function mvSub() { const M = window.BibleyMemVerse; if (!M || !M.enabled()) return "Practise the verses you're memorizing"; try { const st = M.stats(); return !st.total ? "Flashcards that come back before you forget" : st.due ? st.due + " due today \u00b7 " + st.mastered + " mastered" : "All caught up \u00b7 " + st.mastered + " mastered"; } catch { return "Flashcards with spaced repetition"; } }
  const M = () => window.BibleyMemory;
  const CDB = () => window.BibleyCore && window.BibleyCore.chatDB;
  function memSub() { const m = M(); const n = m ? m.lines().length : 0; return n ? n + (n === 1 ? " thing" : " things") + " about you" : "Nothing yet"; }
  function when(ts) { const d = new Date(ts), now = new Date(); const t = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); if (d.toDateString() === now.toDateString()) return "Today, " + t; const y = new Date(now - 864e5); if (d.toDateString() === y.toDateString()) return "Yesterday, " + t; return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + ", " + t; }
  let viewId = null;
  PAGES.history = { title: "Chat history", render(el) {
    el.innerHTML = '<div class="bs-hist"><div class="bs-card"><div class="bs-row bs-static"><span class="bs-t">Loading\u2026</span></div></div></div>';
    const D = CDB(); if (!D) { el.querySelector(".bs-hist").innerHTML = group("", '<div class="bs-row bs-static"><span class="bs-t">Chat history isn\'t available here.</span></div>'); return; }
    D.listConversations().then(async all => {
      const rows = [];
      for (const c of all) {
        const msgs = await D.getMessages(c.id);
        if (!msgs.length) continue;
        const last = msgs[msgs.length - 1];
        const snip = String(last.text || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 70);
        rows.push('<div class="bs-row bs-hrow" data-id="' + esc(c.id) + '"><button type="button" class="bs-hopen" data-open="' + esc(c.id) + '"><span class="bs-ic">' + (c.kind === "call" ? IC.callic : IC.chat) + '</span><span class="bs-t">' + esc(c.title || "Chat") + "<small>" + esc(when(c.updatedAt)) + " \u00b7 " + esc(snip) + '</small></span></button><button type="button" class="bs-hdel" data-del="' + esc(c.id) + '" aria-label="Delete chat">' + IC.trash + "</button></div>");
      }
      const box = el.querySelector(".bs-hist"); if (!box) return;
      box.innerHTML = rows.length ? '<div class="bs-group"><div class="bs-card">' + rows.join("") + "</div></div>" : group("", '<div class="bs-row bs-static"><span class="bs-t">No chats yet<small>Ask the Study Assistant something or tap Call.</small></span></div>');
      box.querySelectorAll("[data-open]").forEach(b => b.onclick = () => { viewId = b.dataset.open; nav("chatview"); });
      box.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
        if (!(await bConfirm("This can't be undone.", { title: "Delete this chat?", okLabel: "Delete", danger: true }))) return;
        await D.deleteConversation(b.dataset.del);
        if (window.BibleyCore.resetChats) await window.BibleyCore.resetChats();
        rerender();
      });
    });
  } };
  PAGES.chatview = { title: "Chat", render(el) {
    const D = CDB(); if (!D || !viewId) { el.innerHTML = ""; return; }
    el.innerHTML = '<div class="bs-chat"></div>';
    Promise.all([D.getConversation(viewId), D.getMessages(viewId)]).then(([c, msgs]) => {
      const box = el.querySelector(".bs-chat"); if (!box || !c) return;
      root.querySelector(".bs-title").textContent = c.title || "Chat";
      box.innerHTML = '<p class="bs-note">' + (c.kind === "call" ? "Call" : "Chat") + " \u00b7 " + esc(when(c.createdAt)) + "</p>" +
        (c.summary ? '<div class="bs-cmsg ai"><small>Earlier in this chat</small>' + esc(c.summary) + "</div>" : "") +
        msgs.map(m => '<div class="bs-cmsg ' + (m.role === "user" ? "me" : "ai") + '">' + (m.role === "user" ? esc(String(m.text || "").trim()) : esc(String(m.text || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim())) + "</div>").join("") +
        '<button type="button" class="fx-btn primary block" data-act="cont">' + IC.chat + (c.kind === "call" ? "Continue in chat" : "Open in Study Assistant") + "</button>" +
        '<button type="button" class="fx-btn danger block" data-act="del">' + IC.trash + "Delete this chat</button>";
      wire(box, { act: async a => {
        if (a === "cont") { const id = viewId; close(() => window.BibleyCore.openConvo(id)); }
        if (a === "del") { if (!(await bConfirm("This can't be undone.", { title: "Delete this chat?", okLabel: "Delete", danger: true }))) return; await D.deleteConversation(viewId); if (window.BibleyCore.resetChats) await window.BibleyCore.resetChats(); history.back(); }
      } });
    });
  } };
  PAGES.memory = { title: "What Bibley remembers", render(el) {
    const m = M(); const l = m ? m.lines() : [];
    const memOn = !!(m && m.enabled && m.enabled());
    el.innerHTML = group("", swRow("memOn", "Remember things about me", "When this is on, Bibley keeps a short list about you on this phone and sends it with your questions to Bibley API and Call Bibley. After a chat, the chat goes to Bibley API (or Bibley on this device) to update the list. Never to the public backup services.", memOn, "memon")) +
      (l.length ? group("", l.map((x, i) => '<div class="bs-row bs-static bs-mline"><span class="bs-t">' + esc(x) + '</span><button type="button" class="bs-hdel" data-rm="' + i + '" aria-label="Forget this">' + IC.close + "</button></div>").join(""))
        : group("", '<div class="bs-row bs-static"><span class="bs-t">Nothing yet<small>Chat or call with Bibley and it will remember things like your name and favourite verses.</small></span></div>')) +
      '<div class="bs-gl">Edit</div><textarea class="fx-input bs-memedit" rows="7" aria-label="What Bibley remembers, one per line" placeholder="One thing per line, like: Name is Sam">' + esc(l.join("\n")) + "</textarea>" +
      '<button type="button" class="fx-btn primary block" data-act="save">Save</button>' +
      '<button type="button" class="fx-btn danger block" data-act="clear"' + (l.length ? "" : " disabled") + ">" + IC.trash + "Clear memory</button>";
    el.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { const cur = m.lines(); cur.splice(Number(b.dataset.rm), 1); m.set(cur.join("\n")); rerender(); });
    wire(el, { sw: (k, on) => { if (k === "memOn" && m && m.setEnabled) { m.setEnabled(on); toast(on ? "Bibley will remember things about you" : "Memory is off. Nothing about you is sent with your questions"); rerender(); } }, act: async a => {
      if (!m) return;
      if (a === "save") { m.set(el.querySelector(".bs-memedit").value); rerender(); toast("Saved"); }
      if (a === "clear") { if (await bConfirm("Clear everything Bibley remembers about you? Your chat history stays.", { title: "Clear memory?", okLabel: "Clear", danger: true })) { m.clear(); rerender(); toast("Memory cleared"); } }
    } });
  } };

  PAGES.privacy = { title: "Privacy", render(el) {
    const M_ = M(), memOn = !!(M_ && M_.enabled && M_.enabled());
    const sec = (t, body) => '<p class="u-mt-16px"><b class="u-fs-15px">' + t + "</b></p>" + body;
    el.innerHTML = '<div class="bs-card bs-prose">' +
      "<p><b>The short version.</b> Bibley has no ads, no tracking and no analytics, and never sells anything about you. What you save (highlights, notes, chats, and data from older versions) is kept on this phone. Some things have to go over the internet to work, like loading a Bible or asking the AI. Here is exactly what goes where.</p>" +
      sec("Reading the Bible",
        "<p>The app itself comes from <b>olivercraftboycompany-design.github.io</b> (GitHub Pages). Bible chapters load from <b>bible-api.com</b>, <b>bible.helloao.org</b>, <b>labs.bible.org</b> (the NET) and <b>bolls.life</b> (the NKJV, NLT, NASB and other copyrighted translations). Bibles in other languages download once, when you pick one, from <b>bibley-bibles.bibley.workers.dev</b> (Bibley's own Cloudflare Worker; no account or cookie is sent) and then stay on this device. Recorded narration streams from <b>github.com</b>. Fonts come from <b>fonts.googleapis.com</b> and <b>fonts.gstatic.com</b> (Google). These see your internet address (IP) and which chapter you open, like any website.</p>") +
      sec("Asking the AI",
        "<p><b>Bibley on this device (3.0 / 4.0):</b> your questions stay on this phone. Its files download once from <b>huggingface.co</b>, <b>cdn.jsdelivr.net</b> and GitHub, which only see your IP.</p>" +
        "<p><b>Offline AI (Gemma):</b> when the chat is set to On-device, your questions, the open passage and the answers stay on this device and nothing is sent to any server. The Gemma model you pick downloads once from <b>huggingface.co</b> (or <b>modelscope.cn</b> for models from MobiInfer\u2019s list; they only see your IP) and is kept in this browser's private storage until you delete it in the Model Manager. Gemma's licence terms are at <b>ai.google.dev</b>.</p>" +
        "<p><b>Bibley API</b> (the usual pick when you're signed out): your question, the chapter you're reading, the last few messages of this chat, a short summary of older messages and, if memory is on, what Bibley remembers about you go to Bibley's server <b>bibley-ai-proxy.vercel.app</b> (Vercel), which asks <b>Groq</b> or <b>Google Gemini</b> to write the answer.</p>" +
        "<p><b>Backups:</b> if that server is down, the free public AI services <b>Pollinations</b> (<b>gen.pollinations.ai</b>, <b>text.pollinations.ai</b>) and <b>LLM7</b> (<b>api.llm7.io</b>) may answer. They only ever get your current question and the Bible passage it's about: never your memory, your chat history or summaries.</p>" +
        "<p><b>Bibley Cloud 3.0 / 4.0</b> (signed in): your question, the last few messages and the chapter and verse you have open go to Bibley's server <b>bibley-api.bibley.workers.dev</b> (Cloudflare Workers AI). When its free daily budget runs out, <b>Groq</b> (api.groq.com) or a small AI server Bibley runs on <b>Lightning AI</b> (reached through a Cloudflare tunnel) may answer instead.</p>" +
        "<p><b>Bibley Xeon</b> (signed in): the same things go to <b>bibley-api.bibley.workers.dev</b>, which passes them to Bibley's own small AI server on <b>Lightning AI</b> through a Cloudflare tunnel. If that server is busy or down, Bibley Cloud 3.0 answers instead, as above.</p>" +
        "<p><b>The ESV's words are never sent to any AI</b>, as Crossway asks. Messages about being in danger are never sent to any AI: Bibley shows help straight away.</p>") +
      sec("What Bibley remembers about you",
        "<p>Memory is <b>" + (memOn ? "on" : "off") + "</b>. When it's on, Bibley keeps a short list (like your name or favourite psalm) on this phone. After a chat or call, the conversation is sent to Bibley API (bibley-ai-proxy.vercel.app, then Groq or Gemini) to update the list, unless you use Bibley on this device, which does it on the phone. The list goes with your questions to Bibley API and Call Bibley (not to Bibley Cloud, and never to the public backups). It starts off when you're signed out. You can turn it off, edit it or clear it in Settings &gt; What Bibley remembers.</p>") +
      sec("Call Bibley and read-aloud",
        "<p>When you call Bibley, each thing you say is recorded as a short clip and sent to <b>bibley-ai-proxy.vercel.app</b> or its backup <b>bibley-ai.sites.tab.bot</b>, which turn it into text with Whisper on <b>Groq</b>. Bibley doesn't keep the recording. The answer works like Asking the AI above, and its natural voice is made from the answer's text by the same server. The words of the call are saved as a chat on this phone. Dramatized reading sends the chapter's text to <b>bibley-ai-proxy.vercel.app</b> (Google Gemini) to choose who speaks each line, and Studio voices are made there too. Bibley Voice reads on this phone.</p>") +
      sec("Your account (when you sign in)",
        "<p>Your username, a scrambled key made from your password on this phone (the server never stores your password), and what you choose to sync (highlights, notes, plans, settings, prayer entries, and data synced by older versions) are stored on Bibley's server <b>bibley-api.bibley.workers.dev</b> (Cloudflare). They're stored as you wrote them, not end-to-end encrypted. Your Writings live there too. Accounts that haven't moved yet use the old server <b>bibley.sites.tab.bot</b> until December 20, 2026.</p>") +
      sec("Friends and share links",
        "<p>Friends, reading groups, notes you choose to share, your reading (only if you turn sharing on) and share-link copies of your Writings are kept by <b>uofemjzghwmyaewsonbl.supabase.co</b> (Supabase). To know it's you, Bibley sends your account's sign-in token there. Only friends you accept see your activity.</p>") +
      sec("Daily verse notifications",
        "<p>If you turn them on, your phone's notification address goes to <b>bibley-push.sites.tab.bot</b> so it can send the daily verse.</p>") +
      sec("Links you tap",
        "<p>These open only when you tap them: <b>netbible.org</b> and <b>netbible.com</b> (Bible credits), <b>www.openbible.info</b> and <b>www.naturalearthdata.com</b> (map credits), <b>github.com</b> (the Android app download, from Bibley's GitHub releases), and <b>discord.gg</b> (the official Bibley Discord, in a new tab).</p>") +
      sec("Deleting things",
        "<p>Clear chats, memory and saved data in Settings anytime, or export everything first. Deleting your account removes what Bibley's server holds for it.</p>") +
      "</div>" +
      group("", row({ ic: IC.data, t: "What Bibley remembers", s: memOn ? "On \u00b7 tap to turn off, edit or clear" : "Off \u00b7 tap to choose", go: "memory" }) + row({ ic: IC.data, t: "Data & backup", s: "Export everything as a file", go: "data" }));
    wire(el, {});
  } };

  let taps = 0, tapT = 0;
  PAGES.about = { title: "About", render(el) {
    const fl = flagsState();
    el.innerHTML = '<div class="bs-about"><div class="bs-logo">' + IC.book + "</div><b>Bibley</b><small>Read, study and pray</small></div>" +
      group("", '<button type="button" class="bs-row" data-act="ver" data-anchor="ver"><span class="bs-ic">' + IC.info + '</span><span class="bs-t">Version<small>App ' + APP_VER + " \u00b7 web " + WEB_VER + "</small></span>" + (fl.unlocked ? '<span class="bs-tag">Tester on</span>' : "") + "</button>" +
        (canCheckUpdate() ? row({ ic: IC.refresh, t: "Check for updates", s: "Get the newest Bibley app", act: "upd", anchor: "upd" }) : "") +
        row({ ic: IC.star, t: "What's new", s: "Bibley 10.10: Hebrew and Greek in the verse", act: "wn", anchor: "wn" }) +
        row({ ic: IC.shield, t: "Privacy", s: "What stays on this phone", go: "privacy" })) +
      group("Community", discordRow()) +
      '<p class="bs-note bs-credits" data-anchor="creditswords"><b>In this verse (Bibley 10.10):</b> Hebrew and Greek data: STEPBible.org (Tyndale House), CC BY 4.0. The Hebrew and Greek words of each verse with their English glosses, transliterations and Strong\u2019s numbers come from STEPBible\u2019s Translators Amalgamated Hebrew OT and Greek NT (TAHOT, TAGNT) and brief lexicons (TBESH, TBESG), github.com/STEPBible/STEPBible-Data.</p>' +
      '<p class="bs-note bs-credits" data-anchor="credits10"><b>Bibley 10.0 sources:</b> Bible dictionary: Easton\'s Bible Dictionary (1897, public domain), entries and verse links as prepared by Theographic Bible Metadata (Robert Rouse, CC BY-SA 4.0). Hebrew &amp; Greek: Strong\'s dictionaries (public domain) from Open Scriptures (CC BY-SA). ASV: American Standard Version 1901 (public domain, eBible.org). Recorded narration (Bibley 10.7): Berean Standard Bible read by Barry Hays (CC0, via openbible.com); World English Bible read by David Williams (public domain, via audiotreasure.com). Recap music: public-domain hymn tunes (Old Hundredth, 1551; New Britain, 1829; Hymn to Joy, 1824), arranged and played in the app by Bibley (CC0). Church year dates are computed in the app.</p>' +
      '<p class="bs-note bs-credits" data-anchor="credits"><b>Bibley Agents are built on open models:</b> Bibley 4.0 is built on Qwen3 1.7B and Bibley 3.0 on Qwen3 0.6B, both by Alibaba Qwen (Apache License 2.0). It runs in your browser through llama.cpp via wllama (MIT License), WebLLM and Transformers.js (Apache License 2.0). Bibley Search (Smart verse search) is built on Snowflake Arctic Embed XS by Snowflake (Apache License 2.0); section headings from the Berean Standard Bible (public domain).</p>' +
      '<p class="bs-note">Bibley 3.0 also uses: Strong\u2019s Hebrew and Greek dictionaries (1890, public domain; JSON by Open Scriptures, CC BY-SA); the Open Scriptures Hebrew Bible, based on the Westminster Leningrad Codex (CC BY 4.0); the Robinson\u2013Pierpont Byzantine Textform Greek New Testament 2018 with Strong\u2019s numbers (public domain); the King James Version with Strong\u2019s numbers (eBible.org KJV2006, public domain); and Webster\u2019s Revised Unabridged Dictionary, 1913 (public domain, Project Gutenberg).</p>' +
      '<p class="bs-note bs-credits" data-anchor="creditscloud"><b>Bibley Cloud and Bibley API are built on these models:</b> Bibley Cloud 4.0 is built on Llama 3.2 3B Instruct by Meta (Llama 3.2 Community License; Built with Llama) and Bibley Cloud 3.0 on Granite 4.0 H Micro by IBM (Apache License 2.0), both running on Cloudflare Workers AI; their follow-up questions are written by Granite 4.0 H Micro. Bibley Xeon is Gemma 4 E2B by Google (Apache License 2.0) on Lightning AI. Bibley API: Bibley Pro is GPT-OSS 120B by OpenAI (Apache License 2.0) on Groq, Bibley Flash is Gemini 3 Flash by Google, and Bibley Plus is Qwen 3.8 27B by Alibaba Qwen on Groq. Phones on Bibley 10.1 still get Gemma 4 26B by Google (Apache License 2.0) until they update. The welcome music is made in the app by Bibley (CC0).</p>' +
      '<p class="bs-note bs-credits" data-anchor="creditsgemma"><b>Offline AI (Gemma):</b> Gemma is provided under and subject to the Gemma Terms of Use found at <a href="https://ai.google.dev/gemma/terms" target="_blank" rel="noopener">ai.google.dev/gemma/terms</a> (Prohibited Use Policy: ai.google.dev/gemma/prohibited_use_policy). Models: Google Gemma 3 270M, Gemma 3 1B, Gemma 2 2B and Gemma 3 4B instruction-tuned, as 4-bit GGUF files sharded by Felladrin on Hugging Face. Engine: llama.cpp (MIT, the ggml authors) compiled to WebAssembly by wllama 4.0.0 (MIT, Xuan Son Nguyen). The Model Manager is inspired by MobiInfer-Android by Erhu Feng (Apache License 2.0 with additional commercial-use terms); Bibley wrote its own code and copied none of MobiInfer\u2019s.</p>' +
      '<p class="bs-note">Bible people data: Theographic (viz.bible), CC BY-SA 4.0</p>' +
      '<p class="bs-note bs-center">Made with care by Oliver Apps.</p>';
    wire(el, { act: a => {
      if (a === "wn") { close(() => { if (window.BibleyStudio) window.BibleyStudio.whatsNew(); }, 150); }
      if (a === "upd" && canCheckUpdate()) { toast("Checking for updates\u2026"); try { window.AndroidApp.checkForUpdate(); } catch (e) { toast("Couldn't check for updates"); } }
      if (a === "ver") {
        const now = Date.now(); if (now - tapT > 2500) taps = 0; tapT = now; taps++;
        if (flagsState().unlocked) { if (taps === 1) toast("Tester menu is already on"); return; }
        if (taps >= 7) { const f = flagsState(); f.unlocked = true; save(K_FLAGS, f); toast("Tester menu unlocked"); logp("info", "tester unlocked"); taps = 0; if (window.BibleyAppBg) window.BibleyAppBg.apply(); rerender(); }
        else if (taps >= 3) toast((7 - taps) + (7 - taps === 1 ? " more tap" : " more taps") + " to unlock the Tester menu", 1200);
      }
    } });
  } };


  function appbgSub() { const A = window.BibleyAppBg; if (!A) return ""; const v = A.get(); return v.id === "none" ? "Off \u00b7 gradients, colours or your own photo" : (A.PRESETS.find(p => p.id === v.id) || {}).name + " \u00b7 " + Math.round(v.dim * 100) + "% overlay"; }
  function pwAppBg(el) {
    const A = window.BibleyAppBg;
    if (!A || !flagsState().unlocked) { el.innerHTML = ""; return; }
    const v = A.get();
    el.innerHTML = '<p class="bs-note bs-pw-note">App background: a picture or colour behind the whole app. A see-through layer in your theme\'s colour keeps text readable. Your photo stays on this phone and is never uploaded.</p>' +
      field("App background", '<div class="bwl-grads bs-bgs">' + A.PRESETS.map(p => '<button type="button" class="bwl-gb' + (p.id === v.id ? " on" : "") + '" data-bg="' + p.id + '" aria-pressed="' + (p.id === v.id) + '"><i class="bs-bgth" data-th="' + p.id + '" style="' + (p.css ? "background:" + p.css.replace(/"/g, "'") : p.id === "none" ? "background:repeating-linear-gradient(45deg,#ffffff10 0 6px,transparent 6px 12px)" : "background:#ffffff10") + '"></i><span>' + esc(p.name) + "</span></button>").join("") + "</div>", "bgpick") +
      '<input type="file" accept="image/*" hidden data-bgfile>' +
      '<button type="button" class="fx-btn block" data-act="bgphoto">' + IC.palette + "Choose a photo from this device</button>" +
      '<button type="button" class="fx-btn block bs-quiet" data-act="bgrm" hidden>' + IC.trash + "Remove my photo</button>" +
      field("Overlay", '<input class="fx-range bs-range" data-bgdim type="range" min="40" max="92" step="2" value="' + Math.round(v.dim * 100) + '" aria-label="Overlay strength">', "bgdim", '<span class="v-bgdim">' + Math.round(v.dim * 100) + "%</span>") +
      '<p class="bs-note bs-bgst" aria-live="polite"></p>';
    const file = el.querySelector("[data-bgfile]"), stEl = el.querySelector(".bs-bgst"), rm = el.querySelector('[data-act="bgrm"]');
    const custTh = () => A.hasPhoto().then(h => { if (!el.isConnected) return; rm.hidden = !h; const th = el.querySelector('[data-th="custom"]'); if (th) { if (h && A.get().id === "custom" && A.photoUrl()) th.style.background = 'center/cover url("' + A.photoUrl() + '")'; } stEl.textContent = h ? "Your photo is saved on this phone." : ""; });
    custTh();
    el.querySelectorAll("[data-bg]").forEach(b => b.onclick = async () => {
      const id = b.dataset.bg;
      if (id === "custom" && !(await A.hasPhoto())) { file.click(); return; }
      A.set({ id }); await A.apply(); el.querySelectorAll("[data-bg]").forEach(x => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); }); custTh();
    });
    file.onchange = async () => { const f = file.files && file.files[0]; if (!f) return; stEl.textContent = "Shrinking your photo\u2026";
      try { const i = await A.setPhoto(f); await A.apply(); toast("Background set"); rerender(); setTimeout(() => { const s2 = root && root.querySelector(".bs-bgst"); if (s2) s2.textContent = "Your photo is saved on this phone (" + i.w + "\u00d7" + i.h + ", " + Math.round(i.bytes / 1024) + " KB)."; }, 60); }
      catch (e) { stEl.textContent = ""; await bAlert(String(e && e.message || e), { title: "Couldn't use that picture" }); } };
    const r = el.querySelector("[data-bgdim]"); r.oninput = () => { el.querySelector(".v-bgdim").textContent = r.value + "%"; A.set({ dim: +r.value / 100 }); };
    wire(el, { act: async a => {
      if (a === "bgphoto") file.click();
      if (a === "bgrm") { if (!(await bConfirm("Remove your photo from this phone? The background goes back to none.", { title: "Remove photo?", okLabel: "Remove", danger: true }))) return; await A.removePhoto(); toast("Photo removed"); rerender(); }
    } });
  }

  function pwTester(el) {
    const fl = flagsState();
    el.innerHTML = '<div class="bs-exp">' + IC.flask + "<span><b>Experimental</b> Test versions of new designs. Each can be turned back off, and none of them touch your notes or highlights.</span></div>" +
      group("Test UI updates", FLAGS.map(f => swRow("flag:" + f[0], f[1], f[2], !!fl.flags[f[0]])).join(""), "flags") +
      (window.BibleyAppBg ? '<div class="bs-pw-appbg" data-anchor="appbg"></div>' : "");
    wire(el, { sw: (k, on) => { if (k.startsWith("flag:")) setFlag(k.slice(5), on); } });
    const ab = el.querySelector(".bs-pw-appbg"); if (ab) pwAppBg(ab);
  }
  function pwBgs(el) {
    el.innerHTML = group("", row({ ic: IC.phone, t: "Verse wallpaper", s: "Make a lock-screen or home-screen picture from a verse, sized for your phone", act: "wallpaper", anchor: "wallpaper" }) +
      (flagsState().unlocked && window.BibleyAppBg ? row({ ic: IC.palette, t: "App background", s: appbgSub() + " \u00b7 in the Tester group", act: "appbg" }) : ""));
    wire(el, { act: a => {
      if (a === "wallpaper") { if (window.BibleyWallpaper) close(() => window.BibleyWallpaper.open("lock")); else toast("Verse wallpaper is still loading"); }
      if (a === "appbg") pwJump("pw-tester");
    } });
  }
  function pwSecs(el, parts) {
    const many = parts.length > 1;
    el.innerHTML = parts.map(p => '<section class="bs-pw-sec" data-anchor="pw-' + p[0] + '" data-pw="' + p[0] + '"' + (p[1] ? ' aria-label="' + esc(p[1]) + '"' : "") + ">" + (many && p[1] ? '<div class="bs-pw-h"><h3>' + esc(p[1]) + "</h3>" + (p[2] ? "<small>" + esc(p[2]) + "</small>" : "") + "</div>" : "") + '<div class="bs-pw-b"></div></section>').join("");
    parts.forEach(p => { const b = el.querySelector('[data-pw="' + p[0] + '"] .bs-pw-b'); try { p[3](b); } catch (e) { logp("error", "potter " + p[0] + ": " + (e && e.message)); b.innerHTML = '<p class="bs-note">This part is still loading.</p>'; } });
  }
  function pwSumLook() { const s = S(), th = currentTheme(); return [themeLabel(th), (ACCENTS.find(a => a[0] === s.accent) || ACCENTS[0])[1], ({ square: "Square", soft: "Soft", round: "Round" }[s.radius] || "Soft") + " corners"].concat(s.mode ? [modeName()] : []).join(" \u00b7 "); }
  function pwSumText() { const s = S(), p = prefs(); return p.size + "px \u00b7 " + (FACES.find(f => f[0] === s.face) || (p.font === "sans" ? FACES[3] : FACES[0]))[1] + " \u00b7 " + (s.layout === "verse" ? "Verse per line" : "Paragraphs"); }
  function pwSumHome() { const s = S(); const tabs = s.dock.filter(k => DOCK_NAMES[k] && k !== "aa" && !s.dockHidden.includes(k)).length + 1, tn = TN(), cards = s.today.filter(k => tn[k] && !(s.todayHidden || []).includes(k) && (NAT || k !== "widgets")).length;
    return tabs + " tabs" + (s.labels ? " with labels" : "") + " \u00b7 " + cards + " Today card" + (cards === 1 ? "" : "s"); }
  function pwSumTester() { const f = flagsState(), n = FLAGS.filter(x => f.flags[x[0]]).length; return n + " of " + FLAGS.length + " tests on" + (window.BibleyAppBg ? " \u00b7 app background" : ""); }
  const PW = [
    ["look", "Colours & theme", "palette", pwSumLook, el => pwSecs(el, [["look", "", "", b => pwAppearance(b, "look")]])],
    ["text", "Text & reading", "book", pwSumText, el => pwSecs(el, [["text", "Text", "Font, size, line spacing, width and margins", b => pwAppearance(b, "text")], ["readview", "Reading view", "Verse numbers, layout, headings and red letters", pwReadView]])],
    ["home", "Home screen", "grid", pwSumHome, el => pwSecs(el, [["homenav", "", "", pwHomeNav]])],
    ["open", "Wallpaper", "star", () => "Verse wallpaper", el => pwSecs(el, [["bgs", "Wallpaper", "A verse for your phone\u2019s lock screen", pwBgs]])],
    ["tester", "Tester", "flask", pwSumTester, el => pwSecs(el, [["tester", "", "", pwTester]]), () => flagsState().unlocked]
  ];
  const PW_AT = { theme: "look", palettes: "look", customtheme: "look", accent: "look", radius: "look", density: "look", motion: "look", pwmodes: "look",
    preview: "text", font: "text", size: "text", lh: "text", width: "text", margin: "text", classic: "text", vnum: "text", layout: "text", sections: "text", sectionctx: "text", stred: "text",
    dock: "home", labels: "home", today: "home", wallpaper: "open",
    flags: "tester", appbg: "tester", bgpick: "tester", bgdim: "tester",
    "pw-look": "look", "pw-text": "text", "pw-readview": "text", "pw-homenav": "home", "pw-home": "home", "pw-welcome": "open", "pw-bgs": "open", "pw-open": "open", "pw-tester": "tester" };
  const pwGroup = anchor => { const g = PW.find(x => x[0] === PW_AT[anchor]); return g && (!g[5] || g[5]()) ? g : null; };
  const pwName = anchor => { const g = PW.find(x => x[0] === PW_AT[anchor]); return "The Potter\u2019s Wheel" + (g ? " \u00b7 " + g[1] : ""); };
  function pwJump(anchor) { nav("potter", anchor); }
  PAGES.potter = { title: "The Potter\u2019s Wheel", render(el) {
    const secs = PW.filter(g => !g[5] || g[5]()), main = secs.filter(g => g[0] !== "tester"), sum = g => { try { return g[3](); } catch (e) { return ""; } };
    const prow = g => row({ ic: IC[g[2]] || IC.wheel, t: g[1], s: sum(g), go: "potter:" + g[0], anchor: "pw-" + g[0] });
    el.innerHTML = '<div class="bs-pw-intro"><span class="bs-pw-mark">' + IC.wheel + '</span><span class="bs-t"><b>Shape Bibley your way</b><small>\u201cWe are the clay, and thou our potter.\u201d Isaiah 64:8</small></span></div>' +
      '<div class="bs-pw-hub">' + group("", main.map(prow).join("")) + (secs.length > main.length ? group("Labs", secs.filter(g => g[0] === "tester").map(prow).join("")) : "") + "</div>" +
      '<div class="bs-pw-reset"></div>';
    wire(el, {});
    const rs = el.querySelector(".bs-pw-reset"); try { pwAppearance(rs, "reset"); } catch (e) { rs.innerHTML = ""; }
  } };
  PW.forEach(g => { PAGES["potter:" + g[0]] = { title: g[1], render(el) { if (g[5] && !g[5]()) { el.innerHTML = '<p class="bs-note">Turn on the Tester menu to see this group.</p>'; return; } g[4](el); } }; });

  PAGES.tester = { title: "Tester", render(el) {
    const fl = flagsState();
    el.innerHTML = '<div class="bs-exp">' + IC.flask + "<span><b>Experimental</b> These are test versions of new designs and tools. Each switch can be turned back off, and none of them touch your notes or highlights.</span></div>" +
      group("Look", row({ ic: IC.wheel, t: "Test UI updates & App background", s: "Now in The Potter\u2019s Wheel \u00b7 Tester", go: "potter", ga: "pw-tester" })) +
      group("Tools", row({ ic: IC.palette, t: "UI playground", s: "Every component in the current theme", go: "playground" }) +
        row({ ic: IC.star, t: "Show What's new again", act: "wn" }) +
        row({ ic: IC.data, t: "Storage keys", s: "Read-only list with sizes", go: "keys" }) +
        row({ ic: IC.notes, t: "Export debug log", s: "Build info, flags and recent errors", act: "log" }) +
        row({ ic: IC.refresh, t: "Clear cache and reload", s: "Cached app files only, not your data", act: "cache" })) +
      group("Build", buildInfo().map(([k, v]) => '<div class="bs-kv"><span>' + esc(k) + "</span><b>" + esc(v) + "</b></div>").join("")) +
      '<button type="button" class="fx-btn block" data-act="resetflags">' + IC.refresh + 'Reset all tester flags</button><button type="button" class="fx-btn block bs-quiet" data-act="hide">Hide the Tester menu</button>';
    wire(el, {
      act: a => {
        if (a === "wn") { close(() => { if (window.BibleyStudio) window.BibleyStudio.whatsNew(); }, 150); }
        if (a === "log") exportLog();
        if (a === "cache") clearCache();
        if (a === "resetflags") { const f = flagsState(); f.flags = {}; save(K_FLAGS, f); if (window.BibleyAppBg) window.BibleyAppBg.set({ id: "none" }); applyAll(); rerender(); toast("All tester flags reset"); }
        if (a === "hide") { const f = flagsState(); f.flags = {}; f.unlocked = false; save(K_FLAGS, f); applyAll(); if (window.BibleyAppBg) window.BibleyAppBg.apply(); toast("Tester menu hidden. Tap the version 7 times to bring it back"); close(); }
      }
    });
  } };
  function buildInfo() {
    let vc = "10", vn = APP_VER, sdk = "", model = "";
    try { if (NAT && NAT.buildInfo) { const b = JSON.parse(NAT.buildInfo()); vc = String(b.versionCode); vn = b.versionName; sdk = "Android " + b.release + " (API " + b.sdk + ")"; model = b.model; } } catch {}
    let app = ""; try { app = window.AndroidApp && AndroidApp.appVersion ? AndroidApp.appVersion() : ""; } catch {}
    const wv = (navigator.userAgent.match(/Chrome\/([\d.]+)/) || [])[1] || "";
    return [["App version", (app || vn) + (window.AndroidApp ? "" : " (website)")], ["versionCode", window.AndroidApp ? vc : "n/a on the website"], ["Web version", WEB_VER], ["Device", model || (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "unknown"],
      ["Android", sdk || ((navigator.userAgent.match(/Android [\d.]+/) || [""])[0] || "not Android")], ["WebView / Chrome", wv || "unknown"], ["Screen", innerWidth + "\u00d7" + innerHeight + " @" + (devicePixelRatio || 1) + "x"], ["Device bridge", NAT ? "connected" : "none"]];
  }
  function exportLog() {
    const fl = flagsState(), s = S();
    const txt = ["Bibley debug log", new Date().toString(), ""].concat(buildInfo().map(r => r[0] + ": " + r[1]), ["", "Mode: " + (s.mode || "none"), "Flags: " + JSON.stringify(fl.flags), "Theme: " + currentTheme() + " / accent " + s.accent, "",
      "Storage keys (sizes only, no contents):"], storageRows().map(r => "  " + r[0] + "  " + kb(r[1])), ["", "Recent log:"], LOG.map(l => "  " + l)).join("\n");
    try { const blob = new Blob([txt], { type: "text/plain" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "bibley-debug-" + new Date().toISOString().slice(0, 10) + ".txt"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); } catch {}
    ui.copyText(txt).then(ok => toast(ok ? "Debug log saved and copied" : "Debug log saved"));
    return txt;
  }
  async function clearCache() {
    if (!(await bConfirm("Clear Bibley's cached app files and reload? Your notes, highlights, plans, settings and saved offline chapters stay.", { title: "Clear cache?", okLabel: "Clear and reload" }))) return;
    let n = 0;
    try { if (window.caches) { const ks = await caches.keys(); for (const k of ks) { if (/^bibley-shell-/.test(k)) { await caches.delete(k); n++; } } } } catch {}
    toast("Cleared " + n + " cache" + (n === 1 ? "" : "s") + ". Reloading");
    setTimeout(() => location.reload(), 700);
  }
  PAGES.keys = { title: "Storage keys", render(el) {
    const rows = storageRows();
    el.innerHTML = '<p class="bs-lead">Read-only. ' + rows.length + " keys, " + kb(rows.reduce((a, r) => a + r[1], 0)) + " in total.</p>" + '<div class="bs-card">' + rows.map(r => '<div class="bs-kv mono"><span>' + esc(r[0]) + "</span><b>" + kb(r[1]) + "</b></div>").join("") + "</div>";
  } };
  PAGES.playground = { title: "UI playground", render(el) {
    el.innerHTML = '<div class="bs-exp">' + IC.flask + "<span><b>Experimental</b> Every building block in the current theme, accent and flags.</span></div>" +
      '<div class="bs-gl">Buttons</div><div class="fx-row bs-pg-row"><button type="button" class="fx-btn primary">Primary</button><button type="button" class="fx-btn">Default</button><button type="button" class="fx-btn small">' + IC.star + 'Small</button><button type="button" class="fx-btn" disabled>Disabled</button></div>' +
      '<div class="bs-gl">Card</div><div class="fx-card"><div class="fx-eyebrow">' + IC.sun + 'Eyebrow</div><p class="u-m-8px-0-0">A flat card with a hairline border. <span class="fx-muted">Muted text.</span></p></div>' +
      '<div class="bs-gl">Segmented and switches</div>' + seg("pgseg", "b", [["a", "One"], ["b", "Two"], ["c", "Three"]]) + '<div class="u-h-10px"></div>' + group("", swRow("pg1", "Switch on", "With a subtitle", true) + swRow("pg2", "Switch off", "", false)) +
      '<div class="bs-gl">List rows</div>' + group("", row({ ic: IC.book, t: "Row with chevron", s: "Subtitle", act: "noop" }) + row({ ic: IC.notes, t: "Row with tag", right: '<span class="bs-tag">New</span>', act: "noop" })) +
      '<div class="bs-gl">Input and slider</div><input class="fx-input" placeholder="Text input"><div class="u-h-10px"></div><input class="fx-range bs-range" type="range" min="0" max="10" value="6">' +
      '<div class="bs-gl">Highlights</div><p class="bs-pv-t bs-hls"><span class="hl-yellow">yellow</span> <span class="hl-green">green</span> <span class="hl-blue">blue</span> <span class="hl-pink">pink</span> <span class="hl-purple">purple</span></p>' +
      '<div class="bs-gl">Overlays</div><div class="fx-row bs-pg-row"><button type="button" class="fx-btn small" data-act="toast">Show a toast</button><button type="button" class="fx-btn small" data-act="sheet">Open a sheet</button></div>';
    wire(el, { act: a => {
      if (a === "toast") toast("This is a toast");
      if (a === "sheet") { ui.openSheet("pg", "Sample sheet", b => { b.innerHTML = '<div class="fx-card"><div class="fx-eyebrow">Sheet</div><p>Swipe down, tap outside or press back to close.</p></div><button type="button" class="fx-btn primary block">Primary action</button>'; }); }
    } });
  } };

  applyAll(); syncSystemTheme(); nightTick();
  setTimeout(pushPlanToWidgets, 1500);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pushPlanToWidgets(); else nightTick(); });

  function setTheme(t) {
    if (S().mode === "night" || S().mode === "prayer") setMode("");
    if (t === "custom" || PALETTES.some(x => x[0] === t)) { setPalette(t); return; }
    clearPalette();
    if (t === "black") { setS({ themeMode: "black" }); FX.prefs.set("theme", "dark"); }
    else if (t === "system") { setS({ themeMode: "system" }); syncSystemTheme(); }
    else { setS({ themeMode: "" }); FX.prefs.set("theme", t); }
    applyAll();
  }
  const isOpen = () => !!(root && root.classList.contains("open"));
  function openTip(qs) { tipQ = String(qs || ""); tipCat = "all"; open("tips"); }
  window.BibleySettings = { open, close, isOpen, openTip, setTheme, currentTheme, clearPalette, palettes: PALETTES.map(x => x[0]), contrast: btCon, deriveTheme: btDerive, afterPrefs, apply: applyAll, setMode, ttsRate: () => S().tts || 0.95, modes: MODES.map(m => m.id), _test: { S, flagsState, setFlag, exportLog, buildInfo, storageRows, sunsetMin, nightWindow, pages: () => Object.keys(PAGES).filter(k => PAGES[k]) } };
  logp("info", "ready");
})();

(() => {
  "use strict";
  const T = window.BibleyTen, FX = window.BibleyFX, C = window.BibleyCore;
  if (!T || !FX || !C) return;
  async function open(format) {
    const ST = window.BibleyStudio; if (!ST || !ST.imageMaker) { T.toast("Image Maker is still loading"); return; }
    let d = null; const t = FX.selection && FX.selection();
    if (t && t.text) d = { text: t.text, ref: t.ref, version: t.version };
    else { try { const v = await FX.votd(); if (v) d = { text: v.text, ref: v.ref, version: v.version, votd: true }; } catch (e) {} }
    if (!d) { T.toast("Tap a verse first, then More > Verse wallpaper"); return; }
    T.closeAll(() => ST.imageMaker(d, { format: format || "lock" }));
  }
  T.addMenu({ k: "wallpaper", ic: T.IC.phone, label: "Verse wallpaper", go: () => open("lock") });
  window.BibleyWallpaper = { open };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(() => {
  "use strict";
  const FX = window.BibleyFX, C = window.BibleyCore;
  if (!FX || !C) return;
  const $ = id => document.getElementById(id);
  const drawer = $("drawer"), header = document.querySelector("header");
  if (!drawer || !header) return;
  const { BOOKS } = C;
  const esc = FX.ui.esc;
  const sv = d => '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const IC = {
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'), more: sv('<circle cx="12" cy="5.5" r="1.1"/><circle cx="12" cy="12" r="1.1"/><circle cx="12" cy="18.5" r="1.1"/>'),
    back: sv('<path d="M14.5 6l-6 6 6 6"/>'), close: sv('<path d="M6 6l12 12M18 6L6 18"/>'), chev: sv('<path d="M9.5 6l6 6-6 6"/>'),
    bookmark: sv('<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>'), compare: sv('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 4.5v15"/>'),
    full: sv('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'), audio: sv('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    sun: sv('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>'),
    gear: sv('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2.1 1.2M17.7 15.3l2.1 1.2M4.2 16.5l2.1-1.2M17.7 8.7l2.1-1.2"/><circle cx="12" cy="12" r="6.3"/>'),
    library: sv('<path d="M4 20.5h16M5.5 20.5V10M9.8 20.5V10M14.2 20.5V10M18.5 20.5V10M3.5 10h17L12 4z"/>'),
    scroll: sv('<path d="M7 4h11a2 2 0 0 1 2 2v1h-4"/><path d="M16 7v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1h10"/><path d="M7 4a2 2 0 0 0-2 2v11"/>'),
    heart: sv('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>'),
    lock: sv('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
    print: sv('<path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="8" rx="2"/><path d="M7 14.5h10v6H7z"/>')
  };
  const bname = b => b[1] === "Psalm" ? "Psalms" : b[1];
  const GROUP_NAMES = { law: "Law", history: "History", "history-nt": "History", poetry: "Poetry & Wisdom", wisdom: "Poetry & Wisdom", prophets: "Prophets", "major-prophets": "Major prophets", "minor-prophets": "Minor prophets", gospels: "Gospels", letters: "Letters", "pauline": "Paul's letters", "general": "General letters", prophecy: "Prophecy" };

  const hr = header.querySelector(".header-right");
  const vs = $("versionSelect");
  const mk = (id, label, ic) => { const b = document.createElement("button"); b.type = "button"; b.id = id; b.className = "bn-hb"; b.setAttribute("aria-label", label); b.title = label; b.innerHTML = ic; return b; };
  const searchBtn = mk("bnSearchBtn", "Search verses", IC.search), moreBtn = mk("bnMoreBtn", "More", IC.more);
  if (hr) { hr.appendChild(searchBtn); hr.appendChild(moreBtn); }
  document.documentElement.classList.add("bn-on");
  const openNav = $("openNavBtn"); if (openNav) { openNav.setAttribute("aria-label", "Books"); openNav.title = "Books"; }

  const POTTER_IC = '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="19" rx="8.5" ry="2"/><path d="M9 16.8c-1.6-1.4-2.5-3.3-2.5-5.3 0-1.7.9-3 2.2-3.8.5-.3.8-.8.8-1.4V4.5h5v1.8c0 .6.3 1.1.8 1.4 1.3.8 2.2 2.1 2.2 3.8 0 2-.9 3.9-2.5 5.3"/><path d="M9.5 4.5h5"/></svg>';
  let menu = null;
  function menuItems() {
    const bm = $("bookmarkBtn"), cmp = $("compareBtn"), fs = $("fullscreenBtn");
    const marked = bm && bm.classList.contains("active"), comparing = cmp && cmp.classList.contains("active"), full = fs && fs.classList.contains("active");
    return [["scroll", IC.scroll, "Scroll verses"], ["liked", IC.heart, "Liked verses"], ["bm", IC.bookmark, marked ? "Remove chapter bookmark" : "Bookmark this chapter", marked], ["tts", IC.audio, window.BibleyDrama && window.BibleyDrama.prefs().on ? "Listen (dramatized)" : "Read this chapter aloud"], ["cmp", IC.compare, comparing ? "Stop comparing" : "Compare translations", comparing]].concat(window.BibleyReading ? [["print", IC.print, comparing ? "Print both translations" : "Print chapter"]] : []).concat([
      ["fs", IC.full, full ? "Exit fullscreen" : "Fullscreen", full]]).concat(window.BibleyFocusUI ? [["focus", window.BibleyFocusUI.icon, "Focus mode", window.BibleyFocusUI.get().on]] : []).concat([["today", IC.sun, "Today"]]).concat(window.BibleyRecap ? [["recap", window.BibleyRecap.icon, "Recap"]] : []).concat(window.BibleyMemVerse && window.BibleyMemVerse.enabled() ? [["memv", window.BibleyMemVerse.icon, window.BibleyMemVerse.menuLabel()]] : []).concat(window.BibleyProgress && window.BibleyProgress.visible() ? [["pg", window.BibleyProgress.icon, "Reading progress"], ["pgmark", window.BibleyProgress.markIcon, window.BibleyProgress.MARK_T]] : []).concat(window.BibleyStudyTools && window.BibleyStudyTools.prefs().comm ? [["comm", window.BibleyStudyTools.icons.comm, "Commentary"]] : []).concat(window.BibleyFathers && window.BibleyFathers.visible() ? [["cfa", window.BibleyFathers.icon, window.BibleyFathers.label()]] : []).concat(window.BibleyTen ? window.BibleyTen.menu() : []).concat(window.BibleySettings ? [["potter", POTTER_IC, "The Potter\u2019s Wheel"]] : []).concat([["set", IC.gear, "Settings"]]);
  }
  const MENU_GROUPS = [
    ["Read", ["scroll", "liked", "bm", "cmp", "print", "fs", "focus"]],
    ["Listen", ["tts"]],
    ["Study", ["comm", "cfa", "bpf", "dict", "lexicon", "family", "hllegend", "bxplaces", "bxmaps", "bxtime"]],
    ["Grow", ["today", "recap", "memv", "pg", "pgmark", "calendar", "fasting", "bxfriends"]],
    ["More", []],
    ["App", ["potter", "wallpaper", "set"]]
  ];
  function groupMenu() {
    if (!menu) return;
    const btns = [...menu.querySelectorAll("button[data-k]")], used = new Set();
    const frag = document.createDocumentFragment();
    MENU_GROUPS.forEach(([name, keys], gi) => {
      let list = keys.map(k => btns.find(b => b.dataset.k === k)).filter(Boolean);
      if (name === "More") list = btns.filter(b => !MENU_GROUPS.some(g => g[1].includes(b.dataset.k)));
      list = list.filter(b => !used.has(b)); list.forEach(b => used.add(b));
      if (!list.length) return;
      const g = document.createElement("div"); g.className = "bn-mg"; g.setAttribute("role", "group");
      const h = document.createElement("div"); h.className = "bn-mh"; h.id = "bnMh" + gi; h.textContent = name; g.setAttribute("aria-labelledby", h.id);
      g.appendChild(h); list.forEach(b => g.appendChild(b)); frag.appendChild(g);
    });
    menu.innerHTML = ""; menu.appendChild(frag);
    menu.style.visibility = ""; fitMenu();
  }
  function closeMenu() { if (menu) { menu.remove(); menu = null; document.removeEventListener("pointerdown", outside, true); window.removeEventListener("resize", fitMenu); } }
  function bottomLimit() {
    let lim = window.innerHeight;
    document.querySelectorAll(".fx-dock, .pager, .bs-dock, .bottom-bar, .tab-bar").forEach(el => {
      const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") return;
      const r = el.getBoundingClientRect(); if (r.height > 0 && r.top > window.innerHeight * 0.55 && r.top < lim) lim = r.top;
    });
    return lim;
  }
  function fitMenu() {
    if (!menu) return;
    const top = menu.getBoundingClientRect().top;
    menu.style.maxHeight = Math.max(160, Math.floor(bottomLimit() - top - 8)) + "px";
  }
  function outside(e) { if (menu && !menu.contains(e.target) && e.target !== moreBtn && !moreBtn.contains(e.target)) closeMenu(); }
  function openMenu() {
    if (menu) { closeMenu(); return; }
    menu = document.createElement("div"); menu.className = "bn-menu"; menu.setAttribute("role", "menu");
    menu.innerHTML = menuItems().map(([k, ic, t, on]) => '<button type="button" role="menuitem" data-k="' + k + '" class="' + (on ? "on" : "") + '">' + ic + "<span>" + esc(t) + "</span></button>").join("");
    menu.style.visibility = "hidden";
    document.body.appendChild(menu);
    fitMenu(); window.addEventListener("resize", fitMenu);
    setTimeout(groupMenu, 0);
    menu.querySelectorAll("button").forEach(b => b.onclick = () => {
      const k = b.dataset.k; closeMenu();
      if (window.BibleyTen && window.BibleyTen.menuGo(k)) return;
      if (k === "bm") { const x = $("bookmarkBtn"); if (x) x.click(); }
      if (k === "cmp") { const x = $("compareBtn"); if (x) x.click(); }
      if (k === "fs") { const x = $("fullscreenBtn"); if (x) x.click(); }
      if (k === "focus" && window.BibleyFocusUI) window.BibleyFocusUI.set(!window.BibleyFocusUI.get().on);
      if (k === "print" && window.BibleyReading) window.BibleyReading.print();
      if (k === "tts") { const x = document.querySelector('.tts-btn[data-pane="a"]'); if (x) x.click(); }
      if (k === "today") FX.open.today();
      if (k === "recap" && window.BibleyRecap) window.BibleyRecap.open();
      if (k === "memv" && window.BibleyMemVerse) window.BibleyMemVerse.open();
      if (k === "pg" && window.BibleyProgress) window.BibleyProgress.open();
      if (k === "pgmark" && window.BibleyProgress) window.BibleyProgress.openMark();
      if (k === "cfa" && window.BibleyFathers) window.BibleyFathers.open();
      if (k === "comm" && window.BibleyStudyTools) window.BibleyStudyTools.openChapterCommentary();
      if (k === "set") FX.open.settings();
      if (k === "potter" && window.BibleySettings) window.BibleySettings.open("potter");
      if (k === "scroll" && window.BibleyScroll) window.BibleyScroll.open();
      if (k === "liked" && window.BibleyScroll) window.BibleyScroll.likedSheet();
    });
    setTimeout(() => document.addEventListener("pointerdown", outside, true), 0);
  }
  moreBtn.onclick = openMenu;

  const ss = $("scriptureSearch"), ssRow = $("ssScopeRow"), ssRes = $("scriptureSearchResults");
  let sp = null;
  function buildSearch() {
    sp = document.createElement("section"); sp.className = "bn-search"; sp.setAttribute("role", "dialog"); sp.setAttribute("aria-label", "Search verses");
    sp.innerHTML = '<div class="bn-sh"><button type="button" class="bn-hb bn-sback" aria-label="Back">' + IC.back + '</button><div class="bn-sbox">' + IC.search + '</div></div><div class="bn-sbody"><div class="bn-shint">Type a word or phrase, like <i>shepherd</i> or <i>love your neighbour</i>. Tap a result to open it.</div></div>';
    document.body.appendChild(sp);
    const box = sp.querySelector(".bn-sbox"), body = sp.querySelector(".bn-sbody");
    if (ss) { ss.placeholder = "Search verse text"; box.appendChild(ss); }
    if (ssRow) body.appendChild(ssRow);
    if (ssRes) body.appendChild(ssRes);
    drawer.querySelectorAll(".search-wrap").forEach(w => { if (!w.children.length) w.classList.add("bn-gone"); });
    sp.querySelector(".bn-sback").onclick = () => history.back();
    if (ssRes) ssRes.addEventListener("click", e => { if (e.target.closest(".ss-item, [data-key], button:not(#ssWholeBibleBtn)")) setTimeout(() => { if (sp.classList.contains("open")) history.back(); }, 60); });
    window.addEventListener("popstate", () => { if (sp.classList.contains("open") && !(history.state && history.state.bnSearch)) sp.classList.remove("open"); });
  }
  function openSearch() {
    if (!sp) buildSearch();
    try { C.closeDrawer(); } catch {}
    sp.classList.add("open"); try { history.pushState({ bnSearch: 1 }, ""); } catch {}
    setTimeout(() => { try { ss && ss.focus(); } catch {} }, 120);
  }
  searchBtn.onclick = openSearch;
  buildSearch();

  const head = drawer.querySelector(".drawer-head");
  if (head) { const t = head.querySelector(".title"); if (t) t.innerHTML = 'Books<small class="bn-cur"></small>'; }
  const closeBtn = $("closeNavBtn"); if (closeBtn) { closeBtn.innerHTML = IC.close; closeBtn.setAttribute("aria-label", "Close"); }
  const bs = $("bookSearch"); if (bs) bs.placeholder = "Search books";
  const bml = $("bookmarkList");
  const nav = document.createElement("div"); nav.className = "bn-books";
  nav.innerHTML = '<div class="bn-tabs" role="tablist"><button type="button" data-t="ot" role="tab" aria-label="Old Testament">Old</button><button type="button" data-t="nt" role="tab" aria-label="New Testament">New</button><button type="button" data-t="lost" role="tab" class="bn-lost" aria-label="Lost Books">' + IC.scroll + 'Lost</button><button type="button" data-t="cf" role="tab" class="bn-lost bn-cf" aria-label="Church Fathers & Summa" hidden>' + IC.library + 'Fathers</button></div><div class="bn-list"></div>';
  const chap = document.createElement("div"); chap.className = "bn-chap"; chap.hidden = true;
  const bookListEl = $("bookList");
  if (bookListEl) { bookListEl.parentNode.insertBefore(nav, bookListEl); bookListEl.classList.add("bn-gone"); }
  else drawer.appendChild(nav);
  drawer.appendChild(chap);
  if (bml && nav.parentNode) nav.parentNode.insertBefore(bml, nav);
  let tab = "ot";
  const marks = () => { try { return C.getBookmarks() || []; } catch { return []; } };
  const cfOn = () => { const F = window.BibleyFathers; return !!(F && F.drawer && F.visible()); };
  function syncCf() {
    const b = nav.querySelector('.bn-tabs [data-t="cf"]'), on = cfOn(), F = window.BibleyFathers;
    if (b) { b.hidden = !on; if (F) b.setAttribute("aria-label", F.label()); }
    if (!on && tab === "cf") tab = C.panes.a.bookIdx < 39 ? "ot" : "nt";
  }
  function drawList() {
    syncCf();
    const list = nav.querySelector(".bn-list"); const q = (bs && bs.value || "").trim().toLowerCase();
    nav.querySelectorAll(".bn-tabs button").forEach(b => { const on = !q && b.dataset.t === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    nav.classList.toggle("searching", !!q); drawer.classList.toggle("bn-q", !!q);
    if (!q && tab === "cf") { window.BibleyFathers.drawer(list); return; }
    const cur = C.panes.a.bookIdx, bmSet = new Set(marks().map(m => m.bookIdx));
    const PGr = !q && window.BibleyProgress ? window.BibleyProgress.drawerRow() : "";
    let html = "", last = "";
    if (q) { drawResults(list, q); return; }
    BOOKS.forEach((b, i) => {
      if ((tab === "ot") !== (i < 39)) return;
      if (b[3] !== last) { last = b[3]; html += '<div class="bn-sec">' + esc(GROUP_NAMES[b[3]] || b[3]) + "</div>"; }
      html += bookRow(b, i, cur, bmSet);
    });
    list.innerHTML = PGr + html;
    const pgb = list.querySelector('[data-a="bpg"]'); if (pgb) pgb.onclick = () => { try { C.closeDrawer(); } catch {} setTimeout(() => window.BibleyProgress.open(), 120); };
    list.querySelectorAll("[data-b]").forEach(b => b.onclick = () => showChapters(+b.dataset.b));
  }
  const bookRow = (b, i, cur, bmSet, cls) => '<button type="button" class="bn-book' + (cls || "") + (i === cur ? " on" : "") + '" data-b="' + i + '"><span>' + esc(bname(b)) + (bmSet.has(i) ? '<i class="bn-dot" title="Bookmarked"></i>' : "") + "</span><small>" + b[2] + "</small></button>";
  const rrow = (a, icon, text, sub) => '<button type="button" class="bn-rr" data-a="' + a + '">' + icon + '<span class="bn-rt">' + text + (sub ? "<small>" + sub + "</small>" : "") + "</span>" + IC.chev + "</button>";
  const IC_GO = sv('<path d="M5 12h13M13 6l6 6-6 6"/>');
  function drawResults(list, q) {
    const cur = C.panes.a.bookIdx, bmSet = new Set(marks().map(m => m.bookIdx));
    const qt = (bs.value || "").replace(/\s+/g, " ").trim(), words = qt.split(" ").length;
    const RB = window.BibleyRefBox; let ref = null; try { ref = RB && RB.parse(qt); } catch {}
    let hits = []; BOOKS.forEach((b, i) => { if (b[1].toLowerCase().includes(q) || b[0].toLowerCase().includes(q)) hits.push(i); });
    if (!hits.length && ref) hits = [ref.b];
    const VF = window.BibleyVerseFind, PF = window.BibleyProphecy;
    const aiOn = VF && qt.length >= 3 && !ref && (!hits.length || words >= 3);
    const pfOn = PF && qt.length >= 3 && !ref && (PF.wants(qt) || /\b(messiah|fulfil)/i.test(qt));
    const vsOn = qt.length >= 2;
    const groups = [];
    if (ref) groups.push(rrow("go", IC_GO, "Go to <b>" + esc(RB.label(ref)) + "</b>"));
    if (hits.length) groups.push((ref ? "" : '<div class="bn-rh">Books</div>') + hits.map(i => bookRow(BOOKS[i], i, cur, bmSet, " bn-rbook")).join(""));
    let more = "";
    if (vsOn) more += rrow("vs", IC.search, "Search verse text for \u201c" + esc(qt) + "\u201d");
    if (aiOn) more += rrow("aifind", VF.icon || "", "Find verses about \u201c" + esc(qt) + "\u201d with AI");
    if (pfOn) more += rrow("pfind", PF.icon || "", "Find prophecies about \u201c" + esc(qt) + "\u201d");
    if (more) groups.push(more);
    if (!groups.length) { list.innerHTML = '<div class="bn-empty">Nothing matches \u201c' + esc(qt) + "\u201d. Try a book name or a verse like <i>jn 3:16</i>.</div>"; return; }
    list.innerHTML = '<div class="bn-res" role="list">' + groups.map(g => '<div class="bn-rg">' + g + "</div>").join("") + "</div>";
    const top = list.querySelector(".bn-res button"); if (top) top.classList.add("bn-top");
    const gob = list.querySelector('[data-a="go"]'); if (gob) gob.onclick = () => { const r = ref; bs.value = ""; bs.dispatchEvent(new Event("input", { bubbles: true })); try { C.closeDrawer(); } catch {} RB.go(r); };
    const afb = list.querySelector('[data-a="aifind"]'); if (afb) afb.onclick = () => VF.open(qt, { from: "books" });
    const pfb = list.querySelector('[data-a="pfind"]'); if (pfb) pfb.onclick = () => PF.open(qt);
    list.querySelectorAll("[data-b]").forEach(b => b.onclick = () => showChapters(+b.dataset.b));
    const vsb = list.querySelector('[data-a="vs"]'); if (vsb) vsb.onclick = () => { const t = bs.value; openSearch(); if (ss) { ss.value = t; ss.dispatchEvent(new Event("input", { bubbles: true })); } };
    list.scrollTop = 0;
  }
  function showChapters(b) {
    const book = BOOKS[b]; const cur = C.panes.a; const bm = new Set(marks().filter(m => m.bookIdx === b).map(m => m.chapter));
    const P = window.BibleyProgress, pm = P ? P.bookMarks(b) : null;
    let g = ""; for (let c = 1; c <= book[2]; c++) g += '<button type="button" class="bn-ch' + (cur.bookIdx === b && cur.chapter === c ? " on" : "") + (bm.has(c) ? " bm" : "") + (pm && pm[c - 1] === 2 ? " bpg-rd" : pm && pm[c - 1] === 1 ? " bpg-pt" : "") + '" data-c="' + c + '">' + c + "</button>";
    const nRead = pm ? pm.filter(x => x === 2).length : 0;
    if (pm) g += '</div><div class="bn-ch-prog"><span>' + (nRead ? nRead + " of " + book[2] + " read" : "None marked read yet") + '</span><button type="button" class="fx-btn small" data-a="bpg">Mark read</button>';
    chap.innerHTML = '<div class="bn-ch-h"><button type="button" class="bn-hb bn-cback" aria-label="Back to books">' + IC.back + '</button><div><b>' + esc(bname(book)) + "</b><small>" + book[2] + (book[2] === 1 ? " chapter" : " chapters") + (book[4] ? " \u00b7 " + esc(book[4]) : "") + '</small></div></div><div class="bn-grid">' + g + "</div>";
    chap.hidden = false; drawer.classList.add("bn-in-chap");
    chap.querySelector(".bn-cback").onclick = backToBooks;
    const pgb = chap.querySelector('[data-a="bpg"]'); if (pgb) pgb.onclick = () => { try { C.closeDrawer(); } catch {} setTimeout(() => window.BibleyProgress.open({ book: b }), 120); };
    chap.querySelectorAll("[data-c]").forEach(x => x.onclick = () => { const c = +x.dataset.c; C.goTo(b, c); setTimeout(backToBooks, 300); });
    if (book[2] === 1) {  }
  }
  function backToBooks() { chap.hidden = true; drawer.classList.remove("bn-in-chap"); }
  nav.querySelectorAll(".bn-tabs button").forEach(b => b.onclick = () => {
    if (b.dataset.t === "lost") { const lb = $("lbDrawerBtn"); if (lb) lb.click(); else FX.ui.toast("Lost Books is still loading"); return; }
    tab = b.dataset.t; if (bs && bs.value) { bs.value = ""; bs.dispatchEvent(new Event("input", { bubbles: true })); } drawList();
  });
  if (bs) bs.addEventListener("input", drawList);
  window.addEventListener("bibley:fathers-prefs", () => drawList());
  if (bs) bs.addEventListener("keydown", e => { if (e.key !== "Enter" || e.isComposing) return; const t = nav.querySelector(".bn-list .bn-top"); if (t) { e.preventDefault(); t.click(); } });
  function onOpen() {
    try { FX.clearSelection(); } catch {}
    document.querySelectorAll(".verses-text span.selected").forEach(s => s.classList.remove("selected"));
    backToBooks(); closeMenu();
    if (!(tab === "cf" && cfOn())) tab = C.panes.a.bookIdx < 39 ? "ot" : "nt";
    drawList();
    const cur = drawer.querySelector(".bn-cur"); if (cur) cur.textContent = "Reading " + BOOKS[C.panes.a.bookIdx][1] + " " + C.panes.a.chapter;
    setTimeout(() => { const on = tab !== "cf" && nav.querySelector(".bn-book.on"); if (on) on.scrollIntoView({ block: "center" }); else if (tab === "cf") nav.querySelector(".bn-list").scrollTop = 0; }, 40);
  }
  let wasOpen = false;
  new MutationObserver(() => { const o = drawer.classList.contains("open"); document.documentElement.classList.toggle("bn-drawer-open", o); if (o && !wasOpen) onOpen(); wasOpen = o; }).observe(drawer, { attributes: true, attributeFilter: ["class"] });
  let sx = null;
  drawer.addEventListener("touchstart", e => { sx = e.touches[0].clientX; }, { passive: true });
  drawer.addEventListener("touchend", e => { if (sx != null && sx - e.changedTouches[0].clientX > 70) { try { C.closeDrawer(); } catch {} } sx = null; }, { passive: true });
  drawList();

  window.BibleyNav = { openSearch, openMenu, closeMenu, showChapters, backToBooks, drawList };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(() => {
  "use strict";
  const FX = window.BibleyFX, C = window.BibleyCore;
  if (!FX || !C) return;
  const { BOOKS } = C, U = FX.ui, esc = U.esc;
  const K_LIKES = "bibley_likes_v1", K_VBM = "bibley_vbm_v1", K_CACHE = "bibley_ai6_cache_v1", K_PREFETCH = "bibley_scroll_prefetch";
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); if (v == null) return d; if (Array.isArray(d)) return Array.isArray(v) ? v.filter(x => x != null) : d; if (d && typeof d === "object" && (typeof v !== "object" || Array.isArray(v))) return d; return v; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const sv = (d, w) => '<svg class="ui-ic" viewBox="0 0 24 24" width="' + (w || 22) + '" height="' + (w || 22) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const IC = {
    feed: sv('<rect x="5" y="3.5" width="14" height="11" rx="2"/><path d="M7 18h10M9 20.5h6"/>', 20),
    back: sv('<path d="M14.5 6l-6 6 6 6"/>'),
    explain: sv('<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>'),
    heart: sv('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>'),
    bm: sv('<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>'),
    share: sv('<path d="M12 15V3.8M8 7.5l4-4 4 4"/><path d="M5.5 12.5v6a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-6"/>'),
    copy: sv('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>'),
    list: sv('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>', 20),
    send: sv('<path d="M4.5 12l15-7.5-5 15-2.5-6.5z"/>', 20)
  };
  const vname = v => U.vname(v);
  const keyOf = (b, c, v, verses) => BOOKS[b][0] + "-" + c + "-" + (verses && verses.length > 1 ? verses.join(".") : v);
  const refOf = (b, c, v, to) => BOOKS[b][1] + " " + c + ":" + v + (to && to !== v ? "-" + to : "");

  const POPULAR = ("John 3:16|Jeremiah 29:11|Philippians 4:13|Romans 8:28|Proverbs 3:5|Isaiah 41:10|Psalm 23:1|Matthew 11:28|Joshua 1:9|2 Timothy 1:7|" +
    "Psalm 46:1|Romans 12:2|Isaiah 40:31|Matthew 6:33|1 Corinthians 13:4|Galatians 5:22|Psalm 119:105|Hebrews 11:1|Romans 5:8|Ephesians 2:8|" +
    "John 14:6|Psalm 27:1|Lamentations 3:22|Micah 6:8|1 Peter 5:7|James 1:5|Psalm 34:18|2 Corinthians 5:17|Matthew 5:16|John 16:33|" +
    "Romans 15:13|Philippians 4:6|Psalm 37:4|Deuteronomy 31:6|Isaiah 26:3|Colossians 3:23|Psalm 121:1|Hebrews 13:8|1 John 4:19|Zephaniah 3:17|" +
    "Matthew 5:9|John 1:5|Psalm 139:14|Romans 10:9|2 Corinthians 12:9|Psalm 51:10|Proverbs 16:3|Ecclesiastes 3:1|Isaiah 9:6|John 15:13|" +
    "1 Thessalonians 5:16|Psalm 91:1|Matthew 7:7|Hebrews 4:12|Psalm 16:8|Nahum 1:7|Psalm 100:4|1 John 1:9|James 4:8|Romans 8:38|" +
    "Joshua 24:15|Exodus 14:14|Psalm 145:18|John 8:12|Matthew 28:20|Ephesians 4:32|Colossians 3:2|Psalm 19:14|Isaiah 43:2|Psalm 118:24|" +
    "John 10:10|Romans 12:12|1 Corinthians 10:13|Galatians 6:9|Psalm 55:22|Proverbs 18:10|Mark 10:27|Luke 1:37|John 11:25|Revelation 21:4|" +
    "Psalm 62:1|Isaiah 53:5|2 Chronicles 7:14|Psalm 103:12|Matthew 22:37|1 Peter 2:9|Hebrews 12:1|Psalm 30:5|Genesis 1:1|Romans 6:23|" +
    "James 1:17|Philippians 1:6|Psalm 32:8|Isaiah 55:8|John 13:34|1 John 4:18|Ephesians 6:10|Psalm 4:8|Matthew 6:34|Psalm 73:26").split("|");
  const RANDOM_BOOKS = [0, 1, 4, 5, 7, 8, 18, 19, 20, 22, 23, 24, 32, 34, 35].concat(Array.from({ length: 27 }, (_, i) => 39 + i)).filter(i => BOOKS[i]);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let popQueue = [], wisdomOrder = [], made = 0;
  function wisdomData() { const W = window.BibleyWisdom; return W && Array.isArray(W.data) ? W.data : []; }
  function nextSpec() {
    const n = made++;
    const W = window.BibleyWisdom, data = wisdomData();
    if (n === 0 && W && W.today) return Object.assign({ kind: "wisdom", today: true }, W.today());
    if (data.length && n % 8 === 0) { if (!wisdomOrder.length) wisdomOrder = shuffle(data.slice()); return Object.assign({ kind: "wisdom" }, wisdomOrder.pop()); }
    if (n % 3 === 2) return { kind: "random" };
    if (!popQueue.length) popQueue = shuffle(POPULAR.slice());
    return { kind: "popular", ref: popQueue.pop() };
  }
  const version = () => (C.panes && C.panes.a && C.panes.a.version) || "kjv";
  async function resolve(spec) {
    const ver = version();
    if (spec.kind === "wisdom") {
      const r = C.parseRef(spec.ref); if (!r) throw new Error("bad-ref");
      const verses = []; for (let i = r.from; i <= r.to; i++) verses.push(i);
      return { kind: "wisdom", today: !!spec.today, bookIdx: r.bookIdx, chapter: r.chapter, verseNum: r.from, verses, ref: spec.ref, text: spec.text, note: spec.note, version: "web" };
    }
    let b, c, v;
    if (spec.kind === "popular") { const r = C.parseRef(spec.ref); if (!r) throw new Error("bad-ref"); b = r.bookIdx; c = r.chapter; v = r.from; }
    for (let tries = 0; tries < 4; tries++) {
      if (spec.kind === "random") { b = RANDOM_BOOKS[Math.floor(Math.random() * RANDOM_BOOKS.length)]; c = 1 + Math.floor(Math.random() * BOOKS[b][2]); }
      const ch = await C.getChapter(ver, b, c);
      if (!ch || !ch.length) throw new Error("no-chapter");
      if (spec.kind === "random") {
        const good = ch.filter(x => x.text && x.text.length > 70 && x.text.length < 300);
        if (!good.length) continue;
        v = good[Math.floor(Math.random() * good.length)].verse;
      }
      const hit = ch.find(x => x.verse === v);
      if (hit && hit.text) return { kind: spec.kind, bookIdx: b, chapter: c, verseNum: v, verses: [v], ref: refOf(b, c, v), text: String(hit.text).replace(/\s+/g, " ").trim(), version: ver };
      if (spec.kind !== "random") break;
    }
    throw new Error("verse-not-found");
  }
  const itemKey = it => keyOf(it.bookIdx, it.chapter, it.verseNum, it.verses);

  const likes = () => load(K_LIKES, {});
  const isLiked = it => !!likes()[itemKey(it)];
  const isMarked = it => !!load(K_VBM, {})[itemKey(it)];
  function record(it) {
    const o = { ref: it.ref, bookIdx: it.bookIdx, chapter: it.chapter, verseNum: it.verseNum, text: it.text, version: it.version, added: Date.now() };
    if (it.verses && it.verses.length > 1) { o.verses = it.verses.slice(); o.verseEnd = it.verses[it.verses.length - 1]; o.range = true; }
    return o;
  }
  function toggleLike(it, force) {
    const all = likes(), k = itemKey(it);
    if (all[k] && force !== true) { delete all[k]; save(K_LIKES, all); return false; }
    if (!all[k]) { all[k] = record(it); save(K_LIKES, all); }
    return true;
  }
  function toggleMark(it) {
    const all = load(K_VBM, {}), k = itemKey(it); let on;
    if (all[k]) { delete all[k]; on = false; } else { all[k] = record(it); on = true; }
    save(K_VBM, all);
    try { FX.redecorate(); C.refreshLists(); } catch {}
    return on;
  }
  const quote = it => '"' + it.text + '" - ' + it.ref + " (" + vname(it.version) + ")";

  let root = null, feed = null, io = null, busy = false, current = null, pushed = false;
  function build() {
    root = document.createElement("section");
    root.className = "bsc"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Scroll verses");
    root.innerHTML = '<header class="bsc-top"><button type="button" class="bsc-hb bsc-back" aria-label="Back">' + IC.back + '</button><div class="bsc-title">Scroll</div>' +
      '<span class="bsc-ver"></span><button type="button" class="bsc-hb bsc-liked" aria-label="Liked verses">' + IC.list + "</button></header><div class=\"bsc-feed\"></div>";
    document.body.appendChild(root);
    feed = root.querySelector(".bsc-feed");
    root.querySelector(".bsc-back").onclick = () => close();
    root.querySelector(".bsc-liked").onclick = () => likedSheet();
    io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const card = e.target;
      if (card.dataset.state === "empty") fill(card);
      if (e.intersectionRatio > 0.6) { current = card; preloadAround(card); maybePrefetch(card); }
    }), { root: feed, threshold: [0.01, 0.65] });
    let lastTap = 0;
    feed.addEventListener("click", e => {
      const btn = e.target.closest("[data-a]"), card = e.target.closest(".bsc-card");
      if (!card || !card._item) return;
      if (btn) { act(btn.dataset.a, card, btn); return; }
      const t = Date.now();
      if (t - lastTap < 320) { if (!isLiked(card._item)) { toggleLike(card._item, true); paint(card); } burst(card); lastTap = 0; } else lastTap = t;
    });
    feed.addEventListener("scroll", () => { if (feed.scrollTop + feed.clientHeight * 4 > feed.scrollHeight) more(4); trim(); }, { passive: true });
  }
  function cardShell() {
    const el = document.createElement("article");
    el.className = "bsc-card"; el.dataset.state = "empty";
    el.innerHTML = '<div class="bsc-in"><div class="bsc-sk"><i></i><i></i><i></i><i class="s"></i></div></div>';
    el._spec = nextSpec();
    io.observe(el);
    return el;
  }
  function more(n) { for (let i = 0; i < n; i++) feed.appendChild(cardShell()); }
  function trim() {
    const cards = feed.children;
    if (cards.length < 46) return;
    const h = feed.clientHeight, idx = Math.round(feed.scrollTop / h);
    if (idx < 30) return;
    const drop = 15;
    for (let i = 0; i < drop; i++) { io.unobserve(cards[0]); cards[0].remove(); }
    feed.scrollTop -= drop * h;
  }
  async function fill(card) {
    if (card.dataset.state !== "empty") return;
    card.dataset.state = "loading";
    let it = null;
    for (let a = 0; a < 3 && !it; a++) { try { it = await resolve(a ? { kind: "popular", ref: POPULAR[Math.floor(Math.random() * POPULAR.length)] } : card._spec); } catch {} }
    if (!it) { card.dataset.state = "empty"; card.querySelector(".bsc-in").innerHTML = '<p class="bsc-err">Couldn\'t load this verse. Check your connection.</p>'; return; }
    card._item = it; card.dataset.state = "ready";
    const len = it.text.length, size = len < 110 ? "xl" : len < 200 ? "l" : len < 320 ? "m" : "s";
    card.innerHTML = '<div class="bsc-in">' + (it.kind === "wisdom" ? '<div class="bsc-tag">Daily Wisdom</div>' : "") +
      '<blockquote class="bsc-text bsc-' + size + '">' + esc(it.text) + "</blockquote>" +
      '<div class="bsc-ref">' + esc(it.ref) + "<span>" + esc(vname(it.version)) + "</span></div>" +
      (it.note ? '<p class="bsc-note">' + esc(it.note) + "</p>" : "") + "</div>" +
      '<div class="bsc-rail">' +
      '<button type="button" data-a="explain" aria-label="Explain">' + IC.explain + "<i>Explain</i></button>" +
      '<button type="button" data-a="like" aria-label="Like">' + IC.heart + "<i>Like</i></button>" +
      '<button type="button" data-a="bm" aria-label="Bookmark">' + IC.bm + "<i>Save</i></button>" +
      '<button type="button" data-a="share" aria-label="Share">' + IC.share + "<i>Share</i></button>" +
      '<button type="button" data-a="copy" aria-label="Copy">' + IC.copy + "<i>Copy</i></button></div>";
    paint(card);
  }
  function paint(card) {
    const it = card._item; if (!it) return;
    const l = card.querySelector('[data-a="like"]'), b = card.querySelector('[data-a="bm"]');
    if (l) { const on = isLiked(it); l.classList.toggle("on", on); l.querySelector("i").textContent = on ? "Liked" : "Like"; }
    if (b) { const on = isMarked(it); b.classList.toggle("on", on); b.querySelector("i").textContent = on ? "Saved" : "Save"; }
  }
  function burst(card) {
    const h = document.createElement("div"); h.className = "bsc-burst"; h.innerHTML = sv('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>', 84);
    card.appendChild(h); setTimeout(() => h.remove(), 700);
  }
  async function act(a, card) {
    const it = card._item;
    if (a === "explain") { openAI(it, "explain"); return; }
    if (a === "like") { const on = toggleLike(it); paint(card); if (on) burst(card); return; }
    if (a === "bm") { const on = toggleMark(it); paint(card); U.toast(on ? "Bookmarked" : "Bookmark removed"); return; }
    if (a === "copy") { U.toast(await U.copyText(quote(it)) ? "Copied" : "Couldn't copy"); return; }
    if (a === "share") {
      if (navigator.share) { try { await navigator.share({ title: it.ref, text: quote(it) }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
      U.toast(await U.copyText(quote(it)) ? "Copied to share" : "Couldn't share");
    }
  }
  function preloadAround(card) {
    let n = card.nextElementSibling;
    for (let i = 0; i < 3 && n; i++, n = n.nextElementSibling) if (n.dataset.state === "empty") fill(n);
    if (!card.nextElementSibling || !card.nextElementSibling.nextElementSibling) more(4);
  }
  let prefetchT = 0;
  function maybePrefetch(card) {
    clearTimeout(prefetchT);
    if (!load(K_PREFETCH, false)) return;
    prefetchT = setTimeout(() => { const it = card._item; if (it && card === current && !cacheGet(it, "explain")) runMode(it, "explain", null).catch(() => {}); }, 2500);
  }
  function open() {
    if (!root) build();
    root.querySelector(".bsc-ver").textContent = vname(version());
    if (!feed.children.length) more(5);
    root.classList.add("open"); document.documentElement.classList.add("bsc-lock");
    if (!pushed) { try { history.pushState({ bsc: 1 }, ""); pushed = true; } catch {} }
  }
  function close(fromPop) {
    if (!root || !root.classList.contains("open")) return;
    root.classList.remove("open"); document.documentElement.classList.remove("bsc-lock");
    if (!fromPop && pushed) { pushed = false; try { history.back(); } catch {} } else pushed = false;
  }
  window.addEventListener("popstate", () => { if (root && root.classList.contains("open") && !(history.state && history.state.bsc)) close(true); });
  function jump(b, c, v) {
    close(); try { U.closeSheet(); } catch {}
    setTimeout(() => FX.jumpToVerse(b, c, v), 120);
  }
  function likedSheet() {
    U.openSheet("bsc-liked", "Liked verses", body => {
      const items = Object.keys(likes()).map(k => Object.assign({ key: k }, likes()[k])).sort((a, b) => (b.added || 0) - (a.added || 0));
      if (!items.length) { body.innerHTML = '<p class="bsc-empty">Verses you like show up here.</p>'; return; }
      body.innerHTML = items.map(x => '<div class="bsc-li" data-k="' + esc(x.key) + '"><button type="button" class="bsc-li-go"><b>' + esc(x.ref) + "</b><span>" + esc(x.text) + '</span></button><button type="button" class="bsc-li-x" aria-label="Remove">' + sv('<path d="M6 6l12 12M18 6L6 18"/>', 18) + "</button></div>").join("");
      body.querySelectorAll(".bsc-li").forEach(row => {
        const x = items.find(i => i.key === row.dataset.k);
        row.querySelector(".bsc-li-go").onclick = () => jump(x.bookIdx, x.chapter, x.verseNum);
        row.querySelector(".bsc-li-x").onclick = () => { const all = likes(); delete all[x.key]; save(K_LIKES, all); row.remove(); feed && [...feed.children].forEach(paint); };
      });
    });
  }

  const SYS = "You are Bibley's Bible study helper. Hold a traditional, non-denominational Christian view. Say \"the Lord\", never \"Yahweh\". " +
    "Plain text only: no markdown, no emoji, no headings other than the labels asked for. Be accurate and brief. Never invent facts, quotes or verses. " +
    "Write Hebrew or Greek words in English letters only, and only words you are sure of.";
  const MODES = {
    explain: { label: "Explain", max: 900, ask: "Explain this verse in four labelled parts, each one or two short sentences:\nMEANING: what it means\nCONTEXT: who wrote it, to whom, and what is happening around it\nKEY WORDS: one or two important English words or phrases from the verse and what they mean here\nAPPLY: one concrete way to live it out this week" },
    simple: { label: "Simple", max: 600, ask: "Explain this verse to a 9 year old in 3 or 4 short, warm sentences." },
    ask: { label: "Ask", max: 700 },
    related: { label: "Related", max: 700, ask: "List 5 other Bible verses closely related to this one. One per line, exactly in this form:\nBook chapter:verse - a few words on how it connects\nOnly real verses you are sure of. No other text." },
    prayer: { label: "Prayer", max: 600, ask: "Turn this verse into a short first-person prayer to God (50 to 80 words). End with Amen." },
    words: { label: "Words", max: 800, ask: "Give the 3 most important original-language words in this verse (Hebrew for the Old Testament, Greek for the New). One per line, exactly in this form:\nword in English letters | Hebrew or Greek | English meaning | one short sentence on why it matters here\nNo other text." }
  };
  const ORDER = ["explain", "simple", "ask", "related", "prayer", "words"];
  const ckey = (it, mode) => mode + "|" + itemKey(it) + "|" + it.version;
  function cacheGet(it, mode) { const c = load(K_CACHE, {})[ckey(it, mode)]; return c && c.t; }
  function cachePut(it, mode, t) {
    const c = load(K_CACHE, {}); c[ckey(it, mode)] = { t, at: Date.now() };
    const ks = Object.keys(c); if (ks.length > 150) ks.sort((a, b) => c[a].at - c[b].at).slice(0, ks.length - 150).forEach(k => delete c[k]);
    if (!save(K_CACHE, c)) { save(K_CACHE, {}); }
  }
  const aiSee = v => !(window.BibleyLicense && !window.BibleyLicense.aiMaySeeText(v));
  const verseLine = it => aiSee(it.version) ? it.ref + " (" + vname(it.version) + "): \"" + it.text + "\"" : it.ref + " (the reader has the ESV open; its words are not shared with AI)";
  const inflight = {};
  function runMode(it, mode, onText) {
    const k = ckey(it, mode);
    if (inflight[k]) { if (onText) inflight[k].subs.push(onText); return inflight[k].p; }
    const subs = onText ? [onText] : [];
    const p = window.BibleyAI.stream(SYS, verseLine(it) + "\n\n" + MODES[mode].ask, { mode: mode, maxTokens: MODES[mode].max, onText: t => subs.forEach(f => f(t)) })
      .then(t => { if (t && t.length > 40) cachePut(it, mode, t); return t; })
      .finally(() => { delete inflight[k]; });
    inflight[k] = { p, subs };
    return p;
  }
  const LABELS = ["MEANING", "CONTEXT", "KEY WORDS", "APPLY"];
  const NICE = { MEANING: "Meaning", CONTEXT: "Context", "KEY WORDS": "Key words", APPLY: "Apply it" };
  function fmtExplain(t) {
    const re = /(^|\n)\s*(MEANING|CONTEXT|KEY WORDS|APPLY)\s*:\s*/gi; const parts = []; let m, last = null, idx = 0;
    while ((m = re.exec(t))) { if (last) parts.push([last, t.slice(idx, m.index)]); else if (m.index > 0 && t.slice(0, m.index).trim()) parts.push(["", t.slice(0, m.index)]); last = m[2].toUpperCase(); idx = m.index + m[0].length; }
    if (last) parts.push([last, t.slice(idx)]); else return fmtPlain(t);
    return parts.map(([l, x]) => (l ? '<h4 class="bai-h">' + NICE[l] + "</h4>" : "") + fmtPlain(x)).join("");
  }
  function fmtPlain(t) { return String(t).trim().split(/\n{1,}/).filter(s => s.trim()).map(s => "<p>" + esc(s.replace(/^\s*[-\u2022]\s*/, "")) + "</p>").join(""); }
  function fmtWords(t) {
    const rows = String(t).split("\n").map(l => l.split("|").map(s => s.trim())).filter(r => r.length >= 3 && r[0]);
    if (!rows.length) return fmtPlain(t);
    return rows.map(r => '<div class="bai-word"><div><b>' + esc(r[0]) + "</b><span>" + esc(r[1] || "") + "</span></div><em>" + esc(r[2] || "") + "</em>" + (r[3] ? "<p>" + esc(r.slice(3).join(" ")) + "</p>" : "") + "</div>").join("");
  }
  const REF_RE = /^\s*(?:\d+[.)]\s*)?((?:[1-3]\s?)?[A-Za-z][A-Za-z ]*?\s\d+:\d+(?:\s*[-\u2013]\s*\d+)?)\s*[-:\u2013\u2014]+\s*(.+)$/;
  function fmtRelated(t, body) {
    const rows = String(t).split("\n").map(l => l.match(REF_RE)).filter(Boolean).map(m => ({ ref: m[1].replace(/\s+/g, " ").trim(), why: m[2].trim(), r: C.parseRef(m[1].replace(/\s+/g, " ").trim()) })).filter(x => x.r);
    if (!rows.length) return fmtPlain(t);
    setTimeout(() => rows.forEach(async (x, i) => {
      const el = body && body.querySelector('[data-rel="' + i + '"] .bai-rt'); if (!el || el.dataset.done) return; el.dataset.done = "1";
      try { const ch = await C.getChapter(version(), x.r.bookIdx, x.r.chapter); const v = ch && ch.find(y => y.verse === x.r.from); if (v) el.textContent = v.text; else el.closest(".bai-rel").remove(); } catch {}
    }), 0);
    return rows.map((x, i) => '<button type="button" class="bai-rel" data-rel="' + i + '" data-b="' + x.r.bookIdx + '" data-c="' + x.r.chapter + '" data-v="' + x.r.from + '"><b>' + esc(refOf(x.r.bookIdx, x.r.chapter, x.r.from, x.r.to)) + "</b><span>" + esc(x.why) + '</span><span class="bai-rt"></span></button>').join("");
  }
  function render(mode, t, out) {
    if (mode === "explain") return fmtExplain(t);
    if (mode === "words") return fmtWords(t);
    if (mode === "related") return fmtRelated(t, out);
    return fmtPlain(t);
  }
  const SKEL = '<div class="bai-sk"><i></i><i></i><i></i><i class="s"></i></div>';
  let chat = null;
  function openAI(it, mode) {
    mode = mode || "explain";
    let ctl = { stale: false };
    U.openSheet("bai", it.ref, body => {
      body.innerHTML = '<p class="bai-verse">' + esc(it.text) + " <span>" + esc(vname(it.version)) + "</span></p>" +
        '<div class="bai-tabs" role="tablist">' + ORDER.map(m => '<button type="button" role="tab" data-m="' + m + '">' + MODES[m].label + "</button>").join("") + "</div>" +
        '<div class="bai-out" aria-live="polite"></div>';
      const out = body.querySelector(".bai-out");
      out.addEventListener("click", e => { const r = e.target.closest(".bai-rel"); if (r) jump(+r.dataset.b, +r.dataset.c, +r.dataset.v); });
      const show = m => {
        ctl.stale = true; ctl = { stale: false }; const my = ctl; delete out.dataset.done;
        body.querySelectorAll(".bai-tabs button").forEach(b => b.classList.toggle("on", b.dataset.m === m));
        if (m === "ask") { askView(it, out); return; }
        const hit = cacheGet(it, m);
        if (hit) { out.innerHTML = render(m, hit, out); out.dataset.src = "cache"; return; }
        out.dataset.src = "live"; out.innerHTML = SKEL;
        runMode(it, m, t => { if (!my.stale) out.innerHTML = render(m, t, null) + '<span class="bai-cur"></span>'; })
          .then(t => { if (!my.stale) { out.innerHTML = render(m, t, out); out.dataset.done = "1"; } })
          .catch(e => { if (my.stale) return; out.innerHTML = '<p class="bai-err">' + esc(errMsg(e)) + '</p><button type="button" class="bai-retry">Try again</button>'; out.querySelector(".bai-retry").onclick = () => show(m); });
      };
      body.querySelectorAll(".bai-tabs button").forEach(b => b.onclick = () => show(b.dataset.m));
      show(mode);
    });
    U.onClose(() => { ctl.stale = true; });
  }
  function errMsg(e) { try { return C.ai.errorMessage(e); } catch { return "Couldn't reach the study helper. Try again in a moment."; } }
  function askView(it, out) {
    if (!chat || chat.key !== itemKey(it)) chat = { key: itemKey(it), msgs: [] };
    out.innerHTML = '<div class="bai-chat"></div><form class="bai-ask"><input type="text" maxlength="300" placeholder="Ask about this verse" aria-label="Your question"/><button type="submit" aria-label="Send">' + IC.send + "</button></form>";
    const list = out.querySelector(".bai-chat"), form = out.querySelector("form"), input = form.querySelector("input");
    const draw = () => { list.innerHTML = chat.msgs.map(m => '<div class="bai-msg ' + m.role + '">' + (m.safety && window.BibleySafety ? window.BibleySafety.html(m.safety) : m.role === "user" ? esc(m.content) : fmtPlain(m.content || "")) + "</div>").join(""); };
    draw();
    form.onsubmit = async e => {
      e.preventDefault(); const q = input.value.trim(); if (!q) return; input.value = "";
      const SF = window.BibleySafety, sc = SF ? SF.check(q) : null;
      if (sc && sc.level === "crisis") { chat.msgs.push({ role: "user", content: q, crisis: true }, { role: "assistant", content: "", safety: sc.kind }); draw(); return; }
      chat.msgs.push({ role: "user", content: q }); const a = { role: "assistant", content: "" }; chat.msgs.push(a); draw();
      list.lastElementChild.innerHTML = SKEL;
      const hist = chat.msgs.slice(0, -1).filter(m => !m.crisis && !m.safety).slice(-6).map(m => ({ role: m.role, content: m.content }));
      const sys = SYS + " The user is reading " + verseLine(it) + " Answer their question in under 120 words, using the verse and the conversation so far as context." +
        " If they ask what a word means, start with the plain meaning of the word, then how it is used in this verse. Follow-up and general questions are welcome: answer them directly.";
      try {
        const t = await window.BibleyAI.stream(sys, hist, { mode: "ask", maxTokens: 700, context: { ref: it.ref, text: aiSee(it.version) ? it.text : "", version: vname(it.version) }, onText: t => { a.content = t; if (list.isConnected) { list.lastElementChild.innerHTML = fmtPlain(t); } } });
        a.content = t; if (list.isConnected) draw();
      } catch (er) { a.content = errMsg(er); if (list.isConnected) draw(); }
    };
  }

  function addHeaderButton() {
    const hr = document.querySelector("header .header-right"); if (!hr || document.getElementById("bscBtn")) return;
    const b = document.createElement("button"); b.type = "button"; b.id = "bscBtn"; b.className = "bn-hb"; b.setAttribute("aria-label", "Scroll verses"); b.title = "Scroll verses"; b.innerHTML = IC.feed;
    b.onclick = open;
    const s = document.getElementById("bnSearchBtn"); if (s) hr.insertBefore(b, s); else hr.appendChild(b);
  }
    function fromSel(t) { return { bookIdx: t.bookIdx, chapter: t.chapter, verseNum: t.verseNum, verses: t.verses && t.verses.length ? t.verses : [t.verseNum], ref: t.ref, text: t.text, version: t.version }; }
  if (location.hash === "#scroll") { setTimeout(open, 300); history.replaceState(null, "", location.pathname + location.search); }
  window.BibleyScroll = { open, close, likedSheet, toggleLike, isLiked };
  window.BibleyVerseAI = { open: (t, mode) => openAI(fromSel(t), mode), modes: ORDER.slice(), cacheGet: (t, m) => cacheGet(fromSel(t), m) };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(() => {
  "use strict";
  const S = window.SpeechRecognition || window.webkitSpeechRecognition;
  const errorText = {
    "not-allowed": "Microphone access was blocked. Allow it in your site settings, then try again.",
    "service-not-allowed": "This browser's speech service is unavailable. Try the mic on your keyboard.",
    "audio-capture": "Couldn't get audio from the microphone. Check your input device, then try again.",
    "no-speech": "No speech was detected. Try again a little closer to the microphone.",
    "network": "The browser's speech service couldn't connect. Try again or use the mic on your keyboard.",
    "language-not-supported": "This browser doesn't support your device's speech language. Try the mic on your keyboard."
  };
  function trackInputSupported() {
    // Older engines ignore an audio-track argument and open a second mic stream.
    if (!navigator.mediaDevices?.getUserMedia || /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.userAgentData?.mobile || navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) return false;
    const c = /Chrom(?:e|ium)\/(\d+)/.exec(navigator.userAgent), f = /Firefox\/(\d+)/.exec(navigator.userAgent);
    return !!(c && +c[1] >= 135 || f && +f[1] >= 160);
  }
  function combine(a, b) {
    return a + (a && b && !/\s$/.test(a) && !/^[,.;:!?)]/.test(b) ? " " : "") + b;
  }
  function mount(panel, draft, options) {
    const $ = s => panel.querySelector(s), mic = $("[data-mic]"), add = $("[data-add]"), discard = $("[data-discard]"),
      edit = $("textarea"), status = $("[role=status]"), live = $("[data-partial]"),
      level = $("meter"), privacy = $("[data-privacy]");
    const supported = !!S && window.isSecureContext, language = navigator.language || "en-US";
    let disposed = false, active = null, local = false, useHints = true;
    edit.value = draft.text || "";
    const say = t => { status.textContent = t; };
    function controls() {
      mic.disabled = !supported || !!active?.stopping;
      mic.textContent = active ? "Stop mic" : "Start mic";
      add.disabled = !!active || !edit.value.trim();
      edit.readOnly = !!active;
    }
    function release(s) {
      clearTimeout(s.timer); cancelAnimationFrame(s.frame);
      s.stream?.getTracks().forEach(t => t.stop());
      s.audio?.close().catch(() => {});
      try { s.vc?.stop(); } catch {}
      if (s.rec) s.rec.onstart = s.rec.onspeechstart = s.rec.onresult = s.rec.onerror = s.rec.onend = null;
      level.hidden = true; level.value = 0; live.textContent = "";
    }
    function finish(s, message, abort) {
      if (active !== s) return;
      active = null;
      release(s);
      if (abort) try { s.rec?.abort(); } catch {}
      say(message); controls();
    }
    function stop() {
      const s = active;
      if (!s || s.stopping) return;
      if (!s.rec) { finish(s, "Microphone canceled.", true); return; }
      s.stopping = true; say("Finishing the current phrase…"); controls();
      clearTimeout(s.timer);
      s.timer = setTimeout(() => finish(s, "Listening stopped. Check the transcript before adding it.", true), 2500);
      try { s.rec.stop(); } catch { finish(s, "Listening stopped.", true); }
    }
    function showLevel(s, stream) {
      if (!window.AudioContext) return;
      try {
        const a = s.audio = new AudioContext(), src = a.createMediaStreamSource(stream), meter = a.createAnalyser();
        src.connect(meter); meter.fftSize = 512;
        const samples = new Float32Array(meter.fftSize);
        level.hidden = false; a.resume().catch(() => {});
        function frame() {
          if (active !== s) return;
          meter.getFloatTimeDomainData(samples);
          let squares = 0; for (const x of samples) squares += x * x;
          const rms = Math.sqrt(squares / samples.length);
          level.value = Math.min(1, rms * 6);
          s.peak = Math.max(s.peak || 0, rms);
          s.frame = requestAnimationFrame(frame);
        }
        frame();
      } catch { level.hidden = true; }
    }
    async function start() {
      if (!supported || active || disposed) return;
      const s = active = { seen: new Set(), local };
      say("Waiting for the microphone…"); controls();
      s.timer = setTimeout(() => finish(s, "Couldn't start the microphone. Check site permission and try again.", true), 20000);
      let track;
      if (trackInputSupported()) {
        try {
          // Use the browser's real microphone processing, not post-hoc text correction.
          s.stream = await navigator.mediaDevices.getUserMedia({ audio: {
            channelCount: { ideal: 1 }, noiseSuppression: { ideal: true },
            autoGainControl: { ideal: true }, echoCancellation: { ideal: true }
          } });
          if (disposed || active !== s) { s.stream.getTracks().forEach(t => t.stop()); return; }
          track = s.stream.getAudioTracks()[0];
          if (!track || track.readyState !== "live") { finish(s, errorText["audio-capture"], true); return; }
          if (window.BibleyVoiceClean && window.BibleyVoiceClean.enabled()) {
            try { const vc = await window.BibleyVoiceClean.wrap(s.stream); if (active !== s) { vc.stop(); return; } if (vc.cleaned) { s.vc = vc; track = vc.stream.getAudioTracks()[0] || track; } } catch {}
          }
          showLevel(s, s.vc ? s.vc.stream : s.stream);
        } catch (e) {
          if (active !== s) return;
          finish(s, e?.name === "NotAllowedError" ? errorText["not-allowed"] : errorText["audio-capture"], true); return;
        }
      }
      try {
        const r = s.rec = new S();
        r.lang = language; r.continuous = true; r.interimResults = true;
        if (s.local && "processLocally" in r) r.processLocally = true;
        if (s.local && useHints && language.startsWith("en") && window.SpeechRecognitionPhrase && "phrases" in r) {
          try { r.phrases = options.phrases.map(t => new window.SpeechRecognitionPhrase(t, 2.0)); s.hints = r.phrases.length > 0; } catch {}
        }
        r.onstart = () => {
          if (active !== s || s.stopping) return;
          say("Listening… speak normally.");
          clearTimeout(s.timer); s.timer = setTimeout(stop, 120000);
        };
        r.onspeechstart = () => { if (active === s && !s.stopping) { s.heard = true; say("Voice detected. Keep speaking or tap Stop mic."); } };
        r.onresult = e => {
          if (active !== s) return;
          const interim = [];
          for (let i = Math.max(0, e.resultIndex || 0); i < e.results.length; i++) {
            const result = e.results[i], words = String(result[0]?.transcript || "").trim();
            if (!words) continue;
            if (result.isFinal && !s.seen.has(i)) { s.seen.add(i); s.transcribed = true; draft.text = edit.value = combine(edit.value, words); }
            else if (!result.isFinal) interim.push(words);
          }
          live.textContent = interim.join(" ");
        };
        r.onerror = e => {
          if (e.error === "phrases-not-supported" && s.hints) {
            useHints = false; finish(s, "This speech engine doesn't accept word hints. Tap Start mic again.", true); return;
          }
          finish(s, errorText[e.error] || "Listening stopped. Check the transcript or try again.", true);
        };
        r.onend = () => {
          const message = s.transcribed ? "Check the transcript, then add it to your note." : s.heard || s.peak > 0.03 ? "The mic picked up sound, but no words came through. Try a shorter phrase or use your keyboard's mic." : "No words were captured. Try again closer to the microphone.";
          finish(s, message, false);
        };
        if (track) r.start(track); else r.start();
      } catch { finish(s, "Couldn't start dictation. Try the microphone on your device keyboard.", true); }
    }
    mic.onclick = () => { if (active) stop(); else start(); };
    edit.oninput = () => { draft.text = edit.value; controls(); };
    add.onclick = () => { if (!active && edit.value.trim()) options.insert(edit.value.trim()); };
    discard.onclick = () => options.discard();
    const pause = () => { if (active) finish(active, "Microphone stopped when you left the page. Any completed words are still here.", true); };
    const visibility = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pause);
    if (!supported) { say("Browser dictation isn't available here. Use your device keyboard’s mic, type, or paste below."); privacy.hidden = true; }
    else {
      say("Tap Start mic when you're ready.");
      // Only use a local recognizer if the browser already has its language data.
      // Never prompt for a pack or download a model from this feature.
      if (S.available) Promise.resolve().then(() => S.available({ langs: [language], processLocally: true })).then(availability => {
        if (disposed || availability !== "available") return;
        local = true;
        if (!active) privacy.textContent = "Speech recognition is on this device.";
      }).catch(() => {});
    }
    controls();
    return () => {
      disposed = true;
      if (active) finish(active, "", true);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pause);
    };
  }
  window.BibleyNotebookDictation = { mount };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(() => {
  "use strict";
  const FX = window.BibleyFX, C = window.BibleyCore;
  if (!FX || !C || !FX.ui) { console.warn("Study Notebook: features missing"); return; }
  const { openSheet, closeSheet, toast, copyText, h, esc, vname } = FX.ui;
  const BOOKS = C.BOOKS;
  const KN = "bibley_nb_v1_notebooks", KT = "bibley_nb_v1_notes", KM = "bibley_nb_v1_meta";
  const KB = "bibley_nb_v1_books";
  const OLD = { NOTES: "bibley_notes_v1", NB: "bibley_notebook_v1", HL: "bible_highlights_v2", BM: "bible_bookmarks_v2", VBM: "bibley_vbm_v1" };
  const rd = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } };
  let linkVer = 0;
  const wr = (k, v) => { if (!/^bibley_nb_v1_/.test(k)) return false;
    // 2026-12-25 notes deleted forever stay as { id, purged, updated } tombstones so the cloud merge never brings them back
    if (k === KT && Array.isArray(v)) { const ids = new Set(v.map(x => x && x.id)), was = rd(KT, []); const keep = (Array.isArray(was) ? was : []).filter(x => x && x.purged && !ids.has(x.id) && Date.now() - (x.updated || 0) < 400 * 864e5); if (keep.length) v = v.concat(keep); linkVer++; }
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast(e?.name === "QuotaExceededError" ? "Couldn't save: storage is full" : "Couldn't save: storage is unavailable"); return false; } };
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const COLORS = [["gold", "#c9a867"], ["sage", "#8fa58a"], ["sky", "#7fa3b8"], ["slate", "#8590a8"], ["clay", "#b98a6e"], ["rose", "#b88a96"], ["lavender", "#9c90b8"]];
  const colorOf = c => (COLORS.find(x => x[0] === c) || COLORS[0])[1];
  const COVERS = [["gold", "Gold", "linear-gradient(155deg,#c9a867 0%,#6b4f12 100%)"], ["sage", "Sage", "linear-gradient(155deg,#8fa58a 0%,#13291d 100%)"], ["sky", "Sky", "linear-gradient(155deg,#7fa3b8 0%,#0c2a40 100%)"],
    ["lavender", "Lavender", "linear-gradient(155deg,#9c90b8 0%,#1b1233 100%)"], ["rose", "Rose", "linear-gradient(155deg,#b88a96 0%,#2c0c12 100%)"], ["clay", "Clay", "linear-gradient(155deg,#b98a6e 0%,#7b501b 100%)"],
    ["slate", "Slate", "linear-gradient(155deg,#8590a8 0%,#141b2e 100%)"], ["sunset", "Sunset", "linear-gradient(135deg,#321355 0%,#9d4719 100%)"], ["aurora", "Aurora", "linear-gradient(135deg,#0b5560 0%,#4b2a85 100%)"],
    ["black", "True black", "linear-gradient(155deg,#141b2e 0%,#000000 100%)"]];
  const coverOf = k => COVERS.find(x => x[0] === k) || COVERS[0];
  const HLC = { yellow: "#e9cf7a", green: "#9fcfae", blue: "#9dbde6", pink: "#e3a9c3", purple: "#b9addf" };

  const sv = (p, s) => `<svg class="ui-ic" viewBox="0 0 24 24" width="${s || 18}" height="${s || 18}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const I = {
    plus: sv('<path d="M12 5v14M5 12h14"/>'),
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
    back: sv('<path d="M15 5l-7 7 7 7"/>'),
    chev: sv('<path d="M9 5l7 7-7 7"/>', 16),
    pin: sv('<path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"/>'),
    tag: sv('<path d="M3 12V4h8l9 9-8 8-9-9z"/><circle cx="7.5" cy="8" r="1.3"/>', 14),
    share: sv('<path d="M12 4v11M8 8l4-4 4 4M5 13v6h14v-6"/>'),
    copy: sv('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
    trash: sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    edit: sv('<path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/>'),
    under: sv('<path d="M7 4v7a5 5 0 0 0 10 0V4M5 20h14"/>'),
    strike: sv('<path d="M16 6.8C15.2 5.3 13.8 4.5 12 4.5c-2.5 0-4.3 1.3-4.3 3.3 0 1.3.8 2.3 2.4 2.9M4 12h16M8 17c.8 1.6 2.3 2.5 4.3 2.5 2.6 0 4.4-1.4 4.4-3.5 0-.8-.3-1.5-.8-2"/>'),
    color: sv('<path d="M6.5 15.5L12 3l5.5 12.5M8.6 10.8h6.8"/><path d="M4 20h16" stroke-width="3"/>'),
    clear: sv('<path d="M6 5h11M11.5 5L8.5 17M4 4l16 16"/>'),
    indent: sv('<path d="M4 5h16M11 10h9M11 14h9M4 19h16M4 9.5l3.5 2.5L4 14.5"/>'),
    outdent: sv('<path d="M4 5h16M11 10h9M11 14h9M4 19h16M7.5 9.5L4 12l3.5 2.5"/>'),
    stamp: sv('<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>'),
    omega: sv('<path d="M5 19h4.5v-2.3A6.6 6.6 0 0 1 12 4.5a6.6 6.6 0 0 1 2.5 12.2V19H19"/>'),
    table: sv('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M3.5 10h17M3.5 14.5h17M9.5 5v14M15 5v14"/>'),
    rowAdd: sv('<rect x="3.5" y="3.5" width="17" height="9" rx="1.5"/><path d="M3.5 8h17M12 15.5v5M9.5 18h5"/>'),
    rowDel: sv('<rect x="3.5" y="3.5" width="17" height="9" rx="1.5"/><path d="M3.5 8h17M9.5 18h5"/>'),
    colAdd: sv('<rect x="3.5" y="3.5" width="9" height="17" rx="1.5"/><path d="M8 3.5v17M15.5 12h5M18 9.5v5"/>'),
    colDel: sv('<rect x="3.5" y="3.5" width="9" height="17" rx="1.5"/><path d="M8 3.5v17M15.5 12h5"/>'),
    h1: sv('<path d="M4 6v12M12 6v12M4 12h8M16.5 9l2.5-1.8V18"/>'),
    h2: sv('<path d="M4 6v12M12 6v12M4 12h8M16 10a2.2 2.2 0 0 1 4.3.4c0 1.7-4.3 4.2-4.3 7.6h4.5"/>'),
    h3: sv('<path d="M4 6v12M12 6v12M4 12h8M16 8.5h4l-2.2 3.2a2.7 2.7 0 1 1-2 4.7"/>'),
    tsize: sv('<path d="M2.5 19L8 5l5.5 14M4.6 14h6.8"/><path d="M14.5 19l3.25-8 3.25 8M15.7 16.2h4.1"/>'),
    font: sv('<path d="M5 19c3-1 4-4 5-8l1.6-5.2c.4-1.2 1.3-1.8 2.4-1.8 1.4 0 2.3 1 2.1 2.3M7.5 11.5h8"/><path d="M15 19c-1.6 0-2.4-1-2-2.4.5-1.6 2.3-2.6 4.6-2.6h.4l-1 4.9M20.5 19h-3.7"/>'),
    book: sv('<path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V4zM5 18a2 2 0 0 1 2-2h11"/>'),
    marker: sv('<path d="M15 4l5 5-9 9H6v-5l9-9zM4 21h8"/>'),
    bm: sv('<path d="M7 4h10v16l-5-4-5 4V4z"/>'),
    more: sv('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'),
    bold: sv('<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>'),
    ital: sv('<path d="M10 5h8M6 19h8M14 5l-4 14"/>'),
    head: sv('<path d="M6 5v14M16 5v14M6 12h10"/>'),
    list: sv('<path d="M9 7h11M9 12h11M9 17h11"/><circle cx="4.5" cy="7" r=".9"/><circle cx="4.5" cy="12" r=".9"/><circle cx="4.5" cy="17" r=".9"/>'),
    check: sv('<rect x="3.5" y="4.5" width="6" height="6" rx="1.2"/><path d="M5 7.6l1.3 1.3 2-2.4M13 7.5h8M13 16.5h8"/><rect x="3.5" y="13.5" width="6" height="6" rx="1.2"/>'),
    lock: sv('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 14),
    link: sv('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
    t_blank: sv('<path d="M7 3h7l5 5v13H7zM14 3v5h5"/>', 22),
    t_soap: sv('<path d="M4 6h16M4 10.5h16M4 15h10M4 19.5h7"/>', 22),
    t_sermon: sv('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>', 22),
    t_char: sv('<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6"/>', 22),
    t_word: sv('<path d="M4 18l4.5-12L13 18M5.6 14h5.8M15.5 11.5c.6-1 1.6-1.5 2.7-1.5 1.6 0 2.3 1 2.3 2.4V18M20.5 14.5c-3 0-5 .6-5 2.1 0 .9.7 1.5 1.8 1.5 1.8 0 3.2-1.4 3.2-3.6"/>', 22),
    t_prayer: sv('<path d="M12 21s-7-4.4-7-10.2A4 4 0 0 1 12 8a4 4 0 0 1 7 2.8C19 16.6 12 21 12 21z"/>', 22)
  };
  I.people = sv('<circle cx="9" cy="8.5" r="3.4"/><path d="M3 19.5c.5-3.3 2.9-5.2 6-5.2s5.5 1.9 6 5.2"/><path d="M15.5 5.3a3.3 3.3 0 0 1 0 6.4M17.5 14.6c1.9.6 3.2 2.3 3.5 4.9"/>');
  const SB = sv('<path d="M7 4h10v16l-5-4-5 4V4z"/><path d="M10 9h4"/>');

  Object.assign(I, {
    x: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
    menu: sv('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    undo: sv('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
    redo: sv('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
    quote: sv('<path d="M7 7h4v4c0 3-1.5 5-4 6M14 7h4v4c0 3-1.5 5-4 6"/>'),
    callout: sv('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M8 10h8M8 14h5"/>'),
    ol: sv('<path d="M10 7h10M10 12h10M10 17h10M4 6l1.5-1V9M3.6 14.2c.3-.6 2.4-.8 2.4.4 0 .9-2.4 1.6-2.4 2.9H6"/>'),
    hr: sv('<path d="M4 12h16M8 7h8M8 17h8" opacity=".9"/>'),
    code: sv('<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5"/>'),
    mic: sv('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
    focus: sv('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    dl: sv('<path d="M12 4v11M8 11l4 4 4-4M5 19h14"/>'),
    print: sv('<path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z"/>'),
    paper: sv('<path d="M6 3h9l4 4v14H6zM9 11h7M9 15h7"/>'),
    t_verse: sv('<path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V4zM9 9h6M9 13h4"/>', 22),
    t_chap: sv('<path d="M4 5h7v15H4zM13 5h7v15h-7zM6 9h3M15 9h3M15 13h3"/>', 22),
    tick: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    spark: sv('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z"/>'),
    t_devo: sv('<path d="M12 3v4M5.6 6.6l2.8 2.8M3 13h4M17 13h4M15.6 9.4l2.8-2.8M7 18h10M9 21h6M8 13a4 4 0 0 1 8 0"/>', 22)
  });

  const norm = s => String(s).toLowerCase().replace(/^(iii|ii|i)\s+/, m => ({ "iii ": "3", "ii ": "2", "i ": "1" }[m.replace(/\s+/, " ")] || m)).replace(/^(1st|2nd|3rd)/, m => m[0]).replace(/[.\s]/g, "");
  const ALIAS = {};
  BOOKS.forEach((b, i) => { ALIAS[norm(b[0])] = i; ALIAS[norm(b[1])] = i; });
  const idxOf = name => BOOKS.findIndex(b => b[0] === name);
  [["ps,pss,psa,psalms,psalm", "Psalms"], ["jn,jhn,joh", "John"], ["mt,mat,matt", "Matthew"], ["mk,mrk,mar", "Mark"], ["lk,luk", "Luke"], ["rm,ro", "Romans"],
   ["phil,php,phl", "Philippians"], ["phm,philem,phlm", "Philemon"], ["jas,jm", "James"], ["dt,deu", "Deuteronomy"], ["ex,exo", "Exodus"], ["gn,ge", "Genesis"],
   ["lv,le", "Leviticus"], ["nm,nb", "Numbers"], ["jdg,jdgs", "Judges"], ["rth,ru", "Ruth"], ["ezk,eze", "Ezekiel"], ["dn", "Daniel"], ["jl", "Joel"], ["ob", "Obadiah"],
   ["jnh", "Jonah"], ["zep", "Zephaniah"], ["zec", "Zechariah"], ["re,rv,revelations", "Revelation"], ["sos,song,songofsongs,canticles,sng", "Song of Solomon"], ["qoh,ecc", "Ecclesiastes"],
   ["pr,prv,prov", "Proverbs"], ["1jn,1jo,1jhn", "1 John"], ["2jn,2jo", "2 John"], ["3jn,3jo", "3 John"], ["1pe,1pt", "1 Peter"], ["2pe,2pt", "2 Peter"], ["1th,1thes", "1 Thessalonians"],
   ["2th,2thes", "2 Thessalonians"], ["1ti", "1 Timothy"], ["2ti", "2 Timothy"], ["1co", "1 Corinthians"], ["2co", "2 Corinthians"], ["1sa,1sm", "1 Samuel"], ["2sa,2sm", "2 Samuel"],
   ["1ki,1kgs", "1 Kings"], ["2ki,2kgs", "2 Kings"], ["1ch,1chr", "1 Chronicles"], ["2ch,2chr", "2 Chronicles"], ["est", "Esther"], ["jb", "Job"], ["ac", "Acts"], ["hb", "Hebrews"], ["tit", "Titus"]
  ].forEach(([ks, n]) => { const i = idxOf(n); if (i >= 0) ks.split(",").forEach(k => { ALIAS[k] = i; }); });
  const FULL = BOOKS.map(b => norm(b[0]));
  function bookFrom(name) {
    const k = norm(name); if (!k) return -1;
    if (ALIAS[k] != null) return ALIAS[k];
    if (k.replace(/^\d/, "").length < 3) return -1;
    const hits = FULL.map((f, i) => f.startsWith(k) ? i : -1).filter(i => i >= 0);
    return hits.length === 1 ? hits[0] : -1;
  }
  const RX = /((?:[1-3]|I{1,3})\s?)?([A-Z][a-zA-Z]*\.?)((?:\s+of\s+[A-Z][a-z]+)?)\s?(\d{1,3})(?:\s?:\s?(\d{1,3})(?:\s?[-\u2013]\s?(\d{1,3}))?)?(?![\d:])/g;
  function findRefs(text) {
    const out = []; const s = String(text || ""); RX.lastIndex = 0; let m;
    while ((m = RX.exec(s))) {
      const start = m.index;
      if (start > 0 && /[A-Za-z0-9]/.test(s[start - 1])) continue;
      const name = (m[1] || "") + m[2] + (m[3] || "");
      const b = bookFrom(name.replace(/\s+of\s+/i, " of "));
      const c = +m[4], v = m[5] ? +m[5] : null, ve = m[6] ? +m[6] : null;
      if (b < 0 || c < 1 || c > BOOKS[b][2] || (!v && !/[A-Z]/.test(m[2][0]))) continue;
      if (!v && m[2].replace(".", "").length < 3 && !m[1]) continue;
      out.push({ i: start, len: m[0].length, raw: m[0], b, c, v, ve: ve && ve > v ? ve : null, label: BOOKS[b][1] + " " + c + (v ? ":" + v + (ve && ve > v ? "\u2013" + ve : "") : "") });
    }
    return out;
  }
  const refKey = r => r.b + "." + r.c + "." + (r.v || 0) + "." + (r.ve || 0);
  function uniqRefs(list) { const seen = new Set(); return list.filter(r => { const k = refKey(r); if (seen.has(k)) return false; seen.add(k); return true; }); }
  function jump(r) {
    const verses = r.v && r.ve ? Array.from({ length: Math.min(r.ve - r.v + 1, 60) }, (_, i) => r.v + i) : null;
    FX.jumpToVerse(r.b, r.c, r.v || null, verses);
  }

  function inline(t) {
    const leaf = x => {
      let html = "", at = 0;
      for (const r of findRefs(x)) { html += esc(x.slice(at, r.i)) + `<button type="button" class="snb-ref" data-ref="${r.b},${r.c},${r.v || 0},${r.ve || 0}">${esc(r.raw)}</button>`; at = r.i + r.len; }
      return html + esc(x.slice(at));
    };
    return MDE()?.inl(t, leaf) ?? leaf(t);
  }
  const CALL = { NOTE: "Note", TIP: "Insight", PRAYER: "Prayer", KEY: "Key truth", WARNING: "Caution", QUESTION: "Question" };
  function render(body) {
    const lines = String(body || "").split("\n"); let out = "", list = null, bq = null, skip = 0;
    const TAG = { cl: '<ul class="snb-cl">', ul: "<ul>", ol: "<ol>" }, END = { cl: "</ul>", ul: "</ul>", ol: "</ol>" };
    let code = null; const codeOut = () => { out += `<pre class="snb-code"><code>${esc(code.join("\n"))}</code></pre>`; code = null; };
    const open = k => { if (list !== k) { close(); out += TAG[k]; list = k; } };
    const close = () => { if (list) { out += END[list]; list = null; } };
    const flush = () => {
      if (!bq) return;
      const m = bq[0].match(/^\[!(\w+)\]\s*(.*)$/), rows = bq.slice(), cites = [];
      if (m) rows[0] = m[2];
      const referenceOnly = value => {
        const v = value.trim().replace(/^[—–-]\s*/, ""), ref = findRefs(v)[0];
        return ref?.i === 0 && /^(?:\s*[·,]?\s*\(?[A-Z0-9]{2,10}\)?)?$/.test(v.slice(ref.len)) ? v : null;
      };
      if (!m) {
        while (rows.length > 1) { const ref = referenceOnly(rows.at(-1)); if (!ref) break; cites.unshift(ref); rows.pop(); }
        const last = rows.at(-1), split = /^(.*\S)\s+[—–-]\s+(.+)$/.exec(last);
        if (split && referenceOnly(split[2])) { rows[rows.length - 1] = split[1]; cites.unshift(split[2]); }
      }
      const inner = rows.map(x => x.trim() ? inline(x) : "").join("<br>").replace(/^(<br>)+|(<br>)+$/g, "");
      out += m ? `<div class="snb-callout" data-k="${esc(m[1].toLowerCase())}"><b>${esc(CALL[m[1].toUpperCase()] || m[1])}</b><div>${inner}</div></div>` : `<blockquote class="snb-bq">${inner}${cites.map(c => `<cite>${inline(c)}</cite>`).join("")}</blockquote>`;
      bq = null;
    };
    lines.forEach((ln, i) => {
      let m; if (i < skip) return;
      if (code) { if (/^\s*```\s*$/.test(ln)) codeOut(); else code.push(ln); return; }
      if (/^\s*```/.test(ln)) { flush(); close(); code = []; return; }
      if ((m = ln.match(/^\s*>\s?(.*)$/))) { close(); (bq || (bq = [])).push(m[1]); return; }
      flush();
      const table = MDE()?.tableAt(lines, i); if (table) { close(); out += MDE().tableHtml(table, inline); skip = table.end; return; }
      const ind = MDE()?.indAttrs(ln) || "";
      if ((m = ln.match(/^\s*[-*]\s\[( |x|X)\]\s?(.*)$/))) { open("cl");
        out += `<li class="${m[1] !== " " ? "done" : ""}"${ind}><button type="button" class="snb-cb" data-line="${i}" aria-label="${esc(m[2] || "Checklist item")}" aria-pressed="${m[1] !== " "}">${m[1] !== " " ? sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 14) : ""}</button><span>${inline(m[2])}</span></li>`; return; }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(ln)) { close(); out += "<hr>"; return; }
      if ((m = ln.match(/^\s*(?:[-*\u2022])\s+(.*)$/))) { open("ul"); out += `<li${ind}>${inline(m[1])}</li>`; return; }
      if ((m = ln.match(/^\s*(\d+)[.)]\s+(.*)$/))) { open("ol"); out += `<li${ind} value="${+m[1]}">${inline(m[2])}</li>`; return; }
      close();
      if ((m = ln.match(/^(#{1,3})\s+(.*)$/))) { const n = m[1].length; out += `<h${n + 1} class="snb-h${n}">${inline(m[2])}</h${n + 1}>`; return; }
      if (!ln.trim()) { out += '<div class="snb-gap"></div>'; return; }
      out += `<p>${inline(ln)}</p>`;
    });
    flush(); close(); if (code) codeOut();
    return out;
  }
  const plain = body => (MDE()?.stripInline(String(body || "")) ?? String(body || "")).replace(/^\s*```.*$/gm, "").replace(/\*\*([^*\n]+?)\*\*/g, "$1").replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\w)/g, "$1$2").replace(/(^|[^\w])_([^_\n]+?)_(?!\w)/g, "$1$2").replace(/^#{1,3}\s+/gm, "").replace(/^\s*>\s?\[!(\w+)\]\s*/gm, (x, k) => (CALL[k.toUpperCase()] || k) + ": ").replace(/^\s*>\s?/gm, "").replace(/^\s*(-{3,}|\*{3,}|_{3,})\s*$/gm, "\u2014\u2014\u2014").replace(/^\s*[-*]\s\[( )\]\s?/gm, "\u2610 ").replace(/^\s*[-*]\s\[[xX]\]\s?/gm, "\u2611 ").replace(/^\s*[-*]\s+/gm, "\u2022 ");
  const snippet = body => plain(body).replace(/\s+/g, " ").trim().slice(0, 140);

  const books = () => { const a = rd(KN, []); return Array.isArray(a) ? a.filter(x => x && x.id) : []; };
  const own = () => { const a = rd(KT, []); return Array.isArray(a) ? a.filter(x => x && x.id && !x.purged) : []; };
  const purgedIds = () => { const a = rd(KT, []); return new Set((Array.isArray(a) ? a : []).filter(x => x && x.purged).map(x => x.id)); };
  const TRASH_DAYS = 30, DAY = 864e5, trashedAt = n => n.trashedAt || n.updated || 0;
  const daysLeft = n => Math.max(0, Math.ceil((trashedAt(n) + TRASH_DAYS * DAY - Date.now()) / DAY));
  function purgeNotes(ids) {
    const set = new Set(ids), now = Date.now(), raw = rd(KT, []);
    if (!set.size || !Array.isArray(raw)) return false;
    ids.forEach(id => lockKeys.delete(id));
    return wr(KT, raw.filter(x => x && x.id).map(x => set.has(x.id) && !x.purged ? { id: x.id, purged: true, updated: now } : x));
  }
  // notes in Trash for more than 30 days are deleted for good (on open, offline too)
  function purgeOld() { const now = Date.now(), old = own().filter(n => n.trash && now - trashedAt(n) > TRASH_DAYS * DAY).map(n => n.id); if (old.length) purgeNotes(old); }
  const meta = () => { const m = rd(KM, {}); const o = m && typeof m === "object" && !Array.isArray(m) ? m : {}; o.converted = o.converted || {}; o.pins = o.pins || {}; return o; };
  function ensureDefault() { const b = books(); if (!b.length) { b.push({ id: "nb_main", name: "My Study", color: "gold", created: Date.now() }); wr(KN, b); } return b; }
  function oldPages() { const d = rd(OLD.NB, null); if (!d || typeof d !== "object") return { pages: [], notes: [] };
    return { pages: Array.isArray(d.pages) ? d.pages.filter(p => p && p.id) : [], notes: Array.isArray(d.notes) ? d.notes.filter(n => n && n.id) : [] }; }
  function imported() {
    const out = [], m = meta();
    const conv = (id, upd) => { const c = m.converted[id]; return c && (!upd || upd <= c.at); };
    const leg = rd(OLD.NOTES, {});
    if (leg && typeof leg === "object") Object.keys(leg).forEach(k => { const n = leg[k]; if (!n || !n.text) return; const id = "leg:" + k; if (conv(id, n.updated)) return;
      const r = BOOKS[n.bookIdx] ? { b: n.bookIdx, c: n.chapter, v: n.verseNum || null, ve: n.verseEnd || null } : null;
      out.push({ id, src: "leg", nb: "leg", title: n.ref || "Verse note", body: n.text, verseText: n.verseText || "", version: n.version, tags: [], pinned: !!m.pins[id], created: n.added || n.updated || 0, updated: n.updated || n.added || 0, ref0: r }); });
    (window.BibleyChapterNotes?.list() || []).forEach(n => {
      if (!n.text || !BOOKS[n.b] || !n.c) return;
      const id = "passage:" + n.id; if (conv(id, n.updated)) return;
      out.push({ id, src: "passage", nb: "passage", title: BOOKS[n.b][1] + " " + n.c, body: n.text,
        tags: [], pinned: !!m.pins[id], created: n.created || 0, updated: n.updated || n.created || 0, ref0: { b: n.b, c: n.c } });
    });
    const op = oldPages(); const pids = new Set(op.pages.map(p => p.id)); const first = op.pages[0] ? op.pages[0].id : "main";
    op.notes.forEach(n => { const id = "old:" + n.id; if (conv(id, n.updated)) return;
      const parts = []; if (n.summary) parts.push((n.kind === "chapter" ? "## AI chapter summary\n" : "## AI summary\n") + n.summary); if (n.thoughts) parts.push((n.kind === "free" ? "" : "## My thoughts\n") + n.thoughts);
      const r = BOOKS[n.bookIdx] && n.chapter ? { b: n.bookIdx, c: n.chapter, v: n.verseNum || null, ve: null } : null;
      out.push({ id, src: "old", nb: "old:" + (pids.has(n.pageId) ? n.pageId : first), title: n.title || n.ref || "Note", body: parts.join("\n\n"), verseText: n.verseText || "", version: n.version, tags: [], pinned: !!m.pins[id], created: n.created || 0, updated: n.updated || n.created || 0, ref0: r }); });
    return out;
  }
  const refCache = new Map();
  function allItems() {
    const mine = own().map(n => Object.assign({ src: "new" }, n, { tags: Array.isArray(n.tags) ? n.tags : [] }));
    const entries = mine.concat(imported()), now = new Set();
    for (const it of entries) {
      if (it.lock) { it.refs = []; continue; }
      const old = refCache.get(it.id), key = it.ref0 ? refKey(it.ref0) : "";
      if (old && old.title === it.title && old.body === it.body && old.key === key) it.refs = old.refs;
      else { it.refs = uniqRefs((it.ref0 ? [it.ref0] : []).concat(findRefs(it.title + "\n" + it.body))); refCache.set(it.id, { title: it.title, body: it.body, key, refs: it.refs }); }
      now.add(it.id);
    }
    for (const id of refCache.keys()) if (!now.has(id)) refCache.delete(id);
    return entries;
  }
  function virtBooks() {
    const v = [], items = imported();
    if (items.some(i => i.nb === "leg") || Object.keys(rd(OLD.NOTES, {}) || {}).length) v.push({ id: "leg", name: "Verse notes", color: "slate", imported: true, sub: "Notes you wrote on verses in the reader" });
    if (items.some(i => i.nb === "passage")) v.push({ id: "passage", name: "Chapter notes", color: "slate", imported: true, sub: "From the old split screen" });
    oldPages().pages.forEach(p => { if (items.some(i => i.nb === "old:" + p.id)) v.push({ id: "old:" + p.id, name: p.name || "Notes", color: "slate", imported: true, sub: "From your earlier notebook pages" }); });
    return v;
  }
  const bookName = id => { const b = books().concat(virtBooks()).find(x => x.id === id); return b ? b.name : "No notebook"; };
  function saveNote(n) { const all = own(); const i = all.findIndex(x => x.id === n.id); const clean = Object.assign({}, i >= 0 ? all[i] : null, { id: n.id, nb: n.nb, title: n.title, body: n.body, tags: n.tags || [], pinned: !!n.pinned, tpl: n.tpl || "blank", created: n.created, updated: n.updated });
    for (const k of ["archive", "trash", "trashedAt", "lock", "color", "rank"]) if (Object.hasOwn(n, k)) clean[k] = n[k];
    if (!clean.trash) delete clean.trashedAt; if (!clean.lock) delete clean.lock;
    // an encrypted (v2) locked note never stores its words: the body is sealed with the passcode key on this device first
    if (clean.lock && clean.lock.v === 2 && clean.body) { const key = lockKeys.get(clean.id); if (!key) { toast("Unlock the note again to save it"); return false; } const words = clean.body; clean.body = ""; queueSeal(clean.id, key, words); }
    if (n.from) clean.from = n.from; if (n.shared) clean.shared = n.shared; else delete clean.shared; if (i >= 0) all[i] = clean; else all.unshift(clean); return wr(KT, all); }

  const today = () => new Date().toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const vq = v => v ? (v.text ? `> "${v.text}" \u2014 ${v.ref}` : v.ref) : "";
  const TPL = [
    { id: "blank", name: "Blank", ic: I.t_blank, d: "A clean page", body: () => "" },
    { id: "soap", name: "SOAP Study", ic: I.t_soap, d: "Scripture, Observation, Application, Prayer", body: v => `## Scripture\n${vq(v)}\n\n## Observation\n\n\n## Application\n\n\n## Prayer\n` },
    { id: "sermon", name: "Sermon Notes", ic: I.t_sermon, d: "Speaker, passage, main points", body: v => `# Sermon\nSpeaker: \nDate: ${today()}\nPassage: ${v ? v.ref : ""}\n\n## Main points\n1. \n\n## Key verses\n${vq(v)}\n\n## Takeaways\n- [ ] ` },
    { id: "verse", name: "Verse Breakdown", ic: I.t_verse, d: "One verse, phrase by phrase", body: v => `## The verse\n${vq(v)}\n\n## Key words & phrases\n- \n\n## Context (before & after)\n\n\n## Cross-references\n- \n\n> [!KEY] What it means\n\n\n## Living it out\n- [ ] ` },
    { id: "prayer", name: "Prayer Notes", ic: I.t_prayer, d: "Praise, confess, thanks, requests", body: v => `# ${today()}\n${v ? vq(v) + "\n" : ""}\n## Praise\n\n\n## Confess\n\n\n## Thanks\n\n\n## Asking for\n- [ ] \n\n## Answered\n` },
    { id: "char", name: "Character Study", ic: I.t_char, d: "A person in Scripture", body: v => `# Who\n\n\n## Key passages\n${vq(v)}\n\n## Strengths\n- \n\n## Struggles\n- \n\n## What God did through them\n\n\n## Lessons for me\n` },
    { id: "chapter", name: "Chapter Summary", ic: I.t_chap, d: "Big idea, outline, key verse", body: v => `# Chapter: ${v ? v.ref.replace(/:\d+.*$/, "") : ""}\n\n## Big idea\n\n\n## Outline\n1. \n\n## Key verse\n${vq(v)}\n\n## Questions\n- \n\n---\n## One thing to remember\n` },
    { id: "devo", name: "Devotional Reflection", ic: I.t_devo, d: "Read, reflect, respond", body: v => `# Devotional \u00b7 ${today()}\n\n## Read\n${vq(v)}\n\n## Reflect\n\n\n> [!PRAYER] Respond in prayer\n\n\n## Carry it today\n- [ ] ` },
    { id: "word", name: "Word Study", ic: I.t_word, d: "One word, its meaning and uses", body: v => `## Word\n\n\n## Original language\nHebrew or Greek: \n\n## Where it appears\n${v ? v.ref : ""}\n\n## Meaning in context\n\n\n## Takeaway\n` }
  ];
  const tplOf = id => TPL.find(t => t.id === id) || TPL[0];

  function noteText(it) {
    const lines = [it.title || "Untitled", bookName(it.nb) + " \u00b7 " + fmtDate(it.updated)];
    if (it.verseText && it.ref0) lines.push("", `"${it.verseText}" (${refLabel(it.ref0)}${it.version ? ", " + vname(it.version) : ""})`);
    lines.push("", plain(it.body).trim());
    if (it.tags && it.tags.length) lines.push("", it.tags.map(t => "#" + t).join(" "));
    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  async function shareText(title, text) {
    try { if (window.AndroidApp && typeof AndroidApp.share === "function") { AndroidApp.share(title, text, ""); return; } } catch {}
    if (navigator.share) { try { await navigator.share({ title, text }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    toast(await copyText(text) ? "Copied (sharing isn't available here)" : "Couldn't share");
  }
  async function copy(text) { toast(await copyText(text) ? "Copied" : "Couldn't copy"); }
  const refLabel = r => BOOKS[r.b][1] + " " + r.c + (r.v ? ":" + r.v + (r.ve ? "\u2013" + r.ve : "") : "");
  function fmtDate(t) { if (!t) return ""; const d = new Date(t), now = new Date(); const sameY = d.getFullYear() === now.getFullYear();
    if (d.toDateString() === now.toDateString()) return "Today " + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    return d.toLocaleDateString(undefined, sameY ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" }); }

  let selecting = false, selected = new Set(), dragging = null;
  const st = { tab: "notes", nb: "all", tag: null, q: "", hl: "all", hlTab: "hl" };
  const sortMode = () => meta().sort || "recent";
  function filtered() {
    let items = allItems(); const q = st.q.trim().toLowerCase();
    if (st.nb === "trash") items = items.filter(i => i.trash); else if (st.nb === "archive") items = items.filter(i => i.archive && !i.trash);
    else items = items.filter(i => !i.trash && !i.archive);
    if (st.nb === "pinned") items = items.filter(i => i.pinned); else if (!["all", "trash", "archive"].includes(st.nb)) items = items.filter(i => i.nb === st.nb);
    if (st.tag) items = items.filter(i => i.tags.includes(st.tag));
    if (q) { const qr = findRefs(st.q.replace(/^./, c => c.toUpperCase()));
      items = items.filter(i => (i.title + "\n" + (i.lock ? "" : i.body + "\n" + (i.verseText || "")) + "\n" + i.tags.join(" ") + "\n" + i.refs.map(refLabel).join(" ")).toLowerCase().includes(q) || (qr.length && i.refs.some(r => r.b === qr[0].b && (r.c === qr[0].c)))); }
    const s = sortMode();
    const bk = i => i.refs.length ? i.refs[0].b * 1e6 + i.refs[0].c * 1e3 + (i.refs[0].v || 0) : 9e9;
    items.sort((a, b) => (s === "manual" ? (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER) || b.updated - a.updated : (b.pinned - a.pinned)) || (s === "title" ? (a.title || "").localeCompare(b.title || "") : s === "book" ? bk(a) - bk(b) || (b.updated - a.updated) : (b.updated || 0) - (a.updated || 0)));
    return items;
  }

  let root = null, cur = null, popEl = null, voiceUnmount = null, vvOff = null;
  let sideRef = null, sideRequest = 0, priorFocus = null, modalFocus = null, bibleFocus = null, bibleRange = null, popFocus = null;
  let previousView = "list", railOpen = true;
  const mq = window.matchMedia ? window.matchMedia("(min-width: 840px)") : { matches: false };
  const wide = () => mq.matches;
  const narrow = () => !wide();
  const roomy = window.matchMedia("(min-width: 1340px)");
  const withRail = window.matchMedia("(min-width: 1200px)");
  const persistentRail = () => withRail.matches;
  const docked = () => roomy.matches;
  const setMeta = p => { const m = meta(); Object.assign(m, p); wr(KM, m); };
  const PAPERS = [["clean", "Clean"], ["parchment", "Warm Parchment"], ["lined", "Lined Paper"]];
  const paper = () => PAPERS.some(p => p[0] === meta().paper) ? meta().paper : "clean";
  const MODES = [["write", "Write"], ["split", "Split"], ["preview", "Preview"]];
  const mode = () => { const m = meta().mode; return MODES.some(p => p[0] === m) ? m : wide() ? "split" : "write"; };
  const LAI = () => window.BibleyLocalAI;
  const $ = (sel, el) => (el || root).querySelector(sel);
  const refData = r => `${r.b},${r.c},${r.v || 0},${r.ve || 0}`;
  const refBtn = r => `<button type="button" class="snb-ref chip" data-ref="${refData(r)}">${esc(refLabel(r))}</button>`;
  const hlCount = () => { const hl = C.getHighlights ? C.getHighlights() : rd(OLD.HL, {}); const cb = rd(OLD.BM, []);
    return Object.keys(hl || {}).length + Object.keys(rd(OLD.VBM, {}) || {}).length + (Array.isArray(cb) ? cb.length : 0); };

  function open(opts) {
    ensureDefault(); opts = opts || {};
    if (MDE()) MDE().noteLinks = resolveLink;
    try { purgeOld(); } catch {}
    setTimeout(() => { syncShared(); }, 0);
    if (st.tab === "book" && !bookOf(st.book)) { st.tab = "notes"; st.nb = "all"; }
    if (opts.nb) { st.nb = opts.nb; st.tab = "notes"; }
    if (opts.tab) st.tab = opts.tab;
    try { closeSheet(); } catch {}
    build();
    drawSide(); drawList();
    if (cur) { drawEditor(); setView("ed"); return; }
    const first = st.tab === "notes" && st.nb !== "trash" && st.nb !== "archive" && filtered().find(n => !n.lock);
    if (wide() && first) openNote(first.id, true); else { drawEmpty(); setView(opts.side ? "side" : "list"); }
  }
  function build() {
    if (root && root.isConnected) return;
    priorFocus = document.activeElement;
    root = h(`<div class="snbx snb" role="dialog" aria-modal="true" aria-label="Bible Notes" data-view="list">
      <header class="snbx-hub"><div class="snbx-hub-main">
        <button type="button" class="snb-ib snbx-back-bible" data-hub="close" aria-label="Back to Bible reader" title="Back to Bible reader">${I.back}</button>
        <h1 class="snbx-hub-title">Notebook</h1></div>
        <div class="snbx-hub-controls"><button type="button" class="snb-ib" data-hub="notes" aria-label="Back to notes" title="Back to notes" hidden>${I.paper}</button><button type="button" class="snb-ib" data-hub="exit-focus" aria-label="Exit focus" title="Exit focus" hidden>${I.focus}</button><button type="button" class="snbx-action snbx-hub-nav" data-hub="library" aria-label="Navigation" aria-controls="snbx-library" aria-expanded="false" title="Show or collapse notebook navigation">${I.list}<span>Navigation</span></button></div></header>
      <div class="snbx-drawer-shade" hidden></div><aside id="snbx-library" class="snbx-side" aria-label="Notebook navigation"></aside><section class="snbx-list" aria-label="Note library"></section><section class="snbx-ed" aria-label="Editor"></section>
      <div class="snbx-bible-shade" hidden></div>
      <aside id="snbx-bible" class="snbx-bible" aria-label="Bible side view" hidden>
        <div class="snbx-bhead"><h2 aria-live="polite"></h2><small></small><button type="button" class="snb-ib sm" data-hub="close-bible" aria-label="Close Bible side view">${I.x}</button></div>
        <div class="snbx-bnav"><button type="button" class="snb-ib sm" data-step="-1" aria-label="Previous Bible chapter">${I.back}</button>
          <form><input type="text" aria-label="Bible passage" placeholder="Book and chapter" enterkeyhint="go" autocomplete="off"><button type="submit" class="fx-btn small">Go</button></form>
          <button type="button" class="snb-ib sm" data-step="1" aria-label="Next Bible chapter">${I.chev}</button></div>
        <div class="snbx-btext" tabindex="0" aria-label="Chapter text"></div>
        <small class="snbx-bsource"></small>
      </aside>
      <div class="snbx-modal" hidden></div></div>`);
    document.body.appendChild(root); document.documentElement.classList.add("snbx-on");
    root.dataset.paper = paper();
    $("[data-hub=close]").onclick = close;
    $("[data-hub=notes]").onclick = backToNotes;
    $("[data-hub=exit-focus]").onclick = () => toggleFocus(false);
    $("[data-hub=library]").onclick = toggleLibrary;
    $(".snbx-drawer-shade").onclick = toggleLibrary;
    $(".snbx-bible-shade").onclick = () => showBible(false);
    syncLayout();
    $("[data-hub=close-bible]").onclick = () => showBible(false);
    root.querySelectorAll("[data-step]").forEach(btn => btn.onclick = () => stepBible(+btn.dataset.step));
    $(".snbx-bnav form").onsubmit = e => {
      e.preventDefault(); const inp = $(".snbx-bnav input"), r = window.BibleyTen?.parseRef(inp.value);
      inp.setCustomValidity(r ? "" : "Enter a book and chapter, such as John 3.");
      if (!r) { inp.reportValidity(); return; } readAside(r);
    };
    $(".snbx-bnav input").oninput = e => e.target.setCustomValidity("");
    $("[data-hub=close]").focus();
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("pagehide", finishBackground); window.addEventListener("beforeunload", protectDraft); document.addEventListener("visibilitychange", onVisibility);
    root.addEventListener("click", e => {
      const b = e.target.closest(".snb-ref[data-ref]"); if (b) { e.preventDefault(); e.stopPropagation(); const [bb, c, v, ve] = b.dataset.ref.split(",").map(Number); showPop(b, { b: bb, c, v: v || null, ve: ve || null }); return; }
      if (popEl && !e.target.closest(".snbx-pop")) closePop(false);
    }, true);
    const vv = window.visualViewport;
    if (vv) { vvOff = () => { if (!root) return; root.style.height = vv.height + "px"; root.style.top = vv.offsetTop + "px"; }; vv.addEventListener("resize", vvOff); vv.addEventListener("scroll", vvOff); vvOff(); }
    if (mq.addEventListener) mq.addEventListener("change", onMq);
    roomy.addEventListener("change", onMq); withRail.addEventListener("change", onMq);
  }
  function activeChapter() {
    const p = C.panes.a;
    return root && !$(".snbx-bible").hidden && sideRef ? sideRef : { b: p.bookIdx, c: p.chapter };
  }
  function showBible(on) {
    const pane = $(".snbx-bible");
    if (on) {
      bibleFocus = root.contains(document.activeElement) ? document.activeElement : $("[data-a=bible]");
      const sel = window.getSelection();
      bibleRange = sel?.rangeCount && bibleFocus?.isContentEditable && bibleFocus.contains(sel.anchorNode) && bibleFocus.contains(sel.focusNode) ? sel.getRangeAt(0).cloneRange() : null;
    }
    pane.hidden = !on; root.classList.toggle("snbx-with-bible", on);
    root.querySelectorAll("[data-a=bible]").forEach(btn => { btn.setAttribute("aria-pressed", on); btn.classList.toggle("on", on); });
    if (!on) {
      ++sideRequest;
      if (pane.contains(document.activeElement)) ([...root.querySelectorAll("[data-a=bible]")].find(btn => btn.getClientRects().length) || $("[data-hub=close]")).focus();
    }
    else readAside(sideRef || activeChapter());
    syncLayout();
    if (on && !docked()) $("[data-hub=close-bible]").focus();
    if (!on) {
      if (!focusHere(bibleFocus)) focusHere($("[data-a=bible]"));
      else if (bibleRange && bibleFocus.contains(bibleRange.startContainer) && bibleFocus.contains(bibleRange.endContainer)) { const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(bibleRange); }
      bibleFocus = null; bibleRange = null;
    }
    if (cur) requestAnimationFrame(() => { if (root) grow(); });
  }
  function stepBible(dir) {
    if (!sideRef) return;
    let { b, c } = sideRef; c += dir;
    if (c < 1) { if (!b) return; c = BOOKS[--b][2]; }
    if (c > BOOKS[b][2]) { if (b === BOOKS.length - 1) return; b++; c = 1; }
    readAside({ b, c });
  }
  async function readAside(r) {
    if (!root || !r || !BOOKS[r.b] || r.c < 1 || r.c > BOOKS[r.b][2]) return;
    const pane = $(".snbx-bible"), txt = $(".snbx-btext", pane), info = $(".snbx-bsource", pane);
    sideRef = { b: r.b, c: r.c, v: r.v || null, ve: r.ve || r.v2 || r.v || null };
    if (pane.hidden) { showBible(true); return; }
    const id = ++sideRequest, b = r.b, c = r.c, version = C.panes.a.version;
    const title = BOOKS[b][1] + " " + c;
    $("h2", pane).textContent = title; $(".snbx-bhead small", pane).textContent = vname(version);
    const inp = $("input", pane); inp.value = title; inp.setCustomValidity("");
    $("[data-step='-1']", pane).disabled = !b && c === 1;
    $("[data-step='1']", pane).disabled = b === BOOKS.length - 1 && c === BOOKS[b][2];
    txt.textContent = "Loading chapter…"; txt.setAttribute("aria-busy", "true"); info.textContent = "";
    try {
      const verses = await C.getChapter(version, b, c);
      if (id !== sideRequest || !txt.isConnected) return;
      if (!verses?.length) throw new Error("empty chapter");
      txt.innerHTML = verses.map(({ verse, text }) => `<p${r.v && verse >= r.v && verse <= sideRef.ve ? ' class="snbx-bmarked"' : ""}><sup>${esc(verse)}</sup>${esc(text)}</p>`).join("");
      txt.scrollTop = 0;
      const marked = $(".snbx-bmarked", txt); if (marked) txt.scrollTop += marked.getBoundingClientRect().top - txt.getBoundingClientRect().top - 5;
      info.textContent = C.sourceLabel(version) || "";
    } catch {
      if (id !== sideRequest || !txt.isConnected) return;
      txt.innerHTML = '<p>Could not load this chapter in ' + esc(vname(version)) + '.</p><button type="button" class="fx-btn small">Retry</button>';
      $("button", txt).onclick = () => readAside(r);
    } finally { if (id === sideRequest && txt.isConnected) txt.removeAttribute("aria-busy"); }
  }

  const focusSelector = 'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[contenteditable="true"],[tabindex]:not([tabindex="-1"])';
  const canFocus = el => !!(el?.isConnected && el.getClientRects().length && !el.closest('[inert],[hidden]') && !el.disabled);
  function focusHere(el) { if (!canFocus(el)) return false; el.focus({ preventScroll: true }); return true; }
  function firstFocus(scope) { return Array.from(scope.querySelectorAll(focusSelector)).find(canFocus); }
  function scopeTrap(e, scope) {
    const all = [...scope.querySelectorAll(focusSelector)].filter(canFocus), i = all.indexOf(document.activeElement);
    if (!all.length) { e.preventDefault(); return; }
    if (i === -1 || (e.shiftKey && i === 0) || (!e.shiftKey && i === all.length - 1)) {
      e.preventDefault(); focusHere(all[e.shiftKey ? all.length - 1 : 0]);
    }
  }
  function syncLayout() {
    if (!root) return;
    const bible = $(".snbx-bible"), scrim = $(".snbx-bible-shade"), m = $(".snbx-modal");
    const readerModal = !bible.hidden && !docked();
    scrim.hidden = !readerModal;
    if (readerModal) { bible.setAttribute("role", "dialog"); bible.setAttribute("aria-modal", "true"); }
    else { bible.removeAttribute("role"); bible.removeAttribute("aria-modal"); }
    const drawer = !persistentRail() && root.dataset.view === "side", nav = $(".snbx-side"), navShade = $(".snbx-drawer-shade");
    navShade.hidden = !drawer;
    if (drawer) { nav.setAttribute("role", "dialog"); nav.setAttribute("aria-modal", "true"); }
    else { nav.removeAttribute("role"); nav.removeAttribute("aria-modal"); }
    for (const el of root.children) el.inert = !m.hidden ? el !== m : readerModal ? (el !== bible && el !== scrim) : drawer ? (el !== nav && el !== navShade) : false;
    const rail = persistentRail() ? railOpen && !root.classList.contains("focus") : root.dataset.view === "side";
    $("[data-hub=library]").setAttribute("aria-expanded", String(rail));
    root.classList.toggle("snbx-rail-closed", !railOpen);
    const focus = root.classList.contains("focus"), noteView = root.dataset.view === "ed" && cur && !cur.book;
    $("[data-hub=notes]").hidden = !noteView || wide() || focus;
    $("[data-hub=exit-focus]").hidden = !noteView || !focus;
  }
  function toggleLibrary() {
    if (!root) return;
    if (root.classList.contains("focus")) { toggleFocus(false); if (persistentRail() && railOpen) return; }
    if (persistentRail()) { railOpen = !railOpen; if (railOpen) drawSide(); syncLayout(); return; }
    if (root.dataset.view === "side") { setView(previousView || "list"); focusHere($("[data-hub=library]")); return; }
    previousView = root.dataset.view; root.dataset.under = previousView; drawSide(); setView("side"); focusHere(firstFocus($(".snbx-side")));
  }
  function onKey(e) {
    if (!root) return;
    const external = document.querySelector('.bdlg-scrim.open, .bwh.open, html.bvf-on .fx-sheet.open, .bsl-wrap.open, .bsel-wrap.open, .bwr-modal.bwr-post:not([hidden])');
    if (external && (!root.contains(external) || external.contains(e.target))) return;
    const m = $(".snbx-modal"), bible = $(".snbx-bible");
    if (e.key === "Tab") { scopeTrap(e, !m.hidden ? m : !bible.hidden && !docked() ? bible : !persistentRail() && root.dataset.view === "side" ? $(".snbx-side") : root); return; }
    if (e.key !== "Escape") return;
    e.preventDefault(); e.stopPropagation();
    if (!m.hidden) closeModal();
    else if (popEl) closePop();
    else if ($(".snbx-ins")) closeInsert();
    else if (!bible.hidden) showBible(false);
    else if (voiceUnmount && e.target.closest?.(".snbx-voice")) { hideDictation(); focusHere($('[data-f="mic"]')); }
    else if (root.classList.contains("focus")) toggleFocus(false);
    else if (!persistentRail() && root.dataset.view === "side") toggleLibrary();
    else close();
  }
  const onMq = () => {
    if (!root) return;
    if (!$(".snbx-modal").hidden && $(".snbx-modal").classList.contains("anchored")) closeModal();
    const active = document.activeElement, pane = $(".snbx-bible");
    if (!wide() && $(".snbx-ed").contains(active)) root.dataset.view = "ed";
    if (persistentRail() && root.dataset.view === "side") root.dataset.view = previousView || "list";
    syncLayout();
    if (!pane.hidden && !docked() && !pane.contains(active)) focusHere($("[data-hub=close-bible]"));
    if (cur) requestAnimationFrame(grow);
  };
  function close() {
    if (!flushDraft()) return;
    liveStop(); stopSpeech(); selecting = false; selected.clear();
    detachDictation(); closePop();
    ++sideRequest; sideRef = null; bibleFocus = null; bibleRange = null;
    if (window.visualViewport && vvOff) { window.visualViewport.removeEventListener("resize", vvOff); window.visualViewport.removeEventListener("scroll", vvOff); }
    if (mq.removeEventListener) mq.removeEventListener("change", onMq); document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("pagehide", finishBackground); window.removeEventListener("beforeunload", protectDraft); document.removeEventListener("visibilitychange", onVisibility); roomy.removeEventListener("change", onMq); withRail.removeEventListener("change", onMq);
    if (root) root.remove(); root = null; cur = null; wys = null; document.documentElement.classList.remove("snbx-on");
    if (priorFocus?.isConnected) priorFocus.focus({ preventScroll: true }); priorFocus = null;
  }
  const isOpen = () => !!(root && root.isConnected);
  function setView(v) { if (root) { if (v === "list" && !wide()) hideDictation(); root.dataset.view = v; syncLayout(); } }
  const jumpRef = r => { if (root && !$(".snbx-bible").hidden) { readAside(r); return; } if (!flushDraft()) return; close(); jump(r); };
  const reopenPane = (pane, fn) => { pane.innerHTML = ""; fn(pane); };

  function drawSide() {
    const side = $(".snbx-side"), nbs = books(), vb = virtBooks(), all = allItems(), items = all.filter(x => !x.archive && !x.trash);
    const counts = new Map(); for (const i of items) counts.set(i.nb, (counts.get(i.nb) || 0) + 1);
    const count = id => counts.get(id) || 0;
    const tags = [...new Set(items.flatMap(i => i.tags))].sort();
    const on = (tab, nb) => st.tab === tab && (tab === "hl" || (!st.tag && st.nb === nb)) ? " on" : "";
    const nav = (nb, ic, label, n, tab) => `<button type="button" class="snbx-nav${on(tab || "notes", nb)}" data-nb="${esc(nb)}" data-tab="${tab || "notes"}" title="${esc(label)}">${ic}<span>${esc(label)}</span><em>${n}</em></button>`;
    const row = b => `<div class="snbx-nbrow"><button type="button" class="snbx-nav${on("notes", b.id)}" data-nb="${esc(b.id)}" data-tab="notes"><i class="snb-dot" style="background:${colorOf(b.color)}"></i><span>${esc(b.name)}</span><em>${count(b.id)}</em></button>${b.imported ? "" : `<button type="button" class="snb-ib sm" data-edit="${esc(b.id)}" aria-label="Notebook options">${I.more}</button>`}</div>`;
    side.innerHTML = `<div class="snbx-sh"><h2 class="snbx-brand">Your study</h2><button type="button" class="snb-ib" data-a="back-library" aria-label="Close navigation">${I.x}</button></div>
      <div class="snbx-scroll">
        ${nav("all", I.book, "All Notes", items.length)}${nav("pinned", I.pin, "Pinned", items.filter(i => i.pinned).length)}${nav("hl", I.marker, "Highlights & Bookmarks", hlCount(), "hl")}${nav("archive", I.book, "Archive", all.filter(i => i.archive && !i.trash).length)}${nav("trash", I.trash, "Trash", all.filter(i => i.trash).length)}
        <div class="snbx-sec"><span>Notebooks</span><button type="button" class="snb-ib sm" data-a="newnb" aria-label="New notebook" title="New notebook">${I.plus}</button></div>
        ${nbs.map(row).join("")}
        <div class="snbx-sec"><span>Books</span><button type="button" class="snb-ib sm" data-a="newbk" aria-label="New book" title="New book">${I.plus}</button></div>
        ${bks().map(b => `<div class="snbx-nbrow"><button type="button" class="snbx-nav${st.tab === "book" && st.book === b.id ? " on" : ""}" data-book="${esc(b.id)}" data-tab="book"><i class="snb-dot snbx-bk-dot" style="background:${coverOf(b.cover)[2]}"></i><span>${esc(b.title || "Untitled book")}</span><em>${b.pages.length}</em></button><button type="button" class="snb-ib sm" data-bedit="${esc(b.id)}" aria-label="Book options">${I.more}</button></div>`).join("")}
        ${vb.length ? `<div class="snbx-sec"><span>From earlier versions</span></div>${vb.map(row).join("")}` : ""}
        ${tags.length ? `<div class="snbx-sec"><span>Tags</span></div><div class="snbx-tags">${tags.map(t => `<button type="button" class="snb-chip small${st.tag === t ? " on" : ""}" data-tag="${esc(t)}">${I.tag}${esc(t)}</button>`).join("")}</div>` : ""}
      </div>`;
    side.querySelectorAll(".snbx-nav").forEach(b => {
      if (b.classList.contains("on")) b.setAttribute("aria-current", "true");
      if (b.dataset.book) return;
      b.onclick = () => { if (!flushDraft()) return; selecting = false; selected.clear(); st.tab = b.dataset.tab; if (st.tab === "notes") { st.nb = b.dataset.nb; } st.tag = null; st.q = ""; drawSide(); drawList(); setView("list"); focusHere($(".snb-q")); };
    });
    side.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => editBook(b.dataset.edit));
    side.querySelectorAll("[data-tag]").forEach(b => { b.setAttribute("aria-pressed", st.tag === b.dataset.tag); b.onclick = () => { if (!flushDraft()) return; st.tag = st.tag === b.dataset.tag ? null : b.dataset.tag; st.tab = "notes"; st.nb = "all"; st.q = ""; drawSide(); drawList(); setView("list"); focusHere($(".snb-q")); }; });
    side.querySelectorAll("[data-paper]").forEach(b => b.onclick = () => setPaper(b.dataset.paper));
    side.querySelector('[data-a="back-library"]').onclick = toggleLibrary;
    side.querySelector('[data-a="newnb"]').onclick = () => editBook(null); 
    side.querySelectorAll("[data-book]").forEach(b => b.onclick = () => openBook(b.dataset.book));
    side.querySelectorAll("[data-bedit]").forEach(b => b.onclick = () => bookForm(b.dataset.bedit));
    side.querySelector('[data-a="newbk"]').onclick = () => bookForm(null);
  }
  function refreshSide() {
    const box = $(".snbx-side"), el = document.activeElement, scroll = $(".snbx-scroll", box)?.scrollTop;
    if (box.contains(el)) return; // Do not remove the keyboard target during autosave.
    drawSide(); if (scroll) $(".snbx-scroll", box).scrollTop = scroll;
  }
  function setPaper(p) { if (!PAPERS.some(x => x[0] === p)) return; setMeta({ paper: p }); if (root) { root.dataset.paper = p; root.querySelectorAll("[data-paper]").forEach(b => { const on = b.dataset.paper === p; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); } }

  function listTitle() { if (st.tab === "book") { const b = bookOf(st.book); return b ? b.title || "Untitled book" : "Book"; } if (st.tab === "hl") return "Highlights & Bookmarks"; if (st.nb === "all") return st.tag ? "#" + st.tag : "All Notes"; if (st.nb === "pinned") return "Pinned"; if (st.nb === "trash") return "Trash"; if (st.nb === "archive") return "Archive"; return bookName(st.nb); }
  function drawList() {
    const pane = $(".snbx-list"), own_ = books().some(b => b.id === st.nb) && st.tab === "notes";
    const hl = st.tab === "hl", bk = st.tab === "book", special = ["trash", "archive"].includes(st.nb);
    pane.innerHTML = `<div class="snbx-lh"><div class="snbx-list-title"><span class="snbx-kicker">Note library</span><h2>${esc(listTitle())}</h2></div><span class="snbx-library-count" aria-live="polite"></span>${bk ? `<button type="button" class="snb-ib" data-bedit="${esc(st.book)}" aria-label="Book options" title="Book options">${I.more}</button>` : own_ ? `<button type="button" class="snb-ib" data-edit="${esc(st.nb)}" aria-label="Notebook options" title="Notebook options">${I.more}</button>` : ""}</div>
      <div class="snb-search">${I.search}<input type="search" class="snb-q" placeholder="${bk ? "Search pages" : hl ? "Search saved Scripture" : "Search notes, tags, verses"}" aria-label="${bk ? "Search pages" : hl ? "Search highlights and bookmarks" : "Search notes, tags and references"}" value="${esc(st.q)}"><button type="button" class="snb-ib sm" data-a="clear-query" aria-label="Clear search"${st.q ? "" : " hidden"}>${I.x}</button></div>
      ${bk ? `<div class="snb-bar"><button type="button" class="snbx-action snbx-control snbx-control-emphasis fx-btn small primary snb-new" data-a="bkpg">${I.plus}New page</button></div>`
        : hl ? `<div class="snbx-seg fx-seg" role="group" aria-label="Saved Scripture">${[["hl", "Highlights"], ["saved", "Bookmarks"]].map(([k, l]) => `<button type="button" aria-pressed="${st.hlTab === k}" class="${st.hlTab === k ? "on" : ""}" data-hl="${k}">${l}</button>`).join("")}</div>`
        : special ? (st.nb === "trash" ? `<div class="snbx-trash-note"><p class="snb-hint">Notes in Trash are deleted for good after ${TRASH_DAYS} days.</p><button type="button" class="fx-btn small danger" data-a="empty-trash"${own().some(n => n.trash) ? "" : " disabled"}>Empty Trash</button></div>` : "") : `<div class="snb-bar"><button type="button" class="snbx-action snbx-control snbx-control-emphasis fx-btn small primary snb-new">${I.plus}New note</button><label class="snb-sort"><span>Sort</span><select aria-label="Sort notes">${[["recent", "Recent"], ["title", "Title"], ["book", "Book order"], ["manual", "Manual"]].map(([k, l]) => `<option value="${k}" ${sortMode() === k ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>${st.tag ? `<button type="button" class="snbx-action" data-a="clear-tag">Clear tag</button>` : ""}`}
      ${(!hl && !bk && !special) ? `<div class="snbx-library-tools"><button type="button" class="fx-btn small" data-org="select" aria-pressed="${selecting}">${selecting ? "Done selecting" : "Select notes"}</button><button type="button" class="fx-btn small" data-org="import">Import file</button><div class="snbx-bulk"${selecting ? "" : " hidden"}></div></div>` : ""}
      <div class="snbx-items"></div>`;
    const q = $(".snb-q", pane), clear = $("[data-a=clear-query]", pane); let t;
    clear.onclick = () => { clearTimeout(t); q.value = st.q = ""; clear.hidden = true; drawItems(); focusHere(q); };
    q.addEventListener("input", () => { clearTimeout(t); st.q = q.value; clear.hidden = !q.value; t = setTimeout(() => { if (q.isConnected) drawItems(); }, 160); });
    q.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(t); drawItems(); } });
    const nw = $(".snb-new", pane); if (nw) nw.onclick = () => bk && bookOf(st.book) ? addPage(st.book) : pickTemplate(null);
    const tp = $("[data-a=templates]", pane); if (tp) tp.onclick = () => pickTemplate(null);
    const ct = $("[data-a=clear-tag]", pane); if (ct) ct.onclick = () => { st.tag = null; drawSide(); drawList(); focusHere($(".snb-q")); };
    pane.querySelectorAll("[data-bedit]").forEach(b => b.onclick = () => bookForm(b.dataset.bedit));
    const orgselect = $("[data-org=select]", pane); if (orgselect) orgselect.onclick = () => { selecting = !selecting; selected.clear(); orgselect.textContent = selecting ? "Done selecting" : "Select notes"; orgselect.setAttribute("aria-pressed", selecting); $(".snbx-bulk", pane).hidden = !selecting; drawItems(); };
    const orgimport = $("[data-org=import]", pane); if (orgimport) orgimport.onclick = importNoteFile;
    const empty = $("[data-a=empty-trash]", pane); if (empty) empty.onclick = async () => { const ids = own().filter(n => n.trash).map(n => n.id); if (!ids.length) return; if (!await bConfirm(`${ids.length} ${ids.length === 1 ? "note" : "notes"} will be deleted for good. This can't be undone.`, { title: "Empty Trash?", okLabel: "Delete forever", danger: true })) return; if (purgeNotes(ids)) { drawSide(); drawList(); toast("Trash emptied"); } };
    const so = $("select", pane); if (so) so.onchange = e => { setMeta({ sort: e.target.value }); drawItems(); };
    pane.querySelectorAll("[data-hl]").forEach(b => b.onclick = () => { const k = st.hlTab = b.dataset.hl; drawList(); focusHere($(`[data-hl=${k}]`, pane)); });
    pane.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => editBook(b.dataset.edit));
    drawItems();
  }
  const relist = () => { const box = $(".snbx-items"); if (box?.contains(document.activeElement)) return; drawItems(); };
  function drawItems() {
    const box = $(".snbx-items"); if (!box) return; box.innerHTML = "";
    if (st.tab === "hl") { (st.hlTab === "saved" ? savedPane : hlPane)(box); return; }
    if (st.tab === "book") { bookPane(box); return; }
    const list = filtered(), ids = new Set(list.map(it => it.id));
    for (const id of selected) if (!ids.has(id)) selected.delete(id);
    paintBulk();
    const count = $(".snbx-library-count");
    if (count) count.textContent = `${list.length} ${list.length === 1 ? "note" : "notes"}`;
    const VF = window.BibleyVerseFind, aq = st.q.replace(/\s+/g, " ").trim();
    const byNotebook = new Map(books().concat(virtBooks()).map(b => [b.id, b]));
    const ai = !selecting && !["trash", "archive"].includes(st.nb) && VF && aq.length >= 3 ? `<button type="button" class="bvf-entry" data-a="aifind">${VF.icon || ""}<span>Ask AI: find verses about \u201c${esc(aq)}\u201d</span></button>` : "";
    box.innerHTML = (list.length ? list.map(it => card(it, byNotebook.get(it.nb))).join("") : `<div class="snb-empty"><b>${st.q || st.tag ? "No matching notes" : st.nb === "pinned" ? "No pinned notes yet" : st.nb === "trash" ? "Trash is empty" : st.nb === "archive" ? "No archived notes" : "Start your first note"}</b><p>${st.q || st.tag ? "Try a different search or clear your filters." : st.nb === "pinned" ? "Pin a note from its More menu to find it here." : "Start blank, or use a template for your study."}</p>${st.q || st.tag ? '<button type="button" class="snbx-action" data-a="reset-search">Clear filters</button>' : ""}</div>`) + ai;
    const rst = $("[data-a=reset-search]", box); if (rst) rst.onclick = () => { st.q = ""; st.tag = null; drawSide(); drawList(); focusHere($(".snb-q")); };
    const aib = box.querySelector('[data-a="aifind"]'); if (aib) aib.onclick = () => VF.open(aq, { from: "notebook" });
    box.querySelectorAll(".snb-card").forEach(c => {
      const opener = $(".snbx-card-open", c), sel = cur?.n.id === c.dataset.id;
      c.classList.toggle("on", sel); if (sel) opener.setAttribute("aria-current", "true");
      const it = list.find(x => x.id === c.dataset.id), check = $("input[type=checkbox]", c);
      const open = () => it.trash || it.archive ? restorePrompt(it) : openNote(it.id);
      opener.onclick = () => check ? check.click() : open();
      c.onclick = e => { if (!e.target.closest("button,input,a,label")) opener.click(); };
      if (check) check.onchange = () => { if (check.checked) selected.add(it.id); else selected.delete(it.id); paintBulk(); };
      const handle = $(".snbx-reorder", c); if (handle) wireReorder(handle, c, it, list);
    });
  }
  function card(it, nb) {
    return `<article class="snb-card" data-id="${esc(it.id)}">
      <div class="snb-card-top"><span class="snb-nbl"><i class="snb-dot" style="background:${colorOf(nb && nb.color)}"></i>${esc(nb ? nb.name : "No notebook")}</span>${it.pinned ? `<span class="snb-pinned" title="Pinned" aria-label="Pinned">${I.pin}</span>` : ""}<span class="snb-date">${esc(fmtDate(it.updated))}</span></div>
      <div class="snbx-card-main">${selecting && it.src === "new" && !it.trash && !it.archive && !it.lock ? `<input type="checkbox" aria-label="Select ${esc(it.title || "Untitled")}"${selected.has(it.id) ? " checked" : ""}>` : ""}<h3><button type="button" class="snbx-card-open">${esc(it.title || "Untitled")}</button></h3>${canReorder(it) ? '<button type="button" class="snb-ib sm snbx-reorder" aria-label="Drag to reorder or press Enter for options" title="Drag to reorder">⠿</button>' : ""}</div>
      ${it.color ? `<span class="snbx-note-label"><i class="snb-dot" style="background:${colorOf(it.color)}"></i>${esc(it.color)}</span>` : ""}
      ${it.trash ? `<span class="snbx-trash-left">${daysLeft(it)} ${daysLeft(it) === 1 ? "day" : "days"} left in Trash</span>` : ""}
      ${it.lock ? '<p>Passcode required</p>' : snippet(it.body) ? `<p>${esc(snippet(it.body))}</p>` : (it.verseText ? `<p class="snb-vq">${esc(it.verseText.slice(0, 140))}</p>` : "")}
      ${it.refs.length ? `<div class="snb-card-refs">${it.refs.slice(0, 3).map(r => `<button type="button" class="snb-ref chip" data-ref="${r.b},${r.c},${r.v || 0},${r.ve || 0}">${esc(refLabel(r))}</button>`).join("")}${it.refs.length > 3 ? `<span class="snb-more">+${it.refs.length - 3}</span>` : ""}</div>` : ""}
      ${it.tags.length ? `<div class="snbx-card-tags">${it.tags.slice(0, 3).map(t => `<span class="snb-tg">#${esc(t)}</span>`).join("")}</div>` : ""}
    </article>`;
  }

  function drawEmpty() {
    detachDictation();
    const ed = $(".snbx-ed"); if (!ed) return;
    if (st.tab === "book" && bookOf(st.book)) { drawBookCover(bookOf(st.book)); return; }
    ed.innerHTML = `<div class="snbx-empty">${I.edit}<b>Open a note to keep writing</b><span>Choose a note from the list, or start a new one.</span><button type="button" class="fx-btn primary small">${I.plus}New note</button></div>`;
    ed.querySelector("button").onclick = () => pickTemplate(null);
  }
  function openNote(id, quiet, unlocked = false) {
    if (!flushDraft()) return;
    const it = allItems().find(x => x.id === id); if (!it) { drawEmpty(); return; }
    if (it.trash || it.archive) { restorePrompt(it); return; }
    if (it.lock && !unlocked && cur?.n.id !== id) { if (!quiet) passcodeBox(it, false, r => unlockOpen(it, r)); return; }
    if (it.lock && it.lock.v === 2) { if (unlocked && unlocked.key) { lockKeys.set(id, unlocked.key); it.body = unlocked.body; } else if (cur?.n.id === id) it.body = cur.n.body; else { drawEmpty(); return; } }
    stopSpeech();
    cur = { n: Object.assign({}, it, { tags: it.tags.slice() }), imp: it.src !== "new", hist: [], hi: -1, saved: true };
    cur.n._p0 = cur.n.pinned;
    drawEditor(); drawItems(); if (!quiet || !wide()) { setView("ed"); focusHere($(".snbx-paper")); }
  }
  function openNew(n) {
    if (!flushDraft()) return;
    stopSpeech();
    cur = { n: Object.assign({ tags: [] }, n), imp: false, hist: [], hi: -1, saved: true, fresh: true, displayMode: "write" }; cur.n._p0 = cur.n.pinned;
    drawEditor(); drawItems(); setView("ed");
    const ta = $(".snb-ta"), tin = $(".snb-tin");
    if (n.tpl === "blank" && !tin.value) { focusHere(tin); return; }
    const v = ta.value, k = ["## Observation", "## Key words", "## Main points", "## Reflect", "## Big idea", "## Praise", "## Strengths", "## Meaning"].map(x => v.indexOf(x)).filter(x => x >= 0)[0];
    const at = k >= 0 ? v.indexOf("\n", k) + 1 : v.length;
    focusEditor(); if (wysOn()) wys.setMd(v, at); else ta.setSelectionRange(at, at);
  }

  // ---- 2026-12-25 [[note links]]: [[note-id|title when linked]] (or [[Title]] typed by hand). Stored as text in the note, so they
  // sync, merge and work offline like the rest of the note; the chip always shows the linked note's current title.
  const NL_RX = /\[\[([^\[\]\n|]{1,120})(?:\|([^\[\]\n]{0,200}))?\]\]/g;
  const reEsc = t => String(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const normT = t => String(t || "").trim().replace(/\s+/g, " ").toLowerCase();
  let linkIdx = null;
  function linkIndex() {
    if (linkIdx && linkIdx.v === linkVer) return linkIdx;
    const byId = new Map(), byTitle = new Map();
    for (const n of own()) { byId.set(n.id, n); const k = normT(n.title); if (k && (!byTitle.has(k) || (byTitle.get(k).trash && !n.trash))) byTitle.set(k, n); }
    return (linkIdx = { v: linkVer, byId, byTitle, gone: purgedIds() });
  }
  function resolveLink(ref, label) {
    const X = linkIndex(); ref = String(ref || "").trim();
    let n = X.byId.get(ref);
    if (!n && X.gone.has(ref)) return { id: ref, title: label || "Deleted note", state: "gone" };
    if (!n && label === undefined) n = X.byTitle.get(normT(ref));
    if (!n) return label === undefined ? { title: ref, state: "unresolved" } : { id: ref, title: label || ref, state: "missing" };
    return { id: n.id, title: n.title || "Untitled", state: n.trash ? "trash" : n.lock ? "locked" : n.archive ? "archived" : "ok" };
  }
  // ids of the notes a body links to (kept beside an encrypted note so it can still show in "Linked from", by title only)
  function linkIds(body) { const out = new Set(); for (const m of String(body || "").matchAll(NL_RX)) { const r = resolveLink(m[1], m[2]); if (r.id) out.add(r.id); } return [...out].slice(0, 200); }
  const linksTo = (body, id, title) => { const t = normT(title); for (const m of String(body || "").matchAll(NL_RX)) { if (m[1].trim() === id || (m[2] === undefined && t && normT(m[1]) === t)) return m; } return null; };
  function snipAt(body, i, len) {
    const b = String(body || ""), a = Math.max(0, b.lastIndexOf("\n", i - 1) + 1), z0 = b.indexOf("\n", i + len), z = z0 < 0 ? b.length : z0;
    let line = plain(b.slice(Math.max(a, i - 90), Math.min(z, i + len + 90))).replace(/\s+/g, " ").trim();
    if (line.length > 150) line = line.slice(0, 147) + "…";
    return (i - 90 > a ? "…" : "") + line;
  }
  // plain-text mention of a title outside links, tags and URLs: { at, len } or null
  function mentionAt(body, title) {
    const t = String(title || "").trim(); if (t.length < 3) return null;
    const rx = new RegExp("\\[\\[[^\\]\\n]*\\]\\]|\\]\\([^)\\s]*\\)|<[^>\\n]*>|(^|[^\\p{L}\\p{N}])(" + reEsc(t).replace(/\s+/g, "\\s+") + ")(?![\\p{L}\\p{N}])", "giu");
    for (const m of String(body || "").matchAll(rx)) if (m[2] !== undefined) return { at: m.index + m[1].length, len: m[2].length, text: m[2] };
    return null;
  }
  function backlinks() {
    const box = root && $(".snbx-backlinks"); if (!box || !cur || cur.imp || cur.book) return;
    const id = cur.n.id, title = (($(".snb-tin") || {}).value || cur.n.title || "").trim();
    const head = `<h3 class="snbx-bl-h">${I.link}Linked from</h3>`;
    if (!id) { box.innerHTML = head + '<p class="snb-hint">Save this note to see which notes link to it.</p>'; return; }
    const from = [], mentions = [];
    for (const n of own()) {
      if (n.id === id || n.trash) continue;
      if (n.lock) { if (n.lock.v === 2 ? (n.lock.links || []).includes(id) : linksTo(n.body, id, title)) from.push({ n, locked: true }); continue; }
      const m = linksTo(n.body, id, title);
      if (m) { from.push({ n, snip: snipAt(n.body, m.index, m[0].length) }); continue; }
      if (!n.shared && !cur.n.lock) { const k = mentionAt(n.body, title); if (k) mentions.push({ n, k, snip: snipAt(n.body, k.at, k.len) }); }
    }
    const row = x => `<button type="button" class="snbx-bl" data-open="${esc(x.n.id)}"><b>${esc(x.n.title || "Untitled")}${x.n.archive ? ' <em>(archived)</em>' : ""}</b><span>${x.locked ? I.lock + "Locked note" : esc(x.snip || "")}</span></button>`;
    box.innerHTML = head + (from.length ? `<div class="snbx-bl-list">${from.map(row).join("")}</div>` : '<p class="snb-hint">No notes link here yet. Type [[ in another note to link to this one.</p>')
      + (mentions.length ? `<h4 class="snbx-bl-h2">Unlinked mentions</h4><div class="snbx-bl-list">${mentions.slice(0, 12).map(x => `<div class="snbx-mention">${row(x)}<button type="button" class="fx-btn small" data-mlink="${esc(x.n.id)}" aria-label="Link the mention in ${esc(x.n.title || "Untitled")}">Link</button></div>`).join("")}</div>` : "");
    box.querySelectorAll("[data-open]").forEach(b => b.onclick = () => openNote(b.dataset.open));
    box.querySelectorAll("[data-mlink]").forEach(b => b.onclick = () => {
      const all = own(), n = all.find(x => x.id === b.dataset.mlink); if (!n || n.lock || !cur?.n.id) return;
      const k = mentionAt(n.body, title); if (!k) { backlinks(); return; }
      n.body = n.body.slice(0, k.at) + `[[${cur.n.id}|${k.text.replace(/[\[\]|\n]/g, " ")}]]` + n.body.slice(k.at + k.len); n.updated = Date.now();
      if (saveNote(n)) { backlinks(); relist(); toast("Linked in " + (n.title || "Untitled")); }
    });
  }
  function newLinkedNote(title) {
    const now = Date.now(), nb = (cur && cur.n.nb) || books().find(b => b.id === st.nb)?.id || ensureDefault()[0]?.id || "";
    const n = { id: uid("sn_"), nb, title: String(title).trim().slice(0, 100), body: "", tags: [], pinned: false, tpl: "blank", created: now, updated: now };
    return saveNote(n) ? n : null;
  }
  // tap on a chip (editor or preview)
  async function followLink(ref, label) {
    const r = resolveLink(ref, label);
    if (r.state === "gone") { toast("That note was deleted for good"); return; }
    if (r.state === "missing") { toast("That note isn't in your notebook"); return; }
    if (r.state === "unresolved") {
      if (!cur || cur.imp) return;
      if (!await bConfirm(`There's no note called \u201c${r.title}\u201d yet.`, { title: "Create this note?", okLabel: "Create note" })) return;
      const n = newLinkedNote(r.title); if (!n) return;
      const ta = $(".snb-ta");
      if (ta && cur && !cur.imp) { const rx = new RegExp("\\[\\[" + reEsc(ref) + "\\]\\]", "g"); const nv = ta.value.replace(rx, `[[${n.id}|${r.title.replace(/[\[\]|\n]/g, " ")}]]`); if (nv !== ta.value) { snap(); ta.value = nv; snap(); dirty(); refresh(true); if (wys && wys.connected()) wys.setMd(nv); } }
      drawSide(); openNote(n.id); toast("Note created"); return;
    }
    if (r.state === "trash") {
      const it = own().find(x => x.id === r.id); if (!it) return;
      modal("Note in Trash", `<div class="snb-form"><p>\u201c${esc(r.title)}\u201d is in Trash (${daysLeft(it)} ${daysLeft(it) === 1 ? "day" : "days"} left).</p><button type="button" class="fx-btn primary" data-r="open">Restore and open</button><button type="button" class="fx-btn" data-r="restore">Restore</button></div>`, el => {
        el.querySelectorAll("[data-r]").forEach(b => b.onclick = () => {
          if (!restoreNote(r.id)) return; closeModal(); drawSide(); relist(); toast("Note restored");
          if (b.dataset.r === "open") openNote(r.id); else { refresh(true); if (wys && wys.connected()) wys.setMd($(".snb-ta").value); }
        });
      });
      return;
    }
    openNote(r.id);
  }
  function wireNoteChips(ed) {
    if (ed._nl) return; ed._nl = true;
    const hit = e => { const c = e.target.closest && e.target.closest("[data-nlink]"); return c && ed.contains(c) ? c : null; };
    ed.addEventListener("click", e => { const c = hit(e); if (!c) return; e.preventDefault(); e.stopPropagation(); followLink(c.dataset.nlink, c.hasAttribute("data-nlabel") ? c.dataset.nlabel : undefined); });
    ed.addEventListener("keydown", e => { if (e.key !== "Enter" && e.key !== " ") return; const c = hit(e); if (!c || c !== e.target) return; e.preventDefault(); followLink(c.dataset.nlink, c.hasAttribute("data-nlabel") ? c.dataset.nlabel : undefined); });
  }
  // typing [[ opens a list of note titles
  let ac = null;
  function closeAc() { if (ac) { ac.el.remove(); ac = null; } }
  function wireLinkAc(ta, wel) {
    const query = () => {
      if (wel && wysOn()) {
        const sel = getSelection(); if (!sel || !sel.rangeCount) return null; const r = sel.getRangeAt(0);
        if (!r.collapsed || r.startContainer.nodeType !== 3 || !wel.contains(r.startContainer)) return null;
        const m = r.startContainer.data.slice(0, r.startOffset).replace(/\u200B/g, "").match(/\[\[([^\[\]\n|]{0,60})$/);
        return m ? { q: m[1], rect: r.getBoundingClientRect() } : null;
      }
      if (ta.selectionStart !== ta.selectionEnd) return null;
      const m = ta.value.slice(0, ta.selectionStart).match(/\[\[([^\[\]\n|]{0,60})$/);
      return m ? { q: m[1], rect: ta.getBoundingClientRect() } : null;
    };
    const show = () => {
      const q = query(); if (!q || !cur || cur.imp) { closeAc(); return; }
      const t = normT(q.q), list = own().filter(n => !n.trash && n.id !== cur.n.id && (n.title || "").trim() && (!t || normT(n.title).includes(t)))
        .sort((a, b) => (normT(b.title).startsWith(t) - normT(a.title).startsWith(t)) || (b.updated || 0) - (a.updated || 0)).slice(0, 7)
        .map(n => ({ id: n.id, title: n.title, lock: !!n.lock, archive: !!n.archive }));
      if (q.q.trim() && !own().some(n => !n.trash && normT(n.title) === t)) list.push({ create: true, title: q.q.trim() });
      if (!list.length) { closeAc(); return; }
      if (!ac) { ac = { el: h('<div class="snbx-nlac" role="listbox" aria-label="Link to a note"></div>'), i: 0 }; root.appendChild(ac.el); }
      ac.items = list; ac.i = Math.min(ac.i, list.length - 1);
      ac.el.innerHTML = list.map((x, i) => `<button type="button" role="option" class="snbx-nlac-o${i === ac.i ? " on" : ""}" aria-selected="${i === ac.i}" data-i="${i}">${x.create ? `${I.plus}<span>Create note \u201c${esc(x.title)}\u201d</span>` : `${x.lock ? I.lock : I.edit}<span>${esc(x.title)}</span>${x.archive ? "<em>archived</em>" : ""}`}</button>`).join("");
      ac.el.querySelectorAll("[data-i]").forEach(b => { b.addEventListener("mousedown", e => e.preventDefault()); b.onclick = () => pick(+b.dataset.i); });
      const W = Math.min(320, innerWidth - 16), rc = q.rect; ac.el.style.width = W + "px";
      ac.el.style.left = Math.max(8, Math.min(rc.left, innerWidth - W - 8)) + "px";
      const hgt = ac.el.offsetHeight || 200, below = rc.bottom + 6;
      ac.el.style.top = (below + hgt < innerHeight - 8 ? below : Math.max(8, rc.top - hgt - 6)) + "px";
    };
    const pick = i => {
      const x = ac && ac.items[i]; if (!x || !cur) { closeAc(); return; }
      closeAc();
      if (wysOn()) wysToTa();
      const v = ta.value, s0 = ta.selectionStart, a = v.lastIndexOf("[[", s0);
      if (a < 0 || /[\]\n]/.test(v.slice(a + 2, s0))) return;
      let id = x.id, title = x.title;
      if (x.create) { const n = newLinkedNote(title); if (!n) return; id = n.id; drawSide(); relist(); toast("Created \u201c" + title + "\u201d"); }
      const end = v.slice(s0, s0 + 2) === "]]" ? s0 + 2 : s0, link = `[[${id}|${String(title).replace(/[\[\]|\n]/g, " ")}]]`, sp = /^[\s.,;:!?)]/.test(v.slice(end)) ? "" : " ";
      snap(); ta.setRangeText(link + sp, a, end, "end"); const at = a + link.length + sp.length; ta.setSelectionRange(at, at);
      if (wysOn()) { pendingCaret = at; pendingEnd = at; } else ta.focus();
      snap(); dirty(); refresh(true);
    };
    const key = e => {
      if (!ac) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); ac.i = (ac.i + (e.key === "ArrowDown" ? 1 : ac.items.length - 1)) % ac.items.length; ac.el.querySelectorAll("[data-i]").forEach((b, i) => { b.classList.toggle("on", i === ac.i); b.setAttribute("aria-selected", i === ac.i); }); }
      else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); pick(ac.i); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeAc(); }
    };
    const onInput = e => {
      // a [[...]] typed by hand becomes a chip as soon as it is closed
      if (wel && wysOn() && e.target === wel && e.data === "]") {
        const sel = getSelection(), r = sel && sel.rangeCount && sel.getRangeAt(0);
        if (r && r.collapsed && r.startContainer.nodeType === 3 && /\[\[[^\[\]\n]{1,330}\]\]$/.test(r.startContainer.data.slice(0, r.startOffset))) { if (wysToTa()) { wys.setMd(ta.value, ta.selectionStart); closeAc(); return; } }
      }
      show();
    };
    for (const el of [ta, wel].filter(Boolean)) { el.addEventListener("input", onInput); el.addEventListener("keydown", key, true); el.addEventListener("blur", () => setTimeout(() => { if (ac && !ac.el.contains(document.activeElement)) closeAc(); }, 150)); }
  }
  function backToNotes() {
    if (!flushDraft()) return;
    liveStop(); stopSpeech();
    const id = cur?.n.id; cur = null; relist(); drawEmpty(); setView("list");
    const card = [...root.querySelectorAll(".snb-card")].find(x => x.dataset.id === id);
    focusHere(card?.querySelector(".snbx-card-open") || $(".snb-q"));
  }
  function drawEditor() {
    detachDictation();
    const ed = $(".snbx-ed"), c = cur, n = c.n, imp = c.imp, nbs = books(), md = imp ? "preview" : c.displayMode || mode();
    const bk = c.book ? bookOf(c.book) : null, pi = bk ? Math.max(0, bk.pages.findIndex(p => p.id === n.id)) : 0, pN = bk ? bk.pages.length : 0;
    const tb = (f, ic, label, pressed = false, cls = "", extra = "") => `<button type="button" class="${cls}" data-f="${f}" aria-label="${esc(label)}" title="${esc(label)}"${pressed ? ' aria-pressed="false"' : ""} ${extra}>${ic}</button>`;
    const bibleOn = !$(".snbx-bible").hidden;
    const context = bk ? bk.title || "Untitled book" : "";
    const btn = (a, icon, label, text, extra = "", cls = "") => `<button type="button" class="snbx-action ${cls}" data-a="${a}" aria-label="${label}" title="${label}" ${extra}>${icon}${text ? `<span>${text}</span>` : ""}</button>`;
    const prefs = WH()?.prefs();
    ed.innerHTML = `${bk ? `<div class="snbx-eh">
        ${btn("back", I.back, "Back to notes", "Notes", "", "snbx-editor-back")}
        <span class="snbx-editor-context" title="${esc(context)}"><span class="snbx-context-label">Book</span>${I.chev}<b>${esc(context)}</b></span>
        ${btn("exit-focus", I.focus, "Exit focus", "Exit focus", "", "snbx-exit-focus")}
        ${btn("settings", I.paper, "This note", "This note", 'aria-haspopup="dialog"', "snbx-settings")}
      </div>` : ""}
      <div class="snbx-actions" aria-label="Note actions" role="group">
        ${imp ? "" : `<div class="snbx-action-group snbx-editor-modes fx-seg" role="group" aria-label="Editor view">${MODES.map(([k,l]) => `<button type="button" data-mode="${k}" class="${k === md ? "on" : ""}" aria-pressed="${k === md}">${l}</button>`).join("")}</div>`}
        <div class="snbx-action-group">${btn("bible", I.book, "Bible", "Bible", `aria-controls="snbx-bible" aria-pressed="${bibleOn}"`, "snbx-bible-toggle")}
        ${imp || bk || n.lock ? "" : btn("share-live", I.people, n.shared ? "Shared: add people" : "Share with friends", n.shared ? "Shared" : "Share", `aria-haspopup="dialog"${n.shared ? ' aria-pressed="true"' : ""}`, "snbx-share-live" + (n.shared ? " on" : ""))}
        ${imp ? "" : `<button type="button" class="snbx-action snbx-voice-toggle" data-f="mic" aria-label="Dictate" title="Dictate" aria-controls="snbx-voice" aria-expanded="false">${I.mic}</button>`}</div>
        <div class="snbx-action-group snbx-secondary-actions">
        ${imp ? "" : btn("grammar", I.spark, "Check spelling and grammar", "Grammar", "", "snbx-extra-action") + (n.lock ? "" : btn("post", I.share, "Post to Writings", "Post", "", "snbx-extra-action"))}
        ${bk ? "" : btn("pin", I.pin, n.pinned ? "Unpin note" : "Pin note", "", `aria-pressed="${!!n.pinned}"`, "snbx-extra-action")}
        ${btn("focus", I.focus, "Focus mode", "", "", "snbx-extra-action")}
        ${btn("more", I.more, "More actions", "", 'aria-haspopup="dialog"')}</div>
      </div>
      ${imp ? "" : `<div class="snbx-tools" role="toolbar" aria-label="Formatting">
        <div class="snbx-tool-group" data-g="history">${tb("undo", I.undo, `Undo (${KEYMOD}Z)`)}${tb("redo", I.redo, `Redo (${KEYMOD}Shift+Z)`)}</div>
        <div class="snbx-tool-group" data-g="text">${tb("b", I.bold, `Bold (${KEYMOD}B)`, true)}${tb("i", I.ital, `Italic (${KEYMOD}I)`, true)}${tb("u", I.under, "Underline", true)}${tb("strike", I.strike, "Strikethrough", true)}${tb("color", I.color, "Text color", false, "", 'aria-haspopup="dialog"')}${tb("size", I.tsize, `Text size (${KEYMOD}Shift+< smaller, ${KEYMOD}Shift+> bigger)`, false, "", 'aria-haspopup="dialog"')}${tb("font", I.font, "Font", false, "", 'aria-haspopup="dialog"')}${tb("clear", I.clear, "Clear formatting")}</div>
        <div class="snbx-tool-group" data-g="block">${tb("h1", I.h1, "Heading 1", true)}${tb("h2", I.h2, "Heading 2", true)}${tb("h3", I.h3, "Heading 3", true)}${tb("quote", I.quote, "Blockquote", true)}${tb("callout", I.callout, "Callout", true)}${tb("code", I.code, "Code block", true)}</div>
        <div class="snbx-tool-group" data-g="list">${tb("ul", I.list, "Bullet list", true)}${tb("ol", I.ol, "Numbered list", true)}${tb("cl", I.check, "Checklist", true)}${tb("indent", I.indent, "Indent list item")}${tb("outdent", I.outdent, "Outdent list item")}${tb("hr", I.hr, "Divider")}</div>
        <div class="snbx-tool-group" data-g="insert">${tb("link", I.link, "Insert link", false, "", 'aria-haspopup="dialog"')}${tb("stamp", I.stamp, "Insert date and time")}${tb("symbols", I.omega, "Insert symbol", false, "", 'aria-haspopup="dialog"')}${tb("table", I.table, "Insert table", false, "", 'aria-haspopup="dialog"')}</div>
        <div class="snbx-tool-group snbx-table-ops" data-g="table" hidden>${tb("trow+", I.rowAdd, "Add table row")}${tb("trow-", I.rowDel, "Remove table row")}${tb("tcol+", I.colAdd, "Add table column")}${tb("tcol-", I.colDel, "Remove table column")}</div>
        <div class="snbx-tool-group snbx-verse-group">${btn("verse", I.book, "Insert verse", "Verse", 'aria-expanded="false"')}</div>
        ${prefs?.helper ? `<div class="snbx-tool-group snbx-writing-shortcuts">${btn("feedback", WH().icons.feedback, "Get feedback", "Feedback")}</div>` : ""}
        ${prefs?.proverb ? `<div class="snbx-tool-group snbx-writing-shortcuts">${btn("proverb", WH().icons.proverb, "Proverb maker", "Proverb")}</div>` : ""}
      </div>`}
      ${bk ? `<div class="snbx-bk-nav" role="navigation" aria-label="Pages"><button type="button" class="snb-ib" data-a="pprev" aria-label="Previous page" title="Previous page"${pi ? "" : " disabled"}>${I.back}</button><button type="button" class="snbx-bk-where" data-a="ptoc" aria-label="Contents"><b>${esc(chapterAt(bk, pi) || bk.title || "Untitled book")}</b><span>Page ${pi + 1} of ${pN}</span></button><button type="button" class="snb-ib" data-a="pnext" aria-label="${pi >= pN - 1 ? "Add a page" : "Next page"}" title="${pi >= pN - 1 ? "Add a page" : "Next page"}">${pi >= pN - 1 ? I.plus : sv('<path d="M9 5l7 7-7 7"/>')}</button></div>` : ""}
      ${!imp && !bk && n.shared ? `<div class="snbx-livebar" role="status" aria-live="polite"><span class="snbx-live-dot" aria-hidden="true"></span><span class="snbx-live-who"><b>Shared</b> <span class="snbx-live-peers"></span></span><span class="snbx-live-st">Connecting…</span></div>` : ""}
      <div class="snbx-paper" tabindex="-1"><div class="snbx-page">
        ${imp ? `<h2 class="snbx-tv" tabindex="-1">${esc(n.title || "Untitled")}</h2><div class="snb-imp">${I.book}<span>Imported from your earlier notes. The original is kept as it was.</span><button type="button" class="fx-btn small primary" data-a="convert">${I.edit}Edit as study note</button></div>
          ${n.verseText ? `<blockquote class="snb-vq">${esc(n.verseText)}<cite>${n.ref0 ? refBtn(n.ref0) : ""}${n.version ? " \u00b7 " + esc(vname(n.version)) : ""}</cite></blockquote>` : ""}`
          : `${bk ? `<input class="snbx-bk-chin" maxlength="100" placeholder="Chapter title (starts a new chapter here)" aria-label="Chapter title" value="${esc(n.chapter || "")}">` : ""}<input class="snb-tin" maxlength="100" placeholder="${bk ? "Page title" : "Title"}" aria-label="${bk ? "Page title" : "Title"}" value="${esc(n.title || "")}">`}
        <div class="snbx-meta">${imp ? "" : bk ? `<span class="snb-nbl snbx-bk-lbl"><i class="snb-dot snbx-bk-dot" style="background:${coverOf(bk.cover)[2]}"></i>${esc(bk.title || "Untitled book")}</span>` : `<select class="snb-nbsel" aria-label="Notebook">${nbs.map(b => `<option value="${esc(b.id)}" ${b.id === n.nb ? "selected" : ""}>${esc(b.name)}</option>`).join("")}<option value="" ${!n.nb ? "selected" : ""}>No notebook</option></select>`}<span class="snbx-mdate">${bk ? `Page ${pi + 1} of ${pN}` : `${n.tpl && n.tpl !== "blank" ? esc(tplOf(n.tpl).name) + " \u00b7 " : ""}${n.created ? esc(fmtDate(n.created)) : "New note"}`}</span></div>
        ${imp ? "" : '<section id="snbx-voice" class="snbx-voice" aria-label="Voice dictation" hidden></section>'}
        <div class="snbx-work${!imp && MDE() ? " has-wys" : ""}" data-mode="${md}">${imp || !MDE() ? "" : `<div class="snb-wys snb-body" aria-label="Note"></div>`}${imp ? "" : `<textarea class="snb-ta" aria-label="Note" placeholder="Write here. Verse references like John 3:16 become links. Use Insert verse to add Scripture.">${esc(n.body || "")}</textarea>`}<div class="snbx-pv snb-body" aria-label="Preview"></div></div>
        <div class="snb-live"></div>
        ${imp || bk ? "" : '<section class="snbx-backlinks" aria-label="Linked from"></section>'}
        ${bk ? `<div class="snbx-bk-pn" aria-hidden="true">${pi + 1}</div>` : ""}
        ${imp || bk ? "" : `<label class="snb-lbl" for="snbx-tags">Tags</label><input id="snbx-tags" class="fx-input snb-tags-in" placeholder="faith, prayer, youth group" value="${esc((n.tags || []).join(", "))}">`}
      </div></div>
      <div class="snbx-foot"><span class="snbx-wc"></span><span class="snbx-saved" role="status">${imp ? "Read only" : !n.id ? "Not saved yet" : "Saved on this device"}</span><button type="button" class="fx-btn small" data-a="retry-save" hidden>Retry save</button><button type="button" class="fx-btn small" data-a="copy-draft" hidden>Copy draft</button></div>`;
    const ta = $(".snb-ta", ed), tin = $(".snb-tin", ed); wys = null; pendingCaret = pendingEnd = null;
    $('[data-a="retry-save"]', ed).onclick = finishSave;
    $('[data-a="copy-draft"]', ed).onclick = () => copy([tin?.value, ta?.value].filter(Boolean).join("\n\n"));
    if (c.saveError) savedLabel("Could not save");
    if (bk) {
      $('[data-a="back"]', ed).onclick = backToNotes;
      $('[data-a="exit-focus"]', ed).onclick = () => toggleFocus(false);
      $('[data-a="settings"]', ed).onclick = () => bookMenu(bk.id);
    }
    $('[data-a="focus"]', ed).onclick = () => toggleFocus(true);
    $('[data-a="more"]', ed).onclick = bk ? () => bookMenu(bk.id) : e => moreMenu(false, e.currentTarget);
    const pin = $('[data-a="pin"]', ed); if (pin) pin.onclick = togglePin;
    if (!imp) {
      const preserveCaret = el => el.addEventListener("mousedown", e => e.preventDefault());
      const verse = $('[data-a="verse"]', ed);
      for (const el of [verse, $('[data-a="bible"]', ed)]) preserveCaret(el);
      verse.onclick = insertVerse;
      $('[data-a="grammar"]', ed).onclick = grammar;
      const postButton = $('[data-a="post"]', ed); if (postButton) postButton.onclick = bk ? postPage : postNote;
      const feedback = $('[data-a="feedback"]', ed), proverb = $('[data-a="proverb"]', ed);
      if (feedback) feedback.onclick = noteFeedback;
      if (proverb) proverb.onclick = noteProverb;
      ed.querySelectorAll('.snbx-editor-modes [data-mode]').forEach(b => b.onclick = () => setEditorMode(b.dataset.mode));
    }
    if (bk) wirePageNav(ed, bk, pi);
    if (imp) { $('[data-a="convert"]', ed).onclick = () => {
      const now = Date.now(), nbid = books().some(x => x.id === st.nb) ? st.nb : ensureDefault()[0].id;
      const head = n.verseText && n.ref0 ? `> "${n.verseText}" \u2014 ${refLabel(n.ref0)}\n\n` : (n.ref0 ? refLabel(n.ref0) + "\n\n" : "");
      openNew({ id: null, nb: nbid, title: n.title, body: head + n.body, tags: [], pinned: n.pinned, tpl: "blank", created: n.created || now, updated: now, from: n.id }); }; }
    ed.querySelectorAll("[data-a=bible]").forEach(b => b.onclick = () => showBible($(".snbx-bible").hidden));

    if (!imp) {
      const nbS = $(".snb-nbsel", ed), tgI = $(".snb-tags-in", ed); if (nbS) nbS.onchange = dirty; if (tgI) tgI.addEventListener("input", dirty);
      let lt; tin.addEventListener("input", () => { dirty(); clearTimeout(lt); lt = setTimeout(() => { linked(); backlinks(); }, 250); });
      let st2; ta.addEventListener("input", () => { clearTimeout(st2); st2 = setTimeout(snap, 400); dirty(); refresh(); });
      ta.addEventListener("keydown", keys);
      ed.querySelectorAll(".snbx-tools [data-f]").forEach(b => { b.addEventListener("mousedown", e => e.preventDefault()); b.onclick = () => tool(b.dataset.f, b); });
      const mic = $('[data-f="mic"]', ed);
      mic.addEventListener("mousedown", e => e.preventDefault());
      mic.onclick = () => dictate();
      const wel = $(".snb-wys", ed);
      if (wel) wys = MDE().create(wel, { md: ta.value, placeholder: "Write here. Verse references like John 3:16 become links. Use Insert verse to add Scripture.",
        onChange: md => { ta.value = md; clearTimeout(st2); st2 = setTimeout(snap, 400); dirty(); refresh(); },
        onUndo: () => step(-1), onRedo: () => step(1), onSize: d => { snap(); wys.stepSize(d); },
        onState: s => { ed.querySelectorAll(".snbx-tools [data-f]").forEach(b => { const on = !!s[b.dataset.f]; b.classList.toggle("on", on); if (b.hasAttribute("aria-pressed")) b.setAttribute("aria-pressed", on); });
          const ops = $(".snbx-table-ops", ed); if (ops && ops.hidden === !!s.table) { ops.hidden = !s.table; toolsFade(); } } });
      wireToolsScroll($(".snbx-tools", ed));
      snap();
      if (!bk) wireLinkAc(ta, wel);
    }
    wireNoteChips(ed); closeAc(); backlinks();
    $(".snbx-pv", ed).addEventListener("click", e => { const cb = e.target.closest(".snb-cb"); if (!cb) return; e.preventDefault(); if (imp) { toast("Choose Edit as study note to tick items"); return; } const i = +cb.dataset.line; toggleLine(i); focusHere($(`.snbx-pv [data-line="${i}"]`, ed)); });
    const shb = $('[data-a="share-live"]', ed); if (shb) { shb.addEventListener("mousedown", e => e.preventDefault()); shb.onclick = e => shareModal(e.currentTarget); }
    refresh(true);
    if (c.voice?.open) showDictation(false);
    liveAttach();
  }
  let rt;
  let wys = null, pendingCaret = null, pendingEnd = null;
  const MDE = () => window.BibleyMdEditor;
  const wysOn = () => !!(wys && wys.connected() && root && $(".snbx-work") && $(".snbx-work").dataset.mode !== "preview");
  function wysToTa() { const ta = root && $(".snb-ta"); if (!ta || !wysOn()) return false; const r = wys.selectionMd(); if (!r) return false; if (r.md !== ta.value) ta.value = r.md; ta.setSelectionRange(r.s, r.e); return true; }
  function syncWys() {
    if (!wys || !wys.connected()) return; const ta = $(".snb-ta"); if (!ta) return;
    const nv = ta.value, ov = wys.getMd(); let caret = pendingCaret; pendingCaret = null;
    const end = pendingEnd; pendingEnd = null;
    if (nv === ov) { if (caret != null) wys.setMd(nv, caret, end); return; }
    if (caret == null && wys.hasFocus()) { let p = 0; const n = Math.min(nv.length, ov.length); while (p < n && nv[p] === ov[p]) p++; let q = 0; while (q < n - p && nv[nv.length - 1 - q] === ov[ov.length - 1 - q]) q++; caret = nv.length - q; }
    wys.setMd(nv, caret, end);
  }
  function focusEditor() { const ta = root && $(".snb-ta"); if (wysOn()) wys.focus(); else if (ta) ta.focus(); }
  function grow() { const ta = root && $(".snb-ta"); if (!ta || !ta.offsetParent) return; const y = $(".snbx-paper").scrollTop; ta.style.height = "auto"; ta.style.height = Math.max(ta.scrollHeight + 4, Math.round(innerHeight * 0.46)) + "px"; $(".snbx-paper").scrollTop = y; }
  function refresh(now) { clearTimeout(rt); syncWys(); grow(); const go = () => { preview(); counts(); linked(); }; if (now) go(); else rt = setTimeout(go, 140); }
  const bodyNow = () => { const ta = root && $(".snb-ta"); return ta ? ta.value : (cur ? cur.n.body || "" : ""); };
  function preview() { const pv = root && $(".snbx-pv"); if (!pv || !cur) return; const w = $(".snbx-work"); if (w && w.dataset.mode === "write") return; pv.innerHTML = render(bodyNow()) || '<p class="snb-faint">Nothing written yet</p>'; }
  function counts() { const el = root && $(".snbx-wc"); if (!el) return; const t = bodyNow(), w = (t.match(/[A-Za-z0-9\u00c0-\u024f']+/g) || []).length;
    el.textContent = `${w} word${w === 1 ? "" : "s"} \u00b7 ${t.length} character${t.length === 1 ? "" : "s"} \u00b7 ${Math.max(1, Math.ceil(w / 200))} min read`; }
  function linked() { const live = root && $(".snb-live"); if (!live || !cur) return; const tin = $(".snb-tin"); const rs = uniqRefs((cur.n.ref0 ? [cur.n.ref0] : []).concat(findRefs((tin ? tin.value : cur.n.title || "") + "\n" + bodyNow())));
    live.innerHTML = rs.length ? `<span class="snb-live-l snbx-linked-label">${I.link}Linked verses</span>` + rs.slice(0, 12).map(refBtn).join("") : ""; }
  function savedLabel(t) {
    if (!root) return;
    const el = $(".snbx-saved"); if (!el) return;
    if (el.textContent !== t) el.textContent = t;
    const failed = t === "Could not save";
    el.classList.toggle("error", failed);
    root.querySelectorAll('[data-a="retry-save"],[data-a="copy-draft"]').forEach(x => { x.hidden = !failed; });
  }
  let saveT;
  function finishSave() {
    if (!cur || cur.imp) return;
    const id = commit();
    savedLabel(cur.saveError ? "Could not save" : id ? "Saved on this device" : "Not saved yet");
    if (id && !cur.saveError) { refreshSide(); relist(); }
  }
  function dirty() {
    if (!cur || cur.imp) return;
    cur.saved = false;
    if (LIVE.doc && LIVE.cur === cur && !LIVE.applying) LIVE.doc.input();
    // Keep the persistent error and recovery buttons available while correcting the draft.
    if (!cur.saveError) savedLabel("Saving…");
    clearTimeout(saveT); saveT = setTimeout(finishSave, 650);
  }
  function flushDraft() {
    if (!cur || cur.imp || cur.gone) return true;
    const id = commit();
    if (cur.saveError) { savedLabel("Could not save"); if (root) { setView("ed"); $("[data-a=retry-save]")?.focus({ preventScroll: true }); } return false; }
    savedLabel(id ? "Saved on this device" : "Not saved yet"); return true;
  }
  function finishBackground() { if (cur && !cur.saved && !cur.imp) finishSave(); }
  function onVisibility() { if (document.visibilityState === "hidden") finishBackground(); }
  function protectDraft(e) { if (!cur || cur.saved || cur.imp) return; commit(); if (cur.saveError) { e.preventDefault(); e.returnValue = ""; } }
  function commit() {
    clearTimeout(saveT);
    if (!cur || cur.imp || cur.gone || !root) return cur && cur.n.id;
    if (cur.book) return commitPage();
    const n = cur.n, ta = $(".snb-ta"), tin = $(".snb-tin"), sel = $(".snb-nbsel"), tg = $(".snb-tags-in"); if (!ta) return n.id;
    const title = tin.value.trim(), text = ta.value.replace(/\s+$/, "");
    const tags = [...new Set(tg.value.split(",").map(x => x.trim().replace(/^#/, "").toLowerCase()).filter(Boolean))].slice(0, 12);
    const tplBody = n.id ? null : tplOf(n.tpl).body(null).trim();
    if (!n.id && !title && (!text.trim() || text.trim() === tplBody)) { cur.saveError = false; cur.saved = true; return null; }
    const changed = !n.id || title !== n.title || text !== n.body || tags.join() !== (n.tags || []).join() || sel.value !== n.nb || n.pinned !== n._p0;
    if (!changed) { cur.saveError = false; cur.saved = true; return n.id; }
    const isNew = !n.id, updated = Date.now();
    const next = Object.assign({}, n, { id: n.id || uid("sn_"), title, body: text, tags, nb: sel.value, updated, created: n.created || updated });
    if (!saveNote(next)) { cur.saveError = true; cur.saved = false; return null; }
    Object.assign(n, next);
    if (isNew && n.from) { const m = meta(); m.converted[n.from] = { to: n.id, at: Date.now() }; wr(KM, m); }
    n._p0 = n.pinned; cur.saved = true; cur.saveError = false;
    return n.id;
  }
  function snap() { const ta = root && $(".snb-ta"); if (!ta || !cur) return; const c = cur, v = ta.value; if (c.hist[c.hi] && c.hist[c.hi].v === v) return;
    c.hist = c.hist.slice(0, c.hi + 1); c.hist.push({ v, s: ta.selectionStart }); if (c.hist.length > 200) c.hist.shift(); c.hi = c.hist.length - 1; }
  function step(d) { const ta = $(".snb-ta"); snap(); const c = cur, j = c.hi + d; if (j < 0 || j >= c.hist.length) { toast(d < 0 ? "Nothing to undo" : "Nothing to redo"); return; }
    c.hi = j; ta.value = c.hist[j].v; const p = Math.min(c.hist[j].s, ta.value.length); ta.setSelectionRange(p, p); dirty(); refresh(); }
  function keys(e) {
    const ta = e.target, mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && e.key.toLowerCase() === "z") { e.preventDefault(); step(e.shiftKey ? 1 : -1); return; }
    if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); step(1); return; }
    if (mod && e.key.toLowerCase() === "b") { e.preventDefault(); tool("b"); return; }
    if (mod && e.key.toLowerCase() === "i") { e.preventDefault(); tool("i"); return; }
    if (mod && e.shiftKey && !e.altKey && (e.key === "<" || e.key === ">" || e.code === "Comma" || e.code === "Period")) { e.preventDefault(); stepSizeTa(e.key === ">" || e.code === "Period" ? 1 : -1); return; }
    if (e.key !== "Enter" || e.shiftKey) return;
    const v = ta.value, s = ta.selectionStart, ls = v.lastIndexOf("\n", s - 1) + 1, line = v.slice(ls, s);
    const m = line.match(/^(\s*(?:[-*]\s\[[ xX]\]\s|[-*\u2022]\s|(\d+)[.)]\s|>\s?))(.*)$/); if (!m) return; e.preventDefault(); snap();
    if (!m[3].trim()) ta.setRangeText("", ls, s, "end");
    else ta.setRangeText("\n" + (m[2] ? (+m[2] + 1) + ". " : m[1].replace(/\[[xX]\]/, "[ ]").replace(/^>\s?\[!\w+\]\s*/, "> ")), s, ta.selectionEnd, "end");
    snap(); dirty(); refresh();
  }
  function insertAt(text, block) {
    const ta = $(".snb-ta"); if (!ta) return; snap();
    const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
    let t = text; if (block) { const b4 = v.slice(0, s).replace(/[ \t]+$/, ""); t = (!b4 ? "" : b4.endsWith("\n\n") ? "" : b4.endsWith("\n") ? "\n" : "\n\n") + t + (v.slice(e).startsWith("\n") ? "\n" : "\n\n"); }
    ta.setRangeText(t, s, e, "end"); ta.focus(); if (wysOn()) pendingCaret = ta.selectionEnd; snap(); dirty(); refresh();
  }
  function tool(f, btn, hasSelection = false) {
    const ta = $(".snb-ta"); if (!ta) return;
    if (f === "size") return sizeMenu(btn);
    if (f === "font") return fontMenu(btn);
    toolAnchor = btn && btn.closest && btn.closest(".snbx-tools") ? btn : null;
    if (TOOL_EXTRA.some(x => x[0] === f) && f !== "h3") return extraTool(f, hasSelection);
    if (f === "undo") return step(-1); if (f === "redo") return step(1);
    if (f === "verse") return insertVerse();
    if (f === "fb") return noteFeedback();
    if (f === "pv") return noteProverb();
    const W = wysOn();
    if (W && (f === "b" || f === "i")) { wys.exec(f); return; }
    if (W && !hasSelection) wysToTa();
    ta.focus(); snap();
    const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
    const keep = W && ["h1", "h2", "h3", "quote", "callout", "ul", "ol", "cl"].includes(f), kLine = v.slice(0, s).split("\n").length - 1, kEnd = (v.indexOf("\n", s) < 0 ? v.length : v.indexOf("\n", s)) - s;
    const wrapSel = (a, b) => { const mid = v.slice(s, e) || "text"; ta.setRangeText(a + mid + b, s, e, "select"); ta.setSelectionRange(s + a.length, s + a.length + mid.length); };
    const prefix = (p, num) => { const ls = v.lastIndexOf("\n", s - 1) + 1; let le = v.indexOf("\n", e); if (le < 0) le = v.length;
      const rows = v.slice(ls, le).split("\n"), has = rows.every(l => num ? /^\s*\d+[.)]\s/.test(l) : l.startsWith(p));
      const block = rows.map((l, i) => { const bare = l.replace(/^(#{1,3}\s|[-*]\s\[[ xX]\]\s|[-*\u2022]\s|\d+[.)]\s|>\s?(\[!\w+\]\s*)?)/, ""); return has ? bare : (num ? (i + 1) + ". " : (p === "> [!NOTE] " && i ? "> " : p)) + bare; }).join("\n");
      ta.setRangeText(block, ls, le, "end"); };
    if (f === "b") wrapSel("**", "**"); else if (f === "i") wrapSel("*", "*");
    else if (f === "h1") prefix("# "); else if (f === "h2") prefix("## "); else if (f === "h3") prefix("### ");
    else if (f === "quote") prefix("> "); else if (f === "callout") prefix("> [!NOTE] ");
    else if (f === "ul") prefix("- "); else if (f === "ol") prefix("", true); else if (f === "cl") prefix("- [ ] ");
    else if (f === "hr") { insertAt("---", true); return; }
    else if (f === "code") codeBlock(ta, s, e, v);
    if (keep) { const L = ta.value.split("\n"); let p = 0; for (let k = 0; k < kLine && k < L.length; k++) p += L[k].length + 1; pendingCaret = p + Math.max(0, (L[kLine] || "").length - kEnd); }
    else if (W) pendingCaret = ta.selectionEnd;
    snap(); dirty(); refresh();
  }
  function codeBlock(ta, s, e, v) {
    const L = v.split("\n"), at = p => v.slice(0, p).split("\n").length - 1, a = at(s), b = at(e), F = /^\s*```/;
    const before = L.slice(0, a).filter(l => F.test(l)).length, startPos = k => L.slice(0, k).reduce((n, l) => n + l.length + 1, 0);
    let open = -1, close = -1;
    if (before % 2 === 1) { for (let k = a - 1; k >= 0; k--) if (F.test(L[k])) { open = k; break; } }
    else if (F.test(L[a])) open = a;
    if (open >= 0) { for (let k = Math.max(open + 1, a); k < L.length; k++) if (/^\s*```\s*$/.test(L[k]) && k > open) { close = k; break; } }
    if (open >= 0) {
      const keepS = s - (s > startPos(open) ? L[open].length + 1 : 0);
      if (close >= 0) L.splice(close, 1); L.splice(open, 1);
      ta.value = L.join("\n"); const p = Math.max(0, Math.min(keepS, ta.value.length)); ta.setSelectionRange(p, p); return;
    }
    const empty = !L.slice(a, b + 1).join("").trim();
    if (empty) { L.splice(a, b - a + 1, "```", "", "```"); ta.value = L.join("\n"); const p = startPos(a) + 4; ta.setSelectionRange(p, p); return; }
    L.splice(b + 1, 0, "```"); L.splice(a, 0, "```"); ta.value = L.join("\n"); ta.setSelectionRange(s + 4, e + 4);
  }
  function toggleLine(ln) {
    const ta = $(".snb-ta"); if (!ta) return; snap(); const lines = ta.value.split("\n"); if (!lines[ln]) return;
    lines[ln] = lines[ln].replace(/\[( |x|X)\]/, m => m === "[ ]" ? "[x]" : "[ ]"); ta.value = lines.join("\n"); snap(); dirty(); refresh(true);
  }
  function toggleFocus(on) {
    if (!root) return; const v = on == null ? !root.classList.contains("focus") : on;
    root.classList.toggle("focus", v); if (v) setView("ed"); syncLayout();
    if (v) { if ($('.snbx-work')?.dataset.mode === "preview") focusHere($(".snbx-paper")); else focusEditor(); }
    else focusHere($('[data-a="more"]') || $("[data-hub=library]"));
  }
  function setEditorMode(k) {
    if (!cur || cur.imp || !MODES.some(m => m[0] === k)) return;
    cur.displayMode = k; setMeta({ mode: k }); $(".snbx-work").dataset.mode = k;
    root.querySelectorAll('.snbx-editor-modes [data-mode]').forEach(b => { const on = b.dataset.mode === k; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    refresh(true);
  }
  function togglePin() {
    if (!cur) return;
    const n = cur.n; const want = !n.pinned;
    if (cur.imp) { const m = meta(); if (want) m.pins[n.id] = 1; else delete m.pins[n.id]; if (!wr(KM, m)) return; n.pinned = want; }
    else { n.pinned = want; dirty(); }
    const pin = $('[data-a="pin"]'); if (pin) { pin.setAttribute("aria-pressed", want); pin.title = want ? "Unpin note" : "Pin note"; pin.setAttribute("aria-label", pin.title); }
    toast(want ? "Note pinned" : "Note unpinned"); refreshSide(); relist();
  }
  const actionRow = (a, label, icon) => `<button type="button" class="snbx-mi" data-choice="${a}" aria-label="${esc(label)}">${icon || ""}<span>${label}</span></button>`;
  let toolAnchor = null;
  // 2026-12-28 every formatting tool lives in the one toolbar row. It scrolls sideways inside its own bounds
  // (no scrollbar), with soft fades on whichever side has more tools; a mouse wheel scrolls it sideways too.
  function toolsFade() {
    const t = root && $(".snbx-tools"); if (!t) return;
    const max = t.scrollWidth - t.clientWidth;
    t.classList.toggle("fade-l", t.scrollLeft > 2); t.classList.toggle("fade-r", max - t.scrollLeft > 2);
  }
  function wireToolsScroll(t) {
    if (!t) return;
    t.addEventListener("scroll", toolsFade, { passive: true });
    t.addEventListener("wheel", e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && t.scrollWidth > t.clientWidth) { t.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    t.addEventListener("focusin", e => { const b = e.target.closest("button"); if (b) b.scrollIntoView({ block: "nearest", inline: "nearest" }); });
    if (window.ResizeObserver) new ResizeObserver(toolsFade).observe(t);
    requestAnimationFrame(toolsFade);
  }
  // 2026-12-28 highlight by selecting: a small swatch bar floats by the selection (above it with a mouse,
  // below it on touch so Android's own copy/paste bar keeps its place). Stored as <hl:colour>…</hl>.
  const HL_CHOICES = [["gold", "Gold"], ["green", "Green"], ["blue", "Blue"], ["pink", "Pink"], ["purple", "Purple"]];
  let hlT = 0, hlDown = false;
  function hlPop(make) {
    const work = root && $(".snbx-work"); if (!work) return null;
    let p = $(".snbx-hlpop", work);
    if (!p && make && MDE()) {
      p = h(`<div class="snbx-hlpop" role="toolbar" aria-label="Highlight" hidden>${HL_CHOICES.map(([k, l]) => `<button type="button" class="snbx-hl-sw" data-hl="${k}" aria-label="Highlight ${l.toLowerCase()}" title="${l}" aria-pressed="false"><i class="snbx-hl-dot" data-hl-dot="${k}"></i></button>`).join("")}<span class="snbx-hl-sep" aria-hidden="true"></span><button type="button" class="snbx-hl-sw snbx-hl-none" data-hl="" aria-label="Remove highlight" title="Remove highlight">${sv('<path d="M15 4l5 5-9 9H6v-5l9-9zM4 4l16 16"/>', 18)}</button></div>`);
      const wel = $(".snb-wys", work); (wel || work.firstChild).after(p);
      const down = e => { e.preventDefault(); hlDown = true; };
      p.addEventListener("pointerdown", down); p.addEventListener("mousedown", e => e.preventDefault());
      document.addEventListener("pointerup", () => { setTimeout(() => { hlDown = false; }, 60); }, true);
      p.addEventListener("click", e => { const b = e.target.closest("[data-hl]"); if (!b || !wysOn()) return; snap(); wys.format("hl", b.dataset.hl || null); hlDown = false; setTimeout(hlShow, 0); });
      p.addEventListener("keydown", e => {
        const bs = [...p.querySelectorAll("button")], i = bs.indexOf(document.activeElement);
        if (e.key === "Escape") { e.preventDefault(); p.hidden = true; focusEditor(); }
        else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); bs[(i + (e.key === "ArrowRight" ? 1 : bs.length - 1)) % bs.length].focus(); }
      });
      p.addEventListener("focusout", e => { if (!p.contains(e.relatedTarget) && !(wel && wel.contains(e.relatedTarget))) p.hidden = true; });
    }
    return p;
  }
  function hlShow() {
    const p = hlPop(true); if (!p || hlDown) return;
    const sel = getSelection(), wel = $(".snb-wys"), r = sel.rangeCount ? sel.getRangeAt(0) : null;
    const ok = wel && wysOn() && r && !sel.isCollapsed && wel.contains(r.commonAncestorContainer) && sel.toString().trim();
    if (!ok) { if (!p.contains(document.activeElement)) p.hidden = true; return; }
    const rects = [...r.getClientRects()].filter(x => x.width || x.height), first = rects[0] || r.getBoundingClientRect(), last = rects[rects.length - 1] || first;
    const cur = wys.inlineAt("hl"); p.querySelectorAll("[data-hl]").forEach(b => b.setAttribute("aria-pressed", String(!!b.dataset.hl && b.dataset.hl === cur)));
    p.hidden = false;
    const work = p.offsetParent || $(".snbx-work"), wr = work.getBoundingClientRect(), pr = p.getBoundingClientRect();
    const paper = $(".snbx-paper"), vr = paper ? paper.getBoundingClientRect() : { top: 0, bottom: innerHeight, left: 0, right: innerWidth };
    const touch = matchMedia("(pointer: coarse)").matches, gap = touch ? 14 : 8;
    const lo = Math.max(vr.left, 0) + 8, hi = Math.min(vr.right, innerWidth) - pr.width - 8;
    let x = Math.min(Math.max((first.left + last.right) / 2 - pr.width / 2, lo), Math.max(lo, hi));
    const above = first.top - pr.height - gap, below = last.bottom + gap;
    let y = touch ? below : above;
    if (!touch && y < Math.max(vr.top, 0) + 4) y = below;
    if (touch && y + pr.height > Math.min(vr.bottom, innerHeight) - 4) y = above;
    y = Math.min(Math.max(y, Math.max(vr.top, 0) + 4), Math.min(vr.bottom, innerHeight) - pr.height - 4);
    p.style.left = Math.round(x - wr.left) + "px"; p.style.top = Math.round(y - wr.top) + "px";
  }
  document.addEventListener("selectionchange", () => { if (!root || !root.isConnected || !$(".snb-wys")) return; clearTimeout(hlT); hlT = setTimeout(hlShow, hlDown ? 250 : 140); });
  window.addEventListener("resize", () => { const p = hlPop(false); if (p && !p.hidden) hlShow(); });
  const TOOL_EXTRA = [
    ["mark", "Highlight text", I.marker], ["u", "Underline", "<u>U</u>"], ["strike", "Strikethrough", "<s>S</s>"],
    ["color", "Text color", "<b>A</b>"], ["size", "Text size", I.tsize], ["font", "Font", I.font], ["clear", "Clear formatting", "<b>Tx</b>"],
    ["indent", "Indent list item", "<b>⇥</b>"], ["outdent", "Outdent list item", "<b>⇤</b>"],
    ["link", "Insert link", I.link], ["stamp", "Insert date and time", "<b>◷</b>"], ["table", "Insert table", "<b>▦</b>"], ["symbols", "Insert symbol", "<b>Ω</b>"],
    ["trow+", "Add table row", "<b>+▤</b>"], ["trow-", "Remove table row", "<b>−▤</b>"], ["tcol+", "Add table column", "<b>+▥</b>"], ["tcol-", "Remove table column", "<b>−▥</b>"]
  ];
  const TABLE_TOOLS = ["table", "trow+", "trow-", "tcol+", "tcol-"];
  // 2026-12-28 text size + fonts. Stored in the note as <size:k>…</size> / <font:k>…</font> (whitelisted in
  // bibley-markdown-editor.js), so they survive reloads, sync, Preview, print, Writings and exports.
  const KEYMOD = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "") ? "\u2318" : "Ctrl+";
  const SIZE_CHOICES = [["small", "Small"], ["normal", "Normal"], ["large", "Large"], ["huge", "Huge"]];
  const tick = sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16);
  function applyInline(field, token) {
    if (!cur || cur.imp) return;
    if (wysOn()) { snap(); wys.format(field, token); return; }
    const ta = $(".snb-ta"); if (!ta) return;
    const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value, close = `</${field}>`;
    let a = s, b = e; const before = v.slice(0, s).match(new RegExp(`<${field}:[a-z]+>$`));
    if (before && v.slice(e).startsWith(close)) { a = s - before[0].length; b = e + close.length; }
    let mid = v.slice(s, e).replace(new RegExp(`</?${field}(?::[a-z]+)?>`, "g"), "");
    if (!mid && token) mid = "text";
    const t = token ? mid.split("\n").map(l => l.trim() ? `<${field}:${token}>${l}${close}` : l).join("\n") : mid;
    snap(); ta.setRangeText(t, a, b, "end");
    const off = token && !mid.includes("\n") ? field.length + token.length + 3 : 0; ta.setSelectionRange(a + off, a + off + mid.length); ta.focus();
    snap(); dirty(); refresh(true);
  }
  function stepSizeTa(dir) {
    const ta = $(".snb-ta"); if (!ta) return; const m = ta.value.slice(0, ta.selectionStart).match(/<size:([a-z]+)>[^<\n]*$/);
    const order = ["small", null, "large", "huge"], i = Math.max(0, order.indexOf(m ? (m[1] === "larger" ? "huge" : m[1]) : null));
    applyInline("size", order[Math.max(0, Math.min(3, i + dir))]);
  }
  function sizeMenu(anchor) {
    if (!cur || cur.imp) return;
    const now = (wysOn() && wys.inlineAt("size")) || "normal";
    modal("Text size", `<div class="snbx-menu snbx-type-menu" role="group" aria-label="Text size">${SIZE_CHOICES.map(([k, l]) => `<button type="button" class="snbx-mi" data-size="${k}" aria-pressed="${now === k}"><span class="snbx-type-sample" data-md-size="${k === "normal" ? "" : k}">${l}</span>${now === k ? tick : ""}</button>`).join("")}
      <p class="snbx-type-hint">Applies to the selected text, or to what you type next. ${esc(KEYMOD)}Shift+&lt; smaller \u00b7 ${esc(KEYMOD)}Shift+&gt; bigger</p></div>`, el => {
      el.querySelectorAll("[data-size]").forEach(b => b.onclick = () => { closeModal(false); applyInline("size", b.dataset.size === "normal" ? null : b.dataset.size); });
    }, { anchor });
  }
  function fontMenu(anchor) {
    if (!cur || cur.imp) return;
    const F = MDE()?.fonts || {}, now = (wysOn() && wys.inlineAt("font")) || "default";
    Object.keys(F).forEach(k => MDE().previewFont(k));
    const row = (k, label, sample) => `<button type="button" class="snbx-mi" data-font="${k}" aria-pressed="${now === k}" aria-label="${esc(label)}">${sample}${now === k ? tick : ""}</button>`;
    modal("Font", `<div class="snbx-menu snbx-type-menu snbx-font-menu" role="group" aria-label="Font">${row("default", "Default (Source Serif 4)", '<span class="snbx-type-sample snbx-font-default">Default <small>Source Serif 4</small></span>')}${Object.keys(F).map(k => row(k, F[k][0], `<span class="snbx-type-sample" data-font-preview="${k}">${esc(F[k][0])}</span>`)).join("")}
      <p class="snbx-type-hint">Applies to the selected text, or to what you type next. Each font downloads the first time you use it, then works offline.</p></div>`, el => {
      el.querySelectorAll("[data-font]").forEach(b => b.onclick = () => { closeModal(false); applyInline("font", b.dataset.font === "default" ? null : b.dataset.font); });
    }, { anchor });
  }
  function extraTool(f, hasSelection) {
    if (wysOn() && !hasSelection) wysToTa();
    const c = cur, ta = $(".snb-ta"); if (!ta) return;
    const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value, text = v.slice(s, e);
    const put = (t, start = s, end = e, a = t.length, b = a) => {
      if (cur !== c || !ta.isConnected || ta.value !== v) { toast("Note changed. Try again."); return; }
      snap(); ta.setRangeText(t, start, end, "end"); ta.setSelectionRange(start + a, start + b);
      if (wysOn()) { pendingCaret = start + a; pendingEnd = start + b; } else focusEditor();
      snap(); dirty(); refresh(true);
    };
    const wrap = (a, b) => {
      if (text && v.slice(s - a.length, s) === a && v.slice(e, e + b.length) === b) return put(text, s - a.length, e + b.length, 0, text.length);
      const mid = text || "text";
      const t = mid.split("\n").map(line => line.trim() ? line.replace(/^(\s*(?:(?:[-*] \[[ xX]\]|[-*•]|\d+[.)]|#{1,3}|>) +)?)(.*?)(\s*)$/, "$1" + a + "$2" + b + "$3") : line).join("\n");
      put(t, s, e, t.startsWith(a) ? a.length : 0, t.endsWith(b) ? t.length - b.length : t.length);
    };
    const anchor = toolAnchor; toolAnchor = null;
    const pick = (title, pairs, on) => modal(title, `<div class="snbx-picks">${pairs.map(([key, label]) => `<button type="button" class="fx-btn small" data-pick="${esc(key)}">${label}</button>`).join("")}</div>`, el => {
      el.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { closeModal(false); on(b.dataset.pick); });
    }, { anchor });
    if (f === "mark") { const H = MDE().hl; return pick("Highlighter", Object.keys(H).map(k => [k, `<i class="snb-dot" style="background:${H[k]}"></i>${k[0].toUpperCase() + k.slice(1)}`]), k => k === "yellow" ? wrap("==", "==") : wrap(`<hl:${k}>`, "</hl>")); }
    if (f === "u") return wrap("<u>", "</u>");
    if (f === "strike") return wrap("~~", "~~");
    if (f === "color") return pick("Text color", Object.keys(MDE().colors).map(k => [k, `<i class="snb-dot" style="background:${MDE().colors[k]}"></i>${k[0].toUpperCase() + k.slice(1)}`]), k => wrap(`<color:${k}>`, "</color>"));
    const clearInline = sizeOnly => {
      const start = v.lastIndexOf("\n", s - 1) + 1; let end = v.indexOf("\n", e); if (end < 0) end = v.length;
      const lines = v.slice(start, end);
      const t = sizeOnly ? lines.replace(/<size:[a-z]+>(.*?)<\/size>/g, "$1") : MDE().stripInline(lines).replace(/^\s*(?:#{1,3}|[-*•] \[[ xX]\]|[-*•]|\d+[.)]|>)[ \t]+/gm, "");
      if (t !== lines) put(t, start, end); else toast("No formatting on the selected lines");
    };
    if (f === "size") return pick("Text size", [["small", "Small"], ["normal", "Normal"], ["large", "Large"], ["larger", "Extra large"]], k => k === "normal" ? clearInline(true) : wrap(`<size:${k}>`, "</size>"));
    if (f === "clear") return clearInline(false);
    if (f === "stamp") return put(new Date().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }));
    if (f === "indent" || f === "outdent") {
      const a = v.lastIndexOf("\n", s - 1) + 1; let b = v.indexOf("\n", Math.max(s, e - 1)); if (b < 0) b = v.length;
      let hit = false; const t = v.slice(a, b).split("\n").map(l => {
        if (!/^\s*(?:[-*•]|\d+[.)])\s+/.test(l)) return l;
        hit = true; return f === "indent" ? "  " + l : l.replace(/^(?: {1,2}|\t)/, "");
      }).join("\n");
      if (hit) put(t, a, b, 0, t.length); else toast("Choose a bullet, numbered or checklist item first");
      return;
    }
    if (f === "symbols") {
      const chars = "✝ ✟ † ✡ → ← ↑ ↓ ↔ ⇒ • § α β γ δ ε ζ η θ ι κ λ μ ν ξ ο π ρ σ τ υ φ χ ψ ω א ב ג ד ה ו ז ח ט י כ ל מ נ ס ע פ צ ק ר ש ת".split(" ");
      return pick("Insert symbol", chars.map(x => [x, x]), x => put(x));
    }
    if (f === "link") return modal("Insert link", `<form class="snb-form"><label>Link text<input name="label" class="fx-input" required maxlength="160" value="${esc(MDE().stripInline(text).replace(/\n/g, " "))}"></label><label>Web or email URL<input name="url" type="url" class="fx-input" required placeholder="https://…"></label><button class="fx-btn primary">Insert link</button></form>`, el => {
      const form = $("form", el); form.onsubmit = evt => { evt.preventDefault(); const u = form.elements.url, href = MDE().safeLink(u.value); if (!href) { u.setCustomValidity("Use an https, http or mailto link."); return u.reportValidity(); } const label = form.elements.label.value.replace(/[\[\]]/g, ""); closeModal(); put(`[${label}](${href.replace(/\)/g, "%29")})`); };
      form.elements.url.oninput = () => form.elements.url.setCustomValidity("");
    });
    if (/^t(row|col)[+-]$/.test(f)) {
      // add / remove a row or column of the table the cursor is in (header row and the last column stay)
      const T = MDE(), lines = v.split("\n"); let li = 0, at = 0;
      while (li < lines.length - 1 && s > at + lines[li].length) { at += lines[li].length + 1; li++; }
      if (!T.tableCells(lines[li] || "")) { toast("Put the cursor in a table first"); return; }
      let a = li; while (a > 0 && T.tableCells(lines[a - 1])) a--;
      let t = T.tableAt(lines, a); while (!t && a < li) t = T.tableAt(lines, ++a);
      if (!t || li >= t.end) { toast("Put the cursor in a table first"); return; }
      const n = t.head.length, cells = lines[li].slice(0, s - at).replace(/\[\[[^\[\]\n]*\]\]/g, "").replace(/\\\|/g, "").split("|").length - 2;
      const col = Math.max(0, Math.min(n - 1, cells)), row = Math.max(0, li - a - 1);
      const rows = [t.head.slice(), ...t.rows.map(r => r.slice())];
      if (f === "trow+") rows.splice(row + 1, 0, Array(n).fill(""));
      else if (f === "trow-") { if (row === 0) { toast("The header row stays. Choose a body row."); return; } rows.splice(row, 1); }
      else if (f === "tcol+") rows.forEach((r, i) => r.splice(col + 1, 0, i ? "" : "Column " + (n + 1)));
      else { if (n < 2) { toast("A table needs at least one column"); return; } rows.forEach(r => r.splice(col, 1)); }
      const w = rows[0].length, line = r => "| " + r.join(" | ") + " |";
      const out = [line(rows[0]), line(Array(w).fill("---")), ...rows.slice(1).map(line)];
      let start = 0; for (let k = 0; k < a; k++) start += lines[k].length + 1;
      let stop = start; for (let k = a; k < t.end; k++) stop += lines[k].length + (k < lines.length - 1 ? 1 : 0);
      const tail = t.end < lines.length ? "\n" : "", text = out.join("\n") + tail;
      const focusRow = f === "trow+" ? row + 1 : Math.min(row, rows.length - 1), lineAt = focusRow === 0 ? 0 : focusRow + 1;
      let caret = 0; for (let k = 0; k < lineAt; k++) caret += out[k].length + 1;
      put(text, start, stop, caret + 2, caret + 2);
      toast({ "trow+": "Row added", "trow-": "Row removed", "tcol+": "Column added", "tcol-": "Column removed" }[f]);
      return;
    }
    if (f === "table") return modal("Insert table", `<form class="snb-form"><label>Columns<input class="fx-input" name="cols" type="number" value="3" required min="1" max="8"></label><label>Body rows<input class="fx-input" name="rows" type="number" value="2" required min="0" max="30"></label><button class="fx-btn primary">Insert table</button></form>`, el => {
      const form = $("form", el); form.onsubmit = evt => {
        evt.preventDefault(); const n = +form.elements.cols.value, r = +form.elements.rows.value;
        const row = cells => "| " + cells.join(" | ") + " |", before = s && v[s - 1] !== "\n" ? "\n\n" : "";
        const t = before + [row(Array.from({length:n}, (_,i) => "Column " + (i + 1))), row(Array(n).fill("---")), ...Array(r).fill(row(Array(n).fill("")))].join("\n") + "\n\n";
        closeModal(); put(t, s, e, before.length + 2, before.length + 10);
      };
    });
  }
  const groupVerses = vs => { const g = []; vs.forEach(v => { const l = g[g.length - 1]; if (l && l[0].b === v.b && l[0].c === v.c && l[l.length - 1].v === v.v - 1) l.push(v); else g.push([v]); }); return g; };
  const quoteOf = (vs, tr) => { const ref = vs.length > 1 ? vs[0].ref + "\u2013" + vs[vs.length - 1].v : vs[0].ref; return `> "${vs.map(v => v.text).join(" ")}" \u2014 ${ref} (${(tr || "kjv").toUpperCase()})`; };
  const insTr = () => (rd(KM, {}).insTr === "asv" ? "asv" : "kjv");
  const setInsTr = t => { const m = rd(KM, {}); m.insTr = t; wr(KM, m); };
  async function lookupVersesIn(q, tr) {
    if (tr !== "asv" || !window.BibleyTen) return lookupVerses(q);
    const T = window.BibleyTen; q = String(q || "").trim(); if (!q) return [];
    const r = T.parseRef(q);
    if (r) { const v1 = r.v || 1, v2 = r.v ? Math.min(r.v2 || r.v, v1 + 40) : v1 + 2;
      const refs = []; for (let v = v1; v <= v2; v++) refs.push([r.b, r.c, v]);
      const got = (await T.work("bible.verses", { tr, refs })).filter(x => x.t).map(x => ({ b: x.b, c: x.c, v: x.v, ref: T.refOf(x.b, x.c, x.v), text: x.t }));
      return got.length ? [got] : []; }
    if (q.length < 3) return [];
    const res = await T.work("bible.search", { tr, q, limit: 8 });
    return res.hits.map(x => [{ b: x.b, c: x.c, v: x.v, ref: T.refOf(x.b, x.c, x.v), text: x.t }]);
  }
  async function lookupVerses(q) {
    const L = LAI(); if (!L || !L.ensureKJV) throw new Error("The Bible text isn't available here");
    await L.ensureKJV(); q = String(q || "").trim(); if (!q) return [];
    const d = L.findByReference(q); if (d.length) return groupVerses(d).slice(0, 4);
    if (q.length < 3) return [];
    return L.searchKJV(q, { k: 8 }).map(r => { const v = L.findByReference(r.ref)[0]; return v ? [v] : null; }).filter(Boolean);
  }
  function closeInsert() {
    const box = root && $(".snbx-ins"); if (!box) return;
    box.remove(); const b = $("[data-a=verse]"); b?.setAttribute("aria-expanded", "false"); focusHere(b);
  }
  function insertVerse() {
    const ed = $(".snbx-ed"), ta = $(".snb-ta"); if (!ta) return;
    const old = $(".snbx-ins"); if (old) { closeInsert(); return; }
    const fromWys = wysToTa();
    let sel = [ta.selectionStart, ta.selectionEnd];
    if (document.activeElement !== ta && !fromWys && sel[0] === 0 && ta.value) { const k = ta.value.indexOf("## Scripture"), at = k >= 0 ? ta.value.indexOf("\n", k) + 1 : ta.value.length; sel = [at, at]; }
    const box = h(`<div class="snbx-ins" role="region" aria-label="Insert verse"><div class="snb-search">${I.book}<input type="search" class="snbx-ins-q" placeholder="John 3:16, Psalm 23:1-3 or a word like peace" aria-label="Verse reference or keywords" enterkeyhint="search"><button type="button" class="snb-ib sm" data-a="x" aria-label="Close">${I.x}</button></div><div class="u-m-6px-0-4px fx-seg snbx-ins-tr" role="group" aria-label="Translation"><button type="button" data-tr="kjv">KJV</button><button type="button" data-tr="asv">ASV</button></div><div class="snbx-ins-res"><p class="snb-hint">Type a reference or keywords.</p></div></div>`);
    $(".snbx-tools", ed).after(box); $("[data-a=verse]")?.setAttribute("aria-expanded", "true");
    const q = $(".snbx-ins-q", box), res = $(".snbx-ins-res", box); let found = [], tk = 0, tr = insTr();
    const trBtns = box.querySelectorAll("[data-tr]"), paintTr = () => trBtns.forEach(b => { const on = b.dataset.tr === tr; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    paintTr(); trBtns.forEach(b => b.onclick = () => { tr = b.dataset.tr; setInsTr(tr); paintTr(); run(); q.focus(); });
    const put = vs => { closeInsert(); ta.focus(); ta.setSelectionRange(sel[0], sel[1]); insertAt(quoteOf(vs, tr), true); toast("Inserted " + (vs.length > 1 ? vs[0].ref + "\u2013" + vs[vs.length - 1].v : vs[0].ref)); };
    const run = async () => { const my = ++tk, v = q.value; if (!v.trim()) { res.innerHTML = '<p class="snb-hint">Type a reference or keywords.</p>'; found = []; return; }
      if (tr === "asv" || !(LAI() && LAI().kjvReady && LAI().kjvReady())) res.innerHTML = '<p class="snb-hint">Opening the ' + (tr === "asv" ? "American Standard Version" : "King James Bible") + '\u2026</p>';
      try { const g = await lookupVersesIn(v, tr); if (my !== tk) return; found = g;
        res.innerHTML = g.length ? g.map((vs, i) => `<button type="button" class="snbx-ins-r" data-i="${i}"><b>${esc(vs.length > 1 ? vs[0].ref + "\u2013" + vs[vs.length - 1].v : vs[0].ref)}</b><span>${esc(vs.map(x => x.text).join(" ").slice(0, 220))}</span></button>`).join("") : '<p class="snb-hint">No verses found. Try "John 3:16" or a word like "shepherd".</p>';
        res.querySelectorAll("[data-i]").forEach(b => b.onclick = () => put(found[+b.dataset.i]));
      } catch (e) { if (my === tk) res.innerHTML = `<p class="snb-hint">Couldn't open the Bible text (${esc(String(e && e.message || e).slice(0, 80))}).</p>`; } };
    let t; q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(run, 220); });
    q.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(t); run().then(() => { if (found[0]) put(found[0]); }); } });
    $('[data-a="x"]', box).onclick = closeInsert;
    requestAnimationFrame(() => focusHere(q));
  }

  function closePop(restore = true) { if (popEl) { popEl.remove(); popEl = null; if (restore) focusHere(popFocus); popFocus = null; } }
  async function showPop(anchor, r) {
    closePop(false); popFocus = anchor;
    const canIns = cur && !cur.imp && $(".snb-ta");
    const p = popEl = h(`<div class="snbx-pop" role="dialog" aria-label="${esc(refLabel(r))}"><div class="snbx-pop-h"><b>${esc(refLabel(r))}</b><span>KJV</span><button type="button" class="snb-ib sm" data-a="x" aria-label="Close">${I.x}</button></div>
      <div class="snbx-pop-t">Loading verse\u2026</div><div class="snbx-pop-a"><button type="button" class="fx-btn small primary" data-a="jump">${I.book}Jump to Chapter</button><button type="button" class="fx-btn small" data-a="copy">${I.copy}Copy Verse</button>${canIns ? `<button type="button" class="fx-btn small" data-a="ins">${I.plus}Insert</button>` : ""}</div></div>`);
    root.appendChild(p); focusHere($("[data-a=x]", p));
    if (wide()) { const a = anchor.getBoundingClientRect(), W = Math.min(360, innerWidth - 16); p.style.width = W + "px"; p.style.left = Math.max(8, Math.min(a.left, innerWidth - W - 8)) + "px";
      const below = a.bottom + 8; if (below + 220 < innerHeight) p.style.top = below + "px"; else p.style.bottom = (innerHeight - a.top + 8) + "px"; } else p.classList.add("sheet");
    let vs = [];
    $('[data-a="x"]', p).onclick = closePop;
    $('[data-a="jump"]', p).onclick = () => { closePop(); jumpRef(r); };
    $('[data-a="copy"]', p).onclick = () => { if (!vs.length) return; copy(`"${vs.map(v => v.text).join(" ")}" \u2014 ${refLabel(r)} (KJV)`); };
    const ins = $('[data-a="ins"]', p); if (ins) ins.onclick = () => { if (!vs.length) return; closePop(); insertAt(quoteOf(vs), true); };
    try {
      const L = LAI(); if (!L || !L.passage) throw new Error("Bible text isn't available");
      const v1 = r.v || 1, v2 = r.v ? (r.ve || r.v) : 5; vs = await L.passage(r.b, r.c, v1, v2);
      if (popEl !== p) return;
      $(".snbx-pop-t", p).innerHTML = vs.length ? vs.map(v => (vs.length > 1 ? `<sup>${v.v}</sup>` : "") + esc(v.text)).join(" ") + (!r.v ? ' <span class="snb-faint">\u2026</span>' : "") : "That verse isn't in the King James Bible.";
    } catch (e) { if (popEl === p) $(".snbx-pop-t", p).textContent = "Couldn't load the verse (" + String(e && e.message || e).slice(0, 80) + ")."; }
  }

  function detachDictation() { if (voiceUnmount) voiceUnmount(); voiceUnmount = null; }
  function hideDictation(discard) {
    if (cur?.voice) { if (discard) delete cur.voice; else cur.voice.open = false; }
    detachDictation();
    const panel = root && $(".snbx-voice"), mic = root && $('[data-f="mic"]');
    if (panel) { panel.hidden = true; panel.replaceChildren(); }
    if (mic) mic.setAttribute("aria-expanded", "false");
  }
  function dictate() {
    if (!cur || cur.imp) return;
    if (voiceUnmount) { hideDictation(); return; }
    if (!cur.voice) {
      const ta = $(".snb-ta");
      const focused = wysOn() ? wys.hasFocus() : document.activeElement === ta;
      if (focused) wysToTa();
      cur.voice = { body: ta.value, at: focused ? ta.selectionEnd : ta.value.length, text: "" };
    }
    cur.voice.open = true;
    showDictation(true);
  }
  function showDictation(focus) {
    const D = window.BibleyNotebookDictation, panel = $(".snbx-voice"), c = cur;
    if (!D || !panel || !c || c.imp) return;
    panel.innerHTML = `<div class="snbx-voice-heading"><strong>Voice dictation</strong><button type="button" class="snb-ib sm" data-hide aria-label="Hide dictation">${I.x}</button></div>
      <small data-privacy>Your browser may process audio online. Bibley doesn't store the audio.</small>
      <div class="snbx-voice-row"><button type="button" class="snbx-action snbx-control fx-btn small" data-mic>Start mic</button><meter min="0" max="1" value="0" aria-label="Microphone input level" hidden></meter></div>
      <p role="status"></p><p data-partial aria-hidden="true"></p>
      <label>Review transcript<textarea class="snbx-transcript" rows="3" placeholder="Your words appear here."></textarea></label>
      <div class="snbx-voice-row"><button type="button" class="snbx-action snbx-control snbx-control-emphasis fx-btn small primary" data-add>Add to note</button><button type="button" class="snbx-action snbx-control fx-btn small" data-discard>Clear &amp; close</button></div>`;
    panel.hidden = false;
    const mic = $('[data-f="mic"]'); mic.setAttribute("aria-expanded", "true");
    $("[data-hide]", panel).onclick = () => { hideDictation(); mic.focus(); };
    voiceUnmount = D.mount(panel, c.voice, {
      phrases: BOOKS.map(b => b[1]).concat(["Melchizedek", "Gethsemane", "Nebuchadnezzar", "Mephibosheth", "Pharisees", "Sadducees", "Beatitudes"]),
      insert: text => {
        if (cur !== c || !panel.isConnected) return;
        const ta = $(".snb-ta"), d = c.voice, unchanged = ta.value === d.body;
        const at = unchanged ? Math.min(d.at, ta.value.length) : ta.value.length;
        const left = ta.value.slice(0, at), right = ta.value.slice(at);
        const before = left && !/\s$/.test(left) && !/^[,.;:!?]/.test(text) ? (unchanged ? " " : "\n\n") : "";
        const after = right && !/^[\s,.;:!?)]/.test(right) ? " " : "";
        hideDictation(true);
        ta.setSelectionRange(at, at); insertAt(before + text + after);
        if (wysOn()) focusEditor(); else if ($(".snbx-work").dataset.mode === "preview") mic.focus();
        toast("Dictation added to note");
      },
      discard: () => { hideDictation(true); mic.focus(); }
    });
    if (focus) { ($("[data-mic]", panel).disabled ? $("textarea", panel) : $("[data-mic]", panel)).focus({ preventScroll: true }); panel.scrollIntoView({ block: "nearest" }); }
  }

  const G_SYS = "You are a careful proofreader for a personal Bible-study notebook. Fix ONLY spelling, punctuation, capitalization and grammar. " +
    "Do NOT rewrite, reword, shorten or expand the author's sentences, voice or ideas. Do NOT add commentary, notes, explanations or a preamble. " +
    "Keep every line break and blank line exactly where it is. Keep all Markdown exactly as it is: # and ## headings, **bold**, *italic*, > quotes, > [!NOTE] callouts, - and 1. lists, - [ ] and - [x] checklists, --- dividers, ``` code blocks. " +
    "Capitalize Bible book names in references (john 3:16 becomes John 3:16) but never change chapter or verse numbers. " +
    "Tokens like [[Q1]] stand for quoted Bible verses: copy them unchanged, each on its own line. " +
    "Reply with the corrected text only, wrapped exactly like this: <corrected>\n...text...\n</corrected>";
  let gBusy = false;
  function gClean(out) {
    let t = String(out || "").replace(/<think>[\s\S]*?<\/think>/g, "");
    const m = t.match(/<corrected>\s*\n?([\s\S]*?)\n?\s*<\/corrected>/i) || t.match(/<corrected>\s*\n?([\s\S]*)$/i);
    if (m) t = m[1]; else t = t.replace(/^\s*(here(?:'s| is)[^\n]*|sure[^\n]*|corrected(?: text)?:?)\s*\n/i, "");
    t = t.replace(/^\s*```[a-z]*\s*\n/i, "").replace(/\n\s*```\s*$/, "");
    return t.replace(/^\n+|\s+$/g, "");
  }
  async function gAsk(text) {
    if (window.BibleySafety && window.BibleySafety.intercept(text)) throw window.BibleySafety.error();
    const user = "Proofread this text:\n<text>\n" + text + "\n</text>";
    const A = window.BibleyAI; if (!A || !A.raw) throw new Error("The AI isn't available here");
    const raw = await A.raw(G_SYS, user, { maxTokens: Math.min(480, Math.ceil(text.length / 2.6) + 120) });
    return { text: gClean(raw), by: "Bibley 3.0" };
  }
  const gOk = (a, b) => (a.match(/\[\[Q\d+\]\]/g) || []).every(q => b.includes(q)) && b.length > a.length * 0.6 && b.length < a.length * 1.5 + 40;
  function diff(a, b) {
    const A = a.split(/(\s+)/), B = b.split(/(\s+)/), n = A.length, m = B.length;
    if (n * m > 4e6) return [["-", a], ["+", b]];
    const D = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) D[i][j] = A[i] === B[j] ? D[i + 1][j + 1] + 1 : Math.max(D[i + 1][j], D[i][j + 1]);
    const out = [], push = (op, t) => { const l = out[out.length - 1]; if (l && l[0] === op) l[1] += t; else out.push([op, t]); };
    let i = 0, j = 0;
    while (i < n && j < m) { if (A[i] === B[j]) { push("=", A[i]); i++; j++; } else if (D[i + 1][j] >= D[i][j + 1]) push("-", A[i++]); else push("+", B[j++]); }
    while (i < n) push("-", A[i++]); while (j < m) push("+", B[j++]);
    return out;
  }
  async function grammar() {
    const ta = $(".snb-ta"); if (!ta || !cur || cur.imp || gBusy) return;
    if (!wysToTa() && wysOn()) ta.setSelectionRange(0, 0);
    let s = ta.selectionStart, e = ta.selectionEnd; const sel = e > s && ta.value.slice(s, e).trim();
    if (!sel) { s = 0; e = ta.value.length; }
    const orig = ta.value.slice(s, e);
    if (!orig.trim()) { toast("Write something first to check grammar"); return; }
    if (orig.length > 12000) { toast("That's a long note: select a part (up to 12,000 characters) to check", 4000); return; }
    const Q = []; const masked = orig.split("\n").map(l => /^\s*>\s*["\u201c]/.test(l) ? (Q.push(l), "[[Q" + Q.length + "]]") : l).join("\n");
    if (!masked.replace(/\[\[Q\d+\]\]/g, "").trim()) { toast("Only Bible quotes here: nothing to check"); return; }
    const btn = $('[data-a="study"]'), editing = cur; gBusy = true; if (btn) { btn.classList.add("busy"); btn.disabled = true; }
    modal("Grammar Check", `<div class="snbx-gm"><div class="snbx-gload"><span class="snbx-spin"></span>Checking grammar\u2026</div></div>`, () => {});
    const loading = $(".snbx-gm");
    try {
      const parts = [], paras = masked.split(/(\n{2,})/); let buf = "";
      paras.forEach(p => { if ((buf + p).length > 2500 && buf.trim()) { parts.push(buf); buf = ""; } buf += p; }); if (buf) parts.push(buf);
      let fixed = "", by = "";
      for (const p of parts) {
        if (!p.trim() || /^\s*(\[\[Q\d+\]\]\s*)+$/.test(p)) { fixed += p; continue; }
        const lead = p.match(/^\s*/)[0], tail = p.match(/\s*$/)[0], core = p.trim();
        const r = await gAsk(core); by = r.by;
        if (!r.text || !gOk(core, r.text)) throw new Error("The AI's answer didn't look right. Try again, or select a smaller part.");
        fixed += lead + r.text + tail;
      }
      const out = fixed.replace(/\[\[Q(\d+)\]\]/g, (x, k) => Q[k - 1] != null ? Q[k - 1] : x);
      if (!root || cur !== editing || !loading?.isConnected) return;
      gReview(orig, out, s, e, !!sel, by);
    } catch (x) {
      const msg = String(x && x.message || x);
      if (root && cur === editing && loading?.isConnected) loading.innerHTML = `<p class="snbx-gerr">${esc(/offline/i.test(msg) ? "You're offline. Grammar Fix needs the internet (or an on-device model that's already loaded)." : "Couldn't check grammar: " + msg.slice(0, 140))}</p><div class="snbx-gbtns"><button type="button" class="fx-btn small" data-g="x">Close</button></div>`, $('[data-g="x"]').onclick = closeModal;
    } finally { gBusy = false; if (btn && btn.isConnected) { btn.classList.remove("busy"); btn.disabled = false; } }
  }
  function gReview(orig, out, s, e, isSel, by) {
    const same = out.replace(/\s+$/, "") === orig.replace(/\s+$/, "");
    const box = $(".snbx-gm"); if (!box) return;
    if (same) { box.innerHTML = `<div class="snbx-gok">${I.tick}<b>Looks great \u2014 no grammar issues found!</b><span>${isSel ? "Checked your selection" : "Checked the whole note"} \u00b7 ${esc(by)}</span></div><div class="snbx-gbtns"><button type="button" class="fx-btn small primary" data-g="x">Done</button></div>`; $('[data-g="x"]').onclick = closeModal; return; }
    const d = diff(orig, out), n = d.filter(x => x[0] === "+").length || d.filter(x => x[0] === "-").length;
    const view = v => v === "orig" ? esc(orig) : v === "fixed" ? esc(out) : d.map(([op, t]) => op === "=" ? esc(t) : op === "+" ? `<ins>${esc(t)}</ins>` : `<del>${esc(t)}</del>`).join("");
    box.innerHTML = `<div class="snbx-gsum"><b>${n} change${n === 1 ? "" : "s"} suggested</b><span>${isSel ? "Your selection" : "Whole note"} \u00b7 ${esc(by)} \u00b7 Bible quotes left as they are</span></div>
      <div class="snbx-seg snbx-gtabs fx-seg" role="tablist">${[["diff", "Changes"], ["fixed", "Corrected"], ["orig", "Original"]].map(([k, l], i) => `<button type="button" class="${i ? "" : "on"}" data-gv="${k}">${l}</button>`).join("")}</div>
      <div class="snbx-gtext">${view("diff")}</div>
      <div class="snbx-gbtns"><button type="button" class="fx-btn small" data-g="no">Discard</button><button type="button" class="fx-btn small primary" data-g="ok">${I.tick}Apply Changes</button></div>`;
    box.querySelectorAll("[data-gv]").forEach(b => b.onclick = () => { box.querySelectorAll("[data-gv]").forEach(x => x.classList.toggle("on", x === b)); $(".snbx-gtext", box).innerHTML = view(b.dataset.gv); });
    $('[data-g="no"]', box).onclick = () => { closeModal(); toast("Kept your note as it was"); };
    $('[data-g="ok"]', box).onclick = () => {
      const ta = $(".snb-ta"); if (!ta) return closeModal();
      if (ta.value.slice(s, e) !== orig) { toast("The note changed while checking: run Grammar again"); return closeModal(); }
      snap(); ta.setRangeText(out, s, e, "select"); if (!isSel) ta.setSelectionRange(0, 0); snap(); dirty(); refresh(true); closeModal();
      toast(n + " change" + (n === 1 ? "" : "s") + " applied \u00b7 Undo reverts them", 3500);
    };
  }
  const WH = () => window.BibleyWriteHelp;

  function caretMd() { const ta = $(".snb-ta"); if (!ta) return null; wysToTa(); return { md: ta.value, s: ta.selectionStart, e: ta.selectionEnd }; }
  function insertBlockAt(pos, md) { const ta = $(".snb-ta"); if (!ta || !cur || cur.imp) return; ta.focus(); ta.setSelectionRange(pos, pos); insertAt(md, true); }
  function noteFeedback() {
    const w = WH(); if (!w || !cur || cur.imp) { if (!w) toast("Still loading"); return; }
    const c = caretMd(); if (!c) return; const sel = c.e > c.s && c.md.slice(c.s, c.e).trim();
    w.feedback({ where: "notebook", getText: () => ({ text: sel ? c.md.slice(c.s, c.e) : c.md, title: ($(".snb-tin") || {}).value || "", sel: !!sel }),
      onInsert: md => { const ta = $(".snb-ta"); if (ta) insertBlockAt(ta.value.replace(/\s+$/, "").length, md); } });
  }
  function noteProverb() {
    const w = WH(); if (!w || !cur || cur.imp) { if (!w) toast("Still loading"); return; }
    const c = caretMd(); if (!c) return; const p = w.paragraphAt(c.md, c.s, c.e), md0 = c.md;
    w.proverb({ getText: () => p, onInsert: md => { const ta = $(".snb-ta"); if (!ta) return; insertBlockAt(ta.value === md0 ? p.end : ta.value.replace(/\s+$/, "").length, md); } });
  }
  function postNote() {
    const W = window.BibleyWritings; if (!W) { toast("Writings is still loading"); return; }
    const it = curItem(); if (!it || cur.imp || cur.saveError) return;
    if (!it.id) { toast("Write something first, then Post"); return; }
    W.postFromNote({ id: it.id, title: it.title, body: it.body });
  }
  function modal(title, html, wire, opts = {}) {
    const m = $(".snbx-modal");
    if (m.hidden) modalFocus = opts.anchor || document.activeElement;
    const anchor = opts.anchor && matchMedia("(min-width: 840px)").matches, r = anchor && root.getBoundingClientRect(), a = anchor && opts.anchor.getBoundingClientRect();
    m.classList.toggle("anchored", !!anchor); m.classList.toggle("note-settings", !!opts.panel);
    if (anchor) { m.style.setProperty("--menu-right", Math.max(12,r.right-a.right)+"px"); m.style.setProperty("--menu-top", Math.max(12,a.bottom-r.top+6)+"px"); }
    m.inert = false;
    m.innerHTML = `<div class="snbx-mbox" role="dialog" aria-modal="true" aria-labelledby="snbx-dialog-title"><div class="snbx-mh"><h2 id="snbx-dialog-title">${esc(title)}</h2><button type="button" class="snb-ib" data-a="mx" aria-label="Close dialog">${I.x}</button></div><div class="snbx-mb"></div></div>`;
    m.hidden = false; $(".snbx-mb", m).append(h(html)); $('[data-a="mx"]', m).onclick = () => closeModal(); m.onclick = e => { if (e.target === m) closeModal(); };
    syncLayout(); wire($(".snbx-mb", m));
    focusHere($(".snbx-mb input:not([type=hidden])", m) || (anchor && firstFocus($(".snbx-mb", m))) || $('[data-a="mx"]', m));
  }
  function closeModal(restore = true) {
    const m = root && $(".snbx-modal"); if (!m) return;
    m.hidden = true; m.innerHTML = ""; syncLayout();
    if (restore && !focusHere(modalFocus)) focusHere($("[data-hub=library]")); modalFocus = null;
  }

  const mdOf = it => { const lines = ["# " + (it.title || "Untitled"), "", "_" + bookName(it.nb) + " \u00b7 " + fmtDate(it.updated || Date.now()) + "_", ""];
    if (it.verseText && it.ref0) lines.push(`> "${it.verseText}" \u2014 ${refLabel(it.ref0)}`, "");
    lines.push(String(it.body || "").trim().replace(NL_RX, (m, r, l) => "[[" + resolveLink(r, l).title.replace(/[\[\]|]/g, " ") + "]]")); if (it.tags && it.tags.length) lines.push("", it.tags.map(t => "#" + t).join(" ")); return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n"; };
  const fileName = (t, ext) => (String(t || "note").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "note") + "." + ext;
  function download(name, text, type) {
    try { const u = URL.createObjectURL(new Blob([text], { type: (type || "text/plain") + ";charset=utf-8" })); const a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast("Saved " + name); }
    catch { copy(text); }
  }
  const curItem = () => { if (!cur) return null; commit(); const n = cur.n; return Object.assign({}, n, { body: bodyNow(), title: ($(".snb-tin") || {}).value || n.title }); };
  function printHtml(title, html) {
    let el = document.getElementById("snbx-print"); if (el) el.remove();
    el = h(`<div id="snbx-print"><h1>${esc(title)}</h1>${html}<p class="snbx-pf">Bibley Study Notebook \u00b7 ${esc(today())}</p></div>`); document.body.appendChild(el);
    document.documentElement.classList.add("snbx-printing");
    const done = () => { document.documentElement.classList.remove("snbx-printing"); el.remove(); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); setTimeout(() => { try { window.print(); } catch {} setTimeout(done, 1500); }, 60);
  }
  const noteHtml = it => `<div class="snbx-pm">${esc(bookName(it.nb))} \u00b7 ${esc(fmtDate(it.updated || Date.now()))}</div>${it.verseText ? `<blockquote class="snb-bq">${esc(it.verseText)}</blockquote>` : ""}<div class="snb-body">${render(it.body)}</div>`;
  function moreMenu(panel = false, anchor = null) {
    const it = curItem(); if (!it) return; const listNow = filtered().filter(n => !n.lock && !n.trash), lt = listTitle();
    const nbMd = () => ["# " + lt, ""].concat(listNow.map(x => mdOf(x).replace(/^# /, "## "))).join("\n---\n\n");
    const B = (a, ic, l) => `<button type="button" class="snbx-mi" data-m="${a}">${ic}<span>${l}</span></button>`;
    const nbs = books();
    const w = WH(), prefs = w?.prefs();
    const post = window.BibleyWritings && it.id && window.BibleyWritings.postedFor(it.id) ? "Update post in Writings" : "Post to Writings";
    const group = (title, html, extra = "") => html ? `<section class="snbx-menu-group ${extra}"><h3 class="snbx-mt">${title}</h3>${html}</section>` : "";
    const actions = B("pin", I.pin, cur.n.pinned ? "Unpin note" : "Pin note") + B("focus", I.focus, "Focus mode") + (cur.imp ? "" : B("mic", I.mic, "Voice dictation") + B("tpl", I.plus, "New note from a template"));
    const writing = cur.imp ? "" : B("grammar", I.spark, "Check spelling and grammar") + (prefs?.helper ? B("fb", w.icons.feedback, "Get feedback") : "") + (prefs?.proverb ? B("pv", w.icons.proverb, "Proverb maker") : "") + (it.lock ? "" : B("post", I.share, post));
    const move = cur.imp ? "" : `<label class="snbx-move-label" for="snbx-move">Move to notebook</label><select id="snbx-move" class="fx-input"><option value="">No notebook</option>${nbs.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join("")}</select>`;
    const exporting = B("md", I.dl, "Export as Markdown (.md)") + B("txt", I.dl, "Export as text (.txt)") + B("copy", I.copy, "Copy formatted text") + B("print", I.print, "Print / Save as PDF") + B("share", I.share, "Share") + B("word", I.dl, "Export to Word (.docx)") + B("card", I.share, "Share as verse card image");
    const collection = `<p class="snbx-menu-meta">${esc(lt)} · ${listNow.length} ${listNow.length === 1 ? "note" : "notes"}</p>` + B("nbmd", I.dl, "Export notebook as Markdown") + B("nbtxt", I.dl, "Export notebook as text") + B("nbprint", I.print, "Print notebook");
    const utilities = (cur.imp ? "" : B("find", I.search, "Find and replace") + B("duplicate", I.copy, "Duplicate note")) + B("speak", I.quote, speech ? "Stop reading aloud" : "Read note aloud") + B("toc", I.list, "Table of contents");
    const arrange = cur.imp ? "" : B("label", I.tag, "Color label") + (!it.shared && it.id ? B("lock", I.book, it.lock ? "Remove passcode lock" : "Lock with a passcode") : "") + B("archive", I.book, "Archive note");
    const appearance = `<div class="snbx-seg snbx-mpaper fx-seg" role="group" aria-label="Paper appearance">${PAPERS.map(([k, l]) => `<button type="button" class="${paper() === k ? "on" : ""}" aria-pressed="${paper() === k}" data-paper="${k}">${l.replace("Warm ", "").replace(" Paper", "")}</button>`).join("")}</div>`;
    modal(panel ? "This note" : "Note actions", `<div class="snbx-menu snbx-note-menu">
      ${panel ? group("Note actions", actions) : `<button type="button" class="snbx-mi snbx-show-settings" data-m="settings">${I.paper}<span>This note</span>${I.chev}</button>`}
      ${group("Writing tools", writing)}${group("Note tools", utilities)}${group("Organization", move + arrange)}${group("Export &amp; sharing", exporting)}
      ${group("Notebook export", collection)}${group("Appearance", appearance)}${cur.imp ? "" : group("Destructive actions", B("del", I.trash, "Move to Trash"), "danger")}
      </div>`, b => {
      b.querySelectorAll("[data-paper]").forEach(x => x.onclick = () => { setPaper(x.dataset.paper); b.querySelectorAll("[data-paper]").forEach(y => y.classList.toggle("on", y === x)); });
      const select = $("#snbx-move", b), current = $(".snb-nbsel");
      if (select && current) { select.value = current.value; select.onchange = () => { current.value = select.value; dirty(); finishSave(); if (!cur?.saveError) { closeModal(); toast("Moved to " + bookName(select.value)); } else closeModal(false); }; }
      b.querySelectorAll("[data-m]").forEach(x => x.onclick = async () => { const a = x.dataset.m;
        if (a === "settings") { moreMenu(true); return; }
        closeModal();
        if (a === "grammar") grammar();
        if (a === "fb") noteFeedback();
        if (a === "pv") noteProverb();
        if (a === "mic") { if (!voiceUnmount) dictate(); else focusHere($(".snbx-voice textarea")); }
        if (a === "pin") togglePin();
        if (a === "focus") toggleFocus(true);
        if (a === "tpl") pickTemplate(null);
        if (a === "post") postNote();
        if (a === "md") download(fileName(it.title, "md"), mdOf(it), "text/markdown");
        if (a === "txt") download(fileName(it.title, "txt"), noteText(it), "text/plain");
        if (a === "copy") copy(noteText(it));
        if (a === "share") shareText(it.title || "Note", noteText(it));
        if (a === "print") printHtml(it.title || "Untitled", noteHtml(it));
        if (a === "nbmd") listNow.length ? download(fileName(lt, "md"), nbMd(), "text/markdown") : toast("No notes to export");
        if (a === "nbtxt") listNow.length ? download(fileName(lt, "txt"), [lt.toUpperCase(), ""].concat(listNow.map(noteText).join("\n\n\u2014\u2014\u2014\n\n")).join("\n"), "text/plain") : toast("No notes to export");
        if (a === "nbprint") listNow.length ? printHtml(lt, listNow.map(x => `<h2>${esc(x.title || "Untitled")}</h2>` + noteHtml(x)).join("<hr>")) : toast("No notes to print");
        if (a === "word") wordNote(it);
        if (a === "card") imageNote(it);
        if (a === "find") findReplace();
        if (a === "toc") noteContents(it);
        if (a === "speak") readNote(it);
        if (a === "duplicate") duplicateNote(it);
        if (a === "label") labelNote(it);
        if (a === "lock") lockAction(it);
        if (a === "archive") changeNote(it, { archive: true }, "Note archived", true);
        if (a === "del" && await bConfirm("You can restore it from Trash.", { title: "Move this note to Trash?", okLabel: "Move to Trash", danger: true })) changeNote(it, { trash: true, trashedAt: Date.now() }, "Note moved to Trash", true);
      }); }, { anchor, panel });
  }

  function changeNote(it, fields, msg, leave) {
    if (!root || !cur || cur.n.id !== it.id || !flushDraft()) return;
    if (!it.id) {
      if (leave) { cur.gone = true; backToNotes(); toast("Empty draft discarded"); }
      else toast("Write something first");
      return;
    }
    const n = own().find(n => n.id === it.id); if (!n) return;
    Object.assign(n, fields, { updated: Date.now() });
    if (!saveNote(n)) return;
    const words = cur.n.body; Object.assign(cur.n, n); if (n.lock && n.lock.v === 2) cur.n.body = words;
    if (leave) { cur.gone = true; backToNotes(); }
    else drawEditor();
    drawSide(); drawItems(); toast(msg);
  }
  function restorePrompt(it) {
    modal(it.trash ? "Restore from Trash" : "Restore from Archive", `<div class="snb-form"><p>${esc(it.title || "Untitled")}</p>${it.trash ? `<p class="snb-hint">${daysLeft(it)} ${daysLeft(it) === 1 ? "day" : "days"} left before it is deleted for good.</p>` : ""}<button type="button" class="fx-btn primary" data-r="restore">Restore note</button>${it.trash ? '<button type="button" class="fx-btn danger" data-r="forever">Delete forever</button>' : ""}</div>`, el => {
      $("[data-r=restore]", el).onclick = () => {
        if (!restoreNote(it.id)) return;
        closeModal(); drawSide(); drawList(); toast("Note restored to All Notes");
      };
      const fe = $("[data-r=forever]", el); if (fe) fe.onclick = async () => {
        closeModal(false);
        if (!await bConfirm("This can't be undone.", { title: "Delete this note forever?", okLabel: "Delete forever", danger: true })) return;
        if (purgeNotes([it.id])) { drawSide(); drawList(); toast("Note deleted forever"); }
      };
    });
  }
  function restoreNote(id) { const n = own().find(n => n.id === id); if (!n) return false; Object.assign(n, { archive: false, trash: false, updated: Date.now() }); delete n.trashedAt; return saveNote(n); }
  function duplicateNote(it) {
    if (!flushDraft() || !it.id) { toast("Write something first"); return; }
    const now = Date.now(), n = { id: uid("sn_"), nb: it.nb, title: ((it.title || "Untitled").slice(0, 93)) + " (copy)", body: it.body,
      tags: it.tags.slice(), color: it.color, pinned: false, tpl: it.tpl, created: now, updated: now };
    if (it.lock && it.lock.v === 2) {
      const key = lockKeys.get(it.id); if (!key) { toast("Unlock the note first"); return; }
      const words = cur && cur.n.id === it.id ? cur.n.body : it.body;
      sealBody(key, words, it.lock.salt, n.id).then(lock => { n.body = ""; n.lock = lock; if (saveNote(n)) { lockKeys.set(n.id, key); drawSide(); openNote(n.id, false, { key, body: words }); toast("Note duplicated"); } }).catch(() => toast("Couldn't copy the locked note"));
      return;
    }
    if (it.lock) n.lock = it.lock;
    if (saveNote(n)) { drawSide(); openNote(n.id, false, !!n.lock); toast("Note duplicated"); }
  }
  function labelNote(it) {
    modal("Color label", `<div class="snbx-picks"><button type="button" class="fx-btn small" data-color="">No label</button>${COLORS.map(([k,v]) => `<button type="button" class="fx-btn small" data-color="${k}"><i class="snb-dot" style="background:${v}"></i>${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div>`, el => {
      el.querySelectorAll("[data-color]").forEach(b => b.onclick = () => { closeModal(); changeNote(it, { color: b.dataset.color }, b.dataset.color ? "Color label set" : "Color label removed"); });
    });
  }
  async function passVerifier(pin, salt) {
    const c = window.crypto.subtle, enc = new TextEncoder();
    const key = await c.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
    const bytes = await c.deriveBits({ name: "PBKDF2", salt: enc.encode(salt), iterations: 220000, hash: "SHA-256" }, key, 256);
    return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
  }
  // 2026-12-25 passcode lock v2: the note is encrypted on this device (PBKDF2-SHA-256 310,000 rounds -> AES-GCM 256, the note id as
  // associated data). Only { salt, iv, ct } is stored and synced; the body field stays empty. lock.links keeps the ids of the notes it
  // links to (ids only, no words) so "Linked from" can list a locked note by its title. A forgotten passcode can't be recovered.
  const LOCK_ITER = 310000, lockKeys = new Map(), sealing = new Map();
  const b64 = u8 => { let t = ""; for (let i = 0; i < u8.length; i += 0x8000) t += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(t); };
  const unb64 = t => Uint8Array.from(atob(t), ch => ch.charCodeAt(0));
  async function lockKey(pin, salt) {
    const c = crypto.subtle, base = await c.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
    return c.deriveKey({ name: "PBKDF2", salt: unb64(salt), iterations: LOCK_ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function sealBody(key, body, salt, id) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(String(id)) }, key, new TextEncoder().encode(JSON.stringify({ body: String(body || "") })));
    return { v: 2, kdf: "PBKDF2-SHA256", iter: LOCK_ITER, salt, iv: b64(iv), ct: b64(new Uint8Array(ct)), links: linkIds(body) };
  }
  async function openBody(key, lock, id) {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(lock.iv), additionalData: new TextEncoder().encode(String(id)) }, key, unb64(lock.ct));
    return String(JSON.parse(new TextDecoder().decode(pt)).body || "");
  }
  function queueSeal(id, key, words) {
    const seq = (sealing.get(id) || 0) + 1; sealing.set(id, seq);
    const lk = own().find(x => x.id === id)?.lock; if (!lk || lk.v !== 2) return;
    sealBody(key, words, lk.salt, id).then(lock => {
      if (sealing.get(id) !== seq) return;
      const all = own(), n = all.find(x => x.id === id); if (!n || !n.lock || n.lock.v !== 2) return;
      n.lock = lock; n.body = ""; n.updated = Math.max(Date.now(), (n.updated || 0) + 1);
      if (wr(KT, all) && cur && cur.n.id === id) { cur.n.lock = lock; cur.n.updated = n.updated; }
    }).catch(() => toast("Couldn't encrypt the note"));
  }
  function unlockOpen(it, r) {
    if (r.upgrade) { // a note locked before encryption: seal it now, then open
      sealBody(r.key, r.body, r.salt, it.id).then(lock => { const n = own().find(x => x.id === it.id); if (!n) return; n.lock = lock; n.body = ""; n.updated = Date.now(); if (saveNote(n)) { drawItems(); openNote(it.id, false, { key: r.key, body: r.body }); } }).catch(() => toast("Couldn't encrypt the note"));
      return;
    }
    openNote(it.id, false, r);
  }
  function lockAction(it) {
    if (!it.lock) {
      passcodeBox(it, true, async r => {
        if (!flushDraft() || !cur || cur.n.id !== it.id) return;
        try { const words = cur.n.body || ""; const lock = await sealBody(r.key, words, r.salt, it.id); lockKeys.delete(it.id); changeNote(it, { lock, body: "" }, "Note locked and encrypted", true); }
        catch { toast("Couldn't encrypt the note"); }
      });
      return;
    }
    passcodeBox(it, false, r => {
      if (!flushDraft() || !cur || cur.n.id !== it.id) return;
      const words = cur.n.body || r.body || ""; lockKeys.delete(it.id); sealing.delete(it.id);
      changeNote(it, { lock: null, body: words }, "Passcode removed");
    });
  }
  function passcodeBox(it, setting, go) {
    if (!window.crypto?.subtle) { toast("Passcode lock needs a secure app connection"); return; }
    modal(setting ? "Lock with a passcode" : "Enter note passcode", `<form class="snb-form"><p class="snb-hint">${setting ? "Bibley encrypts this note on your device with your passcode. Only the encrypted text is saved and synced; the title stays visible. <b>If you forget the passcode, the note can't be recovered</b>, not even by Bibley. Locked notes can't be shared live." : esc(it.title || "Untitled")}</p><label>Passcode<input class="fx-input" name="pin" type="password" required minlength="4" maxlength="80" autocomplete="${setting ? "new-password" : "current-password"}"></label>${setting ? '<label>Confirm passcode<input class="fx-input" name="again" type="password" required minlength="4" maxlength="80" autocomplete="new-password"></label>' : ""}<p class="snb-hint" role="status"></p><button class="fx-btn primary">${setting ? "Lock note" : "Continue"}</button></form>`, el => {
      const form = $("form", el), btn = $("button", form), label = $("[role=status]", form);
      form.onsubmit = async e => {
        e.preventDefault(); const pin = form.elements.pin.value;
        if (setting && pin !== form.elements.again.value) { label.textContent = "The passcodes don't match."; return; }
        btn.disabled = true; label.textContent = setting ? "Encrypting…" : "Checking…";
        const newSalt = () => b64(crypto.getRandomValues(new Uint8Array(16)));
        try {
          if (setting) { const salt = newSalt(), key = await lockKey(pin, salt); if (!form.isConnected) return; closeModal(); go({ key, salt }); return; }
          if (it.lock.v === 2) {
            const key = await lockKey(pin, it.lock.salt); let body;
            try { body = await openBody(key, it.lock, it.id); } catch { if (form.isConnected) { label.textContent = "Incorrect passcode."; form.elements.pin.select(); } return; }
            if (!form.isConnected) return; closeModal(); go({ key, body }); return;
          }
          const hash = await passVerifier(pin, it.lock.salt);
          if (!form.isConnected) return;
          if (hash !== it.lock.hash) { label.textContent = "Incorrect passcode."; form.elements.pin.select(); return; }
          const salt = newSalt(), key = await lockKey(pin, salt);
          closeModal(); go({ key, salt, body: it.body || "", upgrade: true });
        } catch { if (form.isConnected) label.textContent = "Passcode check failed on this device."; }
        finally { if (form.isConnected) btn.disabled = false; }
      };
    });
  }
  function paintBulk() {
    const el = $(".snbx-bulk"); if (!el || !selecting) return;
    el.innerHTML = `<span role="status">${selected.size} selected</span>${[["move","Move"],["tag","Tag"],["trash","Trash"]].map(([a,l]) => `<button class="fx-btn small" type="button" data-bulk="${a}"${selected.size ? "" : " disabled"}>${l}</button>`).join("")}`;
    el.querySelectorAll("[data-bulk]").forEach(b => b.onclick = () => bulkNotes(b.dataset.bulk));
  }
  async function bulkNotes(action) {
    const ids = new Set(selected), n = ids.size; if (!n || !flushDraft()) return;
    const update = patch => {
      const all = own(); let count = 0;
      for (const x of all) if (ids.has(x.id) && !x.trash && !x.archive && !x.lock) { patch(x); x.updated = Date.now(); count++; }
      if (count && wr(KT, all)) {
        const live = all.find(x => x.id === cur?.n.id && ids.has(x.id));
        if (live?.trash) { cur.gone = true; backToNotes(); }
        else if (live) { Object.assign(cur.n, live); drawEditor(); }
        selected.clear(); selecting = false; closeModal(); drawSide(); drawList(); toast(`${count} ${count === 1 ? "note" : "notes"} updated`);
      }
    };
    if (action === "trash") { if (await bConfirm("You can restore them from Trash.", { title: `Move ${n} ${n === 1 ? "note" : "notes"} to Trash?`, okLabel: "Move to Trash", danger: true })) update(x => { x.trash = true; x.trashedAt = Date.now(); }); return; }
    modal(action === "move" ? "Move selected notes" : "Tag selected notes", `<form class="snb-form">${action === "move" ? `<label>Notebook<select class="fx-input" name="val"><option value="">No notebook</option>${books().map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join("")}</select></label>` : '<label>Add tags (comma-separated)<input class="fx-input" name="val" required maxlength="160"></label>'}<button class="fx-btn primary">${action === "move" ? "Move notes" : "Add tags"}</button></form>`, el => {
      const form = $("form", el); form.onsubmit = e => {
        e.preventDefault(); const value = form.elements.val.value;
        update(x => { if (action === "move") x.nb = value; else x.tags = [...new Set((x.tags || []).concat(value.split(",").map(t => t.trim().replace(/^#/, "").toLowerCase()).filter(Boolean)))].slice(0, 12); });
      };
    });
  }
  function importNoteFile() {
    const wrap = root; if (!flushDraft()) return;
    const nb = books().find(b => b.id === st.nb)?.id || ensureDefault()[0]?.id || "";
    modal("Import a note", `<form class="snb-form"><label>Markdown or text file<input class="fx-input" type="file" name="file" required accept=".md,.txt,text/markdown,text/plain"></label><p class="snb-hint" role="status">Choose a UTF-8 .md or .txt file (up to 1 MB).</p><button class="fx-btn primary">Import note</button></form>`, el => {
      const form = $("form", el), msg = $("[role=status]", form);
      form.onsubmit = async e => {
        e.preventDefault(); const file = form.elements.file.files[0];
        if (!file || !/\.(md|txt)$/i.test(file.name) || file.size > 1048576) { msg.textContent = "Choose a .md or .txt file under 1 MB."; return; }
        const btn = $("button", form); btn.disabled = true;
        try {
          const t = (await file.text()).replace(/\r\n?/g,"\n"), now = Date.now();
          if (root !== wrap || !form.isConnected) return;
          const n = { id: uid("sn_"), nb, title: file.name.replace(/\.(md|txt)$/i, "").slice(0,100), body: t, tags: [], tpl: "blank", created: now, updated: now };
          if (saveNote(n)) { closeModal(); st.tab = "notes"; st.nb = "all"; st.q = ""; st.tag = null; drawSide(); drawList(); openNote(n.id); toast("Note imported"); }
        } catch { if (form.isConnected) msg.textContent = "Could not read this file."; }
        finally { btn.disabled = false; }
      };
    });
  }
  const canReorder = it => !selecting && sortMode() === "manual" && !st.q && !st.tag && st.nb !== "pinned" && it.src === "new" && !it.trash && !it.archive;
  function wireReorder(handle, card, it, list) {
    const notes = list.filter(canReorder), at = notes.indexOf(it);
    const move = i => {
      if (i < 0 || i >= notes.length || at === i || !flushDraft()) return;
      const local = own(), order = local.filter(n => !n.trash && !n.archive).sort((a,b) => (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER) || b.updated - a.updated);
      const from = order.findIndex(n => n.id === it.id), to = order.findIndex(n => n.id === notes[i].id);
      if (from < 0 || to < 0) return;
      order.splice(to, 0, order.splice(from, 1)[0]);
      const now = Date.now(); order.forEach((x,j) => { if (x.rank !== j) { x.rank = j; x.updated = now; } });
      if (wr(KT, local)) {
        if (cur?.n.id) { const n = local.find(n => n.id === cur.n.id); if (n) Object.assign(cur.n, { rank: n.rank, updated: n.updated }); }
        drawItems(); const target = [...root.querySelectorAll(".snb-card")].find(c => c.dataset.id === it.id); focusHere(target?.querySelector(".snbx-reorder")); toast("Note reordered");
      }
    };
    handle.onclick = () => {
      if (dragging) return;
      modal("Reorder note", `<div class="snbx-picks"><button type="button" class="fx-btn small" data-step="-1"${at > 0 ? "" : " disabled"}>Move up</button><button type="button" class="fx-btn small" data-step="1"${at < notes.length - 1 ? "" : " disabled"}>Move down</button></div>`, el => {
        el.querySelectorAll("[data-step]").forEach(b => b.onclick = () => { closeModal(); move(at + Number(b.dataset.step)); });
      });
    };
    handle.onpointerdown = e => { if (e.button !== 0) return; dragging = { x: e.clientX, y: e.clientY, id: e.pointerId, target: null, moved: false }; handle.setPointerCapture(e.pointerId); };
    handle.onpointermove = e => {
      if (e.pointerId !== dragging?.id || !handle.hasPointerCapture(e.pointerId)) return;
      if (Math.hypot(e.clientX - dragging.x, e.clientY - dragging.y) > 7) dragging.moved = true;
      if (!dragging.moved) return;
      dragging.target?.classList.remove("snbx-drop-target");
      const hit = document.elementFromPoint(e.clientX,e.clientY)?.closest(".snb-card");
      dragging.target = hit && hit !== card && hit.querySelector(".snbx-reorder") ? hit : null;
      dragging.target?.classList.add("snbx-drop-target");
    };
    const end = e => {
      if (e.pointerId !== dragging?.id) return;
      const d = dragging;
      d.target?.classList.remove("snbx-drop-target");
      if (d.moved && e.type === "pointerup") { if (d.target) move(notes.findIndex(n => n.id === d.target.dataset.id)); setTimeout(() => { if (dragging === d) dragging = null; }, 80); }
      else dragging = null;
    };
    handle.onpointerup = end; handle.onpointercancel = end; handle.onlostpointercapture = e => { if (dragging?.id === e.pointerId && !dragging.moved) end(e); };
  }

  function findReplace() {
    const c = cur, ta = $(".snb-ta"); if (!ta) return;
    modal("Find and replace", `<form class="snb-form"><label>Find in note<input class="fx-input" name="find" type="text" required></label><label>Replace with<input class="fx-input" name="replace" type="text"></label><label><input name="exact" type="checkbox"> Match case</label><p class="snb-hint" role="status"></p><div class="snbx-picks"><button type="button" class="fx-btn small" data-fnext>Find next</button><button type="submit" class="fx-btn primary small">Replace all</button></div></form>`, el => {
      const form = $("form", el), msg = $("[role=status]", form);
      const hits = () => {
        const query = form.elements.find.value; if (!query) return [];
        const hidden = [...ta.value.matchAll(/<\/?(?:u|color|size|hl|font)(?::[a-z]+)?>|\]\([^\s)]+\)|\[\[[^\[\]\n|]+\|?/g)].map(m => [m.index, m.index + m[0].length]);
        const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), form.elements.exact.checked ? "gu" : "giu");
        return [...ta.value.matchAll(re)].filter(m => !hidden.some(([s,e]) => m.index < e && m.index + m[0].length > s));
      };
      const count = () => { const n = hits().length; msg.textContent = form.elements.find.value ? `${n} ${n === 1 ? "match" : "matches"}` : ""; };
      form.oninput = count;
      $("[data-fnext]", form).onclick = () => {
        const found = hits(); if (!found.length) { count(); return; }
        const m = found.find(m => m.index >= (c.findEnd || 0)) || found[0];
        c.findEnd = m.index + m[0].length; closeModal(false);
        if ($( ".snbx-work").dataset.mode === "preview") setEditorMode("write");
        if (wysOn()) wys.setMd(ta.value, m.index, c.findEnd); else { ta.focus(); ta.setSelectionRange(m.index, c.findEnd); }
      };
      form.onsubmit = e => {
        e.preventDefault(); const found = hits(); if (cur !== c || !found.length) { count(); return; }
        const val = form.elements.replace.value; let at = 0, out = "";
        for (const m of found) { out += ta.value.slice(at,m.index) + val; at = m.index + m[0].length; }
        closeModal(false); snap(); ta.value = out + ta.value.slice(at); ta.setSelectionRange(0,0); c.findEnd = 0;
        snap(); dirty(); refresh(true); focusEditor(); toast(`${found.length} ${found.length === 1 ? "match" : "matches"} replaced`);
      };
    });
  }
  function noteContents(it) {
    const heads = []; let fenced = false;
    String(it.body || "").split("\n").forEach(l => { if (/^\s*```/.test(l)) { fenced = !fenced; return; } if (fenced) return; const m = /^(#{1,3})\s+(.+)/.exec(l); if (m) heads.push([m[1].length, MDE().stripInline(m[2])]); });
    modal("Table of contents", `<div>${heads.length ? heads.map(([level, title], i) => `<button type="button" class="snbx-mi snbx-toc-line" style="--toc-level:${level}" data-toc-id="${i}">${esc(title)}</button>`).join("") : '<p class="snb-hint">Add a Heading 1, 2 or 3 to see it here.</p>'}</div>`, el => {
      el.querySelectorAll("[data-toc-id]").forEach(b => b.onclick = () => {
        const i = Number(b.dataset.tocId); closeModal(false);
        if (!cur.imp) setEditorMode("preview"); else preview();
        const target = $(".snbx-pv").querySelectorAll("h2,h3,h4")[i];
        if (target) { target.tabIndex = -1; focusHere(target); target.scrollIntoView({block:"start"}); }
      });
    });
  }
  let speech = null;
  function stopSpeech() {
    if (!speech) return;
    const run = speech; speech = null;
    if (run.voice) run.voice.stop(); else if (run.device) window.speechSynthesis?.cancel();
  }
  async function readNote(it) {
    if (speech) { stopSpeech(); toast("Stopped reading"); return; }
    const text = [it.title, plain(it.body)].filter(Boolean).join(". ").trim(); if (!text) { toast("This note is empty"); return; }
    const run = speech = {}, v = window.BibleyVoice;
    const finish = () => { if (speech === run) speech = null; };
    const device = () => {
      if (speech !== run) return;
      const ss = window.speechSynthesis;
      if (!ss || !window.SpeechSynthesisUtterance) { finish(); toast("No read-aloud voice is available here"); return; }
      run.device = true; ss.cancel();
      const parts = []; let rest = text;
      while (rest.length > 230) { const cut = Math.max(rest.lastIndexOf(" ", 230), 80); parts.push(rest.slice(0,cut)); rest = rest.slice(cut).trimStart(); }
      if (rest) parts.push(rest);
      const next = i => {
        if (speech !== run) return; if (i === parts.length) { finish(); return; }
        const u = new SpeechSynthesisUtterance(parts[i]);
        let voices = ss.getVoices(), local = voices.find(x => x.localService && /^en/i.test(x.lang)) || voices.find(x => x.localService);
        if (local) u.voice = local; else if (voices.length) { finish(); toast("No on-device voice is available here"); return; }
        u.onend = () => next(i + 1); u.onerror = () => { if (speech === run) { finish(); toast("Couldn't read the note aloud"); } }; ss.speak(u);
      };
      next(0);
    };
    if (v?.useNatural() && (v.state().state === "ready" || v.state().cached === true)) { run.voice = v; v.read([{text}], { onEnd: finish, onFail: () => { run.voice = null; device(); } }); }
    else device();
    if (speech === run) toast("Reading note aloud");
  }
  function saveFileBlob(name, blob) {
    const u = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
    toast("Saved " + name);
  }
  function imageNote(it) {
    const title = it.title || "Study note", text = plain(it.body).trim(), refs = findRefs(it.body);
    if (!text) { toast("This note is empty"); return; }
    const canvas = document.createElement("canvas"); canvas.width = 1080;
    const ctx = canvas.getContext("2d"); if (!ctx) { toast("Image export is unavailable here"); return; }
    const wrap = (value,font) => {
      ctx.font = font; const out = [];
      for (const p of value.split("\n")) {
        let l = "";
        for (const w of p.trim().split(/\s+/)) {
          if (l && ctx.measureText(l + " " + w).width > 894) { out.push(l); l = ""; }
          let word = w; while (ctx.measureText(word).width > 894) { let j = 1; while (j < word.length && ctx.measureText(word.slice(0,j+1)).width < 894) j++; out.push(word.slice(0,j)); word = word.slice(j); }
          l += (l ? " " : "") + word;
        }
        out.push(l);
      }
      return out;
    };
    const heading = wrap(title, "bold 62px Georgia"), lines = wrap(text.slice(0,2500), "42px Georgia");
    if (lines.length > 24 || text.length > 2500) lines.splice(23, lines.length, "… (excerpt)");
    canvas.height = Math.max(760, 310 + heading.length * 75 + lines.length * 58);
    ctx.fillStyle = "#1d2437"; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.strokeStyle = "#c9a867"; ctx.lineWidth = 2; ctx.strokeRect(38,38,1004,canvas.height-76);
    ctx.fillStyle = "#c9a867"; ctx.font = "26px system-ui"; ctx.fillText("BIBLEY STUDY NOTE", 92, 116);
    let y = 208; ctx.font = "bold 62px Georgia"; heading.forEach(x => { ctx.fillText(x,92,y); y += 75; });
    y += 18; ctx.fillStyle = "#f2e9d7"; ctx.font = "42px Georgia"; lines.forEach(x => { ctx.fillText(x,92,y); y += 58; });
    if (refs[0]) { ctx.font = "32px system-ui"; ctx.fillStyle = "#c9a867"; ctx.fillText(refLabel(refs[0]), 92, canvas.height - 80); }
    const blob = new Promise((res,rej) => canvas.toBlob(b => b ? res(b) : rej(Error("No image")), "image/png"));
    // 2026-12-25: the share sheet (Web Share API with the PNG) when the device has one, otherwise the PNG downloads
    blob.then(async b => {
      const name = fileName(title, "png");
      let file = null; try { file = new File([b], name, { type: "image/png" }); } catch {}
      if (file && navigator.share && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title }); toast("Verse card shared"); return; } catch (e) { if (e && e.name === "AbortError") return; }
      }
      saveFileBlob(name, b);
    }).catch(() => toast("Couldn't create card image"));
  }
  function storeZip(files) {
    const enc = new TextEncoder(), chunks = [], central = []; let length = 0, pos = 0;
    const header = (size, write) => { const b = new Uint8Array(size), d = new DataView(b.buffer); write((o,n) => d.setUint16(o,n,true), (o,n) => d.setUint32(o,n,true)); return b; };
    const crc32 = arr => { let crc = 0xffffffff; for (const b of arr) { crc ^= b; for (let j=0;j<8;j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); } return (crc ^ -1) >>> 0; };
    for (const [name, xml] of Object.entries(files)) {
      const n = enc.encode(name), d = enc.encode(xml), crc = crc32(d);
      const h = header(30,(u,l) => { l(0,0x04034b50); u(4,20); l(14,crc); l(18,d.length); l(22,d.length); u(26,n.length); });
      const c = header(46,(u,l) => { l(0,0x02014b50); u(4,20); u(6,20); l(16,crc); l(20,d.length); l(24,d.length); u(28,n.length); l(42,pos); });
      chunks.push(h,n,d); central.push(c,n); pos += h.length + n.length + d.length; length += c.length + n.length;
    }
    return new Blob([...chunks,...central,header(22,(u,l) => { l(0,0x06054b50); u(8,central.length/2); u(10,central.length/2); l(12,length); l(16,pos); })], {type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
  }
  function wordNote(it) {
    const xml = t => esc(String(t || "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,""));
    const run = (txt,props = "") => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${xml(txt)}</w:t></w:r>`;
    const inlines = (el,props = "") => Array.from(el.childNodes).map(n => {
      if (n.nodeType === 3) return run(n.data,props); if (n.nodeType !== 1) return "";
      const styles = {B:"<w:b/>", I:"<w:i/>", S:"<w:strike/>", U:'<w:u w:val="single"/>', MARK:`<w:highlight w:val="${{green:"green",blue:"cyan",pink:"magenta",orange:"darkYellow",purple:"darkMagenta",gold:"yellow"}[n.dataset.mdHl] || "yellow"}"/>`, A:'<w:u w:val="single"/>'};
      const c = MDE().colors[n.dataset.mdColor], z = {small:19,large:28,larger:34,huge:40}[n.dataset.mdSize], fo = (MDE().fonts || {})[n.dataset.mdFont];
      if (n.tagName === "BR") return "<w:r><w:br/></w:r>";
      return inlines(n,props+(styles[n.tagName]||"")+(c ? `<w:color w:val="${c.slice(1)}"/>` : "")+(z ? `<w:sz w:val="${z}"/>` : "")+(fo ? `<w:rFonts w:ascii="${xml(fo[0])}" w:hAnsi="${xml(fo[0])}"/>` : ""));
    }).join("");
    const par = (x,opts = "") => `<w:p>${opts ? `<w:pPr>${opts}</w:pPr>` : ""}${x}</w:p>`;
    const node = el => {
      if (el.tagName === "TABLE") return `<w:tbl><w:tblPr><w:tblBorders>${["top","left","bottom","right","insideH","insideV"].map(x => `<w:${x} w:val="single" w:sz="4"/>`).join("")}</w:tblBorders></w:tblPr><w:tblGrid>${Array.from(el.rows[0]?.cells || [], () => '<w:gridCol w:w="2400"/>').join("")}</w:tblGrid>${Array.from(el.rows).map(r => `<w:tr>${Array.from(r.cells).map(c => `<w:tc>${par(inlines(c,c.tagName === "TH" ? '<w:b/>' : ''))}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`;
      if (/^(UL|OL)$/.test(el.tagName)) return Array.from(el.children).map((li,i) => par(run(el.tagName === "OL" ? `${li.value || i+1}. ` : el.classList.contains("snb-cl") ? (li.dataset.done === "1" ? "☑ " : "☐ ") : "• ") + inlines(li), `<w:ind w:left="${240 + 240*(Number(li.dataset.depth)||0)}"/>`)).join("");
      if (el.tagName === "PRE") return el.textContent.split("\n").map(x => par(run(x,'<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>'))).join("");
      if (el.tagName === "BLOCKQUOTE") return Array.from(el.children).map(x => par(inlines(x,'<w:i/>'),'<w:ind w:left="360"/>')).join("");
      const z = {H2:32,H3:28,H4:24}[el.tagName];
      if (el.tagName === "HR") return par(run("────────"));
      return par(inlines(el,z ? `<w:b/><w:sz w:val="${z}"/>` : ""), z ? `<w:outlineLvl w:val="${Number(el.tagName[1])-2}"/>` : "");
    };
    const dom = document.createElement("div"); dom.innerHTML = MDE().mdToHtml(it.body);
    const body = par(run(it.title || "Untitled", '<w:b/><w:sz w:val="42"/>')) + Array.from(dom.children).map(node).join("");
    const ns = "http://schemas.openxmlformats.org/", xmlhead = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const blob = storeZip({"[Content_Types].xml": `${xmlhead}<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
      "_rels/.rels": `${xmlhead}<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
      "word/document.xml": `${xmlhead}<w:document xmlns:w="${ns}wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>` });
    saveFileBlob(fileName(it.title,"docx"),blob);
  }

  function editBook(id) {
    const nbs = books(), b = id ? nbs.find(x => x.id === id) : null; if (id && !b) return;
    const items = b ? allItems().filter(i => i.nb === b.id && !i.trash && !i.lock) : [];
    let color = b ? b.color : COLORS[nbs.length % COLORS.length][0];
    modal(b ? "Notebook" : "New notebook", `<div class="snb-form">
        <label class="snb-lbl" for="snbx-nb-name">Name</label><input id="snbx-nb-name" class="fx-input snb-bn" maxlength="40" placeholder="e.g. Romans study, Youth group" value="${esc(b ? b.name : "")}">
        <label class="snb-lbl">Colour</label><div class="snb-colors">${COLORS.map(([k, v]) => `<button type="button" class="snb-col ${k === color ? "on" : ""}" aria-pressed="${k === color}" data-c="${k}" style="--c:${v}" aria-label="${k}"></button>`).join("")}</div>
        <div class="snb-actions"><button type="button" class="u-flex-1 fx-btn primary" data-a="save">${b ? "Save" : "Create notebook"}</button></div>
        ${b ? `<div class="snb-h">This notebook \u00b7 ${items.length} note${items.length === 1 ? "" : "s"}</div><div class="snb-actions">
          <button type="button" class="fx-btn small" data-a="share">${I.share}Share as text</button><button type="button" class="fx-btn small" data-a="copy">${I.copy}Copy all</button>
          <button type="button" class="fx-btn small danger" data-a="del">${I.trash}Delete</button></div>` : ""}</div>`, el => {
      el.querySelectorAll(".snb-col").forEach(c => c.onclick = () => { color = c.dataset.c; el.querySelectorAll(".snb-col").forEach(x => { x.classList.toggle("on", x === c); x.setAttribute("aria-pressed", x === c); }); });
      const after = () => { closeModal(); drawSide(); drawList(); if (cur) drawEditor(); };
      el.querySelector('[data-a="save"]').onclick = () => {
        const f = $(".snb-bn", el), name = f.value.trim(); if (!name) { f.setCustomValidity("Enter a notebook name."); f.reportValidity(); return; }
        if (!flushDraft()) return;
        const all = books(), nid = b?.id || uid("nb_");
        if (b) { const x = all.find(y => y.id === b.id); if (!x) return; Object.assign(x, { name, color }); }
        else all.push({ id: nid, name, color, created: Date.now() });
        if (!wr(KN, all)) return;
        if (!b) { st.nb = nid; st.tab = "notes"; st.tag = null; st.q = ""; }
        toast(b ? "Notebook saved" : "Notebook created"); after(); setView("list");
      };
      const input = $(".snb-bn", el);
      input.oninput = () => input.setCustomValidity("");
      input.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); $("[data-a=save]", el).click(); } };
      if (b) {
        const txt = () => [b.name.toUpperCase(), ""].concat(items.map(noteText).join("\n\n\u2014\u2014\u2014\n\n")).join("\n");
        el.querySelector('[data-a="share"]').onclick = () => items.length ? shareText(b.name, txt()) : toast("This notebook is empty");
        el.querySelector('[data-a="copy"]').onclick = () => items.length ? copy(txt()) : toast("This notebook is empty");
        el.querySelector('[data-a="del"]').onclick = async () => {
          const n = items.filter(i => i.src === "new").length;
          if (!(await bConfirm(`Delete the notebook "${b.name}"?` + (n ? ` Its ${n} note${n > 1 ? "s" : ""} will be kept under All notes.` : ""), { title: "Delete notebook?", okLabel: "Delete", danger: true }))) return;
          if (!flushDraft()) return;
          const before = own(), owns = before.some(x => x.nb === b.id);
          if (owns && !wr(KT, before.map(x => x.nb === b.id ? Object.assign({}, x, { nb: "" }) : x))) return;
          if (!wr(KN, books().filter(x => x.id !== b.id))) { if (owns) wr(KT, before); return; }
          if (cur && cur.n.nb === b.id) cur.n.nb = "";
          if (st.nb === b.id) st.nb = "all"; toast("Notebook deleted"); after();
        };
      }
    });
  }

  const bks = () => { const a = rd(KB, []); return Array.isArray(a) ? a.filter(x => x && x.id).map(x => Object.assign({}, x, { pages: Array.isArray(x.pages) ? x.pages.filter(p => p && p.id) : [] })) : []; };
  const bookOf = id => bks().find(b => b.id === id) || null;
  function saveBk(b) { const all = bks(), i = all.findIndex(x => x.id === b.id); b.updated = Date.now(); if (i >= 0) all[i] = b; else all.push(b); return wr(KB, all); }
  const newPage = ch => { const t = Date.now(); return { id: uid("pg_"), chapter: ch || "", title: "", body: "", created: t, updated: t }; };
  function chaptersOf(b) { const out = []; b.pages.forEach((p, i) => { const ch = String(p.chapter || "").trim(); if (ch || !out.length) out.push({ title: ch, pages: [] }); out[out.length - 1].pages.push({ p, n: i + 1 }); }); return out; }
  function chapterAt(b, i) { for (let k = Math.min(i, b.pages.length - 1); k >= 0; k--) { const c = String(b.pages[k].chapter || "").trim(); if (c) return c; } return ""; }
  const pageLabel = p => String(p.title || "").trim() || snippet(p.body).slice(0, 70) || "Untitled page";
  const wcount = t => (String(t || "").match(/[A-Za-z0-9\u00c0-\u024f']+/g) || []).length;
  const bkWords = b => b.pages.reduce((n, p) => n + wcount(p.body), 0);
  const coverInner = b => `<div class="snbx-bk-ct"><b>${esc(b.title || "Untitled book")}</b>${b.subtitle ? `<span>${esc(b.subtitle)}</span>` : ""}<i></i>${b.author ? `<em>${esc(b.author)}</em>` : ""}</div>`;
  const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");

  function openBook(id) {
    if (!flushDraft() || !bookOf(id)) return;
    st.tab = "book"; st.book = id; st.tag = null; st.q = ""; cur = null;
    drawSide(); drawList(); drawEmpty(); setView("list");
  }
  function pageRow(x) {
    const on = cur && cur.book === st.book && cur.n.id === x.p.id;
    return `<div class="snb-row snbx-bk-row${on ? " on" : ""}" data-pg="${esc(x.p.id)}"><span class="snbx-bk-n">${x.n}</span><button type="button" class="snbx-card-open t"${on ? ' aria-current="page"' : ""}><b>${esc(pageLabel(x.p))}</b><span>${plural(wcount(x.p.body), "word")}</span></button><button type="button" class="snb-ib sm" data-pm="${esc(x.p.id)}" aria-label="Options for ${esc(pageLabel(x.p))}">${I.more}</button></div>`;
  }
  function tocHtml(b, q) {
    const match = p => !q || (String(p.title || "") + "\n" + String(p.body || "") + "\n" + String(p.chapter || "")).toLowerCase().includes(q);
    if (!b.pages.length) return '<div class="snb-empty">No pages yet. Add a page or a chapter to begin.</div>';
    const out = chaptersOf(b).map(ch => { const ps = ch.pages.filter(x => match(x.p)); if (!ps.length) return "";
      return `<div class="snbx-bk-sec">${ch.title ? `<div class="snbx-bk-cht">${esc(ch.title)}<em>p. ${ch.pages[0].n}</em></div>` : ""}<div class="snb-group">${ps.map(pageRow).join("")}</div></div>`; }).join("");
    return out || '<div class="snb-empty">No pages match that search.</div>';
  }
  function wireToc(el, b, after) {
    el.querySelectorAll(".snbx-bk-row").forEach(r => { const go = () => { if (after) after(); openPage(b.id, r.dataset.pg); }; $(".snbx-card-open", r).onclick = go; r.onclick = e => { if (!e.target.closest("button")) go(); }; });
    el.querySelectorAll("[data-pm]").forEach(x => x.onclick = e => { e.stopPropagation(); if (after) after(); pageMenu(b.id, x.dataset.pm); });
  }
  function bookPane(box) {
    const b = bookOf(st.book); if (!b) { box.innerHTML = '<div class="snb-empty">This book is no longer here.</div>'; return; }
    const cv = coverOf(b.cover);
    box.innerHTML = `<div class="snbx-bk-cover sm" style="--bk:${cv[2]}" role="button" tabindex="0" data-a="bdet" aria-label="Book details">${coverInner(b)}</div>
      <div class="snb-actions snbx-bk-acts"><button type="button" class="fx-btn primary small" data-a="bread">${I.book}${b.pages.length ? "Open book" : "Start writing"}</button><button type="button" class="fx-btn small" data-a="baddp">${I.plus}Page</button><button type="button" class="fx-btn small" data-a="baddc">${I.plus}Chapter</button></div>
      <div class="snb-h">Contents \u00b7 ${plural(b.pages.length, "page")}</div>${tocHtml(b, st.q.trim().toLowerCase())}`;
    wireBookActs(box, b); wireToc(box, b);
  }
  function drawBookCover(b) {
    const ed = $(".snbx-ed"); if (!ed) return; const cv = coverOf(b.cover), chs = chaptersOf(b).filter(c => c.title).length;
    ed.innerHTML = `<div class="snbx-eh"><button type="button" class="snb-ib snbx-mob" data-a="cback" aria-label="Back to contents">${I.back}</button><span class="snbx-grow"></span><button type="button" class="snbx-hb" data-a="bexp" aria-label="Export book">${I.dl}<span>Export</span></button><button type="button" class="snb-ib" data-a="bdet" aria-label="Book details" title="Book details">${I.more}</button></div>
      <div class="snbx-paper"><div class="snbx-bk-stage"><div class="snbx-bk-cover lg" style="--bk:${cv[2]}" role="button" tabindex="0" data-a="bread" aria-label="Open book">${coverInner(b)}</div>
        <div class="snbx-bk-info">${plural(b.pages.length, "page")} \u00b7 ${plural(chs, "chapter")} \u00b7 ${plural(bkWords(b), "word")}</div>
        <div class="snb-actions snbx-bk-acts"><button type="button" class="fx-btn primary small" data-a="bread">${I.book}${b.pages.length ? "Open book" : "Start writing"}</button><button type="button" class="fx-btn small" data-a="baddp">${I.plus}Page</button><button type="button" class="fx-btn small" data-a="baddc">${I.plus}Chapter</button></div></div></div>`;
    const bb = ed.querySelector('[data-a="cback"]'); if (bb) bb.onclick = () => setView("list");
    ed.querySelector('[data-a="bexp"]').onclick = () => bookMenu(b.id);
    wireBookActs(ed, b);
  }
  function wireBookActs(el, b) {
    const bc = n => chaptersOf(b).filter(c => c.title).length + n;
    el.querySelectorAll("[data-a]").forEach(x => { const a = x.dataset.a;
      const go = a === "bdet" ? () => bookForm(b.id) : a === "bread" ? () => { const f = bookOf(b.id); if (f && f.pages.length) openPage(b.id, f.pages[0].id); else addPage(b.id, { chapter: "Chapter 1" }); }
        : a === "baddp" ? () => addPage(b.id) : a === "baddc" ? () => addPage(b.id, { chapter: "Chapter " + bc(1), focusCh: true }) : null;
      if (!go) return; x.onclick = go; if (x.getAttribute("role") === "button") x.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }; });
  }

  function openPage(bid, pid, dir, fresh = false) {
    if (!flushDraft()) return;
    const b = bookOf(bid), p = b && b.pages.find(x => x.id === pid); if (!p) return;
    const was = st.tab === "book" && st.book === bid; st.tab = "book"; st.book = bid;
    cur = { n: { id: p.id, title: p.title || "", body: p.body || "", chapter: p.chapter || "", tags: [], nb: "", pinned: false, tpl: "blank", created: p.created, updated: p.updated, _p0: false }, imp: false, book: bid, hist: [], hi: -1, saved: true, displayMode: fresh ? "write" : null };
    if (!was) { drawSide(); drawList(); }
    drawEditor(); drawItems(); setView("ed");
    const pg = $(".snbx-ed .snbx-page"); if (dir && pg) { pg.classList.add("snbx-turn-" + dir); setTimeout(() => pg.classList.remove("snbx-turn-" + dir), 420); }
  }
  function addPage(bid, o) {
    o = o || {}; if (!flushDraft()) return; const b = bookOf(bid); if (!b) return;
    const p = newPage(o.chapter), i = cur && cur.book === bid && o.after ? b.pages.findIndex(x => x.id === cur.n.id) : -1;
    if (i >= 0) b.pages.splice(i + 1, 0, p); else b.pages.push(p);
    if (!saveBk(b)) return; drawSide(); openPage(bid, p.id, "next", true);
    const el = root && $(o.focusCh ? ".snbx-bk-chin" : ".snb-tin"); if (focusHere(el) && o.focusCh) el.select();
  }
  function turnPage(d) {
    if (!cur || !cur.book || !flushDraft()) return; const b = bookOf(cur.book); if (!b) return;
    const i = b.pages.findIndex(x => x.id === cur.n.id), j = i + d;
    if (j < 0) { toast("This is the first page"); return; } if (j >= b.pages.length) { toast("This is the last page"); return; }
    openPage(b.id, b.pages[j].id, d > 0 ? "next" : "prev");
  }
  function wirePageNav(ed, bk, pi) {
    const last = pi >= bk.pages.length - 1;
    $('[data-a="pprev"]', ed).onclick = () => turnPage(-1);
    $('[data-a="pnext"]', ed).onclick = () => last ? addPage(bk.id, { after: true }) : turnPage(1);
    $('[data-a="ptoc"]', ed).onclick = () => tocModal(bk.id);
    const chi = $(".snbx-bk-chin", ed), where = $(".snbx-bk-where b", ed);
    if (chi) chi.addEventListener("input", () => { dirty(); if (where) where.textContent = chi.value.trim() || chapterAt(bk, pi - 1) || bk.title || "Untitled book"; });
    const paperEl = $(".snbx-paper", ed); let sx = 0, sy = 0, t0 = 0, on = false;
    paperEl.addEventListener("touchstart", e => { if (e.touches.length !== 1) { on = false; return; } on = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; t0 = Date.now(); }, { passive: true });
    paperEl.addEventListener("touchend", e => {
      if (!on) return; on = false; const t = e.changedTouches[0]; if (!t) return;
      const dx = t.clientX - sx, dy = t.clientY - sy; if (Date.now() - t0 > 700 || Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(dy) * 2.2) return;
      const s = window.getSelection && window.getSelection(); if (s && !s.isCollapsed && String(s).trim()) return;
      turnPage(dx < 0 ? 1 : -1);
    }, { passive: true });
  }
  function commitPage() {
    const n = cur.n, ta = $(".snb-ta"), tin = $(".snb-tin"), chi = $(".snbx-bk-chin"); if (!ta || !tin) return n.id;
    const title = tin.value.trim(), text = ta.value.replace(/\s+$/, ""), ch = chi ? chi.value.trim() : n.chapter || "";
    if (title === n.title && text === n.body && ch === (n.chapter || "")) { cur.saved = true; cur.saveError = false; return n.id; }
    const b = bookOf(cur.book), p = b && b.pages.find(x => x.id === n.id); if (!p) { cur.saved = false; cur.saveError = true; return null; }
    Object.assign(p, { title, body: text, chapter: ch, updated: Date.now() });
    if (!saveBk(b)) { cur.saved = false; cur.saveError = true; return null; }
    Object.assign(n, { title, body: text, chapter: ch, updated: p.updated }); cur.saved = true; cur.saveError = false; return n.id;
  }
  function afterBookChange(bid, keepPage) {
    drawSide(); drawList();
    if (keepPage && cur && cur.book === bid && bookOf(bid) && bookOf(bid).pages.some(p => p.id === cur.n.id)) { drawEditor(); drawItems(); }
    else if (!cur) drawEmpty();
  }
  function movePage(bid, pid, d) {
    if (!flushDraft()) return; const b = bookOf(bid); if (!b) return; const i = b.pages.findIndex(x => x.id === pid), j = i + d;
    if (i < 0 || j < 0 || j >= b.pages.length) { toast(d < 0 ? "Already the first page" : "Already the last page"); return; }
    const lo = Math.min(i, j), A = b.pages[lo], B = b.pages[lo + 1], la = String(A.chapter || "").trim(), lb = String(B.chapter || "").trim();
    b.pages[lo] = B; b.pages[lo + 1] = A; if (la && !lb) { B.chapter = A.chapter; A.chapter = ""; }
    if (!saveBk(b)) return;
    if (cur && cur.book === bid) { const p = b.pages.find(x => x.id === cur.n.id); if (p) cur.n.chapter = p.chapter || ""; }
    toast("Moved to page " + (j + 1)); afterBookChange(bid, true);
  }
  async function deletePage(bid, pid) {
    const b0 = bookOf(bid), p0 = b0 && b0.pages.find(x => x.id === pid); if (!p0) return;
    if (!(await bConfirm("\u201c" + pageLabel(p0) + "\u201d will be removed from this book. This can't be undone.", { title: "Delete this page?", okLabel: "Delete", danger: true }))) return;
    if (!flushDraft()) return; const b = bookOf(bid); if (!b) return; const i = b.pages.findIndex(x => x.id === pid); if (i < 0) return;
    const [gone] = b.pages.splice(i, 1); const nx = b.pages[i];
    if (String(gone.chapter || "").trim() && nx && !String(nx.chapter || "").trim()) nx.chapter = gone.chapter;
    if (!saveBk(b)) return; toast("Page deleted");
    if (cur && cur.book === bid && cur.n.id === pid) { cur.gone = true; cur = null; const to = b.pages[Math.min(i, b.pages.length - 1)]; if (to && !narrow()) { drawSide(); openPage(bid, to.id); return; } drawSide(); drawList(); drawEmpty(); setView("list"); return; }
    afterBookChange(bid, true);
  }
  function pageMenu(bid, pid) {
    const b = bookOf(bid), i = b ? b.pages.findIndex(x => x.id === pid) : -1; if (i < 0) return;
    const B = (a, ic, l) => `<button type="button" class="snbx-mi" data-m="${a}">${ic}<span>${l}</span></button>`;
    modal("Page " + (i + 1) + " \u00b7 " + pageLabel(b.pages[i]).slice(0, 40), `<div class="snbx-menu">${B("open", I.edit, "Open page")}${i > 0 ? B("up", sv('<path d="M12 19V5M6 11l6-6 6 6"/>'), "Move earlier") : ""}${i < b.pages.length - 1 ? B("down", sv('<path d="M12 5v14M6 13l6 6 6-6"/>'), "Move later") : ""}<div class="snbx-mt"></div>${B("del", I.trash, "Delete page")}</div>`, el => {
      el.querySelectorAll("[data-m]").forEach(x => x.onclick = () => { const a = x.dataset.m; closeModal();
        if (a === "open") openPage(bid, pid); if (a === "up") movePage(bid, pid, -1); if (a === "down") movePage(bid, pid, 1); if (a === "del") deletePage(bid, pid); }); });
  }
  function tocModal(bid) {
    commit(); const b = bookOf(bid); if (!b) return;
    modal(b.title || "Contents", `<div class="snbx-bk-tocm">${tocHtml(b, "")}<div class="snb-actions"><button type="button" class="fx-btn small" data-a="baddp">${I.plus}Page</button><button type="button" class="fx-btn small" data-a="baddc">${I.plus}Chapter</button><button type="button" class="fx-btn small" data-a="tcover">${I.book}Cover</button></div></div>`, el => {
      wireToc(el, b, closeModal);
      el.querySelector('[data-a="baddp"]').onclick = () => { closeModal(); addPage(bid); };
      el.querySelector('[data-a="baddc"]').onclick = () => { closeModal(); addPage(bid, { chapter: "Chapter " + (chaptersOf(b).filter(c => c.title).length + 1), focusCh: true }); };
      el.querySelector('[data-a="tcover"]').onclick = () => { closeModal(); commit(); cur = null; drawList(); drawEmpty(); setView(wide() ? "list" : "ed"); };
    });
  }
  function bookMenu(bid) {
    const b = bookOf(bid); if (!b) return; const onPage = cur && cur.book === bid ? b.pages.findIndex(x => x.id === cur.n.id) : -1;
    const B = (a, ic, l) => `<button type="button" class="snbx-mi" data-m="${a}">${ic}<span>${l}</span></button>`;
    const W = window.BibleyWritings;
    modal(b.title || "Book", `<div class="snbx-menu">
      ${onPage >= 0 ? `<div class="snbx-mt">This page \u00b7 ${onPage + 1} of ${b.pages.length}</div>${B("addp", I.plus, "Add a page after this one")}${B("addc", I.plus, "Start a new chapter after this page")}${onPage > 0 ? B("up", sv('<path d="M12 19V5M6 11l6-6 6 6"/>'), "Move page earlier") : ""}${onPage < b.pages.length - 1 ? B("down", sv('<path d="M12 5v14M6 13l6 6 6-6"/>'), "Move page later") : ""}${B("focus", I.focus, "Focus mode")}${W ? B("post-page", I.share, "Post this page to Writings") : ""}` : ""}
      <div class="snbx-mt">Book</div>${B("toc", I.list, "Contents")}${B("det", I.edit, "Title, author and cover")}
      <div class="snbx-mt">Export book</div>${B("md", I.dl, "Export as Markdown (.md)")}${B("print", I.print, "Print / Save as PDF")}${W ? B("post", I.share, W.postedFor && W.postedFor(b.id) ? "Update book in Writings" : "Post book to Writings") : ""}
      ${onPage >= 0 ? `<div class="snbx-mt">Paper</div><div class="snbx-seg snbx-mpaper fx-seg">${PAPERS.map(([k, l]) => `<button type="button" class="${paper() === k ? "on" : ""}" data-paper="${k}">${l.replace("Warm ", "").replace(" Paper", "")}</button>`).join("")}</div><div class="snbx-mt"></div>${B("del", I.trash, "Delete this page")}` : ""}</div>`, el => {
      el.querySelectorAll("[data-paper]").forEach(x => x.onclick = () => { setPaper(x.dataset.paper); el.querySelectorAll("[data-paper]").forEach(y => y.classList.toggle("on", y === x)); });
      el.querySelectorAll("[data-m]").forEach(x => x.onclick = () => { const a = x.dataset.m; closeModal(); const pid = cur && cur.book === bid ? cur.n.id : null;
        if (a === "addp") addPage(bid, { after: true });
        if (a === "addc") addPage(bid, { after: true, chapter: "Chapter " + (chaptersOf(b).filter(c => c.title).length + 1), focusCh: true });
        if (a === "up" && pid) movePage(bid, pid, -1); if (a === "down" && pid) movePage(bid, pid, 1);
        if (a === "focus") toggleFocus(true);
        if (a === "toc") tocModal(bid); if (a === "det") bookForm(bid);
        if (a === "md") { const f = bookOf(bid); download(fileName(f.title || "book", "md"), bookMd(f), "text/markdown"); }
        if (a === "print") bookPrint(bookOf(bid));
        if (a === "post") postBook(bid);
        if (a === "post-page") postPage();
        if (a === "del" && pid) deletePage(bid, pid); }); });
  }
  function bookForm(id) {
    const all = bks(), b = id ? all.find(x => x.id === id) : null; if (id && !b) return;
    let cover = b ? coverOf(b.cover)[0] : COVERS[all.length % COVERS.length][0];
    modal(b ? "Book details" : "New book", `<div class="snb-form snbx-bkf">
        <div class="snbx-bk-cover xs" style="--bk:${coverOf(cover)[2]}">${coverInner(b || { title: "" })}</div>
        <label class="snb-lbl" for="snbx-book-t">Title</label><input id="snbx-book-t" class="fx-input snbx-bkf-t" maxlength="80" placeholder="e.g. Walking with God" value="${esc(b ? b.title : "")}">
        <label class="snb-lbl" for="snbx-book-s">Subtitle</label><input id="snbx-book-s" class="fx-input snbx-bkf-s" maxlength="120" placeholder="Optional" value="${esc(b ? b.subtitle || "" : "")}">
        <label class="snb-lbl" for="snbx-book-a">Author</label><input id="snbx-book-a" class="fx-input snbx-bkf-a" maxlength="80" placeholder="Your name" value="${esc(b ? b.author || "" : "")}">
        <label class="snb-lbl">Cover</label><div class="snb-colors">${COVERS.map(([k, l, g]) => `<button type="button" class="snb-col ${k === cover ? "on" : ""}" aria-pressed="${k === cover}" data-c="${k}" style="--c:${g}" aria-label="${esc(l)}" title="${esc(l)}"></button>`).join("")}</div>
        <div class="snb-actions"><button type="button" class="u-flex-1 fx-btn primary" data-a="save">${b ? "Save" : "Create book"}</button></div>
        ${b ? `<div class="snb-h">This book \u00b7 ${plural(b.pages.length, "page")}</div><div class="snb-actions">
          <button type="button" class="fx-btn small" data-a="md">${I.dl}Markdown</button><button type="button" class="fx-btn small" data-a="print">${I.print}Print / PDF</button>
          <button type="button" class="fx-btn small danger" data-a="del">${I.trash}Delete book</button></div>` : ""}</div>`, el => {
      const prev = el.querySelector(".snbx-bk-cover"), fT = el.querySelector(".snbx-bkf-t"), fS = el.querySelector(".snbx-bkf-s"), fA = el.querySelector(".snbx-bkf-a");
      const paint = () => { prev.style.setProperty("--bk", coverOf(cover)[2]); prev.innerHTML = coverInner({ title: fT.value.trim() || "Untitled book", subtitle: fS.value.trim(), author: fA.value.trim() }); };
      [fT, fS, fA].forEach(f => f.addEventListener("input", paint)); paint();
      el.querySelectorAll(".snb-col").forEach(c => c.onclick = () => { cover = c.dataset.c; el.querySelectorAll(".snb-col").forEach(x => { x.classList.toggle("on", x === c); x.setAttribute("aria-pressed", x === c); }); paint(); });
      el.querySelector('[data-a="save"]').onclick = () => {
        const title = fT.value.trim(); if (!title) { fT.setCustomValidity("Enter a book title."); fT.reportValidity(); return; }
        if (!flushDraft()) return; const subtitle = fS.value.trim(), author = fA.value.trim();
        if (b) { const x = bookOf(b.id); if (!x) return; Object.assign(x, { title, subtitle, author, cover }); if (!saveBk(x)) return; closeModal(); toast("Book saved"); afterBookChange(b.id, true); return; }
        const t = Date.now(), nb = { id: uid("bk_"), title, subtitle, author, cover, created: t, updated: t, pages: [newPage("Chapter 1")] };
        if (!saveBk(nb)) return; closeModal(); toast("Book created"); openBook(nb.id);
      };
      fT.oninput = () => fT.setCustomValidity("");
      fT.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); $("[data-a=save]", el).click(); } };
      if (b) {
        el.querySelector('[data-a="md"]').onclick = () => { commit(); const f = bookOf(b.id); download(fileName(f.title || "book", "md"), bookMd(f), "text/markdown"); };
        el.querySelector('[data-a="print"]').onclick = () => { commit(); closeModal(); bookPrint(bookOf(b.id)); };
        el.querySelector('[data-a="del"]').onclick = async () => {
          if (!(await bConfirm(`Delete the book "${b.title}" and its ${plural(b.pages.length, "page")}? This can't be undone. Your notes and notebooks are not affected.`, { title: "Delete book?", okLabel: "Delete", danger: true }))) return;
          if (cur?.book !== b.id && !flushDraft()) return;
          if (!wr(KB, bks().filter(x => x.id !== b.id))) return;
          if (cur?.book === b.id) { clearTimeout(saveT); cur.gone = true; cur = null; }
          closeModal();
          if (st.tab === "book" && st.book === b.id) { st.tab = "notes"; st.nb = "all"; st.book = null; }
          toast("Book deleted"); drawSide(); drawList(); if (cur) drawEditor(); else drawEmpty(); setView("list");
        };
      }
    });
  }
  function bookMd(b) {
    const L = ["# " + (b.title || "Untitled book")]; if (b.subtitle) L.push("", "_" + b.subtitle + "_"); if (b.author) L.push("", "by " + b.author);
    const chs = chaptersOf(b); L.push("", "## Contents", "");
    chs.forEach(ch => { if (ch.title) L.push(`- ${ch.title} \u00b7 p. ${ch.pages[0].n}`); ch.pages.forEach(x => { if (String(x.p.title || "").trim()) L.push((ch.title ? "  " : "") + `- ${x.p.title.trim()} \u00b7 p. ${x.n}`); }); });
    chs.forEach(ch => { if (ch.title) L.push("", "---", "", "## " + ch.title);
      ch.pages.forEach(x => { L.push(""); if (String(x.p.title || "").trim()) L.push("### " + x.p.title.trim(), ""); const body = String(x.p.body || "").trim(); if (body) L.push(body, ""); L.push(`_\u2014 ${x.n} \u2014_`); }); });
    return L.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }
  function bookPrint(b) {
    if (!b) return; if (!b.pages.length) { toast("Add a page first"); return; }
    const chs = chaptersOf(b);
    const toc = chs.map(ch => `${ch.title ? `<li class="bp-tc"><span>${esc(ch.title)}</span><i></i><b>${ch.pages[0].n}</b></li>` : ""}${ch.pages.filter(x => String(x.p.title || "").trim()).map(x => `<li class="bp-tp${ch.title ? " in" : ""}"><span>${esc(x.p.title.trim())}</span><i></i><b>${x.n}</b></li>`).join("")}`).join("");
    const pages = chs.map(ch => ch.pages.map((x, k) => `<section class="bp-page">${ch.title && !k ? `<h2 class="bp-ch">${esc(ch.title)}</h2>` : ""}${String(x.p.title || "").trim() ? `<h3 class="bp-pt">${esc(x.p.title.trim())}</h3>` : ""}<div class="snb-body">${render(x.p.body)}</div><div class="bp-pn">${x.n}</div></section>`).join("")).join("");
    let el = document.getElementById("snbx-bprint"); if (el) el.remove();
    el = h(`<div id="snbx-bprint"><section class="bp-cover" style="--bk:${coverOf(b.cover)[2]}"><div class="bp-ct"><h1>${esc(b.title || "Untitled book")}</h1>${b.subtitle ? `<p class="bp-sub">${esc(b.subtitle)}</p>` : ""}<i></i>${b.author ? `<p class="bp-au">${esc(b.author)}</p>` : ""}</div></section>
      <section class="bp-toc"><h2>Contents</h2><ol>${toc || chs.map(ch => ch.pages.map(x => `<li class="bp-tp"><span>${esc(pageLabel(x.p))}</span><i></i><b>${x.n}</b></li>`).join("")).join("")}</ol></section>${pages}</div>`);
    document.body.appendChild(el); document.documentElement.classList.add("snbx-bprinting");
    const done = () => { document.documentElement.classList.remove("snbx-bprinting"); el.remove(); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); setTimeout(() => { try { window.print(); } catch {} setTimeout(done, 1500); }, 60);
  }
  function postPage() {
    const W = window.BibleyWritings; if (!W) { toast("Writings is still loading"); return; }
    if (!cur || !cur.book || !flushDraft()) return; const b = bookOf(cur.book); if (!b) return; const i = b.pages.findIndex(x => x.id === cur.n.id);
    const n = cur.n; if (!String(n.body || "").trim()) { toast("Write something first, then Post"); return; }
    const title = String(n.title || "").trim() || [b.title, chapterAt(b, i)].filter(Boolean).join(" \u00b7 ") || "Page " + (i + 1);
    W.postFromNote({ id: n.id, title, body: n.body });
  }
  function postBook(bid) {
    const W = window.BibleyWritings; if (!W) { toast("Writings is still loading"); return; }
    commit(); const b = bookOf(bid); if (!b || !b.pages.some(p => String(p.body || "").trim())) { toast("Write something in the book first"); return; }
    W.postFromNote({ id: b.id, title: b.title || "Untitled book", body: bookMd(b).replace(/^# .*\n+/, "") });
  }

  function hlPane(pane) {
    const all = C.getHighlights ? C.getHighlights() : rd(OLD.HL, {}); const q = st.q.trim().toLowerCase();
    let list = Object.keys(all || {}).map(k => Object.assign({ key: k }, all[k])).filter(x => x && BOOKS[x.bookIdx]);
    if (st.hl !== "all") list = list.filter(x => x.color === st.hl);
    if (q) list = list.filter(x => ((x.text || "") + " " + (x.ref || "")).toLowerCase().includes(q));
    list.sort((a, b) => sortMode() === "recent" ? (b.added || 0) - (a.added || 0) : (a.bookIdx - b.bookIdx) || (a.chapter - b.chapter) || (a.verseNum - b.verseNum));
    const el = h(`<div>
      <div class="snb-chips">${["all"].concat(Object.keys(HLC)).map(c => `<button type="button" class="snb-chip ${st.hl === c ? "on" : ""}" aria-pressed="${st.hl === c}" data-c="${c}">${c === "all" ? "All colours" : `<i class="snb-dot lg" style="background:${HLC[c]}"></i>${c[0].toUpperCase() + c.slice(1)}`}</button>`).join("")}</div>
      <p class="snb-hint">Tap a verse in the reader, then pick a colour to highlight it.</p>
      <div class="snb-list">${list.length ? list.map(x => `<article class="snb-hl" data-k="${esc(x.key)}" style="--hc:${HLC[x.color] || HLC.yellow}">
        <div class="snb-hl-top"><button type="button" class="snbx-card-open" data-a="go">${esc(x.ref || (BOOKS[x.bookIdx][1] + " " + x.chapter + ":" + x.verseNum))}</button><button type="button" class="snb-ib" data-n="${esc(x.key)}" aria-label="Start a note on this verse" title="New note">${I.edit}</button></div>
        <p>${esc(x.text || "")}</p></article>`).join("") : `<div class="snb-empty">${q ? "No highlights match." : "No highlights yet."}</div>`}</div></div>`);
    pane.append(el);
    el.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { st.hl = b.dataset.c; reopenPane(pane, hlPane); focusHere([...pane.querySelectorAll("[data-c]")].find(x => x.dataset.c === st.hl)); });
    el.querySelectorAll(".snb-hl").forEach(a => a.onclick = e => { const x = list.find(y => y.key === a.dataset.k); if (!x) return;
      if (e.target.closest("[data-n]")) { pickTemplate({ ref: x.ref || refLabel({ b: x.bookIdx, c: x.chapter, v: x.verseNum }), text: x.text }); return; }
      jumpRef({ b: x.bookIdx, c: x.chapter, v: x.verseNum }); });
  }
  function savedPane(pane) {
    const q = st.q.trim().toLowerCase();
    const vb = rd(OLD.VBM, {}) || {}, cb = rd(OLD.BM, []) || [];
    let vl = Object.keys(vb).map(k => Object.assign({ key: k }, vb[k])).filter(x => x && BOOKS[x.bookIdx]);
    let cl = (Array.isArray(cb) ? cb : []).filter(x => x && BOOKS[x.bookIdx]);
    if (q) { vl = vl.filter(x => ((x.text || "") + " " + (x.ref || "")).toLowerCase().includes(q)); cl = cl.filter(x => (BOOKS[x.bookIdx][1] + " " + x.chapter).toLowerCase().includes(q)); }
    vl.sort((a, b) => (b.added || 0) - (a.added || 0));
    const el = h(`<div>
      <div class="snb-h">Bookmarked verses</div>
      <div class="snb-list">${vl.length ? vl.map(x => `<article class="snb-hl snb-bmk" data-k="${esc(x.key)}"><div class="snb-hl-top"><button type="button" class="snbx-card-open">${SB}${esc(x.ref || "Bookmarked verse")}</button><span class="snb-date">${esc(fmtDate(x.added))}</span></div>${x.text ? `<p>${esc(x.text)}</p>` : ""}</article>`).join("") : `<div class="snb-empty sm">No bookmarked verses yet.</div>`}</div>
      <div class="snb-h">Bookmarked chapters</div>
      <div class="snb-group">${cl.length ? cl.map((x, i) => `<button type="button" class="snb-row snbx-saved-chapter" data-i="${i}">${I.bm}<span class="t"><b>${esc(BOOKS[x.bookIdx][1] + " " + x.chapter)}</b></span>${I.chev}</button>`).join("") : `<div class="snb-empty sm">No bookmarked chapters yet.</div>`}</div></div>`);
    pane.append(el);
    el.querySelectorAll(".snb-bmk").forEach(a => a.onclick = () => { const x = vl.find(y => y.key === a.dataset.k); if (x) jumpRef({ b: x.bookIdx, c: x.chapter, v: x.verseNum, ve: x.verseEnd || null }); });
    el.querySelectorAll(".snbx-saved-chapter[data-i]").forEach(r => r.onclick = () => { const x = cl[+r.dataset.i]; jumpRef({ b: x.bookIdx, c: x.chapter, v: null }); });
  }

  function startTemplate(id, verse) {
    const t = tplOf(id), now = Date.now();
    const nb = books().some(x => x.id === st.nb) ? st.nb : (ensureDefault()[0] || {}).id;
    const ttl = t.id === "blank" ? (verse ? verse.ref : "") : t.name + " · " + (verse ? verse.ref : fmtDate(now));
    openNew({ id: null, nb, title: ttl, body: t.body(verse) + (t.id === "blank" && verse ? vq(verse) + "\n\n" : ""), tags: [], pinned: false, tpl: t.id, created: now, updated: now });
  }
  function pickTemplate(verse) {
    if (!isOpen()) open({});
    modal("Study templates", `<div>${verse ? `<div class="snb-attach">${I.link}<span>${esc(verse.ref)}</span></div>` : ""}
        <p class="snb-hint">Start with a structure, or choose Blank.</p>
        <div class="snb-tpls">${TPL.map(t => `<button type="button" class="snb-tpl" data-t="${t.id}"><span class="ic">${t.ic}</span><b>${esc(t.name)}</b><span>${esc(t.d)}</span></button>`).join("")}</div></div>`, el => {
      el.querySelectorAll(".snb-tpl").forEach(b => b.onclick = () => { closeModal(); startTemplate(b.dataset.t, verse); });
    });
  }

  function exportData() { return { notebooks: books(), notes: own(), meta: meta(), books: bks() }; }
  function importData(src) {
    if (!src || typeof src !== "object") return;
    const nb = books(), ids = new Set(nb.map(x => x.id)); (Array.isArray(src.notebooks) ? src.notebooks : []).forEach(x => { if (x && x.id && !ids.has(x.id)) { nb.push(x); ids.add(x.id); } }); wr(KN, nb);
    const nt = own(), nids = new Set(nt.map(x => x.id)); (Array.isArray(src.notes) ? src.notes : []).forEach(x => { if (x && x.id && !nids.has(x.id)) { nt.push(x); nids.add(x.id); } }); wr(KT, nt);
    if (Array.isArray(src.books) && src.books.length) { const bk = bks(), bids = new Set(bk.map(x => x.id)); src.books.forEach(x => { if (x && x.id && !bids.has(x.id)) { bk.push(Object.assign({}, x, { pages: Array.isArray(x.pages) ? x.pages.filter(p => p && p.id) : [] })); bids.add(x.id); } }); wr(KB, bk); }
    if (src.meta && typeof src.meta === "object") { const m = meta(); Object.keys(src.meta.converted || {}).forEach(k => { if (!m.converted[k]) m.converted[k] = src.meta.converted[k]; }); Object.keys(src.meta.pins || {}).forEach(k => { m.pins[k] = 1; }); wr(KM, m); }
  }
  function newFromVerse(t) { if (!t) return; ensureDefault(); open({}); pickTemplate({ ref: t.ref, text: t.text }); }

  function openWritingDraft(w, ids) {
    if (!flushDraft()) return null;
    const existing = own().find(n => ids.includes(n.id));
    if (existing) { open({ nb: existing.nb }); openNote(existing.id); return existing.id; }
    const now = Date.now(), nb = ensureDefault()[0]?.id;
    if (!nb) return null;
    const n = { id: uid("sn_"), nb, title: w.title || "Untitled", body: w.body || "", tags: [], tpl: "blank", created: now, updated: now };
    if (!saveNote(n)) return null;
    open({ nb }); openNote(n.id); return n.id;
  }

  // ---- 10.11.7 shared notebook pages: Share with Fellowship friends (group chats were retired 2026-12-25), then everyone on the page edits it live ----
  const FS = () => window.BibleyAPI && window.BibleyAPI.fellowship;
  const COL = () => window.BibleyCollab;
  const LIVE = { doc: null, cur: null, applying: false, peers: [], caret: [0, 0], sync: 0 };
  const SHARED_NB = "nb_shared";
  function sharedBook() { const b = books(); if (!b.some(x => x.id === SHARED_NB)) { b.push({ id: SHARED_NB, name: "Shared with me", color: "sky", created: Date.now() }); wr(KN, b); } return SHARED_NB; }
  const fsOn = () => { const F = FS(); return !!(F && F.hasAccount && F.hasAccount()); };
  function liveStop() { if (LIVE.doc) { try { LIVE.doc.stop(); } catch {} } LIVE.doc = null; LIVE.cur = null; LIVE.peers = []; }
  function caretNow() {
    try { if (wysOn() && wys.hasFocus()) { const r = wys.selectionMd(); if (r) return (LIVE.caret = [r.s, r.e]); } } catch {}
    const ta = root && $(".snb-ta"); if (ta && document.activeElement === ta) LIVE.caret = [ta.selectionStart, ta.selectionEnd];
    return LIVE.caret;
  }
  function storeBase(b) {
    if (!cur || !cur.n.shared || !b) return;
    cur.n.shared = Object.assign({}, cur.n.shared, { v: b.version, base: { title: b.title, body: b.body } });
    if (cur.n.id) { const all = own(), i = all.findIndex(x => x.id === cur.n.id); if (i >= 0) { all[i].shared = cur.n.shared; wr(KT, all); } }
  }
  function liveAttach() {
    if (!cur || cur.imp || cur.book || cur.n.lock || !cur.n.shared || !cur.n.shared.id || cur.n.shared.gone) { if (LIVE.cur !== cur) liveStop(); return; }
    paintLive();
    if (LIVE.doc && LIVE.cur === cur) { LIVE.doc.now(); return; }
    liveStop();
    if (!fsOn() || !COL()) { liveStatus(fsOn() ? "Live editing is unavailable" : "Sign in to Fellowship to edit this together", "err"); return; }
    const c = cur, sh = c.n.shared;
    LIVE.cur = c;
    LIVE.doc = COL().live({ id: sh.id, api: FS(),
      get: () => { const ta = root && $(".snb-ta"), tin = root && $(".snb-tin"); return { title: tin ? tin.value : c.n.title || "", body: ta ? ta.value : c.n.body || "" }; },
      caret: caretNow,
      set: (v, map) => {
        if (cur !== c || !root) return;
        const ta = $(".snb-ta"), tin = $(".snb-tin"); if (!ta) return;
        LIVE.applying = true;
        try {
          if (tin && tin.value !== v.title) { const a = tin.selectionStart, z = tin.selectionEnd, f = document.activeElement === tin; tin.value = v.title; if (f) try { tin.setSelectionRange(Math.min(a, v.title.length), Math.min(z, v.title.length)); } catch {} }
          if (ta.value !== v.body) {
            let sel = null;
            if (wysOn() && wys.hasFocus()) { const r = wys.selectionMd(); if (r) pendingCaret = map(r.s); }
            else if (document.activeElement === ta) sel = [map(ta.selectionStart), map(ta.selectionEnd)];
            LIVE.caret = [map(LIVE.caret[0]), map(LIVE.caret[1])];
            ta.value = v.body; if (sel) ta.setSelectionRange(sel[0], sel[1]);
            refresh(true);
          }
          c.saved = false; clearTimeout(saveT); saveT = setTimeout(finishSave, 650);
        } finally { LIVE.applying = false; }
      },
      onBase: storeBase,
      onPeers: p => { LIVE.peers = p; paintLive(); },
      onStatus: (t, k) => liveStatus(t, k),
      onGone: () => { if (c.n.shared) { c.n.shared = Object.assign({}, c.n.shared, { gone: true }); storeBase(null); const all = own(), i = all.findIndex(x => x.id === c.n.id); if (i >= 0) { all[i].shared = c.n.shared; wr(KT, all); } } }
    }).start(sh.base && sh.v ? { version: sh.v, title: sh.base.title, body: sh.base.body } : null);
  }
  function liveStatus(t, k) { const el = root && $(".snbx-live-st"); if (el) { el.textContent = t; el.dataset.k = k || ""; } const bar = root && $(".snbx-livebar"); if (bar) bar.dataset.k = k || ""; }
  const lineOf = (body, pos) => String(body || "").slice(0, pos).split("\n").length;
  function paintLive() {
    const el = root && $(".snbx-live-peers"); if (!el) return;
    const P = LIVE.peers || [], body = ($(".snb-ta") || {}).value || "", hue = COL() ? COL().hue : () => 40;
    el.innerHTML = P.length ? P.map(p => `<span class="snbx-peer${p.typing ? " typing" : ""}" style="--h:${hue(p.username)}" title="${esc(p.name)} (@${esc(p.username)}) · line ${lineOf(body, p.caret && p.caret[0])}"><i aria-hidden="true">${esc(String(p.name || "?").charAt(0).toUpperCase())}</i><span>${esc(p.name)} ${p.typing ? "is typing…" : "is here"}<small> · line ${lineOf(body, p.caret && p.caret[0])}</small></span></span>`).join("")
      : `<span class="snbx-peer-none">Only you right now</span>`;
  }
  async function shareModal(anchor) {
    if (!cur || cur.imp || cur.n.lock) return;
    if (!fsOn()) { toast("Sign in to Fellowship to share notes with friends"); return; }
    const F = FS(), n = cur.n;
    let t, note = null;
    try { [t, note] = await Promise.all([F.shareTargets(), n.shared && n.shared.id ? F.getNote(n.shared.id).catch(() => null) : null]); } catch (e) { toast(e && e.message || "Couldn't load your friends"); return; }
    const have = new Set((note && note.collaborators || []).map(u => u.username));
    const row = (name, val, title, sub, on, dis) => `<label class="snbx-sh-row"><input type="checkbox" name="${name}" value="${esc(val)}"${on ? " checked" : ""}${dis ? " disabled" : ""}><span><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span></label>`;
    modal(n.shared ? "Shared page" : "Share this page", `<form class="snbx-share">
      <p class="snb-hint">${n.shared ? "Everyone listed can open this page in their Notebook and edit it with you, live." : "Friends you pick get a message with an Open in Notebook button, and can edit this page with you live."}</p>
      <div class="snb-h">Friends</div><div class="snbx-sh-list">${t.friends.length ? t.friends.map(u => row("u", u.username, u.name, "@" + u.username + (have.has(u.username) ? " · already editing" : ""), have.has(u.username), have.has(u.username))).join("") : `<div class="snb-empty sm">No friends yet. Add friends in Fellowship.</div>`}</div>
      <div class="snbx-sh-foot"><span class="snbx-sh-msg" role="status"></span><button type="submit" class="fx-btn primary">${n.shared ? "Add" : "Share"}</button></div></form>`, el => {
      el.querySelector("form").onsubmit = async e => {
        e.preventDefault();
        const f = e.target, us = [...f.querySelectorAll('input[name=u]:checked:not(:disabled)')].map(x => x.value), gs = [...f.querySelectorAll('input[name=g]:checked')].map(x => x.value), msg = f.querySelector(".snbx-sh-msg");
        if (!us.length && !gs.length) { msg.textContent = "Pick a friend."; return; }
        f.querySelector("button[type=submit]").disabled = true; msg.textContent = "Sharing…";
        try { await shareNow(us, gs); closeModal(); toast(gs.length ? "Shared to the chat" : "Shared with " + us.length + (us.length === 1 ? " friend" : " friends")); }
        catch (err) { msg.textContent = err && err.message || "Couldn't share"; f.querySelector("button[type=submit]").disabled = false; }
      };
    }, { anchor });
  }
  async function shareNow(us, gs) {
    const F = FS(), c = cur; if (!c) return;
    commit();
    if (!c.n.id) { const id = uid("sn_"), now = Date.now(); Object.assign(c.n, { id, title: ($(".snb-tin") || {}).value || c.n.title || "Untitled", body: ($(".snb-ta") || {}).value || "", created: now, updated: now, tags: c.n.tags || [] }); }
    let sid = c.n.shared && c.n.shared.id, made = null;
    const title = (($(".snb-tin") || {}).value || c.n.title || "Untitled").trim() || "Untitled", body = ($(".snb-ta") || {}).value || "";
    if (!sid || c.n.shared.gone) {
      made = gs.length ? await F.createNote({ title, body, chatId: gs[0], members: [] }) : await F.createNote({ title, body, members: us });
      sid = made.id;
      if (gs.length && us.length) await F.shareNote(sid, { usernames: us });
      for (const g of gs.slice(1)) await F.shareNote(sid, { chatId: g });
    } else {
      if (us.length) await F.shareNote(sid, { usernames: us });
      for (const g of gs) await F.shareNote(sid, { chatId: g });
    }
    if (made) { c.n.shared = { id: sid, v: made.version, base: { title: made.title, body: made.body } }; saveNote(Object.assign({}, c.n, { updated: Date.now() })); }
    if (cur === c) { drawEditor(); relist(); }
  }
  // the Notebook's "Shared with me" notebook mirrors every Fellowship shared note; opening one starts live editing
  async function syncShared() {
    if (!fsOn() || Date.now() - LIVE.sync < 15000) return; LIVE.sync = Date.now();
    let list; try { list = await FS().getNotes(); } catch { return; }
    const all = own(), have = new Set(all.filter(n => n.shared).map(n => n.shared.id)), add = [];
    for (const x of list || []) if (!have.has(x.id)) add.push({ id: uid("sn_"), nb: sharedBook(), title: x.title || "Shared note", body: x.preview || "", tags: [], pinned: false, tpl: "blank", created: x.updated || Date.now(), updated: x.updated || Date.now(), shared: { id: x.id } });
    if (!add.length) return;
    wr(KT, add.concat(own()));
    if (isOpen()) { refreshSide(); relist(); }
  }
  async function openShared(id, o) {
    o = o || {};
    if (!fsOn()) return false;
    let local = own().find(n => n.shared && n.shared.id === id);
    if (!local) {
      let r; try { r = await FS().getNote(id); } catch (e) { toast(e && e.message || "Couldn't open that note"); return false; }
      local = { id: uid("sn_"), nb: sharedBook(), title: r.title || "Shared note", body: r.body || "", tags: [], pinned: false, tpl: "blank", created: Date.now(), updated: r.updated || Date.now(), shared: { id, v: r.version, base: { title: r.title, body: r.body } } };
      if (!saveNote(local)) return false;
    }
    if (!isOpen()) open({ nb: local.nb });
    if (!cur || cur.n.id !== local.id) openNote(local.id);
    setView("ed");
    return true;
  }
  const sharedIdOf = () => cur && cur.n.shared && !cur.n.shared.gone ? cur.n.shared.id : null;

  window.BibleyStudyNB = { openWritingDraft, openShared, sharedId: sharedIdOf, syncShared, version: "7.2", grammar: () => grammar(), open, close, isOpen, newFromVerse, exportData, importData, KEYS: [KN, KT, KM, KB], openBook: id => { open({}); openBook(id); }, newBook: () => { open({}); bookForm(null); }, TEMPLATES: TPL.map(t => ({ id: t.id, name: t.name })), _test: { findRefs, render, allItems, plain, lookupVerses, quoteOf, mdOf, gClean, diff, books: () => bks(), bookMd, chaptersOf, openPage, addPage, movePage, turnPage } };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(() => {
  "use strict";
  const FX = window.BibleyFX, C = window.BibleyCore;
  if (!FX || !FX.ui || !C) { console.warn("Bibley studio: features bridge missing"); return; }
  const { openSheet, closeSheet, toast, h, esc, vname } = FX.ui;
  const BOOKS = C.BOOKS;
  const K_MEM = "bibley_memorize_v1", K_IMG = "bibley_imagemaker_v1";
  const LQ = "\u201C", RQ = "\u201D", DOT = "\u00B7";
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); if (v == null) return d; if (Array.isArray(d)) return Array.isArray(v) ? v.filter(x => x != null) : d; if (d && typeof d === "object" && (typeof v !== "object" || Array.isArray(v))) return d; return v; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { toast("Couldn't save: storage is full"); return false; } };
  const ICON = {
    image: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="M21 15l-5-5L5 21"/></svg>',
    brain: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5a3 3 0 0 0-5.6-1.5A3 3 0 0 0 4 8a3 3 0 0 0 0 5 3 3 0 0 0 3 4.5A3 3 0 0 0 12 19z"/><path d="M12 5a3 3 0 0 1 5.6-1.5A3 3 0 0 1 20 8a3 3 0 0 1 0 5 3 3 0 0 1-3 4.5A3 3 0 0 1 12 19z"/><path d="M12 5v14"/></svg>',
    download: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7 8l5-4 5 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/></svg>',
    eye: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };

  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  const lin = (ctx, x0, y0, x1, y1, stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
  const rad = (ctx, x, y, r0, r1, stops) => { const g = ctx.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
  function fill(ctx, W, H, style) { ctx.fillStyle = style; ctx.fillRect(0, 0, W, H); }
  function stars(ctx, W, H, n, seed, maxR, alpha) { const r = rng(seed); for (let i = 0; i < n; i++) { const x = r() * W, y = r() * H, s = r() * maxR + .4; ctx.globalAlpha = (r() * .7 + .3) * alpha; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; }
  function ridge(ctx, W, H, baseY, amp, seed, color, steps) {
    const r = rng(seed); ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, baseY);
    const n = steps || 9; let prev = baseY;
    for (let i = 1; i <= n; i++) { const x = W * i / n; const y = baseY - r() * amp + amp * .35; ctx.quadraticCurveTo(x - W / n / 2, Math.min(prev, y) - r() * amp * .5, x, y); prev = y; }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }
  function vignette(ctx, W, H, a) { fill(ctx, W, H, rad(ctx, W / 2, H / 2, Math.min(W, H) * .35, Math.max(W, H) * .8, [[0, "rgba(0,0,0,0)"], [1, "rgba(0,0,0," + a + ")"]])); }

  const OLD_BGS = {
    midnight: { name: "Midnight", ink: "#f3ecda", accent: "#e2c07e", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, W * .3, H, [[0, "#1d2747"], [1, "#070b17"]])); fill(c, W, H, rad(c, W * .82, H * .12, 10, W * .9, [[0, "rgba(226,192,126,.30)"], [1, "rgba(226,192,126,0)"]])); stars(c, W, H * .55, 90, 7, 1.6, .7); } },
    sunrise: { name: "Sunrise", ink: "#fffaf0", accent: "#fff0c8", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#2b1f4f"], [.45, "#b2486b"], [.75, "#f08a4b"], [1, "#ffd27a"]])); fill(c, W, H, rad(c, W * .5, H * .78, 10, W * .55, [[0, "rgba(255,240,200,.95)"], [.25, "rgba(255,210,140,.55)"], [1, "rgba(255,180,120,0)"]])); ridge(c, W, H, H * .86, H * .05, 3, "rgba(60,20,50,.55)", 7); ridge(c, W, H, H * .92, H * .04, 9, "rgba(35,12,35,.75)", 6); } },
    ocean: { name: "Ocean", ink: "#f2fbff", accent: "#bfefff", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#0b3d5c"], [.55, "#0e6f8e"], [1, "#062a3f"]])); for (let i = 0; i < 7; i++) { const y = H * (.62 + i * .06); c.strokeStyle = "rgba(255,255,255," + (.10 - i * .01) + ")"; c.lineWidth = 3; c.beginPath(); for (let x = 0; x <= W; x += 20) { const yy = y + Math.sin(x / 90 + i) * 14; x ? c.lineTo(x, yy) : c.moveTo(x, yy); } c.stroke(); } fill(c, W, H, rad(c, W * .3, H * .18, 10, W * .7, [[0, "rgba(190,240,255,.22)"], [1, "rgba(190,240,255,0)"]])); } },
    forest: { name: "Forest", ink: "#f4f7ee", accent: "#d8e8b0", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#c9d9b4"], [.35, "#6f9a76"], [1, "#16301f"]])); ridge(c, W, H, H * .55, H * .1, 11, "rgba(60,100,75,.55)", 8); ridge(c, W, H, H * .66, H * .1, 21, "rgba(35,70,50,.75)", 10); const r = rng(5); c.fillStyle = "#0f2418"; for (let i = 0; i < 26; i++) { const x = r() * W, b = H * (.78 + r() * .1), th = H * (.12 + r() * .1), tw = th * .28; c.beginPath(); c.moveTo(x, b - th); c.lineTo(x - tw, b); c.lineTo(x + tw, b); c.closePath(); c.fill(); } c.fillRect(0, H * .86, W, H); } },
    galaxy: { name: "Galaxy", ink: "#f6f0ff", accent: "#d9c2ff", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, W, H, [[0, "#140b2e"], [1, "#05030e"]])); fill(c, W, H, rad(c, W * .25, H * .3, 10, W * .8, [[0, "rgba(140,80,220,.45)"], [1, "rgba(140,80,220,0)"]])); fill(c, W, H, rad(c, W * .8, H * .7, 10, W * .7, [[0, "rgba(60,120,230,.35)"], [1, "rgba(60,120,230,0)"]])); stars(c, W, H, 260, 42, 1.8, .9); } },
    dusk: { name: "Desert", ink: "#fff7ee", accent: "#ffe0b3", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#3c2f6b"], [.5, "#c56b6b"], [1, "#f2b26b"]])); fill(c, W, H, rad(c, W * .7, H * .62, 10, W * .25, [[0, "rgba(255,236,190,1)"], [.5, "rgba(255,220,160,.5)"], [1, "rgba(255,200,150,0)"]])); ridge(c, W, H, H * .74, H * .04, 13, "#a8584f", 4); ridge(c, W, H, H * .82, H * .05, 17, "#7a3c3f", 3); ridge(c, W, H, H * .9, H * .04, 19, "#4f2533", 3); } },
    mountains: { name: "Mountains", ink: "#ffffff", accent: "#ffe7b8", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#f7c59f"], [.35, "#9fb7d9"], [1, "#2c3e63"]])); ridge(c, W, H, H * .55, H * .16, 31, "rgba(110,135,175,.85)", 6); ridge(c, W, H, H * .66, H * .14, 37, "rgba(70,92,135,.9)", 7); ridge(c, W, H, H * .78, H * .1, 41, "rgba(40,55,90,.95)", 8); ridge(c, W, H, H * .9, H * .06, 47, "#1b2540", 9); } },
    parchment: { name: "Scroll", ink: "#3a2d1f", accent: "#8a6420", light: true, draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, W, H, [[0, "#f8f0dc"], [1, "#e6d5b0"]])); const r = rng(77); for (let i = 0; i < 1400; i++) { c.fillStyle = "rgba(120,90,40," + (r() * .06) + ")"; c.fillRect(r() * W, r() * H, 2, 2); } fill(c, W, H, rad(c, W / 2, H / 2, Math.min(W, H) * .3, Math.max(W, H) * .75, [[0, "rgba(120,80,20,0)"], [1, "rgba(120,80,20,.28)"]])); } },
    bokeh: { name: "Glow", ink: "#fff9ef", accent: "#ffd79a", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, W, H, [[0, "#2a1a10"], [1, "#0d0a14"]])); const r = rng(99); const cols = ["255,200,120", "255,150,90", "255,230,170", "200,160,255"]; for (let i = 0; i < 34; i++) { const x = r() * W, y = r() * H, rr = 30 + r() * 120, col = cols[i % 4]; fill(c, W, H, rad(c, x, y, 0, rr, [[0, "rgba(" + col + "," + (.18 + r() * .25) + ")"], [.7, "rgba(" + col + ",.08)"], [1, "rgba(" + col + ",0)"]])); } } },
    aurora: { name: "Aurora", ink: "#f0fff8", accent: "#a8ffd8", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#04121c"], [1, "#0a1f2c"]])); stars(c, W, H * .7, 120, 3, 1.4, .8); [["60,230,160", .30, 0], ["120,120,255", .55, 1.7], ["40,200,220", .42, 3.1]].forEach(([col, y0, ph]) => { for (let k = 0; k < 18; k++) { c.strokeStyle = "rgba(" + col + "," + (.05) + ")"; c.lineWidth = 40 - k * 1.5; c.beginPath(); for (let x = -20; x <= W + 20; x += 24) { const y = H * y0 + Math.sin(x / 160 + ph) * 70 + Math.sin(x / 57 + ph) * 18 + k * 6; x > -20 ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); } }); ridge(c, W, H, H * .9, H * .04, 5, "#020a10", 10); } },
    light: { name: "Clean", ink: "#1d2230", accent: "#8a6420", light: true, draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#ffffff"], [1, "#efe9dc"]])); c.strokeStyle = "rgba(138,100,32,.35)"; c.lineWidth = 3; c.strokeRect(54, 54, W - 108, H - 108); } },
    cross: { name: "Cross", ink: "#fbf5e6", accent: "#f0cf8a", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#0d1222"], [1, "#1c1630"]])); const cx = W / 2, cy = H * .2; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; c.fillStyle = "rgba(240,207,138," + (i % 2 ? .035 : .06) + ")"; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * W * 2, cy + Math.sin(a) * W * 2); c.lineTo(cx + Math.cos(a + .13) * W * 2, cy + Math.sin(a + .13) * W * 2); c.closePath(); c.fill(); } fill(c, W, H, rad(c, cx, cy, 5, W * .5, [[0, "rgba(255,230,170,.55)"], [1, "rgba(255,230,170,0)"]])); const s = Math.min(W, H) * .07; c.fillStyle = "rgba(255,240,210,.9)"; c.fillRect(cx - s * .13, cy - s, s * .26, s * 2.1); c.fillRect(cx - s * .65, cy - s * .45, s * 1.3, s * .26); } }
  };

  let _grain = null;
  function grain(ctx, W, H, a) {
    try {
      if (!_grain) { _grain = document.createElement("canvas"); _grain.width = _grain.height = 192; const g = _grain.getContext("2d"), id = g.createImageData(192, 192), r = rng(1234); for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255 | 0; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } g.putImageData(id, 0, 0); }
      ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = "overlay"; ctx.fillStyle = ctx.createPattern(_grain, "repeat"); ctx.fillRect(0, 0, W, H); ctx.restore();
    } catch {}
  }
  function classic(s) {
    return function (c, W, H) {
      fill(c, W, H, lin(c, 0, 0, W * .4, H, [[0, s.bg[0]], [1, s.bg[1]]]));
      const R = 700 * Math.max(1, H / 1350);
      fill(c, W, H, rad(c, W * .8, H * .15, 20, R, [[0, s.glow], [1, "rgba(0,0,0,0)"]]));
      c.strokeStyle = s.gold; c.globalAlpha = .55; c.lineWidth = 3; c.strokeRect(46, 46, W - 92, H - 92);
      c.globalAlpha = .25; c.lineWidth = 1.5; c.strokeRect(62, 62, W - 124, H - 124); c.globalAlpha = 1;
    };
  }
  function glowStars(c, W, H, n, seed) { const r = rng(seed); for (let i = 0; i < n; i++) { const x = r() * W, y = r() * H, s = 2 + r() * 2.5; c.fillStyle = rad(c, x, y, 0, s * 7, [[0, "rgba(255,255,255,.9)"], [.15, "rgba(220,230,255,.35)"], [1, "rgba(220,230,255,0)"]]); c.fillRect(x - s * 7, y - s * 7, s * 14, s * 14); c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - s * 5, y); c.lineTo(x + s * 5, y); c.moveTo(x, y - s * 5); c.lineTo(x, y + s * 5); c.stroke(); } }
  function hill(c, W, H, baseY, amp, f, ph, color) { c.fillStyle = color; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) c.lineTo(x, baseY - Math.sin(x / W * Math.PI * f + ph) * amp - Math.sin(x / W * Math.PI * f * 3.1 + ph * 2) * amp * .18); c.lineTo(W, H); c.closePath(); c.fill(); }
  function pine(c, x, b, h, color) { c.fillStyle = color; const w = h * .32; c.beginPath(); c.moveTo(x, b - h); for (let k = 0; k < 4; k++) { const yy = b - h + h * (k + 1) / 4.3, ww = w * (k + 1) / 4; c.lineTo(x + ww, yy); c.lineTo(x + ww * .45, yy); } c.lineTo(x + w * .12, b); c.lineTo(x - w * .12, b); for (let k = 3; k >= 0; k--) { const yy = b - h + h * (k + 1) / 4.3, ww = w * (k + 1) / 4; c.lineTo(x - ww * .45, yy); c.lineTo(x - ww, yy); } c.closePath(); c.fill(); }
  function cloud(c, x, y, s, col, a, seed) { const r = rng(seed); for (let i = 0; i < 9; i++) { const cx = x + (r() - .5) * s * 2.2, cy = y + (r() - .6) * s * .55, rr = s * (.35 + r() * .45); c.fillStyle = rad(c, cx, cy, 0, rr, [[0, "rgba(" + col + "," + a + ")"], [.6, "rgba(" + col + "," + (a * .75) + ")"], [1, "rgba(" + col + ",0)"]]); c.beginPath(); c.arc(cx, cy, rr, 0, Math.PI * 2); c.fill(); } }
  function rays(c, cx, cy, n, len, col, seed) { const r = rng(seed); for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, w = .02 + r() * .05; c.fillStyle = lin(c, cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, [[0, "rgba(" + col + "," + (.10 + r() * .1) + ")"], [1, "rgba(" + col + ",0)"]]); c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a - w) * len, cy + Math.sin(a - w) * len); c.lineTo(cx + Math.cos(a + w) * len, cy + Math.sin(a + w) * len); c.closePath(); c.fill(); } }

  function streak(c, x, y, w, h, col, a) { c.save(); c.translate(x, y); c.scale(w / h, 1); c.fillStyle = rad(c, 0, 0, 0, h, [[0, "rgba(" + col + "," + a + ")"], [.5, "rgba(" + col + "," + (a * .5) + ")"], [1, "rgba(" + col + ",0)"]]); c.beginPath(); c.arc(0, 0, h, 0, Math.PI * 2); c.fill(); c.restore(); }
  function peaks(c, W, baseY, amp, seed, n, color) { const r = rng(seed); c.fillStyle = color; c.beginPath(); c.moveTo(0, baseY + 2); let x = 0; c.lineTo(0, baseY - r() * amp * .5); while (x < W) { const step = W / n * (.5 + r()); x += step / 2; c.lineTo(x, baseY - amp * (.45 + r() * .55)); x += step / 2; c.lineTo(x, baseY - amp * (.1 + r() * .35)); } c.lineTo(W + 10, baseY + 2); c.closePath(); c.fill(); }
  const NEW_BGS = {
    night: { name: "Night", classic: true, scrim: .3, ink: "#efe7d4", accent: "#d8b673", draw: classic({ bg: ["#1b2440", "#0b1020"], gold: "#d8b673", glow: "#c9a86733" }) },
    dawn: { name: "Dawn", classic: true, scrim: .45, ink: "#fff7ec", accent: "#ffe2a8", draw: classic({ bg: ["#3a2a5e", "#e08a5b"], gold: "#ffe2a8", glow: "#ffd9a044" }) },
    paper: { name: "Parchment", classic: true, light: true, scrim: .5, ink: "#3b2f22", accent: "#8a6420", draw: classic({ bg: ["#f7efdc", "#e9dcbc"], gold: "#8a6420", glow: "#8a642022" }) },
    moonlight: { name: "Moonlight", isNew: true, ink: "#f4f1ff", accent: "#e9dcaa", draw(c, W, H) {
      fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#03061a"], [.45, "#0d1b40"], [.8, "#25386a"], [1, "#3b4a7a"]]));
      fill(c, W, H, rad(c, W * .5, H * 1.05, 10, H * .7, [[0, "rgba(120,140,220,.35)"], [1, "rgba(120,140,220,0)"]]));
      stars(c, W, H * .8, 320, 61, 1.5, .85); glowStars(c, W, H * .6, 9, 62);
      const mx = W * .72, my = H * .15, mr = Math.min(W, H) * .1;
      fill(c, W, H, rad(c, mx, my, mr * .8, mr * 5, [[0, "rgba(240,230,190,.38)"], [.3, "rgba(200,200,240,.12)"], [1, "rgba(200,200,240,0)"]]));
      c.save(); c.beginPath(); c.arc(mx, my, mr, 0, Math.PI * 2); c.clip();
      fill(c, W, H, rad(c, mx - mr * .3, my - mr * .3, 2, mr * 1.3, [[0, "#fffbe8"], [1, "#e6dcb6"]]));
      const cr = rng(8); for (let i = 0; i < 9; i++) { c.fillStyle = "rgba(170,160,130," + (.12 + cr() * .12) + ")"; c.beginPath(); c.arc(mx + (cr() - .5) * mr * 1.6, my + (cr() - .5) * mr * 1.6, mr * (.06 + cr() * .14), 0, Math.PI * 2); c.fill(); }
      c.fillStyle = "rgba(12,22,56,.9)"; c.beginPath(); c.arc(mx - mr * .45, my - mr * .2, mr * .95, 0, Math.PI * 2); c.fill(); c.restore();
      fill(c, W, H, lin(c, 0, H * .72, 0, H * .86, [[0, "rgba(150,170,230,0)"], [.6, "rgba(150,170,230,.18)"], [1, "rgba(150,170,230,0)"]]));
      hill(c, W, H, H * .84, H * .035, 1.6, .4, "#141c3c"); hill(c, W, H, H * .9, H * .03, 2.3, 2.1, "#0a1028");
      const pr = rng(19); for (let i = 0; i < 14; i++) { const x = pr() * W, b = H * (.885 + pr() * .02); pine(c, x, b, H * (.05 + pr() * .05), "#060a1c"); }
      c.fillStyle = lin(c, 0, H * .93, 0, H, [[0, "#060a1c"], [1, "#03050f"]]); c.fillRect(0, H * .93, W, H * .07); grain(c, W, H, .06);
    } },
    lakeside: { name: "Lakeside", isNew: true, ink: "#fff8f0", accent: "#ffd9a0", scrim: .5, draw(c, W, H) {
      const hy = H * .7;
      const scene = () => {
        fill(c, W, H, lin(c, 0, 0, 0, hy, [[0, "#1c1846"], [.35, "#5a2d6e"], [.65, "#c8506a"], [.85, "#f5875a"], [1, "#ffc978"]]));
        fill(c, W, H, rad(c, W * .5, hy, 10, W * .75, [[0, "rgba(255,236,190,.95)"], [.18, "rgba(255,200,130,.55)"], [1, "rgba(255,170,120,0)"]]));
        c.fillStyle = "#fff3d6"; c.beginPath(); c.arc(W * .5, hy - 4, Math.min(W, H) * .07, Math.PI, 0); c.fill();
        streak(c, W * .25, hy * .5, W * .5, H * .012, "255,180,160", .35); streak(c, W * .7, hy * .36, W * .6, H * .016, "255,160,170", .3); streak(c, W * .6, hy * .66, W * .45, H * .01, "255,215,170", .4); streak(c, W * .15, hy * .78, W * .4, H * .008, "255,220,180", .35);
        peaks(c, W, hy, H * .09, 23, 7, "#6b3a62"); peaks(c, W, hy, H * .05, 29, 11, "#3f2148");
        c.fillStyle = "#2a1636"; c.fillRect(0, hy - 6, W, H);
      };
      c.save(); c.beginPath(); c.rect(0, 0, W, hy); c.clip(); scene(); c.restore();
      c.save(); c.beginPath(); c.rect(0, hy, W, H - hy); c.clip(); c.translate(0, hy * 2); c.scale(1, -1); scene(); c.restore();
      c.fillStyle = lin(c, 0, hy, 0, H, [[0, "rgba(30,16,50,.35)"], [1, "rgba(14,8,28,.9)"]]); c.fillRect(0, hy, W, H - hy);
      const r = rng(31); for (let i = 0; i < 70; i++) { const y = hy + 8 + Math.pow(r(), 1.6) * (H - hy), w = (20 + r() * 160) * (1 + (y - hy) / (H - hy)), x = W * .5 + (r() - .5) * W * .5 * (1 + (y - hy) / (H - hy)); c.fillStyle = "rgba(255,220,170," + (.08 + r() * .25) * (1 - (y - hy) / (H - hy) * .6) + ")"; c.fillRect(x - w / 2, y, w, 2 + r() * 2); }
      fill(c, W, H, lin(c, 0, hy - 3, 0, hy + 3, [[0, "rgba(255,230,190,0)"], [.5, "rgba(255,230,190,.45)"], [1, "rgba(255,230,190,0)"]])); grain(c, W, H, .05);
    } },
    field: { name: "Golden Field", isNew: true, ink: "#fffaf0", accent: "#fff0c2", scrim: .5, draw(c, W, H) {
      const hy = H * .72, sx = W * .5, sy = hy - H * .015;
      fill(c, W, H, lin(c, 0, 0, 0, hy, [[0, "#3e5f8a"], [.4, "#9c8db0"], [.75, "#f2a65a"], [1, "#ffd892"]]));
      rays(c, sx, sy, 26, H * .9, "255,236,180", 12);
      fill(c, W, H, rad(c, sx, sy, 4, W * .9, [[0, "rgba(255,250,225,1)"], [.06, "rgba(255,240,190,.9)"], [.25, "rgba(255,200,120,.35)"], [1, "rgba(255,190,110,0)"]]));
      streak(c, W * .75, hy * .22, W * .55, H * .014, "255,230,205", .45); streak(c, W * .2, hy * .12, W * .45, H * .011, "255,240,220", .4); streak(c, W * .4, hy * .4, W * .6, H * .01, "255,215,170", .35);
      ridge(c, W, H, hy, H * .02, 51, "rgba(120,90,80,.55)", 12);
      c.fillStyle = lin(c, 0, hy, 0, H, [[0, "#d9a24a"], [.35, "#b07524"], [1, "#4a2a0c"]]); c.fillRect(0, hy, W, H - hy);
      fill(c, W, H, rad(c, sx, hy, 4, W * .8, [[0, "rgba(255,230,160,.55)"], [1, "rgba(255,230,160,0)"]]));
      const r = rng(77);
      for (let L = 0; L < 3; L++) { const n = [220, 150, 70][L], y0 = hy + (H - hy) * [.15, .45, .75][L], len = (H - hy) * [.18, .32, .55][L], lw = [1.5, 2.5, 4][L];
        for (let i = 0; i < n; i++) { const x = r() * W, b = y0 + r() * (H - y0), l = len * (.6 + r() * .6), bend = (r() - .4) * l * .35; const lit = r() < .35;
          c.strokeStyle = lit ? "rgba(255,214,130," + (.5 + L * .15) + ")" : "rgba(" + (60 - L * 15) + "," + (35 - L * 10) + ",10," + (.55 + L * .15) + ")"; c.lineWidth = lw; c.beginPath(); c.moveTo(x, b); c.quadraticCurveTo(x + bend * .3, b - l * .6, x + bend, b - l); c.stroke();
          if (L > 0 && r() < .5) { c.fillStyle = lit ? "rgba(255,220,140,.85)" : "rgba(70,40,12,.85)"; c.beginPath(); c.ellipse(x + bend, b - l, lw * 1.6, lw * 5, Math.atan2(bend, l) * .8, 0, Math.PI * 2); c.fill(); } } }
      fill(c, W, H, lin(c, 0, H * .9, 0, H, [[0, "rgba(30,15,5,0)"], [1, "rgba(30,15,5,.7)"]])); grain(c, W, H, .06);
    } },
    neon: { name: "Neon", isNew: true, ink: "#ffffff", accent: "#7ff3ff", scrim: .38, draw(c, W, H) {
      const hy = H * .62;
      const sky = lin(c, 0, 0, 0, hy, [[0, "#0a0220"], [.5, "#2c0b52"], [.85, "#8a1a7a"], [1, "#ff3d8b"]]); fill(c, W, H, sky);
      stars(c, W, hy * .7, 160, 91, 1.4, .8);
      const sr = Math.min(W, H) * .2, scy = hy - sr * .45;
      fill(c, W, H, rad(c, W / 2, scy, sr * .5, sr * 2.6, [[0, "rgba(255,80,160,.45)"], [1, "rgba(255,80,160,0)"]]));
      c.save(); c.beginPath(); c.arc(W / 2, scy, sr, 0, Math.PI * 2); c.clip();
      fill(c, W, H, lin(c, 0, scy - sr, 0, scy + sr, [[0, "#ffe66d"], [.5, "#ff9a3d"], [1, "#ff2e88"]]));
      c.fillStyle = sky; for (let k = 0; k < 7; k++) { const y = scy + sr * (.05 + k * .14), th = 3 + k * 3.2; c.fillRect(W / 2 - sr, y, sr * 2, th); }
      c.restore();
      hill(c, W, H, hy, H * .05, 2.2, 1.2, "#1a0633");
      c.strokeStyle = "rgba(255,90,200,.8)"; c.lineWidth = 3; c.beginPath(); for (let x = 0; x <= W + 10; x += 10) { const y = hy - Math.sin(x / W * Math.PI * 2.2 + 1.2) * H * .05 - Math.sin(x / W * Math.PI * 2.2 * 3.1 + 2.4) * H * .009; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
      c.fillStyle = lin(c, 0, hy, 0, H, [[0, "#1a0436"], [1, "#05010f"]]); c.fillRect(0, hy, W, H - hy);
      c.save(); c.beginPath(); c.rect(0, hy, W, H - hy); c.clip(); c.strokeStyle = "rgba(255,60,200,.7)"; c.lineWidth = 2.5; c.shadowColor = "rgba(255,60,200,.9)"; c.shadowBlur = 12;
      for (let k = -14; k <= 14; k++) { c.beginPath(); c.moveTo(W / 2 + k * W * .02, hy); c.lineTo(W / 2 + k * W * .32, H); c.stroke(); }
      for (let k = 0; k < 14; k++) { const t = Math.pow(k / 13, 2.1), y = hy + t * (H - hy); c.globalAlpha = .35 + t * .65; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      c.restore(); c.globalAlpha = 1;
      fill(c, W, H, lin(c, 0, hy - H * .02, 0, hy + H * .06, [[0, "rgba(255,80,180,0)"], [.4, "rgba(255,80,180,.35)"], [1, "rgba(255,80,180,0)"]])); grain(c, W, H, .05);
    } },
    marble: { name: "Marble", isNew: true, light: true, ink: "#26221e", accent: "#9a7230", scrim: .6, draw(c, W, H) {
      fill(c, W, H, lin(c, 0, 0, W, H, [[0, "#fbfaf7"], [.5, "#efece6"], [1, "#e4e0d8"]]));
      const r = rng(2024);
      const vein = (x, y, ang, len, steps, col, lw, blur) => { c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = "round"; c.shadowColor = col; c.shadowBlur = blur; c.beginPath(); c.moveTo(x, y); for (let i = 0; i < steps; i++) { ang += (r() - .5) * .38; const d = len / steps; const nx = x + Math.cos(ang) * d, ny = y + Math.sin(ang) * d; c.quadraticCurveTo(x + Math.cos(ang + (r() - .5)) * d * .5, y + Math.sin(ang + (r() - .5)) * d * .5, nx, ny); x = nx; y = ny; } c.stroke(); c.restore(); };
      for (let i = 0; i < 10; i++) { const x = r() * W, y = r() * H, rr = W * (.2 + r() * .35); fill(c, W, H, rad(c, x, y, 0, rr, [[0, "rgba(150,148,160," + (.04 + r() * .05) + ")"], [1, "rgba(150,148,160,0)"]])); }
      for (let i = 0; i < 16; i++) vein(r() * W, r() * H, .6 + (r() - .5) * .8, H * (.4 + r() * .5), 22, "rgba(110,108,118," + (.07 + r() * .1) + ")", 3 + r() * 14, 24);
      for (let i = 0; i < 22; i++) vein(r() * W, r() * H, .8 + (r() - .5) * 1.2, H * (.15 + r() * .3), 14, "rgba(90,88,96," + (.08 + r() * .1) + ")", .8 + r() * 1.5, 2);
      for (let i = 0; i < 3; i++) { const x = W * (.1 + i * .38), y = H * (.05 + r() * .2); vein(x, y, 1.1 + (r() - .5) * .5, H * .9, 30, "rgba(196,150,62,.35)", 7, 10); }
      for (let i = 0; i < 3; i++) { const x = W * (.1 + i * .38) + 3, y = H * (.05 + rng(7 + i)() * .2); vein(x, y, 1.1, H * .9, 30, "rgba(176,128,40,.55)", 2, 3); }
      fill(c, W, H, rad(c, W * .5, H * .45, 10, Math.max(W, H) * .7, [[0, "rgba(255,255,255,.35)"], [1, "rgba(255,255,255,0)"]])); grain(c, W, H, .05);
    } },
    clouds: { name: "Heaven", isNew: true, light: true, ink: "#2e2450", accent: "#7a4f9e", scrim: .6, draw(c, W, H) {
      fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#7fb6f2"], [.4, "#b9b4f0"], [.7, "#f0c4e4"], [1, "#ffe1d0"]]));
      rays(c, W * .5, -H * .05, 30, H * 1.2, "255,255,240", 5);
      fill(c, W, H, rad(c, W * .5, 0, 10, W * .9, [[0, "rgba(255,252,235,.85)"], [1, "rgba(255,252,235,0)"]]));
      [[.15, .16, .2, 1], [.85, .24, .24, 2], [.5, .08, .15, 3], [.1, .9, .35, 4], [.6, .95, .4, 5], [.95, .85, .3, 6], [.35, .82, .25, 7], [.8, .7, .16, 8]].forEach(([x, y, s, sd]) => { cloud(c, W * x + 6, H * y + 14, W * s, "180,150,200", .25, sd); cloud(c, W * x, H * y, W * s, "255,255,255", .8, sd); });
      grain(c, W, H, .04);
    } }
  };
  const PATTERN_BGS = {
    tiles: { name: "Tiles", isNew: true, ink: "#fbf4e2", accent: "#e8c987", scrim: .5, draw(c, W, H) {
      fill(c, W, H, lin(c, 0, 0, W, H, [[0, "#13304a"], [1, "#0a1a2c"]]));
      const s = 120; c.save(); c.strokeStyle = "rgba(232,201,135,.22)"; c.lineWidth = 3;
      for (let y = -s; y < H + s; y += s) for (let x = -s; x < W + s; x += s) {
        const cx = x + ((y / s) % 2 ? s / 2 : 0), cy = y;
        c.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? s * .2 : s * .45; c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } c.closePath(); c.stroke();
        c.beginPath(); c.arc(cx, cy, s * .09, 0, Math.PI * 2); c.stroke();
      }
      c.restore(); vignette(c, W, H, .55); grain(c, W, H, .05);
    } },
    olive: { name: "Olive", isNew: true, light: true, ink: "#2c3220", accent: "#5f6b2c", scrim: .6, draw(c, W, H) {
      fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#f4f1e4"], [1, "#e4e0c8"]]));
      const r = rng(4242), leaf = (x, y, a, L) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * .5, -L * .22, L, 0); c.quadraticCurveTo(L * .5, L * .22, 0, 0); c.fill(); c.restore(); };
      for (let i = 0; i < 26; i++) {
        const x0 = r() * W, y0 = r() * H, a0 = r() * Math.PI * 2, len = 160 + r() * 140;
        c.strokeStyle = "rgba(95,107,44,.28)"; c.lineWidth = 3; c.beginPath(); c.moveTo(x0, y0); const x1 = x0 + Math.cos(a0) * len, y1 = y0 + Math.sin(a0) * len; c.lineTo(x1, y1); c.stroke();
        for (let k = 1; k < 7; k++) { const t = k / 7, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t; c.fillStyle = "rgba(" + (95 + (r() * 30 | 0)) + ",107,44," + (.16 + r() * .14) + ")"; leaf(px, py, a0 + (k % 2 ? .9 : -.9), 38 + r() * 20); }
        if (r() < .4) { c.fillStyle = "rgba(60,64,30,.3)"; c.beginPath(); c.ellipse(x1, y1, 9, 12, a0, 0, Math.PI * 2); c.fill(); }
      }
      fill(c, W, H, rad(c, W / 2, H / 2, 10, Math.max(W, H) * .6, [[0, "rgba(255,255,248,.55)"], [1, "rgba(255,255,248,0)"]])); grain(c, W, H, .04);
    } }
  };
  const BGS = Object.assign({}, NEW_BGS, PATTERN_BGS, OLD_BGS);
  const FONTS = {
    classic: { name: "Classic", css: (px) => "600 " + px + "px Fraunces, Georgia, serif", load: "600 60px Fraunces" },
    book: { name: "Book", css: (px) => "400 " + px + "px 'Source Serif 4', Georgia, serif", load: "400 60px 'Source Serif 4'" },
    italic: { name: "Italic", css: (px) => "italic 400 " + px + "px 'Source Serif 4', Georgia, serif", load: "italic 400 60px 'Source Serif 4'" },
    modern: { name: "Modern", css: (px) => "700 " + px + "px system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif", load: null }
  };
  const SIZES = { wall: { name: "Wallpaper", w: 1080, h: 1920 }, square: { name: "Square", w: 1080, h: 1080 } };
  function phoneSize() {
    const dpr = Math.min(4, window.devicePixelRatio || 1), sw = (screen && screen.width) || innerWidth, sh = (screen && screen.height) || innerHeight;
    let w = Math.round(Math.min(sw, sh) * dpr), hh = Math.round(Math.max(sw, sh) * dpr);
    if (hh / w < 1.6 || w < 640 || Math.min(sw, sh) > 600) { w = 1080; hh = 2400; }
    const k = Math.min(1, 3200 / hh); return { w: Math.round(w * k), h: Math.round(hh * k) };
  }
  SIZES.lock = { name: "Lock screen", get w() { return phoneSize().w; }, get h() { return phoneSize().h; }, phone: true };
  SIZES.home = { name: "Home screen", get w() { return phoneSize().w; }, get h() { return phoneSize().h; }, phone: true };
  const ZONES = { wall: [.30, .76], square: [.14, .74], lock: [.36, .80], home: [.10, .46] };
  const IMG_DEF = { bg: "midnight", font: "classic", align: "center", size: 100, format: "wall", mark: true, shadow: true, text: "auto" };
  const imgPrefs = () => { const p = Object.assign({}, IMG_DEF, load(K_IMG, {})); if (!BGS[p.bg]) p.bg = IMG_DEF.bg; if (!FONTS[p.font]) p.font = IMG_DEF.font; if (!SIZES[p.format]) p.format = IMG_DEF.format; if (!/^(left|center|right)$/.test(p.align)) p.align = "center"; if (!/^(auto|light|dark)$/.test(p.text)) p.text = "auto"; p.size = Math.max(70, Math.min(140, +p.size || 100)); return p; };

  function wrapLines(ctx, text, maxW) {
    const toks = String(text).match(/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]|[^\s\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]+|\s+/g) || [], lines = []; let line = "", gap = false;
    for (const w of toks) { if (/^\s+$/.test(w)) { gap = true; continue; } const t = line ? line + (gap ? " " : "") + w : w; gap = false; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines;
  }
  async function fontsReady(fontKey) {
    const f = FONTS[fontKey]; const list = ["600 40px Fraunces"]; if (f && f.load) list.push(f.load);
    try { await Promise.race([Promise.all(list.map(x => document.fonts.load(x))), new Promise(r => setTimeout(r, 1500))]); } catch {}
  }
  async function renderImage(canvas, d, o) {
    o = Object.assign({}, imgPrefs(), o || {});
    const S = SIZES[o.format], font = FONTS[o.font];
    const scale = (o.scale || 1) * S.w / 1080, W = 1080, H = S.h * 1080 / S.w;
    const bg0 = BGS[o.bg], tc = o.text === "light" || o.text === "dark" ? o.text : "auto";
    const bg = tc === "auto" ? bg0 : Object.assign({}, bg0, tc === "dark" ? { light: true, ink: "#1f1a14", accent: "#7a5418" } : { light: false, ink: "#fffaf2", accent: "#f3d8a0" });
    if (tc !== "auto" && !!bg0.light !== !!bg.light) bg.scrim = Math.max(bg0.scrim != null ? bg0.scrim : .5, .55);
    canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
    await fontsReady(o.font);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.save(); bg0.draw(ctx, W, H); ctx.restore(); ctx.globalAlpha = 1;
    const Z = ZONES[o.format] || ZONES.wall, padX = 110, top = H * Z[0], bottom = H * Z[1];
    const maxW = W - padX * 2;
    const text = LQ + String(d.text || "").trim().replace(/^["\u201C]+|["\u201D]+$/g, "") + RQ;
    const maxPx = Math.round((o.format === "square" ? 70 : o.format === "home" ? 74 : 84) * o.size / 100), minPx = 26;
    let px = maxPx, lines = [], lh = 0;
    for (; px >= minPx; px -= 2) { ctx.font = font.css(px); lines = wrapLines(ctx, text, maxW); lh = px * 1.38; if (lines.length * lh <= bottom - top) break; }
    const blockH = lines.length * lh;
    const x = o.align === "left" ? padX : o.align === "right" ? W - padX : W / 2;
    ctx.textAlign = o.align; ctx.textBaseline = "alphabetic";
    const y0 = top + (bottom - top - blockH) / 2;
    const sa = bg.scrim != null ? bg.scrim : bg.light ? .55 : .42;
    const panel = rad(ctx, W / 2, y0 + blockH / 2, 10, Math.max(maxW, blockH) * .75, bg.light ? [[0, "rgba(255,255,255," + sa + ")"], [1, "rgba(255,255,255,0)"]] : [[0, "rgba(0,0,0," + sa + ")"], [1, "rgba(0,0,0,0)"]]);
    ctx.fillStyle = panel; ctx.fillRect(0, 0, W, H);
    if (bg.classic && o.mark) { ctx.save(); ctx.fillStyle = bg.accent; ctx.textAlign = "center"; ctx.font = "600 30px Fraunces, Georgia, serif"; const hs = String.fromCharCode(8202); ctx.fillText(("\u2726  BIBLEY  \u2726").split("").join(hs), W / 2, Math.max(150, y0 - Math.max(70, px * 1.1))); ctx.restore(); }
    ctx.fillStyle = bg.ink; ctx.font = font.css(px);
    try { ctx.direction = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/.test(text) ? "rtl" : "ltr"; } catch (e) {}
    const sh = o.shadow !== false;
    ctx.shadowColor = bg.light ? "rgba(255,255,255,.6)" : "rgba(0,0,0,.45)"; ctx.shadowBlur = sh ? 18 : 0; ctx.shadowOffsetY = sh ? 2 : 0;
    let y = y0 + px;
    for (const l of lines) { ctx.fillText(l, x, y); y += lh; }
    try { ctx.direction = "ltr"; } catch (e) {}
    const refY = y0 + blockH + Math.max(70, px * .9);
    ctx.shadowBlur = sh ? 10 : 0; ctx.fillStyle = bg.accent;
    const lineX = o.align === "left" ? padX : o.align === "right" ? W - padX - 90 : W / 2 - 45;
    ctx.fillRect(lineX, refY - Math.max(46, px * .7), 90, 4);
    ctx.font = "600 " + Math.round(Math.max(40, px * .62)) + "px Fraunces, Georgia, serif";
    ctx.fillText(String(d.ref || ""), x, refY + 12);
    if (d.version) { ctx.globalAlpha = .82; ctx.fillStyle = bg.ink; ctx.font = "400 " + Math.round(Math.max(28, px * .4)) + "px 'Source Serif 4', Georgia, serif"; ctx.fillText(vname(d.version), x, refY + 12 + Math.max(50, px * .62)); ctx.globalAlpha = 1; }
    if (o.mark && !bg.classic) { ctx.shadowBlur = 0; ctx.globalAlpha = .6; ctx.fillStyle = bg.accent; ctx.textAlign = "center"; ctx.font = "600 28px Fraunces, Georgia, serif"; ctx.fillText("B I B L E Y", W / 2, o.format === "home" ? H * .52 : H - (o.format === "square" ? 70 : o.format === "lock" ? H * .14 : 150)); ctx.globalAlpha = 1; }
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    if (o.zones && SIZES[o.format].phone) {
      ctx.save(); ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 3; ctx.setLineDash([14, 12]);
      const box = (y, hh, label) => { ctx.fillRect(0, y, W, hh); ctx.strokeRect(24, y + 12, W - 48, hh - 24); ctx.setLineDash([]); ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = "500 34px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(label, W / 2, y + hh / 2 + 12); ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.setLineDash([14, 12]); };
      if (o.format === "lock") { box(H * .06, H * .24, "Clock"); box(H * .86, H * .12, "Shortcuts"); }
      else { box(0, H * .07, "Status bar"); box(H * .54, H * .30, "App icons"); box(H * .86, H * .14, "Dock"); }
      ctx.restore();
    }
    return canvas;
  }
  const fileName = (d, o) => (String(d.ref || "verse").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "verse") + "-" + ({ wall: "wallpaper", lock: "lock-screen", home: "home-screen" }[o.format] || "square") + ".png";
  const toBlob = cv => new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error("no-blob")), "image/png"));
  async function downloadBlob(b, name) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  function imageMaker(d, init) {
    if (!d || !d.text) { toast("Pick a verse first"); return; }
    let o = Object.assign(imgPrefs(), init || {});
    openSheet("image", "Make a verse image", body => {
      const seg = (k, opts) => '<div class="fx-seg st-seg" data-k="' + k + '">' + opts.map(([v, l]) => '<button type="button" data-v="' + v + '" class="' + (String(o[k]) === String(v) ? "on" : "") + '">' + l + "</button>").join("") + "</div>";
      const el = h('<div class="st-maker">' +
        '<div class="st-preview" data-format="' + o.format + '"><canvas aria-label="Verse image preview"></canvas></div>' +
        '<div class="fx-set"><label class="h">Size</label>' + seg("format", [["lock", "Lock screen"], ["home", "Home screen"], ["wall", "9:16"], ["square", "Square"]]) + "</div>" +
        '<label class="st-check st-zones"' + (SIZES[o.format].phone ? "" : " hidden") + '><input type="checkbox" data-z="1" checked> Show where the clock and icons go</label>' +
        '<div class="fx-set"><label class="h">Background</label><div class="st-bgs" role="group" aria-label="Background">' + Object.keys(BGS).map(k => '<button type="button" class="st-bg ' + (k === o.bg ? "on" : "") + '" data-bg="' + k + '" aria-label="' + BGS[k].name + '" title="' + BGS[k].name + '"><canvas width="90" height="120"></canvas>' + (BGS[k].isNew ? '<i class="st-new">NEW</i>' : "") + "<span>" + BGS[k].name + "</span></button>").join("") + "</div></div>" +
        '<div class="fx-set"><label class="h">Font</label>' + seg("font", Object.keys(FONTS).map(k => [k, FONTS[k].name])) + "</div>" +
        '<div class="fx-set"><label class="h">Align</label>' + seg("align", [["left", "Left"], ["center", "Center"], ["right", "Right"]]) + "</div>" +
        '<div class="fx-set"><label class="h">Text colour</label>' + seg("text", [["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]]) + "</div>" +
        '<div class="fx-set"><label class="h"><span>Text size</span><span class="st-sz">' + o.size + '%</span></label><input class="fx-range" type="range" min="70" max="140" step="5" value="' + o.size + '" aria-label="Text size"></div>' +
        '<label class="st-check"><input type="checkbox" data-o="mark" ' + (o.mark ? "checked" : "") + '> Show the Bibley mark</label>' +
        '<label class="st-check"><input type="checkbox" data-o="shadow" ' + (o.shadow !== false ? "checked" : "") + '> Text shadow</label>' +
        '<p class="u-m-4px-2px-10px st-wphow" ' + (SIZES[o.format].phone ? "" : "hidden ") + '><button type="button" data-a="how" class="u-bd-0 u-bg-none u-c-gold u-td-underline u-cur-pointer u-font-inherit u-p-0">How to set it as your wallpaper</button></p>' +
        '<div class="fx-row st-actions"><button class="u-flex-1 fx-btn primary" data-a="share" type="button">' + ICON.share + " Share</button>" +
        '<button class="u-flex-1 fx-btn" data-a="dl" type="button">' + ICON.download + " Download</button></div></div>");
      body.append(el);
      const cv = el.querySelector(".st-preview canvas"), pv = el.querySelector(".st-preview");
      el.querySelectorAll(".st-bg canvas").forEach((t, n) => setTimeout(() => { const k = t.closest(".st-bg").dataset.bg; const big = document.createElement("canvas"); big.width = 270; big.height = 360; const bc = big.getContext("2d"); bc.save(); bc.scale(.25, .1875); BGS[k].draw(bc, 1080, 1920); bc.restore(); t.getContext("2d").drawImage(big, 0, 0, 90, 120); }, 40 + n * 12));
      let busy = null, again = false, zones = true;
      const redraw = async () => { if (busy) { again = true; return busy; } busy = renderImage(cv, d, Object.assign({}, o, { scale: .5, zones })).catch(e => console.warn(e)); await busy; busy = null; if (again) { again = false; redraw(); } };
      const full = async () => { const c = document.createElement("canvas"); await renderImage(c, d, Object.assign({}, o, { scale: 1, zones: false })); return c; };
      const zi = el.querySelector("[data-z]"); zi.onchange = () => { zones = zi.checked; redraw(); };
      const persist = () => save(K_IMG, o);
      let made = false; const madeOne = () => { if (made) return; made = true; try { document.dispatchEvent(new CustomEvent("bibley:image-made", { detail: { ref: d.ref } })); } catch (e) {} };
      el.querySelectorAll(".st-seg").forEach(s => s.querySelectorAll("button").forEach(b => b.onclick = () => {
        o[s.dataset.k] = b.dataset.v; s.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
        if (s.dataset.k === "format") { pv.dataset.format = o.format; el.querySelector(".st-zones").hidden = !SIZES[o.format].phone; } persist(); redraw();
      }));
      el.querySelectorAll(".st-bg").forEach(b => b.onclick = () => { o.bg = b.dataset.bg; el.querySelectorAll(".st-bg").forEach(x => x.classList.toggle("on", x === b)); persist(); redraw(); });
      const r = el.querySelector(".fx-range"); r.oninput = () => { o.size = +r.value; el.querySelector(".st-sz").textContent = r.value + "%"; persist(); redraw(); };
      el.querySelectorAll(".st-check input[data-o]").forEach(i => i.onchange = e => { o[i.dataset.o] = e.target.checked; persist(); redraw(); });
      el.querySelector('[data-a="dl"]').onclick = async () => { const b = await toBlob(await full()); api._lastBlob = b; madeOne(); await downloadBlob(b, fileName(d, o)); toast("Image saved to Downloads"); };
      el.querySelector('[data-a="share"]').onclick = async () => {
        const b = await toBlob(await full()); api._lastBlob = b; madeOne(); const name = fileName(d, o);
        const file = new File([b], name, { type: "image/png" });
        if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: d.ref, text: d.ref + (d.version ? " (" + vname(d.version) + ")" : "") }); }
          catch (e) { if (e && e.name !== "AbortError") { await downloadBlob(b, name); toast("Sharing isn't available, so it was downloaded"); } }
        } else { await downloadBlob(b, name); toast("Sharing isn't available here, so it was downloaded"); }
      };
      el.querySelector('[data-a="how"]').onclick = () => { if (window.BibleySettings && window.BibleySettings.openTip) window.BibleySettings.openTip("Verse wallpapers"); };
      el.querySelectorAll(".st-seg[data-k=format] button").forEach(b => b.addEventListener("click", () => { el.querySelector(".st-wphow").hidden = !SIZES[o.format].phone; }));
      const NATW = window.BibleyDeviceNative && typeof window.BibleyDeviceNative.setWallpaper === "function" ? window.BibleyDeviceNative : null;
      if (NATW) { const sb = h('<button class="u-flex-1 fx-btn" data-a="setwp" type="button">Set as wallpaper</button>'); el.querySelector(".st-actions").appendChild(sb);
        sb.onclick = async () => { const c = await full(); madeOne(); let r = ""; try { r = NATW.setWallpaper(c.toDataURL("image/png"), o.format === "home" ? "home" : o.format === "lock" ? "lock" : "both"); } catch (e) { r = "error"; } toast(r === "ok" ? "Wallpaper set" : "Couldn't set it here; use Download instead"); }; }
      redraw();
    });
  }

  const LEVELS = ["Read it", "A few hidden", "Half hidden", "Most hidden", "First letters", "All hidden"];
  const memAll = () => { const d = load(K_MEM, {}); return d && typeof d === "object" && d.verses && typeof d.verses === "object" ? d : { v: 1, verses: {} }; };
  const memKey = d => d.key || ("ref:" + String(d.ref || "").replace(/\s+/g, "_"));
  function memGet(d) { return memAll().verses[memKey(d)] || null; }
  function memPut(d, patch) {
    const all = memAll(), k = memKey(d); const cur = all.verses[k] || { ref: d.ref, text: d.text, version: d.version || "", bookIdx: d.bookIdx, chapter: d.chapter, verseNum: d.verseNum, added: Date.now(), level: 0, best: 0, tries: 0 };
    all.verses[k] = Object.assign(cur, { text: d.text || cur.text, ref: d.ref || cur.ref }, patch || {}); all.v = 1; save(K_MEM, all); return all.verses[k];
  }
  function memDel(k) { const all = memAll(); delete all.verses[k]; save(K_MEM, all); }
  const words = t => String(t || "").trim().split(/\s+/).filter(Boolean);
  const norm = w => String(w).toLowerCase().replace(/[\u2019']/g, "").replace(/[^a-z0-9]/g, "");
  function hideOrder(n, seedStr) { let s = 0; for (const ch of seedStr) s = (s * 31 + ch.charCodeAt(0)) >>> 0; const r = rng(s || 1); const idx = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } return idx; }
  function maskedHtml(text, level, seed) {
    const ws = words(text), n = ws.length, ord = hideOrder(n, seed);
    const frac = [0, .25, .5, .75, 1, 1][level]; const hidden = new Set(ord.slice(0, Math.round(n * frac)));
    return ws.map((w, i) => {
      if (!hidden.has(i)) return '<span class="st-w">' + esc(w) + "</span>";
      const m = w.match(/^([^A-Za-z0-9]*)([A-Za-z0-9][\s\S]*?)([^A-Za-z0-9]*)$/) || ["", "", w, ""];
      const core = m[2] || w;
      const shown = level === 4 ? esc(core[0]) + '<i>' + "_".repeat(Math.max(1, Math.min(8, core.length - 1))) + "</i>" : '<i>' + "_".repeat(Math.max(2, Math.min(10, core.length))) + "</i>";
      return '<span class="st-w">' + esc(m[1]) + '<button type="button" class="st-blank" data-w="' + esc(core) + '" aria-label="Hidden word, tap to peek">' + shown + "</button>" + esc(m[3]) + "</span>";
    }).join(" ");
  }
  function score(target, typed) {
    const T = words(target).map(norm).filter(Boolean), Y = words(typed).map(norm).filter(Boolean);
    const m = T.length, n = Y.length, dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
    for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) dp[i][j] = T[i] === Y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const ok = new Array(m).fill(false); let i = 0, j = 0;
    while (i < m && j < n) { if (T[i] === Y[j]) { ok[i] = true; i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
    const hit = ok.filter(Boolean).length, extra = Math.max(0, n - hit);
    const pct = m ? Math.max(0, Math.round(100 * (hit - extra * .5) / m)) : 0;
    return { pct: Math.min(100, pct), ok, hit, total: m };
  }
  function memorize(d, startLevel) {
    if (!d || !d.text) { toast("Pick a verse first"); return; }
    const rec = memPut(d, {}); let level = typeof startLevel === "number" ? startLevel : Math.min(rec.level || 0, 5);
    const seed = memKey(d);
    openSheet("memorize", "Memorize " + DOT + " " + d.ref, body => {
      const el = h('<div class="st-mem">' +
        '<div class="st-levels" role="group" aria-label="Level">' + LEVELS.map((l, i) => '<button type="button" class="st-lv" data-l="' + i + '" aria-label="Level ' + (i + 1) + ": " + l + '"></button>').join("") + "</div>" +
        '<div class="st-lvname"></div><div class="fx-vtext st-text" aria-live="polite"></div>' +
        '<p class="fx-muted st-hint">Say it out loud. Tap a blank to peek.</p>' +
        '<div class="fx-row"><button class="u-flex-1 fx-btn" data-a="less" type="button">Show more</button><button class="u-flex-1 fx-btn primary" data-a="more" type="button">Hide more</button></div>' +
        '<div class="u-h-10px"></div><button class="fx-btn block" data-a="test" type="button">' + ICON.check + " Test me: type it from memory</button>" +
        '<div class="st-test" hidden><textarea class="fx-textarea" rows="4" placeholder="Type the verse from memory..." aria-label="Type the verse from memory" autocapitalize="sentences"></textarea>' +
        '<div class="u-mt-8px fx-row"><button class="u-flex-1 fx-btn primary" data-a="check" type="button">Check</button><button class="fx-btn" data-a="hide" type="button">Back</button></div><div class="st-result"></div></div>' +
        '<div class="st-foot fx-muted"></div>' +
        '<button class="u-mt-10px fx-btn small block" data-a="list" type="button">' + ICON.brain + " My memory verses</button></div>");
      body.append(el);
      const txt = el.querySelector(".st-text"), foot = el.querySelector(".st-foot");
      const draw = () => {
        txt.innerHTML = maskedHtml(d.text, level, seed);
        el.querySelector(".st-lvname").textContent = "Step " + (level + 1) + " of 6 " + DOT + " " + LEVELS[level];
        el.querySelectorAll(".st-lv").forEach((b, i) => { b.classList.toggle("on", i <= level); b.classList.toggle("cur", i === level); });
        el.querySelector('[data-a="less"]').disabled = level === 0; el.querySelector('[data-a="more"]').disabled = level === 5;
        const r = memGet(d) || rec; foot.textContent = r.best ? "Best test score: " + r.best + "%" + (r.best >= 90 ? " " + DOT + " memorized!" : "") : "Not tested yet";
        txt.querySelectorAll(".st-blank").forEach(b => b.onclick = () => { b.classList.add("peek"); b.textContent = b.dataset.w; setTimeout(() => { if (b.isConnected) { b.classList.remove("peek"); draw(); } }, 1600); });
      };
      const setLevel = l => { level = Math.max(0, Math.min(5, l)); const r = memGet(d) || rec; if (level > (r.level || 0)) memPut(d, { level }); draw(); };
      el.querySelector('[data-a="more"]').onclick = () => setLevel(level + 1);
      el.querySelector('[data-a="less"]').onclick = () => setLevel(level - 1);
      el.querySelectorAll(".st-lv").forEach(b => b.onclick = () => setLevel(+b.dataset.l));
      const test = el.querySelector(".st-test"), ta = test.querySelector("textarea"), res = el.querySelector(".st-result");
      el.querySelector('[data-a="test"]').onclick = () => { test.hidden = false; txt.innerHTML = maskedHtml(d.text, 5, seed); res.innerHTML = ""; setTimeout(() => { try { ta.focus(); } catch {} }, 150); };
      el.querySelector('[data-a="hide"]').onclick = () => { test.hidden = true; draw(); };
      el.querySelector('[data-a="check"]').onclick = () => {
        if (!ta.value.trim()) { toast("Type what you remember first"); return; }
        const s = score(d.text, ta.value), r = memGet(d) || rec;
        const best = Math.max(r.best || 0, s.pct); memPut(d, { best, tries: (r.tries || 0) + 1, lastScore: s.pct, practiced: Date.now(), mastered: best >= 90 || !!r.mastered });
        const ws = words(d.text); let k = 0;
        const marked = ws.map(w => { const isWord = !!norm(w); const good = isWord ? s.ok[k++] : true; return '<span class="' + (good ? "st-ok" : "st-miss") + '">' + esc(w) + "</span>"; }).join(" ");
        const msg = s.pct >= 90 ? "You've got it memorized!" : s.pct >= 70 ? "So close. One more try?" : s.pct >= 40 ? "Good start. Practise a step back and try again." : "Keep going. Go back a step or two and say it out loud.";
        res.innerHTML = '<div class="st-score ' + (s.pct >= 90 ? "great" : "") + '"><b>' + s.pct + '%</b><span>' + s.hit + " of " + s.total + " words " + DOT + " " + msg + '</span></div><div class="fx-vtext st-diff">' + marked + "</div>";
        if (s.pct >= 90) toast("Memorized " + DOT + " " + d.ref, 2800);
        draw(); txt.innerHTML = maskedHtml(d.text, 5, seed);
      };
      el.querySelector('[data-a="list"]').onclick = memoryList;
      draw();
    });
  }
  function memoryList() {
    openSheet("memlist", "My memory verses", body => {
      const all = memAll().verses; const keys = Object.keys(all).sort((a, b) => (all[b].practiced || all[b].added || 0) - (all[a].practiced || all[a].added || 0));
      if (!keys.length) { body.append(h('<div class="fx-card"><p class="u-m-0 fx-muted">No memory verses yet. Tap any verse in the reader, then tap <b>Memorize</b>.</p></div>')); return; }
      const done = keys.filter(k => (all[k].best || 0) >= 90).length;
      body.append(h('<p class="u-m-0-0-10px fx-muted">' + keys.length + " verse" + (keys.length === 1 ? "" : "s") + " " + DOT + " " + done + " memorized</p>"));
      const list = h('<div class="st-memlist"></div>'); body.append(list);
      keys.forEach(k => {
        const r = all[k], pct = Math.round(((r.level || 0) / 5) * 100);
        const row = h('<div class="st-mrow"><button type="button" class="st-mopen"><div class="r">' + esc(r.ref) + ((r.best || 0) >= 90 ? ' <span class="st-badge">' + ICON.check + "</span>" : "") + '</div><div class="t">' + esc(r.text) + '</div><div class="st-bar"><i style="width:' + pct + '%"></i></div><div class="fx-muted st-msub">Step ' + ((r.level || 0) + 1) + "/6" + (r.best ? " " + DOT + " best " + r.best + "%" : "") + '</div></button><button type="button" class="st-mdel" aria-label="Remove ' + esc(r.ref) + '">&times;</button></div>');
        row.querySelector(".st-mopen").onclick = () => memorize(Object.assign({ key: k }, r));
        row.querySelector(".st-mdel").onclick = async () => { if (await bConfirm("Remove " + r.ref + " from your memory verses?", { title: "Remove verse?", okLabel: "Remove", danger: true })) { memDel(k); memoryList(); } };
        list.append(row);
      });
    });
  }

  try { localStorage.removeItem("bibley_page_anim"); } catch {}
  document.documentElement.classList.remove("st-pageturn");

  const APP_VERSION = "10.10.20";
  const K_SEEN_VER = "bibley_seen_version";
  const CHANGELOG = [
    { v: "10.10.20", date: "December 2026", items: [
      ["A new voice for Bibley AI", "The chat and Study Assistant now talk like a real person, give the verses behind every answer, stay truthful and fair when Christians disagree, and use only the Bible plus six approved sources: Strong's Concordance, the Treasury of Scripture Knowledge, Easton's Bible Dictionary, Josephus, the Nicene Creed and Matthew Henry."]
    ] },
    { v: "10.10.19", date: "December 2026", items: [
      ["A more lifelike loader", "The loading Bible now has a leather cover, page thickness, shading at the spine, a soft shadow, light rays and three pages that curl as they turn."]
    ] },
    { v: "10.10.18", date: "December 2026", items: [
      ["New loading animation", "While a chapter opens, the Bibley book now opens, turns a page and the cross glows, instead of grey flickering bars."]
    ] },
    { v: "10.10.17", date: "December 2026", items: [
      ["Bottom bar stays put", "The tabs at the bottom no longer swap places as you use the app. They always follow your order from The Potter\u2019s Wheel, and whatever doesn\u2019t fit goes under More."]
    ] },
    { v: "10.10.16", date: "December 2026", items: [
      ["Thinner side lines", "The thick coloured bar on the left of notes, quotes and warning boxes is gone. Every box now has the same thin line all the way round, so nothing covers the words."]
    ] },
    { v: "10.10.15", date: "December 2026", items: [
      ["Meet Bibley Xeon", "A new pick in the AI picker under Bibley Cloud: Bibley Xeon, Bibley's own small AI, made for fast answers."]
    ] },
    { v: "10.10.14", date: "December 2026", items: [
      ["A tidier Potter\u2019s Wheel", "The Potter\u2019s Wheel now opens to a short list: Colours & theme, Text & reading, Home screen, and Opening & wallpaper, each showing what you have set right now. Tap one to open it, and Back brings you to the list. Search in Settings still takes you straight to any setting."]
    ] },
    { v: "10.10.13", date: "December 2026", items: [
      ["Tidier book search", "Type in the Books search and everything it could mean shows in one list: Go to the verse or chapter first, then matching books, then search the verse text or find verses with AI. The Old / New tabs and bookmarks step aside while you type, and Enter opens the top row."]
    ] },
    { v: "10.10.12", date: "December 2026", items: [
      ["Bibley-styled time picker", "Every time setting, like the Night mode schedule, quiet hours, the daily verse and calendar events, now opens Bibley's own time picker in your theme: scroll wheels for the hour and minutes, AM or PM, and a keyboard button to type the time instead."],
      ["Study Assistant: more accurate answers", "Questions about a Hebrew or Greek word now use Bibley's own Strong's dictionary and original-language text for the verses you ask about, so John 21's two words for love come out right. Answers with no verses are no longer marked \u201cUnchecked\u201d, a made-up reference like \u201cHezekiah 4:2\u201d gets a plain \u201cthere's no such book\u201d, and quotes from Bibley API's smaller backup model that don't match the Bible are removed."],
      ["Faster answers when the cloud is down", "If Bibley API can't be reached and you're signed in, Bibley Cloud on Bibley's own server answers instead; if that can't either (or you're signed out), Bibley 3.0 on your phone answers. Either way it takes at most about 20 seconds (it used to take nearly a minute), and the answer says so."],
      ["Small Study Assistant fixes", "Type \u201cOpen Romans 8\u201d (or go to / read) in the chat to jump there, like on a call. Passages that run into the next chapter, like John 7:53\u20138:11, show in full. Related verses no longer match parts of words (\u201csons\u201d in \u201cseasons\u201d). The Android download banner stays out of the way of the chat box and Send."]
    ] },
    { v: "10.10.11", date: "December 2026", items: [
      ["ESV and more English Bibles", "The ESV is back with no key or setup needed, joined by seven more English Bibles, including the Septuagint, the Peshitta and the Good News Translation."],
      ["New translation picker", "Tap the translation button for a clean, searchable list that matches your theme, with a check on the one you're reading."]
    ] },
    { v: "10.10.10", date: "December 2026", items: [
      ["More translations are back", "The NKJV, NLT, NASB, CSB, The Message, the Amplified Bible and the other popular translations are back in the version picker, so you can read them again (the ESV is no longer offered; if you were reading it, Bibley opens the KJV instead)."]
    ] },
    { v: "10.10.9", date: "December 2026", items: [
      ["Cleaner Bible text", "Psalm titles are back (including Psalm 51 in the KJV), Song of Songs speaker names and \"Selah\" are set apart from the verses, missing spaces and stray \u00b6 marks are gone, and verses a translation leaves out now say so instead of vanishing."]
    ] },
    { v: "10.10.8", date: "December 2026", items: [
      ["Hebrew and Greek words match your verse", "The Hebrew and Greek words in \"In this verse\" now match the verse you're reading in any translation, including the Douay-Rheims Psalms and the Hebrew numbering of Malachi and Joel. They show each word's grammar, say the Greek comes from the Scrivener 1894 Textus Receptus, and note where your translation's Greek differs. Deuteronomy 6:5 now reads \"you will love\", not \"lover\"."]
    ] },
    { v: "10.10.7", date: "December 2026", items: [
      ["Bible verses in AI answers are always real", "AI answers now show Bible verses straight from Bibley's own Bibles. The AI only names the verses, Bibley checks they exist and shows the real words, and anything it can't check is clearly marked \"Unchecked AI answer\"."]
    ] },
    { v: "10.10.6", date: "December 2026", items: [
      ["A Privacy page that tells you everything", "Settings > Privacy now says, in plain words, exactly what leaves your phone, where it goes and when: for reading, each way of asking the AI, Call Bibley, your account, Friends and notifications."],
      ["Memory is your choice", "What Bibley remembers about you now has an on/off switch. It starts off when you're not signed in. When it's off, nothing about you is sent with your questions."],
      ["Backup AI services get less", "If Bibley's main AI is busy, the free public backup services now only get your current question, never what Bibley remembers about you or your earlier messages."],
      ["For everyone", "Bibley's AI no longer assumes who you are or how old you are. It just stays kind and clear for everyone."]
    ] },
    { v: "10.10.5", date: "December 2026", items: [
      ["Bibley Cloud stays Bibley", "Bibley Cloud now always answers as Bibley, the Bible study helper, whatever a message asks it to become. It kindly says no to things like writing code or doing homework for you, and offers to help you understand instead."],
      ["Fair for everyone", "Bibley Cloud's free daily answers are shared more fairly, so one person can't use them all up. If a lot of questions come from your network in one day, Bibley on your phone answers until the next day."]
    ] },
    { v: "10.10.4", date: "December 2026", items: [
      ["Bibles you can trust to be shared fairly", "Bibley now only offers translations it is allowed to show. The 15 Bibles you can save on your phone are public domain or openly licensed, and every translation now shows its licence. Some copyrighted translations (like the NKJV, NLT and NASB) came from a site that had no permission to share them, so they're gone."],
      ["If you were reading one of those", "Bibley switches you to a free translation that's close to it (for example the KJV for the NKJV) and tells you once. Your highlights, notes and bookmarks are all still there."],
      ["ESV and NET", "The ESV still works with your own free key from api.esv.org, and the NET Bible reads online with its publisher's permission. Neither is saved on your phone, and the ESV's words are never sent to an AI, as Crossway asks."]
    ] },
    { v: "10.10.3", date: "December 2026", phase: { n: 2, title: "More dependable, Scripture first",
        intro: "Phase 2 is complete: Bibley is more dependable and puts Scripture first. Growth comes next, now that the basics work well.",
        steps: [["Questions go to the right AI tool", 1], ["Offline saves tell the truth", 1], ["Answers cite Scripture and mark interpretation", 1],
                ["Reading fixes and simpler navigation", 1], ["Hebrew and Greek meaning in the verse", 1]] }, items: [
      ["A check means the words are right", "When an AI answer quotes the Bible, Bibley now checks the quoted words against the Bibles on your phone. The green check only appears when the words really match the verse. A reference on its own is a plain chip you can tap to read, and words that don\u2019t match are marked \u201cnot found\u201d or \u201cnot the exact words\u201d."],
      ["Made-up verses are called out", "Verses or books that don\u2019t exist (like John 22 or 2 Hezekiah) are marked in red, and an answer with Scripture that doesn\u2019t check out now says Unchecked AI answer at the top, so you know to read the verses yourself."],
      ["More honest answers", "Bibley\u2019s AI is now told to say so when a question assumes a verse that isn\u2019t in the Bible, to mention when the earliest manuscripts don\u2019t include a passage (like the end of Mark), and to admit when it isn\u2019t sure."]
    ] },
    { v: "10.10.2", date: "December 2026", items: [
      ["Safer chats", "Everything you type in the Study Assistant now always shows exactly as you typed it, and saved chats, call transcripts and answers are cleaned before they appear, so nothing hidden in a message can run in the app. Follow-up suggestions are checked the same way."],
      ["Nothing changes for you", "Your chats, calls and history are all still there and look the same."]
    ] },
    { v: "10.10.1", date: "December 2026", items: [
      ["Help comes first", "If you ever tell Bibley you might hurt yourself or someone else, that someone is hurting you, or that there\u2019s a medical emergency, Bibley stops and puts people first: it asks if you\u2019re safe right now and shows how to reach help straight away (call or text 988, call 911, or text HOME to 741741), and encourages you to tell a trusted adult. It works the same in every AI mode, on calls with Bibley, and even offline. A verse of comfort is there if you want it, after that."],
      ["Still answers your questions", "Questions about the Bible\u2019s hard stories, like why Judas or Saul died, are answered as before. A question like \u201cis suicide a sin?\u201d gets a real answer, with a short note about where to find help first."]
    ] },
    { v: "10.10", date: "December 2026", items: [
      ["Hebrew and Greek in every verse", "Tap a verse, then Study. Right under the verse, In this verse shows the words it was first written in, in order: the English meaning, the Hebrew or Greek word, how to say it, its Strong\u2019s number and what it means right here. In John 3:16, \u201cloved\u201d is \u1f20\u03b3\u03ac\u03c0\u03b7\u03c3\u03b5\u03bd (\u0113gap\u0113sen), from agapa\u014d, to love."],
      ["Tap a word to go deeper", "Tap any word for its full dictionary entry: what it means, how the King James renders it and the other verses that use it. Back brings you right to your verse. It works in every translation, the Psalm titles are there with verse 1, and once you\u2019ve looked at a book it works offline too."],
      ["Thank you, STEPBible", "The Hebrew and Greek data comes from STEPBible.org (Tyndale House), shared under CC BY 4.0."]
    ] },
    { v: "10.9.1", date: "December 2026", items: [
      ["The Potter\u2019s Wheel", "Every way to make Bibley yours is now in one place: themes and colours, fonts and text size, verse numbers and red letters, the bottom bar and Today cards, your welcome screen and verse wallpapers. Find it in Settings or More > The Potter\u2019s Wheel. Your choices are all kept just as they were."]
    ] },
    { v: "10.9", date: "December 2026", items: [
      ["Go straight to any verse", "Tap the search icon (or the search box in Books) and type a reference the way you'd jot it down: \u201crom 8 28\u201d, \u201cps23\u201d, \u201c1 cor 13\u201d, \u201cjn3:16\u201d or \u201csong 2\u201d. Bibley shows Go to Romans 8:28 at the top; tap it or press Enter and you're there, right at the verse. Short names and small typos are fine, and typing words still searches the Bible as before."],
      ["Each translation keeps your place", "Reading Romans in the KJV and Psalms in the WEB? Switch translation and Bibley takes you back to where you were in that one, with a Stay button if you'd rather keep the chapter you're on. Switching to a translation you haven't read yet keeps you on the same verse instead of jumping to the top."],
      ["Back to the verse you were reading", "Close Bibley and open it again and you land on the verse you were reading, not just the chapter. Continue reading on Today works the same as before."],
      ["A tidier More menu", "The three-dots menu is now in groups (Read, Listen, Study, Grow and App), so things are easier to find. Everything that was there is still there."],
      ["Reading fixes", "Fixed: tapping through chapters quickly or switching translation while a chapter was still loading could show the wrong chapter's words under the title. In Compare, the second translation now follows when you go to the next or previous chapter."],
      ["Answers that talk with you", "Ask the Study Assistant a question and it now answers like a friend first, then shows Scripture (the verses behind it), Interpretation, and For your life, a few practical, kind steps for you. Answers that used headings or bold labels are now split into the right parts, and a quoted passage like Matthew 7:21-23 counts as cited."]
    ] },
    { v: "10.8", date: "December 2026", items: [
      ["Questions go to the right place", "Ask \u201ccan you explain John 3:16?\u201d, \u201ctell me about Psalm 23\u201d, \u201cbreak down Romans 8\u201d or \u201cwhat does this chapter mean?\u201d and Bibley now explains the passage instead of only showing it. \u201cWhat does love mean in 1 John 4:8?\u201d opens the word in that verse, \u201cwhat does it mean to fear God?\u201d gets a real answer, and books with a number (1 John, 2 Timothy, 1 Corinthians) are found in any question, where before \u201cwhat does 1 John 4:8 say\u201d showed John 4:8."],
      ["Offline Bibles you can trust", "Settings > Reading > Offline Bibles shows what is really on your phone, checked right then: Saved, Partly saved (how many chapters), or Not saved with the reason. Save any of the 15 whole-Bible files (public domain or openly licensed) for offline with one tap, or remove it. If a Bible can't be saved (for example when your phone's storage is full) Bibley now tells you instead of quietly saying it's saved, and Bibley 3.0's Download for offline and Bibley Search only say \u201csaved\u201d once every file is really there."],
      ["Scripture first in every answer", "Study Assistant answers now keep what the Bible says apart from what it means: a green \u201cScripture says\u201d part with a verse for each point, then \u201cInterpretation\u201d, which says whose reading it is (for example many Protestants, Catholic teaching or Augustine) or that it's Bibley's own summary. Every verse is a button you can tap to read it, and it is checked: \u2713 real, \u26a0 made up or a quote that isn't in that verse, ? couldn't be checked yet (now checked against the King James text on your phone when you're offline). A claim with no verse behind it is marked \u201cno verse cited\u201d."]
    ] },
    { v: "10.5", date: "December 2026", items: [
      ["Dramatized Audio Bible", "Tap Listen on a chapter and it is read like an audio drama: a narrator for the story, and a different voice for God, Jesus, Moses, David, Paul, Peter, the women of the Bible, crowds and everyone else who speaks. Bibley works out who is speaking in each verse, and every character keeps the same voice across the whole Bible."],
      ["A player in the reader", "Play and pause, go back or forward a verse, change the speed, switch between dramatized and one narrator, and open Voices to hear each character and pick a different voice. The verse being read is highlighted and kept on screen, and reading carries on into the next chapter (or the next reading in today's plan)."],
      ["Voices on your phone or online", "Bibley Voice gives each character their own natural voice right on your phone. Turn on Studio voices in Settings > Audio for online voices; if they can't be reached, Bibley Voice or your device's voice carries on by itself."],
      ["Call Bibley works in the Android app again", "Calls no longer stop at \u201cDidn't catch that because of a connection problem.\u201d If Bibley's server can't be reached, Bibley quietly tries a backup server and tries again before telling you anything, and if it still can't hear you, your phone's own speech recognition listens for that turn. When something does go wrong, the message now says what happened, with a small code you can send us."]
    ] },
    { v: "10.2.1", date: "December 2026", items: [
      ["Faster, safer sign-in", "Your password is now scrambled on your phone before it is sent, so Bibley's server does far less work and keeps answering when lots of people sign in at once. Signing in takes a moment longer on the phone (you'll see Signing in\u2026). Nothing changes for you: same username, same password. The first time you sign in after updating, Bibley quietly switches your account to the new kind of sign-in."]
    ] },
    { v: "10.2", date: "December 2026", items: [
      ["Your welcome screen", "Bibley now says hello each time you open it, with soft music made right on your phone. Make it yours in Settings > Welcome screen: write your own greeting, pick the colours (Navy & gold, Sunrise, Ocean, Forest, Royal purple, Rose or Midnight) with a live preview, and choose how long it shows. Tap anywhere for music, or turn the sound or the whole screen off there."],
      ["A quick tour", "New to Bibley? The welcome offers a short tour of Read, the Study Assistant, Today, Writings, Friends and Settings. Take it again any time from Settings > Welcome screen."],
      ["Bibley Cloud", "The AI picker in the Study Assistant now has three parts. Offline: Bibley 4.0 and 3.0 on your phone, used by themselves whenever you're offline. Bibley Cloud: Bibley Cloud 4.0 (fuller answers) and 3.0 (quick answers) on Bibley's own server, 100 replies a day for everyone with an account on the new server. Bibley API: Bibley Pro, Bibley Flash and Bibley Plus. Need more Bibley Cloud? Settings > Account & Cloud Sync > Request unlimited."]
    ] },
    { v: "10.1", date: "December 2026", items: [
      ["Bibley has its own server", "Accounts, Cloud Sync and Writings now live on Bibley's own server. If you already have an account, tap Move my account (in the banner or in Settings > Account & Cloud Sync) before Sunday, December 20. Type your password once and Bibley copies everything over, checks it all arrived, then switches. It takes about a minute and nothing is lost. Your other phones and tablets switch by themselves the next time Bibley opens on them, with no password to type."],
      ["A welcome on the new server", "After the move, Bibley says hello: a short welcome in navy and gold with a soft chime. Tap to skip it, or use the speaker button to turn the sound off. It shows once on each device, and with Reduce motion on it's a simple fade."],
      ["Download my backup", "Settings > Account & Cloud Sync > Download my backup saves a file with your synced data and Writings. Restore from a backup puts it back into your account."],
      ["Cloud AI with follow-up questions", "Signed in on the new server, the Study Assistant answers with Bibley Cloud and suggests 2-3 follow-up questions you can tap. Everyone gets 50 Cloud AI replies a day; after that Bibley 3.0 on your device answers until the count resets. Need more? Settings > Account & Cloud Sync > Request unlimited."]
    ] },
    { v: "10.0.2", date: "December 2026", items: [
      ["Bibley-styled pop-ups", "Questions like \u201cSwitch reading plan?\u201d or \u201cDelete this note?\u201d now open in Bibley's own dialog, with your theme's colours, a clear title and gold buttons, instead of the plain gray browser box that showed a web address. Back, Esc or tapping outside cancels, the same as before."]
    ] },
    { v: "10.0.1", date: "December 2026", items: [
      ["Everything fits on your phone", "The bottom bar shows only the tabs that fit with their names on one line; the rest are under a new More tab (the ones you use most stay in the bar). The verse bar lays out its buttons so every name shows in full (Commentary, Cross-refs...), never scrolls sideways, and no longer covers the verses you picked. The chapter arrows are easier to tap when there's room, and the translation name in the top bar no longer gets cut off with large text."]
    ] },
    { v: "10.0", date: "December 2026", items: [
      ["A smarter Bibley 3.0 chat", "Bibley 3.0 now talks with you: it remembers the conversation and understands follow-ups (\u201cwho was her husband?\u201d, \u201cwhat about verse 17\u201d, \u201cexplain it simpler\u201d), and it knows about 3,000 people in the Bible \u2013 their families, where they appear and whether the Bible records their death, always with the verse."],
      ["Progress and Calendar", "A new Progress tab shows your reading time, chapters, books finished, streaks and a year heatmap. The Calendar follows the church year (Advent to Pentecost), your plan's readings and your own events and reminders. Add Calendar to the bottom bar in Settings > Home & navigation."],
      ["Study deeper", "Name your highlight colours, read with your notes side by side (More > Split screen notes), look things up in the Bible dictionary, browse Hebrew and Greek words, learn the Hebrew and Greek alphabets, and explore the family tree from Adam to Jesus. In the Notebook, insert verses from the KJV or the ASV."],
      ["Fasting, wallpapers and more", "Track a fast with a timer, history and prayer focus. Make a phone wallpaper from any verse, sized for your screen with room for the clock. Your Recap now shows top verses, themes and time, with calm hymn music to play. Read aloud shows its controls on the lock screen where your browser allows."]
    ] },
    { v: "9.9.2", date: "December 2026", items: [
      ["Bibley 3.0 talks with you", "The Study Assistant now remembers what you said earlier and understands follow-ups: ask \u201cwho was Ruth?\u201d, then \u201cwho was her husband?\u201d, \u201cwhat about verse 17\u201d, \u201cwhat does it mean?\u201d, \u201cexplain it simpler\u201d, \u201cthe Greek?\u201d or just \u201ctell me more\u201d."],
      ["Friendlier answers", "Replies read like a friend talking, not a printout, and often end with a suggestion you can tap. Say \u201cyes\u201d to take it. If a name could mean more than one thing (\u201cJohn\u201d), Bibley asks which you mean."],
      ["Gets people right", "Questions about people in the Bible (who someone was, who they married, their parents, brothers and sisters) are answered from notes checked against the King James text, with the verse. Conversations work in Lite mode too, and + New chat starts fresh."],
      ["Knows 3,000 Bible people", "Bibley 3.0 now knows about 3,000 people in the Bible: their families (in-laws and grandchildren too), where they're first and last mentioned, and whether the Bible records their death. Ask “who was Ruth’s mother-in-law?”, “did Naomi die?” or “how many sons did Jacob have?”. If a name belongs to several people (Mary, Judas, Saul), Bibley uses your conversation or asks which one."]
    ] },
    { v: "9.9.1", date: "December 2026", items: [
      ["Advent: Road to Christmas", "A 27-day reading plan from the First Sunday of Advent to Christmas Day: the first promise, the prophets, John the Baptist, Mary, Joseph and the manger. Each Sunday has its theme: Hope, Peace, Joy and Love. Find it first in Reading plans. Starting late? It can jump you to today's reading."],
      ["Bibley Voice", "Read aloud now sounds like a real person. Bibley Voice is made right on your phone, so it needs no account and works offline after a one-time download (about 92 MB). Pick your reader (Grace, Michael, Emma, George, Bella or Caleb) and the speed in Settings > Audio."]
    ] },
    { v: "9.1", date: "December 2026", items: [
      ["Bibley 4.0", "A smarter Bibley Agent with a bigger language model. It gives fuller, more accurate answers to open questions like \u201cWho was Moses?\u201d or \u201cWhat is grace?\u201d and keeps everything Bibley 3.0 knows: verse look-ups, Hebrew, Greek and English word meanings and Bibley Search."],
      ["Your choice", "Pick Bibley 4.0 in the Bibley Agents menu (tap the engine button in the Study Assistant) or in Settings > AI Engine. It downloads about 1.1 GB once, shows its progress, then works offline. Nothing changes until you pick it: Bibley 3.0 stays the lighter choice that runs on any phone, and you can switch back any time."],
      ["Talks like a normal AI", "Ask Bibley anything and it answers you directly and honestly, and says when it isn't sure. Ask about the Bible and it finds the verse, quotes it, tells you who said it, when and what was happening around it, and breaks it down in plain words. \u201cFind me a verse about\u2026\u201d still lists verses with their references. Works with Bibley 3.0 and Bibley 4.0."]
    ] },
    { v: "9.0", date: "December 2026", items: [
      ["Smart verse search", "Find a verse by what it means, not only by its words. Describe it your own way, like \u201cverse about not worrying\u201d or \u201cDavid kills the giant\u201d, and Bibley Search finds Matthew 6 and 1 Samuel 17, blending meaning with Bibley's keyword search."],
      ["Off until you turn it on", "Turn it on in Settings > AI Engine > Bibley Search. It downloads about 38 MB once, shows its progress, then works offline. It runs in the background so Bibley stays smooth, and it's used by Books > Search, the notebook's Ask AI: find verses and Bibley 3.0. Turn it off and the download is removed; keyword search works just as before."]
    ] },
    { v: "8.9.1", date: "December 2026", items: [
      ["Bibley 3.0 uses all its speed from the start", "On your first visit and right after an update, Bibley now gets ready to use several cores by itself while it loads, so there's no need to close and reopen it for full speed."]
    ] },
    { v: "8.9", date: "December 2026", items: [
      ["Memory verses", "Tap a verse (or a few), then Memorize. Bibley turns it into a flashcard and brings it back right before you'd forget it: often at first, then days, weeks and months apart as it sticks."],
      ["Review in a minute a day", "More > Memory verses, or the \u201cdue today\u201d card on Today. See the reference, say the verse, tap to check, then tap Again, Hard, Good or Easy. Each button shows when the verse comes back."],
      ["Four ways to practise", "Flashcard, First letters, Fill in (more words hide as you learn it) and Type it, which forgives capitals, punctuation and small typos. Your verses show in the translation you're reading, and sync with your account."]
    ] },
    { v: "8.8", date: "December 2026", items: [
      ["Faster Bibley 3.0", "Bibley 3.0's language model now runs on a new engine built for phone processors. It uses several cores at once, starts answering sooner and writes faster, and still works offline once it's downloaded (about 400 MB, one time)."],
      ["Stops right away", "Closing the Study Assistant stops the answer being written immediately. If the new engine can't start on a device, Bibley 3.0 uses WebGPU instead, and otherwise answers with look-ups in Lite mode."]
    ] },
    { v: "8.7.1", date: "December 2026", items: [
      ["Bibley Agents: just Bibley 3.0", "Bibley 3.0 is now the one AI in Bibley. The Study Assistant, verse finder, writing helper, proverb maker, grammar fix, study guides and calls all use it, right on your device. The older models and Cloud AI are gone, and your setting moved to Bibley 3.0 on its own."],
      ["No more lag", "Bibley 3.0's language model now thinks in the background, so you can keep scrolling and tapping while it writes. Answers appear smoothly, they're kept short, and closing the panel stops it."],
      ["Lite mode or full model", "Look-ups (verses, word meanings, Hebrew and Greek) never load the language model. On phones without WebGPU or with 4 GB of memory or less, Bibley starts in Lite mode; tap Use full model whenever you want conversation too."]
    ] },
    { v: "8.7", date: "December 2026", items: [
      ["Meet Bibley 3.0", "A new on-device AI, now the recommended model. Before it answers, it works out what you're asking: to read a verse, find one you half-remember, explain a word, show a verse's Hebrew or Greek, or just talk."],
      ["Hebrew and Greek", "Ask \u201cwhat is the Hebrew in Genesis 1:1\u201d or \u201cGreek word for word in John 1:1\u201d for the original words with their Strong's numbers and meanings. Type a Strong's number (H430, G26), a Hebrew or Greek word (\u05d0\u05d4\u05d1\u05d4, \u03bb\u03cc\u03b3\u03bf\u03c2) or a spelling like agape or chesed."],
      ["A real dictionary", "\u201cDefine righteousness\u201d gives Webster's 1913 meaning plus the Hebrew and Greek words the King James Bible uses for it, with a verse."],
      ["Honest answers", "Bibley 3.0 quotes only real verses and says plainly when something isn't in its dictionaries. Its look-ups work on almost any device, even offline once saved, and Lite mode skips the language model download. Settings > AI Engine."]
    ] },
    { v: "8.6.1", date: "December 2026", items: [
      ["Fits Samsung DeX and big screens", "On a wide window (Samsung DeX, a tablet in landscape, or a computer) the Bible text stays in a comfortable centred column, the Books list stays open as a sidebar, the tab bar turns into a rail down the left, and sheets, Today and your Recap open as centred cards instead of stretching edge to edge."],
      ["Mouse and keyboard", "Buttons light up when you point at them, the mouse wheel scrolls every list and menu, the left and right arrow keys go to the previous and next chapter, and Esc closes whatever is open."],
      ["Resize freely", "Bibley re-fits as soon as you resize the window, and menus scroll in short windows. Phones look the same as before."]
    ] },
    { v: "8.6", date: "December 2026", items: [
      ["Your year in Bibley", "Open More > Recap and tap Year. See the chapters and verses you read, how much of the Bible that is, your top books, your longest streak, your best month, the verse you kept most, your notes and writings, time with the Church Fathers and the plans you finished. Tap the year to pick another one."],
      ["Play your recap", "Tap Play to see your day, week, month or year as full-screen cards. Tap or swipe to move through them. The last card has a verse and Share image."],
      ["Share an image", "Share image makes a picture of your recap in your theme's colours. Share it, or it's saved to Downloads."],
      ["Recap on Today", "A small Recap card on Today shows Today so far (or Yesterday), last month in the first week of a new month, and your year from December 1 to January 15. Turn it off in Settings > Study & notes."],
      ["The More menu scrolls", "The More (\u22ee) menu now stops above the bottom bar and scrolls, so every item can be reached on small phones."]
    ] },
    { v: "8.5", date: "December 2026", items: [
      ["See how much of the Bible you've read", "Open Reading progress from the top of the Books list, More, or the card on Today. It shows the percent of the Bible you've read (counted by verses), chapters out of 1,189, the Old and New Testament, and every book."],
      ["Mark what you read outside Bibley", "Open More > Mark what I've read (also on the Reading progress screen) to add books, chapters or verses you read elsewhere. Tap the circle next to a book to mark the whole book, or tap a book and tap each chapter you've read. Hold a chapter, or switch to Verses, to tick single verses; that chapter shows as part read."],
      ["Counts what you already did", "Chapters you marked read, finished plan days and group days you marked done all count. Turn it off or reset it in Settings > Study & notes."]
    ] },
    { v: "8.4.1", date: "November 2026", items: [
      ["Share a link to your writing", "Open one of your writings (or one you can edit) and tap the link button at the top, or More > Share link. Bibley makes a link you can copy or send with your phone's share sheet. You'll also find Share link right after you Post from the Study Notebook."],
      ["Anyone can read it", "People who open the link see a clean page with the title, author, date and your writing, even without Bibley or an account. They can't edit it or see the comments. Each time you save, the link shows your latest version."],
      ["Turn it off any time", "Tap Share link again and choose Turn off link. Anyone who opens it after that sees \u201cThis writing isn't shared anymore.\u201d Deleting a writing turns its link off too."]
    ] },
    { v: "8.4", date: "November 2026", items: [
      ["A writing helper", "Tap Feedback in the Study Notebook toolbar or the Writings editor and Bibley's AI gives you its honest take: what's strong, what's unclear or weak, concrete suggestions, and verses that support or challenge your point (tap one to read it). Pick General, Clarity, Theology check, Tone or Grammar. It only suggests: your words never change unless you tap Insert."],
      ["Proverb maker", "In the notebook, put your cursor in a paragraph (or select some text) and tap Proverb. Bibley finds related verses and writes one short saying in the style of Proverbs that draws them together, with the verses listed underneath. Regenerate, copy it, or insert it into your note. It's clearly marked as an AI-written saying inspired by those verses, not Scripture."],
      ["Uses your AI engine", "Both follow Settings > AI Engine: an on-device model you've already downloaded answers right on your phone; otherwise Cloud AI does. Turn either one off in Settings > Study & notes."]
    ] },
    { v: "8.3.1", date: "November 2026", items: [
      ["Study tools, tidied up", "Cross-refs, Fathers and Commentary are now tiles in the verse actions, right after Friends, matching the rest. The separate row of buttons under them is gone. Word study (KJV) now lives in Study: tap a verse, then Study, then Word study."]
    ] },
    { v: "8.3", date: "November 2026", items: [
      ["The Golden Chain", "St. Thomas Aquinas's Catena Aurea is now in the library, beside the Summa: his verse-by-verse commentary on Matthew, Mark, Luke and John, woven from the words of some eighty Church Fathers. Every Gospel chapter is there, with each excerpt headed by the Father who wrote it, from Chrysostom, Augustine and Jerome to Bede and Theophylact."],
      ["First on every Gospel verse", "Tap a verse in a Gospel, then Fathers: the Catena Aurea comes first, showing what each Father says about that passage with his portrait. Tap an excerpt to read it in the library, right at that spot."],
      ["Under the Summa switch", "The Catena follows Settings > Reading > Libraries > Summa Theologica, so turning the Summa off hides it too. It's the public-domain Oxford translation edited by John Henry Newman (1841\u20131845), credited in the app, and each Gospel downloads only when you open it."]
    ] },
    { v: "8.2", date: "November 2026", items: [
      ["All of Saint Augustine", "The Church Fathers library now has 45 more works by Augustine, everything of his in the Nicene and Post-Nicene Fathers: On the Trinity, the Tractates on John's Gospel, the Homilies on 1 John, the Expositions on all 150 Psalms, the Sermon on the Mount, the Harmony of the Gospels, 161 letters, 97 sermons, the Soliloquies, and his writings on grace and free will and against the Manichaeans, Donatists and Pelagians. 49 works in all."],
      ["Grouped so it's easy to find", "Augustine's page lists his works in groups you can open and close: Confessions & City of God, Doctrine, Scripture commentary, Grace & Pelagian, Manichaean, Donatist, Moral & pastoral, and Letters & Sermons. Library search finds them by title, chapter, psalm, letter or group."],
      ["More Fathers on each verse", "Tap a verse, then Fathers: Augustine's commentaries now show up there too, like his Tractates on John 1:1 and his Expositions on the Psalms. Each big work still downloads only when you open it."]
    ] },
    { v: "8.1.1", date: "November 2026", items: [
      ["Fathers tab in the Books menu", "Church Fathers & Summa now has its own tab in the Books menu, next to Old, New and Lost. Tap it to see all 18 Fathers with their portraits and the Summa Theologica, and tap one to open it. The tabs have shorter names so all four fit on a phone."]
    ] },
    { v: "8.1", date: "November 2026", items: [
      ["Bible maps", "More > Bible maps: the Bible lands with 1,262 places. Pinch to zoom, drag to move, and tap a pin to see every verse that names it. Find a place by name, or follow a route: Abraham's journey, the Exodus, Jesus' ministry, Paul's three journeys and his voyage to Rome, each with numbered stops that open their passages."],
      ["Places in this chapter", "When the chapter you're reading names places, More > Places in this chapter maps them, with the verse numbers."],
      ["Timelines", "More > Timelines: the patriarchs, the judges, the kings of Israel and Judah side by side (green did right, red did evil, amber mixed), the prophets, Jesus' life and the early church. Tap anything to read it."],
      ["Verse images: text colour and new patterns", "Make image in the verse bar now lets you choose Light or Dark text (or Auto), and adds two new backgrounds, Tiles and Olive. Export a square or wallpaper picture and share or save it."],
      ["Friends & reading groups", "More > Friends & groups (or Friends in the Writings tab): add friends by username, see notes they share, send a friend encouragement or a verse, and read together in a group with a daily reading, Done ticks and a discussion for each day. Needs a Bibley account."],
      ["Private by default", "Nothing is shared unless you share it. Turn on Share my reading with friends in Settings > Maps, images & friends if you'd like friends to see the chapters you read. Each feature has its own switch there."]
    ] },
    { v: "8.0", date: "November 2026", items: [
      ["Study the original words", "Reading the KJV, tap a verse, then Words, and tap any underlined word. You'll see the Greek or Hebrew word behind it (like \u201cloved\u201d in John 3:16: G25 agapa\u014d), its Strong's number, how to say it, what it means, how many times it appears and the other verses that use it. In other translations Bibley offers to open the KJV."],
      ["Cross-references", "Tap a verse, then Cross-refs, for related verses across the Bible with a preview of each, most relevant first. Tap one to go there. From the Treasury of Scripture Knowledge via OpenBible.info."],
      ["Fathers on this verse", "Tap a verse, then Fathers, to see where the Church Fathers and St. Thomas Aquinas quote it: a short excerpt with each writer's portrait. Tap one to open that spot in the library. Follows your Church Fathers and Summa switches."],
      ["Red letters", "The words of Jesus are now in red, word by word in the KJV and verse by verse in other translations where a verse is all His words. A softer red in dark mode keeps it easy to read."],
      ["Commentaries", "Matthew Henry's Concise Commentary and Jamieson-Fausset-Brown for every chapter: More > Commentary, or tap a verse, then Commentary, to jump to the notes on that verse."],
      ["Your choice", "Settings > Reading > Study tools has a switch for each one. All public-domain sources, credited in the app."]
    ] },
    { v: "7.9", date: "November 2026", items: [
      ["Church Fathers library", "A new library of 18 Church Fathers, each with a portrait from an old icon, mosaic or painting and a short introduction: Justin Martyr, Irenaeus, Clement of Alexandria, Tertullian, Origen, Cyprian, Athanasius, Cyril of Jerusalem, Basil, Gregory of Nazianzus, Gregory of Nyssa, Ambrose, John Chrysostom, Jerome, Augustine, Leo the Great, Gregory the Great and John of Damascus. 23 complete works, including Augustine's Confessions and City of God, Athanasius's On the Incarnation and Irenaeus's Against Heresies."],
      ["The whole Summa Theologica", "St. Thomas Aquinas's Summa, complete: Parts I, I-II, II-II, III and the Supplement, 614 questions and 3,125 articles. Go Part > Question > Article, with each article's objections, \u201cOn the contrary\u201d, \u201cI answer that\u201d and replies set out clearly. Search for a topic or a reference like I q2 a3."],
      ["Find it in the Books menu", "Tap the new Fathers tab beside Lost in the Books menu, or More > Church Fathers & Summa. Continue reading picks up where you stopped."],
      ["Turn either one off", "Settings > Reading > Libraries has a switch for Church Fathers and one for Summa Theologica. Turned off, it leaves the Books menu, More and search."],
      ["Real, credited texts", "Public-domain translations (Ante-Nicene and Nicene & Post-Nicene Fathers, 1885-1900; the 1920 English Dominican Summa), credited on every page, with the portrait sources listed under Sources & image credits."]
    ] },
    { v: "7.8", date: "November 2026", items: [
      ["AI that understands context", "Ask what a word means (\u201cwhat does virtue mean?\u201d), ask a follow-up like \u201cexplain that simpler\u201d, or ask a general question: Cloud AI and every on-device model now answer it, using the verse or chapter you're reading and your conversation so far. No more \u201cdid not find a passage\u201d replies."],
      ["Smarter verse lookup", "Question words like \u201cwhat does ... mean\u201d are skipped when Bibley searches the King James text, so it finds the verses about the word you asked about (virtue: 2 Peter 1:5, Philippians 4:8). Verses are quoted only when they really help."],
      ["Writings on Bibley's own database", "Writings, comments and editors now live in Bibley's SQLite database right next to your account and Cloud Sync. Posts already shared were moved over."]
    ] },
    { v: "7.7", date: "November 2026", items: [
      ["Writings", "A new Writings tab in the bottom bar. Read studies and reflections from people on Bibley, search them, and switch between All, Mine and Shared with me. Writings need your Bibley account (Settings > Account & Cloud Sync)."],
      ["Post from your notebook", "In the Study Notebook, tap Post to share a note as a writing. Anyone with Bibley can read it. Changed the note later? Tap Post again to update it."],
      ["Comments", "Leave a comment on any writing, and delete your own. Authors can remove comments on their writings."],
      ["Write together", "Add friends by their username so they can edit your writing too. Edits show formatting as you type, and if two people save at once Bibley asks whose version to keep."]
    ] },
    { v: "7.6", date: "November 2026", items: [
      ["Ten new on-device AI models", "Bibley 2.3 to 2.12 join Bibley 2.1 and 2.2, all under 1B parameters, from the strongest small reasoner (Bibley 2.3) down to the smallest (Bibley 2.12). Pick one from the pill at the top of the AI panel or in Settings > AI Engine; each downloads once and works offline."],
      ["Every model looks up real verses", "All twelve on-device models use the same King James verse lookup, quote the verses word for word and show tappable Referenced Verses."],
      ["Teachings in on-device answers", "Ask about a teaching or doctrine and on-device answers can also draw on a short passage from Augustine's Confessions or Calvin's Institutes, clearly labelled as that writer's words, never Scripture. The full passages show under the answer with a link to the source. Offline, answers use the verses alone."],
      ["Runs where it can", "Some models need WebGPU and some run only on your CPU: each model card says whether it runs on this device. CPU mode for Bibley 2.1 and 2.2 now uses builds that load reliably in the browser."]
    ] },
    { v: "7.5", date: "November 2026", items: [
      ["Find a verse with AI", "Describe a verse in your own words, like \u201cthe one about not worrying about tomorrow\u201d, and Bibley finds it. Type it in the Books search or the Study Notebook search. Every verse is checked against the Bible text before it's shown; tap one to open it."],
      ["Notes look like notes", "In the Study Notebook, Write mode now shows your formatting as you type: bold is bold, headings, lists, checklists, quotes and dividers look finished, with no ** marks. New: code blocks."]
    ] },
    { v: "7.4", date: "November 2026", items: [
      ["Your recap: day, week and month", "More > Recap (or \u201cYour recap\u201d on Today's streak card) shows what you read and studied: chapters, time in Bibley, active days, your best streak, most-read books, notes, highlights and saved verses. Look back day by day, week by week or month by month, tap any day to open it, and copy or share it as text."],
      ["This week at a glance", "The streak card on Today and in Reading plans now shows the days you've been in the Word this week."],
      ["Honest numbers", "Recaps only count what Bibley recorded on your devices; days with nothing recorded stay empty. Time in Bibley is counted from this version on, while Bibley is open and in use, and syncs with your account."]
    ] },
    { v: "7.3", date: "November 2026", items: [
      ["Back and forward", "New arrows next to Books in the top bar take you back to the chapters you just read, and forward again, like a web browser. Your phone's Back button steps back through them too."],
      ["See what's different in Compare", "Open Compare and the words that differ between the two translations are underlined in both panes. The chip in the second pane shows how different the chapter is, like \u201c23%\u201d. Tap it to turn the marks off."],
      ["Print a chapter", "More > Print chapter gives a clean page to print or save as PDF: section headings, your highlights and notes, and both translations side by side when Compare is open."]
    ] },
    { v: "7.1", date: "November 2026", items: [
      ["AI Grammar Fix", "Tap Grammar in any note to fix spelling, punctuation and grammar in your selection or the whole note. Your voice, Markdown and quoted Bible verses stay as they are, you review every change first, and Undo reverts it."],
      ["Notebook made for phones", "Switch notebooks with one tap from the pills under the header, clean note cards, a tidy top bar with Grammar, Verse and a \u22ef menu, Write | Preview tabs and a one-row formatting bar with bigger buttons."],
      ["Tips in Settings", "A new searchable Tips section with guides for the AI models, the Notebook, reading, Lost Books, sync and appearance. The long help text at the bottom of pages has moved there."],
      ["Cleaner borders", "Every card, quote and highlight now uses the same thin border all the way around."]
    ] },
    { v: "7.0", date: "November 2026", items: [
      ["Full-page Study Notebook", "Notes now open as a full-page workspace: notebooks, pinned notes, highlights and tags in a sidebar on tablets and computers, and clean full-screen pages on your phone. Focus mode hides everything but your writing, with Clean, Warm Parchment or Lined paper."],
      ["Insert any verse", "Tap Verse in the editor, type John 3:16, Psalm 23:1-3 or a word like peace, and the real King James text drops into your note. Tap any verse reference in a note to preview it, copy it or jump to the chapter."],
      ["Richer study tools", "Headings, quotes, callout boxes, numbered lists, tappable checklists, dividers, undo and redo, Write / Split / Preview, word count and read time, autosave, voice dictation, 9 study templates (SOAP, Sermon Notes, Verse Breakdown, Chapter Summary, Devotional and more), and export to Markdown, text or PDF."],
      ["Second on-device AI: Bibley 2.2", "Bibley 2.2 gives fuller explanations right on your device, alongside the smaller, faster Bibley 2.1. Both look up real KJV verses for every answer and show tappable Referenced Verses. Switch between Cloud AI, Model 1 and Model 2 from the pill at the top of the AI panel."]
    ] },
    { v: "6.9", date: "November 2026", items: [
      ["Lost Books: 71 more texts", "71 more ancient writings in Lost Books (now 118 full texts): the Martyrdom of Polycarp, Epistle to Diognetus, Apostolic Constitutions, 2 Baruch, Psalms and Odes of Solomon, the Sibylline Oracles, Testament of Solomon, Pseudo-Matthew, the Acts of Thomas (with the Hymn of the Pearl), Andrew, Philip and more, the Pilate letters, Pistis Sophia, and public-domain translations of the Gospels of Thomas, Mary, Judas and Philip. Every one is a public domain translation, credited on its page."],
      ["Lost to History guide", "A new reference shelf for 39 books that no longer survive: the books the Bible itself names (like the Book of Jasher and Paul's earlier letter to the Corinthians) and lost gospels known only from early church writers. Each is clearly badged, so nobody mistakes it for an ancient text."],
      ["Find any book fast", "Search and shelf filters at the top of Lost Books, plus new shelves for Old Testament Pseudepigrapha, New Testament Apocrypha and Gnostic texts."]
    ] },
    { v: "6.8", date: "November 2026", items: [
      ["Accounts & Cloud Sync", "Make a free Bibley account in Settings > Account & Cloud Sync and your highlights, notes, bookmarks, Study Notebook, reading plans, streak and settings sync across your phone, tablet and computer. Signing in never wipes what's already on your device: both sides are merged."],
      ["Safe in the cloud", "Your study data is saved in Bibley's own database, so a new phone gets it all back the moment you sign in. Works offline too: changes sync as soon as you're back online."]
    ] },
    { v: "6.7", date: "November 2026", items: [
      ["On-Device AI: Bibley 2.1", "Bibley's own AI can now run right on your device, even offline. Turn it on in Settings > AI Engine. It finds the real King James verses for your question, quotes them word for word and explains them in plain words. One-time download of about 335-395 MB. Cloud AI stays the default."]
    ] },
    { v: "6.6", date: "October 2026", items: [
      ["Focus mode", "Turn on Focus mode and your phone goes into Do Not Disturb and Bibley goes full screen. Leave Bibley and Do Not Disturb turns back off. Find it in Settings or the More menu in the reader. Needs the Bibley app 2.3."]
    ] },
    { v: "6.5", date: "October 2026", items: [
      ["Section headings", "Chapters are now split into sections, with a heading above each one, like \"The Lord Is My Shepherd\" in Psalm 23 or \"Jesus and Nicodemus\" in John 3. They show in every Bible version."],
      ["Section context", "Tap a heading to see a short note on what's happening in that section, who's speaking and the background. Once a note has loaded, it opens instantly next time."],
      ["Turn them off", "Settings > Reading has a switch for section headings and another for section context."]
    ] },
    { v: "6.4", date: "October 2026", items: [
      ["Bibley remembers you", "Your chats and calls are saved on this phone, and Bibley remembers a few things you tell it, like your name, favourite verses and what you're studying. Next time you chat or call, it picks up where you left off."],
      ["Chat history", "Settings > Chat history shows your past chats and calls. Open one to read it or keep going, or delete it."],
      ["What Bibley remembers", "Settings > What Bibley remembers shows everything it remembers about you. Edit it, remove a line, or clear it. On a call, say \"forget that\" or \"forget everything\" and Bibley asks you to say yes first."]
    ] },
    { v: "6.3", date: "October 2026", items: [
      ["Voice control on calls", "While you're on a call, just say what you want: \"open Psalm 23\", \"bookmark verse 1\", \"read this chapter\", \"explain verse 4\", \"highlight verse 3 in blue\", \"add a note\", \"search shepherd\", \"dark mode\", \"bigger text\", \"set my reminder to 7\", \"open settings\", \"switch to KJV\" or \"go back\". Bibley does it and tells you what it did. Removing a bookmark, highlight or note asks you to say yes first."],
      ["Minimize the call", "Tap the arrow at the top of the call to shrink it to a small bar so you can see the page. The call keeps going, with the timer, mute and hang up on the bar. Tap the bar to open the call again. It shrinks on its own when Bibley changes the page for you."]
    ] },
    { v: "6.2", date: "October 2026", items: [
      ["Call Bibley", "Talk to Bibley out loud. Open the Study Assistant and tap Call, ask your question, and Bibley answers with its voice, then listens again, back and forth until you hang up. Captions show both sides. Tap the screen while Bibley talks to cut in. In the Android app this needs Bibley 2.2 or newer."]
    ] },
    { v: "6.1", date: "October 2026", items: [
      ["Faster answers", "Explain, Simple, Ask, Related, Prayer, Words and the other study tools now run on a much faster AI, so answers start appearing almost right away. If it is ever busy, Bibley switches to the backup automatically."]
    ] },
    { v: "6.0", date: "October 2026", items: [
      ["Scroll", "Swipe through verses one at a time, starting with today's Daily Wisdom. Like, bookmark, share or copy any verse, and double tap to like. Open it from the top bar or the More menu."],
      ["Verse study helper", "Explain, Simple, Ask, Related, Prayer and Words for any verse, from Scroll or by selecting a verse and tapping Explain. Answers appear as they are written and open instantly the next time."]
    ] },
    { v: "5.9.1", date: "October 2026", items: [
      ["Daily verse notifications on iPhone", "Add Bibley to your Home Screen, then turn on Daily verse in Settings, Notifications & device. Pick a time and the verse of the day arrives once a day. Tap it to open Bibley at that verse. Works in Chrome on Android too."]
    ] },
    { v: "5.9", date: "October 2026", items: [
      ["Settings overhaul: modes, customization, Tester menu", "Settings is now one screen with search and clear sections: Appearance, Reading, Modes, Home & navigation, Widgets, Notifications & device, Study, Audio, Data & backup, Privacy and About. Every setting you had is still there."],
      ["Modes", "One tap to change the whole app: Focus, Night (warm and dim, can turn on by itself at sunset or a set time), Simple, Study, Prayer, Low data and Accessibility. Each mode can be customized, and turning it off puts everything back."],
      ["Make it yours", "Themes including True black and System, calm accent colours, five fonts, text size, line spacing, text width, margins, verse number style, verse-per-line layout, compact cards, corner style and animations, with a live preview. Reorder or hide bottom-bar tabs and Today cards."],
      ["A cleaner Books menu and top bar", "Books sits in the top-left corner and verse search in the top-right. The Books menu has one search, Old and New Testament tabs, your bookmarks as chips, and a chapter view for each book. Compare, fullscreen and read aloud moved into the More menu."],
      ["Widgets and the Tester menu", "Two new home-screen widgets, Time with God and Streak & plan, plus an Add widgets card on Today. Tap the version in About 7 times to unlock the Tester menu with experimental designs and a UI playground."]
    ] },
    { v: "5.8", date: "October 2026", items: [
      ["Device settings: widgets, quiet hours, Time with God mode", "A new Device section in Settings. Add a Verse of the Day widget or a Bibley Quick widget (continue reading, streak, Today, Notes) to your home screen. Set quiet hours so Bibley's notifications stay silent at night, pause them all, or get the verse of the day as a daily notification."],
      ["Time with God", "Do not disturb my relationship with God: a calm full-screen mode with today's verse and a prayer timer (10, 20, 30 or 60 minutes, or your own), with an optional gentle chime at the end. In the Android app it can turn on your phone's Do Not Disturb for the session and switch it back off when it ends. Start it from Today, Settings, the widget or a Quick Settings tile."]
    ] },
    { v: "5.7", date: "October 2026", items: [
      ["Study Notebook", "Notes is now a full study notebook. Make notebooks with a colour, write notes with bold, italics, headings, bullets and checklists, pin and tag them, and start from a template: SOAP, Sermon notes, Character study, Word study or Prayer Notes. Verse references like John 3:16 turn into links that open the reader."],
      ["Everything in one place", "Your highlights and bookmarks are in the notebook too, with search, sorting (recent, title, book order) and filters. Share or copy a note or a whole notebook. Tap a verse and choose Notebook to start a note on it. All your earlier notes are here, untouched."]
    ] },
    { v: "5.6", date: "October 2026", items: [
      ["A fresh, cleaner look", "A tidier top bar with simple line icons, a new bottom bar with labels (Today, My Bible, Plans, Notes, Text), calmer cards and sheets, and clearer type. Everything works the same, and your notes, highlights, bookmarks, plans and saved wisdom are all still here."]
    ] },
    { v: "5.5", date: "October 2026", items: [
      ["Daily dose of wisdom", "A new card on the Today screen: one short passage of wisdom a day, mostly from Proverbs, plus Ecclesiastes, James and the Psalms, with a one-line reflection under it. Share it, save it, look back at the past 7 days, and keep a streak going for the days you open it."]
    ] },
    { v: "5.4", date: "October 2026", items: [
      ["15 Bibles as offline JSON", "BSB, WEB, KJV, ASV, YLT, LSV, Darby, Douay-Rheims and Geneva now load as one full-Bible file the first time you pick them, then read, search and do verse of the day with no internet. New: Majority Standard Bible, Free Bible Version, Translation for Translators, Unlocked Literal Bible, Webster 1833 and Revised Version 1885. Look for the Offline JSON groups at the top of the version menu."],
      ["Study AI checks its verses", "When the AI quotes a verse, Bibley checks the words against the real text. A wrong label gets corrected right on the chip, a quote that isn't there gets flagged, and every answer lists the real verse text it cited."],
      ["New Explore tab", "In Study: Explain, Cross-references, Background and Quiz me for the chapter or the verse you tapped. Pick Simple, Normal or Deep, and ask follow-up questions that remember the passage."],
      ["Steadier AI", "A seconds counter while it thinks, and a Try again button whenever an answer fails."]
    ] },
    { v: "5.3", date: "October 2026", items: [
      ["6 more Lost Books", "Acts of Peter, Acts of John, the Letter to the Laodiceans, 3 Corinthians, 2 Enoch and the Apocalypse of Abraham are now in Lost Books. Same warning as before."]
    ] },
    { v: "5.2", date: "October 2026", items: [
      ["Lost Books", "A new section with ancient writings that are not in the Protestant Bible: the Apocrypha, 1 Enoch, Jubilees, early church letters, lost gospels and apocalypses. Open the Books menu and tap Lost Books."],
      ["Kept separate, with a warning", "Lost Books stays apart from the Bible: not in the book list, search, verse of the day or plans. A warning reminds you these are not Scripture."]
    ] },
    { v: "5.1", date: "October 2026", items: [
      ["Select multiple verses at once", "Tap a verse, then tap more to add them. Highlight, copy, share, bookmark, add a note, make an image or memorize the whole passage at once. Tap the X to clear."],
      ["Verse bookmarks jump straight to the verse", "Tap a verse bookmark and Bibley opens the chapter, scrolls right to the verse and makes it glow. A bookmarked passage glows all the way through."]
    ] },
    { v: "5.0", date: "October 2026", release: true, items: [
      ["Bibley is officially out of beta", "Bibley is officially out of beta: full release. Thanks for reading with it."],
      ["Removed the page-turn animation", "Chapters switch the simple way again: a quick slide when you swipe, an instant change with the buttons."],
      ["Open chapter jumps to the verse", "Tap Open chapter under a verse in the Study Assistant: Bibley opens that chapter, scrolls straight to the verse and makes it glow."],
      ["Study Assistant: removed the mode buttons", "No more Scholar / Scripture Only / Cross-Centered / Conversational. It now answers in one clear, friendly, scripture-grounded voice."]
    ] },
    { v: "4.1", date: "October 2026", items: [
      ["Image Maker backgrounds", "Image Maker: classic Night, Dawn and Parchment backgrounds are back + 6 new backgrounds: Moonlight, Lakeside, Golden Field, Neon, Marble and Heaven."],
      ["Text shadow switch", "Turn the soft shadow behind the words on or off in the Image Maker."]
    ] },
    { v: "4.0", date: "October 2026", items: [
      ["AI study help fixed", "Verse and chapter summaries now come back complete (Summary, In Context and Application), retry on their own if an answer gets cut off, and no longer make up Hebrew or Greek words."],
      ["Verse Image Maker", "Tap a verse, then Image: 12 backgrounds, 4 fonts, alignment and size. Make a phone wallpaper or a square post, then download or share it."],
      ["Memorize mode", "Tap a verse, then Memorize. Words disappear step by step, tap a blank to peek, then type it from memory for a score. Find them all under My memory verses."],
      ["Page turn animation", "Chapters turned like real pages. (Removed in 4.2.)"],
      ["More Bible versions", "Added NRSV, ISV, CEV, plus a Catholic group with NABRE, RSV-CE and NJB."],
      ["What's new", "This updates log. It shows once after each update."]
    ] },
    { v: "3.0", date: "October 2026", items: [
      ["Notes notebook", "Paged notes you can name, flip through and export."],
      ["Add to notes", "Save any AI verse or chapter summary straight into your notes."]
    ] },
    { v: "2.0", date: "October 2026", items: [
      ["40+ Bible versions", "Popular, easy-to-read, classic and other languages, plus Compare."],
      ["Install as an app", "Add Bibley to your home screen. Chapters you've opened work offline."]
    ] }
  ];
  function phaseBanner(ph) {
    if (!ph || !ph.steps) return "";
    const done = ph.steps.filter(x => x[1]).length, all = ph.steps.length, nextI = ph.steps.findIndex(x => !x[1]);
    return '<section class="st-ph" aria-label="Phase ' + ph.n + ' progress">' +
      '<div class="st-ph-top"><span class="st-ph-tag">Phase ' + ph.n + (done === all ? " complete" : "") + '</span><span class="st-ph-count">' + done + " of " + all + " live</span></div>" +
      '<div class="st-ph-title">' + esc(ph.title) + "</div>" +
      '<div class="st-ph-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + all + '" aria-valuenow="' + done + '"><i style="width:' + Math.round(done / all * 100) + '%"></i></div>' +
      (ph.intro ? '<p class="st-ph-intro">' + esc(ph.intro) + "</p>" : "") +
      '<ol class="st-ph-steps">' + ph.steps.map((x, i) => '<li class="' + (x[1] ? "on" : i === nextI ? "next" : "") + '"><span class="st-ph-dot" aria-hidden="true">' + (x[1] ? "\u2713" : "") + "</span>" + esc(x[0]) + (i === nextI ? ' <em>Next</em>' : "") + "</li>").join("") + "</ol></section>";
  }
  function whatsNew() {
    const old = document.querySelector(".st-wn-wrap"); if (old) old.remove();
    const cur = CHANGELOG[0], earlier = CHANGELOG.slice(1);
    const li = it => '<li><b>' + esc(it[0]) + "</b><span>" + esc(it[1]) + "</span></li>";
    const wrap = h('<div class="st-wn-wrap" role="dialog" aria-modal="true" aria-labelledby="stWnTitle"><div class="st-wn">' +
      '<button type="button" class="st-wn-x" aria-label="Close what\'s new">&times;</button>' +
      '<div class="fx-eyebrow">What\'s new ' + DOT + " version " + esc(cur.v) + "</div>" +
      (cur.release
        ? '<h2 id="stWnTitle" class="st-wn-hero">Bibley ' + esc(cur.v) + ' &mdash; The Full Release</h2><p class="st-wn-thanks">Thanks for being here from the start.</p>'
        : '<h2 id="stWnTitle">Bibley just got better</h2>') +
      phaseBanner(cur.phase) +
      '<ul class="st-wn-list">' + cur.items.map(li).join("") + "</ul>" +
      '<details class="st-wn-earlier"><summary>Earlier updates</summary>' + earlier.map(e => '<div class="st-wn-v">Version ' + esc(e.v) + '</div><ul class="st-wn-list small">' + e.items.map(li).join("") + "</ul>").join("") + "</details>" +
      '<button type="button" class="fx-btn primary block st-wn-ok">Got it</button></div></div>');
    document.body.appendChild(wrap);
    const close = () => { try { localStorage.setItem(K_SEEN_VER, APP_VERSION); } catch {} wrap.classList.remove("open"); setTimeout(() => wrap.remove(), 250); document.removeEventListener("keydown", onKey); };
    const onKey = e => { if (e.key === "Escape") close(); };
    wrap.querySelector(".st-wn-x").onclick = close; wrap.querySelector(".st-wn-ok").onclick = close;
    wrap.addEventListener("click", e => { if (e.target === wrap) close(); });
    document.addEventListener("keydown", onKey);
    requestAnimationFrame(() => wrap.classList.add("open"));
    setTimeout(() => { try { wrap.querySelector(".st-wn-x").focus({ preventScroll: true }); } catch {} }, 300);
    if (cur.release) setTimeout(confetti, 250);
  }
  function confetti() {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const old = document.querySelector(".st-confetti"); if (old) old.remove();
    const cv = document.createElement("canvas"); cv.className = "st-confetti"; cv.setAttribute("aria-hidden", "true");
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = window.innerWidth, H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    document.body.appendChild(cv);
    const g = cv.getContext("2d"); g.scale(dpr, dpr);
    const COLORS = ["#d8b673", "#c9a867", "#f3d999", "#fff7ec", "#ffffff", "#6d8fd6", "#3f63b8", "#9db7f0"];
    const N = Math.min(170, Math.round(W * H / 2600));
    const parts = [];
    for (let i = 0; i < N; i++) {
      const fromLeft = i % 2 === 0;
      parts.push({ x: fromLeft ? W * 0.08 : W * 0.92, y: H * 0.78, vx: (fromLeft ? 1 : -1) * (2 + Math.random() * 8), vy: -(10 + Math.random() * 10),
        w: 6 + Math.random() * 6, h: 3 + Math.random() * 5, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35,
        c: COLORS[i % COLORS.length], round: Math.random() < 0.25, wob: Math.random() * 6.28 });
    }
    const DUR = 2600, t0 = performance.now();
    function frame(now) {
      const t = now - t0; g.clearRect(0, 0, W, H);
      const fade = t > DUR - 600 ? Math.max(0, (DUR - t) / 600) : 1;
      for (const p of parts) {
        p.vy += 0.32; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx + Math.sin(p.wob += 0.12) * 0.6; p.y += p.vy; p.r += p.vr;
        g.save(); g.globalAlpha = fade; g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c;
        if (p.round) { g.beginPath(); g.arc(0, 0, p.h * 0.7, 0, 6.283); g.fill(); }
        else g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 1.7)) + 1);
        g.restore();
      }
      if (t < DUR) requestAnimationFrame(frame); else cv.remove();
    }
    requestAnimationFrame(frame);
  }
  function maybeWhatsNew() {
    let seen = null; try { seen = localStorage.getItem(K_SEEN_VER); } catch {}
    if (seen === APP_VERSION) return;
    const go = () => { const PM = window.BibleyPlanMaker; if (PM && PM.firstRun && PM.firstRun()) { try { localStorage.setItem(K_SEEN_VER, APP_VERSION); } catch {} return; } whatsNew(); };
    setTimeout(() => { const W = window.BibleyWelcome; if (W && W.busy && W.busy()) W.after(() => setTimeout(go, 300)); else go(); }, 900);
  }

  const api = window.BibleyStudio = {
    imageMaker, memorize, memoryList, renderImage, score, maskedHtml,
    whatsNew, confetti, APP_VERSION, CHANGELOG,
    backgrounds: Object.keys(BGS), fonts: Object.keys(FONTS), ICON, _lastBlob: null
  };
  maybeWhatsNew();
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(() => {
  "use strict";
  const DATA = [{"ref": "Proverbs 3:5-6","text": "Trust in the Lord with all your heart, and don\u2019t lean on your own understanding. In all your ways acknowledge him, and he will make your paths straight.","note": "You don't have to have it all figured out. Bring God into every part of your day and let him lead."},{"ref": "Proverbs 4:23","text": "Keep your heart with all diligence, for out of it is the wellspring of life.","note": "What you let into your heart shapes everything else. Guard it on purpose."},{"ref": "Proverbs 16:3","text": "Commit your deeds to the Lord, and your plans shall succeed.","note": "Before you start something today, hand it to God. Plans go better with him in them."},{"ref": "Proverbs 16:9","text": "A man\u2019s heart plans his course, but the Lord directs his steps.","note": "Make your plans, but hold them loosely. God is directing your steps even when things change."},{"ref": "Proverbs 17:17","text": "A friend loves at all times; and a brother is born for adversity.","note": "Real friends show up in the hard seasons too. Be that kind of friend to someone this week."},{"ref": "Proverbs 18:24","text": "A man of many companions may be ruined, but there is a friend who sticks closer than a brother.","note": "A few loyal friends beat a crowd of shallow ones. Invest in the people who stick around."},{"ref": "Proverbs 27:17","text": "Iron sharpens iron; so a man sharpens his friend\u2019s countenance.","note": "Good friends make each other better. Look for people who push you toward God, and do the same for them."},{"ref": "Proverbs 13:20","text": "One who walks with wise men grows wise, but a companion of fools suffers harm.","note": "You become like the people you spend time with. Choose your circle carefully."},{"ref": "Proverbs 15:1","text": "A gentle answer turns away wrath, but a harsh word stirs up anger.","note": "When things get heated, a calm answer can stop a fight before it starts."},{"ref": "Proverbs 12:25","text": "Anxiety in a man\u2019s heart weighs it down, but a kind word makes it glad.","note": "Worry weighs a person down, and one kind word can lift them up. You could be that word for someone today."},{"ref": "Proverbs 17:22","text": "A cheerful heart makes good medicine, but a crushed spirit dries up the bones.","note": "Joy is good for you. Laugh, enjoy the good things, and don't let gloom win the day."},{"ref": "Proverbs 19:21","text": "There are many plans in a man\u2019s heart, but the Lord\u2019s counsel will prevail.","note": "You can make a lot of plans, but God's purpose is the one that lasts. That's good news."},{"ref": "Proverbs 22:1","text": "A good name is more desirable than great riches, and loving favor is better than silver and gold.","note": "Being known as honest and kind is worth more than money or followers."},{"ref": "Proverbs 1:7","text": "The fear of the Lord is the beginning of knowledge; but the foolish despise wisdom and instruction.","note": "Real wisdom starts with taking God seriously. Everything else builds on that."},{"ref": "Proverbs 2:6","text": "For the Lord gives wisdom. Out of his mouth comes knowledge and understanding.","note": "If you need wisdom, ask God. He's the one who gives it."},{"ref": "Proverbs 3:27","text": "Don\u2019t withhold good from those to whom it is due, when it is in the power of your hand to do it.","note": "If you can help someone today, don't wait. Do the good thing while you can."},{"ref": "Proverbs 4:7","text": "Wisdom is supreme. Get wisdom. Yes, though it costs all your possessions, get understanding.","note": "Wisdom is worth chasing more than anything else. Make it a priority."},{"ref": "Proverbs 4:25-26","text": "Let your eyes look straight ahead. Fix your gaze directly before you. Make the path of your feet level. Let all of your ways be established.","note": "Keep your eyes on where you're going. Think about your next step before you take it."},{"ref": "Proverbs 10:9","text": "He who walks blamelessly walks surely, but he who perverts his ways will be found out.","note": "Living honestly means you never have to look over your shoulder."},{"ref": "Proverbs 10:19","text": "In the multitude of words there is no lack of disobedience, but he who restrains his lips does wisely.","note": "Talking less often means fewer regrets. Sometimes the wise move is to stay quiet."},{"ref": "Proverbs 11:2","text": "When pride comes, then comes shame, but with humility comes wisdom.","note": "Pride sets you up to fall. Humility makes room to grow."},{"ref": "Proverbs 22:9","text": "He who has a generous eye will be blessed; for he shares his food with the poor.","note": "Generous people are blessed. Share what you have with someone who needs it."},{"ref": "Proverbs 12:1","text": "Whoever loves correction loves knowledge, but he who hates reproof is stupid.","note": "Being corrected stings, but it's how you get better. Don't run from it."},{"ref": "Proverbs 12:18","text": "There is one who speaks rashly like the piercing of a sword, but the tongue of the wise heals.","note": "Words can cut or heal. Choose the ones that heal."},{"ref": "Proverbs 12:22","text": "Lying lips are an abomination to the Lord, but those who do the truth are his delight.","note": "God loves it when you're honest, even when a lie would be easier."},{"ref": "Proverbs 13:3","text": "He who guards his mouth guards his soul. One who opens wide his lips comes to ruin.","note": "Watching what you say keeps you out of a lot of trouble."},{"ref": "Proverbs 14:29","text": "He who is slow to anger has great understanding, but he who has a quick temper displays folly.","note": "Being slow to get angry is a real strength, not a weakness."},{"ref": "Proverbs 14:30","text": "The life of the body is a heart at peace, but envy rots the bones.","note": "Peace on the inside is good for you, and envy eats you up. Let comparison go."},{"ref": "Proverbs 15:13","text": "A glad heart makes a cheerful face; but an aching heart breaks the spirit.","note": "What's going on inside you shows on your face. Take care of your heart."},{"ref": "Proverbs 15:22","text": "Where there is no counsel, plans fail; but in a multitude of counselors they are established.","note": "Big decisions go better when you ask for advice. You don't have to figure it all out alone."},{"ref": "Proverbs 15:30","text": "The light of the eyes rejoices the heart. Good news gives health to the bones.","note": "A smile and some good news can change someone's whole day. Share both."},{"ref": "Proverbs 16:18","text": "Pride goes before destruction, and a haughty spirit before a fall.","note": "Pride usually comes right before a fall. Stay humble and teachable."},{"ref": "Proverbs 16:24","text": "Pleasant words are a honeycomb, sweet to the soul, and health to the bones.","note": "Kind words are sweet and actually help people heal. Say one out loud today."},{"ref": "Proverbs 16:32","text": "One who is slow to anger is better than the mighty; one who rules his spirit, than he who takes a city.","note": "Controlling your temper takes more strength than winning a fight."},{"ref": "Proverbs 17:9","text": "He who covers an offense promotes love; but he who repeats a matter separates best friends.","note": "Letting something go can save a friendship. Not every offense needs a replay."},{"ref": "Proverbs 17:27","text": "He who spares his words has knowledge. He who is even tempered is a man of understanding.","note": "Staying calm and choosing your words carefully is what wise people do."},{"ref": "Proverbs 18:10","text": "The Lord\u2019s name is a strong tower: the righteous run to him, and are safe.","note": "When life feels like too much, run to God. He's a safe place."},{"ref": "Proverbs 18:13","text": "He who gives answer before he hears, that is folly and shame to him.","note": "Listen to the whole story before you answer. It saves a lot of embarrassment."},{"ref": "Proverbs 18:21","text": "Death and life are in the power of the tongue; those who love it will eat its fruit.","note": "Your words have real power. Use them to build people up."},{"ref": "Proverbs 19:11","text": "The discretion of a man makes him slow to anger. It is his glory to overlook an offense.","note": "Overlooking an offense isn't weakness. It's wisdom, and it looks good on you."},{"ref": "Proverbs 19:20","text": "Listen to counsel and receive instruction, that you may be wise in your latter end.","note": "Take advice and be open to correction. It's how you get wiser over time."},{"ref": "Proverbs 20:3","text": "It is an honor for a man to keep aloof from strife; but every fool will be quarreling.","note": "Walking away from a fight is honorable. Only fools keep it going."},{"ref": "Proverbs 20:22","text": "Don\u2019t say, \u201cI will pay back evil.\u201d Wait for the Lord, and he will save you.","note": "You don't have to get even. Trust God to make things right."},{"ref": "Proverbs 21:23","text": "Whoever guards his mouth and his tongue keeps his soul from troubles.","note": "Guarding your mouth guards you from a lot of trouble."},{"ref": "Proverbs 22:24-25","text": "Don\u2019t befriend a hot-tempered man, and don\u2019t associate with one who harbors anger: lest you learn his ways, and ensnare your soul.","note": "Hanging around angry people rubs off on you. Choose friends who bring peace."},{"ref": "Proverbs 24:16","text": "For a righteous man falls seven times, and rises up again; but the wicked are overthrown by calamity.","note": "Falling down isn't the end. The righteous get back up, again and again."},{"ref": "Proverbs 25:11","text": "A word fitly spoken is like apples of gold in settings of silver.","note": "The right words at the right time are beautiful. Think about timing too."},{"ref": "Proverbs 25:28","text": "Like a city that is broken down and without walls is a man whose spirit is without restraint.","note": "Self-control is like walls around a city. Without it, anything can get in."},{"ref": "Proverbs 26:20","text": "For lack of wood a fire goes out. Without gossip, a quarrel dies down.","note": "Drama dies when nobody feeds it. Don't pass the gossip on."},{"ref": "Proverbs 27:1","text": "Don\u2019t boast about tomorrow; for you don\u2019t know what a day may bring.","note": "Tomorrow isn't promised. Do what matters today."},{"ref": "Proverbs 27:2","text": "Let another man praise you, and not your own mouth; a stranger, and not your own lips.","note": "Let your actions speak. You don't need to hype yourself up."},{"ref": "Proverbs 28:1","text": "The wicked flee when no one pursues; but the righteous are as bold as a lion.","note": "When you're living right, you can face things boldly."},{"ref": "Proverbs 28:13","text": "He who conceals his sins doesn\u2019t prosper, but whoever confesses and renounces them finds mercy.","note": "Hiding your mistakes keeps you stuck. Owning them opens the door to mercy."},{"ref": "Proverbs 29:11","text": "A fool vents all of his anger, but a wise man brings himself under control.","note": "Saying everything you feel the second you feel it rarely helps. Wise people hold back."},{"ref": "Proverbs 29:25","text": "The fear of man proves to be a snare, but whoever puts his trust in the Lord is kept safe.","note": "Worrying about what people think is a trap. Trusting God sets you free."},{"ref": "Proverbs 30:5","text": "Every word of God is flawless. He is a shield to those who take refuge in him.","note": "God's words are true and you can count on them. He protects people who trust him."},{"ref": "Proverbs 3:3-4","text": "Don\u2019t let kindness and truth forsake you. Bind them around your neck. Write them on the tablet of your heart. So you will find favor, and good understanding in the sight of God and man.","note": "Keep kindness and truth close, like something you wear every day."},{"ref": "Proverbs 3:11-12","text": "My son, don\u2019t despise the Lord\u2019s discipline, neither be weary of his reproof: for whom the Lord loves, he reproves; even as a father reproves the son in whom he delights.","note": "When God corrects you, it's because he loves you, like a good father."},{"ref": "Proverbs 6:6-8","text": "Go to the ant, you sluggard. Consider her ways, and be wise; which having no chief, overseer, or ruler, provides her bread in the summer, and gathers her food in the harvest.","note": "The ant works hard without anyone making it. Get ahead on what needs doing."},{"ref": "Proverbs 9:10","text": "The fear of the Lord is the beginning of wisdom. The knowledge of the Holy One is understanding.","note": "Knowing God is where real understanding begins."},{"ref": "Proverbs 10:12","text": "Hatred stirs up strife, but love covers all wrongs.","note": "Hate keeps fights going. Love covers a lot of wrongs."},{"ref": "Proverbs 11:13","text": "One who brings gossip betrays a confidence, but one who is of a trustworthy spirit is one who keeps a secret.","note": "Being trustworthy means keeping secrets that aren't yours to share."},{"ref": "Proverbs 12:15","text": "The way of a fool is right in his own eyes, but he who is wise listens to counsel.","note": "Thinking you're always right is a trap. Wise people listen to advice."},{"ref": "Proverbs 13:4","text": "The soul of the sluggard desires, and has nothing, but the desire of the diligent shall be fully satisfied.","note": "Wishing for something isn't the same as working for it. Put in the effort."},{"ref": "Proverbs 13:12","text": "Hope deferred makes the heart sick, but when longing is fulfilled, it is a tree of life.","note": "Waiting a long time is hard, and it's okay to feel that. A hope fulfilled brings new life."},{"ref": "Proverbs 14:12","text": "There is a way which seems right to a man, but in the end it leads to death.","note": "What feels right isn't always right. Check your path against God's ways."},{"ref": "Proverbs 15:16","text": "Better is little, with the fear of the Lord, than great treasure with trouble.","note": "A little with God is better than a lot with stress. Peace is worth more than stuff."},{"ref": "Proverbs 16:20","text": "He who heeds the Word finds prosperity. Whoever trusts in the Lord is blessed.","note": "Paying attention to wise teaching and trusting God leads to good things."},{"ref": "Proverbs 19:17","text": "He who has pity on the poor lends to the Lord; he will reward him.","note": "Helping someone in need is like lending to God himself. He notices."},{"ref": "Proverbs 20:11","text": "Even a child makes himself known by his doings, whether his work is pure, and whether it is right.","note": "Even young people are known by what they do. Your actions tell your story."},{"ref": "Proverbs 21:21","text": "He who follows after righteousness and kindness finds life, righteousness, and honor.","note": "Go after what's right and kind, and you'll find real life along the way."},{"ref": "Proverbs 23:17-18","text": "Don\u2019t let your heart envy sinners; but rather fear the Lord all day long. Indeed surely there is a future hope, and your hope will not be cut off.","note": "Don't envy people who seem to get away with wrong. Stay close to God. Your future is secure."},{"ref": "Proverbs 24:10","text": "If you falter in the time of trouble, your strength is small.","note": "Hard days test your strength. Lean on God and keep going."},{"ref": "Proverbs 27:6","text": "Faithful are the wounds of a friend; although the kisses of an enemy are profuse.","note": "A friend who tells you the hard truth is a real friend."},{"ref": "Proverbs 28:26","text": "One who trusts in himself is a fool; but one who walks in wisdom is kept safe.","note": "Your gut isn't always right. Walk in wisdom instead."},{"ref": "Proverbs 1:10","text": "My son, if sinners entice you, don\u2019t consent.","note": "When people pressure you to do wrong, you can say no. That's real courage."},{"ref": "Proverbs 4:18","text": "But the path of the righteous is like the dawning light, that shines more and more until the perfect day.","note": "Following God is like the sunrise. The path keeps getting brighter."},{"ref": "Proverbs 8:17","text": "I love those who love me. Those who seek me diligently will find me.","note": "Wisdom isn't hiding from you. Look for it and you'll find it."},{"ref": "Proverbs 14:26","text": "In the fear of the Lord is a secure fortress, and he will be a refuge for his children.","note": "Respecting God gives you a strong place to stand, and a safe place for the people you love."},{"ref": "Proverbs 3:7-8","text": "Don\u2019t be wise in your own eyes. Fear the Lord, and depart from evil. It will be health to your body, and nourishment to your bones.","note": "Don't think you've got it all figured out. Honor God and turn from wrong. It's good for your whole self."},{"ref": "Proverbs 2:10-11","text": "For wisdom will enter into your heart. Knowledge will be pleasant to your soul. Discretion will watch over you. Understanding will keep you.","note": "When wisdom gets into your heart, it protects you and keeps you on track."},{"ref": "Proverbs 10:4","text": "He becomes poor who works with a lazy hand, but the hand of the diligent brings wealth.","note": "Effort pays off. Lazy habits cost more than they look like they will."},{"ref": "Proverbs 11:17","text": "The merciful man does good to his own soul, but he who is cruel troubles his own flesh.","note": "Being kind to others is good for you too."},{"ref": "Proverbs 15:33","text": "The fear of the Lord teaches wisdom. Before honor is humility.","note": "Humility comes before honor. Stay low and let God lift you up."},{"ref": "Proverbs 16:16","text": "How much better it is to get wisdom than gold! Yes, to get understanding is to be chosen rather than silver.","note": "Wisdom is worth more than gold. Spend your time on what really lasts."},{"ref": "Proverbs 19:2","text": "It isn\u2019t good to have zeal without knowledge; nor being hasty with one\u2019s feet and missing the way.","note": "Rushing without thinking leads to mistakes. Slow down and think it through."},{"ref": "Proverbs 21:2","text": "Every way of a man is right in his own eyes, but the Lord weighs the hearts.","note": "You can always justify yourself, but God sees your heart. Be honest with yourself."},{"ref": "Proverbs 22:29","text": "Do you see a man skilled in his work? He will serve kings. He won\u2019t serve obscure men.","note": "Get really good at what you do. Hard work and skill open doors."},{"ref": "Proverbs 31:8-9","text": "Open your mouth for the mute, in the cause of all who are left desolate. Open your mouth, judge righteously, and serve justice to the poor and needy.","note": "Speak up for people who can't speak up for themselves. Stand with them."},{"ref": "Proverbs 20:24","text": "A man\u2019s steps are from the Lord; how then can man understand his way?","note": "You don't always see where life is going, but God is guiding your steps."},{"ref": "Ecclesiastes 3:1","text": "For everything there is a season, and a time for every purpose under heaven.","note": "There's a right time for everything. If this season is hard, it won't last forever."},{"ref": "Ecclesiastes 4:9-10","text": "Two are better than one, because they have a good reward for their labor. For if they fall, the one will lift up his fellow; but woe to him who is alone when he falls, and doesn\u2019t have another to lift him up.","note": "Life is better together. When you fall, a friend helps you up. Be that friend too."},{"ref": "Ecclesiastes 4:12","text": "If a man prevails against one who is alone, two shall withstand him; and a threefold cord is not quickly broken.","note": "Alone you can be overpowered, but together you're strong. Don't do life solo."},{"ref": "Ecclesiastes 7:8-9","text": "Better is the end of a thing than its beginning. The patient in spirit is better than the proud in spirit. Don\u2019t be hasty in your spirit to be angry, for anger rests in the bosom of fools.","note": "Finishing well matters more than starting fast. Be patient and don't let anger take over."},{"ref": "Ecclesiastes 9:10","text": "Whatever your hand finds to do, do it with your might; for there is no work, nor plan, nor knowledge, nor wisdom, in Sheol, where you are going.","note": "Whatever you're doing today, give it your all."},{"ref": "Ecclesiastes 12:1","text": "Remember also your Creator in the days of your youth, before the evil days come, and the years draw near, when you will say, \u201cI have no pleasure in them\u201d.","note": "Don't wait until you're older to follow God. Now is the best time."},{"ref": "Ecclesiastes 3:11","text": "He has made everything beautiful in its time. He has also set eternity in their hearts, yet so that man can\u2019t find out the work that God has done from the beginning even to the end.","note": "God makes things beautiful in their time. You don't have to see the whole picture yet."},{"ref": "Ecclesiastes 5:2","text": "Don\u2019t be rash with your mouth, and don\u2019t let your heart be hasty to utter anything before God; for God is in heaven, and you on earth. Therefore let your words be few.","note": "Don't rush your words, even with God. Think before you speak."},{"ref": "Ecclesiastes 11:4","text": "He who observes the wind won\u2019t sow; and he who regards the clouds won\u2019t reap.","note": "If you wait for perfect conditions, you'll never start. Take the step."},{"ref": "Ecclesiastes 12:13","text": "This is the end of the matter. All has been heard. Fear God, and keep his commandments; for this is the whole duty of man.","note": "After everything, it comes down to this: honor God and do what he says."},{"ref": "James 1:2-4","text": "Count it all joy, my brothers, when you fall into various temptations, knowing that the testing of your faith produces endurance. Let endurance have its perfect work, that you may be perfect and complete, lacking in nothing.","note": "Hard times aren't wasted. God uses them to make you strong and complete."},{"ref": "James 1:5","text": "But if any of you lacks wisdom, let him ask of God, who gives to all liberally and without reproach; and it will be given to him.","note": "If you don't know what to do, ask God. He gives wisdom generously and doesn't make you feel dumb for asking."},{"ref": "James 1:12","text": "Blessed is the man who endures temptation, for when he has been approved, he will receive the crown of life, which the Lord promised to those who love him.","note": "Hanging in there through temptation is worth it. God has something great waiting."},{"ref": "James 1:17","text": "Every good gift and every perfect gift is from above, coming down from the Father of lights, with whom can be no variation, nor turning shadow.","note": "Every good thing in your life is a gift from God, and he never changes."},{"ref": "James 1:19-20","text": "So, then, my beloved brothers, let every man be swift to hear, slow to speak, and slow to anger; for the anger of man doesn\u2019t produce the righteousness of God.","note": "Listen first, talk second, and don't let anger drive. That's how you live God's way."},{"ref": "James 1:22","text": "But be doers of the word, and not only hearers, deluding your own selves.","note": "Don't just hear God's word. Do something with it today."},{"ref": "James 3:17","text": "But the wisdom that is from above is first pure, then peaceful, gentle, reasonable, full of mercy and good fruits, without partiality, and without hypocrisy.","note": "God's wisdom is peaceful, gentle and fair. That's what it looks like up close."},{"ref": "James 4:7-8","text": "Be subject therefore to God. Resist the devil, and he will flee from you. Draw near to God, and he will draw near to you. Cleanse your hands, you sinners; and purify your hearts, you double-minded.","note": "Push back against temptation and move toward God. He comes close to you."},{"ref": "James 4:10","text": "Humble yourselves in the sight of the Lord, and he will exalt you.","note": "Stay humble before God, and he will lift you up."},{"ref": "James 5:16","text": "Confess your offenses to one another, and pray for one another, that you may be healed. The insistent prayer of a righteous person is powerfully effective.","note": "Be honest with someone you trust, and pray for each other. Prayer is powerful."},{"ref": "James 2:17","text": "Even so faith, if it has no works, is dead in itself.","note": "Faith shows up in what you do. Let your actions match what you believe."},{"ref": "James 3:13","text": "Who is wise and understanding among you? Let him show by his good conduct that his deeds are done in gentleness of wisdom.","note": "Show your wisdom by how you live, with humility, not by how much you talk."},{"ref": "Psalm 1:1-3","text": "Blessed is the man who doesn\u2019t walk in the counsel of the wicked, nor stand on the path of sinners, nor sit in the seat of scoffers; but his delight is in the Lord\u2019s law. On his law he meditates day and night. He will be like a tree planted by the streams of water, that produces its fruit in its season, whose leaf also does not wither. Whatever he does shall prosper.","note": "Stay rooted in God's word and you'll grow like a healthy tree, even in dry seasons."},{"ref": "Psalm 19:14","text": "Let the words of my mouth and the meditation of my heart be acceptable in your sight, Lord, my rock, and my redeemer.","note": "A good prayer for today: may my words and my thoughts please God."},{"ref": "Psalm 25:4-5","text": "Show me your ways, Lord. Teach me your paths. Guide me in your truth, and teach me, For you are the God of my salvation, I wait for you all day long.","note": "It's okay to ask God to show you the way. He loves to teach you."},{"ref": "Psalm 27:14","text": "Wait for the Lord. Be strong, and let your heart take courage. Yes, wait for the Lord.","note": "Waiting is hard. Be strong, take heart, and keep trusting God."},{"ref": "Psalm 32:8","text": "I will instruct you and teach you in the way which you shall go. I will counsel you with my eye on you.","note": "God promises to guide you and keep his eye on you. You're not walking alone."},{"ref": "Psalm 37:5-6","text": "Commit your way to the Lord. Trust also in him, and he will do this: he will make your righteousness go out as the light, and your justice as the noon day sun.","note": "Hand your plans to God and trust him. He'll bring the right things into the light."},{"ref": "Psalm 46:10","text": "Be still, and know that I am God. I will be exalted among the nations. I will be exalted in the earth.","note": "Slow down and be still. God is God, and you don't have to carry everything."},{"ref": "Psalm 90:12","text": "So teach us to count our days, that we may gain a heart of wisdom.","note": "Your days matter. Ask God to help you use them well."},{"ref": "Psalm 111:10","text": "The fear of the Lord is the beginning of wisdom. All those who do his work have a good understanding. His praise endures forever!","note": "Respecting God is where wisdom starts, and doing what he says brings understanding."},{"ref": "Psalm 119:9","text": "How can a young man keep his way pure? By living according to your word.","note": "Want to keep your life clean? Live by what God says."},{"ref": "Psalm 119:11","text": "I have hidden your word in my heart, that I might not sin against you.","note": "Hiding God's word in your heart helps you stand strong when temptation comes."},{"ref": "Psalm 119:105","text": "Your word is a lamp to my feet, and a light for my path.","note": "God's word lights up your next step, even when the road ahead is dark."},{"ref": "Psalm 139:23-24","text": "Search me, God, and know my heart. Try me, and know my thoughts. See if there is any wicked way in me, and lead me in the everlasting way.","note": "Ask God to look at your heart and lead you. He's gentle with what he finds."},{"ref": "Psalm 143:8","text": "Cause me to hear your loving kindness in the morning, for I trust in you. Cause me to know the way in which I should walk, for I lift up my soul to you.","note": "Start your day by trusting God's love and asking him which way to go."},{"ref": "Psalm 16:11","text": "You will show me the path of life. In your presence is fullness of joy. In your right hand there are pleasures forever more.","note": "Real joy is found with God. He shows you the path of life."},{"ref": "Psalm 55:22","text": "Cast your burden on the Lord, and he will sustain you. He will never allow the righteous to be moved.","note": "Whatever you're carrying, hand it to God. He'll hold you up."},{"ref": "Psalm 121:1-2","text": "I will lift up my eyes to the hills. Where does my help come from? My help comes from the Lord, who made heaven and earth.","note": "When you need help, look up. Your help comes from the one who made everything."},{"ref": "Job 28:28","text": "To man he said, \u2018Behold, the fear of the Lord, that is wisdom. To depart from evil is understanding.\u2019","note": "Honoring God and turning from evil is what wisdom really is."},{"ref": "Micah 6:8","text": "He has shown you, O man, what is good. What does the Lord require of you, but to act justly, to love mercy, and to walk humbly with your God?","note": "God's ask is simple: do what's right, love mercy, and walk humbly with him."},{"ref": "Matthew 7:24","text": "Everyone therefore who hears these words of mine, and does them, I will liken him to a wise man, who built his house on a rock.","note": "Hearing Jesus and doing what he says is like building your life on solid rock."},{"ref": "Philippians 4:8","text": "Finally, brothers, whatever things are true, whatever things are honorable, whatever things are just, whatever things are pure, whatever things are lovely, whatever things are of good report; if there is any virtue, and if there is any praise, think about these things.","note": "What you think about matters. Fill your mind with what's true, good and beautiful."},{"ref": "1 Timothy 4:12","text": "Let no man despise your youth; but be an example to those who believe, in word, in your way of life, in love, in spirit, in faith, and in purity.","note": "Being young doesn't mean you can't lead. Set the example in how you talk and live."},{"ref": "Colossians 4:6","text": "Let your speech always be with grace, seasoned with salt, that you may know how you ought to answer each one.","note": "Let your words be kind and thoughtful, so people want to hear more."},{"ref": "1 Corinthians 15:33","text": "Don\u2019t be deceived! \u201cEvil companionships corrupt good morals.\u201d","note": "Bad company changes good people. Choose friends who make you better."},{"ref": "Romans 12:21","text": "Don\u2019t be overcome by evil, but overcome evil with good.","note": "Don't let evil win by making you bitter. Beat it by doing good."},{"ref": "Ephesians 4:29","text": "Let no corrupt speech proceed out of your mouth, but only what is good for building others up as the need may be, that it may give grace to those who hear.","note": "Before you say it, ask: will this build them up? If not, skip it."},{"ref": "2 Timothy 2:22","text": "Flee from youthful lusts; but pursue righteousness, faith, love, and peace with those who call on the Lord out of a pure heart.","note": "Run from what pulls you down, and run toward God with friends who love him."},{"ref": "1 Corinthians 10:13","text": "No temptation has taken you except what is common to man. God is faithful, who will not allow you to be tempted above what you are able, but will with the temptation also make the way of escape, that you may be able to endure it.","note": "No temptation is too big for you with God. He always gives you a way out."},{"ref": "Matthew 6:34","text": "Therefore don\u2019t be anxious for tomorrow, for tomorrow will be anxious for itself. Each day\u2019s own evil is sufficient.","note": "Tomorrow can wait. Focus on today and trust God with the rest."}];
  const K_DAYS = "bibley_wisdom_days_v1", K_SAVED = "bibley_wisdom_saved_v1";
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); if (v == null) return d; if (Array.isArray(d)) return Array.isArray(v) ? v.filter(x => x != null) : d; if (d && typeof d === "object" && (typeof v !== "object" || Array.isArray(v))) return d; return v; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = n => String(n).padStart(2, "0");
  const dayStr = (d = new Date()) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); return dayStr(new Date(y, m - 1, d + n)); };
  const dayNum = s => { const [y, m, d] = s.split("-").map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 864e5); };
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const ui = () => (window.BibleyFX && window.BibleyFX.ui) || null;
  const toast = msg => { const u = ui(); if (u && u.toast) u.toast(msg); };

  const SVG = (p) => '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  const I_SHARE = SVG('<path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>');
  const I_SAVE = SVG('<path d="M6 3h12v18l-6-4-6 4z"/>');
  const I_SAVED = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
  const I_PAST = SVG('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>');
  const I_LAMP = SVG('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>');

  function pick(date) {
    const L = DATA.length; let step = 53; while (gcd(step, L) !== 1) step++;
    const i = (((dayNum(date) * step + 11) % L) + L) % L;
    return Object.assign({ date }, DATA[i]);
  }
  function markOpened(date = dayStr()) {
    const set = new Set(load(K_DAYS, [])); if (set.has(date)) return;
    set.add(date); save(K_DAYS, [...set].sort().slice(-400));
  }
  function streak() {
    const set = new Set(load(K_DAYS, [])); let d = dayStr(); if (!set.has(d)) d = addDays(d, -1);
    let n = 0; while (set.has(d)) { n++; d = addDays(d, -1); } return n;
  }
  const savedMap = () => { const m = load(K_SAVED, {}); return (m && typeof m === "object" && !Array.isArray(m)) ? m : {}; };
  const isSaved = ref => !!savedMap()[ref];
  function toggleSave(w) {
    const m = savedMap();
    if (m[w.ref]) { delete m[w.ref]; save(K_SAVED, m); toast("Removed from saved"); return false; }
    m[w.ref] = { ref: w.ref, text: w.text, note: w.note, day: w.date, at: Date.now() };
    if (save(K_SAVED, m)) toast("Saved \u2713"); else toast("Couldn't save: storage is full");
    return true;
  }
  const shareText = w => "\u201c" + w.text + "\u201d \u2014 " + w.ref + " (WEB)\n\nReflection: " + w.note + "\n\nDaily Dose of Wisdom \u00b7 Bibley";
  async function share(w) {
    const t = shareText(w);
    if (navigator.share) { try { await navigator.share({ title: "Daily Dose of Wisdom", text: t }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    const u = ui(); let ok = false;
    if (u && u.copyText) ok = await u.copyText(t);
    else { try { await navigator.clipboard.writeText(t); ok = true; } catch {} }
    toast(ok ? "Copied \u2713 Paste it anywhere to share" : "Couldn't copy");
  }
  function openRef(w) {
    const u = ui(); const m = w.ref.match(/^(.+?)\s+(\d+):(\d+)/); const C = window.BibleyCore;
    if (!u || !m || !C || !C.BOOKS) return;
    const b = C.BOOKS.findIndex(x => x[0] === m[1] || x[1] === m[1] || (m[1] === "Psalm" && x[1] === "Psalms"));
    if (b >= 0) u.jumpTo(b, +m[2], +m[3]);
  }
  const fmtDay = (date, today) => {
    if (date === today) return "Today"; if (date === addDays(today, -1)) return "Yesterday";
    const [y, m, d] = date.split("-").map(Number);
    try { return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }); } catch { return date; }
  };

  function passageHtml(w) {
    return '<div class="fx-wis-text">\u201c' + esc(w.text) + '\u201d</div>' +
      '<button type="button" class="fx-wis-ref" data-a="read">' + esc(w.ref) + ' <span class="fx-muted">\u00b7 WEB</span></button>' +
      '<div class="fx-wis-note"><div class="fx-wis-lbl">Reflection</div><div>' + esc(w.note) + '</div></div>';
  }

  function render(slot) {
    if (!slot) return; const w = pick(dayStr()); markOpened(w.date);
    const n = streak();
    slot.className = "fx-card fx-wis";
    slot.innerHTML = '<div class="fx-wis-head"><div class="fx-eyebrow fx-wis-eb">' + I_LAMP + 'Daily dose of wisdom</div>' +
      '<div class="fx-wis-streak" title="Days in a row you opened your daily dose"><b>' + n + '</b>-day streak</div></div>' +
      passageHtml(w) +
      '<div class="fx-row fx-wis-acts"><button class="fx-btn small st-ib" data-a="share">' + I_SHARE + 'Share</button>' +
      '<button class="fx-btn small st-ib" data-a="save"></button>' +
      '<button class="fx-btn small st-ib" data-a="past">' + I_PAST + 'Past days</button></div>';
    const sb = slot.querySelector('[data-a="save"]');
    const paint = on => { sb.innerHTML = (on ? I_SAVED + "Saved" : I_SAVE + "Save"); sb.classList.toggle("on", on); };
    paint(isSaved(w.ref));
    sb.onclick = () => paint(toggleSave(w));
    slot.querySelector('[data-a="share"]').onclick = () => share(w);
    slot.querySelector('[data-a="past"]').onclick = () => pastSheet("past");
    slot.querySelector('[data-a="read"]').onclick = () => openRef(w);
  }

  function pastSheet(tab) {
    const u = ui(); if (!u || !u.openSheet) return;
    u.openSheet("wisdom", "Daily dose of wisdom", body => {
      const today = dayStr(); const opened = new Set(load(K_DAYS, []));
      const draw = which => {
        body.innerHTML = "";
        const saved = Object.values(savedMap()).sort((a, b) => (b.at || 0) - (a.at || 0));
        const seg = u.h('<div class="fx-seg fx-wis-seg"><button data-v="past" class="' + (which === "past" ? "on" : "") + '">Past 7 days</button><button data-v="saved" class="' + (which === "saved" ? "on" : "") + '">Saved (' + saved.length + ')</button></div>');
        seg.querySelectorAll("button").forEach(b => b.onclick = () => draw(b.dataset.v));
        body.append(seg);
        let items;
        if (which === "past") items = Array.from({ length: 7 }, (_, i) => { const d = addDays(today, -i); return { w: pick(d), label: fmtDay(d, today), seen: opened.has(d) }; });
        else items = saved.map(s => ({ w: { ref: s.ref, text: s.text, note: s.note, date: s.day }, label: s.day ? "From " + fmtDay(s.day, today) : "Saved", seen: false, savedItem: true }));
        if (!items.length) { body.append(u.h('<p class="u-ta-center u-m-18px-0 fx-muted">Nothing saved yet. Tap Save on a daily dose to keep it here.</p>')); }
        items.forEach(it => {
          const c = u.h('<div class="fx-card fx-wis fx-wis-past"><div class="fx-wis-head"><div class="fx-wis-day">' + esc(it.label) + '</div>' +
            (which === "past" ? '<div class="fx-wis-seen' + (it.seen ? " on" : "") + '">' + (it.seen ? "Opened" : "Missed") + '</div>' : "") + '</div>' +
            passageHtml(it.w) +
            '<div class="fx-row fx-wis-acts"><button class="fx-btn small st-ib" data-a="share">' + I_SHARE + 'Share</button><button class="fx-btn small st-ib" data-a="save"></button></div></div>');
          const sb = c.querySelector('[data-a="save"]');
          const paint = on => { sb.innerHTML = (on ? I_SAVED + "Saved" : I_SAVE + "Save"); sb.classList.toggle("on", on); };
          paint(isSaved(it.w.ref));
          sb.onclick = () => { const on = toggleSave(it.w); paint(on); if (which === "saved" && !on) draw("saved"); };
          c.querySelector('[data-a="share"]').onclick = () => share(it.w);
          c.querySelector('[data-a="read"]').onclick = () => openRef(it.w);
          body.append(c);
        });
        const back = u.h('<button class="fx-btn block" data-a="back">Back to Today</button>');
        back.onclick = () => { const fx = window.BibleyFX; if (fx && fx.open && fx.open.today) fx.open.today(); else u.closeSheet(); };
        body.append(back);
        body.scrollTop = 0;
      };
      draw(tab === "saved" ? "saved" : "past");
    });
  }

  window.BibleyWisdom = { render, pastSheet, data: DATA, today: () => pick(dayStr()), _test: { pick, streak, count: DATA.length, dayStr, addDays } };
  document.querySelectorAll(".fx-wis-slot").forEach(render);
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(function () {
  "use strict";
  var C = window.BibleyCore, FX = window.BibleyFX;
  var BOOKS = (C && C.BOOKS) || [];
  var AB = ("gen,ge,gn,gene,genes;ex,exo,exod,exd;lev,le,lv,levit;num,nu,nm,numb;deut,de,dt,deu,dut;josh,jos,jsh;judg,jdg,jg,jdgs,judges;ru,rth,rut;" +
    "1sam,1sa,1sm,1s,1samuel;2sam,2sa,2sm,2s,2samuel;1kgs,1ki,1kin,1kg,1king;2kgs,2ki,2kin,2kg,2king;1chr,1ch,1chron,1chro;2chr,2ch,2chron,2chro;ezr;neh,ne;esth,est,es;" +
    "jb;ps,psa,psalm,pss,psm,pslm,psal,psalms,pslams,salm,salms;prov,pro,prv,pr,proverb;eccl,ecc,ec,eccles,qoh,qoheleth;song,sos,songofsongs,songs,canticles,cant,ss,sg,songofsol;isa,is,isiah,isaih;jer,je,jr;lam,la;" +
    "ezek,eze,ezk;dan,da,dn;hos,ho;jl,joe;am;obad,ob,oba;jon,jnh;mic,mc;nah,na;hab,hb;zeph,zep,zp;hag,hg;zech,zec,zc;mal,ml;" +
    "matt,mt,mat,mathew;mk,mar,mrk,mr;lk,luk;jn,jhn,joh,jo;ac,act;rom,ro,rm,roman;1cor,1co,1corinth;2cor,2co,2corinth;gal,ga,galat;eph,ephes,ep;phil,php,pp,philip,phi,phillipians;" +
    "col,colos,coloss;1thess,1th,1thes,1ths;2thess,2th,2thes,2ths;1tim,1ti,1tm;2tim,2ti,2tm;tit,ti;philem,phm,phlm,phile;heb,hebr;jas,jm,jam,jms;" +
    "1pet,1pe,1pt,1p;2pet,2pe,2pt,2p;1jn,1jo,1jhn,1joh;2jn,2jo,2jhn,2joh;3jn,3jo,3jhn,3joh;jud,jd;rev,re,revelations,rv,revel,apocalypse,apoc").split(";");
  var LOOK = {}, NAMES = [];
  function norm(s) { return String(s || "").toLowerCase().replace(/[.,']/g, "").replace(/\s+/g, ""); }
  BOOKS.forEach(function (b, i) {
    var full = norm(b[0]), short = norm(b[1]);
    NAMES.push(full);
    LOOK[full] = i; LOOK[short] = i;
    (AB[i] || "").split(",").forEach(function (a) { if (a && !(a in LOOK)) LOOK[a] = i; });
  });
  LOOK.songofsolomon = 21; LOOK.psalm = 18;
  var ORD = { i: "1", ii: "2", iii: "3", first: "1", second: "2", third: "3", "1st": "1", "2nd": "2", "3rd": "3" };
  function dist(a, b) {
    var m = a.length, n = b.length, d = [], i, j;
    for (i = 0; i <= m; i++) { d[i] = [i]; }
    for (j = 0; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) {
      var cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[m][n];
  }
  function findBook(key) {
    if (!key) return -1;
    if (key in LOOK) return LOOK[key];
    var hits = [];
    NAMES.forEach(function (n, i) { if (n.indexOf(key) === 0) hits.push(i); });
    if (hits.length === 1) return hits[0];
    if (hits.length > 1 && key.length >= 3) return hits[0];
    if (key.replace(/^\d/, "").length >= 4) {
      var best = -1, bd = 9, lim = key.length >= 7 ? 2 : 1;
      NAMES.forEach(function (n, i) {
        var dd = dist(key, n); if (dd < bd) { bd = dd; best = i; }
        var p = n.slice(0, key.length); if (n.length > key.length) { var dp = dist(key, p); if (dp < bd && dp <= 1 && key.length >= 5) { bd = dp; best = i; } }
      });
      if (bd <= lim) return best;
    }
    return -1;
  }
  var RE = /^\s*(?:([123]|1st|2nd|3rd)\s*|(iii|ii|i|first|second|third)\s+)?([a-z][a-z.' ]*?)\s*(?:(\d{1,3})(?:\s*(?::|\.|\s|v|vs|verse)\s*(\d{1,3}))?(?:\s*[-\u2013\u2014]\s*(\d{1,3}))?)?\s*$/i;
  function parse(text) {
    var t = String(text || "").replace(/[\u2019]/g, "'").replace(/\bch(apter)?\b\.?/gi, " ").replace(/\s+/g, " ").trim();
    if (!t || t.length > 40) return null;
    var m = RE.exec(t); if (!m) return null;
    if (!m[4]) return null;
    var pw = m[1] || m[2], pfx = pw ? (ORD[pw.toLowerCase()] || pw) : "";
    var name = norm(m[3]);
    if (!name) return null;
    var b = findBook(pfx + name);
    if (b < 0 && !pfx) {
      b = findBook(name);
    }
    if (b < 0) return null;
    var book = BOOKS[b], c = +m[4], v = m[5] ? +m[5] : null, v2 = m[6] ? +m[6] : null;
    if (book[2] === 1 && !m[5] && c > 1) { v = c; c = 1; }
    if (c < 1 || c > book[2]) return null;
    if (v != null && (v < 1 || v > 176)) return null;
    if (v2 != null && (v == null || v2 < v)) v2 = null;
    var r = { b: b, c: c, v: v, v2: v2 };
    r.label = label(r);
    return r;
  }
  function label(r) { var n = BOOKS[r.b][1]; if (n === "Psalm" && r.v == null) n = "Psalm"; return n + " " + r.c + (r.v ? ":" + r.v + (r.v2 ? "-" + r.v2 : "") : ""); }
  function go(r) {
    if (!r) return false;
    FX = window.BibleyFX;
    var verses = null; if (r.v && r.v2) { verses = []; for (var i = r.v; i <= r.v2; i++) verses.push(i); }
    if (r.v && FX && FX.jumpToVerse) FX.jumpToVerse(r.b, r.c, r.v, verses);
    else if (C && C.goTo) C.goTo(r.b, r.c);
    return true;
  }
  var ICON = '<svg class="ui-ic" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';
  function rowHtml(r) { return '<button type="button" class="brf-go" data-brf="1">' + ICON + '<span>Go to <b>' + label(r).replace(/[<>&]/g, "") + "</b></span></button>"; }

  function wire(input, opts) {
    if (!input || input.dataset.brf) return; input.dataset.brf = "1";
    var row = document.createElement("div"); row.className = "brf-row"; row.hidden = true;
    opts.place(row);
    var cur = null;
    function upd() {
      cur = parse(input.value);
      row.hidden = !cur; row.innerHTML = cur ? rowHtml(cur) : ""; if (opts.host) opts.host.classList.toggle("brf-has", !!cur);
      if (cur) row.querySelector("button").onclick = function () { var r = cur; opts.before && opts.before(); go(r); };
    }
    input.addEventListener("input", upd);
    input.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      var r = parse(input.value); if (!r) return;
      e.preventDefault(); e.stopImmediatePropagation(); opts.before && opts.before(); go(r);
    }, true);
    if (input.placeholder && opts.ph) input.placeholder = opts.ph;
    upd();
  }
  function init() {
    var ss = document.getElementById("scriptureSearch"), sp = document.querySelector(".bn-search");
    if (ss && sp) wire(ss, {
      ph: "Verse (rom 8:28) or words", host: sp,
      place: function (row) { var body = sp.querySelector(".bn-sbody"); body.insertBefore(row, body.firstChild); },
      before: function () { ss.value = ""; ss.dispatchEvent(new Event("input", { bubbles: true })); if (sp.classList.contains("open")) { sp.classList.remove("open"); try { if (history.state && history.state.bnSearch) history.back(); } catch (e) {} } }
    });
    var bs = document.getElementById("bookSearch"), nav = document.querySelector(".bn-books");
    if (bs && nav) wire(bs, {
      ph: "Book or verse (jn 3:16)",
      place: function (row) { nav.insertBefore(row, nav.firstChild); },
      before: function () { bs.value = ""; bs.dispatchEvent(new Event("input", { bubbles: true })); try { C.closeDrawer(); } catch (e) {} }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.BibleyRefBox = { parse: parse, go: go, label: label, findBook: findBook };
})();
} catch (e) { setTimeout(function () { throw e; }); }
try {
(function () {
  "use strict";
  if (window.__bibleyLostBooks) return; window.__bibleyLostBooks = 1;
  const K_LAST = "bibley_lostbooks_last", K_SIZE = "bibley_lostbooks_size";
  const BOOKS = [{"id":"tobit","t":"Tobit","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A Jewish story from around the 200s BC about a faithful man, his son Tobias and the angel Raphael. It is in Catholic and Orthodox Bibles; Protestants left it out because it was never part of the Hebrew Bible.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14"]},{"id":"judith","t":"Judith","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A Jewish story from around 100 BC about a widow who saves her town from an Assyrian general. Catholic and Orthodox Bibles include it; it is not in the Hebrew Bible, so Protestant Bibles do not.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16"]},{"id":"esthergreek","t":"Esther (Greek, with additions)","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"The Greek version of Esther adds about 107 verses (prayers, letters and a dream) to the Hebrew book, written around 100 BC. Catholic and Orthodox Bibles keep the additions; Protestant Bibles follow the shorter Hebrew Esther.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10"]},{"id":"wisdom","t":"Wisdom of Solomon","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A book of Jewish wisdom written in Greek, probably in Alexandria in the first century BC (not by Solomon himself). It is in Catholic and Orthodox Bibles but not in the Hebrew Bible or Protestant Bibles.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19"]},{"id":"sirach","t":"Sirach (Ecclesiasticus)","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"Wise sayings written by Jesus ben Sira in Jerusalem around 180 BC. Catholic and Orthodox Bibles include it; it was not accepted into the Hebrew Bible, so Protestant Bibles leave it out.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44","45","46","47","48","49","50","51"]},{"id":"baruch","t":"Baruch","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A book credited to Jeremiah's scribe Baruch, likely put together in the second or first century BC. It is in Catholic and Orthodox Bibles; it is not in the Hebrew Bible or Protestant Bibles. (Chapter 6, the Letter of Jeremiah, is listed separately here.)","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1","2","3","4","5"]},{"id":"letterjeremiah","t":"Letter of Jeremiah","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A short warning against idols, written around 300-100 BC and credited to Jeremiah. Catholic Bibles print it as Baruch chapter 6; Orthodox Bibles as a separate book. It is not in the Hebrew Bible.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1"]},{"id":"azariah","t":"Prayer of Azariah and Song of the Three Young Men","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A prayer and a hymn sung in the fiery furnace, added to Daniel 3 in the Greek Bible (around 100 BC). Catholic and Orthodox Bibles include it as Daniel 3:24-90; it is not in the Hebrew Daniel.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1"]},{"id":"susanna","t":"Susanna","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"The story of a woman falsely accused and saved by young Daniel, added to the Greek Daniel (around 100 BC). Catholic Bibles have it as Daniel 13; it is not in the Hebrew Bible.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1"]},{"id":"bel","t":"Bel and the Dragon","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"Two short stories in which Daniel exposes a fake idol and a 'dragon' that was worshiped. Added to the Greek Daniel; Catholic Bibles have it as Daniel 14. Not in the Hebrew Bible.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1"]},{"id":"1maccabees","t":"1 Maccabees","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"History of the Jewish revolt against the Greek king Antiochus IV (167-134 BC), written around 100 BC. Catholic and Orthodox Bibles include it. Protestants value it as history but it is not in the Hebrew Bible.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16"]},{"id":"2maccabees","t":"2 Maccabees","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A second account of the Maccabean revolt, focusing on the temple and the martyrs, written around 100 BC. In Catholic and Orthodox Bibles; not in the Hebrew Bible or Protestant Bibles.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15"]},{"id":"1esdras","t":"1 Esdras","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A Greek retelling of parts of 2 Chronicles, Ezra and Nehemiah, with an extra story about three guards. Used by the Orthodox church; Catholics put it in an appendix; not in Protestant Bibles.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9"]},{"id":"2esdras","t":"2 Esdras","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A Jewish apocalypse (visions of Ezra) written after the temple was destroyed in AD 70, with Christian additions. In the Slavonic Orthodox Bible and the Catholic appendix; not in Protestant Bibles.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16"]},{"id":"manasseh","t":"Prayer of Manasseh","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A short prayer of repentance credited to King Manasseh (see 2 Chronicles 33:12-13), written in the last centuries BC. Used by the Orthodox church; in the Catholic appendix; not in Protestant Bibles.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1"]},{"id":"psalm151","t":"Psalm 151","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A short psalm about David and Goliath found in the Greek Bible (and in Hebrew in the Dead Sea Scrolls). Orthodox Bibles include it; Catholic and Protestant Bibles do not.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1"]},{"id":"3maccabees","t":"3 Maccabees","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A story about Jews in Egypt being persecuted by King Ptolemy IV (around 200 BC), written in the first century BC. Used by the Orthodox church; not in Catholic or Protestant Bibles.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1","2","3","4","5","6","7"]},{"id":"4maccabees","t":"4 Maccabees","g":"Deuterocanon / Apocrypha","f":"lost-books-apocrypha.json","i":"A philosophical speech about reason mastering emotion, using the Maccabean martyrs as examples, written in the first century AD. In an appendix of some Orthodox Bibles; not in Catholic or Protestant Bibles.","cr":"World English Bible (public domain), from ebible.org","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18"]},{"id":"enoch","t":"1 Enoch","g":"Other Jewish writings","f":"lost-books-jewish.json","i":"Jewish writings from about 300 BC to the first century BC about Enoch, the Watchers (fallen angels), visions of heaven and the final judgment. Jude 14-15 quotes it. Only the Ethiopian Orthodox Church counts it as Scripture; other churches rejected it.","cr":"Translated by R. H. Charles (SPCK, 1917), public domain; text from Wikisource. Charles's editorial brackets and marks are removed.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44","45","46","47","48","49","50","51","52","53","54","55","56","57","58","59","60","61","62","63","64","65","66","67","68","69","70","71","72","73","74","75","76","77","78","79","80","81","82","83","84","85","86","87","88","89","90","91","92","93","94","95","96","97","98","99","100","101","102","103","104","105","106","107","108"]},{"id":"jubilees","t":"Jubilees","g":"Other Jewish writings","f":"lost-books-jewish.json","i":"A retelling of Genesis and early Exodus, given to Moses by an angel and arranged in 49-year 'jubilees', written around 160-150 BC. The Ethiopian Orthodox Church counts it as Scripture; other churches do not.","cr":"Translated by R. H. Charles, in The Apocrypha and Pseudepigrapha of the Old Testament (Oxford, 1913), public domain; text from pseudepigrapha.com.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44","45","46","47","48","49","50"]},{"id":"testaments12","t":"Testaments of the Twelve Patriarchs","g":"Other Jewish writings","f":"lost-books-jewish.json","i":"Last words of each of Jacob's twelve sons to their children, mostly about virtues and vices. Jewish in origin (around the second century BC) with later Christian additions. No church counts it as Scripture.","cr":"From the Ante-Nicene Fathers, vol. 8 (1886), edited by A. Roberts and J. Donaldson, public domain; text via newadvent.org.","cl":"Testament","n":["Reuben","Simeon","Levi","Judah","Issachar","Zebulun","Dan","Naphtali","Gad","Asher","Joseph","Benjamin"]},{"id":"2enoch","t":"2 Enoch (Secrets of Enoch)","g":"Other Jewish writings","f":"lost-books-jewish.json","i":"Enoch's journey through the seven heavens and his teaching to his sons before he is taken up, surviving only in Old Church Slavonic. Its date is debated (perhaps 1st century AD); no church counts it as Scripture.","cr":"Translated by W. R. Morfill, The Book of the Secrets of Enoch (1896, edited by R. H. Charles), as reprinted in The Forgotten Books of Eden (1926), public domain; text via Wikisource.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44","45","46","47","48","49","50","51","52","53","54","55","56","57","58","59","60","61","62","63","64","65","66","67","68"]},{"id":"didache","t":"Didache (Teaching of the Twelve Apostles)","g":"Early church writings","f":"lost-books-church.json","i":"A short early Christian handbook on living as a believer, baptism, the Lord's Supper and church leaders, from about AD 50-120. Some early churches read it, but it was not accepted into the New Testament.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16"]},{"id":"1clement","t":"1 Clement","g":"Early church writings","f":"lost-books-church.json","i":"A letter from the church in Rome to the church in Corinth, written around AD 96 and traditionally credited to Clement of Rome. It was read in some churches and copied in Codex Alexandrinus, but not accepted as Scripture.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Chapter","n":["Greeting","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44","45","46","47","48","49","50","51","52","53","54","55","56","57","58","59","60","61","62","63","64","65"]},{"id":"2clement","t":"2 Clement","g":"Early church writings","f":"lost-books-church.json","i":"An early Christian sermon from around AD 100-150, not actually by Clement. Copied with 1 Clement in Codex Alexandrinus, but not accepted into the New Testament.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20"]},{"id":"barnabas","t":"Epistle of Barnabas","g":"Early church writings","f":"lost-books-church.json","i":"A letter from around AD 70-135 that reads the Old Testament as pointing to Christ. It is in Codex Sinaiticus, but the church did not accept it as Scripture, and it was not written by Paul's companion Barnabas.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21"]},{"id":"hermas","t":"Shepherd of Hermas","g":"Early church writings","f":"lost-books-church.json","i":"Visions, commandments and parables given to a Christian named Hermas in Rome, written around AD 100-150. It was very popular and is in Codex Sinaiticus, but the early church decided it was not Scripture.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Section","n":["Vision 1.1","Vision 1.2","Vision 1.3","Vision 1.4","Vision 2.1","Vision 2.2","Vision 2.3","Vision 2.4","Vision 3.1","Vision 3.2","Vision 3.3","Vision 3.4","Vision 3.5","Vision 3.7","Vision 3.8","Vision 3.9","Vision 3.10","Vision 3.11","Vision 3.12","Vision 3.13","Vision 4.1","Vision 4.2","Vision 4.3","Vision 5.5","Mandate 1.1","Mandate 2.1","Mandate 3.1","Mandate 4.1","Mandate 4.2","Mandate 4.3","Mandate 4.4","Mandate 5.1","Mandate 5.2","Mandate 6.1","Mandate 6.2","Mandate 7.1","Mandate 8.1","Mandate 9.1","Mandate 10.1","Mandate 10.2","Mandate 10.3","Mandate 11.1","Mandate 12.1","Mandate 12.2","Mandate 12.3","Mandate 12.4","Mandate 12.5","Mandate 12.6","Parable 1.1","Parable 2.1","Parable 3.1","Parable 4.1","Parable 5.1","Parable 5.2","Parable 5.3","Parable 5.4","Parable 5.5","Parable 5.6","Parable 5.7","Parable 6.1","Parable 6.2","Parable 6.3","Parable 6.5","Parable 7.1","Parable 8.1","Parable 8.2","Parable 8.3","Parable 8.4","Parable 8.5","Parable 8.6","Parable 8.7","Parable 8.8","Parable 8.9","Parable 8.10","Parable 8.11","Parable 9.1","Parable 9.2","Parable 9.3","Parable 9.4","Parable 9.5","Parable 9.6","Parable 9.7","Parable 9.8","Parable 9.9","Parable 9.10","Parable 9.11","Parable 9.12","Parable 9.13","Parable 9.15","Parable 9.17","Parable 9.18","Parable 9.19","Parable 9.20","Parable 9.22","Parable 9.23","Parable 9.24","Parable 9.25","Parable 9.26","Parable 9.27","Parable 9.32","Parable 9.33","Parable 10.1","Parable 10.2","Parable 10.3","Parable 10.4"]},{"id":"ignatius-ephesians","t":"Ignatius to the Ephesians","g":"Early church writings","f":"lost-books-church.json","i":"One of seven letters Ignatius, bishop of Antioch, wrote around AD 110 on his way to be martyred in Rome. Valued by the early church as a witness, but never counted as Scripture.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Chapter","n":["Greeting","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21"]},{"id":"ignatius-magnesians","t":"Ignatius to the Magnesians","g":"Early church writings","f":"lost-books-church.json","i":"One of seven letters Ignatius, bishop of Antioch, wrote around AD 110 on his way to be martyred in Rome. Valued by the early church as a witness, but never counted as Scripture.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Chapter","n":["Greeting","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15"]},{"id":"ignatius-trallians","t":"Ignatius to the Trallians","g":"Early church writings","f":"lost-books-church.json","i":"One of seven letters Ignatius, bishop of Antioch, wrote around AD 110 on his way to be martyred in Rome. Valued by the early church as a witness, but never counted as Scripture.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Chapter","n":["Greeting","1","2","3","4","5","6","7","8","9","10","11","12","13"]},{"id":"ignatius-romans","t":"Ignatius to the Romans","g":"Early church writings","f":"lost-books-church.json","i":"One of seven letters Ignatius, bishop of Antioch, wrote around AD 110 on his way to be martyred in Rome. Valued by the early church as a witness, but never counted as Scripture.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Chapter","n":["Greeting","1","2","3","4","5","6","7","8","9","10"]},{"id":"ignatius-philadelphians","t":"Ignatius to the Philadelphians","g":"Early church writings","f":"lost-books-church.json","i":"One of seven letters Ignatius, bishop of Antioch, wrote around AD 110 on his way to be martyred in Rome. Valued by the early church as a witness, but never counted as Scripture.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Chapter","n":["Greeting","1","2","3","4","5","6","7","8","9","10","11"]},{"id":"ignatius-smyrnaeans","t":"Ignatius to the Smyrnaeans","g":"Early church writings","f":"lost-books-church.json","i":"One of seven letters Ignatius, bishop of Antioch, wrote around AD 110 on his way to be martyred in Rome. Valued by the early church as a witness, but never counted as Scripture.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Chapter","n":["Greeting","1","2","3","4","5","6","7","8","9","10","11","12","13"]},{"id":"ignatius-polycarp","t":"Ignatius to Polycarp","g":"Early church writings","f":"lost-books-church.json","i":"One of seven letters Ignatius, bishop of Antioch, wrote around AD 110 on his way to be martyred in Rome. Valued by the early church as a witness, but never counted as Scripture.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Chapter","n":["Greeting","1","2","3","4","5","6","7","8"]},{"id":"polycarp","t":"Polycarp to the Philippians","g":"Early church writings","f":"lost-books-church.json","i":"A letter from Polycarp, bishop of Smyrna and a disciple of the apostle John, written around AD 110-140. Respected, but never counted as Scripture.","cr":"Translated by J. B. Lightfoot, The Apostolic Fathers (1891), public domain; text from earlychristianwritings.com.","cl":"Chapter","n":["Greeting","1","2","3","4","5","6","7","8","9","10","11","12","13","14"]},{"id":"gospelpeter","t":"Gospel of Peter (fragment)","g":"Lost gospels and acts","f":"lost-books-gospels.json","i":"A fragment about Jesus' trial, death and resurrection, written around AD 150 and found in Egypt in 1886. Bishop Serapion rejected it around AD 200 because some readers used it to teach that Christ only seemed to suffer.","cr":"Translated by J. A. Robinson, From the Ante-Nicene Fathers, vol. 9 (1896), edited by A. Menzies, public domain; text via newadvent.org.","cl":"Section","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14"]},{"id":"gospeljames","t":"Infancy Gospel of James (Protevangelium)","g":"Lost gospels and acts","f":"lost-books-gospels.json","i":"Stories about Mary's birth and childhood and Jesus' birth, written around AD 150. Popular in Orthodox and Catholic tradition about Mary, but it was never accepted as Scripture and was condemned in the West around AD 500.","cr":"Translated by A. Walker, From the Ante-Nicene Fathers, vol. 8 (1886), edited by A. Roberts and J. Donaldson, public domain; text via newadvent.org.","cl":"Chapter","n":["Title","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24"]},{"id":"infancythomas","t":"Infancy Gospel of Thomas","g":"Lost gospels and acts","f":"lost-books-gospels.json","i":"Legends about Jesus as a boy (ages 5-12), written around AD 150-200. Not the same as the Nag Hammadi 'Gospel of Thomas'. The early church rejected it as fiction.","cr":"First Greek Form, translated by A. Walker, From the Ante-Nicene Fathers, vol. 8 (1886), edited by A. Roberts and J. Donaldson, public domain; text via newadvent.org.","cl":"Chapter","n":["Title","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19"]},{"id":"paulthecla","t":"Acts of Paul and Thecla","g":"Lost gospels and acts","f":"lost-books-gospels.json","i":"The story of Thecla, a young woman who follows Paul, from the Acts of Paul written around AD 160-190. Tertullian said a church elder in Asia made it up and lost his office for it. Not Scripture.","cr":"Translated by A. Walker, From the Ante-Nicene Fathers, vol. 8 (1886), edited by A. Roberts and J. Donaldson, public domain; text via newadvent.org.","cl":"Chapter","n":["1"]},{"id":"nicodemus","t":"Gospel of Nicodemus (Acts of Pilate)","g":"Lost gospels and acts","f":"lost-books-gospels.json","i":"An account of Jesus' trial before Pilate (Part I) and his descent into hell (Part II), written around AD 300-400 from older material. Popular in the Middle Ages; never accepted as Scripture.","cr":"Part I First Greek Form and Part II Greek Form, translated by A. Walker, From the Ante-Nicene Fathers, vol. 8 (1886), edited by A. Roberts and J. Donaldson, public domain; text via newadvent.org.","cl":"Chapter","n":["Prologue","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","Part II","17","18","19","20","21","22","23","24","25","26","27"]},{"id":"actspeter","t":"Acts of Peter","g":"Lost gospels and acts","f":"lost-books-gospels.json","i":"Stories of Peter's healings, his contest with Simon the sorcerer in Rome, and his death on a cross upside down, written around AD 180-200. Read by many early Christians, but never accepted as Scripture.","cr":"Translated by M. R. James, The Apocryphal New Testament (Oxford, 1924), public domain; text from earlychristianwritings.com, with James's notes and variant readings removed. The first part is a separate Coptic fragment; chapters 1-41 are the Latin Vercelli Acts.","cl":"Chapter","n":["Coptic","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41"]},{"id":"actsjohn","t":"Acts of John","g":"Lost gospels and acts","f":"lost-books-gospels.json","i":"Stories of the apostle John's miracles in Ephesus, written around AD 150-200. Some parts teach that Jesus only seemed to have a real body, so the early church rejected it as heretical.","cr":"Translated by M. R. James, The Apocryphal New Testament (Oxford, 1924), public domain; text from earlychristianwritings.com, with James's notes and variant readings removed. The surviving Greek sections, numbered as in Bonnet's edition (some sections are lost).","cl":"Section","n":["18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44","45","46","47","48","49","50","51","52","53","54","55","58","59","60","61","62","63","64","65","66","67","68","69","70","71","72","73","74","75","76","77","78","79","80","81","82","83","84","85","86","87","88","89","90","91","92","93","94","95","96","97","98","99","100","101","102","103","104","105","106","107","108","109","110","111","112","113","114","115"]},{"id":"laodiceans","t":"Letter to the Laodiceans","g":"Lost gospels and acts","f":"lost-books-gospels.json","i":"A short letter claiming to be Paul's letter 'from Laodicea' (Colossians 4:16), made mostly of phrases from his real letters and known only in Latin. It was copied into many medieval Latin Bibles, but the church never accepted it as Scripture.","cr":"Translated by M. R. James, The Apocryphal New Testament (Oxford, 1924), public domain; text via Wikisource, with James's notes removed.","cl":"Chapter","n":["1"]},{"id":"3corinthians","t":"3 Corinthians","g":"Lost gospels and acts","f":"lost-books-gospels.json","i":"A letter from the Corinthians to Paul and his reply, part of the Acts of Paul (around AD 160-190), defending the resurrection of the body. The Armenian church once read it as Scripture; other churches never did.","cr":"Translated by M. R. James, The Apocryphal New Testament (Oxford, 1924), public domain; text via Wikisource, with James's notes and manuscript variants removed. Part 1: the Corinthians' letter; Part 2: how Paul received it; Part 3: Paul's reply.","cl":"Part","n":["1","2","3"]},{"id":"apocpeter","t":"Apocalypse of Peter","g":"Apocalypses","f":"lost-books-apocalypses.json","i":"A vision of heaven and hell credited to Peter, written around AD 100-150. The Muratorian list (about AD 200) mentions it but says some would not read it in church; it was later left out. This is the Greek fragment found in Egypt.","cr":"Translated by A. Rutherfurd, From the Ante-Nicene Fathers, vol. 9 (1896), edited by A. Menzies, public domain; text via newadvent.org.","cl":"Chapter","n":["1"]},{"id":"apocpaul","t":"Apocalypse of Paul (Vision of Paul)","g":"Apocalypses","f":"lost-books-apocalypses.json","i":"A tour of heaven and hell claimed to be what Paul saw in 2 Corinthians 12, written around AD 250-400. Augustine called it foolish; the church rejected it, though it was popular in the Middle Ages.","cr":"Translated by A. Rutherfurd, From the Ante-Nicene Fathers, vol. 9 (1896), edited by A. Menzies, public domain; text via newadvent.org.","cl":"Section","n":["Intro","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44","45","46","47","48","49","50","51"]},{"id":"apocabraham","t":"Apocalypse of Abraham","g":"Apocalypses","f":"lost-books-apocalypses.json","i":"Abraham turns away from his father's idols, then an angel takes him up to heaven to see visions of the world and the future. Written by a Jewish author around AD 70-150, it survives only in Old Church Slavonic and was never part of any Bible.","cr":"Translated by G. H. Box with J. I. Landsman, The Apocalypse of Abraham (London: SPCK, 1918-1919), public domain; text from a scan of the 1919 printing, with Box's footnotes removed and his brackets for later additions dropped.","cl":"Chapter","n":["Title","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32"]}];
  BOOKS.push(...[{"id":"mpolycarp","t":"Martyrdom of Polycarp","g":"Early church writings","f":"lost-books-church2.json","i":"A letter from the church of Smyrna describing the arrest and burning of Bishop Polycarp, a disciple of the apostle John, around AD 155. It is the oldest Christian account of a martyrdom outside the New Testament.","cr":"Translated by Alexander Roberts and James Donaldson. Ante-Nicene Fathers, Vol. 1 (1885), public domain; text via New Advent.","cl":"Part","n":["Greeting","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22"]},{"id":"diognetus","t":"Epistle to Diognetus","g":"Early church writings","f":"lost-books-church2.json","i":"An anonymous letter (2nd or 3rd century) to an inquiring pagan named Diognetus, explaining why Christians live as 'strangers' in the world. Usually printed with the Apostolic Fathers.","cr":"Translated by Alexander Roberts and James Donaldson. Ante-Nicene Fathers, Vol. 1 (1885), public domain; text via New Advent.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12"]},{"id":"papias","t":"Fragments of Papias","g":"Early church writings","f":"lost-books-church2.json","i":"Quotations from Papias, bishop of Hierapolis (early 2nd century), preserved by Irenaeus, Eusebius and others. His five books of 'Expositions of the Sayings of the Lord' are lost; these fragments include early traditions about the Gospels of Mark and Matthew.","cr":"Translated by Alexander Roberts and James Donaldson. Ante-Nicene Fathers, Vol. 1 (1885), public domain; text via New Advent.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10"]},{"id":"quadratus","t":"Fragment of Quadratus","g":"Early church writings","f":"lost-books-church2.json","i":"The only surviving sentence from the Apology that Quadratus addressed to Emperor Hadrian (about AD 125), quoted by Eusebius. It may be the earliest Christian defense of the faith written to a Roman emperor.","cr":"Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via Early Christian Writings.","cl":"Part","n":["1"]},{"id":"didascalia","t":"Didascalia Apostolorum","g":"Early church writings","f":"lost-books-church2.json","i":"A church order from 3rd-century Syria, written as if by the apostles, with rules for bishops, widows, penance, worship and fasting. It survives complete in Syriac and was later reworked into the Apostolic Constitutions.","cr":"R. Hugh Connolly, Didascalia Apostolorum (Oxford: Clarendon Press, 1929), public domain in the US; text via Early Christian Writings.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26"]},{"id":"apostolicconst","t":"Apostolic Constitutions","g":"Early church writings","f":"lost-books-church2.json","i":"Eight books of church law and worship compiled in Syria around AD 380, presented as the teaching of the apostles through Clement of Rome. Books I-VI rework the Didascalia, Book VII the Didache, and Book VIII contains early liturgies.","cr":"Translated by James Donaldson. Ante-Nicene Fathers, Vol. 7 (1886), public domain; text via New Advent.","cl":"Part","n":["I","II","III","IV","V","VI","VII","VIII"]},{"id":"apostoliccanons","t":"Apostolic Canons","g":"Early church writings","f":"lost-books-church2.json","i":"The 85 short church rules that close Book VIII of the Apostolic Constitutions (chapter 47), about clergy, sacraments and discipline. The Eastern churches still treat them as authoritative church law.","cr":"Translated by James Donaldson. Ante-Nicene Fathers, Vol. 7 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"2baruch","t":"2 Baruch (Syriac Apocalypse of Baruch)","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha1.json","i":"A Jewish apocalypse written after the Romans destroyed the Temple in AD 70, set in the time of Baruch, Jeremiah's scribe. Baruch mourns Jerusalem and receives visions of the end; it closes with his letter to the exiled tribes. This copy runs through chapter 85.","cr":"Translated from the Syriac by R. H. Charles, in The Apocrypha and Pseudepigrapha of the Old Testament, Vol. 2 (Oxford, 1913), public domain; text via pseudepigrapha.com (Wesley Center edition).","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44","45","46","47","48","49","50","51","52","53","54","55","56","57","58","59","60","61","62","63","64","65","66","67","68","69","70","71","72","73","74","75","76","77","78","79","80","81","82","83","84","85"]},{"id":"psalmssolomon","t":"Psalms of Solomon","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha1.json","i":"Eighteen Jewish psalms from the first century BC, written after the Roman general Pompey took Jerusalem (63 BC). Psalms 17-18 look for a coming Messiah, the son of David.","cr":"From The Forgotten Books of Eden (ed. Rutherford H. Platt, 1927), public domain in the US; text via Wikisource.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18"]},{"id":"odessolomon","t":"Odes of Solomon","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha1.json","i":"Early Christian hymns (probably 1st or 2nd century), credited to Solomon and rediscovered in a Syriac manuscript in 1909. Ode 2 is lost. The short note under each Ode is from the 1926-27 edition.","cr":"Translation of J. Rendel Harris as printed in The Lost Books of the Bible and the Forgotten Books of Eden (R. H. Platt, 1926-27), public domain in the US; text via Early Christian Writings.","cl":"Chapter","n":["1","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42"]},{"id":"lifeadameve","t":"Life of Adam and Eve (Latin Vita)","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha1.json","i":"A Jewish retelling of Adam and Eve's life after Eden (around the 1st century AD): their penance, Satan's account of his fall, and Adam's death and burial.","cr":"Translated by L. S. A. Wells, in R. H. Charles (ed.), The Apocrypha and Pseudepigrapha of the Old Testament, Vol. 2 (Oxford, 1913), public domain; text via CCEL.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","33","34","35","36","38","39","40","41","42","43","44","45","46","47","48","49","50","51"]},{"id":"apocmoses","t":"Apocalypse of Moses (Greek Life of Adam and Eve)","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha1.json","i":"The Greek version of the Adam and Eve story, misnamed 'Apocalypse of Moses'. Eve tells her children how the serpent deceived her, and Adam's death and funeral are described.","cr":"Translated by L. S. A. Wells, in R. H. Charles (ed.), The Apocrypha and Pseudepigrapha of the Old Testament, Vol. 2 (Oxford, 1913), public domain; text via CCEL.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","28","29","30","31","32","33","34","35","36","37","39","37","38","40","41","42","43"]},{"id":"testabraham","t":"Testament of Abraham","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha1.json","i":"A Jewish story (perhaps 1st-2nd century AD) in which Abraham refuses to die, is taken on a tour of the world and the judgment of souls, and is finally led away by Death. Two versions are given.","cr":"Translated by W.A. Craigie. Ante-Nicene Fathers, Vol. 9 (1896), public domain; text via New Advent.","cl":"Chapter","n":["1","2"]},{"id":"testsolomon","t":"Testament of Solomon","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha1.json","i":"A legend (written in Greek, perhaps 1st-5th century AD) of how Solomon used a magic ring from the archangel Michael to command demons to build the Temple. Important for the history of ancient magic.","cr":"Translated by F. C. Conybeare, Jewish Quarterly Review (October 1898), public domain; text via Wikisource.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9"]},{"id":"ascensionisaiah","t":"Martyrdom and Ascension of Isaiah","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha1.json","i":"Chapters 1-5 tell how King Manasseh had Isaiah sawn in two (compare Hebrews 11:37); chapters 6-11 are a Christian vision of Isaiah's journey through the seven heavens. Put together in the 1st-2nd centuries AD.","cr":"Translated by R. H. Charles, The Ascension of Isaiah (1900; SPCK edition 1917), public domain; text via Early Christian Writings.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11"]},{"id":"aristeas","t":"Letter of Aristeas","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha2.json","i":"A Jewish writing from Alexandria (2nd century BC) telling how 72 Jewish elders translated the Law of Moses into Greek for King Ptolemy II, the legend behind the name 'Septuagint'.","cr":"Translated by H. T. Andrews, in R. H. Charles (ed.), The Apocrypha and Pseudepigrapha of the Old Testament, Vol. 2 (Oxford, 1913), public domain; text via CCEL.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11"]},{"id":"ahikar","t":"Story of Ahikar","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha2.json","i":"An ancient Near Eastern tale of a wise royal adviser betrayed by his adopted nephew Nadan, with his proverbs. Versions go back to the 5th century BC, and Ahikar is mentioned in the Book of Tobit.","cr":"From The Forgotten Books of Eden (ed. Rutherford H. Platt, 1927), public domain in the US; text via Wikisource.","cl":"Chapter","n":["1","2","3","4","5","6","7"]},{"id":"sibylline","t":"Sibylline Oracles","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha2.json","i":"Jewish and Christian prophecies in Greek verse, written between the 2nd century BC and the 7th century AD in the name of the pagan prophetesses called Sibyls. Books 1-8 and 11-14 (books 9-10 do not exist).","cr":"Translated by Milton S. Terry, The Sibylline Oracles (2nd edition, 1899), public domain; text via Wikisource.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","11","12","13","14"]},{"id":"sedrach","t":"Apocalypse of Sedrach","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha2.json","i":"A late Christian apocalypse (Greek, perhaps 5th century or later) in which Sedrach argues with God about human sin and pleads for mercy before giving up his soul.","cr":"Translated by Andrew Rutherfurd. Ante-Nicene Fathers, Vol. 9 (1896), public domain; text via New Advent.","cl":"Part","n":["Intro","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16"]},{"id":"revesdras","t":"Greek Apocalypse of Ezra (Revelation of Esdras)","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha2.json","i":"A Christian work in Greek (date uncertain, 2nd-9th century) in which Ezra visits heaven and hell and pleads with God for sinners. Related to 2 Esdras.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"zosimus","t":"History of the Rechabites (Narrative of Zosimus)","g":"Old Testament Pseudepigrapha","f":"lost-books-pseudepigrapha2.json","i":"The story of the hermit Zosimus, who is carried to the island of the 'Blessed Ones', the descendants of the Rechabites of Jeremiah 35. Jewish in origin, edited by Christians.","cr":"Translated by W.A. Craigie. Ante-Nicene Fathers, Vol. 9 (1896), public domain; text via New Advent.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22"]},{"id":"pseudomatthew","t":"Gospel of Pseudo-Matthew","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"A Latin infancy gospel (7th century) that retells the Infancy Gospel of James and adds stories of the flight into Egypt, including the palm tree that bends to feed Mary. It shaped many medieval Christmas legends.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["Intro","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42"]},{"id":"arabicinfancy","t":"Arabic Infancy Gospel","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"An infancy gospel known from Arabic and Syriac (perhaps 5th-6th century) full of miracle stories from Jesus's childhood and the stay in Egypt.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["Intro","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44","45","46","47","48","49","50","51","52","53","54","55"]},{"id":"josephcarpenter","t":"History of Joseph the Carpenter","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"Jesus tells his disciples on the Mount of Olives about the life and death of Joseph. Preserved in Coptic and Arabic (about 6th-7th century).","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["Intro","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32"]},{"id":"nativitymary","t":"Gospel of the Nativity of Mary","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"A medieval Latin reworking of the story of Mary's parents Joachim and Anna and of Mary's childhood in the Temple, once wrongly credited to Jerome.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10"]},{"id":"gospelhebrews","t":"Gospel of the Hebrews (fragments)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"A Jewish-Christian gospel used in the 2nd century, now lost; only quotations survive in Clement of Alexandria, Origen, Jerome and others. M. R. James gathers them here with his notes, including the passages others assign to the 'Gospel of the Nazarenes'.","cr":"M. R. James, The Apocryphal New Testament (Oxford: Clarendon Press, 1924), public domain in the US; text via Wikisource.","cl":"Part","n":["1"]},{"id":"gospelebionites","t":"Gospel of the Ebionites (fragments)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"Quotations from the gospel used by the Jewish-Christian Ebionites, all preserved by Epiphanius in his book against heresies (4th century), with M. R. James's notes.","cr":"M. R. James, The Apocryphal New Testament (Oxford: Clarendon Press, 1924), public domain in the US; text via Wikisource.","cl":"Part","n":["1"]},{"id":"gospelegyptians","t":"Gospel of the Egyptians (fragments)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"A lost 2nd-century gospel known only from quotations in Clement of Alexandria and others, including a dialogue between Jesus and Salome. (Not the Nag Hammadi book of the same name.)","cr":"M. R. James, The Apocryphal New Testament (Oxford: Clarendon Press, 1924), public domain in the US; text via Wikisource.","cl":"Part","n":["1"]},{"id":"oxysayings","t":"Oxyrhynchus Sayings of Jesus","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"Greek papyrus fragments of sayings of Jesus found at Oxyrhynchus, Egypt, in 1897 and 1903, with M. R. James's notes. They were later recognized as parts of a Greek version of the Gospel of Thomas.","cr":"M. R. James, The Apocryphal New Testament (Oxford: Clarendon Press, 1924), public domain in the US; text via Wikisource.","cl":"Part","n":["1"]},{"id":"fayum","t":"Fayum Fragment","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"A tiny 3rd-century papyrus scrap with a version of Jesus predicting Peter's denial, close to Mark 14:27-30, with M. R. James's notes.","cr":"M. R. James, The Apocryphal New Testament (Oxford: Clarendon Press, 1924), public domain in the US; text via Wikisource.","cl":"Part","n":["1"]},{"id":"egerton","t":"Egerton Gospel (Papyrus Egerton 2)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"Fragments of an unknown gospel on a papyrus from about AD 150-200, with stories close to John and the other Gospels, including the healing of a leper and the question about paying taxes.","cr":"Translated by Mark M. Mattison, who committed this translation to the public domain (\"may be freely copied and used, changed or unchanged, for any purpose\"); text via gospels.net.","cl":"Chapter","n":["1","2","3","4"]},{"id":"poxy5575","t":"Sayings of Jesus (P.Oxy. 5575)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"A 2nd-century papyrus of sayings of Jesus published in 2023, close to sayings in Matthew, Luke and the Gospel of Thomas.","cr":"Translated by Mark M. Mattison, who committed this translation to the public domain (\"may be freely copied and used, changed or unchanged, for any purpose\"); text via gospels.net.","cl":"Chapter","n":["1","2"]},{"id":"secretmark","t":"Secret Gospel of Mark (Letter to Theodore)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"A letter credited to Clement of Alexandria that quotes a 'more spiritual' longer version of Mark. Morton Smith reported finding it in 1958; whether it is genuine is still hotly disputed.","cr":"Translated by Samuel Zinner, translation committed to the public domain; text via gospels.net.","cl":"Chapter","n":["1","2","3","4","5"]},{"id":"preachingpeter","t":"Preaching of Peter (fragments)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"Quotations from a lost 2nd-century 'Preaching of Peter' (Kerygma Petrou), mostly preserved by Clement of Alexandria, with M. R. James's notes.","cr":"M. R. James, The Apocryphal New Testament (Oxford: Clarendon Press, 1924), public domain in the US; text via Early Christian Writings.","cl":"Part","n":["1"]},{"id":"epistleapostles","t":"Epistle of the Apostles (Epistula Apostolorum)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"A 2nd-century letter in the name of the eleven apostles, warning against Simon Magus and Cerinthus and recording conversations with the risen Jesus. It survives in Ethiopic and Coptic.","cr":"M. R. James, The Apocryphal New Testament (Oxford: Clarendon Press, 1924), public domain in the US; text via Wikisource.","cl":"Part","n":["Intro","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","32","33","34","35","36","37","38","39","40","42","45","46","47","48","49","50","51"]},{"id":"abgar","t":"Letters of Jesus and King Abgar","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"Letters said to have passed between Abgar, king of Edessa, and Jesus, first reported by Eusebius in the 4th century, with M. R. James's notes.","cr":"M. R. James, The Apocryphal New Testament (Oxford: Clarendon Press, 1924), public domain in the US; text via Wikisource.","cl":"Part","n":["1"]},{"id":"paulseneca","t":"Correspondence of Paul and Seneca","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"Fourteen short letters supposedly between Paul and the Roman philosopher Seneca, written in Latin in the 4th century. Jerome and Augustine knew them.","cr":"M. R. James, The Apocryphal New Testament (Oxford: Clarendon Press, 1924), public domain in the US; text via Wikisource.","cl":"Part","n":["Intro","1","2","3","4","5","6","7","8","9","10","11","12","13","14"]},{"id":"lentulus","t":"Letter of Lentulus","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha1.json","i":"A medieval Latin letter (probably 13th-15th century) claiming to describe Jesus's appearance, credited to a fictional Roman official, with M. R. James's notes.","cr":"M. R. James, The Apocryphal New Testament (Oxford: Clarendon Press, 1924), public domain in the US; text via Wikisource.","cl":"Part","n":["1"]},{"id":"actsthomas","t":"Acts of Thomas (with the Hymn of the Pearl)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"The only apocryphal Acts that survives complete (3rd century, Syria): Thomas is sold as a slave and goes to India, where he preaches and is martyred. The Ninth Act contains the famous Hymn of the Pearl.","cr":"M. R. James, The Apocryphal New Testament (Oxford: Clarendon Press, 1924), public domain in the US; text via Early Christian Writings.","cl":"Part","n":["Intro","1","2","3","4","5","6","7","8","9","10","11","12","13","Martyrdom"]},{"id":"consummationthomas","t":"Consummation of Thomas","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"A separate account of the martyrdom of the apostle Thomas in India.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"actsandrew","t":"Acts of Andrew","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"The account of Andrew's trial and crucifixion at Patras in Greece, from the Acts of Andrew tradition (3rd century and later).","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Chapter","n":["1","2","3"]},{"id":"andrewmatthias","t":"Acts of Andrew and Matthias","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"Andrew sails, with Jesus disguised as the ship's captain, to rescue Matthias from a city of cannibals.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Chapter","n":["1","2","3"]},{"id":"peterandrew","t":"Acts of Peter and Andrew","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"A short sequel to the Acts of Andrew and Matthias, including Peter's camel passing through the eye of a needle.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"actsphilip","t":"Acts of Philip","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"Part of the late 4th-century Acts of Philip: Philip's preaching in Hierapolis and his martyrdom.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Chapter","n":["1","2","3"]},{"id":"actsbarnabas","t":"Acts of Barnabas","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"An account (5th century) told in the name of John Mark of Barnabas's journeys and martyrdom in Cyprus.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"actspeterpaul","t":"Acts of Peter and Paul","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"Peter and Paul in Rome: their contest with Simon Magus before Nero and their martyrdom.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Chapter","n":["1","2","3","4"]},{"id":"actsthaddaeus","t":"Acts of Thaddaeus","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"A Greek account of the apostle Thaddaeus healing King Abgar of Edessa and preaching there.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"martyrdombartholomew","t":"Acts (Martyrdom) of Bartholomew","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"Bartholomew's preaching in India and his martyrdom.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"martyrdommatthew","t":"Martyrdom of Matthew","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"The apostle Matthew's mission among the cannibals and his martyrdom.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Chapter","n":["1","2"]},{"id":"xanthippe","t":"Acts of Xanthippe, Polyxena and Rebecca","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"A Greek romance (perhaps 3rd century) about Xanthippe, wife of a Spanish nobleman, and her sister Polyxena, who become Christians through Paul's preaching.","cr":"Translated by W.A. Craigie. Ante-Nicene Fathers, Vol. 9 (1896), public domain; text via New Advent.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42"]},{"id":"pilateletter","t":"Letter of Pontius Pilate to Tiberius","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"A short Latin letter in which Pilate reports Jesus's death and resurrection to Emperor Tiberius.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"pilatereport","t":"Report of Pilate (Anaphora Pilati)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"Pilate's supposed official report to the emperor about Jesus's miracles, crucifixion and resurrection (Greek).","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"pilategiving","t":"Giving Up of Pontius Pilate (Paradosis)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"The sequel to the Report of Pilate: the emperor's anger, and Pilate's trial and execution.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"pilatedeath","t":"Death of Pilate (Mors Pilati)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"A medieval Latin legend of how Pilate died and what became of his body.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"avenging","t":"Avenging of the Saviour (Vindicta Salvatoris)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"A medieval Latin legend in which the emperor Tiberius is healed by Veronica's image of Jesus and Jerusalem is punished.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"josepharimathea","t":"Narrative of Joseph of Arimathea","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"A late Greek story told in the name of Joseph of Arimathea about the two thieves crucified with Jesus.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["Intro","1","2","3","4","5"]},{"id":"apocthomas","t":"Apocalypse of Thomas","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"A Latin apocalypse (probably 5th century or earlier) describing the signs of the last seven days of the world, with M. R. James's notes.","cr":"M. R. James, The Apocryphal New Testament (Oxford: Clarendon Press, 1924), public domain in the US; text via Wikisource.","cl":"Part","n":["1"]},{"id":"apocvirgin","t":"Apocalypse of the Virgin","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"A Greek apocalypse (9th century or later) in which Mary is shown the punishments of hell and pleads for mercy for sinners.","cr":"Translated by Andrew Rutherfurd. Ante-Nicene Fathers, Vol. 9 (1896), public domain; text via New Advent.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30"]},{"id":"apocjohn","t":"Apocryphal Revelation of John","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"A Greek dialogue in which John asks the Lord about the Antichrist and the end of the world. Not the Book of Revelation.","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"dormitionjohn","t":"Book of John Concerning the Falling Asleep of Mary","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"A Greek account of the death (dormition) of Mary, credited to John the apostle (perhaps 5th-6th century).","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["1"]},{"id":"passingmary","t":"Passing of Mary (Latin forms)","g":"New Testament Apocrypha","f":"lost-books-nt-apocrypha2.json","i":"Two Latin 'Transitus Mariae' accounts of Mary's death and assumption, from the same tradition as the Latin narrative credited to Melito of Sardis (Pseudo-Melito).","cr":"Translated by Alexander Walker. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Chapter","n":["1","2"]},{"id":"recognitions","t":"Pseudo-Clementine Recognitions","g":"New Testament Apocrypha","f":"lost-books-clementine1.json","i":"A 3rd-4th-century Christian novel in ten books: Clement of Rome travels with Peter, hears his debates with Simon Magus, and is reunited with his long-lost family. Preserved in Rufinus's Latin.","cr":"Translated by Thomas Smith. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["Preface","1","2","3","4","5","6","7","8","9","10"]},{"id":"homilies","t":"Pseudo-Clementine Homilies","g":"New Testament Apocrypha","f":"lost-books-clementine2.json","i":"A Greek version of the same story as the Recognitions, in twenty discourses with Jewish-Christian teachings, opening with letters of Peter and Clement to James.","cr":"Translated by Thomas Smith. Ante-Nicene Fathers, Vol. 8 (1886), public domain; text via New Advent.","cl":"Part","n":["Epistles","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20"]},{"id":"gospelthomas","t":"Gospel of Thomas","g":"Gnostic and Nag Hammadi texts","f":"lost-books-gnostic.json","i":"114 sayings of Jesus in Coptic, found at Nag Hammadi in 1945 (Codex II). Some are close to sayings in the Gospels, others are unique. Probably 2nd century.","cr":"Translated by Mark M. Mattison, who committed this translation to the public domain (\"may be freely copied and used, changed or unchanged, for any purpose\"); text via gospels.net.","cl":"Part","n":["1"]},{"id":"gospelmary","t":"Gospel of Mary","g":"Gnostic and Nag Hammadi texts","f":"lost-books-gnostic.json","i":"A 2nd-century gospel in which Mary Magdalene shares a vision the Savior gave her and is questioned by Peter and Andrew. Several pages are missing. From the Berlin Codex, with Greek fragments.","cr":"Translated by Mark M. Mattison, who committed this translation to the public domain (\"may be freely copied and used, changed or unchanged, for any purpose\"); text via gospels.net.","cl":"Chapter","n":["1","2","3","4","5"]},{"id":"gospeljudas","t":"Gospel of Judas","g":"Gnostic and Nag Hammadi texts","f":"lost-books-gnostic.json","i":"A 2nd-century Sethian Gnostic text (Codex Tchacos, published 2006) in which Jesus gives secret teaching to Judas Iscariot. Irenaeus attacked a 'Gospel of Judas' around AD 180.","cr":"Translated by Mark M. Mattison, who committed this translation to the public domain (\"may be freely copied and used, changed or unchanged, for any purpose\"); text via gospels.net.","cl":"Chapter","n":["1","2","3","4","5","6","7"]},{"id":"gospelphilip","t":"Gospel of Philip","g":"Gnostic and Nag Hammadi texts","f":"lost-books-gnostic.json","i":"A Valentinian collection of sayings and reflections on the sacraments, Adam and Christ, and the 'bridal chamber' (Nag Hammadi Codex II, probably 3rd century).","cr":"Translated by Mark M. Mattison, who committed this translation to the public domain (\"may be freely copied and used, changed or unchanged, for any purpose\"); text via gospels.net.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18"]},{"id":"gospeltruth","t":"Gospel of Truth","g":"Gnostic and Nag Hammadi texts","f":"lost-books-gnostic.json","i":"A Valentinian meditation on the gospel as the knowledge of the Father, perhaps by Valentinus himself (mid-2nd century), from Nag Hammadi Codex I.","cr":"Translated by Mark M. Mattison, who committed this translation to the public domain (\"may be freely copied and used, changed or unchanged, for any purpose\"); text via gospels.net.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16"]},{"id":"apocryphonjames","t":"Secret Book of James (Apocryphon of James)","g":"Gnostic and Nag Hammadi texts","f":"lost-books-gnostic.json","i":"A letter from James recording secret teachings of the risen Jesus to James and Peter before his ascension (Nag Hammadi Codex I, 2nd-3rd century).","cr":"Translated by Mark M. Mattison, who committed this translation to the public domain (\"may be freely copied and used, changed or unchanged, for any purpose\"); text via gospels.net.","cl":"Chapter","n":["1","2","3","4","5","6","7","8","9","10","11","12"]},{"id":"allogenes","t":"Book of Allogenes (The Stranger, Codex Tchacos)","g":"Gnostic and Nag Hammadi texts","f":"lost-books-gnostic.json","i":"A damaged text from Codex Tchacos about 'the Stranger' (Allogenes), who is tempted by Satan and ascends to the divine.","cr":"Translated by Mark M. Mattison, who committed this translation to the public domain (\"may be freely copied and used, changed or unchanged, for any purpose\"); text via gospels.net.","cl":"Chapter","n":["1","2","3","4","5"]},{"id":"pistissophia","t":"Pistis Sophia","g":"Gnostic and Nag Hammadi texts","f":"lost-books-gnostic.json","i":"A long Gnostic dialogue (3rd century, Askew Codex) in which the risen Jesus teaches his disciples, including Mary Magdalene, about the fall and rescue of Pistis Sophia ('Faith-Wisdom') and the mysteries of light.","cr":"Translated by G. R. S. Mead (2nd edition, 1921), public domain; text via the Gnostic Society Library.","cl":"Part","n":["1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20","21","22","23","24","25","26","27","28","29","30","31","32","33","34","35","36","37","38","39","40","41","42","43","44","45","46","47","48","49","50","51","52","53","54","55","56","57","58","59","60","61","62","67","63","64","65","66","67","68","69","70","71","72","73","74","75","76","77","78","79","80","81","82","83","84","85","86","87","88","89","90","91","92","93","94","95","96","97","98","99","100","101","102","103","104","105","106","107","108","109","110","111","112","113","115","114","116","117","118","119","120","121","122","123","124","125","126","128","127","129","130","131","132","133","134","135","136","137","138","139","140","141","142","143","149","145","146","147","148","Postscript"]},{"id":"ref-covenant","t":"Book of the Covenant","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (Exodus 24:7) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-warslord","t":"Book of the Wars of the LORD","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (Numbers 21:14-15) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-jasher","t":"Book of Jasher (Book of the Upright)","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (Joshua 10:13; 2 Samuel 1:18) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-mannerkingdom","t":"Manner of the Kingdom","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (1 Samuel 10:25) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-actssolomon","t":"Book of the Acts of Solomon","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (1 Kings 11:41) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-chronisrael","t":"Book of the Chronicles of the Kings of Israel","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (1 Kings 14:19) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-chronjudah","t":"Book of the Chronicles of the Kings of Judah","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (1 Kings 14:29) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-samuelseer","t":"Book of Samuel the Seer","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (1 Chronicles 29:29) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-nathan","t":"Book of Nathan the Prophet","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (1 Chronicles 29:29; 2 Chronicles 9:29) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-gad","t":"Book of Gad the Seer","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (1 Chronicles 29:29) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-ahijah","t":"Prophecy of Ahijah the Shilonite","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (2 Chronicles 9:29) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-iddovisions","t":"Visions of Iddo the Seer","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (2 Chronicles 9:29) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-shemaiah","t":"Book of Shemaiah the Prophet","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (2 Chronicles 12:15) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-iddostory","t":"Story (Midrash) of the Prophet Iddo","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (2 Chronicles 13:22) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-jehu","t":"Book of Jehu the Son of Hanani","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (2 Chronicles 20:34) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-uzziah","t":"Acts of Uzziah, Written by Isaiah","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (2 Chronicles 26:22) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-hozai","t":"Sayings of the Seers (Hozai)","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (2 Chronicles 33:19) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-lamentjosiah","t":"Lamentations for Josiah by Jeremiah","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (2 Chronicles 35:25) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-ahasuerus","t":"Book of the Chronicles of King Ahasuerus","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (Esther 2:23; Esther 6:1) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-1corearlier","t":"Paul's Earlier Letter to the Corinthians","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (1 Corinthians 5:9) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-severeletter","t":"Paul's \"Severe\" (Sorrowful) Letter to the Corinthians","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (2 Corinthians 2:4; 2 Corinthians 7:8) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-ephesearlier","t":"Paul's Earlier Writing to the Ephesians","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (Ephesians 3:3) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-laodicea","t":"Paul's Epistle from Laodicea","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (Colossians 4:16) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-enochprophecy","t":"Prophecy of Enoch","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Named in the Bible (Jude 1:14-15) but no longer survives.","cr":"Reference entry written for Bibley. Bible quotations: King James Version (public domain).","cl":"Part","n":["1"],"lost":1},{"id":"ref-basilides","t":"Gospel of Basilides","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Origen, Homilies on Luke 1; Jerome, Preface to the Commentary on Matthew.","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-cerinthus","t":"Gospel of Cerinthus","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Epiphanius, Panarion 28 and 30.","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-marcion","t":"Gospel of Marcion","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Tertullian, Against Marcion, book 4; Epiphanius, Panarion 42; Irenaeus, Against Heresies 1.27.","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-apelles","t":"Gospel of Apelles","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Jerome, Preface to the Commentary on Matthew; Epiphanius, Panarion 44.","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-bardesanes","t":"Gospel of Bardesanes","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Later lists of heretical books.","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-mani","t":"Gospel of Mani (Living Gospel)","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Cologne Mani Codex; al-Biruni; Manichaean and anti-Manichaean writers.","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-matthias","t":"Gospel of Matthias","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Origen, Homilies on Luke 1; Eusebius, Church History 3.25.6; Clement of Alexandria, Stromata 2.9; 3.4; 7.13 ('Traditions of Matthias').","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-perfection","t":"Gospel of Perfection","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Epiphanius, Panarion 26.2.","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-eve","t":"Gospel of Eve","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Epiphanius, Panarion 26.2-3.","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-fourregions","t":"Gospel of the Four Heavenly Regions","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Known by title only.","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-twelve","t":"Gospel of the Twelve","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Origen, Homilies on Luke 1; Jerome, Preface to the Commentary on Matthew.","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-seventy","t":"Gospel of the Seventy","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: al-Biruni, Chronology of Ancient Nations.","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-thaddaeus","t":"Gospel of Thaddaeus","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Gelasian Decree (6th century).","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-barnabasgospel","t":"Gospel of Barnabas (ancient)","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Gelasian Decree (6th century); the Greek List of Sixty Books (7th century).","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1},{"id":"ref-memoria","t":"Memoria Apostolorum (Memoirs of the Apostles)","g":"Lost to History (Reference Guide)","f":"lost-books-lost-refs.json","i":"Lost to history — reference entry. Mentioned in: Orosius, Commonitorium (AD 414); Turribius of Astorga.","cr":"Reference entry written for Bibley from the early church sources named in it.","cl":"Part","n":["1"],"lost":1}]);
  const GROUPS = ["Deuterocanon / Apocrypha", "Other Jewish writings", "Old Testament Pseudepigrapha", "Early church writings", "Lost gospels and acts", "New Testament Apocrypha", "Apocalypses", "Gnostic and Nag Hammadi texts", "Lost to History (Reference Guide)"];
  const GROUP_NOTE = {
    "Deuterocanon / Apocrypha": "In Catholic and/or Orthodox Bibles, not in the Hebrew Bible or Protestant Bibles.",
    "Other Jewish writings": "Jewish writings from before and around the time of Jesus. Only the Ethiopian church uses some of them as Scripture.",
    "Old Testament Pseudepigrapha": "Jewish and early Christian books written in the names of Old Testament figures (about 200 BC - AD 500). No church counts them as Scripture except where noted.",
    "Early church writings": "Letters and books by early Christians after the apostles. Respected, but not Scripture.",
    "Lost gospels and acts": "Later stories about Jesus, Mary and the apostles. The early church rejected them.",
    "New Testament Apocrypha": "More gospels, acts, letters and apocalypses from the 2nd century onward. The early church did not accept them as Scripture.",
    "Apocalypses": "Visions of heaven and hell credited to apostles. The early church left them out.",
    "Gnostic and Nag Hammadi texts": "Writings of Gnostic groups that the early church opposed, most rediscovered in Egypt in the last 250 years. They teach ideas very different from the Bible.",
    "Lost to History (Reference Guide)": "Books named in the Bible or by early church writers that no longer survive. These are short reference entries, NOT ancient texts."
  };
  const isLost = x => !!x.lost;
  const SKIPPED = [
    ["Dead Sea Scrolls (Community Rule, War Scroll, Temple Scroll and the rest)", "Found from 1947 on; every complete English translation is modern and still under copyright."],
    ["Most of the Nag Hammadi library (Apocryphon of John, Gospel of the Egyptians, Thunder, and others)", "Found in 1945. Only the books translated into the public domain by Mark M. Mattison are included; the other English translations are copyrighted."],
    ["Books of Jeu, Untitled Bruce Codex text, Gospel of the Savior", "No public domain English translation available."],
    ["Ethiopian Meqabyan 1-3, Josippon, Sinodos, Book of the Covenant, Ethiopian Clement", "No public domain English translation available online."],
    ["3 Enoch, 4 Baruch, Testament of Job, Testament of Moses, 3 Baruch, Joseph and Aseneth, Pseudo-Philo, Cave of Treasures, Conflict of Adam and Eve, Lives of the Prophets, Questions of Bartholomew", "Public domain translations exist (1882-1928), but no clean, complete online copy could be checked for this update."],
    ["Hippolytus's Apostolic Tradition, Hellenistic Jewish fragments, Apocalypses of Elijah, Zephaniah, Adam and Daniel", "Only modern copyrighted English translations, or no clean public domain copy."],
    ["Armenian Infancy Gospel, Revelation of Stephen", "The only public domain English (M. R. James, 1924) is a summary, not a full translation."]
  ];
  let warningAccepted = false, root = null, view = "", stack = [], pushed = false, cache = {};

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const book = id => BOOKS.find(b => b.id === id);

  function build() {
    if (root) return root;
    root = document.createElement("div");
    root.id = "lbRoot"; root.className = "lb-root"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Lost Books");
    root.innerHTML = '<div class="lb-top"><button type="button" class="lb-back" aria-label="Back">&larr; Back</button><div class="lb-title">Lost Books</div><button type="button" class="lb-x" aria-label="Close Lost Books">Close</button></div><div class="lb-body"></div>';
    document.body.appendChild(root);
    root.querySelector(".lb-x").onclick = () => close();
    root.querySelector(".lb-back").onclick = () => back();
    window.addEventListener("popstate", () => { if (pushed && root.classList.contains("open")) { pushed = false; if (!back(true)) close(true); else pushState(); } });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && root.classList.contains("open")) back(); });
    return root;
  }
  function pushState() { if (!pushed) { try { history.pushState({ bibleyLostBooks: 1 }, ""); pushed = true; } catch (e) {} } }
  const body = () => root.querySelector(".lb-body");
  function setTitle(t) { root.querySelector(".lb-title").textContent = t; }

  function open() {
    build(); root.classList.add("open"); document.documentElement.classList.add("lb-noscroll"); pushState();
    stack = [];
    show(warningAccepted ? "library" : "warning");
  }
  function close(fromPop) {
    if (!root) return;
    root.classList.remove("open"); document.documentElement.classList.remove("lb-noscroll");
    body().innerHTML = ""; view = ""; stack = [];
    if (pushed && !fromPop) { pushed = false; try { history.back(); } catch (e) {} }
  }
  function back(fromPop) {
    if (view === "warning" || view === "library" || !stack.length) { if (!fromPop) close(); return false; }
    const prev = stack.pop(); show(prev.v, prev.a, true); return true;
  }
  function show(v, a, isBack) {
    if (!isBack && view && view !== v && ["library", "group", "book", "read", "info"].includes(view) && ["group", "book", "read", "info"].includes(v)) stack.push({ v: view, a: curArgs });
    view = v; curArgs = a || {};
    const b = body(); b.scrollTop = 0;
    root.querySelector(".lb-back").style.visibility = (v === "warning") ? "hidden" : "visible";
    ({ warning: vWarning, library: vLibrary, book: vBook, read: vRead, info: vInfo })[v](b, curArgs);
  }
  let curArgs = {};

  function vWarning(b) {
    setTitle("Lost Books");
    b.innerHTML = '<div class="lb-warn" role="alertdialog" aria-labelledby="lbWarnT"><div class="lb-warnico" aria-hidden="true">!</div><h2 id="lbWarnT">Warning</h2>' +
      '<p><b>These writings are NOT part of the Protestant Bible.</b></p>' +
      '<p>Some of them are accepted by the Catholic, Orthodox or Ethiopian churches. Others were rejected by the early church.</p>' +
      '<p>Some contain ideas that contradict Scripture.</p>' +
      '<p>Read them as history, not as God\'s Word. Test everything against the Bible.</p>' +
      '<p class="lb-verse">&ldquo;Test all things, and hold firmly that which is good.&rdquo; <span>1 Thessalonians 5:21</span></p>' +
      '<button type="button" class="lb-btn primary" id="lbOk">I understand</button><button type="button" class="lb-btn" id="lbNo">Go back</button></div>';
    b.querySelector("#lbOk").onclick = () => { warningAccepted = true; show("library"); };
    b.querySelector("#lbNo").onclick = () => close();
  }

  let shelf = "all", query = "";
  const LOSTBADGE = '<span class="lb-lostbadge">Lost to History</span>';
  const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  function counts() { const full = BOOKS.filter(x => !isLost(x)).length; return { full, lost: BOOKS.length - full, all: BOOKS.length }; }
  function itemHtml(x) {
    const parts = isLost(x) ? "Reference entry" : x.n.length + " " + (x.n.length === 1 ? "part" : (x.cl === "Chapter" ? "chapters" : "parts"));
    return '<button type="button" class="lb-bitem' + (isLost(x) ? " lost" : "") + '" data-b="' + esc(x.id) + '"><b>' + esc(x.t) + "</b><span>" + (isLost(x) ? LOSTBADGE : "") + parts + "</span></button>";
  }
  function listHtml() {
    const q = fold(query).trim(), words = q.split(/\s+/).filter(Boolean);
    const match = x => !words.length || words.every(w => fold(x.t + " " + x.g + " " + x.i + " " + x.cr).includes(w));
    let html = "", shown = 0;
    for (const g of GROUPS) {
      if (shelf !== "all" && shelf !== g) continue;
      const list = BOOKS.filter(x => x.g === g && match(x)); if (!list.length) continue;
      shown += list.length;
      html += '<section class="lb-group' + (g === GROUPS[GROUPS.length - 1] ? " lb-lostgroup" : "") + '"><h3>' + esc(g) + ' <small>' + list.length + '</small></h3><p class="lb-gnote">' + esc(GROUP_NOTE[g] || "") + '</p><div class="lb-blist">' + list.map(itemHtml).join("") + "</div></section>";
    }
    if (!shown) html = '<div class="lb-card lb-center lb-empty">No books match &ldquo;' + esc(query) + '&rdquo;' + (shelf !== "all" ? " on this shelf" : "") + ".</div>";
    return { html, shown };
  }
  function vLibrary(b) {
    setTitle("Lost Books");
    let last = null; try { last = JSON.parse(ls.get(K_LAST) || "null"); } catch (e) {}
    const lb = last && book(last.id), c = counts();
    let html = '<div class="lb-intro"><div class="lb-eyebrow">Outside the canon</div><h2>Lost Books</h2><p class="lb-dim">Ancient writings that are not in the Protestant Bible, kept apart from the rest of Bibley.</p>' +
      '<p class="lb-count" id="lbCount"><b>' + c.full + '</b> full texts &middot; <b>' + c.lost + '</b> lost-to-history reference entries</p>' +
      '<button type="button" class="lb-link" data-info="1">About these books and what is missing</button></div>';
    if (lb) html += '<button type="button" class="lb-continue" data-cont="1"><span>Continue reading</span><b>' + esc(lb.t) + (isLost(lb) ? "" : " " + esc(lb.n[last.c] || "")) + "</b></button>";
    html += '<div class="lb-tools"><input type="search" class="lb-search" id="lbSearch" placeholder="Search ' + c.all + ' books (title, topic, translator)" autocomplete="off" enterkeyhint="search" aria-label="Search Lost Books" value="' + esc(query) + '" />' +
      '<div class="lb-chips" role="tablist" aria-label="Shelves"><button type="button" role="tab" data-shelf="all"' + (shelf === "all" ? ' class="on" aria-selected="true"' : "") + '>All <small>' + c.all + '</small></button>' +
      GROUPS.map(g => { const n = BOOKS.filter(x => x.g === g).length; return '<button type="button" role="tab" data-shelf="' + esc(g) + '"' + (shelf === g ? ' class="on" aria-selected="true"' : "") + ">" + esc(g.replace(" (Reference Guide)", "")) + " <small>" + n + "</small></button>"; }).join("") + "</div></div>" +
      '<div id="lbList"></div>';
    b.innerHTML = html;
    const listEl = b.querySelector("#lbList");
    const render = () => {
      const r = listHtml(); listEl.innerHTML = r.html; listEl.dataset.shown = r.shown;
      listEl.querySelectorAll("[data-b]").forEach(el => el.onclick = () => show("book", { id: el.dataset.b }));
    };
    render();
    const inp = b.querySelector("#lbSearch");
    inp.addEventListener("input", () => { query = inp.value; render(); });
    b.querySelectorAll("[data-shelf]").forEach(el => el.onclick = () => {
      shelf = el.dataset.shelf; b.querySelectorAll("[data-shelf]").forEach(x => { const on = x === el; x.classList.toggle("on", on); x.setAttribute("aria-selected", on ? "true" : "false"); });
      render();
    });
    b.querySelector("[data-info]").onclick = () => show("info");
    const cc = b.querySelector("[data-cont]"); if (cc) cc.onclick = () => show("read", { id: last.id, c: last.c });
  }

  function vBook(b, a) {
    const x = book(a.id); if (!x) return show("library", {}, true);
    setTitle(x.t);
    if (x.n.length === 1) {  }
    b.innerHTML = '<div class="lb-card' + (isLost(x) ? " lb-lostcard" : "") + '"><div class="lb-eyebrow">' + esc(x.g) + '</div>' + (isLost(x) ? '<p>' + LOSTBADGE + '</p>' : "") + '<h2>' + esc(x.t) + '</h2><p>' + esc(x.i) + '</p>' + (isLost(x) ? '<p class="lb-lostnote">This book no longer survives. What follows is a short reference guide (where it is cited and what is known), not an ancient text.</p>' : "") + '<p class="lb-credit">' + esc(x.cr) + "</p></div>" +
      '<div class="lb-chhead">' + (x.n.length === 1 ? "" : esc(x.cl === "Chapter" ? "Chapters" : "Parts")) + "</div>" +
      (x.n.length === 1 ? '<button type="button" class="lb-btn primary" data-c="0">' + (isLost(x) ? "Open reference entry" : "Start reading") + '</button>' :
        '<div class="lb-grid' + (x.n.some(n => n.length > 4) ? " wide" : "") + '">' + x.n.map((n, i) => '<button type="button" data-c="' + i + '">' + esc(n) + "</button>").join("") + "</div>");
    b.querySelectorAll("[data-c]").forEach(el => el.onclick = () => show("read", { id: x.id, c: +el.dataset.c }));
  }

  async function loadFile(f) {
    if (cache[f]) return cache[f];
    const r = await fetch(f, { cache: "no-cache" }).catch(() => fetch(f));
    if (!r || !r.ok) throw new Error("load");
    cache[f] = await r.json(); return cache[f];
  }

  function vRead(b, a) {
    const x = book(a.id); if (!x) return show("library", {}, true);
    const ci = Math.max(0, Math.min(a.c | 0, x.n.length - 1));
    const label = x.n.length === 1 ? x.t : x.t + " " + x.n[ci];
    setTitle(label);
    b.innerHTML = '<div class="lb-loading">Loading...</div>';
    loadFile(x.f).then(data => {
      if (view !== "read" || curArgs.id !== x.id || (curArgs.c | 0) !== ci) return;
      const ch = (data[x.id] || [])[ci]; if (!ch) { b.innerHTML = '<div class="lb-card">This part could not be found.</div>'; return; }
      ls.set(K_LAST, JSON.stringify({ id: x.id, c: ci }));
      const size = +(ls.get(K_SIZE) || 0) || 0;
      const one = ch.v.length === 1;
      let html = '<div class="lb-rtools">' + (isLost(x) ? LOSTBADGE.replace("Lost to History", "Lost to history &mdash; reference entry") : '<span class="lb-tag">Outside the canon</span>') + '<span class="lb-sz"><button type="button" data-sz="-1" aria-label="Smaller text">A-</button><button type="button" data-sz="1" aria-label="Bigger text">A+</button></span></div>' +
        '<h2 class="lb-rh">' + esc(label) + "</h2>" + (ch.h ? '<p class="lb-sub">' + esc(ch.h) + "</p>" : "") + (ch.pre ? '<p class="lb-pre">' + esc(ch.pre) + "</p>" : "") +
        '<div class="lb-text" style="font-size:' + (19 + size * 2) + 'px">' + ch.v.map(v => (v[2] ? '<span class="lb-vh">' + esc(v[2]) + "</span>" : "") + (one || v[0] === "" || v[0] == null ? "" : '<sup>' + esc(v[0]) + "</sup>") + esc(v[1]).replace(/\n/g, "<br>") + " ").join("") + "</div>" +
        '<p class="lb-credit small">' + esc(x.cr) + "</p>" +
        '<div class="lb-pager"><button type="button" class="lb-btn" data-go="-1"' + (ci === 0 ? " disabled" : "") + '>Prev</button><button type="button" class="lb-btn" data-go="list">' + (x.n.length === 1 ? "About" : "Chapters") + '</button><button type="button" class="lb-btn" data-go="1"' + (ci >= x.n.length - 1 ? " disabled" : "") + ">Next</button></div>";
      b.innerHTML = html;
      b.querySelectorAll("[data-go]").forEach(el => el.onclick = () => {
        const g = el.dataset.go;
        if (g === "list") { back(); return; }
        const n = ci + (+g); if (n < 0 || n >= x.n.length) return;
        curArgs = { id: x.id, c: n }; vRead(b, curArgs); b.scrollTop = 0;
      });
      b.querySelectorAll("[data-sz]").forEach(el => el.onclick = () => {
        const s = Math.max(-2, Math.min(4, size + (+el.dataset.sz))); ls.set(K_SIZE, String(s)); vRead(b, curArgs);
      });
    }).catch(() => { b.innerHTML = '<div class="lb-card lb-center"><p>Could not load this book. Check your connection and try again.</p><button type="button" class="lb-btn" id="lbRetry">Try again</button></div>'; const r = b.querySelector("#lbRetry"); if (r) r.onclick = () => vRead(b, a); });
  }

  function vInfo(b) {
    setTitle("About Lost Books");
    b.innerHTML = '<div class="lb-card"><h2>About these books</h2><p>These are ancient Jewish and early Christian writings that did not make it into the Protestant Bible. Some are in Catholic, Orthodox or Ethiopian Bibles; others were never accepted by any church. They are here to read as history.</p>' +
      '<p>Every text is a public domain translation (credits are on each book): the World English Bible for the Apocrypha, R. H. Charles (1900-1917), J. B. Lightfoot (1891), the Ante-Nicene Fathers (1885-1896), W. R. Morfill (1896), G. H. Box (1919), M. R. James (1924), F. C. Conybeare (1898), M. S. Terry (1899), G. R. S. Mead (1921), R. H. Connolly (1929), H. T. Andrews and L. S. A. Wells (1913), J. Rendel Harris and R. H. Platt\'s Forgotten Books of Eden (1926-27), and the modern translations Mark M. Mattison and Samuel Zinner gave to the public domain.</p>' +
      '<p>The <b>Lost to History</b> shelf is a reference guide to books named in the Bible or by early church writers that no longer survive. Those entries are marked with a badge and contain no ancient text.</p></div>' +
      '<div class="lb-card"><h3>Not included</h3><ul class="lb-skip">' + SKIPPED.map(s => "<li><b>" + esc(s[0]) + "</b><span>" + esc(s[1]) + "</span></li>").join("") + "</ul></div>";
  }

  function addEntry() {
    const drawer = document.getElementById("drawer"); if (!drawer || document.getElementById("lbDrawerBtn")) return;
    const wrap = document.createElement("div"); wrap.className = "lb-entry-wrap";
    wrap.innerHTML = '<button type="button" id="lbDrawerBtn" class="lb-entry"><span class="lb-entry-ico" aria-hidden="true"><svg class="ui-ic" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1zm0 0v15"/></svg></span><span><b>Lost Books</b><small>Outside the canon</small></span></button>';
    const head = drawer.querySelector(".drawer-head");
    if (head && head.nextSibling) drawer.insertBefore(wrap, head.nextSibling); else drawer.appendChild(wrap);
    wrap.querySelector("button").onclick = () => {
      const cb = document.getElementById("closeNavBtn"); if (cb) cb.click();
      setTimeout(open, 60);
    };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addEntry); else addEntry();
  window.BibleyLostBooks = { open, close, stats: () => Object.assign(counts(), { groups: GROUPS.slice(), files: Array.from(new Set(BOOKS.map(x => x.f))) }) };
})();
} catch (e) { setTimeout(function () { throw e; }); }
