/* bibley-v3.js - Bibley 8.7 (2026-12-02): the "Bibley 3.0" on-device model.
   Bibley 3.0 = Qwen3 0.6B (the same WebLLM / Transformers.js builds as Bibley 2.1, so the files are shared) + a "word brain"
   that runs before the language model and needs no download beyond small lazy data files:
     1. An intent router: fast rules (Strong's numbers like H430 / G26, Hebrew and Greek script, verse references,
        greetings) and then a tiny classifier (hashed word + bigram logistic regression, 33 KB, b3-router.json, trained on
        CPU from 5,400 labelled example questions). Intents: ref (read a verse), search (find a verse), define (English,
        Hebrew or Greek word / Strong's number), original (the Hebrew or Greek of a verse), chat (small talk), ask (a
        general Bible question, which goes to the language model with KJV retrieval).
     2. Grounded answers built only from the data: KJV (bibles/kjv.json.gz), KJV with Strong's tags (wd-*.json, 8.0),
        Strong's Hebrew and Greek dictionaries (wl-*.json, openscriptures) and where each word occurs (wc-*.json),
        the Hebrew Old Testament (b3-heb-*.json, Open Scriptures Hebrew Bible / WLC, CC BY 4.0, in KJV verse numbers),
        the Greek New Testament (b3-grk-*.json, Robinson-Pierpont Byzantine Textform 2018, public domain),
        Webster's 1913 dictionary (b3-web-*.json, public domain, Project Gutenberg #29765) and form / transliteration
        indexes (b3-fh.json, b3-fg.json, b3-tr.json). When something is not in the data, the answer says so.
     3. The language model only handles conversation and open questions. If it can't load here (no WebAssembly, too little
        memory, offline before the first download) or Lite mode is on, Bibley 3.0 still answers every lookup and gives verse
        search results for open questions.
   Data files are cached in Cache Storage "b3-data-v1" (kept across app updates) so they work offline once used;
   "Download for offline" in Settings > AI Engine fetches them all.
   Stored: localStorage "bibley_v3_v1" = { lite: boolean }. */
