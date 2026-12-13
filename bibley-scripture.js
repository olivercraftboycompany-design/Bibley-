/* bibley-scripture.js - Bibley 10.10.7 (2026-12-12): Scripture integrity for AI answers.
   AI answers come as JSON {reply, scripture, interpretation, life}. "scripture" is a list of references only: the AI never writes
   verse words. Each reference is checked against the real number of chapters and verses (VERSE_COUNTS, read from the Bibles bundled
   in bibles/ by tools/build-verse-counts.js: the largest count of the KJV, BSB and WEB), so "John 22:1", "John 3:37" or
   "Hezekiah 3:16" are rejected, and the app then shows the verse text from its own Bible files (index.html fillScripture), never
   words the AI typed. An answer that isn't valid, complete JSON is shown with an "Unchecked AI answer" label instead of being guessed.
   No network, no storage. Public: window.BibleyScripture = { VERSE_COUNTS, chapters(b), verses(b, c), exists(b, c, from, to),
   setResolver(fn), findBook(name), parseRefs(item), parseAnswer(raw), answerText(a), readable(raw) } (also module.exports for tests). */
(function (root) {
  "use strict";
  var PACKED = "31,25,24,26,32,22,24,22,29,32,32,20,18,24,21,16,27,33,38,18,34,24,20,67,34,35,46,22,35,43,55,32,20,31,29,43,36,30,23,23,57,38,34,34,28,34,31,22,33,26|22,25,22,31,23,30,25,32,35,29,10,51,22,31,27,36,16,27,25,26,36,31,33,18,40,37,21,43,46,38,18,35,23,35,35,38,29,31,43,38|17,16,17,35,19,30,38,36,24,20,47,8,59,57,33,34,16,30,37,27,24,33,44,23,55,46,34|54,34,51,49,31,27,89,26,23,36,35,16,33,45,41,50,13,32,22,29,35,41,30,25,18,65,23,31,40,16,54,42,56,29,34,13|46,37,29,49,33,25,26,20,29,22,32,32,18,29,23,22,20,22,21,20,23,30,25,22,19,19,26,68,29,20,30,52,29,12|18,24,17,24,15,27,26,35,27,43,23,24,33,15,63,10,18,28,51,9,45,34,16,33|36,23,31,24,31,40,25,35,57,18,40,15,25,20,20,31,13,31,30,48,25|22,23,18,22|28,36,21,22,12,21,17,22,27,27,15,25,23,52,35,23,58,30,24,42,15,23,29,22,44,25,12,25,11,31,13|27,32,39,12,25,23,29,18,13,19,27,31,39,33,37,23,29,33,43,26,22,51,39,25|53,46,28,34,18,38,51,66,28,29,43,33,34,31,34,34,24,46,21,43,29,53|18,25,27,44,27,33,20,29,37,36,21,21,25,29,38,20,41,37,37,21,26,20,37,20,30|54,55,24,43,26,81,40,40,44,14,47,40,14,17,29,43,27,17,19,8,30,19,32,31,31,32,34,21,30|17,18,17,22,14,42,22,18,31,19,23,16,22,15,19,14,19,34,11,37,20,12,21,27,28,23,9,27,36,27,21,33,25,33,27,23|11,70,13,24,17,22,28,36,15,44|11,20,32,23,19,19,73,18,38,39,36,47,31|22,23,15,17,14,14,10,17,32,3|22,13,26,21,27,30,21,22,35,22,20,25,28,22,35,22,16,21,29,29,34,30,17,25,6,14,23,28,25,31,40,22,33,37,16,33,24,41,30,24,34,17|6,12,8,8,12,10,17,9,20,18,7,8,6,7,5,11,15,50,14,9,13,31,6,10,22,12,14,9,11,12,24,11,22,22,28,12,40,22,13,17,13,11,5,26,17,11,9,14,20,23,19,9,6,7,23,13,11,11,17,12,8,12,11,10,13,20,7,35,36,5,24,20,28,23,10,12,20,72,13,19,16,8,18,12,13,17,7,18,52,17,16,15,5,23,11,13,12,9,9,5,8,28,22,35,45,48,43,13,31,7,10,10,9,8,18,19,2,29,176,7,8,9,4,8,5,6,5,6,8,8,3,18,3,3,21,26,9,8,24,13,10,7,12,15,21,10,20,14,9,6|33,22,35,27,23,35,27,36,18,32,31,28,25,35,33,33,28,24,29,30,31,29,35,34,28,28,27,28,27,33,31|18,26,22,16,20,12,29,17,18,20,10,14|17,17,11,16,16,13,13,14|31,22,26,6,30,13,25,22,21,34,16,6,22,32,9,14,14,7,25,6,17,25,18,23,12,21,13,29,24,33,9,20,24,17,10,22,38,22,8,31,29,25,28,28,25,13,15,22,26,11,23,15,12,17,13,12,21,14,21,22,11,12,19,12,25,24|19,37,25,31,31,30,34,22,26,25,23,17,27,22,21,21,27,23,15,18,14,30,40,10,38,24,22,17,32,24,40,44,26,22,19,32,21,28,18,16,18,22,13,30,5,28,7,47,39,46,64,34|22,22,66,22,22|28,10,27,17,17,14,27,18,11,22,25,28,23,23,8,63,24,32,14,49,32,31,49,27,17,21,36,26,21,26,18,32,33,31,15,38,28,23,29,49,26,20,27,31,25,24,23,35|21,49,30,37,31,28,28,27,27,21,45,13|11,23,5,19,15,11,16,14,17,15,12,14,16,9|20,32,21|15,16,15,13,27,14,17,14,15|21|17,10,10,11|16,13,12,13,15,16,20|15,13,19|17,20,19|18,15,20|15,23|21,13,10,14,11,15,14,23,17,12,17,14,9,21|14,17,18,6|25,23,17,25,48,34,29,34,38,42,30,50,58,36,39,28,27,35,30,34,46,46,39,51,46,75,66,20|45,28,35,41,43,56,37,38,50,52,33,44,37,72,47,20|80,52,38,44,39,49,50,56,62,42,54,59,35,35,32,31,37,43,48,47,38,71,56,53|51,25,36,54,47,71,53,59,41,42,57,50,38,31,27,33,26,40,42,31,25|26,47,26,37,42,15,60,40,43,48,30,25,52,28,41,40,34,28,41,38,40,30,35,27,27,32,44,31|32,29,31,25,21,23,25,39,33,21,36,21,14,26,33,27|31,16,23,21,13,20,40,13,27,33,34,31,13,40,58,24|24,17,18,18,21,18,16,24,15,18,33,21,14|24,21,29,31,26,18|23,22,21,32,33,24|30,30,21,23|29,23,25,18|10,20,13,18,28|12,17,18|20,15,16,16,25,21|18,26,17,22|16,15,15|25|14,18,19,16,14,20,28,13,28,39,40,29,25|27,26,18,17,20|25,25,22,19,14|21,22,18|10,29,24,21,21|13|14|25|20,29,22,11,14,17,17,13,21,11,19,17,18,20,8,21,18,24,21,15,27,21";
  var VERSE_COUNTS = PACKED.split("|").map(function (r) { return r.split(",").map(Number); });
  // the 66 books in Bibley's order (index.html BOOKS[i][1] is the display name used on chips)
  var NAMES = ["Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth","1 Samuel","2 Samuel","1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther","Job","Psalm","Proverbs","Ecclesiastes","Song of Songs","Isaiah","Jeremiah","Lamentations","Ezekiel","Daniel","Hosea","Joel","Amos","Obadiah","Jonah","Micah","Nahum","Habakkuk","Zephaniah","Haggai","Zechariah","Malachi","Matthew","Mark","Luke","John","Acts","Romans","1 Corinthians","2 Corinthians","Galatians","Ephesians","Philippians","Colossians","1 Thessalonians","2 Thessalonians","1 Timothy","2 Timothy","Titus","Philemon","Hebrews","James","1 Peter","2 Peter","1 John","2 John","3 John","Jude","Revelation"];
  var EXTRA = { psalms: 18, "song of solomon": 21, song: 21, canticles: 21, revelations: 65, "revelation of john": 65, gen: 0, exod: 1, ex: 1, lev: 2, num: 3, deut: 4, josh: 5, judg: 6, ps: 18, psa: 18, prov: 19, eccl: 20, isa: 22, jer: 23, lam: 24, ezek: 25, dan: 26, hos: 27, obad: 30, mic: 32, hab: 34, zeph: 35, hag: 36, zech: 37, mal: 38, matt: 39, mt: 39, mk: 40, lk: 41, jn: 42, rom: 44, gal: 47, eph: 48, phil: 49, col: 50, heb: 57, jas: 58, rev: 65 };
  function builtinFind(name) {
    var n = String(name || "").toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
    n = n.replace(/^(i|first) /, "1 ").replace(/^(ii|second) /, "2 ").replace(/^(iii|third) /, "3 ").replace(/^([123])([a-z])/, "$1 $2");
    for (var i = 0; i < NAMES.length; i++) if (NAMES[i].toLowerCase() === n) return i;
    if (EXTRA[n] !== undefined) return EXTRA[n];
    var m = /^([123]) (sam|kgs|ki|chr|chron|cor|thess|thes|tim|pet|pt|jn|jo|john)$/.exec(n);
    if (m) { var base = { sam: 8, kgs: 10, ki: 10, chr: 12, chron: 12, cor: 45, thess: 51, thes: 51, tim: 53, pet: 59, pt: 59, jn: 61, jo: 61, john: 61 }[m[2]], k = +m[1] - 1;
      if (base === 61 ? k <= 2 : k <= 1) return base + k; }
    return -1;
  }
  var resolver = builtinFind;
  function setResolver(fn) { resolver = typeof fn === "function" ? fn : builtinFind; }
  function findBook(name) { var i = resolver(name); return typeof i === "number" && i >= 0 && i < 66 ? i : -1; }
  function chapters(b) { return (VERSE_COUNTS[b] || []).length; }
  function verses(b, c) { return (VERSE_COUNTS[b] || [])[c - 1] || 0; }
  function exists(b, c, from, to) { var n = verses(b, c); if (to == null) to = from; return !!n && from >= 1 && to >= from && to <= n; }

  // one Scripture item -> its references (checked), the ones that don't exist, and whether the item carried words besides references
  var REF = /((?:[123]|I{1,3}|First|Second|Third)\s?[A-Za-z]+|Song of (?:Solomon|Songs)|[A-Za-z]+)\.?\s+(\d{1,3})(?:\s*:\s*(\d{1,3})(?:\s*[-\u2010-\u2015]\s*(\d{1,3})(?:\s*:\s*(\d{1,3}))?)?)?(?!\d|\s*:\s*\d)/g;
  var NOT_BOOK = /^(chapter|chapters|verse|verses|version|page|step|part|and|or|to|see|also|cf|in|on|at|by|of|the|v|vv)$/i;
  function seg(b, c, from, to, whole) {
    var name = NAMES[b];
    return { bookIdx: b, chapter: c, from: from, to: to, whole: !!whole, ref: name + " " + c + ":" + from + (to !== from ? "-" + to : ""), label: whole ? name + " " + c : name + " " + c + ":" + from + (to !== from ? "-" + to : "") };
  }
  function parseRefs(item) {
    var s = String(item == null ? "" : item).replace(/\u00a0/g, " "), refs = [], bad = [], m, rest = s;
    REF.lastIndex = 0;
    while ((m = REF.exec(s))) {
      var word = m[1].replace(/\s+/g, " "), c = +m[2], v1 = m[3] ? +m[3] : null, v2 = m[4] ? +m[4] : null, c2 = m[5] ? +m[5] : null;
      if (NOT_BOOK.test(word) && !m[3]) continue;
      var b = findBook(word);
      if (b < 0) {
        if (NOT_BOOK.test(word) || (!m[3] && !/^(?:[123]|I{1,3}|First|Second|Third)\s/.test(word) && !/^[A-Z]/.test(word))) continue;   // "about 3 times" is not a reference
        bad.push({ label: m[0].trim(), why: "book" }); rest = rest.replace(m[0], " "); continue;
      }
      rest = rest.replace(m[0], " ");
      var label = NAMES[b] + " " + c + (v1 != null ? ":" + v1 + (v2 != null ? "-" + v2 + (c2 != null ? ":" + c2 : "") : "") : "");
      if (c < 1 || c > chapters(b)) { bad.push({ label: label, why: "chapter", bookIdx: b }); continue; }
      if (v1 == null) { refs.push(seg(b, c, 1, verses(b, c), true)); continue; }
      if (c2 != null) {   // "John 7:53-8:11": v2 is the second chapter
        var ch2 = v2, vEnd = c2;
        if (ch2 !== c + 1 || ch2 > chapters(b) || !exists(b, c, v1) || !exists(b, ch2, 1, vEnd)) { bad.push({ label: label, why: "verse", bookIdx: b }); continue; }
        // 10.10.12: one reference for the whole passage (it was cut to "John 7:53" on the chip); chapter2/to2 carry the second part
        var sp = seg(b, c, v1, verses(b, c)); sp.chapter2 = ch2; sp.to2 = vEnd;
        sp.ref = sp.label = NAMES[b] + " " + c + ":" + v1 + "-" + ch2 + ":" + vEnd;
        refs.push(sp); continue;
      }
      var to = v2 != null ? v2 : v1;
      if (!exists(b, c, v1, to)) { bad.push({ label: label, why: "verse", bookIdx: b }); continue; }
      refs.push(seg(b, c, v1, to));
    }
    var extra = rest.replace(/[\s,;:.()\[\]\u2013\u2014"'\u201c\u201d\u2018\u2019-]+/g, " ").trim().split(/\s+/).filter(function (w) { return /[a-z]{2}/i.test(w) && !/^(and|see|also|cf|kjv|bsb|web|esv|niv|nlt|vv?)$/i.test(w); });
    return { refs: refs, bad: bad, words: extra.length >= 2 };
  }

  var stripThink = function (t) { return String(t || "").replace(/<think>[\s\S]*?<\/think>/g, "").replace(/^[\s\S]*<\/think>/, "").replace(/<\/?think>/g, ""); };
  function keyOf(k) { return String(k).toLowerCase().replace(/[^a-z]/g, ""); }
  var KEYS = { reply: "reply", scripture: "scripture", scriptures: "scripture", references: "scripture", verses: "scripture", interpretation: "interpretation", life: "life", foryourlife: "life" };
  // the AI's raw output -> { ok:true, answer } | { ok:false, why: "not-json" | "malformed" | "incomplete", text }
  function parseAnswer(raw) {
    var t = stripThink(raw).trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
    var i = t.indexOf("{"), j = t.lastIndexOf("}");
    if (i < 0) return { ok: false, why: "not-json", text: t };
    if (j < i) return { ok: false, why: "malformed", text: readable(t) };
    var o; try { o = JSON.parse(t.slice(i, j + 1)); } catch (e) { return { ok: false, why: "malformed", text: readable(t) }; }
    if (!o || typeof o !== "object" || Array.isArray(o)) return { ok: false, why: "malformed", text: readable(t) };
    var f = {}; Object.keys(o).forEach(function (k) { var n = KEYS[keyOf(k)]; if (n && f[n] === undefined) f[n] = o[k]; });
    var str = function (v) { return typeof v === "string"; };
    if (!str(f.reply) || !f.reply.trim() || !Array.isArray(f.scripture) || !str(f.interpretation) || !str(f.life)) return { ok: false, why: "incomplete", text: readable(t) };
    var refs = [], rejected = [], notRefs = 0, stripped = 0, seen = {};
    f.scripture.slice(0, 12).forEach(function (it) {
      var s = str(it) ? it : it && typeof it === "object" ? (it.ref || it.reference || "") : "";
      var p = parseRefs(s);
      if (!p.refs.length && !p.bad.length) { notRefs++; return; }
      if (p.words) stripped++;   // the AI added verse words next to the reference: only the reference is kept
      p.refs.forEach(function (r) { if (!seen[r.ref]) { seen[r.ref] = 1; refs.push(r); } });
      p.bad.forEach(function (r) { rejected.push(r); });
    });
    return { ok: true, answer: { reply: f.reply.trim(), refs: refs.slice(0, 8), rejected: rejected, notRefs: notRefs, stripped: stripped, interpretation: f.interpretation.trim(), life: f.life.trim() } };
  }
  // labelled plain text of a checked answer (chat history, older apps): references only, never verse words
  function answerText(a) {
    var out = [a.reply];
    var refs = (a.refs || []).map(function (r) { return r.label; }).concat((a.rejected || []).map(function (r) { return r.label; }));
    if (refs.length) out.push("Scripture:\n" + refs.join("\n"));
    if (a.interpretation) out.push("Interpretation:\n" + a.interpretation);
    if (a.life) out.push("For your life:\n" + a.life);
    return out.join("\n\n");
  }
  // broken or incomplete JSON -> its text pieces in reading order with the usual labels (shown under "Unchecked AI answer", never as checked)
  function readable(t) {
    t = String(t || "");
    if (t.indexOf("{") < 0) return t.trim();
    var parts = { reply: [], scripture: [], interpretation: [], life: [] }, re = /"([A-Za-z_ ]{2,30})"\s*:\s*(\[[^\]]*\]?|"(?:[^"\\]|\\.)*"?)/g, m, any = false;
    var unq = function (s) { s = s.replace(/^"|"$/g, ""); try { return JSON.parse('"' + s.replace(/\\$/, "") + '"'); } catch (e) { return s.replace(/\\n/g, "\n").replace(/\\"/g, '"'); } };
    while ((m = re.exec(t))) {
      var k = KEYS[keyOf(m[1])]; if (!k) continue; any = true;
      if (m[2].charAt(0) === "[") { var items = m[2].match(/"(?:[^"\\]|\\.)*"/g) || []; items.forEach(function (x) { parts.scripture.push(unq(x)); }); }
      else parts[k].push(unq(m[2]));
    }
    if (!any) return t.replace(/[{}\[\]]/g, " ").replace(/[ \t]+/g, " ").trim();
    var out = [parts.reply.join(" ")];
    if (parts.scripture.length) out.push("Scripture:\n" + parts.scripture.join("\n"));
    if (parts.interpretation.length) out.push("Interpretation:\n" + parts.interpretation.join(" "));
    if (parts.life.length) out.push("For your life:\n" + parts.life.join(" "));
    return out.filter(Boolean).join("\n\n").trim();
  }
  var api = { VERSE_COUNTS: VERSE_COUNTS, NAMES: NAMES, chapters: chapters, verses: verses, exists: exists, setResolver: setResolver, findBook: findBook, parseRefs: parseRefs, parseAnswer: parseAnswer, answerText: answerText, readable: readable };
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.BibleyScripture = api;
})(typeof window !== "undefined" ? window : null);
