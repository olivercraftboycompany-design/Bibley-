// Writes core/bible/src/main/resources/bibley/versions.json from the web app's own tables (bibley-app.js +
// bible-languages.js), so the native version picker lists exactly the web's versions, groups and sources.
//   node android/tools/gen-versions.mjs          (run from the repo root or anywhere)
// CI runs it with --check and fails when the file is out of date.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const app = fs.readFileSync(path.join(root, "bibley-app.js"), "utf8");
const langs = fs.readFileSync(path.join(root, "bible-languages.js"), "utf8");
const start = app.indexOf("  const JSON_BIBLES = {");
const end = app.indexOf("  function noBulkDownload");
if (start < 0 || end < 0) throw new Error("bibley-app.js layout changed: update android/tools/gen-versions.mjs");
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(langs, ctx);
vm.runInContext("(function(){" + app.slice(start, end) +
  "\nwindow.out={JSON_BIBLES,VERSION_GROUPS,BOLLS_CODES,BOLLS_BOOKS,BAPI_IDS,HAO_IDS,HAO_LIC};})()", ctx);
const o = ctx.window.out;
const dirOf = v => (o.JSON_BIBLES[v] && o.JSON_BIBLES[v].dir) || ({ arbnav: "rtl", hbomas: "rtl" })[v] || "ltr";
const langOf = v => (o.JSON_BIBLES[v] && o.JSON_BIBLES[v].lang) || ({ arbnav: "ar", hbomas: "he", benirv: "bn", rccv: "ro", bkr: "cs", cherokee: "chr" })[v] || "en";
const bundled = new Set(fs.readdirSync(path.join(root, "bibles")).filter(f => f.endsWith(".json.gz")).map(f => f.replace(".json.gz", "")));
function source(v) {
  if (v === "hebmss" || v === "grkmss") return "MANUSCRIPT";
  const jb = o.JSON_BIBLES[v];
  if (jb) return jb.remote ? "REMOTE_FILE" : bundled.has(v) ? "BUNDLED" : "REMOTE_FILE";
  if (o.BOLLS_CODES[v]) return "BOLLS";
  if (o.HAO_IDS[v]) return "HELLOAO";
  if (v === "net") return "NET";
  return "BIBLE_API";
}
const groups = o.VERSION_GROUPS.map(([name, list]) => ({
  name,
  versions: list.map(([id, label]) => {
    const jb = o.JSON_BIBLES[id] || {};
    const e = { id, label, lang: langOf(id), source: source(id) };
    if (dirOf(id) === "rtl") e.rtl = true;
    if (jb.lic) e.license = jb.lic;
    if (jb.hao) e.hao = jb.hao;
    if (jb.live) e.live = true;
    if (jb.remote) { e.bytes = jb.bytes || 0; if (jb.sha) e.sha = jb.sha; }
    if (o.BOLLS_CODES[id]) e.bolls = o.BOLLS_CODES[id];
    if (o.BOLLS_BOOKS[id]) e.books = o.BOLLS_BOOKS[id];
    if (o.HAO_IDS[id]) e.haoLive = o.HAO_IDS[id];
    if (o.BAPI_IDS[id]) e.bibleApi = o.BAPI_IDS[id];
    if (o.HAO_LIC[id]) e.licenseNote = o.HAO_LIC[id];
    return e;
  })
}));
const json = JSON.stringify({ generatedFrom: "bibley-app.js + bible-languages.js", groups }, null, 1) + "\n";
const out = path.join(here, "../core/bible/src/main/resources/bibley/versions.json");
if (process.argv.includes("--check")) {
  if (!fs.existsSync(out) || fs.readFileSync(out, "utf8") !== json) { console.error("versions.json is out of date: run node android/tools/gen-versions.mjs"); process.exit(1); }
} else fs.writeFileSync(out, json);
console.log(groups.length + " groups, " + groups.reduce((a, g) => a + g.versions.length, 0) + " versions");
