// Bibley Phase 3: Scripture edition comparison and text integrity for the bundled Bibles (bibles/*.json.gz).
// Offline: compares every file with tests/fixtures/scripture-reference.json, vendored from the eBible.org USFM of the
// same editions (tools/scripture-reference-build.py). Run: node tests/scripture-integrity.test.js
"use strict";
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const ROOT = path.join(__dirname, "..");
const REF = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "scripture-reference.json"), "utf8"));
let pass = 0, fail = 0;
const ok = (c, name, info) => { if (c) pass++; else { fail++; console.log("FAIL: " + name + (info !== undefined ? "  " + JSON.stringify(info).slice(0, 300) : "")); } };
const ds = s => String(s).replace(/[\s\u00b6]+/g, "");
const load = id => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, "bibles", id + ".json.gz"))).toString("utf8"));
const BOOKS = 66, PSA = 18, SNG = 21;

const ids = Object.keys(REF.translations);
ok(ids.length === 15, "reference covers the 15 bundled translations", ids);
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const D = {};
for (const id of ids) {
  const r = REF.translations[id], d = load(id); D[id] = d;
  const B = d.b, X = d.x || {};
  ok(d.v === id && Array.isArray(B) && B.length === BOOKS, id + ": 66 books");
  // 1. book / chapter / verse counts against the eBible edition (a combined range at a chapter end counts to its last verse)
  let chBad = [], vBad = [];
  for (let bi = 0; bi < BOOKS; bi++) {
    if (B[bi].length !== r.chapters[bi]) chBad.push([bi, B[bi].length, r.chapters[bi]]);
    for (let c = 1; c <= Math.min(B[bi].length, r.chapters[bi]); c++) {
      let n = B[bi][c - 1].length;
      for (const k in (X.c || {})) { const p = k.split(".").map(Number); if (p[0] === bi && p[1] === c) n = Math.max(n, X.c[k][1]); }
      if (n !== r.verses[bi][c - 1]) vBad.push([bi, c, n, r.verses[bi][c - 1]]);
    }
  }
  ok(!chBad.length, id + ": chapters per book match eBible", chBad.slice(0, 5));
  ok(!vBad.length, id + ": verses per chapter match eBible", vBad.slice(0, 5));
  // 2. sample verses word for word (spaces ignored); headings moved out of the verse are allowed back in for the comparison
  for (const k in r.samples) {
    const [bi, c, v] = k.split(".").map(Number), ours = (B[bi][c - 1] || [])[v - 1] || "";
 const heads = ((X.h || {})[k] || []).map(h => h[1]).join(""), title = v === 1 ? (X.t || {})[bi + "." + c] || "" : "";
    ok(ds(ours) === ds(r.samples[k]) || ds(ours + heads) === ds(r.samples[k]) || ds(title + ours + heads) === ds(r.samples[k]), id + " " + k + " sample verse matches eBible", [ours.slice(0, 80), r.samples[k].slice(0, 80)]);
  }
  // 3. Psalm titles match eBible's \d lines
  for (const k in r.titles) ok(ds((X.t || {})[k] || "") === ds(r.titles[k].replace(/\\f .*?\\f\*/g, "")), id + " Psalm title " + k + " matches eBible", [(X.t || {})[k], r.titles[k]]);
  // 4. a verse is never silently missing: every empty slot is a marked omission or inside a combined range
  const covered = new Set();
  for (const k in (X.c || {})) { const [bi, c] = k.split(".").map(Number), [a, z] = X.c[k]; for (let v = a + 1; v <= z; v++) covered.add(bi + "." + c + "." + v); ok(B[bi][c - 1][a - 1], id + " combined " + k + " has text in its first verse"); }
  let silent = [];
  B.forEach((bk, bi) => bk.forEach((ch, ci) => ch.forEach((t, vi) => { const k = bi + "." + (ci + 1) + "." + (vi + 1); if (!t && !(X.o && k in X.o) && !covered.has(k)) silent.push(k); })));
  ok(!silent.length, id + ": no empty verse without an omitted or combined mark", silent.slice(0, 8));
  for (const k of r.notInMainText) ok(X.o && k in X.o, id + " " + k + " (eBible: footnote only) is marked omitted");
  for (const k in (X.o || {})) {
    const [bi, c, v] = k.split(".").map(Number), ch = B[bi][c - 1] || [];
    ok(!ch[v - 1], id + " omitted " + k + " really has no text");
    if (v > ch.length) ok(ch.length && !ch[ch.length - 1] && (bi + "." + c + "." + ch.length) in X.o, id + " omitted " + k + " past the chapter end continues an omission");
  }
  // 5. clean verse text: no pilcrows, no glued words after punctuation (except abbreviations like p.m.), no glued headings
  let pil = 0, glued = [];
  B.forEach((bk, bi) => bk.forEach((ch, ci) => ch.forEach((t, vi) => {
    if (t.indexOf("\u00b6") >= 0) pil++;
    const m = t.match(/[a-z][,;:!?][A-Za-z(]|[a-z]{2}\.[A-Z][a-z]/g);
    if (m) glued.push(bi + "." + (ci + 1) + "." + (vi + 1) + " " + m.join(" "));
  })));
  ok(pil === 0, id + ": no pilcrow signs in verse text", pil);
  ok(!glued.length, id + ": no words glued to punctuation", glued.slice(0, 6));
  // 6. x block shape: offsets inside the verse, known kinds, titles only in Psalms
  for (const k in (X.h || {})) {
    const [bi, c, v] = k.split(".").map(Number), t = (B[bi][c - 1] || [])[v - 1];
    ok(typeof t === "string" && t.length > 0, id + " heading " + k + " is on a verse with text");
    for (const h of X.h[k]) ok(h[0] >= 0 && h[0] <= (t || "").length && typeof h[1] === "string" && h[1].trim() && /^(sp|acr|s|d|sub|r)$/.test(h[2]), id + " heading " + k + " is well formed", h);
  }
  for (const k in (X.t || {})) ok(+k.split(".")[0] === PSA && X.t[k].trim().length > 3, id + " title " + k + " is a Psalm title");
  // 7. the chapter arrays keep their lengths (verse keys and IDs unchanged) versus the edition counts
  ok(B.every((bk, bi) => bk.every(ch => Array.isArray(ch))), id + ": every chapter is an array");
  if (d.dv) ok(new RegExp("\\b" + id + ":\\{[^}]*dv:" + d.dv).test(html), id + ": index.html knows data version " + d.dv + " (saved copies refresh)");
  ok(new RegExp("\\b" + id + ":\\{[^}]*ed:\"[^\"]+\"").test(html), id + ": index.html names its edition");
}

// 8. the specific problems from the audit
const K = D.kjv, BS = D.bsb, W = D.web, T = D.t4t;
ok(/To the chief Musician, A Psalm of David, when Nathan the prophet came unto him/.test((K.x.t || {})["18.51"] || ""), "KJV Psalm 51 has its title");
ok(Object.keys(K.x.t).length === 116 && Object.keys(BS.x.t).length === 116, "KJV and BSB each have 116 Psalm titles", [Object.keys(K.x.t).length, Object.keys(BS.x.t).length]);
ok(K.b[39][2][14] === "And Jesus answering said unto him, Suffer it to be so now: for thus it becometh us to fulfil all righteousness. Then he suffered him.", "KJV Matthew 3:15 spaces restored", K.b[39][2][14]);
ok(K.b[0][0][5].indexOf("And God said, Let there be a firmament") === 0, "KJV Genesis 1:6 without the pilcrow", K.b[0][0][5].slice(0, 40));
ok(K.b[46][12][13] && /Amen\.$/.test(K.b[46][12][13]) && K.x.h["46.13.14"].some(h => h[2] === "sub"), "KJV 2 Corinthians subscription kept apart from 13:14");
ok(BS.b[18][2][1] === "Many say of me, \u201cGod will not deliver him.\u201d Selah", "BSB Psalm 3:2 keeps Selah, with its space", BS.b[18][2][1]);
ok(!/Friends|Beloved|Lover/.test(W.b[SNG][0][3]) && W.x.h["21.1.4"].map(h => h[1]).join(",") === "Friends,Beloved", "WEB Song of Songs 1:4 speaker lines apart from the verse", W.x.h["21.1.4"]);
ok(!/Their friends speak/.test(T.b[SNG][0][3]) && T.x.h["21.1.4"].some(h => h[1] === "Their friends speak to the man" && h[2] === "sp"), "T4T Song of Songs 1:4 speaker line apart from the verse");
ok(BS.x.o["39.17.21"] && /BYZ and TR include 21/.test(BS.x.o["39.17.21"]) && BS.b[39][16][20] === "", "BSB Matthew 17:21 marked omitted with its footnote");
ok(JSON.stringify(T.x.c["0.2.16"]) === "[16,17]" && T.b[0][1][16] === "", "T4T Genesis 2:16-17 kept as a combined verse");
ok(W.x.o["44.16.25"] && /Romans 14:24-26/.test(W.x.o["44.16.25"]) && "44.16.27" in W.x.o, "WEB Romans 16:25-27 variant placement kept");
ok(/^\u05d1 BETH\.$/.test(K.x.h["18.119.9"][0][1]), "KJV Psalm 119 acrostic letter before verse 9");
const asvHab = D.asv.x.h["34.3.19"]; ok(asvHab && asvHab[0][2] === "d" && !/Chief Musician/.test(D.asv.b[34][2][18]), "ASV Habakkuk 3:19 subscription apart from the verse");
// 9. untouched files stay as they were (no data version)
for (const id of ["dra", "gnv", "lsv", "webster", "ylt"]) ok(!D[id].dv && !D[id].x, id + ": unchanged file");
// 10. the reader draws the parts apart (index.html)
ok(/function fetchJsonChapter[\s\S]{0,1200}verses\[0\]\.title/.test(html) && /omitAfter/.test(html) && /v\.range/.test(html), "index.html reads titles, combined and omitted verses");
ok(/function t4tNodes/.test(html) && /function selahNodes/.test(html) && /class(Name)?="bx-omit"|"bx-omit"/.test(html), "index.html renders T4T notation, Selah and omitted verses");
ok(/function editionLine/.test(html), "index.html shows each edition and its dates");

console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
