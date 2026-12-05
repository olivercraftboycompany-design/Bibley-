/* bibley-vsearch-worker.js - Bibley 9.0 (2026-12-03): Bibley Search, finding verses by meaning, off the page's thread.
   Started by bibley-vsearch.js only after "Smart verse search" is turned on in Settings. Module worker.
   What it holds:
     - a small open sentence-embedding model (credited in Settings > About), run through Transformers.js on the CPU (WASM, 1 thread),
       which turns the search text into 384 numbers;
     - the precomputed numbers for all 31,102 King James verses (vs-01..vs-12.bin) and for the 3,083 section headings
       (vs-sec.bin), each row int8 with its own float32 scale, built offline from the same model.
   It also unpacks the app's own King James text (bibles/kjv.json.gz) so results arrive with their verse text.
   Everything it downloads (model files and data) goes into Cache Storage "vsearch-v1", so after the first download it works offline.
   Ranking (tuned on a 36-question test set, see FEATURES.md):
     sem   = cosine of the question and each verse, scaled 0..1 between the 200th best and the best verse
     kw    = the app's own keyword search score (sent in by the page, BM25 + study topics), scaled 0..1 by its best verse
     sec   = cosine of the question and the verse's section heading, scaled 0..1 between the 50th best and the best heading
     score = 0.65 sem + 0.35 kw + 0.35 sec; the list is the 4 best by score plus the best verse by meaning alone that is not listed yet.
   Messages in:  { t: "init", id, tjsUrl, base, modelBytes }   { t: "query", id, q, k, kw: [[book, chapter, verse, score], ...] }   { t: "drop", id }
   Messages out: { t: "prog", id, loaded, total, stage }  { t: "ready", id, n }  { t: "res", id, hits: [[book, chapter, verse, score, cos, KJV text]...], topCos, ms, embedMs }
                 { t: "err", id, error }  { t: "dropped", id }
   ASCII only in this file. */
const CACHE = "vsearch-v1";
let T = null, ex = null, KJV = null, META = null, OFF = null, VB = null, ROWS = null, SCALE = null, SROWS = null, SSCALE = null, SEC_OF = null, initP = null, DIMS = 384;
const post = m => self.postMessage(m);

async function cached(url, onBytes) {
  const c = await caches.open(CACHE);
  let r = await c.match(url);
  if (r) { const b = await r.arrayBuffer(); onBytes && onBytes(b.byteLength, true); return b; }
  r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error("http " + r.status + " for " + url.split("/").pop());
  const len = +r.headers.get("content-length") || 0, rd = r.body && r.body.getReader ? r.body.getReader() : null;
  let buf;
  if (rd) {
    const parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.byteLength; onBytes && onBytes(value.byteLength, false); }
    buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.byteLength; }
    buf = buf.buffer;
  } else { buf = await r.arrayBuffer(); onBytes && onBytes(buf.byteLength, false); }
  if (len && buf.byteLength !== len && !r.headers.get("content-encoding")) throw new Error("short download for " + url.split("/").pop());
  await c.put(url, new Response(buf, { headers: { "Content-Type": r.headers.get("content-type") || "application/octet-stream" } }));
  return buf;
}