(function () {
  "use strict";
  var ID = "bibley-3.0", NAME = "Bibley 3.0", PREF = "bibley_v3_v1", DATA_CACHE = "b3-data-v1";
  var GH = "https://olivercraftboycompany-design.github.io/Bibley-/";
  var base = function () { return location.hostname === "appassets.androidplatform.net" ? GH : ""; };
  var IDX = {
    heb: [[0, 5, "b3-heb-1.json"], [6, 14, "b3-heb-2.json"], [15, 24, "b3-heb-3.json"], [25, 38, "b3-heb-4.json"]],
    grk: [[39, 50, "b3-grk-1.json"], [51, 65, "b3-grk-2.json"]],
    web: [["a", "b3-web-1.json"], ["deceit", "b3-web-2.json"], ["influence", "b3-web-3.json"], ["prussian", "b3-web-4.json"], ["tuck", "b3-web-5.json"]]
  };
  var ALL_FILES = ["b3-router.json", "b3-tr.json", "b3-fh.json", "b3-fg.json"].concat(IDX.heb.map(function (x) { return x[2]; }), IDX.grk.map(function (x) { return x[2]; }), IDX.web.map(function (x) { return x[1]; }),
    ["sx-index.json", "wl-h-1.json", "wl-h-2.json", "wl-g-1.json", "wc-h-1.json", "wc-g-1.json", "wd-1.json", "wd-2.json", "wd-3.json", "wd-4.json", "wd-5.json", "wd-6.json", "wd-7.json", "wd-8.json", "wd-9.json", "wd-10.json", "wd-11.json"]);
  var SIZE_MB = 31;   // all of the above, uncompressed (GitHub Pages sends them gzipped, about 9 MB)
  function L() { return window.BibleyLocalAI; }
  function prefs() { var p = {}; try { p = JSON.parse(localStorage.getItem(PREF)) || {}; } catch (e) {} return { lite: p.lite === true || (p.lite == null && autoLite()) }; }
  function setPrefs(p) { var c = Object.assign(prefs(), p || {}); try { localStorage.setItem(PREF, JSON.stringify(c)); } catch (e) {} return c; }
  // v8.7.1: Lite (look-ups only) is the default on devices without WebGPU or with 4 GB of memory or less, until the person
  // picks for themselves ("Use full model" in the AI panel, the engine menu or Settings > AI Engine).
  function autoLite() { return typeof WebAssembly !== "object" || !navigator.gpu || (navigator.deviceMemory != null && navigator.deviceMemory <= 4); }

  /* ---------------- data (lazy, cached for offline) ---------------- */
  var files = {};
  function getJSON(f) {
    if (files[f]) return files[f];
    files[f] = (async function () {
      var url = base() + f, c = null;
      try { if (window.caches) { c = await caches.open(DATA_CACHE); var hit = await c.match(url); if (hit) return await hit.json(); } } catch (e) { c = null; }
      var r = await fetch(url);
      if (!r.ok) throw new Error(f + " " + r.status);
      if (c) { try { await c.put(url, r.clone()); } catch (e) {} }
      return await r.json();
    })();
    files[f].catch(function () { delete files[f]; });
    return files[f];
  }
  async function cachedCount() {
    try { if (!window.caches) return 0; var c = await caches.open(DATA_CACHE), ks = await c.keys(), have = {}; ks.forEach(function (k) { have[k.url.split("/").pop()] = 1; }); return ALL_FILES.filter(function (f) { return have[f]; }).length; } catch (e) { return 0; }
  }
  async function downloadAll(onProg) {
    var done = 0; for (var i = 0; i < ALL_FILES.length; i++) { await getJSON(ALL_FILES[i]); done++; if (onProg) try { onProg(Math.round(done / ALL_FILES.length * 100)); } catch (e) {} }
    return done;
  }
  async function clearData() { files = {}; try { if (window.caches) await caches.delete(DATA_CACHE); } catch (e) {} }
  async function sx() { return getJSON("sx-index.json"); }
  async function lex(p, n) {   // p = "H" | "G" -> [lemma, translit, pron, def, kjv renderings, derivation] or null
    var m = await sx(), list = (m.wl || {})[p.toLowerCase()] || [], f = null; list.forEach(function (x) { if (n >= x[0]) f = x[1]; });
    if (!f) return null; var d = await getJSON(f); return d.e[String(n)] || null;
  }
  async function conc(p, n) {
    var m = await sx(), list = (m.wc || {})[p.toLowerCase()] || [], f = null; list.forEach(function (x) { if (n >= x[0]) f = x[1]; });
    if (!f) return null; var d = await getJSON(f); return d.e[String(n)] || null;
  }
  async function kjvTagged(b) { var m = await sx(), e = (m.wd || []).find(function (x) { return b >= x[0] && b <= x[1]; }); if (!e) return null; var d = await getJSON(e[2]); return d[String(b)] || null; }
  async function origBook(b) { var list = b < 39 ? IDX.heb : IDX.grk, e = list.find(function (x) { return b >= x[0] && b <= x[1]; }); if (!e) return null; var d = await getJSON(e[2]); return d[String(b)] || null; }
  async function webster(w) {
    w = String(w || "").toLowerCase(); var f = IDX.web[0][1]; IDX.web.forEach(function (x) { if (w >= x[0]) f = x[1]; });
    var d = await getJSON(f); return d[w] || null;
  }

  /* ---------------- normalising Hebrew, Greek and transliterations ---------------- */
  function hcons(s) { return String(s || "").normalize("NFD").replace(/[^\u05D0-\u05EA]/g, "").replace(/[\u05DA\u05DD\u05DF\u05E3\u05E5]/g, function (c) { return { "\u05DA": "\u05DB", "\u05DD": "\u05DE", "\u05DF": "\u05E0", "\u05E3": "\u05E4", "\u05E5": "\u05E6" }[c]; }); }
  function gnorm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\u0342-\u0345]/g, "").replace(/\u03c2/g, "\u03c3").replace(/[^\u03b1-\u03c9]/g, ""); }
  function tnorm(s) {
    s = String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u02bc\u02bd'`\u2019\u2018\u02be\u02bf\-\s.]/g, "").replace(/[^a-z]/g, "");
    [["ch", "h"], ["kh", "h"], ["sh", "s"], ["tz", "s"], ["ts", "s"], ["ph", "f"], ["th", "t"], ["c", "s"], ["q", "k"], ["ow", "o"], ["uw", "u"], ["iy", "i"], ["ee", "i"], ["oo", "u"], ["w", "v"], ["j", "y"]].forEach(function (p) { s = s.split(p[0]).join(p[1]); });
    return s.replace(/(.)\1+/g, "$1");
  }
  var HEB_RE = /[\u05D0-\u05EA]/, GRK_RE = /[\u0370-\u03FF\u1F00-\u1FFF]/;
  var RLI = "\u2067", PDI = "\u2069";
  function heb(s) { return RLI + s + PDI; }
  function stripPunct(w) { return String(w || "").replace(/[,.;:\u00b7\u0387\u037e!?\u2019\u02bc()\[\]"]+$/g, "").replace(/^[("\[]+/, ""); }

  /* ---------------- the router ---------------- */
  var RT = null;
  async function router() {
    if (RT) return RT;
    var j = await getJSON("b3-router.json"), bin = atob(j.w), w = new Int8Array(bin.length);
    for (var i = 0; i < bin.length; i++) { var c = bin.charCodeAt(i); w[i] = c > 127 ? c - 256 : c; }
    var books = {}; j.books.forEach(function (b) { books[b] = 1; });
    RT = { labels: j.labels, nb: j.nb, scale: j.scale, bias: j.bias, w: w, books: books };
    return RT;
  }
  function fnv(s) { var h = 0x811c9dc5, b = new TextEncoder().encode(s); for (var i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
  function rtoks(s, books) {
    s = String(s || "").toLowerCase().replace(/\b[hg]\s?\d{1,4}\b/g, " zstrongs ").replace(/[\u0590-\u05ff]+/g, " zheb ").replace(/[\u0370-\u03ff\u1f00-\u1fff]+/g, " zgrk ");
    var t = s.match(/[a-z']+|\d+/g) || [], out = [];
    t.forEach(function (w, i) { if (/^\d+$/.test(w)) { out.push("<n>"); return; } w = w.replace(/'/g, ""); if (books[w] && i + 1 < t.length && /^\d+$/.test(t[i + 1])) { out.push("<book>"); return; } out.push(w); });
    return out;
  }
  function classify(q) {
    var t = rtoks(q, RT.books), f = ["b:" + (t[0] || ""), "len:" + Math.min(t.length, 8)];
    t.forEach(function (w) { f.push("u:" + w); }); for (var i = 0; i + 1 < t.length; i++) f.push("bi:" + t[i] + "_" + t[i + 1]);
    var seen = {}, K = RT.labels.length, s = RT.bias.slice();
    f.forEach(function (x) { var h = fnv(x) % RT.nb; if (seen[h]) return; seen[h] = 1; for (var k = 0; k < K; k++) s[k] += RT.w[h * K + k] * RT.scale; });
    var mx = Math.max.apply(null, s), e = s.map(function (x) { return Math.exp(x - mx); }), z = e.reduce(function (a, b) { return a + b; }, 0), best = 0;
    for (var k2 = 1; k2 < K; k2++) if (s[k2] > s[best]) best = k2;
    return { label: RT.labels[best], p: e[best] / z };
  }
  var STRONGS_RE = /\b(?:strong'?s\s*(?:number\s*|no\.?\s*|#\s*)?)?([HhGg])\s?0*(\d{1,4})[a-z]?\b/g;
  var BARE_STRONGS_RE = /\bstrong'?s\s*(?:number\s*|no\.?\s*|#\s*)?0*(\d{1,4})\b/i;
  var LANG_RE = /\b(hebrew|greek|aramaic|original(?:\s+language)?|interlinear|strong'?s|lexicon|underlying|originally)\b/i;
  var THIS_RE = /\b(this|that|the)\s+(verse|passage)\b|\bhere\b|\bin it\b/i;
  var GREET = [
    [/^(hi|hello|hey|hiya|yo|sup|howdy|greetings|good (morning|afternoon|evening)|morning|evening|hey bibley|hi bibley|hello bibley|shalom)\b[\s!,.]*(how are (you|u)( doing| today)?|how's it going|what's up)?[\s!?.]*$/i, "greet"],
    [/^(how are (you|u)( doing| today)?|how's it going|how is it going|what's up|whats up|how do you do)[\s!?.]*$/i, "howareyou"],
    [/^(thanks|thank you|thank u|thx|ty|cheers|much appreciated)( so much| a lot| very much| bibley)?[\s!.]*$/i, "thanks"],
    [/^(bye|goodbye|good bye|see (you|ya)( later)?|good ?night|later|farewell)[\s!.]*$/i, "bye"],
    [/^(who are you|what are you|what is your name|what's your name|are you an? (ai|robot|bot|person|human)|what can you do|what do you do|how do you work|what version are you|are you bibley)[\s?!.]*$/i, "who"],
    [/^(ok|okay|k|cool|nice|awesome|great|got it|alright|sure|yes|yeah|yep|no|nope|lol|haha|wow|amen)[\s!.]*$/i, "ack"],
    [/^(?:(?:i(?:'m| am| feel| had| have had)|feeling|today (?:was|is)|it(?:'s| was| has been| is)|kind of|so|really|very|just|a|an|been|such|pretty|super|\s)+)\s*(long day|tired|exhausted|worn out|stressed|stressed out|sad|down|anxious|worried|lonely|happy|great day|good day|bad day|hard day|rough day|upset|angry|scared|afraid|bored|sick)\b[\w\s,.!']{0,40}$/i, "feel"],
    [/^(?:my name is|i am|i'm|call me)\s+([A-Z][a-z]{1,20})[\s!.]*$/i, "name"]
  ];
  function greetKind(q) { var s = String(q || "").trim(); for (var i = 0; i < GREET.length; i++) { var m = GREET[i][0].exec(s); if (m) return { kind: GREET[i][1], m: m }; } return null; }
  function langOf(q) { return /\bgreek\b/i.test(q) ? "G" : (/\b(hebrew|aramaic)\b/i.test(q) ? "H" : ""); }
  function hasVerseNum(q) { return /\d+\s*:\s*\d+/.test(q); }
  var FILLER = /\b(read|show|open|quote|recite|look up|go to|give|me|please|kjv|the|text|of|what|does|do|is|say|says|can|you|verse|chapter|whats|what's|it|to|for|in|tell|about)\b/gi;

  // route(q, ctx) -> { intent, why, conf, ...slots }
  async function route(q, ctx) {
    q = String(q || "").trim(); await router();
    var S = [], m; STRONGS_RE.lastIndex = 0;
    while ((m = STRONGS_RE.exec(q))) { var p = m[1].toUpperCase(), n = +m[2]; if (n > 0 && ((p === "H" && n <= 8674) || (p === "G" && n <= 5624))) S.push(p + n); }
    if (S.length) return { intent: "define", why: "strongs", conf: 1, strongs: S.slice(0, 4) };
    var bare = BARE_STRONGS_RE.exec(q); if (bare) return { intent: "define", why: "strongs", conf: 0.9, strongs: [(langOf(q) || "H") + (+bare[1])].concat(langOf(q) ? [] : ["G" + (+bare[1])]).filter(function (x) { return +x.slice(1) <= (x[0] === "H" ? 8674 : 5624); }) };
    var refs = (L().findByReference(q) || []), hasHeb = HEB_RE.test(q), hasGrk = GRK_RE.test(q);
    if (hasHeb || hasGrk) {
      if (refs.length) return { intent: "original", why: "script+ref", conf: 1, ref: refs[0], lang: hasHeb ? "H" : "G" };
      return { intent: "define", why: "script", conf: 1, script: q, lang: hasHeb ? "H" : "G" };
    }
    var g = greetKind(q); if (g && g.kind !== "feel") return { intent: "chat", why: "greeting", conf: 1, chat: g.kind, name: g.kind === "name" ? g.m[1] : "", m: g.m };
    // v9.1: "I'm stressed" etc. is answered by the language model (feelReply() is the Lite-mode fallback)
    var target = targetWord(q);
    if (refs.length && LANG_RE.test(q)) return { intent: "original", why: "ref+lang", conf: 1, ref: refs[0], lang: langOf(q) || (refs[0].b < 39 ? "H" : "G"), target: target, verseGiven: hasVerseNum(q) };
    if (refs.length && !q.replace(/\b([123]|i{1,3}|first|second|third)?\s*[a-z]+\.?\s*\d{1,3}(\s*:\s*\d{1,3}(\s*[-\u2013\u2014]\s*\d{1,3})?)?/gi, " ").replace(FILLER, " ").replace(/[^a-z]+/gi, "").length)
      return { intent: "ref", why: "reference", conf: 1, refs: refs, chapterOnly: !hasVerseNum(q) };
    if (LANG_RE.test(q) && THIS_RE.test(q) && ctx && ctx.ref) { var cr = L().findByReference(ctx.ref); if (cr.length) return { intent: "original", why: "lang+on-screen verse", conf: 0.95, ref: cr[0], lang: langOf(q) || (cr[0].b < 39 ? "H" : "G"), target: target, verseGiven: true }; }
    // v9.1 (Oliver: "i want it to be like a normal ai"): only exact look-ups are hard-routed (a verse reference, Strong's numbers,
    // Hebrew / Greek script, a verse's original words, an explicit "define / what does X mean", "find me a verse about X").
    // Everything else goes to the language model: Bible questions with the verses found as context ("bible"), anything else
    // answered directly and honestly ("general"). The classifier only breaks ties now; it never forces a Bible search.
    if (FIND_RE.test(q)) return { intent: "search", why: "find a verse", conf: 1, refs: refs.length ? refs : undefined };
    var term = target || defineTerm(q);
    if (term && (target || !refs.length) && (target || DEF_RE.test(q) || q.split(/\s+/).length <= 2)) return { intent: "define", why: "define", conf: 1, term: term, lang: langOf(q) };
    if (/\b(original|hebrew|greek|interlinear)\b/i.test(q) && refs.length) return { intent: "original", why: "ref+lang", conf: 0.9, ref: refs[0], lang: langOf(q) || (refs[0].b < 39 ? "H" : "G"), target: target, verseGiven: hasVerseNum(q) };
    var c = classify(q), bible = isBibleQ(q, ctx, refs);
    if (g && g.kind === "feel") bible = false;
    return { intent: bible ? "ask" : "chat", kind: bible ? "bible" : "general", why: bible ? "bible question" : "general question", conf: Math.round(c.p * 100) / 100, cls: c.label, refs: refs.length ? refs : undefined };
  }
  var FIND_RE = /\b(find|show|give|get|list)\s+(me\s+)?(a\s+|the\s+|some\s+|any\s+)?(bible\s+)?(verses?|scriptures?|passages?)\b|\b(verses?|scriptures?|passages?)\s+(about|on|for|that\s+(says?|talks?)|where|when|to\s+help)\b|\bwhere\s+(in\s+the\s+bible|does\s+(it|the\s+bible)\s+say)\b|\bwhat\s+verse\s+(says|is\s+about|talks)\b|\bwhich\s+verse\b/i;
  var DEF_RE = /\b(mean|means|meaning|define|definition|stand for)\b/i;
  // A Bible question: names a book, a Bible person / place / term, or is about the verse on screen ("this verse").
  var BIBLE_WORDS = ("bible biblical scripture scriptures verse verses chapter testament gospel gospels god god's lord jesus jesus' christ christ's messiah holy spirit ghost " +
    "prophet prophets prophecy apostle apostles disciple disciples parable parables psalm psalms proverb sin sins sinner grace salvation saved faith gospel heaven hell " +
    "angel angels satan devil demon demons pharisee pharisees sadducees sabbath covenant israel israelites hebrews jew jews jewish gentile gentiles temple tabernacle " +
    "ark church baptism baptized resurrection crucifixion cross crucified resurrected repent repentance righteous righteousness redemption atonement trinity " +
    "pray prayer prayers worship tithe commandment commandments law creation eden flood exodus passover pentecost revelation apocalypse rapture antichrist " +
    "adam eve cain abel noah abraham abram sarah isaac rebekah jacob esau joseph moses aaron miriam joshua caleb gideon samson ruth naomi boaz samuel saul david " +
    "goliath jonathan solomon elijah elisha isaiah jeremiah ezekiel daniel jonah job esther mordecai nehemiah ezra hosea micah malachi mary martha lazarus " +
    "peter simon andrew james john matthew thomas judas paul saul barnabas timothy titus silas stephen philip nicodemus zacchaeus pilate herod caiaphas " +
    "jerusalem bethlehem nazareth galilee egypt babylon canaan jordan sinai zion judah judea samaria pharaoh goliath nebuchadnezzar lot jezebel ahab hezekiah " +
    "beatitudes sermon mount lord's eucharist communion apostles' kjv nativity christmas easter crucify blessed amen hallelujah").split(" ");
  var BW = {}; BIBLE_WORDS.forEach(function (w) { if (w) BW[w] = 1; });
  function isBibleQ(q, ctx, refs) {
    if (refs && refs.length) return true;
    if (ctx && ctx.ref && /\b(this|that|these|the)\s+(verse|passage|chapter)\b|\bhere\b|\bit\s+mean/i.test(q)) return true;
    var t = String(q || "").toLowerCase().match(/[a-z']+/g) || [];
    for (var i = 0; i < t.length; i++) { var w = t[i].replace(/'s$/, ""); if (BW[w] || BW[t[i]] || (RT && RT.books[w])) return true; }
    return false;
  }
  // "Greek word for word in John 1:1" -> "word"; "what does love mean in 1 John 4:8" -> "love"
  function targetWord(q) {
    var s = String(q || "").toLowerCase().replace(/[?!.]+$/, "");
    var m = /\b(?:greek|hebrew|aramaic|original)\s+(?:word|term)?\s*(?:for|behind|of|used for)\s+["\u201c']?([a-z' -]+?)["\u201d']?\s+(?:in|at|from)\s+(?:[123]\s*)?[a-z]+\.?\s*\d/.exec(s) ||
      /\bwhat\s+(?:greek|hebrew)\s+word\s+is\s+(?:used\s+)?(?:for|behind)\s+["\u201c']?([a-z' -]+?)["\u201d']?(?:\s+(?:in|at)\b|$)/.exec(s) ||
      /\bwhat\s+does\s+["\u201c']?([a-z' -]+?)["\u201d']?\s+mean\s+in\s+(?:the\s+)?(?:greek|hebrew|original)?\s*(?:of\s+|in\s+)?(?:[123]\s*)?[a-z]+\.?\s*\d/.exec(s) ||
      /\b(?:greek|hebrew)\s+(?:word\s+)?(?:for|of)\s+["\u201c']?([a-z' -]+?)["\u201d']?$/.exec(s) ||
      /\bwhat\s+is\s+(?:the\s+)?(?:greek|hebrew)\s+(?:word\s+)?for\s+["\u201c']?([a-z' -]+?)["\u201d']?$/.exec(s) ||
      /\bwhat\s+is\s+["\u201c']?([a-z' -]+?)["\u201d']?\s+in\s+(?:greek|hebrew)$/.exec(s) ||
      /\bhow\s+do\s+you\s+say\s+["\u201c']?([a-z' -]+?)["\u201d']?\s+in\s+(?:greek|hebrew)$/.exec(s);
    if (!m) return "";
    var w = m[1].replace(/^(the|a|an|word)\s+/, "").trim();
    return w && w.split(" ").length <= 3 && !/^(this|that|it|here)$/.test(w) ? w : "";
  }
  function defineTerm(q) {
    var s = String(q || "").trim().replace(/[?!.]+$/, ""), low = s.toLowerCase();
    var m = /\bwhat\s+(?:does|do|did|is)\s+(?:the\s+)?(?:word\s+|term\s+|name\s+)?["\u201c']?(.+?)["\u201d']?\s+(?:mean|means|stand for)\b/i.exec(s) ||
      /\bwhat'?s\s+["\u201c']?(.+?)["\u201d']?\s+mean\b/i.exec(s) ||
      /\bdefine\s+(?:the\s+)?(?:word\s+|term\s+)?["\u201c']?(.+?)["\u201d']?$/i.exec(s) ||
      /\b(?:meaning|definition)\s+of\s+(?:the\s+)?(?:word\s+|term\s+)?["\u201c']?(.+?)["\u201d']?$/i.exec(s) ||
      /^["\u201c']?(.+?)["\u201d']?\s+(?:meaning|definition|defined)$/i.exec(s) ||
      /\b(?:explain|look up)\s+the\s+(?:word|term)\s+["\u201c']?(.+?)["\u201d']?$/i.exec(s) ||
      /^dictionary:?\s+(.+)$/i.exec(s) || /^translate\s+(.+?)\s+(?:to|into)\s+(?:greek|hebrew)$/i.exec(s);
    var w = m ? m[1] : (low.split(/\s+/).length <= 2 ? s : "");
    w = String(w || "").replace(/\s+in\s+(the\s+)?(bible|scripture|kjv|greek|hebrew|english|the original)$/i, "").replace(/^(the|a|an)\s+/i, "").replace(/["\u201c\u201d]/g, "").trim();
    return w && w.split(/\s+/).length <= 4 ? w : "";
  }

  /* ---------------- answer helpers ---------------- */
  function refStr(b, c, v) { var B = L().findByReference; var bk = (bookName(b)); return bk + " " + c + ":" + v; }
  var BOOKNAMES = null;
  function bookName(b) {
    if (!BOOKNAMES) { BOOKNAMES = []; var t = "Genesis,Exodus,Leviticus,Numbers,Deuteronomy,Joshua,Judges,Ruth,1 Samuel,2 Samuel,1 Kings,2 Kings,1 Chronicles,2 Chronicles,Ezra,Nehemiah,Esther,Job,Psalms,Proverbs,Ecclesiastes,Song of Solomon,Isaiah,Jeremiah,Lamentations,Ezekiel,Daniel,Hosea,Joel,Amos,Obadiah,Jonah,Micah,Nahum,Habakkuk,Zephaniah,Haggai,Zechariah,Malachi,Matthew,Mark,Luke,John,Acts,Romans,1 Corinthians,2 Corinthians,Galatians,Ephesians,Philippians,Colossians,1 Thessalonians,2 Thessalonians,1 Timothy,2 Timothy,Titus,Philemon,Hebrews,James,1 Peter,2 Peter,1 John,2 John,3 John,Jude,Revelation"; BOOKNAMES = t.split(","); }
    return BOOKNAMES[b];
  }
  function niceRef(r) { return String(r).replace(/^Psalms (\d+:)/, "Psalm $1"); }
  function verseObj(ref) { var v = L().findByReference(ref)[0]; return v ? { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v } : null; }
  function q(t) { return "\u201c" + t + "\u201d"; }
  function firstSense(def) { var s = String(def || "").replace(/^[\s;,:]+/, "").replace(/\s+/g, " ").trim(); return s; }
  function shortGloss(e) {   // a few words for word-by-word lists
    var k = String(e[4] || "").split(/[,;]/).map(function (x) { return x.replace(/\[[^\]]*\]|\([^)]*\)|\bX\b|\+|-$/g, "").replace(/\s+/g, " ").trim(); }).filter(function (x) { return x && x.length < 30; });
    return k[0] || String(e[3] || "").split(/[;,]/)[0].replace(/[{}]/g, "").trim().slice(0, 40);
  }
  function cleanDef(e) { return firstSense(String(e[3] || "").replace(/[{}]/g, "")); }
  function trCount(p, n) { return TRX && TRX.cnt && TRX.cnt[p] ? (TRX.cnt[p][String(n)] || 0) : 0; }
  var TRX = null; async function trx() { if (!TRX) TRX = await getJSON("b3-tr.json"); return TRX; }
  var FAMOUS = ["John 3:16", "1 John 4:8", "1 Corinthians 13:4", "1 Corinthians 13:13", "Romans 5:8", "Genesis 1:1", "John 1:1", "Psalms 23:1", "Romans 3:24", "Ephesians 2:8", "Hebrews 11:1", "Matthew 5:6", "Romans 1:17", "Galatians 5:22", "Deuteronomy 6:4", "Psalms 136:1", "Micah 6:8", "Genesis 15:6", "Isaiah 53:5", "Matthew 6:33"];
  function vid2(vid) { var b = Math.floor(vid / 1e6) - 1, c = Math.floor(vid / 1e3) % 1e3, v = vid % 1e3; return { b: b, c: c, v: v }; }
  async function exampleVerse(p, n) {
    var x = await conc(p, n); if (!x) return null;
    var prev = 0, ids = x[1].split(",").map(function (s) { return (prev += parseInt(s, 36)); }), refs = ids.map(function (id) { var r = vid2(id); return bookName(r.b) + " " + r.c + ":" + r.v; });
    var pick = refs.find(function (r) { return FAMOUS.indexOf(r) >= 0; }) || refs[0];
    return { count: x[0], verses: ids.length, verse: verseObj(pick) };
  }
  // A full sentence card for one Strong's entry
  async function strongCard(id, opts) {
    opts = opts || {}; var p = id[0], n = +id.slice(1), e = await lex(p, n); await trx();
    if (!e) return { text: "I couldn't find " + id + " in Strong's " + (p === "H" ? "Hebrew" : "Greek") + " dictionary, so I won't guess at it.", refs: [] };
    var lang = p === "H" ? "Hebrew" : "Greek", lemma = p === "H" ? heb(e[0]) : e[0];
    var t = "**" + id + " " + lemma + "** (" + e[1] + (e[2] ? ", said " + e[2] : "") + ") is a " + lang + " word" + (cleanDef(e) ? " meaning " + cleanDef(e).replace(/\.$/, "") : "") + ".";
    if (e[4]) t += " The King James Version translates it as " + e[4].replace(/\s+/g, " ").replace(/\.$/, "") + ".";
    if (e[5]) t += " Strong's notes: " + e[5].replace(/;$/, "").replace(/^\s+/, "") + ".";
    var ex = opts.noExample ? null : await exampleVerse(p, n), refs = [];
    if (ex && ex.verse) { t += " In the KJV it stands behind " + ex.count + " word" + (ex.count === 1 ? "" : "s") + " in " + ex.verses + " verse" + (ex.verses === 1 ? "" : "s") + ", for example " + niceRef(ex.verse.ref) + ": " + q(ex.verse.text); refs.push(ex.verse); }
    return { text: t.replace(/\.\./g, "."), refs: refs, lemma: e[0] };
  }

  /* ---------------- intents ---------------- */
  async function answerRef(r) {
    var vs = r.refs.slice(0, 8);
    if (r.chapterOnly) {
      var all = await L().passage(vs[0].b, vs[0].c, 1, 200);
      var head = all.slice(0, 5).map(function (v) { return v.v + " " + v.text; }).join("\n");
      return { text: bookName(vs[0].b).replace(/^Psalms$/, "Psalm") + " " + vs[0].c + " (KJV) has " + all.length + " verses. Here is how it begins:\n\n" + head + (all.length > 5 ? "\n\nTap " + niceRef(bookName(vs[0].b) + " " + vs[0].c + ":1") + " to read the rest." : ""), refs: all.slice(0, 1) };
    }
    if (vs.length === 1) return { text: niceRef(vs[0].ref) + " in the King James Version says: " + q(vs[0].text), refs: vs };
    return { text: niceRef(vs[0].ref) + "\u2013" + vs[vs.length - 1].v + " (KJV):\n\n" + vs.map(function (v) { return v.v + " " + v.text; }).join("\n"), refs: vs.slice(0, 1) };
  }
  var SYN = { tomorrow: "morrow", worry: "thought careful anxious", worrying: "thought careful", worried: "thought careful", anxious: "careful thought", anxiety: "careful anxious", scared: "afraid fear", afraid: "afraid fear", forgive: "forgive forgiven", kids: "children", money: "money riches", sad: "sorrow heavy comfort", lonely: "forsake alone", strength: "strength strengthen", enemies: "enemies", neighbor: "neighbour", neighbors: "neighbour", sickness: "sick heal", angry: "anger wrath", stressed: "careful rest weary", tired: "weary rest" };
  function searchQuery(qs) {
    var s = String(qs || "").toLowerCase().replace(/\b(find|search|look for|show me|give me|i need|is there|where (does|is|in)|which|what|verse|verses|scripture|scriptures|passage|bible|about|on|for|the|that|says|say|talks|talk|it|a|me)\b/g, " ");
    var extra = []; (s.match(/[a-z']+/g) || []).forEach(function (w) { if (SYN[w]) extra.push(SYN[w]); });
    searchQuery.extra = extra.join(" ");
    return (s + " " + extra.join(" ")).replace(/\s+/g, " ").trim();
  }
  async function answerSearch(qs, r, framing) {
    // 9.0: Bibley Search (meaning + keywords, bibley-vsearch.js) when Smart verse search is on and can run; else the keyword search
    // below. It answers before the Bible is opened on this page (its worker carries the verse text), so nothing heavy runs here.
    var SS = window.BibleySmartSearch, sm = null;
    if (SS && SS.isOn()) { try { sm = await SS.search(qs, { k: 5 }); } catch (e) { sm = null; } }
    if (sm && sm.length) return searchReply(qs, Object.assign(sm.map(function (v) { return { ref: v.ref, text: v.text, score: v.score, b: v.b, c: v.c, v: v.v }; }), { topics: [], coverage: 1, best: 1, terms: 1 }), sm.weak, framing);
    await L().ensureKJV();
    var sq = searchQuery(qs), ranked = L().searchKJV(sq || qs, { k: 15 }), weak = L().isOffTopic([], ranked);
    // re-rank: verses that contain more of the asked-for words (and their KJV synonyms) first
    var terms = (String(searchQuery.extra || "").match(/[a-z]{4,}/g) || []).filter(function (w, i, a) { return a.indexOf(w) === i && !/^(what|when|where|which|with|that|this|from|have|does|about|verse|bible|thing|things|worrying|worry|worried|tomorrow|anxiety|anxious)$/.test(w); }).map(function (w) { return w.slice(0, Math.max(4, w.length - 2)); });
    if (terms.length) { var topS = ranked.length ? ranked[0].score : 1; ranked = Object.assign(ranked.map(function (v, i) { var lt = v.text.toLowerCase(), hit = terms.filter(function (t) { return lt.indexOf(t) >= 0; }).length; return { ref: v.ref, text: v.text, score: v.score + hit * topS * 0.6 }; }).sort(function (a, b) { return b.score - a.score; }), { topics: ranked.topics, coverage: ranked.coverage, best: ranked.best, terms: ranked.terms }); }
    ranked = Object.assign(ranked.slice(0, 5), { topics: ranked.topics, coverage: ranked.coverage, best: ranked.best, terms: ranked.terms });
    return searchReply(qs, ranked, weak, framing);
  }
  function searchReply(qs, ranked, weak, framing) {
    if (!ranked.length) return { text: "I searched all 31,102 verses of the King James Bible and didn't find one that matches that. Try a few key words from the verse, or a topic like " + q("peace") + " or " + q("forgiveness") + ".", refs: [], weak: true };
    var top = ranked[0], rest = ranked.slice(1, 4), vs = ranked.slice(0, 4).map(function (v) { return v.b != null ? { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v } : verseObj(v.ref); }).filter(Boolean);
    var t = framing === "ask" ? "I can't explain this in my own words in Lite mode, but here are the verses my search found. " : "";
    if (weak) t += "I couldn't find a verse that clearly matches, but the closest one is " + niceRef(top.ref) + ": " + q(top.text);
    else if (framing === "ask" || framing === "askq") t += niceRef(top.ref) + " says: " + q(top.text);
    else if (/\b(find|which|where|the verse|that says|half)\b/i.test(qs)) t += "The verse you're looking for is most likely " + niceRef(top.ref) + ": " + q(top.text);
    else t += "Here's a verse on that, " + niceRef(top.ref) + ": " + q(top.text);
    if (rest.length) t += "\n\nRelated verses:\n" + rest.map(function (v) { return "- " + niceRef(v.ref) + ": " + q(v.text); }).join("\n");
    return { text: t, refs: vs, weak: weak, sources: ranked.slice(0, 3).map(function (v) { return { ref: v.ref, text: v.text }; }) };
  }
  // English words in a KJV verse that translate Strong's number n: from wd-N tags "{English|nums}"
  function tagsOf(tagged) { var out = [], re = /\{([^|}]+)\|([\d/]+)\}/g, m; while ((m = re.exec(tagged || ""))) out.push({ en: m[1], nums: m[2].split("/").map(Number) }); return out; }
  function enStem(w) { w = String(w || "").toLowerCase(); return w.replace(/(eth|est|ed|ing|es|s)$/, ""); }
  async function answerOriginal(r) {
    var v = r.ref, b = v.b, c = v.c, vn = v.v, P = b < 39 ? "H" : "G", lang = P === "H" ? "Hebrew" : "Greek";
    if (r.lang && r.lang !== P && r.lang !== "") { /* asked for Greek on an OT verse or the reverse */ }
    var ob = await origBook(b), tagged = await kjvTagged(b);
    var line = ob && ob[c - 1] && ob[c - 1][vn - 1];
    var kv = verseObj(bookName(b) + " " + c + ":" + vn);
    if (!line) return { text: "I don't have the " + lang + " text for " + niceRef(bookName(b) + " " + c + ":" + vn) + " (it may be numbered differently in the " + (P === "H" ? "Hebrew Bible" : "Greek New Testament") + "), so I can't show its original words.", refs: kv ? [kv] : [] };
    var words = line.split(" ").map(function (t) { var i = t.lastIndexOf("|"); return i > 0 ? { w: t.slice(0, i), n: +t.slice(i + 1) } : { w: t, n: 0 }; });
    var tags = tagsOf(tagged && tagged[c - 1] && tagged[c - 1][vn - 1]);
    var enFor = function (n) { var e = tags.filter(function (x) { return x.nums.indexOf(n) >= 0; }).map(function (x) { return x.en; }); return e.filter(function (x, i) { return e.indexOf(x) === i; }); };
    var nums = []; words.forEach(function (x) { if (x.n && nums.indexOf(x.n) < 0) nums.push(x.n); });
    var L2 = {}; await Promise.all(nums.map(async function (n) { L2[n] = await lex(P, n); }));
    var R = niceRef(kv ? kv.ref : bookName(b) + " " + c + ":" + vn), src = P === "H" ? "the Hebrew Bible (Westminster Leningrad Codex)" : "the Greek New Testament (Byzantine text)";
    var other = r.lang && r.lang !== P ? "That verse is in the " + (P === "H" ? "Old Testament, so its original language is Hebrew, not Greek" : "New Testament, so its original language is Greek, not Hebrew") + ". " : "";
    var refs = kv ? [kv] : [];
    if (r.target) {
      var tw = String(r.target).toLowerCase(), ts = enStem(tw);
      var hit = tags.filter(function (x) { var e = x.en.toLowerCase(); return e === tw || e.split(/\s+/).some(function (y) { return y === tw || enStem(y) === ts; }); })[0];
      if (hit) {
        var parts = hit.nums.map(function (n) { var e = L2[n] || null; var w = words.filter(function (x) { return x.n === n; }).map(function (x) { return stripPunct(x.w); })[0]; return { n: n, e: e, w: w }; }).filter(function (x) { return x.e; });
        var main = parts.filter(function (x) { return x.w; })[0] || parts[0];
        if (main) {
          var shown = main.w || main.e[0], form = main.w && hcons(main.w) !== hcons(main.e[0]) && gnorm(main.w) !== gnorm(main.e[0]) ? " (a form of " + (P === "H" ? heb(main.e[0]) : main.e[0]) + ")" : "";
          var t = other + "In " + R + ", " + q(hit.en) + " translates the " + lang + " " + (P === "H" ? heb(shown) : shown) + form + " (" + main.e[1] + ", " + P + main.n + ")" + (cleanDef(main.e) ? ", which means " + cleanDef(main.e).replace(/\.$/, "") : "") + ".";
          if (main.e[4]) t += " Elsewhere the KJV renders it " + main.e[4].replace(/\.$/, "") + ".";
          if (!main.w) t += " (The " + (P === "H" ? "Hebrew" : "Greek") + " text I have doesn't show that word in this exact spot; the KJV follows a slightly different " + (P === "H" ? "reading" : "Greek text, the Textus Receptus") + ".)";
          t += "\n\nThe whole verse in " + lang + ": " + (P === "H" ? heb(words.map(function (x) { return x.w; }).join(" ")) : words.map(function (x) { return x.w; }).join(" "));
          if (kv) t += "\n\nKJV: " + q(kv.text);
          return { text: t, refs: refs };
        }
      }
      var notFound = other + "I couldn't find the word " + q(r.target) + " in the King James text of " + R + (kv ? " (" + q(kv.text) + ")" : "") + ", so here is the whole verse word by word instead.\n\n";
      return { text: notFound + wordList(words, L2, P, enFor, src, R).body, refs: refs };
    }
    var wl = wordList(words, L2, P, enFor, src, R);
    return { text: other + wl.head + "\n\n" + wl.body + (kv ? "\n\nKJV: " + q(kv.text) : ""), refs: refs };
  }
  function wordList(words, L2, P, enFor, src, R) {
    var lang = P === "H" ? "Hebrew" : "Greek", full = words.map(function (x) { return x.w; }).join(" ");
    var head = R + " in " + src + (P === "H" ? ", read right to left" : "") + ":\n" + (P === "H" ? heb(full) : full);
    var max = 18, rows = words.slice(0, max).map(function (x) {
      var e = x.n ? L2[x.n] : null, w = stripPunct(x.w);
      if (!e) return "- " + (P === "H" ? heb(w) : w) + (x.n ? " (" + P + x.n + ")" : "");
      var en = enFor(x.n), gl = en.length ? q(en.join("/")) : shortGloss(e);
      return "- " + (P === "H" ? heb(w) : w) + " \u2014 " + e[1] + ", " + P + x.n + ": " + gl;
    });
    var body = "Word by word (" + lang + " word \u2014 transliteration, Strong's number: meaning):\n" + rows.join("\n") + (words.length > max ? "\n- \u2026and " + (words.length - max) + " more words." : "");
    return { head: head, body: body };
  }
  // Hebrew / Greek script: one word -> its dictionary entry; several -> find the verse, else word by word
  async function answerScript(text, P) {
    var raw = String(text).match(P === "H" ? /[\u05D0-\u05EA\u0591-\u05C7\u05F0-\u05F4]+/g : /[\u0370-\u03FF\u1F00-\u1FFF]+/g) || [];
    if (!raw.length) return null;
    var idx = await getJSON(P === "H" ? "b3-fh.json" : "b3-fg.json"), map = P === "H" ? idx.h : idx.g;
    function lookup(w) {
      if (P === "G") return map[gnorm(w)] || null;
      var k = hcons(w); if (map[k]) return map[k];
      var pre = k; for (var i = 0; i < 3 && pre.length > 2; i++) { if ("\u05D5\u05D4\u05D1\u05DC\u05DE\u05DB\u05E9".indexOf(pre[0]) < 0) break; pre = pre.slice(1); if (map[pre]) return map[pre]; }
      return null;
    }
    if (raw.length >= 3) {   // try to recognise the verse
      var found = await findVerseByOriginal(raw, P);
      if (found) {
        var r = await answerOriginal({ ref: found, lang: P });
        r.text = "That's " + niceRef(found.ref) + " in " + (P === "H" ? "Hebrew" : "Greek") + ". " + r.text;
        return r;
      }
    }
    if (raw.length === 1) {
      var nums = lookup(raw[0]);
      if (!nums) return { text: "I couldn't find " + (P === "H" ? heb(raw[0]) : raw[0]) + " in Strong's " + (P === "H" ? "Hebrew" : "Greek") + " dictionary or in the forms that occur in the " + (P === "H" ? "Hebrew Old Testament" : "Greek New Testament") + ", so I won't guess at its meaning. Check the spelling, or try the dictionary form of the word.", refs: [] };
      var a = await strongCard(P + nums[0]);
      var e0 = await lex(P, nums[0]), same = e0 && (P === "H" ? hcons(e0[0]) === hcons(raw[0]) : gnorm(e0[0]) === gnorm(raw[0]));
      var lead = same ? "" : (P === "H" ? heb(raw[0]) : raw[0]) + " is a form of " + (P === "H" ? heb(e0[0]) : e0[0]) + ". ";
      var alt = nums.slice(1, 3).map(function (n) { return P + n; });
      if (alt.length) { var altE = await Promise.all(alt.map(function (id) { return lex(P, +id.slice(1)); })); a.text += "\n\nThe same letters can also be " + alt.map(function (id, i) { return id + " " + (altE[i] ? (P === "H" ? heb(altE[i][0]) : altE[i][0]) + " (" + shortGloss(altE[i]) + ")" : ""); }).join(" or ") + "."; }
      a.text = lead + a.text; return a;
    }
    var rows = await Promise.all(raw.slice(0, 10).map(async function (w) { var n = lookup(w); var e = n ? await lex(P, n[0]) : null; return "- " + (P === "H" ? heb(w) : w) + (e ? " \u2014 " + e[1] + ", " + P + n[0] + ": " + shortGloss(e) : ": not found in the dictionary"); }));
    return { text: "I didn't recognise that as a verse, so here it is word by word from Strong's " + (P === "H" ? "Hebrew" : "Greek") + " dictionary:\n" + rows.join("\n") + (raw.length > 10 ? "\n- \u2026and " + (raw.length - 10) + " more words." : "") + "\n\nThis is a dictionary look-up, not a translation: word order and grammar change the meaning.", refs: [] };
  }
  async function findVerseByOriginal(raw, P) {
    var key = raw.map(function (w) { return P === "H" ? hcons(w) : gnorm(w); }).filter(Boolean);
    if (key.length < 3) return null;
    var list = P === "H" ? IDX.heb : IDX.grk, best = null;
    for (var i = 0; i < list.length && !best; i++) {
      var d = await getJSON(list[i][2]);
      Object.keys(d).some(function (bk) {
        var chs = d[bk];
        for (var c = 0; c < chs.length; c++) for (var v = 0; v < chs[c].length; v++) {
          var line = chs[c][v]; if (!line) continue;
          var ws = line.split(/[ \u05BE]/).map(function (t) { var w = t.split("|")[0]; return P === "H" ? hcons(w) : gnorm(w); }).filter(Boolean);
          for (var s = 0; s + key.length <= ws.length; s++) { var ok = true; for (var k = 0; k < key.length; k++) if (ws[s + k] !== key[k]) { ok = false; break; } if (ok) { best = { b: +bk, c: c + 1, v: v + 1 }; return true; } }
        }
        return false;
      });
    }
    if (!best) return null;
    var vo = verseObj(bookName(best.b) + " " + best.c + ":" + best.v);
    return vo || { ref: bookName(best.b) + " " + best.c + ":" + best.v, b: best.b, c: best.c, v: best.v, text: "" };
  }
  var KJV_IRREG = { begat: "beget", spake: "speak", saith: "say", hath: "have", doth: "do", art: "be", wast: "be", shew: "show", shewed: "show", knew: "know", slew: "slay", smote: "smite", bare: "bear", brake: "break", gat: "get", wist: "wit", trow: "trow", durst: "dare", clave: "cleave" };
  function lemmas(w) {
    var out = [w]; if (KJV_IRREG[w]) out.push(KJV_IRREG[w]);
    [["eth", ""], ["eth", "e"], ["est", ""], ["est", "e"], ["ies", "y"], ["es", ""], ["s", ""], ["ed", ""], ["ed", "e"], ["ing", ""], ["ing", "e"], ["edst", ""], ["ly", ""], ["ness", ""], ["iness", "y"]].forEach(function (p) { if (w.length - p[0].length >= 3 && w.slice(-p[0].length) === p[0]) out.push(w.slice(0, -p[0].length) + p[1]); });
    return out.filter(function (x, i) { return out.indexOf(x) === i; });
  }
  async function answerDefine(r) {
    if (r.strongs) {
      var cards = await Promise.all(r.strongs.map(function (id, i) { return strongCard(id, { noExample: i > 0 }); }));
      var refs = []; cards.forEach(function (c) { refs = refs.concat(c.refs); });
      return { text: cards.map(function (c) { return c.text; }).join("\n\n"), refs: refs };
    }
    if (r.script) return await answerScript(r.script, r.lang);
    var term = String(r.term || "").trim(), low = term.toLowerCase();
    if (HEB_RE.test(term)) return await answerScript(term, "H");
    if (GRK_RE.test(term)) return await answerScript(term, "G");
    var T = await trx(), en = null, lem = lemmas(low), enKey = null;
    for (var i = 0; i < lem.length && !en; i++) if (T.en[lem[i]]) { en = T.en[lem[i]]; enKey = lem[i]; }
    var tk = tnorm(low), tr = T.tr[tk] || null;
    // A transliterated Hebrew / Greek word ("agape", "chesed", "logos") that isn't an English word of the KJV
    var enTotal = (en || []).reduce(function (a, x) { return a + x[1]; }, 0);
    if (tr && (!en || enTotal <= 3) && !/\s/.test(low)) {
      var main = tr[0], card = await strongCard(main);
      var e = await lex(main[0], +main.slice(1));
      var t = q(term) + " is the " + (main[0] === "H" ? "Hebrew" : "Greek") + " word " + (main[0] === "H" ? heb(e[0]) : e[0]) + " written in English letters.\n\n" + card.text;
      var alts = tr.slice(1, 3).filter(function (id) { return id[0] === main[0]; });
      if (alts.length) { var ae = await Promise.all(alts.map(function (id) { return lex(id[0], +id.slice(1)); })); t += "\n\nRelated words spelled much the same: " + alts.map(function (id, j) { return id + " " + (ae[j] ? (id[0] === "H" ? heb(ae[j][0]) : ae[j][0]) + " (" + shortGloss(ae[j]) + ")" : ""); }).join(", ") + "."; }
      return { text: t, refs: card.refs };
    }
    var wdef = null, wkey = null; for (var j = 0; j < lem.length && !wdef; j++) { wdef = await webster(lem[j]); if (wdef) wkey = lem[j]; }
    if (r.lang) {   // "what is the Greek word for love"
      var ids = (en || []).map(function (x) { return x[0]; }).filter(function (id) { return id[0] === r.lang; });
      if (!ids.length && tr) ids = tr.filter(function (id) { return id[0] === r.lang; });
      if (!ids.length) return { text: "I couldn't find a " + (r.lang === "H" ? "Hebrew" : "Greek") + " word that the King James Version translates as " + q(term) + ", so I won't guess at one." + (wdef ? "\n\nIn English, Webster's 1913 dictionary defines " + q(wkey) + " as: " + firstSense(wdef).slice(0, 400) : ""), refs: [] };
      var c1 = await strongCard(ids[0]), e1 = await lex(r.lang, +ids[0].slice(1)), cnt = (en || []).filter(function (x) { return x[0] === ids[0]; })[0];
      var t2 = "The " + (r.lang === "H" ? "Hebrew" : "Greek") + " word the King James Version most often translates as " + q(enKey || low) + " is " + (r.lang === "H" ? heb(e1[0]) : e1[0]) + " (" + e1[1] + ", " + ids[0] + ")" + (cnt ? ", " + cnt[1] + " times" : "") + ". " + c1.text;
      if (ids[1]) { var e2 = await lex(r.lang, +ids[1].slice(1)); if (e2) t2 += "\n\nIt also translates " + (r.lang === "H" ? heb(e2[0]) : e2[0]) + " (" + e2[1] + ", " + ids[1] + "): " + shortGloss(e2) + "."; }
      return { text: t2, refs: c1.refs };
    }
    if (!wdef && !en) {
      if (tr) { var cc = await strongCard(tr[0]); return { text: "I couldn't find " + q(term) + " in Webster's 1913 dictionary, but it matches the " + (tr[0][0] === "H" ? "Hebrew" : "Greek") + " word " + tr[0] + ". " + cc.text, refs: cc.refs }; }
      return { text: "I couldn't find " + q(term) + " in Bibley's dictionaries (Webster's 1913 English dictionary and Strong's Hebrew and Greek), so I won't guess at a definition. Check the spelling, or ask me about a verse it appears in.", refs: [], notFound: true };
    }
    var out = "";
    if (wdef) { var senses = firstSense(wdef).split(/(?=\b\d{1,2}\. )/).slice(0, 3).join(" ").trim(); out += q(cap(wkey)) + " means: " + senses.replace(/\s+/g, " ") + " (Webster's 1913)"; }
    var refs2 = [];
    if (en && en.length) {
      var top = en.filter(function (x) { return x[1] >= 2 || en.length === 1; }).slice(0, 3);
      var lexs = await Promise.all(top.map(function (x) { return lex(x[0][0], +x[0].slice(1)); }));
      var bits = top.map(function (x, k) { var e3 = lexs[k]; if (!e3) return ""; return (x[0][0] === "H" ? "Hebrew " + heb(e3[0]) : "Greek " + e3[0]) + " (" + e3[1] + ", " + x[0] + ", " + shortGloss(e3) + ")"; }).filter(Boolean);
      if (bits.length) {
        out += (out ? "\n\n" : "") + "In the King James Bible, " + q(enKey) + " usually translates " + joinAnd(bits) + ".";
        var ex = await exampleVerse(top[0][0][0], +top[0][0].slice(1));
        if (ex && ex.verse) { out += " For example, " + niceRef(ex.verse.ref) + ": " + q(ex.verse.text); refs2.push(ex.verse); }
      }
    } else if (wdef) out += "\n\nThat word doesn't appear in the King James Bible.";
    return { text: out, refs: refs2 };
  }
  function cap(s) { return String(s || "").charAt(0).toUpperCase() + String(s || "").slice(1); }
  function joinAnd(a) { return a.length <= 1 ? (a[0] || "") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }

  var CAN = "I can look up any verse (try " + q("John 3:16") + "), find a verse you half-remember, explain an English, Hebrew or Greek word (" + q("what does agape mean") + ", " + q("H430") + "), show the original words of a verse with their Strong's numbers (" + q("what is the Hebrew in Genesis 1:1") + "), or just talk about what you're reading.";
  var FEEL = [
    [/long|hard|rough|bad|tired|exhausted|worn/, "I'm sorry, that sounds like a draining day. Do you want to talk about what made it so long? If it helps, Jesus said, “Come unto me, all ye that labour and are heavy laden, and I will give you rest” (Matthew 11:28)."],
    [/stress|anxious|worried|scared|afraid/, "I'm sorry you're carrying that. What's weighing on you most right now? Philippians 4:6 says, “Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.”"],
    [/sad|down|lonely|upset/, "I'm sorry you're feeling that way. Would you like to tell me what's going on? Psalm 34:18 says, “The LORD is nigh unto them that are of a broken heart.”"],
    [/angry/, "That sounds frustrating. Do you want to talk about what happened? James 1:19 says to be “swift to hear, slow to speak, slow to wrath.”"],
    [/sick/, "I'm sorry you're not feeling well. I hope you can rest and feel better soon. Is there anything I can look up for you?"],
    [/bored/, "Let's find something interesting! Want to see a verse in its original Hebrew or Greek, or look up a word like “selah”?"],
    [/happy|great|good/, "That's wonderful to hear! What made it a good one? Psalm 118:24 fits: “This is the day which the LORD hath made; we will rejoice and be glad in it.”"]
  ];
  function feelReply(w) { w = String(w || "").toLowerCase(); for (var i = 0; i < FEEL.length; i++) if (FEEL[i][0].test(w)) return FEEL[i][1]; return "Thanks for telling me how you're doing. Do you want to talk about it?"; }
  function chatTemplate(r) {
    switch (r.chat) {
      case "greet": return /how/i.test(r.q || "") ? "Hi! I'm doing well, thank you for asking. How are you? " + CAN.replace(/^I can/, "Whenever you're ready, I can") : "Hi there! I'm Bibley 3.0. " + CAN;
      case "howareyou": return "I'm doing well, thanks for asking! How are you doing today? If something's on your mind, I'm happy to find a verse for it.";
      case "thanks": return "You're welcome! Ask me anything else whenever you like.";
      case "bye": return "Goodbye, and God bless! I'll be here when you come back.";
      case "who": return "I'm Bibley 3.0, the AI built into Bibley. I run right on this device, so I work offline once my files are downloaded. " + CAN + " I only quote real verses, and if something isn't in my dictionaries I'll tell you instead of guessing.";
      case "ack": return /^(amen)/i.test(r.q || "") ? "Amen! Is there a verse or a word you'd like to look at next?" : "Okay! What would you like to look at next?";
      case "feel": return feelReply(r.m && r.m[1]);
      case "name": return "Nice to meet you, " + r.name + "! What would you like to read or study today?";
    }
    return null;
  }

  /* ---------------- the language model (conversation and open questions) ---------------- */
  var V3_SYS = "You are Bibley 3.0, a friendly assistant inside a Bible app, running on this device. Speak in clear, complete, natural sentences. Keep answers short (2 to 5 sentences) unless asked for more. When King James verses are given to you, quote them word for word with their reference (Book Chapter:Verse). Never invent a verse, a Hebrew or Greek word, or a Strong's number; if you are not sure, say plainly that you don't know.";
  // v9.1: the language model is whichever Bibley Agent is picked (Bibley 3.0, or Bibley 4.0 = Qwen3 1.7B); router and look-ups are shared.
  function mid() { try { return L().getConfig().modelId || ID; } catch (e) { return ID; } }
  function mname() { try { return L().currentName() || NAME; } catch (e) { return NAME; } }
  async function llmAvailable() {
    if (prefs().lite) return { ok: false, why: "lite" };
    var a = await L().availability(mid()).catch(function () { return { ok: false }; });
    if (!a.ok) return { ok: false, why: "device" };
    if (navigator.onLine === false && !(await L().isCached(mid()))) return { ok: false, why: "offline" };
    return { ok: true };
  }
  // v9.1: two kinds of model answer. "general": a normal, honest AI answer with no Bible search forced on it. "bible": the verses
  // found for the question (Bibley Search when it is on, else the keyword search, plus any reference named and the verse on
  // screen) and the verses around the best one, then: answer, quote, context (who / when / what is happening), plain-words breakdown.
  var GEN_SYS = "You are {N}, a friendly, honest AI assistant inside a Bible app, running on this device. Answer like a normal helpful AI: reply directly to exactly what the person said, accurately and in plain language (usually 2 to 5 sentences). If they are just chatting or share how they feel, reply warmly and naturally in one to three sentences. If you are not sure of a fact, say \"I'm not sure\" instead of guessing. Don't bring up the Bible or quote verses unless they ask about it. No emoji.";
  var BIB_SYS = "You are {N}, a friendly, honest Bible study assistant inside a Bible app, running on this device. Use plain, natural sentences. Quote King James verses only from the list you are given, word for word, with their reference (Book Chapter:Verse); never invent a verse. If you are not sure of a fact, say so plainly.";
  var BIB_HOW = "How to answer:\n1. Answer the question directly in one or two sentences.\n2. Quote the one verse from the list that best fits (skip any that don't really fit; if none fits, don't quote), on its own line: the reference, a colon, then the exact words in quote marks.\n3. Context: in one or two sentences say who wrote or said it, roughly when, and what is happening around it (use the surrounding verses).\n4. Break it down: explain what it means in plain words.\nWrite it as one natural answer in your own voice: never mention \"the list\", \"the question\" or these steps. If you are not sure of a date or place, leave it out. Keep it under about 170 words.";
  // Key passages for people and topics people often ask about, so "Who was Moses?" starts from his calling, not from any verse
  // that happens to contain his name. Checked first; the searches below add more.
  var KEY_VERSES = { moses: "Exodus 3:10", abraham: "Genesis 12:1-2", noah: "Genesis 6:8-9", adam: "Genesis 2:7", eve: "Genesis 3:20", david: "1 Samuel 16:12-13",
    solomon: "1 Kings 3:9-12", elijah: "1 Kings 18:36-38", jonah: "Jonah 1:17", daniel: "Daniel 6:22", joseph: "Genesis 37:3", jacob: "Genesis 32:28", isaac: "Genesis 21:3",
    esther: "Esther 4:14", ruth: "Ruth 1:16", job: "Job 1:1", samuel: "1 Samuel 3:10", paul: "Acts 9:15", peter: "Matthew 16:18", "john the baptist": "Matthew 3:1-3",
    mary: "Luke 1:30-31", judas: "Matthew 26:14-15", pilate: "John 19:16", goliath: "1 Samuel 17:49-50", romans: "Romans 1:1", pentecost: "Acts 2:1-4",
    parables: "Matthew 13:10-13", parable: "Matthew 13:10-13", grace: "Ephesians 2:8-9", faith: "Hebrews 11:1", love: "1 Corinthians 13:4-7", trinity: "Matthew 28:19",
    "holy spirit": "John 14:26", "holy ghost": "John 14:26", resurrection: "1 Corinthians 15:3-4", salvation: "Romans 10:9", sin: "Romans 3:23", baptism: "Acts 2:38",
    exodus: "Exodus 14:21-22", creation: "Genesis 1:1", heaven: "Revelation 21:4", prayer: "Matthew 6:9-13", "ten commandments": "Exodus 20:1-3", covenant: "Genesis 9:13",
    sabbath: "Exodus 20:8", jesus: "John 1:14", messiah: "Isaiah 9:6", forgiveness: "Ephesians 4:32", hope: "Romans 15:13", repentance: "Acts 3:19" };
  function keyVerses(qs) {
    var low = String(qs || "").toLowerCase(), out = [];
    Object.keys(KEY_VERSES).forEach(function (k) { if (out.length < 2 && new RegExp("\\b" + k + "\\b").test(low)) (L().findByReference(KEY_VERSES[k]) || []).slice(0, 3).forEach(function (v) { out.push(v); }); });
    return out;
  }
  async function bibleVerses(qs, opts, r) {
    var LA = L(), out = [], seen = {}, add = function (v) { if (v && v.ref && !seen[v.ref]) { seen[v.ref] = 1; out.push(v.b != null ? v : (verseObj(v.ref) || v)); } };
    (r.refs || []).slice(0, 3).forEach(add);
    keyVerses(qs).forEach(add);
    var ctx = opts.context || {}; if (ctx.ref && /\b(this|that|these|the)\s+(verse|passage|chapter)\b|\bhere\b|\bit\b/i.test(qs)) (LA.findByReference(ctx.ref) || []).slice(0, 2).forEach(add);
    var SS = window.BibleySmartSearch, sm = null;
    if (SS && SS.isOn()) { try { sm = await SS.search(qs, { k: 4 }); } catch (e) { sm = null; } }
    if (sm && sm.length && !sm.weak) sm.forEach(add);
    var strong = out.length > 0;   // a named reference, the verse on screen, a key passage or Bibley Search: safe to show its surroundings
    var R = await LA.prepareAsk(qs, { modelId: mid(), context: opts.context, teachWaitMs: 800 });
    (R.weak ? R.picked.slice(0, 2) : R.picked).forEach(add);
    return { picked: out.slice(0, 5), R: R, strong: strong };
  }
  async function llmAnswer(qs, opts, kind) {
    var LA = L(), prog = opts.onProgress || function () {}, N = mname(), four = mid() === "bibley-4.0";
    var e = await LA.loadModel(prog, mid()), raw = "", msgs, R = null, picked = [];
    var hist = (LA.historyTurns ? LA.historyTurns((opts.context || {}).history, qs, true) : []).slice(-4);
    if (kind !== "bible") {
      msgs = [{ role: "system", content: GEN_SYS.replace("{N}", N) }];
      msgs.push({ role: "user", content: "I'm feeling stressed about school." }, { role: "assistant", content: "I'm sorry school is stressing you out. That can be a lot to carry. What's been the hardest part this week?" });
      hist.forEach(function (m) { msgs.push(m); });
      msgs.push({ role: "user", content: qs });
    } else {
      var B = await bibleVerses(qs, opts, opts.__route || {}); R = B.R; picked = B.picked;
      var around = "";
      if (B.strong && picked[0] && picked[0].b != null) { try { var ps = await LA.passage(picked[0].b, picked[0].c, Math.max(1, picked[0].v - 3), picked[0].v + 2); if (ps.length > 1) around = "\n\nSurrounding verses (" + niceRef(ps[0].ref) + "-" + ps[ps.length - 1].v + "):\n" + ps.map(function (v) { return v.v + " " + v.text; }).join(" "); } catch (x) {} }
      var ctx = opts.context || {}, reading = ctx.ref ? "The person is reading " + ctx.ref + (ctx.text ? ": \"" + String(ctx.text).slice(0, 300) + "\"" : "") + "\n\n" : "";
      var teach = R && R.teachings && R.teachings.length ? "\n\nTeachings from historic Christian writers (their words, not Scripture):\n" + R.teachings.map(function (x) { return x.label + ": \"" + x.excerpt + "\""; }).join("\n") : "";
      msgs = [{ role: "system", content: BIB_SYS.replace("{N}", N) }];
      hist.forEach(function (m) { msgs.push(m); });
      msgs.push({ role: "user", content: reading + "Question: " + qs + (picked.length ? "\n\nKing James verses found for this question:\n" + picked.map(function (v) { return v.ref + ": " + v.text; }).join("\n") : "\n\n(No matching verse was found; answer without quoting.)") + around + teach + "\n\n" + BIB_HOW });
    }
    var max = kind === "chat" ? (four ? 160 : 120) : (four ? 400 : 320);   // v8.7.1 caps; v9.1: Bibley 4.0 a little longer
    await e.gen(msgs, function (d) { raw += d; if (opts.onToken) try { opts.onToken(LA.stripThink(raw)); } catch (x) {} }, { max: max });
    var text = LA.stripThink(raw).trim();
    if (kind !== "bible") text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?/gu, "").replace(/\s+([.!?])/g, "$1").trim();
    else text = LA.dropExampleCopies(LA.repairQuotes(text, picked), picked);
    if (!text) throw new Error("empty-local-answer");
    var refs = kind === "bible" ? LA.citedVerses(text, picked) : [];
    return { text: text, refs: refs, sources: picked.slice(0, 3).map(function (v) { return { ref: v.ref, text: v.text }; }), engine: e.backend, modelId: e.modelId, teachings: R && R.teachings && R.teachings.length ? R.teachings : undefined };
  }

  /* ---------------- generate ---------------- */
  async function generate(question, opts) {
    opts = opts || {}; var LA = L(), prog = opts.onProgress || function () {}, t0 = Date.now();
    var qs = String(question || "").trim();
    if (!LA.kjvReady()) prog({ percent: 0, stage: "bible", text: "Opening the King James Bible..." });
    await LA.ensureKJV();
    var ctx = opts.context || null, r = await route(qs, ctx); r.q = qs;
    var out = null, lite = false, why = "";
    try {
      if (r.intent === "ref") out = await answerRef(r);
      else if (r.intent === "original") out = r.needRef ? { text: "Which verse would you like to see in the original language? Give me a reference like " + q("Genesis 1:1") + " or " + q("John 1:1") + ", or open the verse and ask " + q("what's the Greek here") + ".", refs: [] } : await answerOriginal(r);
      else if (r.intent === "define") out = await answerDefine(r);
      else if (r.intent === "search") out = await answerSearch(qs, r);
      else if (r.intent === "chat" && r.chat) out = { text: chatTemplate(r), refs: [] };
    } catch (e) { try { console.warn("[Bibley 3.0] lookup failed", e); } catch (x) {} if (!out) out = null; if (/ 404|Failed to fetch|NetworkError/i.test(String(e && e.message || e))) out = { text: "I couldn't open Bibley 3.0's dictionary files" + (navigator.onLine === false ? " while offline. Connect once (or use Download for offline in Settings > AI Engine) and I'll keep them on this device." : ". Please check your connection and ask again."), refs: [] }; }
    if (!out) {   // chat or ask: the language model, else lookups only
      var av = await llmAvailable();
      if (av.ok) {
        try { out = await llmAnswer(qs, Object.assign({}, opts, { __route: r }), r.kind === "bible" ? "bible" : (r.cls === "chat" || /^(i|i'm|im|my)\b/i.test(qs) || qs.split(/\s+/).length <= 4 ? "chat" : "general")); }
        catch (e) { try { console.warn("[Bibley 3.0] language model unavailable, answering with lookups", e); } catch (x) {} why = LA.stoppedAt && Date.now() - LA.stoppedAt() < 15000 && Date.now() - t0 > Date.now() - LA.stoppedAt() ? "stopped" : "failed"; }
      } else why = av.why;
      if (!out) {
        lite = true;
        var fl = greetKind(qs);
        if (r.intent === "chat" && fl && fl.kind === "feel") out = { text: feelReply(fl.m && fl.m[1]), refs: [] };
        else if (r.intent === "chat") out = { text: (why === "lite" ? "In Lite mode I can only look up verses and words, so I can't answer that. Questions and conversation need the full model. " : "My language model isn't running on this device right now, so I can only do Bible look-ups. ") + CAN, refs: [] };
        else out = await answerSearch(qs, r, why === "lite" ? "ask" : "askq");
        if (r.intent !== "chat") out.text += "\n\n(" + (why === "lite" ? "Lite mode is on, so I answered with look-ups only. Questions and chat need the full model: tap Use full model." : why === "stopped" ? "Stopped. Here are verse look-ups for your question instead." : why === "offline" ? "The " + mname() + " language model hasn't been downloaded yet and you're offline, so I answered with verse look-ups." : "The " + mname() + " language model couldn't run on this device, so I answered with verse look-ups." + (mid() === "bibley-4.0" ? " Bibley 3.0 is lighter: pick it in Bibley Agents." : "")) + ")";
      }
    }
    if (opts.onToken) try { opts.onToken(out.text); } catch (x) {}
    var refs = (out.refs || []).filter(Boolean).map(function (v) { return { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v }; });
    var src = { define: "Strong's & Webster's dictionaries", original: r.ref && r.ref.b < 39 ? "Hebrew text (WLC) + Strong's" : "Greek text (Byzantine) + Strong's", search: "KJV verse search", ref: "KJV", chat: lite ? "Lite mode" : "conversation", ask: lite ? "KJV verse search (Lite mode)" : "KJV verse lookup" }[r.intent] || "";
    return { text: out.text, sources: out.sources || refs.slice(0, 3).map(function (v) { return { ref: v.ref, text: v.text }; }), refs: refs, offTopic: false, weak: !!out.weak,
      engine: out.engine || "lookup", modelId: out.modelId || "Bibley word brain", model: mid(), modelName: mname(), intent: r.intent, route: r, lite: lite, liteOffer: lite && why === "lite", teachings: out.teachings,
      note: mname() + " \u00b7 on this device \u00b7 " + src, ms: Date.now() - t0 };
  }

  // v8.7.1: one-tap "Use full model" buttons (chat answers answered in Lite mode, and anywhere else that shows one)
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest(".b3-full"); if (!b) return; e.preventDefault();
    setPrefs({ lite: false }); try { L().setConfig({}); } catch (x) {}
    b.disabled = true; b.textContent = "\u2713 Full model on";
    var t = window.BibleyFX && window.BibleyFX.ui && window.BibleyFX.ui.toast; if (t) t("Full model on. It downloads once, the first time a question needs it.");
  });
  window.BibleyV3 = { id: ID, version: "3.0", generate: generate, route: route, classify: function (q) { return router().then(function () { return classify(q); }); },
    prefs: prefs, setPrefs: setPrefs, downloadAll: downloadAll, cachedCount: cachedCount, clearData: clearData, files: ALL_FILES, sizeMB: SIZE_MB,
    _t: { targetWord: targetWord, defineTerm: defineTerm, tnorm: tnorm, hcons: hcons, gnorm: gnorm } };
})();
