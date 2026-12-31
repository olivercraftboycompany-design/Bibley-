# Bibley for Android

A thin native shell around the live Bibley site
(https://olivercraftboycompany-design.github.io/Bibley-/). Package `com.bibley.app`.

## How updates work

* **Web changes (almost everything):** the app is a WebView on the live GitHub Pages site, so every push
  to `main` shows up the next time the app opens (the site's service worker handles caching/offline).
  No APK update is needed.
* **App changes (this `android/` folder):** `.github/workflows/android.yml` builds and signs the APK on
  every push to `main` that touches `android/` (or by "Run workflow"), sets `versionCode` from the run
  number, and publishes a GitHub Release tagged `android-vN` with `Bibley.apk` attached.
  Stable download link: https://github.com/olivercraftboycompany-design/Bibley-/releases/latest/download/Bibley.apk
* **In the app:** on launch (at most once a day) it reads the Releases API, takes the highest `android-vN`
  tag, and if it's newer than the installed build shows a gold "Update available" sheet. Tapping Update
  downloads the APK, checks it is a newer `com.bibley.app`, and opens Android's installer (the first time,
  Android asks to allow "Install unknown apps" for Bibley).

## Why a WebView and not a Trusted Web Activity

A TWA only runs full-screen when the site proves ownership with `/.well-known/assetlinks.json` at the
**origin root**. GitHub Pages project sites live under `/Bibley-/`, so `https://olivercraftboycompany-design.github.io/.well-known/`
can't be served from this repo; a TWA would show a browser URL bar. The web app also already talks to
a native bridge (`window.BibleyDeviceNative`, `window.AndroidApp`) for widgets, daily-verse reminders,
quiet hours and Time with God (Do Not Disturb), which a TWA can't provide. So the WebView is the app.

## What the shell adds

* Bridges the web app expects: `AndroidApp` (version, notification permission, share, share files, print,
  update check), `BibleyDeviceNative` (state, widgets, reminders, quiet hours, pause, Time with God, wallpaper),
  `BibleyNativeFiles`, `BibleyNativeUi`, `BibleyNativeMedia`, `BibleyNativeNotify`, `BibleyNativeSpeech`,
  `BibleyNativeTts` and `BibleyNativeLLM` (Phone AI, see NATIVE_AI.md). Every bridge ignores calls unless the
  Bibley site is the page on screen.
* `assets/bibley-shim.js` (document start, Bibley origin only) fills in web APIs WebView lacks: Media Session
  (media notification + lock screen, foreground service for background audio), microphone notification during
  calls/dictation, `SpeechRecognition` (Android SpeechRecognizer), `speechSynthesis` (Android TextToSpeech),
  `Notification` / `registration.showNotification` (Android notifications), `navigator.share` with files,
  `window.print` (prints a snapshot of the print layout), blob:/data: downloads to Downloads/Bibley, and
  `theme-color` → system bars. It never restyles the page.
* Home-screen widgets: Verse of the Day, Daily Wisdom (bundled `assets/wisdom.json`, same list as the site),
  Bibley Quick, Time with God and Streak & plan. Launcher shortcuts: Continue reading, Search the Bible, Ask AI.
* Bibley-styled native dialogs (`BibleyDialog`) in the page's Light/Sepia/Dark palette for updates and Phone AI.
* See `PARITY.md` for the full web-vs-app audit and what's next.

## Debug builds

`.github/workflows/android-debug.yml` runs on every branch push that touches `android/`: unit tests, a debug
APK artifact (`com.bibley.app.debug`, installs next to the real app with its own data), and an unsigned release
build to check R8. It never publishes anything.

## Build locally

```
. /workspace/work/tools/env.sh        # JDK 17 + Android SDK (this sandbox)
cd android
cp /path/to/keystore.properties .     # storeFile/storePassword/keyAlias/keyPassword (git-ignored)
gradle assembleRelease -PversionCode=N
```

CI signing secrets: `BIBLEY_KEYSTORE_BASE64`, `BIBLEY_KEYSTORE_PASSWORD`, `BIBLEY_KEY_ALIAS`, `BIBLEY_KEY_PASSWORD`.
The workflow refuses an APK that isn't signed with the release certificate
(SHA-256 `5a8877e305dc089f5f52ac85a2fe1b0d70c8a8a6ffd93e9bad35da24e306cd8a`). Never lose the keystore:
without it, installed apps can't be updated.

## Release notes

The in-app "Update available" box shows the release notes to everyone. Before releasing, write them in plain words in
`android/release-notes/3.0.<code>.txt` (the next code is the workflow run number + 1).
