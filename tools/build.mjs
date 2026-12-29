import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const BUNDLES = {
  "bundle-styles.css": [
    "bibley-features.css", "bibley-ui-base.css", "bibley-settings.css", "bibley-nav.css", "bibley-call.css",
    "bibley-sections.css", "bibley-reading.css", "bibley-recap.css", "bibley-recap-story.css",
    "bibley-progress.css", "bibley-planmaker.css", "bibley-memory-verse.css", "bibley-versefind.css", "bibley-prophecy.css",
    "bibley-studytools.css", "bibley-words.css", "bibley-writings.css", "bibley-writehelp.css", "bibley-maps.css",
    "bibley-friends.css", "bibley-share.css", "bibley-desktop-layout.css", "bibley-voice.css", "bibley-drama.css",
    "bibley-tools-hub.css", "bibley-deepstudy.css", "bibley-dockfit.css", "bibley-dialog.css", "bibley-move.css",
    "bibley-welcome.css", "bibley-version-picker.css", "bibley-timepicker.css", "bibley-select.css", "bibley-fellowship.css", "bibley-themes.css", "bibley-toast.css", "bibley-gemma.css"
  ],
  "bundle-panels.css": [
    "bibley-notes.css", "bibley-device.css", "bibley-scroll.css", "bibley-study-notebook.css", "bibley-studio.css",
    "bibley-wisdom.css", "bibley-fathers.css", "lostbooks.css"
  ],
  "bundle-core.js": [
    "bibley-toast.js", "bibley-avatars.js", "bibley-api.js", "bibley-collab.js", "bibley-voiceclean.js", "bibley-dialog.js", "bibley-timepicker.js", "bibley-select.js", "bibley-safety.js", "bibley-scripture.js", "bibley-ai.js",
    "bibley-local-ai.js", "bibley-offline-assistant.js", "bibley-gemma.js", "bibley-server.js", "bibley-sync.js"
  ],
  "bundle-features.js": [
    "pwa.js", "bibley-app-background.js", "bibley-features.js", "bibley-reading.js", "bibley-recap.js", "bibley-progress.js",
    "bibley-planmaker.js", "bibley-memory-verse.js", "bibley-recap-story.js", "bibley-sections.js", "bibley-study.js", "bibley-memory.js", "bibley-call.js", "bibley-markdown-editor.js", "bibley-verse-search.js",
    "bibley-versefind.js", "bibley-prophecy.js", "bibley-share.js", "bibley-writings.js", "bibley-move.js",
    "bibley-cloud.js", "bibley-writehelp.js", "bibley-fathers.js", "bibley-studytools.js", "bibley-maps.js",
    "bibley-friends.js", "bibley-explore.js", "bibley-fellowship.js", "bibley-desktop-layout.js", "bibley-narration.js", "bibley-voice.js",
    "bibley-tools-hub.js", "bibley-legend.js", "bibley-reading-position.js", "bibley-split.js", "bibley-journal.js",
    "bibley-dictionary.js", "bibley-lexicon.js", "bibley-words.js", "bibley-deepstudy.js", "bibley-family.js",
    "bibley-stats.js", "bibley-calendar.js", "bibley-fasting.js", "bibley-hymns.js",
    "bibley-media.js", "bibley-drama.js", "bibley-dockfit.js", "bibley-version-picker.js"
  ],
  "bundle-panels.js": [
    "bibley-notes.js", "bibley-device.js", "bibley-settings.js", "bibley-nav.js", "bibley-scroll.js",
    "bibley-notebook-dictation.js", "bibley-study-notebook.js", "bibley-studio.js", "bibley-wisdom.js", "bibley-reference-box.js", "lostbooks.js"
  ]
};

function read(f) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) throw new Error("missing source " + f);
  return fs.readFileSync(p, "utf8").replace(/^\uFEFF/, "");
}

function css(files) {
  return files.map(f => {
    const s = read(f);
    if (/@import|@charset/.test(s)) throw new Error(f + ": @import / @charset cannot be bundled");
    return s.trimEnd() + "\n";
  }).join("\n");
}

function js(files) {
  return files.map(f => {
    const s = read(f).trimEnd();
    new vm.Script(s, { filename: f });
    return "try {\n" + s + "\n} catch (e) { setTimeout(function () { throw e; }); }\n";
  }).join("");
}

export function build() {
  const out = {};
  for (const [name, files] of Object.entries(BUNDLES)) {
    const text = name.endsWith(".css") ? css(files) : js(files);
    if (name.endsWith(".js")) new vm.Script(text, { filename: name });
    out[name] = text;
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const out = build();
  let stale = 0;
  for (const [name, text] of Object.entries(out)) {
    const p = path.join(ROOT, name);
    const same = fs.existsSync(p) && fs.readFileSync(p, "utf8") === text;
    if (check) { if (!same) { stale++; console.log("stale: " + name); } continue; }
    if (!same) fs.writeFileSync(p, text);
    console.log(name + "  " + BUNDLES[name].length + " files  " + Buffer.byteLength(text) + " bytes" + (same ? "  (unchanged)" : ""));
  }
  if (check) { console.log(stale ? stale + " bundle(s) out of date: run node tools/build.mjs" : "bundles up to date"); process.exit(stale ? 1 : 0); }
}
