// Bibley Offline AI (Gemma) - download + verify worker. 2026-12-29, sw bibley-v162.
// Saves preset Gemma GGUF shards into the Origin Private File System (OPFS) under bibley-gemma/<modelId>/,
// resumes with HTTP Range, checks each file's byte length and SHA-256 against the catalog's SHA256SUMS,
// and keeps a manifest.json per model. Nothing here ever uploads anything.
// The download design is inspired by MobiInfer-Android's Model Manager (resume from a partial file, reset a partial
// file that is longer than expected, verify against SHA256SUMS, a per-model directory); this is Bibley's own code.
"use strict";
const ROOT_DIR = "bibley-gemma";
const jobs = new Map(); // modelId -> { ac, cancel }
const post = m => self.postMessage(m);

// ---------- SHA-256 (incremental, FIPS 180-4) ----------
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
class Sha256 {
  constructor() { this.h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]); this.w = new Uint32Array(64); this.buf = new Uint8Array(64); this.bl = 0; this.len = 0; }
  block(b, o) {
    const w = this.w, h = this.h;
    for (let i = 0; i < 16; i++) { const j = o + i * 4; w[i] = (b[j] << 24) | (b[j + 1] << 16) | (b[j + 2] << 8) | b[j + 3]; }
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15], y = w[i - 2];
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3), s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let a = h[0], bb = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7)), ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10)), mj = (a & bb) ^ (a & c) ^ (bb & c);
      const t2 = (S0 + mj) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + bb) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0; h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
  }
  update(d) {
    let i = 0; const n = d.length; this.len += n;
    if (this.bl) { while (this.bl < 64 && i < n) this.buf[this.bl++] = d[i++]; if (this.bl === 64) { this.block(this.buf, 0); this.bl = 0; } }
    for (; i + 64 <= n; i += 64) this.block(d, i);
    while (i < n) this.buf[this.bl++] = d[i++];
    return this;
  }
  hex() {
    const bits = this.len * 8, pad = new Uint8Array(((this.bl < 56) ? 56 : 120) - this.bl + 8); pad[0] = 0x80;
    const hi = Math.floor(bits / 0x100000000), lo = bits >>> 0, L = pad.length;
    pad[L - 8] = hi >>> 24; pad[L - 7] = hi >>> 16; pad[L - 6] = hi >>> 8; pad[L - 5] = hi; pad[L - 4] = lo >>> 24; pad[L - 3] = lo >>> 16; pad[L - 2] = lo >>> 8; pad[L - 1] = lo;
    this.len -= 0; const keep = this.len; this.update(pad); this.len = keep;
    return Array.from(this.h, x => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }
}

// ---------- OPFS helpers (sync access handles, with a writable-stream fallback) ----------
async function rootDir() { return (await navigator.storage.getDirectory()).getDirectoryHandle(ROOT_DIR, { create: true }); }
async function modelDir(id, create) { return (await rootDir()).getDirectoryHandle(id, { create: !!create }); }
async function readManifest(dir) {
  try { const f = await (await dir.getFileHandle("manifest.json")).getFile(); return JSON.parse(await f.text()) || { files: {} }; } catch (e) { return { files: {} }; }
}
async function writeManifest(dir, man) {
  const bytes = new TextEncoder().encode(JSON.stringify(man));
  const fh = await dir.getFileHandle("manifest.json", { create: true });
  const h = await open(fh);
  try { await h.truncate(0); await h.write(bytes, 0); await h.flush(); } finally { await h.close(); }
}
// One small interface over both OPFS write paths.
async function open(fh) {
  if (typeof fh.createSyncAccessHandle === "function") {
    const ah = await fh.createSyncAccessHandle();
    return { size: async () => ah.getSize(), truncate: async n => ah.truncate(n), write: async (b, at) => ah.write(b, { at }),
      read: async (b, at) => ah.read(b, { at }), flush: async () => ah.flush(), close: async () => ah.close() };
  }
  if (typeof fh.createWritable === "function") {
    let ws = await fh.createWritable({ keepExistingData: true });
    return { size: async () => (await fh.getFile()).size, truncate: async n => ws.truncate(n), write: async (b, at) => ws.write({ type: "write", position: at, data: b }),
      read: async (b, at) => { const f = await fh.getFile(); const ab = await f.slice(at, at + b.length).arrayBuffer(); b.set(new Uint8Array(ab)); return ab.byteLength; },
      flush: async () => { await ws.close(); ws = await fh.createWritable({ keepExistingData: true }); }, close: async () => { try { await ws.close(); } catch (e) {} } };
  }
  throw new Error("This browser can't save AI models on the device");
}

