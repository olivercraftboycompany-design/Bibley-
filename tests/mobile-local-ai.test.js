"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
let pass = 0, fail = 0;
function ok(cond, name, extra) { if (cond) pass++; else { fail++; console.log("FAIL: " + name + (extra !== undefined ? "  -> " + JSON.stringify(extra) : "")); } }
const SRC = ["bibley-local-ai.js", "bibley-offline-assistant.js", "bibley-verse-search.js"].map((f) => [f, fs.readFileSync(path.join(ROOT, f), "utf8")]);

function boot(nav, opts) {
  opts = opts || {};
  const noop = () => {}, store = {}, fetched = [], workers = [];
  const el = () => ({ style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, setAttribute: noop, appendChild: noop, addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], remove: noop });
  const g = {
    console: { log: noop, warn: noop, error: noop, info: noop }, setTimeout: (f, ms) => (ms >= 3000 ? 0 : setTimeout(f, ms)), clearTimeout, setInterval: () => 0, clearInterval: noop,
    TextEncoder, TextDecoder, URL, Promise, Blob, Response, WebAssembly,
    location: { hostname: "localhost", href: "http://localhost/", origin: "http://localhost" },
    navigator: Object.assign({ onLine: true, hardwareConcurrency: 8 }, nav),
    screen: opts.screen || { width: 1920, height: 1080 }, innerWidth: (opts.screen || {}).width || 1920, innerHeight: (opts.screen || {}).height || 1080,
    matchMedia: (q) => ({ matches: q === "(pointer: coarse)" ? !!opts.coarse : q === "(any-pointer: fine)" ? !opts.coarse : false }),
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    document: { readyState: "complete", addEventListener: noop, removeEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, head: el(), body: el(), documentElement: el() },
    addEventListener: noop, removeEventListener: noop, dispatchEvent: noop,
    fetch: async (u) => { fetched.push(String(u)); return { ok: false, status: 404, json: async () => ({}) }; },
    Worker: function (u) { workers.push(String(u)); this.postMessage = noop; this.terminate = noop; },
    caches: { open: async () => ({ match: async () => null, put: noop, keys: async () => [] }), delete: async () => true }
  };
  if (opts.prefs) Object.assign(store, opts.prefs);
  g.window = g; g.self = g; g.globalThis = g;
  vm.createContext(g);
  SRC.forEach(([f, s]) => vm.runInContext(s, g, { filename: f }));
  return { g, fetched, workers };
}
const DESK = { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36", maxTouchPoints: 0, deviceMemory: 8, userAgentData: { mobile: false } };
const CASES = [
  ["UA-CH mobile", { userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile Safari/537.36", userAgentData: { mobile: true }, maxTouchPoints: 5, deviceMemory: 8 }, { screen: { width: 412, height: 915 }, coarse: true }],
  ["iPhone UA", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148", maxTouchPoints: 5 }, { screen: { width: 390, height: 844 }, coarse: true }],
  ["iPad desktop-mode UA", { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", maxTouchPoints: 5 }, { screen: { width: 820, height: 1180 }, coarse: true }],
  ["Android tablet", { userAgent: "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131.0 Safari/537.36", maxTouchPoints: 10, deviceMemory: 8 }, { screen: { width: 800, height: 1280 }, coarse: true }],
  ["touch + small screen, plain UA", { userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36", maxTouchPoints: 5, deviceMemory: 8 }, { screen: { width: 600, height: 960 }, coarse: true }],
  ["low memory desktop", Object.assign({}, DESK, { deviceMemory: 2 }), {}]
];
(async () => {
  { const { g } = boot(DESK, { prefs: { bibley_ai_engine_v1: JSON.stringify({ mode: "local", localPicked: true, modelId: "bibley-3.0" }) } }); const LA = g.BibleyLocalAI;
    ok(LA.localAllowed() === true, "desktop: local AI allowed");
    ok(LA.getConfig().mode === "local", "desktop: a chosen on-device engine stays on");
    const touchLaptop = boot(Object.assign({}, DESK, { maxTouchPoints: 10 }), { screen: { width: 1920, height: 1080 }, coarse: false });
    ok(touchLaptop.g.BibleyLocalAI.localAllowed() === true, "touch laptop with a fine pointer and big screen: local AI allowed"); }
  for (const [name, nav, o] of CASES) {
    const prefs = { bibley_ai_engine_v1: JSON.stringify({ mode: "local", localPicked: true, modelId: "bibley-3.0" }), bibley_v3_v1: JSON.stringify({ lite: false }), bibley_vsearch_v1: JSON.stringify({ on: true, saved: false }) };
    const { g, fetched, workers } = boot(nav, Object.assign({ prefs }, o)); const LA = g.BibleyLocalAI;
    ok(LA.localAllowed() === false, name + ": local AI off", LA.noLocalReason());
    ok(LA.getConfig().mode === "cloud", name + ": engine forced to the cloud chain");
    ok(g.BibleyV3.prefs().lite === true, name + ": Bibley 3.0 stays in look-up mode (no model)");
    let threw = null; try { await LA.loadModel(null, "bibley-4.0"); } catch (e) { threw = e; }
    ok(threw && threw.code === "device", name + ": loadModel refuses");
    ok((await LA.availability("bibley-4.0")).ok === false, name + ": availability says no");
    ok(g.BibleySmartSearch.isOn() === false, name + ": smart search reports off");
    ok((await g.BibleySmartSearch.setOn(true)) === false, name + ": smart search can't be turned on");
    let rej = false; try { await g.BibleySmartSearch.start(); } catch (e) { rej = true; }
    ok(rej, name + ": smart search start refuses");
    await new Promise((r) => setTimeout(r, 20));
    ok(!workers.some((w) => /bibley-ai-worker|vsearch-worker/.test(w)), name + ": no model worker started", workers);
    ok(!fetched.some((u) => /vector-verses-\d+\.bin|vector-headings\.bin|vector-meta\.json|\.gguf|huggingface/.test(u)), name + ": no model or vector-*.bin fetched", fetched);
  }
  console.log(pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL: crashed " + (e && e.stack || e)); process.exit(1); });
