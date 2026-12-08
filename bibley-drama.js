/* bibley-drama.js - Bibley 10.4 (2026-12-08): Dramatized Audio Bible (window.BibleyDrama). 10.6: starts speaking at once
   (voice loads while speakers are found; the first verses never wait more than 1.2 s on the AI).
   "Read this chapter aloud" with a cast: a narrator for the narration and a different voice for God, Jesus, Moses,
   David, Paul, Peter, the women of the Bible, crowds and everyone else who speaks.
   - Who speaks: the chapter is sent to the AI through Bibley's proxy (https://bibley-ai-proxy.vercel.app/, Gemini first,
     the proxy falls back to Groq) in batches of 16 verses. It answers strict JSON: for each verse with direct speech, the
     spoken words copied from the verse and the speaker; everything else is narration. The words are lined up with the
     verse text here (so nothing is ever read that isn't in the Bible text) and kept per translation + chapter in
     IndexedDB "bibley-drama" (localStorage if IndexedDB is missing), so a chapter played once starts at once next time.
     Offline / AI unreachable: a simple quotation-mark reading (narrator + "X said, ..." speakers) is used and not saved.
   - One cast for the whole Bible: well-known people have fixed voices (CAST); anyone else gets a voice by gender and age
     the first time they speak, kept in "bibley_drama_v1".cast so they sound the same in every chapter.
   - Voices, best first: Studio voices (optional, Settings > Audio: Gemini TTS through the proxy's POST /tts; the proxy falls
     back to Groq Orpheus) -> Bibley Voice (Kokoro on the phone, bibley-voice.js, a different Kokoro voice per character)
     -> the device's own text-to-speech (a different installed voice plus pitch / rate per character). Each step falls to
     the next by itself (e.g. /tts not deployed yet, offline, model can't load).
   - Player bar in the reader (pane a): speaker, Play/Pause, previous/next verse, speed, Dramatized on/off, Voices sheet,
     stop. Drives index.html's read-aloud (BibleyCore.tts), so verse highlight, auto-scroll, lock-screen controls
     (bibley-media.js) and "keep playing into the next chapter" (today's plan first) work the same for every voice.
   Stored: "bibley_drama_v1" {on, cloud, narr, cont, cast:{Name:{g, age, k, gm, d, auto}}}. No glass: solid surfaces only. */
