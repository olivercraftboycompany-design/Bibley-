/* bibley-words.js - Bibley 10.10 (2026-12-12): Hebrew and Greek meaning in the verse (window.BibleyWords).
   Phase 2 step 5. Tap a verse, then Study: the Verse tab shows "In this verse", the original words of that verse in order,
   each with its English gloss, the Hebrew or Greek word, a transliteration, the Strong's number and a short meaning
   (the sense the word has here when the data gives one). Tap a word for its full Strong's dictionary card (the same card
   as Word study and More > Hebrew & Greek: definition, how the KJV renders it, the other verses that use it); Back returns
   to the verse. Particles that are not Strong's words (Hebrew prefixes and suffixes, H9xxx) are listed but not tappable.
   Long verses show the first 12 words and a "Show all" button. Psalm titles (KJV verse 0) are shown with verse 1, labelled.
   Only the 66 books (index 0-65); Lost Books / apocrypha never call this.
   Data: data/words/<book code>.json (built by tools/build-words.py from STEPBible Data: TAHOT, TAGNT, TBESH, TBESG,
   Tyndale House, CC BY 4.0), lazy: fetched the first time a verse of that book is studied. The service worker keeps each
   fetched book in its own cache ("bibley-words-v1", kept across updates), so a book opened once works offline.
   Missing file or offline-and-not-saved: a calm message instead of the list. ASCII only in this file. */