async function hashFile(h, size, onBytes, isDead) {
  const sha = new Sha256(), CH = 8 * 1048576, buf = new Uint8Array(CH);
  let at = 0, last = 0;
  while (at < size) {
    if (isDead()) throw Object.assign(new Error("aborted"), { name: "AbortError" });
    const n = await h.read(buf.length > size - at ? buf.subarray(0, size - at) : buf, at);
    if (!n) throw new Error("read failed at " + at);
    sha.update(n === buf.length ? buf : buf.subarray(0, n)); at += n;
    const now = Date.now(); if (now - last > 200) { last = now; onBytes(at); }
  }
  onBytes(at);
  return sha.hex();
}

async function download(m) {
  const { id, files } = m;
  const ac = new AbortController(), job = { ac, cancel: false };
  jobs.set(id, job);
  const dead = () => ac.signal.aborted;
  const total = files.reduce((a, f) => a + f.bytes, 0);
  let doneBytes = 0, cur = null, lastPost = 0, t0 = Date.now(), b0 = 0;
  const prog = (phase, inFile, force) => {
    const now = Date.now(); if (!force && now - lastPost < 200) return; lastPost = now;
    const loaded = doneBytes + inFile, secs = (now - t0) / 1000;
    post({ t: "prog", id, phase, loaded, total, file: cur, bps: secs > 0.5 ? Math.round((loaded - b0) / secs) : 0 });
  };
  try {
    const dir = await modelDir(id, true);
    const man = await readManifest(dir); man.files = man.files || {};
    for (const f of files) {
      cur = f.name;
      const ok = man.files[f.name];
      const fh = await dir.getFileHandle(f.name, { create: true });
      if (ok && ok.sha256 === f.sha256 && ok.bytes === f.bytes && (await fh.getFile()).size === f.bytes) { doneBytes += f.bytes; prog("download", 0, true); continue; }
      const h = await open(fh);
      try {
        let off = await h.size();
        if (off > f.bytes) { await h.truncate(0); off = 0; }      // a partial file longer than the real one is stale
        if (!b0 && off) { b0 = doneBytes + off; t0 = Date.now(); }
        if (off < f.bytes) {
          const res = await race(f.urls, off, ac.signal);
          if (off && res.status !== 206) { await h.truncate(0); off = 0; }  // the server ignored Range: start this file again
          const rd = res.body.getReader();
          for (;;) {
            const { done, value } = await rd.read();
            if (done) break;
            if (off + value.length > f.bytes) throw new Error(f.name + " is bigger than expected");
            await h.write(value, off); off += value.length;
            prog("download", off);
          }
          await h.flush();
        }
        if (off !== f.bytes) throw new Error(f.name + ": got " + off + " of " + f.bytes + " bytes");
        prog("verify", 0, true);
        const hex = await hashFile(h, f.bytes, n => prog("verify", n), dead);
        if (hex !== f.sha256) { await h.truncate(0); throw Object.assign(new Error("Checksum didn't match for " + f.name + ", so the file was removed. Download again."), { code: "sha" }); }
        man.files[f.name] = { bytes: f.bytes, sha256: hex, verifiedAt: Date.now() };
        man.updated = Date.now();
      } finally { await h.close(); }
      await writeManifest(dir, man);
      doneBytes += f.bytes; prog("download", 0, true);
    }
    man.complete = files.every(f => man.files[f.name] && man.files[f.name].sha256 === f.sha256);
    man.catalog = m.catalog || 1;
    await writeManifest(dir, man);
    post({ t: "done", id, total, files: man.files });
  } catch (e) {
    if (job.cancel) { await removeDir(id); post({ t: "cancelled", id }); }
    else if (dead() || (e && e.name === "AbortError")) post({ t: "paused", id, loaded: await bytesOnDisk(id) });
    else post({ t: "err", id, error: String(e && e.message || e), code: e && e.code || "" });
  } finally { if (jobs.get(id) === job) jobs.delete(id); }
}

