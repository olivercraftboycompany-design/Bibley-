// Bibley translation licensing rules (static checks, no network).
// 10.10.4 first version; 10.10.10: the bolls.life translations are back and the ESV (reader's own API key) is removed.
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
ok(ids.length >= 50, "found the version list (" + ids.length + ")");
// 10.10.10: every bolls.life translation is offered again and has a code
const bolls = JSON.parse(html.match(/const BOLLS_CODES = (\{[^}]+\})/)[1].replace(/(\w+):/g, '"$1":'));
const BACK = ["nkjv", "nlt", "csb", "nasb", "lsb", "mev", "rsv", "ceb", "amp", "msg", "gnt", "erv", "nlv", "cev", "cjb", "tlv", "nrsv", "isv", "nabre", "rsvce", "njb"];
for (const id of BACK) {
  ok(ids.includes(id), "bolls.life translation offered again: " + id);
  ok(!!bolls[id], id + " has a bolls.life code");
  ok(new RegExp("\\| " + id + " \\|").test(doc), "docs/TRANSLATIONS.md lists " + id);
}
ok(!/REMOVED_VERSIONS|migrateRemovedVersions|bibley_lic_notice_v1|is no longer in Bibley/.test(html), "the 10.10.4 move-and-notice for saved bolls translations is gone");
for (const id of ids) ok(new RegExp("\\| " + id.replace("-", "\\-") + "[ ,|]").test(doc) || (id.startsWith("oeb") && doc.includes("| oeb-us, oeb-cw |")), "docs/TRANSLATIONS.md documents " + id);
// bolls.life chapter loader is back, with its credit line
ok(/function fetchBollsChapter\(code, bookIdx, chapter\)/.test(html) && /https:\/\/bolls\.life\/get-text\//.test(html), "bolls.life chapter loader");
ok(/if\(BOLLS_CODES\[version\]\) return fetchBollsChapter\(/.test(html), "legacyChapter reads bolls.life translations");
ok(/Read online via bolls\.life\./.test(html) && /via bolls\.life"/.test(html), "bolls.life credit line + source label");
// service worker
const hosts = JSON.parse(sw.match(/const TEXT_HOSTS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
ok(["bible-api.com", "bolls.life", "bible.helloao.org"].every(h => hosts.includes(h)), "TEXT_HOSTS has bolls.life again: " + hosts);
const noKeep = JSON.parse(sw.match(/const NO_KEEP_HOSTS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
ok(!noKeep.includes("bolls.life"), "old bolls.life copies are no longer purged");
for (const h of ["labs.bible.org", "api.esv.org"]) { ok(!hosts.includes(h), "SW never caches " + h); ok(noKeep.includes(h), "SW purges old " + h + " copies"); }
// claims
const settings = read("bibley-settings.js");
ok(!/15 public-domain/i.test(settings + read("bibley-studio.js") + html), "no '15 public-domain Bibles' claim");
ok(/CC BY-SA 4\.0/.test(settings), "Privacy/Offline text names CC BY-SA");
ok(/<b>bolls\.life<\/b>/.test(settings), "Settings > Privacy names bolls.life");
// 10.10.10: ESV via the reader's own key is gone
ok(!ids.includes("esv"), "ESV not in the version picker");
ok(!bolls.esv, "no bolls.life ESV code");
ok(!/api\.esv\.org\/v3|audio\.esv\.org\/hw|function getEsvKey|ensureEsvKey|esvRequest|fetchEsvChapter|fetchEsvVerseText/.test(html), "no ESV API fetch, key prompt or audio");
ok(!/getItem\(\s*["']bible_esv_api_key_v1|STORAGE_ESV_KEY/.test(html) && !/bible_esv_api_key_v1|ESV API key|act: "esv"/.test(settings), "the ESV key is not read and has no Settings row");
ok(/const RETIRED_VERSIONS = \{ esv:"kjv" \}/.test(html) && /function migrateRetiredVersions\(\)/.test(html), "a saved ESV choice moves to the KJV");
// safeguards kept (harmless now)
ok(/function aiMaySeeText\(v\)\{ return String\(v\|\|""\)\.toLowerCase\(\)!=="esv"; \}/.test(html), "aiMaySeeText still refuses the ESV");
ok((html.match(/aiMaySeeText\(p\.version\)/g) || []).length >= 4, "chat context, cloud context, Pro prompt and read-aloud checks kept");
ok(/a\.href="https:\/\/netbible\.org"/.test(html), "(NET) linked to netbible.org");
ok(/function noBulkDownload\(v\)\{[^}]*v==="net" \|\| v==="esv"[^}]*BOLLS_CODES/.test(html), "no whole-Bible download of NET / bolls.life translations");
// root files
ok(fs.existsSync(path.join(R, "LICENSE")) && /All rights reserved/.test(read("LICENSE")), "LICENSE (all rights reserved)");
const tp = read("THIRD-PARTY-NOTICES.md");
for (const s of ["STEPBible", "CC BY 4.0", "Berean Standard Bible", "World English Bible", "CC BY-SA 4.0", "Theographic", "bolls.life"]) ok(tp.includes(s), "THIRD-PARTY-NOTICES mentions " + s);
ok(/bolls\.life/.test(read("bibles/CREDITS.txt")), "bibles/CREDITS.txt names bolls.life as the source");
console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
