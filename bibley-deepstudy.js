/* bibley-deepstudy.js - Bibley 10.3.1 (2026-12-08): Deep study (window.BibleyDeepStudy).
   More > Deep study compares the original-language manuscripts with the English (KJV), side by side,
   verse by verse:
   - Old Testament: the Hebrew text (Open Scriptures Hebrew Bible / Westminster Leningrad Codex, CC BY 4.0),
     shown right to left, with a word-by-word breakdown: each Hebrew word, its transliteration, Strong's
     number, the English the KJV gives it, and a short meaning. Tap a word for the full Strong's card.
   - New Testament: the Greek text (Robinson-Pierpont Byzantine Textform 2018, public domain) the same way.
   - English: the King James Version with Strong's tags (eBible.org KJV2006, public domain), so every
     original word can be matched to the English word(s) it stands behind.
   Type a reference ("John 3:16", "Genesis 1", "Ps 23:1"), or step verse by verse with the arrows. A book or
   chapter reference lists its verses; tap one for the full comparison.
   Data (all lazy, kept offline by the service worker once opened): b3-heb-1..4.json, b3-grk-1..2.json,
   wd-1..11.json, wl-g/h-*.json via sx-index.json (the same files Word study and Bibley 3.0 use).
   Stored: "bibley_deepstudy_v1" {b, c, v} (last place; localStorage only). ASCII only in this file:
   Hebrew and Greek come from the data files, never literals here. */
