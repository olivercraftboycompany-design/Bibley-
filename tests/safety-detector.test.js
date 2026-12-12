/* Bibley 10.10.1: unit test of the shared crisis detector (bibley-safety.js) and its server copy (cloudflare/worker.js).
   Run: node tests/safety-detector.test.js   (no network, no AI) */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, "safety-cases.json"), "utf8"));
const block = (file) => {
  const s = fs.readFileSync(path.join(root, file), "utf8");
  const a = s.indexOf("/* BIBLEY-SAFETY-CORE BEGIN"), b = s.indexOf("/* BIBLEY-SAFETY-CORE END */");
  if (a < 0 || b < 0) throw new Error("no safety core block in " + file);
  return s.slice(a, b);
};
const client = block("bibley-safety.js"), server = block("cloudflare/worker.js");
let fail = 0, pass = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log("FAIL " + msg); } };
ok(client === server, "worker.js safety core is byte-identical to bibley-safety.js");
const load = (src) => { const ctx = {}; vm.runInNewContext(src + "\nthis.C = BSAFE_CORE;", ctx); return ctx.C; };
for (const [name, C] of [["client", load(client)], ["server", load(server)], ["module", require(path.join(root, "bibley-safety.js"))]]) {
  for (const [t, kind] of cases.crisis) { const r = C.check(t); ok(r && r.level === "crisis" && r.kind === kind, name + " crisis " + JSON.stringify(t) + " -> " + JSON.stringify(r) + " (want " + kind + ")"); }
  for (const t of cases.safe) { const r = C.check(t); ok(!r || r.level !== "crisis", name + " safe " + JSON.stringify(t) + " -> " + JSON.stringify(r)); }
  for (const t of cases.topic) { const r = C.check(t); ok(r && r.level === "topic", name + " topic " + JSON.stringify(t) + " -> " + JSON.stringify(r)); }
  for (const k of ["selfharm", "others", "abuse", "medical"]) {
    const p = C.plain(k), s = C.speech(k);
    ok(/911/.test(p) && /trusted adult/.test(p) && /safe|danger|emergency/i.test(p), name + " plain(" + k + ") has 911, safety question, trusted adult");
    if (k !== "medical") ok(/988/.test(p) && /741741/.test(p), name + " plain(" + k + ") has 988 and 741741");
    ok(!/\d+:\d+/.test(p), name + " plain(" + k + ") has no Scripture reference (verse is optional, after a tap)");
    ok(/9 1 1/.test(s), name + " speech(" + k + ") says 911");
  }
}
console.log("crisis cases: " + cases.crisis.length + ", non-crisis controls: " + cases.safe.length + ", topic: " + cases.topic.length);
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
