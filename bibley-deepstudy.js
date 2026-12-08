/* bibley-deepstudy.js - Bibley 10.4 (2026-12-08): original manuscripts in Compare translations
   (window.BibleyMSS). Replaces the 10.3 Deep study screen.
   The version pickers list "Hebrew - Westminster Leningrad Codex (Old Testament)" and
   "Greek - Byzantine Textform (New Testament)" under "Original manuscripts" (wired in index.html).
   Pick one in either reader pane - on its own, or side by side with any translation in Compare -
   and the pane reads the manuscript text. Tap any Hebrew or Greek word for its full Strong's
   dictionary card (the same card Word study shows): lemma, transliteration, pronunciation, the
   dictionary definition, how the KJV renders it, and the other verses it appears in - dictionary
   data, never a meaning written here. Old Testament books load in Hebrew, New Testament in Greek;
   the other testament reports it isn't included. Notes: More > Split screen notes stays open
   beside Compare, so notes are open at the same time.
   Data (lazy, kept offline by the service worker once opened): b3-heb-1..4.json (Open Scriptures
   Hebrew Bible / Westminster Leningrad Codex, CC BY 4.0), b3-grk-1..2.json (Robinson-Pierpont
   Byzantine Textform 2018, public domain); dictionary cards via BibleyStudyTools.wordCard.
   ASCII only in this file: Hebrew and Greek come from the data files, never literals here. */
(() => {
  "use strict";
  const T = window.BibleyTen, C = window.BibleyCore;
  if (!T || !C) return;
  const esc = T.esc;
  const IDX = {
    hebmss: [[0, 5, "b3-heb-1.json"], [6, 14, "b3-heb-2.json"], [15, 24, "b3-heb-3.json"], [25, 38, "b3-heb-4.json"]],
    grkmss: [[39, 50, "b3-grk-1.json"], [51, 65, "b3-grk-2.json"]]
  };
  const META = {
    hebmss: { P: "H", lang: "he", rtl: true },
    grkmss: { P: "G", lang: "grc", rtl: false }
  };
  const isMss = v => !!IDX[v];

  async function bookData(version, b) {
    const e = IDX[version].find(x => b >= x[0] && b <= x[1]);
    if (!e) return null;
    const d = await T.getJSON(e[2]);
    return d[String(b)] || null;
  }
  const stripPunct = w => String(w || "").replace(/^[\s.,;:!\u00b7\u00b6\u2014\u2013\u2019'"()-]+|[\s.,;:!\u00b7\u00b6\u2014\u2013\u2019'"()-]+$/g, "");
  function wordsOf(line) {   // "word|num word|num" -> [{w, n}]
    return String(line || "").split(/\s+/).map(t => {
      const i = t.lastIndexOf("|");
      if (i <= 0) return { w: t, n: 0 };
      const n = parseInt(t.slice(i + 1), 10);
      return { w: t.slice(0, i), n: isNaN(n) ? 0 : n };
    }).filter(x => stripPunct(x.w));
  }

  /* Chapter fetch for the reader. index.html externalChapter hands hebmss/grkmss here. */
  async function chapter(version, bookIdx, ch) {
    const bk = await bookData(version, bookIdx);
    const arr = bk && bk[ch - 1];
    if (!arr || !arr.length) throw new Error("not-in-this-translation");
    const out = [];
    arr.forEach((line, i) => { if (line) out.push({ verse: i + 1, text: wordsOf(line).map(x => x.w).join(" ") }); });
    if (!out.length) throw new Error("not-in-this-translation");
    return out;
  }

  /* After a pane renders a manuscript chapter, rebuild its verses as tappable words. */
  document.addEventListener("bibley:chapter", e => {
    const d = (e && e.detail) || {};
    if (!isMss(d.version)) return;
    const pane = document.querySelector('.pane[data-pane="' + d.pane + '"]');
    const vEl = pane && pane.querySelector(".verses-text");
    if (vEl) decorate(vEl, d.version, d.bookIdx, d.chapter);
  });

  async function decorate(vEl, version, b, c) {
    const M = META[version];
    vEl.dir = M.rtl ? "rtl" : "ltr";
    vEl.lang = M.lang;
    vEl.classList.add("mss-text");
    const mark = version + "/" + b + "/" + c;
    if (vEl.dataset.mssDone === mark) return;
    let bk = null;
    try { bk = await bookData(version, b); } catch (e) { return; }
    if (!bk || !vEl.isConnected || vEl.dataset.mssDone === mark) return;
    vEl.dataset.mssDone = mark;
    const lines = bk[c - 1] || [];
    vEl.querySelectorAll("span[data-verse]").forEach(sp => {
      const line = lines[+sp.dataset.verse - 1];
      if (!line) return;
      const sup = sp.querySelector("sup");
      sp.textContent = "";
      if (sup) sp.appendChild(sup);
      wordsOf(line).forEach(x => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mssw";
        btn.textContent = x.w;
        if (x.n) btn.addEventListener("click", ev => { ev.stopPropagation(); openWord(version, x.n, stripPunct(x.w)); });
        else btn.disabled = true;
        sp.appendChild(btn);
        sp.appendChild(document.createTextNode(" "));
      });
    });
    const wrap = vEl.parentNode;
    if (wrap && !wrap.querySelector(".mss-hint")) {
      const hint = document.createElement("p");
      hint.className = "mss-hint";
      hint.textContent = "Tap a word for its full dictionary entry.";
      wrap.insertBefore(hint, vEl);
    }
  }

  function openWord(version, n, word) {
    const M = META[version], id = M.P + n;
    const FX = window.BibleyFX;
    if (!FX || !FX.ui || !FX.ui.openSheet) { if (T.toast) T.toast("Still loading - tap again in a moment"); return; }
    FX.ui.openSheet("mss", id + (word ? " \u00b7 " + word : ""), body => {
      body.classList.add("st8-body");
      const ST = window.BibleyStudyTools;
      if (ST && ST.wordCard) ST.wordCard(body, M.P, n, word || "");
      else body.innerHTML = '<div class="fx-card st8-c"><p>' + esc(id) + "</p><p class=\"fx-muted\">The dictionary is still loading. Close this and tap the word again.</p></div>";
    });
  }

  window.BibleyMSS = { chapter, isMss };
  window.BibleyDeepStudy = window.BibleyMSS;   // the 10.3 name, kept so nothing old breaks
})();