(() => {
  "use strict";
  const T = window.BibleyTen, C = window.BibleyCore;
  if (!T || !C) return;
  const esc = T.esc;
  const BOOKS = C.BOOKS;
  const KEY = "bibley_deepstudy_v1";
  const IDX = {
    heb: [[0, 5, "b3-heb-1.json"], [6, 14, "b3-heb-2.json"], [15, 24, "b3-heb-3.json"], [25, 38, "b3-heb-4.json"]],
    grk: [[39, 50, "b3-grk-1.json"], [51, 65, "b3-grk-2.json"]]
  };
  const SRC = {
    H: { name: "Hebrew", text: "Westminster Leningrad Codex", short: "Hebrew \u00b7 WLC", note: "Read right to left." },
    G: { name: "Greek", text: "Byzantine Textform (Robinson-Pierpont 2018)", short: "Greek \u00b7 Byzantine 2018", note: "" }
  };

  /* ---------- data (lazy) ---------- */
  const getJSON = f => T.getJSON(f);
  async function sx() { return getJSON("sx-index.json"); }
  async function origBook(b) {
    const list = b < 39 ? IDX.heb : IDX.grk, e = list.find(x => b >= x[0] && b <= x[1]);
    if (!e) return null;
    const d = await getJSON(e[2]);
    return d[String(b)] || null;
  }
  async function kjvTagged(b) {
    const m = await sx(), e = (m.wd || []).find(x => b >= x[0] && b <= x[1]);
    if (!e) return null;
    const d = await getJSON(e[2]);
    return d[String(b)] || null;
  }
  async function lex(p, n) {   // -> [lemma, translit, pron, def, kjv renderings, derivation] or null
    const m = await sx(), list = (m.wl || {})[p.toLowerCase()] || [];
    let f = null;
    list.forEach(x => { if (n >= x[0]) f = x[1]; });
    if (!f) return null;
    const d = await getJSON(f);
    return d.e[String(n)] || null;
  }

  /* ---------- parsing ---------- */
  const stripPunct = w => String(w || "").replace(/^[\s.,;:!\u00b7\u00b6\u2014\u2013\u2019'"()-]+|[\s.,;:!\u00b7\u00b6\u2014\u2013\u2019'"()-]+$/g, "");
  function origWords(line) {   // "word|num word|num" -> [{w, n}]
    return String(line || "").split(/\s+/).map(t => {
      const i = t.lastIndexOf("|");
      if (i <= 0) return { w: t, n: 0 };
      const n = parseInt(t.slice(i + 1), 10);
      return { w: t.slice(0, i), n: isNaN(n) ? 0 : n };
    }).filter(x => stripPunct(x.w));
  }
  function kjvTags(line) {     // "The {book|976} ..." -> [{en, nums}]
    const out = [], re = /\{([^|}]+)\|([\d/]+)\}/g;
    let m;
    while ((m = re.exec(line || ""))) out.push({ en: m[1], nums: m[2].split("/").map(Number) });
    return out;
  }
  const kjvPlain = line => String(line || "").replace(/\{([^|}]+)\|[\d/]+\}/g, "$1");
  const enFor = (tags, n) => {
    const e = tags.filter(x => x.nums.indexOf(n) >= 0).map(x => x.en);
    return e.filter((x, i) => e.indexOf(x) === i);
  };
  function gloss(e) {
    if (!e) return "";
    return String(e[3] || "").replace(/[{}]/g, "").split(/[;,]/)[0].trim().slice(0, 60);
  }

  /* ---------- state ---------- */
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } };
  const save = r => { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) {} };
  let cur = load() || { b: 42, c: 1, v: 1 };   // John 1:1 on first open
  let tk = 0;

  const refName = (b, c, v) => T.bookName(b) + " " + c + (v ? ":" + v : "");
  function chapLen(tagged, orig, c) {
    const t = tagged && tagged[c - 1] ? tagged[c - 1].length : 0;
    const o = orig && orig[c - 1] ? orig[c - 1].length : 0;
    return Math.max(t, o);
  }

  /* ---------- screens ---------- */
  function open(o) {
    if (o && o.b != null) cur = { b: o.b, c: o.c || 1, v: o.v || 0 };
    T.screen({ id: "deepstudy", title: "Deep study", render: view });
  }

  function view(body, scr) {
    body.innerHTML = '<div class="bt-wrap ds-wrap">' +
      '<form class="ds-bar" role="search">' +
      '<button type="button" class="bt-hb ds-nav" data-nav="-1" aria-label="Previous">' + T.IC.left + "</button>" +
      '<input type="search" class="ds-ref" placeholder="John 3:16" aria-label="Verse reference" value="' + esc(refName(cur.b, cur.c, cur.v)) + '" enterkeyhint="go">' +
      '<button type="button" class="bt-hb ds-nav" data-nav="1" aria-label="Next">' + T.IC.right + "</button>" +
      "</form>" +
      '<div class="ds-body"><p class="bt-muted">Loading\u2026</p></div>' +
      '<p class="bt-credit">Hebrew: Open Scriptures Hebrew Bible / Westminster Leningrad Codex (CC BY 4.0). Greek: Robinson-Pierpont Byzantine Textform 2018 (public domain). English: King James Version with Strong\'s numbers (eBible.org KJV2006, public domain). The KJV follows the Textus Receptus in the New Testament, so a Greek word here can differ slightly from what the KJV translated.</p>' +
      "</div>";
    const inp = body.querySelector(".ds-ref");
    body.querySelector("form").onsubmit = e => {
      e.preventDefault();
      const r = T.parseRef(inp.value);
      if (!r) { T.toast("Try a reference like John 3:16 or Genesis 1"); return; }
      cur = { b: r.b, c: r.c, v: r.v || 0 };
      inp.blur();
      draw(body);
    };
    body.querySelectorAll(".ds-nav").forEach(btn => btn.onclick = () => step(body, +btn.dataset.nav));
    draw(body);
  }

  async function step(body, dir) {
    const my = ++tk;
    let { b, c, v } = cur;
    let tagged = null, orig = null;
    try { [tagged, orig] = await Promise.all([kjvTagged(b), origBook(b)]); } catch (e) {}
    if (my !== tk) return;
    const len = chapLen(tagged, orig, c);
    if (!v) v = dir > 0 ? 1 : Math.max(1, len);   // from a chapter overview: first / last verse
    else v += dir;
    if (v > len && len) { v = 1; c += 1; }
    if (v < 1) { if (c > 1) { c -= 1; v = 0; } else if (b > 0) { b -= 1; c = BOOKS[b][2]; v = 0; } else v = 1; }
    if (c > (BOOKS[b] ? BOOKS[b][2] : 1)) {
      if (b < 65) { b += 1; c = 1; v = 1; } else { b = 65; c = BOOKS[65][2]; v = 0; }
    }
    if (c < 1) { b = 0; c = 1; v = 1; }
    cur = { b, c, v };
    const inp = body.querySelector(".ds-ref");
    if (inp) inp.value = refName(b, c, v);
    draw(body);
  }

  async function draw(body) {
    const my = ++tk, box = body.querySelector(".ds-body");
    if (!box) return;
    save(cur);
    box.innerHTML = '<p class="bt-muted">Loading ' + esc(refName(cur.b, cur.c, cur.v)) + "\u2026</p>";
    let tagged = null, orig = null, err = "";
    try { [tagged, orig] = await Promise.all([kjvTagged(cur.b), origBook(cur.b)]); }
    catch (e) { err = e && e.message ? e.message : "the data files couldn't load"; }
    if (my !== tk || !box.isConnected) return;
    if (err) { box.innerHTML = T.empty(T.IC.lang, "Couldn't open the texts", err + ". Check your connection and try again."); return; }
    if (cur.v) verseView(box, tagged, orig);
    else chapterView(box, tagged, orig);
  }

  /* ---------- chapter overview ---------- */
  function chapterView(box, tagged, orig) {
    const { b, c } = cur, P = b < 39 ? "H" : "G", len = chapLen(tagged, orig, c);
    if (!len) { box.innerHTML = T.empty(T.IC.lang, "Nothing to show", "This chapter isn't in the texts Bibley has."); return; }
    let html = '<h3 class="ds-h">' + esc(refName(b, c, 0)) + ' \u00b7 ' + SRC[P].name + " and English</h3><div class=\"bt-list\">";
    for (let v = 1; v <= len; v++) {
      const kl = tagged && tagged[c - 1] ? kjvPlain(tagged[c - 1][v - 1]) : "";
      const ol = orig && orig[c - 1] ? orig[c - 1][v - 1] : "";
      const otxt = ol ? origWords(ol).map(x => x.w).join(" ") : "";
      html += '<button type="button" class="bt-item ds-vrow" data-v="' + v + '"><div class="bt-it-b">' +
        '<b>' + v + ". " + esc(kl || "(not in the KJV text)") + "</b>" +
        (otxt ? '<small class="ds-orig"' + (P === "H" ? ' dir="rtl" lang="he"' : ' lang="grc"') + ">" + esc(otxt) + "</small>" : "") +
        "</div></button>";
    }
    box.innerHTML = html + "</div>";
    box.querySelectorAll(".ds-vrow").forEach(btn => btn.onclick = () => openVerse(+btn.dataset.v));
  }

  function openVerse(v) {
    cur = Object.assign({}, cur, { v });
    save(cur);
    T.screen({
      id: "ds-verse", title: refName(cur.b, cur.c, v), render(body) {
        body.innerHTML = '<div class="bt-wrap ds-wrap"><div class="ds-body"><p class="bt-muted">Loading\u2026</p></div></div>';
        (async () => {
          const my = ++tk, box = body.querySelector(".ds-body");
          let tagged = null, orig = null, err = "";
          try { [tagged, orig] = await Promise.all([kjvTagged(cur.b), origBook(cur.b)]); }
          catch (e) { err = e && e.message ? e.message : "the data files couldn't load"; }
          if (my !== tk || !box.isConnected) return;
          if (err) { box.innerHTML = T.empty(T.IC.lang, "Couldn't open the texts", err); return; }
          verseView(box, tagged, orig);
        })();
      }
    });
  }

  /* ---------- the comparison ---------- */
  async function verseView(box, tagged, orig) {
    const my = tk, { b, c, v } = cur, P = b < 39 ? "H" : "G";
    const kline = tagged && tagged[c - 1] ? tagged[c - 1][v - 1] : null;
    const oline = orig && orig[c - 1] ? orig[c - 1][v - 1] : null;
    if (!kline && !oline) {
      box.innerHTML = T.empty(T.IC.lang, "Verse not found", "This verse may be numbered differently in the " + (P === "H" ? "Hebrew Bible" : "Greek New Testament") + ".");
      return;
    }
    const words = origWords(oline || ""), tags = kjvTags(kline || "");
    const nums = [];
    words.forEach(x => { if (x.n && nums.indexOf(x.n) < 0) nums.push(x.n); });
    const L = {};
    try { await Promise.all(nums.map(async n => { L[n] = await lex(P, n); })); } catch (e) {}
    if (my !== tk || !box.isConnected) return;

    const ref = refName(b, c, v);
    let html = '<div class="fx-card ds-card">' +
      '<div class="bt-card-h ds-sbs-head">' +
      '<span class="fx-eyebrow">' + T.IC.book + " English \u00b7 King James Version</span>" +
      '<span class="fx-eyebrow ds-colR">' + T.IC.lang + " " + esc(SRC[P].short) + "</span></div>" +
      '<div class="ds-sbs">' +
      '<p class="ds-kjv">' + (kline ? esc(kjvPlain(kline)) : "(not in the KJV text)") + "</p>" +
      (oline
        ? '<p class="ds-manuscript"' + (P === "H" ? ' dir="rtl" lang="he"' : ' lang="grc"') + ">" + esc(words.map(x => x.w).join(" ")) + "</p>"
        : '<p class="bt-muted">The ' + SRC[P].name + " text Bibley has doesn't include this verse (it may be numbered differently), so only the English is shown.</p>") +
      "</div>" +
      '<p class="ds-ref">' + esc(ref) + " \u00b7 " + esc(SRC[P].name + ": " + SRC[P].text) + (SRC[P].note ? " \u00b7 " + esc(SRC[P].note) : "") + "</p></div>";

    if (words.length) {
      html += '<h3 class="ds-h">Word by word</h3><div class="bt-list">';
      words.forEach((x, i) => {
        const w = stripPunct(x.w), e = x.n ? L[x.n] : null;
        const en = x.n ? enFor(tags, x.n) : [];
        const id = x.n ? P + x.n : "";
        html += '<button type="button" class="bt-item ds-word" data-i="' + i + '"' + (x.n ? "" : " disabled") + '><div class="bt-it-b">' +
          '<b><span class="ds-oword"' + (P === "H" ? ' dir="rtl" lang="he"' : ' lang="grc"') + ">" + esc(w) + "</span>" + (e ? ' <small class="ds-xlit">' + esc(e[1]) + "</small>" : "") + "</b>" +
          "<small>" + (en.length ? esc(en.join(" / ")) + " \u00b7 " : "") + (e ? esc(gloss(e)) : (x.n ? "Strong's " + id : "no Strong's number")) + "</small>" +
          '</div><div class="bt-it-r">' + esc(id) + "</div></button>";
      });
      box.innerHTML = html + "</div>";
      box.querySelectorAll(".ds-word").forEach(btn => btn.onclick = () => {
        const x = words[+btn.dataset.i];
        if (x && x.n) openWord(P, x.n, stripPunct(x.w));
      });
    } else box.innerHTML = html;
  }

  function openWord(P, n, word) {
    const e0 = P + n;
    T.screen({
      id: "ds-word", title: e0, render(body) {
        body.innerHTML = '<div class="bt-wrap bt-lexword"></div>';
        const el = body.querySelector(".bt-lexword"), ST = window.BibleyStudyTools;
        if (ST && ST.wordCard) {
          ST.wordCard(el, P, n, "");
          el.addEventListener("click", e => { const b = e.target.closest(".st8-ref"); if (b) setTimeout(() => T.closeAll(), 0); }, true);
        } else {
          (async () => {
            const e = await lex(P, n);
            el.innerHTML = '<div class="fx-card"><p class="bt-big">' + esc(word) + "</p><p>" + esc(e ? gloss(e) : "Not found in Strong's dictionary.") + "</p>" + (e && e[4] ? '<p class="bt-muted">KJV: ' + esc(e[4]) + "</p>" : "") + "</div>";
          })();
        }
      }
    });
  }

  T.addMenu({ k: "deepstudy", ic: T.IC.lang, label: "Deep study", go: () => open() });
  window.BibleyDeepStudy = { open };
})();
