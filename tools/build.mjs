// Builds the bundles the app loads from the readable source files, then minifies them with esbuild.
//   npm ci                          (once: installs esbuild, the only build dependency)
//   node tools/build.mjs            write the bundles
//   node tools/build.mjs --check    exit 1 when a bundle is out of date
// Each source is minified on its own (top-level names kept, nothing renamed across files), then wrapped as before.
// Every bundle starts with a comment holding the SHA-256 of its unminified input, so --check still catches a stale
// bundle on a machine without esbuild (it then compares that hash instead of the bytes).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let esbuild = null;
try { esbuild = createRequire(path.join(ROOT, "package.json"))("esbuild"); } catch (e) { esbuild = null; }
const MINIFY = !process.argv.includes("--no-minify");

export const BUNDLES = {
  "bundle-styles.css": [
    "bibley-features.css", "bibley-ui-base.css", "bibley-settings.css", "bibley-nav.css", "bibley-call.css",
    "bibley-sections.css", "bibley-reading.css", "bibley-recap.css", "bibley-recap-story.css",
    "bibley-progress.css", "bibley-planmaker.css", "bibley-memory-verse.css", "bibley-versefind.css", "bibley-prophecy.css",
    "bibley-studytools.css", "bibley-words.css", "bibley-writings.css", "bibley-writehelp.css", "bibley-maps.css",
    "bibley-friends.css", "bibley-share.css", "bibley-desktop-layout.css", "bibley-voice.css", "bibley-drama.css",
    "bibley-tools-hub.css", "bibley-deepstudy.css", "bibley-dockfit.css", "bibley-dialog.css", "bibley-move.css",
    "bibley-welcome.css", "bibley-version-picker.css", "bibley-timepicker.css", "bibley-select.css", "bibley-fellowship.css", "bibley-themes.css", "bibley-toast.css", "bibley-gemma.css", "bibley-getapp.css"
  ],
  "bundle-panels.css": [
    "bibley-notes.css", "bibley-device.css", "bibley-scroll.css", "bibley-study-notebook.css", "bibley-studio.css",
    "bibley-wisdom.css", "bibley-fathers.css", "lostbooks.css", "bibley-notebook-editorial.css"
  ],
  "bundle-core.js": [
    "bibley-toast.js", "bibley-avatars.js", "bibley-api.js", "bibley-collab.js", "bibley-voiceclean.js", "bibley-dialog.js", "bibley-timepicker.js", "bibley-select.js", "bibley-safety.js", "bibley-scripture.js", "bibley-ai.js",
    "bibley-local-ai.js", "bibley-offline-assistant.js", "bibley-gemma.js", "bibley-server.js", "bibley-sync.js"
  ],
  // The app's main script (was the big inline <script> in index.html). Loaded with defer after bundle-core.js and
  // bible-languages.js. Not wrapped in try/catch: it is one IIFE, kept byte for byte.
  "bundle-app.js": ["bibley-app.js"],
  "bundle-features.js": [
    "pwa.js", "bibley-getapp.js", "bibley-app-background.js", "bibley-features.js", "bibley-reading.js", "bibley-recap.js", "bibley-progress.js",
    "bibley-planmaker.js", "bibley-memory-verse.js", "bibley-recap-story.js", "bibley-sections.js", "bibley-study.js", "bibley-memory.js", "bibley-call.js", "bibley-markdown-editor.js", "bibley-verse-search.js",
    "bibley-versefind.js", "bibley-prophecy.js", "bibley-share.js", "bibley-writings.js", "bibley-move.js",
    "bibley-cloud.js", "bibley-writehelp.js", "bibley-fathers.js", "bibley-studytools.js", "bibley-maps.js",
    "bibley-friends.js", "bibley-explore.js", "bibley-desktop-layout.js", "bibley-narration.js", "bibley-voice.js",
    "bibley-tools-hub.js", "bibley-legend.js", "bibley-reading-position.js", "bibley-split.js",
    "bibley-dictionary.js", "bibley-lexicon.js", "bibley-words.js", "bibley-deepstudy.js", "bibley-family.js",
    "bibley-stats.js", "bibley-calendar.js", "bibley-fasting.js", "bibley-hymns.js",
    "bibley-media.js", "bibley-drama.js", "bibley-dockfit.js", "bibley-version-picker.js"
  ],
  "bundle-panels.js": [
    "bibley-notes.js", "bibley-device.js", "bibley-settings.js", "bibley-nav.js", "bibley-scroll.js",
    "bibley-notebook-dictation.js", "bibley-studio.js", "bibley-wisdom.js", "bibley-reference-box.js", "lostbooks.js", "bibley-lazy.js"
  ],
  // Loaded by bibley-lazy.js once the app has started (or the moment Fellowship / the Notebook is opened).
  "bundle-idle.js": [
    "bibley-fellowship.js", "bibley-study-notebook.js"
  ]
};

