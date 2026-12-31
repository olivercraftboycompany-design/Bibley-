// Copies Bibley's web app (the files at the repo root, the same ones GitHub Pages serves) into desktop/dist,
// which Tauri bundles into the desktop app so it works fully offline. Runs before every `tauri dev` / `tauri build`.
// Only the web app is copied: the Cloudflare worker, the Android app, this desktop app, tests, tools and docs stay out.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const out = join(here, "..", "dist");

// Top-level folders and files that are not part of the web app.
const SKIP_TOP = new Set([
  ".git", ".github", ".gitattributes", ".gitignore", ".vscode", ".idea",
  "android", "cloudflare", "desktop", "tests", "tools", "docs", "pr-assets",
  "node_modules", "schema.sql",
  // 2026-12-31 videos stay online: Bibley Desktop streams them from the website
  "media", "package.json", "package-lock.json",
]);
// Anywhere in the tree.
const SKIP_ANY = new Set(["__pycache__", ".DS_Store", "Thumbs.db", "node_modules"]);
const SKIP_EXT = [".py", ".pyc", ".sql", ".log"];

function skip(rel) {
  const parts = rel.split(sep);
  if (SKIP_TOP.has(parts[0])) return true;
  if (parts.some((p) => SKIP_ANY.has(p))) return true;
  return SKIP_EXT.some((e) => rel.toLowerCase().endsWith(e));
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

let files = 0, bytes = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const rel = relative(repo, abs);
    if (skip(rel)) continue;
    const st = statSync(abs);
    if (st.isDirectory()) { walk(abs); continue; }
    if (!st.isFile()) continue;
    const dest = join(out, rel);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(abs, dest);
    files++; bytes += st.size;
  }
}
walk(repo);

if (!existsSync(join(out, "index.html"))) {
  console.error("copy-web: index.html was not copied; is this script inside the Bibley repo?");
  process.exit(1);
}
console.log(`copy-web: ${files} files, ${(bytes / 1048576).toFixed(1)} MB -> ${relative(repo, out)}`);
