// Bibley 10.10.4: translation licensing rules (static checks, no network).
// Run: node tests/licensing.test.js
const fs = require("fs"), path = require("path");
const R = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(R, f), "utf8");
const html = read("index.html"), sw = read("sw.js"), doc = read("docs/TRANSLATIONS.md");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL:", m); } };

// the version picker
const g = html.slice(html.indexOf("const VERSION_GROUPS = ["), html.indexOf("const VERSIONS = VERSION_GROUPS"));
const ids = [...g.matchAll(/\["([a-z0-9-]+)","/g)].map(m => m[1]);
ok(ids.length >= 30, "found the version list (" + ids.length + ")");
const removed = JSON.parse(html.match(/const REMOVED_VERSIONS = (\{[^}]+\})/)[1].replace(/(\w+):/g, '"$1":'));
for (const id of Object.keys(removed)) {
  ok(!ids.includes(id), "removed translation still offered: " + id);
  ok(ids.includes(removed[id]), id + " falls back to a translation that exists: " + removed[id]);
  ok(/^(kjv|bsb|web|asv|dra)$/.test(removed[id]), id + " falls back to a public-domain bundle");
  ok(new RegExp("\\| " + id + " \\|").test(doc), "docs/TRANSLATIONS.md lists removed " + id);
}
for (const id of ids) ok(new RegExp("\\| " + id.replace("-", "\\-") + "[ ,|]").test(doc) || (id.startsWith("oeb") && doc.includes("| oeb-us, oeb-cw |")), "docs/TRANSLATIONS.md documents " + id);
// no copyrighted source without permission
ok(!/bolls\.life\/get-text/.test(html), "no chapter loader for bolls.life");
ok(!/fetchBollsChapter|BOLLS_CODES/.test(html), "bolls.life code removed");
for (const f of fs.readdirSync(R).filter(f => /\.js$/.test(f) && f !== "sw.js")) ok(!/https:\/\/bolls\.life/.test(read(f)), f + " fetches nothing from bolls.life");
// service worker caches only free texts
const hosts = JSON.parse(sw.match(/const TEXT_HOSTS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
ok(hosts.every(h => ["bible-api.com", "bible.helloao.org"].includes(h)), "TEXT_HOSTS only public-domain/open sources: " + hosts);
for (const h of ["bolls.life", "labs.bible.org", "api.esv.org"]) { ok(!hosts.includes(h), "SW never caches " + h); ok(sw.includes("'" + h + "'") && /NO_KEEP_HOSTS/.test(sw), "SW purges old " + h + " copies"); }
// claims
const settings = read("bibley-settings.js");
ok(!/15 public-domain/i.test(settings + read("bibley-studio.js") + html), "no '15 public-domain Bibles' claim");
ok(/CC BY-SA 4\.0/.test(settings), "Privacy/Offline text names CC BY-SA");
// ESV rules
ok(/function aiMaySeeText\(v\)\{ return String\(v\|\|""\)\.toLowerCase\(\)!=="esv"; \}/.test(html), "aiMaySeeText refuses the ESV");
ok((html.match(/aiMaySeeText\(p\.version\)/g) || []).length >= 4, "chat context, cloud context, Pro prompt and read-aloud check the ESV");
ok(/aiVer\(ps\.p\.version\)/.test(read("bibley-study.js")) && /aiSee\(it\.version\)/.test(read("bibley-scroll.js")), "passage study / quiz / Scroll Ask check the ESV");
ok(/Users may not copy or download more than 500 verses/.test(html) && /href="https:\/\/www\.esv\.org"|esvLink\.href="https:\/\/www\.esv\.org"/.test(html), "Crossway notice + esv.org link");
ok(/a\.href="https:\/\/netbible\.org"/.test(html), "(NET) linked to netbible.org");
ok(/function noBulkDownload\(v\)\{[^}]*v==="net" \|\| v==="esv"/.test(html), "no whole-Bible download of ESV/NET");
// root files
ok(fs.existsSync(path.join(R, "LICENSE")) && /All rights reserved/.test(read("LICENSE")) && /TODO for Oliver/.test(read("LICENSE")), "LICENSE placeholder");
const tp = read("THIRD-PARTY-NOTICES.md");
for (const s of ["STEPBible", "CC BY 4.0", "Berean Standard Bible", "World English Bible", "CC BY-SA 4.0", "Theographic"]) ok(tp.includes(s), "THIRD-PARTY-NOTICES mentions " + s);
// ESV memory cap
const m = html.match(/function trimEsvMemory\(keep\)\{[\s\S]*?\n  \}/)[0];
let cache = {}; const fn = new Function("cache", m + "; return trimEsvMemory;")(cache);
for (let c = 1; c <= 30; c++) { cache["esv/John/" + c] = Array.from({ length: 30 }, (_, i) => ({ verse: i + 1, text: "x" })); fn("esv/John/" + c); }
const kept = Object.keys(cache).reduce((n, k) => n + cache[k].length, 0);
ok(kept <= 500 && cache["esv/John/30"], "ESV session memory stays within 500 verses (" + kept + ") and keeps the open chapter");
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
