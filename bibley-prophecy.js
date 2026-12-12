/* bibley-prophecy.js - Bibley 9.5 (2026-12-04): Prophecy Finder.
   Browse and search the prophecies of the Bible in a pop-up sheet. Each prophecy shows its reference and King James text,
   who spoke it and roughly when, a one-line summary, where Scripture records its fulfillment (tap to open), and a status
   tag: Fulfilled / Partly fulfilled / Future / Interpretations differ.

   1. The library: bibley-prophecies.json (precached by sw.js, so it works offline) holds 242 prophecies in 10 categories
      (the Messiah's first coming, Christ's return, God's coming kingdom, the Spirit and the Gentiles, Israel and Judah, the
      nations, Daniel's visions, spoken by Jesus, fulfilled within the Old Testament, the apostles and the last days), each
      { id, ref, speaker, date, cat, status, ful[], summary, tags }. Every reference in it was checked against the KJV text
      before shipping. The home view lists the categories with counts; every list can be filtered by status; typing searches
      the library instantly by keyword or by reference ("Daniel 9", "Isaiah 53:7"), with no network.
   2. AI search (Find / Enter, or when opened with a query): the text goes to Bibley's AI engine (window.BibleyAI.raw: the
      user's Cloud AI pick - Groq, Gemini or Qwen with their backups - falling back to the on-device Bibley Agents, see
      bibley-local-ai.js). The AI answers ONLY with lines in a strict format:
        "PROPHECY: <Book> <ch>:<v>[-<v>] | <speaker>, <when> | <STATUS> | <fulfillment refs; ...> | <summary>"
      Every reference is checked against the real King James text (window.BibleyLocalAI.ensureKJV / passage): a reference
      that does not exist is dropped, and a prophecy whose own reference is wrong is dropped entirely. An AI result that
      overlaps a library entry is shown as the library entry; the rest are marked "AI". Verse text shown is always the KJV
      text from the app's data, never text written by the AI. If the AI can't be reached, "Try again"; the library still works.
   3. Neutral on the end times: the AI is told to use "Interpretations differ" for end-times prophecy unless every major
      view agrees, and any end-times passage (Daniel 7-12, the Olivet Discourse, 2 Thessalonians 2, Revelation...) not
      marked fulfilled carries the line "Christians read the timing and details of this differently."
   Entry points: More menu > "Prophecy Finder" (added here when the menu opens, like bibley-explore.js);
   Books > Search books offers "Find prophecies about ..." when the text mentions prophecy, the Messiah or the end times
   (bibley-nav.js / index.html); the Study Assistant offers "Open Prophecy Finder" under an answer to a prophecy question.
   Public: window.BibleyProphecy = { open(query, opts), find(query), search(query), library(), wants(text), icon, version }.
     opts: { cat: "<category id>" | "all" } opens a category; { ai: false } searches only the library.
   Stores nothing on the device (AI answers are kept in memory for this visit only). ASCII only in this file. */
