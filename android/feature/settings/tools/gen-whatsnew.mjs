// Generates feature/settings/src/main/resources/bibley/whats-new.json from the web's bibley-studio.js: the What's new
// log (CHANGELOG) and APP_VERSION, word for word. Run from the repo root: node android/feature/settings/tools/gen-whatsnew.mjs  (--check to verify)
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const src = fs.readFileSync(path.join(root, "bibley-studio.js"), "utf8");
const out = path.join(here, "../src/main/resources/bibley/whats-new.json");

const a = src.indexOf("const APP_VERSION"), b = src.indexOf("function phaseBanner", a);
if (a < 0 || b < 0) throw new Error("CHANGELOG not found in bibley-studio.js");
const { APP_VERSION, K_SEEN_VER, CHANGELOG } = vm.runInNewContext(src.slice(a, b) + "\n;({ APP_VERSION, K_SEEN_VER, CHANGELOG })", {});

const json = JSON.stringify({
  source: "bibley-studio.js", appVersion: APP_VERSION, seenKey: K_SEEN_VER,
  log: CHANGELOG.map(e => Object.assign({ v: e.v, date: e.date || "" }, e.release ? { release: true } : {},
    e.phase ? { phase: { n: e.phase.n, title: e.phase.title, intro: e.phase.intro || "", steps: e.phase.steps.map(s => ({ t: s[0], done: !!s[1] })) } } : {},
    { items: e.items.map(i => ({ t: i[0], d: i[1] })) })),
}, null, 1) + "\n";

if (process.argv.includes("--check")) {
  const cur = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "";
  if (cur !== json) { console.error("whats-new.json is out of date: run node android/feature/settings/tools/gen-whatsnew.mjs"); process.exit(1); }
  console.log("whats-new.json is up to date");
} else {
  fs.writeFileSync(out, json);
  console.log("wrote " + path.relative(root, out) + ": " + CHANGELOG.length + " versions, current " + APP_VERSION);
}
