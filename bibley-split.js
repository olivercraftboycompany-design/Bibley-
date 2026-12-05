/* bibley-split.js - Bibley 10.0 (2026-12-05): split screen, reading on one side and notes on the other (window.BibleySplit).
   More > Split screen notes. Wide screens and landscape: the notes sit beside the reader. Phone portrait: the notes sit
   under the reader; drag the bar between them to resize. The notes follow the chapter you are reading:
     - a chapter note (your own words about this passage), saved as you type,
     - the verse notes you already wrote in this chapter (tap one to jump to the verse; tap a verse, then Note, to add one).
   Stored: chapter notes in "bibley_passnotes_v1" {"<Book>-<ch>": {id, b, c, text, updated}} (synced, newest wins per
   chapter, deletes kept as tombstones); "bibley_split_v1" {on, ratio} is this device's layout (not synced).
   Verse notes stay in bibley_notes_v1 (read here, written only through the existing note sheet). ASCII only. */
(() => {
  "use strict";
  const T = window.BibleyTen, FX = window.BibleyFX, C = window.BibleyCore;
  if (!T || !FX || !C) return;
  const K_LAY = "bibley_split_v1", BOOKS = C.BOOKS, esc = T.esc;
  const notesStore = T.store("bibley_passnotes_v1");
  const lay = () => Object.assign({ on: false, ratio: 0.58 }, T.load(K_LAY, {}));
  const setLay = p => T.save(K_LAY, Object.assign(lay(), p));
  let panel = null, cur = null, saveT = 0, poll = 0;
  const de = document.documentElement;
  const chId = (b, c) => BOOKS[b][0] + "-" + c;
  const wide = () => window.innerWidth >= 760 || (window.innerWidth > window.innerHeight && window.innerWidth >= 560);

  function build() {
    const body = document.getElementById("body"); if (!body) return null;
    panel = T.h('<aside class="bt-split" aria-label="Notes for this passage"><div class="bt-split-grip" role="separator" aria-orientation="horizontal" aria-label="Drag to resize" tabindex="0"><i></i></div>' +
      '<div class="bt-split-h"><div class="bt-split-t">' + T.IC.split + '<span></span></div><button type="button" class="bt-hb" data-a="close" aria-label="Close split screen">' + T.IC.close + "</button></div>" +
      '<div class="bt-split-b"><label class="bt-field"><span>My notes on this chapter</span><textarea class="bt-split-ta" placeholder="What stands out? What is God saying here? Questions to look into\u2026"></textarea></label>' +
      '<div class="bt-split-saved bt-muted" aria-live="polite"></div><div class="bt-gl">Verse notes in this chapter</div><div class="bt-split-vn"></div></div></aside>');
    body.appendChild(panel);
    panel.querySelector('[data-a="close"]').onclick = () => toggle(false);
    const ta = panel.querySelector(".bt-split-ta");
    ta.addEventListener("input", () => { clearTimeout(saveT); panel.querySelector(".bt-split-saved").textContent = ""; saveT = setTimeout(saveNote, 500); });
    ta.addEventListener("blur", saveNote);
    // drag to resize (both layouts)
    const grip = panel.querySelector(".bt-split-grip");
    let drag = null;
    const move = e => { if (!drag) return; const r = body.getBoundingClientRect(), pt = e.touches ? e.touches[0] : e;
      const ratio = wide() ? (pt.clientX - r.left) / r.width : (pt.clientY - r.top) / r.height;
      apply(Math.max(0.25, Math.min(0.8, ratio))); };
    const end = () => { if (!drag) return; drag = null; setLay({ ratio: curRatio }); document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", end); };
    grip.addEventListener("pointerdown", e => { drag = 1; e.preventDefault(); document.addEventListener("pointermove", move); document.addEventListener("pointerup", end); });
    grip.addEventListener("keydown", e => { const d = (e.key === "ArrowUp" || e.key === "ArrowLeft") ? -0.05 : (e.key === "ArrowDown" || e.key === "ArrowRight") ? 0.05 : 0; if (d) { e.preventDefault(); apply(Math.max(0.25, Math.min(0.8, curRatio + d))); setLay({ ratio: curRatio }); } });
    window.addEventListener("resize", () => { if (lay().on) apply(curRatio); });
    return panel;
  }
  let curRatio = 0.58;
  function apply(ratio) {
    curRatio = ratio; const w = wide();
    de.classList.toggle("bt-split-wide", w); de.classList.toggle("bt-split-stack", !w);
    de.style.setProperty("--bt-split", String(ratio));
  }
  function saveNote() {
    if (!panel || !cur) return; clearTimeout(saveT);
    const text = panel.querySelector(".bt-split-ta").value, id = chId(cur.b, cur.c), old = notesStore.get(id);
    if (!text.trim()) { if (old) notesStore.del(id); return; }
    if (old && old.text === text) return;
    notesStore.put({ id, b: cur.b, c: cur.c, text });
    panel.querySelector(".bt-split-saved").textContent = "Saved \u2713";
  }
  function draw(force) {
    if (!panel) return;
    const p = C.panes.a; if (!p || !BOOKS[p.bookIdx]) return;
    if (!force && cur && cur.b === p.bookIdx && cur.c === p.chapter) return;
    if (cur) saveNote();
    cur = { b: p.bookIdx, c: p.chapter };
    panel.querySelector(".bt-split-t span").textContent = "Notes \u00b7 " + T.refOf(cur.b, cur.c);
    const n = notesStore.get(chId(cur.b, cur.c)), ta = panel.querySelector(".bt-split-ta");
    if (document.activeElement !== ta || force) ta.value = n ? n.text : "";
    panel.querySelector(".bt-split-saved").textContent = n ? "Last saved " + T.dates.fmtDay(T.dates.dayStr(new Date(n.updated)), { short: true }) + ", " + T.dates.fmtTime(n.updated) : "";
    drawVerseNotes();
  }
  function drawVerseNotes() {
    if (!panel || !cur) return;
    const all = (FX.legacyNotes && FX.legacyNotes.all()) || {};
    const list = Object.keys(all).map(k => Object.assign({ key: k }, all[k])).filter(x => x.bookIdx === cur.b && x.chapter === cur.c).sort((a, b) => a.verseNum - b.verseNum);
    const box = panel.querySelector(".bt-split-vn");
    box.innerHTML = list.length ? '<div class="bt-list">' + list.map((x, i) => '<button type="button" class="bt-item" data-i="' + i + '"><div class="bt-it-b"><b>' + esc(x.ref || T.refOf(x.bookIdx, x.chapter, x.verseNum)) + "</b><small>" + esc(x.text) + "</small></div></button>").join("") + "</div>"
      : '<p class="bt-muted">No verse notes here yet. Tap a verse in the reader, then Note.</p>';
    box.querySelectorAll("[data-i]").forEach(b => b.onclick = () => { const x = list[+b.dataset.i]; FX.jumpToVerse(x.bookIdx, x.chapter, x.verseNum, x.verses); });
  }
  function toggle(on) {
    if (on == null) on = !lay().on;
    setLay({ on });
    if (on) { if (!panel) build(); if (!panel) return; panel.hidden = false; de.classList.add("bt-split-on"); apply(lay().ratio); cur = null; draw(true); clearInterval(poll); poll = setInterval(() => draw(false), 600); }
    else { if (panel) { saveNote(); panel.hidden = true; } de.classList.remove("bt-split-on", "bt-split-wide", "bt-split-stack"); clearInterval(poll); }
  }
  notesStore.on(() => { if (panel && !panel.hidden) draw(true); });
  window.addEventListener("storage", e => { if (e.key === "bibley_notes_v1") drawVerseNotes(); });
  // the note sheet writes through localStorage in this tab; refresh the list when it closes
  document.addEventListener("click", e => { if (panel && !panel.hidden && e.target.closest(".fx-sheet, .fx-selbar")) setTimeout(drawVerseNotes, 400); }, true);

  T.addMenu({ k: "split", ic: T.IC.split, label: () => lay().on ? "Close split screen" : "Split screen notes", go: () => toggle() });
  if (lay().on) setTimeout(() => toggle(true), 600);

  window.BibleySplit = { toggle, isOn: () => lay().on, chapterNote: (b, c) => notesStore.get(chId(b, c)), store: notesStore };
})();
