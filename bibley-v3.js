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
   v9.0: conversation (see "9.0: conversation" below): memory of the chat, follow-ups, question types, people notes
   (b3-people.json), clarifying questions, friendlier look-up answers and tap-to-ask follow-ups; router retrained with a
   7th label "follow" (b3-router-v9.json).
   v9.0 build 2 (sw bibley-v58): b3-people.json is now built from Theographic Bible Metadata (viz.bible, CC BY-SA 4.0; pinned
   commit and licence in the file's header, built by tools/b3-people-build.py) - about 3,060 people, family ties by name with a
   verse, in-laws, first / last mention and recorded deaths - merged with the 91 hand-checked notes. Family and "did X die"
   questions are answered from it; the language model gets the person's facts (and the deaths in the family) in its notes;
   names shared by several people use the conversation, or ask. Loaded only on the first question about a person.
   Stored: localStorage "bibley_v3_v1" = { lite: boolean } (unchanged; conversation state lives in the saved chat messages). */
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
  var ALL_FILES = ["b3-router-v9.json", "b3-people.json", "b3-tr.json", "b3-fh.json", "b3-fg.json"].concat(IDX.heb.map(function (x) { return x[2]; }), IDX.grk.map(function (x) { return x[2]; }), IDX.web.map(function (x) { return x[1]; }),
    ["sx-index.json", "wl-h-1.json", "wl-h-2.json", "wl-g-1.json", "wc-h-1.json", "wc-g-1.json", "wd-1.json", "wd-2.json", "wd-3.json", "wd-4.json", "wd-5.json", "wd-6.json", "wd-7.json", "wd-8.json", "wd-9.json", "wd-10.json", "wd-11.json"]);
  var SIZE_MB = 32;   // all of the above, uncompressed (GitHub Pages sends them gzipped, about 9 MB)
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
  // 10.8: "Download for offline" checks every file in Cache Storage. Before, a file that was already loaded in memory, or whose
  // save failed (storage full), still counted as done, so Settings said "saved for offline" when it wasn't. Now a missing file is
  // fetched and saved again, and the call fails with how many files are really saved (err.saved / err.total / err.failed).
  async function downloadAll(onProg) {
    var c = null, failed = [], done = 0;
    try { if (window.caches) c = await caches.open(DATA_CACHE); } catch (e) { c = null; }
    if (!c) throw new Error("this browser can't keep files for offline use");
    for (var i = 0; i < ALL_FILES.length; i++) {
      var f = ALL_FILES[i], url = base() + f;
      try {
        if (!(await c.match(url))) {
          var r = await fetch(url); if (!r.ok) throw new Error("error " + r.status);
          await c.put(url, r);
          if (!(await c.match(url))) throw new Error("not kept");
        }
      } catch (e) { failed.push(f + " (" + String(e && (e.name === "QuotaExceededError" ? "storage full" : e.message) || e) + ")"); }
      done++; if (onProg) try { onProg(Math.round(done / ALL_FILES.length * 100)); } catch (e) {}
    }
    var n = await cachedCount();
    if (failed.length || n < ALL_FILES.length) { var err = new Error(n + " of " + ALL_FILES.length + " files saved" + (failed.length ? "; couldn't save " + failed[0] + (failed.length > 1 ? " and " + (failed.length - 1) + " more" : "") : "")); err.saved = n; err.total = ALL_FILES.length; err.failed = failed; throw err; }
    return n;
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
    var j = await getJSON("b3-router-v9.json"), bin = atob(j.w), w = new Int8Array(bin.length);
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
    var g = greetKind(q); if (g) return { intent: "chat", why: g.kind === "feel" ? "feeling" : "greeting", conf: 1, chat: g.kind, name: g.kind === "name" ? g.m[1] : "", m: g.m };
    var target = targetWord(q);
    if (refs.length && LANG_RE.test(q)) return { intent: "original", why: "ref+lang", conf: 1, ref: refs[0], lang: langOf(q) || (refs[0].b < 39 ? "H" : "G"), target: target, verseGiven: hasVerseNum(q) };
    // 10.8: "what does love mean in 1 John 4:8" / "define faith in Hebrews 11:1" = the word in that verse (was "read the verse")
    if (refs.length && target) return { intent: "original", why: "word-in-verse", conf: 1, ref: refs[0], lang: langOf(q) || (refs[0].b < 39 ? "H" : "G"), target: target, verseGiven: hasVerseNum(q) };
    if (refs.length && !q.replace(/\b([123]|i{1,3}|first|second|third)?\s*[a-z]+\.?\s*\d{1,3}(\s*:\s*\d{1,3}(\s*[-\u2013\u2014]\s*\d{1,3})?)?/gi, " ").replace(FILLER, " ").replace(/[^a-z]+/gi, "").length)
      return { intent: "ref", why: "reference", conf: 1, refs: refs, chapterOnly: !hasVerseNum(q) };
    if (LANG_RE.test(q) && THIS_RE.test(q) && ctx && ctx.ref) { var cr = L().findByReference(ctx.ref); if (cr.length) return { intent: "original", why: "lang+on-screen verse", conf: 0.95, ref: cr[0], lang: langOf(q) || (cr[0].b < 39 ? "H" : "G"), target: target, verseGiven: true }; }
    var c = classify(q), r = { intent: c.label, why: "classifier", conf: Math.round(c.p * 100) / 100 };
    if (r.intent === "ref") { if (refs.length) { r.refs = refs; r.chapterOnly = !hasVerseNum(q); } else r.intent = "search"; }
    if (r.intent === "original") {
      if (refs.length) { r.ref = refs[0]; r.lang = langOf(q) || (refs[0].b < 39 ? "H" : "G"); r.target = target; r.verseGiven = hasVerseNum(q); }
      else if (ctx && ctx.ref && THIS_RE.test(q)) { var cr2 = L().findByReference(ctx.ref); if (cr2.length) { r.ref = cr2[0]; r.lang = langOf(q) || (cr2[0].b < 39 ? "H" : "G"); r.target = target; r.verseGiven = true; } }
      if (!r.ref) { if (target) { r.intent = "define"; r.term = target; r.lang = langOf(q); } else r.needRef = true; }
    }
    if (r.intent === "define") { r.term = r.term || target || defineTerm(q); r.lang = r.lang || langOf(q); if (!r.term) r.intent = "ask"; }
    // 10.8: "what does it mean to fear God" is a question, not the word "it" (it asked "what would you like me to explain?")
    if (r.intent === "define" && /^(it|that|this)$/i.test(r.term || "") && /\bmeans?\s+to\s+\w/i.test(q)) { r.intent = "ask"; delete r.term; }
    if (r.intent === "search" && refs.length && !LANG_RE.test(q)) { r.refs = refs; }
    // v9.9.2 (merge of 9.0 conversation + 9.1 "like a normal ai"): a question with nothing Biblical in it is answered as a
    // normal, honest AI answer (llmAnswer "general") instead of being grounded in a verse search
    if (r.intent === "ask" || r.intent === "chat") { r.cls = c.label; r.kind = isBibleQ(q, ctx, refs) ? "bible" : "general"; }
    return r;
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
      /\bhow\s+do\s+you\s+say\s+["\u201c']?([a-z' -]+?)["\u201d']?\s+in\s+(?:greek|hebrew)$/.exec(s) ||
      /^(?:define|meaning of)\s+(?:the\s+word\s+)?["\u201c']?([a-z' -]+?)["\u201d']?\s+(?:in|at)\s+(?:[123]\s*)?[a-z]+\.?\s*\d/.exec(s);   // 10.8
    if (!m) return "";
    var w = m[1].replace(/^(?:(?:the|a|an|word)\s+)+/, "").trim();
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
      /^dictionary:?\s+(.+)$/i.exec(s) || /^what(?:'s|s| is| are)\s+(?:a|an)\s+([a-z-]+)$/i.exec(s) || /^what(?:'s|s| is)\s+([a-z-]+)$/i.exec(s) || /^translate\s+(.+?)\s+(?:to|into)\s+(?:greek|hebrew)$/i.exec(s);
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
  async function answerRef(r, k) {
    k = k || 0; var vs = r.refs.slice(0, 12).map(function (v) { return { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v }; });
    if (r.chapterOnly) {
      var b0 = vs[0].b, c0 = vs[0].c, n = chapLen(b0, c0), head = []; for (var i = 1; i <= Math.min(5, n); i++) { var x = vAt(b0, c0, i); if (x) head.push(x); }
      var nm = bookName(b0).replace(/^Psalms$/, "Psalm") + " " + c0;
      return { text: pick([nm + " has " + n + " verses. Here's how it begins:", "Here's the start of " + nm + " (" + n + " verses):"], k) + "\n\n" + head.map(function (v) { return v.v + " " + v.text; }).join("\n") + (n > 5 ? "\n\nWant me to keep reading?" : ""), refs: head.slice(0, 1), shown: head, focus: chapterRead(head), offer: n > 5 ? { q: "keep reading" } : null, suggest: ["Keep reading", "Explain it"] };
    }
    if (vs.length === 1) {
      var v1 = vs[0], R = niceRef(v1.ref), alt = r.alt || null;
      if (r.lead === "nextmatch") return { text: "How about this one? " + R + ": " + q(v1.text) + (alt && alt.length ? "\n\nIs that the one?" : ""), refs: vs, alt: alt, offer: { q: "explain " + v1.ref }, suggest: alt && alt.length ? ["Yes, explain it", "Not that one"] : ["Explain it"] };
      var lead = r.why === "next" ? "Next is " + R + ":" : r.why === "previous" ? "Just before it, " + R + " says:" : r.why === "verse-in-chapter" ? R + " says:" : pick(["Here's " + R + ":", R + " says:", "Sure! " + R + " (KJV):", "Here it is, " + R + ":"], k);
      var offer = k % 3 === 0 ? { q: "explain " + v1.ref, text: pick(["Want me to explain what it means?", "Would you like me to explain it, or keep reading?"], k) } : null;
      return { text: lead + "\n\n" + q(v1.text) + (offer ? "\n\n" + offer.text : ""), refs: vs, offer: offer, focus: { kind: "verse", ref: v1.ref }, suggest: ["Explain it", "Next verse", "Show the " + langLabel(v1.b)] };
    }
    return { text: rangeLabel(vs) + " (KJV):\n\n" + vs.map(function (v) { return v.v + " " + v.text; }).join("\n"), refs: vs.slice(0, 1), shown: vs, focus: chapterRead(vs), suggest: ["Explain it", "Keep reading"] };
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
    var find = framing !== "ask" && framing !== "askq" && /\b(find|which|where|the verse|that says|half|remember|forgot|goes like|how does it go|something like)\b/i.test(qs), t = framing === "ask" ? "In Lite mode I answer with verses rather than my own words. " : "", offer = null, sug = [];
    if (weak) t += (framing === "ask" ? "" : "Hmm, I couldn't find a verse that clearly matches. ") + "The closest one I found is " + niceRef(top.ref) + ": " + q(top.text);
    else if (framing === "ask" || framing === "askq") t += "Here's what I found: " + niceRef(top.ref) + " says, " + q(top.text);
    else if (find) { t += "That sounds like " + niceRef(top.ref) + ": " + q(top.text) + "\n\nIs that the one you were thinking of?"; offer = { q: "explain " + top.ref }; sug = ["Yes, explain it", "Not that one"]; }
    else t += "Here's a verse on that, " + niceRef(top.ref) + ": " + q(top.text);
    if (rest.length && !find) t += "\n\nA few more:\n" + rest.map(function (v) { return "- " + niceRef(v.ref) + ": " + q(v.text); }).join("\n");
    if (!sug.length) sug = ["Explain it", "Tell me more"];
    return { text: t, refs: vs, weak: weak, sources: ranked.slice(0, 3).map(function (v) { return { ref: v.ref, text: v.text }; }), alt: find ? rest.map(function (v) { return v.ref; }) : null, offer: offer, suggest: sug, focus: { kind: "verse", ref: top.ref, cites: vs.map(function (v) { return v.ref; }) } };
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
    if (wdef) { var senses = firstSense(wdef).split(/(?=\b\d{1,2}\. )/).slice(0, 2).join(" ").replace(/\s+/g, " ").trim(); if (senses.length > 360) senses = senses.slice(0, 360).replace(/[,;:]?\s+\S*$/, "") + "\u2026"; out += q(cap(wkey)) + " means: " + senses + " (Webster's 1913)"; }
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
    var langs = (en || []).slice(0, 3).map(function (x) { return x[0][0]; }), L1 = langs.indexOf("G") >= 0 && langs.indexOf("H") >= 0 ? "" : langs[0] || "", sug = [], offer = null;
    if (en && en.length) { sug.push(L1 === "H" ? "In Hebrew" : L1 === "G" ? "In Greek" : "In Greek"); if (langs.indexOf("H") >= 0 && langs.indexOf("G") >= 0) sug.push("In Hebrew"); }
    sug.push(en && en.length ? "Example verse" : "Explain it simpler");
    if (en && en.length && term.split(" ").length === 1) { offer = { q: "what is the " + (L1 === "H" ? "Hebrew" : "Greek") + " word for " + (enKey || low) }; out += "\n\n" + "Want to see the " + (L1 === "H" ? "Hebrew" : L1 === "G" ? "Greek" : "Hebrew and Greek") + " word" + (L1 ? "" : "s") + " behind it?"; }
    return { text: out, refs: refs2, offer: offer, suggest: sug.slice(0, 3), focus: { kind: "word", word: enKey || wkey || low, cites: refs2.map(function (v) { return v.ref; }) } };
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

  /* ---------------- 9.0: conversation (memory, follow-ups, question types, people, natural replies) ----------------
     Every answer carries a small conversation state (what "it", "that verse", "she" or "the Greek" point to, the question
     it answered, the next step it offered). index.html keeps it inside the saved answer (a hidden .b3-st element in the
     same chat database as the message), so it survives closing and reopening the panel and switching chats; callers that
     pass only plain history (the voice call, scroll explanations) get it rebuilt from the text. Before the router
     classifies a message, follow-ups are resolved against that state: "what about verse 17", "the next verse", "what does
     it mean", "explain it simpler", "tell me more", "why?", "where is that in the Bible?", "the Greek?", "who was her
     husband?", "yes" (to the offered next step), "no, not that one". People questions are answered from b3-people.json
     (91 people, every relation with a KJV verse that names it) and the same facts guard the language model's answers. */
  var LAST = null;   // { st, head }: the state of the last answer given on this page (when the history has no saved state)
  function hkey(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 60); }
  var PEO = null, PEO_P = null;
  // v9.0 build 2: b3-people.json is Theographic Bible Metadata (viz.bible, CC BY-SA 4.0) - about 3,060 people with family ties,
  // key KJV verses, first / last mention and recorded deaths - merged with the 91 hand-checked notes (which win where both
  // speak). 1.2 MB (about 260 KB gzipped), so it is only fetched when a message is about a person (peopleHint) and kept in
  // Cache Storage "b3-data-v1" like the other data files. An old 91-person copy (v1) left in that cache is replaced.
  async function people() {
    if (PEO) return PEO;
    if (PEO_P) return PEO_P;
    PEO_P = (async function () {
      var d = await getJSON("b3-people.json");
      if (!d || !(d.v >= 2)) {   // a 9.0 test build's copy: drop it and fetch the new file
        delete files["b3-people.json"];
        try { if (window.caches) { var c = await caches.open(DATA_CACHE); await c.delete(base() + "b3-people.json"); } } catch (e) {}
        d = await getJSON("b3-people.json");
      }
      var yieldNow = function () { return new Promise(function (r) { setTimeout(r, 0); }); };
      await yieldNow();   // parse, index and the answer run as separate short tasks (no long task on the first people question)
      var byId = {}, names = {}, core = {};
      var add = function (k, id, isCore) { k = String(k || "").toLowerCase().trim(); if (!k) return; (names[k] = names[k] || []).indexOf(id) < 0 && names[k].push(id); if (isCore) core[k] = 1; };
      d.people.forEach(function (p) {
        p.aka = p.aka || []; p.kjv = p.kjv || []; p.rel = p.rel || {}; p.refs = p.refs || [];
        var isCore = !/_\d+$/.test(p.id);   // the 91 hand-written notes keep their short ids ("ruth", "saul-king")
        byId[p.id] = p; add(p.n, p.id, isCore);
        if (/ /.test(p.n) && isCore && !/ the /.test(p.n)) add(p.n.split(" ").pop(), p.id, true);
        if (p.t && p.t !== p.n && !/[()]/.test(p.t) && !/ the (son|daughter|wife|husband|father|mother) of /.test(p.t)) add(p.t, p.id, isCore);
        p.aka.concat(p.kjv).forEach(function (a) { add(a, p.id, isCore); });
      });
      await yieldNow();
      var keys = Object.keys(names).sort(function (a, b) { return b.length - a.length; });
      PEO = { byId: byId, names: names, core: core, keys: keys, amb: d.amb || {}, bp: d.bookperson || {}, list: d.people, src: d.src, sha: d.sha };
      await yieldNow();
      return PEO;
    })();
    PEO_P.catch(function () { PEO_P = null; });
    return PEO_P;
  }
  // Does this message need the people file? (so a verse look-up or a word question never waits for it)
  var CORE_NAMES = /\b(adam|eve|cain|abel|seth|enoch|methuselah|noah|abraham|abram|sarah|sarai|hagar|ishmael|lot|melchizedek|isaac|rebekah|rebecca|esau|jacob|israel|rachel|leah|joseph|moses|aaron|miriam|joshua|caleb|rahab|deborah|gideon|samson|delilah|ruth|naomi|boaz|obed|hannah|samuel|eli|saul|jonathan|david|goliath|bathsheba|absalom|solomon|elijah|elisha|ahab|jezebel|isaiah|jeremiah|daniel|nebuchadnezzar|esther|mordecai|job|jonah|nehemiah|ezra|jesus|christ|mary|elisabeth|elizabeth|zacharias|peter|simon|andrew|james|john|matthew|thomas|judas|magdalene|martha|lazarus|nicodemus|zacchaeus|pilate|paul|barnabas|timothy|stephen|luke|mark|herod|lydia|cornelius|gabriel|elimelech|mahlon|chilion|orpah|jesse|laban|judah|benjamin|reuben|levi|dinah|cephas)\b/i;
  var PEOPLE_HINT = /\b(who|whom|whose|wife|wives|husband|married|marry|father|mother|dad|mom|mum|sons?|daughters?|brothers?|sisters?|siblings|parents|children|kids|family|grand\w*|uncle|aunt|nephew|niece|cousin|in[- ]law|die|died|dead|death|killed|born|tribe|descendants?|ancestors?|lineage|genealogy)\b/i;
  var NOT_NAMES = /^(?:I|God|Lord|LORD|Bible|Holy|Spirit|Ghost|Christian|Christians|Jews?|Gentiles?|Old|New|Testament|Gospel|KJV|Greek|Hebrew|English|Amen|OK|Okay|Hi|Hello|Thanks|Please|Yes|No|What|Who|How|Why|When|Where|Which|Is|Was|Are|Did|Do|Does|Can|Tell|Explain|Show|Read|Give|The|A|An|And|But|So|In|On|Of|My|Me)$/;
  function peopleHint(q, st) {
    if (PEO) return true;
    if (st && (st.person || st.person2 || (st.pending && st.pending.opts))) return true;
    var s = String(q || "").replace(/\b(?:[1-3]\s?)?[A-Za-z]+\.?\s+\d{1,3}(?:\s*:\s*\d{1,3}(?:\s*[-\u2013]\s*\d{1,3})?)?\b/g, " ");   // "John 3:16" is a verse, not John
    if (PEOPLE_HINT.test(s) || CORE_NAMES.test(s)) return true;
    var caps = s.replace(/^\W*\w+/, "").match(/\b[A-Z][a-z]{2,}\b/g) || [];
    bookName(0);
    return caps.some(function (w) { return !NOT_NAMES.test(w) && !BOOKNAMES.some(function (b) { return b.split(" ").pop() === w; }); });
  }
  var RISKY = { job: 1, mark: 1, lot: 1, eve: 1, luke: 1, will: 1, israel: 1, simon: 1, christ: 1, levi: 1, john: 1, james: 1, mary: 1, joseph: 1, herod: 1, saul: 1, judas: 1, god: 1, edom: 1, jesus: 0 };
  // ordinary English words that are also the names of minor Bible people: only a capitalised use in the middle of a sentence counts
  var COMMON = { so: 1, on: 1, er: 1, ono: 1, hur: 1, ham: 1, ram: 1, dan: 1, gad: 1, asa: 1, uz: 1, pul: 1, lud: 1, iru: 1, ard: 1, ner: 1, hod: 1, rose: 1, hope: 1, amen: 1, bani: 1, put: 1, tola: 1, shua: 1, base: 1, nob: 1, rei: 1, reu: 1, ira: 1, eden: 1, pua: 1, ulla: 1, ammi: 1, mesha: 1, ezer: 1, eder: 1, beri: 1, ebed: 1, mash: 1, gog: 1, cush: 1, arab: 1, anath: 1, hen: 1, ebal: 1, sheba: 1, love: 1, joy: 1, grace: 1, faith: 1, peace: 1, mercy: 1 };
  // names of people in a message: [{ key, ids }] (longest match first; "Job", "Mark", "Lot" only when capitalised; names only in
  // the Theographic data only when capitalised, unless loose (an extracted name like "who was mahlon"))
  function namesIn(q, P, loose) {
    if (!P) return []; var out = [], low = " " + String(q).toLowerCase().replace(/[^a-z' -]/g, " ").replace(/'s\b/g, "") + " ";
    (P.keys || Object.keys(P.names)).forEach(function (k) {
      var i = low.indexOf(" " + k + " "); if (i < 0) return;
      if (out.some(function (o) { return o.at <= i && i < o.at + o.key.length + 1; })) return;
      if (RISKY[k] === 1 && !/ /.test(k)) { var cap = new RegExp("\\b" + k.charAt(0).toUpperCase() + k.slice(1) + "\\b"); if (k === "job" || k === "mark" || k === "lot" || k === "eve" || k === "luke" || k === "will" || k === "israel" || k === "god" || k === "christ" || k === "edom" || k === "levi") { if (!cap.test(q)) return; } }
      if (P.core && !P.core[k]) {
        if (k.length < 3) return;
        var capRe = new RegExp("(^|[^A-Za-z])" + k.split(" ").map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join(" ") + "(?![a-z])");
        var m = capRe.exec(String(q));
        var midSentence = m && /[a-z,]\s*$/.test(String(q).slice(0, m.index + m[1].length));
        if (COMMON[k] ? !midSentence : !(m || loose)) return;
      }
      out.push({ key: k, ids: P.names[k], at: i });
    });
    return out.sort(function (a, b) { return a.at - b.at; });
  }
  function poss(n) { return /s$/.test(n) ? n + "\u2019" : n + "\u2019s"; }
  function pr(p, kind) { var f = p && p.g === "f"; return { sub: f ? "she" : "he", obj: f ? "her" : "him", pos: f ? "her" : "his" }[kind]; }
  function shortName(p) { return p.n.replace(/ the (son|brother) of .*$/, "").replace(/ the apostle$/, "").replace(/ of Bethany$/, ""); }

  // ---- conversation state ----
  function convState(ctx) {
    var h = ctx && Array.isArray(ctx.history) ? ctx.history : [], st = null;
    for (var i = h.length - 1; i >= 0 && !st; i--) if (h[i] && h[i].st && typeof h[i].st === "object") st = h[i].st;
    if (!st && LAST && h.length) { var la = h.filter(function (m) { return m && (m.role === "assistant" || m.role === "ai"); }).pop(); if (la && hkey(la.content || la.text) === LAST.head) st = LAST.st; }
    if (!st) st = stateFromText(h);
    st = Object.assign({}, st || {}); st.turns = h.length;
    return st;
  }
  function stateFromText(h) {   // plain history (no saved state): the last verse and person mentioned
    var st = {};
    for (var i = h.length - 1; i >= 0 && i >= h.length - 4; i--) {
      var c = String(h[i] && (h[i].content || h[i].text) || ""), refs = [], m, re = /\b([1-3]?\s?[A-Z][a-z]+)\s(\d{1,3}):(\d{1,3})\b/g;
      while ((m = re.exec(c))) { var v = L().findByReference(m[0])[0]; if (v) refs.push(v); }
      if (refs.length && !st.ref) { st.ref = refs[refs.length - 1].ref; st.kind = st.kind || "verse"; }
      if (PEO && !st.person) { var n = namesIn(c, PEO).filter(function (x) { return x.ids.length === 1; }).pop(); if (n) { st.person = n.ids[0]; st.kind = st.kind || "person"; } }
      if (h[i] && h[i].role === "user" && !st.q) st.q = c.slice(0, 200);
    }
    return st;
  }
  function verseParts(ref) { var v = ref ? L().findByReference(ref)[0] : null; return v ? { b: v.b, c: v.c, v: v.v } : null; }
  function vAt(b, c, v) { var x = L().verseAt ? L().verseAt(b, c, v) : verseObj(bookName(b) + " " + c + ":" + v); return x ? { ref: x.ref, text: x.text, b: x.b, c: x.c, v: x.v } : null; }
  function chapLen(b, c) { if (L().chapterLen) return L().chapterLen(b, c); var n = 0; while (vAt(b, c, n + 1)) n++; return n; }
  function chapCount(b) { if (L().chapters) return L().chapters(b); var n = 0; while (vAt(b, n + 1, 1)) n++; return n; }

  // ---- question type (decides the shape of the answer) ----
  function qType(q) {
    var s = String(q || "").toLowerCase().trim();
    if (/\b(difference|differ|different from|compare|comparison|versus|vs\.?)\b|\bthe same (thing )?as\b/.test(s)) return "compare";
    if (/^(list|name)\b|\b(list|name) (all|the|every)\b|^what are (all )?the\b|^who (were|are) the\b/.test(s)) return "list";
    if (/^how (many|much|long|old)\b/.test(s)) return "count";
    if (/\bhow (do|can|should|could) (i|we|you)\b|\bwhat should i\b|\bshould i\b|\bhelp me\b|\badvice\b|\bwhat do i do\b/.test(s)) return "advice";
    if (/^(i feel|i'm feeling|i am feeling|i'm so|i am so|feeling)\b/.test(s)) return "feeling";
    if (/^(is|are|was|were|do|does|did|can|could|will|would|has|have|am|shall)\b/.test(s)) return "yesno";
    var w = /^(?:but |and |so |ok |okay )?(who|what|when|where|why|how|which)\b/.exec(s); if (w) return w[1] === "which" ? "what" : w[1];
    if (/^(tell me|explain|describe|teach me)\b/.test(s)) return "explain";
    return "other";
  }
  var SHAPE = {
    yesno: "Start with a clear yes or no, then give the reason in one or two sentences from the verses. Only say \"The Bible doesn't say directly\" when the verses really don't answer it.",
    compare: "Say what each one means in one short sentence each, then the key difference in one sentence.",
    list: "Give a short list, one item per line, only with items from the notes or verses given; otherwise say briefly what you know.",
    count: "Give the number first if the notes or verses give it. If they don't, say you're not sure rather than guessing.",
    why: "Give the reason in two or three sentences, using the verses if they explain it.",
    how: "Explain how in two to four plain sentences.",
    advice: "Give two or three gentle, practical steps from Scripture in plain sentences, like a caring friend would.",
    who: "Say who it is in the first sentence, then add one helpful detail.",
    when: "Answer when in the first sentence, then add one helpful detail.",
    where: "Answer where in the first sentence, then add one helpful detail.",
    feeling: "Acknowledge how they feel first, with warmth, then offer one comforting thought from the verses.",
    explain: "Explain it in two to four plain sentences.",
    what: "Answer in the first sentence, then add one or two helpful sentences.",
    other: "Answer in two to four plain sentences."
  };

  // ---- follow-up patterns ----
  var YES_RE = /^(?:yes|yeah|yea|yep|yup|sure|ok|okay|please|yes please|sure thing|go ahead|do it|let'?s do (?:it|that)|why not|absolutely|definitely|of course|i'?d like that|sounds good|ya|yes!)[\s!.,]*(?:please|thanks|thank you)?[\s!.]*$/i;
  var NO_RE = /^(?:no|nope|nah|no thanks?|no thank you|not really|i'?m good|that'?s all|not that one|wrong(?: one| verse)?|that'?s not it|not it|not the one|no,? (?:the )?other one|another one|next one please)[\s!.]*$/i;
  var NAV_VERSE_RE = /^(?:and |ok(?:ay)? |now |so )?(?:what about |how about |read |show me |and |what does |what's |whats )?(?:verse|vs\.?|v\.?)\s*(\d{1,3})(?:\s*(?:-|\u2013|to|through)\s*(\d{1,3}))?(?:\s+(?:too|please|say|says|next))?[\s?!.]*$/i;
  var NEXT_RE = /^(?:(?:and|ok|okay|now|so|cool)[,\s]+)?(?:the |read the |show me the |what'?s the |what is the )?(?:next (?:verse|one|few verses|part|verses)|keep (?:reading|going)|continue reading|read on|read more|go on reading)[\s?!.]*$/i;
  var PREV_RE = /^(?:(?:and|ok|now|so)[,\s]+)?(?:the |read the |show me the |what'?s the )?(?:previous (?:verse|one)|verse before(?: it| that)?|one before|the verse before (?:it|that)|before that)[\s?!.]*$/i;
  var CHAP_RE = /^(?:(?:and|ok|now|so)[,\s]+)?(?:read |show me |open )?(?:the )?(?:whole|entire|rest of the|full)\s+(?:chapter|passage|thing)[\s?!.]*$|^(?:read |show me )?(?:the |this |that )chapter[\s?!.]*$/i;
  var CHAPN_RE = /^(?:(?:and|ok|now|so)[,\s]+)?(?:what about |how about |read |show me )?chapter\s+(\d{1,3})[\s?!.]*$/i;
  var EXPLAIN_RE = /^(?:(?:ok|okay|so|and|but|hmm|um|wait|yes|yeah|sure)[,\s]+)?(?:(?:can|could|would|will) you (?:please )?|please )?(?:what (?:does|do|did) (?:it|that|this|that verse|this verse|this chapter|that chapter|that one|that passage|this passage|that part|those words|the verse) (?:mean|say|teach|mean for me|mean for us|really mean)|what(?:'s| is) (?:it|that|this|that verse|this verse|the verse) (?:about|saying|mean|talking about)|explain(?: (?:it|that|this|that verse|this verse|this chapter|that chapter|this passage|that passage|that one|the verse|that to me|it to me|this to me|please))?(?: please)?|meaning|what'?s the meaning(?: of (?:it|that|this))?|what does that mean|i don'?t (?:get|understand)(?: it| that| this)?|what is (?:jesus|god|paul|he) saying(?: here)?|help me understand(?: it| that| this)?|break (?:it|that) down)[\s?!.]*$/i;
  var SIMPLE_RE = /\b(simpler|more simply|simple(?: words| terms| english| way)|easier(?: words| way| to understand)?|plain(?:er)? (?:english|words|language)|normal words|modern (?:english|words|language)|like i'?m (?:5|five|10|ten|12|twelve|a kid|a child)|eli5|dumb it down|for (?:a )?kids?|too hard|in today'?s (?:english|words|language)|easier way)\b/i;
  var MORE_RE = /^(?:(?:ok|okay|so|and|cool|wow|interesting|nice|great)[,!\s]+)?(?:tell me more|more|say more|go on|keep going|continue|and\??|what else|anything else|more please|elaborate|expand(?: on (?:that|it|this))?|tell me more about (?:it|that|this|him|her|them)|more about (?:it|that|this|him|her|them)|go deeper|deeper|more detail|more details|can you say more|what more|tell me about (?:it|that|him|her))[\s?!.]*$/i;
  var WHY_RE = /^(?:(?:but|and|so|ok|okay|hmm|wait)[,\s]+)?(?:why|how|how come|why not|why is that|why did (?:he|she|they|it|god|jesus) (?:do|say) (?:that|it)|why would (?:he|she|they|god) do that|what for|how so|really|is that true|how do (?:you|we) know(?: that)?|when|when was that|when did (?:that|it|this) happen|who said (?:it|that|this)|who wrote (?:it|that|this)|what happened (?:next|then|after that)|what does that teach us|what can i learn from (?:it|that|this))[\s?!.]*$/i;
  var LANG_FU_RE = /^(?:(?:and|ok|okay|so|now|but|what about|how about)[,\s]+)?(?:(?:can you |could you )?(?:show|give|tell)(?: me)? )?(?:it |that |this )?(?:in |the |what(?:'s| is) the |what about the )?(greek|hebrew|original(?: language| text| words?)?|aramaic)(?: word| words| version| text| please| for (?:it|that|this|that word))?(?: please)?[\s?!.]*$|^what(?:'s| is| does) (?:that|this|the|it)(?: word)? (?:mean )?in (greek|hebrew|the original)[\s?!.]*$|^what does (?:that|this|the) word mean in (greek|hebrew)[\s?!.]*$|^show (?:me )?the (greek|hebrew)(?: words?)?[\s?!.]*$/i;
  var WHERE_RE = /^(?:(?:and|so|ok|okay)[,\s]+)?(?:where (?:is|does|do|can i find|would i find|do i find|can i read)(?: that| it| this| she| he| they| her story| his story| their story| the story| about (?:her|him|it|that))?(?: (?:found|come from|say that|said|appear|in the bible|written|happen|mentioned|told))*|which (?:book|chapter|verse)(?: is (?:that|it|this|she|he) in| (?:is|was) that| says that)?|where does it say (?:that|this)|where in the bible(?: is (?:that|this|it))?|what (?:book|chapter|verse) is (?:that|it|this)(?: in)?|where is (?:her|his|their) story)[\s?!.]*$/i;
  var AGAIN_RE = /^(?:(?:can you |could you |please )?(?:say|read|show) (?:that|it) again|again|repeat(?: that| it)?|one more time)[\s?!.]*$/i;
  var WHATABOUT_RE = /^(?:and |ok |okay |so )?(?:what about|how about|and)\s+(.{2,40}?)[\s?!.]*$/i;
  var COUNT_IT_RE = /^how (?:many times|often) (?:is|does|do|was) (?:it|that|that word|this word|the word) (?:in|appear(?: in)?|show up(?: in)?|used(?: in)?|mentioned(?: in)?)(?: the bible| the kjv| scripture)?[\s?!.]*$/i;
  var EXAMPLE_RE = /^(?:(?:can you |could you )?(?:show|give)(?: me)? )?(?:an |another |a )?(?:example|example verse|verse with (?:it|that word))s?[\s?!.]*$|^use (?:it|that|that word) in a (?:sentence|verse)[\s?!.]*$|^where is (?:it|that word) used[\s?!.]*$/i;

  function refBase(st, ctx) {   // the verse a follow-up is about: the conversation's verse first, then the one on screen
    var r = st.ref || (ctx && ctx.ref) || "", p = verseParts(r);
    if (!p && st.chap) { var m = /^(.*) (\d+)$/.exec(st.chap); if (m) { var v = L().findByReference(st.chap + ":1")[0]; if (v) p = { b: v.b, c: v.c, v: st.last || 1 }; } }
    if (!p && ctx && ctx.chapterRef) { var v2 = L().findByReference(ctx.chapterRef + ":1")[0]; if (v2) p = { b: v2.b, c: v2.c, v: 1 }; }
    return p;
  }
  function pendingPick(q, pend) {
    var s = String(q || "").toLowerCase(), opts = pend.opts || [];
    var ord = /\b(first|1st|one|1)\b/.test(s) && !/\bjohn\b/.test(s) ? 0 : /\b(second|2nd|two|2|middle)\b/.test(s) ? 1 : /\b(third|3rd|three|3|last)\b/.test(s) ? opts.length - 1 : -1;
    if (/^(the )?(first|second|third|last)( one)?[\s.!?]*$|^[123][\s.!?]*$/.test(s) && ord >= 0 && opts[ord]) return opts[ord];
    var best = null, bs = 0;
    opts.forEach(function (o) { var sc = 0; if (s.indexOf(o[0].toLowerCase()) >= 0) sc += 3; (o[2] || []).forEach(function (k) { if (new RegExp("\\b" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(s)) sc += 2; }); if (sc > bs) { bs = sc; best = o; } });
    return best;
  }
  // Resolves a follow-up into a route ({ intent, ... }) or a rewritten question ({ rewrite }); null = not a follow-up
  async function followUp(msg, st, ctx) {
    var s = String(msg || "").trim(), low = s.toLowerCase(), P = PEO;
    if (st.pending && st.pending.opts) {
      var o = pendingPick(s, st.pending);
      if (o) {
        var a = o[1].split(":");
        if (a[0] === "book") return { intent: "book", b: +a[1], why: "clarified" };
        if (a[0] === "person") return { intent: "person", id: a[1], mode: st.pending.mode || (st.pending.rel ? "rel" : "who"), rel: st.pending.rel || "", count: !!st.pending.count, why: "clarified" };
      }
    }
    if (YES_RE.test(s) && st.offer && st.offer.q) return { rewrite: st.offer.q, why: "yes" };
    if (NO_RE.test(s)) {
      if (st.alt && st.alt.length) return { intent: "ref", refs: [verseObj(st.alt[0])].filter(Boolean), why: "not-that-one", alt: st.alt.slice(1), lead: "nextmatch" };
      if (st.offer) return { intent: "chat", chat: "declined", why: "declined" };
    }
    var m;
    if ((m = NAV_VERSE_RE.exec(s))) {
      var p = refBase(st, ctx); if (p) { var v1 = +m[1], v2 = m[2] ? +m[2] : v1, out = []; for (var v = v1; v <= Math.min(v2, v1 + 11); v++) { var x = vAt(p.b, p.c, v); if (x) out.push(x); }
        if (out.length) return { intent: "ref", refs: out, why: "verse-in-chapter" };
        return { intent: "chat", chat: "novs", why: "verse-in-chapter", text: bookName(p.b).replace(/^Psalms$/, "Psalm") + " " + p.c + " only has " + chapLen(p.b, p.c) + " verses, so there's no verse " + v1 + " there." }; }
    }
    if (NEXT_RE.test(s) || PREV_RE.test(s)) {
      var pb = refBase(st, ctx); if (pb) {
        var back = PREV_RE.test(s), from = back ? (st.refStart ? verseParts(st.refStart).v : pb.v) - 1 : (st.refEnd ? verseParts(st.refEnd).v : (st.last || pb.v)) + 1, n = !back && (st.kind === "chapter" || /few|verses/.test(low)) ? 5 : 1, list = [], c = pb.c;
        if (from < 1 && c > 1) { c--; from = chapLen(pb.b, c); }
        if (!back && from > chapLen(pb.b, c)) { if (vAt(pb.b, c + 1, 1)) { c++; from = 1; } else return { intent: "chat", chat: "end", why: "next", text: "That's the last verse of " + bookName(pb.b).replace(/^Psalms$/, "Psalm") + ". Want to start another book?" }; }
        for (var k = 0; k < n; k++) { var y = vAt(pb.b, c, from + k); if (y) list.push(y); }
        if (list.length) return { intent: "ref", refs: list, why: back ? "previous" : "next" };
      }
    }
    if ((m = CHAPN_RE.exec(s)) || CHAP_RE.test(s)) {
      var pc = refBase(st, ctx); if (pc) { var cn = m ? +m[1] : pc.c, f = vAt(pc.b, cn, 1); if (f) return { intent: "ref", refs: [f], chapterOnly: true, why: "chapter" }; }
    }
    if (AGAIN_RE.test(s) && st.q) return { rewrite: st.q, why: "again" };
    if ((m = LANG_FU_RE.exec(s))) {
      var lw = String(m[1] || m[2] || m[3] || m[4] || "").toLowerCase(), lang = /greek/.test(lw) ? "G" : /hebrew|aramaic/.test(lw) ? "H" : "";
      if (st.kind === "word" && st.word) return { intent: "define", term: st.word, lang: lang || st.lang || "G", why: "lang-of-word" };
      var pl = refBase(st, ctx); if (pl) { var vv = vAt(pl.b, pl.c, pl.v); if (vv) return { intent: "original", ref: vv, lang: lang || (vv.b < 39 ? "H" : "G"), verseGiven: true, why: "lang-of-verse" }; }
      return { intent: "original", needRef: true, why: "lang-no-verse" };
    }
    if (COUNT_IT_RE.test(s) && st.word) return { intent: "fact", fact: "count", word: st.word, why: "count-it" };
    if (EXAMPLE_RE.test(s) && st.word) return { intent: "more", kind: "word", why: "example" };
    if (SIMPLE_RE.test(s) && s.split(/\s+/).length <= 9 && (st.q || st.ref)) return { intent: "simple", why: "simpler" };
    if (EXPLAIN_RE.test(s)) {
      // 10.8: "explain this chapter" / "what does this chapter mean" = the chapter on screen (was read as the word "this chapter")
      if (/\bchapter\b/i.test(s)) { var chq = (ctx && ctx.chapterRef) || st.chap || ""; if (chq) return { rewrite: "explain " + chq, why: "explain-chapter" }; }
      if (st.kind === "word" && st.word) return { intent: "simple", why: "explain-word" };
      if (st.kind === "person" && st.person) return { intent: "person", id: st.person, mode: "more", why: "explain-person" };
      if (st.kind === "topic" && st.q) return { intent: "simple", why: "explain-topic" };
      var pe = refBase(st, ctx); if (pe) { var ve = vAt(pe.b, pe.c, st.refStart ? verseParts(st.refStart).v : pe.v), vend = st.refEnd ? verseParts(st.refEnd) : null; if (ve) return { intent: "explain", ref: ve, end: vend && vend.c === ve.c ? vend.v : ve.v, why: "explain-verse" }; }
      return { intent: "clarify", text: "Happy to explain! Which verse or word do you mean? You can tap a verse in the reader, or tell me a reference like " + q("Romans 8:28") + ".", why: "explain-what" };
    }
    if (MORE_RE.test(s)) return { intent: "more", kind: st.kind || "", why: "more" };
    if (WHERE_RE.test(s) && (st.kind || st.q)) return { intent: "where", why: "where" };
    if (WHY_RE.test(s) && (st.q || st.ref || st.person)) return { intent: "ask", fu: true, why: "short-followup" };
    if ((m = WHATABOUT_RE.exec(s)) && st.q && !L().findByReference(s).length) {
      var X = m[1].replace(/^(the |a )/i, "").trim(), nm = P ? namesIn(X, P) : [];
      if ((st.intent === "define" || st.kind === "word") && X.split(/\s+/).length <= 3 && !nm.length) return { intent: "define", term: X, lang: st.intent === "define" ? st.lang || "" : "", why: "what-about-word" };
      if (nm.length && st.rel && st.person) return { intent: "person", key: nm[0].key, ids: nm[0].ids, mode: "rel", rel: st.rel, why: "what-about-person" };
      if (nm.length) return { intent: "person", key: nm[0].key, ids: nm[0].ids, mode: "who", why: "what-about-person" };
      if (st.qtype === "compare") return null;
      return { rewrite: st.intent === "search" ? "verses about " + X : "tell me about " + X, why: "what-about" };
    }
    return null;
  }
  // "who was her husband?" -> "who was Ruth's husband?" (he/his/him -> the man in focus, she/her -> the woman)
  function resolvePronouns(q, st, P) {
    if (!P || !(st.person || st.person2)) return q;
    if (namesIn(q, P).length) return q;
    var cand = [st.person, st.person2].map(function (id) { return id && P.byId[id]; }).filter(Boolean);
    var male = cand.filter(function (p) { return p.g !== "f"; })[0], fem = cand.filter(function (p) { return p.g === "f"; })[0];
    var NOUNSTOP = "(?!(?:to|for|and|or|at|in|on|with|from|by|about|so|because|when|that|the|a|an|is|was|go|do|did|say|said)\\b)";
    var s = String(q);
    if (fem) s = s.replace(new RegExp("\\bher\\b(?=\\s+" + NOUNSTOP + "[a-z])", "gi"), poss(shortName(fem))).replace(/\b(she|her|hers)\b/gi, shortName(fem));
    if (male) s = s.replace(new RegExp("\\bhis\\b(?=\\s+" + NOUNSTOP + "[a-z])", "gi"), poss(shortName(male))).replace(/\b(he|him|his)\b/gi, shortName(male));
    return s;
  }

  // ---- people ----
  var RELW = { husband: "husband", hubby: "husband", wife: "wife", wives: "wife", spouse: "spouse", married: "spouse", marry: "spouse", father: "father", dad: "father", daddy: "father", mother: "mother", mom: "mother", mum: "mother", parents: "parents", parent: "parents", son: "son", sons: "son", daughter: "daughter", daughters: "daughter", children: "children", kids: "children", child: "children", brother: "brother", brothers: "brother", brethren: "brother", sister: "sister", sisters: "sister", siblings: "siblings", grandfather: "grandfather", grandmother: "grandmother", grandson: "grandson", cousin: "cousin", uncle: "uncle", nephew: "nephew", family: "family", "mother-in-law": "mother-in-law", "father-in-law": "father-in-law", "daughter-in-law": "daughter-in-law", "sister-in-law": "sister-in-law", "great-grandson": "great-grandson", "great-grandmother": "great-grandmother", "great-grandfather": "great-grandfather", granddaughter: "granddaughter", grandsons: "grandson", granddaughters: "granddaughter", grandchildren: "grandchildren", grandkids: "grandchildren", grandparents: "grandparents", aunt: "aunt", niece: "niece", nephews: "nephew", nieces: "niece", uncles: "uncle", aunts: "aunt", "son-in-law": "son-in-law", "brother-in-law": "brother-in-law", "in-laws": "in-laws", husbands: "husband" };
  var REL_ALT = "great-grandmother|great-grandfather|daughter-in-law|great-grandson|granddaughters?|brother-in-law|mother-in-law|father-in-law|sister-in-law|grandchildren|grandparents|grandfather|grandmother|son-in-law|daughters?|grandsons|grandkids|children|brothers?|brethren|siblings|grandson|husbands|husband|parents?|sisters?|nephews|in-laws|spouse|father|mother|cousin|nephew|family|nieces?|uncles|hubby|wives|daddy|child|uncle|aunts?|wife|sons?|kids|dad|mom|mum";
  function relQuestion(q) {
    var s = " " + String(q || "").toLowerCase().replace(/[?!.]+/g, " ").replace(/\b(mother|father|daughter|sister|son|brother) in law\b/g, "$1-in-law").replace(/\bgreat grand/g, "great-grand").replace(/\u2019/g, "'") + " ", m;
    if ((m = new RegExp("\\b([a-z][a-z -]*?)'s?\\s+(" + REL_ALT + ")\\b").exec(s))) return { name: m[1].replace(/^.*\b(?:was|is|were|are|who|what|did|does|named|called|of|about)\s+/, "").trim(), rel: RELW[m[2]] };
    if ((m = new RegExp("\\b(" + REL_ALT + ")\\s+of\\s+([a-z][a-z -]*?)\\s*$").exec(s))) return { name: m[2].replace(/^(the|king|queen|prophet)\s+/, "").trim(), rel: RELW[m[1]] };
    if ((m = /\bwho did ([a-z][a-z -]*?) marry\b/.exec(s)) || (m = /\bwho (?:was|is) ([a-z][a-z -]*?) married to\b/.exec(s)) || (m = /\bwho married ([a-z][a-z -]*?)\s*$/.exec(s)) || (m = /\b(?:was|is) ([a-z][a-z -]*?) (?:ever )?married\b/.exec(s))) return { name: m[1].trim(), rel: "spouse" };
    if ((m = /\bdid ([a-z][a-z -]*?) have (?:any )?(kids|children|sons|daughters|brothers|sisters|a wife|a husband)\b/.exec(s))) return { name: m[1].trim(), rel: RELW[m[2].replace(/^a /, "")] };
    return null;
  }
  var DEATH_Q = /^(?:(?:and|so|but|ok|okay|wait)[,\s]+)?(?:did|does|has|had|was|is)\s+([a-z][a-z' .-]{1,40}?)\s+(?:ever\s+|also\s+|really\s+|actually\s+)?(?:die|died|dies|dead|pass away|passed away|get killed|killed)\b|^(?:(?:and|so|but)[,\s]+)?(?:how|when|where|why)\s+(?:did|does)\s+([a-z][a-z' .-]{1,40}?)\s+die\b|^what happened to\s+([a-z][a-z' .-]{1,30}?)\s+in the end\b/i;
  var COUNT_Q = /^(?:(?:and|so|ok|okay)[,\s]+)?how many\s+(sons|daughters|children|kids|brothers|sisters|wives|husbands|grandsons|grandchildren|siblings)\s+(?:did|does|had|has|do)\s+([a-z][a-z' .-]{1,40}?)\s*(?:have|had|has|got)?(?: in the bible)?[\s?!.]*$/i;
  var WHO_RE = /^(?:(?:and|so|ok|okay)[,\s]+)?(?:who (?:was|is|were)|tell me (?:about|who)|tell me who (?:was|is)|what do you know about|what can you tell me about|who's|whos|info on|about|teach me about)\s+(?:the\s+)?([a-z][a-z' -]{1,40}?)(?:\s+in the bible)?[\s?!.]*$/i;
  // several people share a name: the one with that relation; the one the conversation is about (or a relative of them); the one
  // whose label, family or book the question mentions; one far better known than the rest (only when the name has no clarifying
  // question of its own, e.g. "Jacob" the patriarch vs the Jacob of Matthew 1:15); else null (ask)
  var PICKED_OTHERS = 0;   // how many other people share the name of the one pickPerson just chose for being far better known
  function pickPerson(P, ids, rel, ctxq, st, key) {
    PICKED_OTHERS = 0;
    if (!ids || !ids.length) return null;
    if (ids.length === 1) return P.byId[ids[0]];
    var cands = ids.map(function (id) { return P.byId[id]; }).filter(Boolean);
    if (rel) { var w = cands.filter(function (p) { return relItems(p, rel).length; }); if (w.length === 1) return w[0]; if (w.length > 1) { cands = w; var wc = w.filter(function (p) { return !/_\d+$/.test(p.id); }); if (wc.length === 1 && !(st && (st.person || st.person2) && cands.some(function (p) { return p.id === st.person || p.id === st.person2; }))) return wc[0]; } }
    if (st) {
      var cur = [st.person, st.person2].filter(Boolean);
      var hit = cands.filter(function (p) { return cur.indexOf(p.id) >= 0; }); if (hit.length === 1) return hit[0];
      var kin = cands.filter(function (p) { return cur.some(function (c) { var o = P.byId[c]; return o && Object.keys(o.rel || {}).some(function (k) { return o.rel[k].some(function (x) { return x[2] === p.id; }); }); }); });
      if (kin.length === 1) return kin[0];
    }
    if (ctxq) {
      var words = String(ctxq).toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter(function (x) { return x.length > 3 && x !== key && !RELW[x] && !/^(what|when|where|which|about|tell|there|their|they|this|that|with|from|have|were|does|bible|person|people|many|much|happened|alive|dead|died|born|whose|grandparents|grandchildren)$/.test(x); });
      if (words.length) {
        var scored = cands.map(function (p) {
          var hay = [p.t || "", p.who || "", p.e || "", p.book || ""].concat(Object.keys(p.rel || {}).map(function (k) { return p.rel[k].map(function (x) { return x[0]; }).join(" "); })).join(" ").toLowerCase();
          return { p: p, s: words.filter(function (x) { return new RegExp("\\b" + x).test(hay); }).length };
        }).sort(function (a, b) { return b.s - a.s; });
        if (scored[0].s > 0 && scored[0].s > scored[1].s) return scored[0].p;
      }
    }
    if (key && P.amb[key]) return null;
    var core = cands.filter(function (p) { return !/_\d+$/.test(p.id); });   // one of the 91 well-known people (Obed the son of Boaz, Enoch who walked with God)
    if (core.length === 1) { PICKED_OTHERS = cands.length - 1; return core[0]; }
    var byVc = cands.slice().sort(function (a, b) { return (b.vc || 0) - (a.vc || 0); });
    if ((byVc[0].vc || 0) >= 20 && (byVc[0].vc || 0) >= 8 * Math.max(1, byVc[1].vc || 0)) { PICKED_OTHERS = cands.length - 1; return byVc[0]; }
    return null;
  }
  // relations: stored ones first; grandparents, grandchildren, uncles, aunts, nephews and nieces are worked out from the ids
  var DERIVED = { grandfather: [["father", "mother"], ["father"]], grandmother: [["father", "mother"], ["mother"]], grandparents: [["father", "mother"], ["father", "mother"]],
    grandson: [["son", "daughter"], ["son"]], granddaughter: [["son", "daughter"], ["daughter"]], grandchildren: [["son", "daughter"], ["son", "daughter"]],
    uncle: [["father", "mother"], ["brother"]], aunt: [["father", "mother"], ["sister"]], nephew: [["brother", "sister"], ["son"]], niece: [["brother", "sister"], ["daughter"]] };
  function relItems(p, rel) {
    var R = p.rel || {}, keys = { spouse: ["husband", "wife"], parents: ["father", "earthly father", "mother"], children: ["son", "daughter"], siblings: ["brother", "sister"], family: ["husband", "wife", "father", "earthly father", "mother", "son", "daughter", "brother", "sister"], father: ["father", "earthly father"], "in-laws": ["father-in-law", "mother-in-law", "brother-in-law", "sister-in-law", "son-in-law", "daughter-in-law"], grandparents: ["grandfather", "grandmother"], grandchildren: ["grandson", "granddaughter"] }[rel] || [rel], out = [], seen = {};
    keys.forEach(function (k) { (R[k] || []).forEach(function (x) { if (seen[x[0]]) return; seen[x[0]] = 1; out.push({ kind: k, name: x[0], ref: x[1], id: x[2] || "" }); }); });
    var dv = DERIVED[rel] || (rel === "grandparents" ? DERIVED.grandparents : null);
    if (!out.length && dv && PEO) {
      keys = dv[1];
      dv[0].forEach(function (k1) { (R[k1] || []).forEach(function (x) { var mid = x[2] && PEO.byId[x[2]]; if (!mid) return;
        dv[1].forEach(function (k2) { (mid.rel[k2] || []).forEach(function (y) { if (y[2] === p.id || seen[y[0]]) return; seen[y[0]] = 1;
          var kind = { grandparents: k2 === "father" ? "grandfather" : "grandmother", grandchildren: k2 === "son" ? "grandson" : "granddaughter" }[rel] || rel;
          out.push({ kind: kind, name: y[0], ref: y[1] || x[1], id: y[2] || "", via: mid.n }); }); }); }); });
    }
    return out;
  }
  function describe(p) { return p.who || (p.e ? p.e.replace(/\.$/, "") : "") || "a person named in " + (p.book ? "the book of " + p.book : "the Bible"); }
  function deathLine(p, quiet) {   // what the KJV says about this person's death, in a few words
    if (p.dn) return p.dn;
    if (p.d) return "The Bible records " + poss(shortName(p)) + " death (" + niceRef(p.d) + ").";
    if (quiet) return "";
    return "The Bible does not record " + poss(shortName(p)) + " death" + (p.l ? "; the last verse that names " + pr(p, "obj") + " is " + niceRef(p.l) : "") + ".";
  }
  var DEATHQ_RE = /\b(die|died|dies|dying|dead|death|alive|live|lived|living|kill|killed|happened|survive|survived|widow|end)\b/i;
  function personFacts(p, q) {   // deaths only when the question is about them (a small model repeats whatever it is given)
    var dq = DEATHQ_RE.test(q || "");
    var t = shortName(p) + (p.t && p.t !== p.n ? " (" + p.t + ")" : "") + ": " + describe(p) + ". " + (dq ? deathLine(p, true) : "") + (p.book ? " Main story: the book of " + p.book + "." : "");
    var order = ["father", "earthly father", "mother", "husband", "wife", "son", "daughter", "brother", "sister", "mother-in-law", "father-in-law", "daughter-in-law", "son-in-law"];
    Object.keys(p.rel || {}).sort(function (a, b) { var x = order.indexOf(a), y = order.indexOf(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); }).slice(0, 7).forEach(function (k) {
      var xs = p.rel[k].slice(0, 6);
      t += " " + cap(k) + ": " + xs.map(function (x) { var o = x[2] && PEO && PEO.byId[x[2]]; return x[0] + " (" + niceRef(x[1]) + (dq && o && o.d ? "; died, " + niceRef(o.d) : "") + ")"; }).join(", ") + (p.rel[k].length > 6 ? " and " + (p.rel[k].length - 6) + " more" : "") + ".";
    });
    return t;
  }
  function quoteShort(v, max) { var t = v.text; if (t.length <= (max || 220)) return q(t); var cut = t.slice(0, max || 220).replace(/[,;:]?\s+\S*$/, ""); return q(cut + "\u2026"); }
  async function answerPerson(r, st) {
    var P = await people(), p = r.id ? P.byId[r.id] : pickPerson(P, r.ids || [], r.rel, r.q || r.orig, st, r.key), mode = r.mode || "who", others = r.id ? 0 : PICKED_OTHERS;
    if (!p && r.ids && r.ids.length > 1) {
      var am = P.amb[r.key] || null, top = r.ids.map(function (id) { return P.byId[id]; }).filter(Boolean).sort(function (a, b) { return (b.vc || 0) - (a.vc || 0); });
      var STOPW = /^(the|of|son|daughter|wife|husband|father|mother|and)$/;
      var opts = top.slice(0, 4).map(function (x) { var lab = x.t || x.n; return [lab, "person:" + x.id, lab.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(function (w) { return w && w !== r.key && !STOPW.test(w); }).concat(x.book ? [x.book.toLowerCase()] : [])]; });
      if (am) opts = am.opts.filter(function (o) { return /^person:/.test(o[1]); });
      var more = !am && top.length > 4 ? " (There are " + top.length + " people named " + cap(r.key) + " in the Bible; these are the best known.)" : "";
      return { text: (am && !/book/.test(am.opts.map(function (o) { return o[1]; }).join(" ")) ? am.q : "Which " + cap(r.key) + " do you mean: " + joinOr(opts.map(function (o) { return o[0]; })) + "?") + more, refs: [], pending: { opts: opts, rel: mode === "rel" ? r.rel : "", mode: mode, count: !!r.count }, suggest: opts.slice(0, 3).map(function (o) { return o[0]; }), focus: {} };
    }
    if (!p) return null;
    var N = shortName(p), refs = [], t = "", offer = null, sug = [], focus = { kind: "person", person: p.id };
    var alsoNote = others ? " (There " + (others === 1 ? "is one other person" : "are " + numWord(others) + " other people") + " named " + N + " in the Bible, if you meant someone else.)" : "";
    if (mode === "death" && r.relOf) {   // "did Ruth's mother-in-law die?" -> the death of Naomi
      var ri = relItems(p, r.relOf), rp = ri[0] && ri[0].id && P.byId[ri[0].id];
      if (rp) { p = rp; N = shortName(p); focus = { kind: "person", person: p.id }; others = 0; alsoNote = ""; }
    }
    if (mode === "death") {
      var dv = p.d ? verseObj(p.d) : null, ask = String(r.q || "").toLowerCase(), how = /^how\b/.test(ask), when = /^when\b/.test(ask), where = /^where\b/.test(ask);
      if (p.d || (p.dn && !/^(The Bible does not|He did not|She did not|Her death is not|His death is not)/.test(p.dn))) {
        t = (how || when || where ? "" : "Yes. ") + (p.dn && !/^Her death is not|^His death is not/.test(p.dn) ? p.dn : "The Bible records " + poss(N) + " death in " + niceRef(p.d) + ".");
        if (dv) { t += " " + niceRef(dv.ref) + " says, " + quoteShort(dv, 220); refs.push(dv); }
        if (when && !/year|old|age/i.test(t)) t += "\n\nThe Bible doesn't give a calendar date for it.";
      } else {
        t = (p.dn ? (/^(He|She) did not/.test(p.dn) ? "No. " : "") + p.dn : (how || when || where ? "The Bible doesn't say " + (how ? "how" : when ? "when" : "where") + " " + N + " died; it doesn't record " + pr(p, "pos") + " death." : "The Bible doesn't record " + poss(N) + " death, so it never says " + pr(p, "sub") + " died."));
        var gone = [];
        Object.keys(p.rel || {}).forEach(function (k) { if (!/^(husband|wife|son|daughter|father|mother|brother|sister)$/.test(k)) return; p.rel[k].forEach(function (x) { var o = x[2] && P.byId[x[2]]; if (o && o.d && gone.length < 4) gone.push({ k: k, n: x[0], d: o.d }); }); });
        if (gone.length && !p.dn) {
          var byRef = {}; gone.forEach(function (g) { (byRef[g.d] = byRef[g.d] || []).push(g); });
          t += " What it does record: " + Object.keys(byRef).map(function (d) { var gs = byRef[d], k = gs[0].k; return pr(p, "pos") + " " + (gs.length > 1 ? (k === "son" ? "sons" : k === "daughter" ? "daughters" : k + "s") : k) + " " + joinAnd(gs.map(function (g) { return g.n; })) + " died (" + niceRef(d) + ")"; }).join(", and ") + ".";
          var dv2 = verseObj(gone[0].d); if (dv2) refs.push(dv2);
        }
        var lv = p.l ? verseObj(p.l) : null;
        if (lv && !p.dn) { t += " The last time the Bible mentions " + pr(p, "obj") + " is " + niceRef(lv.ref) + ": " + quoteShort(lv, 200); refs.push(lv); }
        else if (p.dn) { var m3 = /\(([1-3]?\s?[A-Z][a-z]+ \d+:\d+)/.exec(p.dn), v3 = m3 ? verseObj(m3[1]) : null; if (v3) refs.push(v3); }
      }
      focus.cites = refs.map(function (v) { return v.ref; });
      return { text: t + alsoNote, refs: refs.slice(0, 2), focus: focus, suggest: ["Who was " + pr(p, "sub") + "?", "Where is " + pr(p, "pos") + " story?"] };
    }
    if (mode === "rel") {
      var items = relItems(p, r.rel);
      if (!items.length) {
        var relWord = { spouse: "husband or wife", parents: "parents", children: "children", siblings: "brothers or sisters", family: "family" }[r.rel] || r.rel;
        t = "I don't have " + poss(N) + " " + relWord + " in my notes, and I'd rather not guess.";
        await L().ensureKJV(); var hit = L().searchKJV(N + " " + relWord, { k: 8 }).filter(function (v) { return new RegExp("\\b" + N.split(" ")[0] + "\\b").test(v.text); })[0];
        if (hit) { var hv = verseObj(hit.ref); t += " The closest verse I found is " + niceRef(hv.ref) + ": " + quoteShort(hv) + ""; refs.push(hv); }
        return { text: t, refs: refs, focus: focus, suggest: ["Who was " + pr(p, "sub") + "?"] };
      }
      var byKind = {}; items.forEach(function (x) { (byKind[x.kind] = byKind[x.kind] || []).push(x); });
      var parts = [];
      Object.keys(byKind).forEach(function (k, ki) {
        var xs = byKind[k], label = k.replace("earthly father", "earthly father");
        var inlaw = /-in-law$/.test(k);
        if (xs.length === 1 || ((k === "husband" || k === "wife") && !r.count) || inlaw) {
          var main = xs[0], mv = verseObj(main.ref), via = main.via ? " (through " + main.via + ")" : "";
          if (ki === 0) { parts.push(poss(N) + " " + label + " was " + main.name + via + (mv ? ". " + niceRef(mv.ref) + " says, " + quoteShort(mv, 180) : " (" + niceRef(main.ref) + ").")); if (mv) refs.push(mv); }
          else parts.push(cap(pr(p, "pos")) + " " + label + " was " + main.name + via + " (" + niceRef(main.ref) + ").");
          if (xs.length > 1) parts.push(inlaw ? joinAnd(xs.slice(1).map(function (x) { return x.name + " (" + niceRef(x.ref) + ")"; })) + (xs.length > 2 ? " were also " : " was also ") + pr(p, "pos") + " " + label + (xs.length > 2 ? "s" : "") + ", through another marriage."
            : cap(pr(p, "sub")) + " was also married to " + joinAnd(xs.slice(1).map(function (x) { return x.name + " (" + niceRef(x.ref) + ")"; })) + ".");
        } else {
          var rs = xs.map(function (x) { return x.ref; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
          var vias = xs.filter(function (x) { return x.via; }).map(function (x) { return x.via; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
          parts.push((ki === 0 ? N : cap(pr(p, "sub"))) + " had " + numWord(xs.length) + " " + (xs.length === 1 ? label : label === "wife" ? "wives" : /-in-law$/.test(label) ? label.replace(/^(\w+)/, "$1s") : label + "s") + (r.count ? ": " : " named in my notes: ") + joinAnd(xs.map(function (x) { return x.name; })) + (vias.length ? " (through " + joinAnd(vias) + ")" : "") + " (" + rs.slice(0, 4).map(niceRef).join("; ") + (rs.length > 4 ? " \u2026" : "") + ").");
          if (ki === 0) { var fv = verseObj(rs[0]); if (fv) refs.push(fv); }
        }
      });
      if (r.rel === "parents") {
        if (!byKind.mother) parts.push("The Bible doesn't name " + pr(p, "pos") + " mother.");
        if (!byKind.father && !byKind["earthly father"]) parts.push("The Bible doesn't name " + pr(p, "pos") + " father.");
      }
      if (/\b(die|died|dead|happened|death)\b/i.test(r.q || "")) {
        var gone2 = items.filter(function (x) { var o = x.id && P.byId[x.id]; return o && o.d; }).map(function (x) { return x.name + " died (" + niceRef(P.byId[x.id].d) + ")"; });
        var alive = items.filter(function (x) { var o = x.id && P.byId[x.id]; return o && !o.d; }).map(function (x) { return x.name; });
        if (gone2.length) parts.push("What happened to them: " + joinAnd(gone2) + "." + (alive.length ? " The Bible doesn't record the death of " + joinAnd(alive) + "." : ""));
      }
      t = parts.join(" ");
      var other = items[0] && P.names[items[0].name.toLowerCase()];
      if (other && other.length === 1 && P.byId[other[0]]) { focus.person = p.id; focus.person2 = other[0]; var o2 = P.byId[other[0]]; sug.push("Who was " + shortName(o2) + "?"); offer = { q: "who was " + shortName(o2), text: "Want to know more about " + shortName(o2) + "?" }; }
      focus.rel = r.rel; focus.cites = refs.map(function (v) { return v.ref; });
      sug.push("Where is that in the Bible?");
      return { text: t, refs: refs, focus: focus, offer: offer, suggest: sug };
    }
    if (mode === "where") {
      var bi = BOOKNAMES ? BOOKNAMES.indexOf(p.book) : -1; if (bi < 0) { bookName(0); bi = BOOKNAMES.indexOf(p.book); }
      var cc = bi >= 0 ? chapCount(bi) : 0;
      t = poss(N) + " story is in the book of " + p.book + (cc ? ", which has " + cc + " chapter" + (cc === 1 ? "" : "s") : "") + ". Good places to start: " + joinAnd(p.refs.slice(0, 3).map(niceRef)) + ".";
      p.refs.slice(0, 2).forEach(function (x) { var v = verseObj(x); if (v) refs.push(v); });
      offer = { q: p.book + " " + (verseParts(p.refs[0]) && bookName(verseParts(p.refs[0]).b) === p.book ? verseParts(p.refs[0]).c : 1), text: "Want me to read it with you?" };
      t += " " + offer.text;
      return { text: t, refs: refs, focus: focus, offer: offer, suggest: ["Read " + niceRef(p.refs[0]), "Tell me more"] };
    }
    if (mode === "more") {
      var rk = Object.keys(p.rel || {}), bits = rk.slice(0, 4).map(function (k) { return k + " " + joinAnd(p.rel[k].slice(0, 4).map(function (x) { return x[0]; })); });
      t = "Here's a bit more about " + N + ". " + (bits.length ? cap(pr(p, "pos")) + " family in my notes: " + bits.join("; ") + ". " : "");
      var more = p.refs.slice(1, 3).map(function (x) { return verseObj(x); }).filter(Boolean);
      if (more.length) { t += "Two verses worth reading:\n\n" + more.map(function (v) { return niceRef(v.ref) + ": " + quoteShort(v, 200); }).join("\n\n"); refs = more; }
      return { text: t, refs: refs, focus: focus, suggest: ["Where is " + pr(p, "pos") + " story?"] };
    }
    // who
    var kv = verseObj(p.refs[0]);
    t = N + " was " + describe(p) + "." + (p.book ? " " + cap(pr(p, "pos")) + ((p.vc || 9) < 5 ? " name appears in the book of " : " story is told in the book of ") + p.book + "." : "");
    if (p.e && p.who) t += " Easton's Bible Dictionary (1897) says: " + q(p.e);
    if (p.d && (p.vc || 0) >= 5) { var dl = verseObj(p.d); if (dl && dl.ref !== (kv && kv.ref)) t += " The Bible records " + pr(p, "pos") + " death in " + niceRef(dl.ref) + "."; }
    t += alsoNote;
    if (kv) { t += "\n\nA verse to know: " + niceRef(kv.ref) + ", " + quoteShort(kv, 240); refs.push(kv); }
    var firstRel = ["husband", "wife", "father", "mother", "son"].filter(function (k) { return p.rel && p.rel[k]; })[0];
    if (firstRel) { var rq = "who was " + poss(N) + " " + firstRel; offer = { q: rq, text: { husband: "Want to hear who " + pr(p, "sub") + " married?", wife: "Want to know who " + pr(p, "sub") + " married?", father: "Want to know who " + pr(p, "pos") + " father was?", mother: "Want to know who " + pr(p, "pos") + " mother was?", son: "Want to know about " + pr(p, "pos") + " children?" }[firstRel] }; sug.push("Who was " + pr(p, "pos") + " " + firstRel + "?"); }
    sug.push("Where is " + pr(p, "pos") + " story?"); sug.push("Tell me more");
    focus.cites = kv ? [kv.ref] : [];
    return { text: t + (offer && (st.turns || 0) % 4 < 2 ? "\n\n" + offer.text : ""), refs: refs, focus: focus, offer: offer, suggest: sug.slice(0, 3) };
  }
  // fact guard: a sentence that names two or more people from my notes together with a family word ("husband", "father of",
  // "mother-in-law" ...) is kept only if my notes support that relation for at least one pair of them; otherwise it is dropped.
  var RINV = { husband: ["wife"], wife: ["husband"], father: ["son", "daughter"], mother: ["son", "daughter"], son: ["father", "mother"], daughter: ["father", "mother"], brother: ["brother", "sister"], sister: ["brother", "sister"], "mother-in-law": ["daughter-in-law", "son-in-law"], "daughter-in-law": ["mother-in-law", "father-in-law"], "father-in-law": ["son-in-law", "daughter-in-law"], "son-in-law": ["father-in-law", "mother-in-law"], "brother-in-law": ["brother-in-law", "sister-in-law"], "sister-in-law": ["sister-in-law", "brother-in-law"], grandmother: ["grandson", "granddaughter"], grandfather: ["grandson", "granddaughter"], grandson: ["grandmother", "grandfather"], granddaughter: ["grandmother", "grandfather"], "great-grandmother": ["great-grandson", "great-granddaughter"], "great-grandfather": ["great-grandson", "great-granddaughter"], "great-grandson": ["great-grandmother", "great-grandfather"], "great-granddaughter": ["great-grandmother", "great-grandfather"], cousin: ["cousin"] };
  var EDGES = null;
  function edges(P) {   // "a|rel|b" = a is b's rel (first names, lower case), with grandparents worked out from the ids
    if (EDGES) return EDGES; var E = new Set(), inv = new Set(), nm = {}, kinds = {};
    var first = function (x) { return String(x || "").toLowerCase().split(" ")[0]; };
    var put = function (o, k, sj) { E.add(o + "|" + k + "|" + sj); inv.add(o); inv.add(sj); kinds[k] = 1; };
    P.list.forEach(function (p) { var subj = [p.n].concat(p.aka, p.kjv).map(first); subj.forEach(function (x) { nm[x] = 1; });
      Object.keys(p.rel || {}).forEach(function (k) { var kk = k.replace(/^earthly /, ""); p.rel[k].forEach(function (x) { var o = first(x[0]); nm[o] = 1; subj.forEach(function (sj) { put(o, kk, sj); });
        if (x[2] && (kk === "father" || kk === "mother")) { var par = P.byId[x[2]]; if (par) ["father", "mother"].forEach(function (k2) { (par.rel[k2] || []).forEach(function (y) { subj.forEach(function (sj) { put(first(y[0]), k2 === "father" ? "grandfather" : "grandmother", sj); });
          var gp = y[2] && P.byId[y[2]]; if (gp) ["father", "mother"].forEach(function (k3) { (gp.rel[k3] || []).forEach(function (z) { subj.forEach(function (sj) { put(first(z[0]), k3 === "father" ? "great-grandfather" : "great-grandmother", sj); }); }); }); }); }); }
      }); }); });
    EDGES = { E: E, inv: inv, names: nm, kinds: kinds }; return EDGES;
  }
  function supported(P, a, r, b) { var X = edges(P), E = X.E; if (E.has(a + "|" + r + "|" + b)) return true; if ((RINV[r] || []).some(function (k) { return E.has(b + "|" + k + "|" + a); })) return true; return r === "spouse" && (E.has(a + "|husband|" + b) || E.has(a + "|wife|" + b) || E.has(b + "|husband|" + a) || E.has(b + "|wife|" + a)); }
  function genderOk(P, a, r) { var ids = P.names[a] || []; if (ids.length !== 1) return true; var g = P.byId[ids[0]].g; return !(g === "f" && /^(father|husband|son|brother|grandfather|grandson)$/.test(r)) && !(g === "m" && /^(mother|wife|daughter|sister|grandmother|mother-in-law|daughter-in-law)$/.test(r)); }
  function involved(P, a) { return edges(P).inv.has(a); }
  function factGuard(text, P) {
    if (!P) return { text: text, dropped: 0 };
    var EN = edges(P).names, dropped = 0, RW = /\b(great-grandmother|great-grandfather|great-grandson|great-granddaughter|mother-in-law|daughter-in-law|son-in-law|father-in-law|sister-in-law|brother-in-law|husband|wife|father|mother|son|daughter|brother|sister|grandmother|grandfather|grandson|cousin|married|marry|marries)\b/gi;
    var sents = String(text).match(/[^.!?\n]+(?:[.!?]+["\u201d\u2019)]*|$)\s*|\n+/g) || [String(text)];
    var keep = sents.filter(function (sn) {
      var low = sn.replace(/\b(mother|daughter|father|son|sister|brother) in law\b/gi, "$1-in-law").replace(/\bgreat[ -]grand/gi, "great-grand"), rels = [], m; RW.lastIndex = 0;
      while ((m = RW.exec(low))) { var w = m[1].toLowerCase(); rels.push(/^marr/.test(w) ? "spouse" : w); }
      if (!rels.length) return true;
      var names = (low.match(/\b[A-Z][a-z]+\b/g) || []).map(function (x) { return x.toLowerCase(); }).filter(function (x, i, a) { return EN[x] && a.indexOf(x) === i; });
      if (names.length < 2) return true;
      var bad = rels.filter(function (r) { return r !== "spouse" || true; }).some(function (r) {
        var anyKnown = false, ok = false; if (r !== "spouse" && !edges(P).kinds[r] && !(RINV[r] || []).some(function (k) { return edges(P).kinds[k]; })) return false;
        names.forEach(function (a) { names.forEach(function (b) { if (a === b) return; if (involved(P, a) && involved(P, b)) anyKnown = true; if (supported(P, a, r, b) && genderOk(P, a, r)) ok = true; }); });
        return anyKnown && !ok;
      });
      if (bad) dropped++; return !bad;
    });
    return { text: keep.join("").replace(/[ \t]+\n/g, "\n").trim(), dropped: dropped };
  }

  // ---- facts, lists, counts, comparisons ----
  var FACTS = [
    [/how many books (?:are )?(?:there )?in the old testament|how many old testament books/, "The Old Testament has 39 books, from Genesis to Malachi.", []],
    [/how many books (?:are )?(?:there )?in the new testament|how many new testament books/, "The New Testament has 27 books, from Matthew to Revelation.", []],
    [/how many books (?:are )?(?:there )?in the (?:whole |entire )?bible|how many books (?:does|do) the bible have|how many books are there\b/, "The Bible has 66 books: 39 in the Old Testament and 27 in the New Testament.", []],
    [/how many (?:disciples|apostles)/, "Jesus chose twelve apostles. Matthew 10:2\u20134 names them: Simon Peter, Andrew, James and John (the sons of Zebedee), Philip, Bartholomew, Thomas, Matthew, James the son of Alphaeus, Lebbaeus Thaddaeus, Simon the Canaanite and Judas Iscariot.", ["Matthew 10:2"]],
    [/how many commandments/, "There are ten. Exodus 34:28 calls them \u201cthe ten commandments,\u201d and you can read them all in Exodus 20:3\u201317.", ["Exodus 34:28"]],
    [/how many tribes/, "Israel had twelve tribes, named after the sons of Jacob (Genesis 49:28).", ["Genesis 49:28"]],
    [/how many fruits? of the spirit|how many (?:are there in the )?fruit of the spirit/, "Galatians 5:22\u201323 names nine: love, joy, peace, longsuffering, gentleness, goodness, faith, meekness and temperance.", ["Galatians 5:22"]],
    [/how many days (?:did it take|of creation|did god (?:take to )?create|to create)/, "Genesis 1 describes six days of creation, and on the seventh day God rested (Genesis 2:2).", ["Genesis 2:2"]],
    [/how many verses (?:are )?(?:there )?in the (?:whole |entire )?bible/, "The King James Bible has 31,102 verses.", []],
    [/how many chapters (?:are )?(?:there )?in the (?:whole |entire )?bible/, "The King James Bible has 1,189 chapters.", []],
    [/how (?:old|long) did methuselah live|how old was methuselah/, "Methuselah lived 969 years, the longest life in the Bible (Genesis 5:27).", ["Genesis 5:27"]],
    [/how (?:old|long) did adam live|how old was adam/, "Adam lived 930 years (Genesis 5:5).", ["Genesis 5:5"]]
  ];
  var LISTS = [
    [/\b(?:list|name|what are|who (?:are|were))\b.*\b(?:12 |twelve )?(?:disciples|apostles)\b/, "Matthew 10:2-4", "Here are the twelve apostles, as Matthew 10:2\u20134 lists them:"],
    [/\b(?:list|name|what are|tell me)\b.*\b(?:10 |ten )?commandments\b/, "Exodus 20:3-17", "Here are the Ten Commandments, from Exodus 20:3\u201317:"],
    [/\b(?:list|name|what are|tell me)\b.*\bfruits? of the spirit\b/, "Galatians 5:22-23", "Here's the fruit of the Spirit, from Galatians 5:22\u201323:"],
    [/\b(?:list|name|what are|tell me)\b.*\bbeatitudes\b/, "Matthew 5:3-12", "Here are the Beatitudes, from Matthew 5:3\u201312:"],
    [/\b(?:what is|say|tell me|teach me)\b.*\b(?:the )?lord'?s prayer\b|\bour father prayer\b/, "Matthew 6:9-13", "Here's the Lord's Prayer, from Matthew 6:9\u201313:"],
    [/\b(?:list|name|what are)\b.*\bbooks (?:of|in) the (?:bible|old testament|new testament)\b/, "", ""]
  ];
  // Verses that answer common "how do I ..." questions; they lead the verses the model (or Lite mode) is given
  var ADVICE = [
    [/\bpray|prayer\b/, ["Matthew 6:6", "Matthew 6:9", "Philippians 4:6", "1 Thessalonians 5:17"]],
    [/\bforgiv/, ["Ephesians 4:32", "Matthew 6:14", "Colossians 3:13"]],
    [/\b(?:worr|anxi|stress)/, ["Philippians 4:6", "1 Peter 5:7", "Matthew 6:34"]],
    [/\b(?:afraid|fear|scared)/, ["Isaiah 41:10", "Joshua 1:9", "2 Timothy 1:7"]],
    [/\b(?:saved|salvation|go to heaven|become a christian|be a christian|eternal life)\b/, ["Romans 10:9", "Ephesians 2:8", "John 3:16"]],
    [/\b(?:read the bible|study the bible|bible study)\b/, ["Psalms 119:105", "Joshua 1:8", "2 Timothy 3:16"]],
    [/\btempt/, ["1 Corinthians 10:13", "James 4:7"]],
    [/\b(?:love (?:others|my|people|enemies)|be kind|kindness)\b/, ["John 13:34", "1 Corinthians 13:4", "Matthew 5:44"]],
    [/\b(?:grie|died|death|loss|lost someone)/, ["Matthew 5:4", "Revelation 21:4", "Psalms 34:18"]],
    [/\b(?:faith|trust god|believe)\b/, ["Hebrews 11:1", "Proverbs 3:5", "Hebrews 11:6"]],
    [/\b(?:lonely|alone)\b/, ["Deuteronomy 31:6", "Psalms 34:18", "Matthew 28:20"]]
  ];
  function adviceVerses(q) { var s = String(q || "").toLowerCase(), out = []; ADVICE.forEach(function (a) { if (a[0].test(s)) a[1].forEach(function (r) { var v = verseObj(r); if (v && !out.some(function (x) { return x.ref === v.ref; })) out.push(v); }); }); return out.slice(0, 4); }
  async function scanWord(word, max) {   // occurrences of a whole word in the KJV, in slices so the page never stalls
    var all = L().allVerses ? L().allVerses() : [], re = new RegExp("\\b" + String(word).replace(/[^a-z' -]/gi, "") + "\\b", "gi"), n = 0, verses = [];
    for (var i = 0; i < all.length; i += 6000) {
      for (var j = i; j < Math.min(all.length, i + 6000); j++) { var mm = all[j].text.match(re); if (mm) { n += mm.length; if (verses.length < (max || 400)) verses.push(all[j]); } }
      if (i + 6000 < all.length) await new Promise(function (r) { setTimeout(r, 0); });
    }
    return { count: n, verses: verses };
  }
  function bookIndexOf(name) { bookName(0); var s = String(name || "").toLowerCase().replace(/^the (?:book of |gospel of )?/, "").replace(/^psalm$/, "psalms").trim(); for (var i = 0; i < BOOKNAMES.length; i++) if (BOOKNAMES[i].toLowerCase() === s) return i; var v = L().findByReference(name + " 1:1")[0]; return v ? v.b : -1; }
  async function factAnswer(qs, r) {
    var s = String(qs || "").toLowerCase().replace(/[?!.]+$/, ""), m, word;
    if (r && r.fact === "count") word = r.word;
    else if ((m = /how (?:many times|often) (?:is|does|do|was) (?:the word |the name )?["'\u201c]?([a-z]+(?: [a-z]+)?)["'\u201d]? (?:in|appear|mentioned|used|show up|said|found|written)/.exec(s))) word = m[1];
    if (word) {
      await L().ensureKJV(); var sc = await scanWord(word, 400);
      if (!sc.count) return { text: "I couldn't find the word " + q(word) + " anywhere in the King James Bible.", refs: [], focus: { kind: "word", word: word } };
      var first = sc.verses[0], fv = verseObj(first.ref);
      return { text: q(cap(word)) + " appears " + sc.count.toLocaleString("en-US") + " time" + (sc.count === 1 ? "" : "s") + " in the King James Bible, in " + (sc.verses.length >= 400 ? "more than 400" : sc.verses.length) + " verse" + (sc.verses.length === 1 ? "" : "s") + ". The first is " + niceRef(first.ref) + ": " + quoteShort(fv, 200), refs: [fv], focus: { kind: "word", word: word }, suggest: ["Example verse", "What does it mean?"] };
    }
    if ((m = /how many chapters (?:are )?(?:there )?in (?:the )?(?:book of |gospel of )?([1-3]?\s?[a-z]+(?: of [a-z]+)?)/.exec(s))) { var b = bookIndexOf(m[1]); if (b >= 0) { var n = chapCount(b); return { text: bookName(b).replace(/^Psalms$/, "The book of Psalms") + " has " + n + " chapter" + (n === 1 ? "" : "s") + ".", refs: [], focus: { kind: "chapter", chap: bookName(b) + " 1", ref: bookName(b) + " 1:1" }, suggest: ["Read chapter 1"] }; } }
    if ((m = /how many verses (?:are )?(?:there )?in (?:the )?([1-3]?\s?[a-z]+(?: of [a-z]+)?) (\d{1,3})\b/.exec(s))) { var b2 = bookIndexOf(m[1]); if (b2 >= 0) { var n2 = chapLen(b2, +m[2]); if (n2) return { text: bookName(b2).replace(/^Psalms$/, "Psalm") + " " + m[2] + " has " + n2 + " verses.", refs: [], focus: { kind: "chapter", chap: bookName(b2) + " " + m[2], ref: bookName(b2) + " " + m[2] + ":1" } }; } }
    for (var i = 0; i < FACTS.length; i++) if (FACTS[i][0].test(s)) { var rf = FACTS[i][2].map(function (x) { return verseObj(x); }).filter(Boolean); return { text: FACTS[i][1], refs: rf, focus: rf[0] ? { kind: "verse", ref: rf[0].ref } : {} }; }
    for (var j = 0; j < LISTS.length; j++) if (LISTS[j][0].test(s)) {
      if (!LISTS[j][1]) { bookName(0); return { text: "The Bible's 66 books:\n\nOld Testament (39): " + BOOKNAMES.slice(0, 39).join(", ") + ".\n\nNew Testament (27): " + BOOKNAMES.slice(39).join(", ") + ".", refs: [], focus: {} }; }
      var vs = L().findByReference(LISTS[j][1]).map(function (v) { return { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v }; });
      if (vs.length) return { text: LISTS[j][2] + "\n\n" + vs.map(function (v) { return v.v + " " + v.text; }).join("\n"), refs: vs.slice(0, 1), focus: { kind: "verse", ref: vs[0].ref, refStart: vs[0].ref, refEnd: vs[vs.length - 1].ref }, suggest: ["Explain it", "Keep reading"] };
    }
    return null;
  }
  function compareTerms(qs) {
    var s = String(qs || "").toLowerCase().replace(/[?!.]+$/, "").trim(), m;
    m = /difference between (?:the |a |an )?(?:word |words )?(.+?) and (?:the |a |an )?(.+)$/.exec(s) || /^(?:what(?:'s| is) )?(.+?) (?:vs\.?|versus) (.+)$/.exec(s) || /compare (?:the |a )?(.+?) (?:and|with|to) (?:the |a )?(.+)$/.exec(s) || /^is (.+?) the same (?:thing )?as (.+)$/.exec(s) || /how (?:is|are|does|do) (.+?) differ(?:ent)? from (.+)$/.exec(s) || /^(?:what(?:'s| is) the difference,? )?(.+?) or (.+?)\b.*\bdifference\b/.exec(s);
    if (!m) return null; var a = m[1].replace(/^(the|a|an) /, "").trim(), b = m[2].replace(/^(the|a|an) /, "").replace(/ in the bible$/, "").trim();
    return a && b && a.split(" ").length <= 3 && b.split(" ").length <= 3 ? [a, b] : null;
  }
  async function compareFacts(a, b) {
    var out = { defs: [], verse: null };
    for (var i = 0; i < 2; i++) { var w = [a, b][i], d = null, lem = lemmas(w), k = w; for (var j = 0; j < lem.length && !d; j++) { d = await webster(lem[j]).catch(function () { return null; }); if (d) k = lem[j]; } out.defs.push({ w: w, def: d ? firstSense(d).split(/(?=\b\d{1,2}\. )/)[0].replace(/^\d+\.\s*/, "").replace(/\s+/g, " ").split(/[;:]|\.\s/)[0].slice(0, 160).replace(/[.;,]+$/, "").trim() : "" }); }
    await L().ensureKJV(); var all = L().allVerses ? L().allVerses() : [], ra = new RegExp("\\b" + a + "\\b", "i"), rb = new RegExp("\\b" + b + "\\b", "i"), best = null;
    for (var x = 0; x < all.length; x++) { if (x && x % 6000 === 0) await new Promise(function (r) { setTimeout(r, 0); }); var t = all[x].text; if (ra.test(t) && rb.test(t)) { var fam = FAMOUS.indexOf(all[x].ref) >= 0; if (!best || fam || t.length < best.text.length) best = all[x]; if (fam) break; } }
    out.verse = best ? verseObj(best.ref) : null;
    return out;
  }
  function compareTemplate(a, b, cf) {
    var t = "Good question. Here's how they differ";
    var has = cf.defs.filter(function (d) { return d.def; });
    if (has.length) t += ", going by Webster's 1913 dictionary:\n\n" + cf.defs.map(function (d) { return "- **" + cap(d.w) + "**: " + (d.def ? d.def + "." : "not in my dictionary."); }).join("\n");
    else t = "I don't have dictionary entries for " + q(a) + " and " + q(b) + ", so I can't compare them well.";
    if (cf.verse) t += "\n\nThey appear together in " + niceRef(cf.verse.ref) + ": " + quoteShort(cf.verse, 220);
    return t;
  }

  // ---- ambiguity: ask before guessing ----
  async function ambiguity(qs, st, P) {
    P = P || PEO; if (!P) return null;
    var s = String(qs || "").toLowerCase().replace(/[?!.]+$/, "").trim(), m = /^(?:who (?:was|is)|tell me about|what about|about)?\s*([a-z]+)$/.exec(s);
    if (!m) return null; var name = m[1], who = /^(who|tell me about)/.test(s);
    if (P.names[name] && P.names[name].length > 1 && st && (st.person || st.person2)) { var ctxp = pickPerson(P, P.names[name], null, "", st, ""); if (ctxp && (ctxp.id === st.person || ctxp.id === st.person2 || !PICKED_OTHERS)) return null; }
    if (P.amb[name]) { var am = P.amb[name], opts = who ? am.opts.filter(function (o) { return /^person:/.test(o[1]); }) : am.opts;
      var qq = who && opts.length !== am.opts.length ? "Which " + cap(name) + " do you mean: " + joinOr(opts.map(function (o) { return o[0]; })) + "?" : am.q;
      return { intent: "clarify", text: qq, pending: { opts: opts }, suggest: opts.map(function (o) { return cap(o[0]); }), why: "ambiguous-name" }; }
    if (P.bp[name] && !who && s === name) { var bp = P.bp[name], p = P.byId[bp[1]];
      if (p) { var o2 = [["the book of " + bookName(bp[0]), "book:" + bp[0], ["book", "read", "chapter"]], [shortName(p) + " the person", "person:" + p.id, ["person", "who", "her", "him", "woman", "man", "story", "she", "he", "people"]]];
        return { intent: "clarify", text: "Do you mean the book of " + bookName(bp[0]) + ", or " + shortName(p) + " the person?", pending: { opts: o2 }, suggest: ["The book", "The person"], why: "book-or-person" }; } }
    return null;
  }
  function joinOr(a) { return a.length <= 1 ? (a[0] || "") : a.slice(0, -1).join(", ") + " or " + a[a.length - 1]; }
  function numWord(n) { return ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"][n] || String(n); }
  async function answerBook(b) {
    var n = chapCount(b), f = vAt(b, 1, 1), nm = bookName(b).replace(/^Psalms$/, "Psalms");
    return { text: "The book of " + nm + " has " + n + " chapter" + (n === 1 ? "" : "s") + ". It begins: " + (f ? q(f.text) : "") + "\n\nWant me to read chapter 1 with you?", refs: f ? [f] : [], focus: { kind: "chapter", chap: bookName(b) + " 1", ref: f ? f.ref : "" , last: 1 }, offer: { q: bookName(b) + " 1" }, suggest: ["Read chapter 1", "What is it about?"] };
  }

  // ---- plain-words paraphrase (Lite mode "explain it simpler"): KJV words in today's English. Not a translation. ----
  var MODERN = { thee: "you", thou: "you", thy: "your", thine: "your", ye: "you", unto: "to", hath: "has", hast: "have", doth: "does", dost: "do", saith: "says", shalt: "will", shall: "will", wilt: "will", art: "are", wast: "were", spake: "spoke", shew: "show", shewed: "showed", whosoever: "whoever", whatsoever: "whatever", wherefore: "so", verily: "truly", behold: "look", lo: "look", ere: "before", nigh: "near", yea: "yes", nay: "no", begat: "was the father of", brethren: "brothers and sisters", hither: "here", thither: "there", whither: "where", hence: "from here", wherein: "in which", thereof: "of it", howbeit: "but", peradventure: "perhaps", twain: "two", raiment: "clothes", kine: "cows", sore: "very", quickened: "made alive", quicken: "give life to", meat: "food", charity: "love", conversation: "way of life", prevent: "go before", let: "hinder", suffer: "allow", wist: "knew", trow: "think", holpen: "helped", an: "a" };
  function modernize(t) {
    var s = String(t || "").replace(/\b(thou|ye)\s+(\w+?)(est|st)\b/gi, function (m, a, v) { return "you " + v; });
    s = s.replace(/\b([A-Za-z]+?)eth\b/g, function (m, st0) {
      var low = m.toLowerCase(); if (/^(beth|seth|teeth|death|breath|heth|japheth|elisabeth|nazareth|lameth|teth|meth|keth|reth|seeth)$/.test(low) && low !== "seeth") return m;
      var b = st0;
      if (/([b-df-hj-np-tv-z])\1$/.test(b) && !/(ss|ll)$/.test(b)) b = b.slice(0, -1);
      if (/(v|c|z|g|i|o|x|sh|ch|ss|[aeiou]s|ur|[^aeiou][aeiou][kmntdpb])$/i.test(b) && !/(ll|ow|ew)$/i.test(b)) return b + "es";
      return b + "s";
    });
    s = s.replace(/\b[A-Za-z]+\b/g, function (w) { var r = MODERN[w.toLowerCase()]; if (!r) return w; return w[0] === w[0].toUpperCase() ? cap(r) : r; });
    return s.replace(/\bLORD\b/g, "the LORD").replace(/\bthe the LORD\b/gi, "the LORD").replace(/\ba ([aeiou])/gi, "an $1");
  }

  // ---- natural framing for look-ups ----
  function pick(list, k) { return list[Math.abs(k | 0) % list.length]; }
  function langLabel(b) { return b < 39 ? "Hebrew" : "Greek"; }

  // 10.8: "explain / what does .. mean / tell me about / break down / summarize / the context of <reference>" = explain that passage
  // (before, "tell me about John 3:16", "can you explain John 3:16 to me", "break down John 3:16", "summarize Romans 8" only showed the
  // verse, "what is the context of John 3:16" went to the Greek, and "what does John 3:16 mean in simple words" only showed the verse)
  var EXPLAIN_REF_RE = /^(?:(?:yes|yeah|sure|ok|okay|so|and|please|hey|hi)[,\s]+)?(?:(?:can|could|would|will) you (?:please )?|please |i (?:want|would like|'d like) (?:you )?to |help me )?(?:explain|what does .{0,40}\bmean|what is the meaning of|what's the meaning of|whats the meaning of|meaning of|help me understand|understand|what is .{0,30} about|what's .{0,30} about|interpret|tell me about|talk (?:to me )?about|break down|summari[sz]e|unpack|walk me through|(?:what is|what's|whats|give me|tell me) the (?:context|background|meaning) (?:of|for|behind)|context of)\b/i;
  // understand(q, ctx) -> { r: route, st: state before this message, qtype, resolved }: follow-ups, pronouns, ambiguity,
  // people, comparisons and facts first, then the router (rules + classifier) on the resolved question.
  async function understand(question, ctx) {
    var qs = String(question || "").trim(), st = convState(ctx), r = null, why = [];
    var P = peopleHint(qs, st) ? await people().catch(function () { return null; }) : PEO;   // the people file loads on the first question about a person
    await router();
    var hard = /\b[HhGg]\s?\d{1,4}\b|[\u0590-\u05ff\u0370-\u03ff\u1f00-\u1fff]/.test(qs) || (L().findByReference(qs).length > 0 && !/^(?:and |what about |how about )?(?:verse|vs\.?|v\.?)\s*\d/i.test(qs));
    var fu = hard ? null : await followUp(qs, st, ctx), res = qs;
    if (fu && fu.rewrite) { res = fu.rewrite; why.push(fu.why); fu = null; }
    if (fu) { r = fu; }
    if (!r) {
      var rp = resolvePronouns(res, st, P); if (rp !== res) { why.push("pronoun"); res = rp; }
      if (!P && res !== qs && peopleHint(res, st)) P = await people().catch(function () { return null; });
      var amb = await ambiguity(res, st, P); if (amb) r = amb;
    }
    if (!r && !hard) {
      var resA = res.replace(/[\u2018\u2019]/g, "'"), rq = relQuestion(res), wm = WHO_RE.exec(res), dq = DEATH_Q.exec(resA), cq = COUNT_Q.exec(resA), nm;
      if (dq && P && (nm = namesIn(dq[1] || dq[2] || dq[3], P, true)).length) { var drq = relQuestion(dq[1] || dq[2] || dq[3]); r = { intent: "person", key: nm[0].key, ids: nm[0].ids, mode: "death", relOf: drq ? drq.rel : "", rel: drq ? drq.rel : "", why: "death" }; }
      else if (cq && P && (nm = namesIn(cq[2], P, true)).length) r = { intent: "person", key: nm[0].key, ids: nm[0].ids, mode: "rel", rel: RELW[cq[1].toLowerCase()] || "children", count: true, why: "count-relation" };
      else if (rq && P && (nm = namesIn(rq.name, P, true)).length) r = { intent: "person", key: nm[0].key, ids: nm[0].ids, mode: "rel", rel: rq.rel, why: "relation" };
      else if (wm && P && (nm = namesIn(wm[1], P, true)).length && nm[0].key.length >= wm[1].replace(/'s$/, "").trim().length - 2) r = { intent: "person", key: nm[0].key, ids: nm[0].ids, mode: "who", why: "who" };
    }
    if (!r) { var xr = L().findByReference(res); if (xr.length && !LANG_RE.test(res) && EXPLAIN_REF_RE.test(res) && !targetWord(res) && !/\bmean\s+in\s+(?:the\s+)?(?:greek|hebrew|aramaic|original)\b/i.test(res)) r = { intent: "explain", ref: xr[0], end: xr[xr.length - 1].c === xr[0].c ? xr[xr.length - 1].v : xr[0].v, why: "explain-ref" }; }
    if (!r && !hard) { var ct = compareTerms(res); if (ct) r = { intent: "compare", terms: ct, why: "compare" }; }
    if (!r && !hard && /^(?:how (?:many|old|long|often)|list|name|what are|who (?:are|were) the|what is the lord'?s prayer|say the lord'?s prayer|tell me the)\b/i.test(res)) { var fa = await factAnswer(res, null); if (fa) r = { intent: "fact", pre: fa, why: "fact" }; }
    if (!r) {
      var ctx2 = Object.assign({}, ctx || {}); if (st.kind === "verse" && st.ref && !ctx2.ref) ctx2.ref = st.ref;
      r = await route(res, ctx2);
      if (r.intent === "follow" && (res !== qs || res.split(/\s+/).length > 5 || (P && namesIn(res, P).length))) r.intent = "ask";
      if (r.intent === "follow") { var fk = st.kind || ""; r = fk === "verse" && st.ref ? { intent: "explain", ref: verseObj(st.ref), why: "classifier-follow" } : fk ? { intent: "more", kind: fk, why: "classifier-follow" } : { intent: "ask", why: "classifier-follow" }; }
      if (r.intent === "define" && /^(it|that|this|those|these|him|her|them)(?:\s+(?:verse|passage|part|one|chapter))?$/i.test(r.term || "")) r = st.kind === "word" && st.word ? { intent: "simple", why: "it-word" } : (st.ref || (ctx && ctx.ref)) ? { intent: "explain", ref: verseObj(st.ref || ctx.ref), why: "it-verse" } : { intent: "clarify", text: "What would you like me to explain? Tap a verse in the reader, or tell me the word or reference.", why: "it-unknown" };
    }
    if (P && !r.persons) { var pn = namesIn(res, P).map(function (x) { var pp = pickPerson(P, x.ids, null, res, st, x.key); return pp ? pp.id : null; }).filter(Boolean); if (pn.length) r.persons = pn.slice(0, 2); else if (st.person && r.intent === "ask" && (r.fu || why.indexOf("pronoun") >= 0)) r.persons = [st.person]; }
    r.q = res; r.orig = qs; r.qtype = qType(res); r.resolvedBy = why.concat(r.why ? [r.why] : []);
    return { r: r, st: st, qtype: r.qtype, resolved: res };
  }

  /* ---------------- the language model (conversation and open questions) ----------------
     9.0: one prompt builder for everything the model says. No worked example (small models copied it). The system
     message says who Bibley is and how to shape this answer; then the recent conversation as real turns (oldest dropped
     first to fit n_ctx 2048 with room for the answer; the worker trims by real tokens too); then one user message with
     notes (people facts, dictionary entries), the KJV verses it may quote and the question (plus what a follow-up means). */
  var V3_SYS = "You are Bibley, a warm friend who knows the Bible well, chatting in a Bible app. Talk naturally and kindly in plain words, two to four sentences unless asked for more. Use the conversation to understand follow-ups (he, she, it, that verse, why?). Only state facts from the notes and verses given or that you are sure of; never invent a verse, quote, name or family relationship, and say so if you are unsure. Quote verses only word for word from those given, as: Book Chapter:Verse \"exact words\". Give the verse each point rests on, and never present your own explanation as a verse; if Christians read it differently, say whose reading it is (many Protestants, Catholic teaching, a church father) or \"one common reading\".";
  function histTurns(hist, room) {
    var out = [], used = 0, h = Array.isArray(hist) ? hist : [];
    for (var i = h.length - 1; i >= 0; i--) {
      var m = h[i]; if (!m) continue; var role = m.role === "assistant" || m.role === "ai" ? "assistant" : m.role === "user" ? "user" : null; if (!role) continue;
      var c = String(m.content != null ? m.content : m.text || "").replace(/\(Lite mode[^)]*\)/g, "").replace(/\s+/g, " ").trim(); if (!c) continue;
      c = c.length > (role === "user" ? 200 : 300) ? c.slice(0, role === "user" ? 200 : 300).replace(/\s+\S*$/, "") + "\u2026" : c;
      if (used + c.length + 12 > room) break; used += c.length + 12;
      if (out.length && out[0].role === role) out[0].content = c + "\n" + out[0].content; else out.unshift({ role: role, content: c });
    }
    while (out.length && out[0].role !== "user") out.shift();
    if (out.length && out[out.length - 1].role === "user") out.pop();
    return out;
  }
  function convMessages(kind, g, ctx, max) {
    // v9.0: the whole prompt is kept to about 1,900 characters (~600 tokens; ~1,300 for small talk): on a phone the prompt is read
    // at roughly 60 tokens a second, so every extra 100 tokens is ~1.7 s before the first word. n_ctx 2048 is never the limit.
    var room = kind === "chat" ? 1300 : 1900;
    var sys = (kind === "chat" ? "You are Bibley, a kind friend inside a Bible app. The person is chatting with you. Reply to exactly what they said in one to three short, warm sentences. If they share a feeling, acknowledge it gently and ask a caring question. No lists, no emoji." + (g.verse ? " If it fits, you may mention " + g.verse.ref + " (\"" + g.verse.text + "\")." : "") : V3_SYS + " " + (g.shape || SHAPE.other) + (g.simple ? " Use very simple words and short sentences, as if explaining to a twelve-year-old." : "")) + (g.offer ? " End with one short, natural follow-up question." : "");
    var u = "";
    if (kind !== "chat") {
      if (ctx && ctx.ref && ctx.text && g.useScreen) u += "On screen: " + ctx.ref + " \"" + clip(ctx.text, 300) + "\"\n";
      if (g.facts && g.facts.length) u += "Notes you can rely on:\n" + g.facts.map(function (f) { return "- " + f; }).join("\n") + "\n";
      if (g.verses && g.verses.length) u += (g.weak ? "King James verses that may relate (use one only if it really fits):\n" : "King James verses you may quote:\n") + g.verses.map(function (v) { return v.ref + ": " + v.text; }).join("\n") + "\n";
      u += "\n" + (g.orig && g.orig !== g.q ? "They said: " + g.orig + "\n(In this conversation that means: " + g.q + ")" : "Question: " + g.q);
    } else u = g.q;
    var msgs = [{ role: "system", content: sys }].concat(histTurns(ctx && ctx.history, Math.max(260, room - sys.length - u.length)), [{ role: "user", content: u }]);
    return msgs;
  }
  function clip(t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "\u2026" : t; }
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
  // inline quotes: "John 3:16 says, “For God so love the world …”" -> the exact KJV words (or no quote marks if they don't match)
  function repairInline(text) {
    var RX = /([1-3]?\s?[A-Z][a-z]+(?: of [A-Z][a-z]+)?\s\d{1,3}:\d{1,3})([^\u201c"\n]{0,24})[\u201c"]([^\u201d"\n]{12,400})[\u201d"]/g;
    return String(text).replace(RX, function (all, ref, mid, quote) {
      var v = L().findByReference(ref)[0]; if (!v) return all;
      var nq = quote.toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim(), nv = v.text.toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
      if (nv.indexOf(nq) >= 0) return all;
      var w1 = nq.split(" "), w2 = nv.split(" "), hit = w1.filter(function (w) { return w2.indexOf(w) >= 0; }).length / Math.max(1, w1.length);
      return hit >= 0.6 ? niceRef(v.ref) + mid + "\u201c" + v.text + "\u201d" : niceRef(v.ref) + mid.replace(/[,:]\s*$/, "") + " (" + quote.replace(/\s+/g, " ").trim().slice(0, 140) + ")";
    });
  }
  var LEAK_RE = /(^|\s)(Mercy means kindness and compassion[^.]*\.|In the Bible, God shows us mercy by forgiving us[^.]*\.|I'm sorry school is stressing you out\.[^.]*\.?|What's been the hardest part this week\?)/g;
  async function llmConverse(kind, g, opts) {
    var LA = L(), prog = opts.onProgress || function () {}, four = mid() === "bibley-4.0", max = kind === "chat" ? (four ? 160 : 120) : (four ? 400 : 320);   // v9.1: Bibley 4.0 a little longer
    // v9.0: the person is waiting, so a background job on the model (e.g. folding the last chat into Bibley's memory,
    // which retries later) is stopped instead of making this answer wait behind it
    var t0 = Date.now(), stopped = false;
    try { if (LA.busy && LA.busy() && LA.status().state === "ready" && LA.abort) { LA.abort(); stopped = true; } } catch (x) {}
    if (stopped) await new Promise(function (r) { setTimeout(r, 450); });   // a worker stuck reading a long prompt is restarted after 400 ms
    var raw = "", msgs = convMessages(kind, g, opts.context, max), e = null, gr = null;
    for (var attempt = 0; attempt < 2; attempt++) {
      e = await LA.loadModel(prog, mid()); raw = "";
      gr = await e.gen(msgs, function (d) { raw += d; if (opts.onToken) try { opts.onToken(LA.stripThink(raw)); } catch (x) {} }, { max: max });
      var userStop = LA.stoppedAt && LA.stoppedAt() > t0 + 500;
      if (!(gr && gr.aborted && !raw && !userStop)) break;   // only a background job's restart is retried, never a stop the person asked for
    }
    var text = LA.stripThink(raw).trim().replace(/^(Bibley|Assistant)\s*:\s*/i, "");
    text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?/gu, "").replace(/\s+([.!?])/g, "$1");
    if (!/mercy/i.test(g.q || "")) text = text.replace(LEAK_RE, "$1").trim();
    var picked = g.verses || [];
    if (kind !== "chat") { text = LA.dropExampleCopies(LA.repairQuotes(text, picked), picked); text = repairInline(text); }
    // a small model sometimes ends by repeating the question back ("What does Ruth 1:16 mean?"): drop that last line
    var qn = function (x) { return String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }, tail = /(?:^|\n|[.!]\s+)([^.!?\n]{4,120}\?)\s*$/.exec(text);
    if (tail && [g.q, g.orig].some(function (x) { var a = qn(x), b = qn(tail[1]); return a && b && (a === b || a.indexOf(b) === 0 || b.indexOf(a) === 0); })) text = text.slice(0, tail.index + (tail[0].length - tail[1].length - (tail[0].match(/\s*$/) || [""])[0].length)).trim();
    var guard = { dropped: 0 };
    if (g.people) { guard = factGuard(text, PEO); text = guard.text; }
    if (!text.trim()) throw new Error("empty-local-answer");
    var refs = kind !== "chat" ? LA.citedVerses(text, g.weak ? [] : picked) : [];
    return { text: text.trim(), refs: refs, sources: !g.weak ? picked.slice(0, 3).map(function (v) { return { ref: v.ref, text: v.text }; }) : [], engine: e.backend, modelId: e.modelId, guarded: guard.dropped, teachings: g.teachings && g.teachings.length ? g.teachings : undefined };
  }
  // grounding for an open question: KJV retrieval on the resolved question, advice verses, people facts, the focus verse
  async function grounding(r, st, ctx, extra) {
    extra = extra || {}; var LA = L(), g = { q: r.q, orig: r.orig, shape: SHAPE[r.qtype] || SHAPE.other, facts: [], verses: [], people: false };
    var sq = r.q; if (r.fu) sq = (st.q || "") + " " + r.q;
    var R = extra.noSearch ? null : await LA.prepareAsk(sq, { modelId: mid(), context: ctx, teachWaitMs: extra.fast ? 0 : undefined }).catch(function () { return null; });
    var vs = adviceVerses(r.q).concat(extra.verses || []);
    if (r.persons && r.persons.length && PEO) {
      g.people = true;
      for (var i = 0; i < r.persons.length; i++) { var p = PEO.byId[r.persons[i]]; if (!p) continue; g.facts.push(clip(personFacts(p, r.q), 480)); p.refs.slice(0, 2).forEach(function (x) { var v = verseObj(x); if (v) vs.push(v); }); Object.keys(p.rel).forEach(function (k) { p.rel[k].slice(0, 1).forEach(function (x) { var v = verseObj(x[1]); if (v && vs.length < 6) vs.push(v); }); }); }
      g.facts.push("Use only these facts about people. If the notes don't say something, say you're not sure.");
    }
    if (st.ref && (r.fu || /\b(it|that|this) verse\b|\bit\b/i.test(r.orig || "")) && st.kind === "verse") { var fv = verseObj(st.ref); if (fv) vs.unshift(fv); }
    if (R) { g.weak = R.weak && !vs.length; (R.picked || []).forEach(function (v) { vs.push(v); }); g.teachings = R.teachings; if (R.teachings && R.teachings.length) g.facts.push.apply(g.facts, R.teachings.slice(0, 1).map(function (t) { return "Teaching (" + t.label + ", a person's words, not Scripture): \"" + clip(t.excerpt, 220) + "\""; })); }
    var seen = {}; g.verses = vs.filter(function (v) { if (!v || seen[v.ref]) return false; seen[v.ref] = 1; return true; }).slice(0, g.facts.length ? 3 : 4);
    g.useScreen = !!(ctx && ctx.ref && /\b(this|that|here|it)\b/i.test(r.orig || ""));
    g.offer = !(st.offerAsked) && r.qtype !== "count" && (st.turns || 0) % 4 < 2;
    return g;
  }
  // v9.1: two kinds of model answer. "general": a normal, honest AI answer with no Bible search forced on it. "bible": the verses
  // found for the question (Bibley Search when it is on, else the keyword search, plus any reference named and the verse on
  // screen) and the verses around the best one, then: answer, quote, context (who / when / what is happening), plain-words breakdown.
  var GEN_SYS = "You are {N}, a friendly, honest AI assistant inside a Bible app, running on this device. Answer like a normal helpful AI: reply directly to exactly what the person said, accurately and in plain language (usually 2 to 5 sentences). If they are just chatting or share how they feel, reply warmly and naturally in one to three sentences. If you are not sure of a fact, say \"I'm not sure\" instead of guessing. Don't bring up the Bible or quote verses unless they ask about it. No emoji.";
  var BIB_SYS = "You are {N}, a friendly, honest Bible study assistant inside a Bible app, running on this device. Use plain, natural sentences. Quote King James verses only from the list you are given, word for word, with their reference (Book Chapter:Verse); never invent a verse. If you are not sure of a fact, say so plainly.";
  var BIB_HOW = "How to answer:\n1. Start with a short, warm reply that answers the question directly and talks to the person as \"you\" (two or three sentences).\n2. Then a line that says only Scripture: and under it the one verse from the list that best fits (skip any that don't really fit; if none fits, leave this part out): the reference, a colon, then the exact words in quote marks.\n3. Then a line that says only Interpretation: and, in plain words, who wrote or said it, roughly when, what is happening around it (use the surrounding verses) and what it means, giving the verse each point rests on; if Christians read it differently, say whose reading it is (for example many Protestants, Catholic teaching) or \"one common reading\". Never present your explanation as a verse.\n4. Then a line that says only For your life: and one or two short, kind, practical sentences for the person.\nWrite in your own voice: never mention \"the list\", \"the question\" or these steps. If you are not sure of a date or place, leave it out. Keep it under about 200 words.";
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
  function liteNoteSeen(ctx) { return ((ctx && ctx.history) || []).some(function (m) { return m && m.role !== "user" && /Lite mode/.test(String(m.content || m.text || "")); }); }
  function chapterRead(refs) { var v0 = refs[0]; return { kind: "chapter", chap: bookName(v0.b) + " " + v0.c, ref: v0.ref, refStart: v0.ref, refEnd: refs[refs.length - 1].ref, last: refs[refs.length - 1].v }; }
  async function generate(question, opts) {
    opts = opts || {}; var LA = L(), prog = opts.onProgress || function () {}, t0 = Date.now();
    var qs = String(question || "").trim();
    if (!LA.kjvReady()) prog({ percent: 0, stage: "bible", text: "Opening the King James Bible..." });
    await LA.ensureKJV();
    var ctx = opts.context || null, U = await understand(qs, ctx), r = U.r, st = U.st;
    var out = null, lite = false, why = "", needModel = null, k = (st.turns || 0) + qs.length;
    try {
      switch (r.intent) {
        case "ref": out = await answerRef(r, k); break;
        case "original": out = r.needRef ? { text: "Which verse would you like to see in the original language? Give me a reference like " + q("Genesis 1:1") + " or " + q("John 1:1") + ", or open the verse and ask " + q("what's the Greek here") + ".", refs: [] } : await answerOriginal(r); if (!r.needRef) out.focus = { kind: "verse", ref: r.ref.ref, lang: r.lang }; break;
        case "define": out = await answerDefine(r); out.focus = Object.assign({ kind: "word", word: r.strongs ? r.strongs[0] : (r.term || ""), lang: r.lang || "" }, out.focus || {}); break;
        case "search": out = await answerSearch(qs, r); break;
        case "chat": if (r.text) out = { text: r.text, refs: [] }; else if (r.chat === "declined") out = { text: pick(["No problem! What would you like to look at next?", "Okay! Ask me anything else whenever you like.", "Sure thing. What's on your mind?"], k), refs: [] }; else if (r.chat && !(r.chat === "feel" && LA.status().state === "ready" && !prefs().lite)) out = { text: chatTemplate(r), refs: [] }; break;
        case "clarify": out = { text: r.text, refs: [], pending: r.pending, suggest: r.suggest }; break;
        case "book": out = await answerBook(r.b); break;
        case "person": out = await answerPerson(r, st); break;
        case "fact": out = r.pre || await factAnswer(r.q, r); break;
        case "compare": needModel = "compare"; break;
        case "explain": needModel = "explain"; break;
        case "simple": needModel = "simple"; break;
        case "more": out = await answerMore(r, st, ctx); if (!out) needModel = "more"; break;
        case "where": out = await answerWhere(r, st); break;
      }
    } catch (e) { try { console.warn("[Bibley 3.0] lookup failed", e); } catch (x) {} out = null; if (/ 404|Failed to fetch|NetworkError/i.test(String(e && e.message || e))) out = { text: "I couldn't open Bibley 3.0's dictionary files" + (navigator.onLine === false ? " while offline. Connect once (or use Download for offline in Settings > AI Engine) and I'll keep them on this device." : ". Please check your connection and ask again."), refs: [] }; }
    if (!out) {   // the language model, else look-ups only (Lite mode)
      var av = await llmAvailable(), kind = r.intent === "chat" ? "chat" : "ask";
      if (av.ok) {
        try {
          if (r.kind === "general" && r.why === "classifier" && !r.fu && !(r.persons && r.persons.length)) out = await llmAnswer(qs, Object.assign({}, opts, { __route: r }), r.cls === "chat" || /^(i|i'm|im|my)\b/i.test(qs) || qs.split(/\s+/).length <= 4 ? "chat" : "general");
          else if (kind === "chat") out = await llmConverse("chat", { q: qs, verse: r.chat === "feel" ? feelVerse(r.m && r.m[1]) : null, offer: false }, opts);
          else {
            var ex = {}, g;
            if (needModel === "explain" || needModel === "simple") { var fv = await focusVerses(r, st); ex.verses = fv; ex.noSearch = fv.length > 0 || st.kind === "word"; }
            if (needModel === "compare") ex.noSearch = true;
            if (needModel === "compare") { var cf = await compareFacts(r.terms[0], r.terms[1]); ex.verses = cf.verse ? [cf.verse] : []; }
            g = await grounding(r, st, ctx, ex);
            if (needModel === "compare") { g.facts = cf.defs.filter(function (d) { return d.def; }).map(function (d) { return cap(d.w) + " (Webster's 1913): " + d.def; }).concat(g.facts); g.shape = SHAPE.compare; g.q = "What is the difference between " + r.terms[0] + " and " + r.terms[1] + "?"; }
            if (needModel === "explain") { g.verses = ex.verses.concat(g.verses.filter(function (v) { return !ex.verses.some(function (x) { return x.ref === v.ref; }); })).slice(0, Math.max(ex.verses.length, 3)); g.q = "What does " + rangeLabel(ex.verses) + " mean?"; g.shape = "Explain what it means in two to four plain sentences: what is happening, and what it shows about God. Quote at most one short phrase from it."; g.weak = false; if (SIMPLE_RE.test(r.orig || qs)) g.simple = true; }
            if (needModel === "simple") { g.simple = true; g.verses = (ex.verses || []).concat(g.verses).slice(0, 3); g.q = st.kind === "word" && st.word ? "What does the word \"" + st.word + "\" mean, in very simple words?" : ex.verses && ex.verses.length && st.kind !== "topic" ? "What does " + rangeLabel(ex.verses) + " mean, in very simple words?" : "Please explain your last answer again in much simpler words."; if (st.kind === "word" && st.word) { var wd = await webster(st.word).catch(function () { return null; }); if (wd) g.facts.unshift(cap(st.word) + " (Webster's 1913): " + firstSense(wd).slice(0, 300)); } }
            if (needModel === "more") { g.q = "Tell me more about " + (st.topic || st.q || "that") + ". Add something new you haven't said yet; don't repeat your last answer."; g.orig = r.orig; var said = st.cites || []; var fresh = g.verses.filter(function (v) { return said.indexOf(v.ref) < 0; }); if (fresh.length) g.verses = fresh; }
            out = await llmConverse("ask", g, opts);
            if (needModel === "more" || r.fu) {   // a small model can just say its last answer again: then continue from the verses instead
              var prevA = ((ctx && ctx.history) || []).filter(function (m) { return m && m.role !== "user"; }).pop(), wset = function (x) { return String(x || "").toLowerCase().match(/[a-z']{3,}/g) || []; };
              var A = wset(out.text), B = wset(prevA && (prevA.content || prevA.text)), same = A.length ? A.filter(function (w) { return B.indexOf(w) >= 0; }).length / A.length : 0;
              if (same > 0.6) { var said2 = st.cites || [], nv = g.verses.filter(function (v) { return said2.indexOf(v.ref) < 0 && (out.text.indexOf(v.ref) < 0); }).slice(0, 2);
                if (nv.length) out = { text: "Here's more from Scripture on that:\n\n" + nv.map(function (v) { return niceRef(v.ref) + ": " + quoteShort(v, 240); }).join("\n\n") + "\n\nWant me to explain one of them?", refs: nv, engine: out.engine, modelId: out.modelId, offer: { q: "explain " + nv[0].ref }, suggest: ["Explain " + niceRef(nv[0].ref), "Tell me more"] }; }
            }
            out.focus = needModel === "explain" || (needModel === "simple" && ex.verses && ex.verses.length && st.kind !== "topic" && st.kind !== "word") ? { kind: "verse", ref: ex.verses[0].ref, refStart: ex.verses[0].ref, refEnd: ex.verses[ex.verses.length - 1].ref } : needModel === "compare" ? { kind: "word", word: r.terms[0] } : (needModel === "simple" && st.kind === "word") ? { kind: "word", word: st.word } : r.persons && r.persons.length ? { kind: "person", person: r.persons[0], topic: r.q } : { kind: "topic", topic: r.q };
            out.focus.cites = (out.refs || []).map(function (v) { return v.ref; }).slice(0, 4);
            out.offerAsked = /\?\s*$/.test(out.text);
            if (out.guarded && r.persons && r.persons.length && PEO && (out.text.replace(/\s+/g, " ").length < 60 || !new RegExp("\\b" + shortName(PEO.byId[r.persons[0]]).split(" ")[0] + "\\b").test(out.text))) { var pa = await answerPerson({ id: r.persons[0], mode: "who" }, st); if (pa) { pa.text = "I'm not sure enough to answer that well, so here's what I know for certain. " + pa.text; pa.engine = out.engine; pa.modelId = out.modelId; pa.guarded = out.guarded; out = pa; } }
          }
        } catch (e) { try { console.warn("[Bibley 3.0] language model unavailable, answering with lookups", e); } catch (x) {} why = LA.stoppedAt && Date.now() - LA.stoppedAt() < 15000 && Date.now() - t0 > Date.now() - LA.stoppedAt() ? "stopped" : "failed"; out = null; }
      } else why = av.why;
      if (!out) {
        lite = true;
        out = await liteAnswer(r, st, ctx, needModel, qs, k);
        if (!liteNoteSeen(ctx) || why !== "lite") out.text += "\n\n(" + (why === "lite" ? "Lite mode is on, so I answer with look-ups and short replies. Tap Use full model for full conversation." : why === "stopped" ? "Stopped. Here's a quick look-up answer instead." : why === "offline" ? "The " + mname() + " language model hasn't been downloaded yet and you're offline, so I answered with look-ups." : "The " + mname() + " language model couldn't run on this device, so I answered with look-ups." + (mid() === "bibley-4.0" ? " Bibley 3.0 is lighter: pick it in Bibley Agents." : "")) + ")";
        else out.quietLite = true;
      }
    }
    if (opts.onToken) try { opts.onToken(out.text); } catch (x) {}
    var refs = (out.refs || []).filter(Boolean).map(function (v) { return { ref: v.ref, text: v.text, b: v.b, c: v.c, v: v.v }; });
    var state = nextState(r, out, st, refs);
    LAST = { st: state, head: hkey(out.text) };
    var src = { define: "Strong's & Webster's dictionaries", original: r.ref && r.ref.b < 39 ? "Hebrew text (WLC) + Strong's" : "Greek text (Byzantine) + Strong's", search: "KJV verse search", ref: "KJV", chat: lite ? "Lite mode" : "conversation", ask: lite ? "KJV verse search (Lite mode)" : "KJV verse lookup", person: "people notes + KJV", fact: "KJV", compare: lite ? "Webster's 1913 + KJV" : "Webster's 1913 + KJV + conversation", explain: lite ? "KJV (Lite mode)" : "KJV + conversation", simple: lite ? "KJV (Lite mode)" : "conversation", more: "KJV", where: "KJV", clarify: "conversation", book: "KJV" }[r.intent] || "";
    return { text: out.text, sources: out.sources || refs.slice(0, 3).map(function (v) { return { ref: v.ref, text: v.text }; }), refs: refs, offTopic: false, weak: !!out.weak,
      engine: out.engine || "lookup", modelId: out.modelId || "Bibley word brain", model: mid(), modelName: mname(), intent: r.intent, route: r, lite: lite, liteOffer: lite && why === "lite" && !out.quietLite, teachings: out.teachings,
      state: state, suggest: (out.suggest || []).slice(0, 3), resolved: r.q, guarded: out.guarded || 0,
      note: mname() + " \u00b7 on this device \u00b7 " + src, ms: Date.now() - t0 };
  }
  function rangeLabel(vs) { if (!vs || !vs.length) return "this verse"; var a = vs[0], z = vs[vs.length - 1]; return niceRef(a.ref) + (z.ref !== a.ref ? "\u2013" + z.v : ""); }
  async function focusVerses(r, st) {
    if (r.ref) { var out = [], v0 = r.ref; for (var v = v0.v; v <= (r.end || v0.v) && out.length < 6; v++) { var x = vAt(v0.b, v0.c, v); if (x) out.push(x); } return out.length ? out : [verseObj(v0.ref)].filter(Boolean); }
    if (st.ref) { var p = verseParts(st.refStart || st.ref), e = verseParts(st.refEnd || st.ref), o = []; if (p) for (var i = p.v; i <= (e && e.c === p.c ? e.v : p.v) && o.length < 6; i++) { var y = vAt(p.b, p.c, i); if (y) o.push(y); } return o; }
    return [];
  }
  function feelVerse(w) { w = String(w || "").toLowerCase(); var m = /stress|anxious|worried|scared|afraid/.test(w) ? "Philippians 4:6" : /sad|down|lonely|upset/.test(w) ? "Psalms 34:18" : /long|hard|rough|bad|tired|exhausted|worn/.test(w) ? "Matthew 11:28" : /happy|great|good/.test(w) ? "Psalms 118:24" : ""; return m ? verseObj(m) : null; }
  function nextState(r, out, prev, refs) {
    var n = {}, keep = ["kind", "ref", "refStart", "refEnd", "chap", "last", "person", "person2", "word", "lang", "topic", "rel", "q", "qtype", "intent"];
    var conversational = r.intent === "chat" || r.intent === "clarify";
    keep.forEach(function (k) { if (prev[k] != null) n[k] = prev[k]; });
    if (!conversational) { n.q = r.q; n.qtype = r.qtype; n.intent = r.intent === "simple" || r.intent === "more" || r.intent === "where" ? (prev.intent || r.intent) : r.intent; if (r.intent !== "person") delete n.rel; }
    var f = out.focus || null;
    if (!f && (r.intent === "ref" || r.intent === "search") && refs.length) f = r.chapterOnly || refs.length > 1 || (out.shown && out.shown.length > 1) ? chapterRead(out.shown || refs) : { kind: "verse", ref: refs[0].ref };
    if (!f && r.intent === "ask") f = r.persons && r.persons.length ? { kind: "person", person: r.persons[0] } : { kind: "topic", topic: r.q };
    if (f) { if (f.kind && f.kind !== n.kind || f.ref) { delete n.refStart; delete n.refEnd; delete n.last; delete n.chap; } if (f.kind === "person" && f.person && f.person !== prev.person && !f.person2 && prev.person) n.person2 = prev.person; Object.keys(f).forEach(function (k) { if (f[k] != null && f[k] !== "") n[k] = f[k]; }); if (f.kind === "topic") n.topic = f.topic || r.q; }
    n.offer = out.offer ? { q: out.offer.q } : null; n.pending = out.pending || null; n.alt = out.alt || (r.alt && r.alt.length ? r.alt : null); n.offerAsked = !!(out.offer && /\?\s*$/.test(out.text.replace(/\n\n\(.*\)$/, ""))) || !!out.offerAsked;
    if (out.cites || (out.focus && out.focus.cites)) n.cites = out.cites || out.focus.cites;
    else if (refs.length && !conversational) n.cites = refs.slice(0, 4).map(function (v) { return v.ref; });
    Object.keys(n).forEach(function (k) { if (n[k] == null || n[k] === "") delete n[k]; });
    return n;
  }
  // "tell me more" by what the conversation is about
  async function answerMore(r, st, ctx) {
    var kind = r.kind || st.kind;
    if ((kind === "verse" || kind === "chapter") && (st.ref || st.chap)) {
      var p = verseParts(st.refEnd || st.ref) || refBase(st, ctx); if (!p) return null;
      var list = []; for (var v = p.v + 1; v <= p.v + (kind === "chapter" ? 5 : 3); v++) { var x = vAt(p.b, p.c, v); if (x) list.push(x); }
      if (!list.length) { var nx = vAt(p.b, p.c + 1, 1); if (nx) list.push(nx); }
      if (!list.length) return { text: "That's the end of " + bookName(p.b) + ". Want to pick another book?", refs: [] };
      return { text: "Here's what comes next, " + rangeLabel(list) + ":\n\n" + list.map(function (y) { return y.v + " " + y.text; }).join("\n") + "\n\nWant me to keep going, or explain it?", refs: list.slice(0, 1), shown: list, focus: chapterRead(list), offer: { q: "keep reading" }, suggest: ["Keep reading", "Explain it"] };
    }
    if (kind === "person" && st.person) return await answerPerson({ id: st.person, mode: "more" }, st);
    if (kind === "word" && st.word && !/^[HG]\d+$/.test(st.word)) {
      var sc = await scanWord(st.word, 400), have = st.cites || [];
      var ex = sc.verses.filter(function (v) { return have.indexOf(v.ref) < 0; }), pickv = [ex[0], ex[Math.floor(ex.length / 2)], ex[ex.length - 1]].filter(function (v, i, a) { return v && a.indexOf(v) === i; }).map(function (v) { return verseObj(v.ref); });
      if (!pickv.length) return null;
      return { text: q(cap(st.word)) + " shows up " + sc.count + " times in the King James Bible. A few examples:\n\n" + pickv.map(function (v) { return niceRef(v.ref) + ": " + quoteShort(v, 200); }).join("\n\n"), refs: pickv, focus: { kind: "word", word: st.word, cites: pickv.map(function (v) { return v.ref; }) }, suggest: ["Show the Greek", "Show the Hebrew"] };
    }
    return null;   // topic / open question: the model continues it (or Lite search)
  }
  async function answerWhere(r, st) {
    if (st.kind === "person" && st.person && !(st.cites && st.cites.length && st.rel)) return await answerPerson({ id: st.person, mode: "where" }, st);
    if (st.cites && st.cites.length) {
      var vs = st.cites.map(function (x) { return verseObj(x); }).filter(Boolean);
      return { text: (vs.length === 1 ? "That's in " + niceRef(vs[0].ref) + ", in the book of " + bookName(vs[0].b) + ": " + quoteShort(vs[0], 240) : "Those come from " + joinAnd(vs.map(function (v) { return niceRef(v.ref); })) + ". The first one, " + niceRef(vs[0].ref) + ", says: " + quoteShort(vs[0], 240)), refs: vs, focus: { kind: "verse", ref: vs[0].ref }, suggest: ["Explain it", "Read the chapter"] };
    }
    if (st.ref) { var v = verseObj(st.ref); if (v) return { text: "That's " + niceRef(v.ref) + ", in the book of " + bookName(v.b) + ", chapter " + v.c + ".", refs: [v], suggest: ["Read the chapter"] }; }
    if (st.word) return await factAnswer("", { fact: "count", word: st.word });
    if (st.q) return await answerSearch(st.q, { intent: "search" });
    return { text: "Where is what? Tell me the verse, word or story you mean and I'll find it.", refs: [] };
  }
  // Lite mode (or no model): still a conversation, from templates and the state
  async function liteAnswer(r, st, ctx, needModel, qs, k) {
    if (r.intent === "chat") return { text: (r.chat === "feel" ? feelReply(r.m && r.m[1]) : "I'm happy to talk! In Lite mode I'm best at Bible look-ups. ") + (r.chat === "feel" ? "" : CAN), refs: [] };
    if (needModel === "compare") { var cf = await compareFacts(r.terms[0], r.terms[1]); return { text: compareTemplate(r.terms[0], r.terms[1], cf) + "\n\nWant to see the Hebrew or Greek words behind them?", refs: cf.verse ? [cf.verse] : [], focus: { kind: "word", word: r.terms[0] }, offer: { q: "what is the greek word for " + r.terms[0] }, suggest: ["The Greek word for " + r.terms[0], "Example verses"] }; }
    if (needModel === "explain" || (needModel === "simple" && (st.kind === "verse" || st.kind === "chapter"))) {
      var vs = await focusVerses(r, st); if (vs.length) {
        var plain = vs.map(function (v) { return (vs.length > 1 ? v.v + " " : "") + modernize(v.text); }).join("\n");
        return { text: "Here's " + rangeLabel(vs) + " in plainer words (my rough modern wording, not a translation):\n\n" + plain + "\n\nIn Lite mode I can't explain it in my own words, but I can show the " + langLabel(vs[0].b) + " behind it or read on. Which would help?", refs: vs.slice(0, 1), focus: { kind: "verse", ref: vs[0].ref, refStart: vs[0].ref, refEnd: vs[vs.length - 1].ref }, suggest: ["Show the " + langLabel(vs[0].b), "Next verse"] };
      }
    }
    if (needModel === "simple" && st.kind === "word" && st.word) {
      var d = await webster(st.word).catch(function () { return null; }), s1 = d ? firstSense(d).split(/(?=\b\d{1,2}\. )/)[0].replace(/^\d+\.\s*/, "").split(/[;:]/)[0].trim() : "";
      if (s1) return { text: "In simple words, " + q(st.word) + " means " + s1.charAt(0).toLowerCase() + s1.slice(1).replace(/\.$/, "") + ".", refs: [], focus: { kind: "word", word: st.word }, suggest: ["Example verse"] };
    }
    if (needModel === "simple" && st.kind === "person" && st.person) return await answerPerson({ id: st.person, mode: "who" }, st);
    if (r.persons && r.persons.length && PEO) { var p = PEO.byId[r.persons[0]]; if (p) { var a = await answerPerson({ id: p.id, mode: "who" }, st); a.text = "I can't reason that out in Lite mode, but here's what I know about " + shortName(p) + ". " + a.text; return a; } }
    var sq = needModel === "more" || r.fu ? (st.q || "") + " " + qs : r.q;
    var av = adviceVerses(r.q);
    if (av.length && (r.qtype === "advice" || r.qtype === "how")) return { text: "Here's what the Bible says that can help:\n\n" + av.slice(0, 3).map(function (v) { return niceRef(v.ref) + ": " + quoteShort(v, 240); }).join("\n\n"), refs: av, focus: { kind: "topic", topic: r.q, cites: av.map(function (v) { return v.ref; }) }, suggest: ["Tell me more", "Explain it simpler"] };
    var out = await answerSearch(sq, r, "ask");
    out.focus = { kind: "topic", topic: r.q, cites: (out.refs || []).map(function (v) { return v.ref; }) };
    return out;
  }

  // v8.7.1: one-tap "Use full model" buttons (chat answers answered in Lite mode, and anywhere else that shows one)
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest(".b3-full"); if (!b) return; e.preventDefault();
    setPrefs({ lite: false }); try { L().setConfig({}); } catch (x) {}
    b.disabled = true; b.textContent = "\u2713 Full model on";
    var t = window.BibleyFX && window.BibleyFX.ui && window.BibleyFX.ui.toast; if (t) t("Full model on. It downloads once, the first time a question needs it.");
  });
  // 10.10.12: the original-language words of the verses a cloud question is about, straight from Bibley's own data (the Greek NT /
  // Hebrew OT with Strong's numbers, Strong's dictionaries, the KJV's English for each number), so a cloud answer about a Hebrew or
  // Greek word is grounded the way Bibley 3.0's own answers are (Groq said "agapao each time" in John 21:15-17). refs = [{bookIdx,
  // chapter, from, to}] (at most 6 verses are read); question narrows it to the words that answer it ("love"). -> plain text or "".
  // Transliterations only (models garble Greek and Hebrew script).
  var LEX_STOP = { what: 1, which: 1, word: 1, words: 1, greek: 1, hebrew: 1, aramaic: 1, original: 1, mean: 1, means: 1, meaning: 1, used: 1, does: 1, the: 1, for: 1, and: 1, this: 1, that: 1, here: 1, verse: 1, verses: 1, language: 1, each: 1, time: 1, times: 1, same: 1, different: 1, difference: 1, between: 1, there: 1, with: 1, from: 1, how: 1, why: 1, translated: 1, translate: 1, behind: 1, john: 1 };
  async function lexiconForRefs(refs, question) {
    var verses = [];
    (refs || []).forEach(function (r) {
      if (r == null || r.bookIdx == null) return;
      for (var v = r.from || 1; v <= (r.to || r.from || 1) && verses.length < 6; v++) verses.push([r.bookIdx, r.chapter, v]);
      if (r.chapter2) for (var v2 = 1; v2 <= (r.to2 || 1) && verses.length < 6; v2++) verses.push([r.bookIdx, r.chapter2, v2]);
    });
    if (!verses.length) return "";
    var qw = (String(question || "").toLowerCase().match(/[a-z]{3,}/g) || []).filter(function (w) { return !LEX_STOP[w]; });
    var stemOk = function (en) { var e = enStem(en); return qw.some(function (w) { var s = enStem(w); return s.length >= 3 && (e.indexOf(s) === 0 || s.indexOf(e) === 0) && Math.min(e.length, s.length) >= 3; }); };
    var out = [], defs = {}, defOrder = [];
    for (var i = 0; i < verses.length; i++) {
      var b = verses[i][0], c = verses[i][1], vn = verses[i][2], P = b < 39 ? "H" : "G";
      var ob = await origBook(b), line = ob && ob[c - 1] && ob[c - 1][vn - 1];
      if (!line) continue;
      var tagged = null; try { tagged = await kjvTagged(b); } catch (e) {}
      var tags = tagsOf(tagged && tagged[c - 1] && tagged[c - 1][vn - 1]);
      var nums = String(line).replace(/\u00b6/g, "").trim().split(/\s+/).map(function (t) { var k = t.lastIndexOf("|"); return k > 0 ? +t.slice(k + 1) : 0; }).filter(Boolean);
      var inVerse = {}; nums.forEach(function (n) { inVerse[n] = 1; });
      var ents = {}; for (var j = 0; j < nums.length; j++) { var n0 = nums[j]; if (ents[n0] === undefined) ents[n0] = await lex(P, n0); }
      var nameOf = function (n) { var e = ents[n]; return (e && e[1] ? e[1].normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "?") + " (Strong's " + P + n + ")"; };
      var hitNum = function (n) { var e = ents[n]; if (!e) return false; if (!qw.length) return true;
        var en = tags.filter(function (x) { return x.nums.indexOf(n) >= 0; }).map(function (x) { return x.en; });
        return en.some(stemOk) || String(e[4] || "").toLowerCase().split(/[^a-z]+/).some(function (w) { return w && stemOk(w); }); };
      // in the KJV's word order: "lovest thou" = agapao (G25); "love" = phileo (G5368)
      var pairs = [], seenN = {};
      tags.forEach(function (t) { t.nums.forEach(function (n) { if (!inVerse[n] || !hitNum(n)) return; seenN[n] = 1; pairs.push("\"" + t.en + "\" = " + nameOf(n)); }); });
      nums.forEach(function (n) { if (!seenN[n] && hitNum(n) && ents[n]) { seenN[n] = 1; pairs.push(nameOf(n) + " (no single KJV word)"); } });
      if (pairs.length > 12) pairs = pairs.slice(0, 12);
      if (!pairs.length) continue;
      Object.keys(seenN).forEach(function (n) { var k = P + n; if (!defs[k] && ents[n]) { defs[k] = nameOf(n) + ": " + String(ents[n][3] || "").replace(/\s+/g, " ").slice(0, 330) + (ents[n][4] ? " (KJV renders it: " + ents[n][4] + ")" : ""); defOrder.push(k); } });
      out.push(bookName(b) + " " + c + ":" + vn + " (" + (P === "H" ? "Hebrew" : "Greek") + ", KJV words in verse order): " + pairs.join("; "));
    }
    if (!out.length) return "";
    return out.join("\n") + "\nDefinitions (Strong's dictionary):\n" + defOrder.map(function (k) { return "- " + defs[k]; }).join("\n");
  }
  window.BibleyV3 = { id: ID, version: "3.0", conversation: "9.0", lexiconForRefs: lexiconForRefs, _guard: function (t) { return people().then(function (P) { return factGuard(t, P); }); }, generate: generate, route: route, understand: understand, people: people, classify: function (q) { return router().then(function () { return classify(q); }); },
    prefs: prefs, setPrefs: setPrefs, downloadAll: downloadAll, cachedCount: cachedCount, clearData: clearData, files: ALL_FILES, sizeMB: SIZE_MB,
    _t: { targetWord: targetWord, defineTerm: defineTerm, tnorm: tnorm, hcons: hcons, gnorm: gnorm, modernize: modernize, factGuard: function (t) { return factGuard(t, PEO); }, qType: qType, relQuestion: relQuestion, convMessages: convMessages, repairInline: repairInline } };
})();
