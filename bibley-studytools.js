/* bibley-studytools.js - Bibley 8.0 study tools, layered on the reader through window.BibleyCore / window.BibleyFX.
   Tap a verse: Cross-refs, Fathers and Commentary are tiles in the verse actions grid (after Friends, 8.3.1).
   Word study is opened from Study (Verse tab of the Study panel) > Word study (KJV):
     Words       - word study (KJV): tap a word to see the Greek or Hebrew behind it, its Strong's number,
                   transliteration, definition, "appears N times" and the other verses that use it.
                   Other translations show "Open in KJV to study words".
     Cross-refs  - related verses (Treasury of Scripture Knowledge via OpenBible.info) with a preview; tap one to go there.
     Fathers     - what the Church Fathers and Aquinas (Summa) said about the verse: short excerpts with the author's
                   portrait; tap one to open that spot in the Church Fathers & Summa library. Respects the library
                   switches (bibley_fathers_v1 {fathers, summa}).
     Commentary  - Matthew Henry's Concise Commentary (and Jamieson-Fausset-Brown), opened at this verse's section.
   More (top bar) > Commentary opens the commentary for the chapter.
   Red letters: the words of Jesus in red. KJV: word by word (from the eBible KJV2006 \wj markup);
   other translations: whole verses only, and only where the King James verse is entirely His words.
   Settings > Reading > Study tools: switches for each (localStorage "bibley_study_v1"
   {words, xref, fathers, red, comm}, all on by default, synced like every bibley_ setting; event "bibley:study-prefs").
   Data (lazy, never precached; the service worker keeps what was opened): sx-index.json (which file holds which book),
   wd-N.json (KJV text with Strong's numbers), wl-g/h-N.json (Strong's dictionaries), wc-g/h-N.json (where each
   Strong's number is used), xr-N.json (cross-references), fv-N.json (verse -> Fathers/Summa passages, built from the
   Scripture references in the library texts), mh-N.json (Matthew Henry), jf-N.json (JFB), rl-kjv.json (red letters).
   API: window.BibleyStudyTools.{prefs, setPrefs, openWords(v), openXref(v), openFathers(v), openCommentary(b, c, v), icon}.
   ASCII only in this file. */
