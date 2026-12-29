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
