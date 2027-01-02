// Generates feature/settings/src/main/resources/bibley/settings-content.json from the web's bibley-settings.js:
// the Tips list and categories, the Privacy page and the About credits, word for word.
// Run from the repo root: node android/feature/settings/tools/gen-content.mjs   (add --check to verify only)
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const src = fs.readFileSync(path.join(root, "bibley-settings.js"), "utf8");
const out = path.join(here, "../src/main/resources/bibley/settings-content.json");

const slice = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a + 1); if (a < 0 || b < 0) throw new Error("not found: " + from); return src.slice(a, b); };
const versions = /const APP_VER = "([^"]+)", WEB_VER = "([^"]+)"/.exec(src);

// Tips: evaluate the array literals (NAT = the Android app's device bridge, present in the app).
const tipsCode = slice("const TIP_CATS", "let tipCat") + "\n;({ TIP_CATS, TIPS })";
const { TIP_CATS, TIPS } = vm.runInNewContext(tipsCode, { NAT: {} });

// Settings search: INDEX after the web's own moves into The Potter's Wheel (NAT and the updater present, as in the app).
const indexCode = slice("const INDEX = [", "const modeName") + "\n;({ INDEX, PG_NAMES })";
const { INDEX, PG_NAMES } = vm.runInNewContext(indexCode, { NAT: {}, window: { AndroidApp: { checkForUpdate() {} } } });

// Privacy + About: run the web's own render functions with stubs, then turn the HTML into paragraphs.
const pagesCode = slice("PAGES.privacy = {", "function appbgSub");
const PAGES = {};
const stub = {
  PAGES, M: () => ({ enabled: () => false }), IC: new Proxy({}, { get: () => "" }), esc: s => String(s),
  group: (l, inner) => inner, row: () => "", wire: () => {}, discordRow: () => "", flagsState: () => ({ unlocked: false }),
  canCheckUpdate: () => false, APP_VER: versions[1], WEB_VER: versions[2], close: () => {}, toast: () => {}, save: () => {}, logp: () => {},
  window: {}, Date, Math, JSON, String,
};
vm.runInNewContext(pagesCode, stub);
const html = name => { const el = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] }; PAGES[name].render(el); return el.innerHTML; };

const ent = s => s.replace(/&amp;/g, "&").replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
/** <p> blocks -> "text with **bold**" (links keep their text). */
const paras = h => [...h.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(m => ent(m[1]
  .replace(/<b[^>]*>([\s\S]*?)<\/b>/g, "**$1**").replace(/<a [^>]*>([\s\S]*?)<\/a>/g, "$1").replace(/<[^>]+>/g, "")).trim()).filter(Boolean);

const privacyHtml = html("privacy");
const privacy = paras(privacyHtml).map(p => p.replace("Memory is **off**", "Memory is **{memory}**"));
const aboutHtml = html("about");
const credits = paras(aboutHtml.slice(aboutHtml.indexOf("bs-credits") - 30));

const json = JSON.stringify({
  source: "bibley-settings.js", appVersion: versions[1], webVersion: versions[2],
  tipCats: TIP_CATS.map(([id, name]) => ({ id, name })),
  tips: TIPS.map(t => ({ cat: t[0], title: t[1], text: t[2], keys: t[3], page: t[4] || "", anchor: t[5] || "" })),
  index: INDEX.map(r => ({ title: r[0], keys: r[1], page: r[2], anchor: r[3] || "" })), pageNames: PG_NAMES,
  privacy, credits,
}, null, 1) + "\n";

if (process.argv.includes("--check")) {
  const cur = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "";
  if (cur !== json) { console.error("settings-content.json is out of date: run node android/feature/settings/tools/gen-content.mjs"); process.exit(1); }
  console.log("settings-content.json is up to date");
} else {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, json);
  console.log("wrote " + path.relative(root, out) + ": " + TIPS.length + " tips, " + privacy.length + " privacy paragraphs, " + credits.length + " credits");
}