async function init(m) {
  const base = m.base;
  const metaBuf = await cached(base + "vs-meta.json");
  META = JSON.parse(new TextDecoder().decode(metaBuf)); DIMS = META.dims;
  const dataTotal = META.shards.reduce((a, s) => a + s.bytes, 0) + META.sec.bytes + (META.kjvBytes || 1220079);
  const modelTotal = m.modelBytes || 23700000;
  let dataGot = 0, modelGot = 0, last = 0;
  const tick = force => { const now = Date.now(); if (!force && now - last < 150) return; last = now; post({ t: "prog", id: m.id, loaded: dataGot + modelGot, total: dataTotal + modelTotal }); };
  // 1) the verse and section data (shards in order, so a failure part-way keeps what is already saved)
  ROWS = new Int8Array(META.n * DIMS); SCALE = new Float32Array(META.n);
  let at = 0;
  for (const s of META.shards) {
    const b = await cached(base + s.f, n => { dataGot += n; tick(); });
    if (b.byteLength !== s.n * 4 + s.n * DIMS) throw new Error("bad data file " + s.f);
    SCALE.set(new Float32Array(b, 0, s.n), at); ROWS.set(new Int8Array(b, s.n * 4, s.n * DIMS), at * DIMS); at += s.n;
  }
  const sb = await cached(base + META.sec.f, n => { dataGot += n; tick(); });
  const sn = META.sec.n; SSCALE = new Float32Array(sb.slice(0, sn * 4)); SROWS = new Int8Array(sb, sn * 4, sn * DIMS);
  // verse index -> section index (sections in canonical order, each starting at [book, chapter, verse])
  OFF = META.ch.map(() => []); VB = new Uint32Array(META.n);
  { let j = 0; META.ch.forEach((chs, b) => chs.forEach((cnt, c0) => { OFF[b][c0] = j; for (let v = 1; v <= cnt; v++, j++) VB[j] = (b + 1) * 1e6 + (c0 + 1) * 1e3 + v; })); }
  SEC_OF = new Uint16Array(META.n); let i = 0, si = -1; const ss = META.secStart;
  META.ch.forEach((chs, b) => chs.forEach((cnt, c0) => { for (let v = 1; v <= cnt; v++, i++) { while (si + 1 < ss.length && (ss[si + 1][0] < b || (ss[si + 1][0] === b && (ss[si + 1][1] < c0 + 1 || (ss[si + 1][1] === c0 + 1 && ss[si + 1][2] <= v))))) si++; SEC_OF[i] = Math.max(0, si); } }));
  // 1b) the King James text itself (the app's bibles/kjv.json.gz), unpacked here so the page never has to parse 4 MB to show results
  const kb = await cached(base + "bibles/kjv.json.gz", n => { dataGot += n; tick(); });
  const u8 = new Uint8Array(kb), txt = u8[0] === 0x1f && u8[1] === 0x8b ? await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"))).text() : new TextDecoder().decode(u8);
  KJV = JSON.parse(txt).b;
  // 2) the model (Transformers.js keeps its files in the same cache)
  T = T || await import(m.tjsUrl);
  T.env.allowLocalModels = false; T.env.useBrowserCache = false; T.env.useCustomCache = true; T.env.customCache = await caches.open(CACHE);
  try { T.env.backends.onnx.wasm.numThreads = 1; } catch (e) {}
  const files = {};
  ex = await T.pipeline("feature-extraction", META.model, { revision: META.rev, dtype: META.dtype, device: "wasm",
    progress_callback: x => { if (!x || !x.file) return; if (x.status === "progress" || x.status === "done") { const f = files[x.file] || (files[x.file] = { l: 0, t: 0 }); if (x.total) f.t = x.total; f.l = x.status === "done" ? f.t : (x.loaded || 0); }
      let l = 0; for (const k in files) l += files[k].l; modelGot = l; tick(); } });
  await ex("warm up", { pooling: META.pool, normalize: true });
  tick(true);
  post({ t: "ready", id: m.id, n: META.n });
}

