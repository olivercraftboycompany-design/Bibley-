// tests/words-accuracy.test.js - Bibley 10.10.7 (Phase 3, Hebrew and Greek accuracy) "In this verse" card.
// No network: data/words/*.json, versemap.json, morph.json and bibles/*.json.gz are read from disk, bibley-words.js runs in a
// vm with a fake fetch and a tiny fake element. Run: node tests/words-accuracy.test.js
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), zlib = require("zlib");
const ROOT = path.join(__dirname, "..");
let pass = 0, fail = 0;
function ok(cond, name, extra) { if (cond) pass++; else { fail++; console.log("FAIL: " + name + (extra !== undefined ? "  -> " + JSON.stringify(extra).slice(0, 400) : "")); } }
const readJSON = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const W = {};
const book = code => W[code] || (W[code] = readJSON("data/words/" + code + ".json"));
const vwords = (code, c, v) => { const d = book(code); return String(v === 0 ? d.t[String(c)] : d.c[c - 1][v - 1]).split(" ").filter(Boolean).map(k => d.f[parseInt(k, 36)]); };
const strip = w => w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// ---------- load bibley-words.js ----------
const fetched = [];
const ctx = {
  console, Promise, JSON, Math, String, Number, Array, Object, Error, parseInt, setTimeout,
  location: { hostname: "localhost" },
  navigator: { onLine: true },
  fetch: async (url) => {
    fetched.push(url);
    if (/^https?:/.test(url)) throw new Error("network used: " + url);
    const f = path.join(ROOT, url.split("?")[0]);
    if (!fs.existsSync(f)) return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({}) };
    const txt = fs.readFileSync(f, "utf8");
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(txt) };
  }
};
ctx.window = ctx;
ctx.BibleyCore = { openAi() {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "bibley-words.js"), "utf8"), ctx, { filename: "bibley-words.js" });
const BW = ctx.BibleyWords;
ok(!!BW && typeof BW.verse === "function", "bibley-words.js loads and exposes BibleyWords.verse");
function fakeEl() { return { hidden: false, isConnected: true, innerHTML: "", querySelector: () => null, querySelectorAll: () => [] }; }
async function card(v) { const el = fakeEl(); await BW.render(el, v); return el.innerHTML; }
const sameWords = (a, b) => a.length === b.length && a.every((w, i) => w.w === b[i][0]);

