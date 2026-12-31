# Bibley Desktop

Bibley for Windows, macOS and Linux, built with [Tauri 2](https://tauri.app). It runs Bibley's own web app (the files at the
root of this repo, the same ones GitHub Pages serves) in a native window. The whole web app is bundled into the app, so it
opens and reads offline; sign-in, sync and online AI use the internet as they do on the web.

## Download

Every push that touches `desktop/` runs the **Bibley Desktop** workflow (`.github/workflows/desktop.yml`; it can also be run
by hand from the Actions tab). Each run uploads three artifacts:

| Artifact | Contents |
| --- | --- |
| `bibley-desktop-windows` | `Bibley_<version>_x64_en-US.msi` and `Bibley_<version>_x64-setup.exe` (NSIS, installs for the current user) |
| `bibley-desktop-macos` | `Bibley_<version>_universal.dmg` (Apple silicon and Intel) |
| `bibley-desktop-linux` | `Bibley_<version>_amd64.deb` and `Bibley_<version>_amd64.AppImage` |

The installers are **not code-signed** (signing certificates cost money):

- **Windows:** SmartScreen may say "Windows protected your PC". Choose *More info* > *Run anyway*.
- **macOS:** the first time, right-click (or Control-click) Bibley in Applications and choose *Open*, then *Open* again.
  On macOS 15 and later, if that isn't offered, open *System Settings* > *Privacy & Security* and choose *Open Anyway*.
  If macOS says the app "is damaged", run `xattr -dr com.apple.quarantine /Applications/Bibley.app` once.
- **Linux:** `sudo apt install ./Bibley_*_amd64.deb`, or `chmod +x Bibley_*.AppImage` and run it.

## How it works

- `scripts/copy-web.mjs` copies the web app from the repo root into `desktop/dist` before every build, leaving out
  `cloudflare/`, `android/`, `desktop/`, `tests/`, `tools/`, `docs/` and `pr-assets/`. Tauri embeds `dist/` in the app.
- Pages load from Tauri's own origin: `tauri://localhost` on macOS and Linux, `http://tauri.localhost` on Windows. The
  Bibley API Worker (`cloudflare/worker.js`) lists both in `ORIGINS`; the Worker has to be deployed for sign-in and sync to
  work in the app.
- The app sends `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy` with every bundled file
  (`tauri.conf.json` and the per-platform `tauri.<os>.conf.json`), so the page can be cross-origin isolated and the
  offline AI (wllama) can use several CPU threads. Windows (WebView2) uses `credentialless`, like the web's service worker.
  macOS and Linux (WebKit) use `require-corp`, the only value WebKit supports. Bibley falls back to single-thread wllama
  by itself whenever the page isn't isolated.
- Linux (WebKitGTK) needs two more switches, both set in `src-tauri/src`: `JSC_useSharedArrayBuffer=1` (WebKitGTK reports
  the page as isolated but hides `SharedArrayBuffer` without it) and the WebKit features `StorageAPI` and `FileSystem`
  (`navigator.storage` and the private file system where the offline AI keeps its downloaded models; off by default in
  WebKitGTK). `linux_webkit.rs` looks the feature API up at run time, so older WebKitGTK still starts, just without them.
- `src-tauri/shim.js` runs before Bibley's scripts: it turns the service worker off (the files are already on disk),
  opens links to other sites in the system browser, and replaces native `alert`/`confirm`/`prompt` boxes (Bibley already
  uses its own dialogs; the shim only catches stragglers). `src-tauri/src/lib.rs` also sends any navigation or new window
  that leaves the app to the system browser, and saves downloads (exports, backups) to the Downloads folder.

## Build locally

You need [Rust](https://rustup.rs), Node.js 18+, and on Linux the
[Tauri prerequisites](https://tauri.app/start/prerequisites/) (`libwebkit2gtk-4.1-dev`, `librsvg2-dev`, ...).

```sh
cd desktop
npm ci
npx tauri dev            # run the app
npx tauri build          # installers for this computer, in src-tauri/target/release/bundle/
```

The version shown in installers comes from `src-tauri/tauri.conf.json` (`version`).