// --- ranking (pure; also run by the build's node test) ---
// indices of the m largest values, best first (a short running list, no full sort)
function topIdx(a, m) {
  const top = [];
  for (let r = 0; r < a.length; r++) { const v = a[r]; if (top.length < m || v > a[top[top.length - 1]]) { if (top.length === m) top.pop(); let j = top.length; top.push(r); while (j > 0 && a[top[j - 1]] < v) { top[j] = top[j - 1]; j--; } top[j] = r; } }
  return top;
}
function kth(arr, k) { const a = Float32Array.from(arr).sort(); return a[Math.max(0, a.length - 1 - k)]; }
function rank(qv, kw, k) {
  const n = META.n, D = DIMS, sem = new Float32Array(n), mix = META.mix;
  for (let r = 0, o = 0; r < n; r++, o += D) { let s = 0; for (let d = 0; d < D; d++) s += ROWS[o + d] * qv[d]; sem[r] = s * SCALE[r]; }
  const sn = META.sec.n, secS = new Float32Array(sn);
  for (let r = 0, o = 0; r < sn; r++, o += D) { let s = 0; for (let d = 0; d < D; d++) s += SROWS[o + d] * qv[d]; secS[r] = s * SSCALE[r]; }
  let hi = -9; for (let r = 0; r < n; r++) if (sem[r] > hi) hi = sem[r];
  const lo = kth(sem, mix.semTop - 1), shi = kth(secS, 0), slo = kth(secS, mix.secTop);
  const kws = new Float32Array(n); let ktop = 0; (kw || []).forEach(x => { if (x[1] > ktop) ktop = x[1]; });
  if (ktop > 0) kw.forEach(x => { if (x[0] >= 0 && x[0] < n) kws[x[0]] = Math.max(kws[x[0]], x[1] / ktop); });
  const clip = x => x < 0 ? 0 : x > 1 ? 1 : x, f = new Float32Array(n), sd = hi - lo + 1e-9, ssd = shi - slo + 1e-9;
  for (let r = 0; r < n; r++) f[r] = mix.w * clip((sem[r] - lo) / sd) + (1 - mix.w) * kws[r] + mix.g * clip((secS[SEC_OF[r]] - slo) / ssd);
  // the best few by the blended score, then the best verse by meaning alone that isn't listed yet
  const fo = topIdx(f, k + 2), so = topIdx(sem, k + 2), nf = Math.max(1, k - mix.semPick), out = fo.slice(0, nf);
  for (const r of so) { if (out.length >= nf + mix.semPick) break; if (out.indexOf(r) < 0) out.push(r); }
  for (const r of fo) { if (out.length >= k) break; if (out.indexOf(r) < 0) out.push(r); }
  return { hits: out.slice(0, k).map(r => [r, f[r], sem[r]]), topCos: hi };
}
async function query(m) {
  const t0 = performance.now();
  const o = await ex(META.prefix + String(m.q || "").slice(0, 300), { pooling: META.pool, normalize: true });
  const t1 = performance.now();
  // keyword hits arrive as [book, chapter, verse, score]; hits leave as [book, chapter, verse, score, cosine]
  const kw = (m.kw || []).map(x => [OFF[x[0]] && OFF[x[0]][x[1] - 1] != null ? OFF[x[0]][x[1] - 1] + x[2] - 1 : -1, x[3]]);
  const r = rank(o.data, kw, Math.min(12, Math.max(1, m.k || 5)));
  const hits = r.hits.map(h => { const p = VB[h[0]], b = Math.floor(p / 1e6) - 1, c = Math.floor(p / 1e3) % 1e3, v = p % 1e3, t = KJV && KJV[b] && KJV[b][c - 1] && KJV[b][c - 1][v - 1];
    return [b, c, v, +h[1].toFixed(4), +h[2].toFixed(4), String(t || "").replace(/\u00b6\s*/g, "").replace(/\s+/g, " ").trim()]; });
  post({ t: "res", id: m.id, hits: hits, topCos: r.topCos, ms: Math.round(performance.now() - t0), embedMs: Math.round(t1 - t0) });
}

self.onmessage = async e => {
  const m = e.data || {};
  try {
    if (m.t === "init") { if (!initP) initP = init(m).catch(err => { initP = null; throw err; }); else await initP.then(() => post({ t: "ready", id: m.id, n: META.n })); await initP; return; }
    if (m.t === "query") { if (!ex) throw new Error("not-ready"); await query(m); return; }
    if (m.t === "drop") { try { await caches.delete(CACHE); } catch (x) {} ex = null; ROWS = SROWS = null; initP = null; post({ t: "dropped", id: m.id }); return; }
  } catch (err) { post({ t: "err", id: m.id, error: String(err && err.message || err) }); }
};
self.__vsCore = { rank: rank, setData: d => { META = d.META; ROWS = d.ROWS; SCALE = d.SCALE; SROWS = d.SROWS; SSCALE = d.SSCALE; SEC_OF = d.SEC_OF; DIMS = d.META.dims; } };
