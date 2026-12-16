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

  const NT_BASE = {
    bsb: { name: "BSB", text: "the Nestle-Aland critical Greek text", short: "Nestle-Aland", bit: 1, other: 0 },
    esv: { name: "ESV", text: "the Nestle-Aland critical Greek text", short: "Nestle-Aland", bit: 1, other: 0 },
    web: { name: "WEB", text: "the Byzantine Majority Text", short: "the Majority Text", bit: 2, other: 1 },
    webbe: { name: "WEBBE", text: "the Byzantine Majority Text", short: "the Majority Text", bit: 2, other: 1 },
    msb: { name: "MSB", text: "the Byzantine Majority Text", short: "the Majority Text", bit: 2, other: 1 }
  };
  const LATIN = { dra: "The Douay-Rheims", clementine: "The Clementine Vulgate" };
  const VNAME = { kjv: "KJV", bsb: "BSB", web: "WEB", msb: "MSB", fbv: "FBV", t4t: "T4T", ulb: "ULB", lsv: "LSV", asv: "ASV", ylt: "YLT",
    darby: "Darby", gnv: "Geneva", dra: "Douay-Rheims", webster: "Webster", rv: "RV", esv: "ESV", net: "NET", webbe: "WEBBE",
    clementine: "Clementine Vulgate", hbomas: "Hebrew Masoretic" };
  const EDITION = { he: "Hebrew text: Leningrad Codex (Masoretic), as tagged by STEPBible",
    grc: "Greek text: Textus Receptus (Scrivener 1894), the Greek behind the KJV" };

  const books = {};
  let mapP = null, morphP = null;
  function getJSON(f) {
    return fetch(base() + f).then(r => {
      if (r.status === 404 || r.headers && r.headers.get && r.headers.get("X-Bibley-Missing")) { const e = new Error("missing"); e.code = "missing"; throw e; }
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }
  function loadMap() { if (!mapP) { mapP = getJSON("data/words/versemap.json").catch(() => { mapP = null; return null; }); } return mapP; }
  function loadMorph() { if (!morphP) { morphP = getJSON("data/words/morph.json").catch(() => { morphP = null; return null; }); } return morphP; }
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

  function wordsOf(d, idxs) {
    return String(idxs || "").split(" ").filter(Boolean).map(k => {
      const f = d.f[parseInt(k, 36)];
      return f ? { w: f[0], xl: f[1], gl: f[2], x: d.x[f[3]] || ["", "", "", "", 0], sense: f[4] || "", m: f[5] || "", e: +f[6] || 0 } : null;
    }).filter(Boolean);
  }
  const ref2 = s => String(s).split(".").map(Number);
  function kjvRefs(map, version, b, c, v, d) {
    const m = map && map.m || {};
    const k = c + "." + v, mine = m[version] && m[version][String(b)];
    let t = mine ? mine[k] : undefined;
    const inKjv = (cc, vv) => !!(d.c[cc - 1] && vv >= 1 && vv <= d.c[cc - 1].length);
    if (t === undefined && !inKjv(c, v)) {
      const def = m._default && m._default[String(b)];
      if (def && def[k] !== undefined) t = def[k];
    }
    if (t === undefined) return { refs: inKjv(c, v) ? [[c, v]] : [], mapped: false, none: !inKjv(c, v) };
    if (t === "") return { refs: [], mapped: true, none: true };
    return { refs: String(t).split(" ").filter(Boolean).map(ref2), mapped: true, none: false };
  }
  async function verse(b, c, v, version) {
    if (!supported(b)) return null;
    const vid = String(version || "kjv").toLowerCase();
    const [d, map] = await Promise.all([load(b), vid === "kjv" ? null : loadMap()]);
    const out = { lang: d.lang, ed: d.ed || (d.lang === "he" ? "WLC" : "TR1894"), words: [], title: [], parts: [], kjv: "", heb: "", none: false, other: [0, 0] };
    const r = kjvRefs(map, vid, b, c, v, d);
    out.none = r.none;
    let refs = r.refs;
    if (!r.mapped && v === 1 && refs.length && d.t && d.t[String(c)]) refs = [[c, 0]].concat(refs);
    refs.forEach(([cc, vv]) => {
      const ws = vv === 0 ? (d.t && d.t[String(cc)] ? wordsOf(d, d.t[String(cc)]) : []) : (d.c[cc - 1] && vv <= d.c[cc - 1].length ? wordsOf(d, d.c[cc - 1][vv - 1]) : []);
      out.parts.push({ c: cc, v: vv, title: vv === 0, words: ws });
      if (vv === 0) out.title = out.title.concat(ws); else out.words = out.words.concat(ws);
      const o = d.d && d.d[cc + "." + vv];
      if (o) { out.other[0] += +o[0] || 0; out.other[1] += +o[1] || 0; }
    });
    if (r.mapped && refs.length) out.kjv = refs.map(([cc, vv]) => vv === 0 ? cc + " (title)" : cc + ":" + vv).join(", ");
    const first = refs.find(x => x[1] > 0);
    if (first && d.h) {
      const hb = d.h[first[0] + "." + first[1]];
      if (hb && hb !== c + "." + v) out.heb = hb.replace(".", ":");
    }
    return out;
  }

  function grammar(code, he, mo) {
    if (!code || !mo) return "";
    const tbl = (he ? mo.he : mo.grc) || {};
    if (he) {
      const segs = String(code).split("/"), lang = /^[HA]/.test(segs[0]) ? segs[0][0] : "H";
      return segs.map((sg, i) => tbl[i === 0 ? sg : lang + sg] || "").filter(Boolean).join(" + ");
    }
    return String(code).split(" + ").map(p => tbl[p.split("=").pop().trim()] || "").filter(Boolean).join(" + ");
  }

  function meaning(x, sense) {
    let g = String(x[3] || "").replace(/^[\s:]+/, "");
    if (/^\[obj\.?\]$/i.test(g)) g = "marks the object of the verb (not translated)";
    const m = g.match(/^([^:]+):\s*(.+)$/);
    const main = sense || (m ? m[2].replace(/\//g, " / ") : g), root = m ? m[1] : (sense ? g : "");
    const a = main.toLowerCase(), z = root.toLowerCase();
    return { main, root: !z || z.includes(a) || a.includes(z) ? "" : root };
  }

  function rowHtml(w, i, he, ctx) {
    const mn = meaning(w.x, w.sense), num = w.x[4], id = num ? (he ? "H" : "G") + num : "";
    const gram = grammar(w.m, he, ctx && ctx.morph), nb = ctx && ctx.base;
    const notIn = !he && nb && (w.e & nb.bit) ? "Not in " + nb.short + " (the " + nb.name + "'s Greek)" : "";
    const tag = num ? "button" : "div";
    return "<" + tag + (num ? ' type="button"' : "") + ' class="bw-row' + (num ? "" : " bw-part") + '" data-i="' + i + '"' +
      (num ? ' aria-label="' + esc(w.gl + ", " + w.xl + ", " + id + ". Open dictionary") + '"' : "") + ">" +
      '<span class="bw-top"><span class="bw-gl">' + esc(w.gl || "\u2014") + "</span>" +
      '<span class="bw-ow' + (he ? " heb" : "") + '" lang="' + (he ? "he" : "grc") + '"' + (he ? ' dir="rtl"' : "") + ">" + esc(w.w) + "</span></span>" +
      '<span class="bw-sub"><i class="bw-xl">' + esc(w.xl) + "</i>" + (id ? '<span class="bw-num">' + esc(id) + "</span>" : "") + "</span>" +
      (mn.main ? '<span class="bw-mean">' + esc(mn.main) + (mn.root ? '<span class="bw-root"> \u00b7 ' + esc(mn.root) + "</span>" : "") + "</span>" : "") +
      (gram ? '<span class="bw-note bw-gram">' + esc(gram) + "</span>" : "") +
      (notIn ? '<span class="bw-note bw-var">' + esc(notIn) + "</span>" : "") +
      (num ? "" : '<span class="bw-note">' + (he ? "Part of the Hebrew word" : "Part of the phrase") + "</span>") +
      "</" + tag + ">";
  }

  function msg(el, html, retry) {
    el.innerHTML = '<h3>In this verse</h3><p class="bw-msg">' + html + "</p>" + (retry ? '<button type="button" class="ai-action-btn bw-retry">Try again</button>' : "") +
      '<p class="bw-credit">' + esc(CREDIT) + "</p>";
    const r = el.querySelector(".bw-retry"); if (r) r.onclick = retry;
  }

  async function render(el, v) {
    if (!el) return;
    const b = +v.bookIdx, c = +v.chapter, n = +v.verseNum;
    if (!supported(b) || !/^\d+$/.test(String(v.verseNum)) || !c) { el.hidden = true; return; }
    el.hidden = false;
    const lang = b < 39 ? "Hebrew" : "Greek";
    el.innerHTML = '<h3>In this verse</h3><p class="bw-msg">Looking up the ' + lang + " words\u2026</p>";
    const vid = String(v.version || "kjv").toLowerCase();
    let r, morph = null;
    try { [r, morph] = await Promise.all([verse(b, c, n, vid), loadMorph()]); }
    catch (e) {
      if (!el.isConnected) return;
      if (e && e.code === "missing") { msg(el, "The " + lang + " words for this book aren't available yet."); return; }
      if (navigator.onLine === false) { msg(el, "You're offline, and the " + lang + " words for " + esc(v.bookName || "this book") + " aren't saved on this phone yet. Open a verse here once while online and they'll be kept for offline.", () => render(el, v)); return; }
      msg(el, "Couldn't load the " + lang + " words. Check your connection and try again.", () => render(el, v));
      return;
    }
    if (!el.isConnected) return;
    const he = r && r.lang === "he";
    const bn = esc(v.bookName || "this book"), tname = esc(VNAME[vid] || vid.toUpperCase());
    if (r && r.none && !r.words.length && !r.title.length) {
      msg(el, tname + " " + bn + " " + c + ":" + n + " has no matching verse in the " + lang + " text behind KJV numbering" +
        (LATIN[vid] ? " (it comes from the Latin Vulgate, which has passages the " + lang + " text does not)" : "") + ", so there are no " + lang + " words to show.");
      return;
    }
    if (!r || !r.words.length && !r.title.length) { msg(el, "No " + lang + " words are listed for this verse."); return; }
    const ctx = { morph, base: !he ? NT_BASE[vid] : null };
    const all = r.parts.reduce((a, p) => a.concat(p.words), []);
    let info = '<p class="bw-lead bw-ed">' + esc(EDITION[r.lang] || "") + "</p>";
    if (r.kjv) info += '<p class="bw-lead bw-map">' + tname + " " + bn + " " + c + ":" + n + " = " + bn + " " + esc(r.kjv) + " in the KJV numbering these words follow" +
      (r.heb ? " (Hebrew Bible " + esc(r.heb) + ")" : "") + ".</p>";
    else if (r.heb) info += '<p class="bw-lead bw-map">In the Hebrew Bible this is ' + bn + " " + esc(r.heb) + ".</p>";
    if (LATIN[vid]) info += '<p class="bw-lead bw-ednote">' + LATIN[vid] + " is translated from the Latin Vulgate, not directly from this " + lang + ", so its wording can differ.</p>";
    else if (ctx.base) {
      const miss = all.filter(w => w.e & ctx.base.bit).length, extra = r.other[ctx.base.other === 0 ? 0 : 1];
      if (miss || extra) info += '<p class="bw-lead bw-ednote">The ' + ctx.base.name + " follows " + ctx.base.text + ", not the Textus Receptus" +
        (miss ? ": " + miss + " of the words here " + (miss === 1 ? "is" : "are") + " not in it (marked)" : "") +
        (extra ? (miss ? ", and" : ":") + " it has " + extra + " word" + (extra === 1 ? "" : "s") + " in this verse that the Textus Receptus does not" : "") + ".</p>";
    }
    const draw = full => {
      const head = '<h3>In this verse</h3><p class="bw-lead">' + (he ? "Hebrew" : "Greek") + " words in order \u00b7 tap one for its dictionary entry</p>" + info;
      let html = "", i = 0, shown = 0;
      const many = r.parts.filter(p => !p.title).length > 1;
      r.parts.forEach(p => {
        if (p.title) { html += '<div class="bw-label">Psalm title</div><div class="bw-list">' + p.words.map(w => rowHtml(w, i++, he, ctx)).join("") + "</div>"; return; }
        if (r.title.length || many) html += '<div class="bw-label">' + (r.kjv ? "KJV verse " + p.c + ":" + p.v : "Verse " + n) + "</div>";
        const room = full ? p.words.length : Math.max(0, FIRST - shown);
        const pw = p.words.slice(0, room);
        shown += pw.length;
        html += '<div class="bw-list">' + pw.map(w => rowHtml(w, i++, he, ctx)).join("") + "</div>";
        i += p.words.length - pw.length;
      });
      const left = r.words.length - shown;
      if (left > 0) html += '<button type="button" class="ai-action-btn bw-more">Show all ' + r.words.length + " words</button>";
      el.innerHTML = head + html + '<p class="bw-credit">' + esc(CREDIT) + "</p>";
      const more = el.querySelector(".bw-more"); if (more) more.onclick = () => draw(true);
      el.querySelectorAll("button.bw-row").forEach(btn => btn.onclick = () => openWord(all[+btn.dataset.i], v, he, ctx));
    };
    draw(r.words.length <= FIRST + 2);
  }

  function openWord(w, v, he, ctx) {
    if (!w || !w.x[4]) return;
    const T = window.BibleyTen, ST = window.BibleyStudyTools, pre = he ? "H" : "G", id = pre + w.x[4];
    const ref = (v.bookName || "") + " " + v.chapter + ":" + v.verseNum;
    if (!T || !T.screen) return;
    let jumped = false;
    T.screen({ id: "bw-word", title: id + " \u00b7 " + (w.x[2] || w.xl), onClose: () => { if (!jumped) setTimeout(() => { try { C.openAi(); } catch (e) {} }, 60); },
      render(body) {
        const mn = meaning(w.x, w.sense), gram = grammar(w.m, he, ctx && ctx.morph);
        body.innerHTML = '<div class="bt-wrap bw-screen"><div class="fx-card bw-here"><div class="fx-eyebrow">Here in ' + esc(ref) + "</div>" +
          '<p class="bw-here-w"><span class="bw-ow' + (he ? " heb" : "") + '" lang="' + (he ? "he" : "grc") + '"' + (he ? ' dir="rtl"' : "") + ">" + esc(w.w) + "</span> <i>" + esc(w.xl) + "</i></p>" +
          '<p class="bw-here-g">\u201c' + esc(w.gl) + "\u201d" + (mn.main ? ' <span class="fx-muted">\u00b7 ' + esc(mn.main) + "</span>" : "") + "</p>" +
          (gram ? '<p class="bw-note bw-gram">' + esc(gram) + "</p>" : "") +
          '<p class="bw-credit">' + esc(EDITION[he ? "he" : "grc"]) + " \u00b7 " + esc(CREDIT) + "</p></div><div class=\"bw-dict\"></div></div>";
        const el = body.querySelector(".bw-dict");
        if (ST && ST.wordCard) {
          ST.wordCard(el, pre, w.x[4], w.gl);
          el.addEventListener("click", e => { const b = e.target.closest(".st8-ref"); if (b) { jumped = true; setTimeout(() => T.closeAll(), 0); } }, true);
        } else el.innerHTML = '<div class="fx-card"><p class="fx-muted">The dictionary is still loading. Try again in a moment.</p></div>';
      } });
  }

  window.BibleyWords = { render, verse, supported, fileOf, grammar, kjvRefs, loadMap, loadMorph, CREDIT, EDITION, NT_BASE };
})();
