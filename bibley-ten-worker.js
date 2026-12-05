/* bibley-ten-worker.js - Bibley 10.0 (2026-12-05): searches big data files off the page's thread (window.BibleyTen.work).
   Jobs:
     bible.search  {tr: "kjv"|"asv", q, limit}   words in bibles/<tr>.json.gz (all words must match)
     bible.verses  {tr, refs: [[b, c, v], ...]}  verse text for references
     dict.search   {q, full}                    Bible dictionary titles (ed-index.json); full=true also searches the entries
     dict.entry    {t}                          one entry's text (ed-N.json)
     lex.search    {q, limit}                   Hebrew & Greek dictionary (wl-h-1/2.json, wl-g-1.json): a number (H430, G25),
                                                 a Hebrew/Greek word, a transliteration or English meaning
   Each file is fetched once and kept for the life of the worker (the service worker caches it for offline). ASCII only. */
"use strict";
const mem = {};
async function gunzip(buf) {
  const u8 = new Uint8Array(buf);
  if (!(u8[0] === 0x1f && u8[1] === 0x8b)) return new TextDecoder().decode(u8);
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(s).text();
}
function json(url) {
  if (!mem[url]) mem[url] = fetch(url).then(r => { if (!r.ok) throw new Error("HTTP " + r.status + " " + url); return url.endsWith(".gz") ? r.arrayBuffer().then(gunzip).then(t => JSON.parse(t)) : r.json(); })
    .catch(e => { delete mem[url]; throw e; });
  return mem[url];
}
const fold = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f\u0591-\u05c7\u05f3\u05f4]/g, "").toLowerCase();
const words = q => fold(q).replace(/[^a-z0-9\u0370-\u03ff\u05d0-\u05ea' ]+/g, " ").split(/\s+/).filter(Boolean);

/* ---------- Bible text (KJV / ASV) ---------- */
const lowCache = {};
async function bible(tr) {
  if (!/^(kjv|asv)$/.test(tr)) throw new Error("unknown translation");
  const d = await json("bibles/" + tr + ".json.gz");
  if (!lowCache[tr]) { const L = []; d.b.forEach((bk, b) => (bk || []).forEach((ch, c) => (ch || []).forEach((t, v) => { if (t) L.push([b, c + 1, v + 1, fold(t)]); }))); lowCache[tr] = L; }
  return d;
}
const clean = t => String(t || "").replace(/\u00b6\s*/g, "").replace(/\s+/g, " ").trim();
async function bibleSearch(a) {
  const d = await bible(a.tr), ws = words(a.q), lim = Math.min(200, a.limit || 40);
  if (!ws.length) return { total: 0, hits: [] };
  const phrase = fold(a.q).replace(/\s+/g, " ").trim(), out = [], exact = [];
  let total = 0;
  for (const r of lowCache[a.tr]) {
    const t = r[3]; let ok = true;
    for (const w of ws) { if (t.indexOf(w) < 0) { ok = false; break; } }
    if (!ok) continue;
    total++;
    // whole-word / phrase matches first
    const strong = ws.length > 1 ? t.indexOf(phrase) >= 0 : new RegExp("\\b" + ws[0].replace(/[^a-z0-9]/g, "") + "\\b").test(t);
    const hit = { b: r[0], c: r[1], v: r[2], t: clean(d.b[r[0]][r[1] - 1][r[2] - 1]) };
    if (strong) { if (exact.length < lim) exact.push(hit); } else if (out.length < lim) out.push(hit);
  }
  return { total, hits: exact.concat(out).slice(0, lim) };
}
async function bibleVerses(a) {
  const d = await bible(a.tr);
  return (a.refs || []).slice(0, 200).map(([b, c, v]) => { const t = ((d.b[b] || [])[c - 1] || [])[v - 1]; return { b, c, v, t: t ? clean(t) : "" }; });
}

/* ---------- Bible dictionary ---------- */
async function dictIndex() { return json("ed-index.json"); }
async function dictSearch(a) {
  const ix = await dictIndex(), q = fold(a.q).trim();
  if (!q) return { hits: [] };
  const starts = [], has = [];
  for (const [t, f, k] of ix.t) { const ft = fold(t); if (ft === q || ft.startsWith(q)) starts.push({ t, k, s: ft === q ? 0 : 1 }); else if (ft.indexOf(q) >= 0) has.push({ t, k, s: 2 }); }
  starts.sort((x, y) => x.s - y.s || x.t.length - y.t.length);
  let hits = starts.concat(has).slice(0, 60);
  if (a.full && q.length >= 3 && hits.length < 60) {
    const seen = new Set(hits.map(x => x.t)), ws = words(q);
    for (let i = 1; i <= ix.files && hits.length < 80; i++) {
      const ch = await json("ed-" + i + ".json");
      for (const [t, body] of ch.e) { if (seen.has(t)) continue; const fb = fold(body); if (ws.every(w => fb.indexOf(w) >= 0)) { hits.push({ t, k: 0, s: 3, inText: true }); seen.add(t); if (hits.length >= 80) break; } }
    }
  }
  return { hits };
}
async function dictEntry(a) {
  const ix = await dictIndex(), row = ix.t.find(x => x[0] === a.t) || ix.t.find(x => fold(x[0]) === fold(a.t));
  if (!row) return null;
  const ch = await json("ed-" + row[1] + ".json"), e = ch.e.find(x => x[0] === row[0]);
  return e ? { t: e[0], body: e[1], k: row[2] } : null;
}

/* ---------- Hebrew & Greek (Strong's) ---------- */
let lex = null;
async function lexAll() {
  if (lex) return lex;
  const [h1, h2, g1] = await Promise.all([json("wl-h-1.json"), json("wl-h-2.json"), json("wl-g-1.json")]);
  const rows = [];
  const add = (pre, e) => Object.keys(e).forEach(n => { const x = e[n]; rows.push({ id: pre + n, pre, n: +n, w: x[0], xl: x[1], def: x[3] || "", kjv: x[4] || "", fw: fold(x[0]), fx: fold(x[1]), fd: fold((x[3] || "") + " " + (x[4] || "")) }); });
  add("H", h1.e); add("H", h2.e); add("G", g1.e);
  return (lex = rows);
}
async function lexSearch(a) {
  const rows = await lexAll(), q = String(a.q || "").trim(), lim = Math.min(120, a.limit || 60);
  if (!q) return { hits: [] };
  const num = q.match(/^([HhGg])\s*0*(\d{1,5})$/);
  const pick = r => ({ id: r.id, pre: r.pre, n: r.n, w: r.w, xl: r.xl, def: r.def.slice(0, 160), kjv: r.kjv.slice(0, 120) });
  if (num) { const id = num[1].toUpperCase() + (+num[2]); return { hits: rows.filter(r => r.id === id).map(pick) }; }
  if (/^\d{1,5}$/.test(q)) return { hits: rows.filter(r => r.n === +q).map(pick) };
  const fq = fold(q), lang = a.lang || "all", out = [[], [], [], []];
  const wre = new RegExp("(^|[^a-z])" + fq.replace(/[^a-z0-9 ]/g, "") + "([^a-z]|$)");
  for (const r of rows) {
    if (lang !== "all" && r.pre !== lang) continue;
    if (r.fw === fq || r.fx === fq) out[0].push(r);
    else if (r.fw.startsWith(fq) || r.fx.startsWith(fq)) out[1].push(r);
    else if (/[a-z]/.test(fq) && wre.test(r.fd)) out[2].push(r);
    else if (fq.length >= 4 && r.fd.indexOf(fq) >= 0) out[3].push(r);
  }
  out[2].sort((x, y) => (x.def.length - y.def.length));
  return { hits: out[0].concat(out[1], out[2], out[3]).slice(0, lim).map(pick) };
}

const JOBS = { "bible.search": bibleSearch, "bible.verses": bibleVerses, "dict.search": dictSearch, "dict.entry": dictEntry, "lex.search": lexSearch };
self.onmessage = async e => {
  const m = e.data || {};
  try { const f = JOBS[m.type]; if (!f) throw new Error("unknown job " + m.type); self.postMessage({ id: m.id, result: await f(m.args || {}) }); }
  catch (err) { self.postMessage({ id: m.id, error: String(err && err.message || err) }); }
};
