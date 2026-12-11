/* tools/b3-node-env.js - loads bibley-local-ai.js + bibley-v3.js in Node (no browser) for tests.
   Files are read from the repo folder instead of fetched; Cache Storage / IndexedDB are absent, so everything loads fresh.
   Usage: const env = await require("./b3-node-env")(); env.V3.understand("explain John 3:16", ctx) */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), zlib = require("zlib");
const ROOT = path.resolve(__dirname, "..");
module.exports = async function load(opts) {
  opts = opts || {};
  const noop = function () {};
  const el = () => ({ style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, setAttribute: noop, appendChild: noop, addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], remove: noop });
  const store = {};
  const g = {
    console: opts.quiet ? { log: noop, warn: noop, error: noop, info: noop } : console,
    setTimeout, clearTimeout, setInterval, clearInterval, TextEncoder, TextDecoder, URL, Promise, Blob, Response,
    atob: s => Buffer.from(s, "base64").toString("binary"), btoa: s => Buffer.from(s, "binary").toString("base64"),
    location: { hostname: "localhost", href: "http://localhost/", origin: "http://localhost" },
    navigator: { onLine: true, userAgent: "node", hardwareConcurrency: 4 },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: { readyState: "loading", addEventListener: noop, removeEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, head: el(), body: el(), documentElement: el() },
    addEventListener: noop, removeEventListener: noop, dispatchEvent: noop,
    fetch: async function (url) {
      const f = path.join(ROOT, String(url).replace(/^https?:\/\/[^/]+\/(Bibley-\/)?/, "").split("?")[0]);
      if (!fs.existsSync(f)) return { ok: false, status: 404, json: async () => { throw new Error("404"); } };
      const buf = fs.readFileSync(f);
      return { ok: true, status: 200, clone() { return this; }, json: async () => JSON.parse(buf.toString("utf8")), text: async () => buf.toString("utf8"), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
    }
  };
  // no DecompressionStream in the sandboxed copy: hand the KJV over already unzipped
  const realFetch = g.fetch;
  g.fetch = async function (url) { if (/kjv\.json\.gz$/.test(url)) { const s = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, "bibles/kjv.json.gz"))); return { ok: true, status: 200, arrayBuffer: async () => s.buffer.slice(s.byteOffset, s.byteOffset + s.byteLength) }; } return realFetch(url); };
  g.window = g; g.self = g; g.globalThis = g;
  vm.createContext(g);
  ["bibley-local-ai.js", "bibley-v3.js"].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), g, { filename: f }));
  await g.BibleyLocalAI.ensureKJV();
  return { win: g, L: g.BibleyLocalAI, V3: g.BibleyV3 };
};
