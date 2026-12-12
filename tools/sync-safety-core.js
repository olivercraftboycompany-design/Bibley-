/* Copies the crisis-detector CORE block from bibley-safety.js into cloudflare/worker.js (10.10.1).
   Run after editing bibley-safety.js: node tools/sync-safety-core.js  (tests/safety-detector.test.js fails if they differ) */
"use strict";
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const B = "/* BIBLEY-SAFETY-CORE BEGIN", E = "/* BIBLEY-SAFETY-CORE END */";
const src = fs.readFileSync(path.join(root, "bibley-safety.js"), "utf8");
const core = src.slice(src.indexOf(B), src.indexOf(E) + E.length);
const wp = path.join(root, "cloudflare", "worker.js"), w = fs.readFileSync(wp, "utf8");
const a = w.indexOf(B), b = w.indexOf(E);
if (a < 0 || b < 0) throw new Error("worker.js has no safety core block");
fs.writeFileSync(wp, w.slice(0, a) + core + w.slice(b + E.length));
console.log("synced " + core.length + " chars");