(function () {
  "use strict";
  if (window.BibleyProphecy) return;
  var VIEW = "prophecy", MAX = 8, SHOW_VERSES = 3, MAX_FUL = 3;
  var memo = {}, runId = 0, keyHooked = false;
  var ICON = '<svg class="ui-ic bpf-ic" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h11a2 2 0 0 1 2 2v12"/><path d="M6 4a2 2 0 0 0-2 2v1h4V6a2 2 0 0 0-2-2z"/><path d="M8 7v11a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-1H12v1a2 2 0 0 1-2 2"/><path d="M13 8.2l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/></svg>';
  var MENU_ICON = ICON.replace('width="18" height="18"', 'width="20" height="20"');

  var SYSTEM = "You find Bible prophecies about a topic, person, place, event or question the user gives, as a careful, denominationally neutral Bible scholar.\n" +
    "List the most relevant prophecies, most relevant first, at most " + MAX + " (fewer is fine). Each must be a real prediction spoken by God, Jesus, an angel or a prophet: not a prayer, a lament, a law or a history.\n" +
    "Use the 66-book Protestant canon, standard English book names (Genesis, Psalms, Isaiah, Song of Solomon, 1 Corinthians, Revelation) and King James Version verse numbering. Keep each passage short: at most 6 verses, the verses that hold the prediction itself. Only give references you are completely sure exist and say what you claim.\n\n" +
    "For each prophecy give:\n" +
    "- the reference;\n" +
    "- who spoke it and roughly when, using the traditional date (for example \"Micah, c. 700 BC\", \"Jesus, c. AD 30\");\n" +
    "- its status, exactly one of: FULFILLED (Scripture records the fulfillment, or history clearly shows it already happened, for example the fall of Babylon to Persia in 539 BC), PARTLY (part fulfilled, part still awaited), FUTURE (still awaited in every major Christian view), DIFFER (Christians read it in different ways);\n" +
    "- fulfillment: up to " + MAX_FUL + " Bible references, separated by semicolons, each with its book name, ONLY passages that narrate the event happening or say outright that this prophecy was fulfilled (for example a New Testament \"that it might be fulfilled\" quotation). Never list another prophecy as the fulfillment. Write none if the Bible records none (for example when it was fulfilled in later history, or is still future);\n" +
    "- a one-line summary in your own words (do not quote the verse).\n\n" +
    "Stay neutral between Christian traditions. For end-times prophecy (Daniel's visions, Revelation, the Olivet Discourse, the millennium, the antichrist, the rapture, the seventy weeks) use DIFFER unless every major view agrees, and never present one school (preterist, historicist, futurist, idealist, premillennial, amillennial, postmillennial) as the answer.\n\n" +
    "Reply with ONLY lines in this exact format and nothing else (no numbering, headings, notes or explanation):\n" +
    "PROPHECY: <Book> <chapter>:<verse>[-<verse>] | <speaker>, <when> | <STATUS> | <fulfillment references or none> | <one-line summary>\n\n" +
    "If the request has nothing to do with the Bible or prophecy, reply with exactly: NONE";

  var STATUS = {
    fulfilled: "Fulfilled",
    partly: "Partly fulfilled",
    future: "Future",
    differ: "Interpretations differ"
  };

  function FX() { return window.BibleyFX; }
  function C() { return window.BibleyCore; }
  function L() { return window.BibleyLocalAI; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function err(msg) { return new Error(msg); }
  function toast(m, ms) { var f = FX(); if (f && f.ui && f.ui.toast) f.ui.toast(m, ms); }
  function clip(s, n) { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "\u2026" : s; }

  /* ---------------- references ---------------- */
  function bookIndex(name) {
    var n = String(name || "").replace(/[*_"\u201c\u201d]/g, "").replace(/\s+/g, " ").trim(), c = C();
    if (!n) return -1;
    n = n.replace(/^(?:the\s+)?(?:book\s+of\s+)/i, "").replace(/^(?:the\s+)?(gospel\s+(?:of|according\s+to)\s+)(?:st\.?\s+)?/i, "").replace(/^st\.?\s+/i, "");
    if (/^revelation of /i.test(n)) n = "Revelation";
    if (/^psalms? of /i.test(n)) n = "Psalms";
    if (c && c.findBookIndex) {
      var i = c.findBookIndex(n); if (i >= 0) return i;
      i = c.findBookIndex(n.replace(/s$/i, "")); if (i >= 0) return i;
      i = c.findBookIndex(n + "s"); if (i >= 0) return i;
    }
    var BOOKS = (c && c.BOOKS) || [], k = n.toLowerCase();
    for (var j = 0; j < BOOKS.length; j++) if (BOOKS[j][0].toLowerCase() === k || BOOKS[j][1].toLowerCase() === k) return j;
    return -1;
  }
  function bookName(b) { var B = C() && C().BOOKS; return B && B[b] ? B[b][1] : ""; }
  function label(r) { return bookName(r.b) + " " + r.c + ":" + r.v1 + (r.v2 > r.v1 ? "-" + r.v2 : ""); }
  function normDash(s) { return String(s || "").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\u00a0/g, " "); }

  // "Matthew 2:1-6" -> { name, c, v1, v2 }; "9:15" (no book) uses the previous book name
  var REF_RE = /^\s*((?:[1-3]|I{1,3})?\s*[A-Za-z][A-Za-z .']*?)?\s*(\d{1,3})\s*:\s*(\d{1,3})(?:\s*-\s*(?:\d{1,3}\s*:\s*)?(\d{1,3}))?\s*[a-c]?\s*\.?\s*$/;
  function parseRef(s, prevName) {
    var m = REF_RE.exec(normDash(s).replace(/\*\*/g, "").replace(/\(.*?\)/g, "")); if (!m) return null;
    var name = (m[1] || "").trim() || prevName || ""; if (!name) return null;
    return { name: name, c: +m[2], v1: +m[3], v2: m[4] ? +m[4] : +m[3] };
  }
  function parseRefList(s) {
    var out = [], prev = "";
    String(s || "").split(/[;,]|\band\b/).forEach(function (part) {
      part = part.trim(); if (!part || /^(none|n\/a|-+>?|\u2014)$/i.test(part)) return;
      var r = parseRef(part, prev); if (r) { prev = r.name; out.push(r); }
    });
    return out;
  }
  function normStatus(s) {
    s = String(s || "").toUpperCase();
    if (/PART/.test(s)) return "partly";
    if (/DIFFER|DEBAT|INTERPRET|DISPUT|VIEWS/.test(s)) return "differ";
    if (/FUTURE|AWAIT|UNFULFIL|NOT YET/.test(s)) return "future";
    if (/FULFIL/.test(s)) return "fulfilled";
    return "differ";
  }

  // "PROPHECY: Micah 5:2 | Micah, c. 700 BC | FULFILLED | Matthew 2:1-6; Luke 2:4-7 | summary" -> [{ p, who, status, ful[], summary }]
  function parseAnswer(text) {
    var t = normDash(String(text || "").replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/\r/g, ""));
    var lines = t.split("\n"), tagged = lines.filter(function (l) { return /^\s*(?:(?:\d{1,2}[.)]|[-*\u2022])\s+)?\**\s*PROPHECY\s*\**\s*[:\-]/i.test(l); });
    var out = [];
    (tagged.length ? tagged : lines).forEach(function (l) {
      l = l.replace(/\*\*/g, "").replace(/^\s*(?:(?:\d{1,2}[.)]|[-*\u2022])\s+)?(?:PROPHECY\s*[:\-]\s*)?/i, "");
      var f = l.split("|").map(function (x) { return x.trim(); });
      if (f.length < 3) return;
      var p = parseRef(f[0]); if (!p) return;
      out.push({
        p: p,
        who: clip(f[1], 90),
        status: normStatus(f[2]),
        ful: parseRefList(f[3] || "").slice(0, MAX_FUL + 2),
        summary: clip(f.slice(4).join(" | ").replace(/^["'\u201c\u2018\s]+|["'\u201d\u2019\s]+$/g, ""), 260)
      });
    });
    return out;
  }

  /* ---------------- verification against the KJV ---------------- */
  var kjvOk = false;
  // A parsed reference -> { b, c, v1, v2, ref, text, more } with the real KJV text, or null if it doesn't exist.
  async function resolve(p) {
    if (!p) return null;
    var b = bookIndex(p.name), B = C() && C().BOOKS;
    if (b < 0 || !B || !B[b] || p.c < 1 || p.c > B[b][2] || p.v1 < 1) return null;
    var v1 = p.v1, v2 = Math.max(v1, p.v2 || v1);
    if (!kjvOk) { var r0 = { b: b, c: p.c, v1: v1, v2: v2, text: "", more: false }; r0.ref = label(r0); return r0; }
    var Lx = L(), vs = await Lx.passage(b, p.c, v1, v2);
    if (!vs.length || vs[0].v !== v1) return null;               // the verse doesn't exist in that chapter
    var r = { b: b, c: p.c, v1: v1, v2: vs[vs.length - 1].v };
    r.ref = label(r);
    r.text = vs.slice(0, SHOW_VERSES).map(function (x) { return (vs.length > 1 ? x.v + " " : "") + String(x.text).replace(/\u00b6\s*/g, ""); }).join(" ");
    r.more = vs.length > SHOW_VERSES;
    return r;
  }
  async function resolveItem(it) {
    var pr = await resolve(it.p); if (!pr) return null;
    var ful = [], seen = {};
    for (var i = 0; i < it.ful.length && ful.length < MAX_FUL; i++) {
      var fr = null; try { fr = await resolve(it.ful[i]); } catch (e) { fr = null; }
      if (!fr) continue;
      var k = fr.b + "." + fr.c + "." + fr.v1; if (seen[k] || (fr.b === pr.b && fr.c === pr.c && fr.v1 === pr.v1)) continue;
      seen[k] = 1; ful.push(fr);
    }
    var o = { p: pr, who: it.who, status: it.status, ful: ful, summary: it.summary, droppedFul: it.ful.length - ful.length };
    o.endTimes = endTimes(pr);
    return o;
  }
  // End-times passages: shown with a "Christians read this differently" line unless marked fulfilled.
  function endTimes(r) {
    var n = bookName(r.b), c = r.c;
    return n === "Revelation" || (n === "Daniel" && c >= 7) || (n === "Matthew" && (c === 24 || c === 25)) || (n === "Mark" && c === 13) ||
      (n === "Luke" && c === 21) || (n === "2 Thessalonians" && c <= 2) || (n === "1 Thessalonians" && (c === 4 || c === 5)) ||
      (n === "Ezekiel" && c >= 38 && c <= 39) || (n === "Zechariah" && c === 14) || (n === "2 Peter" && c === 3) || (n === "Joel" && c === 3);
  }
  function dedupe(list) {
    var seen = {}, out = [];
    list.forEach(function (o) { if (!o) return; var k = o.p.b + "." + o.p.c + "." + o.p.v1; if (seen[k]) return; seen[k] = 1; out.push(o); });
    return out;
  }

  /* ---------------- the built-in library (bibley-prophecies.json) ---------------- */
  var libP = null, LIB = null;
  function libUrl() { return (location.hostname === "appassets.androidplatform.net" ? "https://olivercraftboycompany-design.github.io/Bibley-/" : "") + "bibley-prophecies.json"; }
  function catName(id) { var c = LIB && LIB.cats.filter(function (x) { return x.id === id; })[0]; return c ? c.name : ""; }
  function loadLib() {
    if (LIB) return Promise.resolve(LIB);
    if (libP) return libP;
    libP = fetch(libUrl()).then(function (r) { if (!r.ok) throw err("lib-" + r.status); return r.json(); }).then(function (d) {
      if (!d || !Array.isArray(d.items) || !Array.isArray(d.cats)) throw err("lib-bad");
      var items = [];
      d.items.forEach(function (x) {
        var p = parseRef(x.ref); if (!p) return;
        var b = bookIndex(p.name); if (b < 0) return;
        var r = { b: b, c: p.c, v1: p.v1, v2: p.v2, text: "", more: false }; r.ref = label(r);
        items.push({ id: x.id, lib: true, cat: x.cat, src: x, p: r, who: x.speaker + (x.date ? ", " + x.date : ""), status: normStatus(x.status), ful: [], fulRefs: parseRefList((x.ful || []).join("; ")), summary: x.summary || "", endTimes: endTimes(r), full: false,
          hay: (" " + x.ref + " " + r.ref + " " + x.speaker + " " + x.summary + " " + (x.tags || "") + " ").toLowerCase() });
      });
      LIB = { cats: d.cats, items: items };
      items.forEach(function (it) { it.hay += catName(it.cat).toLowerCase() + " "; });
      return LIB;
    });
    libP.catch(function () { libP = null; });
    return libP;
  }
  // Fill in the KJV text of library entries (and their fulfillment refs) once the Bible is open; light refs before that.
  async function fillTexts(list) {
    if (!kjvOk) {
      for (var j = 0; j < list.length; j++) { var it0 = list[j]; if (!it0.lib || it0.ful.length || !it0.fulRefs.length) continue; var fl0 = []; for (var k = 0; k < it0.fulRefs.length; k++) { var f0 = await resolve(it0.fulRefs[k]); if (f0) fl0.push(f0); } it0.ful = fl0; }
      return;
    }
    for (var i = 0; i < list.length; i++) {
      var it = list[i]; if (!it.lib || it.full) continue;
      var r = await resolveItem({ p: { name: bookName(it.p.b), c: it.p.c, v1: it.p.v1, v2: it.p.v2 }, who: it.who, status: it.status, ful: it.fulRefs, summary: it.summary });
      if (r) { it.p = r.p; it.ful = r.ful; it.full = true; }
    }
  }

  /* ---------------- instant keyword search of the library ---------------- */
  var SSTOP = {}; "the and of to a in that is was for about with be his he it not i shall as by they them but are which this all my what who when where how did does do find show me any prophecy prophecies prophesy prophesied prophet prophets prophetic bible scripture scriptures verse verses tell list from on concerning regarding".split(" ").forEach(function (w) { SSTOP[w] = 1; });
  function qwords(s) { return (String(s || "").toLowerCase().match(/[a-z0-9]+/g) || []).filter(function (w) { return (w.length > 2 || /^\d+$/.test(w)) && !SSTOP[w]; }); }
  function stem(w) { var s = w.replace(/(ies)$/, "y").replace(/(es|s|ed|ing)$/, ""); return s.length >= 4 ? s : w; }
  var END_RE = /\b(end\s*times?|last\s+days|end\s+of\s+(?:the\s+)?(?:world|age)|apocalyp\w*|eschatolog\w*)\b/i;
  // "Daniel", "Daniel 9", "Isaiah 53:7" -> { b, c, v }
  function refQuery(q) {
    var m = /^\s*((?:[1-3]\s*)?[a-z][a-z .']*?)\s*(\d{1,3})?(?:\s*:\s*(\d{1,3}))?\s*$/i.exec(q); if (!m) return null;
    var b = bookIndex(m[1]); if (b < 0) return null;
    return { b: b, c: m[2] ? +m[2] : 0, v: m[3] ? +m[3] : 0 };
  }
  function overlapsRef(a, b) { return a.b === b.b && a.c === b.c && a.v1 <= b.v2 && b.v1 <= a.v2; }
  function searchLib(q) {
    if (!LIB) return [];
    var rq = refQuery(q);
    if (rq) return LIB.items.filter(function (it) {
      if (it.p.b === rq.b && (!rq.c || it.p.c === rq.c) && (!rq.v || (it.p.v1 <= rq.v && rq.v <= it.p.v2))) return true;
      return rq.c && it.fulRefs.some(function (f) { var fb = bookIndex(f.name); return fb === rq.b && f.c === rq.c && (!rq.v || (f.v1 <= rq.v && rq.v <= f.v2)); });
    });
    var end = END_RE.test(q), w = qwords(q.replace(END_RE, " ")).map(stem);
    if (end && !w.length) return LIB.items.filter(function (it) { return (it.cat === "return" || it.cat === "apostles" || it.cat === "kingdom" || it.endTimes) && it.status !== "fulfilled"; });
    if (!w.length) return [];
    var scored = [];
    LIB.items.forEach(function (it) {
      var sc = 0; w.forEach(function (x) { if (it.hay.indexOf(" " + x) >= 0) sc += 1 + (it.summary.toLowerCase().indexOf(x) >= 0 ? 0.25 : 0); else if (x.length >= 4 && it.hay.indexOf(x) >= 0) sc += 0.5; });
      if (end && (it.endTimes || it.cat === "return" || it.cat === "apostles")) sc += 0.5;
      if (sc > 0) scored.push({ it: it, sc: sc });
    });
    if (!scored.length) return [];
    scored.sort(function (a, b) { return b.sc - a.sc; });
    var best = scored[0].sc, need = Math.max(w.length >= 3 ? Math.ceil(w.length / 2) : w.length >= 2 ? 1.5 : 1, best >= 2 ? best - 1 : 0.5);
    if (best < need) need = best;
    return scored.filter(function (x) { return x.sc >= need; }).map(function (x) { return x.it; });
  }

  /* ---------------- AI search ---------------- */
  async function openBible() {
    var Lx = L();
    if (!Lx || !Lx.ensureKJV || !Lx.passage) { kjvOk = false; return false; }
    try { await Lx.ensureKJV(); kjvOk = true; } catch (e) { kjvOk = false; }
    return kjvOk;
  }
  // AI items that match a library entry are swapped for that entry (lib: true); the rest are marked ai: true.
  function mergeAI(results) {
    var out = [];
    results.forEach(function (o) {
      var hit = LIB && LIB.items.filter(function (it) { return overlapsRef(it.p, o.p); })[0];
      if (hit) out.push(hit); else { o.ai = true; out.push(o); }
    });
    return dedupe(out);
  }
  // find(query) -> { results: [library + AI items], source: "ai", error, provider, bible, none }
  async function find(query) {
    var q = String(query || "").replace(/\s+/g, " ").trim();
    if (!q) return { results: [], source: "none" };
    if (window.BibleySafety && window.BibleySafety.intercept(q)) return { results: [], source: "safety", safety: true, error: "safety" };   // 10.10.1: crisis -> help sheet, no AI
    var key = q.toLowerCase(); if (memo[key]) return memo[key];
    var bible = await openBible();
    try { await loadLib(); } catch (e) {}
    var AI = window.BibleyAI, out = { results: [], source: "ai", bible: bible };
    try {
      if (!AI || !AI.raw) throw err("no-ai");
      var text = await AI.raw(SYSTEM, "Find Bible prophecies about: " + q.slice(0, 400), {
        maxTokens: 700,
        accept: function (t) { return /\bNONE\b/.test(t) || parseAnswer(t).length > 0; }
      });
      var clean = String(text).replace(/<think>[\s\S]*?<\/think>/g, "");
      var parsed = /^\s*NONE\b/i.test(clean) ? [] : parseAnswer(clean).slice(0, MAX + 3);
      var res = [];
      for (var i = 0; i < parsed.length; i++) { try { res.push(await resolveItem(parsed[i])); } catch (e) {} }
      out.none = !parsed.length;
      out.results = mergeAI(dedupe(res));
      out.dropped = parsed.length - out.results.length;
      out.provider = AI.last && AI.last.provider; if (out.provider && !/^Bibley/.test(out.provider)) { try { out.provider = /^Groq$/.test(out.provider) && window.BibleyLocalAI ? window.BibleyLocalAI.cloudName() : "Bibley API"; } catch (e) { out.provider = "Bibley API"; } }   // 10.2: Bibley names only
      try { console.info("[Bibley Prophecy] AI gave " + parsed.length + " prophecy line(s), " + out.results.length + " verified"); } catch (e) {}
    } catch (e) {
      out.error = (e && e.message) || "error";
      try { console.warn("[Bibley Prophecy] AI lookup failed:", out.error); } catch (x) {}
    }
    if (!out.error) memo[key] = out;
    return out;
  }

  /* ---------------- sheet ---------------- */
  function hookKeys() {
    if (keyHooked) return; keyHooked = true;
    window.addEventListener("keydown", function (e) {
      var f = FX(); if (e.key !== "Escape" || !f || !f.ui || !f.ui.isOpen(VIEW)) return;
      e.stopImmediatePropagation(); e.preventDefault(); f.ui.closeSheet();
    }, true);
  }
  function tag(s) { return '<span class="bpf-tag bpf-s-' + s + '">' + esc(STATUS[s] || STATUS.differ) + "</span>"; }
  function rowHtml(o, i) {
    var p = o.p, h = '<div class="bpf-r' + (o.ai ? " bpf-ai" : "") + '" data-i="' + i + '">';
    h += '<div class="bpf-top"><button type="button" class="bpf-ref" data-a="go" data-j="-1">' + esc(p.ref) + (p.text ? "<em>KJV</em>" : "") + "</button>" + (o.ai ? '<span class="bpf-src" title="Found by AI search, not in Bibley\'s library">AI</span>' : "") + tag(o.status) + "</div>";
    if (o.who) h += '<div class="bpf-who">' + esc(o.who) + "</div>";
    if (o.summary) h += '<p class="bpf-sum">' + esc(o.summary) + "</p>";
    if (p.text) h += '<button type="button" class="bpf-t" data-a="go" data-j="-1">' + esc(p.text) + (p.more ? " \u2026" : "") + "</button>";
    if (o.ful.length) {
      h += '<div class="bpf-ful"><span class="bpf-fl">' + (o.status === "fulfilled" ? "Fulfilled in" : "See") + "</span>" +
        o.ful.map(function (r, j) { return '<button type="button" class="bpf-chip" data-a="go" data-j="' + j + '">' + esc(r.ref) + "</button>"; }).join("") + "</div>";
      if (o.ful[0].text) h += '<p class="bpf-ft">' + esc(clip(o.ful[0].text, 220)) + ' <span>\u2014 ' + esc(o.ful[0].ref) + "</span></p>";
    } else {
      h += '<div class="bpf-ful bpf-none">' + (o.status === "fulfilled" ? "Fulfilled in history; no Bible passage records it" : o.status === "future" ? "Still awaited" : o.status === "partly" ? "Part of it is still awaited" : "No fulfillment passage named") + "</div>";
    }
    if (o.endTimes && o.status !== "fulfilled") h += '<p class="bpf-view">Christians read the timing and details of this differently.</p>';
    h += '<div class="bpf-acts"><button type="button" class="fx-btn small primary" data-a="go" data-j="-1">Open</button><button type="button" class="fx-btn small" data-a="copy">Copy</button></div>';
    return h + "</div>";
  }
  function skeleton(n) {
    var s = ""; for (var i = 0; i < (n || 3); i++) s += '<div class="bpf-r bpf-sk" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';
    return s;
  }
  function errText(e) {
    if (e === "offline" || (typeof navigator !== "undefined" && navigator.onLine === false)) return "You're offline, so the AI can't be reached.";
    if (e === "no-ai") return "The AI engine isn't available here.";
    if (e === "safety") return "Bibley showed help options instead of searching. You matter: in the US, call or text 988 any time.";   // 10.10.1
    return "Couldn't reach the AI right now.";
  }
  var EXAMPLES = ["Messiah born in Bethlehem", "Babylon", "End times", "Daniel 9", "Cyrus", "Temple destroyed"];
  var PAGE = 30;

  function open(query, opts) {
    opts = opts || {};
    var f = FX();
    if (!f || !f.ui || !f.ui.openSheet) { try { console.warn("[Bibley Prophecy] app is still loading"); } catch (e) {} return; }
    hookKeys();
    // view: "home" (categories) | "cat" | "search"; status: "all" | fulfilled | partly | future | differ
    var st = { view: "home", cat: opts.cat || "", status: "all", q: String(query || "").replace(/\s+/g, " ").trim(), lib: [], ai: null, aiRun: 0, shown: PAGE, rows: [] };
    if (st.cat) st.view = "cat";
    if (st.q) st.view = "search";
    f.ui.openSheet(VIEW, "Prophecy Finder", function (body) {
      body.innerHTML = '<div class="bpf">' +
        '<form class="bpf-form" autocomplete="off"><div class="bpf-box">' + ICON + '<input type="search" class="bpf-q" enterkeyhint="search" aria-label="Search prophecies: a topic, person, event or passage" placeholder="Topic, person, event or passage"></div>' +
        '<button type="submit" class="fx-btn small primary">Find</button></form>' +
        '<div class="bpf-out" aria-live="polite"></div></div>';
      var form = body.querySelector(".bpf-form"), input = body.querySelector(".bpf-q"), outEl = body.querySelector(".bpf-out"), typeT = 0;
      input.value = st.q;
      form.addEventListener("submit", function (e) {
        e.preventDefault(); var v = input.value.replace(/\s+/g, " ").trim();
        if (!v) { st.view = "home"; st.q = ""; draw(); input.focus(); return; }
        st.q = v; st.view = "search"; st.status = "all"; st.shown = PAGE; runLib(); runAI(); try { input.blur(); } catch (x) {}
      });
      // typing searches the library instantly (offline); Find / Enter also asks the AI
      input.addEventListener("input", function () {
        clearTimeout(typeT);
        typeT = setTimeout(function () {
          var v = input.value.replace(/\s+/g, " ").trim();
          if (v === st.q) return;
          st.q = v; st.ai = null; st.aiRun++; st.shown = PAGE; st.status = "all";
          if (!v) { st.view = st.cat ? "cat" : "home"; draw(); return; }
          st.view = "search"; runLib();
        }, 140);
      });
      outEl.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-a]"); if (!btn) return;
        var a = btn.dataset.a;
        if (a === "cat") { st.view = "cat"; st.cat = btn.dataset.c; st.status = "all"; st.shown = PAGE; st.q = ""; input.value = ""; showList(); body.scrollTop = 0; return; }
        if (a === "home") { st.view = "home"; st.cat = ""; st.status = "all"; st.q = ""; input.value = ""; draw(); return; }
        if (a === "st") { st.status = btn.dataset.s; st.shown = PAGE; showList(); return; }
        if (a === "more") { st.shown += PAGE; showList(); return; }
        if (a === "ex") { st.q = btn.dataset.q; input.value = st.q; st.view = "search"; st.status = "all"; st.shown = PAGE; runLib(); runAI(); return; }
        if (a === "ai" || a === "retry") { delete memo[st.q.toLowerCase()]; runAI(); return; }
        if (a === "reload") { start(); return; }
        var row = btn.closest(".bpf-r"); if (!row) return;
        var o = st.rows[+row.dataset.i]; if (!o) return;
        if (a === "go") { var j = +btn.dataset.j; jump(j >= 0 ? o.ful[j] : o.p); }
        else if (a === "copy") copy(o);
      });
      function live() { return f.ui.isOpen(VIEW); }
      function counts(list) { var c = { all: list.length, fulfilled: 0, partly: 0, future: 0, differ: 0 }; list.forEach(function (o) { c[o.status]++; }); return c; }
      function filterBar(list) {
        var c = counts(list), keys = ["all", "fulfilled", "partly", "future", "differ"], names = { all: "All" };
        return '<div class="bpf-filters" role="group" aria-label="Filter by status">' + keys.filter(function (k) { return k === "all" || c[k] || st.status === k; }).map(function (k) {
          return '<button type="button" class="bpf-fchip' + (st.status === k ? " on" : "") + (k !== "all" ? " bpf-s-" + k : "") + '" data-a="st" data-s="' + k + '" aria-pressed="' + (st.status === k) + '">' + esc(names[k] || STATUS[k]) + " <b>" + c[k] + "</b></button>";
        }).join("") + "</div>";
      }
      function byStatus(list) { return st.status === "all" ? list : list.filter(function (o) { return o.status === st.status; }); }
      function foot(ai) {
        return '<p class="bpf-foot">' + (kjvOk ? "Every reference is checked against the Bible text; verse text from the King James Version. " : "") +
          "Dates are traditional and approximate." + (ai ? " Speakers, dates and summaries marked AI are written by the AI." : "") + " Christians differ on many prophecies, especially about the end times.</p>";
      }
      // home: the categories with counts
      function drawHome() {
        var n = {}; LIB.items.forEach(function (it) { n[it.cat] = (n[it.cat] || 0) + 1; });
        var h = '<p class="bpf-hint">' + LIB.items.length + " prophecies in Bibley's library, with where Scripture records them fulfilled. Type to search them instantly (works offline); tap Find to ask the AI for more.</p>";
        h += '<div class="bpf-exs">' + EXAMPLES.map(function (x) { return '<button type="button" class="bpf-chip" data-a="ex" data-q="' + esc(x) + '">' + esc(x) + "</button>"; }).join("") + "</div>";
        h += '<div class="bpf-cats"><button type="button" class="bpf-cat" data-a="cat" data-c="all"><span><b>All prophecies</b><small>Every entry in the library</small></span><em>' + LIB.items.length + "</em></button>";
        LIB.cats.forEach(function (c) { if (n[c.id]) h += '<button type="button" class="bpf-cat" data-a="cat" data-c="' + esc(c.id) + '"><span><b>' + esc(c.name) + "</b><small>" + esc(c.desc || "") + "</small></span><em>" + n[c.id] + "</em></button>"; });
        outEl.innerHTML = h + "</div>";
      }
      function catList() { return st.cat === "all" ? LIB.items.slice() : LIB.items.filter(function (it) { return it.cat === st.cat; }); }
      // category or search results (library part), paged, with status filter; fills in KJV text for the shown rows
      function showList() {
        if (!LIB) return;
        var my = ++runId, base = st.view === "cat" ? catList() : st.lib, ai = st.view === "search" ? st.ai : null;
        var aiExtra = ai && ai.results ? ai.results.filter(function (o) { return o.ai || base.indexOf(o) < 0; }) : [];
        var all = base.concat(aiExtra), list = byStatus(base), page = list.slice(0, st.shown), aiList = byStatus(aiExtra);
        st.rows = page.concat(aiList);
        var h = "";
        if (st.view === "cat") h += '<div class="bpf-crumb"><button type="button" class="fx-btn small" data-a="home">\u2039 Categories</button><b>' + esc(st.cat === "all" ? "All prophecies" : catName(st.cat)) + "</b></div>";
        h += filterBar(all);
        if (st.view === "search") h += '<p class="bpf-note">In Bibley\'s library \u2014 ' + list.length + (list.length === 1 ? " match" : " matches") + "</p>";
        h += page.map(function (o, i) { return rowHtml(o, i); }).join("");
        if (!list.length && st.view === "search") h += '<p class="bpf-hint">No library entries match \u201c' + esc(st.q) + "\u201d" + (st.status !== "all" ? " with this status" : "") + ".</p>";
        if (list.length > page.length) h += '<button type="button" class="fx-btn small bpf-more" data-a="more">Show more (' + (list.length - page.length) + ")</button>";
        if (st.view === "search") {
          h += '<p class="bpf-note">More from AI search</p>';
          if (!ai) h += '<button type="button" class="fx-btn small primary bpf-aibtn" data-a="ai">' + ICON + "Search with AI for anything the library misses</button>";
          else if (ai.running) h += '<p class="bpf-status"><span class="bpf-spin" aria-hidden="true"></span>Searching the prophets with AI\u2026</p>' + skeleton(2);
          else if (ai.error) h += '<div class="fx-empty bpf-empty"><b>' + esc(errText(ai.error)) + '</b><span>The library above works offline.</span><button type="button" class="fx-btn small primary" data-a="retry">Try again</button></div>';
          else if (!aiExtra.length) h += '<p class="bpf-hint">' + (ai.none ? "The AI found no prophecies about this." : "The AI found nothing beyond the library.") + "</p>";
          else {
            h += aiList.map(function (o, i) { return rowHtml(o, page.length + i); }).join("");
            if (!aiList.length) h += '<p class="bpf-hint">No AI results with this status.</p>';
            h += '<p class="bpf-foot">Found by AI' + (ai.provider ? " (" + esc(ai.provider) + ")" : "") + "; entries also in the library are shown from the library.</p>";
          }
        }
        h += foot(aiExtra.some(function (o) { return o.ai; }));
        outEl.innerHTML = h;
        var need = page.filter(function (o) { return o.lib && (!o.full || (!kjvOk && !o.ful.length && o.fulRefs.length)); });
        if (need.length) {
          (kjvOk ? Promise.resolve(true) : openBible()).then(function () { return fillTexts(need); }).then(function () { if (my === runId && live()) showList(); }, function () {});
        }
      }
      function runLib() { if (!LIB) return; st.lib = searchLib(st.q); showList(); }
      function runAI() {
        var my = ++st.aiRun, q = st.q; st.ai = { running: true }; if (st.view === "search") showList();
        find(q).then(function (o) {
          if (my !== st.aiRun || !live()) return;
          st.ai = o; showList();
        }, function (e) {
          if (my !== st.aiRun || !live()) return;
          st.ai = { error: String(e && e.message || e) }; showList();
        });
      }
      function draw() { if (!LIB) return; if (st.view === "home") drawHome(); else showList(); }
      function start() {
        outEl.innerHTML = '<p class="bpf-status"><span class="bpf-spin" aria-hidden="true"></span>Opening the prophecy library\u2026</p>' + skeleton(3);
        loadLib().then(function () {
          if (!live()) return;
          if (st.view === "search") { runLib(); if (opts.ai !== false) runAI(); }
          else draw();
          if (st.view === "home") setTimeout(function () { try { input.focus(); } catch (e) {} }, 200);
          if (!kjvOk) openBible().then(function (ok) { if (ok && live() && st.view !== "home") showList(); });
        }, function () {
          if (!live()) return;
          // no library (first visit offline): AI search still works for a typed query
          outEl.innerHTML = '<div class="fx-empty bpf-empty"><b>Couldn\'t open the prophecy library.</b><span>Check the connection and try again.</span><button type="button" class="fx-btn small primary" data-a="reload">Try again</button></div>';
        });
      }
      start();
    });
    document.documentElement.classList.add("bpf-on");
    f.ui.onClose(function () { runId++; document.documentElement.classList.remove("bpf-on"); });
  }
  function closeNotebook() { var N = window.BibleyStudyNB; try { if (N && N.isOpen && N.isOpen()) N.close(); } catch (e) {} }
  function jump(r) {
    if (!r) return;
    var f = FX(); closeNotebook();
    var list = []; for (var v = r.v1; v <= r.v2 && list.length < 40; v++) list.push(v);
    if (f && f.jumpToVerse) f.jumpToVerse(r.b, r.c, r.v1, list.length > 1 ? list : null);
    else if (C() && C().goTo) C().goTo(r.b, r.c);
  }
  async function copy(o) {
    var f = FX(), t = o.p.ref + (o.who ? " (" + o.who + ")" : "") + " - " + (STATUS[o.status] || "") + "\n" +
      (o.p.text ? "\u201c" + o.p.text + (o.p.more ? " \u2026" : "") + "\u201d (KJV)\n" : "") + (o.summary ? o.summary + "\n" : "") +
      (o.ful.length ? (o.status === "fulfilled" ? "Fulfilled in: " : "See: ") + o.ful.map(function (r) { return r.ref; }).join("; ") : ""), ok = false;
    t = t.trim();
    try { ok = f && f.ui && f.ui.copyText ? await f.ui.copyText(t) : (await navigator.clipboard.writeText(t), true); } catch (e) { ok = false; }
    toast(ok ? "Copied " + o.p.ref : "Couldn't copy");
  }

  // Does this text ask about prophecy? (Books search offer and the Study Assistant's "Open Prophecy Finder" button.)
  var WANT_RE = /\b(prophec(?:y|ies)|prophes(?:y|ied|ies)|foretold|foretell|messianic|fulfil(?:l|led|ment|s)?\s+(?:prophec|scripture|of)|end\s*times?|last\s+days|second\s+coming|antichrist|rapture|millenni(?:um|al)|tribulation|seventy\s+weeks|70\s+weeks)\b/i;
  function wants(text) { return WANT_RE.test(String(text || "")); }

  /* ---------- More menu entry (bibley-nav.js builds the menu each time it opens) ---------- */
  function addMenu(menu) {
    if (menu.querySelector('[data-k="bpf"]')) return;
    var b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "menuitem"); b.dataset.k = "bpf";
    b.innerHTML = MENU_ICON + "<span>Prophecy Finder</span>";
    var anchor = menu.querySelector('[data-k="comm"], [data-k="cfa"], [data-k="bxplaces"], [data-k="bxmaps"], [data-k="set"]');
    menu.insertBefore(b, anchor || null);
    b.onclick = function () { try { if (window.BibleyNav && window.BibleyNav.closeMenu) window.BibleyNav.closeMenu(); else menu.remove(); } catch (e) {} open(""); };
  }
  new MutationObserver(function (ms) {
    ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1 && n.classList.contains("bn-menu")) addMenu(n); }); });
  }).observe(document.body, { childList: true });

  window.BibleyProphecy = { version: "9.5", open: open, find: find, wants: wants, icon: ICON, library: loadLib, search: function (q) { return loadLib().then(function () { return searchLib(q); }); },
    _test: { parseAnswer: parseAnswer, parseRefList: parseRefList, resolve: resolve, resolveItem: resolveItem, bookIndex: bookIndex, searchLib: searchLib, mergeAI: mergeAI, fillTexts: fillTexts, SYSTEM: SYSTEM, setKjvOk: function (v) { kjvOk = v; } } };
})();