// Ask every source at once and keep the first that answers with data; close the others (MobiInfer races Hugging Face
// against ModelScope the same way). One source is just a fetch.
function race(urls, off, signal) {
  const opts = c => ({ headers: off ? { Range: "bytes=" + off + "-" } : {}, signal: c.signal, cache: "no-store", credentials: "omit", mode: "cors" });
  const ctrls = urls.map(() => new AbortController());
  const stop = () => ctrls.forEach(c => c.abort());
  signal.addEventListener("abort", stop, { once: true });
  return new Promise((resolve, reject) => {
    let left = urls.length, won = false, lastErr = null;
    urls.forEach((u, i) => {
      fetch(u, opts(ctrls[i])).then(res => {
        if (won || !res.ok) { if (!won) lastErr = new Error("HTTP " + res.status); try { res.body && res.body.cancel(); } catch (e) {} throw lastErr || new Error("lost"); }
        won = true; ctrls.forEach((c, k) => { if (k !== i) c.abort(); }); resolve(res);
      }).catch(e => { if (!won) { lastErr = lastErr || e; if (--left === 0) reject(signal.aborted ? Object.assign(new Error("aborted"), { name: "AbortError" }) : lastErr); } });
    });
  });
}

async function removeDir(id) { try { await (await rootDir()).removeEntry(id, { recursive: true }); } catch (e) {} }
async function bytesOnDisk(id) {
  let n = 0;
  try { const d = await modelDir(id, false); for await (const [name, h] of d.entries()) if (h.kind === "file" && name !== "manifest.json") n += (await h.getFile()).size; } catch (e) {}
  return n;
}
async function scan() {
  const out = {};
  try {
    const r = await rootDir();
    for await (const [id, h] of r.entries()) {
      if (h.kind !== "directory") continue;
      const man = await readManifest(h), sizes = {};
      let bytes = 0;
      for await (const [name, fh] of h.entries()) if (fh.kind === "file" && name !== "manifest.json") { const s = (await fh.getFile()).size; sizes[name] = s; bytes += s; }
      out[id] = { bytes, sizes, manifest: man };
    }
  } catch (e) {}
  return out;
}

self.onmessage = async ev => {
  const m = ev.data || {};
  try {
    if (m.t === "dl") { if (!jobs.has(m.id)) download(m); return; }
    if (m.t === "pause") { const j = jobs.get(m.id); if (j) j.ac.abort(); else post({ t: "paused", id: m.id, loaded: await bytesOnDisk(m.id) }); return; }
    if (m.t === "cancel") { const j = jobs.get(m.id); if (j) { j.cancel = true; j.ac.abort(); } else { await removeDir(m.id); post({ t: "cancelled", id: m.id }); } return; }
    if (m.t === "delete") { const j = jobs.get(m.id); if (j) { j.cancel = true; j.ac.abort(); } await removeDir(m.id); post({ t: "deleted", id: m.id, rid: m.rid }); return; }
    if (m.t === "scan") { post({ t: "scan", rid: m.rid, models: await scan() }); return; }
    if (m.t === "sha") { post({ t: "sha", rid: m.rid, hex: new Sha256().update(new Uint8Array(m.bytes)).hex() }); return; } // self-test
  } catch (e) { post({ t: "err", id: m.id, rid: m.rid, error: String(e && e.message || e) }); }
};
