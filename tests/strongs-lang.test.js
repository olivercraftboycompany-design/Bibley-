"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
const load = require(path.join(ROOT, "tools", "offline-assistant-node-env.js"));
let pass = 0, fail = 0;
function ok(cond, name, extra) { if (cond) pass++; else { fail++; console.log("FAIL: " + name + (extra !== undefined ? "  -> " + JSON.stringify(extra).slice(0, 300) : "")); } }
const HEB = /[\u0590-\u05FF]/, GRK = /[\u0370-\u03FF\u1F00-\u1FFF]/;

(async () => {
  const { V3 } = await load({ quiet: true });
  const h = await V3.strongs("H976"), g = await V3.strongs("G976");
  ok(h && h[0] !== "βίβλος" && HEB.test(h[0]), "H976 is Hebrew, not βίβλος", h && h[0]);
  ok(g && g[0] === "βίβλος", "G976 is βίβλος", g && g[0]);
  ok((await V3.strongs("h0976"))[0] === h[0], "h0976 = H976");
  ok(await V3.strongs("976") === null, "bare 976 has no language, no entry");
  ok(await V3.strongs("G9000") === null && await V3.strongs("H9000") === null, "out-of-range numbers return nothing");
  for (const id of ["H1", "H430", "H7965", "H8674"]) { const e = await V3.strongs(id); ok(e && HEB.test(e[0]) && !GRK.test(e[0]), id + " resolves to Hebrew", e && e[0]); }
  for (const id of ["G1", "G26", "G976", "G5624"]) { const e = await V3.strongs(id); ok(e && GRK.test(e[0]) && !HEB.test(e[0]), id + " resolves to Greek", e && e[0]); }

  const a1 = await V3.generate("H976", {});
  ok(/\*\*H976 /.test(a1.text) && !/βίβλος/.test(a1.text), "answer for H976 never shows βίβλος", a1.text.slice(0, 120));
  const a2 = await V3.generate("G976", {});
  ok(/\*\*G976 βίβλος/.test(a2.text) && !/H976/.test(a2.text), "answer for G976 shows βίβλος", a2.text.slice(0, 120));
  const a3 = await V3.generate("Strong's 976", {});
  ok(/two different words/.test(a3.text) && /\*\*H976 [^*]*[\u0590-\u05FF]/.test(a3.text) && /\*\*G976 βίβλος/.test(a3.text), "bare Strong's 976 labels each word with its own language", a3.text.slice(0, 160));
  ok(!/\*\*H976 βίβλος/.test(a3.text), "bare Strong's 976 never pairs H976 with βίβλος");

  const g2 = { console: { log() {}, warn() {}, error() {} }, TextDecoder, Blob, Response, postMessage: null };
  g2.self = g2;
  g2.fetch = async (url) => { const f = path.join(ROOT, String(url)); if (!fs.existsSync(f)) return { ok: false, status: 404 }; const t = fs.readFileSync(f, "utf8"); return { ok: true, status: 200, json: async () => JSON.parse(t) }; };
  vm.createContext(g2);
  const wsrc = fs.readFileSync(path.join(ROOT, "bibley-tools-worker.js"), "utf8");
  vm.runInContext(wsrc, g2);
  const job = (args) => new Promise((res) => { g2.postMessage = (m) => res(m.result || m); g2.onmessage({ data: { id: 1, type: "lex.search", args } }); });
  const r1 = await job({ q: "H976" });
  ok(r1.hits.length === 1 && r1.hits[0].id === "H976" && r1.hits[0].w !== "βίβλος", "lexicon search H976 -> Hebrew only", r1.hits);
  const r2 = await job({ q: "G976" });
  ok(r2.hits.length === 1 && r2.hits[0].w === "βίβλος", "lexicon search G976 -> βίβλος", r2.hits);
  const r3 = await job({ q: "976", lang: "H" });
  ok(r3.hits.length === 1 && r3.hits[0].pre === "H" && r3.hits[0].w !== "βίβλος", "Hebrew tab + 976 -> no Greek word", r3.hits);
  const r4 = await job({ q: "976" });
  ok(r4.hits.length === 2 && r4.hits.some((x) => x.id === "G976" && x.w === "βίβλος") && r4.hits.some((x) => x.id === "H976" && x.w !== "βίβλος"), "both tab + 976 -> each id with its own word", r4.hits);

  console.log(pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL: crashed " + (e && e.stack || e)); process.exit(1); });