(async () => {
  const B = { GEN: 0, DEU: 4, EST: 16, PSA: 18, PRO: 19, DAN: 26, JOL: 28, MAL: 38, MAT: 39, ACT: 43, ROM: 44, PHP: 49, "1JN": 61, "3JN": 63, REV: 65 };

  // ===== 1. word lookup follows the translation's verse numbering =====
  const map = readJSON("data/words/versemap.json");
  ok(!map.m.kjv, "KJV has no remapped verses");
  const cases = [
    // [version, book, c, v, expected KJV parts]
    ["dra", "PSA", 50, 3, [[51, 1]]], ["dra", "PSA", 50, 1, [[51, 0]]], ["dra", "PSA", 50, 2, [[51, 0]]], ["dra", "PSA", 50, 21, [[51, 19]]],
    ["dra", "PSA", 9, 22, [[10, 1]]], ["dra", "PSA", 9, 39, [[10, 18]]], ["dra", "PSA", 3, 1, [[3, 0]]], ["dra", "PSA", 3, 2, [[3, 1]]],
    ["dra", "PSA", 22, 2, [[23, 2]]], ["dra", "PSA", 22, 1, [[23, 0], [23, 1]]], ["dra", "PSA", 113, 9, [[115, 1]]], ["dra", "PSA", 146, 1, [[147, 1]]], ["dra", "PSA", 147, 1, [[147, 12]]],
    ["dra", "PSA", 18, 15, [[19, 14]]], ["dra", "DAN", 3, 91, [[3, 24]]], ["dra", "DAN", 3, 100, [[4, 3]]],
    ["clementine", "PSA", 22, 1, [[23, 0], [23, 1]]], ["clementine", "PSA", 50, 3, [[51, 1]]],
    ["hbomas", "MAL", 3, 19, [[4, 1]]], ["hbomas", "MAL", 3, 24, [[4, 6]]], ["hbomas", "JOL", 3, 1, [[2, 28]]], ["hbomas", "JOL", 4, 1, [[3, 1]]],
    ["hbomas", "JOL", 4, 21, [[3, 21]]], ["hbomas", "PSA", 51, 3, [[51, 1]]],
    ["web", "ROM", 14, 24, [[16, 25]]], ["web", "ROM", 14, 26, [[16, 27]]],
    ["bsb", "PHP", 1, 16, [[1, 17]]], ["bsb", "PHP", 1, 17, [[1, 16]]],
    ["fbv", "3JN", 1, 15, [[1, 14]]], ["net", "3JN", 1, 15, [[1, 14]]], ["esv", "REV", 12, 18, [[13, 1]]],
    ["kjv", "PSA", 51, 1, [[51, 0], [51, 1]]], ["kjv", "MAL", 4, 1, [[4, 1]]], ["kjv", "PHP", 1, 16, [[1, 16]]], ["dra", "MAL", 4, 1, [[4, 1]]],
    ["dra", "JOL", 2, 28, [[2, 28]]], ["msb", "PHP", 1, 16, [[1, 16]]]
  ];
  for (const [ver, bk, c, v, exp] of cases) {
    const r = await BW.verse(B[bk], c, v, ver);
    const got = r.parts.map(p => [p.c, p.v]);
    ok(JSON.stringify(got) === JSON.stringify(exp), `${ver} ${bk} ${c}:${v} -> KJV ${JSON.stringify(exp)}`, got);
    for (const p of r.parts) {
      const code = BW.fileOf(B[bk]).split("/").pop().replace(".json", "");
      ok(sameWords(p.words, vwords(code, p.c, p.v)), `${ver} ${bk} ${c}:${v} shows the words of KJV ${p.c}:${p.v}`);
    }
  }
  for (const [ver, bk, c, v] of [["dra", "DAN", 3, 24], ["dra", "DAN", 3, 90], ["dra", "DAN", 13, 1], ["dra", "DAN", 14, 1], ["dra", "EST", 11, 2], ["dra", "EST", 10, 4]]) {
    const r = await BW.verse(B[bk], c, v, ver);
    ok(r.none && !r.words.length, `${ver} ${bk} ${c}:${v} (Vulgate-only text) has no Hebrew words`, r.parts);
  }
  // without a version (old callers): KJV numbering exactly as before
  { const r = await BW.verse(B.PSA, 51, 1); ok(r.title.length > 0 && sameWords(r.words, vwords("psa", 51, 1)), "verse(b,c,v) with no version keeps KJV numbering + title with verse 1"); }

  // the DRA Psalm map is right on the text itself: DRA verses read like the KJV verse they map to
  {
    const gz = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, "bibles", f + ".json.gz"))).toString("utf8")).b;
    const dra = gz("dra"), kjv = gz("kjv");
    const set = t => new Set(String(t || "").toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter(w => w.length > 3));
    const sim = (a, b) => { const A = set(a), Bs = set(b); let n = 0; A.forEach(w => { if (Bs.has(w)) n++; }); return A.size && Bs.size ? n / (A.size + Bs.size - n) : 0; };
    let better = 0, worse = 0;
    const pm = map.m.dra["18"];
    for (const k of Object.keys(pm)) {
      const [c, v] = k.split(".").map(Number), t = pm[k];
      if (!t || / /.test(t)) continue;
      const [kc, kv] = t.split(".").map(Number);
      if (kv === 0) continue;
      const m = sim(dra[18][c - 1][v - 1], kjv[18][kc - 1][kv - 1]), same = sim(dra[18][c - 1][v - 1], (kjv[18][c - 1] || [])[v - 1]);
      if (m > same) better++; else if (m < same) worse++;
    }
    ok(better > 2000 && worse < better / 50, "DRA Psalms: mapped KJV verses match the DRA text far better than same-numbered ones", { better, worse });
  }

  // ===== 2. Malachi 4 and Joel 3: Hebrew numbering =====
  const mal = book("mal"), jol = book("jol");
  ok(mal.c.length === 4 && mal.c[3].length === 6, "Malachi data is in KJV numbering (4 chapters, 6 verses in chapter 4)");
  ok(mal.h["4.1"] === "3.19" && mal.h["4.6"] === "3.24", "Malachi 4:1-6 = Hebrew 3:19-24", mal.h);
  ok(jol.h["2.28"] === "3.1" && jol.h["2.32"] === "3.5" && jol.h["3.1"] === "4.1" && jol.h["3.21"] === "4.21", "Joel 2:28-32 = Hebrew 3:1-5, Joel 3 = Hebrew 4", jol.h);
  ok(vwords("mal", 4, 1).length > 10 && vwords("mal", 3, 18).length > 5, "Malachi 4:1 and 3:18 both have their words");
  { const h = await card({ bookIdx: B.MAL, chapter: 4, verseNum: 4 - 3, bookName: "Malachi", version: "kjv" }); ok(/In the Hebrew Bible this is Malachi 3:19/.test(h), "KJV Malachi 4:1 card names Hebrew 3:19"); }
  { const h = await card({ bookIdx: B.JOL, chapter: 3, verseNum: 1, bookName: "Joel", version: "kjv" }); ok(/In the Hebrew Bible this is Joel 4:1/.test(h), "KJV Joel 3:1 card names Hebrew 4:1"); }
  { const h = await card({ bookIdx: B.MAL, chapter: 3, verseNum: 19, bookName: "Malachi", version: "hbomas" }); ok(/Malachi 3:19 = Malachi 4:1 in the KJV numbering/.test(h) && !/No Hebrew words/.test(h), "Hebrew Masoretic Malachi 3:19 shows KJV 4:1's words"); }
  { const h = await card({ bookIdx: B.PSA, chapter: 50, verseNum: 3, bookName: "Psalms", version: "dra" }); ok(/Psalms 50:3 = Psalms 51:1 in the KJV numbering/.test(h) && /Hebrew Bible 51:3/.test(h), "DRA Psalm 50:3 card: KJV 51:1, Hebrew 51:3"); ok(/Latin Vulgate/.test(h), "DRA card says it is translated from the Vulgate"); }
  { const h = await card({ bookIdx: B.DAN, chapter: 13, verseNum: 1, bookName: "Daniel", version: "dra" }); ok(/no matching verse in the Hebrew text/.test(h), "DRA Daniel 13 explains there are no Hebrew words"); }

  // ===== 3. Greek is labelled as the Scrivener 1894 Textus Receptus =====
  for (let b = 39; b < 66; b++) { const d = book(BW.fileOf(b).split("/").pop().replace(".json", "")); ok(d.ed === "TR1894" && d.lang === "grc", "Greek book " + b + " is marked TR1894"); }
  for (let b = 0; b < 39; b++) { const d = book(BW.fileOf(b).split("/").pop().replace(".json", "")); ok(d.ed === "WLC" && d.lang === "he", "Hebrew book " + b + " is marked WLC"); }
  { const h = await card({ bookIdx: B.MAT, chapter: 1, verseNum: 1, bookName: "Matthew", version: "kjv" }); ok(/Greek text: Textus Receptus \(Scrivener 1894\)/.test(h), "Greek card is labelled Textus Receptus (Scrivener 1894)"); }
  { const h = await card({ bookIdx: B.GEN, chapter: 1, verseNum: 1, bookName: "Genesis", version: "kjv" }); ok(/Hebrew text: Leningrad Codex/.test(h) && !/Scrivener/.test(h), "Hebrew card is labelled Leningrad Codex"); }
  ok(vwords("mat", 1, 1).some(f => f[0] === "\u0394\u03b1\u03b2\u1f76\u03b4") && !vwords("mat", 1, 1).some(f => f[0] === "\u0394\u03b1\u03c5\u1f76\u03b4"), "Matthew 1:1 uses the TR spelling \u0394\u03b1\u03b2\u1f76\u03b4, not NA28's \u0394\u03b1\u03c5\u1f76\u03b4");
  ok(vwords("act", 1, 8).some(f => f[0] === "\u03bb\u03ae\u03c8\u03b5\u03c3\u03b8\u03b5" && f[1] === "l\u0113psesthe"), "Acts 1:8 uses the TR spelling \u03bb\u03ae\u03c8\u03b5\u03c3\u03b8\u03b5 with its transliteration");

  // ===== 4. translations that follow another Greek text =====
  {
    const kj = await card({ bookIdx: B["1JN"], chapter: 5, verseNum: 7, bookName: "1 John", version: "kjv" });
    ok(!/follows the Nestle|Majority Text/.test(kj), "KJV 1 John 5:7: no edition note (the KJV follows the TR)");
    const bs = await card({ bookIdx: B["1JN"], chapter: 5, verseNum: 7, bookName: "1 John", version: "bsb" });
    ok(/The BSB follows the Nestle-Aland critical Greek text, not the Textus Receptus: 17 of the words here are not in it/.test(bs), "BSB 1 John 5:7: the 17 Comma Johanneum words are named as not in its Greek", bs.match(/bw-ednote">[^<]*/));
    ok((bs.match(/bw-var/g) || []).length === 7, "BSB 1 John 5:7: of the first 12 rows on screen, the 7 TR-only words are marked");
    const r = await BW.verse(B["1JN"], 5, 7, "bsb");
    ok(r.words.filter(w => w.e & 1).length === 17 && r.words.slice(0, 5).every(w => !(w.e & 1)), "1 John 5:7 data: words 6-22 (en to ourano ... hen eisin) are TR only");
    const wb = await card({ bookIdx: B["1JN"], chapter: 5, verseNum: 7, bookName: "1 John", version: "web" });
    ok(/The WEB follows the Byzantine Majority Text/.test(wb), "WEB 1 John 5:7: Majority Text note");
    const a = await card({ bookIdx: B.ACT, chapter: 8, verseNum: 37, bookName: "Acts", version: "bsb" });
    ok(/The BSB follows the Nestle-Aland/.test(a), "BSB Acts 8:37 (not in NA28): note shown");
    const j = await card({ bookIdx: 42, chapter: 1, verseNum: 1, bookName: "John", version: "bsb" });
    ok(!/bw-ednote/.test(j), "BSB John 1:1 (same Greek): no note");
    const j316 = await card({ bookIdx: 42, chapter: 3, verseNum: 16, bookName: "John", version: "bsb" });
    ok(/1 of the words here is not in it/.test(j316), "BSB John 3:16: the TR's \u03b1\u1f50\u03c4\u03bf\u1fe6 (his) is named as not in Nestle-Aland");
  }

  // ===== 5. Deuteronomy 6:5 gloss =====
  {
    const f = vwords("deu", 6, 5)[0];
    ok(f[0] === "\u05d5\u05b0\u05d0\u05b8\u05d4\u05b7\u05d1\u05b0\u05ea\u05bc\u05b8".normalize("NFC") && f[2] === "and you will love", "Deut 6:5 first word is \u05d5\u05b0\u05d0\u05b8\u05d4\u05b7\u05d1\u05b0\u05ea\u05bc\u05b8 'and you will love'", f);
    ok(f[4] === "to love" && f[5] === "Hc/Vqq2ms", "Deut 6:5: sense 'to love', morphology Hc/Vqq2ms (qal consecutive perfect 2ms)", f);
    const h = await card({ bookIdx: B.DEU, chapter: 6, verseNum: 5, bookName: "Deuteronomy", version: "kjv" });
    ok(!/lover/i.test(h), "Deut 6:5 card never says 'lover'");
    ok(/Consecutive Perfect/.test(h) && /Second Singular Masculine/.test(h), "Deut 6:5 card shows the grammar (consecutive perfect, 2nd masc. sing.)");
    const p = vwords("pro", 8, 17).find(x => x[5] && /Vqr/.test(x[5]) && book("pro").x[x[3]][0] === "H0157G");
    ok(p && p[4] === "lover", "Prov 8:17 participle 'those who love me' keeps STEP's sense (lover)", p);
    // no finite verb anywhere keeps a participle-noun sense
    let bad = 0;
    for (let b = 0; b < 39; b++) { const d = book(BW.fileOf(b).split("/").pop().replace(".json", "")); d.f.forEach(x => { const seg = String(x[5] || "").split("/").find(sg => /^[HA]?V/.test(sg)); if (seg && !/^[HA]?V.[rs]/.test(seg) && /^to [^:]+: (lover|friend|potter|seer|overseer|cupbearer|relative)$/.test(d.x[x[3]][3]) && (!x[4] || /\b(lover|friend|potter|seer|overseer|cupbearer|relative)\b/i.test(x[4]))) bad++; }); }
    ok(bad === 0, "no finite Hebrew verb is glossed with a participle noun (lover, friend, potter, seer ...)", bad);
  }

  // ===== 6. G1722 surface forms =====
  {
    const forms = {}, badAcute = [];
    for (let b = 39; b < 66; b++) {
      const code = BW.fileOf(b).split("/").pop().replace(".json", ""), d = book(code);
      d.c.forEach((ch, ci) => ch.forEach((vv, vi) => {
        const ws = String(vv).split(" ").filter(Boolean).map(k => d.f[parseInt(k, 36)]);
        ws.forEach((f, i) => {
          if (!/^G1722/.test(d.x[f[3]][0])) return;
          forms[f[0] + "|" + f[1]] = (forms[f[0] + "|" + f[1]] || 0) + 1;
          if (f[0] === "\u1f14\u03bd") { const n = ws[i + 1] && strip(ws[i + 1][0]); if (!/^(\u03c4\u03b5|\u03c4\u03b9\u03bd\u03b9|\u03c4\u03b9\u03bd\u03b1|\u03c4\u03b9\u03c3\u03b9|\u03c4\u03b9\u03bd\u03bf\u03c2|\u03c4\u03b9\u03c2)$/.test(n || "")) badAcute.push(code + " " + (ci + 1) + ":" + (vi + 1)); }
        });
      }));
    }
    const allowed = ["\u1f10\u03bd|en", "\u1f18\u03bd|En", "\u1f14\u03bd|en"];
    ok(Object.keys(forms).every(k => allowed.includes(k)), "G1722 forms are only \u1f10\u03bd / \u1f18\u03bd / \u1f14\u03bd (smooth breathing, transliterated en)", forms);
    ok(!forms["\u1f15\u03bd|hen"], "no G1722 written \u1f15\u03bd (rough breathing = 'one')");
    ok(badAcute.length === 0, "\u1f14\u03bd (acute) only before an enclitic (\u1f14\u03bd \u03c4\u03b5, \u1f14\u03bd \u03c4\u03b9\u03bd\u03b9)", badAcute);
    const j7 = vwords("1jn", 5, 7);
    ok(j7[5][0] === "\u1f10\u03bd" && j7[6][0] === "\u03c4\u1ff7" && j7[20][0] === "\u1f15\u03bd" && book("1jn").x[j7[20][3]][0] === "G1520", "1 John 5:7: \u1f10\u03bd \u03c4\u1ff7 \u03bf\u1f50\u03c1\u03b1\u03bd\u1ff7 (in) fixed, \u1f15\u03bd \u03b5\u1f30\u03c3\u03b9\u03bd (one, G1520) kept");
    ok(vwords("act", 26, 4).filter(f => /^G1722/.test(book("act").x[f[3]][0])).every(f => f[0] === "\u1f10\u03bd"), "Acts 26:4 TR \u1f10\u03bd \u1f39\u03b5\u03c1\u03bf\u03c3\u03bf\u03bb\u03cd\u03bc\u03bf\u03b9\u03c2 (no \u03c4\u03b5): smooth \u1f10\u03bd");
    ok(vwords("act", 1, 8).some(f => f[0] === "\u1f14\u03bd") , "Acts 1:8 \u1f14\u03bd \u03c4\u03b5 keeps its acute before the enclitic");
  }

  // ===== 7. morphology everywhere the data has it =====
  {
    const morph = readJSON("data/words/morph.json");
    ok(/Consecutive Perfect/.test(BW.grammar("Hc/Vqq2ms", true, morph)) && /^Consecutive Conjunction \+ Verb/.test(BW.grammar("Hc/Vqq2ms", true, morph)), "grammar(Hc/Vqq2ms)", BW.grammar("Hc/Vqq2ms", true, morph));
    ok(BW.grammar("V-PAI-3S", false, morph) === "Verb Present Active Indicative 3rd Singular", "grammar(V-PAI-3S)", BW.grammar("V-PAI-3S", false, morph));
    let words = 0, withMorph = 0, known = 0;
    for (let b = 0; b < 66; b++) {
      const d = book(BW.fileOf(b).split("/").pop().replace(".json", "")), he = b < 39;
      d.f.forEach(f => { words++; if (f[5]) { withMorph++; if (BW.grammar(f[5], he, morph)) known++; } });
    }
    ok(withMorph / words > 0.999, "morphology kept for (almost) every word form", { words, withMorph });
    ok(known / withMorph > 0.999, "every morphology code has an English phrase", { withMorph, known });
    const h = await card({ bookIdx: B.MAT, chapter: 1, verseNum: 2, bookName: "Matthew", version: "kjv" });
    ok(/Verb Aorist Active Indicative 3rd Singular/.test(h), "Greek card shows a verb's grammar (Matt 1:2 begat)");
  }

  ok(fetched.every(u => !/^https?:/.test(u)), "no network requests");
  console.log(pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log("ERROR", e && e.stack || e); process.exit(1); });