(() => {
  "use strict";
  if (window.BibleyWords) return;
  const C = window.BibleyCore;
  if (!C) return;
  const CODES = ["GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA", "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST", "JOB",
    "PSA", "PRO", "ECC", "SNG", "ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO", "OBA", "JON", "MIC", "NAM", "HAB", "ZEP",
    "HAG", "ZEC", "MAL", "MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI",
    "2TI", "TIT", "PHM", "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV"];
  const CREDIT = "Hebrew and Greek data: STEPBible.org (Tyndale House), CC BY 4.0";
  const FIRST = 12;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const base = () => location.hostname === "appassets.androidplatform.net" ? "https://olivercraftboycompany-design.github.io/Bibley-/" : "";
  const fileOf = b => "data/words/" + CODES[b].toLowerCase() + ".json";
  const supported = b => Number.isInteger(b) && b >= 0 && b < CODES.length;

  const books = {};
  function load(b) {
    const f = fileOf(b);
    if (!books[f]) {
      books[f] = fetch(base() + f).then(r => {
        if (r.status === 404) { const e = new Error("missing"); e.code = "missing"; throw e; }
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      });
      books[f].catch(() => { delete books[f]; });
    }
    return books[f];
  }

  // one verse -> [{w, xl, gl, x:[id, lemma, lemmaXl, gloss, strongNum], sense}]
  function wordsOf(d, idxs) {
    return String(idxs || "").split(" ").filter(Boolean).map(k => {
      const f = d.f[parseInt(k, 36)];
      return f ? { w: f[0], xl: f[1], gl: f[2], x: d.x[f[3]] || ["", "", "", "", 0], sense: f[4] || "" } : null;
    }).filter(Boolean);
  }
  async function verse(b, c, v) {
    if (!supported(b)) return null;
    const d = await load(b);
    const ch = d.c[c - 1];
    if (!ch || v < 1 || v > ch.length) return { lang: d.lang, words: [], title: [] };
    return { lang: d.lang, words: wordsOf(d, ch[v - 1]), title: v === 1 && d.t && d.t[String(c)] ? wordsOf(d, d.t[String(c)]) : [] };
  }

  // "first: beginning" (+ sense "beginning") -> "beginning" with "first" as the root meaning
  function meaning(x, sense) {
    let g = String(x[3] || "").replace(/^[\s:]+/, "");
    if (/^\[obj\.?\]$/i.test(g)) g = "marks the object of the verb (not translated)";   // Hebrew et
    const m = g.match(/^([^:]+):\s*(.+)$/);
    const main = sense || (m ? m[2].replace(/\//g, " / ") : g), root = m ? m[1] : (sense ? g : "");
    const a = main.toLowerCase(), z = root.toLowerCase();
    return { main, root: !z || z.includes(a) || a.includes(z) ? "" : root };   // "thus" + "thus(-ly)": one is enough
  }

  function rowHtml(w, i, he) {
    const mn = meaning(w.x, w.sense), num = w.x[4], id = num ? (he ? "H" : "G") + num : "";   // the Strong's number the dictionary opens
    const tag = num ? "button" : "div";
    return "<" + tag + (num ? ' type="button"' : "") + ' class="bw-row' + (num ? "" : " bw-part") + '" data-i="' + i + '"' +
      (num ? ' aria-label="' + esc(w.gl + ", " + w.xl + ", " + id + ". Open dictionary") + '"' : "") + ">" +
      '<span class="bw-top"><span class="bw-gl">' + esc(w.gl || "\u2014") + "</span>" +
      '<span class="bw-ow' + (he ? " heb" : "") + '" lang="' + (he ? "he" : "grc") + '"' + (he ? ' dir="rtl"' : "") + ">" + esc(w.w) + "</span></span>" +
      '<span class="bw-sub"><i class="bw-xl">' + esc(w.xl) + "</i>" + (id ? '<span class="bw-num">' + esc(id) + "</span>" : "") + "</span>" +
      (mn.main ? '<span class="bw-mean">' + esc(mn.main) + (mn.root ? '<span class="bw-root"> \u00b7 ' + esc(mn.root) + "</span>" : "") + "</span>" : "") +
      (num ? "" : '<span class="bw-note">' + (he ? "Part of the Hebrew word" : "Part of the phrase") + "</span>") +
      "</" + tag + ">";
  }

  function msg(el, html, retry) {
    el.innerHTML = '<h3>In this verse</h3><p class="bw-msg">' + html + "</p>" + (retry ? '<button type="button" class="ai-action-btn bw-retry">Try again</button>' : "") +
      '<p class="bw-credit">' + esc(CREDIT) + "</p>";
    const r = el.querySelector(".bw-retry"); if (r) r.onclick = retry;
  }

  /* Draw the section into el for {bookIdx, chapter, verseNum, bookName}. Hides el for books without data. */
  async function render(el, v) {
    if (!el) return;
    const b = +v.bookIdx, c = +v.chapter, n = +v.verseNum;
    if (!supported(b) || !/^\d+$/.test(String(v.verseNum)) || !c) { el.hidden = true; return; }
    el.hidden = false;
    const lang = b < 39 ? "Hebrew" : "Greek";
    el.innerHTML = '<h3>In this verse</h3><p class="bw-msg">Looking up the ' + lang + " words\u2026</p>";
    let r;
    try { r = await verse(b, c, n); }
    catch (e) {
      if (!el.isConnected) return;
      if (e && e.code === "missing") { msg(el, "The " + lang + " words for this book aren't available yet."); return; }
      if (navigator.onLine === false) { msg(el, "You're offline, and the " + lang + " words for " + esc(v.bookName || "this book") + " aren't saved on this phone yet. Open a verse here once while online and they'll be kept for offline.", () => render(el, v)); return; }
      msg(el, "Couldn't load the " + lang + " words. Check your connection and try again.", () => render(el, v));
      return;
    }
    if (!el.isConnected) return;
    if (!r || !r.words.length) { msg(el, "No " + lang + " words are listed for this verse."); return; }
    const he = r.lang === "he";
    const all = r.title.concat(r.words);
    const draw = full => {
      const head = '<h3>In this verse</h3><p class="bw-lead">' + (he ? "Hebrew" : "Greek") + " words in order \u00b7 tap one for its dictionary entry</p>";
      let html = "", i = 0;
      if (r.title.length) {
        html += '<div class="bw-label">Psalm title</div><div class="bw-list">' + r.title.map(w => rowHtml(w, i++, he)).join("") + "</div>" +
          '<div class="bw-label">Verse ' + n + "</div>";
      }
      const vw = full ? r.words : r.words.slice(0, FIRST);
      html += '<div class="bw-list">' + vw.map(w => rowHtml(w, i++, he)).join("") + "</div>";
      const left = r.words.length - vw.length;
      if (left > 0) html += '<button type="button" class="ai-action-btn bw-more">Show all ' + r.words.length + " words</button>";
      el.innerHTML = head + html + '<p class="bw-credit">' + esc(CREDIT) + "</p>";
      const more = el.querySelector(".bw-more"); if (more) more.onclick = () => draw(true);
      el.querySelectorAll("button.bw-row").forEach(btn => btn.onclick = () => openWord(all[+btn.dataset.i], v, he));
    };
    draw(r.words.length <= FIRST + 2);
  }

  /* The full dictionary card (BibleyStudyTools.wordCard), on its own screen; Back returns to the verse. */
  function openWord(w, v, he) {
    if (!w || !w.x[4]) return;
    const T = window.BibleyTen, ST = window.BibleyStudyTools, pre = he ? "H" : "G", id = pre + w.x[4];
    const ref = (v.bookName || "") + " " + v.chapter + ":" + v.verseNum;
    if (!T || !T.screen) return;
    let jumped = false;
    T.screen({ id: "bw-word", title: id + " \u00b7 " + (w.x[2] || w.xl), onClose: () => { if (!jumped) setTimeout(() => { try { C.openAi(); } catch (e) {} }, 60); },
      render(body) {
        const mn = meaning(w.x, w.sense);
        body.innerHTML = '<div class="bt-wrap bw-screen"><div class="fx-card bw-here"><div class="fx-eyebrow">Here in ' + esc(ref) + "</div>" +
          '<p class="bw-here-w"><span class="bw-ow' + (he ? " heb" : "") + '" lang="' + (he ? "he" : "grc") + '"' + (he ? ' dir="rtl"' : "") + ">" + esc(w.w) + "</span> <i>" + esc(w.xl) + "</i></p>" +
          '<p class="bw-here-g">\u201c' + esc(w.gl) + "\u201d" + (mn.main ? ' <span class="fx-muted">\u00b7 ' + esc(mn.main) + "</span>" : "") + "</p>" +
          '<p class="bw-credit">' + esc(CREDIT) + "</p></div><div class=\"bw-dict\"></div></div>";
        const el = body.querySelector(".bw-dict");
        if (ST && ST.wordCard) {
          ST.wordCard(el, pre, w.x[4], w.gl);
          el.addEventListener("click", e => { const b = e.target.closest(".st8-ref"); if (b) { jumped = true; setTimeout(() => T.closeAll(), 0); } }, true);
        } else el.innerHTML = '<div class="fx-card"><p class="fx-muted">The dictionary is still loading. Try again in a moment.</p></div>';
      } });
  }

  window.BibleyWords = { render, verse, supported, fileOf, CREDIT };
})();