(() => {
  "use strict";
  if (window.BibleyStudyTools) return;
  const C = window.BibleyCore;
  if (!C) { console.warn("Bibley study tools: reader bridge missing"); return; }
  const { BOOKS } = C;
  const K = "bibley_study_v1", DEF = { words: true, xref: true, fathers: true, red: true, comm: true };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const FX = () => window.BibleyFX || null;
  const toast = m => { const f = FX(); if (f && f.ui && f.ui.toast) f.ui.toast(m); };
  const base = () => location.hostname === "appassets.androidplatform.net" ? "https://olivercraftboycompany-design.github.io/Bibley-/" : "";
  const refOf = (b, c, v, v2) => BOOKS[b] ? BOOKS[b][1] + " " + c + (v ? ":" + v + (v2 && v2 !== v ? "\u2013" + v2 : "") : "") : "";
  const sv = d => '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
  const IC = {
    words: sv('<path d="M4 19h4M6 19V7l-2.5 3M11 7h4.5a2.5 2.5 0 0 1 0 5H11zM11 12h5a3 3 0 0 1 0 6h-5zM11 7v11"/>'),
    xref: sv('<path d="M9.5 14.5l5-5M10.5 6.5l1.8-1.8a4 4 0 0 1 5.7 5.7l-1.8 1.8M13.5 17.5l-1.8 1.8a4 4 0 0 1-5.7-5.7l1.8-1.8"/>'),
    fathers: sv('<path d="M4 20.5h16M5.5 20.5V10M9.8 20.5V10M14.2 20.5V10M18.5 20.5V10M3.5 10h17L12 4z"/>'),
    comm: sv('<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6zM15 8h2.5M15 11h2.5"/>'),
    study: sv('<path d="M3 8.5l9-4.5 9 4.5-9 4.5z"/><path d="M7 10.5v4.5c1.4 1.4 3.2 2 5 2s3.6-.6 5-2v-4.5M21 8.5V14"/>')
  };

  /* ---------- settings ---------- */
  function prefs() { let p = {}; try { p = JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch (e) {} const o = {}; Object.keys(DEF).forEach(k => { o[k] = typeof p[k] === "boolean" ? p[k] : DEF[k]; }); return o; }
  function setPrefs(patch) { const p = Object.assign(prefs(), patch || {}); try { localStorage.setItem(K, JSON.stringify(p)); } catch (e) {} fire(); return p; }
  function fire() { try { window.dispatchEvent(new CustomEvent("bibley:study-prefs", { detail: prefs() })); } catch (e) {} }
  const cfa = () => { if (window.BibleyFathers && window.BibleyFathers.prefs) return window.BibleyFathers.prefs(); let p = {}; try { p = JSON.parse(localStorage.getItem("bibley_fathers_v1") || "{}") || {}; } catch (e) {} return { fathers: p.fathers !== false, summa: p.summa !== false }; };
  const fathersOn = () => prefs().fathers && (cfa().fathers || cfa().summa);

  /* ---------- data (lazy) ---------- */
  const files = {};
  function getJSON(f) {
    if (!files[f]) { files[f] = fetch(base() + f).then(r => { if (!r.ok) throw new Error(f + " " + r.status); return r.json(); }); files[f].catch(() => { delete files[f]; }); }
    return files[f];
  }
  const idx = () => getJSON("sx-index.json");
  async function bookData(fam, b) {
    const m = await idx(); const e = (m[fam] || []).find(x => b >= x[0] && b <= x[1]);
    if (!e) return null; const d = await getJSON(e[2]); return d[String(b)] || null;
  }
  async function numFile(kind, pre, n) {
    const m = await idx(); const list = (m[kind] || {})[pre] || []; let f = null;
    list.forEach(x => { if (n >= x[0]) f = x[1]; });
    if (!f) return null; const d = await getJSON(f); return d.e[String(n)] || null;
  }
  // KJV verse text for previews (and the reader's own translation when it is an offline JSON Bible)
  async function verseText(version, b, c, v) {
    try { const ch = await C.getChapter(version, b, c); const x = ch && ch.find(y => String(y.verse) === String(v)); return x ? String(x.text).replace(/\u00b6\s*/g, "") : ""; } catch (e) { return ""; }
  }
  const previewVersion = ver => (C.jsonBibles && C.jsonBibles[ver]) ? ver : "kjv";

  /* ---------- small UI helpers ---------- */
  function sheet(title, render) { const f = FX(); if (!f || !f.ui) { toast("Still loading"); return; } f.ui.openSheet("study", title, body => { body.classList.add("st8-body"); render(body); }); }
  const isOpenSheet = () => { const f = FX(); return !!(f && f.ui && f.ui.isOpen && f.ui.isOpen("study")); };
  function jump(b, c, v, v2) {
    const f = FX(); const verses = v2 && v2 > v ? Array.from({ length: Math.min(v2 - v + 1, 40) }, (_, i) => v + i) : null;
    if (f && f.jumpToVerse) f.jumpToVerse(b, c, v, verses); else C.goTo(b, c);
  }
  const loading = t => '<div class="st8-load">' + esc(t || "Opening\u2026") + "</div>";
  const failed = (el, retry) => { el.innerHTML = '<div class="fx-card st8-c"><p class="fx-muted">Couldn\'t load this. Check your connection and try again.</p><button type="button" class="fx-btn small" data-retry>Try again</button></div>'; const r = el.querySelector("[data-retry]"); if (r) r.onclick = retry; };
  const credit = html => '<p class="st8-credit">' + html + "</p>";
  const vid2ref = n => ({ b: Math.floor(n / 1e6) - 1, c: Math.floor(n / 1e3) % 1e3, v: n % 1e3 });

  /* =====================================================================
     1. Word study (KJV with Strong's numbers)
     ===================================================================== */
  const TAG = /\{([^|}]*)\|([^}]*)\}/g;
  const greekXlit = s => String(s || "").normalize("NFD").replace(/\u0301/g, "").normalize("NFC");
  function openWords(v) {
    const p = prefs(); if (!p.words) { toast("Word study is turned off in Settings"); return; }
    const title = refOf(v.bookIdx, v.chapter, v.verseNum) + " \u00b7 Word study";
    if (String(v.version || "").toLowerCase() !== "kjv") {
      sheet(title, body => {
        body.innerHTML = '<div class="fx-card st8-c st8-hint"><div class="st8-hic">' + IC.words + '</div><p><b>Open in KJV to study words</b></p><p class="fx-muted">Word study uses the King James Version, where every word is linked to the Greek or Hebrew word behind it (Strong\'s numbers).</p><button type="button" class="fx-btn primary" data-kjv>Open in KJV</button></div>';
        body.querySelector("[data-kjv]").onclick = () => {
          const sel = document.getElementById("versionSelect");
          const f = FX(); if (f && f.ui) f.ui.closeSheet();
          if (sel && [...sel.options].some(o => o.value === "kjv")) { sel.value = "kjv"; sel.dispatchEvent(new Event("change", { bubbles: true })); setTimeout(() => jump(v.bookIdx, v.chapter, v.verseNum), 350); toast("Reading the KJV. Tap the verse, then Study > Word study"); }
        };
      });
      return;
    }
    sheet(title, body => {
      body.innerHTML = loading();
      const draw = () => bookData("wd", v.bookIdx).then(bk => {
        const raw = bk && bk[v.chapter - 1] && bk[v.chapter - 1][v.verseNum - 1];
        if (raw == null) { body.innerHTML = '<div class="fx-card st8-c"><p class="fx-muted">No word data for this verse.</p></div>'; return; }
        const pre = v.bookIdx < 39 ? "H" : "G";
        let html = "", last = 0, m; TAG.lastIndex = 0;
        while ((m = TAG.exec(raw))) {
          html += esc(raw.slice(last, m.index));
          html += '<button type="button" class="st8-w" data-s="' + esc(m[2]) + '" data-t="' + esc(m[1]) + '">' + esc(m[1]) + "</button>";
          last = m.index + m[0].length;
        }
        html += esc(raw.slice(last));
        body.innerHTML = '<div class="st8-eyebrow">KJV \u00b7 tap a word</div><div class="st8-wverse">' + html + '</div><div class="st8-wres"><p class="fx-muted st8-tip">Tap an underlined word to see the ' + (pre === "H" ? "Hebrew" : "Greek") + " word behind it.</p></div>" +
          credit("KJV with Strong's numbers: eBible.org KJV2006 (public domain). Dictionaries: Strong's Exhaustive Concordance (1890, public domain), JSON by Open Scriptures (CC BY-SA).");
        const res = body.querySelector(".st8-wres");
        body.querySelectorAll(".st8-w").forEach(btn => btn.onclick = () => {
          body.querySelectorAll(".st8-w.on").forEach(x => x.classList.remove("on")); btn.classList.add("on");
          showWord(res, pre, btn.dataset.s.split("/"), btn.dataset.t, v);
        });
      }).catch(() => failed(body, draw));
      draw();
    });
  }
  async function showWord(el, pre, nums, word, v) {
    el.innerHTML = loading("Looking it up\u2026");
    try {
      const parts = await Promise.all(nums.map(async n => ({ n, lex: await numFile("wl", pre.toLowerCase(), +n), conc: await numFile("wc", pre.toLowerCase(), +n) })));
      if (!el.isConnected) return;
      el.innerHTML = parts.map((x, i) => wordCard(pre, x, word, i)).join("");
      parts.forEach((x, i) => wireConc(el.querySelector('[data-conc="' + i + '"]'), x, v));
    } catch (e) { if (el.isConnected) failed(el, () => showWord(el, pre, nums, word, v)); }
  }
  function wordCard(pre, x, word, i) {
    const L = x.lex, id = pre + x.n;
    if (!L) return '<div class="fx-card st8-c"><p>' + esc(id) + ' isn\'t in the dictionary.</p></div>';
    const [lemma, xl, pron, def, kjv, der] = L;
    const tr = pre === "G" ? greekXlit(xl) : xl;
    const cnt = x.conc ? x.conc[0] : 0, verses = x.conc ? x.conc[1].split(",").length : 0;
    return '<div class="fx-card st8-word" data-word="' + esc(id) + '"><div class="st8-wtop"><span class="st8-lemma' + (pre === "H" ? " heb" : "") + '" lang="' + (pre === "H" ? "he" : "grc") + '"' + (pre === "H" ? ' dir="rtl"' : "") + ">" + esc(lemma) + '</span><span class="st8-num">' + esc(id) + "</span></div>" +
      '<div class="st8-xl"><b>' + esc(tr) + "</b>" + (pron ? ' <span class="fx-muted">(' + esc(pron) + ")</span>" : "") + '<span class="fx-muted"> \u00b7 ' + (pre === "H" ? "Hebrew" : "Greek") + (word ? " for \u201c" + esc(word) + "\u201d" : "") + "</span></div>" +
      (def ? '<p class="st8-def">' + esc(def.replace(/^[\s;,:]+/, "")) + "</p>" : "") +
      (kjv ? '<p class="st8-kv"><span>KJV renders it</span> ' + esc(kjv) + "</p>" : "") +
      (der ? '<p class="st8-der fx-muted">' + esc(der) + "</p>" : "") +
      '<div class="st8-count">' + (cnt ? "Appears <b>" + cnt + "</b> time" + (cnt === 1 ? "" : "s") + " in " + verses + " verse" + (verses === 1 ? "" : "s") + " of the KJV" : "Not found elsewhere in the KJV") + "</div>" +
      '<div class="st8-conc" data-conc="' + i + '"></div></div>';
  }
  function wireConc(box, x, v) {
    if (!box || !x.conc) return;
    let prev = 0; const ids = x.conc[1].split(",").map(s => (prev += parseInt(s, 36)));
    const here = (v.bookIdx + 1) * 1e6 + v.chapter * 1e3 + v.verseNum;
    const list = ids.filter(n => n !== here);
    let shown = 0;
    const more = async () => {
      const take = list.slice(shown, shown + 25); shown += take.length;
      const btn = box.querySelector(".st8-more"); if (btn) btn.remove();
      const rows = take.map(n => { const r = vid2ref(n); return '<button type="button" class="st8-ref" data-b="' + r.b + '" data-c="' + r.c + '" data-v="' + r.v + '"><b>' + esc(refOf(r.b, r.c, r.v)) + '</b><span class="st8-pv">\u2026</span></button>'; }).join("");
      box.insertAdjacentHTML("beforeend", rows);
      if (shown < list.length) box.insertAdjacentHTML("beforeend", '<button type="button" class="fx-btn small st8-more">Show more (' + (list.length - shown) + " left)</button>");
      wireRefs(box);
      const m = box.querySelector(".st8-more"); if (m) m.onclick = more;
      const els = [...box.querySelectorAll(".st8-ref")].slice(-take.length);
      for (const elx of els) { const t = await verseText("kjv", +elx.dataset.b, +elx.dataset.c, +elx.dataset.v); const pv = elx.querySelector(".st8-pv"); if (pv) pv.textContent = t || ""; }
    };
    if (list.length) { box.insertAdjacentHTML("beforeend", '<div class="st8-eyebrow">Other verses</div>'); more(); }
  }
  function wireRefs(root) {
    root.querySelectorAll(".st8-ref:not([data-w])").forEach(b => { b.dataset.w = "1"; b.onclick = () => jump(+b.dataset.b, +b.dataset.c, +b.dataset.v, b.dataset.v2 ? +b.dataset.v2 : 0); });
  }

  /* =====================================================================
     2. Cross-references (Treasury of Scripture Knowledge via OpenBible.info)
     ===================================================================== */
  function parseXr(s) {
    // "b.c.v", "b.c.v-v2", "b.c.v-c2.v2", "b.c.v-b2.c2.v2"
    const [a, z] = s.split("-"); const [b, c, v] = a.split(".").map(Number);
    let v2 = 0; if (z) { const q = z.split(".").map(Number); if (q.length === 1) v2 = q[0]; else if (q.length === 2 && q[0] === c) v2 = q[1]; else if (q.length === 2) v2 = -1; else v2 = -1; }
    return { b, c, v, v2, label: z ? (v2 > 0 ? refOf(b, c, v, v2) : refOf(b, c, v) + "\u2013" + (z.split(".").length === 2 ? z.replace(".", ":") : (BOOKS[+z.split(".")[0]] ? BOOKS[+z.split(".")[0]][1] + " " + z.split(".").slice(1).join(":") : z))) : refOf(b, c, v) };
  }
  function openXref(v) {
    if (!prefs().xref) { toast("Cross-references are turned off in Settings"); return; }
    const ver = previewVersion(v.version);
    sheet(refOf(v.bookIdx, v.chapter, v.verseNum) + " \u00b7 Cross-references", body => {
      body.innerHTML = loading();
      const draw = () => bookData("xr", v.bookIdx).then(async bk => {
        const s = bk && bk[v.chapter + "." + v.verseNum];
        if (!s) { body.innerHTML = '<div class="fx-card st8-c"><p class="fx-muted">No cross-references for this verse.</p></div>' + xrCredit(); return; }
        const items = s.split(" ").map(parseXr).filter(x => BOOKS[x.b]);
        body.innerHTML = '<div class="st8-eyebrow">' + items.length + " related verse" + (items.length === 1 ? "" : "s") + " \u00b7 most relevant first</div>" +
          '<div class="st8-xlist">' + items.map(x => '<button type="button" class="st8-ref st8-xr" data-b="' + x.b + '" data-c="' + x.c + '" data-v="' + x.v + '"' + (x.v2 > 0 ? ' data-v2="' + x.v2 + '"' : "") + "><b>" + esc(x.label) + '</b><span class="st8-pv">\u2026</span></button>').join("") + "</div>" + xrCredit(ver);
        wireRefs(body);
        for (const el of body.querySelectorAll(".st8-xr")) {
          const b = +el.dataset.b, c = +el.dataset.c, v1 = +el.dataset.v, v2 = +(el.dataset.v2 || 0);
          let t = await verseText(ver, b, c, v1);
          if (v2 > v1) { for (let n = v1 + 1; n <= Math.min(v2, v1 + 2); n++) t += " " + (await verseText(ver, b, c, n)); if (v2 > v1 + 2) t += " \u2026"; }
          const pv = el.querySelector(".st8-pv"); if (pv) pv.textContent = t || "";
          if (!el.isConnected) break;
        }
      }).catch(() => failed(body, draw));
      draw();
    });
  }
  const xrCredit = ver => credit("Cross-references: OpenBible.info (CC BY), drawn from the Treasury of Scripture Knowledge and ranked by readers' votes." + (ver ? " Previews: " + esc(C.versionName ? C.versionName(ver) : ver.toUpperCase()) + "." : ""));

  /* =====================================================================
     3. Fathers on this verse (Church Fathers + Summa, from their Scripture references; 8.3: Catena Aurea first on Gospel verses)
     ===================================================================== */
  let CFX = null;
  const cfIndex = () => CFX ? Promise.resolve(CFX) : getJSON("cf-index.json").then(d => (CFX = d));
  const stIndex = () => getJSON("st-index.json");
  // 8.3: Catena Aurea (Aquinas) on the Gospels: ca-index.json maps book -> [[c1, c2, "cat-xx-N.json"], ...];
  // a cat file is {p: [[sec, "c:v1-v2", [[para, nameIdx, excerpt], ...]], ...], v: {"c.v": [passage, ...]}}. Follows the Summa switch.
  const caIndex = () => getJSON("ca-index.json");
  async function catenaFor(b, c, v) {
    if (b < 39 || b > 42 || !cfa().summa) return null;
    const ix = await caIndex(); const e = ((ix.fv || {})[String(b)] || []).find(x => c >= x[0] && c <= x[1]);
    if (!e) return null; const d = await getJSON(e[2]); const ps = (d.v || {})[c + "." + v] || [];
    if (!ps.length) return null;
    const w = ix.w[b - 39];
    return { ix, w, ps: ps.map(i => d.p[i]) };
  }
  const CAT_SHOW = 8;
  function catenaHtml(cat) {
    if (!cat) return "";
    const items = []; cat.ps.forEach(P => P[2].forEach(x => items.push([P, x])));
    const card = ([P, x], i) => {
      const nm = cat.ix.n[x[1]] || ["Catena Aurea", "fp-aquinas.jpg"];
      return '<button type="button" class="st8-fa st8-cat" data-k="c" data-w="' + esc(cat.w.id) + '" data-s="' + P[0] + '" data-p="' + x[0] + '"' + (i >= CAT_SHOW ? " hidden" : "") + '><img class="st8-pt" src="' + esc(base() + nm[1]) + '" alt="" loading="lazy" width="44" height="44"><span class="st8-fat"><b>' + esc(nm[0]) + "</b><small>Catena Aurea \u00b7 " + esc(cat.w.g + " " + P[1]) + '</small><span class="st8-ex">' + esc(x[2]) + "</span></span></button>";
    };
    const fathers = new Set(items.map(([, x]) => x[1])).size;
    return '<div class="st8-eyebrow st8-cath">Catena Aurea (Aquinas)</div><p class="fx-muted st8-note">' + items.length + " excerpt" + (items.length === 1 ? "" : "s") + " from " + fathers + (fathers === 1 ? " writer" : " writers") + ", gathered by St. Thomas Aquinas on this passage.</p>" +
      '<div class="st8-falist st8-catlist">' + items.map(card).join("") + "</div>" +
      (items.length > CAT_SHOW ? '<button type="button" class="fx-btn small st8-more st8-catmore">Show all ' + items.length + " excerpts</button>" : "") +
      credit("Catena Aurea: St. Thomas Aquinas, Oxford translation edited by J.H. Newman (1841\u20131845), public domain; text via isidore.co.");
  }
  function openFathers(v) {
    if (!fathersOn()) { toast("Fathers on this verse is turned off in Settings"); return; }
    sheet(refOf(v.bookIdx, v.chapter, v.verseNum) + " \u00b7 Fathers", body => {
      body.innerHTML = loading();
      const draw = () => Promise.all([bookData("fv", v.bookIdx), cfIndex(), stIndex(), catenaFor(v.bookIdx, v.chapter, v.verseNum).catch(() => null)]).then(([bk, cf, st, cat]) => {
        const lib = cfa();
        let list = (bk && bk[v.chapter + "." + v.verseNum]) || [];
        const more = typeof list[list.length - 1] === "number" ? list[list.length - 1] : 0;
        list = list.filter(x => Array.isArray(x) && (x[0] === "f" ? lib.fathers : lib.summa));
        const works = {}; cf.fathers.forEach(f => f.w.forEach(w => { works[w.id] = { w, f }; }));
        const off = !lib.fathers ? "Church Fathers are turned off in Settings, so only the Summa is searched." : !lib.summa ? "The Summa is turned off in Settings, so the Summa and the Catena Aurea are hidden and only the Church Fathers are searched." : "";
        const catH = catenaHtml(cat);
        if (!list.length && !catH) { body.innerHTML = '<div class="fx-card st8-c"><p>No passage in the library quotes ' + esc(refOf(v.bookIdx, v.chapter, v.verseNum)) + ' by reference.</p><p class="fx-muted">Bibley looks for places where a father or Aquinas cites this exact verse. Try a nearby verse, or the Commentary.</p>' + (off ? '<p class="fx-muted">' + esc(off) + "</p>" : "") + "</div>"; return; }
        const card = x => {
          if (x[0] === "f") {
            const o = works[x[1]]; if (!o) return "";
            const sec = o.w.s[x[2]], grp = sec && sec.length > 1 ? o.w.g[sec[1]] + " \u00b7 " : "";
            return '<button type="button" class="st8-fa" data-k="f" data-w="' + esc(x[1]) + '" data-s="' + x[2] + '" data-p="' + x[3] + '"><img class="st8-pt" src="' + esc(base() + o.f.img) + '" alt="" loading="lazy" width="44" height="44"><span class="st8-fat"><b>' + esc(o.f.n) + "</b><small>" + esc(o.w.t) + (sec ? " \u00b7 " + esc(grp + sec[0]) : "") + '</small><span class="st8-ex">' + esc(x[4]) + "</span></span></button>";
          }
          const P = st.parts.find(p => p.id === x[1]); const Q = P && P.q.find(q => String(q[0]) === String(x[2]));
          return '<button type="button" class="st8-fa" data-k="s" data-part="' + esc(x[1]) + '" data-q="' + esc(x[2]) + '" data-a="' + x[3] + '" data-p="' + x[4] + '"><img class="st8-pt" src="' + esc(base() + "fp-aquinas.jpg") + '" alt="" loading="lazy" width="44" height="44"><span class="st8-fat"><b>Thomas Aquinas</b><small>Summa ' + esc(x[1]) + ", Q. " + esc(x[2]) + ", Art. " + esc(x[3]) + (Q && Q[2][x[3] - 1] ? " \u00b7 " + esc(Q[2][x[3] - 1]) : "") + '</small><span class="st8-ex">' + esc(x[5]) + "</span></span></button>";
        };
        body.innerHTML = catH + (!list.length ? "" : '<div class="st8-eyebrow' + (catH ? " st8-sec2" : "") + '">' + list.length + (more > list.length ? " of " + more : "") + " passage" + (list.length === 1 ? "" : "s") + " citing this verse</div>" +
          (v.bookIdx === 18 ? '<p class="fx-muted st8-note">Some writers number the Psalms by the old Greek and Latin Psalter, so a citation can be one psalm or verse off.</p>' : "") +
          (off ? '<p class="fx-muted st8-note">' + esc(off) + "</p>" : "") +
          '<div class="st8-falist">' + list.map(card).join("") + "</div>" +
          credit("Historic writings, not Scripture. Church Fathers: Ante-Nicene and Nicene &amp; Post-Nicene Fathers (1885\u20131900, public domain). Summa Theologica: 1920 English Dominican translation (public domain). Texts via New Advent and CCEL. Excerpts are the sentences around each place the verse is cited."));
        const cm = body.querySelector(".st8-catmore"); if (cm) cm.onclick = () => { body.querySelectorAll(".st8-cat[hidden]").forEach(x => { x.hidden = false; }); cm.remove(); };
        body.querySelectorAll(".st8-fa").forEach(el => el.onclick = () => {
          const BF = window.BibleyFathers; if (!BF) { toast("The library is still loading"); return; }
          const f = FX(); if (f && f.ui) f.ui.closeSheet();
          const para = +el.dataset.p;
          setTimeout(() => {
            if (el.dataset.k === "f" || el.dataset.k === "c") BF.openWork(el.dataset.w, +el.dataset.s, para);
            else BF.openSumma(el.dataset.part, el.dataset.q, +el.dataset.a, para);
          }, 320);
        });
      }).catch(() => failed(body, draw));
      draw();
    });
  }

  /* =====================================================================
     4. Commentaries (Matthew Henry Concise; Jamieson-Fausset-Brown)
     ===================================================================== */
  const COMM = {
    mh: { n: "Matthew Henry", full: "Matthew Henry's Concise Commentary", cr: "Matthew Henry's Concise Commentary on the Whole Bible (1706\u20131721, public domain), from the CCEL text via the CrossWire SWORD module MHCC." },
    jf: { n: "JFB", full: "Jamieson, Fausset & Brown", cr: "Jamieson, Fausset and Brown, Commentary Critical and Explanatory on the Whole Bible (1871, public domain), via the CrossWire SWORD module JFB." }
  };
  let commSrc = "mh";
  function openCommentary(b, c, v) {
    if (!prefs().comm) { toast("Commentaries are turned off in Settings"); return; }
    if (!BOOKS[b]) return;
    sheet(refOf(b, c) + " \u00b7 Commentary", body => drawComm(body, b, c, v || 0));
  }
  function drawComm(body, b, c, v) {
    const f = FX(); const t = document.querySelector(".fx-sheet .fx-sheet-title"); if (t && f && f.ui.isOpen("study")) t.textContent = refOf(b, c) + " \u00b7 Commentary";
    body.innerHTML = '<div class="fx-tabs st8-ctabs">' + Object.keys(COMM).map(k => '<button type="button" class="fx-tab' + (k === commSrc ? " on" : "") + '" data-src="' + k + '">' + esc(COMM[k].full) + "</button>").join("") + '</div><div class="st8-cbody">' + loading() + "</div>" +
      '<div class="st8-cnav"><button type="button" class="fx-btn small" data-to="-1"' + (b === 0 && c === 1 ? " disabled" : "") + '>\u2039 Previous</button><span>' + esc(refOf(b, c)) + '</span><button type="button" class="fx-btn small" data-to="1"' + (b === BOOKS.length - 1 && c === BOOKS[b][2] ? " disabled" : "") + ">Next \u203a</button></div>";
    body.querySelectorAll("[data-src]").forEach(x => x.onclick = () => { commSrc = x.dataset.src; drawComm(body, b, c, v); });
    body.querySelectorAll("[data-to]").forEach(x => x.onclick = () => {
      let nb = b, nc = c + (+x.dataset.to);
      if (nc < 1) { nb--; if (nb < 0) return; nc = BOOKS[nb][2]; } else if (nc > BOOKS[b][2]) { nb++; if (nb >= BOOKS.length) return; nc = 1; }
      drawComm(body, nb, nc, 0); body.scrollTop = 0;
    });
    const out = body.querySelector(".st8-cbody");
    const run = () => bookData(commSrc, b).then(bk => {
      if (!out.isConnected) return;
      const ch = bk && bk[String(c)], S = COMM[commSrc];
      let html = "";
      if (c === 1 && bk && bk.i && bk.i.length) html += '<div class="fx-card st8-intro"><div class="st8-eyebrow">About ' + esc(BOOKS[b][1]) + "</div>" + bk.i.map(p => "<p>" + esc(p) + "</p>").join("") + "</div>";
      if (!ch) html += '<div class="fx-card st8-c"><p class="fx-muted">' + esc(S.full) + " has no separate notes on " + esc(refOf(b, c)) + (commSrc === "mh" ? "; it covers this chapter together with the chapters around it." : ".") + "</p></div>";
      else {
        if (ch.o && ch.o.length) html += '<div class="fx-card st8-outline"><div class="st8-eyebrow">Chapter outline</div>' + ch.o.map(o => '<div class="st8-orow"><span>' + esc(o[0]) + "</span>" + (o[1] ? "<b>" + esc(o[1]) + "</b>" : "") + "</div>").join("") + "</div>";
        html += ch.s.map((s, i) => {
          const head = s[2] || (s[0] === 0 ? "Introduction" : "Verse " + s[0] + (s[1] > s[0] ? "\u2013" + s[1] : ""));
          return '<section class="st8-sec" data-i="' + i + '" data-v1="' + s[0] + '" data-v2="' + s[1] + '"><h4><button type="button" class="st8-sref" data-v="' + Math.max(1, s[0]) + '">' + esc(head) + "</button></h4>" +
            s[3].map(p => Array.isArray(p) ? (p[0] === "h" ? '<h5 class="st8-sh">' + esc(p[1]) + "</h5>" : "<p><b>" + esc(p[0]) + "</b> " + esc(p[1]) + "</p>") : "<p>" + esc(p) + "</p>").join("") + "</section>";
        }).join("");
      }
      out.innerHTML = html + credit(esc(S.cr));
      out.querySelectorAll(".st8-sref").forEach(x => x.onclick = () => jump(b, c, +x.dataset.v));
      if (v && ch) {
        // the section that covers this verse (the last one starting at or before it)
        let pick = null; out.querySelectorAll(".st8-sec").forEach(s => { if (+s.dataset.v1 <= v && +s.dataset.v1 > 0) pick = s; });
        if (pick) { pick.classList.add("st8-here"); requestAnimationFrame(() => { const sb = body.closest(".fx-sheet-body") || body; sb.scrollTop = Math.max(0, sb.scrollTop + pick.getBoundingClientRect().top - sb.getBoundingClientRect().top - 8); }); setTimeout(() => pick.classList.remove("st8-here"), 2600); }
      }
    }).catch(() => failed(out, run));
    run();
  }

  /* =====================================================================
     5. Red letters (words of Jesus)
     ===================================================================== */
  let RL = null, rlLoading = null;
  const WORD = /[\p{L}\p{N}]+(?:['\u2019\u02bc-][\p{L}\p{N}]+)*/gu;
  const GOSPEL_ETC = b => b >= 39 && b <= 65;   // Matthew..Revelation (Acts 1, 1 Cor 11, Rev 1-3 also carry His words)
  function loadRL() { if (RL) return Promise.resolve(RL); if (!rlLoading) rlLoading = getJSON("rl-kjv.json").then(d => (RL = d)).catch(e => { rlLoading = null; throw e; }); return rlLoading; }
  function clearRed(k) {
    document.querySelectorAll('.pane[data-pane="' + k + '"] .verses-text span.st8-wjv').forEach(s => s.classList.remove("st8-wjv"));
    document.querySelectorAll('.pane[data-pane="' + k + '"] .verses-text b.st8-wj').forEach(el => { const t = document.createTextNode(el.textContent); el.replaceWith(t); });
    document.querySelectorAll('.pane[data-pane="' + k + '"] .verses-text span[data-verse]').forEach(s => s.normalize());
  }
  function paintRed(k) {
    const p = C.panes[k]; if (!p) return;
    clearRed(k);
    if (!prefs().red || !GOSPEL_ETC(p.bookIdx)) return;
    loadRL().then(rl => {
      const cur = C.panes[k]; if (cur.bookIdx !== p.bookIdx || cur.chapter !== p.chapter || cur.version !== p.version) return;
      const kjv = String(p.version).toLowerCase() === "kjv", cmp = C.isCompare && C.isCompare();
      document.querySelectorAll('.pane[data-pane="' + k + '"] .verses-text span[data-verse]').forEach(span => {
        const r = rl[p.bookIdx + "." + p.chapter + "." + span.dataset.verse]; if (!r) return;
        const total = r[0], ranges = []; for (let i = 1; i < r.length; i += 2) ranges.push([r[i], r[i + 1]]);
        const whole = ranges.length === 1 && ranges[0][0] === 0 && ranges[0][1] >= total;
        if (whole) { span.classList.add("st8-wjv"); return; }
        // part of the verse: word by word, KJV only (and not while Compare marks the differences)
        if (!kjv || cmp) return;
        wrapWords(span, total, ranges);
      });
    }).catch(() => {});
  }
  function wrapWords(span, total, ranges) {
    const tns = Array.from(span.childNodes).filter(n => n.nodeType === 3);
    if (tns.length !== 1) return;
    const tn = tns[0], text = tn.textContent;
    const words = []; let m; WORD.lastIndex = 0;
    while ((m = WORD.exec(text))) words.push([m.index, m.index + m[0].length]);
    if (words.length !== total) return;   // not the same wording: leave it plain rather than guess
    const frag = document.createDocumentFragment(); let pos = 0;
    ranges.forEach(([s, e]) => {
      if (s >= e || !words[s] || !words[e - 1]) return;
      let a = words[s][0], z = words[e - 1][1];
      const tail = /^[^\s\p{L}\p{N}]*/u.exec(text.slice(z))[0]; z += tail.length;   // keep the closing punctuation with the words
      if (a < pos) a = pos;
      let before = text.slice(pos, a);
      if (a > 0 && /[,.;:?!]/.test(text[a - 1]) && (a === pos ? !/\s$/.test(frag.textContent || "") : true)) before += " ";   // the bundled KJV drops the space where His words begin ("said,It")
      if (before) frag.appendChild(document.createTextNode(before));
      const el = document.createElement("b"); el.className = "st8-wj"; el.textContent = text.slice(a, z); frag.appendChild(el);
      pos = z;
    });
    if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
    span.replaceChild(frag, tn);
  }
  const paintAll = () => ["a", "b"].forEach(k => { if (k === "b" && !(C.isCompare && C.isCompare())) return; paintRed(k); });
  document.addEventListener("bibley:chapter", e => { const d = e.detail || {}; if (d.pane) setTimeout(() => paintRed(d.pane), 0); });
  document.addEventListener("bibley:compare", () => setTimeout(paintAll, 30));

  /* =====================================================================
     Verse actions: Cross-refs, Fathers and Commentary as tiles in the verse bar's
     action grid, after Friends (8.3.1; the 8.0 "Study tools" pill row and its Words chip are gone).
     Word study is still reachable from Study (the Verse tab of the Study panel) > Word study (KJV).
     ===================================================================== */
  const TILES = [["xref", "Cross-refs"], ["fathers", "Fathers"], ["comm", "Commentary"]];
  function current() { const f = FX(); const t = f && f.selection ? f.selection() : null; if (!t) return null; const p = C.panes[t.paneKey || "a"] || C.panes.a; return Object.assign({}, t, { version: t.version || p.version }); }
  function placeTiles(acts) {
    // keep the three tiles last, in order, after anything else (Friends) added to the grid
    const mine = TILES.map(([k]) => acts.querySelector('.fx-act[data-st="' + k + '"]')).filter(Boolean);
    const kids = [...acts.children], tail = kids.slice(kids.length - mine.length);
    if (mine.some((el, i) => tail[i] !== el)) mine.forEach(el => acts.appendChild(el));
  }
  function ensureTiles() {
    const bar = document.querySelector(".fx-selbar"); if (!bar) return;
    const acts = bar.querySelector(".fx-selbar-acts"); if (!acts) return;
    if (!acts.querySelector(".fx-act[data-st]")) {
      TILES.forEach(([k, l]) => {
        const b = document.createElement("button"); b.type = "button"; b.className = "fx-act st8-act"; b.dataset.st = k;
        b.innerHTML = '<span class="e">' + IC[k] + "</span><i>" + l + "</i>";
        b.onclick = () => {
          const t = current(); if (!t) return;
          const v = { bookIdx: t.bookIdx, chapter: t.chapter, verseNum: t.verseNum, version: t.version, paneKey: t.paneKey };
          const f = FX(); if (f && f.clearSelection) f.clearSelection();
          if (k === "xref") openXref(v); else if (k === "fathers") openFathers(v); else openCommentary(v.bookIdx, v.chapter, v.verseNum);
        };
        acts.appendChild(b);
      });
      new MutationObserver(() => placeTiles(acts)).observe(acts, { childList: true });
    }
    placeTiles(acts);
    refreshTiles();
  }
  function refreshTiles() {
    const p = prefs(), show = { xref: p.xref, fathers: fathersOn(), comm: p.comm };
    document.querySelectorAll(".fx-selbar .fx-act[data-st]").forEach(b => { b.hidden = !show[b.dataset.st]; });
  }
  new MutationObserver(() => { const bar = document.querySelector(".fx-selbar"); if (bar && !bar.querySelector(".fx-act[data-st]")) ensureTiles(); }).observe(document.body, { childList: true });
  ensureTiles();
  window.addEventListener("bibley:study-prefs", () => { refreshTiles(); paintAll(); });
  window.addEventListener("bibley:fathers-prefs", refreshTiles);
  window.addEventListener("storage", e => { if (e.key === K || e.key === "bibley_fathers_v1") { refreshTiles(); paintAll(); } });

  window.BibleyStudyTools = {
    prefs, setPrefs, defaults: Object.assign({}, DEF), key: K, icon: IC.study, icons: IC,
    openWords, openXref, openFathers, openCommentary,
    // 10.0: the Hebrew & Greek screen (bibley-lexicon.js) shows the same word card for a Strong's number
    wordCard: (el, pre, n, word) => showWord(el, pre, [n], word || "", { bookIdx: -1, chapter: 0, verseNum: 0 }),
    openChapterCommentary: () => { const p = C.panes.a; openCommentary(p.bookIdx, p.chapter, 0); },
    credits: () => sheet("Study tools \u00b7 Sources", body => {
      body.innerHTML = '<div class="fx-card st8-c st8-src">' +
        "<p><b>Word study</b> King James Version with Strong's numbers and the words of Jesus marked: eBible.org KJV2006 (public domain). Strong's Greek and Hebrew dictionaries: James Strong, Exhaustive Concordance (1890, public domain); JSON edition by Open Scriptures (CC BY-SA).</p>" +
        "<p><b>In this verse</b> Hebrew and Greek data: STEPBible.org (Tyndale House), CC BY 4.0. Each verse's Hebrew and Greek words, English glosses, transliterations and Strong's numbers: STEPBible TAHOT, TAGNT, TBESH and TBESG (github.com/STEPBible/STEPBible-Data).</p>" +
        "<p><b>Cross-references</b> OpenBible.info cross-references (CC BY), drawn from the Treasury of Scripture Knowledge and ranked by readers' votes; up to 30 per verse.</p>" +
        "<p><b>Fathers on this verse</b> Built from the Scripture references in Bibley's Church Fathers and Summa Theologica library: ANF/NPNF (1885\u20131900) and the 1920 English Dominican Summa, public domain, via New Advent and CCEL. At the top on Gospel verses: St. Thomas Aquinas's Catena Aurea, Oxford translation edited by J.H. Newman (1841\u20131845), public domain, via isidore.co (formerly dhspriory.org); shown with the Summa switch.</p>" +
        "<p><b>Red letters</b> The words of Jesus as marked in the eBible.org KJV2006 (public domain). In other translations whole verses are marked only where the King James verse is entirely His words.</p>" +
        "<p><b>Commentaries</b> " + esc(COMM.mh.cr) + " " + esc(COMM.jf.cr) + "</p></div>";
    }),
    _test: { paintAll, loadRL, parseXr }
  };
  fire();
  paintAll();
})();