(function () {
  "use strict";
  if (window.BibleyDrama) return;
  var C = window.BibleyCore; if (!C) return;
  var PROXY = "https://bibley-ai-proxy.vercel.app/";
  var K = "bibley_drama_v1", ATTR_VER = 1, BATCH = 16;

  /* ---------- prefs ---------- */
  function load() { try { var v = JSON.parse(localStorage.getItem(K) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } }
  function prefs() { var p = load(); return { on: p.on !== false, cloud: !!p.cloud, narr: GEM_BY[p.narr] ? p.narr : "Charon", cont: p.cont !== false, cast: p.cast && typeof p.cast === "object" ? p.cast : {} }; }
  function setPrefs(patch) { var p = Object.assign(load(), patch); try { localStorage.setItem(K, JSON.stringify(p)); } catch (e) {} paintBar(); }
  function setCast(name, patch) { var p = load(); p.cast = p.cast || {}; p.cast[name] = Object.assign({}, p.cast[name] || {}, patch); try { localStorage.setItem(K, JSON.stringify(p)); } catch (e) {} }

  /* ---------- voices ---------- */
  // Gemini prebuilt voices (gender as Google lists them), used by Studio voices
  var GEM = [["Zephyr","f","Bright"],["Puck","m","Upbeat"],["Charon","m","Informative"],["Kore","f","Firm"],["Fenrir","m","Excitable"],["Leda","f","Youthful"],
    ["Orus","m","Firm"],["Aoede","f","Breezy"],["Callirrhoe","f","Easy-going"],["Autonoe","f","Bright"],["Enceladus","m","Breathy"],["Iapetus","m","Clear"],
    ["Umbriel","m","Easy-going"],["Algieba","m","Smooth"],["Despina","f","Smooth"],["Erinome","f","Clear"],["Algenib","m","Gravelly"],["Rasalgethi","m","Informative"],
    ["Laomedeia","f","Upbeat"],["Achernar","f","Soft"],["Alnilam","m","Firm"],["Schedar","m","Even"],["Gacrux","f","Mature"],["Pulcherrima","f","Forward"],
    ["Achird","m","Friendly"],["Zubenelgenubi","m","Casual"],["Vindemiatrix","f","Gentle"],["Sadachbia","m","Lively"],["Sadaltager","m","Knowledgeable"],["Sulafat","f","Warm"]];
  var GEM_BY = {}; GEM.forEach(function (v) { GEM_BY[v[0]] = v; });
  var ORPH = { f: ["hannah", "diana", "autumn"], m: ["daniel", "austin", "troy"] };   // Groq Orpheus, the proxy's backup voices
  function kokoroList() { var BV = window.BibleyVoice; return BV && BV.KOKORO ? BV.KOKORO : []; }
  function kokoroBy(id) { var r = null; kokoroList().forEach(function (v) { if (v[0] === id) r = v; }); return r; }
  function kName(id) { var n = String(id || "").split("_")[1] || id; return n.charAt(0).toUpperCase() + n.slice(1); }

  // The fixed cast. g: m / f / group; k: Kokoro voice; gm: Gemini voice; st: delivery for Gemini 3.8 TTS; p / r: pitch / rate for the device voice
  var CAST = {
    "God":               { g: "m", age: "old",   k: "bm_george",  gm: "Alnilam",      st: "majestic, calm, resonant and unhurried", p: 0.62, r: 0.9 },
    "Jesus":             { g: "m", age: "adult", k: "am_michael", gm: "Iapetus",      st: "warm, gentle and compassionate", p: 0.98, r: 0.95 },
    "Angel of the LORD": { g: "m", age: "adult", k: "bm_daniel",  gm: "Enceladus",    st: "awe-filled and bright", p: 1.12, r: 0.94 },
    "Angel":             { g: "m", age: "adult", k: "bm_daniel",  gm: "Enceladus",    st: "awe-filled and bright", p: 1.12, r: 0.94 },
    "Gabriel":           { g: "m", age: "adult", k: "bm_daniel",  gm: "Enceladus",    st: "awe-filled and bright", p: 1.12, r: 0.94 },
    "Satan":             { g: "m", age: "adult", k: "am_echo",    gm: "Algenib",      st: "cold, sly and persuasive", p: 0.78, r: 0.92 },
    "Serpent":           { g: "m", age: "adult", k: "am_echo",    gm: "Algenib",      st: "sly, smooth and quiet", p: 0.8, r: 0.9 },
    "Moses":             { g: "m", age: "old",   k: "bm_fable",   gm: "Orus",         p: 0.86, r: 0.93 },
    "Aaron":             { g: "m", age: "old",   k: "am_eric",    gm: "Schedar",      p: 0.92, r: 0.96 },
    "Abraham":           { g: "m", age: "old",   k: "am_onyx",    gm: "Schedar",      p: 0.84, r: 0.92 },
    "Isaac":             { g: "m", age: "adult", k: "am_liam",    gm: "Umbriel",      p: 0.96, r: 0.97 },
    "Jacob":             { g: "m", age: "adult", k: "am_eric",    gm: "Achird",       p: 0.95, r: 1 },
    "Joseph":            { g: "m", age: "young", k: "am_puck",    gm: "Umbriel",      p: 1.04, r: 1 },
    "Pharaoh":           { g: "m", age: "adult", k: "bm_lewis",   gm: "Algieba",      st: "proud and imperious", p: 0.88, r: 0.95 },
    "David":             { g: "m", age: "young", k: "am_puck",    gm: "Puck",         p: 1.05, r: 1 },
    "Solomon":           { g: "m", age: "adult", k: "bm_lewis",   gm: "Sadaltager",   p: 0.95, r: 0.96 },
    "Saul":              { g: "m", age: "adult", k: "am_onyx",    gm: "Algieba",      p: 0.88, r: 1 },
    "Elijah":            { g: "m", age: "old",   k: "am_liam",    gm: "Sadaltager",   p: 0.85, r: 0.95 },
    "Isaiah":            { g: "m", age: "adult", k: "bm_fable",   gm: "Rasalgethi",   p: 0.9, r: 0.95 },
    "Jeremiah":          { g: "m", age: "adult", k: "am_liam",    gm: "Rasalgethi",   p: 0.92, r: 0.95 },
    "Job":               { g: "m", age: "old",   k: "bm_george",  gm: "Gacrux",       p: 0.85, r: 0.92 },
    "John the Baptist":  { g: "m", age: "adult", k: "am_fenrir",  gm: "Zubenelgenubi", st: "urgent and fervent", p: 0.94, r: 1.04 },
    "Peter":             { g: "m", age: "adult", k: "am_fenrir",  gm: "Fenrir",       p: 0.95, r: 1.05 },
    "John":              { g: "m", age: "young", k: "am_liam",    gm: "Achird",       p: 1.04, r: 1 },
    "Thomas":            { g: "m", age: "adult", k: "am_eric",    gm: "Achird",       p: 0.96, r: 1 },
    "Judas":             { g: "m", age: "adult", k: "am_echo",    gm: "Sadachbia",    p: 0.9, r: 1.02 },
    "Paul":              { g: "m", age: "adult", k: "bm_lewis",   gm: "Rasalgethi",   p: 0.92, r: 1 },
    "Pilate":            { g: "m", age: "adult", k: "bm_george",  gm: "Algieba",      p: 0.88, r: 0.95 },
    "Eve":               { g: "f", age: "young", k: "af_aoede",   gm: "Despina",      p: 1.15, r: 1 },
    "Sarah":             { g: "f", age: "old",   k: "af_kore",    gm: "Sulafat",      p: 1.05, r: 0.96 },
    "Rebekah":           { g: "f", age: "young", k: "af_nicole",  gm: "Autonoe",      p: 1.18, r: 1 },
    "Rachel":            { g: "f", age: "young", k: "af_sky",     gm: "Erinome",      p: 1.2, r: 1 },
    "Miriam":            { g: "f", age: "adult", k: "af_nova",    gm: "Laomedeia",    p: 1.14, r: 1.02 },
    "Deborah":           { g: "f", age: "adult", k: "af_kore",    gm: "Kore",         p: 1.08, r: 1 },
    "Ruth":              { g: "f", age: "young", k: "af_bella",   gm: "Achernar",     p: 1.18, r: 0.98 },
    "Naomi":             { g: "f", age: "old",   k: "bf_isabella", gm: "Gacrux",      p: 1.02, r: 0.94 },
    "Hannah":            { g: "f", age: "adult", k: "af_sarah",   gm: "Erinome",      p: 1.12, r: 0.98 },
    "Esther":            { g: "f", age: "young", k: "af_bella",   gm: "Pulcherrima",  p: 1.16, r: 1 },
    "Elizabeth":         { g: "f", age: "old",   k: "bf_isabella", gm: "Gacrux",      p: 1.04, r: 0.95 },
    "Mary":              { g: "f", age: "young", k: "bf_emma",    gm: "Vindemiatrix", st: "gentle", p: 1.16, r: 0.97 },
    "Mary Magdalene":    { g: "f", age: "adult", k: "af_nicole",  gm: "Leda",         p: 1.15, r: 1 },
    "Mary of Bethany":   { g: "f", age: "young", k: "af_nova",    gm: "Callirrhoe",   p: 1.17, r: 0.98 },
    "Martha":            { g: "f", age: "adult", k: "af_sarah",   gm: "Aoede",        p: 1.1, r: 1.03 },
    "Crowd":             { g: "group", age: "adult", k: "am_santa", gm: "Sadachbia",  st: "a crowd calling out together", p: 1.05, r: 1.06 },
    "Disciples":         { g: "group", age: "adult", k: "am_eric", gm: "Achird",      p: 1.02, r: 1.04 },
    "Pharisees":         { g: "group", age: "adult", k: "bm_lewis", gm: "Algieba",    st: "stern and suspicious", p: 0.9, r: 1 },
    "Israelites":        { g: "group", age: "adult", k: "am_santa", gm: "Sadachbia",  st: "a crowd calling out together", p: 1.05, r: 1.05 }
  };
  var ALIAS = { "lord": "God", "the lord": "God", "yahweh": "God", "jehovah": "God", "lord god": "God", "the lord god": "God", "god almighty": "God", "the father": "God", "father": "God",
    "voice from heaven": "God", "a voice from heaven": "God", "god the father": "God", "jesus christ": "Jesus", "christ": "Jesus", "lord jesus": "Jesus", "the lord jesus": "Jesus",
    "simon peter": "Peter", "cephas": "Peter", "saul of tarsus": "Paul", "the serpent": "Serpent", "the devil": "Satan", "devil": "Satan", "the angel of the lord": "Angel of the LORD",
    "angel of the lord": "Angel of the LORD", "an angel": "Angel", "the angel": "Angel", "angel gabriel": "Gabriel", "the crowd": "Crowd", "crowds": "Crowd", "the crowds": "Crowd",
    "the people": "Crowd", "people": "Crowd", "multitude": "Crowd", "the multitude": "Crowd", "the disciples": "Disciples", "the pharisees": "Pharisees", "children of israel": "Israelites",
    "the israelites": "Israelites", "mary, the mother of jesus": "Mary", "mary the mother of jesus": "Mary", "mother of jesus": "Mary", "virgin mary": "Mary", "pontius pilate": "Pilate",
    "abram": "Abraham", "sarai": "Sarah", "israel (jacob)": "Jacob", "king david": "David", "king solomon": "Solomon", "king saul": "Saul", "the woman": "Woman", "narrator": "" };
  var NT = 39;   // books from Matthew on: "the Lord" in a Gospel is Jesus
  function canon(name, bookIdx) {
    var n = String(name || "").replace(/\s+/g, " ").trim(); if (!n) return "";
    var l = n.toLowerCase().replace(/[.:]+$/, "");
    if ((l === "lord" || l === "the lord") && bookIdx >= NT && bookIdx <= 42) return "Jesus";
    if (Object.prototype.hasOwnProperty.call(ALIAS, l)) return ALIAS[l];
    for (var c in CAST) if (c.toLowerCase() === l) return c;
    return n.length > 40 ? n.slice(0, 40) : n;
  }

  /* ---------- the cast: one voice per character for the whole Bible ---------- */
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  var GOOD_K = { f: ["af_bella", "af_nicole", "bf_emma", "af_aoede", "af_kore", "af_sarah", "af_nova", "af_sky", "bf_isabella", "af_alloy", "af_jessica", "af_river", "bf_alice", "bf_lily"],
    m: ["am_fenrir", "am_michael", "am_puck", "bm_george", "bm_fable", "bm_lewis", "am_echo", "am_eric", "am_liam", "am_onyx", "bm_daniel", "am_adam", "am_santa"] };
  function narratorK() { var BV = window.BibleyVoice; return BV ? BV.prefs().voice : "af_heart"; }
  // who: {g, age} from the AI or the cast; used: Set of voices already speaking in this chapter (kept apart when possible)
  function assign(name, info, used) {
    var p = prefs(), saved = p.cast[name], fixed = CAST[name];
    var g = (saved && saved.g) || (fixed && fixed.g) || (info && /^(m|f|group)$/.test(info.g) ? info.g : "m");
    var age = (saved && saved.age) || (fixed && fixed.age) || (info && info.age) || "adult";
    if (g === "group" && /sister|women|woman|daughter|maid|mother|widow/i.test(name)) g = "f";
    var gk = g === "f" ? "f" : "m";
    var pick = function (pool, avoid) { var start = hash(name) % pool.length; for (var i = 0; i < pool.length; i++) { var v = pool[(start + i) % pool.length]; if (!avoid(v)) return v; } return pool[start]; };
    var nk = narratorK(), nGem = p.narr;
    // God's and Jesus' voices are kept for them; two people in one chapter never share a voice unless the reader chose it
    var RES_K = { bm_george: name !== "God" && name !== "Job" && name !== "Pilate", am_michael: name !== "Jesus" }, RES_G = { Alnilam: name !== "God", Iapetus: name !== "Jesus" };
    var k = (saved && saved.k) || (fixed && fixed.k);
    if (!k || ((k === nk || RES_K[k] || (used && used.has("k:" + k))) && !(saved && saved.k && !saved.auto))) k = pick(GOOD_K[gk], function (v) { return v === nk || RES_K[v] || (used && used.has("k:" + v)); });
    var gm = (saved && saved.gm) || (fixed && fixed.gm);
    if (!gm || ((gm === nGem || RES_G[gm] || (used && used.has("g:" + gm))) && !(saved && saved.gm && !saved.auto))) gm = pick(GEM.filter(function (v) { return v[1] === gk; }).map(function (v) { return v[0]; }), function (v) { return v === nGem || RES_G[v] || (used && used.has("g:" + v)); });
    var pr = fixed ? { p: fixed.p, r: fixed.r } : { p: (g === "f" ? 1.12 : 0.9) + ((hash(name + "p") % 9) - 4) * 0.025, r: 1 + ((hash(name + "r") % 5) - 2) * 0.02 };
    if (!fixed && age === "child") pr.p += 0.25; if (!fixed && age === "old") { pr.p -= 0.06; pr.r -= 0.05; }
    if (!saved && !fixed) setCast(name, { g: g, age: age, k: k, gm: gm, auto: 1 });   // a new character keeps this voice everywhere
    var orp = ORPH[gk][hash(name) % 3];
    return { name: name, g: g, age: age, k: k, gm: gm, st: (fixed && fixed.st) || (g === "group" ? "a crowd calling out together" : ""), p: pr.p, r: pr.r, orp: orp, d: saved && saved.d };
  }
  function narrator() { var p = prefs(); return { name: "Narrator", g: "", k: narratorK(), gm: p.narr, st: "", p: 1, r: 1, orp: GEM_BY[p.narr] && GEM_BY[p.narr][1] === "f" ? "hannah" : "troy", d: load().devNarr || "", narrator: true }; }
  var COLORS = ["#c97b63", "#6f9fcf", "#7fb58a", "#b38fcf", "#d0a24f", "#5fb3ad", "#cf7f9f", "#8fa0c9", "#a8b765", "#c98f5f"];
  function colorOf(name) { if (!name || name === "Narrator") return "var(--ink-faint)"; if (name === "God") return "#d4b36a"; if (name === "Jesus") return "#d9675f"; return COLORS[hash(name) % COLORS.length]; }

  /* ---------- storage of who-speaks parts ---------- */
  var idb = null;
  function db() {
    if (idb) return idb;
    idb = new Promise(function (res) {
      try { var r = indexedDB.open("bibley-drama", 1); r.onupgradeneeded = function () { r.result.createObjectStore("parts"); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { res(null); }; } catch (e) { res(null); }
    });
    return idb;
  }
  function getParts(key) {
    return db().then(function (d) {
      if (!d) { try { return JSON.parse(localStorage.getItem("bibley_drama_parts_" + key) || "null"); } catch (e) { return null; } }
      return new Promise(function (res) { try { var q = d.transaction("parts").objectStore("parts").get(key); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); }; } catch (e) { res(null); } });
    });
  }
  function putParts(key, val) {
    return db().then(function (d) {
      if (!d) { try { localStorage.setItem("bibley_drama_parts_" + key, JSON.stringify(val)); } catch (e) {} return; }
      return new Promise(function (res) { try { var t = d.transaction("parts", "readwrite"); t.objectStore("parts").put(val, key); t.oncomplete = res; t.onerror = res; } catch (e) { res(); } });
    });
  }
  function clearParts() {
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf("bibley_drama_parts_") === 0) localStorage.removeItem(k); }); } catch (e) {}
    return db().then(function (d) { if (!d) return; return new Promise(function (res) { try { var t = d.transaction("parts", "readwrite"); t.objectStore("parts").clear(); t.oncomplete = res; t.onerror = res; } catch (e) { res(); } }); });
  }
  function partsKey(version, bookIdx, chapter) { return "v" + ATTR_VER + "/" + version + "/" + C.BOOKS[bookIdx][0] + "/" + chapter; }

  /* ---------- asking the AI who speaks ---------- */
  var SYS = "You mark who speaks in a Bible chapter for a dramatized audio Bible. Reply with strict JSON only, no prose, no code fences.\n" +
    "For every verse that contains direct speech (words someone says, asks, prays, sings, shouts or writes as a quotation, including God), list each spoken passage copied EXACTLY from the verse text (same words, same spelling, without the surrounding quotation marks), in order, with its speaker. Everything else is narration: do not list it. Leave out verses with no direct speech. Translations without quotation marks (like the KJV) still have speech: it usually follows \"said,\" or \"saying,\".\n" +
    "Speaker names: one consistent canonical English name per person across the whole Bible. Use \"God\" for God, the LORD, Yahweh, the Lord GOD, the Father and a voice from heaven; \"Jesus\" for Jesus (also \"the Lord\" in the Gospels); \"Angel of the LORD\" for that angel; otherwise the common name (Moses, Pharaoh, Peter, Martha, Paul). Marys: \"Mary\" is the mother of Jesus, \"Mary of Bethany\" is Martha's sister, \"Mary Magdalene\" only for Mary from Magdala. Unnamed people get a short role (\"Servant girl\", \"Centurion\"); groups speaking together get the group (\"Crowd\", \"Disciples\", \"Israelites\", \"Pharisees\").\n" +
    "When the speaker changes inside a verse, work out from the conversation who is speaking: in \"God called to him out of the bush, and said, 'Moses! Moses!' He said, 'Here I am.'\" the first words are God's and \"Here I am.\" is Moses' answer. A person who is addressed by name is never the one speaking those words.\n" +
    "In poetry, prophecy and letters written in the first person, the author speaks those words (David or the psalm's author, Solomon, Isaiah, Paul...); quoted words of God inside them are \"God\".\n" +
    "Format: {\"characters\":{\"Name\":{\"gender\":\"male|female|group\",\"age\":\"child|young|adult|old\"}},\"verses\":[{\"v\":4,\"q\":[[\"Speaker\",\"exact spoken words\"],[\"Speaker\",\"more words\"]]}]}";
  function parseJSON(t) {
    t = String(t || "").replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "");
    var a = t.indexOf("{"), b = t.lastIndexOf("}"); if (a < 0 || b <= a) return null;
    var src = t.slice(a, b + 1), j = null;
    try { j = JSON.parse(src); } catch (e) { try { j = JSON.parse(src.replace(/,\s*([}\]])/g, "$1").replace(/[\u201c\u201d]/g, '"')); } catch (e2) { j = null; } }   // trailing commas / curly quotes as JSON quotes
    return j && typeof j === "object" ? j : null;
  }
  function post(body, ms, signal) {
    var ctl = new AbortController(), kill = setTimeout(function () { ctl.abort(); }, ms || 40000);
    if (signal) signal.addEventListener("abort", function () { ctl.abort(); });
    return fetch(PROXY, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal, cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("proxy " + r.status); return r.json(); })
      .then(function (j) { clearTimeout(kill); var m = j && j.choices && j.choices[0] && j.choices[0].message; return { text: (m && m.content) || "", model: (j && j.model) || "" }; },
        function (e) { clearTimeout(kill); throw e; });
  }
  function askBatch(bookName, chapter, vname, verses, signal) {
    var user = bookName + " " + chapter + " (" + vname + "), verses " + verses[0].verse + "-" + verses[verses.length - 1].verse + ":\n" +
      verses.map(function (v) { return v.verse + "| " + String(v.text).replace(/\s+/g, " ").trim(); }).join("\n");
    var msgs = [{ role: "system", content: SYS }, { role: "user", content: user }];
    var once = function (provider, ms) { return post({ messages: msgs, stream: false, provider: provider, max_tokens: 2000, mode: "drama" }, ms, signal).then(function (r) { var j = parseJSON(r.text); if (!j || !Array.isArray(j.verses)) throw new Error("bad json"); j._model = r.model; return j; }); };
    // Gemini is the most accurate here; if it hasn't answered in 7 s (or fails), Groq is asked too and the first good answer wins
    return new Promise(function (res, rej) {
      var done = false, fails = 0, groqOn = false;
      var win = function (j) { if (!done) { done = true; clearTimeout(t); res(j); } };
      var lose = function (e) { if (++fails >= (groqOn ? 2 : 1)) { if (!groqOn) startGroq(); else if (!done) { done = true; rej(e); } } };
      var startGroq = function () { if (groqOn || done) return; groqOn = true; once("groq", 30000).then(win, lose); };
      var t = setTimeout(startGroq, 7000);
      once("gemini", 35000).then(win, lose);
    });
  }
  // The chapter is asked in pieces, the piece where reading starts first (8 verses, so the first words come quickly), then the rest
  // in 16-verse pieces, three at a time. -> {chunks: [{lo, hi, p: Promise<parts of those verses>}], whole: Promise<parts of the chapter>}
  function askAI(info, verses, signal, from) {
    from = Math.max(0, Math.min(verses.length - 1, from | 0));
    var ranges = [], i, first = Math.min(verses.length, from + 8);
    ranges.push([from, first]);
    for (i = first; i < verses.length; i += BATCH) ranges.push([i, Math.min(verses.length, i + BATCH)]);
    for (i = 0; i < from; i += BATCH) ranges.push([i, Math.min(from, i + BATCH)]);
    var chunks = ranges.map(function (r) { var c = { lo: r[0], hi: r[1] }; c.p = new Promise(function (res) { c.res = res; }); return c; });
    var next = 0;
    var worker = function () {
      if (next >= chunks.length) return Promise.resolve();
      var c = chunks[next++], b = verses.slice(c.lo, c.hi);
      return askBatch(info.book, info.chapter, info.vname, b, signal).then(function (j) {
        var out = { characters: j.characters && typeof j.characters === "object" ? j.characters : {}, verses: [], model: j._model || "" };
        j.verses.forEach(function (v) { if (v && v.v != null && Array.isArray(v.q)) out.verses.push({ v: Number(v.v), q: v.q.filter(function (x) { return Array.isArray(x) && x.length >= 2; }) }); });
        c.done = true; c.res(out); return worker();
      }, function () {   // this piece only: quotation marks instead (and the chapter isn't saved, so it's asked again next time)
        var l = localParts(b, info.bookIdx); l.local = true; c.done = true; c.res(l); return worker();
      });
    };
    for (var k = 0; k < Math.min(3, chunks.length); k++) worker();
    var whole = Promise.all(chunks.map(function (c) { return c.p; })).then(function (list) {
      var out = { characters: {}, verses: [], src: "ai", models: [] };
      list.forEach(function (x) {
        Object.keys(x.characters || {}).forEach(function (n) { out.characters[n] = x.characters[n]; });
        out.verses = out.verses.concat(x.verses || []);
        if (x.local) out.partial = true; else if (x.model && out.models.indexOf(x.model) < 0) out.models.push(x.model);
      });
      if (!out.models.length) { out.src = "local"; throw Object.assign(new Error("AI unavailable"), { parts: out }); }
      return out;
    });
    return { chunks: chunks, whole: whole };
  }

  /* ---------- lining the spoken words up with the verse text ---------- */
  function norm(s) {   // lower-case, plain quotes/dashes, one space; idx maps each normalized char back to the original
    var out = "", idx = [], prevSpace = true;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (/[\u2018\u2019\u02bc`]/.test(ch)) ch = "'"; else if (/[\u201c\u201d\u00ab\u00bb]/.test(ch)) ch = '"'; else if (/[\u2013\u2014]/.test(ch)) ch = "-";
      if (/\s/.test(ch)) { if (prevSpace) continue; ch = " "; prevSpace = true; } else prevSpace = false;
      out += ch.toLowerCase(); idx.push(i);
    }
    return { s: out, idx: idx };
  }
  var hasWord = function (t) { return /[A-Za-z0-9\u00c0-\u024f]/.test(t); };
  // -> [{sp: name|"" (narrator), text}]
  function align(text, quotes) {
    var T = String(text || ""), N = norm(T), pos = 0, segs = [];
    var push = function (sp, a, b) { var t = T.slice(a, b).replace(/\s+/g, " ").trim(); if (!t || !hasWord(t)) return; var last = segs[segs.length - 1]; if (last && last.sp === sp) last.text += " " + t; else segs.push({ sp: sp, text: t }); };
    (quotes || []).forEach(function (q) {
      var sp = q[0], qt = norm(String(q[1] || "").replace(/^[\s"'\u201c\u201d\u2018\u2019]+|[\s"'\u201c\u201d\u2018\u2019]+$/g, "")).s;
      if (!qt || !sp) return;
      var at = N.s.indexOf(qt, pos), end = at + qt.length;
      if (at < 0) {   // not word for word: anchor on its first and last few words
        var head = qt.slice(0, Math.min(24, qt.length)), tail = qt.slice(-Math.min(24, qt.length));
        var h = N.s.indexOf(head, pos); if (h < 0) return;
        var t = N.s.indexOf(tail, h); if (t < 0 || t + tail.length - h > qt.length * 1.6 + 20) return;
        at = h; end = t + tail.length;
      }
      var a = N.idx[at], b = end - 1 < N.idx.length ? N.idx[end - 1] + 1 : T.length;
      push("", N.idx[pos] != null ? N.idx[pos] : T.length, a); push(sp, a, b); pos = end;
    });
    push("", N.idx[pos] != null ? N.idx[pos] : T.length, T.length);
    return segs;
  }

  /* ---------- offline: a simple reading of quotation marks ---------- */
  var SAYS = "said|says|answered|asked|replied|cried|called|spoke|told|commanded|prayed|shouted|declared|saying|answering";
  var STOP = /^(And|Then|But|When|So|Now|He|She|They|It|The|This|That|There|Behold|Therefore|Truly|Verily|Again|Also|After|Yet|For|Jews|Some|Many|One|Others|All|His|Her|Their|Lord)$/;
  function guessSpeaker(before, bookIdx) {
    var b = before.slice(-160), m;
    if (/\b(the LORD|LORD God|the Lord GOD|God|Yahweh|Jehovah)\b[^"\u201c]{0,40}\b(said|says|spoke|called|answered|commanded)\b/.test(b)) return "God";
    if ((m = b.match(new RegExp("\\b([A-Z][a-z]+(?: [A-Z][a-z]+)?)[^.\"\\u201c]{0,24}\\b(" + SAYS + ")\\b[^\"\\u201c]{0,40}$")))) {
      var n = m[1].split(" ").filter(function (w) { return !STOP.test(w); }).join(" ");
      if (/^(Some|Many|Others|All|They|People|Multitude)$/.test(m[1].split(" ").pop())) return "Crowd";
      if (n && !STOP.test(n)) return canon(n, bookIdx); }
    if ((m = b.match(new RegExp("\\b(" + SAYS + ") ([A-Z][a-z]+)\\b")))) return canon(m[2], bookIdx);
    if (/\bshe\b[^"\u201c]{0,30}\b(said|says|answered|asked|cried)\b/i.test(b)) return "Woman";
    return "";
  }
  function localParts(verses, bookIdx) {
    var out = { characters: {}, verses: [], src: "local" }, last = "";
    verses.forEach(function (v) {
      var t = String(v.text || ""), re = /[\u201c"]([^\u201d"]{2,})[\u201d"]?/g, m, q = [], prev = 0;
      while ((m = re.exec(t))) {
        var sp = guessSpeaker(t.slice(0, m.index), bookIdx) || (prev === 0 && m.index < 3 ? last : "") || "Speaker";
        q.push([sp, m[1]]); last = sp; prev = re.lastIndex;
      }
      if (q.length) out.verses.push({ v: Number(v.verse), q: q });
    });
    return out;
  }

  /* ---------- the chapter's script ---------- */
  var current = null;   // {key, info, parts, script:[{verse, sp, text}], speakers:[names]}
  var session = {}, pending = {}, aiDownUntil = 0;   // parts made from quotation marks are kept for this session only; the AI is left alone 3 min after it fails
  // -> Promise<{chunks: [{lo, hi, p, done}], whole: Promise<parts>}>
  function partsFor(info, verses, signal, from) {
    var key = partsKey(info.version, info.bookIdx, info.chapter);
    var one = function (parts) { return { chunks: [{ lo: 0, hi: verses.length, p: Promise.resolve(parts), done: true }], whole: Promise.resolve(parts) }; };
    return getParts(key).then(function (hit) {
      if (hit && hit.verses) { hit.cached = true; return one(hit); }
      if (session[key] && (Date.now() < aiDownUntil || !navigator.onLine)) return one(session[key]);
      if (!navigator.onLine || Date.now() < aiDownUntil) { var l = localParts(verses, info.bookIdx); session[key] = l; return one(l); }
      if (pending[key]) return pending[key];   // already being asked (e.g. paused and played again): share it
      var a = askAI(info, verses, signal, from);
      pending[key] = a; a.whole.then(function () { delete pending[key]; }, function () { delete pending[key]; });
      a.whole = a.whole.then(function (p) { p.at = Date.now(); if (!p.partial) putParts(key, p); else session[key] = p; return p; },
        function (e) { if (signal && signal.aborted) throw e; aiDownUntil = Date.now() + 180000; console.warn("Bibley drama: AI unavailable, using quotation marks", e && e.message); session[key] = e.parts || localParts(verses, info.bookIdx); return session[key]; });
      a.whole.catch(function () {});
      return a;
    });
  }
  // add some verses to the chapter's script; their speakers join the cast (two people in a chapter never share a voice)
  function addScript(chap, verses, parts) {
    var info = chap.info, byV = {}, lines = [];
    (parts.verses || []).forEach(function (v) { byV[v.v] = (byV[v.v] || []).concat(v.q); });
    Object.keys(parts.characters || {}).forEach(function (n) { var c = parts.characters[n] || {}; chap.chars[canon(n, info.bookIdx)] = { g: /^f/i.test(c.gender) ? "f" : /^g/i.test(c.gender) ? "group" : "m", age: c.age }; });
    verses.forEach(function (v) {
      var q = (byV[Number(v.verse)] || []).map(function (x) { return [canon(x[0], info.bookIdx), x[1]]; });
      align(v.text, q).forEach(function (sg) {
        var line = { verse: v.verse, sp: sg.sp, text: sg.text }; lines.push(line); chap.script.push(line);
        if (sg.sp && chap.speakers.indexOf(sg.sp) < 0) { chap.speakers.push(sg.sp); var a = assign(sg.sp, chap.chars[sg.sp], chap.used); chap.cast[sg.sp] = a; chap.used.add("k:" + a.k); chap.used.add("g:" + a.gm); }
      });
    });
    if (parts.src === "local" || parts.local) chap.src = chap.src === "ai" ? "mixed" : "local"; else if (!chap.src) chap.src = "ai";
    if (parts.model && chap.models.indexOf(parts.model) < 0) chap.models.push(parts.model);
    (parts.models || []).forEach(function (m) { if (chap.models.indexOf(m) < 0) chap.models.push(m); });
    return lines;
  }
  /* ---------- studio voices (cloud) ---------- */
  var cloud = { missing: false, downUntil: 0, last: "" };
  function cloudOk() { return prefs().cloud && !cloud.missing && Date.now() > cloud.downUntil && navigator.onLine !== false; }
  function wavToFloat(buf) {
    var dv = new DataView(buf), sr = 24000, ch = 1, bits = 16, off = 0, len = buf.byteLength;
    var tag = function (o) { return String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3)); };
    if (len > 12 && tag(0) === "RIFF") {
      var p = 12; off = -1;
      while (p + 8 <= len) { var id = tag(p), sz = dv.getUint32(p + 4, true);
        if (id === "fmt ") { ch = dv.getUint16(p + 10, true) || 1; sr = dv.getUint32(p + 12, true) || 24000; bits = dv.getUint16(p + 22, true) || 16; }
        if (id === "data") { off = p + 8; len = Math.min(len, off + sz); break; }
        p += 8 + sz + (sz & 1); }
      if (off < 0) throw new Error("bad wav");
    }
    if (bits !== 16) throw new Error("wav " + bits + " bit");
    var n = Math.floor((len - off) / 2 / ch), out = new Float32Array(n);
    for (var i = 0; i < n; i++) out[i] = dv.getInt16(off + i * 2 * ch, true) / 32768;
    return { audio: out, sr: sr };
  }
  function cloudLine(text, who) {
    var sp = (window.BibleySettings && window.BibleySettings.ttsRate && window.BibleySettings.ttsRate()) || 0.95;
    var pace = sp < 0.85 ? "speaking slowly" : sp > 1.25 ? "speaking quickly" : sp > 1.05 ? "at a brisk pace" : "";
    var style = [who.st, pace].filter(Boolean).join(", ");
    var ctl = new AbortController(), kill = setTimeout(function () { ctl.abort(); }, 30000);
    return fetch(PROXY + "tts", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", signal: ctl.signal,
      body: JSON.stringify({ text: text, voice: who.gm, style: style, alt: who.orp, provider: "gemini" }) })
      .then(function (r) {
        clearTimeout(kill);
        if (r.status === 404) { cloud.missing = true; throw new Error("tts not on the proxy yet"); }
        if (!r.ok) throw new Error("tts " + r.status);
        cloud.last = r.headers.get("X-Bibley-TTS") || "cloud";
        return r.arrayBuffer();
      }).then(function (b) { if (b.byteLength < 200) throw new Error("tts empty"); return wavToFloat(b); }, function (e) { clearTimeout(kill); throw e; });
  }

  /* ---------- the device's voices ---------- */
  var FEM = /female|woman|samantha|victoria|karen|moira|tessa|fiona|zira|susan|serena|allison|ava|aria|jenny|libby|sonia|natasha|hazel|catherine|kate|joanna|salli|kimberly|ivy|emma|olivia|amy|nicole|ruth|veena|heera|google us english$|google uk english female|-f\d|\bf\d\b/i;
  var MAL = /\bmale|\bman\b|daniel|alex|fred|david|mark|guy|ryan|george|james|tom\b|aaron|arthur|rishi|oliver|thomas|matthew|justin|joey|brian|russell|lee\b|gordon|google uk english male|-m\d|\bm\d\b/i;
  function devVoices() { try { var vs = window.speechSynthesis ? speechSynthesis.getVoices() : []; var en = vs.filter(function (v) { return /^en/i.test(v.lang || ""); }); return en.length ? en : vs; } catch (e) { return []; } }
  function devGender(v) { var n = (v.name || "") + " " + (v.voiceURI || ""); return FEM.test(n) && !MAL.test(n.replace(/female/ig, "")) ? "f" : MAL.test(n) ? "m" : ""; }
  function devVoiceFor(who) {
    var vs = devVoices(); if (!vs.length) return null;
    if (who.d) { var hit = vs.filter(function (v) { return v.voiceURI === who.d || v.name === who.d; })[0]; if (hit) return hit; }
    var nar = window.BibleyVoice && window.BibleyVoice.bestDeviceVoice ? window.BibleyVoice.bestDeviceVoice() : null;
    if (who.narrator) return nar || vs[0];
    var g = who.g === "f" ? "f" : "m", pool = vs.filter(function (v) { return devGender(v) === g && v !== nar; });
    if (!pool.length) pool = vs.filter(function (v) { return v !== nar; });
    if (!pool.length) pool = vs;
    return pool[hash(who.name) % pool.length];
  }

  /* ---------- reading ---------- */
  var run = null, ui = { status: "", speaker: "", engine: "" };
  function engineNow() { var BV = window.BibleyVoice; if (cloudOk()) return "cloud"; if (BV && BV.useNatural && BV.useNatural()) return "kokoro"; return "device"; }
  function stop() { if (run) { run.alive = false; if (run.ctl) try { run.ctl.abort(); } catch (e) {} run = null; } setUi({ status: "", speaker: "" }); }
  function setUi(p) { Object.assign(ui, p); paintBar(); }
  // read(paneKey, {bookIdx, chapter, version, book}, verses, from, {alive(), onVerse(verse), onEnd(), onFail(err)})
  function read(paneKey, info, all, from, cb) {
    stop();
    var r = run = { alive: true, ctl: new AbortController() };
    var ok = function () { return r.alive && run === r && (!cb.alive || cb.alive()); };
    // 10.6: load Bibley Voice at the same time as finding who speaks, not after
    try { var BV0 = window.BibleyVoice; if (BV0 && engineNow() === "kokoro" && BV0.download) BV0.download().catch(function () {}); } catch (e) {}
    info = Object.assign({ vname: C.versionName ? C.versionName(info.version) : info.version }, info);
    from = Math.max(0, Math.min(all.length - 1, from | 0));
    var on = prefs().on;
    var chap = current = { key: partsKey(info.version, info.bookIdx, info.chapter), info: info, script: [], speakers: [], cast: {}, chars: {}, used: new Set(), src: on ? "" : "single", models: [], cached: false };
    setUi({ status: on ? "Finding who speaks\u2026" : "", speaker: "" });
    var plan = on ? partsFor(info, all, null, from) : Promise.resolve({ chunks: [{ lo: 0, hi: all.length, p: Promise.resolve({ verses: [], src: "single" }), done: true }], whole: Promise.resolve(null) });
    plan.then(function (pl) {
      if (!ok()) return;
      // past 60% of the chapter, the next chapter's speakers are worked out (only when keep-playing is on)
      var fetched = false, onVerse = function (v) {
        if (cb.onVerse) cb.onVerse(v);
        if (!fetched && prefs().cont) { var j = -1; all.forEach(function (x, n) { if (String(x.verse) === String(v)) j = n; }); if (j >= all.length * 0.6) { fetched = true; prefetchNext(info); } }
      };
      var seq = pl.chunks.filter(function (c) { return c.hi > from; }).sort(function (a, b) { return a.lo - b.lo; });
      var step = function (i) {
        if (!ok()) return;
        if (i >= seq.length) { if (cb.onEnd) cb.onEnd(); return; }
        if (!seq[i].done) setUi({ status: "Finding who speaks\u2026" });
        // 10.6: never wait on the AI to start: if the first verses' speakers aren't back in 1.2 s, read them with the quick
        // quotation-mark split (not saved) and let the AI's answer voice the rest of the chapter
        var pr = seq[i].p;
        if (i === 0 && !seq[i].done) pr = Promise.race([pr, new Promise(function (res) { setTimeout(function () {
          var lp = localParts(all.slice(Math.max(seq[i].lo, from), seq[i].hi), info.bookIdx); lp.local = true; res(lp); }, 1200); })]);
        pr.then(function (parts) {
          if (!ok()) return;
          if (parts && parts.cached) chap.cached = true;
          var lines = addScript(chap, all.slice(Math.max(seq[i].lo, from), seq[i].hi), parts || {});
          setUi({ status: "" });
          play(lines, chap.cast, { onVerse: onVerse, onEnd: function () { step(i + 1); }, onFail: cb.onFail }, r, ok);
        });
      };
      step(0);
      pl.whole.then(function (full) {   // the whole chapter's cast, for the Voices sheet
        if (!full || current !== chap) return;
        var rest = all.filter(function (v, j) { return j < from; });
        var tmp = { info: info, script: [], speakers: chap.speakers.slice(), cast: chap.cast, chars: chap.chars, used: chap.used, src: chap.src, models: chap.models };
        addScript(tmp, rest.concat(all.slice(from)), full);
        chap.speakers = tmp.speakers; chap.src = full.src === "local" ? "local" : full.partial ? "mixed" : "ai"; chap.full = tmp.script;
      }, function () {});
    }, function (e) { if (!ok()) return; setUi({ status: "" }); if (cb.onFail) cb.onFail(e); });
    return r;
  }
  function whoOf(line, cast) { return line.sp ? cast[line.sp] || assign(line.sp, null) : narrator(); }
  function play(lines, cast, cb, r, ok, engine) {
    if (!lines.length) { if (cb.onEnd) cb.onEnd(); return; }
    engine = engine || (r && r.engine) || engineNow(); var BV = window.BibleyVoice;
    setUi({ engine: engine });
    var mark = function (line) { if (!ok()) return; setUi({ speaker: line.sp || "Narrator" }); if (cb.onVerse) cb.onVerse(line.verse); };
    if (engine === "device") return playDevice(lines, cast, cb, ok, mark);
    var items = lines.map(function (line) {
      var who = whoOf(line, cast);
      var it = { text: line.text, verse: line.verse, sp: line.sp, voice: who.k };
      if (engine === "cloud") it.make = function () {
        if (!cloudOk()) return BV.make(line.text, who.k);
        return cloudLine(line.text, who).catch(function (e) {
          if (!cloud.missing) cloud.downUntil = Date.now() + 10 * 60 * 1000;
          console.warn("Bibley drama: studio voices unavailable", e && e.message);
          setUi({ engine: BV && BV.useNatural && BV.useNatural() ? "kokoro" : "device" });
          if (BV && BV.useNatural && BV.useNatural()) return BV.make(line.text, who.k);
          throw e;
        });
      };
      return it;
    });
    if (!BV) return playDevice(lines, cast, cb, ok, mark);
    if (engine === "kokoro" && BV.state().state !== "ready") BV.showPill(BV.state().cached ? "Getting Bibley Voice ready\u2026" : "Downloading Bibley Voice 0%", function () { if (!ok()) return; BV.stop(); BV.hidePill(); playDevice(lines, cast, cb, ok, mark); });
    BV.read(items, { ahead: engine === "cloud" ? 3 : 2, kokoro: engine !== "cloud",
      onItem: function (it, i) { BV.hidePill(); mark(lines[i]); },
      onEnd: function () { if (ok() && cb.onEnd) cb.onEnd(); },
      onFail: function (e, i) { if (!ok()) return; BV.hidePill(); console.warn("Bibley drama:", e && e.message); if (r) r.engine = "device"; playDevice(lines.slice(i || 0), cast, cb, ok, mark); } });
  }
  function playDevice(lines, cast, cb, ok, mark) {
    if (!window.speechSynthesis) { if (cb.onFail) cb.onFail(new Error("no speech")); return; }
    setUi({ engine: "device" });
    var base = (window.BibleySettings && window.BibleySettings.ttsRate && window.BibleySettings.ttsRate()) || 0.95, tok = {};
    run && (run.dev = tok);
    var k = 0, dog = 0;
    var next = function () {
      clearTimeout(dog);
      if (!ok() || (run && run.dev !== tok)) return;
      if (k >= lines.length) { if (cb.onEnd) cb.onEnd(); return; }
      var line = lines[k++], who = whoOf(line, cast), u = new SpeechSynthesisUtterance(line.text), v = devVoiceFor(who);
      if (v) { try { u.voice = v; u.lang = v.lang || "en-US"; } catch (e) {} }
      u.pitch = Math.max(0.1, Math.min(2, who.p || 1)); u.rate = Math.max(0.5, Math.min(2, base * (who.r || 1)));
      var done = false, fin = function () { if (done) return; done = true; next(); };
      u.onstart = function () { mark(line); }; u.onend = fin; u.onerror = function (e) { if (e && (e.error === "interrupted" || e.error === "canceled")) return; fin(); };
      // some engines never send "end": move on after the time the line should take, plus a margin
      dog = setTimeout(function () { if (!done && ok()) { try { speechSynthesis.cancel(); } catch (e) {} fin(); } }, (line.text.length / (14 * u.rate)) * 1000 * 2 + 4000);
      if (k === 1) mark(line);
      speechSynthesis.speak(u);
    };
    next();
  }
  // the next chapter's speakers are worked out while this one plays, so it starts at once
  function prefetchNext(info) {
    if (!prefs().on || !navigator.onLine) return;
    var t = nextTarget(info); if (!t) return;
    var key = partsKey(info.version, t.bookIdx, t.chapter);
    setTimeout(function () {
      getParts(key).then(function (hit) {
        if (hit || !C.getChapter) return;
        return C.getChapter(info.version, t.bookIdx, t.chapter).then(function (vs) {
          if (!vs || !vs.length) return;
          var i2 = { bookIdx: t.bookIdx, chapter: t.chapter, version: info.version, book: C.BOOKS[t.bookIdx][1], vname: info.vname };
          if (Date.now() < aiDownUntil) return;
          return partsFor(i2, vs, null, 0).then(function (pl) { return pl.whole; });   // saved by partsFor when complete
        });
      }).catch(function () {});
    }, 500);
  }
  // where "keep playing" goes after this chapter: the next reading in today's plan, else the next chapter
  function nextTarget(info) {
    try {
      var FX = window.BibleyFX, st = FX && FX.plans && FX.plans.state();
      if (st && st.today && st.today.length) {
        var i = -1; st.today.forEach(function (x, j) { if (x[0] === info.bookIdx && x[1] === info.chapter) i = j; });
        if (i >= 0 && i < st.today.length - 1) return { bookIdx: st.today[i + 1][0], chapter: st.today[i + 1][1], plan: true };
      }
    } catch (e) {}
    var B = C.BOOKS; if (info.chapter < B[info.bookIdx][2]) return { bookIdx: info.bookIdx, chapter: info.chapter + 1 };
    if (info.bookIdx < B.length - 1) return { bookIdx: info.bookIdx + 1, chapter: 1 };
    return null;
  }

  /* ---------- player bar (in the reader) ---------- */
  var SV = function (d) { return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>"; };
  var IC = { play: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>',
    prev: SV('<path d="M6.5 5.5v13"/><path d="M18 6l-8.5 6 8.5 6z" fill="currentColor"/>'), next: SV('<path d="M17.5 5.5v13"/><path d="M6 6l8.5 6L6 18z" fill="currentColor"/>'),
    voices: SV('<circle cx="8.5" cy="8.5" r="3"/><path d="M3.5 19c.5-3 2.5-4.6 5-4.6s4.5 1.6 5 4.6"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M15 14.6c2.6-.3 4.8 1.2 5.5 4.4"/>'),
    close: SV('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
    drama: SV('<path d="M4 5.5h9v5.5a4.5 4.5 0 0 1-9 0z"/><path d="M11 9.5h9V15a4.5 4.5 0 0 1-9 0"/><path d="M6.5 9h.1M10.5 9h.1M14 13h.1M17.5 13h.1"/>'),
    listen: SV('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>') };
  var SPEEDS = [[0.75, "0.75\u00d7"], [0.95, "1\u00d7"], [1.15, "1.25\u00d7"], [1.35, "1.5\u00d7"]];
  var bar = null, tts = { state: "stopped", pane: "a", idx: 0, n: 0, book: "", chapter: 0 };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function speedNow() { var r = (window.BibleySettings && window.BibleySettings.ttsRate && window.BibleySettings.ttsRate()) || 0.95, best = SPEEDS[1]; SPEEDS.forEach(function (s) { if (Math.abs(s[0] - r) < Math.abs(best[0] - r)) best = s; }); return best; }
  function setSpeed(v) {
    try { var s = JSON.parse(localStorage.getItem("bibley_settings_v2") || "{}"); s.tts = v; localStorage.setItem("bibley_settings_v2", JSON.stringify(s)); } catch (e) {}
    try { if (window.BibleySettings && window.BibleySettings.apply) window.BibleySettings.apply(); } catch (e) {}
  }
  function ensureBar() {
    if (bar && bar.isConnected) return bar;
    var pane = document.querySelector('.pane[data-pane="a"]'), pager = pane && pane.querySelector(".pager"); if (!pane) return null;
    bar = document.createElement("div"); bar.className = "bd-bar"; bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Audio Bible player"); bar.hidden = true;
    bar.innerHTML = '<div class="bd-prog"><i></i></div><div class="bd-row1"><span class="bd-who"><i class="bd-dot"></i><b class="bd-name">Narrator</b></span><span class="bd-ref"></span><span class="bd-eng"></span></div>' +
      '<div class="bd-row2"><button type="button" class="bd-b" data-bd="voices" aria-label="Voices">' + IC.voices + '</button><button type="button" class="bd-b" data-bd="prev" aria-label="Previous verse">' + IC.prev + '</button>' +
      '<button type="button" class="bd-b bd-play" data-bd="play" aria-label="Play">' + IC.play + '</button><button type="button" class="bd-b" data-bd="next" aria-label="Next verse">' + IC.next + '</button>' +
      '<button type="button" class="bd-b bd-speed" data-bd="speed" aria-label="Speed">1\u00d7</button><button type="button" class="bd-b bd-dr" data-bd="drama" aria-pressed="true" aria-label="Dramatized">' + IC.drama + '</button>' +
      '<button type="button" class="bd-b" data-bd="close" aria-label="Stop reading">' + IC.close + "</button></div>";
    pane.insertBefore(bar, pager || null);
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("[data-bd]"); if (!b) return; var a = b.dataset.bd, T = C.tts; if (!T) return;
      if (a === "play") { if (tts.state === "playing") T.pause(); else if (tts.state === "paused") { if (!T.resume()) T.speak("a", tts.idx); } else T.speak("a", 0); }
      if (a === "prev") T.seek(Math.max(0, tts.idx - 1));
      if (a === "next") T.seek(tts.idx + 1);
      if (a === "speed") { var cur = speedNow(), i = SPEEDS.indexOf(cur), nx = SPEEDS[(i + 1) % SPEEDS.length]; setSpeed(nx[0]); if (tts.state === "playing") T.seek(tts.idx); paintBar(); }
      if (a === "drama") { setPrefs({ on: !prefs().on }); toast(prefs().on ? "Dramatized: a voice for each character" : "Single narrator"); if (tts.state === "playing") T.seek(tts.idx); }
      if (a === "voices") openVoices();
      if (a === "close") { T.stop(); hideBar(); }
    });
    return bar;
  }
  function hideBar() { if (bar) bar.hidden = true; document.documentElement.classList.remove("bd-on"); }
  var ENG = { cloud: "Studio voices", kokoro: "Bibley Voice", device: "Device voice" };
  function paintBar() {
    if (!bar || bar.hidden) return;
    var p = prefs(), playing = tts.state === "playing", pb = bar.querySelector(".bd-play");
    pb.innerHTML = playing ? IC.pause : IC.play; pb.setAttribute("aria-label", playing ? "Pause" : "Play");
    var name = ui.status ? "" : (p.on ? (ui.speaker || "Narrator") : "Narrator");
    bar.querySelector(".bd-name").textContent = ui.status || name;
    bar.querySelector(".bd-dot").style.background = ui.status ? "var(--gold)" : colorOf(name);
    bar.querySelector(".bd-dot").classList.toggle("bd-wait", !!ui.status);
    bar.querySelector(".bd-ref").textContent = tts.book ? tts.book + " " + tts.chapter + ":" + (tts.verse || tts.idx + 1) : "";
    bar.querySelector(".bd-eng").textContent = ENG[ui.engine || engineNow()] || "";
    bar.querySelector(".bd-speed").textContent = speedNow()[1];
    var dr = bar.querySelector(".bd-dr"); dr.classList.toggle("on", p.on); dr.setAttribute("aria-pressed", p.on ? "true" : "false"); dr.title = p.on ? "Dramatized (tap for one narrator)" : "One narrator (tap for dramatized)";
    bar.querySelector(".bd-prog i").style.width = (tts.n ? Math.round(100 * (tts.idx + 1) / tts.n) : 0) + "%";
  }
  document.addEventListener("bibley:tts", function (e) {
    var d = e.detail || {}; if (d.pane && d.pane !== "a") return;
    tts.state = d.state; tts.idx = d.idx || 0; tts.n = (d.verses || []).length; tts.book = d.book; tts.chapter = d.chapter;
    try { var vs = C.paneVerses("a"); tts.verse = vs && vs[tts.idx] ? vs[tts.idx].verse : tts.idx + 1; } catch (x) {}
    if (d.state === "playing" || d.state === "paused") { var b = ensureBar(); if (b) { b.hidden = false; document.documentElement.classList.add("bd-on"); } }
    if (d.state === "stopped" && !autoNext) { setUi({ speaker: "", status: "" }); }
    paintBar();
  });
  var autoNext = false;
  // index.html asks this at the end of a chapter: carry on into the next one?
  function continueAfter(info, go) {
    if (!prefs().cont) return false;
    var t = nextTarget(info); if (!t) return false;
    autoNext = true; setTimeout(function () { autoNext = false; }, 4000);
    go(t); return true;
  }
  // Listen button in the chapter heading
  document.addEventListener("bibley:chapter", function (e) {
    var d = e.detail || {}; if (d.pane !== "a") return;
    var head = document.querySelector('.pane[data-pane="a"] .chapter-heading .right'); if (!head || head.querySelector(".bd-listen")) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "bd-listen"; b.innerHTML = IC.listen + "<span>Listen</span>"; b.setAttribute("aria-label", "Listen to this chapter");
    b.onclick = function () { if (C.tts) C.tts.speak("a", 0); };
    head.insertBefore(b, head.firstChild);
    if (tts.state === "stopped" && !autoNext) hideBar();
  });
  function toast(t) { try { window.BibleyFX && window.BibleyFX.ui && window.BibleyFX.ui.toast(t); } catch (e) {} }

  /* ---------- Voices sheet ---------- */
  var SAMPLE = { "Narrator": "In the beginning, God created the heavens and the earth.", "God": "I AM WHO I AM. Be still, and know that I am God.", "Jesus": "Come to me, all you who labor and are heavily burdened, and I will give you rest.",
    "Moses": "Who am I, that I should go to Pharaoh?", "David": "The LORD is my shepherd; I shall lack nothing.", "Paul": "Grace to you and peace from God our Father.", "Peter": "You are the Christ, the Son of the living God.",
    "Mary": "My soul magnifies the Lord.", "Martha": "Lord, if you would have been here, my brother wouldn't have died.", "Crowd": "Hosanna! Blessed is he who comes in the name of the Lord!" };
  function sampleText(name) {
    if (current && name !== "Narrator") { var l = (current.full || current.script).filter(function (s) { return s.sp === name; })[0]; if (l) return l.text.length > 180 ? l.text.slice(0, 180).replace(/\s\S*$/, "") + "." : l.text; }
    return SAMPLE[name] || "Peace be with you. This is the voice of " + name + ".";
  }
  var sampling = null;
  function sample(name, btn) {
    var T = C.tts; if (T && T.state && T.state().playing) T.pause();
    var BV = window.BibleyVoice, who = name === "Narrator" ? narrator() : (current && current.cast[name]) || assign(name, null), text = sampleText(name), eng = engineNow();
    var done = function () { if (btn) { btn.textContent = "Play"; btn.classList.remove("on"); } sampling = null; };
    if (sampling) { try { BV && BV.stop(); speechSynthesis.cancel(); } catch (e) {} var was = sampling; done(); if (was === btn) return; }
    sampling = btn; if (btn) { btn.textContent = "Stop"; btn.classList.add("on"); }
    if (eng === "device" || !BV) { try { var u = new SpeechSynthesisUtterance(text), v = devVoiceFor(who); if (v) u.voice = v; u.pitch = who.p || 1; u.rate = ((window.BibleySettings && window.BibleySettings.ttsRate()) || 0.95) * (who.r || 1); u.onend = done; u.onerror = done; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { done(); } return; }
    var item = { text: text, voice: who.k };
    if (eng === "cloud") item.make = function () { return cloudLine(text, who).catch(function (e) { if (!cloud.missing) cloud.downUntil = Date.now() + 600000; return BV.useNatural() ? BV.make(text, who.k) : Promise.reject(e); }); };
    BV.read([item], { kokoro: eng !== "cloud", onEnd: done, onFail: function () { done(); toast("Couldn't play that voice right now"); } });
  }
  function voiceOptions(eng, sel, g) {
    if (eng === "cloud") return GEM.map(function (v) { return '<option value="' + v[0] + '"' + (v[0] === sel ? " selected" : "") + ">" + v[0] + " \u00b7 " + (v[1] === "f" ? "female" : "male") + ", " + v[2].toLowerCase() + "</option>"; }).join("");
    if (eng === "kokoro") return kokoroList().map(function (v) { return '<option value="' + v[0] + '"' + (v[0] === sel ? " selected" : "") + ">" + kName(v[0]) + " \u00b7 " + (v[1] === "f" ? "female" : "male") + ", " + (v[2] === "GB" ? "British" : "American") + "</option>"; }).join("");
    var vs = devVoices(); return '<option value="">Automatic</option>' + vs.map(function (v) { return '<option value="' + esc(v.voiceURI) + '"' + (v.voiceURI === sel ? " selected" : "") + ">" + esc(v.name) + "</option>"; }).join("");
  }
  function castRow(name, who, eng) {
    var sel = eng === "cloud" ? who.gm : eng === "kokoro" ? who.k : (who.d || "");
    var g = who.narrator ? "Narration" : who.g === "f" ? "Female" : who.g === "group" ? "Group" : "Male";
    return '<div class="bd-cast" data-name="' + esc(name) + '"><i class="bd-dot" style="background:' + colorOf(name) + '"></i><span class="bd-cn"><b>' + esc(name) + "</b><small>" + g + (who.age && !who.narrator && who.age !== "adult" ? " \u00b7 " + esc(who.age) : "") + "</small></span>" +
      '<select class="bd-sel" aria-label="Voice for ' + esc(name) + '">' + voiceOptions(eng, sel, who.g) + '</select><button type="button" class="bd-sample">Play</button></div>';
  }
  function openVoices() {
    var FX = window.BibleyFX; if (!FX || !FX.ui) return;
    FX.ui.openSheet("voices", "Voices", function (body) { renderVoices(body); });
  }
  function renderVoices(body) {
    var p = prefs(), eng = engineNow(), BV = window.BibleyVoice;
    var engNote = eng === "cloud" ? "Studio voices (online). If they can't be reached, Bibley Voice or your device's voice carries on." :
      eng === "kokoro" ? "Bibley Voice, made on your phone. Each character has their own Kokoro voice." : "Your device's voices, with a different voice, pitch and pace for each character.";
    if (p.cloud && cloud.missing) engNote = "Studio voices aren't switched on on Bibley's server yet, so " + (BV && BV.useNatural() ? "Bibley Voice" : "your device's voice") + " is reading.";
    var html = '<div class="bd-sheet"><div class="bd-swrow"><span><b>Dramatized</b><small>A voice for each character. Off: one narrator reads everything.</small></span><label class="dv-sw"><input type="checkbox" data-bdsw="on"' + (p.on ? " checked" : "") + "><span></span></label></div>" +
      '<p class="bd-note">' + esc(engNote) + "</p>" + '<div class="bd-gl">Narrator</div>' + castRow("Narrator", narrator(), eng);
    var inCh = current && current.speakers.length ? current.speakers : [];
    html += '<div class="bd-gl">In this chapter' + (current ? " \u00b7 " + esc(current.info.book + " " + current.info.chapter) : "") + "</div>";
    html += inCh.length ? inCh.map(function (n) { return castRow(n, current.cast[n] || assign(n, null), eng); }).join("") : '<p class="bd-note">' + (current ? "Only the narrator reads this chapter." : "Play a chapter and the people who speak in it show here.") + "</p>";
    var others = Object.keys(CAST).filter(function (n) { return inCh.indexOf(n) < 0; }).concat(Object.keys(p.cast).filter(function (n) { return !CAST[n] && inCh.indexOf(n) < 0; }));
    html += '<details class="bd-more"><summary>Everyone in the cast (' + others.length + ")</summary>" + others.map(function (n) { return castRow(n, assign(n, null), eng); }).join("") + "</details>";
    html += '<button type="button" class="fx-btn block bd-reset">Reset voices to Bibley\'s choices</button></div>';
    body.innerHTML = html;
    body.querySelector('[data-bdsw="on"]').onchange = function (e) { setPrefs({ on: e.target.checked }); var T = C.tts; if (T && T.state().playing) T.seek(tts.idx); };
    body.querySelectorAll(".bd-cast").forEach(function (row) {
      var name = row.dataset.name;
      row.querySelector(".bd-sel").onchange = function (e) {
        var v = e.target.value;
        if (name === "Narrator") { if (eng === "cloud") setPrefs({ narr: v }); else if (eng === "kokoro" && BV) BV.setPrefs({ voice: v, asked: true }); else { try { var s = load(); s.devNarr = v; localStorage.setItem(K, JSON.stringify(s)); } catch (x) {} } }
        else setCast(name, eng === "cloud" ? { gm: v } : eng === "kokoro" ? { k: v } : { d: v });
        if (current && current.cast[name]) current.cast[name] = assign(name, null);
      };
      row.querySelector(".bd-sample").onclick = function (e) { sample(name, e.currentTarget); };
    });
    body.querySelector(".bd-reset").onclick = function () { setPrefs({ cast: {} }); if (current) current.speakers.forEach(function (n) { current.cast[n] = assign(n, null); }); renderVoices(body); toast("Voices reset"); };
  }

  /* ---------- Settings > Audio section (bibley-settings.js calls this) ---------- */
  function settingsHtml() {
    var p = prefs();
    var sw = function (k, t, s, on) { return '<div class="bs-row bs-static"><span class="bs-t">' + esc(t) + "<small>" + esc(s) + '</small></span><label class="dv-sw bs-sw"><input type="checkbox" data-bdset="' + k + '"' + (on ? " checked" : "") + "><span></span></label></div>"; };
    return '<div class="bs-group" data-anchor="drama"><div class="bs-gl">Dramatized Audio Bible</div><div class="bs-card">' +
      sw("on", "Dramatized", "A narrator, plus a voice for God, Jesus, Moses, David, Paul, the women of the Bible, crowds and everyone who speaks", p.on) +
      sw("cloud", "Studio voices (online)", "Gemini voices through Bibley's server. Bibley Voice or your device's voice takes over if they can't be reached", p.cloud) +
      (p.cloud ? '<div class="bs-row bs-static"><span class="bs-t">Studio narrator<small>The voice for the narration</small></span><select class="bd-sel" data-bdset="narr">' + voiceOptions("cloud", p.narr) + "</select></div>" : "") +
      sw("cont", "Keep playing", "Go on to the next chapter (or the next reading in today's plan) at the end of a chapter", p.cont) +
      '<button type="button" class="bs-row" data-bdset="voices"><span class="bs-t">Voices<small>Who reads each character, with a sample</small></span></button>' +
      '<button type="button" class="bs-row" data-bdset="clear"><span class="bs-t">Forget saved speaker parts<small>Chapters you played are asked again next time</small></span></button></div></div>';
  }
  function wireSettings(el, rerender) {
    el.querySelectorAll("[data-bdset]").forEach(function (x) {
      var k = x.dataset.bdset;
      if (x.tagName === "INPUT") x.onchange = function () { var o = {}; o[k] = x.checked; setPrefs(o); if (k === "cloud") { cloud.missing = false; cloud.downUntil = 0; if (rerender) rerender(); } };
      else if (x.tagName === "SELECT") x.onchange = function () { setPrefs({ narr: x.value }); };
      else x.onclick = function () { if (k === "voices") { if (window.BibleySettings && window.BibleySettings.close) window.BibleySettings.close(openVoices); else openVoices(); } if (k === "clear") clearParts().then(function () { toast("Saved speaker parts cleared"); }); };
    });
  }

  window.BibleyDrama = { version: "10.5", prefs: prefs, setPrefs: setPrefs, enabled: function () { return true; }, read: read, stop: stop, continueAfter: continueAfter, nextTarget: nextTarget,
    openVoices: openVoices, settingsHtml: settingsHtml, wireSettings: wireSettings, current: function () { return current; }, ui: function () { return Object.assign({}, ui); }, CAST: CAST, GEM: GEM,
    _test: { align: align, canon: canon, localParts: localParts, parseJSON: parseJSON, assign: assign, wavToFloat: wavToFloat, cloud: cloud, clearParts: clearParts, partsKey: partsKey, getParts: getParts, engineNow: engineNow, devVoiceFor: devVoiceFor } };
})();
