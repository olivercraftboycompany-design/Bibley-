#!/usr/bin/env node
// Builds the small reference files the native Reference screens bundle (so they open offline on first launch).
// Everything is read from the web app (repo root), which stays the source of truth:
//   lostbooks.js       -> lost-books-catalog.json (BOOKS, GROUPS, GROUP_NOTE, SKIPPED)
//   bibley-family.js   -> family-tree.json (the Family tree's people list, Luke 3 line included)
//   *-index.json       -> copied as is (dictionary, Church Fathers, Summa, Catena Aurea indexes)
// Usage: node android/feature/reference/tools/gen-reference-assets.mjs [--check]
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const out = path.resolve(here, "../src/main/assets/reference");
const check = process.argv.includes("--check");

function between(src, start, end) {
  const a = src.indexOf(start); if (a < 0) throw new Error("missing " + start);
  const b = src.indexOf(end, a); if (b < 0) throw new Error("missing " + end);
  return src.slice(a, b);
}

const files = {};

// Lost Books catalog.
{
  const src = fs.readFileSync(path.join(root, "lostbooks.js"), "utf8");
  const code = between(src, "const BOOKS = [", "let warningAccepted") + ";({BOOKS,GROUPS,GROUP_NOTE,SKIPPED})";
  const r = vm.runInNewContext(code, {});
  files["lost-books-catalog.json"] = JSON.stringify({ v: 1, groups: r.GROUPS, groupNote: r.GROUP_NOTE, skipped: r.SKIPPED, books: r.BOOKS });
}

// Family tree.
{
  const src = fs.readFileSync(path.join(root, "bibley-family.js"), "utf8");
  const code = between(src, "const P = [", "const byId") + ";P";
  const P = vm.runInNewContext(code, {});
  files["family-tree.json"] = JSON.stringify({ v: 1, p: P });
}

for (const f of ["eastons-dictionary-index.json", "church-fathers-index.json", "summa-theologica-index.json", "catena-aurea-index.json"]) {
  files[f] = JSON.stringify(JSON.parse(fs.readFileSync(path.join(root, f), "utf8")));
}

fs.mkdirSync(out, { recursive: true });
let stale = [];
for (const [name, text] of Object.entries(files)) {
  const p = path.join(out, name);
  const cur = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
  if (cur === text) continue;
  if (check) stale.push(name); else fs.writeFileSync(p, text);
}
if (check && stale.length) { console.error("Out of date (run gen-reference-assets.mjs): " + stale.join(", ")); process.exit(1); }
console.log(check ? "reference assets up to date" : "wrote " + Object.keys(files).length + " files to " + out);