function read(f) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) throw new Error("missing source " + f);
  return fs.readFileSync(p, "utf8").replace(/^\uFEFF/, "");
}

function min(src, loader, file) {
  if (!MINIFY) return src;
  if (!esbuild) throw new Error("esbuild is not installed: run `npm ci` in the repo root (or pass --no-minify)");
  const r = esbuild.transformSync(src, { loader, minify: true, target: "esnext", charset: "utf8", legalComments: "inline", sourcefile: file });
  return r.code.trimEnd();
}

function css(files) {
  return files.map(f => {
    const s = read(f);
    if (/@import|@charset/.test(s)) throw new Error(f + ": @import / @charset cannot be bundled");
    return s.trimEnd() + "\n";
  }).join("\n");
}

const NO_WRAP = new Set(["bundle-app.js"]);

// Big, rarely changing files the service worker keeps in its long-lived asset cache, by content hash (see sw.js).
export const SW_ASSETS = ["kokoro.web.js", "theology/corpus.json", "bibley-maps-data.json", "vendor/voiceclean/voiceclean.js", "vendor/voiceclean/voiceclean_bg.wasm"];
export function swWithAssets(sw) {
  const map = {};
  for (const f of SW_ASSETS) { const p = path.join(ROOT, f); if (!fs.existsSync(p)) throw new Error("missing asset " + f); map["./" + f] = crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex").slice(0, 12); }
  const line = "const ASSETS = " + JSON.stringify(map).replace(/","/g, "\", \"") + ";";
  if (!/^const ASSETS = .*;$/m.test(sw)) throw new Error("sw.js has no `const ASSETS = ...;` line");
  return sw.replace(/^const ASSETS = .*;$/m, () => line);
}

function js(files, name, minify) {
  return files.map(f => {
    let s = read(f).trimEnd();
    new vm.Script(s, { filename: f });
    if (minify) { s = min(s, "js", f); new vm.Script(s, { filename: f + " (minified)" }); }
    if (NO_WRAP.has(name)) return s + "\n";
    return "try {\n" + s + "\n} catch (e) { setTimeout(function () { throw e; }); }\n";
  }).join("");
}

const sha = t => crypto.createHash("sha256").update(t).digest("hex").slice(0, 32);
const header = (name, n, h) => (name.endsWith(".css") ? "/*" : "/*") + " " + name + ": built by tools/build.mjs from " + n + " source files (readable sources in the repo); src " + h + " */\n";
export const srcHashOf = text => { const m = /^\/\* \S+: built by tools\/build\.mjs from \d+ source files \(readable sources in the repo\); src ([0-9a-f]{32}) \*\/\n/.exec(text); return m ? m[1] : null; };

// raw: the unminified bundle text (what --check hashes); out: what is written
export function build({ minify = MINIFY } = {}) {
  const out = {}, raw = {};
  for (const [name, files] of Object.entries(BUNDLES)) {
    const plain = name.endsWith(".css") ? css(files) : js(files, name, false);
    if (name.endsWith(".js")) new vm.Script(plain, { filename: name });
    raw[name] = plain;
    let text = plain;
    if (minify && name.endsWith(".css")) text = min(plain, "css", name) + "\n";
    else if (minify) { text = js(files, name, true); new vm.Script(text, { filename: name }); }
    out[name] = header(name, files.length, sha(plain)) + text;
  }
  return { out, raw };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const full = !!esbuild || !MINIFY;
  if (check && !full) console.log("esbuild not installed (npm ci): checking each bundle's source hash only");
  const { out, raw } = full ? build() : build({ minify: false });
  let stale = 0;
  for (const name of Object.keys(out)) {
    const p = path.join(ROOT, name), have = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
    const same = have !== null && (full ? have === out[name] : srcHashOf(have) === sha(raw[name]));
    if (check) { if (!same) { stale++; console.log("stale: " + name); } continue; }
    if (!same) fs.writeFileSync(p, out[name]);
    const n = Buffer.byteLength(out[name]), r = Buffer.byteLength(raw[name]);
    console.log(name + "  " + BUNDLES[name].length + " files  " + n + " bytes" + (MINIFY ? "  (" + r + " unminified)" : "") + (same ? "  (unchanged)" : ""));
  }
  { const p = path.join(ROOT, "sw.js"), have = fs.readFileSync(p, "utf8"), want = swWithAssets(have);
    if (check) { if (have !== want) { stale++; console.log("stale: sw.js asset hashes"); } }
    else if (have !== want) { fs.writeFileSync(p, want); console.log("sw.js  asset hashes updated"); } }
  if (check) { console.log(stale ? stale + " bundle(s) out of date: run node tools/build.mjs" : "bundles up to date"); process.exit(stale ? 1 : 0); }
}
